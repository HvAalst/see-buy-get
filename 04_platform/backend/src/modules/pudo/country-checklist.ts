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
  /**
   * 2026-12-18 (L20; the owner: "let the rules be turned on or off by country staff") — a store whose parcel nobody collects is offered
   * it back, at its own cost, before the country's `after` is applied (ReturnService.sweep). On by default: the couriers' practice is
   * that goods nobody collects go back to their sender, never abandoned. An answer confirmed before the switch was asked reads it on.
   */
  returnToSender?: boolean;
  /**
   * 2026-12-18 (the owner: "add the holding days to the return price, paid by the sender when they collect it, with a country switch to
   * leave it out") — a private sender who takes back a parcel nobody collected pays the days it waited on the shelf with the way back
   * (ReturnService.offerToSender). On by default, as a store's return carries them. Off: the way back only, and the network pays the
   * holding shop its days, as it does where nobody collects at all. Kept only where it is off.
   */
  senderPaysHolding?: boolean;
}

export interface CriminalRecordRule {
  /** Of whom it is asked; empty where the law asks it of nobody. */
  asked: RecordWho[];
  /**
   * 2026-12-18 (L95 (7)) — whoever was let in before the record was asked, or whose clear mark fell due again, keeps working while their
   * declaration or check is outstanding (on, as before). Off: a shop or a hub takes no new work, and a driver is not let on the road,
   * until it is given — each told why and how to clear it.
   */
  keepWorkingWhileOutstanding?: boolean;
  /** 2026-12-18 (L95 (6)) — a fleet office's tick clears its own driver (on, as before). Off: SeeBuyGet staff must tick it. */
  fleetTickCounts?: boolean;
  /**
   * 2026-12-18 (L95 (5)) — a clear mark older than this many months is due again, asked as a missing one is (0: never, as before; else
   * 6 to 60 — platforms re-check yearly to three-yearly).
   */
  checkAgainMonths?: number;
}

/** 2026-12-18 — the record's switches where a country's answer leaves one out: as every country had before. */
export const CRIMINAL_RECORD_DEFAULT: Readonly<Required<Omit<CriminalRecordRule, 'asked'>>> = Object.freeze({ keepWorkingWhileOutstanding: true, fleetTickCounts: true, checkAgainMonths: 0 });
/** 2026-12-18 — a re-check every half year at the most often, every five years at the least (0: never). */
export const RECHECK_MONTHS_BOUNDS = Object.freeze({ least: 6, most: 60 });

/**
 * 2026-12-17 — A COUNTRY'S OWN FIGURES, kept on the same tick list beside what its law says (round 4, P2): the waiting limits that were
 * fixed for every country. Not a line of the law, so not a line of its company's readiness: until a country sets them the defaults
 * hold, and a country is never kept from switching on for want of them. Set the same way — an administrator of the country gives the
 * four figures with why, a second member of staff confirms — and read by ONE function, `waitingLimitsOf`.
 */
export const SETTING_ITEMS = ['waiting_limits', 'driver_hours', 'bags_overnight', 'capital_cities', 'town_names', 'self_billing', 'ai_answers', 'open_longer', 'signup_papers', 'signup_counts', 'live_map', 'carrier_sales', 'counter_cash', 'town_standing', 'fleet_numbers', 'use_counts', 'visit_counts', 'low_rating_pause', 'partner_account', 'chat_sales', 'hand_credits'] as const;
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
  /**
   * 2026-12-18 — the country's driving hours (DriverHours, below). An answer confirmed before the switches, the week and the heavy set
   * were asked holds the day's figures alone: driverHoursOf reads the defaults for the rest.
   */
  driver_hours: DriverDayFigures & Partial<Omit<DriverHours, keyof DriverDayFigures>>;
  /** 2026-12-18 (L97) — bags kept aboard a driver's vehicle overnight (BagsOvernight, below). */
  bags_overnight: BagsOvernight;
  /** 2026-12-20 — the country's capital city or cities (CapitalCities, below). */
  capital_cities: CapitalCities;
  /** 2026-12-20 — a town spelt two ways, counted as one (TownNames, below). */
  town_names: TownNames;
  /** 2026-12-22 — whether a company of ours makes the invoices for what it pays (SelfBilling, below). */
  self_billing: SelfBilling;
  /** 2026-12-24 — whether AI writes answers to questions asked in the help here (AiAnswers, below). */
  ai_answers: AiAnswers;
  /** 2026-12-24 — whether a shop or a hub may move today's closing time later (OpenLongerRule, below). */
  open_longer: OpenLongerRule;
  /** 2026-12-25 — whether a fleet signed up without its papers is reminded and, in the end, removed (SignupPapersRule, below). */
  signup_papers: SignupPapersRule;
  /** 2026-12-25 — whether the steps of a sign-up are counted here (SignupCounts, below). */
  signup_counts: SignupCounts;
  /** 2026-12-26 — whether a fleet's office sees where its drivers are while they are on a shift (LiveMapRule, below). */
  live_map: LiveMapRule;
  /** 2026-12-26 — whether a carrier with our permission may sell trips here, and in how many days it pays (CarrierSalesRule, below). */
  carrier_sales: CarrierSalesRule;
  /** 2026-12-27 — whether a shop's counter takes cash here, where a payment by phone or QR code works (CounterCashRule, below). */
  counter_cash: CounterCashRule;
  /** 2026-12-27 — whether a driver or a shop reads where it stands in its town (TownStandingRule, below). */
  town_standing: TownStandingRule;
  /** 2026-12-27 — whether a fleet's office reads its own drivers' numbers side by side (FleetNumbersRule, below). */
  fleet_numbers: FleetNumbersRule;
  /** 2026-12-27 — whether the use of our apps is counted here (UseCountsRule, below): off until two turn it on. */
  use_counts: UseCountsRule;
  /** 2026-12-28 — whether visits to our site are counted here (VisitCountsRule, below): off until two turn it on. */
  visit_counts: VisitCountsRule;
  /** 2026-12-27 — whether SeeBuyGet looks at drivers with a low rating here, and may pause their new loads (LowRatingPauseRule, below). */
  low_rating_pause: LowRatingPauseRule;
  /** 2026-12-29 — whether a partner that stands in for us keeps an account of its own for our money, and shows us its lines (PartnerAccountRule, below). */
  partner_account: PartnerAccountRule;
  /** 2026-12-30 — whether somebody may sell in a chat with an order link here, and the most one order may cost (ChatSalesRule, below). */
  chat_sales: ChatSalesRule;
  /** 2027-01-01 — above what sum two of us credit money on our word here (HandCreditsRule, below). */
  hand_credits: HandCreditsRule;
}

