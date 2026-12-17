import { TOWN_PRICE_SIZES, fetchTownPrices, type TownPriceRow, type TownPrices, type TownPriceSize } from './api';
import { deviceCountry, rememberedCountry, visitorCountry } from '../../shared/phone/dial';

/**
 * 2026-12-17 — "WHAT DOES IT COST?" ON THE FRONT PAGE (the owner: "Build 1 to 5 now"; proposals 1 and 3). The choices the
 * block offers, from the same numbers as the town pages (`GET network/prices`, TownPricesService): only towns with trading
 * shops in a country where a company of ours sells, and from each only to the towns its price table holds. Fetched with
 * the block, after the first screen: never in the first download.
 */

/** A country a price can be shown in: its priced towns in the server's order (most shops first), and its shops. */
export interface QuoteCountry {
  code: string;
  shops: number;
  towns: TownPrices[];
}

/**
 * The countries with at least one priced town, the busiest first: by their trading shops (counted from the public pulse's
 * town list), then by their priced towns. A town priced to nowhere is no choice.
 */
export function quoteCountries(prices: readonly TownPrices[], townList: ReadonlyArray<{ slug: string; shops: number }> = []): QuoteCountry[] {
  const shopsOf = new Map(townList.map((t) => [t.slug, t.shops]));
  const by = new Map<string, QuoteCountry>();
  for (const p of prices) {
    if (!p.to.length || !p.currency) continue;
    const c = by.get(p.country) ?? { code: p.country, shops: 0, towns: [] };
    c.towns.push(p);
    c.shops += shopsOf.get(p.slug) ?? 0;
    by.set(p.country, c);
  }
  return [...by.values()].sort((a, b) => b.shops - a.shops || b.towns.length - a.towns.length || a.code.localeCompare(b.code));
}

/** The guessed country where it has priced towns; else the busiest country. Nothing where nothing is priced. */
export function startCountry(countries: readonly QuoteCountry[], guess?: string): QuoteCountry | undefined {
  return countries.find((c) => c.code === guess) ?? countries[0];
}

/** Where a price is first shown to from a town: another town (what a visitor asks first), else within the town. */
export function firstTo(town: TownPrices): TownPriceRow | undefined {
  return town.to.find((r) => r.slug !== town.slug) ?? town.to[0];
}

/** The sizes priced between two towns, small to large. */
export function sizesOf(row: TownPriceRow | undefined): TownPriceSize[] {
  return row ? TOWN_PRICE_SIZES.filter((s) => row.from[s] !== undefined) : [];
}

/**
 * The visitor's country, guessed as every phone box on the site guesses it (shared/phone/dial.ts): the one chosen before
 * on this phone, then where Cloudflare reads the visitor to be, then the phone's time zone and language. Nothing is kept.
 */
export async function guessCountry(): Promise<string | undefined> {
  return rememberedCountry() ?? (await visitorCountry()) ?? deviceCountry();
}

/** The prices and the guess, together: the block draws once both are in. An unreachable price list is no prices. */
export async function loadQuote(): Promise<{ prices: TownPrices[]; guess?: string }> {
  const [r, guess] = await Promise.all([fetchTownPrices(), guessCountry()]);
  return { prices: r.error || !r.data ? [] : r.data.items, guess };
}
