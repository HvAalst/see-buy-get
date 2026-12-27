import { offsetAt } from './fleet-clock';
import { weekStartOf } from './figures';
import { archiveAgeMs } from '../../foundation/store/persistent-map';
import type { Freight } from './dispatch.types';
import type { Parcel } from './pudo.types';
import { MDP_DWELL_H } from './pudo.config';
import { minutesBetween as minutes } from './parcel-turn';
import { NUMBERS_LIMITS, type NumbersBusy, type NumbersPeriodKind, type NumbersStanding, type NumbersView, type NumbersYear, type StandingMeasure, type StandingQuarter, type WorkKind, type WorkMeasure, type WorkOwner } from './work-days.types';

/**
 * 2026-12-27 — EACH ONE'S OWN WORK, COUNTED PER DAY (the owner: "like Spotify, I want the user to know in an overview how many parcels they
 * delivered and when they got busy or slowed down"; analytics.html, slice 1). Beside the store of facts (fact-days.ts), which holds no
 * people: this one holds one record per party per month, read by that party alone.
 *
 * WHAT IS COUNTED is what the records already say, nothing asked of a phone: the chain of custody of each parcel (who handed what over,
 * and when), and a load's delivery. A driver's work is a parcel handed on to a shop, a hub or a receiver, and a load delivered. A shop's is
 * a parcel taken in from its sender, one that arrived, and one handed out.
 *
 * QUALITY, NEVER SPEED (the owner, 2026-12-27: "quality is better and so is on time"). No duration of a driver's is kept or shown: a count of
 * minutes rewards driving fast. On time is measured against a promise made before the work began:
 *   - a parcel: the time frozen on it when it was taken in (JourneyPlan.pickupReadyAt), and only where the driver was given it BEFORE that
 *     time. One already late when it was handed to them is nobody's lateness of theirs, and is left out;
 *   - a load: the day, and the hours, its receiver was promised (Freight.deliveryTiming). One with neither is left out.
 *
 * SLICE 2 — the same for a sort hub, a store and a fleet. A FLEET'S numbers are what its drivers did FOR IT: each piece of
 * work by the fleet its driver was in at that moment (DriverService.fleetAt), so nobody brings what they did for one office to the next. WHERE ONE STANDS (standingsOf) is a quarter among those of the same town, shown to that one alone and kept nowhere.
 *
 * ON THE PARTY'S OWN CLOCK: a day and an hour are the ones their own clock showed, so "Friday at five" is their Friday at five.
 *
 * BUILT BY A SWEEP, IDEMPOTENT, as the facts are: the days of the window are worked out again from the records and written where they
 * changed. A day out of the window keeps what it was: its records may be archived by now. Production starts from zero: no backfill.
 */

/** One day of one party's work: its counts, and how many fell in each hour (`h`, by the hour of its clock). Nothing is zero: it is absent. */
export type WorkDay = Partial<Record<WorkMeasure, number>> & { h?: Record<string, number> };

/** A party's month, as kept: `YYYY-MM`, and its days by their number (`01` to `31`). */
export interface WorkMonth {
  kind: WorkOwner;
  id: string;
  month: string;
  days: Record<string, WorkDay>;
}

/** One act of work: whose, when, what it adds, and how much of it is the work the busy hours are drawn from. */
export interface WorkAct {
  kind: WorkOwner;
  id: string;
  at: number;
  add: Partial<Record<WorkMeasure, number>>;
  busy: number;
  /** A driver's: the shop it was brought to, or whose town its receiver is in — for the town they work in most. */
  place?: string;
}

/** What a party's headline number adds up: a driver's hand-overs, a shop's parcels over the counter (the public's, never a driver's). */
export const HEADLINE: Record<WorkOwner, readonly WorkMeasure[]> = {
  driver: ['parcels', 'loads'],
  shop: ['takenIn', 'handedOut'],
  hub: ['arrived', 'sentOn'],
  store: ['handedIn'],
  fleet: ['parcels', 'loads'],
  crew: ['parcels', 'loads'],
};

