import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { AgentService } from './agent.service';
import { fleetNumbersOn, townMergesOf, townStandingOn } from './country-checklist';
import { DispatchService } from './dispatch.service';
import { DriverService } from './driver.service';
import { cityOfPlace } from './fact-days';
import { townNamed } from './figures';
import { clocksOfCountry } from './fleet-clock';
import { FleetManagerService } from './fleet-manager.service';
import { MdpService } from './mdp.service';
import { MerchantRatingService } from './merchant-rating.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { ParcelService } from './parcel.service';
import { RatingService } from './rating.service';
import { VendorService } from './vendor.service';
import { actsOfLoad, actsOfParcel, clockReader, crewId, mergedMonth, numbersOf, numbersPeriod, rollWork, sameMonth, standingsOf, sumBetween, workDaysFrom, workFrom, workKey, type NumbersPeriod, type StandingRow, type WorkAct, type WorkMonth } from './work-days';
import { NUMBERS_LIMITS, WORK_KINDS, type CrewNumbers, type NumbersRating, type NumbersStanding, type NumbersView, type WorkKind, type WorkOwner } from './work-days.types';

/** How often the work is counted again: hourly, as the facts are. */
export const WORK_SWEEP_MS = 60 * 60 * 1000;
/** Months past the kept ones that a day's whole count looks for and deletes: a year of them, so one that was missed goes with the next. */
const FORGET_BACK = 12;

/** The month `n` before (or, below nought, after) this one, both YYYY-MM. */
export function monthBack(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 - n, 1)).toISOString().slice(0, 7);
}

/** The first day of the oldest month kept on this day: thirteen whole months, and the one running. */
export const keptSince = (today: string): string => `${monthBack(today.slice(0, 7), NUMBERS_LIMITS.keptMonths)}-01`;

/**
 * 2026-12-27 — EACH ONE'S OWN WORK, KEPT (work-days.ts says what is counted, and what is not). One record per party per month in
 * `work-months`, read back by its key, so no answer ever goes through the others'.
 *
 * TWO KINDS OF RUN, as the facts have: the first of a UTC day, and the first after a start, works out the whole window; every other hour
 * only yesterday and today, from the hand-overs of those days alone (ParcelService.workedOn, DispatchService.deliveredOn: indexes).
 *
 * KEPT thirteen months beside the running one, then deleted, and deleted with its owner's account. A month over for sixty days leaves
 * memory for the archive, so what a thousand drivers did last spring costs the server nothing.
 *
 * SLICE 2. A fleet's month, and one per driver of it (`crew`), count from the day this was first counted. WHERE EACH STANDS is worked out
 * on the day's whole run and held in memory alone: nobody's standing is written down, and yesterday's cannot be looked up.
 */
@Injectable()
export class WorkDaysService {
  private readonly months = new PersistentMap<string, WorkMonth>('work-months');
  private readonly archiving = this.months.archiveWhen((m) => Date.parse(`${monthBack(m.month, -1)}-01T00:00:00Z`));
  /** The first day ever counted on this server: nothing before it is a nought. */
  private readonly since = new PersistentMap<string, { from: string }>('work-months-since');
  /** The drivers ever counted for a fleet: whose rows go when the fleet, or the driver, does. */
  private readonly crews = new PersistentMap<string, { drivers: string[] }>('work-crews');
  private standings = new Map<string, NumbersStanding>();
  /** The town each driver brought most to lately, worked out with where they stand: a driver has no address of ours. */
  private driversIn = new Map<string, { country: string; town: string }>();
  private wholeOn?: string;

  constructor(
    private readonly parcels: ParcelService,
    private readonly dispatch: DispatchService,
    private readonly drivers: DriverService,
    private readonly agents: AgentService,
    @Optional() private readonly fleets?: FleetManagerService,
    @Optional() private readonly ratings?: RatingService,
    @Optional() private readonly mdps?: MdpService,
    @Optional() private readonly vendors?: VendorService,
    @Optional() private readonly merchants?: MerchantRatingService,
  ) {}

