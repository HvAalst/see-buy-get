import { formatNumber, type MessageKey, type Translate } from '../../shared/i18n';

/**
 * 2026-12-15 — A COUNTRY'S TICK LIST BEFORE IT IS SWITCHED ON (E8), as the console shows it under Where we operate. The server
 * keeps it (backend country-checklist.service.ts): an administrator of the country ticks an item with where its law can be
 * read, and a second, different person confirms it. Until both items are in force the country's company is not ready, so the
 * country cannot be raised to Established or Partnered — the readiness facts beside it are the company's, read, not copied.
 *
 * What this file holds is the screen's own reading of it: the words for each choice, the form an item is ticked with, and
 * what stops a tick or a confirmation before it is sent. The server refuses the same, whatever a screen lets through.
 */
export const CHECKLIST_ITEMS = ['unclaimed_goods', 'criminal_record'] as const;
/**
 * 2026-12-17 (round 4) — a country's own figures, on the same list (backend country-checklist.ts SETTING_ITEMS): ticked and confirmed
 * the same way, with why in place of where the law is; never counted in the tick list's total, and the defaults hold until set.
 */
export const SETTING_ITEMS = ['waiting_limits', 'driver_hours', 'bags_overnight', 'capital_cities', 'town_names', 'self_billing', 'ai_answers', 'open_longer', 'signup_papers', 'signup_counts', 'live_map', 'carrier_sales', 'counter_cash', 'town_standing', 'fleet_numbers', 'use_counts', 'visit_counts', 'low_rating_pause', 'partner_account', 'chat_sales', 'hand_credits'] as const;
export type ChecklistItem = (typeof CHECKLIST_ITEMS)[number] | (typeof SETTING_ITEMS)[number];
export const isSetting = (item: ChecklistItem): boolean => (SETTING_ITEMS as readonly string[]).includes(item);

/** 2026-12-17 — the waiting limits a country sets (backend WaitingLimits), in whole days. */
export interface WaitingLimits {
  recordRemindDays: number;
  recordOverdueDays: number;
  boxAtShopDays: number;
  boxWithDriverDays: number;
}
export const LIMIT_FIELDS = ['recordRemindDays', 'recordOverdueDays', 'boxAtShopDays', 'boxWithDriverDays'] as const;
/** The figures where a country set none: as the server holds them (WAITING_LIMITS_DEFAULT). */
export const WAITING_LIMITS_DEFAULT: WaitingLimits = { recordRemindDays: 14, recordOverdueDays: 30, boxAtShopDays: 7, boxWithDriverDays: 2 };
/** Each figure's floor and ceiling, as the server holds them (WAITING_LIMITS_BOUNDS); staff told at least a week after the reminder. */
export const WAITING_LIMITS_BOUNDS: Record<keyof WaitingLimits, { least: number; most: number }> = {
  recordRemindDays: { least: 7, most: 60 },
  recordOverdueDays: { least: 14, most: 180 },
  boxAtShopDays: { least: 2, most: 21 },
  boxWithDriverDays: { least: 1, most: 7 },
};
export const WAITING_LIMITS_REMIND_GAP = 7;
export const LIMIT_LABEL: Record<keyof WaitingLimits, MessageKey> = {
  recordRemindDays: 'tower.checklist.f.recordRemindDays',
  recordOverdueDays: 'tower.checklist.f.recordOverdueDays',
  boxAtShopDays: 'tower.checklist.f.boxAtShopDays',
  boxWithDriverDays: 'tower.checklist.f.boxWithDriverDays',
};
/**
 * 2026-12-18 — a country's driving hours (backend DriverHours): the shift limit and the rest after it in whole hours, the break within a
 * shift in whole minutes — when it is due, how long it is, the smallest part counted.
 */
export interface DriverDayFigures {
  shiftHours: number;
  restHours: number;
  breakAfterMinutes: number;
  breakMinutes: number;
  breakPartMinutes: number;
}
/**
 * 2026-12-18 — beside the day's figures, what a country switches on or off (backend DriverHours): the break reminder and the ending of a
 * forgotten shift (on by default), the week's limits and a heavy set for vehicles over 3.5 tonnes (off by default), with their figures.
 */
export interface DriverHours extends DriverDayFigures {
  weekHours: number;
  weeklyRestHours: number;
  breakReminder: boolean;
  endForgottenShift: boolean;
  weeklyLimits: boolean;
  heavySet: boolean;
  heavy: DriverDayFigures;
}
export const HOURS_FIELDS = ['shiftHours', 'restHours', 'breakAfterMinutes', 'breakMinutes', 'breakPartMinutes'] as const;
export const WEEK_FIELDS = ['weekHours', 'weeklyRestHours'] as const;
export const HOURS_SWITCHES = ['breakReminder', 'endForgottenShift', 'weeklyLimits', 'heavySet'] as const;
export type HoursSwitch = (typeof HOURS_SWITCHES)[number];
type HoursFigure = (typeof HOURS_FIELDS)[number] | (typeof WEEK_FIELDS)[number];
/** The hours where a country set none: as the server holds them (DRIVER_HOURS_DEFAULT). The heavy set is the EU's (561/2006). */
export const DRIVER_HOURS_DEFAULT: DriverHours = {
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
  heavy: { shiftHours: 13, restHours: 11, breakAfterMinutes: 270, breakMinutes: 45, breakPartMinutes: 15 },
};
/** Each figure's floor and ceiling, as the server holds them (DRIVER_HOURS_BOUNDS); the smallest part never longer than the break. */
export const DRIVER_HOURS_BOUNDS: Record<HoursFigure, { least: number; most: number }> = {
  shiftHours: { least: 6, most: 16 },
  restHours: { least: 7, most: 12 },
  breakAfterMinutes: { least: 120, most: 480 },
  breakMinutes: { least: 15, most: 60 },
  breakPartMinutes: { least: 10, most: 30 },
  weekHours: { least: 40, most: 70 },
  weeklyRestHours: { least: 24, most: 48 },
};
export const HOURS_LABEL: Record<HoursFigure, MessageKey> = {
  shiftHours: 'tower.checklist.f.shiftHours',
  restHours: 'tower.checklist.f.restHours',
  breakAfterMinutes: 'tower.checklist.f.breakAfterMinutes',
  breakMinutes: 'tower.checklist.f.breakMinutes',
  breakPartMinutes: 'tower.checklist.f.breakPartMinutes',
  weekHours: 'tower.checklist.f.weekHours',
  weeklyRestHours: 'tower.checklist.f.weeklyRestHours',
};
/** Each figure's least and most, said in its own unit. */
export const HOURS_BOUNDS_LABEL: Record<HoursFigure, MessageKey> = {
  shiftHours: 'tower.checklist.f.hoursBounds',
  restHours: 'tower.checklist.f.hoursBounds',
  breakAfterMinutes: 'tower.checklist.f.minutesBounds',
  breakMinutes: 'tower.checklist.f.minutesBounds',
  breakPartMinutes: 'tower.checklist.f.minutesBounds',
  weekHours: 'tower.checklist.f.hoursBounds',
  weeklyRestHours: 'tower.checklist.f.hoursBounds',
};
/** Each switch: its name, and the one line under it saying what it does. */
export const SWITCH_LABEL: Record<HoursSwitch, MessageKey> = {
  breakReminder: 'tower.checklist.sw.breakReminder',
  endForgottenShift: 'tower.checklist.sw.endForgottenShift',
  weeklyLimits: 'tower.checklist.sw.weeklyLimits',
  heavySet: 'tower.checklist.sw.heavySet',
};
export const SWITCH_HINT: Record<HoursSwitch, MessageKey> = {
  breakReminder: 'tower.checklist.sw.breakReminderHint',
  endForgottenShift: 'tower.checklist.sw.endForgottenShiftHint',
  weeklyLimits: 'tower.checklist.sw.weeklyLimitsHint',
  heavySet: 'tower.checklist.sw.heavySetHint',
};
/** A figure typed: a whole number within its bounds. */
const figureFits = (typed: string | undefined, f: HoursFigure): boolean => {
  const t = (typed ?? '').trim();
  const n = Number(t);
  return /^\d+$/.test(t) && n >= DRIVER_HOURS_BOUNDS[f].least && n <= DRIVER_HOURS_BOUNDS[f].most;
};
/** An answer's value, read with the defaults for what it leaves out (an answer from before the switches were asked). */
export function hoursOf(v: Partial<DriverHours> | undefined): DriverHours {
  return { ...DRIVER_HOURS_DEFAULT, ...(v ?? {}), heavy: { ...DRIVER_HOURS_DEFAULT.heavy, ...(v?.heavy ?? {}) } };
}

