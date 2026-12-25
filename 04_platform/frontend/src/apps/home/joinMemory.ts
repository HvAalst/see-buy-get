import type { JoinForm, JoinKind, JoinStep } from './logic';

/**
 * WHERE SOMEBODY SIGNING UP WAS, KEPT THROUGH A RELOAD (the owner, 2026-11-01: "when I have to switch apps, from chrome on
 * mobile to mail, to fetch the security code to confirm my email, the sbg page is refreshed and I can't write the code from
 * the earlier email"). A phone's browser drops a page it put in the background and loads it again on return; the sign-up
 * lived in memory, so it started over. Now the step and what was typed are kept in this tab's session storage — gone when
 * the tab is closed, and after half an hour — and put back when the page loads again.
 *
 * NEVER KEPT: the PIN, a password, and the codes typed. Those are typed again; a code asked for again is the same one
 * while it is still good (the server keeps it), so the one in the inbox still works.
 */

const KEY = 'sbg.join.v1';
export const JOIN_KEPT_MS = 30 * 60 * 1000;

const SECRET: ReadonlyArray<keyof JoinForm> = ['pin', 'password', 'code', 'recoveryCode'];

export interface JoinMemory {
  roleId: string;
  step: JoinStep;
  form: Partial<JoinForm>;
  pinEmail: 'first' | 'reset' | null;
  /** 2026-12-23 — the number already opens with a PIN: put back, the step asks for that one again. */
  samePin?: true;
  at: number;
}

/** What is kept of a sign-up under way; nothing once it is done or left. */
export function joinSnapshot(input: { screen: string; roleId?: string; step: JoinStep; form: JoinForm; pinEmail: 'first' | 'reset' | null; samePin?: boolean }, now: number): JoinMemory | null {
  if (input.screen !== 'join' || !input.roleId || input.step === 'done') return null;
  const form: Partial<JoinForm> = { ...input.form };
  for (const key of SECRET) delete form[key];
  return { roleId: input.roleId, step: input.step, form, pinEmail: input.pinEmail, ...(input.samePin ? { samePin: true as const } : {}), at: now };
}

/**
 * Where to put somebody back. A step that needs them signed in (after the PIN, for a fleet and for a driver's papers)
 * starts at the PIN again: the sign-in lived in memory only, and is never kept.
 */
export function joinRestored(saved: JoinMemory | null, kind: (roleId: string) => JoinKind | null, now: number): { roleId: string; step: JoinStep; form: Partial<JoinForm>; pinEmail: 'first' | 'reset' | null; samePin: boolean } | null {
  if (!saved || now - saved.at > JOIN_KEPT_MS || now < saved.at) return null;
  const k = kind(saved.roleId);
  if (!k) return null;
  const afterPin = (k === 'fleet' && ['about', 'where', 'papers'].includes(saved.step)) || (k === 'driver' && saved.step === 'papers');
  const step = afterPin ? 'pin' : saved.step;
  // 2026-12-23 — signing up with an email address, the code goes with the password: it was not kept, so it is typed again first.
  const typeCode = Boolean(saved.form.byEmail) && step === 'pin' && !saved.samePin;
  return { roleId: saved.roleId, step: typeCode ? 'code' : step, form: saved.form, pinEmail: saved.pinEmail, samePin: Boolean(saved.samePin) };
}

/** Read and write this tab's copy — quietly nothing where storage is not to be had (a private window, a build). */
export function readJoinMemory(): JoinMemory | null {
  try {
    const raw = globalThis.sessionStorage?.getItem(KEY);
    return raw ? (JSON.parse(raw) as JoinMemory) : null;
  } catch {
    return null;
  }
}
export function writeJoinMemory(memory: JoinMemory | null): void {
  try {
    if (memory) globalThis.sessionStorage?.setItem(KEY, JSON.stringify(memory));
    else globalThis.sessionStorage?.removeItem(KEY);
  } catch {
    // No storage: the sign-up simply is not kept.
  }
}

/*
 * 2026-12-25 — FINISH LATER (the owner, standing before a fleet's four papers: "noticed that I wouldn't get much further"). Half
 * an hour in one tab is for a page the phone dropped; somebody who has to fetch a paper from the office needs days. So the
 * sign-up's footer has "Finish later": what was typed is kept on THIS phone or computer for seven days — only when they tap it,
 * never by itself — and the front page then says so, with the way to go on and the way to remove it.
 *
 * KEPT WITH IT: which kind of account, and the step they were at (so going on is not counted as a second sign-up given up,
 * joinSteps.ts). NEVER KEPT: the PIN, a password and the codes, as above; and nothing that proves or pictures a person — the ID
 * number and the photographs — nor what they ticked to agree or declare: those are given again. Going on starts at the first
 * step with the rest filled in: the number or address is confirmed again, which is what makes the sign-up theirs.
 */

const LATER_KEY = 'sbg.join.later.v1';
export const JOIN_LATER_MS = 7 * 24 * 60 * 60 * 1000;

const NOT_LATER: ReadonlyArray<keyof JoinForm> = [...SECRET, 'nationalId', 'foreignDocument', 'papers', 'driverPapers', 'shopPapers', 'agreement', 'agreementHere', 'recordClear'];

export interface JoinLater {
  roleId: string;
  /** The step they were at: for the count of steps only — going on always starts at the first. */
  step: JoinStep;
  form: Partial<JoinForm>;
  at: number;
}

/** "Finish later" is offered once there is something to keep and until the account is made. */
export function laterOffered(input: { roleId?: string; step: JoinStep; shopPapers?: boolean; list?: boolean }): boolean {
  if (!input.roleId || input.step === 'phone' || input.step === 'done') return false;
  // A shop at its papers has its account already, and a fleet's person reading their list has nothing half typed.
  return !input.shopPapers && !input.list;
}

/** What "Finish later" keeps. */
export function laterSnapshot(input: { roleId?: string; step: JoinStep; form: JoinForm }, now: number): JoinLater | null {
  if (!input.roleId || input.step === 'done') return null;
  const form: Partial<JoinForm> = { ...input.form };
  for (const key of NOT_LATER) delete form[key];
  return { roleId: input.roleId, step: input.step, form, at: now };
}

/** The copy, while it is still good: seven days, a kind of account the page still has, and a clock that did not run backwards. */
export function laterKept(saved: JoinLater | null, known: (roleId: string) => boolean, now: number): JoinLater | null {
  if (!saved || typeof saved.at !== 'number' || now - saved.at > JOIN_LATER_MS || now < saved.at) return null;
  if (typeof saved.roleId !== 'string' || !known(saved.roleId) || !saved.form || typeof saved.form !== 'object') return null;
  return saved;
}

/** This phone or computer keeps things between visits (a private window may not): where it does not, "Finish later" is not offered. */
export function canKeepLater(): boolean {
  try {
    const store = globalThis.localStorage;
    if (!store) return false;
    store.setItem(`${LATER_KEY}.try`, '1');
    store.removeItem(`${LATER_KEY}.try`);
    return true;
  } catch {
    return false;
  }
}

export function readJoinLater(): JoinLater | null {
  try {
    const raw = globalThis.localStorage?.getItem(LATER_KEY);
    return raw ? (JSON.parse(raw) as JoinLater) : null;
  } catch {
    return null;
  }
}
export function writeJoinLater(later: JoinLater | null): void {
  try {
    if (later) globalThis.localStorage?.setItem(LATER_KEY, JSON.stringify(later));
    else globalThis.localStorage?.removeItem(LATER_KEY);
  } catch {
    // No storage: nothing is kept, and canKeepLater said so before the button was offered.
  }
}
