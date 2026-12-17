import { DayHours, Weekday, WeeklyHours } from './pudo.types';
import { MIN_DAY_HOURS, MIN_OPEN_DAYS } from './pudo.config';
import { closureAt, dayStart, type ShopClosure } from './shop-closure';
import { clockAt, momentAt } from './fleet-clock';
import { hubClockReading } from './hub-clock';

const DAYS: Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']; // index = Date.getUTCDay()

const toMin = (hm: string): number => {
  const [h, m] = String(hm ?? '').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};
const dayOf = (date: Date): Weekday => DAYS[date.getUTCDay()];
const minutesOfDay = (date: Date): number => date.getUTCHours() * 60 + date.getUTCMinutes();

/** The hours a day is open, to the minute; nothing for a day it does not open. */
export function dayOpenHours(d: DayHours | null | undefined): number {
  return d ? Math.max(0, toMin(d.close) - toMin(d.open)) / 60 : 0;
}

/**
 * 2026-12-15 — THE DAYS OF ITS WEEK A SHOP IS OPEN AT LEAST MIN_DAY_HOURS (the owner, E6). Only those count towards its hours: a
 * short day does not make up for a missing one, and a long day does not make up for a short one.
 */
export function fullDaysOf(hours: WeeklyHours | undefined): number {
  return DAYS.filter((d) => dayOpenHours(hours?.[d]) >= MIN_DAY_HOURS).length;
}

/** To join and to stay: open at least MIN_OPEN_DAYS days a week, at least MIN_DAY_HOURS hours on each. */
export function meetsHoursRule(hours: WeeklyHours | undefined): boolean {
  return fullDaysOf(hours) >= MIN_OPEN_DAYS;
}

/*
 * 2026-12-17 — A SHOP'S HOURS ARE READ ON THE SHOP'S OWN CLOCK (the coordinator, from the front page's "near you"). A shop writes
 * "08:00" meaning eight on the clock on its wall. Until now these rules read it as 08:00 UTC, three hours late in Nairobi. The clock
 * is the one a hub's is (hub-clock.ts): its country's only clock, else the one its pin is clearly nearest. Where no one clock can be
 * said (a country of several and a pin between them, or no country), `zone` is absent and the hours are read in UTC as before: a
 * guessed clock would be wrong by hours, and UTC is at least the rule every caller has planned with so far.
 */

/** A shop's clock: its country's only one, else the one its pin is clearly nearest; none where neither can be said. */
export function shopClock(country: string | undefined, location: { lat?: number; lng?: number } | undefined, now: number): string | undefined {
  return hubClockReading(country, location, now).zone;
}

const DAY_MS = 86_400_000;
const NOON_MS = DAY_MS / 2;
/** The YYYY-MM-DD `i` days after `ymd`. */
const dayPlus = (ymd: string, i: number): string => new Date(Date.parse(`${ymd}T00:00:00Z`) + i * DAY_MS).toISOString().slice(0, 10);
/** The weekday of a YYYY-MM-DD (a week runs Sunday to Saturday). */
const weekdayOf = (ymd: string): Weekday => DAYS[new Date(Date.parse(`${ymd}T12:00:00Z`)).getUTCDay()];
/** Whether a shop planned to be closed on a day of its own clock (a closure's days are whole days, YYYY-MM-DD). */
const closedThatDay = (closures: readonly ShopClosure[] | undefined, ymd: string): boolean => Boolean(closureAt(closures, dayStart(ymd) + NOON_MS));

/**
 * Whether the shop is open at an instant: by its weekly hours and — 2026-12-15 — not on a day it planned to be closed (shop-closure.ts).
 * A day a shop planned to be closed never counts against its hours: the rule is asked of its weekly hours alone.
 * 2026-12-17 — on the shop's clock where `zone` is given (shopClock); in UTC where none can be said.
 */
