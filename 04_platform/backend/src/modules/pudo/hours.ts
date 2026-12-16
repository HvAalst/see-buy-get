import { DayHours, Weekday, WeeklyHours } from './pudo.types';
import { MIN_DAY_HOURS, MIN_OPEN_DAYS } from './pudo.config';
import { closureAt, type ShopClosure } from './shop-closure';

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

/**
 * Whether the shop is open at an instant: by its weekly hours and — 2026-12-15 — not on a day it planned to be closed (shop-closure.ts).
 * A day a shop planned to be closed never counts against its hours: the rule is asked of its weekly hours alone.
 */
export function isOpenAt(hours: WeeklyHours, date: Date, closures?: readonly ShopClosure[]): boolean {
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
 */
export function nextOpenAt(hours: WeeklyHours, from: Date, closures?: readonly ShopClosure[]): Date {
  if (isOpenAt(hours, from, closures)) return from; // already open → exact instant (preserve seconds)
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
