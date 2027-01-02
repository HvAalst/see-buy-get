import type { components } from '../../lib/sbg';
import type { MessageKey } from '../../shared/i18n';
import type { StepState } from './GuidedSteps';
import { WHY_LEAST } from './joinSteps';
import type { EntityRow } from './money';

/**
 * 2027-01-01 — A PAYMENT THAT CAME WITHOUT A NAME, STEP BY STEP (the owner: "recommend the next console steps to guard" … "Build them"): what
 * the steps work out, with no screen in it (screens/NameSteps.tsx; the server: hand-credit.types.ts). What came in, whose it is, how we know,
 * and the decision; and the same two people for a payment typed from a statement, or one M-Pesa did not confirm, above what a country sets.
 *
 * What was found walking it: one press on a name credited it. The number on its receipt stood on the screen, so nobody asked whoever called for
 * it; the request they had made stayed open and could be paid a second time; and money that was nobody's of ours had no way out.
 */
export type HandSheet = components['schemas']['HandSheet'];
export type HandRow = components['schemas']['HandRow'];
export type HandPayee = components['schemas']['HandPayee'];
export type HandList = components['schemas']['HandList'];
export type HandDone = components['schemas']['HandDone'];
export type UnnamedRow = components['schemas']['UnnamedRow'];
export type HandProof = HandRow['proof'];
/** 2027-01-02 — a number somebody typed in their own app, with nothing come for it yet. */
export type TypedRow = HandList['typed'][number];
export type NotFoundWhy = components['schemas']['NotFoundDto']['why'];
export type TwoBecause = HandRow['because'][number];
type Sent = components['schemas']['HandCreditDto'];

export type NameStep = 'came' | 'whose' | 'how' | 'decide';
/** One read on a statement, or held by M-Pesa, says whose it is already: what came in, and the second person. */
export const nameStepsOf = (s: Pick<HandSheet, 'kind'>): NameStep[] => (s.kind === 'unnamed' ? ['came', 'whose', 'how', 'decide'] : ['came', 'decide']);

/** So many letters before names are looked for, and the least signs of a receipt's number, as the server asks. */
export const FIND_LEAST = 2;
export const RECEIPT_LEAST = 4;

/* -------------------------------------------------------------------------------------- what is being looked at -- */

export interface NameDraft {
  q: string;
  to?: HandPayee;
  /** Nobody's of ours: it goes back to whoever paid. */
  nobody?: boolean;
  proof?: HandProof;
  receipt: string;
  /** What the server said of exactly the number typed. */
  receiptSame?: boolean;
  /** How we know, or why it is nobody's. */
  why: string;
  /** The number on the receipt of what was sent back. */
  sent: string;
}
export const emptyName = (): NameDraft => ({ q: '', receipt: '', why: '', sent: '' });

/** Kept while this page is open and nowhere else, for the one who looks. */
const kept = new Map<string, NameDraft>();
export const readName = (me: string, id: string): NameDraft => kept.get(`${me}:${id}`) ?? emptyName();
export function keepName(me: string, id: string, d: NameDraft | null): void {
  if (d) kept.set(`${me}:${id}`, d);
  else kept.delete(`${me}:${id}`);
}

/* ------------------------------------------------------------------------------------ opened from somewhere else -- */

let asked: string | null = null;
let hear: (() => void) | null = null;
export function openNaming(id: string): void {
  asked = id;
  hear?.();
}
/** Which payment was asked for before the page was there, once. */
export function takeNamingAsk(): string | null {
  const was = asked;
  asked = null;
  return was;
}
export function onNamingAsk(fn: () => void): () => void {
  hear = fn;
  return () => {
    if (hear === fn) hear = null;
  };
}

/* ------------------------------------------------------------------------------------------- what is the matter -- */

/** Another one chosen: what was known of the last says nothing of this one. One that typed its number in its own app says itself how we know. */
export const chosen = (d: NameDraft, to: HandPayee | null): NameDraft => ({ ...d, to: to ?? undefined, nobody: to === null, proof: to?.typedAt ? 'own' : undefined });
export const sameOne = (a: HandPayee | undefined, b: HandPayee): boolean => Boolean(a && a.kind === b.kind && a.id === b.id && a.fundingId === b.fundingId);

/** Whose picture it is, as its door names them (own-receipt.types.ts on the server: `whoOf`). */
export const whoOf = (p: Pick<HandPayee, 'kind' | 'id'>): string => `${p.kind}~${p.id}`;

