import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { AgentService } from './agent.service';
import { waitingLimitsOf, waitingToldOf, WAITING_LIMITS_DEFAULT, type WaitingLimits, type WaitingTold } from './country-checklist';
import { DriverService } from './driver.service';
import { FleetManagerService } from './fleet-manager.service';
import { MdpService } from './mdp.service';
import { noticeOf, said } from './notice-words/say';
import { NotificationService } from './notification.service';
import type { FleetDriver } from './fleet.types';
import type { MissingDeclarationRow } from './record-declaration.types';

const DAY_MS = 86_400_000;
/**
 * 2026-12-16 — an owner (or a fleet office) asked and silent is reminded once, this many days after the ask. 2026-12-17 (round 4, P2) —
 * the default only: each country sets its own on its tick list (waitingLimitsOf, `recordRemindDays`).
 */
export const RECORD_REMIND_DAYS = WAITING_LIMITS_DEFAULT.recordRemindDays;
/**
 * 2026-12-16 — a declaration (or a courier's check) missing longer than this many days is told to vetting staff (staff notice).
 * 2026-12-17 — the default only: each country sets its own (waitingLimitsOf, `recordOverdueDays`).
 */
export const RECORD_OVERDUE_DAYS = WAITING_LIMITS_DEFAULT.recordOverdueDays;

/**
 * 2026-12-16 — A COUNTRY TURNS THE CRIMINAL RECORD ON AFTER PEOPLE WERE LET IN (E5; the country's tick list, country-checklist.ts).
 *
 * The shops, hubs and drivers let in there before had nothing to declare then, and have no declaration now. By the common practice of
 * re-screening after a rule changes (an existing licensee is asked to bring what new ones bring, and keeps working while it does), none
 * of them is stopped for it:
 *  - each is a line on vetting staff's queue ("declaration missing"), in its own country (GET sbg/record-declarations/missing);
 *  - a shop's or a hub's owner is asked for it once, on their bell, the notice opening their app's home where the declaration is — the
 *    same words as at sign-up, one tick and one tap;
 *  - a driver's record is vetting staff's own check, as at their approval: ticked from the queue.
 * Asked or declared only where the country's law asks it (criminalRecordAsked, one function): anywhere else nothing is kept.
 *
 * 2026-12-16 — E12 (the owner: "as per recommendation"): a fleet's driver is its office's to check, as at registration — listed in the
 * Fleet app, the office told once on its bell (it opens Drivers); vetting staff's list keeps the drivers with no fleet office (couriers
 * riding for themselves). And by the common practice of a compliance request (one reminder, then escalation): whoever was asked and has
 * not answered is reminded once, RECORD_REMIND_DAYS after the ask; one missing more than RECORD_OVERDUE_DAYS is told to vetting staff.
 *
 * 2026-12-17 (round 4, P1) — A FLEET OFFICE THAT DOES NOT ANSWER: its drivers still unchecked more than RECORD_OVERDUE_DAYS after it was
 * asked reach vetting staff in the drivers' country — one line a fleet office a country on their list (`kind: 'fleet'`, naming the
 * office, how many drivers, and since when it was asked), told once in their notices. By the common practice of a compliance request
 * (asked, reminded once, then escalated to the regulator's side): staff chase the office; they still never tick a fleet's driver
 * (E12), which stays the office's, in its Fleet app. (P2) — both figures are the country's own (waitingLimitsOf), else the defaults.
 */
@Injectable()
export class RecordDeclarationService {
  constructor(
    private readonly agents: AgentService,
    private readonly mdps: MdpService,
    private readonly drivers: DriverService,
    @Optional() private readonly notifications?: NotificationService,
    // 2026-12-17 — the fleet office's name and number on staff's line; optional so a spec builds the service without it.
    @Optional() private readonly fleets?: FleetManagerService,
  ) {}

  /** Every shop, hub and driver whose declaration is missing, each in its country: shops first, then hubs, then drivers, by name. */
  missing(now: number = Date.now()): MissingDeclarationRow[] {
    const shops = this.agents
      .list()
      .filter((a) => this.agents.recordMissing(a))
      .map((a): MissingDeclarationRow => ({ kind: 'shop', id: a.did, name: a.shopName, country: this.agents.countryOf(a), ...(a.recordAskedAt ? { askedAt: a.recordAskedAt, missingSince: a.recordAskedAt } : {}) }));
    const hubs = this.mdps
      .list()
      .filter((m) => this.mdps.recordMissing(m))
      .map((m): MissingDeclarationRow => ({ kind: 'hub', id: m.mdpId, name: m.name, country: this.mdps.countryOf(m), ...(m.recordAskedAt ? { askedAt: m.recordAskedAt, missingSince: m.recordAskedAt } : {}) }));
    // 2026-12-16 (E12) — the drivers with no fleet office: a fleet's own are its office's to check (fleetMissing).
    const drivers = this.drivers
      .list()
      .filter((d) => !d.managerDid && this.drivers.recordMissing(d))
      .map((d): MissingDeclarationRow => ({ kind: 'driver', id: d.did, name: d.displayName, country: this.drivers.homeCountryOf(d.did) ?? '', ...(d.recordAskedAt ? { missingSince: d.recordAskedAt } : {}) }));
    const byName = (x: MissingDeclarationRow, y: MissingDeclarationRow) => x.name.localeCompare(y.name);
    return [...shops.sort(byName), ...hubs.sort(byName), ...drivers.sort(byName), ...this.fleetsOverdue(now).sort(byName)];
  }

