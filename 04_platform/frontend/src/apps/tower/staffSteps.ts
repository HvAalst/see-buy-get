import type { StaffRow } from './api';
import type { StepState } from './GuidedSteps';
import { NAV_GROUPS } from './nav';
import type { StaffGivenBack, StaffWaiting } from './staff';
import { EVERY_COUNTRY, holdsEvery } from './staffCountries';
import { offered, rolesOf, type StaffRole } from './staffRoles';
import type { BoardCell } from './training';
import type { Screen } from './useTowerApp';

/**
 * 2027-01-01 — A NEW COLLEAGUE, STEP BY STEP (the owner: "after that continue with new staff member"): what the steps work out, with no screen
 * in it (screens/StaffSteps.tsx). Who it is, what they will do, where, a second person, they come in, and what they learn first.
 *
 * What was found walking it as the one who asks, as the second and as the new colleague: an address one letter wrong made a stranger a member
 * of staff, and nobody was asked to look at it; the second person read a name and an address and nothing of who it is; a role was five words
 * with no page named; with two on staff who work in different countries nobody could be the second person, and nobody was told; the new
 * colleague met a closed screen with no word of a lesson; and whoever asked never heard what became of it.
 */
export const STAFF_STEPS = ['who', 'roles', 'where', 'second', 'come', 'learn'] as const;
export type StaffStep = (typeof STAFF_STEPS)[number];

export interface StaffLists {
  items: StaffRow[];
  waiting: StaffWaiting[];
  givenBack: StaffGivenBack[];
  /** The countries nobody can sign up in yet: Caribbean Netherlands chosen for the Netherlands is found by it. Absent while that is not read. */
  shut?: string[];
}

/* ------------------------------------------------------------------------------------- what is being written -- */

export type Part = 'who' | 'roles' | 'where';
export interface NewcomerDraft {
  name: string;
  email: string;
  /** Who they are and how we know them: what the second person reads. */
  from: string;
  roles: StaffRole[];
  countries: string[];
  /** Per part: what was found in it when somebody said it is right as it is. Anything else found since is looked at again. */
  looked: Partial<Record<Part, string>>;
}

export const emptyDraft = (over: Partial<NewcomerDraft> = {}): NewcomerDraft => ({ name: '', email: '', from: '', roles: [], countries: [], looked: {}, ...over });
/** What somebody asked for, to be gone on with: taken back, or given back by a colleague. */
export const draftOf = (p: { name: string; email: string; from?: string; roles?: readonly string[]; countries?: readonly string[] }): NewcomerDraft => emptyDraft({ name: p.name, email: p.email, from: p.from ?? '', roles: rolesOf(p.roles), countries: [...(p.countries ?? [])] });

/**
 * Kept while this page is open and nowhere else: a person's name and address are not left behind on a computer. Under the one who writes it:
 * whoever signs in after them here does not read it.
 */
const kept = new Map<string, NewcomerDraft>();
export const NEW = 'new';
export const readNewcomer = (me: string, key: string = NEW): NewcomerDraft | null => kept.get(`${me}:${key}`) ?? null;
export function keepNewcomer(me: string, key: string, d: NewcomerDraft | null): void {
  if (d) kept.set(`${me}:${key}`, d);
  else kept.delete(`${me}:${key}`);
}

/* ----------------------------------------------------------------------------- opened from somewhere else -- */

/** The steps asked for from another page: one person's, or a new one with something filled in (the country that lacks a second person). */
export interface StaffAsk {
  id?: string;
  start?: Partial<NewcomerDraft>;
}
let asked: StaffAsk | null = null;
let hear: (() => void) | null = null;
export function openStaffSteps(ask: StaffAsk): void {
  asked = ask;
  hear?.();
}
/** What was asked for before the page was there, once. */
export function takeStaffAsk(): StaffAsk | null {
  const was = asked;
  asked = null;
  return was;
}
export function onStaffAsk(fn: () => void): () => void {
  hear = fn;
  return () => {
    if (hear === fn) hear = null;
  };
}

/* ------------------------------------------------------------------------------------------ what may be wrong -- */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const low = (s: string): string => s.trim().toLowerCase();
const halves = (email: string): [string, string] => {
  const at = low(email).lastIndexOf('@');
  return at < 0 ? [low(email), ''] : [low(email).slice(0, at), low(email).slice(at + 1)];
};

