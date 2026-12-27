import { randomBytes } from 'crypto';
import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { ACCOUNT_CODES } from '../../foundation/books/books.types';
import { BooksService } from '../../foundation/books/books.service';
import { EntityService } from '../../foundation/entity/entity.service';
import { FundingService } from '../../foundation/funding/funding.service';
import type { Funding } from '../../foundation/funding/funding.types';
import { maskMsisdn, normaliseMsisdn } from '../../foundation/funding/mpesa-funding-rail.adapter';
import { isPlausiblePhone } from '../../foundation/identity/phone';
import { MollieConnectService } from '../../foundation/mollie/mollie-connect.service';
import { currencyForJurisdiction } from '../../foundation/money/currency';
import type { HubWhy } from '../../foundation/payment-hub/hub.types';
import { HUB_PAID_PAGE_PATH } from '../../foundation/payment-hub/mollie.provider';
import { paidPageHtml, qrSvgOf } from '../../foundation/payment-hub/payment-hub.service';
import { PayoutService } from '../../foundation/payouts/payout.service';
import { isSandbox } from '../../foundation/runtime/sandbox';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { AgentService } from './agent.service';
import type { CounterPayAsk, CounterPayBack, CounterPayBackResult, CounterPayFor, CounterPaymentView, CounterPayment, CounterPayOffer, PaidAtCounter } from './counter-pay.types';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { ParcelService } from './parcel.service';
import { WalletGateService } from './wallet-gate.service';

const round2 = (n: number): number => Math.round(n * 100) / 100;
/** Money no payment provider moves in parts: asked rounded up to a whole unit, as cash is. */
const WHOLE_UNITS = new Set(['KES', 'UGX', 'TZS', 'RWF', 'BIF']);
const wholeUp = (amount: number, currency: string): number => (WHOLE_UNITS.has(currency.toUpperCase()) ? Math.ceil(amount - 1e-9) : round2(amount));

/** How long a payer has: a prompt on a phone is gone in a minute or two; a page, or a reference typed by hand, takes longer. */
export const PROMPT_WINDOW_MS = 3 * 60_000;
export const PAY_WINDOW_MS = 30 * 60_000;
/** Paid, and no parcel was taken in for it: given back by itself after this long. A counter gives it back at once with one tap. */
export const UNUSED_BACK_MS = 4 * 3_600_000;
/** An open payment is asked about, while a counter waits, no more often than this. */
const LOOK_EVERY_MS = 3_000;
/** A refund Mollie has not taken: asked again after five minutes the first times, then every hour. */
const BACK_AGAIN_MS = 5 * 60_000;
const BACK_LATER_MS = 3_600_000;
/** The payer's phone is kept this long after the payment: as long as money can go back to it. */
export const PHONE_KEPT_MS = 60 * 86_400_000;

/**
 * 2026-12-27 — PAID BY PHONE OR QR CODE AT A SHOP'S COUNTER, TO OUR OWN COMPANY (the owner: "We have to avoid cash payments, all money
 * should enter our system digital"; "Build these 4").
 *
 * Where a company of ours sells, a parcel was paid at the counter in cash, and the shop topped its balance up for it. Here whoever
 * stands at the counter pays our company itself: from a QR code on the counter's screen (Mollie, in euros), or by a prompt on their
 * phone (M-Pesa, in shillings). The country's money says which; nobody is asked (the payment hub chooses by country). Cash stays the
 * second choice, until the country turns it off (counterCashOn).
 *
 * THE MONEY. Only the provider's own word makes it (FundingService.confirm). It is first the payer's (DEPOSIT_PERSON, under this payment's
 * number). As the parcel is taken in it goes onto the shop's balance and the parcel's price comes off it, in the shop's register as two
 * lines: so the price, the tax, what the shop is paid, the invoice and an undo are the ones cash always had, and the shop pays nothing.
 *
 * GIVEN BACK in full where the parcel is undone or called off at the counter, where the counter says so before it took the parcel in,
 * where nobody took a parcel in for it within hours, or where it came too late: to the account it came from (Mollie), or to the phone it
 * came from, on the payout run (M-Pesa).
 */
