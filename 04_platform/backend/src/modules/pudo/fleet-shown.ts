import { unnamed } from './driver-shown';
import type { RosterView } from './fleet-roster.types';
import type { CarrierPaperRefusal, FleetCard, FleetManager, Vehicle } from './fleet.types';
import type { CarrierPaperKind } from './papers';

/**
 * 2026-12-07 — A FLEET'S RECORD AS ITS OFFICE READS IT (the owner: "Still many weaknesses, fix them as well"): without the names
 * of the SeeBuyGet staff who put its papers on record, sent them back, typed the dates of its transport licence and its cover, or
 * turned down a document it sent. What was decided, when and why is the office's to read; who of us did it is staff's alone, as on
 * a driver's record (driver-shown.ts). The owner, 2026-12-05: "The use of id in combination with names should be minimum".
 *
 * Only what staff alone write is taken out: who in the office sent a document stays. The record itself is never changed: a copy
 * is returned, and staff read the record whole.
 */
export function fleetShown(m: FleetManager): FleetManager {
  const papers = m.papers ? { ...unnamed(m.papers, 'recordedBy'), ...(m.papers.refused ? { refused: carrierRefusalsShown(m.papers.refused) } : {}) } : undefined;
  return {
    ...m,
    ...(m.kyc ? { kyc: unnamed(m.kyc, 'enteredBy') } : {}),
    ...(m.kycRejection ? { kycRejection: unnamed(m.kycRejection, 'by') } : {}),
    ...(papers ? { papers } : {}),
  };
}

/**
 * 2026-12-09 — A FLEET AS ANOTHER COMPANY READS IT: ITS PUBLIC CARD (the owner: "settle them the same way", F6 — need to know). Its
 * name (and the name it trades under), its country and the kinds of vehicle it runs, and its id to name it by. Built field by
 * field, never a copy with fields taken out: a field added to the record later is shown to nobody outside until somebody decides
 * it should be. What it keeps besides — its email, its pin, its papers, its status and its dates — is its own office's and staff's.
 */
export function fleetCard(m: Pick<FleetManager, 'did' | 'companyName' | 'tradingName' | 'jurisdiction'>, vehicleKinds: readonly string[]): FleetCard {
  return {
    did: m.did,
    companyName: m.companyName,
    ...(m.tradingName ? { tradingName: m.tradingName } : {}),
    ...(m.jurisdiction ? { country: m.jurisdiction } : {}),
    vehicleKinds: [...new Set(vehicleKinds)].sort(),
  };
}

/** The fields of a fleet's public card, and nothing else (F6). A test reads this list against every outside view. */
export const FLEET_CARD_FIELDS: ReadonlyArray<keyof FleetCard> = ['did', 'companyName', 'tradingName', 'country', 'vehicleKinds'];

/**
 * 2026-12-08 — A FLEET'S DAY ROSTER AS ITS OFFICE READS IT (the staff-names sweep): who said who drives that day stays only where
 * the office itself said it — marked 'office' when it was written. Said by SeeBuyGet staff, or unmarked, the name is left out and
 * the side is kept: the Fleet app says "SeeBuyGet staff" in its reader's language. A copy; staff read the roster whole.
 */
export function rosterShown(view: RosterView): RosterView {
  return view.setByRole === 'office' ? view : unnamed(view, 'setBy');
}

/** Who last said a fact of a vehicle, and when: its fleet, a driver, or staff. */
type VehicleSetBy = NonNullable<Vehicle['loadSpaceSetBy']>;

/**
 * 2026-12-08 — A VEHICLE AS ITS OWNER (its fleet's office, the courier who owns it, the driver on it) READS IT (the staff-names
 * sweep): who last said its load space, its loading equipment or what it may tow keeps their name only where its fleet or a
 * driver said it. Said by SeeBuyGet staff — or by a side that cannot be told — the name is left out and the side kept, so a
 * screen says "SeeBuyGet staff" in its reader's language. A copy; staff read the vehicle whole.
 */
export function vehicleShown<V extends Partial<Vehicle>>(v: V): V {
  const kept = (by: VehicleSetBy): VehicleSetBy => (by.role === 'fleet' || by.role === 'driver' ? by : unnamed(by, 'name'));
  return {
    ...v,
    ...(v.loadSpaceSetBy ? { loadSpaceSetBy: kept(v.loadSpaceSetBy) } : {}),
    ...(v.equipmentSetBy ? { equipmentSetBy: kept(v.equipmentSetBy) } : {}),
    ...(v.towLimits?.setBy ? { towLimits: { ...v.towLimits, setBy: kept(v.towLimits.setBy) } } : {}),
  };
}

/**
 * 2026-12-08 — A VEHICLE ON THE OPEN LIST, as anybody signed in reads one that is not theirs: what it takes and may tow, never who
 * said so, nor when — that is its owner's and staff's (the staff-names sweep). A copy.
 */
export function vehiclePublicShown<V extends Partial<Vehicle>>(v: V): V {
  const shown: V = { ...v };
  delete shown.loadSpaceSetBy;
  delete shown.equipmentSetBy;
  // 2026-12-09 — an out-of-service order and staff's words about it are its fleet's, its driver's and staff's (w2-fleet 1).
  delete shown.outOfService;
  if (v.towLimits) shown.towLimits = unnamed(v.towLimits, 'setBy');
  return shown;
}

/** Why each document the fleet sent was turned down, and when — never by whom. None turned down: an empty answer. */
export function carrierRefusalsShown(refused?: Partial<Record<CarrierPaperKind, CarrierPaperRefusal>>): Partial<Record<CarrierPaperKind, Omit<CarrierPaperRefusal, 'by'>>> {
  const shown: Partial<Record<CarrierPaperKind, Omit<CarrierPaperRefusal, 'by'>>> = {};
  for (const [kind, refusal] of Object.entries(refused ?? {}) as Array<[CarrierPaperKind, CarrierPaperRefusal | undefined]>) {
    if (refusal) shown[kind] = unnamed(refusal, 'by');
  }
  return shown;
}
