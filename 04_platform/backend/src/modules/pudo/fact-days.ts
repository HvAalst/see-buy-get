import { archiveAgeMs } from '../../foundation/store/persistent-map';
import { GAZETTEER, lookupPlace, normalizePlace } from './geo-gazetteer';
import { haversineKm } from './geo';
import { LAST_LEG_VEHICLES, type LastLegVehicle } from './last-leg';
import { minutesBetween, turnOf } from './parcel-turn';
import type { GeoPoint, Parcel } from './pudo.types';

/**
 * 2026-12-20 — THE STORE OF FACTS (the console's figures, step 1; the owner: "the console should answer questions, not only list records").
 *
 * A REPORTING COPY, KEPT APART FROM THE LIVE RECORDS — the common practice for reporting on a live store with one writer: a daily roll-up,
 * built on a schedule, that a report reads instead of the records themselves. One record per day (`fact-days`, keyed by the UTC date),
 * holding one row per place × kind: the counts and sums of the parcels that reached their end that day. It holds NO PEOPLE — no name,
 * phone, address or code; a place is a shop's or a hub's own id, a business's. It never needs the archive, and it is small.
 *
 * - DIMENSIONS: country, city, place (the shop or hub counter it ended at) and its kind, the vehicle kind of its last leg (last-leg.ts),
 *   the way it was handed over (at the door, collected at a shop, other), cross-border or domestic, outcome, currency.
 * - MEASURES: how many, grams, what was paid for the carriage, SeeBuyGet's fee, and holding days SeeBuyGet paid a shop and nobody paid back
 *   — money in hundredths of its currency (whole numbers), each row in ONE currency: sums of different moneys are never added here.
 *   And since 2026-12-27 a parcel's times (FACT_TIMES): ready by the time promised, taken in to ready, and how long it stood.
 * - "Capital" is NOT kept: it is derived when a figure is read, from each country's list of capitals (country-checklist.ts
 *   capitalCitiesOf), so changing that list applies to the past too.
 *
 * BUILT BY A SWEEP (FactDaysService.sweep, hourly), from the live parcels, IDEMPOTENT: each run works out every day of the window again
 * and writes a day only where its rows changed — so running it twice gives the same rows, and what changed after a parcel's end (a
 * dispute reopened it, a holding paid) reaches its day. Production starts from zero: no backfill.
 *
 * THE WINDOW: done parcels leave memory GLOS_ARCHIVE_DAYS (60) after they are done (persistent-map.ts archive), so a day older than one
 * less than that is NEVER worked out again — its parcels may be archived by now and it would be rebuilt short. It keeps what it was.
 */

/** The ways a parcel reached the person: handed at its door by the driver of its load, collected at a shop (or hub counter), other. */
export const FACT_HANDOVERS = ['door', 'shop', 'other'] as const;
export type FactHandover = (typeof FACT_HANDOVERS)[number];
export const FACT_BORDERS = ['cross', 'domestic'] as const;
export type FactBorder = (typeof FACT_BORDERS)[number];
/**
 * How it ended: collected or handed at its door (`delivered`), taken back to its sender (`returned`), closed by staff after nobody
 * collected it (`unclaimed`), or voided before it went anywhere (`voided`).
 */
export const FACT_OUTCOMES = ['delivered', 'returned', 'unclaimed', 'voided'] as const;
export type FactOutcome = (typeof FACT_OUTCOMES)[number];
export const FACT_PLACE_KINDS = ['shop', 'hub', 'none'] as const;
export type FactPlaceKind = (typeof FACT_PLACE_KINDS)[number];
export { LAST_LEG_VEHICLES as FACT_VEHICLES };

