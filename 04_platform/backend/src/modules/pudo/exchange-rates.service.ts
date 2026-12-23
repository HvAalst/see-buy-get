import { Inject, Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { COUNTRY_CATALOGUE, catalogueEntry } from '../../foundation/countries/catalogue';
import { sameSigner, type Signer } from '../../foundation/entity/same-person';
import { CENTRAL_BANKS_URL, MARKET_URL, decideRate, fxFeedOn, readCentralBanks, readMarket, type DayRates, type FxDailySource } from '../../foundation/money/fx-feed';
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
/** A rate set by hand this far from the daily one is told to staff: it was right when it was set, and may not be now. */
export const HAND_FAR = 0.05;
/** Changes kept to be read, per currency. */
const KEEP_CHANGES = 30;

/** A member of staff: by name for the record, by key to tell two apart (staff-of.ts). */
export interface RateStaff {
  name: string;
  key: string;
}

export type RateChangeKind = 'hand' | 'declined' | 'withdrawn' | 'daily';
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
  hand?: { askedBy: string; approvedBy: string; at: string; reason: string };
  proposal?: { perBase: number; reason: string; by: string; byKey: string; at: string };
  changes: RateChange[];
}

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
  hand?: { askedBy: string; approvedBy: string; at: string; reason: string };
  /** A rate asked for, waiting for a second member of staff; `mine`: the reader asked, so another approves. `movePct`: how far it lies from the rate in use. */
  proposal?: { perBase: number; reason: string; by: string; at: string; mine: boolean; movePct?: number };
  changes: RateChange[];
}

export interface ExchangeRateList {
  base: string;
  feed: { on: boolean; lastAt?: string; silent: FxDailySource[] };
  items: ExchangeRateView[];
}

