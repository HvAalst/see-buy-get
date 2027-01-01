import { Injectable, OnModuleDestroy, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { CompanyReadinessService } from '../../foundation/entity/company-readiness.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import {
  bagsOvernightOf,
  capitalCitiesBad,
  townNamesBad,
  CHECKLIST_ITEMS,
  criminalRecordRuleOf,
  CRIMINAL_RECORD_DEFAULT,
  RECHECK_MONTHS_BOUNDS,
  recheckMonthsBad,
  returnToSenderOn,
  senderPaysHoldingOn,
  driverHoursBad,
  driverHoursOf,
  DRIVER_DAY_FIELDS,
  invoiceDetailsFirst,
  RECORD_WHO,
  SETTING_ITEMS,
  SHOP_DOES,
  UNCLAIMED_AFTER,
  UNCLAIMED_DAYS_MAX,
  UNCLAIMED_NOTICES,
  useCountryRuleBook,
  waitingLimitsBad,
  type ChecklistItem,
  type CountryItem,
  carrierSalesOf,
  CARRIER_PAY_DAYS_BOUNDS,
  chatSalesOf,
  CHAT_SALES_MOST_BOUNDS,
  HAND_CREDITS_BOUNDS,
  type SettingItem,
  type ChecklistValues,
  type CountryRuleBook,
  type RecordWho,
} from './country-checklist';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/** A member of staff: by name for the record, and by the key that tells two apart (staff-of.ts). */
export interface ChecklistStaff {
  name: string;
  key: string;
}

/** One answer: what it says, where the law can be read, who gave it and when, and the second person who confirmed it. */
interface Answer<K extends CountryItem = CountryItem> {
  value: ChecklistValues[K];
  source: string;
  note?: string;
  by: string;
  byKey: string;
  at: string;
  confirmedBy?: string;
  confirmedAt?: string;
}

export type ChecklistChangeKind = 'ticked' | 'confirmed' | 'declined';
export interface ChecklistChange {
  id: string;
  at: string;
  by: string;
  kind: ChecklistChangeKind;
  reason?: string;
}

/** A country's answer to one item: the one in force, and a change waiting for a second person. */
interface Entry {
  country: string;
  item: CountryItem;
  current?: Answer;
  pending?: Answer;
  changes: ChecklistChange[];
}

export interface ChecklistAnswerView {
  value: ChecklistValues[CountryItem];
  source: string;
  note?: string;
  by: string;
  at: string;
  confirmedBy?: string;
  confirmedAt?: string;
  /** Given by the member of staff reading: they cannot confirm it. */
  mine: boolean;
}

/** `open`: nobody answered. `waiting`: answered, waiting for a second person. `done`: in force. `changing`: in force, a change waits. */
export type ChecklistState = 'open' | 'waiting' | 'done' | 'changing';

export interface ChecklistItemView {
  item: CountryItem;
  state: ChecklistState;
  current?: ChecklistAnswerView;
  pending?: ChecklistAnswerView;
  changes: ChecklistChange[];
}

export interface CountryChecklistView {
  country: string;
  /** What its law says: counted in done, total and complete, each a line of its company's readiness. */
  items: ChecklistItemView[];
  /** 2026-12-17 — its own figures (SETTING_ITEMS): the defaults hold until set; never counted, never holding the country back. */
  settings: ChecklistItemView[];
  done: number;
  total: number;
  complete: boolean;
}

const isSetting = (item: string): item is SettingItem => (SETTING_ITEMS as readonly string[]).includes(item);
const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const keyOf = (country: string, item: CountryItem) => `${country}:${item}`;

/** The English of each item as a company's readiness line (the console says it from its key, `checklist:<item>`). */
const READY_LABEL: Record<ChecklistItem, (country: string) => string> = {
  unclaimed_goods: (country) => `The rule of ${country} for goods nobody collects — how long they are kept after notice, the notice, what is done after, and what a shop does with a box staff closed — ticked on its tick list under Where we operate, and confirmed by a second person`,
  criminal_record: (country) => `Whether the law of ${country} asks a criminal record of shops, hubs or drivers — ticked on its tick list under Where we operate, and confirmed by a second person`,
};

