import { Injectable, Optional } from '@nestjs/common';
import { HandleService } from '../../foundation/handle/handle.service';
import { AgentService } from './agent.service';
import { ParcelService } from './parcel.service';
import { RatingService } from './rating.service';
import { kmBetween } from './hub-clock';
import { hoursOnDay, nextOpening, openNow, openUntil, shopClock, shopWeekOf, shownOpenState, type WeekSpans } from './hours';
import type { ClosedDays } from './shop-closure';
import type { Agent, Parcel, Weekday } from './pudo.types';

/** A median, a share or an average is published only over at least this many — fewer is an anecdote. */
export const MIN_SAMPLE = 10;
const WINDOW_DAYS = 30;
const CACHE_MS = 5 * 60 * 1000;

/**
 * 2026-12-17 — A TOWN'S WEEK IS SAID ONLY FROM THIS MANY COLLECTED PARCELS (the front page's line of activity). Small-count
 * suppression, as statistics offices publish a cell: below it a figure could point at one shop or one person's parcels, so
 * nothing is said at all, not "fewer than 20".
 */
export const MIN_TOWN_WEEK = 20;
const WEEK_DAYS = 7;
/** How many shops "near you" answers at most: the page shows three, the phone ranks them again by its own exact position. */
export const NEAR_MAX = 10;

/** One real parcel's journey, told without a person in it: two public shops, two towns, and how long each leg took. */
export interface PulseJourney {
  fromShop: string;
  fromTown: string;
  toShop: string;
  toTown: string;
  /** Minutes from being handed in at the first shop to being ready at the second. */
  toReadyMinutes: number;
  /** Minutes from ready to collected. */
  toCollectedMinutes: number;
  /** When it was collected — so a reader can tell a journey from this week from one from last year. */
  collectedAt: string;
}

/** One trading shop as a town page shows it — what anybody standing outside it could see. */
export interface TownShop {
  shopName: string;
  landmark: string;
  openState: 'open' | 'closed';
  /** Only once there are enough ratings for an average to mean something. */
  rating?: { average: number; count: number };
  /** Its public page, `/@handle`, where it has one. */
  handle?: string;
  location?: { lat: number; lng: number };
  /**
   * 2026-12-17 — its whole week, Sunday first, each day its spans on its own clock (hours.ts publicWeek), and that clock (an IANA
   * zone) where one can be said: only where it set hours. Built into the town page, so a search engine reads its hours.
   */
  week?: WeekSpans;
  clock?: string;
  /** Its planned closures within a fortnight, days only. */
  closedDays?: ClosedDays[];
}

/** A town's page: its trading shops. The address is `/towns/<slug>`. */
export interface TownPage {
  town: string;
  slug: string;
  country: string;
  shops: TownShop[];
}

/** One town with trading shops, as the front page's "Where we are" lists it. */
export interface PulseTown {
  town: string;
  slug: string;
  /** The country it is in (ISO 3166 alpha-2). */
  country: string;
  shops: number;
  /** Parcels collected at its shops in the last seven days — absent below MIN_TOWN_WEEK (small-count suppression). */
  collected7d?: number;
}

/**
 * 2026-12-17 — ONE SHOP "NEAR YOU", as the front page shows it: what anybody standing outside it could see, and its hours on its
 * own clock. Nothing it holds, owes or was asked for, and no id.
 */
export interface NearShop {
  shopName: string;
  landmark: string;
  town: string;
  /** Its town's page, `/towns/<slug>`. */
  slug: string;
  country: string;
  location?: { lat: number; lng: number };
  /** Its public page, `/@handle`, where it has one. */
  handle?: string;
  /** Open now: it says it is open, and today is not a day it planned to be closed. */
  open: boolean;
  /**
   * Today's hours on its own clock, its periods in order (2026-12-17: a lunch break says two); `null` where it does not open today (its week, or a day it planned to be closed). Absent where
   * no one clock can be said for it (a country of several clocks and a pin between them): a guess would send somebody to a shut door.
   */
  today?: Array<[string, string]> | null;
  /** 2026-12-17 — open now: until when, on its own clock (the close of the period it is in; after midnight as the clock shows it). */
  until?: string;
  /** When it is closed now: the next opening within a fortnight, on its own clock. Absent where none is known. */
  opens?: { day: Weekday; at: string; today: boolean };
  /** 2026-12-17 — its whole week and its clock where it set hours, and its planned closures within a fortnight (hours.ts shopWeekOf). */
  week?: WeekSpans;
  clock?: string;
  closedDays?: ClosedDays[];
}

