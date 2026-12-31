import { publicRequest, type Result } from '../../lib/sbg';
import type { components } from '../../lib/sbg/schema';
import type { GeoPoint } from '../../shared/geo';
import { TOWN_PRICE_SIZES, homeConfig, type TownPriceSize, type TownPrices } from './api';

/*
 * 2026-12-31 — THE PAGE ABOUT SELLING, at /store/ (screens/SellingScreen.tsx): what of it is not drawing. The owner asked for a way in on a
 * computer, one story told step by step, and "a few featured products ... random and not repeat on reopening or refreshing".
 */
export const SELLING_PATH = '/store/';

export type ForSale = components['schemas']['ForSaleItem'];
export type ForSaleView = components['schemas']['ForSaleView'];

/** As many as the server gives at once (sale.types.ts FOR_SALE_MOST): with fewer there are no others to ask for. */
export const POOL_MOST = 40;
/** How many stand on the page. It is a page about how it works, not a market. */
export const SHOWN = 4;
/** How many sellers are named under them. */
export const SELLERS_SHOWN = 12;

/** One decimal, some ten kilometres: enough for "near you", and it says of nobody where they live. The server rounds it again. */
const coarse = (n: number): number => Math.round(n * 10) / 10;

export function fetchForSale(country: string, at?: GeoPoint): Promise<Result<ForSaleView>> {
  const near = at ? `&lat=${coarse(at.lat)}&lng=${coarse(at.lng)}` : '';
  return publicRequest<ForSaleView>(homeConfig(), `/v1/sbg/order-links/for-sale?country=${encodeURIComponent(country)}${near}`);
}

/**
 * What stands there next: what this browser was not shown yet, one of each seller before a second of any, in the order the server gave (which is by
 * chance). When all have been shown, what was shown longest ago comes first, so what stands there now never simply stays.
 */
export function pickGoods(pool: readonly ForSale[], seen: readonly string[], most = SHOWN): ForSale[] {
  const fresh = pool.filter((g) => !seen.includes(g.code));
  const known = pool.filter((g) => seen.includes(g.code)).sort((a, b) => seen.indexOf(a.code) - seen.indexOf(b.code));
  const whose = (g: ForSale) => g.page ?? g.seller;
  const picked: ForSale[] = [];
  for (const g of fresh) if (picked.length < most && !picked.some((p) => whose(p) === whose(g))) picked.push(g);
  for (const g of [...fresh, ...known]) if (picked.length < most && !picked.includes(g)) picked.push(g);
  return picked;
}

/** Whether the server is worth asking again: nearly all it gave were shown, and there may be more. */
export const wantsMore = (pool: readonly ForSale[], seen: readonly string[]): boolean => pool.length >= POOL_MOST && pool.filter((g) => !seen.includes(g.code)).length < SHOWN;

/** Every seller of what was given, once, with a page to open. */
export function sellersOf(pool: readonly ForSale[]): Array<{ page: string; name: string }> {
  const by = new Map<string, string>();
  for (const g of pool) if (g.page && !by.has(g.page)) by.set(g.page, g.seller);
  return [...by].slice(0, SELLERS_SHOWN).map(([page, name]) => ({ page, name }));
}

/** The least a delivery of this size costs in a country, from the same prices as the town pages; none where nothing is priced in that money. */
export function leastDelivery(prices: readonly TownPrices[], country: string, currency: string, size: string): number | undefined {
  if (!(TOWN_PRICE_SIZES as readonly string[]).includes(size)) return undefined;
  const all = prices.filter((p) => p.country === country && p.currency === currency).flatMap((p) => p.to.map((r) => r.from[size as TownPriceSize]));
  const said = all.filter((n): n is number => typeof n === 'number' && n > 0);
  return said.length ? Math.min(...said) : undefined;
}

/* ------------------------------------------------------------------------------------------------ what this browser keeps -- */

const KEY = 'sbg.store-seen';
/** The Cookies page says this figure (backend documents.seed.ts, “Your choices”). */
const SEEN_MOST = 200;

/** The codes of what was shown here, the longest ago first: so that a page opened again shows other things. Never sent anywhere. */
export function seenGoods(): string[] {
  try {
    const kept: unknown = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '[]');
    return Array.isArray(kept) ? kept.filter((c): c is string => typeof c === 'string') : [];
  } catch {
    return [];
  }
}

export function keepSeen(shown: readonly ForSale[]): string[] {
  const codes = shown.map((g) => g.code);
  const now = [...seenGoods().filter((c) => !codes.includes(c)), ...codes].slice(-SEEN_MOST);
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(now));
  } catch {
    /* a browser that keeps nothing may show one again */
  }
  return now;
}