/**
 * 2026-12-20 — A COUNTRY'S CAPITAL CITY OR CITIES (the console's figures, step 1: "bike deliveries in capital cities"): one or more names —
 * some countries have a capital and a separate seat of government (the Netherlands: Amsterdam and Den Haag). Set by an administrator of
 * the country with why, confirmed by a second member of staff, like the rest of its own figures. Until set, the country has none, and a
 * figure split by capital says so. Matched against the city a parcel ended in by its normalised name (fact-days.ts cityKey), WHEN A
 * FIGURE IS READ — never stored on the counts — so a change applies to the past too.
 */
export interface CapitalCities {
  cities: string[];
}
/** At most this many, each this long at most: a capital and a seat of government, with room to spare. */
export const CAPITAL_CITIES_MOST = 4;
export const CAPITAL_CITY_CHARS = { least: 2, most: 60 } as const;

/** 2026-12-20 — THE COUNTRY'S CAPITAL CITIES, as two members of staff confirmed them; none where nobody has. */
export function capitalCitiesOf(country: string | undefined): string[] {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'capital_cities') : undefined;
  return [...(set?.cities ?? [])];
}

/** 2026-12-20 — the names typed, trimmed, blanks and repeats (any case) left out; refused (the reason's field) where one is too short or too long, or none or too many. */
export function capitalCitiesBad(raw: unknown): { cities: string[] } | { field: string } {
  if (!Array.isArray(raw)) return { field: 'cities' };
  const seen = new Set<string>();
  const cities: string[] = [];
  for (const name of raw) {
    if (typeof name !== 'string') return { field: 'cities' };
    const t = name.trim().replace(/\s+/g, ' ');
    if (!t) continue;
    if (t.length < CAPITAL_CITY_CHARS.least || t.length > CAPITAL_CITY_CHARS.most) return { field: 'cities' };
    if (seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase());
    cities.push(t);
  }
  if (!cities.length || cities.length > CAPITAL_CITIES_MOST) return { field: 'cities' };
  return { cities };
}

/**
 * 2026-12-20 (the weaknesses of 12-20) — A COUNTRY'S TOWN NAMES MERGED: a town spelt two ways ("Kisumu Town" and "Kisumu") counted as one
 * in the figures. Pairs: the name as it was given, and the name to count it as. Set by an administrator of the country with why,
 * confirmed by a second member of staff, like the capitals; applied WHEN A FIGURE IS READ (figures.ts townNamed) — never written onto the
 * counts or onto any shop's record, which stays as the shop gave it — so a merge reaches past days too. The practice of a reporting
 * alias list.
 */
export interface TownNames {
  merges: Array<{ from: string; to: string }>;
  /** 2026-12-20 (round 3) — towns spelt right that the map does not know: no longer listed as towns to merge. */
  correct?: string[];
}
/** Up to this many pairs, and this many towns marked right: room for a country of many shops (raised from 8, round 3). */
export const TOWN_MERGES_MOST = 25;
export const TOWN_CORRECT_MOST = 25;

/** 2026-12-20 — THE COUNTRY'S TOWN NAMES MERGED, as two members of staff confirmed them; none where nobody has. */
export function townMergesOf(country: string | undefined): Array<{ from: string; to: string }> {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'town_names') : undefined;
  return (set?.merges ?? []).map((m) => ({ ...m }));
}

/** 2026-12-20 (round 3) — the towns the country's staff marked as spelt right, as two confirmed them; none where nobody has. */
export function townCorrectOf(country: string | undefined): string[] {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'town_names') : undefined;
  return [...(set?.correct ?? [])];
}

