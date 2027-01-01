import type { components } from '../../lib/sbg';
import type { MessageKey, Translate } from '../../shared/i18n';
import type { CtagTone } from '../../shared/ui/ctag';
import type { StepState } from './GuidedSteps';
import type { Screen } from './useTowerApp';

/**
 * 2027-01-01 — STOPPING A SHOP, A HUB, A DRIVER OR A FLEET, STEP BY STEP (the owner: "then continue with stopping a shop, hub or driver"): what
 * the steps and the list of who is stopped work out, with no screen in it (screens/StopSteps.tsx, screens/StoppedScreen.tsx; the server:
 * stop-desk.types.ts). Who it is, what it is about, whether they were heard, what stands there, what they read, and the day we look again.
 *
 * What was found walking it, as the one who stops and as the one who is stopped: it was one text box. A driver could be stopped only from a
 * list of badge photos, never by name; a stopped driver with a bag aboard was told nothing of it, and a load aboard had no screen any more; a
 * hub was stopped with nobody told that it is the only one of its area; a power cut and a theft were stopped the same way; the words typed for
 * us stood word for word in the shop's own app, who told us included; nobody was asked whether they had been heard; no stop had a day on it,
 * and there was nowhere to answer and nobody who would read it.
 */
export type StopKind = components['schemas']['StopRow']['kind'];
export type StopSubject = components['schemas']['StopSubject'];
export type StopFound = components['schemas']['StopFound'];
export type StopRow = components['schemas']['StopRow'];
type Sent = components['schemas']['StopThemDto'];
export type StopCause = Sent['cause'];
export type StopSource = Sent['source'];
export type StopHeard = Sent['heard'];

export const STOP_STEPS = ['who', 'what', 'heard', 'there', 'words', 'after'] as const;
export type StopStep = (typeof STOP_STEPS)[number];
/** The parts that are filled in, each with its own check. */
export type StopPart = 'what' | 'heard' | 'there' | 'words';

export const CAUSES: readonly StopCause[] = ['goods', 'safety', 'identity', 'terms', 'money', 'authority', 'other'];
export const SOURCES: readonly StopSource[] = ['case', 'person', 'seen', 'authority', 'figures'];
export const HEARD: readonly StopHeard[] = ['spoke', 'noAnswer', 'notYet'];
/** When we look again: the days to choose from. The server takes no more than thirty. */
export const LOOK_DAYS = [3, 7, 14, 30] as const;
/** As the server asks: fewer letters than this is no reason anybody can answer. */
export const WORDS_LEAST = 20;
export const WORDS_MOST = 500;

/* -------------------------------------------------------------------------------------- what is being written -- */

export interface StopDraft {
  cause?: StopCause;
  source?: StopSource;
  /** Where we know it from, in a few words: staff alone read it. */
  sourceWords: string;
  caseId?: string;
  heard?: StopHeard;
  heardWords: string;
  /** A driver with something aboard: once it is brought, or at once. */
  when?: 'empty' | 'now';
  /** What stands there was read, as it stood then: read once more where it is otherwise by now. */
  read?: string;
  reason: string;
  days: number;
  /** Per part: what was found in it when somebody said it is right as it is. */
  looked: Partial<Record<StopPart, string>>;
}
export const emptyStop = (over: Partial<StopDraft> = {}): StopDraft => ({ sourceWords: '', heardWords: '', reason: '', days: 7, looked: {}, ...over });

/** Kept while this page is open and nowhere else, for the one who writes it: what is said of somebody is not left behind on a computer. */
const kept = new Map<string, StopDraft>();
export const readStop = (me: string, who: string): StopDraft | null => kept.get(`${me}:${who}`) ?? null;
export function keepStop(me: string, who: string, d: StopDraft | null): void {
  if (d) kept.set(`${me}:${who}`, d);
  else kept.delete(`${me}:${who}`);
}

/* ------------------------------------------------------------------------------ opened from somewhere else -- */

/** Somebody who can be stopped, as a case names them: the steps offer them before anybody has to be looked up. */
export interface StopPerson {
  who: string;
  name: string;
}
/** The steps, for somebody already known or for whoever is looked up; or one stop, read on the list. And the page to go back to. */
export type StopAsk = { steps: { who?: string; caseId?: string; people?: StopPerson[] }; back?: Screen } | { show: string; back?: Screen };
let asked: StopAsk | null = null;
let hear: (() => void) | null = null;
export function openStop(ask: StopAsk): void {
  asked = ask;
  hear?.();
}
/** What was asked for before the page was there, once. */
export function takeStopAsk(): StopAsk | null {
  const was = asked;
  asked = null;
  return was;
}
export function onStopAsk(fn: () => void): () => void {
  hear = fn;
  return () => {
    if (hear === fn) hear = null;
  };
}

