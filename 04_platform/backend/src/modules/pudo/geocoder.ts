import { Inject, Injectable, Logger } from '@nestjs/common';
import { GeoPoint } from './pudo.types';
import { addressWords, type AddressParts } from './address-words';
import { geocodeAddress, haversineKm } from './geo';
import { lookupPlace } from './geo-gazetteer';

/**
 * The result of resolving a free-text place/address to a point. `confidence` lets a caller (or the UI)
 * distinguish a real gazetteer hit from a best-guess fallback, so an approximate pin can be flagged as
 * such instead of being shown as exact.
 */
export interface GeocodeResult {
  location: GeoPoint;
  confidence: 'exact' | 'approx' | 'fallback';
  /** The gazetteer place that matched (undefined on fallback). */
  matched?: string;
  /**
   * 2026-12-09 (w6-hub round 2) — HOW PRECISE THE PLACE IS, as geocoders grade a result (a rooftop or street result against an
   * approximate one): `street` where the street or the house itself was found; `town` where only a town, a suburb or an area was —
   * its middle. Unsaid is read as `town`: a distance is never measured against a place nobody said was the street.
   */
  precision?: 'street' | 'town';
}

/** How precise a found place is, for keeping on a record: anything not said to be the street is the town only. */
export function addressFoundTo(hit: Pick<GeocodeResult, 'precision'> | null | undefined): 'street' | 'town' {
  return hit?.precision === 'street' ? 'street' : 'town';
}

/** Where the address search at a door placed a typed address, and how precisely: what a door hands the service that writes it. */
export interface PlacedFrom {
  placedFromAddress?: GeoPoint;
  addressFoundTo?: 'street' | 'town';
}

/** The search's answer as a door hands it on: nothing where nothing was found (the service then refuses, or keeps the pin). */
export function placedFrom(found: GeocodeResult | null | undefined): PlacedFrom {
  return found ? { placedFromAddress: found.location, addressFoundTo: addressFoundTo(found) } : {};
}

/**
 * Nominatim's grading of a hit, as street-level or not: a house number, or a place rank of a street or finer (26 and up: roads,
 * buildings, houses; 16–25 are cities, towns, suburbs and neighbourhoods).
 */
export const STREET_PLACE_RANK = 26;

/**
 * The geocoding seam. The sandbox binds it to GazetteerGeocoder (offline, real coords for known
 * places). A production deployment swaps in an HTTP adapter over a Nominatim-compatible service —
 * `GET {GLOS_GEOCODER_URL}/search?q=<address>&format=json&limit=1`, mapping the top hit's {lat, lon}
 * to a GeocodeResult and falling back to the gazetteer offline / on error. That adapter is one provider
 * swap in pudo.module.ts and touches no call site (mirrors the PUSH_SENDER / BlobStore pattern).
 *
 * The interface is synchronous because the sandbox resolution is a local lookup and the PRIMARY path is
 * a client-supplied map pin (this only runs when no pin is given). A network-backed production geocoder
 * that must be async would either resolve address→pin in the app before submit, or make the register
 * path await — a documented deployment choice, not a sandbox concern.
 */
export interface Geocoder {
  /** `countries` — where the address is, as far as the caller knows (ISO 3166 alpha-2): a place elsewhere is no answer. */
  geocode(query: string, countries?: readonly string[]): GeocodeResult;
}

export const GEOCODER = Symbol('GEOCODER');

/**
 * The sandbox geocoder. Resolve against the offline gazetteer first (a true location for a known place
 * or an address that names one); for anything unknown, fall back to the deterministic near-centroid
 * hash (stable + offline) so a never-seen address still gets A point — flagged 'fallback' so it can be
 * treated as approximate. `exact` = the query IS a known place; `approx` = a known place appears inside
 * a longer address.
 */
@Injectable()
export class GazetteerGeocoder implements Geocoder {
  geocode(query: string, countries?: readonly string[]): GeocodeResult {
    const q = query?.trim() ?? '';
    const match = q ? lookupPlace(q, countries) : null;
    if (match) {
      // Its places are towns and neighbourhoods, each at its middle: never a street (w6-hub round 2).
      return { location: match.entry.location, confidence: match.kind === 'exact' ? 'exact' : 'approx', matched: match.entry.name, precision: 'town' };
    }
    return { location: geocodeAddress(q), confidence: 'fallback' };
  }
}

