/**
 * 2026-12-30 — WHERE A SELLER IS PAID, READ FROM WHAT THEY TYPED (the owner: "if iban would work, can you mention that"). One box holds a wallet's
 * number, a bank's account number or an IBAN, with a name beside it where the seller put one. From it: whether it is an IBAN and is typed right,
 * how it is shown (an IBAN in fours, as a bank writes it), what a buyer copies into their payment app, and the name that app must show.
 *
 * The server refuses a mistyped IBAN in the same way (backend/src/foundation/payouts/iban.ts `ibanIn`); payTo.test.ts holds the countries and the
 * cases of the two together.
 */

/** The SEPA countries and how long their IBAN is (the server's SEPA_IBAN_LENGTH). */
export const IBAN_LENGTH: Readonly<Record<string, number>> = {
  AD: 24, AT: 20, BE: 16, BG: 22, CH: 21, CY: 28, CZ: 24, DE: 22, DK: 18, EE: 20, ES: 24, FI: 18, FR: 27, GB: 22, GI: 23,
  GR: 27, HR: 21, HU: 28, IE: 22, IS: 26, IT: 27, LI: 21, LT: 20, LU: 20, LV: 21, MC: 27, MT: 31, NL: 18, NO: 15, PL: 28,
  PT: 25, RO: 24, SE: 24, SI: 19, SK: 24, SM: 27, VA: 22,
};

/** The two check digits (ISO 7064, 97-10): 1 where every character is right. */
function checked(iban: string): boolean {
  let rest = 0;
  for (const c of iban.slice(4) + iban.slice(0, 4)) for (const d of /\d/.test(c) ? c : String(c.charCodeAt(0) - 55)) rest = (rest * 10 + Number(d)) % 97;
  return rest === 1;
}

/** The IBAN in what was typed and what stands beside it; `wrong` where it begins as one and a character is mistyped; undefined where there is none. */
export function ibanIn(typed: string): { iban: string; rest: string } | 'wrong' | undefined {
  // No look-behind in the pattern: a phone of a few years ago cannot read one, and the whole file would fail on it.
  const start = /[A-Za-z]{2}\d{2}(?=[\s-]?[A-Za-z0-9])/g;
  for (let m = start.exec(typed); m; m = start.exec(typed)) {
    const length = IBAN_LENGTH[m[0].slice(0, 2).toUpperCase()];
    if (!length || /[A-Za-z0-9]/.test(typed[m.index - 1] ?? '')) continue;
    let iban = '';
    let end = m.index;
    while (end < typed.length && iban.length < length && /[A-Za-z0-9\s-]/.test(typed[end]!)) {
      if (/[A-Za-z0-9]/.test(typed[end]!)) iban += typed[end]!.toUpperCase();
      end += 1;
    }
    if (iban.length === length && !/[A-Za-z0-9]/.test(typed[end] ?? '') && checked(iban)) {
      const rest = `${typed.slice(0, m.index).replace(/\bIBAN\b\s*:?\s*$/i, '')} ${typed.slice(end)}`.replace(/\s+/g, ' ').replace(/^[\s,;:·.-]+|[\s,;:·-]+$/g, '');
      return { iban, rest };
    }
    // “No12345678” is a number, and not the start of an account in Norway.
    if (!m[0].startsWith('No') && (iban.match(/\d/g) ?? []).length >= 8) return 'wrong';
  }
  return undefined;
}

/** In fours: `NL91 ABNA 0417 1643 00`. */
export const inFours = (iban: string): string => iban.replace(/(.{4})(?=.)/g, '$1 ');

/**
 * 2026-12-31 — THE NAME IN A PAYMENT CODE, where it carries one: the bank card schemes' own layout (field 59), the euro banks' (line 6) and
 * India's link (pn). Read on the phone the code was scanned with, so the seller sees whom it pays before it is saved: the server gives a kept
 * code back to nobody but the buyer who has to pay. The server reads it the same way (backend pay-code.ts).
 */
export function payeeIn(code: string): string | undefined {
  let name: string | null | undefined;
  if (/^BCD\r?\n/.test(code)) name = code.split(/\r?\n/)[5];
  else if (/^upi:/i.test(code)) name = new URLSearchParams(code.slice(code.indexOf('?') + 1)).get('pn');
  else if (/^0002\d\d/.test(code)) {
    for (let i = 0; i < code.length && !name; ) {
      const size = Number(code.slice(i + 2, i + 4));
      if (!/^\d{4}$/.test(code.slice(i, i + 4))) break;
      if (code.slice(i, i + 2) === '59' && code.length >= i + 4 + size) name = code.slice(i + 4, i + 4 + size);
      i += 4 + size;
    }
  }
  return name?.replace(/\s+/g, ' ').trim().slice(0, 80) || undefined;
}

export interface PayToSaid {
  /** What is shown large. */
  shown: string;
  /** What a payment app takes: the IBAN or the number alone, with no spaces and no words. */
  copy: string;
  /** The name on the account, where an IBAN has one beside it: the buyer's bank asks for it, and compares. */
  name?: string;
}
export function payToSaid(typed: string): PayToSaid {
  const found = ibanIn(typed);
  if (found && found !== 'wrong') return { shown: inFours(found.iban), copy: found.iban, ...(found.rest ? { name: found.rest } : {}) };
  // “Telebirr 0911 234 567” is copied as the number alone, where there is one number in it and no other.
  const numbers = (typed.match(/\+?\d[\d\s().-]*\d/g) ?? []).map((n) => n.replace(/[^\d+]/g, '')).filter((n) => n.replace('+', '').length >= 5);
  return { shown: typed, copy: numbers.length === 1 ? numbers[0]! : typed.trim() };
}

/** An IBAN with the name on the account, as the one box keeps them. */
export const withName = (iban: string, name: string): string => [inFours(iban), name.trim()].filter(Boolean).join(', ');