  /** Count again, and write the months that changed: how many. */
  sweep(now: number = Date.now(), whole?: boolean): number {
    const today = new Date(now).toISOString().slice(0, 10);
    const all = whole || this.wholeOn !== today;
    const from = workFrom(now, all);
    const days = workDaysFrom(from, now);
    const parcels = all ? this.parcels.list() : this.parcels.workedOn(days);
    const loads = this.dispatch.deliveredOn(days);
    if (!this.since.has('fleets')) this.since.set('fleets', { from: today });
    this.drivers.noteFleets?.(now);
    const clocks = new Map<string, string>();
    const zoneOf = (kind: WorkOwner, id: string): string => {
      const key = `${kind}|${id}`;
      let zone = clocks.get(key);
      if (!zone) clocks.set(key, (zone = this.zoneOf(kind, id, now)));
      return zone;
    };
    const hubOf = this.hubsNamed();
    const crews = new Map<string, Set<string>>();
    const places = new Map<string, Map<string, number>>();
    const drivers = this.drivers;
    const one = function* (a: WorkAct): Generator<WorkAct> {
      if (a.kind === 'hub') {
        // A hub's custody is written under its name (parcel.service.ts): counted for the one hub that name is.
        const id = hubOf(a.id);
        if (id) yield { ...a, id };
        return;
      }
      yield a;
      if (a.kind !== 'driver') return;
      if (a.place) {
        const of = places.get(a.id) ?? places.set(a.id, new Map()).get(a.id)!;
        of.set(a.place, (of.get(a.place) ?? 0) + 1);
      }
      const fleet = drivers.fleetAt?.(a.id, a.at);
      if (!fleet) return;
      (crews.get(fleet) ?? crews.set(fleet, new Set()).get(fleet)!).add(a.id);
      yield { ...a, kind: 'fleet', id: fleet };
      yield { ...a, kind: 'crew', id: crewId(fleet, a.id) };
    };
    const acts = function* (): Generator<WorkAct> {
      for (const p of parcels) for (const a of actsOfParcel(p)) yield* one(a);
      for (const f of loads) for (const a of actsOfLoad(f)) yield* one(a);
    };
    const built = rollWork(acts(), from, zoneOf);
    for (const [fleet, found] of crews) {
      const known = this.crews.get(fleet)?.drivers ?? [];
      const more = [...found].filter((d) => !known.includes(d));
      if (more.length) this.crews.set(fleet, { drivers: [...known, ...more] });
    }
    // …and the months kept with a day in the window that now has nothing in it (a hand-over taken back): worked out again too.
    const keys = new Set([...built.keys(), ...[...this.months.values()].filter((m) => m.month >= from.slice(0, 7)).map((m) => workKey(m.kind, m.id, m.month))]);
    const changed: Array<[string, WorkMonth]> = [];
    for (const key of keys) {
      const kept = this.months.get(key);
      const next = mergedMonth(kept, built.get(key), from);
      if (next && !sameMonth(kept, next)) changed.push([key, next]);
    }
    if (changed.length) this.months.setMany(changed);
    if (!this.since.has('since')) this.since.set('since', { from });
    if (all) {
      this.wholeOn = today;
      this.forgetOld(today);
      this.standings = this.stand(places, today, now);
    }
    return changed.length;
  }

  /** One's own numbers for the week, month or year holding `at` (today where none is given). */
  numbers(kind: WorkKind, id: string, ask: { period?: string; at?: string } = {}, now: number = Date.now()): NumbersView {
    const zone = this.zoneOf(kind, id, now);
    const today = clockReader()(now, zone).day;
    const period = numbersPeriod(ask.period, ask.at, today);
    if (!period || period.from > today) throw refused('VALIDATION_FAILED', said('refuse.numbers.badPeriod'), { field: 'period' });
    const rating = this.ratingOf(kind, id);
    const standing = this.standings.get(`${kind}|${id}`);
    const seenBy = kind === 'driver' ? this.officeSeeing(id) : undefined;
    return {
      ...numbersOf(kind, period, today, zone, (month) => this.months.get(workKey(kind, id, month)), this.countedFrom(kind, id, today)),
      ...(rating ? { rating } : {}),
      // Asked again here: a country that turned it off this morning shows none this afternoon.
      ...(standing && townStandingOn(standing.country) ? { standing } : {}),
      ...(seenBy ? { seenBy } : {}),
      ...(kind === 'fleet' && this.crewShown(id) ? { crew: this.crewOf(id, period) } : {}),
    };
  }

