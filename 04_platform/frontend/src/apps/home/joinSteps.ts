import type { JoinStep } from './logic';

/**
 * 2026-12-25 — WHERE PEOPLE STOP WHEN THEY SIGN UP (the owner, on a page about sign-ups given up at the papers: "How good are we
 * at it?"). Each step of a sign-up is told to the server ONCE as it comes on screen — which kind of account, which step, which
 * country if one is chosen — and with it the step they went on from. The server adds one to a count and keeps nothing else
 * (backend join-steps.service.ts); the console shows which step loses most people.
 *
 * NOTHING IS KEPT ON THE PHONE FOR THIS, and nothing says who: what was counted already is remembered in memory, for as long as
 * the page is open. A sign-up put back after a reload, or gone on with later, says which step it had reached — from the copy the
 * sign-up keeps of itself anyway (joinMemory.ts) — so the same steps are not counted twice.
 */

/**
 * The order the steps come in where the caller does not say its own. 2026-12-30 — it does (`steps`, logic.ts stepsFor): a driver and a
 * seller in chats choose their PIN AFTER they said who they are, so in this one order their step before the PIN was never passed.
 */
const ORDER: readonly JoinStep[] = ['phone', 'code', 'pin', 'about', 'where', 'papers', 'login', 'done'];

/** What the server's door takes (backend JoinStepDto). */
export interface JoinStepBody {
  role: string;
  step: JoinStep;
  country?: string;
  after?: JoinStep;
  afterCountry?: string;
}

export interface StepCounter {
  /** This step is on screen now: what to tell the server, or nothing where it was counted already in this sign-up. */
  seen(input: { roleId: string; step: JoinStep; country?: string; steps?: readonly JoinStep[] }): JoinStepBody | null;
  /** A sign-up put back: every step up to the one it had reached was counted before the page went. */
  resumed(roleId: string, reached: JoinStep, steps?: readonly JoinStep[]): void;
  /** The sign-up was left: the next one is counted from its first step. */
  left(): void;
}

const code = (country: string | undefined): string => {
  const c = (country ?? '').trim().toUpperCase();
  return /^[A-Z]{2}$/.test(c) ? c : '';
};

export function stepCounter(): StepCounter {
  let role = '';
  // Each step counted in this sign-up, with the country it was counted under — unknown for one counted before the page went.
  let counted = new Map<JoinStep, string | undefined>();
  let last: JoinStep | null = null;
  return {
    seen(input) {
      if (input.roleId !== role) {
        role = input.roleId;
        counted = new Map();
        last = null;
      }
      const before = last;
      last = input.step;
      if (counted.has(input.step)) return null;
      const country = code(input.country);
      counted.set(input.step, country);
      // Gone on from the step before: only forwards, and each step once — a new step is reached once. It is passed under the
      // country it was REACHED under, whatever was chosen since, so reached and passed are counted in the same place.
      const order = input.steps ?? ORDER;
      const went = before && order.includes(before) && order.indexOf(before) < order.indexOf(input.step) ? before : null;
      const wentIn = went ? (counted.get(went) ?? country) : '';
      return {
        role,
        step: input.step,
        ...(country ? { country } : {}),
        ...(went ? { after: went, ...(wentIn ? { afterCountry: wentIn } : {}) } : {}),
      };
    },
    resumed(roleId, reached, steps = ORDER) {
      role = roleId;
      const upTo = steps.indexOf(reached);
      counted = new Map(steps.filter((_, i) => i <= upTo).map((step) => [step, undefined]));
      last = null;
    },
    left() {
      role = '';
      counted = new Map();
      last = null;
    },
  };
}