/** The payment says it itself: nearly their reference, and the very sum they asked to pay. */
export const saysItself = (p: HandPayee | undefined): boolean => Boolean(p?.signsApart && p.sameSum);

/** What is still wanted in one step, or nothing. */
export type NameWant = 'to' | 'proof' | 'receipt' | 'why' | 'sent';
export function wantsIn(step: NameStep, d: NameDraft): NameWant | null {
  const words = d.why.trim().length >= WHY_LEAST;
  if (step === 'whose') return d.to || d.nobody ? null : 'to';
  if (step === 'how') {
    if (d.nobody) return d.sent.trim().length < RECEIPT_LEAST || !words ? 'sent' : null;
    if (!d.proof) return 'proof';
    if (d.proof === 'receipt') return d.receiptSame ? null : 'receipt';
    return d.proof === 'word' && !words ? 'why' : null;
  }
  return null;
}
/** The first step that is not through, before the decision. */
export const openBefore = (d: NameDraft, s: HandSheet): NameStep | null => nameStepsOf(s).find((k) => wantsIn(k, d) !== null) ?? null;

/** Why two of us, as the server finds it from the same answers. */
export function becauseOf(d: NameDraft, s: HandSheet): TwoBecause[] {
  if (d.nobody) return ['back'];
  return [...(d.proof === 'word' ? (['word'] as const) : []), ...(s.amount > (d.to?.twoAbove ?? 0) ? (['sum'] as const) : [])];
}

/** Where each step stands. One that waits for a second person was looked at by the first: what is left is the decision. */
export function nameSteps(s: HandSheet, d: NameDraft, at: NameStep, done: boolean): Array<{ key: NameStep; state: StepState; open: boolean }> {
  const over = done || Boolean(s.decided);
  return nameStepsOf(s).map((key) => {
    if (key === 'decide') return { key, state: over ? 'done' : s.ask ? 'waits' : at === 'decide' ? 'now' : 'todo', open: !done };
    const through = over || Boolean(s.ask) || (wantsIn(key, d) === null && (key !== 'came' || at !== 'came'));
    return { key, state: through ? 'done' : key === at ? 'now' : 'todo', open: !over && !s.ask };
  });
}

export const toCredit = (d: NameDraft, by: string | undefined): Sent => ({
  kind: d.to!.kind,
  payee: d.to!.id,
  ...(d.to!.fundingId ? { fundingId: d.to!.fundingId } : {}),
  proof: d.proof!,
  ...(d.proof === 'receipt' ? { receipt: d.receipt.trim() } : {}),
  ...(d.proof === 'word' ? { why: d.why.trim() } : {}),
  ...(by ? { by } : {}),
});

export const WHY_WORDS: Record<UnnamedRow['because'], MessageKey> = {
  nothing: 'tower.nm.why.nothing',
  noReference: 'tower.nm.why.noReference',
  unknownReference: 'tower.nm.why.unknownReference',
  otherMoney: 'tower.nm.why.otherMoney',
  paidAlready: 'tower.nm.why.paidAlready',
};
export const KIND_WORDS: Record<HandPayee['kind'], MessageKey> = { agent: 'tower.nm.kind.agent', vendor: 'tower.nm.kind.vendor', person: 'tower.nm.kind.person', counter: 'tower.nm.kind.counter' };
export const PROOF_WORDS: Record<HandProof, MessageKey> = { receipt: 'tower.nm.proof.receipt', near: 'tower.nm.proof.near', word: 'tower.nm.proof.word', own: 'tower.nm.proof.own' };
export const TWO_WORDS: Record<TwoBecause, MessageKey> = { word: 'tower.nm.two.word', sum: 'tower.nm.two.sum', back: 'tower.nm.two.back' };

/** Whether money in `currency` stands at this company: its own money, or money no company of ours holds, so that it is never out of sight. */
export const standsAt = (currency: string, at: Pick<EntityRow, 'currency'>, all: readonly Pick<EntityRow, 'currency' | 'kind'>[]): boolean =>
  at.currency === currency || !all.some((e) => e.kind !== 'group' && e.currency === currency);

/** Where somebody goes who leaves the steps of a payment at the page of another company: the company whose money it is. */
export const homeOf = (currency: string | undefined, at: Pick<EntityRow, 'currency'> | null, all: readonly EntityRow[]): string | undefined =>
  currency && at && !standsAt(currency, at, all) ? all.find((e) => e.kind !== 'group' && e.currency === currency)?.entityId : undefined;
