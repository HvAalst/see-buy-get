import { createHmac } from 'crypto';
import { normalizePhone } from '../../foundation/identity/phone';
import { ibanIn } from '../../foundation/payouts/iban';
import { deploymentSecret } from '../../foundation/runtime/secrets';

/**
 * 2026-12-31 — A SELLER'S ACCOUNT, WITHOUT THE ACCOUNT (the owner: "when we would be hacked and the data is on the street, do we keep these two
 * together visible"). What a seller typed about where buyers pay them is read back to nobody but the buyer who has to pay it. Two things
 * are made from it: its last four characters, which the seller knows it by, and a keyed print, which tells that two accounts are the
 * same one and nothing about either.
 */

/** The digits of Arabic script as 0-9: somebody types their own number the way their phone writes it. */
const westernDigits = (s: string): string => s.replace(/[٠-٩۰-۹]/g, (d) => String((d.codePointAt(0)! & 0xf) % 10));

/** The number in what was typed: an IBAN, or the longest row of digits. "Paybill 247247, account 0712 345 678" is the account. */
function numberIn(payTo: string): { iban?: string; number?: string } {
  const text = westernDigits(payTo);
  const read = ibanIn(text);
  if (read && read !== 'wrong') return { iban: read.iban };
  const rows = [...text.matchAll(/\+?\d(?:[\s().-]{0,2}\d)*/g)].map((m) => m[0]);
  const digits = (s: string): number => s.replace(/\D/g, '').length;
  const longest = rows.sort((a, b) => digits(b) - digits(a))[0];
  return longest ? { number: longest } : {};
}

/** The last four letters or digits of the account. A name somebody is paid on, without a number, gives its own last four. */
export function accountEnds(payTo: string): string {
  const { iban, number } = numberIn(payTo);
  const plain = iban ?? (number && number.replace(/\D/g, '').length >= 4 ? number.replace(/\D/g, '') : payTo.replace(/[^\p{L}\p{N}]/gu, ''));
  return [...plain].slice(-4).join('');
}

/** Fewer digits than this is a till or a bank's own short number, which many people are paid through. */
const DIGITS_LEAST = 7;
const PEPPER = deploymentSecret('GLOS_IDENTITY_PEPPER', 'glos-dev-identity-pepper-change-me');
const print = (kind: string, value: string): string => createHmac('sha256', PEPPER).update(`seller-account:${kind}:${value}`).digest('hex');

/** The keyed prints of an account: of its number, however it was typed and whatever name stands beside it, and of its QR code. */
export function accountPrints(w: { payTo?: string; code?: string }, dialCode: string | undefined): string[] {
  const { iban, number } = numberIn(w.payTo ?? '');
  const full = number && number.replace(/\D/g, '').length >= DIGITS_LEAST ? normalizePhone(number, dialCode ?? '+') : undefined;
  // The euro banks' code holds the IBAN itself: the same account, given as a code this time.
  const inCode = /^BCD\r?\n/.test(w.code ?? '') ? numberIn(w.code!.split(/\r?\n/)[6] ?? '').iban : undefined;
  return [...new Set([...(iban ? [print('iban', iban)] : full ? [print('number', full)] : []), ...(inCode ? [print('iban', inCode)] : []), ...(w.code ? [print('code', w.code.trim())] : [])])];
}