/* -------------------------------------------------------------------------------------- another way than a stop -- */

/** What is often right instead, by whom it is about; each opens where that is done, or says that it goes by itself. */
export type OtherWay = 'down' | 'closes' | 'paper' | 'rating' | 'vehicle' | 'one';
export const OTHER_WAYS: Record<StopKind, readonly OtherWay[]> = { shop: ['closes', 'paper'], hub: ['down', 'paper'], driver: ['rating', 'vehicle', 'paper'], fleet: ['one', 'vehicle'] };
export const WAY_SCREEN: Partial<Record<OtherWay, Screen>> = { down: 'network', rating: 'lowratings', vehicle: 'papers' };

/* ------------------------------------------------------------------------------------------- what may be wrong -- */

/** Something to look at once more. Nothing of it stops anybody from going on: whoever looked says so. */
export type Doubt =
  | { kind: 'oneDriver'; drivers: number }
  | { kind: 'notHeard' }
  | { kind: 'onlyHub'; areas: string[] }
  | { kind: 'atOnce'; aboard: number }
  | { kind: 'number'; said: string }
  | { kind: 'teller'; name: string }
  | { kind: 'ours'; name: string }
  | { kind: 'blame'; word: string };

const CANNOT_WAIT: readonly StopCause[] = ['safety', 'identity', 'authority'];

