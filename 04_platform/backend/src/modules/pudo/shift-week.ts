import { breakEnd } from './shift-breaks';
import { clockAt, momentAt } from './fleet-clock';
import type { ShiftBreak } from './fleet.types';

/**
 * 2026-12-18 — A DRIVER'S WEEK (only where the country switched `weeklyLimits` on: country-checklist.ts DriverHours).
 *
 *   the week's hours   time on shift from the start of this week — Sunday 00:00 on the country's clock, a week running Sunday to
 *                      Saturday (the project's rule: the local date's getUTCDay(), never (+6)%7) — breaks not counted. A shift over
 *                      Saturday midnight counts in each week for its own part. Past `weekHours`: nothing new is taken (as past a
 *                      shift's limit), what is aboard is delivered.
 *   the weekly rest    a shift starts only where the 7 days before it hold an unbroken gap between shifts of `weeklyRestHours`. The gap
 *                      still running since the last shift counts, so the earliest start is the last shift's end and that rest; a gap
 *                      that ended within the 7 days counts whole (EU 561/2006 art. 8(6): a weekly rest no later than six 24-hour
 *                      periods after the last). A coupling shorter than WEEK_REST_SHORT_MIN — a wrong scan, a vehicle moved — breaks
 *                      no rest.
 * Pure: the shifts are given, nothing is kept.
 */

/** A shift as the week reads it. */
export interface WeekShift {
  startedAt: string;
  /** Absent while it runs. */
  endedAt?: string;
  breaks?: readonly ShiftBreak[];
}

const H = 3_600_000;
const DAY = 86_400_000;
/** A coupling this short is no work that breaks a rest: a wrong scan, a vehicle moved across a yard. */
export const WEEK_REST_SHORT_MIN = 15;

/** The moment this week began on `zone`'s clock: the last Sunday at 00:00 there (today, on a Sunday). */
export function weekStartOf(now: number, zone: string): number {
  const today = clockAt(now, zone).day;
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
  const sunday = new Date(Date.parse(`${today}T00:00:00Z`) - dow * DAY).toISOString().slice(0, 10);
  return momentAt(sunday, 0, zone);
}

/** Hours on shift between `from` and `now`, breaks not counted: each shift clipped to the span. Two decimals. */
export function hoursOnShiftSince(shifts: readonly WeekShift[], from: number, now: number): number {
  let ms = 0;
  for (const s of shifts) {
    const a = Math.max(Date.parse(s.startedAt), from);
    const b = Math.min(s.endedAt ? Date.parse(s.endedAt) : now, now);
    if (b <= a) continue;
    ms += b - a;
    for (const br of s.breaks ?? []) {
      const x = Math.max(Date.parse(br.from), a);
      const y = Math.min(breakEnd(br), b);
      if (y > x) ms -= y - x;
    }
  }
  return Math.round((Math.max(0, ms) / H) * 100) / 100;
}

/**
 * WHEN A NEW SHIFT MAY START by the weekly rest: undefined where it may now (an unbroken gap of `restHours` in the 7 days before `now`,
 * the one still running counted), else the moment the gap since the last shift reaches `restHours`. A running shift: undefined (the
 * question is asked of a shift starting).
 */
export function weeklyRestUntil(shifts: readonly WeekShift[], restHours: number, now: number): number | undefined {
  if (shifts.some((s) => !s.endedAt)) return undefined;
  const worked = workedOf(shifts).filter((s) => s.from <= now);
  const need = restHours * H;
  const windowFrom = now - 7 * DAY;
  // Before the first shift on record: no work, a rest as long as anybody needs.
  let lastEnd = -Infinity;
  for (const s of worked) {
    if (s.from > lastEnd && s.from > windowFrom && s.from - lastEnd >= need) return undefined;
    lastEnd = Math.max(lastEnd, s.to);
  }
  if (now - lastEnd >= need) return undefined;
  return lastEnd + need;
}

/**
 * THE END OF THE WEEKLY REST OWED AFTER THE LAST SHIFT, whether or not it is still ahead: the last shift's end and the rest, where the
 * rest was owed as that shift ended (read just before it is over, so the moment stays fixed once passed — what "your rest is over" is
 * told at); nothing where none was owed.
 */
export function weeklyRestEnd(shifts: readonly WeekShift[], restHours: number, now: number): number | undefined {
  if (shifts.some((s) => !s.endedAt)) return undefined;
  const worked = workedOf(shifts).filter((s) => s.from <= now);
  if (!worked.length) return undefined;
  const lastEnd = Math.max(...worked.map((s) => s.to));
  return weeklyRestUntil(shifts, restHours, Math.min(now, lastEnd + restHours * H - 1));
}

/**
 * The work that breaks a rest (WEEK_REST_SHORT_MIN or longer), of shifts ended, by its start. 2026-12-23 — a shift kept open over a night's
 * rest is the days on either side of it: that rest is a gap like any other.
 */
function workedOf(shifts: readonly WeekShift[]): Array<{ from: number; to: number }> {
  const out: Array<{ from: number; to: number }> = [];
  for (const s of shifts) {
    if (!s.endedAt) continue;
    let from = Date.parse(s.startedAt);
    for (const r of (s.breaks ?? []).filter((b) => b.rest)) {
      out.push({ from, to: Date.parse(r.from) });
      from = breakEnd(r);
    }
    out.push({ from, to: Date.parse(s.endedAt) });
  }
  return out.filter((w) => w.to - w.from >= WEEK_REST_SHORT_MIN * 60_000).sort((a, b) => a.from - b.from);
}
