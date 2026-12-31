import type { ComputerSignedIn } from './computers';

/*
 * 2026-12-31 — A COMPUTER CONNECTED FOR THE STORE APP BY A PAGE THAT IS NOT IT (the owner: "I would rather that it opened with the QR sign in"): the
 * page about selling (/store) shows the code too, and what the phone's yes brings has to reach the Store app, which is another page of this site.
 * And the Store app has two kinds of store (vendor/app.tsx), each with its own half that takes its own sign-in.
 *
 * Left in this tab alone, for a minute, and taken out as it is read: the tab's own storage is where every app keeps its session, and nothing of it
 * stands in an address, where a history would keep it.
 */
const KEY = 'sbg.store-signin';
const MINUTE = 60_000;

/** The store of somebody who sells in a chat, by what the server handed over: they have their phone and PIN, and no email of a store. */
export const isSellerSignIn = (c: ComputerSignedIn): boolean => c.signIn.seller === true;

/** False where this browser keeps nothing: then nobody is sent on, as they would arrive signed out. */
export function leaveStoreSignIn(c: ComputerSignedIn, now: number = Date.now()): boolean {
  try {
    globalThis.sessionStorage.setItem(KEY, JSON.stringify({ at: now, c }));
    return true;
  } catch {
    return false;
  }
}

function read(now: number): ComputerSignedIn | null {
  try {
    const kept = JSON.parse(globalThis.sessionStorage?.getItem(KEY) ?? 'null') as { at: number; c: ComputerSignedIn } | null;
    return kept?.c?.signIn && now - kept.at < MINUTE ? kept.c : null;
  } catch {
    return null;
  }
}

/** Which half of the Store app it is for, without taking it. */
export function storeSignInFor(now: number = Date.now()): 'seller' | 'store' | null {
  const c = read(now);
  return c ? (isSellerSignIn(c) ? 'seller' : 'store') : null;
}

/** Taken, once: by the half it is for, and by no other. */
export function takeStoreSignIn(who: 'seller' | 'store', now: number = Date.now()): ComputerSignedIn | null {
  const c = read(now);
  if (c && isSellerSignIn(c) !== (who === 'seller')) return null;
  try {
    globalThis.sessionStorage?.removeItem(KEY);
  } catch {
    /* nothing is kept here */
  }
  return c;
}
