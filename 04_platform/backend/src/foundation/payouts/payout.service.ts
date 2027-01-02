import { Inject, Injectable, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { refused } from '../../modules/pudo/notice-words/refuse';
import { said } from '../../modules/pudo/notice-words/say';
import { PersistentMap, afterKept, allOrNothing } from '../store/persistent-map';
import { BooksService } from '../books/books.service';
import { ACCOUNT_CODES } from '../books/books.types';
import { EntityService } from '../entity/entity.service';
import { sameSigner, type Signer } from '../entity/same-person';
import { IN_FLIGHT, PAYOUT_RAIL, Payout, PayoutRail, PayoutStatus, RailOutcome, type PassedByReason, type PayoutCancelledBy, type PayeeRunOutcome, type TakeOutTurn, type TakeOutWatch } from './payout.types';
import { isSandbox } from '../runtime/sandbox';
import { MPESA_PAYOUT_RAIL, type B2cResult, type MpesaPayoutRail } from './mpesa-payout-rail.adapter';
import { isRefusal, payoutWayOf, type PayoutDestination, type PayoutDestinationRefusal, type PayoutDestinations, type PayoutWay } from './payout-ways';
import { codeSaid } from '../../modules/pudo/notice-words/codes';

/**
 * Why a payee may NOT be paid out right now — or null when they may.
 *
 * Registered by whoever knows where a payee stands (a shop's country, and whether money may leave to a
 * supplier there), because this service knows only a counterparty id. "Owed, not paid" (user, 2026-09-13):
 * a shop in a country we only match is OWED for work on a sale a sister made, and that debt stays on the
 * books — visibly — until the country can be paid out in.
 *
 * 2026-12-09 — `ask.finalSettlement`: asked for a closed fleet's final settlement, agreed by two members of staff
 * (PayoutService.payFinal). The gate lets that one payment through for a fleet whose account closed, and for nobody else.
 */
export type PayeeGate = (payeeDid: string, ask?: { finalSettlement?: boolean }) => string | null;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The day a settlement covers, in the network's own reckoning. */
export const dayOf = (at: number): string => new Date(at).toISOString().slice(0, 10);

/**
 * Paying the people the network owes.
 *
 * `driverPayout` and `sortLabour` accrue a payable; nothing has ever drawn one down, so what the network
 * owed simply grew. This is the other end of it, and the shape is dictated by two rules from the money
 * model rather than by convenience:
 *
 *  - **Money leaves only on an observed external event.** The books move on `settled` and on nothing else.
 *    Requesting is a decision and submitting is a handover; neither is a payment, and treating either as
 *    one would report money gone that is still sitting in the account.
 *  - **A payout has a lifecycle**, every step of it stamped.
 *
 * And one rule of its own: **you cannot pay out cash you do not hold.** Settlement lowers what is held and
 * what is owed by the same amount, so it leaves the coverage RATIO untouched — the binding constraint is
 * simply the cash. A run that overdraws custody is how a sister spends the shops' float on its drivers.
 */
@Injectable()
export class PayoutService {
  private readonly payouts = new PersistentMap<string, Payout>('payouts');
  /** 2026-12-15 — how the latest run went for each payee of each company (`entityId|payeeDid`): raised, or passed by and why. */
  private readonly runOutcomes = new PersistentMap<string, PayeeRunOutcome>('payout-run-outcomes');
  private payeeGate: PayeeGate | null = null;
  /** Who keeps payees' numbers: the payout numbers payees set, and the number a person paid from (2026-10-27). */
  private readonly destinations: PayoutDestinations[] = [];

  /**
   * Say who may not be paid out. One registration at boot rather than a parameter on `runFor`: an optional
   * argument is a thing every call site forgets, which is exactly how the driver payable once went missing.
   */
  registerPayeeGate(gate: PayeeGate): void {
    this.payeeGate = gate;
  }

  /** Say where payees are paid, in a country whose way needs a number of theirs (payout-ways.ts). Registered at boot. */
  registerDestinations(destinations: PayoutDestinations): void {
    this.destinations.push(destinations);
  }

  /** 2026-12-15 (E2) — who hears what became of a shop's take-out, once its books have moved (ShopTakeOutService). Registered at boot. */
  private readonly takeOutWatches: TakeOutWatch[] = [];
  registerTakeOutWatch(watch: TakeOutWatch): void {
    this.takeOutWatches.push(watch);
  }

  /**
   * 2026-12-17 (w5) — WHO HEARS THAT A PAYOUT WAS WRITTEN (raised, sent, paid, failed, cancelled, reversed, a rail's note): the screens
   * that show it read it again (ShopTakeOutService tells the live view). Told once the write is kept — after the act's one write where
   * it is part of one — and a watcher that throws changes nothing of the payout.
   */
  private readonly watches: Array<(payout: Payout) => void> = [];
  registerWatch(watch: (payout: Payout) => void): void {
    this.watches.push(watch);
  }

  private told(payout: Payout): void {
    if (!this.watches.length) return;
    afterKept(() => {
      for (const watch of this.watches) {
        try {
          watch(payout);
        } catch {
          /* the payout stands; the telling is best effort */
        }
      }
    });
  }

  /**
   * Told after the books moved: a watcher that throws never undoes a payment that happened. 2026-12-17 (y6) — once the act's one
   * write is kept (afterKept: at once outside a block, after the outermost block where the act is part of one), never inside it:
   * what the take-out side writes is its own write, and a write of the payout's that was not kept tells nobody.
   */
  private tellTakeOut(told: TakeOutTurn): void {
    afterKept(() => {
      for (const watch of this.takeOutWatches) {
        try {
          watch(told);
        } catch {
          /* the books stand; the telling is best effort */
        }
      }
    });
  }

  /**
   * 2026-12-15 (E2) — A SHOP'S TAKE-OUT THAT DID NOT GO, BACK INTO ITS BALANCE: refused by staff, refused by the rail, failed or —
   * after it settled — bounced. Unlike a provider's earnings, which stay owed for the next run, a take-out was the shop's own ask:
   * the money is its balance again at once, to spend or to ask for again (the common practice of a wallet withdrawal that fails).
   */
  private putBack(payout: Payout, from: 'payable' | 'custody'): string {
    return this.books.post({
      entityId: payout.entityId,
      kind: from === 'payable' ? 'shop-take-out-back' : 'shop-take-out-reversal',
      ref: payout.payoutId,
      currency: payout.currency,
      lines: [
        from === 'payable' ? { code: ACCOUNT_CODES.PAYABLE_AGENT, counterparty: payout.payeeDid, amount: payout.amount } : { code: ACCOUNT_CODES.CASH_CUSTODY, amount: payout.amount },
        { code: ACCOUNT_CODES.DEPOSIT_AGENT, counterparty: payout.payeeDid, amount: -payout.amount },
      ],
    }).entryId;
  }

  /**
   * 2026-12-16 (G-2, G-3) — A SHOP'S TAKE-OUT NOT YET RAISED, BACK INTO ITS BALANCE: cancelled by the shop, passed by on three runs, or
   * put back by staff (ShopTakeOutService.giveBack). Refused, before anything is written, where the shop is not waiting for that much.
   * The take-out side writes the register row and tells the shop: nothing is told from here.
   */
  takeOutBack(input: { entityId: string; payeeDid: string; amount: number; currency: string; ref: string }): string {
    const waiting = this.books.outstanding(input.entityId, ACCOUNT_CODES.PAYABLE_AGENT, input.currency).find((o) => o.counterparty === input.payeeDid)?.amount ?? 0;
    if (!(input.amount > 0) || waiting + 1e-9 < input.amount) throw refused('CONFLICT', said('refuse.takeOut.notWaiting'));
    return this.books.post({
      entityId: input.entityId,
      kind: 'shop-take-out-back',
      ref: input.ref,
      currency: input.currency,
      lines: [
        { code: ACCOUNT_CODES.PAYABLE_AGENT, counterparty: input.payeeDid, amount: input.amount },
        { code: ACCOUNT_CODES.DEPOSIT_AGENT, counterparty: input.payeeDid, amount: -input.amount },
      ],
    }).entryId;
  }

  /**
   * 2026-12-16 (G-2, G-3) — A SHOP'S TAKE-OUT RAISED BUT NOT YET SENT, WITHDRAWN: the payout ends as `cancelled` — by the shop, by
   * staff or after three runs, with why — never `failed`: nothing was sent. The money goes back into the shop's balance at once. Only
   * while it is raised: once handed to the rail it may land, and is left to the rail's answer. Told to nobody from here: the take-out
   * side writes the row and tells the shop.
   */
  withdrawTakeOut(payoutId: string, by: PayoutCancelledBy, reason: string, now: number = Date.now()): { entryId: string; amount: number } {
    // 2026-12-17 (y6) — the entry and the payout it explains, in one write (a ledger entry and its state, one transaction).
    return allOrNothing(() => {
      const payout = this.require(payoutId);
      if (payout.owed !== ACCOUNT_CODES.PAYABLE_AGENT) throw refused('INVALID_STATE', said('refuse.takeOut.notWaiting'));
      this.claimRaised(payout, 'stop');
      const entryId = this.putBack(payout, 'payable');
      this.markCancelled(payout, by, reason, now);
      this.save(payout);
      return { entryId, amount: payout.amount };
    });
  }

  /**
   * 2026-12-17 (s4) — WHETHER A PAYOUT MAY STILL BE STOPPED: raised and not yet handed to its rail. The one answer the shop's take-out
   * sheet reads to offer its cancel, and the one `claimRaised` asks before it is stopped or sent — so what is offered and what is
   * done cannot disagree (the common practice of payout requests: cancellable while pending, never once submitted to the rail).
   */
  stoppable(payout: Pick<Payout, 'status'>): boolean {
    return payout.status === 'requested';
  }

  /**
   * 2026-12-17 (s4) — THE ONE GUARD between handing a payout to its rail and stopping it before it is sent: both `submit` and
   * `withdrawTakeOut` ask it, first, and each turns the payout away from `requested` in the same act, before anything awaits. So a
   * shop's call-back and an approval of the payment run end one way, whichever comes first: the second is refused, in words that say
   * what the first did, and nothing moves.
   */
  claimRaised(payout: Pick<Payout, 'status'>, act: 'send' | 'stop'): void {
    if (this.stoppable(payout)) return;
    if (act === 'send') {
      if (payout.status === 'cancelled') throw refused('CONFLICT', said('refuse.payout.cancelledBeforeSent'));
      throw refused('INVALID_STATE', said('refuse.payout.submitRequested', { status: codeSaid('payout', payout.status) }));
    }
    if (payout.status === 'submitted') throw refused('CONFLICT', said('refuse.takeOut.alreadySent'));
    if (payout.status === 'settled') throw refused('CONFLICT', said('refuse.takeOut.alreadyPaid'));
    throw refused('CONFLICT', said('refuse.takeOut.alreadyBack'));
  }

  /** 2026-12-16 — stopped before it was sent: cancelled, by whom and why. Never a failure, and never a payment on its way. */
  private markCancelled(payout: Payout, by: PayoutCancelledBy, reason: string, now: number): void {
    payout.status = 'cancelled';
    payout.cancelledAt = new Date(now).toISOString();
    payout.cancelledBy = by;
    payout.cancelReason = reason;
  }

  /**
   * Where this payee is paid, from whichever source keeps its number. A number one source keeps wins over another source's
   * refusal (a person owed back what their door load did not use has no payout number, and needs none); only where none has
   * a number is a refusal said — and nothing, where no source knows the payee.
   */
  private destinationOf(payeeId: string, way: PayoutWay, now: number): PayoutDestination | PayoutDestinationRefusal | undefined {
    let refused: PayoutDestinationRefusal | undefined;
    for (const source of this.destinations) {
      const found = source.of(payeeId, way, now);
      if (!found) continue;
      if (!isRefusal(found)) return found;
      refused ??= found;
    }
    return refused;
  }

  constructor(
    private readonly books: BooksService,
    private readonly entities: EntityService,
    @Inject(PAYOUT_RAIL) private readonly rail: PayoutRail,
    /** Kenya's way, where it is set up (mpesa-payout-rail.adapter.ts). Absent: refused off a sandbox, stood in for on one. */
    @Optional() @Inject(MPESA_PAYOUT_RAIL) private readonly mpesa?: MpesaPayoutRail | null,
  ) {}

  /** Sends to a live rail still waiting for its first answer, by payout — so the approval's response can say what it said. */
  private readonly handing = new Map<string, Promise<void>>();

  /**
   * Raise a payout for everybody this sister owes, once per payee per day.
   *
   * Same-day settlement is a promise about WHEN, so the day is the unit: run it on a morning cron, run it
   * again after a failure, run it twice by accident — the second run raises nothing, because a payee who
   * already has today's payout is not owed a second one.
   *
   * It raises requests; it does not pay. `submit` hands them to the rail and the rail's answer settles
   * them, which is the only order in which the books can stay honest.
   */
  runFor(entityId: string, now: number = Date.now(), by?: Signer): { day: string; raised: Payout[]; skipped: { payeeDid: string; reason: string }[] } {
    const entity = this.entities.get(entityId);
    const currency = entity.currency ?? '';
    const way = payoutWayOf(entity.jurisdiction);
    const day = dayOf(now);
    const raised: Payout[] = [];
    const skipped: { payeeDid: string; reason: string }[] = [];
    // What is actually in the account right now. Read ONCE for the whole run and drawn down as it is
    // committed, so a run cannot promise the same shilling to three different people.
    let available = this.books.coverage(entityId, currency).held;
    // 2026-12-15 — how this run went for each payee, kept for its own app: raised, or passed by with why (one per payee, replaced).
    const at = new Date(now).toISOString();
    const keep = (payeeDid: string, outcome: Pick<PayeeRunOutcome, 'outcome' | 'reason' | 'until'>) =>
      this.runOutcomes.set(`${entityId}|${payeeDid}`, { entityId, payeeDid, at, day, way, ...outcome });
    // 2026-12-16 (G-3) — a shop's take-out passed by is told to the take-out side, which counts the runs (ShopTakeOutService).
    const pass = (payeeDid: string, reason: string, code: PassedByReason, until?: string, owedAs?: string) => {
      skipped.push({ payeeDid, reason });
      keep(payeeDid, { outcome: 'passed', reason: code, ...(until ? { until } : {}) });
      if (owedAs === ACCOUNT_CODES.PAYABLE_AGENT) this.tellTakeOut({ turn: 'passed', entityId, payeeDid, reason: code, day, at, ...(until ? { until } : {}) });
    };

    // What providers earned, then what people are owed back from loads to their door they paid for first (2026-10-27), then what
    // shops asked to take out of their balance (2026-12-15, E2).
    const owing = (code: typeof ACCOUNT_CODES.PAYABLE_PROVIDER | typeof ACCOUNT_CODES.PAYABLE_PERSON | typeof ACCOUNT_CODES.PAYABLE_AGENT) => this.books.outstanding(entityId, code, currency).map((o) => ({ ...o, code }));
    for (const { counterparty, amount: owed, code } of [...owing(ACCOUNT_CODES.PAYABLE_PROVIDER), ...owing(ACCOUNT_CODES.PAYABLE_PERSON), ...owing(ACCOUNT_CODES.PAYABLE_AGENT)]) {
      // M-Pesa pays whole shillings: the cents stay owed, to the next run, rather than be rounded away or up.
      const amount = way === 'mpesa' ? Math.floor(owed) : owed;
      if (amount < 1 && way === 'mpesa') {
        pass(counterparty, 'less than one shilling owed', 'below_minimum', undefined, code);
        continue;
      }
      // Asked first: a payee who may not be paid out is not short of cash or already paid — they are owed,
      // and the run says so by name rather than raising a payment that must never be submitted.
      const barred = this.payeeGate?.(counterparty);
      if (barred) {
        pass(counterparty, barred, 'not_paid_out', undefined, code);
        continue;
      }
      // Paid today, or a payment on its way: not passed by — the run that raised that payment keeps how it went.
      if (this.paidToday(entityId, counterparty, day)) {
        skipped.push({ payeeDid: counterparty, reason: 'already settled today' });
        continue;
      }
      // Never two at once. A payment we have handed over and not heard back about might still land, and
      // raising another beside it is how somebody gets paid twice for one day's work.
      if (this.inFlightFor(entityId, counterparty).length) {
        skipped.push({ payeeDid: counterparty, reason: 'a payment is already on its way' });
        continue;
      }
      // Where it goes, asked before any cash is set aside for it: a payee with no number of its own, or one changed
      // less than a day ago, is owed — and the run says why it is not paid today.
      const destination = way === 'mpesa' ? this.destinationOf(counterparty, way, now) : undefined;
      if (destination && isRefusal(destination)) {
        pass(counterparty, destination.reason, destination.code ?? 'other', destination.until, code);
        continue;
      }
      if (amount > available) {
        // Stated, not silently trimmed. A part-payment nobody asked for is worse than a clear "not today":
        // it looks like the amount was wrong rather than like the money was short.
        pass(counterparty, 'not enough cash held to cover it', 'cash_short', undefined, code);
        continue;
      }
      const payout: Payout = {
        payoutId: `pay_${randomBytes(8).toString('hex')}`,
        entityId,
        payeeDid: counterparty,
        amount,
        currency,
        status: 'requested',
        ...(code !== ACCOUNT_CODES.PAYABLE_PROVIDER ? { owed: code } : {}),
        way,
        ...(destination ? { destination } : {}),
        day,
        requestedAt: new Date(now).toISOString(),
        ...(by ? { requestedBy: { name: by.name, ...(by.key ? { key: by.key } : {}) } } : {}),
      };
      this.save(payout);
      available = Math.round((available - amount) * 100) / 100;
      raised.push(payout);
      keep(counterparty, { outcome: 'raised' });
    }
    return { day, raised, skipped };
  }

  /** 2026-12-15 — how the latest run went for this payee of this company: raised, or passed by with why and when. None before any. */
  lastRunFor(entityId: string, payeeDid: string): PayeeRunOutcome | undefined {
    return this.runOutcomes.get(`${entityId}|${payeeDid}`);
  }

  /** 2026-12-15 — a closed account: how the runs went for it, under every company that paid it, goes with it. Returns how many went. */
  forgetRunOutcomes(payeeDid: string): number {
    let gone = 0;
    for (const key of [...this.runOutcomes.keys()]) {
      if (key.endsWith(`|${payeeDid}`) && this.runOutcomes.delete(key)) gone += 1;
    }
    return gone;
  }

  /**
   * 2026-12-09 — A CLOSED FLEET'S FINAL SETTLEMENT (four eyes: ClosedFleetSettlementService). ONE payout of the amount two members
   * of staff agreed, through the same rail and the same checks as the morning run's — never a new way for money to leave:
   *  - whether it may be paid at all: the payee gate, asked as a final settlement, which lets a closed fleet through and nobody else;
   *  - nothing already on its way to the payee, and no more than is still owed;
   *  - a destination of the payee's own on record, in its country's way — none, and what is owed stays held;
   *  - the cash held, and the rail of its country.
   * Every check before anything is written. Then it is raised under the one who proposed it and handed to the rail under the one who
   * approved it, `submit`'s own rule of two asked again. The books move only on the rail's answer, as for every payout.
   */
  payFinal(input: { entityId: string; payeeDid: string; amount: number; settlementId: string; proposedBy: Signer; approvedBy: Signer }, now: number = Date.now()): Payout {
    const entity = this.entities.get(input.entityId);
    const currency = entity.currency ?? '';
    const way = payoutWayOf(entity.jurisdiction);
    const barred = this.payeeGate?.(input.payeeDid, { finalSettlement: true });
    if (barred) throw refused('INVALID_STATE', said('refuse.payout.notSentReason', { reason: barred }));
    if (sameSigner(input.proposedBy, input.approvedBy)) throw refused('CONFLICT', said('refuse.finalSettlement.secondApproves'));
    if (this.inFlightFor(input.entityId, input.payeeDid).length) throw refused('CONFLICT', said('refuse.finalSettlement.onItsWay'));
    const owed = this.owedTo(input.entityId, input.payeeDid, currency);
    if (!(input.amount > 0) || input.amount > owed) throw refused('CONFLICT', said('refuse.finalSettlement.owedChanged'));
    const destination = this.destinationOf(input.payeeDid, way, now);
    if (!destination || isRefusal(destination)) throw refused('INVALID_STATE', said('refuse.finalSettlement.noDestination'));
    if (input.amount > this.books.coverage(input.entityId, currency).held) throw refused('INVALID_STATE', said('refuse.finalSettlement.cashShort'));
    const draft: Payout = {
      payoutId: `pay_${randomBytes(8).toString('hex')}`,
      entityId: input.entityId,
      payeeDid: input.payeeDid,
      amount: input.amount,
      currency,
      status: 'requested',
      way,
      destination,
      day: dayOf(now),
      requestedAt: new Date(now).toISOString(),
      requestedBy: { name: input.proposedBy.name, ...(input.proposedBy.key ? { key: input.proposedBy.key } : {}) },
      finalSettlementId: input.settlementId,
    };
    // Its rail, and the number the rail sends to, asked before it is written: `submit` refuses nothing after this.
    this.numberFor(draft, this.railFor(draft));
    this.payouts.set(draft.payoutId, draft);
    return this.submit(draft.payoutId, now, input.approvedBy);
  }

  /** What this sister still owes this payee for its work, in its own currency: the morning run's figure, for one payee. */
  owedTo(entityId: string, payeeDid: string, currency?: string): number {
    return this.books.outstanding(entityId, ACCOUNT_CODES.PAYABLE_PROVIDER, currency).find((o) => o.counterparty === payeeDid)?.amount ?? 0;
  }

  /** Whether a payment to this payee is on its way (raised or handed to the rail, and not yet answered). */
  onItsWayTo(entityId: string, payeeDid: string): boolean {
    return this.inFlightFor(entityId, payeeDid).length > 0;
  }

  /** Where this payee is paid in its country's way, or why not: the destination check `payFinal` makes, for a check before it. */
  destinationFor(payeeDid: string, way: PayoutWay, now: number = Date.now()): PayoutDestination | PayoutDestinationRefusal | undefined {
    return this.destinationOf(payeeDid, way, now);
  }

  /**
   * Hand a requested payout to the rail. Still not a payment — it is a payment ATTEMPT with a reference.
   *
   * TWO PEOPLE (the user, 2026-10-18): it is approved by a different member of staff from the one who raised it, the
   * same rule as every other act of staff on money or identity. Refused before anything moves.
   */
  submit(payoutId: string, now: number = Date.now(), by?: Signer): Payout {
    const payout = this.require(payoutId);
    this.claimRaised(payout, 'send');
    if (by && payout.requestedBy && sameSigner(payout.requestedBy, by)) {
      throw refused('CONFLICT', said('refuse.payout.secondApproves'));
    }
    this.assertSameDestination(payout, now);
    const rail = this.railFor(payout);
    const msisdn = this.numberFor(payout, rail);
    // CLAIMED BEFORE THE RAIL IS ASKED: a second approval meanwhile finds it on its way, not still raised.
    payout.status = 'submitted';
    payout.submittedAt = new Date(now).toISOString();
    if (by) payout.approvedBy = { name: by.name, ...(by.key ? { key: by.key } : {}) };
    this.save(payout);
    const answer = rail.submit({ payoutId: payout.payoutId, payeeDid: payout.payeeDid, amount: payout.amount, currency: payout.currency, ...(msisdn ? { msisdn } : {}) });
    if (answer instanceof Promise) {
      const handed = answer
        .catch((err: Error): RailOutcome => ({ taken: 'unknown', why: `The rail failed while sending (${err.message}). The payment may have gone: wait for its result, or check with the provider.` }))
        .then((outcome) => this.apply(payout.payoutId, outcome, now))
        .finally(() => this.handing.delete(payout.payoutId));
      this.handing.set(payout.payoutId, handed);
    } else {
      this.apply(payout.payoutId, answer, now);
    }
    return payout;
  }

  /** The payout once its rail has given its first answer — taken, refused or unknown. At once for a rail that answers at once. */
  async handedOver(payoutId: string): Promise<Payout> {
    await this.handing.get(payoutId);
    return this.require(payoutId);
  }

  /**
   * WHAT A LIVE RAIL SAID LATER, on its result door. Paid: the books move — even for a payout marked failed meanwhile,
   * because the money did leave, and a book that hides it cannot be reconciled; it is said under the payout. Not paid:
   * failed, the payable standing. Unsure: said, and left on its way for a person to resolve from the provider's portal.
   */
  fromRail(result: B2cResult, now: number = Date.now()): Payout {
    const payout = this.require(result.payoutId);
    if ('repeat' in result) return payout;
    if ('unsure' in result) {
      if (IN_FLIGHT.includes(payout.status)) {
        payout.railNote = result.unsure;
        this.save(payout);
      }
      return payout;
    }
    if (result.paid) {
      // 2026-12-17 (y6) — the entries and the payout they explain in one write: a take-out taken out of the balance again, its
      // settlement and the payout, kept together or not at all. Read again inside the write, so that a write not kept puts the
      // payout back as it was.
      return allOrNothing(() => {
        const paid = this.require(result.payoutId);
        if (paid.status === 'settled' || paid.status === 'reversed') return paid;
        // 2026-12-16 — a cancelled one was never sent, so M-Pesa cannot have paid it; were it said to have, the money left all the
        // same, and is booked as a failed one paid after all is (a book that hides money gone cannot be reconciled).
        const wasCancelled = paid.status === 'cancelled';
        const wasFailed = paid.status === 'failed' || wasCancelled;
        // 2026-12-15 (E2) — a shop's take-out put back into its balance when it failed, paid after all: it leaves the balance again
        // (the shop may have spent it meanwhile, and then owes it — said to the shop), so that it is paid once, not twice.
        const takenAgain = wasFailed && paid.owed === ACCOUNT_CODES.PAYABLE_AGENT ? this.takeOutAgain(paid) : undefined;
        paid.status = 'submitted';
        const settled = this.settleWhole(paid.payoutId, result.receipt, now, takenAgain);
        if (wasFailed) {
          settled.railNote = `Paid by M-Pesa after it was marked ${wasCancelled ? 'cancelled' : 'failed'}. If it was raised again since, check it was not paid twice.`;
          this.save(settled);
        } else if (settled.railNote) {
          delete settled.railNote;
          this.save(settled);
        }
        return settled;
      });
    }
    if (payout.status !== 'submitted') return payout;
    return this.fail(payout.payoutId, result.reason, now);
  }

  /**
   * STAFF SAY IT WAS PAID. By hand, as ever — and for a payout sent through M-Pesa, with M-Pesa's own receipt from the
   * portal: a payment we cannot point at is one we cannot reconcile.
   */
  settleByHand(payoutId: string, providerRef?: string, now: number = Date.now()): Payout {
    const payout = this.require(payoutId);
    if (payout.railRef && !providerRef?.trim()) {
      throw refused('FIELD_REQUIRED', said('refuse.payout.giveReceipt'), { field: 'providerRef' });
    }
    return this.settle(payoutId, providerRef?.trim() || undefined, now);
  }

  /**
   * STAFF SAY IT DID NOT GO. A payout M-Pesa is still working on is not theirs to fail: failing it lets the next run raise
   * it again, and if M-Pesa then pays both, the day is paid twice. So only once M-Pesa has said it could not tell, or a day
   * has gone by with no answer — and the M-Pesa portal checked first.
   */
  failByHand(payoutId: string, reason: string, now: number = Date.now()): Payout {
    const payout = this.require(payoutId);
    if (this.railMayAnswerUntil(payout, now)) throw refused('CONFLICT', said('refuse.payout.mpesaNotAnswered'));
    return this.fail(payoutId, reason, now);
  }

  /** Until when a live rail may still answer this one, so that nobody says meanwhile that it did not go. Nothing where nobody waits for one. */
  railMayAnswerUntil(payout: Pick<Payout, 'status' | 'railRef' | 'railNote' | 'submittedAt' | 'requestedAt'>, now: number = Date.now()): string | undefined {
    if (payout.status !== 'submitted' || !payout.railRef || payout.railNote) return undefined;
    const until = Date.parse(payout.submittedAt ?? payout.requestedAt) + DAY_MS;
    return now < until ? new Date(until).toISOString() : undefined;
  }

  /**
   * 2027-01-02 — ONE OF US, OR TWO, SAID WHAT BECAME OF IT (payout-answer.service.ts, where it is asked how they know): the same three moves as
   * before, and who said so stays with the payout. Refused where it moved meanwhile: M-Pesa may have answered first.
   */
  saidByHand(payoutId: string, said_: { became: 'paid' | 'failed' | 'back'; ref?: string; reason?: string }, by: Signer[], now: number = Date.now()): Payout {
    return allOrNothing(() => {
      if (this.require(payoutId).status !== (said_.became === 'back' ? 'settled' : 'submitted')) throw refused('INVALID_STATE', said('refuse.payoutAnswer.notNow'));
      const payout = said_.became === 'paid' ? this.settleByHand(payoutId, said_.ref, now) : said_.became === 'failed' ? this.failByHand(payoutId, said_.reason ?? '', now) : this.reverse(payoutId, said_.reason ?? '', now);
      if (said_.became === 'back' && said_.ref) payout.returnRef = said_.ref;
      payout.saidBy = by.map((s) => ({ name: s.name, ...(s.key ? { key: s.key } : {}) }));
      return this.save(payout);
    });
  }

  /**
   * The rail says the money landed. THIS is where the books move.
   *
   * The payable falls and custody falls with it — the sister has less cash and owes less, which is what
   * paying somebody actually is. Nothing before this point touched either.
   */
  settle(payoutId: string, providerRef?: string, now: number = Date.now()): Payout {
    return this.settleWhole(payoutId, providerRef, now);
  }

  /** `takenAgain`: the entry that took a put-back take-out out of the shop's balance again, as it was paid after all. */
  private settleWhole(payoutId: string, providerRef: string | undefined, now: number, takenAgain?: string): Payout {
    // 2026-12-17 (y6) — the settlement's entry and the payout it settles, in one write; the take-out told once it is kept.
    return allOrNothing(() => {
      const payout = this.require(payoutId);
      if (payout.status === 'settled') return payout; // a rail that confirms twice has not paid twice
      if (payout.status !== 'submitted') throw refused('INVALID_STATE', said('refuse.payout.settleSubmitted', { status: codeSaid('payout', payout.status) }));
      // The payable it was raised against: a provider's earnings, what a person is owed back, or what a shop asked to take out.
      const owed = payout.owed ?? ACCOUNT_CODES.PAYABLE_PROVIDER;
      const entry = this.books.post({
        entityId: payout.entityId,
        kind: owed === ACCOUNT_CODES.PAYABLE_PERSON ? 'person-refund' : owed === ACCOUNT_CODES.PAYABLE_AGENT ? 'shop-take-out' : 'provider-settlement',
        ref: payout.payoutId,
        currency: payout.currency,
        lines: [
          { code: owed, counterparty: payout.payeeDid, amount: payout.amount },
          { code: ACCOUNT_CODES.CASH_CUSTODY, amount: -payout.amount },
        ],
      });
      payout.status = 'settled';
      payout.settledAt = new Date(now).toISOString();
      payout.entryId = entry.entryId;
      if (providerRef) payout.providerRef = providerRef;
      const saved = this.save(payout);
      if (owed === ACCOUNT_CODES.PAYABLE_AGENT) this.tellTakeOut(takenAgain ? { payout: saved, turn: 'paidAfterBack', entryId: takenAgain } : { payout: saved, turn: 'paid' });
      return saved;
    });
  }

  /** A put-back take-out paid after all: out of the shop's balance again, into what it is waiting to be paid — then settled. */
  private takeOutAgain(payout: Payout): string {
    return this.books.post({
      entityId: payout.entityId,
      kind: 'shop-take-out-again',
      ref: payout.payoutId,
      currency: payout.currency,
      lines: [
        { code: ACCOUNT_CODES.DEPOSIT_AGENT, counterparty: payout.payeeDid, amount: payout.amount },
        { code: ACCOUNT_CODES.PAYABLE_AGENT, counterparty: payout.payeeDid, amount: -payout.amount },
      ],
    }).entryId;
  }

  /**
   * It did not go. The payable stands, untouched, because the money is still owed — save a shop's take-out (2026-12-15, E2): that
   * was the shop's own ask, and goes back into its balance at once, the books first.
   *
   * 2026-12-16 — one still only raised, stopped by staff before any rail had it (a shop's take-out refused on the Money screen), is
   * CANCELLED, not failed: nothing was sent. Only one handed to a rail can fail.
   */
  fail(payoutId: string, reason: string, now: number = Date.now()): Payout {
    // 2026-12-17 (y6) — a take-out's entry back into the balance and the payout it explains, in one write; told once it is kept.
    return allOrNothing(() => {
      const payout = this.require(payoutId);
      if (payout.status !== 'requested' && payout.status !== 'submitted') {
        throw refused('INVALID_STATE', said('refuse.payout.failOnItsWay', { status: codeSaid('payout', payout.status) }));
      }
      const back = payout.owed === ACCOUNT_CODES.PAYABLE_AGENT ? this.putBack(payout, 'payable') : undefined;
      if (payout.status === 'requested') {
        this.markCancelled(payout, 'staff', reason, now);
      } else {
        payout.status = 'failed';
        payout.failedAt = new Date(now).toISOString();
        payout.failureReason = reason;
      }
      const saved = this.save(payout);
      if (back) this.tellTakeOut({ payout: saved, turn: 'back', entryId: back });
      return saved;
    });
  }

  /**
   * A settled payment that came back — a closed account, a recall, a wrong number.
   *
   * Reversed rather than deleted, and with its own journal entry rather than by unwinding the first: the
   * money did leave and did come back, and a book that shows neither cannot be reconciled against a bank
   * statement that shows both.
   */
  reverse(payoutId: string, reason: string, now: number = Date.now()): Payout {
    // 2026-12-17 (y6) — the reversal's entry and the payout it explains, in one write; a take-out told once it is kept.
    return allOrNothing(() => {
      const payout = this.require(payoutId);
      if (payout.status !== 'settled') throw refused('INVALID_STATE', said('refuse.payout.reverseSettled', { status: codeSaid('payout', payout.status) }));
      const owed = payout.owed ?? ACCOUNT_CODES.PAYABLE_PROVIDER;
      // 2026-12-15 (E2) — a shop's take-out that came back goes straight back into its balance: the cash came back, and is its again.
      if (owed === ACCOUNT_CODES.PAYABLE_AGENT) {
        const back = this.putBack(payout, 'custody');
        payout.status = 'reversed';
        payout.reversedAt = new Date(now).toISOString();
        payout.reversalEntryId = back;
        payout.failureReason = reason;
        const saved = this.save(payout);
        this.tellTakeOut({ payout: saved, turn: 'back', entryId: back });
        return saved;
      }
      const entry = this.books.post({
        entityId: payout.entityId,
        kind: owed === ACCOUNT_CODES.PAYABLE_PERSON ? 'person-refund-reversal' : 'provider-settlement-reversal',
        ref: payout.payoutId,
        currency: payout.currency,
        lines: [
          { code: ACCOUNT_CODES.CASH_CUSTODY, amount: payout.amount },
          { code: owed, counterparty: payout.payeeDid, amount: -payout.amount },
        ],
      });
      payout.status = 'reversed';
      payout.reversedAt = new Date(now).toISOString();
      payout.reversalEntryId = entry.entryId;
      payout.failureReason = reason;
      return this.save(payout);
    });
  }

  /** Every payout for a sister, newest first — the operator's settlement page. */
  list(filter: { entityId?: string; payeeDid?: string; status?: PayoutStatus; day?: string } = {}): Payout[] {
    return [...this.payouts.values()]
      .filter(
        (p) =>
          (!filter.entityId || p.entityId === filter.entityId) &&
          (!filter.payeeDid || p.payeeDid === filter.payeeDid) &&
          (!filter.status || p.status === filter.status) &&
          (!filter.day || p.day === filter.day),
      )
      .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  }

  get(payoutId: string): Payout {
    return this.require(payoutId);
  }

  /** What this payee has been paid and is still waiting for — their own view of the same records. */
  forPayee(payeeDid: string): { settled: number; inFlight: number; currency?: string } {
    const mine = this.list({ payeeDid });
    const sum = (rows: Payout[]) => Math.round(rows.reduce((n, p) => n + p.amount, 0) * 100) / 100;
    return {
      settled: sum(mine.filter((p) => p.status === 'settled')),
      inFlight: sum(mine.filter((p) => IN_FLIGHT.includes(p.status))),
      currency: mine[0]?.currency,
    };
  }

  /**
   * Sent only to the number it was raised to. A number changed in between (or paused after a change) refuses the send:
   * the payout is failed and the next run raises it to the number as it is now — never quietly redirected.
   */
  private assertSameDestination(payout: Payout, now: number): void {
    if (!payout.destination || !this.destinations.length) return;
    const current = this.destinationOf(payout.payeeDid, payout.way ?? 'mpesa', now);
    if (!current) throw refused('CONFLICT', said('refuse.payout.nobodyKeepsNumber'));
    if (isRefusal(current)) throw refused('CONFLICT', said('refuse.payout.notSentReason', { reason: current.reasonSaid ?? current.reason }));
    if (current.numberId !== payout.destination.numberId) {
      throw refused('CONFLICT', said('refuse.payout.numberChanged'));
    }
  }

  /** Which rail carries this payout: its country's way. M-Pesa not set up: refused off a sandbox, stood in for on one. */
  private railFor(payout: Payout): PayoutRail {
    if (payout.way !== 'mpesa') return this.rail;
    if (this.mpesa) return this.mpesa;
    if (isSandbox()) return this.rail;
    throw refused('INVALID_STATE', said('refuse.payout.mpesaNotSetUp'));
  }

  /** The payee's whole number, for a live M-Pesa rail only — read now, from the number the payout was raised to. */
  private numberFor(payout: Payout, rail: PayoutRail): string | undefined {
    if (rail !== this.mpesa || !this.mpesa) return undefined;
    const msisdn = payout.destination ? this.destinations.map((d) => d.full(payout.payeeDid, payout.destination!.numberId)).find(Boolean) : undefined;
    if (!msisdn) throw refused('CONFLICT', said('refuse.payout.noNumberToGoTo'));
    return msisdn;
  }

  /** The rail's first answer, written on the payout it is about. */
  private apply(payoutId: string, outcome: RailOutcome, now: number): void {
    const payout = this.require(payoutId);
    if (outcome.taken === true) {
      if (outcome.providerRef) payout.providerRef = outcome.providerRef;
      if (outcome.railRef) payout.railRef = outcome.railRef;
      this.save(payout);
      return;
    }
    if (outcome.taken === false) {
      if (payout.status === 'submitted') this.fail(payoutId, outcome.refused, now);
      return;
    }
    if (outcome.railRef) payout.railRef = outcome.railRef;
    if (IN_FLIGHT.includes(payout.status)) payout.railNote = outcome.why;
    this.save(payout);
  }

  private paidToday(entityId: string, payeeDid: string, day: string): boolean {
    // A FAILED payout does not count: the day's work is still unpaid and the next run should try again.
    // A reversed one does not either — the money came back, so it is owed again.
    return this.list({ entityId, payeeDid, day }).some((p) => p.status === 'settled' || IN_FLIGHT.includes(p.status));
  }

  private inFlightFor(entityId: string, payeeDid: string): Payout[] {
    return this.list({ entityId, payeeDid }).filter((p) => IN_FLIGHT.includes(p.status));
  }

  private save(payout: Payout): Payout {
    this.payouts.set(payout.payoutId, payout);
    this.told(payout);
    return payout;
  }

  private require(payoutId: string): Payout {
    const payout = this.payouts.get(payoutId);
    if (!payout) throw refused('NOT_FOUND', said('refuse.payout.notFound', { id: payoutId }));
    return payout;
  }
}