/** One row of a day: one place × kind, its counts and sums. */
export interface FactRow {
  /** ISO 3166 alpha-2 of the place it ended at; empty where no place is known (read only by staff who work in every country). */
  country: string;
  /** The city of that place (cityAt), as the gazetteer names it; empty where none is near enough to say. */
  city: string;
  /** The shop's or the hub counter's id (a business's, never a person's); empty where none. */
  place: string;
  placeKind: FactPlaceKind;
  vehicle: LastLegVehicle;
  handover: FactHandover;
  border: FactBorder;
  outcome: FactOutcome;
  currency: string;
  /** Parcels. A row carrying only a holding in another money than the parcel's price counts none (its parcels are counted where their price is). */
  count: number;
  grams: number;
  /** What was paid for the carriage, gross with tax, in hundredths. */
  paid: number;
  /** SeeBuyGet's own fee in it (the platform fee), in hundredths. Staff only — never shown to a consumer. */
  fee: number;
  /** Holding days SeeBuyGet paid a shop and nobody paid back, in hundredths. */
  holdingByUs: number;
  /**
   * 2026-12-27 — TIMES (analytics.html, slice 2). Absent where none, and in every day kept before they were counted: read as nothing, never as
   * zero minutes. `timed`: parcels promised a time when they were taken in; `onTime`: ready to collect by it. `trips` and `tripMin`: parcels
   * carried to where they end, and the minutes from taken in to ready there. `shelved` and `shelfMin`: parcels collected at a shop, and the
   * minutes they stood there. Of parcels, never of a driver: no figure can be split by who drove.
   */
  timed?: number;
  onTime?: number;
  trips?: number;
  tripMin?: number;
  shelved?: number;
  shelfMin?: number;
}

/** One day's rows, as kept. */
export interface FactDay {
  day: string;
  builtAt: string;
  rows: FactRow[];
}

/** The dimensions of a row, in the order its key is built. */
export const FACT_KEY_FIELDS = ['country', 'city', 'place', 'placeKind', 'vehicle', 'handover', 'border', 'outcome', 'currency'] as const;
export const FACT_SUMS = ['count', 'grams', 'paid', 'fee', 'holdingByUs'] as const;
export const FACT_TIMES = ['timed', 'onTime', 'trips', 'tripMin', 'shelved', 'shelfMin'] as const;
export type FactTime = (typeof FACT_TIMES)[number];

/** Where a parcel ended, as the sweep reads it from the shop or hub counter. */
export interface FactPlace {
  country: string;
  city: string;
  kind: 'shop' | 'hub';
}

/** What the roll-up needs besides the parcels: where a place is, the country a parcel came from, a country's money. */
export interface FactContext {
  placeOf(did: string | undefined): FactPlace | undefined;
  originCountryOf(parcel: Parcel): string | undefined;
  currencyOf(country: string): string | undefined;
}

/** The UTC date of a moment, `YYYY-MM-DD`. */
export const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** Days the sweep works out again, today included: one less than the archive keeps a done parcel in memory (60 by default). */
export function factWindowDays(): number {
  const age = archiveAgeMs();
  return age ? Math.max(1, Math.floor(age / 86_400_000) - 1) : 59;
}

/** The days of the window ending today, oldest first. */
export function windowDays(now: number, days: number = factWindowDays()): string[] {
  const today = Date.parse(dayOf(now));
  return Array.from({ length: days }, (_, i) => dayOf(today - (days - 1 - i) * 86_400_000));
}

/** The last step's moment of a parcel, else when it was taken in. */
const lastAt = (p: Parcel): number => Date.parse(p.scans?.[p.scans.length - 1]?.at ?? p.acceptedAt);

/**
 * HOW AND WHEN A PARCEL ENDED, or nothing while it has not (and for a test parcel, counted in no report). A parcel handed to the driver
 * of its door load is not delivered until it is at its door: until then it is not counted, so its day never moves.
 */
export function factEndOf(p: Parcel): { at: number; outcome: FactOutcome; handover: FactHandover } | undefined {
  if (p.test) return undefined;
  let at: number;
  let outcome: FactOutcome;
  let handover: FactHandover = 'other';
  if (p.status === 'Delivered') {
    if (p.doorLoad) {
      if (!p.doorLoad.atDoorAt) return undefined;
      at = Date.parse(p.doorLoad.atDoorAt);
      handover = 'door';
    } else {
      at = Date.parse(p.deliveredAt ?? '') || lastAt(p);
      handover = 'shop';
    }
    outcome = 'delivered';
  } else if (p.status === 'Returned') {
    at = lastAt(p);
    outcome = 'returned';
  } else if (p.status === 'Voided') {
    // Closed by staff after nobody collected it (E8): when it was closed; any other void, its last step.
    if (p.disposal) {
      at = Date.parse(p.disposal.at);
      outcome = 'unclaimed';
    } else {
      at = lastAt(p);
      outcome = 'voided';
    }
  } else return undefined;
  return Number.isFinite(at) ? { at, outcome, handover } : undefined;
}