/**
 * 2026-12-15 — A COUNTRY'S TICK LIST, KEPT (country-checklist.ts says what it holds and the one function each answer is read by).
 *
 * - ANSWERED by an administrator of that country (the route's staff role and country), with where the law can be read.
 * - CONFIRMED by a second, different member of staff: switching a country on takes two, and so does the law it works under. Until
 *   then the answer is shown as waiting and changes nothing.
 * - CHANGED the same way: a new answer waits for a second person, and the one in force stays until it is confirmed.
 * - DECLINED by anybody, the person who gave it included, with a reason.
 * Each item is a line of the readiness of the country's company (CompanyReadinessService), so a company is not switched on, nor
 * its country raised to Established or Partnered, before both are in force — exactly where its readiness already stops it.
 * 2026-12-17 — the country's own figures (SETTING_ITEMS: its waiting limits) are kept here the same way, with why in place of where
 * the law is: ticked by one, confirmed by a second, declined with a reason. They are no line of readiness: the defaults hold meanwhile.
 * 2026-12-18 — and its driving hours (`driver_hours`): the shift limit, the rest after it, and the break within it.
 */
@Injectable()
export class CountryChecklistService implements CountryRuleBook, OnModuleDestroy {
  private readonly entries = new PersistentMap<string, Entry>('country-checklist');

  constructor(@Optional() readiness?: CompanyReadinessService) {
    useCountryRuleBook(this);
    readiness?.also((entity) => {
      const country = entity.jurisdiction;
      if (!country) return [];
      const name = catalogueEntry(country)?.name ?? country;
      return CHECKLIST_ITEMS.map((item) => ({ key: `checklist:${item}`, met: Boolean(this.answerOf(country, item)), label: READY_LABEL[item](name), vars: { country } }));
    });
  }

  onModuleDestroy(): void {
    useCountryRuleBook(undefined);
  }

  /* ------------------------------------------------------------------ read -- */

  answerOf<K extends CountryItem>(country: string, item: K): ChecklistValues[K] | undefined {
    return this.entries.get(keyOf(country.trim().toUpperCase(), item))?.current?.value as ChecklistValues[K] | undefined;
  }

  /** The country's tick list as the console shows it. */
  view(country: string, me?: ChecklistStaff): CountryChecklistView {
    const c = this.countryOf(country);
    const line = (item: CountryItem): ChecklistItemView => {
      const e = this.entries.get(keyOf(c, item));
      const state: ChecklistState = e?.current ? (e.pending ? 'changing' : 'done') : e?.pending ? 'waiting' : 'open';
      return {
        item,
        state,
        ...(e?.current ? { current: this.shown(e.current, me) } : {}),
        ...(e?.pending ? { pending: this.shown(e.pending, me) } : {}),
        changes: [...(e?.changes ?? [])].reverse().slice(0, 20),
      };
    };
    const items = CHECKLIST_ITEMS.map(line);
    const done = items.filter((i) => i.current).length;
    return { country: c, items, settings: SETTING_ITEMS.map(line), done, total: items.length, complete: done === items.length };
  }

  /**
   * How far each of these countries is: what a console row says beside the country. 2026-12-16 — and whether its rule for goods
   * nobody collects is in force (`unclaimed`): no country is switched on for parcels before it is, and one already taking them
   * without it is shown so on Where we operate.
   */
  summaries(countries: string[]): Array<{ country: string; done: number; total: number; waiting: number; unclaimed: boolean }> {
    const all = new Set([...countries.map((c) => c.trim().toUpperCase()), ...[...this.entries.values()].map((e) => e.country)]);
    return [...all]
      .filter((c) => catalogueEntry(c))
      .sort()
      .map((country) => {
        const es = CHECKLIST_ITEMS.map((item) => this.entries.get(keyOf(country, item)));
        // 2026-12-17 — a change of its own figures waiting for a second person is waiting too; only the law's lines are counted done.
        const own = SETTING_ITEMS.map((item) => this.entries.get(keyOf(country, item)));
        return { country, done: es.filter((e) => e?.current).length, total: CHECKLIST_ITEMS.length, waiting: [...es, ...own].filter((e) => e?.pending).length, unclaimed: Boolean(this.answerOf(country, 'unclaimed_goods')) };
      });
  }

