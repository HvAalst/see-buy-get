import type { DriverHours } from './country-checklist';
import type { ShiftBreak } from './fleet.types';

/**
 * 2026-12-18 — A DRIVER'S BREAK WITHIN A SHIFT (the owner: "shouldn't drivers also be able to not end their shift but to 'rest'? … in NL
 * they are required to rest 15 minutes or 45 minutes at somehow regular times" — "build 1 to 5").
 *
 * A break is free time on a running shift: nothing new is offered and nothing rings while it lasts, what is aboard stays with the
 * driver, and it never counts against them. The driver takes one in one tap (15, 30 or 45 minutes) and may end it early in one tap.
 * After the country's `breakAfterMinutes` on shift without its `breakMinutes` of break, the driver is reminded — never refused: the
 * shift limit stays the one hard limit. Counted the EU's way (Regulation 561/2006 art. 7): a break may be split, each part of at least
 * `breakPartMinutes` counting towards it, and a shorter one counting for nothing; a full break starts the clock again. The time spent
 * on any break is never counted as time on shift.
 */

/** The shortest break the server takes: under five minutes is a stop, not a break (the app offers 15, 30 and 45). */
export const BREAK_MIN_MIN = 5;
/** The longest: past two hours a driver ends the shift and rests, which the rest after a working day is for. */
export const BREAK_MAX_MIN = 120;
/** The breaks one shift keeps, newest last: more than any shift takes; the oldest go first. */
export const BREAKS_KEPT = 48;
/**
 * A SHIFT LEFT RUNNING is ended for the driver once it is past its limit with nothing aboard and no sign of work — no act, no move — for
 * this long. Two hours, by the practice of courier apps that take a driver offline after inactivity (usually 30 minutes to a few hours),
 * set at the long end: a shift past its limit takes nothing new anyway, and the longest break the server takes is two hours.
 */
export const FORGOTTEN_SHIFT_IDLE_MIN = 120;

const MIN = 60_000;

/** When a break ended, or ends: the driver's own end, else its planned end. */
export function breakEnd(b: ShiftBreak): number {
  return Date.parse(b.endedAt ?? b.until);
}

/** The break running at `now`: begun, not ended by its driver, its planned end still ahead. */
export function breakNow(breaks: readonly ShiftBreak[] | undefined, now: number): ShiftBreak | undefined {
  const last = breaks?.[breaks.length - 1];
  if (!last || last.endedAt) return undefined;
  return Date.parse(last.from) <= now && Date.parse(last.until) > now ? last : undefined;
}

/** What is left of the break running at `now`, in milliseconds; 0 when none runs. */
export function breakLeftMs(breaks: readonly ShiftBreak[] | undefined, now: number): number {
  const running = breakNow(breaks, now);
  return running ? Math.max(0, Date.parse(running.until) - now) : 0;
}

/**
 * 2026-12-23 — WHEN THE WORKING DAY BEGAN on this shift (the owner: "the warning message didn't disappear while the shift is open again").
 * A driver who keeps a load aboard overnight does not end the shift, and the hours ran on through the night: the next morning they were
 * "over the limit" with their rest behind them, and only ending the shift, and resting once more, would have cleared it. As a
 * tachograph counts it (EU 561/2006 art. 4(g), 4(h), 8): an unbroken rest of the day's length ends one working day, and the next begins
 * at its end, whether or not the vehicle is empty. So: the end of the last rest kept on the shift, else its start.
 */
export function dayStartOf(shift: { startedAt: string; breaks?: readonly ShiftBreak[] }): string {
  let from = shift.startedAt;
  for (const b of shift.breaks ?? []) if (b.rest && b.endedAt && Date.parse(b.endedAt) > Date.parse(from)) from = b.endedAt;
  return from;
}

/** The breaks with a rest from `from` to `to` kept among them: a break inside it is part of it, one that ran into it stops where it begins. */
export function withRest(breaks: readonly ShiftBreak[] | undefined, from: number, to: number, how: 'stood' | 'said'): ShiftBreak[] {
  const begins = new Date(from).toISOString();
  const ends = new Date(to).toISOString();
  const before = (breaks ?? []).filter((b) => Date.parse(b.from) < from).map((b) => (breakEnd(b) > from ? { ...b, endedAt: begins } : b));
  return [...before, { from: begins, until: ends, endedAt: ends, rest: how }].slice(-BREAKS_KEPT);
}

/** Where a break is due, how long the driver has been on shift since the clock last started — breaks not counted — and since when. */
export interface BreakDue {
  due: boolean;
  /** Minutes on shift since `since`, the time on any break not counted. */
  workedMin: number;
  /** When the clock last started: the end of the last full break, else the shift's start. */
  since: string;
  /** `since` is the end of a full break (else it is the shift's start). */
  afterBreak: boolean;
}

/**
 * IS A BREAK DUE? Walks the shift's breaks in order: each part of at least `breakPartMinutes` adds to the break being taken, a shorter
 * one adds nothing; once the parts reach `breakMinutes` the break is whole, and the clock starts again at its end. Due when the time on
 * shift since then, less every minute spent on a break of any length, reaches `breakAfterMinutes` — and never while a break runs.
 */
export function breakDue(shiftStart: string, breaks: readonly ShiftBreak[] | undefined, now: number, hours: Pick<DriverHours, 'breakAfterMinutes' | 'breakMinutes' | 'breakPartMinutes'>): BreakDue {
  const started = Date.parse(shiftStart);
  const ordered = [...(breaks ?? [])].filter((b) => Date.parse(b.from) < now).sort((a, b) => Date.parse(a.from) - Date.parse(b.from));
  let clock = started;
  let afterBreak = false;
  let parts = 0;
  for (const b of ordered) {
    const from = Math.max(Date.parse(b.from), clock);
    const to = Math.min(breakEnd(b), now);
    if (to <= from) continue;
    const minutes = (to - from) / MIN;
    if (minutes < hours.breakPartMinutes) continue;
    parts += minutes;
    if (parts >= hours.breakMinutes) {
      clock = to;
      parts = 0;
      afterBreak = true;
    }
  }
  let onBreaks = 0;
  for (const b of ordered) {
    const from = Math.max(Date.parse(b.from), clock);
    const to = Math.min(breakEnd(b), now);
    if (to > from) onBreaks += to - from;
  }
  const workedMin = Math.max(0, Math.floor((now - clock - onBreaks) / MIN));
  return { due: !breakNow(breaks, now) && workedMin >= hours.breakAfterMinutes, workedMin, since: new Date(clock).toISOString(), afterBreak };
}

/**
 * A SHIFT LEFT RUNNING: its last sign of work, where the shift is past `shiftHours`, nothing is aboard or still to collect, no break runs,
 * and that sign is FORGOTTEN_SHIFT_IDLE_MIN old or more — the moment the shift is ended at, which the rest owed is counted from. Never
 * before the shift began. Nothing where any of it does not hold.
 */
export function forgottenAt(input: { startedAt: string; signs: ReadonlyArray<string | undefined>; shiftHours: number; aboard: boolean; onBreak: boolean }, now: number): string | undefined {
  const started = Date.parse(input.startedAt);
  if (input.aboard || input.onBreak) return undefined;
  if (now - started <= input.shiftHours * 3_600_000) return undefined;
  const last = Math.max(started, ...input.signs.map((s) => (s ? Date.parse(s) : NaN)).filter((n) => Number.isFinite(n) && n <= now));
  if (now - last < FORGOTTEN_SHIFT_IDLE_MIN * MIN) return undefined;
  return new Date(last).toISOString();
}