export interface NetworkPulse {
  /** Shops trading now (approved and funded), and how many of them say they are open. */
  shops: number;
  shopsOpen: number;
  /** Distinct towns or areas with at least one trading shop, and the countries they are in. */
  towns: number;
  /**
   * Those towns, most shops first — the same shops the counts are of, so the list and the number always agree. 2026-12-17 —
   * with the country each is in, and the parcels collected at its shops in the last seven days, only from MIN_TOWN_WEEK up.
   */
  townList: PulseTown[];
  countries: string[];
  /** Parcels collected by the person they were for, in the last 30 days. */
  collected30d: number;
  /** Median hours from handed in to ready at the collection shop, last 30 days. Absent below MIN_SAMPLE. */
  medianHoursToReady?: number;
  /** Average shop rating across every rating given, and how many. Absent below MIN_SAMPLE ratings. */
  shopRating?: { average: number; count: number };
  /** The most recent collected parcel's journey, where both ends were shops. */
  journey?: PulseJourney;
  windowDays: number;
  at: string;
}

/**
 * THE NETWORK, MEASURED — what the front page shows a visitor as proof, and nothing it did not measure.
 *
 * The user, 2026-10-03: "We should prove rather that it works for our target users." Proof here is not a quote from
 * a happy customer (we have none we may print, and a made-up one is a lie); it is the network's own record. Every
 * figure is counted from the registers at the moment it is asked for, a median or an average is withheld until
 * there are enough cases for it to mean something, and the one journey shown is a real parcel's, told with the
 * names of two public shops and nobody else.
 *
 * Public, so it carries nothing a competitor could not count by walking into the shops: no money, no people, no
 * parcel identifiers. Cached for five minutes — it is read by every visitor to the front page.
 */
@Injectable()
export class NetworkPulseService {
  private cached?: { at: number; pulse: NetworkPulse };
  private cachedTowns?: { at: number; towns: TownPage[]; ids: Map<string, string[]> };

  constructor(
    private readonly agents: AgentService,
    private readonly parcels: ParcelService,
    private readonly ratings: RatingService,
    @Optional() private readonly handles?: HandleService,
  ) {}

  pulse(now: number = Date.now()): NetworkPulse {
    if (this.cached && now - this.cached.at < CACHE_MS) return this.cached.pulse;
    const pulse = this.measure(now);
    this.cached = { at: now, pulse };
    return pulse;
  }

  /**
   * A PAGE PER TOWN — "parcel shops in Nairobi" is what people search for, and the answer is the shops themselves.
   * Trading shops only (a shop still being checked takes no parcels), most-open first, with what anybody standing
   * outside could see: the name, the landmark, open or closed, the rating once it means something, its public page.
   */
  towns(now: number = Date.now()): TownPage[] {
    return this.townsWithIds(now).towns;
  }

  /**
   * 2026-11-18 — THE SAME TOWNS, WITH EACH SHOP'S ID in the page's order (open first), for pricing from one town to
   * another (TownPricesService). Never served: a public page names a shop by its name and its public handle only.
   */
  townShopIds(now: number = Date.now()): Array<{ slug: string; town: string; country: string; ids: string[] }> {
    const { towns, ids } = this.townsWithIds(now);
    return towns.map((p) => ({ slug: p.slug, town: p.town, country: p.country, ids: ids.get(p.slug) ?? [] }));
  }