  /**
   * 2026-12-16 — THE COUNTRIES TAKING PARCELS WITH NO RULE FOR GOODS NOBODY COLLECTS IN FORCE, of those given (the ones whose standing
   * lets goods be taken in): switched on before the rule was asked (grandfathered — they keep running), each told to its administrators
   * until the rule is ticked and confirmed (staff-notice.sources.ts, `unclaimedRule`).
   */
  withoutUnclaimedRule(takingGoods: string[]): string[] {
    return [...new Set(takingGoods.map((c) => c.trim().toUpperCase()))].filter((c) => catalogueEntry(c) && !this.answerOf(c, 'unclaimed_goods')).sort();
  }

  /** The answers waiting for a second person, each with who gave it: told to staff of that country (staff notices), not to them. */
  staffWaiting(): Array<{ id: string; country: string; first: { name: string; key: string } }> {
    return [...this.entries.values()].filter((e) => e.pending).map((e) => ({ id: `${e.country}:${e.item}:${e.pending!.at}`, country: e.country, first: { name: e.pending!.by, key: e.pending!.byKey } }));
  }

  /* ----------------------------------------------------------------- write -- */

  /** An administrator of the country answers an item (or changes an answer): it waits for a second person. */
  tick(country: string, item: string, input: { value?: unknown; source?: string; note?: string }, by: ChecklistStaff, now: number = Date.now()): CountryChecklistView {
    // Every check first: nothing is written before each has passed.
    const c = this.countryOf(country);
    const it = this.itemOf(item);
    const value = this.valueOf(it, input.value, c);
    const source = text(input.source, 300);
    // 2026-12-17 — a country's own figures are no law: the reason they are what they are is kept instead, in the same place.
    if (source.length < 5) throw refused('FIELD_REQUIRED', said(isSetting(it) ? 'refuse.checklist.sayWhyTheseFigures' : 'refuse.checklist.sayWhereTheLawIs'), { field: 'source' });
    const note = text(input.note, 500);
    const e = this.entries.get(keyOf(c, it)) ?? { country: c, item: it, changes: [] };
    const at = new Date(now).toISOString();
    this.entries.set(keyOf(c, it), {
      ...e,
      pending: { value, source, ...(note ? { note } : {}), by: by.name, byKey: by.key, at },
      changes: this.noted(e.changes, { at, by: by.name, kind: 'ticked' }),
    });
    return this.view(c, by);
  }

  /**
   * 2026-12-18 (L95) — WHAT FOLLOWS AN ANSWER CONFIRMED: told the country, the item, the value before and the value now, once it is
   * in force. RecordDeclarationService tells the parties already outstanding when working meanwhile is switched off. A listener that
   * fails never undoes the confirmation.
   */
  private readonly whenConfirmed: Array<(country: string, item: string, before: unknown, after: unknown, now: number) => void> = [];
  onConfirmed(fn: (country: string, item: string, before: unknown, after: unknown, now: number) => void): void {
    this.whenConfirmed.push(fn);
  }

  /** A second, different member of staff confirms: from now it is the country's answer. */
  confirm(country: string, item: string, by: ChecklistStaff, now: number = Date.now()): CountryChecklistView {
    const c = this.countryOf(country);
    const it = this.itemOf(item);
    const e = this.entries.get(keyOf(c, it));
    if (!e?.pending) throw refused('INVALID_STATE', said('refuse.checklist.nothingWaitsToBeConfirmed'));
    if (e.pending.byKey === by.key) throw refused('FORBIDDEN', said('refuse.checklist.aSecondPersonConfirms'));
    const at = new Date(now).toISOString();
    this.entries.set(keyOf(c, it), {
      ...e,
      current: { ...e.pending, confirmedBy: by.name, confirmedAt: at },
      pending: undefined,
      changes: this.noted(e.changes, { at, by: by.name, kind: 'confirmed' }),
    });
    for (const fn of this.whenConfirmed) {
      try {
        fn(c, it, e.current?.value, e.pending.value, now);
      } catch {
        // told best-effort: the answer stands
      }
    }
    return this.view(c, by);
  }

