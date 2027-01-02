import type { components } from '../../lib/sbg';
import type { MessageKey } from '../../shared/i18n';
import type { StepState } from './GuidedSteps';
import { signsOf } from './joinSteps';

/**
 * 2027-01-02 — WHAT BECAME OF A PAYMENT, STEP BY STEP (the owner: "Build the last 2 you recommend"): what the steps work out, with no screen in it
 * (screens/PayoutSteps.tsx; the server: payout-answer.types.ts). Which payment, what the statement says, and the decision, by one of us or by two.
 *
 * What was found walking it: the row named whoever was paid by a long id; one press said that it was paid, that it did not go or that it came
 * back, without a question where that was read; and one that did not go is paid again the next morning.
 */
export type PayoutSheet = components['schemas']['PayoutSheet'];
export type PayoutWaitRow = components['schemas']['PayoutWaitRow'];
export type PayoutSaid = components['schemas']['PayoutSaid'];
export type PayoutAnswerRow = components['schemas']['PayoutAnswerRow'];
export type PayoutBecame = PayoutAnswerRow['became'];
export type PayoutWhy = NonNullable<PayoutAnswerRow['why']>;
export type PayoutNot = NonNullable<PayoutAnswerRow['not']>;
type Sent = components['schemas']['PayoutAnswerDto'];

export type PayoutStep = 'which' | 'look' | 'decide';
export const PAYOUT_STEPS: readonly PayoutStep[] = ['which', 'look', 'decide'];
/** As the server asks: the least signs of its number, and how many of its last ones the second person types. */
export const REF_LEAST = 6;
export const ENDS = 4;

export interface PayoutDraft {
  became?: PayoutBecame;
  ref: string;
  sum: string;
  why?: PayoutWhy;
  nothingLeft?: boolean;
}
const kept = new Map<string, PayoutDraft>();
/** Kept while this page is open and nowhere else, for the one who looks. One that was paid can only have come back. */
export const readPayout = (me: string, s: Pick<PayoutSheet, 'payoutId' | 'status'>): PayoutDraft => {
  const d = kept.get(`${me}:${s.payoutId}`) ?? { ref: '', sum: '' };
  if (s.status === 'settled') return d.became === 'back' ? d : { ref: '', sum: '', became: 'back' };
  return d.became === 'back' ? { ref: '', sum: '' } : d;
};
export function keepPayout(me: string, id: string, d: PayoutDraft | null): void {
  if (d) kept.set(`${me}:${id}`, d);
  else kept.delete(`${me}:${id}`);
}