/** 2026-12-20 — the pairs typed, trimmed, empty pairs left out; refused (the reason's field) where a name is too short or long, a pair half filled, a name merged into itself or twice, or none or too many. */
export function townNamesBad(raw: unknown, rawCorrect?: unknown): TownNames | { field: string } {
  if (raw === undefined) raw = [];
  if (!Array.isArray(raw)) return { field: 'merges' };
  const merges: Array<{ from: string; to: string }> = [];
  const seen = new Set<string>();
  const fits = (t: string) => t.length >= CAPITAL_CITY_CHARS.least && t.length <= CAPITAL_CITY_CHARS.most;
  for (const pair of raw) {
    if (!pair || typeof pair !== 'object') return { field: 'merges' };
    const { from, to } = pair as Record<string, unknown>;
    if ((from !== undefined && typeof from !== 'string') || (to !== undefined && typeof to !== 'string')) return { field: 'merges' };
    const f = (from ?? '').trim().replace(/\s+/g, ' ');
    const t = (to ?? '').trim().replace(/\s+/g, ' ');
    if (!f && !t) continue;
    if (!fits(f) || !fits(t) || f.toLowerCase() === t.toLowerCase() || seen.has(f.toLowerCase())) return { field: 'merges' };
    seen.add(f.toLowerCase());
    merges.push({ from: f, to: t });
  }
  if (merges.length > TOWN_MERGES_MOST) return { field: 'merges' };
  // 2026-12-20 (round 3) — the towns marked right: each 2 to 60 letters, repeats left out, never one also merged away.
  const correct: string[] = [];
  if (rawCorrect !== undefined) {
    if (!Array.isArray(rawCorrect)) return { field: 'correct' };
    const kept = new Set<string>();
    for (const name of rawCorrect) {
      if (typeof name !== 'string') return { field: 'correct' };
      const c = name.trim().replace(/\s+/g, ' ');
      if (!c || kept.has(c.toLowerCase())) continue;
      if (!fits(c) || seen.has(c.toLowerCase())) return { field: 'correct' };
      kept.add(c.toLowerCase());
      correct.push(c);
    }
    if (correct.length > TOWN_CORRECT_MOST) return { field: 'correct' };
  }
  // Something to keep: at least one pair or one town marked right.
  if (!merges.length && !correct.length) return { field: 'merges' };
  return correct.length ? { merges, correct } : { merges };
}

/**
 * 2026-12-18 (L97; the owner: "let the rules be turned on or off by country staff") — BAGS KEPT ABOARD OVERNIGHT (left-aboard.service.ts):
 *   allowed       a driver may end a shift with bags aboard, saying why (on, as built 17 December, E13). Off: the end is refused, with
 *                 why and what to do — hand them in at a hub or a shop — the end kept on a phone with no signal included.
 *   askWhereKept  the end also asks where the bags are kept overnight (off). Kept with the reason, read by staff and the fleet office;
 *                 never on a parcel's tracking.
 */
export interface BagsOvernight {
  allowed: boolean;
  askWhereKept: boolean;
}
export const BAGS_OVERNIGHT_DEFAULT: Readonly<BagsOvernight> = Object.freeze({ allowed: true, askWhereKept: false });
/**
 * Where bags are kept overnight, as a driver says it: locked in the vehicle at a guarded place, locked in the vehicle at home, taken
 * indoors, or another place (the carriers' and insurers' practice: goods-in-transit cover asks a locked vehicle, and whether it stands in
 * a guarded yard or at a home; goods taken indoors are out of the vehicle).
 */
export const KEPT_WHERE = ['vehicle_guarded', 'vehicle_home', 'indoors', 'other'] as const;
export type KeptWhere = (typeof KEPT_WHERE)[number];

/** 2026-12-18 — THE COUNTRY'S RULE FOR BAGS KEPT ABOARD OVERNIGHT: as two members of staff confirmed it, else the defaults. */
export function bagsOvernightOf(country: string | undefined): BagsOvernight {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'bags_overnight') : undefined;
  return { ...BAGS_OVERNIGHT_DEFAULT, ...(set ?? {}) };
}

/**
 * 2026-12-22 (the owner: "self billing … should be standard wired when a country is switched on") — SELF-BILLING (self-billing.service.ts):
 *   on   each month, the company of ours in this country makes the invoice of every hub, courier, fleet, shop and partner it owes for
 *        its work, on that party's behalf (on, from the day the country is switched on). Off: none is made, and each party invoices
 *        the company itself, as before; the ones already made stay.
 *   detailsFirst   2026-12-23 (the owner: "we can make it mandatory right? like not being able to continue/start") — nobody starts paid
 *        work, or pays money in, before the details its invoice must carry are in: an address, and for those we pay how they stand with
 *        VAT. On from the start; an answer from before the switch leaves it out, and reads as on.
 */
export interface SelfBilling {
  on: boolean;
  detailsFirst?: boolean;
}
export const SELF_BILLING_DEFAULT: Readonly<Required<SelfBilling>> = Object.freeze({ on: true, detailsFirst: true });

/** 2026-12-23 — whether this country asks for invoice details before the first paid work or payment (SelfBilling.detailsFirst). */
export function invoiceDetailsFirst(country: string | undefined): boolean {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'self_billing') : undefined;
  return set?.detailsFirst ?? SELF_BILLING_DEFAULT.detailsFirst;
}

