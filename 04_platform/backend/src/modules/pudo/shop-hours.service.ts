import { inCountry } from '../../foundation/mail/mail.desks';
import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { MailService } from '../../foundation/mail/mail.service';
import { appUrl } from '../../foundation/mail/mail.templates';
import { accountFor } from './addressed-to';
import { AgentService } from './agent.service';
import { fullDaysOf, shopClock } from './hours';
import { noticeOf, said, type Said } from './notice-words/say';
import { NotificationService } from './notification.service';
import { ParcelService } from './parcel.service';
import { PersonService } from './person.service';
import { MIN_DAY_HOURS, MIN_OPEN_DAYS } from './pudo.config';
import type { Agent, Parcel, ParcelStatus } from './pudo.types';
import { clockAt, clocksOfCountry } from './fleet-clock';
import { closureAt, closureLive, closureSpan, closureYear, daySaid, lastDayOf, type ShopClosure } from './shop-closure';
import type { ShopHoursWatchRow } from './shop-hours.types';

const DAY_MS = 86_400_000;
/** On the shelf, waiting for its receiver. */
const ON_THE_SHELF: ReadonlyArray<ParcelStatus> = ['Ready_For_Pickup', 'Unclaimed'];
/** 2026-12-16 — on its way to its shop, not yet on the shelf (ShopChoiceService reads the same). */
const ON_THE_WAY: ReadonlyArray<ParcelStatus> = ['Created', 'At_PUDO', 'At_MDP', 'On_Bus'];

/** 2026-12-16 — when a parcel on its way is expected ready at its shop: the plan as made again, else as promised. */
export function dueAt(p: Pick<Parcel, 'plan'>): number | undefined {
  const at = Date.parse(p.plan?.expectedAt ?? p.plan?.pickupReadyAt ?? '');
  return Number.isFinite(at) ? at : undefined;
}

/** The hours a shop was told about, so it is told once for them. */
function hoursKey(a: Pick<Agent, 'openingHours'>): string {
  const h = a.openingHours ?? {};
  return ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => {
    const x = h[d as keyof typeof h];
    return x ? `${x.open}-${x.close}` : '-';
  }).join(',');
}

/**
 * 2026-12-15 — WHAT VETTING STAFF ARE TOLD OF A SHOP'S HOURS (E6; GET sbg/shop-hours-watch, and the staff notices read the same rows):
 * every approved shop whose hours are below a shop's least, and every shop with a closure still to come or going on — the reason in
 * its own words, short notice marked. One function, so the list and the notices cannot disagree.
 */
export function shopHoursWatch(agents: Pick<AgentService, 'list' | 'hoursShort' | 'countryOf'>, now: number = Date.now()): ShopHoursWatchRow[] {
  const short = new Set(agents.hoursShort().map((a) => a.did));
  return agents
    .list()
    .map((a): ShopHoursWatchRow | undefined => {
      // 2026-12-17 — its closures' days read on its own clock (shop-closure.ts), as its hours are.
      const zone = shopClock(agents.countryOf(a), a.location, now);
      const closures = (a.closures ?? [])
        .filter((c) => closureLive(c, now, zone))
        .sort((x, y) => x.from.localeCompare(y.from))
        .map((c) => {
          const s = closureSpan(c, zone)!;
          return { closureId: c.closureId, from: c.from, to: lastDayOf(c, zone), ...(c.reason ? { reason: c.reason } : {}), plannedAt: c.plannedAt, ...(c.shortNotice ? { shortNotice: true } : {}), ...(s.start <= now ? { now: true } : {}) };
        });
      if (!short.has(a.did) && !closures.length) return undefined;
      const country = agents.countryOf(a);
      // 2026-12-16 (E11) — its closed days this year, the year read on its own country's clock (as a shop's day is, shop-take-out).
      const year = clockAt(now, clocksOfCountry(country, now)[0] ?? 'UTC').day.slice(0, 4);
      return { did: a.did, shopName: a.shopName, country, ...(short.has(a.did) ? { fullDays: fullDaysOf(a.openingHours) } : {}), leastDays: MIN_OPEN_DAYS, leastDayHours: MIN_DAY_HOURS, closures, year: closureYear(year, a.closures, a.closureDaysTaken, zone) };
    })
    .filter((r): r is ShopHoursWatchRow => Boolean(r))
    .sort((x, y) => Number(x.fullDays === undefined) - Number(y.fullDays === undefined) || (x.closures[0]?.from ?? '').localeCompare(y.closures[0]?.from ?? '') || x.shopName.localeCompare(y.shopName));
}

