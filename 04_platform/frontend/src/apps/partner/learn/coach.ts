import { readerLocale, type Translate } from '../../../shared/i18n';
import { mountCoach, type PracticeStep } from '../../../shared/learn/PracticeCoach';
import type { PracticeCall, PracticeRun } from '../../../shared/learn/practice-boot';
import { practiceCountry, practiceCurrency } from '../../../shared/learn/practice-examples';
import { COUNTER_COUNTRIES, DENIED, examplePrices, HANDED } from './world';

/**
 * 2026-12-29 — THE STEPS OF THE PARTNER APP'S TWO PRACTICE ROUNDS, said on the strip over the real screens (shared/learn/
 * PracticeCoach.tsx): the way a partner's own people go, from the invitation on. A step is done once the app itself did what it asks;
 * reading is done by the reader's own tap. Each sentence names the app's buttons through the app's own words, never by retyping them.
 *
 * The last step of both asks what the owner wants from it: what was hard to find or to understand.
 */
const ME = '/v1/sbg/partner/me';
const path = (c: PracticeCall) => decodeURIComponent(c.path);
const asked = (calls: readonly PracticeCall[], method: string, to: string): boolean => calls.some((c) => c.method === method && path(c) === to);
/** A figure to type, with the reader's own comma or point and nothing between the thousands. */
const typed = (n: number): string => n.toLocaleString(readerLocale(), { useGrouping: false, maximumFractionDigits: 2 });
/** Four figures in a row: a dot between them, as a comma would read as part of one. */
const row = (ns: readonly number[]): string => ns.map(typed).join(' · ');

const join = (company: 'partner.practice.world.carrier' | 'partner.practice.world.partner'): PracticeStep => ({
  id: 'join',
  say: (t: Translate) => t('partner.practice.join', { company: t(company), join: t('partner.app.choose.join') }),
  done: (calls) => asked(calls, 'POST', '/v1/sbg/partner/invitations/mem_practice/accept'),
});
const around: PracticeStep = { id: 'around', say: (t: Translate) => t('partner.practice.around') };

/** A carrier that sells its own trips: prices, the permission, where senders pay — then who to pay, and what went wrong. */
export function carrierSteps(currency: string): PracticeStep[] {
  const { near, far } = examplePrices(currency);
  return [
    join('partner.practice.world.carrier'),
    {
      id: 'prices',
      say: (t: Translate) => t('partner.practice.carrier.prices', { set: t('partner.sell.missing.setPrices'), near: row(near), far: row(far), save: t('partner.sell.prices.save') }),
      done: (calls) => asked(calls, 'PUT', `${ME}/prices`),
    },
    {
      id: 'ask',
      say: (t: Translate) => t('partner.practice.carrier.ask', { home: t('partner.sell.nav.home'), tick: t('partner.sell.takes.tick'), ask: t('partner.sell.takes.ask') }),
      done: (calls) => asked(calls, 'POST', `${ME}/permit/ask`),
    },
    { id: 'asked', say: (t: Translate) => t('partner.practice.carrier.asked', { permit: t('partner.sell.permit'), asked: t('partner.sell.state.asked') }) },
    {
      id: 'way',
      say: (t: Translate) => t('partner.practice.carrier.way', { prices: t('partner.sell.nav.prices'), title: t('partner.sell.payWay.title'), number: t('partner.practice.world.till'), save: t('partner.sell.payWay.save') }),
      // After the question only: it is what the example world lets the two weeks go by on.
      done: (calls) => {
        const from = calls.findIndex((c) => c.method === 'POST' && path(c) === `${ME}/permit/ask`);
        return from >= 0 && asked(calls.slice(from), 'PUT', `${ME}/pay-way`);
      },
    },
    {
      id: 'paid',
      say: (t: Translate) => t('partner.practice.carrier.paid', { pay: t('partner.sell.nav.pay'), iPaid: t('partner.sell.pay.iPaid') }),
      done: (calls) => calls.some((c) => c.method === 'POST' && path(c).startsWith(`${ME}/accounts/`) && path(c).endsWith('/paid')),
    },
    {
      id: 'again',
      say: (t: Translate) => t('partner.practice.carrier.again', { driver: t('partner.practice.world.driver'), again: t('partner.sell.pay.again') }),
      done: (calls) => asked(calls, 'POST', `${ME}/payments/${DENIED}/again`),
    },
    {
      id: 'handed',
      say: (t: Translate) => t('partner.practice.carrier.handed', { shop: t('partner.practice.world.shopTwo'), yes: t('partner.hand.yes'), no: t('partner.hand.no') }),
      done: (calls) => asked(calls, 'POST', `${ME}/payments/${HANDED}/answer`),
    },
    { id: 'money', say: (t: Translate) => t('partner.practice.carrier.money', { money: t('partner.app.nav.money') }) },
    around,
  ];
}

/** A partner that does the work for companies of ours: what it owes, per hand, its money, the account it keeps for it and the email of its country — and its counters' payments, where it has them. */
export function partnerSteps(country: string): PracticeStep[] {
  const counters: PracticeStep = {
    id: 'counters',
    say: (t: Translate) => t('partner.practice.partner.counters', { title: t('partner.app.mollie.title'), connect: t('partner.app.mollie.connect') }),
    done: (calls) => asked(calls, 'POST', `${ME}/mollie/connect`),
  };
  return [
    join('partner.practice.world.partner'),
    { id: 'owed', say: (t: Translate) => t('partner.practice.partner.owed', { owed: t('partner.app.nav.owed') }) },
    { id: 'hands', say: (t: Translate) => t('partner.practice.partner.hands', { hands: t('partner.app.nav.hands') }) },
    { id: 'money', say: (t: Translate) => t('partner.practice.partner.money', { money: t('partner.app.nav.money') }) },
    {
      id: 'bank',
      say: (t: Translate) => t('partner.practice.partner.bank', { bank: t('partner.app.nav.bank'), answer: t('partner.app.bank.answer'), save: t('partner.app.bank.save') }),
      done: (calls) => asked(calls, 'POST', `${ME}/bank/lines`),
    },
    // Read, and not waited for: whoever practises on a phone may have no such file at hand.
    { id: 'file', say: (t: Translate) => t('partner.practice.partner.file', { choose: t('partner.app.bank.file.choose') }) },
    {
      id: 'mail',
      say: (t: Translate) => t('partner.practice.partner.mail', { mail: t('partner.app.nav.mail'), send: t('partner.app.mail.send') }),
      done: (calls) => calls.some((c) => c.method === 'POST' && c.path.startsWith(`${ME}/messages/`)),
    },
    ...(COUNTER_COUNTRIES.includes(country) ? [counters] : []),
    around,
  ];
}

const STEPS: Record<string, (asked: URLSearchParams) => PracticeStep[]> = {
  carrier: (a) => carrierSteps(practiceCurrency(a)),
  partner: (a) => partnerSteps(practiceCountry(a)),
};

/** Put the strip for this round's lesson over the app. */
export function startCoach(run: PracticeRun): void {
  const steps = STEPS[run.lesson];
  if (steps) mountCoach(run, steps(run.asked));
}