  /** Anybody declines an answer waiting — its giver included — with a reason. The one in force, if any, stays. */
  decline(country: string, item: string, reason: string | undefined, by: ChecklistStaff, now: number = Date.now()): CountryChecklistView {
    const c = this.countryOf(country);
    const it = this.itemOf(item);
    const e = this.entries.get(keyOf(c, it));
    if (!e?.pending) throw refused('INVALID_STATE', said('refuse.checklist.nothingWaitsToBeConfirmed'));
    const why = text(reason, 500);
    if (why.length < 5) throw refused('REASON_REQUIRED', said('refuse.checklist.sayWhyYouDecline'), { field: 'reason' });
    this.entries.set(keyOf(c, it), { ...e, pending: undefined, changes: this.noted(e.changes, { at: new Date(now).toISOString(), by: by.name, kind: 'declined', reason: why }) });
    return this.view(c, by);
  }

  /* --------------------------------------------------------------- helpers -- */

  private countryOf(country: string): string {
    const c = (country ?? '').trim().toUpperCase();
    if (!catalogueEntry(c)) throw refused('NOT_FOUND', said('refuse.checklist.notACountry', { country: c }));
    return c;
  }

  private itemOf(item: string): CountryItem {
    if (!(CHECKLIST_ITEMS as readonly string[]).includes(item) && !isSetting(item)) throw refused('NOT_FOUND', said('refuse.checklist.noSuchItem'));
    return item as CountryItem;
  }

