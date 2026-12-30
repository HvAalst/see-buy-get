import { notBegun, type JoinForm, type JoinKind, type JoinStep } from './logic';
import type { SignupView } from './api';

/**
 * WHERE SOMEBODY SIGNING UP WAS, KEPT THROUGH A RELOAD (the owner, 2026-11-01: "when I have to switch apps, from chrome on
 * mobile to mail, to fetch the security code to confirm my email, the sbg page is refreshed and I can't write the code from
 * the earlier email"). A phone's browser drops a page it put in the background and loads it again on return; the sign-up
 * lived in memory, so it started over. Now the step and what was typed are kept in this tab's session storage — gone when
 * the tab is closed, and after half an hour — and put back when the page loads again.
 *
 * NEVER KEPT: the PIN, a password, and the codes typed. Those are typed again; a code asked for again is the same one
 * while it is still good (the server keeps it), so the one in the inbox still works.
 *
 * 2026-12-25 — AND THROUGH THE APP BEING CLOSED BY THE PHONE (the owner, at a fleet's papers: "loosing the filled data when I take
 * a picture from within the app. It closes the sign up procedure and opens the homepage. I have to start all over again"). A tab
 * loads again with its session storage; an app on the home screen starts afresh, with none, at its first page. So on a PHONE the
 * same copy is written to local storage too, as it goes (a phone may close the app before a last write is on its disk), for the
 * same half hour; gone once the sign-up is done or left. At a desk nothing throws a page away, and a computer may be shared:
 * never written there.
 */

const KEY = 'sbg.join.v1';
const AWAY_KEY = 'sbg.join.away.v1';
export const JOIN_KEPT_MS = 30 * 60 * 1000;

const SECRET: ReadonlyArray<keyof JoinForm> = ['pin', 'password', 'code', 'recoveryCode'];

export interface JoinMemory {
  roleId: string;
  step: JoinStep;
  form: Partial<JoinForm>;
  pinEmail: 'first' | 'reset' | null;
  /** 2026-12-23 — the number already opens with a PIN: put back, the step asks for that one again. */
  samePin?: true;
  /** 2026-12-25 — the fleet whose papers were being sent for (asked for again, or sent later): never signed up a second time. */
  resendFor?: string;
  /** 2026-12-25 — a shop at its papers has its account already: which, without its sign-in. */
  made?: SignupView;
  at: number;
}

/** 2026-12-25 — where somebody goes on once they signed in again: the step they were at, and the fleet it was for. */
export interface JoinResume {
  step: JoinStep;
  resendFor?: string;
}

export interface JoinBack {
  roleId: string;
  step: JoinStep;
  form: Partial<JoinForm>;
  pinEmail: 'first' | 'reset' | null;
  samePin: boolean;
  resume: JoinResume | null;
  made: SignupView | null;
}

/** What is kept of a sign-up under way; nothing once it is done or left. */
export function joinSnapshot(input: { screen: string; roleId?: string; step: JoinStep; form: JoinForm; pinEmail: 'first' | 'reset' | null; samePin?: boolean; resendFor?: string | null; account?: SignupView | null }, now: number): JoinMemory | null {
  if (input.screen !== 'join' || !input.roleId || input.step === 'done') return null;
  const form: Partial<JoinForm> = { ...input.form };
  for (const key of SECRET) delete form[key];
  const a = input.account;
  const made: SignupView | null = a ? { role: a.role, did: a.did, ...(a.email ? { email: a.email } : {}), ...(a.entityStatus ? { entityStatus: a.entityStatus } : {}), ...(a.linkPending ? { linkPending: true } : {}) } : null;
  return { roleId: input.roleId, step: input.step, form, pinEmail: input.pinEmail, ...(input.samePin ? { samePin: true as const } : {}), ...(input.resendFor ? { resendFor: input.resendFor } : {}), ...(made ? { made } : {}), at: now };
}

/**
 * Where to put somebody back. A step that needs them signed in (after the PIN, for a fleet and for a driver's papers)
 * starts at the PIN again: the sign-in lived in memory only, and is never kept. 2026-12-25 — the PIN they chose by then is
 * asked for (it used to ask for a new one, and refused it: the code was spent), and after it `resume` says where they go on.
 *
 * A shop at its papers has its account: it is not signed up again, it is done — its papers are sent from the Shop app.
 */