/**
 * 2026-12-27 — WHAT HELPS A SEARCH THAT MAY FIND A PLACE ANYWHERE (the owner: "In the Netherlands the destination doesn't find a
 * foreign address"): the language its names are said in, and a place it is probably near — the other end of the load. Neither limits
 * it: `near` only decides between houses of one address, where a street and a number were given with no town.
 */
export interface SearchHelp {
  near?: GeoPoint;
  lang?: string;
}

/** Around the place it is near: a degree each way, about a hundred kilometres. */
const NEAR_DEGREES = 1;

/** The words of an address, to compare: no capitals, accents or signs, and the German sharp s written out. */
const plainWords = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ß/g, 'ss').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Whether only a street and a number were typed ("Kerkstraat 10"): every town may have one, and nobody said which. */
export function streetAndNumberAlone(query: string, found: AddressParts | undefined): boolean {
  if (!found?.house_number || !found.road) return false;
  const [q, road, no] = [plainWords(query), plainWords(found.road), plainWords(found.house_number)];
  return q === `${road} ${no}` || q === `${no} ${road}`;
}

/** The box around a place, as the service takes it — or none, where the place does not read. To a tenth of a degree: about where. */
function boxAround(near: GeoPoint | undefined): string | undefined {
  const [lat, lng] = [Number(near?.lat), Number(near?.lng)];
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return undefined;
  const edge = (v: number, most: number) => String(Math.max(-most, Math.min(most, Math.round(v * 10) / 10)));
  return [edge(lng - NEAR_DEGREES, 180), edge(lat - NEAR_DEGREES, 90), edge(lng + NEAR_DEGREES, 180), edge(lat + NEAR_DEGREES, 90)].join(',');
}

/** How long one answer is kept: a street does not move, and the outside service is asked as little as it can be. */
const KEEP_MS = 24 * 3_600_000;
/** How many answers are kept at most — the oldest goes first. */
const KEEP_MOST = 500;
/** The least time between two asks of a service on the internet: OpenStreetMap's own allows one a second. */
const SPACING_MS = 1_100;

/**
 * WHETHER ASKS ARE SPACED OUT (2026-12-09 — the owner: "run our own (G1)"). OpenStreetMap's own service allows one ask a
 * second, and a provider on the internet keeps limits of its own, so every service out there is asked no faster than that.
 * Our own instance listens on the private network only (DEPLOY.md, "Our own address search"): it is ours, nobody else is
 * asking it, and it answers as fast as people type. A private address — 10.x, 172.16–31.x, 192.168.x, the machine itself,
 * a name with no dot (a container's) or one under `.internal` — is ours; anything else, or an address that does not read,
 * is spaced out.
 */
export function spacedOut(base: string): boolean {
  let host: string;
  try {
    host = new URL(base).hostname.toLowerCase().replace(/^\[|\]$/g, '');
  } catch {
    return true;
  }
  if (!host) return true;
  if (host === 'localhost' || host === '::1' || host.endsWith('.internal') || !/[.:]/.test(host)) return false;
  const ip = /^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(host);
  if (!ip) return true;
  const [a, b] = [Number(ip[1]), Number(ip[2])];
  return !(a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168));
}
/** How many may wait their turn; past that the offline gazetteer answers, rather than a person waiting on a queue. */
const MOST_WAITING = 5;
/** How long an ask may take before the gazetteer answers instead. */
const TIMEOUT_MS = 6_000;

/** A Nominatim-compatible reverse lookup (format=jsonv2, addressdetails=1) — only what is read: the country. */
interface NominatimPlace {
  address?: { country_code?: string };
}

/** The address a pin stands at: its line as people write it, and whether that names the street or no more than the town. */
export interface PinAddress {
  address: string;
  precision: 'street' | 'town';
}
/** The parts of a pin's address that name where it is, never a house or a street. */
export interface PinParts {
  country?: string;
  postcode?: string;
  town?: string;
}
/** A house further from the pin than this is a neighbour's: its number is left out, and the street stands. */
const HOUSE_WITHIN_KM = 0.05;
/** A street further than this is not where the pin is: the town alone is said. */
const STREET_WITHIN_KM = 0.25;

