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
 * - a criminal record: asked of nobody (off by default);
 * - 2026-12-17 — the waiting limits (a country's own figures, SETTING_ITEMS): the defaults every country had before.
 * - 2026-12-18 — its driving hours (SETTING_ITEMS too): the shift limit and rest every country had before, the EU's break.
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

/**
 * 2026-12-17 — A COUNTRY'S OWN FIGURES, kept on the same tick list beside what its law says (round 4, P2): the waiting limits that were
 * fixed for every country. Not a line of the law, so not a line of its company's readiness: until a country sets them the defaults
 * hold, and a country is never kept from switching on for want of them. Set the same way — an administrator of the country gives the
 * four figures with why, a second member of staff confirms — and read by ONE function, `waitingLimitsOf`.
 */
export const SETTING_ITEMS = ['waiting_limits', 'driver_hours'] as const;
export type SettingItem = (typeof SETTING_ITEMS)[number];
/** Every line a country's tick list keeps: what its law says (CHECKLIST_ITEMS) and its own figures (SETTING_ITEMS). */
export type CountryItem = ChecklistItem | SettingItem;

export interface WaitingLimits {
  /** An owner (or a fleet office) asked for a missing record declaration and silent is reminded once, this many days after the ask. */
  recordRemindDays: number;
  /** One still missing this many days after the ask is told to vetting staff in its country. */
  recordOverdueDays: number;
  /** A box staff closed, still at its shop this many days with no driver going to its hub, is told to staff. */
  boxAtShopDays: number;
  /** A box handed to a driver and not at its hub this many days after is told to staff. */
  boxWithDriverDays: number;
}

/** The figures where a country set none: the ones every country had before (record-declaration.service.ts, closed-box.service.ts). */
export const WAITING_LIMITS_DEFAULT: Readonly<WaitingLimits> = Object.freeze({ recordRemindDays: 14, recordOverdueDays: 30, boxAtShopDays: 7, boxWithDriverDays: 2 });

/**
 * The floor and the ceiling of each figure, so a slip of the keyboard cannot make a rule meaningless (the common practice of a
 * configurable control: bounded both ways). A reminder no sooner than a week (an owner's working week to answer) nor later than two
 * months; staff told no sooner than two weeks nor later than half a year, and at least a week after the reminder (escalation follows
 * a reminder that failed); a box at its shop two days to three weekly rounds; with its driver one day to a week.
 */
export const WAITING_LIMITS_BOUNDS: Readonly<Record<keyof WaitingLimits, { least: number; most: number }>> = Object.freeze({
  recordRemindDays: { least: 7, most: 60 },
  recordOverdueDays: { least: 14, most: 180 },
  boxAtShopDays: { least: 2, most: 21 },
  boxWithDriverDays: { least: 1, most: 7 },
});
/** Staff are told at least this many days after the reminder: a reminder that is not given time to fail is not a reminder. */
export const WAITING_LIMITS_REMIND_GAP = 7;

export interface ChecklistValues {
  unclaimed_goods: UnclaimedGoodsRule;
  criminal_record: CriminalRecordRule;
  waiting_limits: WaitingLimits;
  /** 2026-12-18 — the country's driving hours (DriverHours, below). */
  driver_hours: DriverHours;
}

export interface CountryRuleBook {
  /** The confirmed answer for this country and item, or nothing. */
  answerOf<K extends CountryItem>(country: string, item: K): ChecklistValues[K] | undefined;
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

/**
 * 2026-12-17 — THE COUNTRY'S WAITING LIMITS: the four figures its administrators set and a second person confirmed, else the defaults
 * every country had before (WAITING_LIMITS_DEFAULT). A country unknown, or none given, reads the defaults.
 */
export function waitingLimitsOf(country: string | undefined): WaitingLimits {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'waiting_limits') : undefined;
  return { ...WAITING_LIMITS_DEFAULT, ...(set ?? {}) };
}

/** The first figure of these that is not a whole number within its bounds, or staff told too soon after the reminder; none when all hold. */
export function waitingLimitsBad(v: Partial<Record<keyof WaitingLimits, unknown>>): keyof WaitingLimits | undefined {
  for (const field of Object.keys(WAITING_LIMITS_BOUNDS) as Array<keyof WaitingLimits>) {
    const n = v[field];
    const { least, most } = WAITING_LIMITS_BOUNDS[field];
    if (typeof n !== 'number' || !Number.isInteger(n) || n < least || n > most) return field;
  }
  if ((v.recordOverdueDays as number) < (v.recordRemindDays as number) + WAITING_LIMITS_REMIND_GAP) return 'recordOverdueDays';
  return undefined;
}

/**
 * 2026-12-18 — A COUNTRY'S DRIVING HOURS: how long a shift may run before nothing new is taken, the rest after a working day, and
 * the break within a shift (when it is due, how long it is, the smallest part that counts). The break defaults are the EU's
 * (Regulation 561/2006 art. 7: 45 minutes after 4½ hours, in parts of at least 15); the shift and rest defaults are the figures
 * every country had before (fleet.service.ts FP8). Read by ONE function, `driverHoursOf`.
 */
export interface DriverHours {
  /** A shift running longer than this takes nothing new; what is aboard is delivered. */
  shiftHours: number;
  /** The rest after a real working day before the next shift starts. */
  restHours: number;
  /** Time on shift, not counting breaks, after which a break is due. */
  breakAfterMinutes: number;
  /** How long the break is, all its parts together. */
  breakMinutes: number;
  /** A part shorter than this is not counted towards the break. */
  breakPartMinutes: number;
}

export const DRIVER_HOURS_DEFAULT: Readonly<DriverHours> = Object.freeze({ shiftHours: 13, restHours: 9, breakAfterMinutes: 270, breakMinutes: 45, breakPartMinutes: 15 });

/**
 * 2026-12-18 — the floor and the ceiling of each driving-hours figure, whole hours and whole minutes (the common practice of a configurable
 * control: bounded both ways, wide enough for the regimes in use). A shift of 6 hours (half a day) to 16 (the longest duty window a road
 * regime allows: the US 16-hour short-haul exception; the EU's is 15, 24 hours less a reduced 9-hour rest). A rest of 7 hours (a little
 * under the shortest daily rest in use, Canada's 8 consecutive hours off duty) to 12 (above the EU's regular 11 and the US 10). A break due after
 * 2 hours to 8 (the EU 4½, the US 8 hours, FMCSA 395.3(a)(3)(ii)); 15 to 60 minutes long (the US 30, the EU 45); its smallest part
 * counted 10 to 30 minutes (the EU 15), and never longer than the break itself.
 */
export const DRIVER_HOURS_BOUNDS: Readonly<Record<keyof DriverHours, { least: number; most: number }>> = Object.freeze({
  shiftHours: { least: 6, most: 16 },
  restHours: { least: 7, most: 12 },
  breakAfterMinutes: { least: 120, most: 480 },
  breakMinutes: { least: 15, most: 60 },
  breakPartMinutes: { least: 10, most: 30 },
});

/** THE COUNTRY'S DRIVING HOURS: the five figures its administrators set and a second person confirmed, else DRIVER_HOURS_DEFAULT. */
export function driverHoursOf(country: string | undefined): DriverHours {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'driver_hours') : undefined;
  return { ...DRIVER_HOURS_DEFAULT, ...(set ?? {}) };
}

