/**
 * 2026-12-28 — A COMPUTER THAT IS SOMEBODY ELSE'S, connected from the phone for one time (shared/account/ComputerSignIn.tsx): its owner did not
 * tick "this computer is mine". The Cookies page says that nothing but the sign-in is kept there — and the copy of what the app last showed
 * (readcache.ts) stayed behind in it after signing out, and so did the address signed in with. Noted in this tab alone, and gone with it.
 */
const KEY = 'sbg.borrowed';

export function noteBorrowed(borrowed: boolean): void {
  try {
    if (borrowed) globalThis.sessionStorage?.setItem(KEY, '1');
    else globalThis.sessionStorage?.removeItem(KEY);
  } catch {
    /* no storage: nothing is kept there either way */
  }
}

export function isBorrowed(): boolean {
  try {
    return globalThis.sessionStorage?.getItem(KEY) === '1';
  } catch {
    return false;
  }
}