/** One hit of a Nominatim-compatible search (format=jsonv2, addressdetails=1) — only what is read. */
interface NominatimHit {
  lat?: string;
  lon?: string;
  display_name?: string;
  /** The name of a place that has one of its own: a market, a station, a town. */
  name?: string;
  address?: AddressParts;
  /** Nominatim's rank of what was found: 30 a house, 26–27 a street, 16–25 a town, suburb or neighbourhood. */
  place_rank?: number;
}

/**
 * AN ADDRESS, ANYWHERE THE NETWORK RUNS (the user, 2026-10-25: "A map is the better option and a toggle for an address
 * which would work for pretty many countries as well. Address is for many places a legal physical reference point
 * anyway.").
 *
 * The offline gazetteer knows the places it was written with. An address anywhere else needs a real geocoder: with
 * GLOS_GEOCODER_URL set, a Nominatim-compatible service — OpenStreetMap's own (light use, one ask a second, the app
 * named), our own instance on the private network (no spacing: `spacedOut`), or a provider speaking the same API
 * (GLOS_GEOCODER_KEY is sent as `key` for one that wants it) — answers first, limited to the countries asked about. The gazetteer answers what it cannot, and
 * whenever it is out of reach, slow or busy.
 *
 * WHAT NEITHER FINDS IS NOT FOUND. Never the gazetteer's stand-in point for an unknown name: a confident pin somewhere
 * nobody said is the one answer worse than none, and a person can always tap the map instead.
 *
 * A house number found is `exact`; a street, a suburb or a town is `approx` — its middle, said as "near".
 */
