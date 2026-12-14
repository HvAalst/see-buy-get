import type { Translate } from '../../../shared/i18n';
import { mountCoach, type PracticeStep } from '../../../shared/learn/PracticeCoach';
import type { PracticeCall, PracticeRun } from '../../../shared/learn/practice-boot';
import { BOOKED_ELSEWHERE, BOOKED_HERE } from './world';

/**
 * 2026-12-14 — THE STEPS OF THE SHOP APP'S PRACTICE ROUNDS, said on the strip over the real screens (shared/learn/
 * PracticeCoach.tsx). A step is done once the app itself did what it asks: it shows the screen named, or it asked the example
 * server what the step is about. Reading is done by the reader's own tap.
 */

const asked = (calls: readonly PracticeCall[], method: string, path: string): boolean => calls.some((c) => c.method === method && decodeURIComponent(c.path).toUpperCase() === path.toUpperCase());

/** "Taking in a booked parcel": the take-in from the number to the label, then a parcel that was booked at another shop. */
export function takeInSteps(): PracticeStep[] {
  return [
    // The box a parcel's number goes in is on the take-in screen, and nowhere else.
    { id: 'open', say: (t: Translate) => t('agent.learn.takeIn.open', { tab: t('agent.nav.accept') }), done: () => Boolean(globalThis.document?.getElementById('sticker')) },
    { id: 'number', say: (t: Translate) => t('agent.learn.takeIn.number', { number: BOOKED_HERE }), done: (calls) => asked(calls, 'GET', `/v1/sbg/parcels/${BOOKED_HERE}/intake-preview`) },
    { id: 'read', say: (t: Translate) => t('agent.learn.takeIn.read') },
    { id: 'photo', say: (t: Translate) => t('agent.learn.takeIn.photo'), done: (calls) => asked(calls, 'POST', '/v1/sbg/media') },
    { id: 'collect', say: (t: Translate) => t('agent.learn.takeIn.collect'), done: (calls) => asked(calls, 'POST', `/v1/sbg/parcels/${BOOKED_HERE}/intake`) },
    { id: 'label', say: (t: Translate) => t('agent.learn.takeIn.label') },
    { id: 'other', say: (t: Translate) => t('agent.learn.takeIn.other', { number: BOOKED_ELSEWHERE }), done: (calls) => asked(calls, 'GET', `/v1/sbg/parcels/${BOOKED_ELSEWHERE}/intake-preview`) },
    { id: 'otherRead', say: (t: Translate) => t('agent.learn.takeIn.otherRead') },
  ];
}

const STEPS: Record<string, () => PracticeStep[]> = { 'take-in': takeInSteps };

/** Put the strip for this round's lesson over the app. */
export function startCoach(run: PracticeRun): void {
  const steps = STEPS[run.lesson];
  if (steps) mountCoach(run, steps());
}