  /** The answer, checked whole: every part of it said, each one of the choices there are. */
  private valueOf<K extends CountryItem>(item: K, raw: unknown, country: string): ChecklistValues[K] {
    const v = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const bad = (field: string) => refused('VALIDATION_FAILED', said('refuse.checklist.answerEveryPart'), { field });
    if (item === 'waiting_limits') {
      // 2026-12-17 — all four, each a whole number within its floor and ceiling (WAITING_LIMITS_BOUNDS), staff told after the reminder.
      const limits = { recordRemindDays: v.recordRemindDays, recordOverdueDays: v.recordOverdueDays, boxAtShopDays: v.boxAtShopDays, boxWithDriverDays: v.boxWithDriverDays };
      const wrong = waitingLimitsBad(limits);
      if (wrong) throw refused('VALIDATION_FAILED', said('refuse.checklist.figuresOutOfBounds'), { field: wrong });
      return limits as ChecklistValues[K];
    }
    if (item === 'driver_hours') {
      // 2026-12-18 — the day's five, each a whole number within its floor and ceiling (DRIVER_HOURS_BOUNDS), the smallest part no longer than
      // the break. The switches, the week's two and the heavy set, where a tick leaves one out, are the ones in force (else the defaults):
      // a form from before they were asked changes only what it shows; any given is checked as strictly as the five.
      const was = driverHoursOf(country);
      const heavyIn = v.heavy && typeof v.heavy === 'object' ? (v.heavy as Record<string, unknown>) : {};
      const pick = (k: string, fallback: unknown, from: Record<string, unknown> = v) => (from[k] === undefined ? fallback : from[k]);
      const hours = {
        shiftHours: v.shiftHours,
        restHours: v.restHours,
        breakAfterMinutes: v.breakAfterMinutes,
        breakMinutes: v.breakMinutes,
        breakPartMinutes: v.breakPartMinutes,
        weekHours: pick('weekHours', was.weekHours),
        weeklyRestHours: pick('weeklyRestHours', was.weeklyRestHours),
        breakReminder: pick('breakReminder', was.breakReminder),
        endForgottenShift: pick('endForgottenShift', was.endForgottenShift),
        weeklyLimits: pick('weeklyLimits', was.weeklyLimits),
        heavySet: pick('heavySet', was.heavySet),
        heavy: Object.fromEntries(DRIVER_DAY_FIELDS.map((f) => [f, pick(f, was.heavy[f], heavyIn)])),
      };
      const wrong = driverHoursBad(hours);
      if (wrong) throw refused('VALIDATION_FAILED', said('refuse.checklist.hoursOutOfBounds'), { field: wrong });
      return hours as unknown as ChecklistValues[K];
    }
    if (item === 'capital_cities') {
      // 2026-12-20 — one to four city names, each 2 to 60 letters, repeats left out.
      const checked = capitalCitiesBad(v.cities);
      if ('field' in checked) throw bad(checked.field);
      return checked as ChecklistValues[K];
    }
    if (item === 'town_names') {
      // 2026-12-20 — up to 25 pairs (the name given, the name to count it as) and up to 25 towns marked right; at least one of either.
      const checked = townNamesBad(v.merges, v.correct);
      if ('field' in checked) throw bad(checked.field);
      return checked as ChecklistValues[K];
    }
    if (item === 'self_billing') {
      // 2026-12-22 — a yes or a no; 2026-12-23 — and whether the details come first: left out, it stays as it is in force.
      if (typeof v.on !== 'boolean') throw bad('on');
      const detailsFirst = v.detailsFirst === undefined ? invoiceDetailsFirst(country) : v.detailsFirst;
      if (typeof detailsFirst !== 'boolean') throw bad('detailsFirst');
      return { on: v.on, detailsFirst } as ChecklistValues[K];
    }
    if (item === 'ai_answers' || item === 'open_longer' || item === 'signup_papers' || item === 'signup_counts' || item === 'live_map' || item === 'counter_cash' || item === 'town_standing' || item === 'fleet_numbers' || item === 'use_counts' || item === 'visit_counts' || item === 'low_rating_pause' || item === 'partner_account') {
      // 2026-12-24 — a yes or a no.
      if (typeof v.on !== 'boolean') throw bad('on');
      return { on: v.on } as ChecklistValues[K];
    }
    if (item === 'carrier_sales') {
      // 2026-12-26 — a yes or a no, and the days a carrier has to pay in; left out, they stay as they are in force.
      if (typeof v.on !== 'boolean') throw bad('on');
      const payDays = v.payDays === undefined ? carrierSalesOf(country).payDays : Number(v.payDays);
      if (!Number.isInteger(payDays) || payDays < CARRIER_PAY_DAYS_BOUNDS.least || payDays > CARRIER_PAY_DAYS_BOUNDS.most) throw bad('payDays');
      return { on: v.on, payDays } as ChecklistValues[K];
    }
    if (item === 'hand_credits') {
      // 2027-01-01 — a whole sum in the country's money; 0: always two of us.
      const above = Number(v.above);
      if (v.above === '' || v.above === null || v.above === undefined || !Number.isInteger(above) || above < HAND_CREDITS_BOUNDS.least || above > HAND_CREDITS_BOUNDS.most) throw bad('above');
      return { above } as ChecklistValues[K];
    }
    if (item === 'chat_sales') {
      // 2026-12-30 — a yes or a no, and the most one order may cost in the country's money; left out, it stays as it is in force; 0: none of its own.
      if (typeof v.on !== 'boolean') throw bad('on');
      const most = v.most === undefined ? chatSalesOf(country).most : Number(v.most);
      if (most !== undefined && most !== 0 && (!Number.isInteger(most) || most < CHAT_SALES_MOST_BOUNDS.least || most > CHAT_SALES_MOST_BOUNDS.most)) throw bad('most');
      // 2026-12-31 — whether it stands on our own page for sellers too; left out, it stays as it is in force.
      const shown = v.shown === undefined ? chatSalesOf(country).shown !== false : v.shown;
      if (typeof shown !== 'boolean') throw bad('shown');
      // …and whether a buyer who does not come may go on ordering.
      const limit = v.limit === undefined ? chatSalesOf(country).limit !== false : v.limit;
      if (typeof limit !== 'boolean') throw bad('limit');
      return { on: v.on, ...(most ? { most } : {}), ...(shown ? {} : { shown: false }), ...(limit ? {} : { limit: false }) } as ChecklistValues[K];
    }
    if (item === 'bags_overnight') {
      // 2026-12-18 (L97) — the two switches, each a yes or a no; one left out is the one in force (else the default).
      const was = bagsOvernightOf(country);
      const out = { allowed: v.allowed === undefined ? was.allowed : v.allowed, askWhereKept: v.askWhereKept === undefined ? was.askWhereKept : v.askWhereKept };
      for (const k of ['allowed', 'askWhereKept'] as const) if (typeof out[k] !== 'boolean') throw bad(k);
      return out as ChecklistValues[K];
    }
    if (item === 'unclaimed_goods') {
      const keptDays = Number(v.keptDays);
      if (!Number.isInteger(keptDays) || keptDays < 1 || keptDays > UNCLAIMED_DAYS_MAX) throw bad('keptDays');
      if (!(UNCLAIMED_NOTICES as readonly unknown[]).includes(v.notice)) throw bad('notice');
      if (!(UNCLAIMED_AFTER as readonly unknown[]).includes(v.after)) throw bad('after');
      if (!(SHOP_DOES as readonly unknown[]).includes(v.shopDoes)) throw bad('shopDoes');
      // 2026-12-18 (L20) — whether a store is offered its parcel back first: left out, the one in force (else on).
      const returnToSender = v.returnToSender === undefined ? returnToSenderOn(country) : v.returnToSender;
      if (typeof returnToSender !== 'boolean') throw bad('returnToSender');
      // 2026-12-18 — whether a private sender taking it back pays its days on the shelf: left out, the one in force (else on).
      const senderPaysHolding = v.senderPaysHolding === undefined ? senderPaysHoldingOn(country) : v.senderPaysHolding;
      if (typeof senderPaysHolding !== 'boolean') throw bad('senderPaysHolding');
      // Kept only where it is off: an answer that says nothing of it reads it on (returnToSenderOn, senderPaysHoldingOn).
      return {
        keptDays,
        notice: v.notice,
        after: v.after,
        shopDoes: v.shopDoes,
        ...(returnToSender ? {} : { returnToSender: false }),
        ...(senderPaysHolding ? {} : { senderPaysHolding: false }),
      } as ChecklistValues[K];
    }
    const asked = Array.isArray(v.asked) ? v.asked : null;
    if (!asked || asked.some((w) => !(RECORD_WHO as readonly unknown[]).includes(w))) throw bad('asked');
    // 2026-12-18 (L95) — the three switches; one left out is the one in force (else the default), any given checked as strictly.
    const was = criminalRecordRuleOf(country);
    const keepWorkingWhileOutstanding = v.keepWorkingWhileOutstanding === undefined ? was.keepWorkingWhileOutstanding : v.keepWorkingWhileOutstanding;
    const fleetTickCounts = v.fleetTickCounts === undefined ? was.fleetTickCounts : v.fleetTickCounts;
    const checkAgainMonths = v.checkAgainMonths === undefined ? was.checkAgainMonths : v.checkAgainMonths;
    if (typeof keepWorkingWhileOutstanding !== 'boolean') throw bad('keepWorkingWhileOutstanding');
    if (typeof fleetTickCounts !== 'boolean') throw bad('fleetTickCounts');
    if (recheckMonthsBad(checkAgainMonths)) throw refused('VALIDATION_FAILED', said('refuse.checklist.recheckMonths', { least: RECHECK_MONTHS_BOUNDS.least, most: RECHECK_MONTHS_BOUNDS.most }), { field: 'checkAgainMonths' });
    // Each kept only where it is not the default: an answer that says nothing of one reads its default (criminalRecordRuleOf).
    return {
      asked: RECORD_WHO.filter((w) => asked.includes(w)) as RecordWho[],
      ...(keepWorkingWhileOutstanding === CRIMINAL_RECORD_DEFAULT.keepWorkingWhileOutstanding ? {} : { keepWorkingWhileOutstanding }),
      ...(fleetTickCounts === CRIMINAL_RECORD_DEFAULT.fleetTickCounts ? {} : { fleetTickCounts }),
      ...(checkAgainMonths === CRIMINAL_RECORD_DEFAULT.checkAgainMonths ? {} : { checkAgainMonths }),
    } as ChecklistValues[K];
  }

  private shown(a: Answer, me?: ChecklistStaff): ChecklistAnswerView {
    return {
      value: a.value,
      source: a.source,
      ...(a.note ? { note: a.note } : {}),
      by: a.by,
      at: a.at,
      ...(a.confirmedBy ? { confirmedBy: a.confirmedBy, confirmedAt: a.confirmedAt } : {}),
      mine: Boolean(me && me.key === a.byKey),
    };
  }

  private noted(changes: ChecklistChange[], change: Omit<ChecklistChange, 'id'>): ChecklistChange[] {
    return [...changes, { id: `${change.at}-${randomBytes(3).toString('hex')}`, ...change }].slice(-50);
  }
}
