import type { components } from '../../lib/sbg';
import type { MessageKey } from '../../shared/i18n';
import type { StepState } from './GuidedSteps';

/**
 * 2027-01-01 — LETTING A SHOP, A HUB OR A DRIVER IN, STEP BY STEP (the owner: "recommend the next console steps to guard" … "Build them and
 * push"): what the steps work out, with no screen in it (screens/JoinSteps.tsx; the server: join-desk.types.ts). The card, the licence, the
 * place or the record, and the decision.
 *
 * What was found walking it: one press let somebody in, and nothing asked whether the card was theirs. The name they signed up with never stood
 * beside the card, so nobody could compare the two; a driver's licence counted until the day the driver had typed, whatever the photo said; and
 * the photos are deleted with the decision, so what was not looked at then is never looked at.
 */
export type JoinSheet = components['schemas']['JoinSheet'];
export type JoinRow = components['schemas']['JoinRow'];
export type JoinDone = components['schemas']['JoinDone'];
export type JoinDiffers = JoinRow['differs'][number];
type Sent = components['schemas']['JoinLetInDto'];
export type IdValid = NonNullable<Sent['idValid']>;

export type JoinStep = 'card' | 'licence' | 'place' | 'record' | 'decide';
/** The steps of one of them: a driver has no place to show, and a record is asked only where the law of their country asks it. */
export const joinStepsOf = (s: Pick<JoinSheet, 'kind' | 'recordToCheck'>): JoinStep[] => ['card', 'licence', ...(s.kind !== 'driver' ? (['place'] as const) : s.recordToCheck ? (['record'] as const) : []), 'decide'];

export const ID_VALID: readonly IdValid[] = ['yes', 'over', 'noDate'];
/** As the server asks (join-desk.types.ts): so many last signs of the number, and the least words for why. */
export const NUMBER_SIGNS = 4;
export const WHY_LEAST = 15;
export const WHY_MOST = 500;
/** A licence that runs longer than this is a year typed wrong, most of the time. */
const FAR_YEARS = 16;

/* -------------------------------------------------------------------------------------- what is being looked at -- */

export interface JoinDraft {
  sameName?: boolean;
  /** The last signs of the number on the card, as typed, and what the server said of exactly these. */
  numberEnd: string;
  numberSame?: boolean;
  idValid?: IdValid;
  licenceSame?: boolean;
  licenceUntil: string;
  placeSame?: boolean;
  recordClear: boolean;
  /** A photo nobody can read: another is asked for, and nothing more is looked at. */
  unreadable?: 'card' | 'licence';
  way?: 'back' | 'second';
  why: string;
  /** What they read when the papers go back; empty until it was changed by hand. */
  reason?: string;
  looked?: string;
}
export const emptyJoin = (): JoinDraft => ({ numberEnd: '', licenceUntil: '', recordClear: false, why: '' });

/** Kept while this page is open and nowhere else, for the one who looks. */
const kept = new Map<string, JoinDraft>();
export const readJoin = (me: string, who: string): JoinDraft => kept.get(`${me}:${who}`) ?? emptyJoin();
export function keepJoin(me: string, who: string, d: JoinDraft | null): void {
  if (d) kept.set(`${me}:${who}`, d);
  else kept.delete(`${me}:${who}`);
}

/* ------------------------------------------------------------------------------------ opened from somewhere else -- */

let asked: string | null = null;
let hear: (() => void) | null = null;
export function openJoining(who: string): void {
  asked = who;
  hear?.();
}
/** Who was asked for before the page was there, once. */
export function takeJoiningAsk(): string | null {
  const was = asked;
  asked = null;
  return was;
}
export function onJoiningAsk(fn: () => void): () => void {
  hear = fn;
  return () => {
    if (hear === fn) hear = null;
  };
}

/* ------------------------------------------------------------------------------------------- what is the matter -- */

/** The signs of a number that count, as the server counts them. */
export const signsOf = (s: string): string => s.toUpperCase().replace(/[^0-9A-Z]/g, '');