/** Sent on from a hub within the hours after which staff are told that a parcel stands still there. */
export const HUB_WITHIN_H = MDP_DWELL_H;
/** Handed in within a day of its sale: the same day the store's public page counts by (merchant-rating.service.ts). */
export const STORE_WITHIN_H = 24;

/** One driver's work for one fleet: whose month it is. */
export const crewId = (fleetDid: string, driverDid: string): string => `${fleetDid}~${driverDid}`;

const DAY = 86_400_000;
const time = (iso: string | undefined): number => Date.parse(iso ?? '');

/** THE WORK A PARCEL'S CHAIN OF CUSTODY SHOWS, each hand-over once. A test parcel is counted nowhere. */
export function actsOfParcel(p: Pick<Parcel, 'custody' | 'plan' | 'destAgentDid' | 'doorLoad' | 'test' | 'birthplace' | 'acceptedAt' | 'vendorId' | 'returnOf' | 'buyerReturnOf' | 'status' | 'scans'>): WorkAct[] {
  if (p.test) return [];
  const legs = p.custody ?? [];
  const promised = time(p.plan?.pickupReadyAt);
  const acts: WorkAct[] = [];
  legs.forEach((leg, i) => {
    const before = legs[i - 1];
    const next = legs[i + 1];
    const from = time(leg.from);
    const to = time(leg.to);
    if (leg.holderKind === 'driver' && next && Number.isFinite(to)) {
      // Handed on to a shop, a hub or a receiver. To another driver (a vehicle broke down) it is not delivered; a parcel at its door on
      // a load is counted as that load.
      const delivered = next.holderKind === 'shop' || next.holderKind === 'hub' || (next.holderKind === 'receiver' && !p.doorLoad);
      if (!delivered) return;
      const last = next.holderKind === 'receiver' || (next.holderKind === 'shop' && next.holderId === p.destAgentDid);
      const timed = last && Number.isFinite(promised) && from <= promised;
      const place = next.holderKind === 'shop' ? next.holderId : next.holderKind === 'receiver' ? p.destAgentDid : undefined;
      acts.push({ kind: 'driver', id: leg.holderId, at: to, busy: 1, add: { parcels: 1, ...(timed ? { timed: 1, ...(to <= promised ? { onTime: 1 } : {}) } : {}) }, ...(place ? { place } : {}) });
    }
    if (leg.holderKind === 'hub' && Number.isFinite(from)) {
      // One turned round at the hub is born there: nobody brought it in.
      if (before) acts.push({ kind: 'hub', id: leg.holderId, at: from, busy: 1, add: { arrived: 1 } });
      if (next && Number.isFinite(to)) {
        const stood = minutes(from, to);
        acts.push({ kind: 'hub', id: leg.holderId, at: to, busy: 1, add: { sentOn: 1, waitedMin: stood, ...(stood <= HUB_WITHIN_H * 60 ? { soon: 1 } : {}) } });
      }
    }
    if (leg.holderKind === 'shop' && Number.isFinite(from)) {
      // Taken in from its sender: handed over by one, or born at this counter. A parcel going back is born on the shelf: nobody handed it in.
      const bornHere = i === 0 && p.birthplace?.kind === 'counter' && p.birthplace.atId === leg.holderId && time(p.birthplace.at) === from;
      if (before?.holderKind === 'sender' || bornHere) acts.push({ kind: 'shop', id: leg.holderId, at: from, busy: 1, add: { takenIn: 1 } });
      else if (before) acts.push({ kind: 'shop', id: leg.holderId, at: from, busy: 0, add: { arrived: 1 } });
      if (next?.holderKind === 'receiver' && Number.isFinite(to)) {
        acts.push({ kind: 'shop', id: leg.holderId, at: to, busy: 1, add: { handedOut: 1, waitedMin: minutes(from, to) } });
      }
    }
  });
  return [...acts, ...actsOfStore(p, promised)];
}

