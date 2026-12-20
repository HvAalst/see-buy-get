import { createHash, timingSafeEqual } from 'crypto';

/**
 * 2026-12-20 — A TESTER'S SIGN-IN CODE, MADE IN THE CONSOLE (the owner: "In the console I want to be able to manually add phone
 * numbers. They will be from the testers that are selected. I also write the otp so it can be texted manually through WhatsApp.
 * After that they set their own pin.").
 *
 * Staff make a six-digit code for a number on a country's test list; the console shows it once, and staff send it to the tester
 * themselves (WhatsApp). The tester then signs up in their app as everybody does: their number, the code, their own PIN.
 * Kept only as a salted fingerprint, never the code. Good for TESTER_CODE_HOURS, for a number with no account only (it makes an
 * account, never opens one), and gone once the number is taken off the list. Asked for again, a new code replaces the old one.
 */
export const TESTER_CODE_HOURS = 72;

export interface TesterCodeHeld {
  salt: string;
  digest: string;
}

export function testerDigest(salt: string, code: string): string {
  return createHash('sha256').update(`${salt}:${code}`).digest('hex');
}

/** Whether a typed code is the one made, compared in constant time. */
export function testerCodeMatches(held: TesterCodeHeld, typed: string): boolean {
  const a = Buffer.from(testerDigest(held.salt, (typed ?? '').trim()), 'hex');
  const b = Buffer.from(held.digest, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}