/** The words of a text: letters and digits of any alphabet. */
const tokens = (text: string): Array<{ word: string }> => [...text.matchAll(/[\p{L}\p{N}’']+/gu)].map((m) => ({ word: m[0] }));

/** A word as it is compared: in small letters, and “Njeri’s” is Njeri. */
const bare = (word: string): string => word.toLowerCase().replace(/[’']s?$/, '');

/** An address, or a run of seven digits and more that is no date and no code of ours (PUD-10234567): a phone number, a card, an account. */
export function numberIn(text: string): string | null {
  const mail = /[^\s@]+@[^\s@]+\.[^\s@]{2,}/.exec(text);
  if (mail) return mail[0];
  const plain = text.replace(/\b\d{1,2}[-/. ]\d{1,2}[-/. ]\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b/g, ' · ');
  const run = /(?<![\p{L}\d]-?)\+?\d(?:[\s\-/.]?\d){6,}/u.exec(plain);
  return run ? run[0].trim() : null;
}

/** Words a sentence begins with, in the languages with capitals: none of them is a name. */
const NO_NAMES = new Set(
  'the a an we they he she it our their your his her its one two three on at in from by de het een wij ze zij hij er op in van onze hun zijn haar le la les un une des nous ils elles il elle on à au aux notre leur son sa ses mteja duka kituo dereva wao yeye sisi ние те той тя то един една на от в във с наш техен клиент магазин хъб шофьор'.split(' '),
);
const capital = (word: string): boolean => /^\p{Lu}/u.test(word) && word !== word.toUpperCase();

/** A name from where we know it that stands in what they will read: who told us is not for them to know. */
export function tellerIn(d: Pick<StopDraft, 'source' | 'sourceWords' | 'reason'>, subject: string): string | null {
  if (d.source !== 'person') return null;
  const theirs = new Set(tokens(subject).map((x) => bare(x.word)));
  const names = new Set(tokens(d.sourceWords).filter((x) => capital(x.word) && x.word.length > 2 && !NO_NAMES.has(bare(x.word))).map((x) => bare(x.word)));
  return tokens(d.reason).find((x) => names.has(bare(x.word)) && !theirs.has(bare(x.word)) && capital(x.word))?.word ?? null;
}

/** One of us by name: who of staff decided is never shown to them, and a name in the reason would. */
export function oursIn(reason: string, me: string, subject: string): string | null {
  const theirs = new Set(tokens(subject).map((x) => bare(x.word)));
  const mine = new Set(tokens(me).map((x) => bare(x.word)).filter((w) => w.length > 2 && !theirs.has(w)));
  return tokens(reason).find((x) => mine.has(bare(x.word)))?.word ?? null;
}

/** How a word begins that says somebody is guilty, per language. What happened can be answered; what somebody is called cannot. */
const BLAME = ['thief', 'thiev', 'stole', 'steal', 'theft', 'fraud', 'criminal', 'liar', 'lied', 'cheat', 'scam', 'dief', 'diev', 'gestolen', 'steelt', 'diefstal', 'crimineel', 'leugen', 'oplicht', 'voleu', 'volé', 'criminel', 'menteu', 'escroc', 'mwizi', 'wezi', 'ameiba', 'aliiba', 'wizi', 'tapeli', 'ulaghai', 'крадец', 'крадц', 'открадн', 'кражба', 'измам', 'престъпни', 'лъжец', 'ሌባ', 'ሌቦች', 'ሰረቀ', 'ሰርቋ', 'ስርቆት', 'አጭበር', 'ማጭበር', 'لص', 'لصوص', 'سرق', 'احتيال', 'محتال', 'مجرم', 'كاذب'];
export function blameIn(text: string): string | null {
  return tokens(text).find(({ word }) => BLAME.some((b) => word.toLowerCase().replace(/^(ال|و|ب)/, '').startsWith(b)))?.word ?? null;
}

/** What stands out in words that the one who is stopped reads: why they are stopped, why the stop stays, why they can work again. `us`: our names. */
export function doubtsInWords(d: Pick<StopDraft, 'source' | 'sourceWords' | 'reason'>, subject: string, us: string): Doubt[] {
  const out: Doubt[] = [];
  const number = numberIn(d.reason);
  if (number) out.push({ kind: 'number', said: number });
  const teller = tellerIn(d, subject);
  if (teller) out.push({ kind: 'teller', name: teller });
  const ours = oursIn(d.reason, us, subject);
  if (ours) out.push({ kind: 'ours', name: ours });
  const blame = blameIn(d.reason);
  if (blame) out.push({ kind: 'blame', word: blame });
  return out;
}

export function doubtsIn(part: StopPart, d: StopDraft, s: StopSubject, me: string): Doubt[] {
  const out: Doubt[] = [];
  if (part === 'what' && s.fleet && s.fleet.drivers > 1 && d.cause && ['goods', 'safety', 'identity'].includes(d.cause)) out.push({ kind: 'oneDriver', drivers: s.fleet.drivers });
  if (part === 'heard' && d.heard === 'notYet' && d.cause && !CANNOT_WAIT.includes(d.cause)) out.push({ kind: 'notHeard' });
  if (part === 'there') {
    if (s.hub?.onlyHubFor.length) out.push({ kind: 'onlyHub', areas: s.hub.onlyHubFor });
    if (d.when === 'now' && s.driver?.aboard.length) out.push({ kind: 'atOnce', aboard: s.driver.aboard.length });
  }
  if (part === 'words') out.push(...doubtsInWords(d, s.name, me));
  return out;
}
/** What was found, as one word to keep beside it: whoever looked, looked at exactly this. */
export const doubtKey = (found: readonly Doubt[]): string => JSON.stringify(found);

/* --------------------------------------------------------------------------------------------- where it stands -- */

/** What stands there, as one word: once it is otherwise, it is read again. */
export const standsKey = (s: StopSubject): string => JSON.stringify([s.shop, s.hub, s.driver, s.fleet]);

/** What is still wanted in one part, or nothing. */
export type Want = 'cause' | 'source' | 'sourceWords' | 'heard' | 'heardWords' | 'notYetWords' | 'when' | 'read' | 'reason';
export function wantsIn(part: StopPart, d: StopDraft, s: StopSubject): Want | null {
  if (part === 'what') return !d.cause ? 'cause' : !d.source ? 'source' : (d.source === 'case' && d.caseId) || d.sourceWords.trim().length >= 3 ? null : 'sourceWords';
  if (part === 'heard') return !d.heard ? 'heard' : d.heard === 'noAnswer' || d.heardWords.trim().length >= 3 ? null : d.heard === 'spoke' ? 'heardWords' : 'notYetWords';
  if (part === 'there') return s.driver?.aboard.length && !d.when ? 'when' : d.read === standsKey(s) ? null : 'read';
  return d.reason.trim().length >= WORDS_LEAST ? null : 'reason';
}
const looked = (part: StopPart, d: StopDraft, s: StopSubject, me: string): boolean => {
  const found = doubtsIn(part, d, s, me);
  return !found.length || d.looked[part] === doubtKey(found);
};
export const partReady = (part: StopPart, d: StopDraft, s: StopSubject, me: string): boolean => !wantsIn(part, d, s) && looked(part, d, s, me);
/** What stands there is read by going on from it: everything but that. */
export const mayLeave = (part: StopPart, d: StopDraft, s: StopSubject, me: string): boolean => partReady(part, part === 'there' ? { ...d, read: standsKey(s) } : d, s, me);

const PARTS: readonly StopPart[] = ['what', 'heard', 'there', 'words'];
export const firstOpen = (d: StopDraft, s: StopSubject, me: string): StopPart | null => PARTS.find((p) => !partReady(p, d, s, me)) ?? null;
/** The first part before the words that is not there yet: they are not sent while one is open. */
export const openBefore = (d: StopDraft, s: StopSubject, me: string): StopPart | null => PARTS.slice(0, 3).find((p) => !partReady(p, d, s, me)) ?? null;

/** The steps as the panel shows them. `made`: they are stopped by these very steps, and what is left is the day we look again. */
export function stopSteps(s: StopSubject | null, d: StopDraft, me: string, made = false): Array<{ key: StopStep; state: StepState }> {
  if (made) return STOP_STEPS.map((key) => ({ key, state: key === 'after' ? 'waits' : 'done' }));
  if (!s || s.cannot || s.stopped) return STOP_STEPS.map((key, i) => ({ key, state: i === 0 ? 'now' : 'todo' }));
  const open = firstOpen(d, s, me);
  return STOP_STEPS.map((key) => {
    if (key === 'who') return { key, state: 'done' };
    if (key === 'after') return { key, state: 'todo' };
    return { key, state: key === (open ?? 'words') ? 'now' : partReady(key, d, s, me) ? 'done' : 'todo' };
  });
}
export const stepToOpen = (s: StopSubject | null, d: StopDraft, me: string): StopStep => (!s || s.cannot || s.stopped ? 'who' : (firstOpen(d, s, me) ?? 'words'));

/** What is sent. */
export const toSend = (d: StopDraft, s: StopSubject, by?: string): Sent => ({
  cause: d.cause!,
  source: d.source!,
  ...(d.sourceWords.trim() ? { sourceWords: d.sourceWords.trim() } : {}),
  ...(d.source === 'case' && d.caseId ? { caseId: d.caseId } : {}),
  heard: d.heard!,
  ...(d.heardWords.trim() ? { heardWords: d.heardWords.trim() } : {}),
  reason: d.reason.trim(),
  lookInDays: d.days,
  ...(s.driver?.aboard.length && d.when ? { when: d.when } : {}),
  ...(by ? { by } : {}),
});

/* ------------------------------------------------------------------------------------------ who is stopped now -- */

/** WHERE A STOP STANDS FOR THE READER: they answered (and the reader may decide on it, or is who stopped them); its day came; it runs; it is over. */
export type Standing = 'answer' | 'answerYours' | 'due' | 'runs' | 'over';
export function standingOf(r: StopRow): Standing {
  if (r.ended) return 'over';
  if (r.answer) return r.yours ? 'answerYours' : 'answer';
  return r.due ? 'due' : 'runs';
}
export const STANDING_TONE: Record<Standing, CtagTone> = { answer: 'warn', answerYours: 'info', due: 'warn', runs: 'danger', over: 'quiet' };
export const waitsOnReader = (r: StopRow): boolean => ['answer', 'due'].includes(standingOf(r));
/** How many wait on the reader. Null while unread: "none waiting" and "we have not looked" are different claims. */
export const stopsWaiting = (rows: StopRow[] | null): number | null => (rows === null ? null : rows.filter(waitsOnReader).length);

/* ------------------------------------------------------------------------------------------------ small words -- */

export const KIND_WORDS: Record<StopKind, MessageKey> = { shop: 'tower.st.kind.shop', hub: 'tower.st.kind.hub', driver: 'tower.st.kind.driver', fleet: 'tower.st.kind.fleet' };
export const kindOf = (who: string): StopKind => who.slice(0, who.indexOf('~')) as StopKind;
/** What is on a vehicle, one line each: a bag with its parcels, a load, or parcels without a bag, and where it goes. */
export const aboardLine = (a: StopRow['aboard'][number], t: Translate): string => {
  const loose = () => [t('tower.st.loose', { n: a.parcels ?? 1 }), a.code].filter(Boolean).join(' · ');
  const what = a.what === 'bag' ? t('tower.st.bag', { code: a.code, n: a.parcels ?? 0 }) : a.what === 'load' ? t('tower.st.load', { code: a.code }) : loose();
  return a.to ? t('tower.st.goesTo', { what, to: a.to }) : what;
};
