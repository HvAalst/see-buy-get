import { randomInt } from 'crypto';

/** No 0/O, 1/I/L: a code is read off a phone and typed into a laptop. 31^10 is far beyond guessing in 5 an hour. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 10;

/** A code two companies find each other by: a contract's, or an invitation's. */
export function newLinkCode(): string {
  return Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
}

/** Typed by a person: spaces, dashes and lower case are forgiven. */
export function normaliseLinkCode(raw: string): string {
  return (raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Shown in two halves so it can be read aloud: ABCDE-FGHJK. */
export function formatLinkCode(code: string): string {
  return `${code.slice(0, 5)}-${code.slice(5)}`;
}