/** The first driving-hours figure that is not a whole number within its bounds, or a smallest part longer than the break; none when all hold. */
export function driverHoursBad(v: Partial<Record<keyof DriverHours, unknown>>): keyof DriverHours | undefined {
  for (const field of Object.keys(DRIVER_HOURS_BOUNDS) as Array<keyof DriverHours>) {
    const n = v[field];
    const { least, most } = DRIVER_HOURS_BOUNDS[field];
    if (typeof n !== 'number' || !Number.isInteger(n) || n < least || n > most) return field;
  }
  if ((v.breakPartMinutes as number) > (v.breakMinutes as number)) return 'breakPartMinutes';
  return undefined;
}

/**
 * 2026-12-17 (round 6, Z1) — WHO A LOWER WAITING FIGURE REACHES AT ONCE, beside how many cases: each party counted once, however many of
 * its cases cross. Reminders go one an owner (a shop's, a hub's) or one a fleet office for all its drivers; a line reaches staff one a
 * shop, a hub, a courier or a fleet office; a closed box is chased with the shop it waits at or the driver who has it. By the common
 * practice of a change's impact statement: how many cases, and how many parties will hear of it.
 */
export interface WaitingTold {
  shops: number;
  hubs: number;
  /** Fleet offices: reminded once for all their drivers, their line raised to staff once, and told on their bell. */
  offices: number;
  /** Drivers: a courier's own line to staff, or the driver a closed box is with. */
  drivers: number;
}

/** The parties a figure's crossing cases reach, each counted once: `kind` says which count, `party` who (an id). */
export function waitingToldOf(reached: ReadonlyArray<{ kind: keyof WaitingTold; party: string }>): WaitingTold {
  const out: WaitingTold = { shops: 0, hubs: 0, offices: 0, drivers: 0 };
  const seen = new Set<string>();
  for (const r of reached) {
    const key = `${r.kind} ${r.party}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out[r.kind] += 1;
  }
  return out;
}

/** Every country whose law asks a criminal record of anybody, and of whom: what a sign-up form reads before it asks. */
export function criminalRecordCountries(countries: string[]): Array<{ country: string; who: RecordWho[] }> {
  return countries.flatMap((country) => {
    const asked = book?.answerOf(country, 'criminal_record')?.asked ?? [];
    return asked.length ? [{ country, who: [...asked] }] : [];
  });
}