const turnedAt = (p: Pick<Parcel, 'scans'>): number => time(p.scans?.find((s) => s.status === 'Returned')?.at);

/** What a store's parcel shows of the store: handed in, how soon after its sale, there in time, collected or come back. */
function actsOfStore(p: Pick<Parcel, 'custody' | 'destAgentDid' | 'vendorId' | 'returnOf' | 'buyerReturnOf' | 'status' | 'scans'>, promised: number): WorkAct[] {
  const legs = p.custody ?? [];
  const id = p.vendorId;
  // A parcel on its way back is no sale of the store's; one that never left its packing table is not handed in.
  if (!id || p.returnOf || p.buyerReturnOf || legs[0]?.holderKind !== 'sender' || !legs[1]) return [];
  const acts: WorkAct[] = [];
  const add = (at: number, busy: number, what: WorkAct['add']): void => {
    if (Number.isFinite(at)) acts.push({ kind: 'store', id, at, busy, add: what });
  };
  const handed = time(legs[1].from);
  add(handed, 1, { handedIn: 1, ...(minutes(time(legs[0].from), handed) <= STORE_WITHIN_H * 60 ? { soon: 1 } : {}) });
  const there = legs.find((l, i) => i > 0 && l.holderKind === 'shop' && l.holderId === p.destAgentDid);
  if (there && Number.isFinite(promised)) add(time(there.from), 0, { timed: 1, ...(time(there.from) <= promised ? { onTime: 1 } : {}) });
  const last = legs[legs.length - 1];
  const shelf = legs[legs.length - 2];
  // It ends here and its way home is a parcel of its own: back the moment it was turned round.
  if (p.status === 'Returned') add(turnedAt(p), 0, { back: 1 });
  else if (last.holderKind === 'receiver') add(time(last.from), 0, { collected: 1, waitedMin: shelf.holderKind === 'shop' ? minutes(time(shelf.from), time(last.from)) : 0 });
  return acts;
}

/** THE WORK A DELIVERED LOAD SHOWS: whoever drove it, on time against the day and hours asked for, and whether it took one visit. */
export function actsOfLoad(f: Pick<Freight, 'status' | 'deliveredAt' | 'carriage' | 'claimedBy' | 'deliveryTiming' | 'deliveryAttempts' | 'test'>): WorkAct[] {
  if (f.test || f.status !== 'delivered') return [];
  const at = time(f.deliveredAt);
  const id = f.carriage?.driverDid ?? f.claimedBy;
  if (!id || !Number.isFinite(at)) return [];
  const timing = f.deliveryTiming;
  const late = timing?.otherDay === 'late' || (timing?.lateMin ?? 0) > 0;
  // Refused at the door is its receiver's choice, not a visit that failed: it is no second try.
  const again = (f.deliveryAttempts ?? []).some((a) => a.outcome !== 'refused');
  return [{ kind: 'driver', id, at, busy: 1, add: { loads: 1, visited: 1, ...(again ? {} : { firstVisit: 1 }), ...(timing ? { timed: 1, ...(late ? {} : { onTime: 1 }) } : {}) } }];
}

const utcDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** The UTC days a parcel's hand-overs fell on: the key of ParcelService's index, so an hourly count reads yesterday's and today's alone. */
export function workDaysOfParcel(p: Pick<Parcel, 'custody' | 'test' | 'status' | 'vendorId' | 'scans'>): string[] | undefined {
  if (p.test || !p.custody?.length) return undefined;
  const days = new Set<string>();
  for (const leg of p.custody) for (const at of [time(leg.from), time(leg.to)]) if (Number.isFinite(at)) days.add(utcDay(at));
  if (p.status === 'Returned' && p.vendorId && Number.isFinite(turnedAt(p))) days.add(utcDay(turnedAt(p)));
  return [...days];
}