  /** A fleet's drivers of today, by name: what each did for it in the period. What those who left did is in the fleet's own sum. */
  private crewOf(fleetDid: string, period: NumbersPeriod): CrewNumbers[] {
    return this.drivers
      .list({ managerDid: fleetDid })
      .map((d) => {
        const rating = this.ratingOf('driver', d.did);
        return { did: d.did, name: d.displayName, ...sumBetween('crew', (month) => this.months.get(workKey('crew', crewId(fleetDid, d.did), month)), period.from, period.to), ...(rating ? { rating } : {}) };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  private crewShown(fleetDid: string): boolean {
    return fleetNumbersOn(this.drivers.countryOfOffice(fleetDid));
  }

  /** The company whose office reads what this driver does for it. */
  private officeSeeing(did: string): string | undefined {
    const fleet = this.drivers.find(did)?.managerDid;
    return fleet && this.crewShown(fleet) ? this.fleets?.get(fleet).companyName : undefined;
  }

  private ratingOf(kind: WorkKind, id: string): NumbersRating | undefined {
    const r =
      kind === 'driver'
        ? this.ratings?.driverRating(id)
        : kind === 'shop'
          ? this.ratings?.agentRating(id)
          : kind === 'fleet'
            ? this.ratings?.fleetRating(id, this.drivers.list({ managerDid: id }).map((d) => d.did))
            : kind === 'store'
              ? this.merchants?.ratingOf(id)
              : undefined;
    return r?.count ? { average: r.average, count: r.count, isNew: r.isNew } : undefined;
  }

  /** A hub by its id, or by a name that only one hub has: what a parcel's custody is written under. */
  private hubsNamed(): (written: string) => string | undefined {
    const by = new Map<string, string | undefined>();
    for (const h of this.mdps?.list() ?? []) by.set(h.name, by.has(h.name) ? undefined : h.mdpId);
    for (const h of this.mdps?.list() ?? []) by.set(h.mdpId, h.mdpId);
    return (written) => by.get(written);
  }

  /**
   * WHERE EVERY DRIVER AND SHOP STANDS TODAY (work-days.ts standingsOf): a driver by the promised work of the last weeks they brought on
   * time, in the town they brought most to; a shop by its customers' stars. Not worked out for a country that turned it off.
   */
  private stand(places: ReadonlyMap<string, ReadonlyMap<string, number>>, today: string, now: number): Map<string, NumbersStanding> {
    const towns = new Map<string, { country: string; town: string } | undefined>();
    const townOf = (shopDid: string): { country: string; town: string } | undefined => {
      if (!towns.has(shopDid)) {
        const shop = this.agents.find(shopDid);
        const country = shop ? this.agents.countryOf(shop) : undefined;
        towns.set(shopDid, shop && country ? { country, town: townNamed(country, cityOfPlace(shop, country), townMergesOf(country)) } : undefined);
      }
      return towns.get(shopDid);
    };
    const day = (n: number): string => new Date(now - n * 86_400_000).toISOString().slice(0, 10);
    const drivers: StandingRow[] = [];
    this.driversIn = new Map();
    for (const d of this.drivers.list()) {
      const most = [...(places.get(d.did) ?? [])].sort((a, b) => b[1] - a[1])[0]?.[0];
      const town = most && townOf(most);
      if (town) this.driversIn.set(d.did, town);
      const { timed = 0, onTime = 0 } = sumBetween('driver', (month) => this.months.get(workKey('driver', d.did, month)), day(7 * NUMBERS_LIMITS.busyWeeks), today).parts;
      if (timed < NUMBERS_LIMITS.standWork) continue;
      const at = town || { country: this.drivers.homeCountryOf(d.did) ?? '', town: '' };
      if (at.country && townStandingOn(at.country)) drivers.push({ id: `driver|${d.did}`, ...at, value: onTime / timed });
    }
    const shops: StandingRow[] = [];
    for (const a of this.agents.list()) {
      const rating = a.hubCounterOf ? undefined : this.ratingOf('shop', a.did);
      const at = rating && rating.count >= NUMBERS_LIMITS.standRatings ? townOf(a.did) : undefined;
      if (at && townStandingOn(at.country)) shops.push({ id: `shop|${a.did}`, ...at, value: rating!.average });
    }
    return new Map([...standingsOf('onTime', drivers), ...standingsOf('rating', shops)]);
  }

  /** The town a driver brought most to lately, or nothing: used to count where our apps give trouble (use-days.service.ts), never shown of one. */
  townOfDriver(did: string): { country: string; town: string } | undefined {
    return this.driversIn.get(did);
  }

  driverTowns(): Array<{ country: string; town: string }> {
    return [...this.driversIn.values()];
  }

  /** Everything counted of one party, gone: its owner closed the account. A driver's lines in every fleet's list go too. */
  forget(id: string, now: number = Date.now()): void {
    const month = new Date(now + 86_400_000).toISOString().slice(0, 7);
    const drop = (kind: WorkOwner, of: string): void => {
      for (let n = 0; n <= NUMBERS_LIMITS.keptMonths + FORGET_BACK; n += 1) this.months.delete(workKey(kind, of, monthBack(month, n)));
    };
    this.driversIn.delete(id);
    for (const kind of WORK_KINDS) {
      drop(kind, id);
      this.standings.delete(`${kind}|${id}`);
    }
    for (const [fleet, crew] of [...this.crews.entries()]) {
      if (fleet === id) {
        for (const d of crew.drivers) drop('crew', crewId(fleet, d));
        this.crews.delete(fleet);
      } else if (crew.drivers.includes(id)) {
        drop('crew', crewId(fleet, id));
        this.crews.set(fleet, { drivers: crew.drivers.filter((d) => d !== id) });
      }
    }
  }

  /** The first day this party could have been counted on: when it joined, when counting began, and never past what is kept. */
  private countedFrom(kind: WorkKind, id: string, today: string): string {
    const joined = this.joinedAt(kind, id)?.slice(0, 10) ?? '';
    return [joined, this.since.get(kind === 'fleet' ? 'fleets' : 'since')?.from ?? today, keptSince(today)].sort().pop()!;
  }

  private joinedAt(kind: WorkKind, id: string): string | undefined {
    if (kind === 'driver') return this.drivers.find(id)?.createdAt;
    if (kind === 'shop') return this.agents.find(id)?.createdAt;
    if (kind === 'hub') return this.mdps?.find(id)?.createdAt;
    if (kind === 'store') return this.vendors?.has(id) ? this.vendors.get(id).createdAt : undefined;
    return this.fleets?.get(id).createdAt;
  }

  /** The clock a party's day is read on: a shop's or a hub's own, a fleet's for its drivers too, else their country's; UTC where none can be said. */
  private zoneOf(kind: WorkOwner, id: string, now: number): string {
    if (kind === 'hub') {
      const hub = this.mdps?.find(id);
      return (hub && this.mdps?.clockOfHub(hub, now)) ?? 'UTC';
    }
    if (kind === 'store') return (this.vendors?.has(id) && this.onlyClockOf(this.vendors.get(id).country, now)) || 'UTC';
    if (kind === 'fleet' || kind === 'crew') return this.fleets?.zoneOf(id.split('~')[0], now) || 'UTC';
    if (kind === 'shop') {
      const shop = this.agents.find(id);
      return (shop && this.agents.clockOf(shop, now)) ?? 'UTC';
    }
    const driver = this.drivers.find(id);
    return (driver?.managerDid && this.fleets?.zoneOf(driver.managerDid, now)) || (driver && this.onlyClockOf(this.drivers.homeCountryOf(id), now)) || 'UTC';
  }

  /** A country's clock where it keeps one; a country with several is not guessed at. */
  private onlyClockOf(country: string | undefined, now: number): string | undefined {
    const kept = clocksOfCountry(country, now);
    return kept.length === 1 ? kept[0] : undefined;
  }

  private forgetOld(today: string): void {
    const oldest = keptSince(today).slice(0, 7);
    const parties: Array<[WorkOwner, string]> = [
      ...this.drivers.list().map((d): [WorkOwner, string] => ['driver', d.did]),
      ...this.agents.list().map((a): [WorkOwner, string] => ['shop', a.did]),
      ...(this.mdps?.list() ?? []).map((h): [WorkOwner, string] => ['hub', h.mdpId]),
      ...(this.vendors?.list() ?? []).map((v): [WorkOwner, string] => ['store', v.vendorId]),
      ...(this.fleets?.list() ?? []).map((f): [WorkOwner, string] => ['fleet', f.did]),
      ...[...this.crews.entries()].flatMap(([fleet, c]) => c.drivers.map((d): [WorkOwner, string] => ['crew', crewId(fleet, d)])),
    ];
    for (const [kind, id] of parties) {
      for (let n = 1; n <= FORGET_BACK; n += 1) {
        const key = workKey(kind, id, monthBack(oldest, n));
        if (this.months.has(key)) this.months.delete(key);
      }
    }
  }
}

/** The work counted hourly, two minutes after a start (the facts go first); under jest nothing ticks: a test counts when it means to. */
@Injectable()
export class WorkDaysSweeper implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(WorkDaysSweeper.name);
  private timer?: ReturnType<typeof setInterval>;

  constructor(private readonly work: WorkDaysService) {}

  onApplicationBootstrap(): void {
    if (process.env.JEST_WORKER_ID) return;
    this.timer = setInterval(() => this.run(), WORK_SWEEP_MS);
    this.timer.unref?.();
    setTimeout(() => this.run(), 120_000).unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private run(): void {
    try {
      this.work.sweep();
    } catch (err) {
      this.logger.warn(`the work of each driver, shop, hub, store and fleet was not counted: ${(err as Error).message}`);
    }
  }
}
