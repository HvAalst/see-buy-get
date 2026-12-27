import type { NumbersOf, NumbersView } from '../../lib/sbg/personas/numbers';
import { formatDate, formatNumber, getLocale, type MessageKey, type Translate } from '../i18n';
import { countryNameIn } from '../documents/documents';
import type { RecapSays } from './recapPicture';

/** What each kind of party's row, total and foot are called. */
export const ROW_WORD: Record<NumbersOf, MessageKey> = { driver: 'numbers.row.driver', shop: 'numbers.row.shop', hub: 'numbers.row.hub', store: 'numbers.row.store', fleet: 'numbers.row.fleet' };
export const TOTAL_WORD: Record<NumbersOf, MessageKey> = { driver: 'numbers.total.driver', shop: 'numbers.total.shop', hub: 'numbers.total.hub', store: 'numbers.total.store', fleet: 'numbers.total.fleet' };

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

const ratingSaid = (r: { average: number; count: number }, t: Translate): string => t('numbers.well.rated', { average: formatNumber(r.average, { maximumFractionDigits: 1 }), count: r.count });

/** HOW WELL IT WENT, in lines of a label and what it was. A line with nothing behind it is not there. */
export function wellLines(v: Pick<NumbersView, 'kind' | 'parts' | 'rating' | 'within'>, t: Translate): WellLine[] {
  const p = v.parts;
  const lines: WellLine[] = [];
  if (v.kind === 'store') {
    if (p.handedIn && v.within) lines.push({ key: 'soon', label: t('numbers.well.storeSoon', { hours: v.within }), value: ofThem(p.soon ?? 0, p.handedIn, t) });
    if (p.timed) lines.push({ key: 'onTime', label: t('numbers.well.storeOnTime'), value: ofThem(p.onTime ?? 0, p.timed, t), note: t('numbers.well.storeOnTimeNote') });
    const ended = (p.collected ?? 0) + (p.back ?? 0);
    if (ended) lines.push({ key: 'collected', label: t('numbers.well.collected'), value: ofThem(p.collected ?? 0, ended, t), note: t('numbers.well.collectedNote') });
    if (p.collected) lines.push({ key: 'wait', label: t('numbers.well.storeWait'), value: waitSaid((p.waitedMin ?? 0) / p.collected, t) });
  } else if (p.timed) lines.push({ key: 'onTime', label: t('numbers.well.onTime'), value: ofThem(p.onTime ?? 0, p.timed, t), note: t(v.kind === 'fleet' ? 'numbers.well.fleetOnTimeNote' : 'numbers.well.onTimeNote') });
  if (v.kind === 'hub' && p.sentOn) {
    if (v.within) lines.push({ key: 'soon', label: t('numbers.well.hubSoon', { hours: v.within }), value: ofThem(p.soon ?? 0, p.sentOn, t) });
    lines.push({ key: 'wait', label: t('numbers.well.hubWait'), value: waitSaid((p.waitedMin ?? 0) / p.sentOn, t) });
  }
  if (p.visited) lines.push({ key: 'firstVisit', label: t('numbers.well.firstVisit'), value: ofThem(p.firstVisit ?? 0, p.visited, t) });
  if (p.handedOut) lines.push({ key: 'shelf', label: t('numbers.well.shelf'), value: waitSaid((p.waitedMin ?? 0) / p.handedOut, t) });
  if (v.rating && !v.rating.isNew) lines.push({ key: 'rating', label: t(v.kind === 'fleet' ? 'numbers.well.fleetRating' : 'numbers.well.rating'), value: ratingSaid(v.rating, t) });
  return lines;
}

/**
 * WHERE ONE STANDS among those who do the same work in the same town, or country where too few do in the town: how many of the others do
 * better, in quarters, and what half of them have. Never a place in a row, a name, or somebody else's figure.
 */
export function standingLines(s: NonNullable<NumbersView['standing']>, t: Translate): { says: string; middle: string; basis: string } {
  const rated = s.measure === 'rating';
  return {
    says: t(`numbers.stand.${s.measure}.${s.quarter}`),
    middle: rated
      ? t('numbers.stand.middleRating', { average: formatNumber(s.middle, { maximumFractionDigits: 1 }) })
      : t('numbers.stand.middleOnTime', { percent: formatNumber(s.middle, { style: 'percent', maximumFractionDigits: 0 }) }),
    basis: [t('numbers.stand.basis', { place: s.town ?? countryNameIn(s.country, getLocale()), count: s.among }), rated ? '' : t('numbers.busy.basis')].filter(Boolean).join(' '),
  };
}

/** One driver of a fleet, in lines: how much, how much of it on time, and their rating. */
export function crewLines(c: NonNullable<NumbersView['crew']>[number], t: Translate): string[] {
  return [
    t('numbers.crew.count', { count: c.total }),
    c.parts.timed ? `${t('numbers.well.onTime')}: ${ofThem(c.parts.onTime ?? 0, c.parts.timed, t)}` : '',
    c.rating && !c.rating.isNew ? ratingSaid(c.rating, t) : '',
  ].filter(Boolean);
}