/**
 * 2026-12-15 — A SHOP'S HOURS AND THE CLOSURES IT PLANS, AS THEY REACH OTHER PEOPLE (the owner, E6: "Better practice would also be to
 * plan vacation period in advance. never close automatically.").
 *
 *  - A closure planned, shortened or called off: the receivers of the parcels on its shelf are told its days — on their bell and by
 *    email, never a text — and that their free days to collect do not run while it is closed (UnclaimedService passes a shop closed now
 *    by, as it passes a shop that said "Close for now").
 *  - A closure over: the days it covered are given to those parcels' free days (or to the days before their holding is charged), and
 *    their receivers told how many — the same fields every reader keys off (ParcelService.giveClosedTimeBack).
 *  - A shop whose hours are below a shop's least: told on its bell, once for those hours, its hours a tap away. Never closed by itself;
 *    its country's vetting staff read it on their list and are told by their notices (shopHoursWatch).
 */
@Injectable()
export class ShopHoursService {
  private readonly logger = new Logger(ShopHoursService.name);

  constructor(
    private readonly agents: AgentService,
    private readonly parcels: ParcelService,
    private readonly persons: PersonService,
    private readonly notifications: NotificationService,
    @Optional() private readonly mail?: MailService,
  ) {
    agents.registerOnClosure((did, closure, how, before) => this.tellShelf(did, closure, how, before));
    // 2026-12-16 — a parcel on its way whose plan comes to say a date its shop is closed on: its receiver told, once per closure.
    parcels.registerOnPlan((p) => this.tellPlanned(p));
  }

  /**
   * 2026-12-16 — A PLAN MADE, OR MADE AGAIN, FOR A PARCEL ON ITS WAY, SAYING A DATE ITS SHOP WILL BE CLOSED ON: its receiver is told, as
   * the receivers of parcels on their way are told when the closure is planned (a parcel with no plan date then was not) — by bell and
   * email, never a text — once per closure, whichever told first. Answers whether they were told.
   */
  tellPlanned(p: Parcel, now: number = Date.now()): boolean {
    if (!p.destAgentDid || !ON_THE_WAY.includes(p.status)) return false;
    const due = dueAt(p);
    if (due === undefined) return false;
    const shop = this.agents.find(p.destAgentDid);
    const zone = shop ? this.agents.clockOf(shop, now) : undefined;
    const closure = shop ? closureAt(shop.closures, due, zone) : undefined;
    if (!shop || !closure || !closureLive(closure, now, zone) || p.closureToldFor?.includes(closure.closureId)) return false;
    const from = closure.from;
    const to = lastDayOf(closure, zone);
    this.parcels.noteClosureTold(p, closure.closureId);
    this.tellReceiver(p, shop.shopName, said('shopHours.closure.title', { shop: shop.shopName, from: daySaid(from), to: daySaid(to) }), said('shopHours.closureOnWay.body', { shop: shop.shopName, from: daySaid(from), to: daySaid(to) }), { from, to, onTheWay: true });
    return true;
  }

  /** One receiver told of a closure on their bell (their parcel opens in one tap) and by email where a store gave an address. */
  private tellReceiver(p: Parcel, shop: string, title: Said, body: Said, mail: { from?: string; to?: string; calledOff?: boolean; onTheWay?: boolean }): boolean {
    const person = this.receiverOf(p);
    if (person) {
      void this.notifications.notify(person, { kind: 'parcel_shop_closure', ...noticeOf(title, body), link: `/?parcel=${p.parcelId}`, tag: `shop-closure:${p.parcelId}`, data: { parcelId: p.parcelId } }).catch(() => undefined);
    }
    if (this.mail && p.buyerEmail?.trim()) {
      void this.mail
        .send('shop-closed-dates', { address: p.buyerEmail, ...(p.buyerLang ? { lang: p.buyerLang } : {}), ...inCountry(this.agents.find?.(p.destAgentDid ?? '')?.country) }, { shop, ...mail, openUrl: `${appUrl('send')}?parcel=${encodeURIComponent(p.parcelId)}` })
        .catch(() => undefined);
    }
    return Boolean(person);
  }

