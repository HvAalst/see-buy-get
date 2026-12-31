import { publicRequest, type Result } from '../../lib/sbg';
import { haversineKm, type GeoPoint } from '../../shared/geo';
import { homeConfig, type TownPage } from './api';
import type { WeekSpans } from '../../shared/shopWeek';

/*
 * 2026-12-17 — THE FRONT PAGE ONCE LIVE: "Shops near you", "Where we are" and a line of activity per town (the owner: "Build 1
 * to 5 now"; proposals 2, 4 and 5). What the block reads and how it orders it, apart from what it draws (FrontNear.tsx), so a
 * test reads the rules without a page. Fetched with the block, after the first screen: never in the first download.
 */

/** A day of the week, as the server names it (named in the reader's language by shared/shopWeek.ts weekDayName). */
export type NearDay = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';

/** One shop near you, as the server says it (GET network/near): what anybody outside it could see, and its hours on its clock. */
export interface NearShop {
  shopName: string;
  landmark: string;
  town: string;
  slug: string;
  country: string;
  location?: GeoPoint;
  handle?: string;
  open: boolean;
  /**
   * Today's hours, its periods in order (2026-12-17: a lunch break says two; a close at or before its open is after midnight); null
   * where it does not open today; absent where no one clock can be said for it.
   */
  today?: Array<[string, string]> | null;
  /** 2026-12-17 — open now: until when, on its own clock (the close of the period it is in). */
  until?: string;
  opens?: { day: NearDay; at: string; today: boolean };
  /** 2026-12-17 — its whole week, Sunday first, on its own clock (`clock`), where it set hours; its planned closures within a fortnight. */
  week?: WeekSpans;
  clock?: string;
  closedDays?: Array<{ from: string; to: string }>;
}

/** One town with trading shops, as the public pulse lists it (with its week from twenty parcels up). */
export interface PlaceTown {
  town: string;
  slug: string;
  country: string;
  shops: number;
  collected7d?: number;
}

/** The towns of one country, the busiest first. */
export interface PlaceCountry {
  country: string;
  shops: number;
  towns: PlaceTown[];
}

/** How many shops the block shows. */
export const NEAR_SHOWN = 3;
/** How many towns the strip of activity names at most: the busiest weeks. */
export const ACTIVITY_SHOWN = 3;
/** As far as the server looks from a position (NEAR_KM in network-pulse.service.ts): said when nothing is that near. */
export const NEAR_KM = 50;
/** A town's week is said only from this many parcels (MIN_TOWN_WEEK on the server): said in the page's note beside the figures. */
export const TOWN_WEEK_MIN = 20;

/** A position to two decimals, about a kilometre: what is sent. The exact one stays on the phone and ranks the answer. */
export const roughly = (p: GeoPoint): GeoPoint => ({ lat: Math.round(p.lat * 100) / 100, lng: Math.round(p.lng * 100) / 100 });

/** The shops nearest a position (rounded before it leaves the phone), or a town's. */
export function fetchNear(at: { town: string } | GeoPoint): Promise<Result<{ items: NearShop[] }>> {
  const q = 'town' in at ? `town=${encodeURIComponent(at.town)}` : `lat=${roughly(at).lat}&lng=${roughly(at).lng}`;
  return publicRequest<{ items: NearShop[] }>(homeConfig(), `/v1/sbg/network/near?${q}`);
}

/** The town pages the build read, as "Where we are" lists them: the same trading shops, counted per town. */
export function placesFromPages(pages: readonly TownPage[]): PlaceTown[] {
  return pages.filter((p) => p.shops.length > 0).map((p) => ({ town: p.town, slug: p.slug, country: p.country, shops: p.shops.length }));
}

/**
 * The towns grouped by country, the country with most shops first and in each the town with most shops first (then by name,
 * as the server orders them). A list without its country (an older server) is no list: nothing is grouped under no country.
 */
export function placesByCountry(towns: readonly PlaceTown[]): PlaceCountry[] {
  const by = new Map<string, PlaceCountry>();
  for (const t of towns) {
    if (!t.country || t.shops <= 0) continue;
    const c = by.get(t.country) ?? { country: t.country, shops: 0, towns: [] };
    c.towns.push(t);
    c.shops += t.shops;
    by.set(t.country, c);
  }
  for (const c of by.values()) c.towns.sort((a, b) => b.shops - a.shops || a.town.localeCompare(b.town));
  return [...by.values()].sort((a, b) => b.shops - a.shops || a.country.localeCompare(b.country));
}

/** The towns whose week is said (twenty parcels up, by the server), the busiest week first. */
export function busiestWeeks(towns: readonly PlaceTown[], most = ACTIVITY_SHOWN): Array<PlaceTown & { collected7d: number }> {
  return towns
    .filter((t): t is PlaceTown & { collected7d: number } => typeof t.collected7d === 'number' && t.collected7d > 0)
    .sort((a, b) => b.collected7d - a.collected7d || a.town.localeCompare(b.town))
    .slice(0, most);
}

/** The town a visitor sees first: the busiest of the guessed country where it has shops; else the busiest country's busiest. */
export function startTown(countries: readonly PlaceCountry[], guess?: string): PlaceTown | undefined {
  return (countries.find((c) => c.country === guess) ?? countries[0])?.towns[0];
}

/** The answer ranked again by the phone's own exact position, nearest first, each with how far: what the server had was rough. */
export function rankedFrom(here: GeoPoint, shops: readonly NearShop[]): Array<NearShop & { km?: number }> {
  return shops
    .map((s) => ({ ...s, ...(s.location ? { km: haversineKm(here, s.location) } : {}) }))
    .sort((a, b) => (a.km ?? Number.POSITIVE_INFINITY) - (b.km ?? Number.POSITIVE_INFINITY));
}


/** The phone's position, asked once, when the visitor taps for it: none where it cannot or will not say. Never a stand-in. */
export function askPhone(): Promise<GeoPoint | null> {
  const geo = globalThis.navigator?.geolocation;
  if (!geo) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      geo.getCurrentPosition(
        (pos) => resolve(Number.isFinite(pos.coords.latitude) && Number.isFinite(pos.coords.longitude) ? { lat: pos.coords.latitude, lng: pos.coords.longitude } : null),
        () => resolve(null),
        { enableHighAccuracy: false, timeout: 15_000, maximumAge: 300_000 },
      );
    } catch {
      resolve(null);
    }
  });
}
