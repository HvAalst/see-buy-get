import { clockAt, minutesOf, momentAt } from './fleet-clock';
import { WEEKDAYS, type SiteWeek } from './fleet-site.types';
import { haversineKm } from './geo';
import { ROAD_CIRCUITY_FACTOR } from './pudo.config';

/**
 * 2026-12-08 — OUT ON TIME (hub plan part 5; the owner, D9: "a" — the hub sets cut-off times per next stop and weekday,
 * required at a sort centre). Everything here reads a moment on the hub's own clock, and nothing else: no store, no service,
 * so the sweep, the hub's screens and the tests read the same clock.
 *
 *  - A CUT-OFF is a time of day, per next stop and weekday, on the hub's clock. In the half hour before it the hub is told once
 *    to close the bags for that stop; at it, the bags filling for that stop go to drivers, full or not.
 *  - OPENING HOURS USED: a bag is not offered for a hub that will be closed when a driver would get there; it waits, and goes on
 *    by itself once a driver would find it open. A driver at the door is never turned away: nothing here refuses a drop.
 */

export type Weekday = (typeof WEEKDAYS)[number];

/** A next stop's cut-offs: a weekday's time of day (HH:MM, the hub's clock). A day left out has none. */
export type CutOffWeek = Partial<Record<Weekday, string>>;

/** The hub is told this many minutes before a cut-off: close the bags for that stop. */
export const CUT_OFF_TELL_MIN = 30;
/**
 * A cut-off missed by this much (the server was down through it) is let go for the day: bags closing hours after the time the
 * hub set would surprise the floor more than they would help it. They go with the next cut-off, or when full, as before.
 */
export const CUT_OFF_LATE_MIN = 120;

/** A driver this many minutes after a bag is offered, on average, to take it and set off (claiming, walking to it, loading). */
export const COLLECT_MIN = 30;
/** The average speed on the road a driver is counted at to the hub a bag is for. */
export const ARRIVE_KMH = 40;

/** The weekday a day (YYYY-MM-DD) falls on — read at its noon, Sunday first (getUTCDay). */
export function weekdayOf(day: string): Weekday {
  return WEEKDAYS[new Date(`${day}T12:00:00Z`).getUTCDay()];
}

/** One cut-off on the hub's clock: the day, the time as set, and the moment. */
export interface CutOffMoment {
  day: string;
  weekday: Weekday;
  clock: string;
  at: number;
}

/** The cut-off a stop has on a day (its weekday's time), as a moment; none where it has none that weekday. */
export function cutOffOn(week: CutOffWeek | undefined, zone: string, day: string): CutOffMoment | undefined {
  const weekday = weekdayOf(day);
  const clock = week?.[weekday];
  const minutes = minutesOf(clock);
  if (!clock || minutes === undefined) return undefined;
  return { day, weekday, clock, at: momentAt(day, minutes, zone) };
}

/** The next cut-off at or after `now`, within a week; none where the stop has none. */
export function nextCutOff(week: CutOffWeek | undefined, zone: string, now: number): CutOffMoment | undefined {
  if (!week || !Object.keys(week).length) return undefined;
  for (let i = 0; i <= 7; i += 1) {
    // A day's noon a whole number of days on: a day the clocks change never skips or repeats a day.
    const day = clockAt(now + i * 86_400_000, zone).day;
    const c = cutOffOn(week, zone, day);
    if (c && c.at >= now) return c;
  }
  return undefined;
}

/** What was done for one stop's cut-off on one day: told before it, and closed at it. */
export interface CutOffDone {
  told?: boolean;
  closed?: boolean;
}

/** What the sweep does for one stop now: tell in the half hour before today's cut-off, close at it — each once a day. */
export interface CutOffAct extends CutOffMoment {
  act: 'tell' | 'close';
}

/**
 * THE SWEEP'S ONE QUESTION, for one stop: today on the hub's clock, is it the half hour before its cut-off (tell, unless told),
 * or past it (close, unless closed — and not when it passed more than CUT_OFF_LATE_MIN ago)? Nothing otherwise.
 */
export function cutOffAct(week: CutOffWeek | undefined, zone: string, now: number, done: CutOffDone | undefined): CutOffAct | undefined {
  const c = cutOffOn(week, zone, clockAt(now, zone).day);
  if (!c) return undefined;
  if (now >= c.at) return done?.closed || now - c.at > CUT_OFF_LATE_MIN * 60_000 ? undefined : { act: 'close', ...c };
  if (now >= c.at - CUT_OFF_TELL_MIN * 60_000) return done?.told ? undefined : { act: 'tell', ...c };
  return undefined;
}

/**
 * THE BAGS AT A CUT-OFF: those filling for the stop with a parcel in them go to drivers; one holding parcels handed over here
 * from another country is not closed by itself — it leaves only on a coded seal a person puts on — and is told instead.
 */
export function bagsAtCutOff<T extends { code: string; parcels: string[] }>(bags: T[], needsCodedSeal: (bag: T) => boolean): { close: T[]; tell: T[] } {
  const close: T[] = [];
  const tell: T[] = [];
  for (const b of bags) {
    if (!b.parcels.length) continue;
    (needsCodedSeal(b) ? tell : close).push(b);
  }
  return { close, tell };
}

/** Whether a hub keeping these hours is open at a moment, on its clock: from its opening until its closing. */
export function openAt(week: SiteWeek, zone: string, at: number): boolean {
  const here = clockAt(at, zone);
  const hours = week[weekdayOf(here.day)];
  if (!hours) return false;
  const from = minutesOf(hours.open) ?? 0;
  const to = minutesOf(hours.close) ?? 0;
  return here.minutes >= from && here.minutes < to;
}

/** The next moment a hub keeping these hours opens after `from`, within a week; none where it keeps no day. */
export function nextOpening(week: SiteWeek, zone: string, from: number): number | undefined {
  for (let i = 0; i <= 7; i += 1) {
    const day = clockAt(from + i * 86_400_000, zone).day;
    const hours = week[weekdayOf(day)];
    const opens = minutesOf(hours?.open);
    if (!hours || opens === undefined) continue;
    const at = momentAt(day, opens, zone);
    if (at > from) return at;
  }
  return undefined;
}

/** How long a driver offered a bag now takes to reach the hub it goes to: taking it on, then the road at ARRIVE_KMH. */
export function minutesToReach(from: { lat: number; lng: number } | undefined, to: { lat: number; lng: number } | undefined): number {
  const km = from && to ? haversineKm(from, to) * ROAD_CIRCUITY_FACTOR : 0;
  return COLLECT_MIN + Math.round((km / ARRIVE_KMH) * 60);
}

/**
 * A HUB THAT WILL BE CLOSED WHEN A DRIVER GETS THERE: when it opens next. Nothing where it will be open, where it keeps no hours,
 * or where its clock cannot be said — a hub that said nothing is never held for, as a hub that never said its space is never full.
 */
export function shutOnArrival(week: SiteWeek | undefined, zone: string | undefined, arriveAt: number): { opensAt: number } | undefined {
  if (!week || !zone || !WEEKDAYS.some((d) => week[d])) return undefined;
  if (openAt(week, zone, arriveAt)) return undefined;
  const opensAt = nextOpening(week, zone, arriveAt);
  return opensAt === undefined ? undefined : { opensAt };
}