@Injectable()
export class AddressSearchService {
  private readonly logger = new Logger(AddressSearchService.name);
  private readonly kept = new Map<string, { at: number; found: GeocodeResult | null }>();
  /** The country a pin was found in, by the pin to four places (about ten metres) — none where the service found none. */
  private readonly countries = new Map<string, { at: number; country?: string }>();
  /** The address a pin was found at, the same way — none where the service found none there. */
  private readonly addresses = new Map<string, { at: number; found?: PinAddress; parts?: PinParts }>();
  private nextAt = 0;
  private waiting = 0;
  /** The platform's fetch; a test puts its own here. */
  fetcher: (url: string, init: { signal: AbortSignal; headers: Record<string, string> }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }> = (url, init) => fetch(url, init);
  /** How an ask waits its turn; a test puts its own here, to see the waits without waiting them. */
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms));

  constructor(@Inject(GEOCODER) private readonly offline: Geocoder) {}

  private base(): string {
    return (process.env.GLOS_GEOCODER_URL ?? '').trim().replace(/\/+$/, '');
  }

  /** A place for `query`, in one of `countries` (ISO-3166 alpha-2) where they are named, else anywhere — or nothing found. */
  async search(query: string, countries: string[] = [], now: number = Date.now(), help: SearchHelp = {}): Promise<GeocodeResult | null> {
    const q = query.trim();
    if (!q) return null;
    const codes = [...new Set(countries.map((c) => c.trim().toLowerCase()).filter((c) => /^[a-z]{2}$/.test(c)))].sort();
    // 2026-11-11 — what the offline list knows, kept to the same countries as the outside service is asked.
    const known = this.offlineHit(q, codes);
    const base = this.base();
    if (!base) return known;
    const lang = /^[a-z]{2}$/.test(help.lang ?? '') ? help.lang : undefined;
    const box = boxAround(help.near);
    const id = `${codes.join(',')}|${lang ?? ''}|${box ?? ''}|${q.toLowerCase()}`;
    const kept = this.kept.get(id);
    if (kept && now - kept.at < KEEP_MS) return kept.found ?? known;
    if (this.waiting >= MOST_WAITING) return known;
    const found = await this.ask(base, q, codes, lang, box);
    if (found === undefined) return known; // out of reach, slow or refused: what the gazetteer knows, kept nowhere
    this.kept.set(id, { at: now, found });
    if (this.kept.size > KEEP_MOST) this.kept.delete(this.kept.keys().next().value!);
    return found ?? known;
  }

  /**
   * THE COUNTRY A PIN IS IN (the user, 2026-10-27: "Look up the pin's country"), as the service reads it — ISO-3166 alpha-2,
   * upper case. Nothing where no service is set, where it cannot be reached, is slow or busy, or finds no country there (the
   * sea): a caller then falls back to its own rule, never to a guess.
   */
  async countryAt(at: { lat: number; lng: number }, now: number = Date.now()): Promise<string | undefined> {
    const lat = Number(at?.lat);
    const lng = Number(at?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
    const base = this.base();
    if (!base) return undefined;
    const id = `${lat.toFixed(4)},${lng.toFixed(4)}`;
    const kept = this.countries.get(id);
    if (kept && now - kept.at < KEEP_MS) return kept.country;
    if (this.waiting >= MOST_WAITING) return undefined;
    const place = (await this.fetchJson(base, 'reverse', new URLSearchParams({ lat: String(lat), lon: String(lng), format: 'jsonv2', zoom: '3', addressdetails: '1' }))) as NominatimPlace | undefined;
    if (place === undefined) return undefined; // no answer: kept nowhere, asked again next time
    const code = String(place?.address?.country_code ?? '').trim().toUpperCase();
    const country = /^[A-Z]{2}$/.test(code) ? code : undefined;
    this.countries.set(id, { at: now, ...(country ? { country } : {}) });
    if (this.countries.size > KEEP_MOST) this.countries.delete(this.countries.keys().next().value!);
    return country;
  }

  /**
   * THE ADDRESS A PIN STANDS AT (2026-12-24 — the owner, of the Store app: "besides the three words, the address if available is
   * preferred"), as the service reads it. Never more than it can say: a house some way off is a neighbour's, so its number is left
   * out; with no street near, the town alone. Nothing where no service is set, where it cannot be reached or is busy, or where it
   * finds no address: the three words then stand alone.
   */
  async addressAt(at: { lat: number; lng: number }, now: number = Date.now()): Promise<PinAddress | undefined> {
    return (await this.reverse(at, now))?.found;
  }

  /**
   * 2026-12-30 — THE TOWN, THE POSTCODE AND THE COUNTRY A PIN IS IN, as the service names them: what a zone is called where nobody of
   * ours is yet (line-zones.service.ts). Nothing where no service is set or none answers.
   */
  async partsAt(at: { lat: number; lng: number }, now: number = Date.now()): Promise<PinParts | undefined> {
    return (await this.reverse(at, now))?.parts;
  }

  private async reverse(at: { lat: number; lng: number }, now: number): Promise<{ found?: PinAddress; parts?: PinParts } | undefined> {
    const pin = { lat: Number(at?.lat), lng: Number(at?.lng) };
    if (!Number.isFinite(pin.lat) || !Number.isFinite(pin.lng)) return undefined;
    const base = this.base();
    if (!base) return undefined;
    // To five places, about a metre: the house next door is another address.
    const id = `${pin.lat.toFixed(5)},${pin.lng.toFixed(5)}`;
    const kept = this.addresses.get(id);
    if (kept && now - kept.at < KEEP_MS) return kept;
    if (this.waiting >= MOST_WAITING) return undefined;
    const hit = (await this.fetchJson(base, 'reverse', new URLSearchParams({ lat: String(pin.lat), lon: String(pin.lng), format: 'jsonv2', zoom: '18', addressdetails: '1' }))) as NominatimHit | undefined;
    if (hit === undefined) return undefined; // no answer: kept nowhere, asked again next time
    const found = pinAddressOf(hit, pin);
    const parts = pinPartsOf(hit);
    const answer = { at: now, ...(found ? { found } : {}), ...(parts ? { parts } : {}) };
    this.addresses.set(id, answer);
    if (this.addresses.size > KEEP_MOST) this.addresses.delete(this.addresses.keys().next().value!);
    return answer;
  }

  /** The gazetteer's answer when it is a real place — never its stand-in for a name it does not know. */
  private offlineHit(q: string, codes: string[] = []): GeocodeResult | null {
    const hit = this.offline.geocode(q, codes.map((c) => c.toUpperCase()));
    return hit.confidence === 'fallback' ? null : hit;
  }

  /** Search the service. `null` = it found nothing; `undefined` = no answer. */
  private async ask(base: string, q: string, codes: string[], lang?: string, box?: string): Promise<GeocodeResult | null | undefined> {
    const first = await this.firstHit(base, q, codes, lang);
    if (!first) return first;
    // 2026-12-27 — a street and a number with no town: the one around the other end, where there is one, before one far away. Never
    // asked for a town or a named place: the service would sooner answer a bus stop called Berlin nearby than Berlin.
    const nearer = box && streetAndNumberAlone(q, first.address) ? await this.firstHit(base, q, codes, lang, box) : undefined;
    const hit = nearer?.address?.house_number ? nearer : first;
    const [lat, lng] = [Number(hit.lat), Number(hit.lon)];
    const street = Boolean(hit.address?.house_number) || Number(hit.place_rank) >= STREET_PLACE_RANK;
    const matched = addressWords(hit.address, hit.name) ?? hit.display_name;
    return { location: { lat, lng }, confidence: hit.address?.house_number ? 'exact' : 'approx', ...(matched ? { matched } : {}), precision: street ? 'street' : 'town' };
  }

  /** The service's first answer, where it has a place on the map: anywhere, in `codes` where they are named, inside `box` where one is given. */
  private async firstHit(base: string, q: string, codes: string[], lang?: string, box?: string): Promise<NominatimHit | null | undefined> {
    const params = new URLSearchParams({ q, format: 'jsonv2', addressdetails: '1', limit: '1' });
    if (codes.length) params.set('countrycodes', codes.join(','));
    if (lang) params.set('accept-language', lang);
    if (box) {
      params.set('viewbox', box);
      params.set('bounded', '1');
    }
    const hits = (await this.fetchJson(base, 'search', params)) as NominatimHit[] | undefined;
    if (hits === undefined) return undefined;
    const hit = Array.isArray(hits) ? hits[0] : undefined;
    return hit && Number.isFinite(Number(hit.lat ?? NaN)) && Number.isFinite(Number(hit.lon ?? NaN)) ? hit : null;
  }

  /** Ask the service — one on the internet no faster than it allows, our own as fast as asked. `undefined` = no answer: out of reach, slow or refused. */
  private async fetchJson(base: string, path: 'search' | 'reverse', params: URLSearchParams): Promise<unknown> {
    this.waiting++;
    try {
      if (spacedOut(base)) {
        const wait = this.nextAt - Date.now();
        this.nextAt = Math.max(Date.now(), this.nextAt) + SPACING_MS;
        if (wait > 0) await this.sleep(wait);
      }
      const key = process.env.GLOS_GEOCODER_KEY?.trim();
      if (key) params.set('key', key);
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
      try {
        // Named, as OpenStreetMap's own service asks of every app that uses it.
        const site = (process.env.SBG_PUBLIC_URL ?? '').trim() || 'https://seebuyget.com';
        const res = await this.fetcher(`${base}/${path}?${params}`, { signal: ctl.signal, headers: { 'User-Agent': `SeeBuyGet (${site})`, Accept: 'application/json' } });
        if (!res.ok) {
          this.logger.warn(`The geocoder answered ${res.status} to a ${path}; answered without it`);
          return undefined;
        }
        return await res.json();
      } finally {
        clearTimeout(timer);
      }
    } catch (e) {
      this.logger.warn(`The geocoder could not be reached (${(e as Error).message}); answered without it`);
      return undefined;
    } finally {
      this.waiting--;
    }
  }
}