/**
 * 2026-12-18 (L97) — bags kept aboard a driver's vehicle overnight (backend BagsOvernight): allowed with a reason (on), and whether the end
 * of a shift asks where they are kept (off).
 */
export interface BagsOvernight {
  allowed: boolean;
  askWhereKept: boolean;
}
export const BAGS_OVERNIGHT_DEFAULT: BagsOvernight = { allowed: true, askWhereKept: false };
export const BAGS_SWITCHES = ['allowed', 'askWhereKept'] as const;

/**
 * 2026-12-22 — self-billing (backend SelfBilling): each month the company makes the invoice of every party it paid, on its behalf. On
 * until two of the country's staff turn it off (the owner: "it should be standard wired when a country is switched on").
 */
export interface SelfBilling {
  on: boolean;
  /** 2026-12-23 — what an invoice must carry is asked before the first shift, papers or payment in; an answer from before leaves it out: on. */
  detailsFirst?: boolean;
}
export const SELF_BILLING_DEFAULT: Required<SelfBilling> = { on: true, detailsFirst: true };

/**
 * 2026-12-20 — a country's capital city or cities (backend CapitalCities): one to four names — a capital and a seat of government where a
 * country has both. The console's figures split by capital read them when a figure is read, so a change applies to past days too.
 */
export interface CapitalCities {
  cities: string[];
}
export const CAPITAL_CITIES_DEFAULT: CapitalCities = { cities: [] };
export const CAPITAL_CITIES_MOST = 4;
export const CAPITAL_CITY_CHARS = { least: 2, most: 60 } as const;

/**
 * 2026-12-20 — a country's town names merged (backend TownNames): a town spelt two ways counted as one in the figures, read when a
 * figure is read. One to eight pairs: the name as given, and the name to count it as.
 */
export interface TownNames {
  merges: Array<{ from: string; to: string }>;
  /** 2026-12-20 (round 3) — towns spelt right that the map does not know: no longer listed to merge. */
  correct?: string[];
}
export const TOWN_NAMES_DEFAULT: TownNames = { merges: [] };
/** Up to 25 pairs and 25 towns marked right (round 3; was 8). The form shows those set and a few empty rows, more on a tap. */
export const TOWN_MERGES_MOST = 25;
export const TOWN_CORRECT_MOST = 25;
export const TOWN_ROWS_SPARE = 3;
/** The towns marked right as typed: tidied, empty boxes left out. */
export const correctTyped = (names: string[] | undefined): string[] => (names ?? []).map((n) => n.trim().replace(/\s+/g, ' ')).filter(Boolean);
/**
 * 2026-12-20 (round 3) — WHAT A MERGE WOULD MOVE, from the towns given (the figures list): each pair with how many shops and hubs gave
 * the town merged away, in that country. Compared by name in any case and spacing.
 */
export function townMoves(merges: Array<{ from: string; to: string }>, given: Array<{ country: string; town: string; places: number }>, country: string): Array<{ from: string; to: string; places: number }> {
  const key = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
  return merges.map((m) => ({ ...m, places: given.filter((g) => g.country === country && key(g.town) === key(m.from)).reduce((n, g) => n + g.places, 0) }));
}
/** The pairs as the boxes hold them: every box, the empty pairs left out; a pair half filled is kept, for the blocker to say. */
const pairsTyped = (towns: Array<{ from: string; to: string }>) => towns.map((p) => ({ from: p.from.trim().replace(/\s+/g, ' '), to: p.to.trim().replace(/\s+/g, ' ') })).filter((p) => p.from || p.to);
export const BAGS_LABEL: Record<keyof BagsOvernight, MessageKey> = { allowed: 'tower.checklist.bags.allowed', askWhereKept: 'tower.checklist.bags.askWhere' };
export const BAGS_HINT: Record<keyof BagsOvernight, MessageKey> = { allowed: 'tower.checklist.bags.allowedHint', askWhereKept: 'tower.checklist.bags.askWhereHint' };

/**
 * 2026-12-18 (L95) — the switches on a country's criminal record (backend CriminalRecordRule): keep working while a declaration or check is
 * outstanding (on), a fleet office's tick clears its driver (on), and every how many months a clear mark is due again (0: never).
 */
export const RECORD_DEFAULT = { keepWorkingWhileOutstanding: true, fleetTickCounts: true, checkAgainMonths: 0 } as const;
export const RECHECK_MONTHS_BOUNDS = { least: 6, most: 60 } as const;
export const RECORD_SWITCHES = ['keepWorkingWhileOutstanding', 'fleetTickCounts'] as const;
export type RecordSwitch = (typeof RECORD_SWITCHES)[number];
export const RECORD_SWITCH_LABEL: Record<RecordSwitch, MessageKey> = { keepWorkingWhileOutstanding: 'tower.checklist.rec.keepWorking', fleetTickCounts: 'tower.checklist.rec.fleetTick' };
export const RECORD_SWITCH_HINT: Record<RecordSwitch, MessageKey> = { keepWorkingWhileOutstanding: 'tower.checklist.rec.keepWorkingHint', fleetTickCounts: 'tower.checklist.rec.fleetTickHint' };
/** Months typed: 0, or a whole number from 6 to 60. */
const monthsFit = (typed: string | undefined): boolean => {
  const t = (typed ?? '').trim();
  const n = Number(t);
  return /^\d+$/.test(t) && (n === 0 || (n >= RECHECK_MONTHS_BOUNDS.least && n <= RECHECK_MONTHS_BOUNDS.most));
};