/** The UTC day a load was delivered on. */
export function workDayOfLoad(f: Pick<Freight, 'status' | 'deliveredAt' | 'test'>): string | undefined {
  const at = time(f.deliveredAt);
  return f.status === 'delivered' && !f.test && Number.isFinite(at) ? utcDay(at) : undefined;
}

export const workKey = (kind: WorkOwner, id: string, month: string): string => `${kind}|${id}|${month}`;

/**
 * THE FIRST LOCAL DAY A SWEEP WORKS OUT AGAIN. The whole window: two days less than a done record stays in memory, one for the clock of a
 * party a day ahead of or behind UTC, so no day is ever rebuilt from records that have left. Every other hour: yesterday on.
 */
export function workFrom(now: number, whole: boolean): string {
  const age = archiveAgeMs();
  const days = whole ? Math.max(2, (age ? Math.floor(age / DAY) : 60) - 2) : 1;
  return utcDay(now - days * DAY);
}

/** The UTC days whose records can hold work on a local day from `from` on: one more before it, for a clock ahead of UTC. */
export function workDaysFrom(from: string, now: number): string[] {
  const out: string[] = [];
  for (let ms = Date.parse(`${from}T00:00:00Z`) - DAY; ms <= now + DAY; ms += DAY) out.push(utcDay(ms));
  return out;
}

/**
 * A moment's day and hour on a zone's clock. How far a zone stands from UTC is asked of the platform once per zone and hour and kept for
 * the run: the day's whole pass reads every hand-over of two months in the one process that also answers every phone.
 */
export function clockReader(): (at: number, zone: string) => { day: string; hour: number } {
  const offsets = new Map<string, number>();
  return (at, zone) => {
    const hour = Math.floor(at / 3_600_000);
    const key = `${zone}|${hour}`;
    let offset = offsets.get(key);
    if (offset === undefined) offsets.set(key, (offset = offsetAt(hour * 3_600_000, zone)));
    const there = new Date(at + offset * 60_000);
    return { day: there.toISOString().slice(0, 10), hour: there.getUTCHours() };
  };
}

/** These acts as days of work from `from` on, by party and month, on each party's own clock. */
export function rollWork(acts: Iterable<WorkAct>, from: string, zoneOf: (kind: WorkOwner, id: string) => string): Map<string, WorkMonth> {
  const months = new Map<string, WorkMonth>();
  const read = clockReader();
  for (const a of acts) {
    const { day, hour } = read(a.at, zoneOf(a.kind, a.id));
    if (day < from) continue;
    const month = day.slice(0, 7);
    const key = workKey(a.kind, a.id, month);
    let m = months.get(key);
    if (!m) months.set(key, (m = { kind: a.kind, id: a.id, month, days: {} }));
    const d = (m.days[day.slice(8)] ??= {});
    for (const [k, n] of Object.entries(a.add) as Array<[WorkMeasure, number]>) d[k] = (d[k] ?? 0) + n;
    if (a.busy) {
      d.h = d.h ?? {};
      d.h[hour] = (d.h[hour] ?? 0) + a.busy;
    }
  }
  return months;
}

/** A month as it should now stand: the days before `from` as they were kept, those from it on as just worked out. */
export function mergedMonth(kept: WorkMonth | undefined, built: WorkMonth | undefined, from: string): WorkMonth | undefined {
  const base = built ?? kept;
  if (!base) return undefined;
  const days: Record<string, WorkDay> = {};
  for (const [d, w] of Object.entries(kept?.days ?? {})) if (`${base.month}-${d}` < from) days[d] = w;
  for (const [d, w] of Object.entries(built?.days ?? {})) if (`${base.month}-${d}` >= from) days[d] = w;
  return { kind: base.kind, id: base.id, month: base.month, days: Object.fromEntries(Object.entries(days).sort(([a], [b]) => (a < b ? -1 : 1))) };
}

