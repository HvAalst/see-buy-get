import { unnamed } from './driver-shown';
import type { CarrierPaperRefusal, FleetManager } from './fleet.types';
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

/** Why each document the fleet sent was turned down, and when — never by whom. None turned down: an empty answer. */
export function carrierRefusalsShown(refused?: Partial<Record<CarrierPaperKind, CarrierPaperRefusal>>): Partial<Record<CarrierPaperKind, Omit<CarrierPaperRefusal, 'by'>>> {
  const shown: Partial<Record<CarrierPaperKind, Omit<CarrierPaperRefusal, 'by'>>> = {};
  for (const [kind, refusal] of Object.entries(refused ?? {}) as Array<[CarrierPaperKind, CarrierPaperRefusal | undefined]>) {
    if (refusal) shown[kind] = unnamed(refusal, 'by');
  }
  return shown;
}