/** 2026-12-24 — whether AI may answer questions in the help here (backend country-checklist.ts AiAnswers): on until turned off. */
export interface AiAnswers {
  on: boolean;
}
export const AI_ANSWERS_DEFAULT: Readonly<AiAnswers> = { on: true };

/** 2026-12-24 — whether a shop or a hub may move today's closing time later (backend country-checklist.ts OpenLongerRule): on until turned off. */
export interface OpenLongerRule {
  on: boolean;
}
export const OPEN_LONGER_DEFAULT: Readonly<OpenLongerRule> = { on: true };

/** 2026-12-25 — whether a fleet signed up without its papers is reminded and, after 30 days, removed (backend country-checklist.ts SignupPapersRule): on until turned off. */
export interface SignupPapersRule {
  on: boolean;
}
export const SIGNUP_PAPERS_DEFAULT: Readonly<SignupPapersRule> = { on: true };

/** 2026-12-25 — whether the steps of a sign-up are counted here (backend country-checklist.ts SignupCounts): on until turned off. */
export interface SignupCounts {
  on: boolean;
}
export const SIGNUP_COUNTS_DEFAULT: Readonly<SignupCounts> = { on: true };

/** 2026-12-26 — whether a fleet office sees where its drivers are, during their shift (backend country-checklist.ts LiveMapRule): on until turned off. */
export interface LiveMapRule {
  on: boolean;
}
export const LIVE_MAP_DEFAULT: Readonly<LiveMapRule> = { on: true };

/** 2026-12-27 — whether a shop's counter takes cash, where a payment by phone or QR code works (backend country-checklist.ts CounterCashRule): on until turned off. */
export interface CounterCashRule {
  on: boolean;
}
export const COUNTER_CASH_DEFAULT: Readonly<CounterCashRule> = { on: true };

/** 2026-12-26 — whether a carrier with our permission may sell trips here, and in how many days it pays (backend country-checklist.ts CarrierSalesRule). */
export interface CarrierSalesRule {
  on: boolean;
  payDays: number;
}
export const CARRIER_SALES_DEFAULT: Readonly<CarrierSalesRule> = { on: true, payDays: 7 };
export const CARRIER_PAY_DAYS_BOUNDS = { least: 1, most: 30 } as const;

/**
 * 2026-12-30 — whether anybody may sell in a chat with an order link, and the most one order may cost in the country's own money (backend
 * country-checklist.ts ChatSalesRule). With none of its own it is about 200 US dollars; a tick with 0 takes the country's own one away.
 */
export interface ChatSalesRule {
  on: boolean;
  most?: number;
  /** 2026-12-31 — whether it stands on our own page for sellers (/store) too: kept only where it does not. */
  shown?: boolean;
  /** 2026-12-31 — whether a buyer who does not come is held back: kept only where they are not. */
  limit?: boolean;
}
export const CHAT_SALES_DEFAULT: Readonly<ChatSalesRule> = { on: true };
export const CHAT_SALES_MOST_BOUNDS = { least: 1, most: 1_000_000_000 } as const;

/**
 * 2027-01-01 — above what sum, in the country's own money, two of us look at a payment that is credited on our word (backend country-checklist.ts
 * HandCreditsRule; nameSteps.ts): 0 is always, and with none of its own it is about 100 US dollars.
 */
export interface HandCreditsRule {
  above: number;
}
export const HAND_CREDITS_BOUNDS = { least: 0, most: 1_000_000_000 } as const;

/**
 * 2026-12-27 — SWITCHES THAT ARE ONLY ON OR OFF, on until two of the country's staff turn them off (`use_counts` and `visit_counts` the other way
 * round: off until two turn them on, since "Your data", and for visits "Cookies" too, has to say it first): the item, and what its words are filed
 * under (`tower.checklist.<that>.on`, `onHint`, `lineOn`, `lineOff`). One more is one line here and its words; the form, its line and what
 * it sends follow. (backend country-checklist.ts)
 */
export const ON_ITEMS = { town_standing: 'standing', fleet_numbers: 'crew', use_counts: 'use', visit_counts: 'visits', low_rating_pause: 'rating', partner_account: 'pacc' } as const;
export type OnItem = keyof typeof ON_ITEMS;
export const isOnItem = (item: ChecklistItem): item is OnItem => item in ON_ITEMS;
const ON: Readonly<{ on: boolean }> = { on: true };
const OFF: Readonly<{ on: boolean }> = { on: false };

/** The defaults of one of the country's own figures, said while it set none. */
export const SETTING_DEFAULT: Record<(typeof SETTING_ITEMS)[number], WaitingLimits | DriverHours | BagsOvernight | CapitalCities | TownNames | SelfBilling | AiAnswers | OpenLongerRule | SignupPapersRule | SignupCounts | LiveMapRule | CarrierSalesRule | ChatSalesRule | CounterCashRule | Partial<HandCreditsRule>> = { town_standing: ON, fleet_numbers: ON, use_counts: OFF, visit_counts: OFF, low_rating_pause: ON, partner_account: ON, carrier_sales: CARRIER_SALES_DEFAULT, chat_sales: CHAT_SALES_DEFAULT, hand_credits: {}, counter_cash: COUNTER_CASH_DEFAULT, waiting_limits: WAITING_LIMITS_DEFAULT, driver_hours: DRIVER_HOURS_DEFAULT, bags_overnight: BAGS_OVERNIGHT_DEFAULT, capital_cities: CAPITAL_CITIES_DEFAULT, town_names: TOWN_NAMES_DEFAULT, self_billing: SELF_BILLING_DEFAULT, ai_answers: AI_ANSWERS_DEFAULT, open_longer: OPEN_LONGER_DEFAULT, signup_papers: SIGNUP_PAPERS_DEFAULT, signup_counts: SIGNUP_COUNTS_DEFAULT, live_map: LIVE_MAP_DEFAULT };

export const UNCLAIMED_NOTICES = ['app', 'letter', 'public'] as const;
export const UNCLAIMED_AFTER = ['kept', 'charity', 'destroyed', 'sold'] as const;
export const SHOP_DOES = ['to_hub', 'keep'] as const;
export const RECORD_WHO = ['shop', 'hub', 'driver'] as const;
export type RecordWho = (typeof RECORD_WHO)[number];
/** The longest a country's law is taken to keep goods after notice: a year, as the server holds it. */
export const UNCLAIMED_DAYS_MAX = 365;