/** Mail of many people: an address one letter beside one of these was most likely meant to be it. Real ones that look alike are all here. */
const MAIL_HOUSES = ['gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'msn.com', 'icloud.com', 'me.com', 'yahoo.com', 'ymail.com', 'mail.com', 'proton.me', 'protonmail.com', 'gmx.com', 'gmx.net', 'zoho.com', 'aol.com', 'abv.bg', 'mail.bg', 'hotmail.nl', 'live.nl', 'outlook.nl', 'ziggo.nl', 'kpnmail.nl', 'hotmail.fr', 'yahoo.fr', 'orange.fr', 'seebuyget.com'];

/** One letter too many, too few, another one, or two that changed places. */
export function oneOff(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}

/** An address as its mail house reads it: what stands after a plus, and the dots of Gmail, make no other mailbox. */
function mailboxOf(email: string): string {
  const [name, house] = halves(email);
  const google = house === 'gmail.com' || house === 'googlemail.com';
  const plain = name.split('+')[0];
  return `${google ? plain.replace(/\./g, '') : plain}@${google ? 'gmail.com' : house}`;
}

/** Mailboxes several people open: whoever reads them could all sign in as one member of staff. */
const SHARED_BOXES = new Set(['info', 'office', 'support', 'admin', 'administration', 'contact', 'sales', 'help', 'hello', 'mail', 'team', 'finance', 'hr', 'noreply', 'no-reply', 'accounts', 'billing', 'service', 'reception', 'staff', 'kantoor', 'administratie']);

const words = (name: string): string[] => name.trim().split(/\s+/).filter(Boolean);

/** Something to look at once more. Nothing of it stops anybody: whoever looked says so, and the second person reads the same. */
export type Doubt =
  | { kind: 'typo'; right: string }
  | { kind: 'shared'; box: string }
  | { kind: 'mailbox'; name: string }
  | { kind: 'name'; email: string }
  | { kind: 'oneName' }
  | { kind: 'both' }
  | { kind: 'admin' }
  | { kind: 'every' }
  | { kind: 'shut'; codes: string[] };

type Asked = Pick<NewcomerDraft, 'name' | 'email' | 'roles' | 'countries'>;

/**
 * What stands out in one part. `lonely`: nobody else on staff could ever be the second person for whoever asks. Administration in every
 * country is then no doubt but the way out of it (`adviseSecond`).
 */
export function doubtsIn(part: Part, d: Asked, lists: Pick<StaffLists, 'items' | 'shut'>, lonely: boolean): Doubt[] {
  const people = lists.items;
  const out: Doubt[] = [];
  if (part === 'who') {
    const [box, house] = halves(d.email);
    if (EMAIL.test(d.email.trim())) {
      const houses = [...new Set([...people.map((p) => halves(p.email)[1]), ...MAIL_HOUSES])];
      const meant = houses.includes(house) ? undefined : houses.find((h) => oneOff(house, h));
      if (meant) out.push({ kind: 'typo', right: `${d.email.trim().slice(0, d.email.trim().lastIndexOf('@'))}@${meant}` });
      if (SHARED_BOXES.has(box)) out.push({ kind: 'shared', box: low(d.email) });
      const twin = people.find((p) => low(p.email) !== low(d.email) && mailboxOf(p.email) === mailboxOf(d.email));
      if (twin) out.push({ kind: 'mailbox', name: twin.name });
    }
    if (words(d.name).length === 1) out.push({ kind: 'oneName' });
    const same = people.find((p) => words(low(p.name)).join(' ') === words(low(d.name)).join(' ') && low(p.email) !== low(d.email));
    if (same) out.push({ kind: 'name', email: same.email });
  }
  if (part === 'roles') {
    if (d.roles.includes('vetting') && d.roles.includes('money')) out.push({ kind: 'both' });
    if (d.roles.includes('admin') && !lonely) out.push({ kind: 'admin' });
  }
  if (part === 'where') {
    if (d.countries.includes(EVERY_COUNTRY) && !lonely) out.push({ kind: 'every' });
    const codes = d.countries.filter((c) => lists.shut?.includes(c));
    if (codes.length) out.push({ kind: 'shut', codes });
  }
  return out;
}
export const allDoubts = (d: Asked, lists: Pick<StaffLists, 'items' | 'shut'>, lonely: boolean): Doubt[] => (['who', 'roles', 'where'] as const).flatMap((p) => doubtsIn(p, d, lists, lonely));
/** What was found, as one word to keep beside it: whoever looked, looked at exactly this. */
export const doubtKey = (found: readonly Doubt[]): string => JSON.stringify(found);

/** What has to be otherwise before it can be asked for. */
export type Stop = { kind: 'name' } | { kind: 'email' } | { kind: 'staff'; name: string; id: string } | { kind: 'asked'; id: string } | { kind: 'from' };
export function stopIn(d: NewcomerDraft, lists: Pick<StaffLists, 'items' | 'waiting'>): Stop | null {
  if (d.name.trim().length < 2) return { kind: 'name' };
  if (!EMAIL.test(d.email.trim())) return { kind: 'email' };
  const on = lists.items.find((p) => low(p.email) === low(d.email));
  if (on) return { kind: 'staff', name: on.name, id: on.operatorId };
  const waits = lists.waiting.find((p) => !p.kind && low(p.email) === low(d.email));
  if (waits) return { kind: 'asked', id: waits.proposalId };
  return d.from.trim().length < 10 ? { kind: 'from' } : null;
}

/* ------------------------------------------------------------------------------------------- the second person -- */

/** Whether somebody who works in these countries may give others: the server's `mayGrant`. */
export const reaches = (held: readonly string[] | undefined, countries: readonly string[]): boolean => holdsEvery(held) || (!countries.includes(EVERY_COUNTRY) && countries.every((c) => held!.includes(c)));

/** Who could say yes to it: administration, working in the countries asked, a password of their own, and not the one who asks. */
export function secondsFor(people: readonly StaffRow[], askerId: string | undefined, countries: readonly string[]): StaffRow[] {
  return people.filter((p) => p.operatorId !== askerId && !p.passwordLinkUntil && rolesOf(p.roles).includes('admin') && reaches(p.countries, countries));
}
/** Nobody else could be the second person for everything whoever asks may ask: the setup key has to, every time. */
export const isLonely = (people: readonly StaffRow[], me: Pick<StaffRow, 'operatorId' | 'countries'> | null): boolean => Boolean(me) && !secondsFor(people, me!.operatorId, me!.countries ?? [EVERY_COUNTRY]).length;

/* ------------------------------------------------------------------------------------------------ what they see -- */

/** The pages of the console these roles open, in the order of its menu. */
export const pagesOf = (roles: readonly StaffRole[]): Screen[] => (roles.length ? NAV_GROUPS.flatMap((g) => g.screens).filter((s) => offered(s, roles)) : []);
/** Who holds it now. */
export const holdersOf = (people: readonly StaffRow[], role: StaffRole): string[] => people.filter((p) => rolesOf(p.roles).includes(role)).map((p) => p.name);

/* --------------------------------------------------------------------------------------------- where it stands -- */

/** One new colleague, wherever they are on the way: asked for, given back, or on the list. Found by the request or by the account. */
export interface Newcomer {
  waiting?: StaffWaiting;
  person?: StaffRow;
  back?: StaffGivenBack;
}
export function newcomerOf(lists: StaffLists, id: string | undefined): Newcomer | null {
  if (!id) return null;
  const person = lists.items.find((p) => p.operatorId === id || p.proposalId === id);
  if (person) return { person };
  const waiting = lists.waiting.find((p) => !p.kind && p.proposalId === id);
  if (waiting) return { waiting };
  const back = lists.givenBack.find((p) => p.proposalId === id);
  return back ? { back } : null;
}

/** When they first came in. An account from before that was kept has only when it was last seen. */
export const cameIn = (p: Pick<StaffRow, 'firstInAt' | 'lastSeenAt'>): string | undefined => p.firstInAt ?? p.lastSeenAt;
/** The link in the email opens nothing now: its two days passed, or the code was typed wrong too often. */
export const linkDead = (p: Pick<StaffRow, 'passwordLinkUntil' | 'joinCodeSpent'>, now: number = Date.now()): boolean => Boolean(p.passwordLinkUntil) && (Boolean(p.joinCodeSpent) || Date.parse(p.passwordLinkUntil!) <= now);

/** Somebody who came in less than two weeks ago, the time they have for their lessons: the list still goes to their last step. */
export const justIn = (p: Pick<StaffRow, 'proposalId' | 'firstInAt'>, now: number = Date.now()): boolean => Boolean(p.proposalId && p.firstInAt) && now - Date.parse(p.firstInAt!) < 14 * 86_400_000;

/** The lessons that are still asked of them. */
export const stillToPass = (cells: readonly BoardCell[]): BoardCell[] => cells.filter((c) => c.required && c.state !== 'passed');

/**
 * What the lessons do to somebody with these roles. `shut`: the roles whose pages stay closed until the lesson is passed (vetting and money,
 * as the server's staff gate); `days`: those with two weeks for it. Only a lesson that was released asks anything of anybody: `none` when
 * nothing is released for them. `heads`, the released ones, null while they are not read: then it is said as it will be.
 */
export function lessonsFor(roles: readonly StaffRole[], heads: ReadonlyArray<{ id: string; staffRole?: string }> | null, cells: readonly BoardCell[] | null): { shut: StaffRole[]; days: StaffRole[]; none: boolean } {
  const passed = (id: string) => Boolean(cells?.some((c) => c.moduleId === id && c.state === 'passed'));
  const asks = (...of: string[]) => !heads || heads.some((h) => of.includes(h.staffRole ?? '') && !passed(h.id));
  return {
    shut: roles.filter((r) => (r === 'vetting' || r === 'money') && asks(r)),
    days: roles.filter((r) => (r === 'support' || r === 'admin') && asks(r, 'everyone')),
    none: Boolean(heads) && !heads!.some((h) => h.staffRole === 'everyone' || roles.includes(h.staffRole as StaffRole)),
  };
}

const looked = (part: Part, d: NewcomerDraft, lists: StaffLists, lonely: boolean): boolean => {
  const found = doubtsIn(part, d, lists, lonely);
  return !found.length || d.looked[part] === doubtKey(found);
};
export function partReady(part: Part, d: NewcomerDraft, lists: StaffLists, lonely: boolean): boolean {
  if (part === 'who') return !stopIn(d, lists) && looked(part, d, lists, lonely);
  return (part === 'roles' ? d.roles : d.countries).length > 0 && looked(part, d, lists, lonely);
}
/** The first part that is not there yet; none: it can be asked for. */
export const firstOpen = (d: NewcomerDraft, lists: StaffLists, lonely: boolean): Part | null => (['who', 'roles', 'where'] as const).find((p) => !partReady(p, d, lists, lonely)) ?? null;

/** Where each step stands. `lessons`: what the training list says of them, null while it is not known. */
export function staffSteps(n: Newcomer | null, d: NewcomerDraft | null, lists: StaffLists, lonely: boolean, lessons: readonly BoardCell[] | null = null, now: number = Date.now()): Array<{ key: StaffStep; state: StepState }> {
  const row = (...states: StepState[]) => STAFF_STEPS.map((key, i) => ({ key, state: states[i] }));
  if (n?.person) {
    if (cameIn(n.person)) return row('done', 'done', 'done', 'done', 'done', !lessons ? 'now' : stillToPass(lessons).length ? 'waits' : 'done');
    return row('done', 'done', 'done', 'done', linkDead(n.person, now) || n.person.joinCode ? 'now' : 'waits', 'todo');
  }
  if (n?.waiting) return row('done', 'done', 'done', n.waiting.mine ? 'waits' : 'now', 'todo', 'todo');
  const open = d ? firstOpen(d, lists, lonely) : 'who';
  const at = open ? STAFF_STEPS.indexOf(open) : 3;
  // A later part can be filled in before an earlier one: what is there is there.
  return STAFF_STEPS.map((key, i) => ({ key, state: i === at ? 'now' : i > 2 || !d ? 'todo' : partReady(key as Part, d, lists, lonely) ? 'done' : 'todo' }));
}

export function staffStepToOpen(n: Newcomer | null, d: NewcomerDraft | null, lists: StaffLists, lonely: boolean): StaffStep {
  if (n?.person) return cameIn(n.person) ? 'learn' : 'come';
  if (n?.waiting) return 'second';
  // Given back: what the colleague wrote is read before anything is changed.
  if (n?.back || !d) return 'who';
  return firstOpen(d, lists, lonely) ?? 'second';
}
