import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { AgentService } from './agent.service';
import { DispatchService } from './dispatch.service';
import { DriverService } from './driver.service';
import { clocksOfCountry } from './fleet-clock';
import { FleetManagerService } from './fleet-manager.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { ParcelService } from './parcel.service';
import { RatingService } from './rating.service';
import { actsOfLoad, actsOfParcel, clockReader, mergedMonth, numbersOf, numbersPeriod, rollWork, sameMonth, workDaysFrom, workFrom, workKey, type WorkAct, type WorkMonth } from './work-days';
import { NUMBERS_LIMITS, type NumbersView, type WorkKind } from './work-days.types';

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
 */
@Injectable()
export class WorkDaysService {
  private readonly months = new PersistentMap<string, WorkMonth>('work-months');
  private readonly archiving = this.months.archiveWhen((m) => Date.parse(`${monthBack(m.month, -1)}-01T00:00:00Z`));
  /** The first day ever counted on this server: nothing before it is a nought. */
  private readonly since = new PersistentMap<string, { from: string }>('work-months-since');
  private wholeOn?: string;

  constructor(
    private readonly parcels: ParcelService,
    private readonly dispatch: DispatchService,
    private readonly drivers: DriverService,
    private readonly agents: AgentService,
    @Optional() private readonly fleets?: FleetManagerService,
    @Optional() private readonly ratings?: RatingService,
  ) {}

  /** Count again, and write the months that changed: how many. */
  sweep(now: number = Date.now(), whole?: boolean): number {
    const today = new Date(now).toISOString().slice(0, 10);
    const all = whole || this.wholeOn !== today;
    const from = workFrom(now, all);
    const days = workDaysFrom(from, now);
    const parcels = all ? this.parcels.list() : this.parcels.workedOn(days);
    const loads = this.dispatch.deliveredOn(days);
    const clocks = new Map<string, string>();
    const zoneOf = (kind: WorkKind, id: string): string => {
      const key = `${kind}|${id}`;
      let zone = clocks.get(key);
      if (!zone) clocks.set(key, (zone = this.zoneOf(kind, id, now)));
      return zone;
    };
    const acts = function* (): Generator<WorkAct> {
      for (const p of parcels) yield* actsOfParcel(p);
      for (const f of loads) yield* actsOfLoad(f);
    };
    const built = rollWork(acts(), from, zoneOf);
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
    }
    return changed.length;
  }

  /** A driver's or a shop's own numbers for the week, month or year holding `at` (today where none is given). */
  numbers(kind: WorkKind, id: string, ask: { period?: string; at?: string } = {}, now: number = Date.now()): NumbersView {
    const zone = this.zoneOf(kind, id, now);
    const today = clockReader()(now, zone).day;
    const period = numbersPeriod(ask.period, ask.at, today);
    if (!period || period.from > today) throw refused('VALIDATION_FAILED', said('refuse.numbers.badPeriod'), { field: 'period' });
    const rating = kind === 'driver' ? this.ratings?.driverRating(id) : this.ratings?.agentRating(id);
    return {
      ...numbersOf(kind, period, today, zone, (month) => this.months.get(workKey(kind, id, month)), this.countedFrom(kind, id, today)),
      ...(rating?.count ? { rating: { average: rating.average, count: rating.count, isNew: rating.isNew } } : {}),
    };
  }

  /** Everything counted of one party, gone: its owner closed the account. */
  forget(id: string, now: number = Date.now()): void {
    const month = new Date(now + 86_400_000).toISOString().slice(0, 7);
    for (const kind of ['driver', 'shop'] as const) for (let n = 0; n <= NUMBERS_LIMITS.keptMonths + FORGET_BACK; n += 1) this.months.delete(workKey(kind, id, monthBack(month, n)));
  }

  /** The first day this party could have been counted on: when it joined, when counting began, and never past what is kept. */
  private countedFrom(kind: WorkKind, id: string, today: string): string {
    const joined = (kind === 'driver' ? this.drivers.find(id)?.createdAt : this.agents.find(id)?.createdAt)?.slice(0, 10) ?? '';
    return [joined, this.since.get('since')?.from ?? today, keptSince(today)].sort().pop()!;
  }

  /** The clock a party's day is read on: a shop's own, a fleet driver's fleet's, else their country's; UTC where none can be said. */
  private zoneOf(kind: WorkKind, id: string, now: number): string {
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
    const parties: Array<[WorkKind, string]> = [...this.drivers.list().map((d): [WorkKind, string] => ['driver', d.did]), ...this.agents.list().map((a): [WorkKind, string] => ['shop', a.did])];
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
      this.logger.warn(`the work of drivers and shops was not counted: ${(err as Error).message}`);
    }
  }
}