export interface UnclaimedGoodsRule {
  keptDays: number;
  notice: (typeof UNCLAIMED_NOTICES)[number];
  after: (typeof UNCLAIMED_AFTER)[number];
  shopDoes: (typeof SHOP_DOES)[number];
  /** 2026-12-18 (L20) — a store is offered its parcel back first; left out: on. */
  returnToSender?: boolean;
  /** 2026-12-18 — a private sender taking it back pays the days it waited too; left out: on. */
  senderPaysHolding?: boolean;
}
export interface CriminalRecordRule {
  asked: RecordWho[];
  /** 2026-12-18 (L95) — each left out: its default (RECORD_DEFAULT). */
  keepWorkingWhileOutstanding?: boolean;
  fleetTickCounts?: boolean;
  checkAgainMonths?: number;
}

export interface ChecklistAnswer {
  value: Partial<UnclaimedGoodsRule> & Partial<CriminalRecordRule> & Partial<WaitingLimits> & Partial<DriverHours> & Partial<BagsOvernight> & Partial<CapitalCities> & Partial<TownNames> & Partial<SelfBilling> & Partial<CarrierSalesRule> & Partial<ChatSalesRule> & Partial<HandCreditsRule>;
  source: string;
  note?: string;
  by: string;
  at: string;
  confirmedBy?: string;
  confirmedAt?: string;
  /** Ticked by the member of staff reading it: a second person confirms it. */
  mine: boolean;
}

export type ChecklistState = 'open' | 'waiting' | 'done' | 'changing';

export interface ChecklistChange {
  id: string;
  at: string;
  by: string;
  kind: 'ticked' | 'confirmed' | 'declined';
  reason?: string;
}

export interface ChecklistItemView {
  item: ChecklistItem;
  state: ChecklistState;
  current?: ChecklistAnswer;
  pending?: ChecklistAnswer;
  changes: ChecklistChange[];
}

export interface ChecklistFacts {
  level: string;
  takesGoods: boolean;
  currency?: string;
  fxRate?: number;
  company?: { entityId: string; name: string; kind: string; status: string; ready: boolean; items: Array<{ key: string; met: boolean; label: string; vars?: Record<string, string | number> }> };
}

export interface CountryChecklist {
  country: string;
  items: ChecklistItemView[];
  /** 2026-12-17 — the country's own figures (absent from a server before them). */
  settings?: ChecklistItemView[];
  done: number;
  total: number;
  complete: boolean;
  facts?: ChecklistFacts;
}

export interface ChecklistSummary {
  country: string;
  done: number;
  total: number;
  waiting: number;
  /**
   * 2026-12-16 — its rule for goods nobody collects is in force. No country is switched on for parcels before it is (the server
   * refuses it, and so does levelBlocker); one taking them already without it is shown so on its row.
   */
  unclaimed?: boolean;
}

export const ITEM_LABEL: Record<ChecklistItem, MessageKey> = {
  unclaimed_goods: 'tower.checklist.item.unclaimed_goods',
  criminal_record: 'tower.checklist.item.criminal_record',
  waiting_limits: 'tower.checklist.item.waiting_limits',
  driver_hours: 'tower.checklist.item.driver_hours',
  bags_overnight: 'tower.checklist.item.bags_overnight',
  capital_cities: 'tower.checklist.item.capital_cities',
  town_names: 'tower.checklist.item.town_names',
  self_billing: 'tower.checklist.item.self_billing',
  ai_answers: 'tower.checklist.item.ai_answers',
  open_longer: 'tower.checklist.item.open_longer',
  signup_papers: 'tower.checklist.item.signup_papers',
  signup_counts: 'tower.checklist.item.signup_counts',
  live_map: 'tower.checklist.item.live_map',
  carrier_sales: 'tower.checklist.item.carrier_sales',
  counter_cash: 'tower.checklist.item.counter_cash',
  town_standing: 'tower.checklist.item.town_standing',
  fleet_numbers: 'tower.checklist.item.fleet_numbers',
  use_counts: 'tower.checklist.item.use_counts',
  visit_counts: 'tower.checklist.item.visit_counts',
  low_rating_pause: 'tower.checklist.item.low_rating_pause',
  partner_account: 'tower.checklist.item.partner_account',
  chat_sales: 'tower.checklist.item.chat_sales',
  hand_credits: 'tower.checklist.item.hand_credits',
};
export const STATE_LABEL: Record<ChecklistState, MessageKey> = {
  open: 'tower.checklist.state.open',
  waiting: 'tower.checklist.state.waiting',
  done: 'tower.checklist.state.done',
  changing: 'tower.checklist.state.changing',
};
export const NOTICE_LABEL: Record<UnclaimedGoodsRule['notice'], MessageKey> = {
  app: 'tower.checklist.notice.app',
  letter: 'tower.checklist.notice.letter',
  public: 'tower.checklist.notice.public',
};
export const AFTER_LABEL: Record<UnclaimedGoodsRule['after'], MessageKey> = {
  kept: 'tower.checklist.after.kept',
  charity: 'tower.checklist.after.charity',
  destroyed: 'tower.checklist.after.destroyed',
  sold: 'tower.checklist.after.sold',
};
export const SHOP_DOES_LABEL: Record<UnclaimedGoodsRule['shopDoes'], MessageKey> = {
  to_hub: 'tower.checklist.shopDoes.to_hub',
  keep: 'tower.checklist.shopDoes.keep',
};
export const WHO_LABEL: Record<RecordWho, MessageKey> = {
  shop: 'tower.checklist.who.shop',
  hub: 'tower.checklist.who.hub',
  driver: 'tower.checklist.who.driver',
};
/** The tag beside an item's name: its state in words, never a colour alone. */
export const STATE_TAG: Record<ChecklistState, string> = { open: 'ctag--warn', waiting: 'ctag--info', done: 'ctag--ok', changing: 'ctag--info' };