export function isOpenAt(hours: WeeklyHours, date: Date, closures?: readonly ShopClosure[], zone?: string): boolean {
  if (zone) {
    const here = clockAt(date.getTime(), zone);
    const d = hours[weekdayOf(here.day)];
    if (!d || closedThatDay(closures, here.day)) return false;
    return here.minutes >= toMin(d.open) && here.minutes < toMin(d.close);
  }
  const d = hours[dayOf(date)];
  if (!d) return false;
  if (closureAt(closures, date.getTime())) return false;
  const t = minutesOfDay(date);
  return t >= toMin(d.open) && t < toMin(d.close);
}

/** How far ahead the next opening is looked for: a week, past the longest closure there can be, twice over. */
const LOOK_AHEAD_DAYS = 70;

/**
 * The next instant the PUDO is open at/after `from`. If `from` is during opening hours, returns
 * `from`. Otherwise returns the next opening (today later, or a following open day). Used to ensure a
 * parcel's pickup-ready time never lands when the shop is closed (the ETA-vs-opening-hours rule).
 * 2026-12-15 — a day it planned to be closed is passed over (shop-closure.ts).
 * 2026-12-17 — on the shop's clock where `zone` is given (shopClock); in UTC where none can be said.
 */
export function nextOpenAt(hours: WeeklyHours, from: Date, closures?: readonly ShopClosure[], zone?: string): Date {
  if (isOpenAt(hours, from, closures, zone)) return from; // already open → exact instant (preserve seconds)
  if (zone) {
    const here = clockAt(from.getTime(), zone);
    for (let i = 0; i < LOOK_AHEAD_DAYS; i += 1) {
      const ymd = dayPlus(here.day, i);
      const d = hours[weekdayOf(ymd)];
      if (!d || closedThatDay(closures, ymd)) continue;
      const openMin = toMin(d.open);
      if (i > 0 || here.minutes < openMin) return new Date(momentAt(ymd, openMin, zone));
    }
    return from;
  }
  for (let i = 0; i < LOOK_AHEAD_DAYS; i += 1) {
    const day = new Date(from.getTime() + i * 86_400_000);
    const d = hours[dayOf(day)];
    if (!d) continue;
    const openMin = toMin(d.open);
    const cursorMin = i === 0 ? minutesOfDay(from) : 0;
    const at = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 0, 0, 0));
    at.setUTCMinutes(openMin); // the start of that day's open window
    if (closureAt(closures, at.getTime())) continue; // planned closed that day
    if (cursorMin < openMin) return at;
    // otherwise the shop has already closed for this day → try the next day
  }
  return from; // no schedule in the weeks ahead — fall back
}

/** Whether a shop keeps any hours at all: one still to set them (it signs up first, then sets them) has none to read. */
const keepsHours = (hours: WeeklyHours | undefined): hours is WeeklyHours => Boolean(hours && DAYS.some((d) => hours[d]));

/**
 * Whether its hours (and its planned closures) say open now, on its clock. Undefined where they cannot say: no clock, or no hours
 * kept yet.
 */
export function hoursSayOpen(a: { openingHours?: WeeklyHours; closures?: readonly ShopClosure[] }, zone: string | undefined, now: number): boolean | undefined {
  if (!zone || !keepsHours(a.openingHours)) return undefined;
  return isOpenAt(a.openingHours, new Date(now), a.closures, zone);
}

/**
 * 2026-12-17 — OPEN NOW, THE ONE RULE every public page says it by (the front page's "near you", the town pages, the network's
 * figures): the shop's own switch says open, today is not a day it planned to be closed, AND its hours on its clock agree. Where
 * the hours cannot say (no clock, no hours kept), the switch and its plan alone. When the switch and the hours disagree, the
 * shop is told on its own screen where it sets open or closed (`hoursSayOpen` on its record) — never by a notice.
 */