const isDay = (day: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(day) && new Date(`${day}T00:00:00Z`).toISOString().startsWith(day);
const today = (now: number): string => new Date(now).toISOString().slice(0, 10);
/** The licence ran out: nobody comes in with it, by one of us or by two. */
export const licenceOver = (d: JoinDraft, now = Date.now()): boolean => isDay(d.licenceUntil) && d.licenceUntil < today(now);
/** So many years ahead that the year was most likely typed wrong. */
export const licenceFar = (d: JoinDraft, now = Date.now()): boolean => isDay(d.licenceUntil) && Number(d.licenceUntil.slice(0, 4)) - new Date(now).getUTCFullYear() > FAR_YEARS;

/** What is not as they told us, as the server finds it from the same answers. */
export function differsIn(d: JoinDraft, s: JoinSheet): JoinDiffers[] {
  const out: JoinDiffers[] = [];
  if (d.sameName === false) out.push('name');
  if (s.numberHeld && d.numberSame === false) out.push('number');
  if (d.idValid === 'over') out.push('over');
  if (d.licenceSame === false) out.push('licence');
  if (s.kind !== 'driver' && d.placeSame === false) out.push('place');
  return out;
}

/** What is still wanted in one step, or nothing. */
export type JoinWant = 'photo' | 'name' | 'number' | 'valid' | 'licence' | 'until' | 'place' | 'pin' | 'record';
export function wantsIn(step: JoinStep, d: JoinDraft, s: JoinSheet): JoinWant | null {
  // No photo, nothing to hold against what they told us: whatever was answered, the way is back to them.
  if ((step === 'card' && !s.idPhoto) || (step === 'licence' && !s.licencePhoto)) return 'photo';
  if (step === 'card') return d.sameName === undefined ? 'name' : s.numberHeld && d.numberSame === undefined ? 'number' : d.idValid === undefined ? 'valid' : null;
  if (step === 'licence') return d.licenceSame === undefined ? 'licence' : s.kind !== 'hub' && !isDay(d.licenceUntil) ? 'until' : null;
  if (step === 'place') return s.place?.by === 'address' ? 'pin' : d.placeSame === undefined ? 'place' : null;
  if (step === 'record') return d.recordClear ? null : 'record';
  return null;
}
/** The first step that is not through, before the decision. */
export const openBefore = (d: JoinDraft, s: JoinSheet): JoinStep | null => joinStepsOf(s).find((k) => k !== 'decide' && wantsIn(k, d, s) !== null) ?? null;

/** Why the papers would go back, as sentences to start from: a photo nobody can read, a licence that ran out, or what is not the same. */
export type BackWhy = 'unreadableCard' | 'unreadableLicence' | 'licenceOver' | JoinDiffers;
export function backWhys(d: JoinDraft, s: JoinSheet, now = Date.now()): BackWhy[] {
  if (d.unreadable) return [d.unreadable === 'card' ? 'unreadableCard' : 'unreadableLicence'];
  return [...differsIn(d, s), ...(licenceOver(d, now) ? (['licenceOver'] as const) : [])];
}

/** Where each step stands. One that waits for a second person was looked at by the first: what is left is the decision. */
export function joinSteps(s: JoinSheet, d: JoinDraft, at: JoinStep, done: boolean): Array<{ key: JoinStep; state: StepState; open: boolean }> {
  const waits = Boolean(s.waits);
  return joinStepsOf(s).map((key) => {
    if (key === 'decide') return { key, state: done ? 'done' : waits ? 'waits' : at === 'decide' ? 'now' : 'todo', open: !done };
    const through = done || waits || wantsIn(key, d, s) === null;
    return { key, state: through ? 'done' : key === at ? 'now' : 'todo', open: !done && !waits };
  });
}

export const toLetIn = (d: JoinDraft, s: JoinSheet, by: string | undefined): Sent => ({
  sameName: d.sameName,
  ...(s.numberHeld ? { numberEnd: d.numberEnd } : {}),
  idValid: d.idValid,
  licenceSame: d.licenceSame,
  ...(s.kind !== 'hub' ? { licenceUntil: d.licenceUntil } : {}),
  ...(s.kind !== 'driver' ? { placeSame: d.placeSame } : {}),
  ...(s.recordToCheck ? { recordClear: d.recordClear } : {}),
  ...(differsIn(d, s).length ? { why: d.why.trim() } : {}),
  ...(by ? { by } : {}),
});

/** Who it is, by our own id of them: the second half of `shop~did:…`. */
export const idOf = (who: string): string => who.slice(who.indexOf('~') + 1);

export const DIFFERS_WORDS: Record<JoinDiffers, MessageKey> = { name: 'tower.jn.x.name', number: 'tower.jn.x.number', over: 'tower.jn.x.over', licence: 'tower.jn.x.licence', place: 'tower.jn.x.place' };
