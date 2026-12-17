import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { EntityService } from '../../foundation/entity/entity.service';
import { sameSigner } from '../../foundation/entity/same-person';
import { PayoutService } from '../../foundation/payouts/payout.service';
import { WAY_LIMITS, isRefusal, payoutWayOf } from '../../foundation/payouts/payout-ways';
import type { Payout, PayoutCancelledBy, TakeOutTurn } from '../../foundation/payouts/payout.types';
import { BooksService } from '../../foundation/books/books.service';
import { PresenceService } from '../../foundation/presence/presence.service';
import { ACCOUNT_CODES } from '../../foundation/books/books.types';
import { PersistentMap, allOrNothing } from '../../foundation/store/persistent-map';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { AgentService } from './agent.service';
import type { Agent } from './pudo.types';
import { WalletGateService } from './wallet-gate.service';
import { NotificationService } from './notification.service';
import { LiveService } from './live.service';
import { clockAt, clocksOfCountry, momentAt } from './fleet-clock';
import { countryName, money, noticeOf, said, type Said } from './notice-words/say';
import { refused } from './notice-words/refuse';
import { TAKE_OUT_FIX_SHOWN_DAYS, TAKE_OUT_PASSED_RUNS, type ShopTakeOutFixRecord, type ShopTakeOutFixRow, type ShopTakeOutPassedBy, type ShopTakeOutRecord, type ShopTakeOutRow, type ShopTakeOutSettingRecord, type ShopTakeOutSettingView, type ShopTakeOutView, type ShopTakeOutWaitingRow, type TakeOutBackWhy, type TakeOutHand, type TakeOutStanding } from './shop-take-out.types';

const DAY_MS = 24 * 60 * 60 * 1000;
/** 2026-12-17 (w5) — how often the night's look is made, and from which hour (UTC) of a day it brings take-outs in line: 01:00 UTC is
 *  before any country's morning payout run at 06:00 on its own clock, from East Africa (03:00 UTC) to Western Europe (05:00 UTC). */
const RESOLVE_LOOK_MS = 60 * 60 * 1000;
const RESOLVE_FROM_HOUR_UTC = 1;

/** How long the last take-out is still shown under the balance after it was paid or came back. */
const LATEST_SHOWN_MS = 7 * DAY_MS;

/**
 * 2026-12-15 (E2) — A SHOP TAKES MONEY OUT OF ITS BALANCE (shop-take-out.types.ts says what was settled by common practice).
 *
 * Two halves. The COUNTRY'S SETTING: each company of ours says whether its shops may take out what they earned — off until it is
 * switched on, proposed by one administrator and approved by another, switched off by one at once. Only where its country pays by a
 * way that reaches a shop's own number (payout-ways.ts: M-Pesa, today Kenya's): elsewhere it cannot be switched on, said plainly.
 *
 * The SHOP'S ASK: what stands above zero, never the credit, once a day, one open at a time, to its own payout number (set in its
 * Settings, confirmed by a code, paused a day after a change). Every refusal before anything is written. Then the amount leaves the
 * balance at once (WalletGateService.takeOut), and goes out exactly as every other payout does: raised by the morning run, approved
 * by SeeBuyGet staff, carried by the country's rail. A refusal by staff, a failed payment or one that bounced puts it back
 * (PayoutService.putBack), and the shop is told on its bell, one tap from its balance.
 *
 * A partner-paid country is untouched: there SeeBuyGet holds no float for shops, and the partner pays them.
 */