/** 2026-12-22 — whether this country's company makes the invoices for what it pays: as two members of staff confirmed it, else on. */
export function selfBillingOn(country: string | undefined): boolean {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'self_billing') : undefined;
  return set?.on ?? SELF_BILLING_DEFAULT.on;
}

/**
 * 2026-12-24 — ANSWERS WRITTEN BY AI, PER COUNTRY (the owner: "rules be turned on or off by country staff"). A question typed in the help is
 * answered by AI from our own pages (ask.service.ts). Off: people of this country are shown the closest pages, and nothing they type is
 * passed on to any AI. On from the start; no country has any before the server itself is given one to ask (ASK_AI).
 */
export interface AiAnswers {
  on: boolean;
}
export const AI_ANSWERS_DEFAULT: Readonly<AiAnswers> = Object.freeze({ on: true });
export function aiAnswersOn(country: string | undefined): boolean {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'ai_answers') : undefined;
  return set?.on ?? AI_ANSWERS_DEFAULT.on;
}

/**
 * 2026-12-24 — OPEN LONGER TODAY, PER COUNTRY (open-longer.ts; the owner: "rules be turned on or off by country staff"). A shop or a
 * hub moves today's closing time later by half an hour, an hour or two. On from the start, by the common practice; a country whose
 * law fixes closing times turns it off (legal question L104) — then none of its shops and hubs is offered it, and the door refuses.
 */
export interface OpenLongerRule {
  on: boolean;
}
export const OPEN_LONGER_DEFAULT: Readonly<OpenLongerRule> = Object.freeze({ on: true });
export function openLongerOn(country: string | undefined): boolean {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'open_longer') : undefined;
  return set?.on ?? OPEN_LONGER_DEFAULT.on;
}

/**
 * 2026-12-27 — CASH AT A SHOP'S COUNTER, PER COUNTRY (counter-pay.service.ts; the owner: "We have to avoid cash payments, all money
 * should enter our system digital"). On from the start: the counter offers a payment by phone or QR code first and cash second. Turned
 * off, a counter takes no cash for a parcel: the sender pays our company by phone or QR code, or — where we only match — the carrier
 * itself. It holds only where a payment by phone or QR code works; where our company has none set up, cash is still taken, so no
 * counter is closed by it. Whether a country's law lets a shop refuse cash is the lawyer's (legal question L111).
 */
export interface CounterCashRule {
  on: boolean;
}
export const COUNTER_CASH_DEFAULT: Readonly<CounterCashRule> = Object.freeze({ on: true });
export function counterCashOn(country: string | undefined): boolean {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'counter_cash') : undefined;
  return set?.on ?? COUNTER_CASH_DEFAULT.on;
}

/**
 * 2026-12-25 — A FLEET SIGNED UP WITHOUT ITS PAPERS, PER COUNTRY (fleet-papers-due.service.ts; the owner: "rules be turned on or
 * off by country staff"). It is reminded after 3 days and after 10, and its sign-up is removed after 30 with everything typed for
 * it. On from the start, by the common practice for an application left unfinished; a country that wants its fleets to wait as
 * long as they like turns it off (legal question L105) — then nobody there is reminded and nothing is removed.
 */
export interface SignupPapersRule {
  on: boolean;
}
export const SIGNUP_PAPERS_DEFAULT: Readonly<SignupPapersRule> = Object.freeze({ on: true });
export function signupPapersOn(country: string | undefined): boolean {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'signup_papers') : undefined;
  return set?.on ?? SIGNUP_PAPERS_DEFAULT.on;
}

/**
 * 2026-12-25 — THE STEPS OF A SIGN-UP COUNTED, PER COUNTRY (join-steps.service.ts). A count per day, country, kind of account and
 * step, and nothing of anybody. On from the start; a country whose law asks leave even for that turns it off (legal question L106)
 * — then no step of a sign-up there is counted.
 */
export interface SignupCounts {
  on: boolean;
}
export const SIGNUP_COUNTS_DEFAULT: Readonly<SignupCounts> = Object.freeze({ on: true });
export function signupCountsOn(country: string | undefined): boolean {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'signup_counts') : undefined;
  return set?.on ?? SIGNUP_COUNTS_DEFAULT.on;
}

/**
 * 2026-12-26 — A FLEET'S OFFICE SEES WHERE ITS DRIVERS ARE, PER COUNTRY (fleet-live.service.ts; the owner: "a screen where the
 * vehicle/driver is at realtime" and "rules be turned on or off by country staff"). While a driver is on a shift, and never off it. On
 * from the start, by the common practice of transport; a country whose law keeps an employer from it turns it off (legal question
 * L107) — then no office there is shown where a driver is, and no phone there reports more often because an office is looking.
 */
export interface LiveMapRule {
  on: boolean;
}
export const LIVE_MAP_DEFAULT: Readonly<LiveMapRule> = Object.freeze({ on: true });
export function liveMapOn(country: string | undefined): boolean {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'live_map') : undefined;
  return set?.on ?? LIVE_MAP_DEFAULT.on;
}

/**
 * 2026-12-27 — A DRIVER AND A SHOP READ WHERE THEY STAND IN THEIR TOWN, PER COUNTRY (work-days.ts standingsOf; the owner: "quality is better
 * and so is on time"): a quarter among the others of the town, without a name, a place in a row or a speed, seen by that one alone. On from
 * the start; a country whose law keeps such a comparison out turns it off, and then none is worked out there (legal question L114).
 */
