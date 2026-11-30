/**
 * 2026-11-13 — WHAT MAY BE TOWED, AND BY WHOM (the owner: "we should also consider a trailer for VANs especially (student house)
 * movers use vans and trailers in cities"; plan D1–D5, "build as recommended"; research of 13 November, legal.html L49).
 *
 * A trailer behind a car or a van: what it carries is its maximum weight less its own (never assumed). Unbraked, it weighs at
 * most 750 kg loaded. It is within what the van may tow, braked or unbraked, as its registration says. And the driver's licence
 * covers the pair, by the country's rule:
 *  - the Netherlands: up to 750 kg on B; heavier on B while van and trailer together stay at or under 3,500 kg; on B with code 96
 *    up to 4,250 kg together; on BE a trailer up to 3,500 kg;
 *  - Uganda: up to 750 kg on B; heavier on BE;
 *  - everywhere else — Kenya above 750 kg, Rwanda, Tanzania, Ethiopia among them — up to 750 kg on the ordinary licence, nothing
 *    heavier until the lawyer answers (L49).
 * A trailer with a plate of its own shows its registration card: the Netherlands above 750 kg, Kenya always (the yellow Z plate).
 */
import { countryName as countryShown, said, sayEnglish, type Said } from './notice-words/say';
import type { NoticeKey } from './notice-words/catalog';
import { ruleAsked } from '../../foundation/national-rules/national-rules';

/** The kinds of vehicle that have a phrase (the vehicle service reads this file, so it cannot be read from there). */
const SAID_CLASSES: ReadonlySet<string> = new Set(['bike', 'motorcycle', 'tuktuk', 'car', 'van', 'bus', 'truck']);

export const TOWING_KINDS = ['B96', 'BE', 'E'] as const;
export type TowingKind = (typeof TOWING_KINDS)[number];

/** The vehicles that tow a trailer here: a car or a van (a truck's trailer is its own body — drawbar, semi-trailer). */
export const TOWING_CLASSES: ReadonlySet<string> = new Set(['car', 'van']);
/** A trailer without brakes weighs at most this loaded. */
export const UNBRAKED_MAX_KG = 750;
/** The heaviest trailer a car or van tows here, on any licence. */
export const TRAILER_MAX_KG = 3500;

export interface TrailerSpec {
  plate: string;
  /** Its maximum weight, loaded (on its plate). */
  maxKg: number;
  /** Its own weight, empty. */
  emptyKg: number;
  braked: boolean;
  closed: boolean;
  /** Its load space, where measured. */
  volumeM3?: number;
  /** Ramps of its own: loads that need a ramp go on it. */
  ramp: boolean;
}

/** What it carries: its maximum less its own weight. */
export function payloadOf(t: Pick<TrailerSpec, 'maxKg' | 'emptyKg'>): number {
  return Math.max(0, Math.round((t.maxKg - t.emptyKg) * 10) / 10);
}

/** Whether the trailer carries a plate of its own, and so shows its registration card. */
export function ownPlateRequired(country: string | undefined, maxKg: number, now: number = Date.now()): boolean {
  // 2026-11-30 — each country's own rule of the register (foundation/national-rules): on hold, no registration card is asked there.
  if (country === 'KE') return ruleAsked('ke-trailer-plate', now);
  if (country === 'NL') return maxKg > UNBRAKED_MAX_KG && ruleAsked('nl-trailer-plate', now);
  return false;
}

/** What a van may tow, from its registration: braked and unbraked; its own maximum weight, where the country's rule asks for it. */
export interface TowLimits {
  brakedKg: number;
  unbrakedKg: number;
  grossKg?: number;
}

/**
 * Why this pairing may not be driven, in words for the driver — or nothing where it may. Each refusal says what would allow it.
 */
export function towingRefusalSaid(input: { country: string | undefined; countryName: string; kinds: readonly string[]; vehicle: { vehicleClass: string; plate: string; towLimits?: TowLimits }; trailer: TrailerSpec }): Said | undefined {
  const { country, countryName, kinds, vehicle, trailer } = input;
  if (!TOWING_CLASSES.has(vehicle.vehicleClass)) return said('refuse.check.towNotCarOrVan', { vehicleClass: SAID_CLASSES.has(vehicle.vehicleClass) ? said(`vehicle.class.${vehicle.vehicleClass}` as NoticeKey) : vehicle.vehicleClass });
  if (!vehicle.towLimits) return said('refuse.check.towSayLimits', { plate: vehicle.plate });
  if (!trailer.braked && trailer.maxKg > UNBRAKED_MAX_KG) return said('refuse.check.towUnbrakedTooHeavy', { max: UNBRAKED_MAX_KG, kg: trailer.maxKg });
  const may = trailer.braked ? vehicle.towLimits.brakedKg : vehicle.towLimits.unbrakedKg;
  if (trailer.maxKg > may) return said(trailer.braked ? 'refuse.check.towOverLimitBraked' : 'refuse.check.towOverLimitUnbraked', { plate: vehicle.plate, may, kg: trailer.maxKg });
  if (trailer.maxKg <= UNBRAKED_MAX_KG) return undefined;
  if (country === 'NL') {
    const gross = vehicle.towLimits.grossKg;
    if (gross != null && gross + trailer.maxKg <= 3500) return undefined;
    if (gross != null && gross + trailer.maxKg <= 4250 && kinds.includes('B96')) return undefined;
    if (kinds.includes('BE') && trailer.maxKg <= TRAILER_MAX_KG) return undefined;
    if (gross == null) return said('refuse.check.towSayGross', { plate: vehicle.plate });
    return said(gross + trailer.maxKg <= 4250 ? 'refuse.check.towNlBeOr96' : 'refuse.check.towNlBe', { total: gross + trailer.maxKg });
  }
  if (country === 'UG') return kinds.includes('BE') ? undefined : said('refuse.check.towUgBe');
  return said('refuse.check.towElsewhere', { country: country ? countryShown(countryName, country) : countryName });
}

/** The same words, in English. */
export function towingRefusal(input: Parameters<typeof towingRefusalSaid>[0]): string | undefined {
  const s = towingRefusalSaid(input);
  return s ? sayEnglish(s) : undefined;
}
