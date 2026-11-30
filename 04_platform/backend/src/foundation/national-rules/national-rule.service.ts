import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { at, countryName, day, said, type SayValue } from '../../modules/pudo/notice-words/say';
import { catalogueEntry } from '../countries/catalogue';
import { OperatorAccountService } from '../entity/operator-account.service';
import { GlosError } from '../http/glos-error';
import { PersistentMap } from '../store/persistent-map';
import { NATIONAL_RULES, nationalRule, useRuleBook, type HeldState, type NationalRule, type RuleBook, type RuleState } from './national-rules';

/** A hold one person set goes back to enforced after this long unless a second, different person confirms it. */
export const HOLD_UNCONFIRMED_DAYS = 3;
/** The furthest a review day may be set: then the hold is said again, or the rule is enforced again. */
export const HOLD_REVIEW_MAX_DAYS = 30;
const DAY = 86_400_000;

/** A rule staff set aside: who, why, on what source, until which day, and the second person who agreed. */
export interface RuleHold {
  id: string;
  state: HeldState;
  reason: string;
  /** Where the change of the law can be read: a link, or the gazette and its number. */
  source: string;
  since: string;
  by: string;
  /** What tells two members of staff apart (never shown). */
  byKey: string;
  /** The day it ends unless said again, YYYY-MM-DD: its last day. */
  reviewOn: string;
  confirmedBy?: string;
  confirmedAt?: string;
  /** The country's administrators were told its review day is near: once. */
  reviewTold?: boolean;
}

/** How many days before a review day the country's administrators are told it is coming. */
export const REVIEW_NOTICE_DAYS = 3;

export type RuleChangeKind = 'held' | 'warned' | 'confirmed' | 'enforced' | 'lapsed_unconfirmed' | 'lapsed_review' | 'number';
export interface RuleChange {
  id: string;
  rule: string;
  country: string;
  at: string;
  /** A name; `the system` where a hold ended by itself. */
  by: string;
  kind: RuleChangeKind;
  reason?: string;
  source?: string;
  reviewOn?: string;
  /** A number changed: which, from what, to what. */
  number?: { key: string; from: number; to: number };
}

export interface NationalRuleView {
  id: string;
  country: string;
  authority: string;
  law: string;
  can: HeldState[];
  state: RuleState;
  hold?: Omit<RuleHold, 'id' | 'byKey'> & { lapsesAt?: string; mine: boolean };
  numbers: Array<{ key: string; value: number; written: number; min: number; max: number; unit: string }>;
  changes: RuleChange[];
}

export interface Staff {
  name: string;
  key: string;
}

const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/**
 * 2026-11-30 — THE STATE OF EACH NATIONAL RULE, kept: enforced unless staff set it aside (national-rules.ts says what a
 * rule is and which states it can be in).
 *
 * - SET ASIDE by one administrator of the rule's country, at once, with a reason, a source and a review day at most 30
 *   days on: an emergency does not wait for two people. Every administrator who works in that country is emailed.
 * - CONFIRMED by a second, different administrator within 3 days, or the rule is enforced again by itself.
 * - REVIEWED: on its review day the rule is enforced again unless it was said again (set aside afresh, confirmed afresh).
 * - ENFORCED AGAIN by one administrator at once: going back to the law waits for nobody.
 * - ITS NUMBERS (how many days a code lasts) changed by one administrator, within the bounds written with the rule.
 * Every one of these is kept in the changes, with who and why; nothing is ever deleted from them but the oldest beyond 500.
 */
