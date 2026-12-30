import { publicDownload, publicRequest, type Result, type SbgError } from '../../lib/sbg';
import type { components } from '../../lib/sbg/schema';
import { homeConfig } from './api';

/*
 * 2026-12-30 — A LEGAL ADVISER'S OWN PAGE (the owner: "access is by sharing an invitation link with legal advisors for specific questions";
 * backend legal-advice.controller.ts). The link's code stands after the # of the address, which no server on the way is told, and travels
 * in the body of a request.
 *
 * WHAT THIS BROWSER KEEPS: that the code of the email was typed for this link, for seven days (`sbg.legal-advice`); and, until the window
 * is closed, what is being written and was not sent (`sbg.legal-advice.draft.*`). Never a question, and never a name.
 */
type S = components['schemas'];
export type AdviceLink = S['AdviceLinkView'];
export type Advice = S['AdviceView'];
export type AdviceQuestion = S['AdviceQuestionView'];
export type AdviceEntry = S['AdviceEntryView'];

export const ADVICE_PATH = '/legal-advice/';
/** The server's own numbers (legal.types.ts LEGAL_ADDRESS_KEPT_DAYS, LEGAL_SESSION_DAYS), as the page says them; advice.test.tsx compares. */
export const ADDRESS_KEPT_DAYS = 90;
export const SESSION_DAYS = 7;
export const EVERY_NATION = 'all';

const LENGTH = 10;

/** The code of a link as somebody pastes or types it — the whole address too, with a question at its end — or null when it is none. */
export function adviceCode(raw: string | null | undefined): string | null {
  const text = (raw ?? '').trim();
  const given = (text.includes('#') ? text.slice(text.lastIndexOf('#') + 1) : text).split('/')[0]!;
  const code = given.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return code.length === LENGTH ? code : null;
}

/** What the address asks for: which link, and which of its questions (`#ABCDE-FGHJK/L02`). */
export function adviceAt(hash: string): { code: string | null; question: string | null } {
  const question = /^#[^/]*\/([A-Z]\d{2,4})$/i.exec(hash)?.[1]?.toUpperCase() ?? null;
  return { code: adviceCode(hash), question };
}
export const adviceHash = (code: string, question?: string): string => `#${code.slice(0, 5)}-${code.slice(5)}${question ? `/${question}` : ''}`;

const KEY = 'sbg.legal-advice';
type Kept = Record<string, { session: string; until: string }>;

function kept(now: number): Kept {
  try {
    const all = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}') as Kept;
    return Object.fromEntries(Object.entries(all).filter(([, s]) => typeof s?.session === 'string' && Date.parse(s.until) > now));
  } catch {
    return {};
  }
}
function keep(all: Kept): void {
  try {
    if (Object.keys(all).length) globalThis.localStorage?.setItem(KEY, JSON.stringify(all));
    else globalThis.localStorage?.removeItem(KEY);
  } catch {
    /* storage blocked: a code is asked for again the next time */
  }
}
export const heldSession = (code: string, now = Date.now()): string | undefined => kept(now)[code]?.session;
export const keepSession = (code: string, s: S['AdviceSession'], now = Date.now()): void => keep({ ...kept(now), [code]: { session: s.session, until: s.until } });
export function dropSession(code: string, now = Date.now()): void {
  const { [code]: _gone, ...rest } = kept(now);
  keep(rest);
}

/** What is being written about a question and was not sent: a page loaded again gives it back, a closed window forgets it. */
export interface Draft {
  kind: 'remark' | 'proposal';
  words: string;
  nations: string[];
}
const draftKey = (code: string, question: string) => `${KEY}.draft.${code}.${question}`;
export function heldDraft(code: string, question: string): Draft | null {
  try {
    const d = JSON.parse(globalThis.sessionStorage?.getItem(draftKey(code, question)) ?? 'null') as Draft | null;
    return d && typeof d.words === 'string' && Array.isArray(d.nations) ? d : null;
  } catch {
    return null;
  }
}
export function keepDraft(code: string, question: string, d: Draft | null): void {
  try {
    if (d?.words.trim()) globalThis.sessionStorage?.setItem(draftKey(code, question), JSON.stringify(d));
    else globalThis.sessionStorage?.removeItem(draftKey(code, question));
  } catch {
    /* storage blocked: it stays on screen */
  }
}
export function dropDrafts(): void {
  try {
    const at = globalThis.sessionStorage;
    for (const key of Object.keys(at ?? {})) if (key.startsWith(`${KEY}.draft.`)) at.removeItem(key);
  } catch {
    /* storage blocked: there is none */
  }
}

const post = <T>(what: string, body: unknown): Promise<Result<T>> => publicRequest<T>(homeConfig(), `/v1/sbg/legal-advice/${what}`, { body });

export const lookAt = (code: string) => post<AdviceLink>('look', { code, session: heldSession(code) });
export const sendAdviceCode = (code: string) => post<S['AdviceCodeSent']>('code', { code });
export const enterAdvice = (code: string, otp: string) => post<S['AdviceSession']>('enter', { code, otp });
export const readAdvice = (code: string, session: string) => post<Advice>('read', { code, session });
export const openAdvice = (code: string, session: string, questionId: string) => post<AdviceQuestion>('opened', { code, session, questionId });
export const adviseOn = (code: string, session: string, body: { questionId: string; words: string; nations?: string[]; file?: string; fileName?: string }) => post<AdviceQuestion>('say', { code, session, ...body });
export const adviceFile = (code: string, session: string, entryId: string): Promise<Result<Blob>> => publicDownload(homeConfig(), '/v1/sbg/legal-advice/file', { body: { code, session, entryId } });

/** The questions are closed to this browser: the seven days are over, or the link ended or was withdrawn. Everything else is only this one act refused. */
export const shutOut = (e: SbgError): boolean => e.status === 403 || e.code === 'INVALID_STATE';

/** The lists of a page: what still needs an answer first. What is no longer asked is not sent to an adviser at all. */
export const ADVICE_SHOWS = ['todo', 'done', 'watch'] as const;
export type AdviceShow = (typeof ADVICE_SHOWS)[number];
export const showOf = (q: Pick<AdviceQuestion, 'state'>): AdviceShow => (q.state === 'answered' ? 'done' : q.state === 'watch' ? 'watch' : 'todo');

/** Ticked beforehand on an answer: the countries this adviser advises on, or the only one the question has. */
export function nationsFirst(q: Pick<AdviceQuestion, 'choices'>, theirs: readonly string[]): string[] {
  const own = q.choices.filter((c) => theirs.includes(c));
  return own.length ? own : q.choices.length === 1 ? [...q.choices] : [];
}
/** Every country stands for all of them: it is never ticked beside one. */
export function tickOne(chosen: readonly string[], code: string, on: boolean): string[] {
  if (!on) return chosen.filter((c) => c !== code);
  return code === EVERY_NATION ? [EVERY_NATION] : [...chosen.filter((c) => c !== EVERY_NATION && c !== code), code];
}