export function joinRestored(saved: JoinMemory | null, kind: (roleId: string) => JoinKind | null, now: number): JoinBack | null {
  if (!saved || now - saved.at > JOIN_KEPT_MS || now < saved.at) return null;
  const k = kind(saved.roleId);
  if (!k) return null;
  if (saved.step === 'papers' && k !== 'fleet' && k !== 'driver') return saved.made ? { roleId: saved.roleId, step: 'done', form: saved.form, pinEmail: null, samePin: false, resume: null, made: saved.made } : null;
  const afterPin = (k === 'fleet' && ['about', 'where', 'papers'].includes(saved.step)) || (k === 'driver' && saved.step === 'papers');
  const step = afterPin ? 'pin' : saved.step;
  // 2026-12-23 — signing up with an email address, the code goes with the password: it was not kept, so it is typed again first.
  const typeCode = Boolean(saved.form.byEmail) && step === 'pin' && !saved.samePin;
  return {
    roleId: saved.roleId,
    step: typeCode ? 'code' : step,
    form: saved.form,
    pinEmail: afterPin ? null : saved.pinEmail,
    samePin: Boolean(saved.samePin) || (afterPin && !typeCode),
    resume: afterPin ? { step: saved.step, ...(saved.resendFor ? { resendFor: saved.resendFor } : {}) } : null,
    made: null,
  };
}

/**
 * 2026-12-25 — WHERE A FLEET'S PERSON GOES ONCE SIGNED IN: to the company, or back to the step they were at when the phone closed
 * the page. Papers for a fleet already signed up go to that fleet, while it still waits for them; and a fleet that did get signed
 * up just before the page went is shown in their list, never sent a second time.
 */
export function fleetLanding(resume: JoinResume | null, items: ReadonlyArray<{ did: string; companyName: string; status: string }>, companyName: string): { step: JoinStep; resendFor: string | null; fleetAnother: boolean } {
  const list = { step: 'about' as JoinStep, resendFor: null, fleetAnother: false };
  if (!resume) return list;
  if (resume.resendFor) return items.some((i) => i.did === resume.resendFor && i.status === 'DRAFT') ? { step: 'papers', resendFor: resume.resendFor, fleetAnother: false } : list;
  const named = (s: string) => s.trim().toLowerCase();
  if (items.some((i) => named(i.companyName) === named(companyName))) return list;
  return { step: resume.step, resendFor: null, fleetAnother: items.length > 0 };
}

/** A phone, not a computer: where a page in the background may be thrown away, and where one person uses the device. */
export function onAPhone(): boolean {
  return typeof globalThis.matchMedia === 'function' && globalThis.matchMedia('(pointer: coarse)').matches;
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
  // Another tab, on its front page, has no sign-up of its own to end: it never removes the copy one beside it is keeping.
  const mine = Boolean(readJoinMemory());
  try {
    if (memory) globalThis.sessionStorage?.setItem(KEY, JSON.stringify(memory));
    else globalThis.sessionStorage?.removeItem(KEY);
  } catch {
    // No storage: the sign-up simply is not kept.
  }
  if (!memory) {
    if (mine) dropJoinAway();
    return;
  }
  if (!onAPhone()) return;
  try {
    globalThis.localStorage?.setItem(AWAY_KEY, JSON.stringify(memory));
  } catch {
    // No storage: this tab's own copy is all there is.
  }
}

/** The phone's copy, gone: the sign-up is done or left, or it has just been put back (and is kept anew as it goes on). */
export function dropJoinAway(): void {
  try {
    globalThis.localStorage?.removeItem(AWAY_KEY);
  } catch {
    // No storage: there was none.
  }
}

/** The phone's copy, for an app that started afresh; one past its half hour is removed there and then. */
export function readJoinAway(now: number): JoinMemory | null {
  try {
    const raw = globalThis.localStorage?.getItem(AWAY_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as JoinMemory;
    if (now - saved.at <= JOIN_KEPT_MS && now >= saved.at) return saved;
  } catch {
    // Nothing that can be read: there is no copy.
  }
  dropJoinAway();
  return null;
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
  if (!input.roleId || notBegun(input.step) || input.step === 'done') return false;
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