/** An answer in one line, in the reader's language. */
export function answerLine(item: ChecklistItem, value: ChecklistAnswer['value'], t: Translate): string {
  if (item === 'town_names') {
    // 2026-12-20 — each pair as "from → to"; none set says so.
    const merges = (value as Partial<TownNames>).merges ?? [];
    const correct = (value as Partial<TownNames>).correct ?? [];
    if (!merges.length && !correct.length) return t('tower.checklist.towns.none');
    return [merges.length ? t('tower.checklist.towns.line', { merges: merges.map((m) => `${m.from} → ${m.to}`).join('; ') }) : '', correct.length ? t('tower.checklist.towns.rightLine', { towns: correct.join(', ') }) : ''].filter(Boolean).join(' ');
  }
  if (item === 'capital_cities') {
    // 2026-12-20 — the names as set; none set says so (a figure split by capital then counts nothing there as a capital).
    const cities = (value as Partial<CapitalCities>).cities ?? [];
    return cities.length ? t('tower.checklist.capitals.line', { cities: cities.join(', ') }) : t('tower.checklist.capitals.none');
  }
  if (item === 'self_billing') {
    const v = { ...SELF_BILLING_DEFAULT, ...(value as Partial<SelfBilling>) };
    return [t(v.on ? 'tower.checklist.self.lineOn' : 'tower.checklist.self.lineOff'), t(v.detailsFirst ? 'tower.checklist.self.lineFirst' : 'tower.checklist.self.lineNotFirst')].join(' ');
  }
  if (item === 'ai_answers') return t((value as Partial<AiAnswers>).on ?? AI_ANSWERS_DEFAULT.on ? 'tower.checklist.ai.lineOn' : 'tower.checklist.ai.lineOff');
  if (item === 'open_longer') return t((value as Partial<OpenLongerRule>).on ?? OPEN_LONGER_DEFAULT.on ? 'tower.checklist.longer.lineOn' : 'tower.checklist.longer.lineOff');
  if (item === 'signup_papers') return t((value as Partial<SignupPapersRule>).on ?? SIGNUP_PAPERS_DEFAULT.on ? 'tower.checklist.papers.lineOn' : 'tower.checklist.papers.lineOff');
  if (item === 'signup_counts') return t((value as Partial<SignupCounts>).on ?? SIGNUP_COUNTS_DEFAULT.on ? 'tower.checklist.counts.lineOn' : 'tower.checklist.counts.lineOff');
  if (item === 'live_map') return t((value as Partial<LiveMapRule>).on ?? LIVE_MAP_DEFAULT.on ? 'tower.checklist.map.lineOn' : 'tower.checklist.map.lineOff');
  if (item === 'counter_cash') return t((value as Partial<CounterCashRule>).on ?? COUNTER_CASH_DEFAULT.on ? 'tower.checklist.cash.lineOn' : 'tower.checklist.cash.lineOff');
  if (isOnItem(item)) return t(`tower.checklist.${ON_ITEMS[item]}.${(value as { on?: boolean }).on ?? (SETTING_DEFAULT[item] as { on: boolean }).on ? 'lineOn' : 'lineOff'}`);
  if (item === 'carrier_sales') {
    const v = { ...CARRIER_SALES_DEFAULT, ...(value as Partial<CarrierSalesRule>) };
    return v.on ? t('tower.checklist.carriers.lineOn', { n: v.payDays }) : t('tower.checklist.carriers.lineOff');
  }
  if (item === 'hand_credits') {
    const above = (value as Partial<HandCreditsRule>).above;
    return above === undefined ? t('tower.checklist.hand.line') : above ? t('tower.checklist.hand.lineAbove', { sum: formatNumber(above) }) : t('tower.checklist.hand.lineAlways');
  }
  if (item === 'chat_sales') {
    const v = { ...CHAT_SALES_DEFAULT, ...(value as Partial<ChatSalesRule>) };
    if (!v.on) return t('tower.checklist.chat.lineOff');
    const line = v.most ? t('tower.checklist.chat.lineOnMost', { sum: formatNumber(v.most) }) : t('tower.checklist.chat.lineOn');
    return [line, v.shown === false ? t('tower.checklist.chat.lineHidden') : '', v.limit === false ? t('tower.checklist.chat.lineNoLimit') : ''].filter(Boolean).join(' ');
  }
  if (item === 'bags_overnight') {
    // 2026-12-18 (L97) — both switches said, each time (a value leaving one out reads its default).
    const v = { ...BAGS_OVERNIGHT_DEFAULT, ...(value as Partial<BagsOvernight>) };
    return [t(v.allowed ? 'tower.checklist.bags.allowedOn' : 'tower.checklist.bags.allowedOff'), t(v.askWhereKept ? 'tower.checklist.bags.askWhereOn' : 'tower.checklist.bags.askWhereOff')].join(' ');
  }
  if (item === 'driver_hours') {
    const v = value as Partial<DriverHours>;
    if (HOURS_FIELDS.some((f) => !v[f])) return '—';
    const line = t('tower.checklist.hoursLine', { shift: v.shiftHours!, rest: v.restHours!, after: v.breakAfterMinutes!, length: v.breakMinutes!, part: v.breakPartMinutes! });
    // 2026-12-18 — and what is switched on or off, said each time (an older answer reads the defaults).
    const h = hoursOf(v);
    return [
      line,
      t(h.breakReminder ? 'tower.checklist.sw.breakReminderOn' : 'tower.checklist.sw.breakReminderOff'),
      t(h.endForgottenShift ? 'tower.checklist.sw.endForgottenShiftOn' : 'tower.checklist.sw.endForgottenShiftOff'),
      h.weeklyLimits ? t('tower.checklist.sw.weeklyLimitsOn', { week: h.weekHours, rest: h.weeklyRestHours }) : t('tower.checklist.sw.weeklyLimitsOff'),
      h.heavySet
        ? t('tower.checklist.sw.heavySetOn', { shift: h.heavy.shiftHours, rest: h.heavy.restHours, after: h.heavy.breakAfterMinutes, length: h.heavy.breakMinutes, part: h.heavy.breakPartMinutes })
        : t('tower.checklist.sw.heavySetOff'),
    ].join(' ');
  }
  if (item === 'waiting_limits') {
    const v = value as Partial<WaitingLimits>;
    if (LIMIT_FIELDS.some((f) => !v[f])) return '—';
    return t('tower.checklist.limitsLine', { remind: v.recordRemindDays!, overdue: v.recordOverdueDays!, atShop: v.boxAtShopDays!, withDriver: v.boxWithDriverDays! });
  }
  if (item === 'unclaimed_goods') {
    const v = value as Partial<UnclaimedGoodsRule>;
    if (!v.keptDays || !v.notice || !v.after || !v.shopDoes) return '—';
    // 2026-12-18 (L20) — and whether a store is offered its parcel back first (on where the answer says nothing of it).
    return [
      t('tower.checklist.unclaimedLine', { days: v.keptDays, notice: t(NOTICE_LABEL[v.notice]), after: t(AFTER_LABEL[v.after]), shopDoes: t(SHOP_DOES_LABEL[v.shopDoes]) }),
      t(v.returnToSender === false ? 'tower.checklist.ret.off' : 'tower.checklist.ret.on'),
      // 2026-12-18 — and whether a private sender taking it back pays the days it waited (on where the answer says nothing of it).
      t(v.senderPaysHolding === false ? 'tower.checklist.days.off' : 'tower.checklist.days.on'),
    ].join(' ');
  }
  const r = value as Partial<CriminalRecordRule>;
  const asked = r.asked ?? [];
  if (!asked.length) return t('tower.checklist.recordNone');
  // 2026-12-18 (L95) — and its three switches, each said (an older answer reads the defaults).
  const months = r.checkAgainMonths ?? RECORD_DEFAULT.checkAgainMonths;
  return [
    t('tower.checklist.recordLine', { who: asked.map((w) => t(WHO_LABEL[w])).join(', ') }),
    t((r.keepWorkingWhileOutstanding ?? true) ? 'tower.checklist.rec.keepWorkingOn' : 'tower.checklist.rec.keepWorkingOff'),
    t((r.fleetTickCounts ?? true) ? 'tower.checklist.rec.fleetTickOn' : 'tower.checklist.rec.fleetTickOff'),
    months ? t('tower.checklist.rec.monthsEvery', { n: months }) : t('tower.checklist.rec.monthsNever'),
  ].join(' · ');
}

