import { isSandbox } from '../runtime/sandbox';
import type { CurrencyCode } from './currency';
import { FX_BASE, type FxPoint } from './fx.service';

/**
 * 2026-12-24 — THE DAILY RATES, READ BY THEMSELVES (the owner: "If exchange is automated then build it"). Until now every rate was a number
 * typed once; by December the Ethiopian one was a third off the market, and nobody was told.
 *
 * Two public sources, read twice a day. Neither needs a key, and neither is told anything of ours: we ask for the day's rates against the
 * US dollar and keep the currencies we know.
 *  - THE CENTRAL BANKS, blended (frankfurter.dev: open source, 133 central banks and official bodies, Kenya's, Ethiopia's and Europe's
 *    among them). This is the rate that is used.
 *  - THE MARKET (open.er-api.com). This one guards the first: it is used itself only where the central banks have said nothing for days.
 *
 * A figure from outside is never taken blindly, because prices stand on it (`decideRate`): one close to the rate in use is taken; one that
 * is new to the book, or that moved more than a tenth, is taken only when both sources say the same — otherwise the rate in use stays and
 * staff are told. Pure: nothing here reads the internet by itself (exchange-rates.service.ts does).
 */

/** How far a rate may move from the one in use, or the two sources lie apart, before it is not taken on one source's word. */
export const FX_FAR = 0.1;
/** The oldest market day a rate is still taken from: a long holiday closes a central bank for days, not for more than a week. */
export const FX_DAY_MAX_AGE_D = 7;
/** After this many days without a word from the central banks about a currency in use, the market's rate may stand in. */
export const FX_SECOND_LEADS_AFTER_D = 3;
const DAY_MS = 86_400_000;

/** Which source a daily rate came from — kept on the rate, shown to staff. */
export type FxDailySource = 'central_banks' | 'market';

/** A rate a source gave: how many of the currency one US dollar buys, and the market day it is of (YYYY-MM-DD). */
export interface DayRate {
  perBase: number;
  day: string;
}
export type DayRates = Record<CurrencyCode, DayRate>;

export type RateDecision =
  /** Put it in the book. */
  | { act: 'take'; perBase: number; day: string; from: FxDailySource }
  /** Not taken on one source's word: the rate in use stays, and staff look. `differs`: the two sources disagree; `unchecked`: only one spoke. */
  | { act: 'hold'; perBase: number; day: string; from: FxDailySource; why: 'differs' | 'unchecked'; other?: number }
  /** Nothing usable was said today: the last rate stays. */
  | { act: 'keep'; why: 'no_answer' | 'old_day' };

/** How far two rates are apart, the same whichever is asked first: 0.1 is a tenth. */
export function farApart(a: number, b: number): number {
  return Math.max(a / b, b / a) - 1;
}

/** A figure that can be a rate at all, of a day that is not too old (nor in the future: a source with a wrong clock). */
function usable(r: DayRate | undefined, now: number): r is DayRate {
  if (!r || !Number.isFinite(r.perBase) || r.perBase <= 0) return false;
  const day = Date.parse(`${r.day}T00:00:00Z`);
  return Number.isFinite(day) && now - day <= (FX_DAY_MAX_AGE_D + 1) * DAY_MS && day - now <= DAY_MS;
}

/**
 * What to do with what the two sources say of one currency, given the rate in use. A rate from the seeded table is no rate anybody checked,
 * so it is not something to measure a move against: the first real one comes in only when both sources agree.
 */
export function decideRate(inUse: FxPoint | undefined, official: DayRate | undefined, market: DayRate | undefined, now: number): RateDecision {
  const o = usable(official, now) ? official : undefined;
  const m = usable(market, now) ? market : undefined;
  const settled = inUse && inUse.source !== 'seed' ? inUse : undefined;
  if (o && m && farApart(o.perBase, m.perBase) <= FX_FAR) return { act: 'take', perBase: o.perBase, day: o.day, from: 'central_banks' };
  // The market alone stands in only where the central banks have been silent for days: otherwise a source that missed one morning would
  // swing the rate to the other's figure and back.
  const mayStandIn = !settled || now - Date.parse(settled.at) > FX_SECOND_LEADS_AFTER_D * DAY_MS;
  const lead = o ? { ...o, from: 'central_banks' as const } : m && mayStandIn ? { ...m, from: 'market' as const } : undefined;
  if (!lead) return { act: 'keep', why: official && !o ? 'old_day' : 'no_answer' };
  if (settled && farApart(lead.perBase, settled.perBase) <= FX_FAR) return { act: 'take', perBase: lead.perBase, day: lead.day, from: lead.from };
  return { act: 'hold', perBase: lead.perBase, day: lead.day, from: lead.from, why: o && m ? 'differs' : 'unchecked', ...(o && m ? { other: m.perBase } : {}) };
}

/* -------------------------------------------------------------------------------- the sources -- */

export const CENTRAL_BANKS_URL = 'https://api.frankfurter.dev/v2/rates?base=USD';
export const MARKET_URL = 'https://open.er-api.com/v6/latest/USD';

/** What the central banks' answer holds: a list of `{ date, base, quote, rate }`. Anything that does not read is left out. */
export function readCentralBanks(body: unknown): DayRates {
  const out: DayRates = {};
  if (!Array.isArray(body)) return out;
  for (const row of body as Array<Record<string, unknown>>) {
    if (row?.base !== FX_BASE || typeof row.quote !== 'string' || typeof row.rate !== 'number' || typeof row.date !== 'string') continue;
    if (!/^[A-Z]{3}$/.test(row.quote) || !/^\d{4}-\d{2}-\d{2}$/.test(row.date) || !(row.rate > 0)) continue;
    out[row.quote] = { perBase: row.rate, day: row.date };
  }
  return out;
}

/** What the market's answer holds: `{ result, base_code, time_last_update_unix, rates: { KES: 130.27 } }`. */
export function readMarket(body: unknown): DayRates {
  const out: DayRates = {};
  const b = body as { result?: unknown; base_code?: unknown; time_last_update_unix?: unknown; rates?: unknown } | null;
  if (!b || b.result !== 'success' || b.base_code !== FX_BASE || typeof b.time_last_update_unix !== 'number' || !b.rates || typeof b.rates !== 'object') return out;
  const day = new Date(b.time_last_update_unix * 1000).toISOString().slice(0, 10);
  for (const [currency, rate] of Object.entries(b.rates as Record<string, unknown>)) {
    if (/^[A-Z]{3}$/.test(currency) && typeof rate === 'number' && rate > 0) out[currency] = { perBase: rate, day };
  }
  return out;
}

/**
 * Whether this server reads the daily rates: a real one does, a laptop does not — a demo and a test must give the same figures tomorrow, and
 * no test reaches the internet. `FX_FEED=on` or `off` in the server's .env says otherwise.
 */
export function fxFeedOn(): boolean {
  const said = (process.env.FX_FEED ?? '').trim().toLowerCase();
  if (said === 'on') return true;
  if (said === 'off') return false;
  return !isSandbox();
}