export interface TownStandingRule {
  on: boolean;
}
export const TOWN_STANDING_DEFAULT: Readonly<TownStandingRule> = Object.freeze({ on: true });
export function townStandingOn(country: string | undefined): boolean {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'town_standing') : undefined;
  return set?.on ?? TOWN_STANDING_DEFAULT.on;
}

/**
 * 2026-12-27 — A FLEET'S OFFICE READS WHAT EACH OF ITS DRIVERS DID, PER COUNTRY (work-days.service.ts): how many, how much on time, their
 * rating, for that fleet and since they joined it; each driver's own page says that their office sees it. On from the start, as offices
 * keep such lists everywhere; a country that wants staff or a works council asked first turns it off (L114), and the office then reads the
 * fleet's sums alone.
 */
export interface FleetNumbersRule {
  on: boolean;
}
export const FLEET_NUMBERS_DEFAULT: Readonly<FleetNumbersRule> = Object.freeze({ on: true });
export function fleetNumbersOn(country: string | undefined): boolean {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'fleet_numbers') : undefined;
  return set?.on ?? FLEET_NUMBERS_DEFAULT.on;
}

/**
 * 2026-12-27 — THE USE OF OUR APPS COUNTED, PER COUNTRY (use-days.service.ts; the owner: "where the user faces friction, where they usually drop
 * out"): what the server refused, the steps finished and left, and what went wrong, as counts with nobody in them. OFF UNTIL TWO OF THE COUNTRY'S
 * STAFF TURN IT ON, unlike the rest of this list: the "Your data" page a country has published may still say that nothing is counted, and it
 * has to say otherwise first (legal question L113).
 */
export interface UseCountsRule {
  on: boolean;
}
export const USE_COUNTS_DEFAULT: Readonly<UseCountsRule> = Object.freeze({ on: false });
export function useCountsOn(country: string | undefined): boolean {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'use_counts') : undefined;
  return set?.on ?? USE_COUNTS_DEFAULT.on;
}

/**
 * 2026-12-28 — VISITS TO OUR SITE COUNTED, PER COUNTRY (visit-days.service.ts; the owner: "what new visitors click first on our site and the conversion
 * rate to sign up", and "staff can turn it on"): how many opened it, tapped, began and finished a sign-up, as counts with nobody in them. OFF UNTIL
 * TWO OF THE COUNTRY'S STAFF TURN IT ON, as the use of the apps is: "Cookies" and "Your data" have to say it first. Its own switch, for a country's
 * law may allow the one and not the other (legal question L113).
 */
export interface VisitCountsRule {
  on: boolean;
}
export const VISIT_COUNTS_DEFAULT: Readonly<VisitCountsRule> = Object.freeze({ on: false });
export function visitCountsOn(country: string | undefined): boolean {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'visit_counts') : undefined;
  return set?.on ?? VISIT_COUNTS_DEFAULT.on;
}

/**
 * 2026-12-27 — A DRIVER WITH A LOW RATING IS LOOKED AT, AND THEIR NEW LOADS MAY BE PAUSED, PER COUNTRY (rating-review.service.ts; the owner:
 * "build the rating repair next"): by a member of staff with a reason, never by the number. On from the start, as every country had the harder
 * rule before; a country whose law keeps a platform from it turns it off, and then no review opens there, and a pause that runs ends (L114).
 */
export interface LowRatingPauseRule {
  on: boolean;
}
export const LOW_RATING_PAUSE_DEFAULT: Readonly<LowRatingPauseRule> = Object.freeze({ on: true });
export function lowRatingPauseOn(country: string | undefined): boolean {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'low_rating_pause') : undefined;
  return set?.on ?? LOW_RATING_PAUSE_DEFAULT.on;
}

/**
 * 2026-12-29 — A PARTNER THAT STANDS IN FOR US KEEPS AN ACCOUNT FOR SEEBUYGET MONEY ALONE, AND SHOWS US ITS LINES, PER COUNTRY
 * (partner-account.service.ts, partner-bank.service.ts; the owner: "We will demand a dedicated bank account so we can track on the
 * payments", read only, for every partner that stands in for us). On from the start: such a partner does not start without one. A country
 * whose law keeps us from reading another company's account turns it off, and then none is asked for and no file is taken there (L120).
 */
export interface PartnerAccountRule {
  on: boolean;
}
export const PARTNER_ACCOUNT_DEFAULT: Readonly<PartnerAccountRule> = Object.freeze({ on: true });
export function partnerAccountOn(country: string | undefined): boolean {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'partner_account') : undefined;
  return set?.on ?? PARTNER_ACCOUNT_DEFAULT.on;
}

/**
 * 2026-12-30 — SELLING IN A CHAT WITH AN ORDER LINK, PER COUNTRY (sale.service.ts, seller.service.ts; the owner: "build the store app as
 * recommended"). On from the start wherever we take parcels in: the money for the goods goes from the buyer to the seller and never to us. A
 * country whose law asks more of whoever brings the two together turns it off, and then no new order is taken there; what was ordered goes
 * on (legal question L123). `most`: the most one order may cost, in the country's own money; left out, about SALE_MOST_USD dollars in it.
 *
 * 2026-12-31 — `shown`: what a seller sells for everybody also stands on our own page for sellers, seebuyget.com/store, chosen by chance (the
 * owner: on everywhere, the European Union too). Turned off by itself, sellers go on selling with their links and their own page (L125).
 *
 * 2026-12-31 — `limit`: a buyer has at most three orders open, and takes none for 90 days after two parcels they did not come for (sale.types.ts).
 * Decided by the count and not by a person, so a country whose law asks more of that turns it off by itself (L126).
 */
