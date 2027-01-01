import type { StepState } from './GuidedSteps';
import { FAR_PCT, rateTyped, type RateView } from './exchangeRates';

/**
 * 2027-01-01 — AN EXCHANGE RATE SET BY HAND, STEP BY STEP (the owner: "Build the exchange rates first"): whose turn it is at each step, and what
 * may be wrong with a figure as it is typed. Pure, so that every trap found by walking it is a test here:
 *  - a bank in Europe writes 1 EUR = 1.07 USD, and our form asked for the euros in a dollar: turned the wrong way a price is a seventh off;
 *  - a bank in Ethiopia has the euro's line under the dollar's, 7% apart: too little for the old form to say a word;
 *  - a slipped comma is ten times off.
 */
export const RATE_STEPS = ['look', 'figure', 'ask', 'second', 'back'] as const;
export type RateStep = (typeof RATE_STEPS)[number];

/** A line of a bank's list: one of `one` is so many `in`. */
export interface RateLine {
  one: string;
  in: string;
}
export const sameLine = (a: RateLine, b: RateLine): boolean => a.one === b.one && a.in === b.in;
const USD = 'USD';
const EUR = 'EUR';
/** Money of which a dollar buys only a few: its own banks write how many dollars ONE of it is worth. */
const STRONG_BELOW = 5;

/** The ways a source may write this currency's rate, the likeliest first. `euro`: how many euros one US dollar buys, where that is known. */
export function linesFor(currency: string, perBase: number | undefined, euro: number | undefined): RateLine[] {
  const dollar: RateLine = { one: USD, in: currency };
  const turned: RateLine = { one: currency, in: USD };
  if (currency === EUR) return [turned, dollar];
  const own = perBase === undefined ? [dollar, turned] : perBase < STRONG_BELOW ? [turned, dollar] : [dollar];
  return euro ? [...own, { one: EUR, in: currency }] : own;
}

/** What a figure on that line comes to: how many of the currency one US dollar buys. The server works out the one that is kept. */
export function perBaseOf(line: RateLine, is: number, currency: string, euro: number | undefined): number | undefined {
  const other = line.one === currency ? line.in : line.one;
  const per = other === USD ? 1 : other === EUR ? euro : undefined;
  if (!per || !(is > 0)) return undefined;
  return line.one === currency ? per / is : per * is;
}

/** The other way round: what that line would say at this rate. */
function onLine(line: RateLine, perBase: number, currency: string, euro: number | undefined): number | undefined {
  const other = line.one === currency ? line.in : line.one;
  const per = other === USD ? 1 : other === EUR ? euro : undefined;
  if (!per) return undefined;
  return line.one === currency ? per / perBase : perBase / per;
}

/** What to hold a figure against: the daily rate where there is one; a rate nobody confirmed, or one set by hand, only where there is none. */
export const knownRate = (v: Pick<RateView, 'from' | 'perBase' | 'daily' | 'held'>): number | undefined =>
  v.from === 'central_banks' || v.from === 'market' ? v.perBase : v.held ? (v.perBase ?? v.held.perBase) : (v.daily?.perBase ?? v.perBase);

const apart = (a: number, b: number): number => Math.max(a / b, b / a) - 1;

export type Slip = { kind: 'line'; line: RateLine } | { kind: 'comma'; times: number; above: boolean } | { kind: 'far' };
/** As near as a bank's own rate lies to the market's: a figure this near another line was most likely copied from it. */
const NEAR = 0.03;
/** Ten times off is a slipped comma also where the figure itself is a good deal from the rate we know. */
const ABOUT = 0.35;

/** What is most likely wrong with a figure on that line, or null: nothing stops anybody, it is asked before a colleague has to find it. */
export function slipOf(line: RateLine, is: number, currency: string, known: number | undefined, euro: number | undefined): Slip | null {
  const expected = known && onLine(line, known, currency, euro);
  if (!expected || !(is > 0)) return null;
  const off = apart(is, expected);
  if (off <= 0.02) return null;
  for (const other of linesFor(currency, undefined, euro)) {
    if (sameLine(other, line)) continue;
    const there = onLine(other, known, currency, euro);
    const near = there ? apart(is, there) : Infinity;
    if (near <= NEAR && near < off / 3) return { kind: 'line', line: other };
  }
  for (const times of [10, 100, 1000]) {
    if (apart(is, expected * times) <= ABOUT) return { kind: 'comma', times, above: true };
    if (apart(is, expected / times) <= ABOUT) return { kind: 'comma', times, above: false };
  }
  return off > FAR_PCT / 100 ? { kind: 'far' } : null;
}

/* ------------------------------------------------------------------------------ what is being filled in -- */

/** How long it is used: a week, a month, until a day of one's own, or until somebody goes back to the daily rate. */
export const HOW_LONG = ['week', 'month', 'day', 'open'] as const;
export type HowLong = (typeof HOW_LONG)[number];