  /**
   * 2026-12-17 (round 4, P1) — the fleet offices that did not answer: for each office and each country, its drivers whose check is still
   * missing more than the country's recordOverdueDays after the office was asked. One row each, since the oldest ask; a driver asked
   * more recently waits with the office as before. Staff chase the office — the tick stays the office's.
   */
  private fleetsOverdue(now: number): MissingDeclarationRow[] {
    const groups = new Map<string, MissingDeclarationRow & { drivers: number }>();
    for (const d of this.drivers.list()) {
      if (!d.managerDid || !d.recordAskedAt || !this.drivers.recordMissing(d)) continue;
      const country = this.drivers.homeCountryOf(d.did) ?? '';
      const asked = Date.parse(d.recordAskedAt);
      if (!Number.isFinite(asked) || now - asked <= waitingLimitsOf(country).recordOverdueDays * DAY_MS) continue;
      const key = `${d.managerDid} ${country}`;
      const was = groups.get(key);
      if (was) {
        was.drivers += 1;
        if (asked < Date.parse(was.missingSince!)) was.askedAt = was.missingSince = d.recordAskedAt;
        continue;
      }
      const office = this.officeOf(d.managerDid);
      groups.set(key, { kind: 'fleet', id: d.managerDid, name: office?.companyName ?? d.managerDid, country, askedAt: d.recordAskedAt, missingSince: d.recordAskedAt, drivers: 1, ...(office?.contactPhone ? { phone: office.contactPhone } : {}) });
    }
    return [...groups.values()];
  }

  private officeOf(did: string): { companyName: string; contactPhone?: string } | undefined {
    try {
      return this.fleets?.get(did);
    } catch {
      return undefined;
    }
  }

  /**
   * 2026-12-16 — the rows missing more than RECORD_OVERDUE_DAYS since their owner was asked (a courier: since it was listed). 2026-12-17 —
   * the row's country's own figure (waitingLimitsOf), else the default; a fleet office's row is listed only once it is overdue.
   */
  overdue(now: number = Date.now()): MissingDeclarationRow[] {
    return this.missing(now).filter((r) => {
      const since = Date.parse(r.missingSince ?? '');
      return Number.isFinite(since) && now - since > waitingLimitsOf(r.country).recordOverdueDays * DAY_MS;
    });
  }

  /** 2026-12-16 (E12) — whether a fleet's own driver's record check is missing: their office's to tick, in the Fleet app. */
  fleetDriverMissing(d: FleetDriver): boolean {
    return Boolean(d.managerDid) && this.drivers.recordMissing(d);
  }

  /** Whether this shop's owner has a declaration to make (the Shop app reads it). */
  shopMissing(did: string): boolean {
    const shop = this.agents.find(did);
    return Boolean(shop && this.agents.recordMissing(shop));
  }

  /** Whether this hub's owner has a declaration to make (the Hub app reads it). */
  hubMissing(mdpId: string): boolean {
    return this.mdps.recordMissing(this.mdps.require(mdpId));
  }

