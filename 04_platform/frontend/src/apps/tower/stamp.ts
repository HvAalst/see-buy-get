import { readerLocale } from '../../shared/i18n';

/**
 * ONE WAY OF WRITING A DATE AND A TIME IN THE CONSOLE (standard.css, ISO 9241-112: the same thing is written the same way on
 * every screen; the notation is ISO 8601's, year first and a 24-hour clock: 2026-12-24 22:37).
 *
 * The console wrote a moment as the browser's own language writes it: a month first for one member of staff and a day first for
 * the next, twelve hours here and twenty-four there, seconds on one screen and none on another — and, beside it, a time the
 * server had written in words on another clock. Staff of several countries read the same case; a date that can be read two ways
 * is a date somebody will read wrongly.
 *
 * Every moment is on the reader's own clock, the one on the wall where they sit. Never seconds: nothing in a queue is decided
 * by them, and they make two times harder to compare.
 *
 * THE CONSOLE TURNS IT ON; NOBODY ELSE DOES. The Business and Partner apps draw some of the screens in this folder, and their
 * readers are customers: for them a date stays as their own language and country write it ("24 Dec 2026, 22:37"), as in every
 * other app. So the notation is a switch, `standardStamps()`, which the console's entry (app.tsx) turns on beside its standard
 * sheet. With it off these same functions write the reader's way — still one form for a day, one for a time and one for a
 * moment, and still never seconds.
 */
let standard = false;

/** The console's entry calls this once; a test of the console's notation calls it, and puts it back. */
export function standardStamps(on = true): void {
  standard = on;
}

type At = string | number | Date | null | undefined;

const two = (n: number): string => String(n).padStart(2, '0');

function dateOf(at: At): Date | null {
  if (at === null || at === undefined || at === '') return null;
  const d = at instanceof Date ? at : new Date(at);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** The reader's own way (their language, their country's order): what a customer reads, and the console with the switch off. */
const theirWay = (d: Date, how: Intl.DateTimeFormatOptions): string => d.toLocaleString(readerLocale(), how);

/** A day with no time of day, as a record keeps one ("2026-12-24"): it is that day wherever it is read. */
const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const dayOnly = (at: At): at is string => typeof at === 'string' && DAY_ONLY.test(at);
/** Such a day at the middle of itself on the world's clock, to write it in words without any clock moving it. */
const noonOf = (day: string): Date | null => dateOf(`${day}T12:00:00Z`);

/**
 * A day: 2026-12-24. Nothing for a moment that cannot be read.
 *
 * A day a record keeps with no time is never read off the clock: read as a moment it would be midnight on the world's clock,
 * which is still the day before for anybody west of it.
 */
export function stampDay(at: At): string {
  if (dayOnly(at)) {
    const noon = noonOf(at);
    if (!noon) return '';
    return standard ? at : theirWay(noon, { dateStyle: 'medium', timeZone: 'UTC' });
  }
  const d = dateOf(at);
  if (!d) return '';
  return standard ? `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}` : theirWay(d, { dateStyle: 'medium' });
}

/**
 * A day counted on the world's clock, for what is counted there: a week of the pilot's board ends at Sunday midnight UTC, and a
 * box's day is the day the server wrote. Read on the reader's clock, such a day would be the one after for half the world.
 */
export function stampDayUtc(at: At): string {
  if (dayOnly(at)) return stampDay(at);
  const d = dateOf(at);
  if (!d) return '';
  return standard ? d.toISOString().slice(0, 10) : theirWay(d, { dateStyle: 'medium', timeZone: 'UTC' });
}

/**
 * A day with the day of the week before it — "Tuesday 2026-10-20" — for a closed day somebody plans around: the day of the
 * week is the one thing a date alone does not say. The reader's way says it whole: "Tuesday 20 October 2026".
 */
export function stampDayNamed(day: string): string {
  const noon = dayOnly(day) ? noonOf(day) : null;
  if (!noon) return day;
  if (!standard) return theirWay(noon, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return `${theirWay(noon, { weekday: 'long', timeZone: 'UTC' })} ${day}`;
}

/** A month a record keeps ("2026-12"): as it is, a day's notation without its day; the reader's way names it, "December 2026". */
export function stampMonth(month: string): string {
  const noon = /^\d{4}-\d{2}$/.test(month) ? noonOf(`${month}-01`) : null;
  if (!noon) return month;
  return standard ? month : theirWay(noon, { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** A time of day: 22:37. */
export function stampTime(at: At): string {
  const d = dateOf(at);
  if (!d) return '';
  return standard ? `${two(d.getHours())}:${two(d.getMinutes())}` : theirWay(d, { hour: '2-digit', minute: '2-digit' });
}

/** A moment: 2026-12-24 22:37. */
export function stamp(at: At): string {
  const d = dateOf(at);
  if (!d) return '';
  return standard ? `${stampDay(d)} ${stampTime(d)}` : theirWay(d, { dateStyle: 'medium', timeStyle: 'short' });
}

/**
 * A sentence the server wrote with a moment in it on the world's clock ("expected 2026-12-22 22:36 UTC"): the same sentence with
 * that moment on the reader's clock, written as every other moment on the screen is. Anything else in it stays as it was.
 */
export function stampsIn(text: string): string {
  return text.replace(/\b(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::\d{2})?(?: UTC|Z)(?![\w:])/g, (whole, day: string, time: string) => stamp(`${day}T${time}:00Z`) || whole);
}