/** A rate somebody began to ask for, kept while they look elsewhere in the console. */
export interface RateDraft {
  line: RateLine;
  text: string;
  source: string;
  link: string;
  reason: string;
  howLong: HowLong | null;
  day: string;
}
export const draftOf = (line: RateLine, over: Partial<RateDraft> = {}): RateDraft => ({ line, text: '', source: '', link: '', reason: '', howLong: null, day: '', ...over });

const LINK = /^https:\/\/[^\s/]+\.[^\s]+$/;
export const linkFits = (link: string): boolean => !link.trim() || LINK.test(link.trim());
export const figureReady = (d: RateDraft): boolean => rateTyped(d.text) !== null && d.source.trim().length >= 2 && linkFits(d.link);

const dayFrom = (now: number, days: number): string => new Date(now + days * 86_400_000).toISOString().slice(0, 10);
/** The first and the last day that can be chosen (the server's own bounds). */
export const daysThatFit = (now: number = Date.now()): { first: string; last: string } => ({ first: dayFrom(now, 0), last: dayFrom(now, 365) });

/** The last day it is used; '' where it has none; null while that is not chosen yet. */
export function lastDayOf(d: Pick<RateDraft, 'howLong' | 'day'>, now: number = Date.now()): string | null {
  if (d.howLong === 'week') return dayFrom(now, 7);
  if (d.howLong === 'month') return dayFrom(now, 30);
  if (d.howLong === 'open') return '';
  const { first, last } = daysThatFit(now);
  return d.howLong === 'day' && d.day >= first && d.day <= last ? d.day : null;
}
export const askReady = (d: RateDraft, now: number = Date.now()): boolean => figureReady(d) && d.reason.trim().length >= 5 && lastDayOf(d, now) !== null;

/* ---------------------------------------------------------------------------------- where it stands -- */

/** One set by hand that somebody should look at again: its last day is over, or the daily one moved far since it was approved (the server says). */
export const handWants = (v: RateView): boolean => Boolean(v.hand && v.from === 'hand' && (v.hand.over || v.hand.drifted));
/** Is there anything about the rate itself that asks for a person? */
export const rateWants = (v: RateView): boolean => Boolean(v.held || v.old || v.from === 'start' || v.perBase === undefined);

export function rateSteps(v: RateView, draft: RateDraft | null): Array<{ key: RateStep; state: StepState }> {
  const row = (...states: StepState[]) => RATE_STEPS.map((key, i) => ({ key, state: states[i] }));
  if (v.proposal) return row('done', 'done', 'done', v.proposal.mine ? 'waits' : 'now', 'todo');
  if (draft) return figureReady(draft) ? row('done', 'done', 'now', 'todo', 'todo') : row('done', 'now', 'todo', 'todo', 'todo');
  if (v.from === 'hand') return row('done', 'done', 'done', 'done', handWants(v) ? 'now' : 'todo');
  // The daily rate, in order: nothing has to be done, and the steps say so.
  return rateWants(v) ? row('now', 'todo', 'todo', 'todo', 'todo') : row('done', 'skip', 'skip', 'skip', 'skip');
}

/** The step they open at: what waits for a second person; then a rate by hand in use; else how it stands. */
export const rateStepToOpen = (v: RateView, draft: RateDraft | null): RateStep => (v.proposal ? 'second' : draft ? (figureReady(draft) ? 'ask' : 'figure') : v.from === 'hand' ? 'back' : 'look');

/* ------------------------------------------------------------------------------------ what it is worth -- */

/** A hundred of one money in another, at the rate in use and at the one asked for: what somebody who knows both can tell at a glance. */
export interface Worth {
  of: string;
  in: string;
  now?: number;
  then?: number;
}
export function worthOf(v: RateView, next: number | undefined, euro: number | undefined, others: Array<{ currency: string; perBase?: number }>): Worth[] {
  const near: Array<{ currency: string; perBase: number }> = [{ currency: USD, perBase: 1 }, ...(euro ? [{ currency: EUR, perBase: euro }] : [])];
  for (const o of others) if (o.perBase && !near.some((n) => n.currency === o.currency)) near.push({ currency: o.currency, perBase: o.perBase });
  const strong = (v.perBase ?? next ?? 100) < STRONG_BELOW;
  return near
    .filter((n) => n.currency !== v.currency)
    .slice(0, 3)
    .map((n) => {
      const at = (perBase: number | undefined) => (perBase === undefined ? undefined : Math.round((strong ? (100 * n.perBase) / perBase : (100 * perBase) / n.perBase) * 100) / 100);
      return { of: strong ? v.currency : n.currency, in: strong ? n.currency : v.currency, now: at(v.perBase), then: at(next) };
    });
}