export function openNow(a: { openState?: string; openingHours?: WeeklyHours; closures?: readonly ShopClosure[] }, zone: string | undefined, now: number): boolean {
  if (a.openState !== 'open' || closureAt(a.closures, now)) return false;
  return hoursSayOpen(a, zone, now) !== false;
}

/**
 * 2026-12-17 — a shop's open or closed AS A PUBLIC PAGE SAYS IT, on the clock its country (or its pin) keeps: `openNow`, said the
 * way a shop card says it. The town pages and "near you" say it by this. NOT what a shop may be chosen by: a sender at 21:00 picks
 * the shop they will drop off at tomorrow, so the Send app's picker chooses by the shop's switch and its plan, and carries this
 * reading beside it (`openNow`, `opensAt` on the shop card) only to say it.
 */
export function shownOpenState(a: { openState?: string; openingHours?: WeeklyHours; closures?: readonly ShopClosure[]; location?: { lat?: number; lng?: number } }, country: string | undefined, now: number): 'open' | 'closed' {
  return openNow(a, shopClock(country, a.location, now), now) ? 'open' : 'closed';
}

/**
 * 2026-12-17 — A SHOP'S HOURS AS A PICKER SAYS THEM, never what it is chosen by (the Send app's shop picker, `network/points`):
 * `openNow` by the one rule every public page says it by (`openNow`: its switch, its planned days and its hours on its own clock
 * agree); and, where its switch is on but it is closed now, when it opens next on its own clock (`opensAt`, within a fortnight).
 * No `opensAt` where its switch is off ("close for now" has no hour to say) or no one clock can be said for it.
 */
export function openNowAndNext(
  a: { openState?: string; openingHours?: WeeklyHours; closures?: readonly ShopClosure[]; location?: { lat?: number; lng?: number } },
  country: string | undefined,
  now: number,
): { openNow: boolean; opensAt?: { day: Weekday; at: string; today: boolean } } {
  const zone = shopClock(country, a.location, now);
  const open = openNow(a, zone, now);
  if (open || a.openState !== 'open' || !zone) return { openNow: open };
  const opensAt = nextOpening(a, zone, now);
  return opensAt ? { openNow: false, opensAt } : { openNow: false };
}

/** How far ahead "opens at" is looked for: a fortnight. A shop shut longer than that has no next opening worth saying. */
const OPENS_LOOK_AHEAD_DAYS = 14;

/**
 * A shop's hours on the day `i` days after today on its clock: none where its week skips the day, the day's hours are not a real
 * span (closing at or before opening), or it planned to be closed that day.
 */
export function hoursOnDay(a: { openingHours?: WeeklyHours; closures?: readonly ShopClosure[] }, zone: string, now: number, i: number): { day: Weekday; open: string; close: string } | null {
  const ymd = dayPlus(clockAt(now, zone).day, i);
  const day = weekdayOf(ymd);
  const h = a.openingHours?.[day];
  if (!h || toMin(h.close) <= toMin(h.open) || closedThatDay(a.closures, ymd)) return null;
  return { day, open: h.open, close: h.close };
}

/**
 * 2026-12-17 — WHEN A SHOP CLOSED BY ITS HOURS OPENS NEXT, on its own clock: later today, or the first day within a fortnight its
 * week opens and it did not plan to be closed. Undefined where none is known. Asked only of a shop closed now ("near you", and
 * the shop picker's "Closed now, opens at 08:00").
 */
export function nextOpening(a: { openingHours?: WeeklyHours; closures?: readonly ShopClosure[] }, zone: string, now: number): { day: Weekday; at: string; today: boolean } | undefined {
  const today = hoursOnDay(a, zone, now, 0);
  if (today && clockAt(now, zone).minutes < toMin(today.open)) return { day: today.day, at: today.open, today: true };
  for (let i = 1; i <= OPENS_LOOK_AHEAD_DAYS; i += 1) {
    const next = hoursOnDay(a, zone, now, i);
    if (next) return { day: next.day, at: next.open, today: false };
  }
  return undefined;
}
