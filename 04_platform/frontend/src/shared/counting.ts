/**
 * 2026-12-27 — "HELP IMPROVE THE APP": WHETHER THIS PHONE OR COMPUTER IS COUNTED (slice 3 of analytics.html).
 *
 * The server counts which steps of our apps are refused, and why, without a name, a number or an account (backend use-days.types.ts). The person
 * decides here whether theirs are among them. Once it is off, every request says so, and the server counts nothing of it: one choice for every
 * SeeBuyGet app in this browser, signed in or not, because they are one site. It is kept in the browser and nowhere else — an account that
 * remembered it would be a record of a person made by the very thing that promises none.
 *
 * ON UNLESS TURNED OFF, except where the browser itself asks websites to leave its reader alone (Global Privacy Control): then off until they turn
 * it on. A browser that keeps nothing is read as that request, or as on.
 */

/** What every request says once it is off. The server reads it in use-days.middleware.ts. */
export const COUNT_HEADER = 'x-sbg-count';
const KEY = 'sbg.count.v1';

/** A choice this browser would not keep: it holds until the page is closed. */
let unkept: 'on' | 'off' | null = null;
const listeners = new Set<() => void>();

/** What they chose here, or nothing yet. */
function chosen(): 'on' | 'off' | null {
  if (unkept) return unkept;
  try {
    const kept = globalThis.localStorage?.getItem(KEY);
    return kept === 'on' || kept === 'off' ? kept : null;
  } catch {
    return null;
  }
}

/** The browser's own request not to be followed. */
export function browserAsksNot(): boolean {
  return (globalThis.navigator as { globalPrivacyControl?: boolean } | undefined)?.globalPrivacyControl === true;
}

/** Whether this phone or computer is counted. */
export function countedHere(): boolean {
  const c = chosen();
  return c ? c === 'on' : !browserAsksNot();
}

/** False where the browser keeps nothing: the choice then holds until the page is closed, and the screen says so. */
export function setCountedHere(on: boolean): boolean {
  const now = on ? 'on' : 'off';
  unkept = null;
  try {
    globalThis.localStorage?.setItem(KEY, now);
  } catch {
    /* read back below */
  }
  if (chosen() !== now) unkept = now;
  for (const fn of [...listeners]) fn();
  return !unkept;
}

export function onCounted(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** On every call, with the reader's language (lib/sbg/client.ts `readerHeaders`): nothing while it is on. */
export function countHeader(): Record<string, string> {
  return countedHere() ? {} : { [COUNT_HEADER]: 'off' };
}
