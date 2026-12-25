import { ruleAsked, type NationalRuleId } from '../../foundation/national-rules/national-rules';
import { countryOfSite } from './country';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/**
 * 2026-12-05 — AN ID NUMBER, AS FAR AS A COUNTRY'S LAW LETS A COMPANY ASK FOR ONE (the owner: "In the Netherlands it is
 * recommended not to share bsn as it is used for identity fraud. The use of id in combination with names should be minimum
 * for public use in fact").
 *
 * In the Netherlands a company may use the citizen service number (BSN) only where a law prescribes it (UAVG art. 46), and
 * no law prescribes it for this network: a Dutch driver, shop owner or fleet owner gives the number of their ID card or
 * passport, never their BSN. Asked for a "national ID", a Dutch person will often type the BSN, so a number shaped like
 * one is refused BEFORE anything is done with it (fingerprinted, compared, kept), unless the person says it is the number
 * of a card or passport from another country: nine digits from abroad pass the BSN's eleven-test one time in eleven.
 *
 * This is the rule's own file (rule-national-regulations-apart-and-holdable): the general flow calls `refuseBsn` with the
 * country of the registration and knows no country by name. A Dutch document number starts with two letters, so a BSN
 * can never be one.
 */
const NO_BSN_RULE_OF: Readonly<Record<string, NationalRuleId>> = { NL: 'nl-no-bsn' };

/** Nine digits (or eight, written without the leading zero) that pass the BSN's eleven-test, spaces, dots and dashes aside. */
export function looksLikeBsn(raw: string | undefined): boolean {
  const digits = (raw ?? '').replace(/[\s.-]/g, '');
  if (!/^\d{8,9}$/.test(digits)) return false;
  const n = digits.padStart(9, '0');
  if (/^0+$/.test(n)) return false;
  let sum = -Number(n[8]);
  for (let i = 0; i < 8; i += 1) sum += Number(n[i]) * (9 - i);
  return sum % 11 === 0;
}

/** Whether a BSN may not be typed, read or kept for a registration in this country now. */
/**
 * 2026-12-25 — A NUMBER NO ID CARD OR PASSPORT CARRIES (the owner: "I typed 11 for my national id and I was able to move on …
 * a number like that should be rejected. Tell me common practice without becoming bureaucratic"). Common practice is a light
 * check where the number comes in, and the real check against the photograph of the document afterwards, by a person. So this
 * is a floor and not a format: at least five letters and digits — the shortest numbers in use — and not one character
 * repeated. Spaces, dots, dashes and strokes are how people write a number, never part of it. No country's own format is
 * guessed here: a format guessed wrong sends away somebody holding a real card, and that is the bureaucracy to stay out of.
 *
 * Asked at the DOORS (the sign-up of a shop, a driver and a fleet, and the three doors staff and a fleet office register
 * through), before anything is written. The screens ask a little more where the number is typed (a digit among them:
 * frontend shared/idNumbers.ts), since a name typed in the wrong box is a slip a screen can catch.
 */
export const ID_NUMBER_LEAST = 5;

export function idNumberUnlikely(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const typed = [...raw.replace(/[^\p{L}\p{N}]/gu, '')];
  if (!typed.length) return false; // nothing given is another refusal's to say
  return typed.length < ID_NUMBER_LEAST || new Set(typed).size < 2;
}

export function refuseUnlikelyIdNumber(number: unknown, opts: { field: string }): void {
  if (idNumberUnlikely(number)) throw refused('INVALID_INPUT', said('refuse.idNumber.unlikely'), { field: opts.field });
}

export function noBsnIn(country: string | undefined, now: number = Date.now()): boolean {
  const rule = country ? NO_BSN_RULE_OF[country.trim().toUpperCase()] : undefined;
  return rule !== undefined && ruleAsked(rule, now);
}

/** The countries where a BSN is refused now: what every screen asking for an ID number is told (national-rules/asked). */
export function noBsnCountries(now: number = Date.now()): string[] {
  return Object.keys(NO_BSN_RULE_OF).filter((country) => noBsnIn(country, now));
}

/**
 * Refuses a number shaped like a BSN for a registration in a country whose law keeps the BSN out — before it is used for
 * anything. `foreignDocument`: the person said it is the number of a card or passport from another country.
 */
export function refuseBsn(country: string | undefined, number: string | undefined, opts: { field: string; foreignDocument?: boolean; now?: number }): void {
  if (opts.foreignDocument === true) return;
  if (!looksLikeBsn(number) || !noBsnIn(country, opts.now)) return;
  throw refused('INVALID_INPUT', said('refuse.idNumber.bsn'), { field: opts.field, bsn: true });
}

/**
 * A PASSPORT RECORDED FOR A BORDER (the Moyale manifest), wherever the driver works: a passport of a country whose law keeps
 * the BSN out never has a number of digits only, so one shaped like a BSN is the number printed beside the passport's own —
 * refused, with no "from another country" to say (the passport's country is what was typed).
 */
export function refuseBsnOnPassport(passportCountry: string | undefined, number: string | undefined, opts: { field: string; now?: number }): void {
  if (!looksLikeBsn(number) || !noBsnIn(passportCountry, opts.now)) return;
  throw refused('INVALID_INPUT', said('refuse.idNumber.bsnOnPassport'), { field: opts.field, bsn: true });
}

/**
 * The same, for a number typed against a person's registrations in more than one country (a recovery, a number moved):
 * refused where any of them keeps a BSN out — the registration there was made with the card's own number.
 */
export function refuseBsnForAny(countries: Iterable<string | undefined>, number: string | undefined, opts: { field: string; foreignDocument?: boolean; now?: number }): void {
  for (const country of countries) refuseBsn(country, number, opts);
}

/** The countries of a person's registrations: a driver's where they work, a shop's where it stands. One no longer on record is left out. */
export function countriesOfRegistrations(
  drivers: readonly string[],
  shops: readonly string[],
  driverRecords: { countryOfWork(did: string): string },
  shopRecords: { find(did: string): { country?: string } | undefined },
): string[] {
  const out = new Set<string>();
  for (const did of drivers) {
    try {
      out.add(driverRecords.countryOfWork(did));
    } catch {
      // a registration no longer on record says nothing about a country
    }
  }
  for (const did of shops) {
    const shop = shopRecords.find(did);
    if (shop) out.add(countryOfSite(shop));
  }
  return [...out];
}