  /**
   * The owners of the shops and hubs whose declaration is missing, asked once each on their bell: the notice opens their app's home,
   * where the declaration is; 2026-12-16 — reminded once, RECORD_REMIND_DAYS after (2026-12-17: the country's own figure, else 14). The fleet offices whose drivers' checks are missing,
   * told once for each driver (one notice a fleet a sweep, opening Drivers), and reminded once the same way (E12). A courier's check is
   * marked listed from now, for staff to be told when it is overdue. Answers how many notices were sent.
   */
  ask(now: number = Date.now()): number {
    let asked = 0;
    const due = (at: string | undefined, reminded: string | undefined, country: string | undefined) =>
      Boolean(at) && !reminded && now - Date.parse(at!) >= waitingLimitsOf(country).recordRemindDays * DAY_MS;
    const tell = (to: string, reminder: boolean, tag: string, data: Record<string, string>) => {
      const title = said(reminder ? 'recordDeclaration.reminder.title' : 'recordDeclaration.title');
      const body = said(reminder ? 'recordDeclaration.reminder.body' : 'recordDeclaration.body');
      void this.notifications?.notify(to, { kind: 'record_declaration', ...noticeOf(title, body), link: '/?go=home', tag, data }).catch(() => undefined);
      asked += 1;
    };
    for (const shop of this.agents.list()) {
      if (!this.agents.recordMissing(shop)) continue;
      if (!shop.recordAskedAt) {
        this.agents.noteRecordAsked(shop.did, now);
        tell(shop.did, false, `record-declaration:${shop.did}`, { shopDid: shop.did });
      } else if (due(shop.recordAskedAt, shop.recordRemindedAt, this.agents.countryOf(shop))) {
        this.agents.noteRecordReminded(shop.did, now);
        tell(shop.did, true, `record-declaration:${shop.did}`, { shopDid: shop.did });
      }
    }
    for (const hub of this.mdps.list()) {
      if (!this.mdps.recordMissing(hub)) continue;
      if (!hub.recordAskedAt) {
        this.mdps.noteRecordAsked(hub.mdpId, now);
        tell(hub.did, false, `record-declaration:${hub.mdpId}`, { mdpId: hub.mdpId });
      } else if (due(hub.recordAskedAt, hub.recordRemindedAt, this.mdps.countryOf(hub))) {
        this.mdps.noteRecordReminded(hub.mdpId, now);
        tell(hub.did, true, `record-declaration:${hub.mdpId}`, { mdpId: hub.mdpId });
      }
    }
    // 2026-12-16 (E12) — drivers: a fleet's to its office, grouped; a courier's marked listed (no notice: staff's list carries it).
    const offices = new Map<string, { asked: number; reminded: number }>();
    for (const d of this.drivers.list()) {
      if (!this.drivers.recordMissing(d)) continue;
      if (!d.managerDid) {
        if (!d.recordAskedAt) this.drivers.noteRecordAsked(d.did, now);
        continue;
      }
      const o = offices.get(d.managerDid) ?? { asked: 0, reminded: 0 };
      if (!d.recordAskedAt) {
        this.drivers.noteRecordAsked(d.did, now);
        o.asked += 1;
      } else if (due(d.recordAskedAt, d.recordRemindedAt, this.drivers.homeCountryOf(d.did))) {
        this.drivers.noteRecordReminded(d.did, now);
        o.reminded += 1;
      }
      offices.set(d.managerDid, o);
    }
    for (const [office, o] of offices) {
      for (const [count, reminder] of [[o.asked, false], [o.reminded, true]] as const) {
        if (!count) continue;
        const title = said(reminder ? 'recordDeclaration.fleetReminder.title' : 'recordDeclaration.fleet.title', { count });
        void this.notifications
          ?.notify(office, { kind: 'record_declaration', ...noticeOf(title, said('recordDeclaration.fleet.body')), link: '/?go=drivers', tag: `record-check:${office}`, data: { fleetDid: office } })
          .catch(() => undefined);
        asked += 1;
      }
    }
    // 2026-12-17 (round 5, V1) — A FLEET OFFICE TOLD IT WAS ESCALATED: each of its drivers whose check is past the country's limit (the
    // moment its line reaches vetting staff, fleetsOverdue) is told to the office once, on its bell — naming the driver, and opening the
    // Fleet app at that driver's record check (`?go=drivers&record=<driver>`), marked. By the common practice of an escalation: the party
    // escalated about is told that it was, and where to act, so the next call from staff is no surprise.
    for (const d of this.drivers.list()) {
      if (!d.managerDid || !d.recordAskedAt || d.recordEscalatedAt || !this.drivers.recordMissing(d)) continue;
      if (!this.pastOverdue(d.recordAskedAt, this.drivers.homeCountryOf(d.did), now)) continue;
      this.drivers.noteRecordEscalated(d.did, now);
      const title = said('recordDeclaration.fleetEscalated.title', { name: d.displayName });
      void this.notifications
        ?.notify(d.managerDid, { kind: 'record_declaration', ...noticeOf(title, said('recordDeclaration.fleetEscalated.body')), link: `/?go=drivers&record=${encodeURIComponent(d.did)}`, tag: `record-escalated:${d.did}`, data: { fleetDid: d.managerDid, driverDid: d.did } })
        .catch(() => undefined);
      asked += 1;
    }
    return asked;
  }

  /** Whether a record asked for then is past its country's limit now (waitingLimitsOf): what reaches vetting staff. */
  private pastOverdue(askedAt: string, country: string | undefined, now: number, days: number = waitingLimitsOf(country).recordOverdueDays): boolean {
    const asked = Date.parse(askedAt);
    return Number.isFinite(asked) && now - asked > days * DAY_MS;
  }