@Injectable()
export class CounterPayService implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('CounterPay');
  private readonly payments = new PersistentMap<string, CounterPayment>('counter-payments');
  /** The last payment asked at a counter for one thing: `shop|for|ref` → its number. */
  private readonly latest = new PersistentMap<string, string>('counter-payments-latest');
  /** The payments something can still happen to: open, paid and unused, or with a refund on its way. */
  private live?: Set<string>;
  /** When each open payment was last asked about: only as long as this server runs. */
  private readonly looked = new Map<string, number>();
  private timer?: ReturnType<typeof setInterval>;
  private phonesTidied = 0;

  constructor(
    private readonly funding: FundingService,
    private readonly books: BooksService,
    private readonly entities: EntityService,
    private readonly agents: AgentService,
    private readonly gate: WalletGateService,
    private readonly parcels: ParcelService,
    private readonly payouts: PayoutService,
    @Optional() private readonly mollie?: MollieConnectService,
  ) {}

  onModuleInit(): void {
    this.funding.register('counter', {
      resolve: (paymentId) => {
        const p = this.require(paymentId);
        return { entityId: p.entityId, currency: p.currency, label: `${p.ref} · ${this.agents.find(p.agentDid)?.shopName ?? 'counter'}` };
      },
      credit: (paymentId, c) => this.arrived(paymentId, c),
      reverse: (paymentId, c) => this.recalled(paymentId, c),
    });
    this.payouts.registerDestinations({
      of: (payeeId) => {
        const p = this.payments.get(payeeId);
        return p?.phone ? { numberId: `counter:${p.paymentId}`, masked: maskMsisdn(p.phone) } : undefined;
      },
      full: (payeeId, numberId) => {
        const p = numberId === `counter:${payeeId}` ? this.payments.get(payeeId) : undefined;
        return p?.phone ? (normaliseMsisdn(p.phone) ?? p.phone) : undefined;
      },
    });
    this.parcels.registerCounterPay({
      offerAt: (agentDid) => this.offerAt(agentDid),
      paidFor: (paymentId, want) => this.paidFor(paymentId, want),
      use: (paymentId, due, parcelId) => this.use(paymentId, due, parcelId),
      giveBack: (paymentId, why) => this.giveBack(paymentId, why),
    });
  }

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => void this.sweep().catch((err: Error) => this.logger.warn(`counter payments: ${err.message}`)), 60_000);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /* --------------------------------------------------------------- offered -- */

  /**
   * Whether a payment by phone or QR code works at this shop's counter, and how: its company's money has a provider that is set up. In the
   * sandbox the stand-in counts, as staff confirm it there; on a live server it never does, so nobody is asked for money nothing can take.
   */
  offerAt(agentDid: string): CounterPayOffer | undefined {
    const shop = this.agents.find(agentDid);
    const entityId = shop ? this.agents.entityIdOrNone(shop) : undefined;
    if (!entityId) return undefined;
    const currency = this.currencyOf(entityId);
    const provider = this.funding.providerFor(currency);
    if (provider === 'mollie') {
      const token = this.mollie?.ownToken();
      return token ? { by: 'qr', currency, ...(token.testmode ? { test: true as const } : {}) } : undefined;
    }
    if (provider === 'mpesa') return { by: 'phone', currency, ...(isSandbox() ? { test: true as const } : {}) };
    return isSandbox() ? { by: 'phone', currency, test: true } : undefined;
  }

  /* ----------------------------------------------------------------- asked -- */

  /**
   * THE COUNTER ASKS TO BE PAID for one parcel. The same payment is answered again while it can still be paid, or when it was paid already
   * — nobody is asked twice for one parcel. Where the price changed since (measured again, weighed heavier), the old one is closed, or
   * given back where it was paid, and a new one asked.
   */
  async ask(agentDid: string, what: CounterPayAsk, phone: string | undefined, now: number = Date.now()): Promise<CounterPaymentView> {
    const shop = this.agents.get(agentDid);
    const offer = this.offerAt(agentDid);
    const entityId = this.agents.entityIdOrNone(shop);
    if (!offer || !entityId) throw refused('FORBIDDEN', said('refuse.counterPay.notHere', { shopName: shop.shopName }));
    const currency = this.currencyOf(entityId);
    if (what.currency.toUpperCase() !== currency.toUpperCase()) throw refused('FORBIDDEN', said('refuse.counterPay.notHere', { shopName: shop.shopName }));
    const amount = wholeUp(what.amount, currency);
    if (!(amount > 0)) throw refused('INVALID_STATE', said('refuse.counterPay.nothingToPay', { parcelId: what.ref }));
    // The price the counter showed is the one asked: moved since, it is refused, so the counter can say the new one first.
    if (what.expected != null && Math.abs(what.amount - what.expected) > 0.005 && Math.abs(amount - what.expected) > 0.005) {
      throw refused('PRICE_CHANGED', said('refuse.parcel.thePriceIsNowPricedNot', { priced: amount, expectedTotal: what.expected }), { expected: what.expected, now: amount });
    }
    const payer = phone?.trim();
    if (offer.by === 'phone' && (!payer || !isPlausiblePhone(payer))) throw refused('FIELD_REQUIRED', said('refuse.parcel.giveThePhoneThePaymentIs'), { field: 'phone' });

    const key = keyOf(agentDid, what.for, what.ref);
    const before = await this.fresh(this.latest.get(key), now);
    if (before && Math.abs(before.amount - amount) < 0.005) {
      if (before.state === 'paid') return this.view(before);
      if (before.state === 'asked' && (before.by === 'qr' || before.phone === payer)) return this.view(before);
    }
    if (before?.state === 'asked') this.close(before, 'expired', now);
    if (before?.state === 'paid') this.giveBack(before.paymentId, 'the price changed after it was paid', now);

    const paymentId = `cp_${randomBytes(15).toString('base64url')}`;
    const p: CounterPayment = {
      paymentId,
      agentDid,
      for: what.for,
      ref: what.ref,
      entityId,
      country: this.agents.countryOf(shop),
      currency,
      amount,
      by: offer.by,
      ...(offer.by === 'phone' ? { phone: payer } : {}),
      phoneEnds: offer.by === 'phone' ? payer!.replace(/\D/g, '').slice(-3) : '',
      state: 'asked',
      askedAt: new Date(now).toISOString(),
      until: new Date(now + PAY_WINDOW_MS).toISOString(),
      test: Boolean(offer.test),
    };
    // Kept BEFORE the provider is asked: it asks who pays (the payer registered above) before it answers.
    this.save(p);
    this.latest.set(key, paymentId);
    let opened: Funding;
    try {
      const base = this.mollie?.cfg.publicBase;
      opened = await this.funding.open(
        {
          payerKind: 'counter',
          payerDid: paymentId,
          purpose: 'counter',
          amount,
          about: what.ref,
          ...(p.phone ? { payerPhone: p.phone } : {}),
          ...(base ? { backUrl: `${base}${HUB_PAID_PAGE_PATH}/${encodeURIComponent(paymentId)}` } : {}),
        },
        now,
      );
    } catch (err) {
      this.payments.delete(paymentId);
      this.liveSet().delete(paymentId);
      this.latest.delete(key);
      throw err;
    }
    // The provider may have said already what became of it: what is kept by then is what counts.
    const pushed = Boolean(opened.pushed);
    return this.view(
      this.save({
        ...this.require(paymentId),
        fundingId: opened.fundingId,
        reference: opened.reference,
        provider: opened.provider,
        ...(opened.link ? { link: opened.link } : {}),
        ...(offer.by === 'phone' ? { pushed } : {}),
        ...(opened.instructions ? { instructions: opened.instructions } : {}),
        ...(pushed ? { until: new Date(now + PROMPT_WINDOW_MS).toISOString() } : {}),
      }),
    );
  }

  /** Where it stands now, asked of the provider; the counter that asked it alone reads it. */
  async state(agentDid: string, paymentId: string, now: number = Date.now()): Promise<CounterPaymentView> {
    const p = this.mine(agentDid, paymentId);
    return this.view((await this.fresh(paymentId, now)) ?? p);
  }

  /** What a payer reads on their own phone after paying: how it went, and the parcel it was for. */
  async paidPage(paymentId: string, now: number = Date.now()): Promise<string> {
    const p = await this.fresh(paymentId, now);
    if (!p) return paidPageHtml('unknown', undefined, undefined);
    return paidPageHtml(p.state === 'asked' ? 'waiting' : p.state === 'failed' ? 'failed' : 'paid', p.country, p.ref);
  }

  /** The counter gives a payment back before it took a parcel in for it: the sender changed their mind, or the parcel cannot go. */
  backAtTheCounter(agentDid: string, paymentId: string, now: number = Date.now()): CounterPayBackResult {
    const p = this.mine(agentDid, paymentId);
    if (p.state === 'used') throw refused('INVALID_STATE', said('refuse.counterPay.used', { parcelId: p.usedFor ?? p.ref }));
    if (p.state !== 'paid') throw refused('INVALID_STATE', said(p.state === 'returned' ? 'refuse.counterPay.givenBack' : 'refuse.counterPay.notPaid'));
    const back = round2(p.paid ?? 0);
    this.giveBack(paymentId, 'given back at the counter', now);
    return { paymentId, givenBack: back, currency: p.currency };
  }

  /* --------------------------------------------------- the act at the counter -- */

  /** Paid, at this counter, for this very thing, and enough for what it costs now: or refused by name, before anything is written. */
  paidFor(paymentId: string, want: { agentDid: string; for: CounterPayFor; ref: string; due: number }): PaidAtCounter {
    const p = this.payments.get(paymentId);
    if (!p || p.agentDid !== want.agentDid || p.for !== want.for || p.ref !== want.ref) throw refused('SHIPMENT_NOT_PAID', said('refuse.parcel.noPaymentForParcelIdWasAsked', { parcelId: want.ref }));
    if (p.state === 'asked') throw refused('SHIPMENT_NOT_PAID', p.by === 'qr' ? said('refuse.parcel.paymentStillOpenQr') : said('refuse.parcel.paymentStillWaitingPhone', { phoneEnds: p.phoneEnds }));
    if (p.state === 'used') throw refused('SHIPMENT_NOT_PAID', said('refuse.parcel.thatPaymentWasForUsedFor', { usedFor: p.usedFor ?? p.ref }));
    if (p.state === 'returned') throw refused('SHIPMENT_NOT_PAID', said('refuse.counterPay.givenBack'));
    if (p.state !== 'paid') throw refused('SHIPMENT_NOT_PAID', said('refuse.parcel.thePaymentDidNotGoThrough'));
    const due = wholeUp(want.due, p.currency);
    const paid = p.paid ?? 0;
    if (paid + 0.005 < due) throw refused('PRICE_CHANGED', said('refuse.parcel.thePaymentWasAmountAndA', { amount: paid, price: due }), { expected: paid, now: due });
    return { paymentId, amount: due, currency: p.currency, at: p.paidAt ?? p.askedAt, by: p.by, test: p.test };
  }

  /** TAKEN IN: onto the shop's balance, for the price to come off it in the same act. What was paid above the price goes back to the payer. */
  use(paymentId: string, due: number, parcelId: string, now: number = Date.now()): void {
    const p = this.require(paymentId);
    const kept = Math.min(round2(p.paid ?? 0), wholeUp(due, p.currency));
    this.gate.counterPaid(p.agentDid, kept, parcelId, paymentId);
    const over = round2((p.paid ?? 0) - kept);
    const used = this.save({ ...p, state: 'used', paid: kept, usedAt: new Date(now).toISOString(), usedFor: parcelId });
    if (over > 0.005) this.back(used, over, 'paid more than it cost', now);
  }

  /** ALL OF IT BACK TO WHOEVER PAID: off the shop's balance first where it was put there. Once only. */
  giveBack(paymentId: string, why: string, now: number = Date.now()): void {
    const p = this.payments.get(paymentId);
    if (!p || (p.state !== 'paid' && p.state !== 'used')) return;
    const amount = round2(p.paid ?? 0);
    if (p.state === 'used') this.gate.counterPaidBack(p.agentDid, amount, p.usedFor ?? p.ref, paymentId);
    this.back(this.save({ ...p, state: 'returned' }), amount, why, now);
  }

  /* -------------------------------------------------------------- the money -- */

  /** The provider confirmed it: the payer's money, held for this parcel — or, come too late or too little, straight back. */
  private arrived(paymentId: string, c: { gross: number; fee: number; reference: string }, now: number = Date.now()): { entryId: string } {
    const p = this.require(paymentId);
    const gross = round2(c.gross);
    const fee = round2(c.fee);
    const entry = this.books.post({
      entityId: p.entityId,
      kind: 'counter-prepayment',
      ref: c.reference,
      currency: p.currency,
      lines: [
        { code: ACCOUNT_CODES.CASH_CUSTODY, amount: round2(gross - fee) },
        ...(fee > 0 ? [{ code: ACCOUNT_CODES.EXPENSE_PAYMENT_FEES, amount: fee }] : []),
        { code: ACCOUNT_CODES.DEPOSIT_PERSON, counterparty: paymentId, amount: -gross },
      ],
    });
    // A notice that came late still counts while nothing newer was asked for the same parcel: the payer is never asked twice for it.
    const newest = this.latest.get(keyOf(p.agentDid, p.for, p.ref)) === paymentId;
    if (p.state === 'asked' || (p.state === 'failed' && newest)) {
      const { why: _was, ...rest } = p;
      this.save({ ...rest, state: 'paid', paid: gross, paidAt: new Date(now).toISOString() });
      if (gross + 0.005 < p.amount) this.giveBack(paymentId, 'less was paid than was asked', now);
      return { entryId: entry.entryId };
    }
    // A second payment against one reference, or one closed since: what the first holds stays as it is, and this one goes back whole.
    this.back(p.state === 'failed' ? this.save({ ...p, state: 'returned', paid: gross }) : p, gross, 'it came after another payment was asked', now);
    return { entryId: entry.entryId };
  }

  /** The payment was recalled by the payer's bank: the exact mirror. What is missing then is owed by whoever paid, never by the shop. */
  private recalled(paymentId: string, c: { gross: number; reference: string }): { entryId: string } {
    const p = this.require(paymentId);
    const gross = round2(c.gross);
    const entry = this.books.post({
      entityId: p.entityId,
      kind: 'counter-prepayment-reversed',
      ref: c.reference,
      currency: p.currency,
      lines: [
        { code: ACCOUNT_CODES.DEPOSIT_PERSON, counterparty: paymentId, amount: gross },
        { code: ACCOUNT_CODES.CASH_CUSTODY, amount: -gross },
      ],
    });
    if (p.state === 'paid') this.save({ ...p, state: 'failed', why: 'declined' });
    this.logger.warn(`counter payment ${paymentId} for ${p.ref} was recalled after it was ${p.state}`);
    return { entryId: entry.entryId };
  }

  /** On its way back: through Mollie to the account it came from, or to the phone it came from on the payout run. */
  private back(p: CounterPayment, amount: number, why: string, now: number): void {
    if (!(amount > 0)) return;
    const n = (p.backs?.length ?? 0) + 1;
    const at = new Date(now).toISOString();
    if (this.mollieRefOf(p)) {
      this.save({ ...p, backs: [...(p.backs ?? []), { n, amount, state: 'waiting', why, at, tries: 0 }] });
      // Asked once the act it is part of is done: an act that is refused after all takes this back too, and then nothing is asked.
      setImmediate(() => void this.askMollieBack(p.paymentId, n).catch((err: Error) => this.logger.warn(`money back for ${p.ref}: ${err.message}`)));
      return;
    }
    this.books.post({
      entityId: p.entityId,
      kind: 'counter-back',
      ref: p.paymentId,
      currency: p.currency,
      lines: [
        { code: ACCOUNT_CODES.DEPOSIT_PERSON, counterparty: p.paymentId, amount },
        { code: ACCOUNT_CODES.PAYABLE_PERSON, counterparty: p.paymentId, amount: -amount },
      ],
    });
    this.save({ ...p, backs: [...(p.backs ?? []), { n, amount, state: 'owed', why, at, tries: 0 }] });
  }

  /** Ask Mollie for one refund: first whether it is there already, so none is made twice. The books follow once Mollie takes it. */
  async askMollieBack(paymentId: string, n: number, now: number = Date.now()): Promise<CounterPayBack | undefined> {
    const p = this.payments.get(paymentId);
    const b = p?.backs?.find((x) => x.n === n);
    const ref = p ? this.mollieRefOf(p) : undefined;
    if (!p || !b || b.state !== 'waiting' || !ref) return b;
    const tried = this.keepBack(paymentId, { ...b, tries: b.tries + 1, lastTriedAt: new Date(now).toISOString() });
    const token = this.mollie?.ownToken();
    if (!token || !this.mollie) return this.keepBack(paymentId, { ...tried, error: 'our Mollie account is not set up on this server' });
    const mark = `${paymentId}:${n}`;
    let made: Record<string, unknown>;
    try {
      const api = this.mollie.api();
      const there = (await api.listRefunds(token.bearer, ref)).find((x) => (x.metadata as { mark?: string } | undefined)?.mark === mark);
      made =
        there ??
        (await api.createRefund(
          token.bearer,
          ref,
          { amount: { currency: p.currency.toUpperCase(), value: b.amount.toFixed(2) }, description: `SeeBuyGet ${p.ref}`.slice(0, 255), metadata: { mark } },
          `counter-back-${mark}`,
        ));
    } catch (err) {
      const error = (err as Error).message;
      if (tried.tries === 1 || tried.tries % 24 === 0) this.logger.warn(`Mollie has not taken the money back for ${p.ref} yet (${error}): asked again`);
      return this.keepBack(paymentId, { ...tried, error });
    }
    this.books.post({
      entityId: p.entityId,
      kind: 'counter-refund',
      ref: paymentId,
      currency: p.currency,
      lines: [
        { code: ACCOUNT_CODES.DEPOSIT_PERSON, counterparty: paymentId, amount: b.amount },
        { code: ACCOUNT_CODES.CASH_CUSTODY, amount: -b.amount },
      ],
    });
    const { error: _was, ...done } = tried;
    return this.keepBack(paymentId, { ...done, state: 'sent', ...(typeof made.id === 'string' ? { refundId: made.id } : {}) });
  }

  private keepBack(paymentId: string, b: CounterPayBack): CounterPayBack {
    const p = this.require(paymentId);
    this.save({ ...p, backs: (p.backs ?? []).map((x) => (x.n === b.n ? b : x)) });
    return b;
  }

  /* ------------------------------------------------------------------- time -- */

  /** Every minute: a payment nobody made is closed, one nobody took a parcel in for goes back, and a refund Mollie has not taken is asked again. */
  async sweep(now: number = Date.now()): Promise<void> {
    for (const id of [...this.liveSet()]) {
      const p = this.payments.get(id);
      if (!p) {
        this.liveSet().delete(id);
        continue;
      }
      if (p.state === 'asked' && Date.parse(p.until) <= now) await this.fresh(id, now);
      else if (p.state === 'paid' && now - Date.parse(p.paidAt ?? p.askedAt) >= UNUSED_BACK_MS) this.giveBack(id, 'no parcel was taken in for it', now);
      for (const b of this.payments.get(id)?.backs ?? []) {
        const every = b.tries < 6 ? BACK_AGAIN_MS : BACK_LATER_MS;
        if (b.state === 'waiting' && now - Date.parse(b.lastTriedAt ?? b.at) >= every) await this.askMollieBack(id, b.n, now);
      }
    }
    this.tidyPhones(now);
  }

  /** Once a day: a phone number no money can go back to any more is not kept — and one we still owe something back stays until it is paid. */
  private tidyPhones(now: number): void {
    if (now - this.phonesTidied < 86_400_000) return;
    this.phonesTidied = now;
    for (const p of [...this.payments.values()]) {
      if (!p.phone || now - Date.parse(p.askedAt) < PHONE_KEPT_MS) continue;
      if (-this.books.balance(p.entityId, ACCOUNT_CODES.PAYABLE_PERSON, p.currency, p.paymentId) > 0.005) continue;
      const { phone: _gone, ...rest } = p;
      this.save(rest);
    }
  }

  /* ----------------------------------------------------------------- inside -- */

  /** As it stands after asking the provider, where it is still open: paid, refused, or out of time. */
  private async fresh(paymentId: string | undefined, now: number): Promise<CounterPayment | undefined> {
    const p = paymentId ? this.payments.get(paymentId) : undefined;
    if (!p || p.state !== 'asked' || !p.fundingId) return p;
    const late = Date.parse(p.until) <= now;
    let f: Funding | undefined;
    try {
      f = this.funding.get(p.fundingId);
      if (f.status === 'awaiting' && (late || now - (this.looked.get(p.paymentId) ?? 0) >= LOOK_EVERY_MS)) {
        this.looked.set(p.paymentId, now);
        f = await this.funding.look(p.fundingId, now);
      }
    } catch (err) {
      this.logger.warn(`counter payment ${p.paymentId}: ${(err as Error).message}`);
    }
    const kept = this.require(p.paymentId);
    if (kept.state !== 'asked') return kept;
    if (f && (f.status === 'failed' || f.status === 'expired')) return this.close(kept, whyOf(f.failureReason), now);
    // Word of a payment made by its reference is being checked with the provider: not closed under it.
    if (late && !f?.checking) return this.close(kept, 'expired', now);
    return kept;
  }

  private close(p: CounterPayment, why: HubWhy, now: number): CounterPayment {
    if (p.fundingId) {
      try {
        if (this.funding.get(p.fundingId).status === 'awaiting') this.funding.expire(p.fundingId, 'not paid in time', now);
      } catch {
        // The request is gone: nothing to close.
      }
    }
    this.looked.delete(p.paymentId);
    return this.save({ ...this.require(p.paymentId), state: 'failed', why });
  }

  private view(p: CounterPayment): CounterPaymentView {
    const last = p.backs?.[p.backs.length - 1];
    return {
      paymentId: p.paymentId,
      kind: 'in',
      for: p.for,
      reference: p.ref,
      amount: p.amount,
      currency: p.currency,
      phoneEnds: p.phoneEnds,
      state: p.state === 'asked' ? 'asked' : p.state === 'paid' || p.state === 'used' ? 'paid' : 'failed',
      ...(p.state === 'failed' && p.why ? { why: p.why } : {}),
      test: p.test,
      askedAt: p.askedAt,
      ...(p.paidAt ? { settledAt: p.paidAt } : {}),
      ...(p.usedFor ? { usedFor: p.usedFor } : {}),
      ...(p.by === 'qr' ? { byQr: true } : {}),
      ...(p.by === 'qr' && p.state === 'asked' && p.link ? { link: p.link, qrSvg: qrSvgOf(p.link) } : {}),
      ...(p.by === 'phone' && p.state === 'asked' && !p.pushed ? { ...(p.reference ? { payRef: p.reference } : {}), ...(p.instructions ? { payHow: p.instructions } : {}) } : {}),
      ...(p.state === 'returned' && last ? { givenBack: round2((p.backs ?? []).reduce((s, b) => s + b.amount, 0)), backState: last.state } : {}),
    };
  }

  /** The payment on our own Mollie account it came in by, where it came in through Mollie. */
  private mollieRefOf(p: CounterPayment): string | undefined {
    if (!p.fundingId) return undefined;
    try {
      const f = this.funding.get(p.fundingId);
      return f.provider === 'mollie' && f.railRef?.startsWith('tr_') ? f.railRef : undefined;
    } catch {
      return undefined;
    }
  }

  private currencyOf(entityId: string): string {
    const e = this.entities.get(entityId);
    return e.currency ?? currencyForJurisdiction(e.jurisdiction);
  }

  private mine(agentDid: string, paymentId: string): CounterPayment {
    const p = this.require(paymentId);
    if (p.agentDid !== agentDid) throw refused('NOT_FOUND', said('refuse.parcel.noPaymentAskedAtThisCounter'));
    return p;
  }

  private require(paymentId: string): CounterPayment {
    const p = this.payments.get(paymentId);
    if (!p) throw refused('NOT_FOUND', said('refuse.parcel.noPaymentAskedAtThisCounter'));
    return p;
  }

  private save(p: CounterPayment): CounterPayment {
    this.payments.set(p.paymentId, p);
    if (alive(p)) this.liveSet().add(p.paymentId);
    else this.liveSet().delete(p.paymentId);
    return p;
  }

  private liveSet(): Set<string> {
    this.live ??= new Set([...this.payments.values()].filter(alive).map((p) => p.paymentId));
    return this.live;
  }
}

const keyOf = (agentDid: string, what: CounterPayFor, ref: string): string => `${agentDid}|${what}|${ref}`;
const alive = (p: CounterPayment): boolean => p.state === 'asked' || p.state === 'paid' || Boolean(p.backs?.some((b) => b.state === 'waiting'));

/** The provider's words for a payment that did not go, as one of the reasons the counter reads in its own language. */
function whyOf(reason: string | undefined): HubWhy {
  const r = (reason ?? '').toLowerCase();
  if (/insufficient|not enough|balance/.test(r)) return 'insufficient';
  if (/cancel|declin|refus/.test(r)) return 'declined';
  if (/expire|in time|time ?out|timed/.test(r)) return 'expired';
  return 'unreachable';
}
