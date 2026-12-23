import { formatDate, formatNumber, type MessageKey } from '../../shared/i18n';

/**
 * 2026-12-24 — THE EXCHANGE RATES AS THE CONSOLE SAYS THEM (backend exchange-rates.service.ts): one currency a row, how many of it one US
 * dollar buys, where that comes from and of which day, and what waits on a person. Pure: every line is chosen here and tested here.
 */
export type DailySource = 'central_banks' | 'market';

export interface RateChange {
  at: string;
  kind: 'hand' | 'declined' | 'withdrawn' | 'daily';
  by: string;
  askedBy?: string;
  from?: number;
  to?: number;
  reason?: string;
}

export interface RateView {
  currency: string;
  countries: string[];
  perBase?: number;
  from?: DailySource | 'hand' | 'start';
  day?: string;
  at?: string;
  old: boolean;
  daily?: { perBase: number; day: string; from: DailySource };
  apartPct?: number;
  held?: { perBase: number; day: string; from: DailySource; why: 'differs' | 'unchecked'; other?: number; since: string };
  hand?: { askedBy: string; approvedBy: string; at: string; reason: string };
  proposal?: { perBase: number; reason: string; by: string; at: string; mine: boolean; movePct?: number };
  changes: RateChange[];
}

export interface RateList {
  base: string;
  feed: { on: boolean; lastAt?: string; silent: DailySource[] };
  items: RateView[];
}

type T = (key: MessageKey, vars?: Record<string, string | number>) => string;

/** How far from the rate in use a typed one is before the form asks to check it: a slipped comma is off by ten, not by a tenth. */
export const FAR_PCT = 10;

/** The source that asks to be named wherever its rates are used: its own words, the same in every language. */
export const MARKET_CREDIT = { name: 'Rates By Exchange Rate API', href: 'https://www.exchangerate-api.com' };
export const BANKS_CREDIT = { name: 'Frankfurter', href: 'https://frankfurter.dev' };

/** A rate as it is read: six figures, whether it is 4,334.92 shillings or 0.934821 of a euro. */
export const rateShown = (n: number): string => formatNumber(n, { maximumSignificantDigits: 6 });

/** A rate as typed, with a comma or a point for the decimals; null where it is no number above zero. "1.300,5" is no number: it is asked again, never guessed. */
export function rateTyped(text: string): number | null {
  const s = text.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** A market day (YYYY-MM-DD) in the reader's language: read at midday, so no clock moves it to the day before. */
export const marketDay = (day: string): string => formatDate(`${day}T12:00:00Z`, { dateStyle: 'medium' });
const stamp = (iso: string): string => formatDate(iso, { dateStyle: 'medium', timeStyle: 'short' });
const pctShown = (pct: number): string => formatNumber(Math.abs(pct), { maximumFractionDigits: 1 });

/** "2.3% above the rate in use" — or below it; nothing where they are the same. */
export function moveLine(pct: number | undefined, t: T): string | null {
  if (!pct) return null;
  return t(pct > 0 ? 'tower.fxrates.above' : 'tower.fxrates.below', { pct: pctShown(pct) });
}

/** How far a typed rate lies from the one in use, in percent. */
export const moveOf = (typed: number, inUse: number | undefined): number | undefined => (inUse ? Math.round((typed / inUse - 1) * 1000) / 10 : undefined);

/** What the row is called at a glance: where its rate comes from. */
export const FROM_TAG: Record<NonNullable<RateView['from']>, MessageKey> = {
  central_banks: 'tower.fxrates.tag.daily',
  market: 'tower.fxrates.tag.daily',
  hand: 'tower.fxrates.tag.hand',
  start: 'tower.fxrates.tag.start',
};

/** Does anything about it wait on a person: those are read first. */
export const wantsLooking = (v: RateView): boolean => Boolean(v.proposal || v.held || v.old);

/** Where the rate comes from, and of which day. */
export function sourceLine(v: RateView, t: T): string | null {
  if (v.hand && v.from === 'hand') return t('tower.fxrates.handBy', { name: v.hand.askedBy, second: v.hand.approvedBy, when: stamp(v.hand.at), reason: v.hand.reason });
  if (v.from === 'start') return t('tower.fxrates.from.start');
  if (v.from === 'central_banks' || v.from === 'market') return t(v.from === 'market' ? 'tower.fxrates.from.market' : 'tower.fxrates.from.centralBanks', { day: v.day ? marketDay(v.day) : v.at ? marketDay(v.at.slice(0, 10)) : '' });
  return null;
}

/** Beside a rate set by hand: what the daily one is, and how far apart they are. */
export function besideLine(v: RateView, t: T): string | null {
  if (v.from !== 'hand' || !v.daily) return null;
  const rate = rateShown(v.daily.perBase);
  if (!v.apartPct) return t('tower.fxrates.daySame', { rate });
  return t(v.apartPct > 0 ? 'tower.fxrates.dayAbove' : 'tower.fxrates.dayBelow', { rate, pct: pctShown(v.apartPct) });
}

/** What is wrong with it, where something is: a figure read and not used, or nobody confirming it any more. */
export function troubleLine(v: RateView, t: T): string | null {
  if (v.held) {
    const rate = rateShown(v.held.perBase);
    return v.held.why === 'differs' && v.held.other !== undefined ? t('tower.fxrates.heldDiffers', { rate, other: rateShown(v.held.other) }) : t('tower.fxrates.heldUnchecked', { rate });
  }
  if (v.old && v.at) return t('tower.fxrates.oldLine', { when: stamp(v.at) });
  return null;
}

/** One change, as it is read back later: when, what became what, by whom and why. */
export function changeLine(c: RateChange, t: T): string {
  const when = stamp(c.at);
  const to = c.to === undefined ? '' : rateShown(c.to);
  const vars = { when, to, name: c.by, askedBy: c.askedBy ?? '', reason: c.reason ?? '' };
  if (c.kind === 'hand') return c.from === undefined ? t('tower.fxrates.change.handNew', vars) : t('tower.fxrates.change.hand', { ...vars, from: rateShown(c.from) });
  if (c.kind === 'daily') return t('tower.fxrates.change.daily', { ...vars, from: c.from === undefined ? '' : rateShown(c.from) });
  return t(c.kind === 'declined' ? 'tower.fxrates.change.declined' : 'tower.fxrates.change.withdrawn', vars);
}

/** How the reading is doing: when it last came in, or that this server does not read; and which source said nothing. */
export function feedLines(feed: RateList['feed'], t: T): { line: string; silent: string | null } {
  if (!feed.on) return { line: t('tower.fxrates.notRead'), silent: null };
  const line = feed.lastAt ? t('tower.fxrates.readAt', { when: stamp(feed.lastAt) }) : t('tower.fxrates.readNotYet');
  const silent = feed.silent.length > 1 ? 'tower.fxrates.silent.both' : feed.silent[0] === 'market' ? 'tower.fxrates.silent.market' : feed.silent[0] ? 'tower.fxrates.silent.centralBanks' : null;
  return { line, silent: silent ? t(silent) : null };
}

/** The element id of a currency's row: what a notice's link brings into sight. */
export const rateRowId = (currency: string): string => `rate-${currency}`;
