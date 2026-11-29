// Heavy-cargo follow-up (S33) — the safety gate on the dedicated-freight lifecycle. Every marketplace freight
// is dedicated (P4+), so every freight passes a LOAD-SAFETY check + a securement photo before it leaves the
// pickup, and an UNLOAD check before it is marked delivered. The exact items switch on the cargo's shape
// (bulk vs discrete) and nature (hazmat / fragile / cold-chain). Pure data + functions — no state, trivially
// testable, and the SAME item list the backend enforces is sent to the driver app so the checklist it shows is
// exactly the checklist it must pass.

import { CargoNature, NATURE_CAPABILITY, VehicleCapability } from './cargo.types';
import { said, sayEnglish, type Said } from './notice-words/say';

/** One confirmable line on a safety checklist. `key` is what the driver app sends back as confirmed; `label`
 *  is the plain-language line shown to the driver. */
export interface SafetyItem {
  key: string;
  label: string;
}

// The LOAD-safety checklist a driver confirms before a freight leaves the pickup: a base every heavy load
// needs, plus items switched on by the cargo.
const LOAD_BASE: SafetyItem[] = [
  { key: 'distributed', label: 'Load spread evenly — not front- or side-heavy' },
  { key: 'secured', label: 'Strapped or restrained — nothing can shift in transit' },
  { key: 'within_limit', label: 'Total weight is within the vehicle limit' },
  { key: 'closed', label: 'Doors, tailgate or cover closed and latched' },
];
const LOAD_DISCRETE: SafetyItem = { key: 'stacked', label: 'Palletised or stacked so it cannot topple' };
const LOAD_BULK: SafetyItem = { key: 'contained', label: 'Bulk fully contained — no spill or blow-out' };
const LOAD_HAZMAT: SafetyItem = { key: 'hazmat_placard', label: 'Hazard placards shown; no leaks or damaged packaging' };
const LOAD_FRAGILE: SafetyItem = { key: 'cushioned', label: 'Fragile items cushioned and kept upright' };
const LOAD_COLD: SafetyItem = { key: 'reefer_set', label: 'Refrigeration running at the required temperature' };
// Live animals (2026-10-30): the driver's own look before taking them over — WOAH Terrestrial Code 7.3.6–7.3.8.
const LOAD_ANIMALS: SafetyItem[] = [
  { key: 'animals_fit', label: 'No animal looks sick, injured or unable to stand' },
  { key: 'animals_papers', label: 'The original veterinary papers are with me: health certificate and permits' },
  { key: 'animals_cleaned', label: 'The vehicle was cleaned and disinfected before loading' },
  { key: 'animals_air', label: 'Air moves through the load, also when the vehicle stands still' },
];
const LOAD_LIVESTOCK: SafetyItem = { key: 'animals_ramp', label: 'Loaded by a ramp with sides, on a floor that does not slip' };
const LOAD_CRATED: SafetyItem = { key: 'animals_crates', label: 'Crates upright and secured, their air holes clear' };

// The UNLOAD checklist a driver confirms before a freight is marked delivered.
const UNLOAD_BASE: SafetyItem[] = [
  { key: 'correct_site', label: 'Delivered to the correct site' },
  { key: 'intact', label: 'Cargo intact — no damage in transit' },
  { key: 'handed_over', label: 'Handed to the recipient (or their agent)' },
  { key: 'gear_safe', label: 'Unloading gear used safely; the area is clear' },
];

/** Attributes of a freight that decide which safety items apply. */
export interface CargoSafetyContext {
  bulk: boolean;
  fragile: boolean;
  requiredCapabilities: VehicleCapability[];
  /** Live animals on the load, and how they ride (2026-10-30). */
  animalKind?: 'livestock' | 'crated';
}

/** The load-safety items THIS freight requires, in display order. */
export function loadSafetyItems(ctx: CargoSafetyContext): SafetyItem[] {
  const items = [...LOAD_BASE];
  items.push(ctx.bulk ? LOAD_BULK : LOAD_DISCRETE);
  if (ctx.requiredCapabilities.includes('hazmat')) items.push(LOAD_HAZMAT);
  if (ctx.fragile) items.push(LOAD_FRAGILE);
  if (ctx.requiredCapabilities.includes('coldChain')) items.push(LOAD_COLD);
  if (ctx.animalKind) items.push(...LOAD_ANIMALS, ctx.animalKind === 'livestock' ? LOAD_LIVESTOCK : LOAD_CRATED);
  return items;
}

/** The unload items a freight requires (a fixed base set — the same for every dedicated freight). */
export function unloadSafetyItems(): SafetyItem[] {
  return [...UNLOAD_BASE];
}

/** The keys a driver must confirm at load / at unload — the enforcement side of the item lists above. */
export function requiredLoadKeys(ctx: CargoSafetyContext): string[] {
  return loadSafetyItems(ctx).map((i) => i.key);
}
/**
 * D9 — goods the receiver found DAMAGED at the handover are not "intact": the driver is not asked to say they are, and
 * what was found is written on the note instead (DispatchService.receivingExceptionsOf). Every other item stands.
 */
export function requiredUnloadKeys(opts: { damaged?: boolean } = {}): string[] {
  return unloadSafetyItems()
    .filter((i) => !(opts.damaged && i.key === 'intact'))
    .map((i) => i.key);
}