  /**
   * 2026-12-17 — SHOPS NEAR YOU (the front page): the trading shops nearest a point within NEAR_KM, or a town's (open ones first,
   * as its page lists them), at most NEAR_MAX, each with whether it is open now and its hours today on its own clock. The point
   * comes rounded to about a kilometre by the page and is rounded again here (NEAR_ROUND); it serves this answer and is kept
   * nowhere. The same trading shops as the town pages: never one at rest, still being checked, or in a country not open.
   */
  near(at: { lat: number; lng: number } | { town: string }, now: number = Date.now()): NearShop[] {
    const trading = this.agents.list().filter((a) => a.status === 'ACTIVE' && !this.agents.isResting(a.did) && !this.agents.publicHidden(a) && townSlug(a.zone.trim()));
    // 2026-12-17 — a border town's address is its country's own (`busia-ke`, townAddresses), as its page's.
    const addressOf = this.addressesOf(trading);
    const chosen =
      'town' in at
        ? trading
            .filter((a) => addressOf(a) === at.town)
            .map((a) => ({ a, open: openNow(a, shopClock(this.agents.countryOf(a), a.location, now), now) }))
            .sort((x, y) => Number(y.open) - Number(x.open) || x.a.shopName.localeCompare(y.a.shopName))
            .map((x) => x.a)
        : trading
            .filter((a) => isPin(a.location))
            .map((a) => ({ a, km: kmBetween({ lat: roundedNear(at.lat), lng: roundedNear(at.lng) }, a.location) }))
            .filter((x) => x.km <= NEAR_KM)
            .sort((x, y) => x.km - y.km)
            .map((x) => x.a);
    // 2026-12-17 — each shop's town said as the town is (townNames): the spelling most of its shops use.
    const names = townNames(trading.map((a) => a.zone), trading.map(addressOf));
    return chosen.slice(0, NEAR_MAX).map((a) => this.nearShop(a, now, addressOf(a), names.get(addressOf(a))));
  }

  /** Each shop's town address among these shops: a border town's carries its country's code (townAddresses). */
  private addressesOf(shops: readonly Agent[]): (a: Agent) => string {
    const address = townAddresses(shops.map((a) => ({ zone: a.zone, country: this.agents.countryOf(a) })));
    return (a) => address({ zone: a.zone, country: this.agents.countryOf(a) });
  }

  /** One shop as "near you" shows it: open now or when next, and today's hours, on the clock its country (or its pin) keeps. */
  private nearShop(a: Agent, now: number, address: string, shownTown?: string): NearShop {
    const country = this.agents.countryOf(a);
    const handle = this.handles?.forId(a.did)?.handle;
    const town = shownTown ?? a.zone.trim();
    const shown: NearShop = {
      shopName: a.shopName,
      landmark: a.landmark,
      town,
      slug: address,
      country,
      ...(isPin(a.location) ? { location: { lat: a.location.lat, lng: a.location.lng } } : {}),
      ...(handle ? { handle } : {}),
      // 2026-12-17 — the one rule (hours.ts openNow): its switch, its plan AND its hours on its clock agree.
      open: openNow(a, shopClock(country, a.location, now), now),
      // 2026-12-17 — its whole week, folded under the shop on the page, and its planned closures within a fortnight.
      ...shopWeekOf(a, country, now),
    };
    const zone = shopClock(country, a.location, now);
    if (!zone) return shown;
    // 2026-12-17 — today's hours and the next opening by the one rule (hours.ts), as the Send app's shop picker says them.
    const today = hoursOnDay(a, zone, now, 0);
    const withToday: NearShop = { ...shown, today: today ? today.periods : null };
    if (withToday.open) {
      const until = openUntil(a, zone, now);
      return until ? { ...withToday, until } : withToday;
    }
    const opens = nextOpening(a, zone, now);
    return opens ? { ...withToday, opens } : withToday;
  }