@Injectable()
export class NationalRuleService implements RuleBook, OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(NationalRuleService.name);
  private readonly holds = new PersistentMap<string, RuleHold>('national-rule-holds');
  private readonly numbers = new PersistentMap<string, Record<string, number>>('national-rule-numbers');
  private readonly changes = new PersistentMap<string, RuleChange>('national-rule-changes');
  private timer?: ReturnType<typeof setInterval>;

  constructor(@Optional() private readonly staff?: OperatorAccountService) {
    // From the first line of the server's life: a rule's own code asks the register, and the register is this.
    useRuleBook(this);
  }

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => {
      try {
        this.sweep();
      } catch (err) {
        this.logger.warn(`the national rules sweep did not run: ${(err as Error).message}`);
      }
    }, 600_000);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    useRuleBook(undefined);
  }

  /* ------------------------------------------------------------------ read -- */

  /** When an unconfirmed hold goes back by itself. */
  private lapsesAt(h: RuleHold): number {
    return Date.parse(h.since) + HOLD_UNCONFIRMED_DAYS * DAY;
  }

  /** The last moment of its review day (UTC): the day itself still counts. */
  private reviewEnds(h: RuleHold): number {
    return Date.parse(`${h.reviewOn}T00:00:00Z`) + DAY;
  }

  /** Why a hold no longer counts, if it does not. */
  private over(h: RuleHold, now: number): 'lapsed_unconfirmed' | 'lapsed_review' | undefined {
    if (now >= this.reviewEnds(h)) return 'lapsed_review';
    if (!h.confirmedAt && now >= this.lapsesAt(h)) return 'lapsed_unconfirmed';
    return undefined;
  }

  stateOf(id: string, now: number = Date.now()): RuleState {
    const h = this.holds.get(id);
    return h && !this.over(h, now) ? h.state : 'enforced';
  }

  numberOf(id: string, key: string): number | undefined {
    return this.numbers.get(id)?.[key];
  }

  private numberNow(rule: NationalRule, key: string): number {
    const written = rule.numbers![key];
    const set = this.numberOf(rule.id, key);
    return set !== undefined && set >= written.min && set <= written.max ? set : written.value;
  }

  /** Every national rule, as the console shows it: its state, who set it aside and until when, its numbers, its last changes. */
  view(me?: Staff, now: number = Date.now()): { rules: NationalRuleView[]; unconfirmedDays: number; reviewMaxDays: number } {
    const all = [...this.changes.values()].sort((a, b) => (a.at < b.at ? 1 : -1));
    const rules = (NATIONAL_RULES as readonly NationalRule[]).map((rule): NationalRuleView => {
      const held = this.holds.get(rule.id);
      const h = held && !this.over(held, now) ? held : undefined;
      return {
        id: rule.id,
        country: rule.country,
        authority: rule.authority,
        law: rule.law,
        can: [...rule.can],
        state: h ? h.state : 'enforced',
        ...(h
          ? {
              hold: {
                state: h.state,
                reason: h.reason,
                source: h.source,
                since: h.since,
                by: h.by,
                reviewOn: h.reviewOn,
                ...(h.confirmedBy ? { confirmedBy: h.confirmedBy, confirmedAt: h.confirmedAt } : { lapsesAt: new Date(this.lapsesAt(h)).toISOString() }),
                mine: Boolean(me && me.key === h.byKey),
              },
            }
          : {}),
        numbers: Object.entries(rule.numbers ?? {}).map(([key, n]) => ({ key, value: this.numberNow(rule, key), written: n.value, min: n.min, max: n.max, unit: n.unit })),
        changes: all.filter((c) => c.rule === rule.id).slice(0, 20),
      };
    });
    return { rules, unconfirmedDays: HOLD_UNCONFIRMED_DAYS, reviewMaxDays: HOLD_REVIEW_MAX_DAYS };
  }

  /* ----------------------------------------------------------------- write -- */

  /** The rule of that country by that name: a rule of another country is not found under this one. */
  private ruleOf(country: string, id: string): NationalRule {
    const rule = (NATIONAL_RULES as readonly NationalRule[]).find((r) => r.id === id && r.country === country.trim().toUpperCase());
    if (!rule) throw new GlosError('NOT_FOUND', 'No such national rule in that country');
    return rule;
  }

  private why(input: { reason?: string; source?: string }): { reason: string; source: string } {
    const reason = text(input.reason, 500);
    const source = text(input.source, 300);
    if (reason.length < 10) throw new GlosError('FIELD_REQUIRED', 'Say why, in a sentence: it is kept with the change and sent to every administrator of the country', { field: 'reason' });
    if (source.length < 5) throw new GlosError('FIELD_REQUIRED', 'Say where the change of the law can be read: a link, or the gazette and its number', { field: 'source' });
    return { reason, source };
  }

  /** Set a rule aside — to warn only, or on hold — at once. Said again while it is set aside, it starts afresh and needs confirming afresh. */
  hold(country: string, id: string, input: { state?: string; reason?: string; source?: string; reviewOn?: string }, by: Staff, now: number = Date.now()): NationalRuleView {
    const rule = this.ruleOf(country, id);
    // The step that can say no comes first: nothing is written before every check has passed.
    if (!rule.can.length) throw new GlosError('INVALID_STATE', 'This rule cannot be set aside: it is changed in a release, never held');
    const state = input.state as HeldState;
    if (!rule.can.includes(state)) throw new GlosError('VALIDATION_FAILED', `This rule can be set to: ${rule.can.join(', ')}`, { field: 'state' });
    const { reason, source } = this.why(input);
    const reviewOn = text(input.reviewOn, 10);
    const reviewAt = Date.parse(`${reviewOn}T00:00:00Z`);
    const real = /^\d{4}-\d{2}-\d{2}$/.test(reviewOn) && !Number.isNaN(reviewAt) && new Date(reviewAt).toISOString().slice(0, 10) === reviewOn;
    if (!real) throw new GlosError('FIELD_REQUIRED', 'Give the day this is looked at again', { field: 'reviewOn' });
    const today = new Date(now).toISOString().slice(0, 10);
    if (reviewOn <= today) throw new GlosError('VALIDATION_FAILED', 'The review day is after today', { field: 'reviewOn' });
    if (reviewAt - now > HOLD_REVIEW_MAX_DAYS * DAY) throw new GlosError('VALIDATION_FAILED', `The review day is at most ${HOLD_REVIEW_MAX_DAYS} days on: a hold is a bridge until the rule is changed, and is said again if it is still needed then`, { field: 'reviewOn' });
    const h: RuleHold = { id: rule.id, state, reason, source, since: new Date(now).toISOString(), by: by.name, byKey: by.key, reviewOn };
    this.holds.set(rule.id, h);
    this.note(rule, by.name, { kind: state === 'hold' ? 'held' : 'warned', reason, source, reviewOn }, now);
    this.tell(
      rule,
      said(state === 'hold' ? 'mail.national-rule-news.held.what' : 'mail.national-rule-news.warned.what', { by: by.name, ...this.named(rule), reason, source }),
      said('mail.national-rule-news.held.next', { lapses: at(new Date(this.lapsesAt(h)).toISOString().slice(0, 16).replace('T', ' '), new Date(this.lapsesAt(h)).toISOString()), review: day(reviewOn, reviewOn) }),
      now,
    );
    return this.one(rule, by, now);
  }

  /** A second, different administrator agrees: it stays until its review day. */
  confirm(country: string, id: string, by: Staff, now: number = Date.now()): NationalRuleView {
    const rule = this.ruleOf(country, id);
    const h = this.holds.get(rule.id);
    if (!h || this.over(h, now)) throw new GlosError('INVALID_STATE', 'This rule is enforced: there is nothing to confirm');
    if (h.confirmedAt) throw new GlosError('INVALID_STATE', `${h.confirmedBy} confirmed it already`);
    if (h.byKey === by.key) throw new GlosError('FORBIDDEN', 'A second, different administrator confirms it — not the one who set it aside');
    this.holds.set(rule.id, { ...h, confirmedBy: by.name, confirmedAt: new Date(now).toISOString() });
    this.note(rule, by.name, { kind: 'confirmed', reviewOn: h.reviewOn }, now);
    this.tell(rule, said('mail.national-rule-news.confirmed.what', { by: by.name, first: h.by, ...this.named(rule) }), said('mail.national-rule-news.confirmed.next', { review: day(h.reviewOn, h.reviewOn) }), now);
    return this.one(rule, by, now);
  }

  /** Back to the law, at once, by one administrator. */
  enforce(country: string, id: string, input: { reason?: string }, by: Staff, now: number = Date.now()): NationalRuleView {
    const rule = this.ruleOf(country, id);
    const h = this.holds.get(rule.id);
    if (!h || this.over(h, now)) throw new GlosError('INVALID_STATE', 'This rule is enforced already');
    const reason = text(input.reason, 500);
    if (reason.length < 10) throw new GlosError('FIELD_REQUIRED', 'Say why, in a sentence: it is kept with the change and sent to every administrator of the country', { field: 'reason' });
    this.holds.delete(rule.id);
    this.note(rule, by.name, { kind: 'enforced', reason }, now);
    this.tell(rule, said('mail.national-rule-news.enforced.what', { by: by.name, ...this.named(rule), reason }), said('mail.national-rule-news.enforced.next'), now);
    return this.one(rule, by, now);
  }

  /** One of a rule's numbers, as the law now reads: within the bounds written with the rule, counted from now. */
  setNumber(country: string, id: string, input: { key?: string; value?: number; reason?: string; source?: string }, by: Staff, now: number = Date.now()): NationalRuleView {
    const rule = this.ruleOf(country, id);
    const key = text(input.key, 40);
    const written = rule.numbers?.[key];
    if (!written) throw new GlosError('VALIDATION_FAILED', 'This rule has no such number', { field: 'key' });
    const value = Number(input.value);
    if (!Number.isInteger(value) || value < written.min || value > written.max) throw new GlosError('VALIDATION_FAILED', `A whole number from ${written.min} to ${written.max} ${written.unit}`, { field: 'value' });
    const { reason, source } = this.why(input);
    const from = this.numberNow(rule, key);
    if (from === value) throw new GlosError('INVALID_STATE', `It is ${value} ${written.unit} already`);
    this.numbers.set(rule.id, { ...(this.numbers.get(rule.id) ?? {}), [key]: value });
    this.note(rule, by.name, { kind: 'number', reason, source, number: { key, from, to: value } }, now);
    this.tell(rule, said('mail.national-rule-news.number.what', { by: by.name, ...this.named(rule), key, from, to: value, reason, source }), said('mail.national-rule-news.number.next'), now);
    return this.one(rule, by, now);
  }

  /**
   * Every ten minutes: a hold nobody confirmed in time, or whose review day passed, is written down as ended and its
   * country's administrators are told. The rule itself was enforced again from that moment whether this ran or not
   * (`stateOf` reads the dates): this only says it.
   */
  sweep(now: number = Date.now()): number {
    let ended = 0;
    for (const h of [...this.holds.values()]) {
      const why = this.over(h, now);
      if (!why) {
        // 2026-11-30 — a rule that goes back by itself says so beforehand: three days before its review day, once, and only
        // of a hold that will last until then (an unconfirmed one ends sooner, and its own email said when).
        const known = (NATIONAL_RULES as readonly NationalRule[]).find((r) => r.id === h.id);
        const lastsToReview = Boolean(h.confirmedAt) || this.lapsesAt(h) >= this.reviewEnds(h);
        if (known && !h.reviewTold && lastsToReview && this.reviewEnds(h) - now <= REVIEW_NOTICE_DAYS * DAY) {
          this.holds.set(h.id, { ...h, reviewTold: true });
          this.tell(known, said('mail.national-rule-news.reviewSoon.what', { ...this.named(known), review: day(h.reviewOn, h.reviewOn), by: h.by }), said('mail.national-rule-news.reviewSoon.next'), now);
        }
        continue;
      }
      const rule = (NATIONAL_RULES as readonly NationalRule[]).find((r) => r.id === h.id);
      this.holds.delete(h.id);
      ended += 1;
      if (!rule) continue;
      this.note(rule, 'the system', { kind: why, reviewOn: h.reviewOn }, now);
      this.tell(
        rule,
        why === 'lapsed_review' ? said('mail.national-rule-news.lapsedReview.what', this.named(rule)) : said('mail.national-rule-news.lapsedUnconfirmed.what', { ...this.named(rule), by: h.by, days: HOLD_UNCONFIRMED_DAYS }),
        said('mail.national-rule-news.lapsed.next'),
        now,
      );
    }
    return ended;
  }

  /* --------------------------------------------------------------- helpers -- */

  private one(rule: NationalRule, me: Staff, now: number): NationalRuleView {
    return this.view(me, now).rules.find((r) => r.id === rule.id)!;
  }

  /** The rule and its country as a phrase says them. */
  private named(rule: NationalRule): { rule: SayValue; country: SayValue } {
    return { rule: said(`mail.national-rule-news.rule.${rule.id}` as never), country: countryName(catalogueEntry(rule.country)?.name ?? rule.country, rule.country) };
  }

  private note(rule: NationalRule, by: string, change: Omit<RuleChange, 'id' | 'rule' | 'country' | 'at' | 'by'>, now: number): void {
    const id = `${new Date(now).toISOString()}-${randomBytes(4).toString('hex')}`;
    this.changes.set(id, { id, rule: rule.id, country: rule.country, at: new Date(now).toISOString(), by, ...change });
    const all = [...this.changes.values()].sort((a, b) => (a.at < b.at ? 1 : -1));
    for (const old of all.slice(500)) this.changes.delete(old.id);
  }

  private tell(rule: NationalRule, what: SayValue, next: SayValue, now: number): void {
    try {
      this.staff?.tellAdministratorsOf(rule.country, what, next, now);
    } catch (err) {
      // The change stands whether or not the email left: it is in the changes, and on the screen.
      this.logger.warn(`administrators of ${rule.country} were not told of ${rule.id}: ${(err as Error).message}`);
    }
  }
}