/** Two months hold the same work, whatever order their counts were written in. */
export function sameMonth(a: WorkMonth | undefined, b: WorkMonth | undefined): boolean {
  const flat = (m: WorkMonth | undefined): string =>
    JSON.stringify(
      Object.entries(m?.days ?? {})
        .sort(([x], [y]) => (x < y ? -1 : 1))
        .map(([d, w]) => [d, Object.entries(w).map(([k, v]) => [k, typeof v === 'object' ? Object.entries(v).sort() : v]).sort()]),
    );
  return flat(a) === flat(b);
}

/* ------------------------------------------------------------------------------------------------------------ what the party reads -- */

export interface NumbersPeriod {
  kind: NumbersPeriodKind;
  from: string;
  to: string;
}

const isDay = (v: string | undefined): v is string => Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(`${v}T00:00:00Z`)) && utcDay(Date.parse(`${v}T00:00:00Z`)) === v);
const addDays = (day: string, n: number): string => utcDay(Date.parse(`${day}T00:00:00Z`) + n * DAY);

/** The week (Sunday to Saturday), month or year holding `at`. Null where what is asked is not one. */
export function numbersPeriod(kind: string | undefined, at: string | undefined, today: string): NumbersPeriod | null {
  const k = (kind || 'week') as NumbersPeriodKind;
  const day = at || today;
  if (!isDay(day)) return null;
  if (k === 'week') {
    const from = weekStartOf(day);
    return { kind: k, from, to: addDays(from, 6) };
  }
  const [y, m] = day.split('-').map(Number);
  if (k === 'month') return { kind: k, from: `${day.slice(0, 7)}-01`, to: utcDay(Date.UTC(y, m, 1) - DAY) };
  if (k === 'year') return { kind: k, from: `${y}-01-01`, to: `${y}-12-31` };
  return null;
}

/**
 * The period before, AS FAR AS THIS ONE HAS GONE: a week read on its Tuesday is held against the Sunday to Tuesday before it. A running week
 * held against a whole one always reads as a fall, which is the commonest way a report misleads.
 */