  private townsWithIds(now: number): { towns: TownPage[]; ids: Map<string, string[]> } {
    if (this.cachedTowns && now - this.cachedTowns.at < CACHE_MS) return this.cachedTowns;
    const byTown = new Map<string, { page: TownPage; shops: Array<{ shop: TownShop; did: string }> }>();
    // Trading, and not at rest: a shop whose owner muted the account is not one anybody can use today.
    // Nor one in a country that is not open yet (COMING, 2026-10-25): it trades from the day it opens.
    const trading = this.agents.list().filter((x) => x.status === 'ACTIVE' && !this.agents.isResting(x.did) && !this.agents.publicHidden(x));
    // 2026-12-17 — one page per ADDRESS ("Addis Ababa" and "addis-ababa" are one town), named as most of its shops spell it.
    // 2026-12-17 — and a border town (Busia in Kenya and in Uganda) a page per country: `busia-ke`, `busia-ug` (townAddresses).
    const addressOf = this.addressesOf(trading);
    const names = townNames(trading.map((a) => a.zone), trading.map(addressOf));
    for (const a of trading) {
      const slug = addressOf(a);
      // A town with no address (no letter or digit in its name) has no page: never `/towns//`.
      if (!slug) continue;
      const entry = byTown.get(slug) ?? { page: { town: names.get(slug) ?? a.zone.trim(), slug, country: this.agents.countryOf(a), shops: [] }, shops: [] };
      const r = this.ratings.agentRating(a.did);
      entry.shops.push({
        did: a.did,
        shop: {
          shopName: a.shopName,
          landmark: a.landmark,
          // 2026-12-17 — open only where its switch and its hours agree (hours.ts openNow), as "near you" says it.
          openState: shownOpenState(a, this.agents.countryOf(a), now),
          ...(r.count >= 3 && !r.isNew ? { rating: { average: r.average, count: r.count } } : {}),
          ...(this.handles?.forId(a.did)?.handle ? { handle: this.handles.forId(a.did)!.handle } : {}),
          ...(a.location ? { location: a.location } : {}),
          // 2026-12-17 — its whole week on its own clock and its planned closures within a fortnight (hours.ts shopWeekOf).
          ...shopWeekOf(a, this.agents.countryOf(a), now),
        },
      });
      byTown.set(slug, entry);
    }
    const ids = new Map<string, string[]>();
    const towns = [...byTown.values()]
      .map(({ page, shops }) => {
        const sorted = shops.sort((x, y) => Number(y.shop.openState === 'open') - Number(x.shop.openState === 'open') || x.shop.shopName.localeCompare(y.shop.shopName));
        ids.set(page.slug, sorted.map((s) => s.did));
        return { ...page, shops: sorted.map((s) => s.shop) };
      })
      .sort((a, b) => b.shops.length - a.shops.length || a.town.localeCompare(b.town));
    this.cachedTowns = { at: now, towns, ids };
    return this.cachedTowns;
  }