function pinPartsOf(hit: NominatimHit): PinParts | undefined {
  const a = hit?.address;
  if (!a) return undefined;
  const said = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
  const country = said(a.country_code).toUpperCase();
  const postcode = said(a.postcode);
  const town = said(a.city) || said(a.town) || said(a.village) || said(a.municipality) || said(a.hamlet) || said(a.county);
  if (!country && !postcode && !town) return undefined;
  return { ...(country ? { country } : {}), ...(postcode ? { postcode } : {}), ...(town ? { town } : {}) };
}

/** What a reverse lookup found, as an address of this pin: how far the house or the street lies from it decides how much is said. */
function pinAddressOf(hit: NominatimHit, pin: GeoPoint): PinAddress | undefined {
  const { house_number, road, pedestrian, square, footway, cycleway, path, place, ...town } = hit?.address ?? {};
  const street = road || pedestrian || square || footway || cycleway || path || place;
  const lat = Number(hit?.lat);
  const lng = Number(hit?.lon);
  const away = Number.isFinite(lat) && Number.isFinite(lng) ? haversineKm(pin, { lat, lng }) : Infinity;
  if (street && away <= STREET_WITHIN_KM) {
    const address = addressWords({ ...town, road: street, ...(house_number && away <= HOUSE_WITHIN_KM ? { house_number } : {}) });
    if (address) return { address, precision: 'street' };
  }
  const address = addressWords(town);
  return address ? { address, precision: 'town' } : undefined;
}