@Injectable()
export class ShopTakeOutService implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(ShopTakeOutService.name);
  private readonly settings = new PersistentMap<string, ShopTakeOutSettingRecord>('shop-take-out-settings');
  private readonly takeOuts = new PersistentMap<string, ShopTakeOutRecord>('shop-take-outs');
  /** 2026-12-17 (y6) — what each night's look brought in line, one row a company a UTC day (`<entityId>|<day>`): told to staff once. */
  private readonly fixes = new PersistentMap<string, ShopTakeOutFixRecord>('shop-take-out-fixes');

  constructor(
    private readonly payouts: PayoutService,
    private readonly agents: AgentService,
    private readonly entities: EntityService,
    private readonly gate: WalletGateService,
    @Optional() private readonly presence?: PresenceService,
    @Optional() private readonly notices?: NotificationService,
    // 2026-12-17 (w5) — the console's Money screen told when a payout or a take-out changed (the live view's `payouts`).
    @Optional() private readonly live?: LiveService,
    // 2026-12-17 (w5) — the books, read (never posted to) when a take-out is brought in line with its payout (resolve).
    @Optional() private readonly books?: BooksService,
  ) {}

  private timer?: ReturnType<typeof setInterval>;
  /** The UTC day the night's look last brought take-outs in line. */
  private resolvedOn?: string;

  onModuleInit(): void {
    this.payouts.registerTakeOutWatch((told) => this.turned(told));
    // 2026-12-17 (w5) — every payout written, raised to reversed: its company's Money screen reads again.
    this.payouts.registerWatch((payout) => this.moneyMoved(payout.entityId));
  }

  /** 2026-12-17 (w5) — on start, and once a night: each take-out brought in line with its payout (resolve). */
  onApplicationBootstrap(): void {
    this.resolveQuietly(Date.now());
    this.timer = setInterval(() => this.nightly(), RESOLVE_LOOK_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** The night's look: from RESOLVE_FROM_HOUR_UTC, once a UTC day. How many take-outs were brought in line (none where it was not time). */
  nightly(now: number = Date.now()): number {
    const at = new Date(now);
    const day = at.toISOString().slice(0, 10);
    if (at.getUTCHours() < RESOLVE_FROM_HOUR_UTC || this.resolvedOn === day) return 0;
    return this.resolveQuietly(now).length;
  }

  private resolveQuietly(now: number): Array<{ takeOutId: string; was: ShopTakeOutRecord['state']; now: ShopTakeOutRecord['state'] }> {
    const at = new Date(now);
    if (at.getUTCHours() >= RESOLVE_FROM_HOUR_UTC) this.resolvedOn = at.toISOString().slice(0, 10);
    try {
      const fixed = this.resolve(now);
      if (fixed.length) this.logger.warn(`${fixed.length} take-out(s) brought in line with their payout: ${fixed.map((f) => `${f.takeOutId} ${f.was}→${f.now}`).join(', ')}`);
      return fixed;
    } catch (err) {
      this.logger.warn(`take-outs were not brought in line with their payouts: ${(err as Error).message}`);
      return [];
    }
  }

  /**
   * 2026-12-17 (w5) — ONE COMPANY'S MONEY CHANGED (a payout written, a take-out asked or called back): told to the consoles that may read
   * it — staff of its country, its own administrators — as the live view's `payouts`, so its Money screen reads again.
   */
  private moneyMoved(entityId: string | undefined): void {
    if (!this.live || !entityId) return;
    const country = this.entities.find(entityId)?.jurisdiction;
    this.live.toMoneyOf({ entityId, ...(country ? { country } : {}) }, (adminOf, id) => this.entities.mayAdminister(adminOf, id));
  }

  /* ------------------------------------------------------------------ the country's setting -- */

  /** Whether this company's shops may take money out: switched on, and its country pays to a shop's own number. */
  isOn(entityId: string | undefined): boolean {
    if (!entityId) return false;
    const setting = this.settings.get(entityId);
    if (!setting?.on) return false;
    return payoutWayOf(this.entities.get(entityId).jurisdiction) === 'mpesa';
  }

  /** Whether this shop takes money out at all where it stands (its company's setting): what gives it a payout number of its own. */
  takesOut(shop: Agent): boolean {
    return this.isOn(this.agents.entityIdOrNone(shop));
  }

  /** The setting as the console shows it. A company's own administrator reads "SeeBuyGet staff" where staff did it, never a name. */
  settingView(entityId: string, reader: TakeOutHand & { company?: boolean }): ShopTakeOutSettingView {
    const entity = this.ours(entityId);
    const setting = this.settings.get(entityId);
    const way = payoutWayOf(entity.jurisdiction);
    const name = (h: TakeOutHand) => (reader.company && h.byStaff ? {} : { by: h.name });
    return {
      entityId,
      country: entity.jurisdiction ?? '',
      on: Boolean(setting?.on) && way === 'mpesa',
      way,
      canSwitchOn: way === 'mpesa',
      ...(setting?.on && setting.onAt ? { onSince: setting.onAt } : {}),
      ...(setting?.proposal
        ? {
            waitingSince: setting.proposal.at,
            ...(reader.company && setting.proposal.by.byStaff ? {} : { waitingBy: setting.proposal.by.name }),
            ...(setting.proposal.by.byStaff ? { waitingByStaff: true } : {}),
            waitingMine: sameSigner(setting.proposal.by, reader),
          }
        : {}),
      history: (setting?.history ?? []).slice(-20).reverse().map((h) => ({ at: h.at, act: h.act, ...name(h.by), ...(h.by.byStaff ? { byStaff: true } : {}), ...(h.least !== undefined ? { least: h.least } : {}), ...(h.most !== undefined ? { most: h.most } : {}) })),
      currency: entity.currency ?? '',
      ...this.limitsSaid(entityId, way),
      ...(setting?.limitsProposal
        ? {
            limitsWaitingLeast: setting.limitsProposal.least,
            limitsWaitingMost: setting.limitsProposal.most,
            limitsWaitingSince: setting.limitsProposal.at,
            ...(reader.company && setting.limitsProposal.by.byStaff ? {} : { limitsWaitingBy: setting.limitsProposal.by.name }),
            ...(setting.limitsProposal.by.byStaff ? { limitsWaitingByStaff: true } : {}),
            limitsWaitingMine: sameSigner(setting.limitsProposal.by, reader),
          }
        : {}),
    };
  }

  /** The least and the most per take-out in force, and the way's own bounds: none where the way has no number of a shop's own. */
  private limitsSaid(entityId: string, way: ReturnType<typeof payoutWayOf>): Pick<ShopTakeOutSettingView, 'least' | 'most' | 'wayLeast' | 'wayMost'> {
    const own = WAY_LIMITS[way];
    const now = this.limitsOf(entityId);
    return own && now ? { least: now.least, most: now.most, wayLeast: own.least, wayMost: own.most } : {};
  }

  /**
   * 2026-12-16 (G-4) — THE LEAST AND THE MOST ONE TAKE-OUT MAY BE, for this company's shops: its own figures where two people changed
   * them, else the way's own (WAY_LIMITS: M-Pesa's 10 to 150,000 shillings). None where its country's way pays no shop's own number.
   */
  limitsOf(entityId: string | undefined): { least: number; most: number } | undefined {
    if (!entityId) return undefined;
    const way = WAY_LIMITS[payoutWayOf(this.entities.get(entityId).jurisdiction)];
    if (!way) return undefined;
    const own = this.settings.get(entityId)?.limits;
    return own ? { least: own.least, most: own.most } : { ...way };
  }

  /**
   * 2026-12-16 (G-4) — CHANGE THE LEAST AND THE MOST: proposed by one, for a different person to approve — the same two as switching
   * it on. Within the way's own bounds, the least no more than the most, in whole units where the way pays whole amounts. Refused
   * before anything is written.
   */
  proposeLimits(entityId: string, least: number, most: number, reader: TakeOutHand & { company?: boolean }, now: number = Date.now()): ShopTakeOutSettingView {
    const entity = this.ours(entityId);
    const way = payoutWayOf(entity.jurisdiction);
    const bounds = WAY_LIMITS[way];
    if (!bounds) throw refused('INVALID_STATE', said('refuse.takeOut.noWayIn', { country: this.countrySaid(entity.jurisdiction) }));
    const currency = entity.currency ?? '';
    const sum = (n: number) => money(`${n} ${currency}`, n, currency);
    if (!Number.isInteger(least) || !Number.isInteger(most)) throw refused('AMOUNT_INVALID', said('refuse.takeOut.wholeAmount'), { field: 'least' });
    if (least < bounds.least || most > bounds.most) throw refused('AMOUNT_INVALID', said('refuse.takeOut.limitsOutsideWay', { least: sum(bounds.least), most: sum(bounds.most) }), { field: least < bounds.least ? 'least' : 'most' });
    if (least > most) throw refused('AMOUNT_INVALID', said('refuse.takeOut.leastAboveMost'), { field: 'least' });
    const before = this.settings.get(entityId) ?? { entityId, on: false, history: [] };
    if (before.limitsProposal) throw refused('CONFLICT', said('refuse.takeOut.limitsWaiting'));
    const current = this.limitsOf(entityId)!;
    if (current.least === least && current.most === most) throw refused('INVALID_STATE', said('refuse.takeOut.limitsSame'));
    const by = handKept(reader);
    const at = new Date(now).toISOString();
    this.settings.set(entityId, { ...before, limitsProposal: { least, most, by, at }, history: [...before.history, { at, act: 'limits_proposed', by, least, most }] });
    return this.settingView(entityId, reader);
  }

  /** The second person approves the least and the most: never the one who proposed them. */
  approveLimits(entityId: string, reader: TakeOutHand & { company?: boolean }, now: number = Date.now()): ShopTakeOutSettingView {
    this.ours(entityId);
    const before = this.settings.get(entityId);
    const proposal = before?.limitsProposal;
    if (!before || !proposal) throw refused('INVALID_STATE', said('refuse.takeOut.nothingWaiting'));
    const by = handKept(reader);
    if (sameSigner(proposal.by, by)) throw refused('CONFLICT', said('refuse.takeOut.secondApproves'));
    const at = new Date(now).toISOString();
    const { limitsProposal: _gone, ...rest } = before;
    this.settings.set(entityId, {
      ...rest,
      limits: { least: proposal.least, most: proposal.most, at, proposedBy: proposal.by, approvedBy: by },
      history: [...before.history, { at, act: 'limits_approved', by, least: proposal.least, most: proposal.most }],
    });
    return this.settingView(entityId, reader);
  }

  /** A change of the least and the most declined, or withdrawn by the one who proposed it: by one person. */
  declineLimits(entityId: string, reader: TakeOutHand & { company?: boolean }, now: number = Date.now()): ShopTakeOutSettingView {
    this.ours(entityId);
    const before = this.settings.get(entityId);
    if (!before?.limitsProposal) throw refused('INVALID_STATE', said('refuse.takeOut.nothingWaiting'));
    const { limitsProposal: _gone, ...rest } = before;
    this.settings.set(entityId, { ...rest, history: [...before.history, { at: new Date(now).toISOString(), act: 'limits_declined', by: handKept(reader) }] });
    return this.settingView(entityId, reader);
  }

  /**
   * SWITCH IT ON — PROPOSED, for a second person to approve; or SWITCH IT OFF, at once, by one. Refused where the country pays no
   * way that reaches a shop's own number, and where it is already as asked.
   */
  setSwitch(entityId: string, on: boolean, reader: TakeOutHand & { company?: boolean }, now: number = Date.now()): ShopTakeOutSettingView {
    const entity = this.ours(entityId);
    const by = handKept(reader);
    const before = this.settings.get(entityId) ?? { entityId, on: false, history: [] };
    const at = new Date(now).toISOString();
    if (!on) {
      if (!before.on && !before.proposal) throw refused('INVALID_STATE', said('refuse.takeOut.alreadyOff'));
      const { proposal: _gone, onProposedBy: _p, onApprovedBy: _a, onAt: _o, ...kept } = before;
      const next: ShopTakeOutSettingRecord = { ...kept, entityId, on: false, history: [...before.history, { at, act: before.on ? 'off' : 'declined', by }] };
      this.settings.set(entityId, next);
      return this.settingView(entityId, reader);
    }
    if (payoutWayOf(entity.jurisdiction) !== 'mpesa') throw refused('INVALID_STATE', said('refuse.takeOut.noWayIn', { country: this.countrySaid(entity.jurisdiction) }));
    if (before.on) throw refused('INVALID_STATE', said('refuse.takeOut.alreadyOn'));
    if (before.proposal) throw refused('CONFLICT', said('refuse.takeOut.alreadyWaiting'));
    this.settings.set(entityId, { ...before, proposal: { by, at }, history: [...before.history, { at, act: 'proposed', by }] });
    return this.settingView(entityId, reader);
  }

  /** The second person says yes: never the one who proposed it. Asked again whether the country still pays that way. */
  approve(entityId: string, reader: TakeOutHand & { company?: boolean }, now: number = Date.now()): ShopTakeOutSettingView {
    const entity = this.ours(entityId);
    const by = handKept(reader);
    const before = this.settings.get(entityId);
    if (!before?.proposal) throw refused('INVALID_STATE', said('refuse.takeOut.nothingWaiting'));
    if (sameSigner(before.proposal.by, by)) throw refused('CONFLICT', said('refuse.takeOut.secondApproves'));
    if (payoutWayOf(entity.jurisdiction) !== 'mpesa') throw refused('INVALID_STATE', said('refuse.takeOut.noWayIn', { country: this.countrySaid(entity.jurisdiction) }));
    const at = new Date(now).toISOString();
    const { proposal: _gone, ...kept } = before;
    this.settings.set(entityId, { ...kept, entityId, on: true, onProposedBy: before.proposal.by, onApprovedBy: by, onAt: at, history: [...before.history, { at, act: 'approved', by }] });
    return this.settingView(entityId, reader);
  }

  /* ------------------------------------------------------------------ the shop's ask -- */

  /** Where this shop stands: whether it may take money out now, how much, to which number — and its latest take-out. */
  view(did: string, now: number = Date.now()): ShopTakeOutView {
    const shop = this.agents.get(did);
    const currency = this.agents.amountsOf(did).currency ?? '';
    const entityId = this.agents.entityIdOrNone(shop);
    const way = payoutWayOf(this.agents.countryOf(shop));
    const latest = this.latestRow(did, now);
    const standing = this.standingOf(shop, now);
    const available = standing.standing === 'ready' ? this.availableOf(did, way === 'mpesa') : 0;
    const limits = this.limitsOf(entityId);
    // 2026-12-16 (G-4) — less above zero than the least one take-out may be: nothing to take out yet, said with the least.
    const shown = standing.standing === 'ready' && !(available > 0) ? 'nothing' : standing.standing === 'ready' && limits && available < limits.least ? 'below_least' : standing.standing;
    return {
      standing: shown,
      available,
      currency,
      whole: way === 'mpesa',
      ...(standing.to ? { to: standing.to } : {}),
      ...(standing.until ? { until: standing.until } : {}),
      ...(latest && entityId ? { latest } : {}),
      ...(limits ? { least: limits.least, most: limits.most } : {}),
    };
  }

  /**
   * TAKE IT OUT. Every refusal first, in the order a shop would fix them; then the amount leaves the balance at once, and is
   * kept as asked for the morning run to raise and SeeBuyGet staff to approve.
   */
  ask(did: string, amount: number, now: number = Date.now()): ShopTakeOutView {
    const shop = this.agents.get(did);
    const way = payoutWayOf(this.agents.countryOf(shop));
    const standing = this.standingOf(shop, now);
    if (standing.standing !== 'ready') throw this.refusalOf(standing.standing, shop);
    const value = Math.round(Number(amount) * 100) / 100;
    if (!(value > 0)) throw refused('AMOUNT_INVALID', said('refuse.takeOut.amountAboveZero'), { field: 'amount' });
    if (way === 'mpesa' && !Number.isInteger(value)) throw refused('AMOUNT_INVALID', said('refuse.takeOut.wholeAmount'), { field: 'amount' });
    const available = this.availableOf(did, way === 'mpesa');
    const currency = this.agents.amountsOf(did).currency ?? '';
    if (value > available + 1e-9) throw refused('AMOUNT_INVALID', said('refuse.takeOut.moreThanAvailable', { available: money(`${available.toFixed(2)} ${currency}`, available, currency) }), { field: 'amount' });
    const entityId = this.agents.entityIdOf(shop);
    // 2026-12-16 (G-4) — between the least and the most one take-out may be, its company's own (or its way's).
    const limits = this.limitsOf(entityId);
    if (limits && value < limits.least) throw refused('AMOUNT_INVALID', said('refuse.takeOut.belowLeast', { least: money(`${limits.least} ${currency}`, limits.least, currency) }), { field: 'amount' });
    if (limits && value > limits.most) throw refused('AMOUNT_INVALID', said('refuse.takeOut.aboveMost', { most: money(`${limits.most} ${currency}`, limits.most, currency) }), { field: 'amount' });
    const takeOutId = `tko_${randomBytes(8).toString('hex')}`;
    allOrNothing(() => {
      const entry = this.gate.takeOut(did, value, takeOutId);
      this.takeOuts.set(takeOutId, {
        takeOutId,
        did,
        entityId,
        amount: value,
        currency: entry.currency ?? currency,
        day: this.dayOf(shop, now).day,
        askedAt: new Date(now).toISOString(),
        entryId: entry.entryId ?? '',
        ...(standing.to ? { to: standing.to } : {}),
        state: 'asked',
      });
    });
    this.moneyMoved(entityId);
    return this.view(did, now);
  }

  /** Its take-outs, newest first: for the console, and for a closing account's check. */
  of(did: string): ShopTakeOutRecord[] {
    return [...this.takeOuts.values()].filter((t) => t.did === did).sort((a, b) => b.askedAt.localeCompare(a.askedAt));
  }

  /**
   * 2026-12-16 (G-2) — THE SHOP CANCELS ITS TAKE-OUT, while it is asked or raised and not yet sent: the money is back in its balance at
   * once, as a staff refusal puts it back, with its register row and on its bell. Once sent, no cancel: the rail's answer settles it.
   */
  cancel(did: string, takeOutId: string, now: number = Date.now()): ShopTakeOutView {
    const record = this.of(did).find((t) => t.takeOutId === takeOutId);
    if (!record) throw refused('NOT_FOUND', said('refuse.takeOut.noSuchTakeOut'));
    this.giveBack(record, 'cancelled', now);
    return this.view(did, now);
  }

  /** 2026-12-16 (G-3) — the take-outs of this company's shops still waiting to be paid, oldest first: for staff who keep the money. */
  waitingFor(entityId: string): ShopTakeOutWaitingRow[] {
    return [...this.takeOuts.values()]
      .filter((t) => t.entityId === entityId && t.state === 'asked')
      .sort((a, b) => a.askedAt.localeCompare(b.askedAt))
      .map((t) => {
        const payout = this.payoutFor(t);
        const passedBy = payout ? undefined : this.passedByOf(t);
        return {
          takeOutId: t.takeOutId,
          did: t.did,
          shopName: this.agents.find(t.did)?.shopName ?? t.did,
          amount: t.amount,
          currency: t.currency,
          askedAt: t.askedAt,
          ...(t.to ? { to: t.to } : {}),
          payment: !payout ? 'not_raised' : this.payouts.stoppable(payout) ? 'raised' : 'sent',
          ...(passedBy ? { passedBy } : {}),
        };
      });
  }

  /**
   * 2026-12-16 (G-3) — STAFF PUT A WAITING TAKE-OUT BACK, with why: one person, as switching it off is — it narrows what leaves. Asked
   * or raised, never sent. The shop is told it is back in its balance; the reason is kept for the record.
   */
  putBack(entityId: string, takeOutId: string, reason: string, by: TakeOutHand, now: number = Date.now()): ShopTakeOutWaitingRow[] {
    const record = this.takeOuts.get(takeOutId);
    if (!record || record.entityId !== entityId) throw refused('NOT_FOUND', said('refuse.takeOut.noSuchTakeOut'));
    const why = reason.trim();
    if (why.length < 3) throw refused('FIELD_REQUIRED', said('refuse.takeOut.sayWhy'), { field: 'reason' });
    this.giveBack(record, 'put_back', now, { putBackBy: handKept(by), putBackWhy: why.slice(0, 300) });
    return this.waitingFor(entityId);
  }

  /**
   * BACK INTO THE BALANCE, a take-out not yet sent: cancelled by the shop, passed by on three runs, or put back by staff. Every refusal
   * first — it must still be waiting, and not sent — then, all or nothing: the payout raised for it withdrawn (or, none raised, the
   * amount moved back), its register row, and the record; then the bell.
   */
  private giveBack(record: ShopTakeOutRecord, why: Extract<TakeOutBackWhy, 'cancelled' | 'passed_by' | 'put_back'>, now: number, extra: Partial<ShopTakeOutRecord> = {}): void {
    if (record.state !== 'asked') throw refused('INVALID_STATE', said(record.state === 'paid' ? 'refuse.takeOut.alreadyPaid' : 'refuse.takeOut.alreadyBack'));
    const payout = this.payoutFor(record);
    // 2026-12-17 (s4) — raised: stopped only through the one guard the payment run's approval also asks (PayoutService.claimRaised),
    // so a call-back and an approval end one way. Asked here first only so that nothing is written before the refusal.
    if (payout) this.payouts.claimRaised(payout, 'stop');
    const at = new Date(now).toISOString();
    const amount = allOrNothing(() => {
      const back = payout
        ? this.payouts.withdrawTakeOut(payout.payoutId, CANCELLED_BY[why], why === 'put_back' && extra.putBackWhy ? `${BACK_REASON[why]}: ${extra.putBackWhy}` : BACK_REASON[why], now)
        : { entryId: this.payouts.takeOutBack({ entityId: record.entityId, payeeDid: record.did, amount: record.amount, currency: record.currency, ref: record.takeOutId }), amount: record.amount };
      this.gate.takeOutRow(record.did, '+', back.amount, record.takeOutId, back.entryId);
      this.takeOuts.set(record.takeOutId, { ...record, ...extra, state: 'back', backAt: at, backWhy: why, ...(payout ? { payoutId: payout.payoutId } : {}) });
      return back.amount;
    });
    this.tell(record.did, amount, record.currency, why, payout?.payoutId ?? record.takeOutId);
    this.moneyMoved(record.entityId);
  }

  /** The latest run passed this take-out by: why and when, and how many runs have — none once a run raised it, or before any did. */
  private passedByOf(t: ShopTakeOutRecord): ShopTakeOutPassedBy | undefined {
    const run = this.payouts.lastRunFor(t.entityId, t.did);
    if (!run || run.outcome !== 'passed' || !run.reason || run.at < t.askedAt) return undefined;
    return { reason: run.reason, at: run.at, ...(run.until ? { until: run.until } : {}), runs: Math.max(1, t.passedDays?.length ?? 0), backAfter: TAKE_OUT_PASSED_RUNS };
  }

  /** What may be taken out: the balance above zero, never the credit — whole units where the way pays whole amounts. */
  private availableOf(did: string, whole: boolean): number {
    const balance = Math.max(0, this.agents.balance(did) ?? 0);
    return whole ? Math.floor(balance + 1e-9) : Math.round(balance * 100) / 100;
  }

  /** Where it stands, in the order a shop would put it right. */
  private standingOf(shop: Agent, now: number): { standing: TakeOutStanding; until?: string; to?: string } {
    const entityId = this.agents.entityIdOrNone(shop);
    if (!entityId || this.agents.balance(shop.did) === null) return { standing: 'no_float' };
    const country = this.agents.countryOf(shop);
    const way = payoutWayOf(country);
    if (!this.settings.get(entityId)?.on) return { standing: 'off' };
    if (way !== 'mpesa' || (this.presence && !this.presence.can(country, 'payouts'))) return { standing: 'no_way' };
    if (shop.status === 'DRAFT' || shop.status === 'KYC_PENDING' || this.agents.idHoldOf(shop.did) || this.agents.stopNow(shop.did, now)) return { standing: 'held' };
    const where = this.payouts.destinationFor(shop.did, way, now);
    if (!where) return { standing: 'no_number' };
    if (isRefusal(where)) return where.code === 'number_new' ? { standing: 'number_new', ...(where.until ? { until: where.until } : {}) } : { standing: 'no_number' };
    const to = where.masked;
    if (this.of(shop.did).some((t) => t.state === 'asked')) return { standing: 'waiting', to };
    const today = this.dayOf(shop, now);
    // Once a day counts what was paid or is on its way: one that came back was no withdrawal, and the shop may ask again at once
    // (as a wallet's daily limit counts withdrawals made, not ones that failed).
    if (this.of(shop.did).some((t) => t.day === today.day && t.state !== 'back')) return { standing: 'asked_today', until: today.next, to };
    return { standing: 'ready', to };
  }

  /** The shop's own day on its country's clock, and when the next one starts. */
  private dayOf(shop: Agent, now: number): { day: string; next: string } {
    const zone = clocksOfCountry(this.agents.countryOf(shop), now)[0] ?? 'UTC';
    const day = clockAt(now, zone).day;
    const nextDay = new Date(Date.parse(`${day}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);
    return { day, next: new Date(momentAt(nextDay, 0, zone)).toISOString() };
  }

  private refusalOf(standing: TakeOutStanding, shop: Agent): Error {
    const country = this.countrySaid(this.agents.countryOf(shop));
    const phrase: Record<Exclude<TakeOutStanding, 'ready'>, Said> = {
      off: said('refuse.takeOut.off', { country }),
      no_way: said('refuse.takeOut.noWayIn', { country }),
      no_float: said('refuse.takeOut.noFloat', { country }),
      held: said('refuse.takeOut.held'),
      no_number: said('refuse.takeOut.noNumber'),
      number_new: said('refuse.takeOut.numberNew'),
      waiting: said('refuse.takeOut.waiting'),
      asked_today: said('refuse.takeOut.onceADay'),
      nothing: said('refuse.takeOut.nothing'),
      below_least: said('refuse.takeOut.nothing'),
    };
    return refused(standing === 'waiting' || standing === 'asked_today' ? 'CONFLICT' : 'INVALID_STATE', phrase[standing as Exclude<TakeOutStanding, 'ready'>]);
  }

  /** The latest take-out as the shop reads it: the one on its way, or the last one for a week after it ended. */
  private latestRow(did: string, now: number): ShopTakeOutRow | undefined {
    const last = this.of(did)[0];
    if (!last) return undefined;
    const ended = last.paidAt ?? last.backAt;
    if (ended && now - Date.parse(ended) > LATEST_SHOWN_MS) return undefined;
    const payout = last.state === 'asked' ? this.payoutFor(last) : undefined;
    const passedBy = last.state === 'asked' && !payout ? this.passedByOf(last) : undefined;
    return {
      takeOutId: last.takeOutId,
      amount: last.amount,
      currency: last.currency,
      askedAt: last.askedAt,
      state: last.state === 'asked' ? (payout?.status === 'submitted' ? 'on_its_way' : 'asked') : last.state,
      ...(last.to ? { to: last.to } : {}),
      ...(last.paidAt ? { paidAt: last.paidAt } : {}),
      ...(last.backAt ? { backAt: last.backAt } : {}),
      ...(last.backWhy ? { backWhy: last.backWhy } : {}),
      // 2026-12-16 — put back by staff: their reason, as they wrote it, for the shop to read in its own app.
      ...(last.backWhy === 'put_back' && last.putBackWhy ? { putBackWhy: last.putBackWhy } : {}),
      // 2026-12-16 (G-2) — the shop may cancel it while it is asked or raised, not yet sent: 2026-12-17 (s4), the payout side's one
      // answer, the same its guard asks when the cancel comes.
      ...(last.state === 'asked' && (!payout || this.payouts.stoppable(payout)) ? { cancellable: true } : {}),
      ...(passedBy ? { passedBy } : {}),
    };
  }

  /** The payout raised for a take-out still open: the shop's take-out payout raised after it was asked. */
  private payoutFor(t: ShopTakeOutRecord) {
    return this.payouts.list({ entityId: t.entityId, payeeDid: t.did }).find((p) => p.owed === ACCOUNT_CODES.PAYABLE_AGENT && p.requestedAt >= t.askedAt);
  }

  /* ------------------------------------------------------------------ in line with its payout -- */

  /**
   * 2026-12-17 (w5) — EACH TAKE-OUT IN LINE WITH ITS PAYOUT (the common practice of reconciling two records by a sweep). The payout side
   * moves the books and the payout together, and the take-out follows in a step of its own (`turned`, told once the books moved, its
   * failure swallowed so that a payment that happened is never undone): a server that died between the two, or a register row that
   * could not be written, leaves a take-out saying asked while its payout was paid, failed or cancelled, or paid while its payout came
   * back. On start and once a night each such take-out is brought in line, THE BOOKS FIRST: only where the books hold the payout's own
   * entry for what became of it is anything written — the shop's register row for that entry where it has none yet, then the record,
   * in one write — and the shop is told as it would have been. Nothing is posted: the books moved with the payout. Where the books do
   * not say it, nothing is written, and the log says which. Returns what was brought in line.
   */
  resolve(now: number = Date.now()): Array<{ takeOutId: string; was: ShopTakeOutRecord['state']; now: ShopTakeOutRecord['state'] }> {
    if (!this.books) return [];
    const fixed: Array<{ takeOutId: string; was: ShopTakeOutRecord['state']; now: ShopTakeOutRecord['state'] }> = [];
    const byCompany = new Map<string, string[]>();
    for (const record of [...this.takeOuts.values()]) {
      try {
        const next = this.inLine(record, now);
        if (!next) continue;
        fixed.push({ takeOutId: record.takeOutId, was: record.state, now: next });
        byCompany.set(record.entityId, [...(byCompany.get(record.entityId) ?? []), record.takeOutId]);
      } catch (err) {
        this.logger.warn(`take-out ${record.takeOutId} was not brought in line with its payout: ${(err as Error).message}`);
      }
    }
    for (const [entityId, ids] of byCompany) this.keepFixes(entityId, ids, now);
    return fixed;
  }

  /**
   * 2026-12-17 (y6) — WHAT A NIGHT'S LOOK BROUGHT IN LINE, KEPT FOR STAFF WHO KEEP THE MONEY: one row a company a UTC day (the look on
   * start and the night's, the same day, are one row), told to its country's money staff once (StaffNoticeService, `takeouts`) and
   * shown on the Money screen above its take-outs for TAKE_OUT_FIX_SHOWN_DAYS. Anything corrected signals a crash or a watcher that
   * broke (the common practice of reconciliation: an exception is reported to a person, not only logged). Rows older than four times
   * that go as a new one is kept. Ids of take-outs only: no name, no number.
   */
  private keepFixes(entityId: string, takeOutIds: string[], now: number): void {
    try {
      const day = new Date(now).toISOString().slice(0, 10);
      const key = `${entityId}|${day}`;
      const before = this.fixes.get(key);
      const country = this.entities.find(entityId)?.jurisdiction ?? before?.country ?? '';
      this.fixes.set(key, { entityId, country, day, at: new Date(now).toISOString(), takeOutIds: [...new Set([...(before?.takeOutIds ?? []), ...takeOutIds])] });
      const gone = now - 4 * TAKE_OUT_FIX_SHOWN_DAYS * DAY_MS;
      for (const [k, row] of [...this.fixes.entries()]) if (Date.parse(row.at) < gone) this.fixes.delete(k);
    } catch (err) {
      this.logger.warn(`the take-outs brought in line for ${entityId} were not kept for staff: ${(err as Error).message}`);
    }
  }

  /**
   * 2026-12-17 (y6) — THE NIGHTS THAT BROUGHT TAKE-OUTS IN LINE in the last TAKE_OUT_FIX_SHOWN_DAYS, newest first: each company's row a
   * night, with how many. What the Money screen shows above its take-outs, and what a staff notice of it is read from (its country's
   * money staff, each once).
   */
  broughtInLine(now: number = Date.now()): ShopTakeOutFixRow[] {
    const from = now - TAKE_OUT_FIX_SHOWN_DAYS * DAY_MS;
    return [...this.fixes.values()]
      .filter((row) => Date.parse(row.at) >= from && row.takeOutIds.length > 0)
      .sort((a, b) => b.at.localeCompare(a.at))
      .map((row) => ({ entityId: row.entityId, country: row.country, day: row.day, at: row.at, count: row.takeOutIds.length }));
  }

  /** One take-out brought in line with its payout, where it is not: the state it now has, or nothing where it was in line. */
  private inLine(record: ShopTakeOutRecord, now: number): ShopTakeOutRecord['state'] | undefined {
    if (record.state === 'asked') {
      const payout = this.payoutFor(record);
      if (payout?.status === 'settled') return this.lineUp(record, payout, 'paid', now);
      if (payout && (payout.status === 'failed' || payout.status === 'cancelled' || payout.status === 'reversed')) return this.lineUp(record, payout, 'back', now);
      return undefined;
    }
    if (!record.payoutId) return undefined;
    const payout = this.payouts.list({ entityId: record.entityId, payeeDid: record.did }).find((p) => p.payoutId === record.payoutId);
    if (!payout) return undefined;
    // Paid, and the payment came back since; or back, and paid after all since.
    if (record.state === 'paid' && payout.status === 'reversed') return this.lineUp(record, payout, 'back', now);
    if (record.state === 'back' && record.backWhy !== 'reversed' && payout.status === 'settled') return this.lineUp(record, payout, 'paidAfterBack', now);
    return undefined;
  }

  /** The books' own entry for what became of the payout; then its register row where it has none, and the record; then the bell. */
  private lineUp(record: ShopTakeOutRecord, payout: Payout, turn: 'paid' | 'back' | 'paidAfterBack', now: number): ShopTakeOutRecord['state'] | undefined {
    const kinds = turn === 'paid' ? ['shop-take-out'] : turn === 'paidAfterBack' ? ['shop-take-out-again'] : payout.status === 'reversed' ? ['shop-take-out-reversal'] : ['shop-take-out-back'];
    const entry = this.books!.journal({ entityId: payout.entityId, ref: payout.payoutId }).find((e) => kinds.includes(e.kind));
    if (!entry) {
      this.logger.warn(`take-out ${record.takeOutId}: its payout ${payout.payoutId} is ${payout.status}, but the books hold no ${kinds[0]} entry for it — left as it is`);
      return undefined;
    }
    const iso = (at: string | undefined) => at ?? new Date(now).toISOString();
    // The register row a turn back or a payment after all writes (a plain payment writes none), where the shop has none for that entry.
    const sign = turn === 'back' ? '+' : turn === 'paidAfterBack' ? '-' : undefined;
    const hasRow = this.gate.entries({ did: record.did, type: 'TAKE_OUT' }).some((r) => r.entryId === entry.entryId);
    const backWhy: ShopTakeOutRecord['backWhy'] = payout.status === 'reversed' ? 'reversed' : payout.status === 'cancelled' || !payout.submittedAt ? 'refused' : 'failed';
    allOrNothing(() => {
      if (sign && !hasRow) this.gate.takeOutRow(record.did, sign, payout.amount, record.takeOutId, entry.entryId);
      if (turn === 'back') this.takeOuts.set(record.takeOutId, { ...record, state: 'back', payoutId: payout.payoutId, backAt: iso(payout.reversedAt ?? payout.failedAt ?? payout.cancelledAt), backWhy });
      else this.takeOuts.set(record.takeOutId, { ...record, state: 'paid', payoutId: payout.payoutId, paidAt: iso(payout.settledAt) });
    });
    // 2026-12-17 (y6) — the shop told once that its take-out was brought in line, and what became of it: one notice a take-out put
    // right, in place of the one its watcher would have sent (never both: that one was not sent, or this look would find it in line).
    this.tellInLine(record, payout.payoutId, payout.amount, payout.currency, turn === 'back' ? (backWhy === 'reversed' ? 'reversed' : backWhy === 'refused' ? 'refused' : 'back') : turn);
    this.moneyMoved(record.entityId);
    return turn === 'back' ? 'back' : 'paid';
  }

  /* ------------------------------------------------------------------ what became of it -- */

  /** Told by the payout side once the books moved: the record follows, the register row is written, and the shop is told. */
  private turned(told: TakeOutTurn): void {
    if (told.turn === 'passed') return this.passed(told);
    const { payout, turn, entryId } = told;
    const record =
      turn === 'paidAfterBack'
        ? this.of(payout.payeeDid).find((t) => t.payoutId === payout.payoutId)
        : this.of(payout.payeeDid).find((t) => t.state === 'asked' && t.entityId === payout.entityId) ?? this.of(payout.payeeDid).find((t) => t.payoutId === payout.payoutId);
    const at = new Date().toISOString();
    // 2026-12-17 (y6) — the register row and the record it explains, in one write: a row without its record (or the other way round)
    // is what the night's look must then put right; written together, it finds either both or neither (resolve, lineUp).
    if (turn === 'back') {
      // Stopped by staff before it was sent (cancelled), failed on its way, or bounced after it was paid.
      const why: ShopTakeOutRecord['backWhy'] = payout.status === 'reversed' ? 'reversed' : payout.status === 'cancelled' || !payout.submittedAt ? 'refused' : 'failed';
      allOrNothing(() => {
        if (entryId) this.gate.takeOutRow(payout.payeeDid, '+', payout.amount, record?.takeOutId ?? payout.payoutId, entryId);
        if (record) this.takeOuts.set(record.takeOutId, { ...record, state: 'back', payoutId: payout.payoutId, backAt: at, backWhy: why });
      });
      this.tell(payout.payeeDid, payout.amount, payout.currency, why === 'refused' ? 'refused' : 'back', payout.payoutId);
      return;
    }
    allOrNothing(() => {
      if (turn === 'paidAfterBack' && entryId) this.gate.takeOutRow(payout.payeeDid, '-', payout.amount, record?.takeOutId ?? payout.payoutId, entryId);
      if (record) this.takeOuts.set(record.takeOutId, { ...record, state: 'paid', payoutId: payout.payoutId, paidAt: at });
    });
    this.tell(payout.payeeDid, payout.amount, payout.currency, turn === 'paidAfterBack' ? 'paidAfterBack' : 'paid', payout.payoutId, record?.to ?? payout.destination?.masked);
  }

  /**
   * 2026-12-16 (G-3) — A MORNING RUN PASSED A TAKE-OUT BY (cash short, its number paused…): the run's day counted once; on the third,
   * it goes back into the shop's balance by itself and the shop is told — never left in payable.agent with nothing said.
   */
  private passed(told: Extract<TakeOutTurn, { turn: 'passed' }>): void {
    const record = this.of(told.payeeDid).find((t) => t.state === 'asked' && t.entityId === told.entityId);
    if (!record) return;
    // 2026-12-16 — counted on the shop's own days, on its country's clock (as once a day is), never the run's UTC day: two runs on
    // one day of the shop's are one, wherever midnight falls in UTC.
    const shop = this.agents.find(record.did);
    const day = shop ? this.dayOf(shop, Date.parse(told.at)).day : told.day;
    const days = [...new Set([...(record.passedDays ?? []), day])];
    if (days.length < TAKE_OUT_PASSED_RUNS) {
      this.takeOuts.set(record.takeOutId, { ...record, passedDays: days });
      return;
    }
    this.giveBack({ ...record, passedDays: days }, 'passed_by', Date.parse(told.at));
  }

  /**
   * On the shop's bell, one tap to its take-out sheet on "My shop" (`?go=takeout`, 2026-12-16), where what became of it — and, put
   * back by staff, why — is said. Never a text: texts carry only codes.
   */
  private tell(did: string, amount: number, currency: string, what: 'paid' | 'back' | 'refused' | 'paidAfterBack' | 'cancelled' | 'passed_by' | 'put_back', payoutId: string, to?: string): void {
    const sum = money(`${amount.toFixed(2)} ${currency}`, amount, currency);
    const words =
      what === 'paid'
        ? noticeOf(said('takeOut.paid.title'), to ? said('takeOut.paid.body', { amount: sum, number: to }) : said('takeOut.paid.bodyNoNumber', { amount: sum }))
        : what === 'paidAfterBack'
          ? noticeOf(said('takeOut.paidAfterBack.title'), said('takeOut.paidAfterBack.body', { amount: sum }))
          : what === 'cancelled'
            ? noticeOf(said('takeOut.cancelled.title'), said('takeOut.back.body', { amount: sum }))
            : what === 'passed_by'
              ? noticeOf(said('takeOut.passedBack.title'), said('takeOut.passedBack.body', { amount: sum, runs: TAKE_OUT_PASSED_RUNS }))
              : what === 'put_back'
                ? noticeOf(said('takeOut.putBack.title'), said('takeOut.back.body', { amount: sum }))
                : noticeOf(said(what === 'refused' ? 'takeOut.refused.title' : 'takeOut.back.title'), said('takeOut.back.body', { amount: sum }));
    void this.notices
      ?.notify(did, { kind: 'money_in', ...words, link: '/?go=takeout', tag: `take-out:${payoutId}:${what}`, data: { payoutId } })
      .catch((err: Error) => this.logger.warn(`take-out notice failed for ${did}: ${err.message}`));
  }

  /**
   * 2026-12-17 (y6) — A TAKE-OUT BROUGHT IN LINE, TOLD TO ITS SHOP: "My shop" said it was asked (or paid) while its payment had gone
   * another way; the night's look put it right, and the shop hears so once — what became of the money, and whether its balance moved.
   * One tap to its take-out sheet on "My shop", as every take-out notice opens. The tag names the take-out and what it became: told once
   * a take-out a turn, never again by a later look. Nothing is posted: the books moved with the payout.
   */
  private tellInLine(record: ShopTakeOutRecord, payoutId: string, amount: number, currency: string, what: 'paid' | 'back' | 'refused' | 'reversed' | 'paidAfterBack'): void {
    const sum = money(`${amount.toFixed(2)} ${currency}`, amount, currency);
    const words = noticeOf(said('takeOut.inLine.title'), said(`takeOut.inLine.${what}`, { amount: sum }));
    void this.notices
      ?.notify(record.did, { kind: 'money_in', ...words, link: '/?go=takeout', tag: `take-out:${record.takeOutId}:in-line:${what}`, data: { takeOutId: record.takeOutId, payoutId } })
      .catch((err: Error) => this.logger.warn(`take-out in-line notice failed for ${record.did}: ${err.message}`));
  }

  /* ------------------------------------------------------------------ helpers -- */

  /** A company of ours: only a company of ours holds shops' balances. */
  private ours(entityId: string) {
    const entity = this.entities.get(entityId);
    if (entity.kind !== 'sister') throw refused('INVALID_STATE', said('refuse.takeOut.notOurs', { company: entity.name }));
    return entity;
  }

  private countrySaid(code?: string) {
    return countryName(catalogueEntry(code ?? '')?.name ?? code ?? '', code ?? '');
  }
}

/**
 * Why a payout raised for a take-out was withdrawn, kept on the cancelled payout for the record (English, as rail notes are); the console
 * says who stopped it in its reader's own words from `cancelledBy`.
 */
const BACK_REASON: Record<'cancelled' | 'passed_by' | 'put_back', string> = {
  cancelled: 'Cancelled by the shop before it was sent',
  passed_by: 'Not raised on three morning runs: put back into the shop’s balance',
  put_back: 'Put back into the shop’s balance by SeeBuyGet staff',
};

/** 2026-12-16 — who stopped the payout raised for it: the shop, three morning runs, or SeeBuyGet staff. */
const CANCELLED_BY: Record<'cancelled' | 'passed_by' | 'put_back', PayoutCancelledBy> = { cancelled: 'shop', passed_by: 'runs', put_back: 'staff' };

/** A hand as kept on the record: its name, its account and its side — nothing of how the reader reads it. */
function handKept(h: TakeOutHand): TakeOutHand {
  return { name: h.name, ...(h.key ? { key: h.key } : {}), ...(h.byStaff ? { byStaff: true } : {}) };
}