  /** The parcels on a shop's shelf now. */
  private shelfOf(did: string): Parcel[] {
    return this.parcels.list().filter((p) => p.destAgentDid === did && ON_THE_SHELF.includes(p.status));
  }

  /**
   * 2026-12-16 — the parcels on their way to a shop that are due there while a closure covers it: what their receivers are told of (the
   * closure as it was planned, where it was changed or called off — those are the receivers told of it then).
   */
  private onTheWayInto(did: string, closure: ShopClosure): Parcel[] {
    const shop = this.agents.find(did);
    const s = closureSpan(closure, shop ? this.agents.clockOf(shop) : undefined);
    if (!s) return [];
    return this.parcels.list().filter((p) => {
      if (p.destAgentDid !== did || !ON_THE_WAY.includes(p.status)) return false;
      const due = dueAt(p);
      return due !== undefined && s.start <= due && due < s.end;
    });
  }

  /**
   * The receivers of its shelf, told of a closure planned, changed or called off: one notice for each receiver (its parcel opens in one
   * tap), one email to each address a store gave. 2026-12-16 — and the receivers of the parcels still on their way there that are due
   * while it is closed, by the same bell and email, never a text: said that such a parcel goes to an open shop near it instead (the
   * shop's closure is a closed door to the driver who brings it, ShopChoiceService). Answers how many were told.
   */
  tellShelf(did: string, closure: ShopClosure, how: 'planned' | 'shortened' | 'calledOff', before?: ShopClosure): number {
    const shop = this.agents.find(did);
    if (!shop) return 0;
    const from = closure.from;
    const to = lastDayOf(closure, this.agents.clockOf(shop));
    // Called off after it started: the shop is open now; the days it was closed are given back when the sweep sees it over.
    const calledOff = how === 'calledOff';
    const title: Said = calledOff ? said('shopHours.closureCalledOff.title', { shop: shop.shopName }) : how === 'shortened' ? said('shopHours.closureChanged.title', { shop: shop.shopName, from: daySaid(from), to: daySaid(to) }) : said('shopHours.closure.title', { shop: shop.shopName, from: daySaid(from), to: daySaid(to) });
    const body: Said = calledOff ? said('shopHours.closureCalledOff.body', { shop: shop.shopName }) : how === 'shortened' ? said('shopHours.closureChanged.body', { shop: shop.shopName, from: daySaid(from), to: daySaid(to) }) : said('shopHours.closure.body', { shop: shop.shopName, from: daySaid(from), to: daySaid(to) });
    // On their way: due while it is closed — as planned, or as it stood before it was changed or called off.
    const wayBody: Said = calledOff ? said('shopHours.closureCalledOffOnWay.body', { shop: shop.shopName }) : how === 'shortened' ? said('shopHours.closureChangedOnWay.body', { shop: shop.shopName, from: daySaid(from), to: daySaid(to) }) : said('shopHours.closureOnWay.body', { shop: shop.shopName, from: daySaid(from), to: daySaid(to) });
    const shelf = this.shelfOf(did).map((p) => ({ p, onTheWay: false }));
    const shelved = new Set(shelf.map((x) => x.p.parcelId));
    const coming = this.onTheWayInto(did, before ?? closure)
      .filter((p) => !shelved.has(p.parcelId))
      .map((p) => ({ p, onTheWay: true }));
    const people = new Set<string>();
    const mailed = new Set<string>();
    let told = 0;
    for (const { p, onTheWay } of [...shelf, ...coming]) {
      // 2026-12-16 — told of this closure on its way: a plan made again later inside it says nothing more (tellPlanned).
      if (onTheWay && !calledOff) this.parcels.noteClosureTold(p, closure.closureId);
      const person = this.receiverOf(p);
      if (person && !people.has(person)) {
        people.add(person);
        void this.notifications.notify(person, { kind: 'parcel_shop_closure', ...noticeOf(title, onTheWay ? wayBody : body), link: `/?parcel=${p.parcelId}`, tag: `shop-closure:${p.parcelId}`, data: { parcelId: p.parcelId } }).catch(() => undefined);
        told += 1;
      }
      const address = p.buyerEmail?.trim().toLowerCase();
      if (this.mail && address && !mailed.has(address)) {
        mailed.add(address);
        void this.mail
          .send('shop-closed-dates', { address: p.buyerEmail!, ...(p.buyerLang ? { lang: p.buyerLang } : {}), ...inCountry(shop.country) }, { shop: shop.shopName, ...(calledOff ? { calledOff: true } : { from, to }), ...(onTheWay ? { onTheWay: true } : {}), openUrl: `${appUrl('send')}?parcel=${encodeURIComponent(p.parcelId)}` })
          .catch(() => undefined);
      }
    }
    return told;
  }