export interface ChatSalesRule {
  on: boolean;
  most?: number;
  /** Kept only where it is off: `false`. */
  shown?: boolean;
  /** Kept only where it is off: `false`. */
  limit?: boolean;
}
export const CHAT_SALES_DEFAULT: Readonly<ChatSalesRule> = Object.freeze({ on: true });

/**
 * 2027-01-01 — MONEY CREDITED ON THE WORD OF ONE OF US, PER COUNTRY (hand-credit.service.ts; the owner: "recommend the next console steps to
 * guard" … "Build them"): a payment that came without a name, one read on a statement, or one M-Pesa did not confirm. Above `above`, in the
 * country's own money, a second person looks at it too; 0: always. Left out, about HAND_CREDIT_USD dollars in that money, and always where
 * we know no rate for it. The common practice of a payments desk: one person below a sum, two above it.
 */
export interface HandCreditsRule {
  above: number;
}
export const HAND_CREDIT_USD = 100;
export const HAND_CREDITS_BOUNDS = Object.freeze({ least: 0, most: 1_000_000_000 });
export function handCreditsSet(country: string | undefined): number | undefined {
  const c = code(country);
  return c ? book?.answerOf(c, 'hand_credits')?.above : undefined;
}
export const CHAT_SALES_MOST_BOUNDS = Object.freeze({ least: 1, most: 1_000_000_000 });
export function chatSalesOf(country: string | undefined): ChatSalesRule {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'chat_sales') : undefined;
  return { on: set?.on ?? CHAT_SALES_DEFAULT.on, ...(set?.most ? { most: set.most } : {}), ...(set?.shown === false ? { shown: false } : {}), ...(set?.limit === false ? { limit: false } : {}) };
}

/**
 * 2026-12-26 — A LOCAL CARRIER SELLS THE TRIP WHERE WE ONLY MATCH, PER COUNTRY (carrier-permit.service.ts; the owner: "the partner app
 * should handle this while the permission runs via staff console"). On from the start; a country whose law wants more of such a company
 * turns it off, and then none sells there (legal question L108). `payDays`: how many days after a week ends the carrier has to have
 * paid everybody who handled its parcels that week — seven, as a weekly statement is paid, and never more than a month.
 */
export interface CarrierSalesRule {
  on: boolean;
  payDays: number;
}
export const CARRIER_SALES_DEFAULT: Readonly<CarrierSalesRule> = Object.freeze({ on: true, payDays: 7 });
export const CARRIER_PAY_DAYS_BOUNDS = Object.freeze({ least: 1, most: 30 });
export function carrierSalesOf(country: string | undefined): CarrierSalesRule {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'carrier_sales') : undefined;
  return { on: set?.on ?? CARRIER_SALES_DEFAULT.on, payDays: set?.payDays ?? CARRIER_SALES_DEFAULT.payDays };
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
 * 2026-12-18 (L95) — THE COUNTRY'S SWITCHES FOR A CRIMINAL RECORD, each read on its own: an answer confirmed before they were asked, and
 * a country nobody answered for, read the defaults (CRIMINAL_RECORD_DEFAULT: keep working, the fleet's tick counts, never again).
 */
export function criminalRecordRuleOf(country: string | undefined): Required<CriminalRecordRule> {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'criminal_record') : undefined;
  return { asked: [...(set?.asked ?? [])], ...CRIMINAL_RECORD_DEFAULT, ...definedOf<CriminalRecordRule, 'keepWorkingWhileOutstanding' | 'fleetTickCounts' | 'checkAgainMonths'>(set ?? { asked: [] }, ['keepWorkingWhileOutstanding', 'fleetTickCounts', 'checkAgainMonths']) };
}

/** Only the parts given: a part left out (or undefined) reads its default. */
function definedOf<T extends object, K extends keyof T>(v: T, keys: readonly K[]): Partial<Pick<T, K>> {
  const out: Partial<Pick<T, K>> = {};
  for (const k of keys) if (v[k] !== undefined) out[k] = v[k];
  return out;
}

/** 2026-12-18 (L95 (7)) — whether, in this country, whoever's declaration or check is outstanding keeps working meanwhile. */
export function recordKeepsWorking(country: string | undefined): boolean {
  return criminalRecordRuleOf(country).keepWorkingWhileOutstanding;
}

/** 2026-12-18 (L95 (6)) — whether, in this country, a fleet office's tick clears its own driver's record. */
export function fleetTickCounts(country: string | undefined): boolean {
  return criminalRecordRuleOf(country).fleetTickCounts;
}

/**
 * 2026-12-18 (L95 (5)) — WHEN A CLEAR MARK MADE AT `clearedAt` FALLS DUE AGAIN in this country: that day `checkAgainMonths` calendar months
 * on (UTC), or never (undefined) where the country re-checks nothing, or the mark's day is not known.
 */
