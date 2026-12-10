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

/*
 * 2026-12-10 — FOUR MORE OF THE HUB'S RULES, for the "Learn more" of its Bays, Cut-off times, Hub counter and Zones served: what the
 * server does with each (hub-out-on-time.ts, hub-counter.service.ts, catchment.service.ts), said here once so the examples say the
 * same; hubRules.test.ts holds each to the server's own source.
 */

/** Half an hour before a stop's cut-off the hub is told to close its bags; at the time they go to drivers, full or not. */
export const CUT_OFF_TELL_MIN = 30;
export type CutOffMoment = 'filling' | 'closeNow' | 'gone';

/** Where a stop's bags stand, so many minutes before its cut-off (none or fewer: the time has come). */
export function cutOffMoment(minutesLeft: number): CutOffMoment {
  if (minutesLeft <= 0) return 'gone';
  return minutesLeft <= CUT_OFF_TELL_MIN ? 'closeNow' : 'filling';
}

/** A hub counter's shelf: 1 to 50 rows, and one column for each of the shelf's ten colours (shared/shelfSlot.ts). */
export const COUNTER_ROWS = { min: 1, max: 50 } as const;
export const COUNTER_COLS = { min: 1, max: 10 } as const;

/** The places on a counter's shelf: a row by a column each. */
export function counterPlaces(rows: number, cols: number): number {
  return rows * cols;
}

/** Of a zone's hubs with room, one no more than a tenth farther than the nearest is preferred where its sort fee is lower. */
export const CHEAPER_WITHIN = 1.1;
export interface ZoneHub {
  id: string;
  /** How far from the shop, by road. */
  km: number;
  /** Room on its floor now. */
  room: boolean;
  /** Its sort fee. */
  fee: number;
}

/**
 * The hub a shop's parcels go to, of the hubs serving its zone: the nearest with room on its floor — or a cheaper one with room no
 * more than a tenth farther; none with room, the nearest (they wait there for room, never refused).
 */
export function zoneHubFor(hubs: readonly ZoneHub[]): string | undefined {
  if (!hubs.length) return undefined;
  const ranked = [...hubs].sort((a, b) => a.km - b.km || a.id.localeCompare(b.id));
  const roomy = ranked.filter((h) => h.room);
  if (!roomy.length) return ranked[0].id;
  const reach = roomy[0].km * CHEAPER_WITHIN;
  return roomy.filter((r) => r.km <= reach).sort((a, b) => a.fee - b.fee || a.km - b.km)[0].id;
}