/** How near a city's middle a point must be to be in it, and how near any named place must be to be named at all. */
export const CITY_KM = 15;
export const PLACE_KM = 25;

/**
 * THE CITY A POINT IS IN, by the gazetteer of the places we know (geo-gazetteer.ts), within its country: a whole city (a `broad` entry —
 * Nairobi, Addis Ababa, Amsterdam, Den Haag, Sofia…) whose middle is within CITY_KM wins, so its neighbourhoods count as it; else the
 * nearest named place within PLACE_KM (a town); else nothing. The common practice of reporting geography: a neighbourhood rolls up to
 * its city (a geocoder's "locality"), and a point far from anything named is not placed on a guess.
 */
export function cityAt(point: GeoPoint | undefined, country: string | undefined): string {
  if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return '';
  const places = GAZETTEER.filter((e) => !country || e.country === country);
  let city: { name: string; km: number } | undefined;
  let near: { name: string; km: number } | undefined;
  for (const e of places) {
    const km = haversineKm(point, e.location);
    if (e.broad && km <= CITY_KM && (!city || km < city.km)) city = { name: e.name, km };
    if (km <= PLACE_KM && (!near || km < near.km)) near = { name: e.name, km };
  }
  return city?.name ?? near?.name ?? '';
}

/**
 * A city's name, as it is compared: the gazetteer's own name where it knows the place in that country by any of its names ("The Hague"
 * is Den Haag, "Addis" is Addis Ababa), lowercased and stripped of punctuation. The same function reads a row's city and a capital typed.
 */
export function cityKey(name: string, country?: string): string {
  const typed = (name ?? '').trim();
  if (!typed) return '';
  const hit = lookupPlace(typed, country ? [country] : undefined);
  return normalizePlace(hit?.kind === 'exact' ? hit.entry.name : typed);
}

/**
 * 2026-12-20 — A TOWN OR CITY A SHOP TYPES, as it is kept: the gazetteer's own name where it knows the place in that country by any of
 * its names ("nairobi", "The Hague" → Nairobi, Den Haag), else what was typed, spaces tidied, at most 60 characters. Empty: nothing.
 */
export function cityNamed(typed: string, country?: string): string {
  const text = (typed ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!text) return '';
  const hit = lookupPlace(text, country ? [country] : undefined);
  return hit?.kind === 'exact' ? hit.entry.name : text;
}

/** The town or city a place is counted in: the one it says (its own `city`), else the one its pin is in. */
export const cityOfPlace = (a: { city?: string; location?: GeoPoint }, country: string | undefined): string => a.city || cityAt(a.location, country);

/** The day a parcel is counted on (its end's UTC date), or nothing while it has not ended: the key of ParcelService's index of them. */
export function factDayOf(p: Parcel): string | undefined {
  const end = factEndOf(p);
  return end ? dayOf(end.at) : undefined;
}

/**
 * 2026-12-27 — A PARCEL'S TIMES, from its chain of custody: promised and ready by then, taken in to ready, and how long it stood until it
 * was collected. A parcel going back to its sender has none: nobody was promised it. One taken in at the shop it is collected from made no
 * trip.
 */
export function factTimesOf(p: Pick<Parcel, 'custody' | 'plan' | 'destAgentDid' | 'acceptedAt' | 'returnOf' | 'buyerReturnOf'>, outcome: FactOutcome): Partial<Record<FactTime, number>> {
  if (outcome === 'voided' || p.returnOf || p.buyerReturnOf) return {};
  const { ready, collected } = turnOf(p);
  if (!Number.isFinite(ready)) return {};
  const promised = Date.parse(p.plan?.pickupReadyAt ?? '');
  const from = Date.parse(p.acceptedAt);
  return {
    ...(Number.isFinite(promised) ? { timed: 1, ...(ready <= promised ? { onTime: 1 } : {}) } : {}),
    ...(Number.isFinite(from) ? { trips: 1, tripMin: minutesBetween(from, ready) } : {}),
    ...(outcome === 'delivered' && Number.isFinite(collected) ? { shelved: 1, shelfMin: minutesBetween(ready, collected) } : {}),
  };
}