export function recordDueAgainAt(country: string | undefined, clearedAt: string | undefined): number | undefined {
  const months = criminalRecordRuleOf(country).checkAgainMonths;
  const from = Date.parse(clearedAt ?? '');
  if (!months || !Number.isFinite(from)) return undefined;
  const d = new Date(from);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  // The same day of the month, or the month's last where it has fewer days (31 January + 1 month: 28 or 29 February).
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.getTime();
}

/** 2026-12-18 (L95 (5)) — whether a clear mark made at `clearedAt` is due again at `now` in this country. */
export function recordDueAgain(country: string | undefined, clearedAt: string | undefined, now: number = Date.now()): boolean {
  const due = recordDueAgainAt(country, clearedAt);
  return due !== undefined && now >= due;
}

/** 2026-12-18 — the months a re-check is set to are 0 (never) or a whole number from 6 to 60. */
export function recheckMonthsBad(n: unknown): boolean {
  return typeof n !== 'number' || !Number.isInteger(n) || (n !== 0 && (n < RECHECK_MONTHS_BOUNDS.least || n > RECHECK_MONTHS_BOUNDS.most));
}

/** 2026-12-18 (L20) — whether, in this country, a store is offered back its parcel nobody collects: on unless its rule turned it off. */
export function returnToSenderOn(country: string | undefined): boolean {
  const rule = unclaimedRuleOf(country);
  return rule?.returnToSender !== false;
}