/**
 * 2026-12-24 — THE EXCHANGE RATES (the owner: "If exchange is automated then build it"). The rates every price across two currencies stands
 * on are read by themselves, twice a day (fx-feed.ts: from where, and what is taken blindly and what is not). Common practice for a rate book:
 *  - the DAILY rate is used unless staff say otherwise, and a figure that moved far on one source's word is held and told, never used;
 *  - staff may set a rate BY HAND — a contract's rate, a source that is wrong — with a reason, and a different member of staff approves it.
 *    The daily rate then no longer replaces it, but is still shown beside it, with how far apart they are;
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
  ) {}

  onApplicationBootstrap(): void {
    if (!fxFeedOn()) return;
    const look = () => void this.tick().catch((err) => this.logger.warn(`the exchange rates were not read: ${(err as Error).message}`));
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
  }

  /* --------------------------------------------------------------- by staff -- */

  list(me?: RateStaff, now: number = Date.now()): ExchangeRateList {
    const s = this.state();
    const ours = this.ours();
    const items = this.known().map((c) => this.shown(c, me, now, ours));
    // Those of a country of ours first, then by their code.
    items.sort((a, b) => Number(b.countries.length > 0) - Number(a.countries.length > 0) || a.currency.localeCompare(b.currency));
    return { base: FX_BASE, feed: { on: fxFeedOn(), ...(s.lastAt ? { lastAt: s.lastAt } : {}), silent: s.silent }, items };
  }

  /** A rate asked for by hand: how many of the currency one US dollar buys, and why. In use once a different member of staff approves it. */
  propose(currency: string, perBase: number, reason: string, by: RateStaff, now: number = Date.now()): ExchangeRateView {
    const code = this.require(currency);
    if (!Number.isFinite(perBase) || perBase <= 0 || perBase > 1e9) throw refused('AMOUNT_INVALID', said('refuse.fxRates.notARate'), { field: 'perBase' });
    const why = this.why(reason);
    const desk = this.desk(code);
    if (desk.proposal) throw refused('INVALID_STATE', said('refuse.fxRates.alreadyWaits', { currency: code }));
    desk.proposal = { perBase, reason: why, by: by.name, byKey: by.key, at: new Date(now).toISOString() };
    this.desks.set(code, desk);
    return this.shown(code, by, now);
  }

  approve(currency: string, by: RateStaff, now: number = Date.now()): ExchangeRateView {
    const code = this.require(currency);
    const desk = this.desk(code);
    const p = this.waiting(desk);
    if (sameSigner({ name: p.by, key: p.byKey }, by)) throw refused('FORBIDDEN', said('refuse.fxRates.secondPerson'));
    const at = new Date(now).toISOString();
    const was = this.fx.point(code)?.perBase;
    this.fx.setRate(code, p.perBase, FX_BY_HAND, undefined, now);
    desk.hand = { askedBy: p.by, approvedBy: by.name, at, reason: p.reason };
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
    this.note(desk, { at: new Date(now).toISOString(), kind: own ? 'withdrawn' : 'declined', by: by.name, ...(own ? {} : { askedBy: p.by }), to: p.perBase, reason: why });
    return this.shown(code, by, now);
  }

  /** Back to the daily rate, by one member of staff: refused where there is none to go back to, or where the two sources disagree about it. */
  backToDaily(currency: string, by: RateStaff, now: number = Date.now()): ExchangeRateView {
    const code = this.require(currency);
    const desk = this.desk(code);
    if (!desk.hand) throw refused('INVALID_STATE', said('refuse.fxRates.notByHand', { currency: code }));
    const inUse = this.fx.point(code);
    const daily = desk.daily;
    // Asked of what was read last, whoever said it: how long the central banks were silent matters to a reading, not to this act.
    const d = decideRate(inUse && { ...inUse, at: new Date(0).toISOString() }, daily?.from === 'central_banks' ? daily : undefined, desk.market, now);
    if (!daily || d.act === 'keep') throw refused('INVALID_STATE', said('refuse.fxRates.noDaily', { currency: code }));
    if (d.act === 'hold') throw refused('INVALID_STATE', said('refuse.fxRates.dailyUnsure', { currency: code }));
    // It is as old as its last reading, not as this press.
    this.fx.setRate(code, d.perBase, d.from, d.day, Date.parse(daily.at));
    desk.hand = undefined;
    desk.held = undefined;
    this.note(desk, { at: new Date(now).toISOString(), kind: 'daily', by: by.name, ...(inUse ? { from: inUse.perBase } : {}), to: d.perBase });
    return this.shown(code, by, now);
  }

  /* ---------------------------------------------------------- staff notices -- */

  /** A rate asked for by hand, waiting for a second member of staff (`first` is not told of it). */
  staffWaiting(): Array<{ currency: string; at: string; first: Signer }> {
    return [...this.desks.values()].flatMap((d) => (d.proposal ? [{ currency: d.currency, at: d.proposal.at, first: { name: d.proposal.by, key: d.proposal.byKey } }] : []));
  }

  /**
   * The rates staff should look at, of currencies a country of ours pays with: a daily one held, one nobody confirmed for two days, one set by
   * hand that has drifted from the daily one. Each once while it lasts.
   */
  toLookAt(now: number = Date.now()): Array<{ currency: string; why: 'held' | 'old' | 'drifted' }> {
    const ours = this.ours();
    const out: Array<{ currency: string; why: 'held' | 'old' | 'drifted' }> = [];
    for (const currency of [...ours.keys()].filter((c) => c !== FX_BASE).sort()) {
      const v = this.shown(currency, undefined, now, ours);
      if (v.held) out.push({ currency, why: 'held' });
      else if (v.old) out.push({ currency, why: 'old' });
      else if (v.apartPct !== undefined && Math.abs(v.apartPct) >= HAND_FAR * 100) out.push({ currency, why: 'drifted' });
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

  private shown(currency: string, me: RateStaff | undefined, now: number, ours: Map<string, string[]> = this.ours()): ExchangeRateView {
    const p = this.fx.point(currency);
    const desk = this.desks.get(currency);
    const from = !p ? undefined : p.source === FX_BY_HAND ? ('hand' as const) : p.source === 'central_banks' || p.source === 'market' ? p.source : ('start' as const);
    // Asked and unanswered is what makes a rate old: on a server that has not asked yet, or never does, nothing is.
    const old = Boolean(p) && from !== 'hand' && fxFeedOn() && Boolean(this.state().triedAt) && now - Date.parse(p!.at) > RATE_OLD_H * HOUR_MS;
    const pct = (a: number, b: number) => Math.round((a / b - 1) * 1000) / 10;
    return {
      currency,
      countries: ours.get(currency) ?? [],
      ...(p ? { perBase: p.perBase, from, at: p.at, ...(p.day ? { day: p.day } : {}) } : {}),
      old,
      ...(desk?.daily ? { daily: { perBase: desk.daily.perBase, day: desk.daily.day, from: desk.daily.from } } : {}),
      ...(p && from === 'hand' && desk?.daily ? { apartPct: pct(p.perBase, desk.daily.perBase) } : {}),
      ...(desk?.held ? { held: desk.held } : {}),
      ...(desk?.hand ? { hand: desk.hand } : {}),
      ...(desk?.proposal
        ? {
            proposal: {
              perBase: desk.proposal.perBase,
              reason: desk.proposal.reason,
              by: desk.proposal.by,
              at: desk.proposal.at,
              mine: Boolean(me && sameSigner({ name: desk.proposal.by, key: desk.proposal.byKey }, me)),
              ...(p ? { movePct: pct(desk.proposal.perBase, p.perBase) } : {}),
            },
          }
        : {}),
      changes: desk?.changes ?? [],
    };
  }
}
