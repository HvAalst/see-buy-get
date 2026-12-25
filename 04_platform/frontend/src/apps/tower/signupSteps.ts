import type { MessageKey } from '../../shared/i18n';

/**
 * 2026-12-25 — WHERE SIGN-UPS STOP (backend join-steps.service.ts; the owner, on a page about sign-ups given up at the papers:
 * "How good are we at it?"). The front page counts each step of a sign-up — reached, and gone on from — per country and kind
 * of account; the console reads the counts. A count and nothing else: nobody is in it.
 */
export const SIGNUP_KINDS = ['pudo', 'driver', 'mdp', 'vendor', 'fleet'] as const;
export type SignupKind = (typeof SIGNUP_KINDS)[number];
export const SIGNUP_STEPS = ['phone', 'code', 'pin', 'about', 'where', 'papers', 'login', 'done'] as const;
export type SignupStep = (typeof SIGNUP_STEPS)[number];

export interface SignupStepRow {
  /** Absent for a step counted before the sign-up knew its country. */
  country?: string;
  role: SignupKind;
  step: SignupStep;
  reached: number;
  passed: number;
  stopped: number;
}

export const KIND_LABEL: Record<SignupKind, MessageKey> = {
  pudo: 'tower.signups.kind.pudo',
  driver: 'tower.signups.kind.driver',
  mdp: 'tower.signups.kind.mdp',
  vendor: 'tower.signups.kind.vendor',
  fleet: 'tower.signups.kind.fleet',
};

export const STEP_LABEL: Record<SignupStep, MessageKey> = {
  phone: 'tower.signups.step.phone',
  code: 'tower.signups.step.code',
  pin: 'tower.signups.step.pin',
  about: 'tower.signups.step.about',
  where: 'tower.signups.step.where',
  papers: 'tower.signups.step.papers',
  login: 'tower.signups.step.login',
  done: 'tower.signups.step.done',
};

/** The rows this console can name: a kind of account or a step a newer server added is left out, never shown as a code. */
export function knownRows(items: unknown): SignupStepRow[] {
  if (!Array.isArray(items)) return [];
  return (items as SignupStepRow[]).filter((r) => r && (SIGNUP_KINDS as readonly string[]).includes(r.role) && (SIGNUP_STEPS as readonly string[]).includes(r.step));
}

/** The step that stops most people — what the folded row says. Nothing while nobody stopped anywhere. */
export function mostStopped(rows: readonly SignupStepRow[]): SignupStepRow | null {
  let most: SignupStepRow | null = null;
  for (const row of rows) if (row.stopped > 0 && (!most || row.stopped > most.stopped)) most = row;
  return most;
}

/** Of those who reached the step, the share that stopped there: 0 to 1. Nothing where nobody reached it. */
export function stoppedShare(row: Pick<SignupStepRow, 'reached' | 'stopped'>): number | null {
  if (!(row.reached > 0)) return null;
  return Math.min(1, Math.max(0, row.stopped / row.reached));
}