/** 2026-12-18 — whether, in this country, a private sender taking back a parcel nobody collected pays its days on the shelf: on unless turned off. */
export function senderPaysHoldingOn(country: string | undefined): boolean {
  const rule = unclaimedRuleOf(country);
  return rule?.senderPaysHolding !== false;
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
export interface DriverDayFigures {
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

/**
 * 2026-12-18 (the owner: "build as per the common practice, but … let the rules be turned on or off by country staff") — the day's
 * figures above, and beside them what a country switches on or off, set and confirmed the same way (two people):
 *   breakReminder      the quiet bell that a break is due, and Home's "time for a break" (on by default)
 *   endForgottenShift  a shift left running past its limit with nothing aboard ended at its last sign of work (on by default)
 *   weeklyLimits       `weekHours` on shift in a week (Sunday to Saturday on the country's clock) and an unbroken `weeklyRestHours`
 *                      in every 7 days before a shift starts (off by default)
 *   heavySet           a second set of the day's figures, `heavy`, for a shift whose vehicle is over 3.5 tonnes (off by default)
 */
export interface DriverHours extends DriverDayFigures {
  /** Time on shift in a week, breaks not counted, after which nothing new is taken (only where `weeklyLimits` is on). */
  weekHours: number;
  /** The unbroken rest a driver has had in the 7 days before a shift starts (only where `weeklyLimits` is on). */
  weeklyRestHours: number;
  breakReminder: boolean;
  endForgottenShift: boolean;
  weeklyLimits: boolean;
  heavySet: boolean;
  /** The day's figures for a vehicle over 3.5 tonnes (only where `heavySet` is on). */
  heavy: DriverDayFigures;
}

/** The switches a country turns on or off, in the form's order. */
export const DRIVER_HOURS_SWITCHES = ['breakReminder', 'endForgottenShift', 'weeklyLimits', 'heavySet'] as const;
export type DriverHoursSwitch = (typeof DRIVER_HOURS_SWITCHES)[number];
/** The day's figures, in the form's order. */
export const DRIVER_DAY_FIELDS = ['shiftHours', 'restHours', 'breakAfterMinutes', 'breakMinutes', 'breakPartMinutes'] as const;
/** Every figure with a floor and a ceiling: the day's, and the week's. */
export type DriverHoursFigure = keyof DriverDayFigures | 'weekHours' | 'weeklyRestHours';

/**
 * The defaults. The heavy set is the EU's for a vehicle over 3.5 tonnes (Regulation 561/2006): a break of 45 minutes after 270 minutes
 * of driving (art. 7), in parts of at least 15 (the second at least 30 there; counted here as the light set counts it); 11 hours of
 * daily rest (art. 8(2)); so a shift of 13 hours (24 less 11). The week: 60 hours, the most the EU's Working Time Directive for mobile
 * road transport workers allows in one week (2002/15/EC art. 4(a)); a rest of 24 hours, the EU's reduced weekly rest, its floor (561/2006
 * art. 8(6)).
 */
export const DRIVER_HOURS_DEFAULT: Readonly<DriverHours> = Object.freeze({
  shiftHours: 13,
  restHours: 9,
  breakAfterMinutes: 270,
  breakMinutes: 45,
  breakPartMinutes: 15,
  weekHours: 60,
  weeklyRestHours: 24,
  breakReminder: true,
  endForgottenShift: true,
  weeklyLimits: false,
  heavySet: false,
  heavy: Object.freeze({ shiftHours: 13, restHours: 11, breakAfterMinutes: 270, breakMinutes: 45, breakPartMinutes: 15 }),
});

/**
 * 2026-12-18 — the floor and the ceiling of each driving-hours figure, whole hours and whole minutes (the common practice of a configurable
 * control: bounded both ways, wide enough for the regimes in use). A shift of 6 hours (half a day) to 16 (the longest duty window a road
 * regime allows: the US 16-hour short-haul exception; the EU's is 15, 24 hours less a reduced 9-hour rest). A rest of 7 hours (a little
 * under the shortest daily rest in use, Canada's 8 consecutive hours off duty) to 12 (above the EU's regular 11 and the US 10). A break due after
 * 2 hours to 8 (the EU 4½, the US 8 hours, FMCSA 395.3(a)(3)(ii)); 15 to 60 minutes long (the US 30, the EU 45); its smallest part
 * counted 10 to 30 minutes (the EU 15), and never longer than the break itself. The week: 40 hours (a working week) to 70 (the US 70 hours
 * in 8 days, FMCSA 395.3(b)(2), the most in use); its rest 24 hours (the EU's reduced weekly rest) to 48 (above the EU's regular 45 and
 * the US 34-hour restart).
 */
export const DRIVER_HOURS_BOUNDS: Readonly<Record<DriverHoursFigure, { least: number; most: number }>> = Object.freeze({
  shiftHours: { least: 6, most: 16 },
  restHours: { least: 7, most: 12 },
  breakAfterMinutes: { least: 120, most: 480 },
  breakMinutes: { least: 15, most: 60 },
  breakPartMinutes: { least: 10, most: 30 },
  weekHours: { least: 40, most: 70 },
  weeklyRestHours: { least: 24, most: 48 },
});

/**
 * THE COUNTRY'S DRIVING HOURS: the figures and switches its administrators set and a second person confirmed, else DRIVER_HOURS_DEFAULT —
 * each part on its own, so an answer confirmed before the switches (or the week, or the heavy set) were asked reads the defaults for them.
 */
export function driverHoursOf(country: string | undefined): DriverHours {
  const c = code(country);
  const set = c ? book?.answerOf(c, 'driver_hours') : undefined;
  return { ...DRIVER_HOURS_DEFAULT, ...(set ?? {}), heavy: { ...DRIVER_HOURS_DEFAULT.heavy, ...(set?.heavy ?? {}) } };
}

/**
 * The first driving-hours figure that is not a whole number within its bounds, or a smallest part longer than the break; a heavy figure
 * named `heavy.<figure>`; a switch that is not a yes or a no. None when all hold.
 */
export function driverHoursBad(v: Partial<Record<keyof DriverHours, unknown>>): string | undefined {
  const figureBad = (n: unknown, field: DriverHoursFigure) => typeof n !== 'number' || !Number.isInteger(n) || n < DRIVER_HOURS_BOUNDS[field].least || n > DRIVER_HOURS_BOUNDS[field].most;
  for (const field of Object.keys(DRIVER_HOURS_BOUNDS) as DriverHoursFigure[]) if (figureBad(v[field], field)) return field;
  if ((v.breakPartMinutes as number) > (v.breakMinutes as number)) return 'breakPartMinutes';
  for (const s of DRIVER_HOURS_SWITCHES) if (typeof v[s] !== 'boolean') return s;
  const heavy = (v.heavy && typeof v.heavy === 'object' ? v.heavy : {}) as Partial<Record<keyof DriverDayFigures, unknown>>;
  for (const field of DRIVER_DAY_FIELDS) if (figureBad(heavy[field], field)) return `heavy.${field}`;
  if ((heavy.breakPartMinutes as number) > (heavy.breakMinutes as number)) return 'heavy.breakPartMinutes';
  return undefined;
}

/** A vehicle's gross weight above which the heavy set holds (EU 561/2006 art. 2(1)(a): goods vehicles over 3.5 tonnes). */
export const HEAVY_VEHICLE_KG = 3500;

/**
 * 2026-12-18 — IS THIS VEHICLE OVER 3.5 TONNES? Its maximum weight where its registration said it (`towLimits.grossKg`, asked of a car or a
 * van that tows); else its kind: a truck or a bus is (the classes of 561/2006: goods vehicles over 3.5 t, and vehicles for more than nine
 * people), anything else is not. A vehicle's weight is not otherwise kept.
 */
export function vehicleIsHeavy(v: { vehicleClass: string; towLimits?: { grossKg?: number } } | undefined): boolean {
  if (!v) return false;
  const gross = v.towLimits?.grossKg;
  if (typeof gross === 'number') return gross > HEAVY_VEHICLE_KG;
  return v.vehicleClass === 'truck' || v.vehicleClass === 'bus';
}

/** The hours a shift works under: the country's, with the day's figures of the heavy set where it is on and the vehicle is heavy. */
export function hoursForVehicle(hours: DriverHours, heavy: boolean): DriverHours {
  return hours.heavySet && heavy ? { ...hours, ...hours.heavy } : hours;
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
export function criminalRecordCountries(countries: string[]): Array<{ country: string; who: RecordWho[]; staffTicks?: true }> {
  return countries.flatMap((country) => {
    const asked = book?.answerOf(country, 'criminal_record')?.asked ?? [];
    // 2026-12-18 (L95) — where a fleet office's tick does not count, said so: the Fleet app's form asks no tick there.
    return asked.length ? [{ country, who: [...asked], ...(fleetTickCounts(country) ? {} : { staffTicks: true as const }) }] : [];
  });
}
