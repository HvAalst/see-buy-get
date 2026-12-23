import type { Assignment, ShiftBreak, ShiftEndedBy } from './fleet.types';
import { said, sayEnglish } from './notice-words/say';
import type { NoticeKey } from './notice-words/catalog';
import { inEnglish, type SayWhy } from './notice-words/refuse';
import { toCsv, withinDates } from './query';

/**
 * 2026-12-18 — A DRIVER'S SHIFTS AS A SPREADSHEET FILE (the owner: "1 to 4 it is"). The duty to keep working-time records lies with
 * whoever the driver works for — the fleet, or an independent driver themself — never with SeeBuyGet; a driver has a right to their
 * own data (GDPR art. 20; the EU Platform Work Directive). So the driver downloads their own shifts (the Driver app's Settings) and a
 * fleet office its drivers' shifts for days it picks (the Fleet app's Earnings), and SeeBuyGet keeps its own copy for
 * SHIFT_KEPT_MONTHS (shift-keeping.service.ts).
 *
 * As the other downloads are (query.ts toCsv): times in ISO 8601 with their offset (UTC, `Z`), a cell a spreadsheet would read as a
 * formula made harmless. Its column names and phrases are in the language the app asks in (notice-words/<lang>/shift-export.ts; the
 * coordinator, 2026-12-18: no phrase a person reads is English only), English where it asks in none; the columns keep one order in
 * every language. One row per shift, and one per break after it, with the shift's reference on both: a spreadsheet sorted by "From"
 * keeps each break inside its shift (the practice of time-keeping exports: an entry a row). The driver's own words for bags kept
 * aboard are not in it: SeeBuyGet staff alone read them.
 */

/** How a shift ended, as a phrase. */
export const ENDED_BY_PHRASE: Record<ShiftEndedBy, NoticeKey> = {
  driver: 'shiftFile.ended.driver',
  office: 'shiftFile.ended.office',
  staff: 'shiftFile.ended.staff',
  staffStop: 'shiftFile.ended.staffStop',
  papers: 'shiftFile.ended.papers',
  idle: 'shiftFile.ended.idle',
  leftFleet: 'shiftFile.ended.leftFleet',
};

/** How a shift ended, in the file's English words. */
export const ENDED_BY_WORDS = Object.fromEntries(Object.entries(ENDED_BY_PHRASE).map(([by, key]) => [by, sayEnglish(said(key))])) as Record<ShiftEndedBy, string>;

/** The file's columns, in this order in every language: the office's with the driver's name after the shift's reference. */
export const SHIFT_COLUMN_PHRASES = ['shiftFile.col.row', 'shiftFile.col.shift', 'shiftFile.col.from', 'shiftFile.col.to', 'shiftFile.col.howEnded', 'shiftFile.col.hoursOnShift', 'shiftFile.col.hoursOnBreak', 'shiftFile.col.vehicle', 'shiftFile.col.bagsKept', 'shiftFile.col.whyKept'] as const satisfies readonly NoticeKey[];
export const FLEET_SHIFT_COLUMN_PHRASES = ['shiftFile.col.row', 'shiftFile.col.shift', 'shiftFile.col.driver', 'shiftFile.col.from', 'shiftFile.col.to', 'shiftFile.col.howEnded', 'shiftFile.col.hoursOnShift', 'shiftFile.col.hoursOnBreak', 'shiftFile.col.vehicle', 'shiftFile.col.bagsKept', 'shiftFile.col.whyKept'] as const satisfies readonly NoticeKey[];

/** The columns in English: what a file asked for in no language says. */
export const SHIFT_COLUMNS = SHIFT_COLUMN_PHRASES.map((k) => sayEnglish(said(k)));
export const FLEET_SHIFT_COLUMNS = FLEET_SHIFT_COLUMN_PHRASES.map((k) => sayEnglish(said(k)));

const H = 3_600_000;
const hours = (ms: number): number => Math.round((Math.max(0, ms) / H) * 100) / 100;

/** When a break really ended: ended early by the driver, its planned end — or now, while it runs. */
function breakEnd(b: ShiftBreak, now: number): number {
  const planned = Date.parse(b.until);
  const early = b.endedAt ? Date.parse(b.endedAt) : undefined;
  return early !== undefined ? early : Math.min(planned, now);
}