  private receiverOf(p: Parcel): string | undefined {
    try {
      return accountFor<{ personDid: string }>(this.parcels.receiverOf(p), this.persons)?.personDid;
    } catch {
      return undefined;
    }
  }

  /**
   * Every closure that is over and whose days were not yet given: the days it covered added to the free days of each parcel on the shelf
   * (ParcelService.giveClosedTimeBack, the clock of "Close for now"), its receiver told how many. Answers how many parcels were given days.
   */
  giveDaysBack(now: number = Date.now()): number {
    let given = 0;
    for (const shop of this.agents.list()) {
      for (const c of shop.closures ?? []) {
        if (c.timeGivenAt) continue;
        const s = closureSpan(c, this.agents.clockOf(shop, now));
        if (!s || s.end > now) continue;
        for (const p of this.shelfOf(shop.did)) {
          const ms = this.parcels.giveClosedTimeBack(p.parcelId, s.start, s.end);
          if (ms <= 0) continue;
          given += 1;
          const person = this.receiverOf(p);
          if (!person) continue;
          const days = Math.max(1, Math.ceil(ms / DAY_MS - 0.01));
          void this.notifications
            .notify(person, { kind: 'parcel_shop_closure', ...noticeOf(said('shopHours.closureOver.title', { shop: shop.shopName }), said('shopHours.closureOver.body', { shop: shop.shopName, days })), link: `/?parcel=${p.parcelId}`, tag: `shop-closure:${p.parcelId}`, data: { parcelId: p.parcelId } })
            .catch(() => undefined);
        }
        this.agents.noteClosureTimeGiven(shop.did, c.closureId, now);
      }
    }
    return given;
  }

  /** Every approved shop whose hours are below the least, told once for those hours. Answers how many were told. */
  tellHoursShort(): number {
    let told = 0;
    for (const shop of this.agents.hoursShort()) {
      const key = hoursKey(shop);
      if (shop.hoursShortToldFor === key) continue;
      this.agents.noteHoursShortTold(shop.did, key);
      void this.notifications
        .notify(shop.did, {
          kind: 'shop_hours',
          ...noticeOf(said('shopHours.short.title'), said('shopHours.short.body', { days: MIN_OPEN_DAYS, hours: MIN_DAY_HOURS, has: fullDaysOf(shop.openingHours) })),
          link: '/?go=hours',
          tag: `shop-hours:${shop.did}`,
          data: { shopDid: shop.did },
        })
        .catch(() => undefined);
      told += 1;
    }
    return told;
  }

  /** One pass: days given back for closures over, shops below the least told. */
  sweep(now: number = Date.now()): { given: number; told: number } {
    let given = 0;
    let told = 0;
    try {
      given = this.giveDaysBack(now);
    } catch (err) {
      this.logger.warn(`closure days not given back: ${(err as Error).message}`);
    }
    try {
      told = this.tellHoursShort();
    } catch (err) {
      this.logger.warn(`shops below the hours not told: ${(err as Error).message}`);
    }
    // After the days were given back: a closure over CLOSURE_KEPT_DAYS ago is forgotten, its reason with it (Your data).
    try {
      this.agents.forgetOldClosures(now);
    } catch (err) {
      this.logger.warn(`old closures not forgotten: ${(err as Error).message}`);
    }
    return { given, told };
  }

  /** The rows vetting staff read (GET sbg/shop-hours-watch). */
  watch(now: number = Date.now()): ShopHoursWatchRow[] {
    return shopHoursWatch(this.agents, now);
  }
}

/** Often enough that a closure's last day is followed within the hour by its days given back; the sweep itself is cheap. */
const SWEEP_MS = 15 * 60 * 1000;

/** The clock of ShopHoursService, kept apart so that a test building the service never starts one. */
@Injectable()
export class ShopHoursSweeper implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(ShopHoursSweeper.name);
  private timer?: ReturnType<typeof setInterval>;

  constructor(private readonly hours: ShopHoursService) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => {
      try {
        this.hours.sweep();
      } catch (err) {
        this.logger.warn(`the shop hours sweep did not run: ${(err as Error).message}`);
      }
    }, SWEEP_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }
}
