/**
 * 2026-12-29 — A MEMBER OF OUR STAFF LOOKING ALONG (backend foundation/auth/looking-along.ts). The console opens this app with a code
 * after the `#` of the address, which reaches no server and no log: taken once, and gone from the address before anything is asked.
 *
 * What the look keeps stays in this tab (sessionStorage), beside the session it opens: nothing is written to the computer, so the
 * Partner app of anybody who signs in here on their own is as it was. Imports nothing of the app: main.tsx asks it first.
 */
const HERE = 'sbg:partner:look';
const CODE = /^#look=(pl_[A-Za-z0-9_-]{20,90})$/;

/** The code in the address, taken out of it. Null where there is none. */
export function takeLookCode(): string | null {
  if (typeof location === 'undefined') return null;
  const code = CODE.exec(location.hash)?.[1];
  if (!code) return null;
  try {
    history.replaceState(null, '', location.pathname + location.search);
    globalThis.sessionStorage?.setItem(HERE, '1');
  } catch {
    /* a tab that keeps nothing asks for the console again after a reload */
  }
  return code;
}

/** Is this tab one that was opened to look along? */
export function looksHere(): boolean {
  if (typeof location !== 'undefined' && CODE.test(location.hash)) return true;
  try {
    return globalThis.sessionStorage?.getItem(HERE) === '1';
  } catch {
    return false;
  }
}

/** Somebody wants to sign in here themselves: this tab is the app's again. */
export function leaveLook(): void {
  try {
    globalThis.sessionStorage?.removeItem(HERE);
  } catch {
    /* nothing was kept */
  }
}