/** A sum as people type it: a comma or a point before the cents, a space, a point or a comma between the thousands. */
export function sumOf(typed: string): number | undefined {
  const v = typed.trim().replace(/[\s'’]/g, '');
  const plain = /,\d{1,2}$/.test(v) ? v.replace(/\./g, '').replace(',', '.') : v.replace(/,/g, '');
  return /^\d+(\.\d+)?$/.test(plain) ? Number(plain) : undefined;
}
/** The same amount or another; nothing while nothing that is a sum was typed. */
export const sameSum = (typed: string, amount: number): boolean | undefined => {
  const n = sumOf(typed);
  return n === undefined ? undefined : Math.abs(n - amount) < 0.005;
};

export const WHYS: Readonly<Record<PayoutBecame, readonly PayoutWhy[]>> = { paid: [], failed: ['nothing', 'number', 'closed', 'refused'], back: ['number', 'closed', 'refused', 'recalled'] };
export const notsOf = (became: PayoutBecame): readonly Exclude<PayoutNot, 'mine'>[] => (became === 'failed' ? ['there'] : ['notThere', 'otherSum', 'otherPayee']);

/** What is still wanted in one step, or nothing. */
export type PayoutWant = 'became' | 'wait' | 'looked' | 'ref' | 'sum' | 'why';
export function wantsIn(step: PayoutStep, d: PayoutDraft, s: Pick<PayoutSheet, 'amount' | 'waitsUntil'>): PayoutWant | null {
  if (step === 'which') return !d.became ? 'became' : d.became === 'failed' && s.waitsUntil ? 'wait' : null;
  if (step === 'look') {
    if (d.became === 'failed') return !d.nothingLeft ? 'looked' : d.why ? null : 'why';
    if (signsOf(d.ref).length < REF_LEAST) return 'ref';
    if (!sameSum(d.sum, s.amount)) return 'sum';
    return d.became === 'back' && !d.why ? 'why' : null;
  }
  return null;
}
/** The first step that is not through, before the decision. */
export const openBefore = (d: PayoutDraft, s: PayoutSheet): PayoutStep | null => PAYOUT_STEPS.find((k) => wantsIn(k, d, s) !== null) ?? null;

/** Why two of us, as the server finds it from the same answers. */
export const becauseOf = (d: PayoutDraft, s: Pick<PayoutSheet, 'amount' | 'twoAbove'>): PayoutAnswerRow['because'] => (d.became !== 'paid' ? ['again'] : s.amount > s.twoAbove ? ['sum'] : []);

/** It can still be answered: it is on its way, or it was paid and may have come back. */
export const canBeSaid = (s: Pick<PayoutSheet, 'status'>): boolean => s.status === 'submitted' || s.status === 'settled';

/** Where each step stands. One that waits for a second person was looked at by the first: what is left is the decision. */
export function payoutSteps(s: PayoutSheet, d: PayoutDraft, at: PayoutStep, done: boolean): Array<{ key: PayoutStep; state: StepState; open: boolean }> {
  const over = done || !canBeSaid(s);
  return PAYOUT_STEPS.map((key) => {
    if (key === 'decide') return { key, state: over ? 'done' : s.ask ? 'waits' : at === 'decide' ? 'now' : 'todo', open: !done };
    const through = over || Boolean(s.ask) || (wantsIn(key, d, s) === null && (key !== 'which' || at !== 'which'));
    return { key, state: through ? 'done' : key === at ? 'now' : 'todo', open: !over && !s.ask };
  });
}

export const toSay = (d: PayoutDraft, by: string | undefined): Sent => ({
  became: d.became!,
  ...(d.became === 'failed' ? { nothingLeft: true } : { ref: d.ref.trim(), amount: sumOf(d.sum)! }),
  ...(d.became === 'paid' ? {} : { why: d.why! }),
  ...(by ? { by } : {}),
});

/** They are asked in their own app to look at their number: where M-Pesa pays it, and it is theirs to set. */
export const asksPayee = (s: Pick<PayoutSheet, 'way' | 'kind'>, why: PayoutWhy | undefined): boolean => s.way === 'mpesa' && !['person', 'partner', 'gone'].includes(s.kind) && (why === 'number' || why === 'closed');

export const KIND_WORDS: Record<PayoutSheet['kind'], MessageKey> = {
  shop: 'tower.recordMissing.kind.shop',
  hub: 'tower.recordMissing.kind.hub',
  driver: 'tower.recordMissing.kind.driver',
  fleet: 'tower.recordMissing.kind.fleet',
  person: 'tower.nm.kind.person',
  partner: 'tower.money.details.kindPartner',
  gone: 'tower.po.kind.gone',
};
export const WHY_WORDS: Record<PayoutWhy, MessageKey> = { number: 'tower.po.why.number', closed: 'tower.po.why.closed', refused: 'tower.po.why.refused', nothing: 'tower.po.why.nothing', recalled: 'tower.po.why.recalled' };
export const NOT_WORDS: Record<PayoutNot, MessageKey> = { notThere: 'tower.po.not.notThere', otherSum: 'tower.po.not.otherSum', otherPayee: 'tower.po.not.otherPayee', there: 'tower.po.not.there', mine: 'tower.po.not.mine' };
export const TWO_WORDS: Record<PayoutAnswerRow['because'][number], MessageKey> = { again: 'tower.po.two.again', sum: 'tower.nm.two.sum' };

/* ------------------------------------------------------------------------------------ opened from somewhere else -- */

let asked: string | null = null;
let hear: (() => void) | null = null;
export function openPayout(id: string): void {
  asked = id;
  hear?.();
}
/** Which payment was asked for before the page was there, once. */
export function takePayoutAsk(): string | null {
  const was = asked;
  asked = null;
  return was;
}
export function onPayoutAsk(fn: () => void): () => void {
  hear = fn;
  return () => {
    if (hear === fn) hear = null;
  };
}
