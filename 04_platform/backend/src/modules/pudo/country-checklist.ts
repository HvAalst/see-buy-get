/**
 * 2026-12-15 — A COUNTRY'S TICK LIST: WHAT ITS LAW SAYS, ANSWERED BEFORE IT IS SWITCHED ON (the owner, E8: "give a tick list for
 * every country that is in the process of activation"; E5: a criminal record "turned on per country if it is required to do so").
 *
 * The answers are that country's settings, kept by CountryChecklistService and read here, by ONE function each — the rest of the
 * code asks these and never `country === 'XX'` (a nation's rules stay national). An answer counts once a second member of staff
 * confirmed it; until then, and in a country nobody answered for, the general rule holds:
 *
 * - unclaimed goods: no rule (`unclaimedRuleOf` is undefined). Staff closing a parcel nobody collects close nothing physically —
 *   the box is kept where it is, still its owner's — and no store is offered it back (E7);
 * - a criminal record: asked of nobody (off by default).
 *
 * A unit test sets its own answers with `useCountryRuleBook({ … })` and clears them with `useCountryRuleBook(undefined)`.
 */

/** The items a person answers. Never renamed: the answers are kept under them. */
export const CHECKLIST_ITEMS = ['unclaimed_goods', 'criminal_record'] as const;
export type ChecklistItem = (typeof CHECKLIST_ITEMS)[number];

/** How the owner of goods nobody collects is told, before anything is done with them. */
export const UNCLAIMED_NOTICES = ['app', 'letter', 'public'] as const;
export type UnclaimedNotice = (typeof UNCLAIMED_NOTICES)[number];

/** What the law lets be done with them once the days are over. */
export const UNCLAIMED_AFTER = ['kept', 'charity', 'destroyed', 'sold'] as const;
export type UnclaimedAfter = (typeof UNCLAIMED_AFTER)[number];

/** What the shop does with a box staff closed: hand it to the next driver for the hub, or keep it until staff collect it. */
export const SHOP_DOES = ['to_hub', 'keep'] as const;
export type ShopDoes = (typeof SHOP_DOES)[number];

/** Who the law asks a criminal record of. */
export const RECORD_WHO = ['shop', 'hub', 'driver'] as const;
export type RecordWho = (typeof RECORD_WHO)[number];

/** The longest a country's law is read to keep goods after notice, in days: a year. */
export const UNCLAIMED_DAYS_MAX = 365;

export interface UnclaimedGoodsRule {
  /** Days the goods are kept after notice is given (the final notice: the day the free time ran out). */
  keptDays: number;
  notice: UnclaimedNotice;
  after: UnclaimedAfter;
  shopDoes: ShopDoes;
}

export interface CriminalRecordRule {
  /** Of whom it is asked; empty where the law asks it of nobody. */
  asked: RecordWho[];
}

export interface ChecklistValues {
  unclaimed_goods: UnclaimedGoodsRule;
  criminal_record: CriminalRecordRule;
}

export interface CountryRuleBook {
  /** The confirmed answer for this country and item, or nothing. */
  answerOf<K extends ChecklistItem>(country: string, item: K): ChecklistValues[K] | undefined;
}

let book: CountryRuleBook | undefined;

/** Set by CountryChecklistService from the first line of the server's life; a unit test sets its own. */
export function useCountryRuleBook(next: CountryRuleBook | undefined): void {
  book = next;
}

/** A test's book: its answers by country, as `{ KE: { criminal_record: { asked: ['shop'] } } }`. */
export function ruleBookOf(answers: Record<string, Partial<ChecklistValues>>): CountryRuleBook {
  return { answerOf: (country, item) => answers[country.trim().toUpperCase()]?.[item] as never };
}

const code = (country: string | undefined): string | undefined => (country && country.trim() ? country.trim().toUpperCase() : undefined);

/**
 * THE COUNTRY'S RULE FOR GOODS NOBODY COLLECTS, once two members of staff answered it: how long they are kept after notice, how
 * notice is given, what is done after, and what the shop does with a box staff closed. Undefined where nobody has — and the box
 * is then kept, and no store is offered it back.
 */
export function unclaimedRuleOf(country: string | undefined): UnclaimedGoodsRule | undefined {
  const c = code(country);
  return c ? book?.answerOf(c, 'unclaimed_goods') : undefined;
}

/**
 * WHETHER THIS COUNTRY'S LAW ASKS A CRIMINAL RECORD OF A SHOP'S OWNER, A HUB'S OWNER OR A DRIVER. Off by default: asked only
 * where two members of staff answered that the law requires it, and of whom.
 */
export function criminalRecordAsked(country: string | undefined, who: RecordWho): boolean {
  const c = code(country);
  return Boolean(c && book?.answerOf(c, 'criminal_record')?.asked.includes(who));
}

/** Every country whose law asks a criminal record of anybody, and of whom: what a sign-up form reads before it asks. */
export function criminalRecordCountries(countries: string[]): Array<{ country: string; who: RecordWho[] }> {
  return countries.flatMap((country) => {
    const asked = book?.answerOf(country, 'criminal_record')?.asked ?? [];
    return asked.length ? [{ country, who: [...asked] }] : [];
  });
}
