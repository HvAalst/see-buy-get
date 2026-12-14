import type { IntrospectionResult } from './auth.types';
import type { StaffArea } from './staff-areas.table';

/**
 * 2026-12-14 — A ROLE'S SCREENS OPEN ONCE ITS LESSON IS PASSED (the owner, of training: "Yes as recommended": vetting and money
 * pass their role's lesson before its screens open; nobody is locked out without a way back).
 *
 * The one global guard (auth.guard.ts) asks this after a member of staff's role let them through a door. What is owed is
 * the training's to say (training.service.ts registers the answer at start-up), so this file knows no lesson and no lesson
 * learns about the guard. With nothing registered — a spec, a server without training — every door is as it was.
 */
export interface GateHeld {
  /** The lesson to pass first. */
  moduleId: string;
  /** Its title, as the refusal says it. */
  title: string;
  minutes: number;
}

export type StaffGate = (auth: IntrospectionResult, area: StaffArea, now: number) => GateHeld | null;

/** The areas whose doors wait for their role's lesson. Support and administration are given days instead, and reminded. */
export const GATED_AREAS: readonly StaffArea[] = ['vetting', 'money'];

let gate: StaffGate | null = null;

/** Set by whoever keeps the lessons; null takes the gate away. */
export function useStaffGate(next: StaffGate | null): void {
  gate = next;
}

/** The lesson owed before this door opens, or null: the door is open. */
export function staffGateHolds(auth: IntrospectionResult, area: StaffArea | undefined, now: number = Date.now()): GateHeld | null {
  if (!gate || !area || !GATED_AREAS.includes(area)) return null;
  return gate(auth, area, now);
}