export function periodBefore(p: NumbersPeriod, today: string): NumbersPeriod {
  const whole = numbersPeriod(p.kind, addDays(p.from, -1), today)!;
  if (today >= p.to || today < p.from) return whole;
  const gone = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${p.from}T00:00:00Z`)) / DAY);
  const to = addDays(whole.from, gone);
  return { ...whole, to: to < whole.to ? to : whole.to };
}

/** The months a span of days touches, in order. */
export function monthsOf(from: string, to: string): string[] {
  const out: string[] = [];
  let [y, m] = from.split('-').map(Number);
  for (;;) {
    const month = `${y}-${String(m).padStart(2, '0')}`;
    if (month > to.slice(0, 7)) return out;
    out.push(month);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
}

/** A party's days between two, from its kept months. */
export function daysBetween(monthOf: (month: string) => WorkMonth | undefined, from: string, to: string): Array<{ day: string; work: WorkDay }> {
  return monthsOf(from, to).flatMap((month) =>
    Object.entries(monthOf(month)?.days ?? {})
      .map(([d, work]) => ({ day: `${month}-${d}`, work }))
      .filter((x) => x.day >= from && x.day <= to),
  );
}

const headline = (kind: WorkOwner, w: WorkDay): number => HEADLINE[kind].reduce((n, k) => n + (w[k] ?? 0), 0);

const sumOf = (days: ReadonlyArray<{ work: WorkDay }>): Partial<Record<WorkMeasure, number>> => {
  const out: Partial<Record<WorkMeasure, number>> = {};
  for (const { work } of days) for (const [k, n] of Object.entries(work)) if (k !== 'h') out[k as WorkMeasure] = (out[k as WorkMeasure] ?? 0) + (n as number);
  return out;
};

/**
 * WHEN THEY ARE BUSY, over the fifty-six days to yesterday whatever period is read: one week has no pattern in it, and eight of each weekday
 * weigh the same. Said only from
 * NUMBERS_LIMITS.busyLeast pieces of work on: under that, "your busiest hour" is an accident.
 */
export function busyOf(kind: WorkKind, days: ReadonlyArray<{ day: string; work: WorkDay }>, from: string, to: string): NumbersBusy {
  const weekdays = Array.from({ length: 7 }, () => 0);
  const hours = Array.from({ length: 24 }, () => 0);
  let total = 0;
  for (const { day, work } of days) {
    const n = headline(kind, work);
    total += n;
    weekdays[new Date(`${day}T00:00:00Z`).getUTCDay()] += n;
    for (const [h, c] of Object.entries(work.h ?? {})) hours[Number(h)] += c;
  }
  const enough = total >= NUMBERS_LIMITS.busyLeast;
  // The first of two as busy as each other: Sunday before Monday, the earlier hour before the later.
  const top = (xs: number[]): number => xs.indexOf(Math.max(...xs));
  // The quietest of the days they work at all: a shop closed on Sundays is not told that Sunday is quiet.
  const worked = weekdays.filter((n) => n > 0);
  const quiet = worked.length > 1 ? weekdays.indexOf(Math.min(...worked)) : undefined;
  return { from, to, total, enough, weekdays, hours, ...(enough ? { topDay: top(weekdays), topHour: top(hours), ...(quiet !== undefined && quiet !== top(weekdays) ? { quietDay: quiet } : {}) } : {}) };
}

/** When a year was busiest (NumbersYear), from its days; nothing with too little in it to say so. */
export function yearOf(kind: WorkKind, year: number, days: ReadonlyArray<{ day: string; work: WorkDay }>): NumbersYear | undefined {
  const all = busyOf(kind, days, `${year}-01-01`, `${year}-12-31`);
  if (!all.enough) return undefined;
  const months = new Map<string, number>();
  let topDate = { at: '', count: 0 };
  for (const { day, work } of [...days].sort((a, b) => (a.day < b.day ? -1 : 1))) {
    const count = headline(kind, work);
    if (count > topDate.count) topDate = { at: day, count };
    months.set(day.slice(0, 7), (months.get(day.slice(0, 7)) ?? 0) + count);
  }
  const [at, count] = [...months].reduce((a, b) => (b[1] > a[1] ? b : a));
  return { year, topDate, topMonth: { at, count }, topDay: all.topDay!, topHour: all.topHour! };
}

/**
 * THE YEAR TO LOOK BACK ON TODAY: this one from the first of December, the last until the end of February, which is as long as all of it is
 * kept (thirteen months). Nothing the rest of the year, and nothing with too little in it.
 */
export function recapYear(kind: WorkKind, today: string, monthOf: (month: string) => WorkMonth | undefined): number | undefined {
  const [y, m] = today.split('-').map(Number);
  const year = m === 12 ? y : m <= 2 ? y - 1 : undefined;
  if (year === undefined) return undefined;
  return sumBetween(kind, monthOf, `${year}-01-01`, `${year}-12-31`).total >= NUMBERS_LIMITS.busyLeast ? year : undefined;
}

/** A PARTY'S OWN NUMBERS for a period: what it did, against the period before as far as this one has gone, when it is busy, and how well. */
export function numbersOf(kind: WorkKind, period: NumbersPeriod, today: string, timeZone: string, monthOf: (month: string) => WorkMonth | undefined, keptFrom: string): Omit<NumbersView, 'rating' | 'standing' | 'seenBy' | 'crew'> {
  const days = daysBetween(monthOf, period.from, period.to);
  const prior = periodBefore(period, today);
  const priorDays = daysBetween(monthOf, prior.from, prior.to);
  const total = days.reduce((n, d) => n + headline(kind, d.work), 0);
  const before = priorDays.reduce((n, d) => n + headline(kind, d.work), 0);
  const running = today >= period.from && today <= period.to;
  // A year is drawn by month; a week and a month by day. A day still to come, or before they were counted, is not drawn as a nought.
  const last = running ? today : period.to;
  const first = period.from > keptFrom ? period.from : keptFrom;
  const bars: Array<{ at: string; count: number }> = [];
  if (period.kind === 'year') {
    for (const month of first <= last ? monthsOf(first, last) : []) bars.push({ at: month, count: days.filter((d) => d.day.startsWith(month)).reduce((n, d) => n + headline(kind, d.work), 0) });
  } else {
    const by = new Map(days.map((d) => [d.day, headline(kind, d.work)]));
    for (let d = first; d <= last; d = addDays(d, 1)) bars.push({ at: d, count: by.get(d) ?? 0 });
  }
  const busyTo = addDays(today, -1);
  const busyFrom = addDays(today, -7 * NUMBERS_LIMITS.busyWeeks);
  const sums = sumOf(days);
  const year = period.kind === 'year' ? yearOf(kind, Number(period.from.slice(0, 4)), days) : undefined;
  const recapOf = recapYear(kind, today, monthOf);
  return {
    kind,
    period: { kind: period.kind, from: period.from, to: period.to, running },
    before: { from: prior.from, to: prior.to, total: before, known: prior.from >= keptFrom },
    timeZone,
    total,
    parts: sums,
    bars,
    busy: busyOf(kind, daysBetween(monthOf, busyFrom, busyTo), busyFrom, busyTo),
    keptFrom,
    ...(kind === 'hub' ? { within: HUB_WITHIN_H } : kind === 'store' ? { within: STORE_WITHIN_H } : {}),
    ...(year ? { year } : {}),
    ...(recapOf ? { recapOf } : {}),
  };
}

/** What was done between two days, summed: a driver's line in their fleet's list. */
export function sumBetween(kind: WorkOwner, monthOf: (month: string) => WorkMonth | undefined, from: string, to: string): { total: number; parts: Partial<Record<WorkMeasure, number>> } {
  const days = daysBetween(monthOf, from, to);
  return { total: days.reduce((n, d) => n + headline(kind, d.work), 0), parts: sumOf(days) };
}

/* --------------------------------------------------------------------------------------------------------------- where one stands -- */

/** One of those compared: where they work, and how well. */
export interface StandingRow {
  id: string;
  country: string;
  town: string;
  value: number;
}

/**
 * WHERE EACH OF THESE STANDS: among those of their town, or, where fewer than NUMBERS_LIMITS.standAmong work there, among those of their
 * country; with too few there as well, nowhere. By how many do BETTER, so equals stand alike and nobody is last among people who all did
 * the same.
 */
export function standingsOf(measure: StandingMeasure, rows: readonly StandingRow[]): Map<string, NumbersStanding> {
  const pools = new Map<string, number[]>();
  const add = (key: string, v: number): void => void (pools.get(key)?.push(v) ?? pools.set(key, [v]));
  for (const r of rows) {
    add(r.country, r.value);
    if (r.town) add(`${r.country}|${r.town}`, r.value);
  }
  for (const p of pools.values()) p.sort((a, b) => b - a);
  const out = new Map<string, NumbersStanding>();
  for (const r of rows) {
    const inTown = r.town ? pools.get(`${r.country}|${r.town}`)! : [];
    const town = inTown.length >= NUMBERS_LIMITS.standAmong;
    const pool = town ? inTown : pools.get(r.country)!;
    if (pool.length < NUMBERS_LIMITS.standAmong) continue;
    const share = pool.indexOf(r.value) / (pool.length - 1);
    const mid = pool.length / 2;
    const middle = pool.length % 2 ? pool[Math.floor(mid)] : (pool[mid - 1] + pool[mid]) / 2;
    const quarter = (share < 0.25 ? 1 : share < 0.5 ? 2 : share < 0.75 ? 3 : 4) as StandingQuarter;
    out.set(r.id, { measure, quarter, among: pool.length, ...(town ? { town: r.town } : {}), country: r.country, middle: Math.round(middle * 10_000) / 10_000 });
  }
  return out;
}
