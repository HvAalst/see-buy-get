import { Inject, Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { reaches } from '../../foundation/auth/staff-countries';
import { countriesPaying } from '../../foundation/auth/staff-country.registry';
import { staffMay } from '../../foundation/auth/staff-roles';
import { COUNTRY_CATALOGUE, catalogueEntry } from '../../foundation/countries/catalogue';
import { OperatorAccountService, operatorKey, staffIdOf } from '../../foundation/entity/operator-account.service';
import { sameSigner, type Signer } from '../../foundation/entity/same-person';
import { CENTRAL_BANKS_URL, MARKET_URL, decideRate, fxFeedOn, readCentralBanks, readMarket, type DayRates, type FxDailySource, type RateDecision } from '../../foundation/money/fx-feed';
import { FX_BASE, FX_BY_HAND, FxService } from '../../foundation/money/fx.service';
import { PresenceService } from '../../foundation/presence/presence.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/** What asks the internet: Node's own fetch, or a test's stand-in. */
export type RateFetcher = (url: string, init: { signal: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;
export const RATE_FETCHER = Symbol('RATE_FETCHER');

const HOUR_MS = 3_600_000;
/** A reading is due this long after the last good one: twice a day, so a rate published in the afternoon is in by night. */
export const READ_EVERY_H = 12;
/** A rate in use this long without either source confirming it is told to staff: two days of readings that gave nothing. */
export const RATE_OLD_H = 48;
/**
 * The daily rate moved this far since a rate was set by hand: told to staff. It was right when it was set, and may not be now. 2027-01-01 —
 * since then, no longer the distance itself: a rate two of us agreed on further off than this was called wrong the minute it was approved.
 */
export const HAND_FAR = 0.05;
/** Changes kept to be read, per currency. */
const KEEP_CHANGES = 30;
const DAY_MS = 86_400_000;
/** The furthest away the last day of a rate by hand may be: a contract's year. */
export const HAND_DAYS_MAX = 366;
/** Whoever asked is told what became of it for this long; after that the notice is done with, read or not. */
const TOLD_FOR_MS = 14 * DAY_MS;

/** A member of staff: by name for the record, by key to tell two apart (staff-of.ts). */
export interface RateStaff {
  name: string;
  key: string;
}

/**
 * 2027-01-01 — A RATE AS ITS SOURCE WRITES IT: one `one` is so many `in`. A bank in Europe writes 1 EUR = 1.07 USD, one in Ethiopia
 * 1 USD = 161.77 ETB and, a line below it, 1 EUR = 173.05 ETB: whoever had to turn that round by head turned it the wrong way. One of the two
 * is the currency itself, the other one we hold a rate for.
 */
export interface QuotedRate {
  one: string;
  is: number;
  in: string;
}

/** What a rate by hand carries beside its figure: as its source writes it, where that stands, and the last day it is used (YYYY-MM-DD). */
export interface ByHand {
  quoted?: QuotedRate;
  source?: string;
  link?: string;
  /** Absent: until one of us goes back to the daily rate. */
  until?: string;
}

/** What is asked for: how many of the currency one US dollar buys, or the same as its source writes it. */
export interface RateAsk extends ByHand {
  perBase?: number;
  reason: string;
}

/** `ended`: its last day was over and the daily rate took over, by itself. */
export type RateChangeKind = 'hand' | 'declined' | 'withdrawn' | 'daily' | 'ended';
export interface RateChange {
  at: string;
  kind: RateChangeKind;
  by: string;
  /** Who asked, where another member of staff approved or declined it. */
  askedBy?: string;
  /** The rate before and after, where it changed; for one declined or withdrawn, what was asked. */
  from?: number;
  to?: number;
  reason?: string;
}

interface RateDesk {
  currency: string;
  /** What the central banks (or, after days of silence, the market) last said: used, unless the rate is held or set by hand. */
  daily?: { perBase: number; day: string; from: FxDailySource; at: string };
  /** The other source's word on the same day, to compare. */
  market?: { perBase: number; day: string };
  /** A daily rate not taken on one source's word: since when, and why. */
  held?: { perBase: number; day: string; from: FxDailySource; why: 'differs' | 'unchecked'; other?: number; since: string };
  /** `dailyThen`: what the daily rate was as it was approved. */
  hand?: { askedBy: string; approvedBy: string; at: string; reason: string; dailyThen?: number } & ByHand;
  proposal?: { perBase: number; reason: string; by: string; byKey: string; at: string } & ByHand;
  /** What became of the last rate asked for, told to whoever asked. */
  answered?: { used: boolean; at: string; askedKey: string };
  changes: RateChange[];
}

type OnStaff = ReturnType<OperatorAccountService['onStaff']>[number];

const utcDay = (at: number): string => new Date(at).toISOString().slice(0, 10);
/** Has its last day passed? That day is used to its end. */
const isOver = (h: ByHand, now: number): boolean => Boolean(h.until && utcDay(now) > h.until);
/** A day there is, not behind us and no more than a year ahead. */
function lastDayFits(day: string, now: number): boolean {
  const at = /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(`${day}T00:00:00Z`) : NaN;
  return Number.isFinite(at) && utcDay(at) === day && day >= utcDay(now) && at - now <= HAND_DAYS_MAX * DAY_MS;
}
const besideOf = ({ quoted, source, link, until }: ByHand): ByHand => ({ ...(quoted ? { quoted } : {}), ...(source ? { source } : {}), ...(link ? { link } : {}), ...(until ? { until } : {}) });

interface FeedState {
  /** When a source last answered, and when we last asked. */
  lastAt?: string;
  triedAt?: string;
  /** The sources that gave nothing the last time they were asked. */
  silent: FxDailySource[];
}

/** One currency as the console shows it: how many of it one US dollar buys, where that comes from, and what waits. */
export interface ExchangeRateView {
  currency: string;
  /** The countries of ours that pay with it and take part (switched on, or taking sign-ups): none where the currency only stands ready. */
  countries: string[];
  perBase?: number;
  /** `start`: typed when the platform was built, never confirmed since. */
  from?: FxDailySource | 'hand' | 'start';
  /** The market day the rate is of, and when it was last confirmed (or set). */
  day?: string;
  at?: string;
  /** Nobody has confirmed it for two days: said only where this server reads the daily rates. */
  old: boolean;
  daily?: { perBase: number; day: string; from: FxDailySource };
  /** For a rate set by hand: how far it lies from the daily one, in percent (minus: below it). */
  apartPct?: number;
  held?: { perBase: number; day: string; from: FxDailySource; why: 'differs' | 'unchecked'; other?: number; since: string };
  /** `over`: its last day has passed and it is still in use, because the daily rate could not be trusted to take over. */
  hand?: { askedBy: string; approvedBy: string; at: string; reason: string; over?: boolean; drifted?: boolean } & ByHand;
  /** A rate asked for, waiting for a second member of staff; `mine`: the reader asked, so another approves. `movePct`: how far it lies from the rate in use. */
  proposal?: { perBase: number; reason: string; by: string; at: string; mine: boolean; movePct?: number } & ByHand;
  /** 2027-01-01 — every country that pays with it, ours already or not: a rate for it counts in all of them. */
  paysIn: string[];
  /** 2027-01-01 — who else keeps its money and can be the second person, by name. Absent where this server does not know its staff. */
  seconds?: string[];
  changes: RateChange[];
}

export interface ExchangeRateList {
  base: string;
  /** 2027-01-01 — how many euros one US dollar buys, for everybody who keeps a rate: a bank's list has the euro's line beside the dollar's. */
  euro?: number;
  feed: { on: boolean; lastAt?: string; silent: FxDailySource[] };
  items: ExchangeRateView[];
}

/**
 * 2026-12-24 — THE EXCHANGE RATES (the owner: "If exchange is automated then build it"). The rates every price across two currencies stands
 * on are read by themselves, twice a day (fx-feed.ts: from where, and what is taken blindly and what is not). Common practice for a rate book:
 *  - the DAILY rate is used unless staff say otherwise, and a figure that moved far on one source's word is held and told, never used;
 *  - staff may set a rate BY HAND — a contract's rate, a source that is wrong — with a reason, and a different member of staff approves it.
 *    The daily rate then no longer replaces it, but is still shown beside it, with how far apart they are;
 *  - 2027-01-01 — a rate by hand HAS A LAST DAY, unless staff say it has none: after it the daily one takes over by itself. Before, one set for
 *    a bad morning stood for months, and was only told of once it lay a twentieth off;
 *  - going back to the daily rate is one person's act: it puts back what everybody gets anyway.
 * A price already agreed keeps the rate it was agreed at: every quote and every job freezes its own.
 */
@Injectable()
export class ExchangeRatesService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(ExchangeRatesService.name);
  private readonly desks = new PersistentMap<string, RateDesk>('fx-desk');
  private readonly feed = new PersistentMap<string, FeedState>('fx-feed');
  private timers: Array<ReturnType<typeof setTimeout>> = [];
  private reading = false;

  constructor(
    private readonly fx: FxService,
    private readonly presence: PresenceService,
    @Optional() @Inject(RATE_FETCHER) private readonly fetcher: RateFetcher = (url, init) => fetch(url, init),
    // 2027-01-01 — who else of ours can be the second person.
    @Optional() private readonly staff?: OperatorAccountService,
  ) {}

  onApplicationBootstrap(): void {
    const look = () => {
      // A rate by hand ends on its day wherever it was set, on a server that does not read the daily rates too.
      this.endHandRates();
      if (fxFeedOn()) void this.tick().catch((err) => this.logger.warn(`the exchange rates were not read: ${(err as Error).message}`));
    };
    // Not in the way of a server starting, and then every hour: a reading is due twice a day, and one that failed is tried again.
    const first = setTimeout(look, 20_000);
    const hourly = setInterval(look, HOUR_MS);
    for (const t of [first, hourly]) t.unref?.();
    this.timers = [first, hourly];
  }

  onModuleDestroy(): void {
    for (const t of this.timers) clearTimeout(t);
  }

  /* --------------------------------------------------------------- the feed -- */

  /** Read if it is time: half a day after the last good reading, or at the next look where a source gave nothing. */
  async tick(now: number = Date.now()): Promise<boolean> {
    const s = this.state();
    const due = !s.lastAt || now - Date.parse(s.lastAt) >= READ_EVERY_H * HOUR_MS || s.silent.length > 0;
    if (!due || this.reading) return false;
    this.reading = true;
    try {
      const [official, market] = await Promise.all([this.ask(CENTRAL_BANKS_URL, readCentralBanks), this.ask(MARKET_URL, readMarket)]);
      this.take(official, market, now);
      return true;
    } finally {
      this.reading = false;
    }
  }

  private async ask(url: string, read: (body: unknown) => DayRates): Promise<DayRates> {
    try {
      const res = await this.fetcher(url, { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`answered ${res.status}`);
      return read(await res.json());
    } catch (err) {
      this.logger.warn(`${new URL(url).hostname} gave no exchange rates: ${(err as Error).message}`);
      return {};
    }
  }

  /** What two readings say, put in the book: every currency of every country, and whatever else the book already holds. */
  take(official: DayRates, market: DayRates, now: number = Date.now()): void {
    const at = new Date(now).toISOString();
    const silent: FxDailySource[] = [...(Object.keys(official).length ? [] : ['central_banks' as const]), ...(Object.keys(market).length ? [] : ['market' as const])];
    const before = this.state();
    this.feed.set('state', { ...(silent.length < 2 ? { lastAt: at } : before.lastAt ? { lastAt: before.lastAt } : {}), triedAt: at, silent });
    if (silent.length === 2) return;
    for (const currency of this.known()) {
      const inUse = this.fx.point(currency);
      const d = decideRate(inUse, official[currency], market[currency], now);
      if (d.act === 'keep') continue;
      const desk = this.desk(currency);
      desk.daily = { perBase: d.perBase, day: d.day, from: d.from, at };
      const other = market[currency];
      desk.market = other ? { perBase: other.perBase, day: other.day } : undefined;
      if (d.act === 'hold' && !desk.hand) {
        desk.held = { perBase: d.perBase, day: d.day, from: d.from, why: d.why, ...(d.other !== undefined ? { other: d.other } : {}), since: desk.held?.since ?? at };
      } else {
        desk.held = undefined;
      }
      this.desks.set(currency, desk);
      // A rate set by hand stays until staff go back to the daily one.
      if (d.act === 'take' && !desk.hand) this.fx.setRate(currency, d.perBase, d.from, d.day, now);
    }
    this.endHandRates(now);
  }

  /**
   * 2027-01-01 — THE RATES BY HAND WHOSE LAST DAY IS OVER: the daily one takes over by itself, as it would at the press of a button. Where there
   * is none, or the two sources disagree about it, the rate by hand stays and staff are told (toLookAt: `ended`), and it is tried again.
   */
  endHandRates(now: number = Date.now()): string[] {
    const ended: string[] = [];
    for (const { currency, hand } of [...this.desks.values()]) {
      if (!hand || !isOver(hand, now)) continue;
      const desk = this.desk(currency);
      const d = this.dailyNow(desk, now);
      if (d.act !== 'take') continue;
      this.toDaily(desk, d, { kind: 'ended', by: '' }, now);
      ended.push(currency);
    }
    return ended;
  }

  /* --------------------------------------------------------------- by staff -- */

  list(me?: RateStaff, now: number = Date.now()): ExchangeRateList {
    const s = this.state();
    const ours = this.ours();
    const people = this.staff?.onStaff();
    const items = this.known().map((c) => this.shown(c, me, now, ours, people));
    // Those of a country of ours first, then by their code.
    items.sort((a, b) => Number(b.countries.length > 0) - Number(a.countries.length > 0) || a.currency.localeCompare(b.currency));
    const euro = this.fx.point('EUR')?.perBase;
    return { base: FX_BASE, ...(euro ? { euro } : {}), feed: { on: fxFeedOn(), ...(s.lastAt ? { lastAt: s.lastAt } : {}), silent: s.silent }, items };
  }

  /**
   * A rate asked for by hand: how many of the currency one US dollar buys, or the figure as its source writes it, and why. In use once a
   * different member of staff approves it.
   */
  propose(currency: string, ask: RateAsk, by: RateStaff, now: number = Date.now()): ExchangeRateView {
    const code = this.require(currency);
    const quoted = ask.quoted ? { one: ask.quoted.one.trim().toUpperCase(), is: ask.quoted.is, in: ask.quoted.in.trim().toUpperCase() } : undefined;
    const perBase = quoted ? this.perBaseOf(code, quoted) : (ask.perBase ?? NaN);
    if (!Number.isFinite(perBase) || perBase <= 0 || perBase > 1e9) throw refused('AMOUNT_INVALID', said('refuse.fxRates.notARate'), { field: quoted ? 'quoted' : 'perBase' });
    const why = this.why(ask.reason);
    const link = ask.link?.trim();
    if (link && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(link)) throw refused('INVALID_INPUT', said('refuse.fxRates.link'), { field: 'link' });
    if (ask.until && !lastDayFits(ask.until, now)) throw refused('INVALID_INPUT', said('refuse.fxRates.until'), { field: 'until' });
    const source = ask.source?.trim();
    const desk = this.desk(code);
    if (desk.proposal) throw refused('INVALID_STATE', said('refuse.fxRates.alreadyWaits', { currency: code }));
    const beside: ByHand = { ...(quoted ? { quoted } : {}), ...(source ? { source } : {}), ...(link ? { link } : {}), ...(ask.until ? { until: ask.until } : {}) };
    desk.proposal = { perBase, reason: why, by: by.name, byKey: by.key, at: new Date(now).toISOString(), ...beside };
    desk.answered = undefined;
    this.desks.set(code, desk);
    return this.shown(code, by, now);
  }

  /** What a rate as its source writes it comes to, in the currency for one US dollar; through the other currency's rate where it is not the dollar. */
  private perBaseOf(code: string, q: QuotedRate): number {
    const other = q.one === code ? q.in : q.in === code ? q.one : undefined;
    if (!other || other === code) throw refused('INVALID_INPUT', said('refuse.fxRates.quoted', { currency: code }), { field: 'quoted' });
    const per = other === FX_BASE ? 1 : this.fx.point(other)?.perBase;
    if (!per) throw refused('INVALID_STATE', said('refuse.fxRates.noRateFor', { currency: other }), { field: 'quoted' });
    if (!Number.isFinite(q.is) || q.is <= 0) return NaN;
    return Number((q.one === code ? per / q.is : per * q.is).toPrecision(10));
  }

  /** `askedAt`: when the rate the reader looked at was asked for, so nobody approves another than the one they saw. */
  approve(currency: string, by: RateStaff, now: number = Date.now(), askedAt?: string): ExchangeRateView {
    const code = this.require(currency);
    const desk = this.desk(code);
    const p = this.waiting(desk);
    if (sameSigner({ name: p.by, key: p.byKey }, by)) throw refused('FORBIDDEN', said('refuse.fxRates.secondPerson'));
    if (askedAt && askedAt !== p.at) throw refused('INVALID_STATE', said('refuse.fxRates.changed', { currency: code }));
    if (p.until && isOver(p, now)) throw refused('INVALID_STATE', said('refuse.fxRates.untilPast'));
    const at = new Date(now).toISOString();
    const was = this.fx.point(code)?.perBase;
    this.fx.setRate(code, p.perBase, FX_BY_HAND, undefined, now);
    desk.hand = { askedBy: p.by, approvedBy: by.name, at, reason: p.reason, ...besideOf(p), ...(desk.daily ? { dailyThen: desk.daily.perBase } : {}) };
    desk.answered = { used: true, at, askedKey: p.byKey };
    desk.proposal = undefined;
    desk.held = undefined;
    this.note(desk, { at, kind: 'hand', by: by.name, askedBy: p.by, ...(was !== undefined ? { from: was } : {}), to: p.perBase, reason: p.reason });
    return this.shown(code, by, now);
  }

  /** Not used: by another member of staff, or taken back by whoever asked. Either way it says why. */
  decline(currency: string, reason: string, by: RateStaff, now: number = Date.now()): ExchangeRateView {
    const code = this.require(currency);
    const desk = this.desk(code);
    const p = this.waiting(desk);
    const why = this.why(reason);
    const own = sameSigner({ name: p.by, key: p.byKey }, by);
    desk.proposal = undefined;
    const at = new Date(now).toISOString();
    if (!own) desk.answered = { used: false, at, askedKey: p.byKey };
    this.note(desk, { at, kind: own ? 'withdrawn' : 'declined', by: by.name, ...(own ? {} : { askedBy: p.by }), to: p.perBase, reason: why });
    return this.shown(code, by, now);
  }

  /** Back to the daily rate, by one member of staff: refused where there is none to go back to, or where the two sources disagree about it. */
  backToDaily(currency: string, by: RateStaff, now: number = Date.now()): ExchangeRateView {
    const code = this.require(currency);
    const desk = this.desk(code);
    if (!desk.hand) throw refused('INVALID_STATE', said('refuse.fxRates.notByHand', { currency: code }));
    const d = this.dailyNow(desk, now);
    if (d.act === 'keep') throw refused('INVALID_STATE', said('refuse.fxRates.noDaily', { currency: code }));
    if (d.act === 'hold') throw refused('INVALID_STATE', said('refuse.fxRates.dailyUnsure', { currency: code }));
    this.toDaily(desk, d, { kind: 'daily', by: by.name }, now);
    return this.shown(code, by, now);
  }

  /** May the daily rate take the place of the one by hand? Asked of what was read last: how long the central banks were silent matters to a reading, not to this. */
  private dailyNow(desk: RateDesk, now: number): RateDecision {
    const inUse = this.fx.point(desk.currency);
    const { daily } = desk;
    if (!daily) return { act: 'keep', why: 'no_answer' };
    return decideRate(inUse && { ...inUse, at: new Date(0).toISOString() }, daily.from === 'central_banks' ? daily : undefined, desk.market, now);
  }

  private toDaily(desk: RateDesk, d: Extract<RateDecision, { act: 'take' }>, how: Pick<RateChange, 'kind' | 'by'>, now: number): void {
    const was = this.fx.point(desk.currency)?.perBase;
    // It is as old as its last reading, not as this press.
    this.fx.setRate(desk.currency, d.perBase, d.from, d.day, Date.parse(desk.daily!.at));
    desk.hand = undefined;
    desk.held = undefined;
    this.note(desk, { at: new Date(now).toISOString(), ...how, ...(was !== undefined ? { from: was } : {}), to: d.perBase });
  }

  /* ---------------------------------------------------------- staff notices -- */

  /** A rate asked for by hand, waiting for a second member of staff (`first` is not told of it). */
  staffWaiting(): Array<{ currency: string; at: string; first: Signer }> {
    return [...this.desks.values()].flatMap((d) => (d.proposal ? [{ currency: d.currency, at: d.proposal.at, first: { name: d.proposal.by, key: d.proposal.byKey } }] : []));
  }

  /** 2027-01-01 — whoever asked for a rate is told what became of it: in use, or not used. By their staff account; nobody is, who has none. */
  answers(now: number = Date.now()): Array<{ currency: string; at: string; used: boolean; staffId: string }> {
    return [...this.desks.values()].flatMap(({ currency, answered: a }) => {
      const staffId = a && now - Date.parse(a.at) < TOLD_FOR_MS ? staffIdOf(a.askedKey) : undefined;
      return a && staffId ? [{ currency, at: a.at, used: a.used, staffId }] : [];
    });
  }

  /**
   * The rates staff should look at, of currencies a country of ours pays with: a daily one held, one nobody confirmed for two days, one set by
   * hand whose last day is over or that has drifted from the daily one. Each once while it lasts.
   */
  toLookAt(now: number = Date.now()): Array<{ currency: string; why: 'held' | 'old' | 'ended' | 'drifted' }> {
    const ours = this.ours();
    const out: Array<{ currency: string; why: 'held' | 'old' | 'ended' | 'drifted' }> = [];
    for (const currency of [...ours.keys()].filter((c) => c !== FX_BASE).sort()) {
      const v = this.shown(currency, undefined, now, ours);
      if (v.held) out.push({ currency, why: 'held' });
      else if (v.old) out.push({ currency, why: 'old' });
      else if (v.hand?.over) out.push({ currency, why: 'ended' });
      else if (v.hand?.drifted) out.push({ currency, why: 'drifted' });
    }
    return out;
  }

  /* ------------------------------------------------------------------------ -- */

  /** Every currency we may have to price in: each country's, and any the book already holds. Never the dollar: it is the measure. */
  private known(): string[] {
    const all = new Set<string>([...COUNTRY_CATALOGUE.map((c) => c.currency), ...this.fx.rates().map((p) => p.currency)]);
    all.delete(FX_BASE);
    return [...all].filter(Boolean).sort();
  }

  private require(currency: string): string {
    const code = currency?.trim().toUpperCase() ?? '';
    if (code === FX_BASE) throw refused('INVALID_INPUT', said('refuse.fxRates.theMeasure', { currency: FX_BASE }));
    if (!this.known().includes(code)) throw refused('NOT_FOUND', said('refuse.fxRates.noSuchCurrency', { currency: code || '?' }));
    return code;
  }

  private why(reason: string): string {
    const words = reason?.trim() ?? '';
    if (words.length < 5) throw refused('FIELD_REQUIRED', said('refuse.fxRates.reasonNeeded'), { field: 'reason' });
    return words.slice(0, 500);
  }

  private waiting(desk: RateDesk): NonNullable<RateDesk['proposal']> {
    if (!desk.proposal) throw refused('INVALID_STATE', said('refuse.fxRates.nothingWaits', { currency: desk.currency }));
    return desk.proposal;
  }

  private desk(currency: string): RateDesk {
    return { ...(this.desks.get(currency) ?? { currency, changes: [] }) };
  }

  private note(desk: RateDesk, change: RateChange): void {
    desk.changes = [change, ...desk.changes].slice(0, KEEP_CHANGES);
    this.desks.set(desk.currency, desk);
  }

  private state(): FeedState {
    return this.feed.get('state') ?? { silent: [] };
  }

  /** Which countries of ours pay with each currency: switched on, or taking sign-ups. A country only observed is not one of ours yet. */
  private ours(): Map<string, string[]> {
    const out = new Map<string, string[]>();
    for (const p of this.presence.list()) {
      const currency = p.capabilities.signUp ? catalogueEntry(p.jurisdiction)?.currency : undefined;
      if (currency) out.set(currency, [...(out.get(currency) ?? []), p.jurisdiction]);
    }
    return out;
  }

  /** Who of ours keeps the money of a country that pays with it, beside the reader. */
  private secondsFor(paysIn: string[], me: RateStaff | undefined, people: OnStaff[] | undefined): string[] | undefined {
    return people
      ?.filter((p) => staffMay(p.roles, 'money') && reaches(p.countries, paysIn) && !(me && sameSigner(me, { name: p.name, key: operatorKey(p.operatorId) })))
      .map((p) => p.name)
      .sort((a, b) => a.localeCompare(b));
  }

  /** A rate by hand as it is read: whether its last day is over, and whether the daily rate moved far since it was approved (one that came only later is held against the rate itself). */
  private handShown({ dailyThen, ...hand }: NonNullable<RateDesk['hand']>, inUse: number | undefined, daily: number | undefined, now: number): NonNullable<ExchangeRateView['hand']> {
    const was = dailyThen ?? inUse;
    const moved = Boolean(daily && was && Math.abs(daily / was - 1) >= HAND_FAR);
    return { ...hand, ...(isOver(hand, now) ? { over: true } : {}), ...(moved ? { drifted: true } : {}) };
  }

  private shown(currency: string, me: RateStaff | undefined, now: number, ours: Map<string, string[]> = this.ours(), people: OnStaff[] | undefined = this.staff?.onStaff()): ExchangeRateView {
    const p = this.fx.point(currency);
    const desk = this.desks.get(currency);
    const from = !p ? undefined : p.source === FX_BY_HAND ? ('hand' as const) : p.source === 'central_banks' || p.source === 'market' ? p.source : ('start' as const);
    // Asked and unanswered is what makes a rate old: on a server that has not asked yet, or never does, nothing is.
    const old = Boolean(p) && from !== 'hand' && fxFeedOn() && Boolean(this.state().triedAt) && now - Date.parse(p!.at) > RATE_OLD_H * HOUR_MS;
    const pct = (a: number, b: number) => Math.round((a / b - 1) * 1000) / 10;
    const paysIn = countriesPaying(currency);
    const seconds = me && this.secondsFor(paysIn, me, people);
    return {
      currency,
      countries: ours.get(currency) ?? [],
      paysIn,
      ...(seconds ? { seconds } : {}),
      ...(p ? { perBase: p.perBase, from, at: p.at, ...(p.day ? { day: p.day } : {}) } : {}),
      old,
      ...(desk?.daily ? { daily: { perBase: desk.daily.perBase, day: desk.daily.day, from: desk.daily.from } } : {}),
      ...(p && from === 'hand' && desk?.daily ? { apartPct: pct(p.perBase, desk.daily.perBase) } : {}),
      ...(desk?.held ? { held: desk.held } : {}),
      ...(desk?.hand ? { hand: this.handShown(desk.hand, p?.perBase, desk.daily?.perBase, now) } : {}),
      ...(desk?.proposal
        ? {
            proposal: {
              perBase: desk.proposal.perBase,
              reason: desk.proposal.reason,
              by: desk.proposal.by,
              at: desk.proposal.at,
              ...besideOf(desk.proposal),
              mine: Boolean(me && sameSigner({ name: desk.proposal.by, key: desk.proposal.byKey }, me)),
              ...(p ? { movePct: pct(desk.proposal.perBase, p.perBase) } : {}),
            },
          }
        : {}),
      changes: desk?.changes ?? [],
    };
  }
}
