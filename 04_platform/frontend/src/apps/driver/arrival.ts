import { haversineKm } from '../../shared/geo';
import type { DeclaredLegView } from './types';

/**
 * 2026-12-22 — AT THE END OF THE ROAD (the owner, driving: "when I reached the destination of my route, the app didn't give any
 * response as if it was not aware of its environment at all").
 *
 * As a navigation or a ride app does: within ARRIVED_KM of the end of the road said, the app says "You're at …" and offers the next
 * step (the road done, the way back, the shift ended). Never done for the driver: they choose, or put the card away. The server notes
 * the same moment from the positions it is sent (fleet.service.ts LEG_ARRIVED_KM, the same 300 m), for the fleet office.
 *
 * Only while the app is on screen: a web app is not told where the phone is once it is hidden. Noticing it with the screen off waits
 * for the Android app, which comes after the web app has settled (the owner, 2026-12-22).
 */
export const ARRIVED_KM = 0.3;

type Work = DeclaredLegView | { kind: 'area'; radiusKm: number; declaredAt: string } | undefined | null;

/** The road said, where the shift has one. */
export function legOf(work: Work): DeclaredLegView | null {
  return work && work.kind !== 'area' && 'to' in work ? work : null;
}

/** Whether this position is at the end of the road. */
export function atLegEnd(leg: DeclaredLegView, here: { lat: number; lng: number }): boolean {
  return haversineKm(here, leg.to) <= ARRIVED_KM;
}

/** The arrival to say: the road said, reached (by the server, or by this phone), and not put away for this road. */
export function arrivalOf(work: Work, putAway: string | null | undefined): DeclaredLegView | null {
  const leg = legOf(work);
  return leg?.arrivedAt && putAway !== leg.declaredAt ? leg : null;
}

/** The road the top bar says the driver is heading along: none once they are there. */
export function headingOf(work: Work): { toLabel: string } | null {
  const leg = legOf(work);
  return leg && !leg.arrivedAt ? leg : null;
}