/** "Ended early by the driver (planned until …)" — its time ISO —, "As planned", or "On a break now", in the reader's words. */
function breakEndedWords(b: ShiftBreak, now: number, say: SayWhy): string {
  if (b.rest) return say(said(b.rest === 'said' ? 'shiftFile.rest.said' : 'shiftFile.rest.stood'));
  if (b.endedAt) return say(said('shiftFile.break.endedEarly', { until: b.until }));
  return say(said(Date.parse(b.until) > now ? 'shiftFile.break.running' : 'shiftFile.break.asPlanned'));
}

/** The reason bags stayed aboard, in the reader's words, begun as a cell is: "A run over several days". */
function whyWords(a: Assignment, say: SayWhy): string {
  if (!a.leftAboard) return '';
  const words = say(said(`leftAboard.reason.${a.leftAboard.why}` as NoticeKey));
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** How the shift ended, in the reader's words. */
function endedWords(a: Assignment, say: SayWhy): string {
  if (a.status !== 'ended') return say(said('shiftFile.ended.running'));
  const by: ShiftEndedBy | undefined = a.endedBy ?? (a.endedIdle ? 'idle' : undefined);
  return say(said(by ? ENDED_BY_PHRASE[by] : 'shiftFile.ended.unknown'));
}

export interface ShiftCsvInput {
  shifts: Assignment[];
  /** A vehicle's plate, by its id (the id where it is gone). */
  plateOf: (vehicleId: string) => string;
  /** With a "Driver" column: the office's file. */
  nameOf?: (driverDid: string) => string;
  now?: number;
  /** The reader's language (problem.filter.ts sayWhyFor): English where the call asks in none. */
  say?: SayWhy;
}

/** The rows of the file, oldest shift first. */
export function shiftsToCsv({ shifts, plateOf, nameOf, now = Date.now(), say = inEnglish }: ShiftCsvInput): string {
  const shiftRow = say(said('shiftFile.row.shift'));
  const breakRow = say(said('shiftFile.row.break'));
  const restRow = say(said('shiftFile.row.rest'));
  const rows: Array<Array<string | number>> = [];
  for (const a of [...shifts].sort((x, y) => x.startedAt.localeCompare(y.startedAt))) {
    const end = a.status === 'ended' && a.endedAt ? Date.parse(a.endedAt) : now;
    const breaks = a.breaks ?? [];
    const onBreak = breaks.reduce((n, b) => n + Math.max(0, breakEnd(b, now) - Date.parse(b.from)), 0);
    const who = nameOf ? [nameOf(a.driverDid)] : [];
    const plate = plateOf(a.vehicleId);
    rows.push([shiftRow, a.assignmentId, ...who, a.startedAt, a.status === 'ended' ? (a.endedAt ?? '') : '', endedWords(a, say), hours(end - Date.parse(a.startedAt)), hours(onBreak), plate, a.leftAboard?.bags ?? '', whyWords(a, say)]);
    for (const b of breaks) {
      const to = breakEnd(b, now);
      rows.push([b.rest ? restRow : breakRow, a.assignmentId, ...who, b.from, b.endedAt ?? (Date.parse(b.until) > now ? '' : b.until), breakEndedWords(b, now, say), '', hours(to - Date.parse(b.from)), plate, '', '']);
    }
  }
  return toCsv((nameOf ? FLEET_SHIFT_COLUMN_PHRASES : SHIFT_COLUMN_PHRASES).map((k) => say(said(k))), rows);
}

/** A day as YYYY-MM-DD. */
export const isShiftDay = (s: string | undefined): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(`${s}T00:00:00Z`));

/**
 * THE DAYS AN OFFICE'S FILE COVERS, as it picked them: a from and a to, both days (the practice of time-sheet exports: a period, the
 * last month by default — from the same day a month ago to today, UTC). Undefined where the days are wrong: the door refuses then.
 */
export function shiftPeriod(from: string | undefined, to: string | undefined, now: number = Date.now()): { from: string; to: string } | undefined {
  const today = new Date(now);
  const monthAgo = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, today.getUTCDate()));
  const f = from?.trim() || monthAgo.toISOString().slice(0, 10);
  const t = to?.trim() || today.toISOString().slice(0, 10);
  if (!isShiftDay(f) || !isShiftDay(t) || t < f) return undefined;
  return { from: f, to: t };
}

/** The shifts that started within the days, as the file counts them. */
export function shiftsWithin(shifts: Assignment[], period: { from: string; to: string }): Assignment[] {
  return shifts.filter((a) => withinDates(a.startedAt, period.from, period.to));
}
