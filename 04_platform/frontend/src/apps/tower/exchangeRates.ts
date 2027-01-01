import { formatNumber, type MessageKey } from '../../shared/i18n';
import { stamp, stampDay } from './stamp';

/**
 * 2026-12-24 — THE EXCHANGE RATES AS THE CONSOLE SAYS THEM (backend exchange-rates.service.ts): one currency a row, how many of it one US
 * dollar buys, where that comes from and of which day, and what waits on a person. Pure: every line is chosen here and tested here.
 */
export type DailySource = 'central_banks' | 'market';

export interface RateChange {
  at: string;
  /** `ended`: the last day of a rate by hand was over, and the daily one took over by itself. */
  kind: 'hand' | 'declined' | 'withdrawn' | 'daily' | 'ended';
  by: string;
  askedBy?: string;
  from?: number;
  to?: number;
  reason?: string;
}

/** 2027-01-01 — what a rate by hand carries: as its source writes it (one `one` is so many `in`), where that stands, and its last day. */
export interface ByHand {
  quoted?: { one: string; is: number; in: string };
  source?: string;
  link?: string;
  until?: string;
}
export type RateProposal = { perBase: number; reason: string; by: string; at: string; mine: boolean; movePct?: number } & ByHand;

export interface RateView {
  currency: string;
  /** Ours that pay with it, and every country that does: a rate for it counts in all of them. */
  countries: string[];
  paysIn: string[];
  /** Who else keeps its money and can be the second person, by name. Absent where the server does not know. */
  seconds?: string[];
  perBase?: number;
  from?: DailySource | 'hand' | 'start';
  day?: string;
  at?: string;
  old: boolean;
  daily?: { perBase: number; day: string; from: DailySource };
  apartPct?: number;
  held?: { perBase: number; day: string; from: DailySource; why: 'differs' | 'unchecked'; other?: number; since: string };
  /** `over`: its last day has passed, and the daily rate could not take over. */
  hand?: { askedBy: string; approvedBy: string; at: string; reason: string; over?: boolean; drifted?: boolean } & ByHand;
  proposal?: RateProposal;
  changes: RateChange[];
}

export interface RateList {
  base: string;
  /** How many euros one US dollar buys: what the euro's line of a bank's list is counted through. */
  euro?: number;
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

/** Thousands kept apart by a space, a comma or a point, where nothing else can be meant: 1,734.39 or 1.734,39 or 1 734 or 1,734,390. */
const GROUPED = /^\d{1,3}(?:([ .,])\d{3})(?:\1\d{3})*([.,]\d+)?$/;

/**
 * A rate as typed, with a comma or a point for the decimals; null where it is no number above zero. 2027-01-01 — it is copied the way a bank
 * writes it, so thousands may be kept apart. "1,734" alone is one and three quarters: what it comes to is said beside it, and a comma a
 * thousand times out of place is asked about.
 */
export function rateTyped(text: string): number | null {
  let s = text.trim().replace(/[\s’']/g, ' ');
  const [, apart, decimals] = GROUPED.exec(s) ?? [];
  if (apart && decimals?.[0] !== apart && (decimals || apart === ' ' || s.split(apart).length > 2)) s = s.slice(0, s.length - (decimals?.length ?? 0)).split(apart).join('') + (decimals ?? '');
  s = s.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** A market day (YYYY-MM-DD), as the console writes every day: the day itself, which no clock moves to the day before. */
export const marketDay = (day: string): string => stampDay(day) || day;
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
export const wantsLooking = (v: RateView): boolean => Boolean(v.proposal || v.held || v.old || v.hand?.over || v.hand?.drifted);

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
  if (v.hand?.over) return t('tower.fx.back.over', { day: stampDay(v.hand.until ?? '') });
  if (v.hand?.drifted) return t('tower.fx.back.drifted');
  return null;
}

/** One change, as it is read back later: when, what became what, by whom and why. */
export function changeLine(c: RateChange, t: T): string {
  const when = stamp(c.at);
  const to = c.to === undefined ? '' : rateShown(c.to);
  const vars = { when, to, name: c.by, askedBy: c.askedBy ?? '', reason: c.reason ?? '' };
  if (c.kind === 'hand') return c.from === undefined ? t('tower.fxrates.change.handNew', vars) : t('tower.fxrates.change.hand', { ...vars, from: rateShown(c.from) });
  if (c.kind === 'daily' || c.kind === 'ended') return t(c.kind === 'ended' ? 'tower.fx.change.ended' : 'tower.fxrates.change.daily', { ...vars, from: c.from === undefined ? '' : rateShown(c.from) });
  return t(c.kind === 'declined' ? 'tower.fxrates.change.declined' : 'tower.fxrates.change.withdrawn', vars);
}

/** How the reading is doing: when it last came in, or that this server does not read; and which source said nothing. */
export function feedLines(feed: RateList['feed'], t: T): { line: string; silent: string | null } {
  if (!feed.on) return { line: t('tower.fxrates.notRead'), silent: null };
  const line = feed.lastAt ? t('tower.fxrates.readAt', { when: stamp(feed.lastAt) }) : t('tower.fxrates.readNotYet');
  const silent = feed.silent.length > 1 ? 'tower.fxrates.silent.both' : feed.silent[0] === 'market' ? 'tower.fxrates.silent.market' : feed.silent[0] ? 'tower.fxrates.silent.centralBanks' : null;
  return { line, silent: silent ? t(silent) : null };
}

/** Under a rate by hand: the last day it is used, or that it has none. */
export const untilLine = (v: RateView, t: T): string | null => (v.from !== 'hand' || !v.hand || v.hand.over ? null : v.hand.until ? t('tower.fx.row.until', { day: stampDay(v.hand.until) }) : t('tower.fx.row.open'));

/** The element id of a currency's row: what a notice's link brings into sight. */
export const rateRowId = (currency: string): string => `rate-${currency}`;
