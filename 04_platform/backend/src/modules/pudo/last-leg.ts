import { VEHICLE_CLASSES, type VehicleClass } from './fleet.config';
import type { CustodyLeg } from './pudo.types';

/**
 * 2026-12-20 — THE KIND OF VEHICLE THAT CARRIED A PARCEL'S LAST LEG, frozen the moment that leg ended (the console's figures, step 1:
 * "bike deliveries in capital cities"). A vehicle kind is not otherwise kept on a parcel, and a driver's vehicle changes from shift to
 * shift, so it can never be worked out afterwards: it is stamped once, where the last leg ends —
 *   - handed over at its door by the driver of its load (ParcelService.atItsDoor);
 *   - dropped at the shop or the hub counter it is collected at (ParcelService.arrive / shelve).
 * The kind is the one the driver holding it was coupled to at that moment. A driver coupled to nothing then, or a holder that is no
 * driver of ours (a carrier across a border), reads `unknown` — never a guess. A parcel that never left the shop it was taken in at, or
 * was carried across a hub to its own counter by hand, reads `none`: no vehicle carried its last leg. Never rewritten: the first stamp
 * stands, whatever happens to the parcel after (moved to another shop, its collection reopened).
 */
export const LAST_LEG_VEHICLES = [...VEHICLE_CLASSES, 'none', 'unknown'] as const;
export type LastLegVehicle = VehicleClass | 'none' | 'unknown';

/** What the stamp reads: the leg ending now (the open one), and the kind of vehicle a driver is coupled to now, if any. */
export function lastLegVehicleOf(ending: Pick<CustodyLeg, 'holderKind' | 'holderId'> | undefined, vehicleOfDriver: (driverDid: string) => string | undefined): LastLegVehicle {
  if (!ending) return 'none';
  // Carried across a hub to its own counter, or never out of the shop's hands: no vehicle.
  if (ending.holderKind === 'hub' || ending.holderKind === 'shop' || ending.holderKind === 'sender') return 'none';
  if (ending.holderKind !== 'driver') return 'unknown';
  let kind: string | undefined;
  try {
    kind = vehicleOfDriver(ending.holderId);
  } catch {
    kind = undefined;
  }
  return kind && (VEHICLE_CLASSES as readonly string[]).includes(kind) ? (kind as VehicleClass) : 'unknown';
}

/** Stamp it on the parcel, once: a parcel already stamped keeps its stamp. Returns what the parcel carries after. */
export function stampLastLeg(
  parcel: { lastLegVehicle?: LastLegVehicle; custody?: Array<Pick<CustodyLeg, 'holderKind' | 'holderId' | 'to'>> },
  vehicleOfDriver: (driverDid: string) => string | undefined,
): LastLegVehicle {
  if (parcel.lastLegVehicle) return parcel.lastLegVehicle;
  const ending = (parcel.custody ?? []).find((l) => !l.to);
  parcel.lastLegVehicle = lastLegVehicleOf(ending, vehicleOfDriver);
  return parcel.lastLegVehicle;
}