  /**
   * 2026-12-17 (round 5, V3) — WHAT LOWER FIGURES WOULD RAISE AT ONCE, in this country: of the declarations and record checks missing now,
   * how many owners (or fleet offices, a driver each) would be reminded at once under `next.recordRemindDays` and are not under the
   * figure in force, and how many would be told to vetting staff at once under `next.recordOverdueDays`. Read only — nothing is noted,
   * nobody told. Higher figures raise none. By the common practice of a change with immediate effect: its impact shown before it is confirmed.
   */
  limitImpact(country: string, next: Pick<WaitingLimits, 'recordRemindDays' | 'recordOverdueDays'>, now: number = Date.now()): { recordRemindDays: number; recordOverdueDays: number } {
    const out = { recordRemindDays: 0, recordOverdueDays: 0 };
    for (const x of this.crossing(country, next, now)) out[x.figure] += 1;
    return out;
  }

  /**
   * 2026-12-17 (round 6, Z1) — AND WHO THEY REACH AT ONCE, each counted once: under a lower reminder figure the shops' and hubs' owners
   * reminded, and the fleet offices (one reminder an office, for all its drivers); under a lower staff figure the shops, hubs and couriers
   * whose line reaches vetting staff, and the fleet offices whose line does — each also told on its own bell, a driver each. Read only.
   */
  limitTold(country: string, next: Pick<WaitingLimits, 'recordRemindDays' | 'recordOverdueDays'>, now: number = Date.now()): { recordRemindDays: WaitingTold; recordOverdueDays: WaitingTold } {
    const all = this.crossing(country, next, now);
    return {
      recordRemindDays: waitingToldOf(all.filter((x) => x.figure === 'recordRemindDays')),
      recordOverdueDays: waitingToldOf(all.filter((x) => x.figure === 'recordOverdueDays')),
    };
  }

  /** Each missing case of this country that `next` would raise at once and the figures in force do not: which figure, and whom it reaches. */
  private crossing(country: string, next: Pick<WaitingLimits, 'recordRemindDays' | 'recordOverdueDays'>, now: number): Array<{ figure: 'recordRemindDays' | 'recordOverdueDays'; kind: keyof WaitingTold; party: string }> {
    const c = country.trim().toUpperCase();
    const was = waitingLimitsOf(c);
    const out: Array<{ figure: 'recordRemindDays' | 'recordOverdueDays'; kind: keyof WaitingTold; party: string }> = [];
    const count = (askedAt: string | undefined, remindedAt: string | undefined, remindable: boolean, kind: keyof WaitingTold, party: string) => {
      const asked = Date.parse(askedAt ?? '');
      if (!Number.isFinite(asked)) return;
      const age = now - asked;
      if (remindable && !remindedAt && age >= next.recordRemindDays * DAY_MS && age < was.recordRemindDays * DAY_MS) out.push({ figure: 'recordRemindDays', kind, party });
      if (this.pastOverdue(askedAt!, c, now, next.recordOverdueDays) && !this.pastOverdue(askedAt!, c, now, was.recordOverdueDays)) out.push({ figure: 'recordOverdueDays', kind, party });
    };
    const here = (of: string | undefined) => (of ?? '').trim().toUpperCase() === c;
    for (const a of this.agents.list()) if (here(this.agents.countryOf(a)) && this.agents.recordMissing(a)) count(a.recordAskedAt, a.recordRemindedAt, true, 'shops', a.did);
    for (const m of this.mdps.list()) if (here(this.mdps.countryOf(m)) && this.mdps.recordMissing(m)) count(m.recordAskedAt, m.recordRemindedAt, true, 'hubs', m.mdpId);
    // A courier riding for themselves is never reminded (staff's own check); a fleet's driver's office is — and is the one reached.
    for (const d of this.drivers.list()) {
      if (!here(this.drivers.homeCountryOf(d.did)) || !this.drivers.recordMissing(d)) continue;
      if (d.managerDid) count(d.recordAskedAt, d.recordRemindedAt, true, 'offices', d.managerDid);
      else count(d.recordAskedAt, d.recordRemindedAt, false, 'drivers', d.did);
    }
    return out;
  }
}

/** Hourly: a country's tick list confirmed in the morning has its owners asked within the hour. The sweep itself is cheap. */
const SWEEP_MS = 60 * 60 * 1000;

/** The clock of RecordDeclarationService, kept apart so that a test building the service never starts one. */
@Injectable()
export class RecordDeclarationSweeper implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RecordDeclarationSweeper.name);
  private timer?: ReturnType<typeof setInterval>;

  constructor(private readonly declarations: RecordDeclarationService) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => {
      try {
        this.declarations.ask();
      } catch (err) {
        this.logger.warn(`owners were not asked for their declaration: ${(err as Error).message}`);
      }
    }, SWEEP_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }
}
