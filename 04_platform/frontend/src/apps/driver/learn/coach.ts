import type { Translate } from '../../../shared/i18n';
import { mountCoach, type PracticeStep } from '../../../shared/learn/PracticeCoach';
import type { PracticeCall, PracticeRun } from '../../../shared/learn/practice-boot';
import { PRACTICE_DRIVER } from './boot';
import { LOAD, LOAD_CODE, PLATE } from './world';

/**
 * 2026-12-30 — THE STEPS OF A FIRST DAY, said on the strip over the real screens (shared/learn/PracticeCoach.tsx) and read out by its
 * speaker: start the shift, collect the load the office gave, hand it over, end the shift. Every step is done by doing it: there is
 * nothing to tick on the strip. Short sentences, and the words of the app's own buttons in them.
 */
const did = (calls: readonly PracticeCall[], path: string): boolean => calls.some((c) => c.method === 'POST' && !c.refused && decodeURIComponent(c.path) === path);
const freight = (what: 'pickup' | 'deliver') => `/v1/sbg/dispatch/freight/${LOAD}/${what}`;
const mine = (what: string) => `/v1/sbg/fleet/drivers/${PRACTICE_DRIVER}/${what}`;

export function firstDaySteps(): PracticeStep[] {
  return [
    { id: 'start', say: (t: Translate) => t('driver.practice.start', { start: t('driver.home.startShift'), plate: PLATE, next: t('common.next') }), done: (calls) => did(calls, mine('start-session')) },
    { id: 'pickup', say: (t: Translate) => t('driver.practice.pickup', { tab: t('driver.nav.loads'), code: LOAD_CODE, pickup: t('driver.loads.pickup'), confirm: t('driver.loads.confirmPickup') }), done: (calls) => did(calls, freight('pickup')) },
    { id: 'deliver', say: (t: Translate) => t('driver.practice.deliver', { code: LOAD_CODE, deliver: t('driver.loads.deliver'), confirm: t('driver.loads.confirmDelivery') }), done: (calls) => did(calls, freight('deliver')) },
    { id: 'end', say: (t: Translate) => t('driver.practice.end', { on: t('driver.onShift') }), done: (calls) => did(calls, mine('end-session')) },
  ];
}

const STEPS: Record<string, () => PracticeStep[]> = { 'first-day': firstDaySteps };

/** Put the strip for this round over the app. */
export function startCoach(run: PracticeRun): void {
  const steps = STEPS[run.lesson];
  if (steps) mountCoach(run, steps());
}