  /** Uncached — what `pulse` serves. */
  measure(now: number = Date.now()): NetworkPulse {
    const trading = this.agents.list().filter((a) => a.status === 'ACTIVE' && !this.agents.isResting(a.did) && !this.agents.publicHidden(a));
    const byDid = new Map(trading.map((a) => [a.did, a]));
    const since = now - WINDOW_DAYS * 24 * 60 * 60 * 1000;

    // 2026-11-13 — a parcel made in test mode is counted in no report (T5).
    const all = this.parcels.list().filter((p) => !p.test);
    const collected = all.filter((p) => p.status === 'Delivered').map((p) => ({ p, at: timeOf(p, 'Delivered') })).filter((c): c is { p: Parcel; at: number } => c.at !== null);
    const recent = collected.filter((c) => c.at >= since && c.at <= now);

    const hoursToReady = all
      .map((p) => {
        const ready = timeOf(p, 'Ready_For_Pickup');
        const handedIn = Date.parse(p.acceptedAt);
        return ready !== null && ready >= since && ready <= now && Number.isFinite(handedIn) && ready >= handedIn ? (ready - handedIn) / 3_600_000 : null;
      })
      .filter((h): h is number => h !== null);

    let ratingSum = 0;
    let ratingCount = 0;
    for (const a of trading) {
      const r = this.ratings.agentRating(a.did);
      ratingSum += r.average * r.count;
      ratingCount += r.count;
    }

    const journey = this.latestJourney(collected, byDid);
    // One entry per town ADDRESS however it was typed ("Nairobi", "nairobi ", "Addis Ababa", "addis-ababa"), shown as most of its
    // shops spell it (townNames, 2026-12-17).
    const byTown = new Map<string, PulseTown>();
    // 2026-12-17 — a border town once per country, at its page's address (townAddresses).
    const addressOf = this.addressesOf(trading);
    const names = townNames(trading.map((a) => a.zone), trading.map(addressOf));
    for (const a of trading) {
      const slug = addressOf(a);
      // Nor in the town list: a town with no address has no page to lead to.
      if (!slug) continue;
      const row = byTown.get(slug) ?? { town: names.get(slug) ?? a.zone.trim(), slug, country: this.agents.countryOf(a), shops: 0 };
      row.shops += 1;
      byTown.set(slug, row);
    }
    // 2026-12-17 — each town's week: parcels collected at a shop in it in the last seven days, said only from MIN_TOWN_WEEK.
    const weekSince = now - WEEK_DAYS * 24 * 60 * 60 * 1000;
    const zoneOf = new Map(this.agents.list().map((a) => [a.did, addressOf(a)]));
    const week = new Map<string, number>();
    for (const { p, at } of collected) {
      const zone = at >= weekSince && at <= now && p.destAgentDid ? zoneOf.get(p.destAgentDid) : undefined;
      if (zone && byTown.has(zone)) week.set(zone, (week.get(zone) ?? 0) + 1);
    }
    for (const [zone, n] of week) if (n >= MIN_TOWN_WEEK) byTown.get(zone)!.collected7d = n;
    const townList = [...byTown.values()].sort((a, b) => b.shops - a.shops || a.town.localeCompare(b.town));
    return {
      shops: trading.length,
      shopsOpen: trading.filter((a) => openNow(a, shopClock(this.agents.countryOf(a), a.location, now), now)).length,
      towns: townList.length,
      townList,
      countries: [...new Set(trading.map((a) => this.agents.countryOf(a)))].sort(),
      collected30d: recent.length,
      ...(hoursToReady.length >= MIN_SAMPLE ? { medianHoursToReady: Math.round(median(hoursToReady) * 10) / 10 } : {}),
      ...(ratingCount >= MIN_SAMPLE ? { shopRating: { average: Math.round((ratingSum / ratingCount) * 10) / 10, count: ratingCount } } : {}),
      ...(journey ? { journey } : {}),
      windowDays: WINDOW_DAYS,
      at: new Date(now).toISOString(),
    };
  }

  private latestJourney(collected: Array<{ p: Parcel; at: number }>, shops: Map<string, { shopName: string; zone: string }>): PulseJourney | undefined {
    const sorted = [...collected].sort((a, b) => b.at - a.at);
    for (const { p, at } of sorted) {
      const from = p.originAgentDid ? shops.get(p.originAgentDid) : undefined;
      const to = p.destAgentDid ? shops.get(p.destAgentDid) : undefined;
      const ready = timeOf(p, 'Ready_For_Pickup');
      const handedIn = Date.parse(p.acceptedAt);
      if (!from || !to || ready === null || !Number.isFinite(handedIn) || ready < handedIn || at < ready) continue;
      return {
        fromShop: from.shopName,
        fromTown: from.zone,
        toShop: to.shopName,
        toTown: to.zone,
        toReadyMinutes: Math.round((ready - handedIn) / 60_000),
        toCollectedMinutes: Math.round((at - ready) / 60_000),
        collectedAt: new Date(at).toISOString(),
      };
    }
    return undefined;
  }
}

/**
 * 2026-12-17 — EACH TOWN ADDRESS'S NAME, as a page shows it: the spelling most of its shops use ("Addis Ababa" over "addis-ababa"
 * where more shops typed it so), the one seen first where two tie. A name with no address is in none. `addresses`, where given,
 * are the zones' addresses in order (a border town's carries its country's code, townAddresses); else each zone's townSlug.
 */
