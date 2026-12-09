import { haversineKm } from './geo';
import { averageOpenHours } from './hours';
import { MIN_OPEN_HOURS, MIN_SLOTS } from './pudo.config';
import type { Agent } from './pudo.types';

/**
 * 2026-12-09 — WHAT A SHOP HAS STILL TO SET ITSELF (the weaknesses of 12-09, w2-shop): a shop staff put on the network comes with
 * no hours, no shelf and no pin of its own (the owner, S5) — each its own to set from its sign-in. The common practice of an
 * onboarding checklist: the shop is shown what is missing BEFORE anything is refused, not told after the fact.
 *
 *  - `pin`   — it stands where its address places it until it drops its own pin (a geocoded place is approximate until the
 *              place itself confirms it). Shown, never refused: the address found a real place, or the shop was not made.
 *  - `hours` — open fewer than MIN_OPEN_HOURS on an average open day: its papers wait for it (AgentService.submitKyc).
 *  - `shelf` — fewer than MIN_SLOTS slots: its papers wait for it too.
 *
 * Pure: the rule the papers are held to and the list the Shop app shows are one function, so the two never disagree.
 */
export type SetUpItem = 'pin' | 'hours' | 'shelf';

/**
 * Where a shop's position came from: its own pin, or its address. ABSENT reads as the address — a record written before the field
 * says nothing of who placed it, and a position nobody confirmed is not called confirmed (production starts from zero; only old
 * sandbox shops lack it).
 */
export function locatedByOf(a: Pick<Agent, 'locatedBy'>): 'pin' | 'address' {
  return a.locatedBy === 'pin' ? 'pin' : 'address';
}

/** The items still to set, in the order the Shop app lists them; empty once the shop has set all three. */
export function setUpLeftOf(a: Pick<Agent, 'locatedBy' | 'openingHours' | 'shelf'>): SetUpItem[] {
  const left: SetUpItem[] = [];
  if (locatedByOf(a) !== 'pin') left.push('pin');
  if (averageOpenHours(a.openingHours ?? {}) < MIN_OPEN_HOURS) left.push('hours');
  if ((a.shelf?.rows ?? 0) * (a.shelf?.cols ?? 0) < MIN_SLOTS) left.push('shelf');
  return left;
}

/**
 * 2026-12-09 (w6-hub) — HOW FAR THE SHOP'S OWN PIN IS FROM WHERE ITS TYPED ADDRESS PLACES IT, in km to one decimal: for staff
 * vetting it (a pin dropped where the phone was at sign-up, away from the shop, is the common slip). Only where the shop dropped its
 * own pin and its address found a place; nothing otherwise. Advice for staff, never a gate: the console tags it past about 1 km.
 */
export function pinFromAddressKm(a: Pick<Agent, 'locatedBy' | 'location' | 'addressPlace'>): number | undefined {
  if (locatedByOf(a) !== 'pin' || !a.addressPlace || !a.location) return undefined;
  return Math.round(haversineKm(a.location, a.addressPlace) * 10) / 10;
}

/** The least a shop's hours and shelf are held to, for a screen to say beside the items. */
export const SET_UP_LEAST = { hours: MIN_OPEN_HOURS, slots: MIN_SLOTS } as const;
