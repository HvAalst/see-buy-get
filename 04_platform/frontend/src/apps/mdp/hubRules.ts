/*
 * 2026-12-09 — THE HUB APP'S RULES FOR ITS SIZES, IN ONE PLACE: what a carrier holds, how many places a bag takes on a vehicle, and
 * a hub's level. The server works each out for the real thing (hub-carrier.service.ts `carrierHolds`, hub-level.ts `hubLevelOf`
 * and `bagPlacesOf`, pudo.config.ts for the medium parcel and the standard bag); the app shows the server's numbers for what is
 * kept, and uses these where it shows what a change WOULD do — the size of a bag being typed, the "Learn more" examples — so the
 * app never says one thing and the server another. hubRules.test.ts reads the server's own source and fails the day they differ.
 */

/** A standard bag: ten medium parcels (pudo.config.ts BAG_CAPACITY_UNITS). */
export const BAG_UNITS = 10;
/** The medium parcel, as the size bands say it (pudo.config.ts SIZE_LIMITS, size M): its most in cm, and in kg. */
export const MEDIUM_CM: readonly [number, number, number] = [45, 35, 25];
export const MEDIUM_KG = 5;
export const MEDIUM_CM3 = MEDIUM_CM[0] * MEDIUM_CM[1] * MEDIUM_CM[2];

/** What a carrier holds, in medium parcels: the lesser of its space and what it may carry; and how many full bags that is. */
export function carrierHolds(c: { lengthCm: number; widthCm: number; heightCm: number; maxKg: number }): { holds: number; bags: number; boundBy: 'space' | 'weight' } {
  const bySpace = (c.lengthCm * c.widthCm * c.heightCm) / MEDIUM_CM3;
  const byWeight = c.maxKg / MEDIUM_KG;
  const holds = Math.floor(Math.min(bySpace, byWeight) * 10) / 10;
  return { holds, bags: Math.floor(holds / BAG_UNITS), boundBy: bySpace <= byWeight ? 'space' : 'weight' };
}

/** How many of a vehicle's bag places a bag takes: one per standard bag it holds, rounded up. */
export function bagPlaces(units: number): number {
  return Math.ceil(Math.max(units, BAG_UNITS) / BAG_UNITS - 1e-9);
}

/** Where a level ends (hub-level.ts): parcels a day and people; two doors or more make a sort centre whatever its size. */
export const THIN_MOST_PER_DAY = 150;
export const THIN_MOST_PEOPLE = 2;
export const STANDARD_MOST_PER_DAY = 2_000;
export const STANDARD_MOST_PEOPLE = 10;
export const SORT_CENTRE_FROM_DOORS = 2;
export type HubLevelName = 'thin' | 'standard' | 'sort_centre';

/** A hub's level, from what it declares and the people it has. */
export function hubLevelOf(f: { sortPerDay?: number; people: number; doors: number }): HubLevelName {
  const perDay = f.sortPerDay ?? 0;
  if (perDay > STANDARD_MOST_PER_DAY || f.doors >= SORT_CENTRE_FROM_DOORS || f.people > STANDARD_MOST_PEOPLE) return 'sort_centre';
  if (perDay > THIN_MOST_PER_DAY || f.people > THIN_MOST_PEOPLE) return 'standard';
  return 'thin';
}