export function townNames(zones: readonly string[], addresses?: readonly string[]): Map<string, string> {
  const counts = new Map<string, Map<string, number>>();
  for (const [i, zone] of zones.entries()) {
    const town = zone.trim();
    const slug = addresses ? addresses[i] : townSlug(town);
    if (!slug) continue;
    const spelt = counts.get(slug) ?? new Map<string, number>();
    spelt.set(town, (spelt.get(town) ?? 0) + 1);
    counts.set(slug, spelt);
  }
  const names = new Map<string, string>();
  for (const [slug, spelt] of counts) {
    let best = '';
    let most = 0;
    // In the order first seen: a later spelling wins only by more shops, never by a tie.
    for (const [name, n] of spelt) if (n > most) [best, most] = [name, n];
    names.set(slug, best);
  }
  return names;
}

/**
 * 2026-12-17 — BORDER TOWNS: EACH ITS OWN ADDRESS. Towns in more than one country can share a name (Busia is in Kenya and in
 * Uganda; Moyale in Kenya and in Ethiopia): one address for both would be one page, one price and one "near you" for two towns
 * a border apart. Where the shops given put one address in more than one country, each country's town gets its own, the
 * country's code appended (`busia-ke`, `busia-ug`); a town in one country keeps its plain address. The apps find a shop by either
 * (frontend shared/townSlug.ts atTownAddress); both are held to the samples' `border` cases.
 */
export function townAddresses(shops: ReadonlyArray<{ zone: string; country?: string }>): (shop: { zone: string; country?: string }) => string {
  const countries = new Map<string, Set<string>>();
  for (const s of shops) {
    const slug = townSlug(s.zone.trim());
    if (!slug || !s.country) continue;
    const seen = countries.get(slug) ?? new Set<string>();
    seen.add(s.country.toUpperCase());
    countries.set(slug, seen);
  }
  return (s) => {
    const slug = townSlug(s.zone.trim());
    return slug && s.country && (countries.get(slug)?.size ?? 0) > 1 ? `${slug}-${s.country.toLowerCase()}` : slug;
  };
}

/**
 * "Dar es Salaam" → "dar-es-salaam", "አዲስ አበባ" → "አዲስ-አበባ": the town's address, the same on the server and in the apps
 * (frontend shared/townSlug.ts; both held to frontend/src/shared/townSlug.samples.json, here by town-slug.spec.ts).
 *
 * 2026-12-17 — IN THE TOWN'S OWN SCRIPT (internationalised addresses, percent-encoded on the wire): letters, marks and digits
 * of every script are kept, so a town written in Amharic or Cyrillic has a page of its own — its address was empty, and it
 * had none. Latin accents still go (Mūranga → muranga), as before. A name with no letter or digit at all has no address
 * (''): such a town is left out of every public list and page.
 */
export function townSlug(town: string): string {
  return town
    .normalize('NFKD')
    .replace(/(\p{Script=Latin})[\u0300-\u036f]+/gu, '$1')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

/** "Near you" looks this far from the point and no farther: a shop a day's drive away is not near. */
export const NEAR_KM = 50;

/** A position to two decimals — about a kilometre: what "near you" is asked with, never finer. */
export const roundedNear = (x: number): number => Math.round(x * 100) / 100;

const isPin = (p: { lat?: number; lng?: number } | undefined): p is { lat: number; lng: number } =>
  typeof p?.lat === 'number' && typeof p?.lng === 'number' && Number.isFinite(p.lat) && Number.isFinite(p.lng) && !(p.lat === 0 && p.lng === 0);

/** When a parcel FIRST reached a status, from its own scan history. */
function timeOf(p: Parcel, status: Parcel['status']): number | null {
  const scan = p.scans.find((s) => s.status === status);
  const t = scan ? Date.parse(scan.at) : NaN;
  return Number.isFinite(t) ? t : null;
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