/** Money in hundredths of its currency, a whole number. */
const hundredths = (n: number | undefined): number => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 100) : 0);

/**
 * ONE PARCEL'S PART OF ITS DAY: the row (or two, where SeeBuyGet's holding is in another money than its price) it adds to. A voided parcel
 * is counted with nothing paid: its sender's money went back.
 */
export function factPartsOf(p: Parcel, end: { outcome: FactOutcome; handover: FactHandover }, ctx: FactContext): FactRow[] {
  const place = ctx.placeOf(p.destAgentDid);
  const country = place?.country ?? '';
  const origin = ctx.originCountryOf(p);
  const border: FactBorder = p.border || p.customs || (origin && country && origin !== country) ? 'cross' : 'domestic';
  // Never stamped (returned or voided before a last leg ended, or ended before the stamp was kept): unknown, never a guess.
  const vehicle: LastLegVehicle = p.lastLegVehicle && (LAST_LEG_VEHICLES as readonly string[]).includes(p.lastLegVehicle) ? p.lastLegVehicle : 'unknown';
  const base = {
    country,
    city: place?.city ?? '',
    place: place ? (p.destAgentDid ?? '') : '',
    placeKind: (place?.kind ?? 'none') as FactPlaceKind,
    vehicle,
    handover: end.handover,
    border,
    outcome: end.outcome,
  };
  const currency = (p.currency ?? (country ? ctx.currencyOf(country) : undefined) ?? '').toUpperCase();
  const paid = end.outcome === 'voided' ? 0 : hundredths(p.actualCost ?? p.shipmentCost);
  const fee = end.outcome === 'voided' ? 0 : hundredths(p.platformFee);
  const holding = p.holdingByUs && p.holdingByUs.amount > 0 ? p.holdingByUs : undefined;
  const own = holding && holding.currency.toUpperCase() !== currency ? 0 : hundredths(holding?.amount);
  const rows: FactRow[] = [{ ...base, currency, count: 1, grams: Math.max(0, Math.round((p.weightKg ?? 0) * 1000)), paid, fee, holdingByUs: own, ...factTimesOf(p, end.outcome) }];
  // In another money: its own row, counting no parcel, so no sum ever mixes two currencies.
  if (holding && !own) rows.push({ ...base, currency: holding.currency.toUpperCase(), count: 0, grams: 0, paid: 0, fee: 0, holdingByUs: hundredths(holding.amount) });
  return rows;
}

/** A row's key: its dimensions, in order. */
export const factKeyOf = (r: Pick<FactRow, (typeof FACT_KEY_FIELDS)[number]>): string => FACT_KEY_FIELDS.map((f) => r[f]).join('|');

/**
 * EVERY DAY OF THESE, WORKED OUT FROM THESE PARCELS: each parcel that ended on one of the days adds its part to its row. Rows of a day in
 * the order of their keys, so the same parcels always give the same day, written or compared.
 */
export function rollUp(parcels: Iterable<Parcel>, days: readonly string[], ctx: FactContext): Map<string, FactRow[]> {
  const wanted = new Set(days);
  const byDay = new Map<string, Map<string, FactRow>>(days.map((d) => [d, new Map()]));
  for (const p of parcels) {
    const end = factEndOf(p);
    if (!end) continue;
    const day = dayOf(end.at);
    if (!wanted.has(day)) continue;
    const rows = byDay.get(day)!;
    for (const part of factPartsOf(p, end, ctx)) {
      const key = factKeyOf(part);
      const row = rows.get(key);
      if (!row) rows.set(key, part);
      else {
        for (const s of FACT_SUMS) row[s] += part[s];
        for (const s of FACT_TIMES) if (part[s] !== undefined) row[s] = (row[s] ?? 0) + part[s];
      }
    }
  }
  return new Map([...byDay].map(([day, rows]) => [day, [...rows.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, r]) => r)]));
}

/** 2026-12-20 — holding SeeBuyGet paid, added to what it paid before on the same parcel (always in the one holding shop's money). */
export function addedHolding(was: { amount: number; currency: string } | undefined, amount: number, currency: string): { amount: number; currency: string } {
  return { amount: Math.round(((was && was.currency === currency ? was.amount : 0) + amount) * 100) / 100, currency };
}
