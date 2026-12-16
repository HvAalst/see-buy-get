import { Injectable, OnModuleDestroy, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { CompanyReadinessService } from '../../foundation/entity/company-readiness.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import {
  CHECKLIST_ITEMS,
  RECORD_WHO,
  SHOP_DOES,
  UNCLAIMED_AFTER,
  UNCLAIMED_DAYS_MAX,
  UNCLAIMED_NOTICES,
  useCountryRuleBook,
  type ChecklistItem,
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
interface Answer<K extends ChecklistItem = ChecklistItem> {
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
  item: ChecklistItem;
  current?: Answer;
  pending?: Answer;
  changes: ChecklistChange[];
}

export interface ChecklistAnswerView {
  value: ChecklistValues[ChecklistItem];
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
  item: ChecklistItem;
  state: ChecklistState;
  current?: ChecklistAnswerView;
  pending?: ChecklistAnswerView;
  changes: ChecklistChange[];
}

export interface CountryChecklistView {
  country: string;
  items: ChecklistItemView[];
  done: number;
  total: number;
  complete: boolean;
}

const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const keyOf = (country: string, item: ChecklistItem) => `${country}:${item}`;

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

  answerOf<K extends ChecklistItem>(country: string, item: K): ChecklistValues[K] | undefined {
    return this.entries.get(keyOf(country.trim().toUpperCase(), item))?.current?.value as ChecklistValues[K] | undefined;
  }

  /** The country's tick list as the console shows it. */
  view(country: string, me?: ChecklistStaff): CountryChecklistView {
    const c = this.countryOf(country);
    const items = CHECKLIST_ITEMS.map((item): ChecklistItemView => {
      const e = this.entries.get(keyOf(c, item));
      const state: ChecklistState = e?.current ? (e.pending ? 'changing' : 'done') : e?.pending ? 'waiting' : 'open';
      return {
        item,
        state,
        ...(e?.current ? { current: this.shown(e.current, me) } : {}),
        ...(e?.pending ? { pending: this.shown(e.pending, me) } : {}),
        changes: [...(e?.changes ?? [])].reverse().slice(0, 20),
      };
    });
    const done = items.filter((i) => i.current).length;
    return { country: c, items, done, total: items.length, complete: done === items.length };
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
        return { country, done: es.filter((e) => e?.current).length, total: CHECKLIST_ITEMS.length, waiting: es.filter((e) => e?.pending).length, unclaimed: Boolean(this.answerOf(country, 'unclaimed_goods')) };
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
    const value = this.valueOf(it, input.value);
    const source = text(input.source, 300);
    if (source.length < 5) throw refused('FIELD_REQUIRED', said('refuse.checklist.sayWhereTheLawIs'), { field: 'source' });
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

  private itemOf(item: string): ChecklistItem {
    if (!(CHECKLIST_ITEMS as readonly string[]).includes(item)) throw refused('NOT_FOUND', said('refuse.checklist.noSuchItem'));
    return item as ChecklistItem;
  }

  /** The answer, checked whole: every part of it said, each one of the choices there are. */
  private valueOf<K extends ChecklistItem>(item: K, raw: unknown): ChecklistValues[K] {
    const v = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const bad = (field: string) => refused('VALIDATION_FAILED', said('refuse.checklist.answerEveryPart'), { field });
    if (item === 'unclaimed_goods') {
      const keptDays = Number(v.keptDays);
      if (!Number.isInteger(keptDays) || keptDays < 1 || keptDays > UNCLAIMED_DAYS_MAX) throw bad('keptDays');
      if (!(UNCLAIMED_NOTICES as readonly unknown[]).includes(v.notice)) throw bad('notice');
      if (!(UNCLAIMED_AFTER as readonly unknown[]).includes(v.after)) throw bad('after');
      if (!(SHOP_DOES as readonly unknown[]).includes(v.shopDoes)) throw bad('shopDoes');
      return { keptDays, notice: v.notice, after: v.after, shopDoes: v.shopDoes } as ChecklistValues[K];
    }
    const asked = Array.isArray(v.asked) ? v.asked : null;
    if (!asked || asked.some((w) => !(RECORD_WHO as readonly unknown[]).includes(w))) throw bad('asked');
    return { asked: RECORD_WHO.filter((w) => asked.includes(w)) as RecordWho[] } as ChecklistValues[K];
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