/** What an item is ticked with: every part said, as the server checks it whole. */
export interface ChecklistDraft {
  keptDays: string;
  notice: string;
  after: string;
  shopDoes: string;
  who: RecordWho[];
  /** 2026-12-17 — the waiting limits, as typed. */
  limits: Record<keyof WaitingLimits, string>;
  /** 2026-12-18 — the driving hours, as typed: the day's five and the week's two. */
  hours: Record<HoursFigure, string>;
  /** 2026-12-18 — the heavy set's five, as typed. */
  heavy: Record<keyof DriverDayFigures, string>;
  /** 2026-12-18 — what is switched on or off. */
  switches: Record<HoursSwitch, boolean>;
  /** 2026-12-18 (L95) — the record's two switches, and its months as typed. */
  record: Record<RecordSwitch, boolean>;
  months: string;
  /** 2026-12-18 (L20) — a store is offered its parcel back first. */
  returnToSender: boolean;
  /** 2026-12-18 — a private sender taking it back pays the days it waited. */
  senderPaysHolding: boolean;
  /** 2026-12-18 (L97) — bags kept aboard overnight. */
  bags: BagsOvernight;
  /** 2026-12-22 — self-billing on or off. */
  selfBilling: boolean;
  /** 2026-12-23 — invoice details asked before anyone starts. */
  detailsFirst: boolean;
  /** 2026-12-24 — AI answers in the help, on or off. */
  aiAnswers: boolean;
  /** 2026-12-24 — a shop or a hub may move today's closing time later, on or off. */
  openLonger: boolean;
  /** 2026-12-25 — a fleet signed up without its papers is reminded and, after 30 days, removed: on or off. */
  signupPapers: boolean;
  /** 2026-12-25 — the steps of a sign-up are counted here, on or off. */
  signupCounts: boolean;
  /** 2026-12-26 — a fleet office sees where its drivers are, on or off. */
  liveMap: boolean;
  /** 2026-12-27 — cash at a shop's counter. */
  counterCash: boolean;
  /** 2026-12-27 — a switch that is only on or off (ON_ITEMS). */
  on: boolean;
  /** 2026-12-26 — a carrier with our permission may sell trips, on or off, and its days to pay as typed. */
  carrierSales: boolean;
  carrierPayDays: string;
  /** 2026-12-30 — selling in a chat with an order link, on or off, and the most one order may cost as typed; empty: none of the country's own. */
  /** 2027-01-01 — above what sum two of us credit a payment on our word, as typed. */
  handAbove: string;
  chatSales: boolean;
  chatSalesMost: string;
  /** 2026-12-31 — on our own page for sellers too. */
  chatSalesShown: boolean;
  /** 2026-12-31 — a buyer who does not come is held back. */
  chatSalesLimit: boolean;
  /** 2026-12-20 — the capital cities, as typed: always CAPITAL_CITIES_MOST boxes, the empty ones left out. */
  capitals: string[];
  /** 2026-12-20 — the town names merged, as typed: those set and TOWN_ROWS_SPARE empty pairs (more on a tap), up to TOWN_MERGES_MOST. */
  towns: Array<{ from: string; to: string }>;
  /** 2026-12-20 (round 3) — towns marked spelt right, as typed. */
  correctTowns?: string[];
  source: string;
  note: string;
}

/** The form for an item, started from the answer waiting (to correct it) or the one in force (to change it); empty otherwise. */
export function draftOf(view: ChecklistItemView): ChecklistDraft {
  const from = view.pending ?? view.current;
  const v = from?.value ?? {};
  return {
    keptDays: v.keptDays ? String(v.keptDays) : '',
    notice: v.notice ?? '',
    after: v.after ?? '',
    shopDoes: v.shopDoes ?? '',
    who: [...(v.asked ?? [])],
    // Started from the figures in force, else the defaults: a country changes one figure without typing all four again.
    limits: Object.fromEntries(LIMIT_FIELDS.map((f) => [f, String(v[f] ?? WAITING_LIMITS_DEFAULT[f])])) as Record<keyof WaitingLimits, string>,
    hours: Object.fromEntries([...HOURS_FIELDS, ...WEEK_FIELDS].map((f) => [f, String(hoursOf(v as Partial<DriverHours>)[f])])) as Record<HoursFigure, string>,
    heavy: Object.fromEntries(HOURS_FIELDS.map((f) => [f, String(hoursOf(v as Partial<DriverHours>).heavy[f])])) as Record<keyof DriverDayFigures, string>,
    switches: Object.fromEntries(HOURS_SWITCHES.map((s) => [s, hoursOf(v as Partial<DriverHours>)[s]])) as Record<HoursSwitch, boolean>,
    // 2026-12-18 — started from the answer in force, else the defaults.
    record: { keepWorkingWhileOutstanding: v.keepWorkingWhileOutstanding ?? RECORD_DEFAULT.keepWorkingWhileOutstanding, fleetTickCounts: v.fleetTickCounts ?? RECORD_DEFAULT.fleetTickCounts },
    months: String(v.checkAgainMonths ?? RECORD_DEFAULT.checkAgainMonths),
    returnToSender: v.returnToSender !== false,
    senderPaysHolding: v.senderPaysHolding !== false,
    bags: { allowed: v.allowed ?? BAGS_OVERNIGHT_DEFAULT.allowed, askWhereKept: v.askWhereKept ?? BAGS_OVERNIGHT_DEFAULT.askWhereKept },
    selfBilling: v.on ?? SELF_BILLING_DEFAULT.on,
    detailsFirst: v.detailsFirst ?? SELF_BILLING_DEFAULT.detailsFirst,
    aiAnswers: v.on ?? AI_ANSWERS_DEFAULT.on,
    openLonger: v.on ?? OPEN_LONGER_DEFAULT.on,
    signupPapers: v.on ?? SIGNUP_PAPERS_DEFAULT.on,
    signupCounts: v.on ?? SIGNUP_COUNTS_DEFAULT.on,
    liveMap: v.on ?? LIVE_MAP_DEFAULT.on,
    counterCash: v.on ?? COUNTER_CASH_DEFAULT.on,
    on: v.on ?? (isOnItem(view.item) ? (SETTING_DEFAULT[view.item] as { on: boolean }).on : true),
    carrierSales: v.on ?? CARRIER_SALES_DEFAULT.on,
    carrierPayDays: String(v.payDays ?? CARRIER_SALES_DEFAULT.payDays),
    handAbove: v.above === undefined ? '' : String(v.above),
    chatSales: v.on ?? CHAT_SALES_DEFAULT.on,
    chatSalesMost: v.most ? String(v.most) : '',
    chatSalesShown: v.shown !== false,
    chatSalesLimit: v.limit !== false,
    capitals: Array.from({ length: CAPITAL_CITIES_MOST }, (_, i) => v.cities?.[i] ?? ''),
    towns: Array.from({ length: Math.min(TOWN_MERGES_MOST, (v.merges?.length ?? 0) + TOWN_ROWS_SPARE) }, (_, i) => ({ from: v.merges?.[i]?.from ?? '', to: v.merges?.[i]?.to ?? '' })),
    correctTowns: Array.from({ length: Math.min(TOWN_CORRECT_MOST, (v.correct?.length ?? 0) + TOWN_ROWS_SPARE) }, (_, i) => v.correct?.[i] ?? ''),
    source: from?.source ?? '',
    note: from?.note ?? '',
  };
}

