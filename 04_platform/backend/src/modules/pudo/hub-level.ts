/**
 * 2026-12-08 — A HUB'S LEVEL (hub plan part 3; the owner: "part 3 and 4 can also be build according to the plan", D1 as
 * recommended: "derived, never typed, like a country's presence").
 *
 * One Hub app runs every hub. Its level only decides which checks are required and which screens show; the phone, the sign-in
 * and the words stay the same. The level comes from what the hub declares — parcels a day, its doors — and from the people it
 * has, never from a choice: a hub moves up by saying it sorts more, has more doors, or by adding people.
 *
 *  - THIN: up to 150 parcels a day and at most 2 people, one door — one cheap phone.
 *  - STANDARD: up to 2,000 a day and at most 10 people, one door.
 *  - SORT CENTRE: more than 2,000 a day, or two or more doors, or more than 10 people.
 *
 * The owner may switch a check on below its level, never off above it (part 4: check-in and put-to-bag).
 *
 * And the hub's own bag size: a standard bag holds 10 units (ten medium parcels); a sort centre's roll cages hold more, up to
 * what its country allows. A bigger bag takes as many places on a vehicle as the standard bags it holds, so it is never given
 * to a vehicle it does not fit; a parcel's price is still worked out on the standard bag, whichever hub it passes.
 */
import { BAG_CAPACITY_UNITS } from './pudo.config';

export const HUB_LEVELS = ['thin', 'standard', 'sort_centre'] as const;
export type HubLevel = (typeof HUB_LEVELS)[number];

/** Where a level ends: parcels a day and people. Two doors or more make a sort centre whatever its size. */
export const THIN_MOST_PER_DAY = 150;
export const THIN_MOST_PEOPLE = 2;
export const STANDARD_MOST_PER_DAY = 2_000;
export const STANDARD_MOST_PEOPLE = 10;
export const SORT_CENTRE_FROM_DOORS = 2;

/**
 * 2026-12-08 — HOW MANY PEOPLE A HUB MAY ADD, BY ITS LEVEL (hub plan part 7; the owner, D7: "a" — 3, 10, 200). Counted as its
 * limit always counted them: the people added, working or still asked, beside its owner. Past it a new one is refused; nobody is
 * ever taken out because the level dropped. Adding people moves a hub up (its level counts those working), so the number grows
 * with it: a small hub's third person makes it a standard hub.
 */
export const HUB_MOST_PEOPLE: Readonly<Record<HubLevel, number>> = { thin: 3, standard: 10, sort_centre: 200 };

/**
 * 2026-12-09 — HOW MANY WALL SCREENS A HUB MAY HAVE PAIRED AT ONCE, BY ITS LEVEL (the owner, on "may a sort centre have more than
 * 5 screens": "They may have"). Read where a screen is paired and where the code is typed (wall-screen.service.ts). A hub whose
 * level drops keeps every screen it has; it pairs no more until fewer than its new most are left.
 */
export const HUB_MOST_WALL_SCREENS: Readonly<Record<HubLevel, number>> = { thin: 5, standard: 5, sort_centre: 20 };

/** The doors a hub can say it has: where vehicles load and unload at once. */
export const DOORS_MIN = 1;
export const DOORS_MAX = 50;

/** What a level is worked out from. `sortPerDay` absent: the hub has not said, and is sized by its people and doors alone. */
export interface HubLevelFacts {
  sortPerDay?: number;
  people: number;
  doors: number;
}

/** A hub's level, from what it declares and the people it has. */
export function hubLevelOf(f: HubLevelFacts): HubLevel {
  const perDay = f.sortPerDay ?? 0;
  if (perDay > STANDARD_MOST_PER_DAY || f.doors >= SORT_CENTRE_FROM_DOORS || f.people > STANDARD_MOST_PEOPLE) return 'sort_centre';
  if (perDay > THIN_MOST_PER_DAY || f.people > THIN_MOST_PEOPLE) return 'standard';
  return 'thin';
}

/** How many of a vehicle's bag places a bag takes: one per standard bag it holds, rounded up. */
export function bagPlacesOf(capacityUnits: number | undefined): number {
  const units = capacityUnits && capacityUnits > BAG_CAPACITY_UNITS ? capacityUnits : BAG_CAPACITY_UNITS;
  return Math.ceil(units / BAG_CAPACITY_UNITS - 1e-9);
}

/** A bag's own capacity in units: its size where it has one, a standard bag otherwise. */
export function capacityOf(tote: { capacityUnits?: number }): number {
  return tote.capacityUnits && tote.capacityUnits > BAG_CAPACITY_UNITS ? tote.capacityUnits : BAG_CAPACITY_UNITS;
}
