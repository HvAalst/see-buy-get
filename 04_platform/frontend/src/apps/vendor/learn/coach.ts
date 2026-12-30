import type { Translate } from '../../../shared/i18n';
import { mountCoach, type PracticeStep } from '../../../shared/learn/PracticeCoach';
import type { PracticeCall, PracticeRun } from '../../../shared/learn/practice-boot';
import { EXAMPLE_NUMBER, PAID_ORDER, UNWANTED_ORDER } from './world';

/**
 * 2026-12-30 — THE STEPS OF "YOUR FIRST SALE", said on the strip over the real screens (shared/learn/PracticeCoach.tsx): the way a new
 * seller goes, in the order they meet it. A step is done once the app itself did what it asks; reading is done by the reader's own tap.
 * Each sentence names the app's buttons through the app's own words, never by retyping them.
 */
const ME = '/v1/sbg/seller/me';
/** Asked, and done: what the round refused does not pass a step. */
const did = (calls: readonly PracticeCall[], method: string, path: string): boolean => calls.some((c) => !c.refused && c.method === method && decodeURIComponent(c.path) === path);

export function firstSaleSteps(): PracticeStep[] {
  return [
    {
      id: 'pay',
      say: (t: Translate) => t('seller.practice.pay', { row: t('seller.pay.title'), number: EXAMPLE_NUMBER, save: t('seller.pay.save') }),
      done: (calls) => did(calls, 'PUT', `${ME}/pay-way`),
    },
    {
      id: 'id',
      say: (t: Translate) => t('seller.practice.id', { title: t('seller.id.title'), send: t('seller.id.send') }),
      done: (calls) => did(calls, 'POST', `${ME}/id-photo`),
    },
    {
      id: 'link',
      say: (t: Translate) => t('seller.practice.link', { tab: t('seller.nav.sell'), make: t('seller.way.make') }),
      done: (calls) => did(calls, 'POST', `${ME}/links`),
    },
    {
      id: 'share',
      say: (t: Translate) => t('seller.practice.share', { copy: t('seller.link.copy'), orders: t('seller.made.orders') }),
      // The orders read after the link was made: what the days that went by brought.
      done: (calls) => {
        const from = calls.findIndex((c) => c.method === 'POST' && c.path === `${ME}/links`);
        return from >= 0 && did(calls.slice(from), 'GET', `${ME}/sales`);
      },
    },
    { id: 'handIn', say: (t: Translate) => t('seller.practice.handIn', { buyer: t('seller.practice.world.buyerA') }) },
    { id: 'tell', say: (t: Translate) => t('seller.practice.tell', { buyer: t('seller.practice.world.buyerC') }) },
    {
      id: 'money',
      say: (t: Translate) => t('seller.practice.money', { buyer: t('seller.practice.world.buyerB'), here: t('seller.money.here') }),
      done: (calls) => calls.some((c) => !c.refused && c.path === `${ME}/orders/${PAID_ORDER}/money` && (c.body as { here?: boolean } | undefined)?.here === true),
    },
    {
      id: 'back',
      say: (t: Translate) => t('seller.practice.back', { buyer: t('seller.practice.world.buyerD') }),
      done: (calls) => did(calls, 'POST', `${ME}/orders/${UNWANTED_ORDER}/back`),
    },
    { id: 'around', say: (t: Translate) => t('seller.practice.around') },
  ];
}

const STEPS: Record<string, () => PracticeStep[]> = { 'first-sale': firstSaleSteps };

/** Put the strip for this round's lesson over the app. */
export function startCoach(run: PracticeRun): void {
  const steps = STEPS[run.lesson];
  if (steps) mountCoach(run, steps());
}