/** Why a tick cannot be sent yet, said beside the button; null when it can. */
export function draftBlocker(item: ChecklistItem, d: ChecklistDraft): MessageKey | null {
  if (item === 'town_names') {
    // 2026-12-20 — at least one pair; both names of each, 2 to 60 letters, never a name into itself or one name twice.
    const pairs = pairsTyped(d.towns ?? []);
    const fits = (x: string) => x.length >= CAPITAL_CITY_CHARS.least && x.length <= CAPITAL_CITY_CHARS.most;
    const froms = pairs.map((p) => p.from.toLowerCase());
    // Round 3: towns marked right count too; one marked right is never also merged away.
    const right = correctTyped(d.correctTowns);
    if (right.some((r) => !fits(r) || froms.includes(r.toLowerCase())) || right.length > TOWN_CORRECT_MOST || pairs.length > TOWN_MERGES_MOST) return 'tower.checklist.block.towns';
    if ((!pairs.length && !right.length) || pairs.some((p) => !fits(p.from) || !fits(p.to) || p.from.toLowerCase() === p.to.toLowerCase()) || new Set(froms).size !== froms.length) return 'tower.checklist.block.towns';
    return d.source.trim().length < 5 ? 'tower.checklist.block.why' : null;
  }
  if (item === 'capital_cities') {
    // 2026-12-20 — at least one name, each 2 to 60 letters.
    const typed = (d.capitals ?? []).map((c) => c.trim()).filter(Boolean);
    if (!typed.length || typed.some((c) => c.length < CAPITAL_CITY_CHARS.least || c.length > CAPITAL_CITY_CHARS.most)) return 'tower.checklist.block.capitals';
    return d.source.trim().length < 5 ? 'tower.checklist.block.why' : null;
  }
  if (item === 'bags_overnight' || item === 'self_billing' || item === 'ai_answers' || item === 'open_longer' || item === 'signup_papers' || item === 'signup_counts' || item === 'live_map' || item === 'counter_cash' || isOnItem(item)) return d.source.trim().length < 5 ? 'tower.checklist.block.why' : null;
  if (item === 'carrier_sales') {
    const n = Number(d.carrierPayDays);
    if (!/^\d+$/.test(d.carrierPayDays.trim()) || n < CARRIER_PAY_DAYS_BOUNDS.least || n > CARRIER_PAY_DAYS_BOUNDS.most) return 'tower.checklist.block.carrierDays';
    return d.source.trim().length < 5 ? 'tower.checklist.block.why' : null;
  }
  if (item === 'hand_credits') {
    const n = Number(d.handAbove.trim());
    if (!/^\d+$/.test(d.handAbove.trim()) || n > HAND_CREDITS_BOUNDS.most) return 'tower.checklist.block.handAbove';
    return d.source.trim().length < 5 ? 'tower.checklist.block.why' : null;
  }
  if (item === 'chat_sales') {
    const typed = d.chatSalesMost.trim();
    const n = Number(typed);
    if (typed && (!/^\d+$/.test(typed) || n < CHAT_SALES_MOST_BOUNDS.least || n > CHAT_SALES_MOST_BOUNDS.most)) return 'tower.checklist.block.chatMost';
    return d.source.trim().length < 5 ? 'tower.checklist.block.why' : null;
  }
  // 2026-12-18 (L95) — the months: 0 (never) or a whole number from 6 to 60.
  if (item === 'criminal_record' && !monthsFit(d.months)) return 'tower.checklist.block.months';
  if (item === 'driver_hours') {
    for (const f of [...HOURS_FIELDS, ...WEEK_FIELDS]) if (!figureFits(d.hours?.[f], f)) return 'tower.checklist.block.hours';
    if (Number(d.hours.breakPartMinutes) > Number(d.hours.breakMinutes)) return 'tower.checklist.block.hoursPart';
    // 2026-12-18 — the heavy set's five, checked the same way (sent whether it is on or off: the server keeps them ready).
    for (const f of HOURS_FIELDS) if (!figureFits(d.heavy?.[f], f)) return 'tower.checklist.block.heavy';
    if (Number(d.heavy.breakPartMinutes) > Number(d.heavy.breakMinutes)) return 'tower.checklist.block.hoursPart';
    return d.source.trim().length < 5 ? 'tower.checklist.block.why' : null;
  }
  if (item === 'waiting_limits') {
    for (const f of LIMIT_FIELDS) {
      const typed = (d.limits?.[f] ?? '').trim();
      const n = Number(typed);
      if (!/^\d+$/.test(typed) || n < WAITING_LIMITS_BOUNDS[f].least || n > WAITING_LIMITS_BOUNDS[f].most) return 'tower.checklist.block.limits';
    }
    if (Number(d.limits.recordOverdueDays) < Number(d.limits.recordRemindDays) + WAITING_LIMITS_REMIND_GAP) return 'tower.checklist.block.limitsGap';
    return d.source.trim().length < 5 ? 'tower.checklist.block.why' : null;
  }
  if (item === 'unclaimed_goods') {
    const days = Number(d.keptDays);
    if (!/^\d+$/.test(d.keptDays.trim()) || days < 1 || days > UNCLAIMED_DAYS_MAX) return 'tower.checklist.block.days';
    if (!d.notice || !d.after || !d.shopDoes) return 'tower.checklist.block.every';
  }
  if (d.source.trim().length < 5) return 'tower.checklist.block.source';
  return null;
}

/** What a tick sends for its item. */
export function valueOf(item: ChecklistItem, d: ChecklistDraft): Record<string, unknown> {
  if (item === 'driver_hours')
    return {
      ...Object.fromEntries([...HOURS_FIELDS, ...WEEK_FIELDS].map((f) => [f, Number(d.hours[f])])),
      ...d.switches,
      heavy: Object.fromEntries(HOURS_FIELDS.map((f) => [f, Number(d.heavy[f])])),
    };
  if (item === 'waiting_limits') return Object.fromEntries(LIMIT_FIELDS.map((f) => [f, Number(d.limits[f])]));
  if (item === 'bags_overnight') return { ...d.bags };
  if (item === 'self_billing') return { on: d.selfBilling, detailsFirst: d.detailsFirst };
  if (item === 'ai_answers') return { on: d.aiAnswers };
  if (item === 'open_longer') return { on: d.openLonger };
  if (item === 'signup_papers') return { on: d.signupPapers };
  if (item === 'signup_counts') return { on: d.signupCounts };
  if (item === 'live_map') return { on: d.liveMap };
  if (item === 'counter_cash') return { on: d.counterCash };
  if (isOnItem(item)) return { on: d.on };
  if (item === 'carrier_sales') return { on: d.carrierSales, payDays: Number(d.carrierPayDays) };
  // An empty box is said as 0: left out, the server keeps the one in force.
  if (item === 'hand_credits') return { above: Number(d.handAbove.trim()) };
  if (item === 'chat_sales') return { on: d.chatSales, most: Number(d.chatSalesMost.trim() || 0), shown: d.chatSalesShown, limit: d.chatSalesLimit };
  if (item === 'town_names') return { merges: pairsTyped(d.towns), correct: correctTyped(d.correctTowns) };
  if (item === 'capital_cities') return { cities: d.capitals.map((c) => c.trim().replace(/\s+/g, ' ')).filter(Boolean) };
  if (item === 'unclaimed_goods') return { keptDays: Number(d.keptDays), notice: d.notice, after: d.after, shopDoes: d.shopDoes, returnToSender: d.returnToSender, senderPaysHolding: d.senderPaysHolding };
  return { asked: RECORD_WHO.filter((w) => d.who.includes(w)), ...d.record, checkAgainMonths: Number(d.months) };
}

