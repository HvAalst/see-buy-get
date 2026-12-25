import type { SbgError } from '../lib/sbg';

/**
 * 2026-12-05 — AN ID NUMBER, NEVER A DUTCH CITIZEN SERVICE NUMBER (the owner: "In the Netherlands it is recommended not to
 * share bsn as it is used for identity fraud. The use of id in combination with names should be minimum for public use in
 * fact"). A company may use the BSN only where a law prescribes it (UAVG art. 46), so the server refuses a number shaped like
 * one for a registration in the Netherlands (backend id-numbers.ts). This says so where the number is typed, and where a
 * photo of an ID is taken, so nobody types or photographs their BSN to find out.
 *
 * Which countries is the server's to say (GET national-rules/asked → noBsn, read with the fiscal codes: fiscalAsked.ts); a
 * screen keeps no list. Until the server has answered, the law as written: the Netherlands, the one country these words are
 * written for (a nation's rules stay national: the words name the BSN, so they are the Netherlands' alone).
 */
const WRITTEN_FOR: readonly string[] = ['NL'];
let askedNow: ReadonlySet<string> | null = null;

/** The server's list, as national-rules/asked gave it; `null` forgets it (a test). */
export function setNoBsn(list: readonly string[] | null): void {
  askedNow = list === null ? null : new Set(list.filter((c) => typeof c === 'string').map((c) => c.trim().toUpperCase()));
}

/** Whether a registration in this country is never given a BSN — said under its ID number field and its ID photos. */
export function noBsnIn(country: string | null | undefined): boolean {
  const c = (country ?? '').trim().toUpperCase();
  if (!c || !WRITTEN_FOR.includes(c)) return false;
  return askedNow === null || askedNow.has(c);
}

/** Nine digits (or eight, written without the leading zero) that pass the BSN's eleven-test — the server's own test. */
export function looksLikeBsn(raw: string | null | undefined): boolean {
  const digits = (raw ?? '').replace(/[\s.-]/g, '');
  if (!/^\d{8,9}$/.test(digits)) return false;
  const n = digits.padStart(9, '0');
  if (/^0+$/.test(n)) return false;
  let sum = -Number(n[8]);
  for (let i = 0; i < 8; i += 1) sum += Number(n[i]) * (9 - i);
  return sum % 11 === 0;
}

/** The server refused the number as a BSN: the screen asks whether it is a card or passport from another country. */
export function bsnRefused(error: SbgError | null | undefined): boolean {
  return Boolean(error && error.code === 'INVALID_INPUT' && error.params?.bsn === true);
}

/**
 * 2026-12-25 — A NUMBER NO ID CARD OR PASSPORT CARRIES (the owner: "I typed 11 for my national id and I was able to move on …
 * a number like that should be rejected. Tell me common practice without becoming bureaucratic"). Common practice is a light
 * check where the number is typed, and the real check against the photograph of the document afterwards, by a person. The
 * screen stops a slip or a filler; it does not pretend to know every country's format — a format guessed wrong sends away
 * somebody holding a real card. So: at least five letters and digits (the shortest numbers in use), a digit among them (a
 * name typed in the wrong box has none), and not one character repeated. Spaces, dots, dashes and strokes are how people
 * write a number, never part of it. The server holds the floor at every door (backend id-numbers.ts), without the digit rule.
 */
export const ID_NUMBER_LEAST = 5;

export function idNumberUnlikely(raw: string | null | undefined): boolean {
  const typed = [...(raw ?? '').replace(/[^\p{L}\p{N}]/gu, '')];
  if (!typed.length) return false; // nothing typed yet is another sentence's to say
  return typed.length < ID_NUMBER_LEAST || !typed.some((c) => /\p{N}/u.test(c)) || new Set(typed).size < 2;
}
