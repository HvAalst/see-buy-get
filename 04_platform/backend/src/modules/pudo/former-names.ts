import { rowMatches } from './list-page.interceptor';
import { refused } from './notice-words/refuse';
import { day, said, type Shown } from './notice-words/say';
import type { NoticeKey } from './notice-words/catalog';

/**
 * 2026-12-09 — A RENAMED SHOP OR HUB IS STILL FOUND BY ITS FORMER NAME, FOR 90 DAYS (P3; settled by common practice: a business
 * that changes its name is listed "formerly …" for a while, so whoever knew it by the old sign still finds it). Within the 90 days
 * a search for the former name finds it, and every list shows its CURRENT name first with "formerly …" beside it; after them the
 * former name finds nothing. The history of its names stays on its record (formerNames), the last ten.
 *
 * 2026-12-09 — ONCE EVERY 30 DAYS (the coordinator, settled by common practice: marketplaces limit renames, so a name cannot shed
 * its reviews): a rename less than 30 days after the last is refused with the day it may be made. A NAME REFUSED BY STAFF
 * (moderation, the platform's own act — never typing a name for the place, S2): the place goes back to its previous name at once,
 * is told why, and its next rename does not wait the 30 days; the refused name is never found by.
 */
export const FORMER_NAME_DAYS = 90;
export const FORMER_NAMES_KEPT = 10;
export const RENAME_EVERY_DAYS = 30;
export const NAME_REASON_MAX = 500;
const DAY_MS = 86_400_000;

/** A name the place was known by, and when it stopped being its name. */
export interface FormerName {
  name: string;
  /** When the place took its next name: the former name is found for FORMER_NAME_DAYS after this. */
  until: string;
}

/** A name SeeBuyGet staff refused: which, why (the place reads it) and when. Never who: that is in the staff history. */
export interface NameRefused {
  name: string;
  reason: string;
  at: string;
}

/** A shop (shopName) or a hub (name), with its history. */
type Named = { shopName?: string; name?: string; formerNames?: FormerName[]; nameRefused?: NameRefused };

/** Its name now. */
export function nameOf(x: Named): string {
  return x.shopName ?? x.name ?? '';
}

/** The former names still found today, the latest first. Never the current name. */
export function formerNamesNow(x: Named, now = Date.now()): string[] {
  const out: string[] = [];
  const current = nameOf(x);
  for (const f of [...(x.formerNames ?? [])].sort((a, b) => b.until.localeCompare(a.until))) {
    const at = Date.parse(f.until);
    if (!Number.isFinite(at) || now - at > FORMER_NAME_DAYS * DAY_MS) continue;
    if (f.name === current || out.includes(f.name)) continue;
    out.push(f.name);
  }
  return out;
}

/** The one former name shown beside the current one ("formerly …"): the latest still found. */
export function formerlyOf(x: Named, now = Date.now()): { formerly: string } | Record<string, never> {
  const [latest] = formerNamesNow(x, now);
  return latest ? { formerly: latest } : {};
}

/** Whether what was typed finds it: by its current name, or by a former name within its 90 days. */
export function shopNameMatches(x: Named, typed: string, now = Date.now()): boolean {
  if (rowMatches({ name: nameOf(x) }, typed)) return true;
  return formerNamesNow(x, now).some((name) => rowMatches({ name }, typed));
}

/** The history after a rename: the name left behind added, the new name taken out (an old name may be taken back), the last ten. */
export function afterRename(x: Named, next: string, at: string): FormerName[] {
  const current = nameOf(x);
  const kept = (x.formerNames ?? []).filter((f) => f.name !== next && f.name !== current);
  return [{ name: current, until: at }, ...kept].slice(0, FORMER_NAMES_KEPT);
}

/** When the next rename may be made (ms), or undefined: now. Never waits after a name staff refused, nor before a first rename. */
export function nextRenameAt(x: Named, now = Date.now()): number | undefined {
  if (x.nameRefused) return undefined;
  const last = (x.formerNames ?? []).reduce((n, f) => Math.max(n, Date.parse(f.until) || 0), 0);
  if (!last) return undefined;
  const from = last + RENAME_EVERY_DAYS * DAY_MS;
  return from > now ? from : undefined;
}

/** A day as the reader reads it: "9 Jan 2027" in English, the reader's own form elsewhere. */
export function daySaid(ms: number): Shown {
  const d = new Date(ms);
  const en = `${d.getUTCDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return day(en, d.toISOString().slice(0, 10));
}

/** What the place reads of its name beside it: from when it may rename, and the name staff refused with why. */
export function renameStanding(x: Named, now = Date.now()): { renameFrom?: string; nameRefused?: NameRefused } {
  const from = nextRenameAt(x, now);
  return { ...(from ? { renameFrom: new Date(from).toISOString() } : {}), ...(x.nameRefused ? { nameRefused: x.nameRefused } : {}) };
}

/**
 * The new name, tidied and checked before anything is written: too short, the name staff refused, or too soon after the last
 * rename is refused. The same name again comes back unchanged: the caller writes nothing.
 */
export function renameChecked(x: Named, typed: string, tooShort: NoticeKey, now = Date.now()): string {
  const next = (typed ?? '').trim().replace(/\s+/g, ' ');
  if (next.length < 2) throw refused('FIELD_REQUIRED', said(tooShort), { field: 'name' });
  if (next === nameOf(x)) return next;
  if (x.nameRefused && next.toLowerCase() === x.nameRefused.name.toLowerCase()) throw refused('INVALID_INPUT', said('refuse.rename.thatNameWasRefused'), { field: 'name' });
  const from = nextRenameAt(x, now);
  if (from) throw refused('INVALID_STATE', said('refuse.rename.notBefore', { day: daySaid(from) }), { reason: 'rename_too_soon', from: new Date(from).toISOString() });
  return next;
}

/** What a rename writes: the history, and the refused name let go (its free rename used). */
export function renamedTo(x: Named, next: string, now = Date.now()): { formerNames: FormerName[] } {
  return { formerNames: afterRename(x, next, new Date(now).toISOString()) };
}

/**
 * STAFF REFUSE THE NAME (moderation): the place goes back to the name before it, at once — that name is its own again, so it
 * leaves the history; the refused name is never added to it, so nobody finds the place by it. Refused before anything is
 * written: no reason, or no earlier name (the name it signed up with was checked with its papers).
 */
export function nameRefusedBack(x: Named, reason: string | undefined, now = Date.now()): { previous: string; formerNames: FormerName[]; nameRefused: NameRefused } {
  const why = reason?.trim()?.slice(0, NAME_REASON_MAX);
  if (!why) throw refused('REASON_REQUIRED', said('refuse.rename.refuseNeedsWhy'));
  const history = [...(x.formerNames ?? [])].sort((a, b) => b.until.localeCompare(a.until));
  const [previous, ...rest] = history;
  if (!previous) throw refused('INVALID_STATE', said('refuse.rename.noEarlierName', { name: nameOf(x) }));
  return { previous: previous.name, formerNames: rest, nameRefused: { name: nameOf(x), reason: why, at: new Date(now).toISOString() } };
}