/** Why the person reading cannot confirm the answer waiting: no name to confirm under, or their own tick. Null when they can. */
export function confirmBlocker(view: ChecklistItemView, who: string | undefined): MessageKey | null {
  if (!view.pending) return null;
  if (!who?.trim()) return 'tower.presence.needName';
  if (view.pending.mine) return 'tower.checklist.mine';
  return null;
}

/** 2026-12-17 (round 5, V3) — what new waiting figures would raise at once, per figure (backend WaitingLimitsImpactView). Read only. */
export interface WaitingLimitsImpact {
  country: string;
  current: WaitingLimits;
  next: WaitingLimits;
  raised: Record<keyof WaitingLimits, number>;
  /** 2026-12-17 (round 6, Z1) — whom each figure's cases reach at once, each counted once (backend WaitingTold). */
  told?: Partial<Record<keyof WaitingLimits, Partial<WaitingTold>>>;
}

/** Whom a figure's cases reach: shops, hubs, fleet offices, drivers (a courier's line, a closed box's driver). */
export interface WaitingTold {
  shops: number;
  hubs: number;
  offices: number;
  drivers: number;
}
export const TOLD_KINDS = ['shops', 'hubs', 'offices', 'drivers'] as const;

/** How each kind of party is counted in words. */
export const TOLD_LABEL: Record<keyof WaitingTold, MessageKey> = {
  shops: 'tower.checklist.impact.n.shops',
  hubs: 'tower.checklist.impact.n.hubs',
  offices: 'tower.checklist.impact.n.offices',
  drivers: 'tower.checklist.impact.n.drivers',
};

/**
 * What the parties a figure reaches are said as: reminded on their own bell (a reminder figure), or chased by staff (the others) — the
 * line under the case count.
 */
export const TOLD_HOW: Record<keyof WaitingLimits, MessageKey> = {
  recordRemindDays: 'tower.checklist.impact.reminded',
  recordOverdueDays: 'tower.checklist.impact.chased',
  boxAtShopDays: 'tower.checklist.impact.chased',
  boxWithDriverDays: 'tower.checklist.impact.chased',
};

/** How each figure's count is said. */
export const IMPACT_LABEL: Record<keyof WaitingLimits, MessageKey> = {
  recordRemindDays: 'tower.checklist.impact.recordRemindDays',
  recordOverdueDays: 'tower.checklist.impact.recordOverdueDays',
  boxAtShopDays: 'tower.checklist.impact.boxAtShopDays',
  boxWithDriverDays: 'tower.checklist.impact.boxWithDriverDays',
};

/**
 * 2026-12-17 (round 5, V3) — THE FIGURES WHOSE IMPACT IS SHOWN, before they hold: those being typed, as soon as each is within its bounds
 * (before why is given — the impact may be the reason), else the change waiting for a second person, at the confirm step. None for
 * another item, or for figures the server would refuse. By the common practice of a change with immediate effect: its impact shown first.
 */
export function impactFigures(view: ChecklistItemView, editing: ChecklistDraft | null): WaitingLimits | null {
  if (view.item !== 'waiting_limits') return null;
  if (editing) {
    const why = draftBlocker('waiting_limits', editing);
    return why === null || why === 'tower.checklist.block.why' ? (valueOf('waiting_limits', editing) as unknown as WaitingLimits) : null;
  }
  const v = view.pending?.value;
  return v && LIMIT_FIELDS.every((f) => typeof v[f] === 'number') ? (Object.fromEntries(LIMIT_FIELDS.map((f) => [f, v[f]])) as unknown as WaitingLimits) : null;
}

/**
 * The lines said under the figures: each figure that would raise something at once, in the form's order. None: nothing would.
 * 2026-12-17 (round 6, Z1) — each with whom it reaches (`who`: the kinds of party with any, in a fixed order), from `told` where the
 * server gave it.
 */
export function impactLines(
  raised: Partial<Record<keyof WaitingLimits, number>>,
  told: WaitingLimitsImpact['told'] = {},
): Array<{ field: keyof WaitingLimits; n: number; who: Array<{ kind: keyof WaitingTold; n: number }> }> {
  return LIMIT_FIELDS.filter((f) => (raised[f] ?? 0) > 0).map((f) => ({
    field: f,
    n: raised[f]!,
    who: TOLD_KINDS.filter((k) => (told?.[f]?.[k] ?? 0) > 0).map((k) => ({ kind: k, n: told![f]![k]! })),
  }));
}

/**
 * 2026-12-18 — what new driving hours would do at once in the country (backend DriverHoursImpactView). Read only: drivers on shift now past
 * a lower shift limit (nothing new is offered them from that moment, and they are told), drivers off duty who would rest longer.
 */
export interface DriverHoursImpact {
  country: string;
  current: DriverDayFigures;
  next: DriverDayFigures;
  overShift: number;
  restLonger: number;
}

/**
 * 2026-12-18 — THE DRIVING HOURS WHOSE IMPACT IS SHOWN, before they hold, as for the waiting limits: those being typed as soon as each is
 * within its bounds (before why is given), else the change waiting for a second person. None for another item, or hours the server refuses.
 */
export function hoursImpactFigures(view: ChecklistItemView, editing: ChecklistDraft | null): DriverDayFigures | null {
  if (view.item !== 'driver_hours') return null;
  // 2026-12-18 — the day's five alone: what the impact read asks about (the switches and the week are said on the form itself).
  const day = (v: Record<string, unknown>) => Object.fromEntries(HOURS_FIELDS.map((f) => [f, v[f]])) as unknown as DriverDayFigures;
  if (editing) {
    const why = draftBlocker('driver_hours', editing);
    return why === null || why === 'tower.checklist.block.why' ? day(valueOf('driver_hours', editing)) : null;
  }
  const v = view.pending?.value;
  return v && HOURS_FIELDS.every((f) => typeof v[f] === 'number') ? day(v as Record<string, unknown>) : null;
}