/** What the fleet's drivers did who are no longer with it: in its total, and in nobody's line. */
export const crewGone = (v: Pick<NumbersView, 'total' | 'crew'>): number => Math.max(0, v.total - (v.crew ?? []).reduce((n, c) => n + c.total, 0));

/** Who sees these numbers, and how long they are kept. */
export function whoSees(v: Pick<NumbersView, 'kind' | 'seenBy'>, t: Translate): string {
  if (v.kind === 'driver' && v.seenBy) return t('numbers.who.driverFleet', { company: v.seenBy });
  if (v.kind === 'shop') return t('numbers.who.shop');
  if (v.kind === 'hub') return t('numbers.who.hub');
  if (v.kind === 'fleet') return t('numbers.who.fleet');
  return t('numbers.who.driver');
}

/* ---------------------------------------------------------------------------------------------------------- a year looked back on -- */

/** The row that opens it, and the year's own words on the picture. */
export const MY_WORD: Record<NumbersOf, MessageKey> = { driver: 'numbers.recap.my.driver', shop: 'numbers.recap.my.shop', hub: 'numbers.recap.my.hub', store: 'numbers.recap.my.store', fleet: 'numbers.recap.my.fleet' };

const monthName = (month: string): string => formatDate(`${month}-15T12:00:00.000Z`, { month: 'long', timeZone: 'UTC' });
const dayLong = (day: string): string => formatDate(`${day}T12:00:00.000Z`, { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** When the year was busiest, in lines: its date and month with how many, its day of the week, its hour. */
export function yearLines(y: NonNullable<NumbersView['year']>, t: Translate): WellLine[] {
  return [
    { key: 'month', label: t('numbers.recap.month'), value: `${monthName(y.topMonth.at)} (${y.topMonth.count})` },
    { key: 'date', label: t('numbers.recap.date'), value: `${dayLong(y.topDate.at)} (${y.topDate.count})` },
    { key: 'weekday', label: t('numbers.recap.weekday'), value: weekdayName(y.topDay) },
    { key: 'hour', label: t('numbers.busy.hour'), value: hourSpan(y.topHour) },
  ];
}

/** The one figure of how well it went that a picture carries: a share of ten or more, or a shop's rating once it has one. */
export function recapWell(v: Pick<NumbersView, 'kind' | 'parts' | 'rating' | 'within'>, t: Translate): RecapSays['facts'][number] | undefined {
  const share = (n: number, of: number) => formatNumber(n / of, { style: 'percent', maximumFractionDigits: 0 });
  const p = v.parts;
  if (v.kind === 'shop') return v.rating && !v.rating.isNew ? { value: formatNumber(v.rating.average, { maximumFractionDigits: 1 }), label: t('numbers.recap.my.rating') } : undefined;
  if (v.kind === 'hub') return v.within && (p.sentOn ?? 0) >= PERCENT_LEAST ? { value: share(p.soon ?? 0, p.sentOn!), label: t('numbers.recap.my.soon', { hours: v.within }) } : undefined;
  return (p.timed ?? 0) >= PERCENT_LEAST ? { value: share(p.onTime ?? 0, p.timed!), label: t('numbers.recap.my.onTime') } : undefined;
}

/** EVERYTHING ON THE PICTURE, and nothing else is: no name, no town, no money, nobody else. */
export function recapSays(v: NumbersView, well: boolean, t: Translate): RecapSays {
  const fact = well ? recapWell(v, t) : undefined;
  const y = v.year;
  return {
    year: v.period.from.slice(0, 4),
    total: formatNumber(v.total),
    what: t(MY_WORD[v.kind]),
    facts: [
      ...(fact ? [fact] : []),
      ...(y ? [{ value: weekdayName(y.topDay), label: t('numbers.recap.my.weekday') }, { value: `${dayLong(y.topDate.at)} (${y.topDate.count})`, label: t('numbers.recap.my.date') }] : []),
    ],
  };
}

/** What the total is made of. */
export function madeOf(v: Pick<NumbersView, 'kind' | 'parts' | 'total'>, t: Translate): string | undefined {
  // A store's total is one thing: the parcels it handed in.
  if (!v.total || v.kind === 'store') return undefined;
  const p = v.parts;
  if (v.kind === 'hub') return t('numbers.split.hub', { arrived: p.arrived ?? 0, sent: p.sentOn ?? 0 });
  return v.kind === 'driver' || v.kind === 'fleet' ? t('numbers.split.driver', { parcels: p.parcels ?? 0, loads: p.loads ?? 0 }) : t('numbers.split.shop', { taken: p.takenIn ?? 0, out: p.handedOut ?? 0 });
}
