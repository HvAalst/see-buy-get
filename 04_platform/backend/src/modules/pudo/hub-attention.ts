import { BAGS_WAITING_H, MDP_DWELL_H } from './pudo.config';
import type { Parcel, Tote } from './pudo.types';

/**
 * 2026-12-08 — WHAT NEEDS ATTENTION AT A HUB, AND WHAT RAISES A FLAG FOR STAFF: ONE RULE EACH (hub plan part 6). The hub's own
 * list (HubAttentionService) and the flags SeeBuyGet staff work (MonitorService) read these same tests, so a parcel is late at
 * a hub for both or for neither, and a bag has waited long for a driver for both or for neither.
 */

/**
 * The hours a parcel has stood at a hub: since its last scan there (the drop, or the sort). The clock the Stuck_At_MDP flag has
 * always read; a parcel with no scan has stood for none.
 */
export function hoursAtHub(p: Pick<Parcel, 'scans'>, now: number): number {
  const at = p.scans?.[p.scans.length - 1]?.at;
  return at ? (now - Date.parse(at)) / 3_600_000 : 0;
}

/** Over the hub's dwell limit (MDP_DWELL_H): a Stuck_At_MDP flag for staff, and a row on the hub's list. */
export function overDwell(p: Pick<Parcel, 'scans'>, now: number): boolean {
  return hoursAtHub(p, now) > MDP_DWELL_H;
}

/**
 * A closed bag waiting for a driver, as the Bags_Waiting flag counts it: offered or claimed, not held for room at the hub it goes
 * to, not held under the tamper protocol — since it was sealed, or offered. Nothing where it is not such a bag.
 */
export function waitingForDriverSince(t: Pick<Tote, 'status' | 'waitsForRoom' | 'held' | 'sealedAt' | 'availableAt'>): string | undefined {
  if ((t.status !== 'available' && t.status !== 'claimed') || t.waitsForRoom || t.held) return undefined;
  return t.sealedAt ?? t.availableAt;
}

/** Waited long for a driver (BAGS_WAITING_H): the place's Bags_Waiting flag, and the bag's row on its hub's list. */
export function waitedLongForDriver(hours: number): boolean {
  return hours > BAGS_WAITING_H;
}
