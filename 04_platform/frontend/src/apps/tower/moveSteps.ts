import type { components } from '../../lib/sbg';
import type { MessageKey } from '../../shared/i18n';
import { moveStep, type MoveRow } from './accountMoves';
import type { StepState } from './GuidedSteps';

/**
 * 2027-01-02 — MOVING AN ACCOUNT TO ANOTHER NUMBER, STEP BY STEP (the owner: steps with a check in them, as a guard, wherever it applies): what
 * the steps work out, with no screen in it (screens/MoveSteps.tsx; the server: account-move.types.ts). What they ask, the old number, their
 * card, what only they know, and the decision.
 *
 * What was found walking it: the check was one box of text, where "ok" was enough. Nobody was asked to call the old number, where a holder who
 * asked for nothing still answers; and the second person approved on what the first had written, without a check of their own. What is found is
 * kept by the server as it is found, so a page opened again goes on where it was.
 */
export type MoveChecks = components['schemas']['MoveChecks'];
/** What we hold of the account, opened in the name of whoever looks (the owner, 2027-01-02: "so it just takes a second for staff to confirm"). */
export type MoveFile = components['schemas']['MoveFile'];
export type MoveCallSaid = components['schemas']['MoveCalledDto']['said'];
export type MoveCardSeen = components['schemas']['MoveCardDto']['seen'];
export type MoveQuestion = components['schemas']['MoveAnswerDto']['question'];
export type MoveDiffers = MoveChecks['differs'][number];
type SentCard = components['schemas']['MoveCardDto'];

export const MOVE_CALLS: readonly MoveCallSaid[] = ['noAnswer', 'notInUse', 'another', 'theirsYes', 'theirsNo'];
export const MOVE_CARDS: readonly MoveCardSeen[] = ['office', 'video', 'none'];
export type MovePart = 'asked' | 'old' | 'card' | 'knows' | 'decide';
export const MOVE_PARTS: readonly MovePart[] = ['asked', 'old', 'card', 'knows', 'decide'];
/** As the server asks (account-move.types.ts). */
export const WHY_LEAST = 15;
export const WHY_MOST = 500;

/* -------------------------------------------------------------------------------------- what is being looked at -- */

export interface MoveDraft {
  /** What came of the call, picked and not sent yet. */
  said?: MoveCallSaid;
  /** The old number was opened here, to call it. */
  dialled?: boolean;
  seen?: MoveCardSeen;
  sameName?: boolean;
  sameNumber?: boolean;
  /** The card as it was last sent: what is changed since goes again. */
  cardSent?: string;
  way?: 'on' | 'refuse';
  why: string;
  /** What they read when it is refused; empty until it was changed by hand. */
  reason?: string;
  looked?: string;
}
export const emptyMove = (): MoveDraft => ({ why: '' });

/** Kept while this page is open and nowhere else, for the one who looks. */
const kept = new Map<string, MoveDraft>();
export const readMove = (me: string, moveId: string): MoveDraft => kept.get(`${me}:${moveId}`) ?? emptyMove();
export function keepMove(me: string, moveId: string, d: MoveDraft | null): void {
  if (d) kept.set(`${me}:${moveId}`, d);
  else kept.delete(`${me}:${moveId}`);
}

/* ------------------------------------------------------------------------------------ opened from somewhere else -- */

let asked: string | null = null;
let hear: (() => void) | null = null;
export function openMoving(moveId: string): void {
  asked = moveId;
  hear?.();
}
/** Which one was asked for before the page was there, once. */
export function takeMovingAsk(): string | null {
  const was = asked;
  asked = null;
  return was;
}
export function onMovingAsk(fn: () => void): () => void {
  hear = fn;
  return () => {
    if (hear === fn) hear = null;
  };
}

/* ---------------------------------------------------------------------------------------------------- their card -- */

const cardKey = (d: MoveDraft): string => JSON.stringify(d.seen === 'none' ? [d.seen] : [d.seen, d.sameName, d.sameNumber]);
export const cardSeen = (d: MoveDraft, c: MoveChecks): MoveCardSeen | undefined => d.seen ?? c.card?.seen;
/** Something was said of the card here that the server has not heard yet. */
export const cardToSend = (d: MoveDraft): boolean => d.seen !== undefined && cardKey(d) !== d.cardSent;
export const cardSentNow = (d: MoveDraft): string => cardKey(d);
export const toCard = (d: MoveDraft, c: MoveChecks, by: string | undefined): SentCard => ({
  seen: d.seen!,
  ...(d.seen !== 'none' && c.names.length ? { sameName: d.sameName } : {}),
  ...(d.seen !== 'none' && c.numberHeld ? { sameNumber: d.sameNumber } : {}),
  ...(by ? { by } : {}),
});

/* ------------------------------------------------------------------------------------------- where it stands -- */

/**
 * ONE WAY LEFT: it names no account, its PIN was used since, its holder still has the old number, or too many answers were wrong. Nothing more
 * is asked then, and the request can only be refused.
 */
export type OnlyRefuse = 'noAccount' | 'pin' | 'hasOld' | 'wrong';
export function onlyRefuse(row: MoveRow): OnlyRefuse | null {
  if (!row.namesAccount) return 'noAccount';
  if (row.account?.pinUsedSince) return 'pin';
  if (row.checks?.called?.said === 'theirsYes') return 'hasOld';
  if (row.checks && row.checks.wrongLeft <= 0) return 'wrong';
  return null;
}

