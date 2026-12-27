import type { NumbersView } from '../../lib/sbg/personas/numbers';
import { formatDate, formatNumber, type Translate } from '../i18n';

/** A share is said as a share only from this many on: "3 of 4" says it better than "75%", and "100%" of one says too much. */
export const PERCENT_LEAST = 10;

/** One bar: its words, its count. */
export interface Bar {
  key: string;
  label: string;
  count: number;
}

const DAY = 86_400_000;
const at = (day: string): number => Date.parse(`${day}T12:00:00.000Z`);
const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** A day the server names, as the reader writes it: the day itself, whatever clock the phone keeps. */
export const dayShort = (day: string): string => formatDate(`${day}T12:00:00.000Z`, { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const spanShort = (from: string, to: string): string => (from === to ? dayShort(from) : `${dayShort(from)} – ${dayShort(to)}`);
/** The weekday by its number, Sunday first; 4 January 2026 was one. */
export const weekdayName = (n: number, how: 'short' | 'long' = 'long'): string => formatDate(Date.UTC(2026, 0, 4 + n, 12), { weekday: how, timeZone: 'UTC' });
const two = (n: number): string => String(n).padStart(2, '0');
export const hourSpan = (from: number, hours = 1): string => `${two(from)}:00 – ${two(from + hours)}:00`;

/** What the period is called on its own line. */
export function periodName(p: NumbersView['period']): string {
  if (p.kind === 'year') return p.from.slice(0, 4);
  if (p.kind === 'month') return formatDate(`${p.from}T12:00:00.000Z`, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return spanShort(p.from, p.to);
}

/** A day in the period before, or after, this one: what the next read asks for. */
export const stepFrom = (p: NumbersView['period'], by: -1 | 1): string => dayOf(by < 0 ? at(p.from) - DAY : at(p.to) + DAY);

/** THE BARS: a week by day, a month by week (Sunday to Saturday: thirty-one days do not fit a phone), a year by month. */
export function barsOf(v: Pick<NumbersView, 'period' | 'bars'>): Bar[] {
  if (v.period.kind === 'year') return v.bars.map((b) => ({ key: b.at, label: formatDate(`${b.at}-15T12:00:00.000Z`, { month: 'short', timeZone: 'UTC' }), count: b.count }));
  if (v.period.kind === 'week') return v.bars.map((b) => ({ key: b.at, label: `${weekdayName(new Date(at(b.at)).getUTCDay(), 'short')} ${dayShort(b.at)}`, count: b.count }));
  const weeks: Array<{ from: string; to: string; count: number }> = [];
  for (const b of v.bars) {
    const last = weeks[weeks.length - 1];
    if (!last || new Date(at(b.at)).getUTCDay() === 0) weeks.push({ from: b.at, to: b.at, count: b.count });
    else {
      last.to = b.at;
      last.count += b.count;
    }
  }
  return weeks.map((w) => ({ key: w.from, label: spanShort(w.from, w.to), count: w.count }));
}

export const weekdayBars = (v: Pick<NumbersView, 'busy'>): Bar[] => v.busy.weekdays.map((count, n) => ({ key: String(n), label: weekdayName(n), count }));

/** By three hours, from the first with work in it to the last: the night nobody works is not drawn. */
export function hourBars(v: Pick<NumbersView, 'busy'>): Bar[] {
  const parts = Array.from({ length: 8 }, (_, i) => ({ key: String(i * 3), label: hourSpan(i * 3, 3), count: v.busy.hours.slice(i * 3, i * 3 + 3).reduce((a, b) => a + b, 0) }));
  const first = parts.findIndex((p) => p.count > 0);
  if (first < 0) return [];
  return parts.slice(first, parts.length - [...parts].reverse().findIndex((p) => p.count > 0));
}

/** How it stands against the period before, as far as this one has gone. Nothing where that was not counted. */
export function againstBefore(v: Pick<NumbersView, 'total' | 'before'>, t: Translate): string | undefined {
  if (!v.before.known || (!v.total && !v.before.total)) return undefined;
  const days = spanShort(v.before.from, v.before.to);
  const by = v.total - v.before.total;
  if (!by) return t('numbers.same', { days });
  return t(by > 0 ? 'numbers.more' : 'numbers.fewer', { count: Math.abs(by), days });
}

export const ofThem = (n: number, of: number, t: Translate): string =>
  of >= PERCENT_LEAST ? t('numbers.well.share', { count: n, of, percent: formatNumber(n / of, { style: 'percent', maximumFractionDigits: 0 }) }) : t('numbers.well.of', { count: n, of });

/** A wait on the shelf as it is said: hours under two days, days and hours over. */
export function waitSaid(minutes: number, t: Translate): string {
  const hours = Math.round(minutes / 60);
  if (hours < 1) return t('numbers.well.underAnHour');
  if (hours < 48) return t('numbers.well.hours', { hours });
  return t('numbers.well.days', { days: Math.round(hours / 24) });
}

export interface WellLine {
  key: string;
  label: string;
  value: string;
  /** What is counted, where the label alone would leave a doubt. */
  note?: string;
}

/** HOW WELL IT WENT, in lines of a label and what it was. A line with nothing behind it is not there. */
export function wellLines(v: Pick<NumbersView, 'kind' | 'parts' | 'rating'>, t: Translate): WellLine[] {
  const p = v.parts;
  const lines: WellLine[] = [];
  if (p.timed) lines.push({ key: 'onTime', label: t('numbers.well.onTime'), value: ofThem(p.onTime ?? 0, p.timed, t), note: t('numbers.well.onTimeNote') });
  if (p.visited) lines.push({ key: 'firstVisit', label: t('numbers.well.firstVisit'), value: ofThem(p.firstVisit ?? 0, p.visited, t) });
  if (p.handedOut) lines.push({ key: 'shelf', label: t('numbers.well.shelf'), value: waitSaid((p.waitedMin ?? 0) / p.handedOut, t) });
  if (v.rating && !v.rating.isNew) lines.push({ key: 'rating', label: t('numbers.well.rating'), value: t('numbers.well.rated', { average: formatNumber(v.rating.average, { maximumFractionDigits: 1 }), count: v.rating.count }) });
  return lines;
}

/** What the total is made of. */
export function madeOf(v: Pick<NumbersView, 'kind' | 'parts' | 'total'>, t: Translate): string | undefined {
  if (!v.total) return undefined;
  const p = v.parts;
  return v.kind === 'driver' ? t('numbers.split.driver', { parcels: p.parcels ?? 0, loads: p.loads ?? 0 }) : t('numbers.split.shop', { taken: p.takenIn ?? 0, out: p.handedOut ?? 0 });
}