/** The confirmed-key subset that is still MISSING from what a checklist requires (empty = complete). */
export function missingKeys(required: string[], confirmed: string[] | undefined): string[] {
  const done = new Set(confirmed ?? []);
  return required.filter((k) => !done.has(k));
}

// --- S33b: temperature monitoring for cold-chain freight ---

/** A safe temperature band (°C, inclusive). */
export interface TempBand {
  minC: number;
  maxC: number;
}

/** One logged temperature reading for a cold-chain freight, stamped with its own breach verdict. */
export interface TempReading {
  celsius: number;
  at: string;
  by?: string;
  breach: boolean;
  /** Round 24 — when SeeBuyGet heard of it, where later than `at`: read with no signal, dated by the driver's phone. */
  receivedAt?: string;
}

// The chilled cold-chain band (fresh produce, dairy, pharma). The codebase's FIRST numeric temperature concept
// — cargo.types.ts flagged the per-parcel temp field as deferred; this fills it. A single band for now; a
// frozen band / a shipper-set per-freight range is a later refinement.
export const COLD_CHAIN_BAND: TempBand = { minC: 2, maxC: 8 };

/** The safe temperature band a freight must stay in, or null when its cargo is not temperature-controlled.
 *  Driven by the same nature→capability mapping vehicle matching uses (FOP → coldChain), so a monitored
 *  freight is exactly one that had to be carried on a reefer. */
export function tempBand(natureCode: CargoNature): TempBand | null {
  return NATURE_CAPABILITY[natureCode] === 'coldChain' ? COLD_CHAIN_BAND : null;
}

/**
 * The range a LOAD is kept in: the shipper's own, for goods that are carried cold, else its cargo's (2–8 °C). Said once,
 * here, so the readings, the driver's card, the consignment note and the labels all hold the same one (2026-11-03: the
 * note and the labels printed 2–8 °C on a load the shipper had asked to keep at 1–4 °C).
 */
export function freightBand(f: { natureCode: CargoNature; tempRange?: TempBand }): TempBand | null {
  const own = tempBand(f.natureCode);
  return own && f.tempRange ? { minC: f.tempRange.minC, maxC: f.tempRange.maxC } : own;
}

/** Two ranges one cold body can keep at once: some temperature inside both — judged inclusive, as a reading is. */
export function bandsOverlap(a: TempBand, b: TempBand): boolean {
  return a.minC <= b.maxC && b.minC <= a.maxC;
}

/**
 * 2026-11-03 — TWO COLD LOADS ON ONE TRUCK. A refrigerated or insulated body is kept at one temperature, so a cold load
 * goes on beside the cold loads already on it only where their ranges meet — the goods table's own rule (cargo.types.ts:
 * perishables together must share a temperature range), which waited for a load to carry a range of its own. Why it
 * cannot, in words, or undefined: a range that overlaps rides together, and a load not carried cold rides with anything.
 */
export function coldClash(aboard: TempBand[], band: TempBand | null): string | undefined {
  const s = coldClashSaid(aboard, band);
  return s ? sayEnglish(s) : undefined;
}

/** 2026-11-27 — the same, as a phrase: a driver told it in a notice reads it in their own language (notice-words/en/details.ts). */
export function coldClashSaid(aboard: TempBand[], band: TempBand | null): Said | undefined {
  if (!band) return undefined;
  const other = aboard.find((a) => !bandsOverlap(a, band));
  if (!other) return undefined;
  return said('dispatch.coldClash', { otherMin: other.minC, otherMax: other.maxC, min: band.minC, max: band.maxC });
}

/** The coldest and warmest a shipper may ask a load kept at, in °C — as the air export and import ask it. */
export const TEMP_RANGE_LIMIT_C = 30;

/**
 * 2026-11-03 — why a temperature range given with a load cannot be kept as it stands, or undefined. A range is for goods
 * carried cold — the kind the network offers only to a refrigerated or insulated body, and whose readings it judges; on
 * any other goods it would be printed and promised by nobody. Its lowest is below its highest, as the air export and
 * import ask it: a single figure is a set-point, and a reading a tenth off it would be a breach.
 */
export function tempRangeGap(natureCode: CargoNature | undefined, range: TempBand | undefined): string | undefined {
  const s = tempRangeGapSaid(natureCode, range);
  return s ? sayEnglish(s) : undefined;
}

/** 2026-11-29 — the same, as a phrase: a refusal says it in the app's language. */
export function tempRangeGapSaid(natureCode: CargoNature | undefined, range: TempBand | undefined): Said | undefined {
  if (!range) return undefined;
  if (!tempBand(natureCode ?? 'GEN')) return said('refuse.cargo.tempRangeIsForCold');
  if (!Number.isFinite(range.minC) || !Number.isFinite(range.maxC) || Math.abs(range.minC) > TEMP_RANGE_LIMIT_C || Math.abs(range.maxC) > TEMP_RANGE_LIMIT_C) return said('refuse.cargo.tempBetween', { limit: TEMP_RANGE_LIMIT_C });
  if (!(range.minC < range.maxC)) return said('refuse.cargo.tempLowestBelowHighest');
  return undefined;
}

/** True when a reading is outside the safe band (a cold-chain breach). */
export function isTempBreach(celsius: number, band: TempBand): boolean {
  return celsius < band.minC || celsius > band.maxC;
}
