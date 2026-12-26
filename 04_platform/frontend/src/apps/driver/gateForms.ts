import { formsHere, type FormStore } from '../../shared/keptForm';
import type { SealsAtDelivery } from '../../shared/seals';
import { noneFound, type FoundForm } from './found';
import type { InspectionLook } from './inspection';
import { NOT_COUNTED, type PackageCount } from './screens/CountPackages';
import type { SealRead } from './seals';

/*
 * 2026-12-26 — THE STEPS AT THE GATE AND AT THE DOOR, KEPT WHILE THEY ARE DONE (shared/keptForm.ts): on this phone, per load, for two hours. A
 * check of a load is of that load at that moment, so what is older than that is done again.
 */
export interface GateForm {
  checked: string[];
  photoId: string;
  reservations: string;
  receiver: string;
  podId: string;
  remarks: string;
  foundOpen: boolean;
  found: FoundForm;
  sealReads: Record<string, SealRead>;
  sealsAtDoor: SealsAtDelivery | null;
  looks: Record<string, InspectionLook>;
  counted: string;
  packageCount: PackageCount;
  scanned: number[];
  byHand: boolean;
  receipt: string;
}

export const NO_GATE: GateForm = {
  checked: [],
  photoId: '',
  reservations: '',
  receiver: '',
  podId: '',
  remarks: '',
  foundOpen: false,
  found: noneFound(),
  sealReads: {},
  sealsAtDoor: null,
  looks: {},
  counted: '',
  packageCount: NOT_COUNTED,
  scanned: [],
  byHand: false,
  receipt: '',
};

const GATE_KEPT_MS = 2 * 60 * 60 * 1000;

export const gateForms = (did: string | undefined): FormStore | null => formsHere('driver', did, GATE_KEPT_MS);
export const gateKind = (at: 'pickup' | 'deliver', ref: string): string => `${at}:${ref}`;
/** It went through: nothing of that check is kept. */
export const gateDone = (did: string, at: 'pickup' | 'deliver', ref: string): void => gateForms(did)?.drop(gateKind(at, ref));
