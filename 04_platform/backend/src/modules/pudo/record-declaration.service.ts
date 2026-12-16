import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { AgentService } from './agent.service';
import { DriverService } from './driver.service';
import { MdpService } from './mdp.service';
import { noticeOf, said } from './notice-words/say';
import { NotificationService } from './notification.service';
import type { FleetDriver } from './fleet.types';
import type { MissingDeclarationRow } from './record-declaration.types';

const DAY_MS = 86_400_000;
/** 2026-12-16 — an owner (or a fleet office) asked and silent is reminded once, this many days after the ask. */
export const RECORD_REMIND_DAYS = 14;
/** 2026-12-16 — a declaration (or a courier's check) missing longer than this many days is told to vetting staff (staff notice). */
export const RECORD_OVERDUE_DAYS = 30;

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
 */
@Injectable()
export class RecordDeclarationService {
  constructor(
    private readonly agents: AgentService,
    private readonly mdps: MdpService,
    private readonly drivers: DriverService,
    @Optional() private readonly notifications?: NotificationService,
  ) {}

  /** Every shop, hub and driver whose declaration is missing, each in its country: shops first, then hubs, then drivers, by name. */
  missing(): MissingDeclarationRow[] {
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
    return [...shops.sort(byName), ...hubs.sort(byName), ...drivers.sort(byName)];
  }

  /** 2026-12-16 — the rows missing more than RECORD_OVERDUE_DAYS since their owner was asked (a courier: since it was listed). */
  overdue(now: number = Date.now()): MissingDeclarationRow[] {
    return this.missing().filter((r) => {
      const since = Date.parse(r.missingSince ?? '');
      return Number.isFinite(since) && now - since > RECORD_OVERDUE_DAYS * DAY_MS;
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
   * where the declaration is; 2026-12-16 — reminded once, RECORD_REMIND_DAYS after. The fleet offices whose drivers' checks are missing,
   * told once for each driver (one notice a fleet a sweep, opening Drivers), and reminded once the same way (E12). A courier's check is
   * marked listed from now, for staff to be told when it is overdue. Answers how many notices were sent.
   */
  ask(now: number = Date.now()): number {
    let asked = 0;
    const due = (at: string | undefined, reminded: string | undefined) => Boolean(at) && !reminded && now - Date.parse(at!) >= RECORD_REMIND_DAYS * DAY_MS;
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
      } else if (due(shop.recordAskedAt, shop.recordRemindedAt)) {
        this.agents.noteRecordReminded(shop.did, now);
        tell(shop.did, true, `record-declaration:${shop.did}`, { shopDid: shop.did });
      }
    }
    for (const hub of this.mdps.list()) {
      if (!this.mdps.recordMissing(hub)) continue;
      if (!hub.recordAskedAt) {
        this.mdps.noteRecordAsked(hub.mdpId, now);
        tell(hub.did, false, `record-declaration:${hub.mdpId}`, { mdpId: hub.mdpId });
      } else if (due(hub.recordAskedAt, hub.recordRemindedAt)) {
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
      } else if (due(d.recordAskedAt, d.recordRemindedAt)) {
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
    return asked;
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