/** What is still wanted in one step, or nothing. */
export type MoveWant = 'call' | 'said' | 'seen' | 'name' | 'number' | 'ask';
export function wantsIn(part: MovePart, d: MoveDraft, c: MoveChecks): MoveWant | null {
  if (part === 'old') return !c.oldHeld || c.called || d.said ? null : d.dialled ? 'said' : 'call';
  if (part === 'card') {
    if (!cardSeen(d, c)) return 'seen';
    if (!cardToSend(d) || d.seen === 'none') return null;
    return c.names.length && d.sameName === undefined ? 'name' : c.numberHeld && d.sameNumber === undefined ? 'number' : null;
  }
  // One question at least where there is one to ask: how many more it takes is the server's to say, once the card was seen.
  if (part === 'knows') return !c.questions.length || c.answers.length ? null : 'ask';
  return null;
}
/** Through: nothing is wanted there, and nothing said there still has to be sent. */
const through = (part: MovePart, d: MoveDraft, c: MoveChecks): boolean => wantsIn(part, d, c) === null && !(part === 'old' && c.oldHeld && !c.called) && !(part === 'card' && cardToSend(d));
/** The first step that is not through, before the decision. */
export const openBefore = (d: MoveDraft, c: MoveChecks): MovePart | null => MOVE_PARTS.find((p) => p !== 'decide' && p !== 'asked' && !through(p, d, c)) ?? null;

/** Once it is over: whether anybody looked there at all. A request that ended at the call was never at the card. */
const lookedAt = (part: MovePart, c: MoveChecks | undefined): boolean => part === 'asked' || !c || Boolean(part === 'old' ? c.called : part === 'card' ? c.card : c.answers.length);

/** Where each step stands. One that waits for a second person was checked by the first: what is left is the decision. */
export function moveSteps(row: MoveRow, d: MoveDraft, at: MovePart, done: boolean): Array<{ key: MovePart; state: StepState; open: boolean }> {
  const waits = row.state === 'checked';
  const only = onlyRefuse(row);
  const ahead = row.checks ? openBefore(d, row.checks) : null;
  return MOVE_PARTS.map((key) => {
    if (key === 'decide') return { key, state: waits ? 'waits' : done ? 'done' : at === 'decide' ? 'now' : 'todo', open: !done };
    if (done) return { key, state: lookedAt(key, row.checks) ? 'done' : 'skip', open: false };
    const was = waits || (key === 'asked' ? at !== 'asked' : Boolean(row.checks && through(key, d, row.checks)));
    const reach = key === 'asked' || !ahead || MOVE_PARTS.indexOf(key) <= MOVE_PARTS.indexOf(ahead);
    // With one way left nothing else is opened, but what came of the call can be put right: it is what left one way.
    const shut = only !== null && key !== 'asked' && !(only === 'hasOld' && key === 'old');
    return { key, state: key === at ? 'now' : was ? 'done' : only ? 'skip' : 'todo', open: !waits && !shut && reach };
  });
}

/** Whether the reader is the second person: it was passed on, and not by them. */
export const isSecond = (row: MoveRow, me?: string): boolean => moveStep(row, me) === 'approve';

/** How often one thing was answered wrong, and whether it is right as it was last said; `since`: only what was asked from then on. */
export function answersTo(q: MoveQuestion, c: MoveChecks, since?: string): { right: boolean; wrong: number } {
  const to = c.answers.filter((a) => a.question === q && (!since || a.at >= since));
  return { right: to[to.length - 1]?.right ?? false, wrong: to.filter((a) => !a.right).length };
}

/** The chat with this number in WhatsApp, where a video call is one press away. Opened by hand only: WhatsApp gets the number with it. */
export const whatsAppOf = (phone: string): string => `https://wa.me/${phone.replace(/\D/g, '')}`;

/* -------------------------------------------------------------------------------------------------- the refusal -- */

/**
 * WHAT THEY READ WHEN IT IS REFUSED, as words to start from. The same sentence whether there is no account on the number, the card was another
 * one or the answers were wrong: whoever asked may not be its holder, and would learn from a difference. Only somebody who answered on the old
 * number themselves is told that it still works.
 */
export const refusalWords = (row: MoveRow): MessageKey => (row.checks?.called?.said === 'theirsYes' ? 'tower.mv.r.hasOld' : 'tower.mv.r.notSure');

/** A name the account is on, in the words that go to whoever asked: it would tell them whose account it is. */
export function holderIn(reason: string, names: readonly string[]): string | null {
  const said = ` ${reason.toLocaleLowerCase().replace(/[^\p{L}\p{M}\d]+/gu, ' ')} `;
  for (const name of names) {
    const parts = name.split(/\s+/).filter((p) => p.replace(/[^\p{L}]/gu, '').length >= 3);
    const hit = parts.find((p) => said.includes(` ${p.toLocaleLowerCase().replace(/[^\p{L}\p{M}\d]+/gu, ' ').trim()} `));
    if (hit) return hit;
  }
  return null;
}

export const DIFFERS_WORDS: Record<MoveDiffers, MessageKey> = { name: 'tower.mv.x.name', number: 'tower.jn.x.number', typed: 'tower.mv.x.typed', few: 'tower.mv.x.few' };
