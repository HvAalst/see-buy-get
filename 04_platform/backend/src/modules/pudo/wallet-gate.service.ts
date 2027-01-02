import { Injectable, Optional } from '@nestjs/common';
import { refused } from './notice-words/refuse';
import { money, said } from './notice-words/say';
import { PartnerLedgerService, type PartnerOwedLine, type PartnerWork, type ShopWork } from './partner-ledger.service';
import { randomBytes } from 'crypto';
import { allOrNothing, PersistentMap } from '../../foundation/store/persistent-map';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { WalletService } from '../m1/wallet/wallet.service';
import { DriverService } from './driver.service';
import { AgentService } from './agent.service';
import { NETWORK_CURRENCY, TRADE_CREDIT_PARCELS } from './pudo.config';
import { creditLimitOf, lockThresholdOf } from './amounts';
import { BooksService } from '../../foundation/books/books.service';
import { ACCOUNT_CODES, type AccountCode, type JournalEntry } from '../../foundation/books/books.types';
import { EntityService } from '../../foundation/entity/entity.service';
import { FxService } from '../../foundation/money/fx.service';
import { currencyForJurisdiction } from '../../foundation/money/currency';
import { LedgerType, PudoLedgerEntry } from './pudo.types';
import { paginate, textMatch, toCsv, withinDates, type Page } from './query';
import { splitBySeller, type BoughtShare } from './bought-by';

/* ------------------- agent earnings-ledger register (R4) — the mirror of the vendor ledger (R3) ------- */

/** A shop our staff approved, with or without money on its balance. */
const APPROVED_SHOP: ReadonlySet<string> = new Set(['APPROVED_UNFUNDED', 'ACTIVE', 'LOCKED']);

/** The shop's word for a ledger entry: it earns handling pay + shipping fees, tops up its float, and takes
 *  refunds / emergency credit. */
export function agentLedgerTypeWord(type: LedgerType): string {
  switch (type) {
    case 'TOP_UP':
      return 'Top-up';
    // Charged BY us for moving the money in, and a different thing from the shipping fee below it — see
    // TopUpFeeRule. Its own row so a shopkeeper can see what it cost and what would have been free.
    case 'TOP_UP_FEE':
      return 'Top-up fee';
    case 'FEE':
      return 'Shipping fee';
    case 'LABOR_PAYOUT':
      return 'Handling pay';
    case 'REFUND':
      return 'Refund';
    // 2026-12-15 (E2) — money the shop took out of its balance (minus), or a take-out put back into it (plus).
    case 'TAKE_OUT':
      return 'Taken out';
    // 2026-12-27 — paid by whoever stood at the counter, by phone or QR code (plus), or given back to them (minus).
    case 'COUNTER_PAID':
      return 'Paid by phone or QR code';
    default:
      // Includes historical 'OVERDRAFT' rows, which render as their raw type — the concept is gone.
      return type;
  }
}

export interface AgentLedgerQuery {
  q?: string; // reference (parcel id / bank ref) or the type word
  type?: LedgerType;
  direction?: 'in' | 'out'; // in = received (sign '+'), out = spent (sign '-')
  from?: string; // ISO or YYYY-MM-DD (inclusive)
  to?: string;
  sort?: 'newest' | 'oldest' | 'amount_desc' | 'amount_asc';
  limit?: number | string;
  offset?: number | string;
}

export interface AgentLedgerRow {
  id: string;
  type: LedgerType;
  sign: '+' | '-';
  amount: number;
  currency: string;
  reference: string;
  refType: PudoLedgerEntry['refType'];
  at: string;
}

/**
 * The currency of a ledger row. Rows written before the field existed carry none, so they are read as
 * the network currency — which is what they were, they simply never said so.
 */
export function agentLedgerCurrencyOf(e: PudoLedgerEntry): string {
  return e.currency ?? NETWORK_CURRENCY;
}

export function agentLedgerRowOf(e: PudoLedgerEntry): AgentLedgerRow {
  return { id: e.id, type: e.type, sign: e.sign, amount: e.amount, currency: agentLedgerCurrencyOf(e), reference: e.reference, refType: e.refType, at: e.at };
}

export interface AgentLedgerSummary {
  in: number;
  out: number;
  net: number;
  count: number;
  /** What the three totals above are denominated in — a total without one is not a figure, it is a rumour. */
  currency: string;
}

/**
 * In / out / net over a set of lines, IN THE MONEY THOSE LINES ARE IN. A shop's lines are all its own company's, so
 * a set is in one money; with no lines at all, it is in the money the shop keeps (`currency`). A set in more than one
 * money is refused rather than totalled: a shilling and a birr added together is a figure in nothing.
 */
export function agentLedgerSummaryOf(rows: PudoLedgerEntry[], currency: string = NETWORK_CURRENCY): AgentLedgerSummary {
  const moneys = [...new Set(rows.map(agentLedgerCurrencyOf))];
  if (moneys.length > 1) throw refused('CONFLICT', said('refuse.walletGate.moreThanOneMoney', { moneys: moneys.join(', ') }));
  let inSum = 0;
  let outSum = 0;
  for (const e of rows) {
    if (e.sign === '+') inSum += e.amount;
    else outSum += e.amount;
  }
  inSum = Math.round(inSum * 100) / 100;
  outSum = Math.round(outSum * 100) / 100;
  return { in: inSum, out: outSum, net: Math.round((inSum - outSum) * 100) / 100, count: rows.length, currency: moneys[0] ?? currency };
}

function agentLedgerSort(sort?: AgentLedgerQuery['sort']): (a: PudoLedgerEntry, b: PudoLedgerEntry) => number {
  switch (sort) {
    case 'oldest':
      return (a, b) => a.at.localeCompare(b.at);
    case 'amount_desc':
      return (a, b) => b.amount - a.amount;
    case 'amount_asc':
      return (a, b) => a.amount - b.amount;
    default:
      return (a, b) => b.at.localeCompare(a.at); // newest first
  }
}

/** Filter + search + sort a shop's ledger for the earnings register (PURE — the owner scope + entries({did})
 *  that restrict to THIS shop are the caller's). */
export function filterAgentLedger(rows: PudoLedgerEntry[], q: AgentLedgerQuery): PudoLedgerEntry[] {
  let out = rows;
  if (q.type) out = out.filter((e) => e.type === q.type);
  if (q.direction) out = out.filter((e) => (q.direction === 'in' ? e.sign === '+' : e.sign === '-'));
  if (q.from || q.to) out = out.filter((e) => withinDates(e.at, q.from, q.to));
  if (q.q) out = out.filter((e) => textMatch([e.reference, agentLedgerTypeWord(e.type)], q.q));
  return [...out].sort(agentLedgerSort(q.sort));
}

/** Render matched entries as the shop's earnings CSV. Amount is a SIGNED number (out negative). */
export function agentLedgerToCsv(rows: PudoLedgerEntry[]): string {
  return toCsv(
    ['Date', 'Type', 'Direction', 'Amount', 'Currency', 'Reference'],
    rows.map((e) => [e.at, agentLedgerTypeWord(e.type), e.sign === '+' ? 'in' : 'out', e.sign === '+' ? e.amount : -e.amount, agentLedgerCurrencyOf(e), e.reference]),
  );
}

/**
 * WalletGateService (P-003, Light SSE ↔ GLOS SSE). The pre-paid wallet that enforces 'no money, no
 * scan'. It reuses the M1 wallet for the balance and layers the PUDO ledger (typed entries) on top.
 * Every movement is a single wallet op + a ledger row; status is refreshed so the agent auto-locks
 * the instant the balance drops below the threshold — the smallest implementation of NFR-SSE-01
 * ('no lost or double-spent funds') at this scale.
 */
@Injectable()
export class WalletGateService {
  // Durable: the typed money ledger (top-ups, fees, payouts, refunds). Keyed by entry id; a Map
  // preserves insertion order, so entries() stays chronological (then reversed for newest-first).
  private readonly ledger = new PersistentMap<string, PudoLedgerEntry>('pudo-ledger');

  constructor(
    private readonly wallet: WalletService,
    private readonly agents: AgentService,
    private readonly events: EventBus,
    private readonly books: BooksService,
    private readonly entities: EntityService,
    private readonly fx: FxService,
    // To resolve WHO a driver's money is owed to. Read here rather than passed in, because an optional
    // parameter is a thing every call site forgot — which is exactly how this posting went missing.
    private readonly drivers: DriverService,
    // 2026-11-20 — where a partner contracts and pays (Partnered), what it owes for a step no company of ours pays (3a).
    @Optional() private readonly partners?: PartnerLedgerService,
  ) {}

  /** A step the partner owes, as the hand's own row reads it: in the partner's money, and named. */
  private owedRow(type: LedgerType, line: PartnerOwedLine, did: string | undefined, reference: string, refType: PudoLedgerEntry['refType']): PudoLedgerEntry {
    // A line taken back (below zero) is the hand's row going the other way.
    return this.record(type, line.amount < 0 ? '-' : '+', Math.abs(line.amount), did, reference, refType, undefined, { currency: line.currency, owedBy: { entityId: line.partnerEntityId, name: line.partnerName } });
  }

  /**
   * 2026-11-20 — A SHOP'S STEP UNDER THE CARRIER'S PROMISE, where that carrier is a Partnered country's partner: owed by the
   * partner, at its own rates, on the shop's own row with its name — never on our books, and nothing anywhere else (the
   * payments plan, 3a). Asked by payLabour for a shop no company of ours stands behind, and by the walk-up take-in itself.
   */
  owedByPartner(did: string, amount: number, reference: string, refType: PudoLedgerEntry['refType'], work?: ShopWork, boughtBy?: BoughtShare[]): PudoLedgerEntry | null {
    const agent = this.agents.get(did);
    // A shop a company of ours stands behind is paid by it, and taken back from it (clawbackLabour): never the partner's.
    if (this.agents.entityIdOrNone(agent)) return null;
    // 2026-11-24 — on parcels a company of ours sold, that company owes the partner for the step (route plan part 4).
    const line = this.partners?.owe({ country: this.agents.countryOf(agent), payeeId: did, payeeKind: 'shop', amount, reference, refType, step: 'labour', ...(work ? { work } : {}), ...(boughtBy?.length ? { boughtBy } : {}) });
    return line ? this.owedRow('LABOR_PAYOUT', line, did, reference, refType) : null;
  }

  /**
   * Post a movement to the sister that contracts this shop, and keep the typed ledger row that the
   * earnings register reads. The BOOKS are the money; the PudoLedgerEntry is a projection of it for a
   * shopkeeper's screen — it carries the entry id so the two can never be told apart by an auditor.
   *
   * Every method below names BOTH sides. That is the whole point: before this, payLabour credited an
   * agent out of nowhere and chargeShipping debited into nowhere.
   */
  private postAgent(did: string, kind: string, ref: string, lines: Array<{ code: AccountCode; counterparty?: string; amount: number }>): string {
    const entityId = this.agents.entityIdOf(this.agents.get(did));
    return this.books.post({ entityId, kind, ref, lines }).entryId;
  }

  /**
   * 'No money, no scan' gate. Returns 200 with a domain payload — an error status must never carry
   * business data (S4), so a locked agent is a normal, readable answer, not a 402. `canTransact` is the
   * new field; `ok` is kept as an alias so the shipped agent app keeps working. `code` lets a
   * low-literacy UI pick the right icon (top-up vs unlock) and `shortfall` names the exact gap.
   */
  canTransact(did: string): { ok: boolean; canTransact: boolean; moneyOk: boolean; paidOk: boolean; code: string | null; balance: number; threshold: number; shortfall: number; currency: string; credit: { limit: number; used: number; available: number } } {
    // The price of one parcel at this shop's company, and the credit line measured in parcels at that price.
    const list = this.agents.amountsOf(did);
    const threshold = lockThresholdOf(list);
    const creditLimit = creditLimitOf(list);
    // Null where we hold no money in that country; the paths below are money paths, so it is refused
    // upstream by entityIdOf before this is ever reached.
    const float = this.agents.balance(did);
    const balance = float ?? 0;
    // What the shop can actually spend: its own float PLUS the trade-credit line. A customer paying cash
    // at the counter is not turned away for an empty float — the shop keeps scanning, on credit, up to a
    // bounded number of parcels. With the limit at zero this is exactly the old 'no money, no scan' rule.
    const spendable = Math.round((balance + creditLimit) * 100) / 100;
    // A shop we hold NO float for has nothing to fund: 'no money, no scan' guards money of ours, and none can
    // move at that counter (the take-in door refuses cash there by country). Found in the browser — the shop
    // was told to "top up your wallet first" with no wallet it could ever top up.
    const funded = float === null || spendable >= threshold;
    // Held over its national ID: said first, because topping up would not open the counter.
    const held = Boolean(this.agents.idHoldOf(did));
    // Round 40 — its trading licence lapsed and the grace is over: said before money too, for the same reason.
    const lapsed = !held && this.agents.licenceStoppedFor(did);
    // The money side alone: what a parcel booked BEFORE the hold is judged by when it is handed in.
    const moneyOk = this.agents.canScan(did) && funded;
    // COMING (2026-10-25): approved before its country opens, and nothing is taken in until the day it does. Said first —
    // no top-up, licence or ID opens a counter in a country that is not open yet.
    const notOpen = this.agents.notOpenYet(this.agents.get(did));
    // 2026-12-09 — stopped by SeeBuyGet staff, or a hub's counter whose hub was (the owner's S3): said before money too — topping
    // up would not open it. Parcels booked before are judged by moneyOk, as under an ID hold.
    const stopped = !held && !lapsed && this.agents.stopNow(did);
    const ok = !notOpen && !held && !lapsed && !stopped && moneyOk;
    const code = ok ? null : notOpen ? 'COUNTRY_NOT_OPEN' : held ? 'ID_HELD' : lapsed ? 'LICENCE_LAPSED' : stopped ? 'SHOP_STOPPED' : !funded ? 'WALLET_INSUFFICIENT' : 'AGENT_LOCKED';
    const shortfall = funded ? 0 : Math.round((threshold - spendable) * 100) / 100;
    const used = this.agents.creditOwed(did);
    return {
      ok,
      canTransact: ok,
      moneyOk,
      // 2026-12-27 — a parcel paid by phone or QR code at the counter asks no money of the shop: open to it whatever its balance is.
      paidOk: !notOpen && !held && !lapsed && !stopped && APPROVED_SHOP.has(this.agents.get(did).status),
      code,
      balance,
      threshold,
      shortfall,
      // Every figure here is in the money of the company that contracts this shop.
      currency: list.currency ?? NETWORK_CURRENCY,
      credit: { limit: creditLimit, used, available: Math.round((creditLimit - used) * 100) / 100 },
    };
  }

  /**
   * Real money in → the shop's DEPOSIT grows and the sister holds the cash. Nothing is earned here:
   * we charge for service, not for balance, so revenue waits until a parcel actually moves.
   *
   * **A PAYMENT RAIL CALLS THIS, NOT A SHOP.** Until 2026-09-22 the shop's own app reached this through
   * `POST agents/:did/top-up` and money appeared because somebody typed a number. It is now reached only
   * from a confirmed funding (`FundingService.confirm`), which is reached only from a signed provider
   * callback or a statement line a member of staff can point at. See `foundation/funding`.
   *
   * `fee` is what the provider took to move the money. The shop is credited the GROSS — never net-credited,
   * which would push an opaque deduction onto the least sophisticated party — and the fee is OUR expense,
   * so the cash we actually hold is the gross less the fee. That is the whole reason `expense.payment_fees`
   * exists, and the first thing that breaks reconciliation when it is left out: the deposits add up to more
   * than the custody, and nothing says why.
   */
  topUp(did: string, amount: number, bankRef = 'cash', fee = 0): PudoLedgerEntry {
    if (amount <= 0) throw refused('AMOUNT_INVALID', said('refuse.walletGate.topUpPositive'));
    const cost = Math.min(Math.max(Number.isFinite(fee) ? Math.round(fee * 100) / 100 : 0, 0), amount);
    // KYC gate. This used to ride on "the m1 wallet exists", which was provisioned at approval — an
    // implicit coupling that stopped meaning anything once the balance moved into the books. Say it.
    const status = this.agents.get(did).status;
    if (status === 'DRAFT' || status === 'KYC_PENDING') {
      throw refused('KYC_INCOMPLETE', said('refuse.walletGate.shopNotApproved'));
    }
    // Trade credit is settled FIRST, out of the money coming in — a shop that scanned on credit clears
    // its debt before it builds a float again. Only what is left over becomes spendable balance.
    const repay = Math.min(amount, this.agents.creditOwed(did));
    const toDeposit = Math.round((amount - repay) * 100) / 100;
    /*
     * WHAT WE CHARGE FOR MOVING IT — never netted off the credit, and that distinction is the whole rule.
     *
     * The shop is credited the GROSS. The fee is a separate line against the same deposit and a separate
     * row in their register, so "5,000 in, 20 charged" is two facts a shopkeeper can read and check,
     * rather than one number of 4,980 they have to work backwards from. Netting it would push an opaque
     * deduction onto the least sophisticated party in the network, which is the thing this design exists
     * to avoid. See TopUpFeeRule for why the cost is recovered here at all.
     *
     * Charged on what ARRIVED, because that is what it cost us to carry. A shop that asks for 2,000 and
     * pays 400 is charged on the 400.
     */
    // With the company's own tax on it, the same as its carriage: owed to the authority, never revenue.
    const { fee: ourFee, feeTax } = this.entities.topUpFeeFor(this.agents.entityIdOf(this.agents.get(did)), amount);
    const entryId = this.postAgent(did, 'top-up', bankRef, [
      // What we actually hold is what the payer sent LESS what the rail took on the way.
      { code: ACCOUNT_CODES.CASH_CUSTODY, amount: Math.round((amount - cost) * 100) / 100 },
      ...(cost > 0 ? [{ code: ACCOUNT_CODES.EXPENSE_PAYMENT_FEES, amount: cost }] : []),
      ...(repay > 0 ? [{ code: ACCOUNT_CODES.RECEIVABLE_AGENT, counterparty: did, amount: -repay }] : []),
      ...(toDeposit > 0 ? [{ code: ACCOUNT_CODES.DEPOSIT_AGENT, counterparty: did, amount: -toDeposit }] : []),
      // One entry, so the credit and its charge either both land or neither does.
      ...(ourFee > 0 ? [{ code: ACCOUNT_CODES.DEPOSIT_AGENT, counterparty: did, amount: ourFee }] : []),
      ...(ourFee > 0 ? [{ code: ACCOUNT_CODES.REVENUE, amount: -(Math.round((ourFee - feeTax) * 100) / 100) }] : []),
      ...(feeTax > 0 ? [{ code: ACCOUNT_CODES.PAYABLE_TAX, amount: -feeTax }] : []),
    ]);
    const entry = this.record('TOP_UP', '+', amount, did, bankRef, 'bank', entryId);
    // Two register rows off one journal entry: the register is a projection, and the shop is owed both
    // lines. Their net still equals the deposit movement the books derive, which is the invariant.
    if (ourFee > 0) this.record('TOP_UP_FEE', '-', ourFee, did, bankRef, 'bank', entryId);
    this.agents.refreshLock(did);
    void this.events.publish(GlosEvent.Pudo.WalletToppedUp, { did, amount, bankRef }, { source: 'pudo' }).catch(() => undefined);
    return entry;
  }

  /**
   * 2026-12-27 — PAID AT THIS COUNTER BY PHONE OR QR CODE (counter-pay.service.ts; the owner: "all money should enter our system
   * digital"). The money is with our company already, held as the payer's; here it goes onto the shop's balance, in the same write as
   * the parcel's price comes off it. So a parcel paid this way costs the shop nothing to take in, and everything after it — its price,
   * its tax, what the shop is paid, an undo — is exactly as for cash. Credit owed is settled first, as at a top-up; there is no top-up
   * fee, as the shop moved no money.
   */
  counterPaid(did: string, amount: number, reference: string, paymentId: string): PudoLedgerEntry {
    if (!(amount > 0)) throw refused('AMOUNT_INVALID', said('refuse.walletGate.topUpPositive'));
    return allOrNothing(() => {
      const repay = Math.min(amount, this.agents.creditOwed(did));
      const toDeposit = Math.round((amount - repay) * 100) / 100;
      const entryId = this.postAgent(did, 'counter-paid', reference, [
        { code: ACCOUNT_CODES.DEPOSIT_PERSON, counterparty: paymentId, amount },
        ...(repay > 0 ? [{ code: ACCOUNT_CODES.RECEIVABLE_AGENT, counterparty: did, amount: -repay }] : []),
        ...(toDeposit > 0 ? [{ code: ACCOUNT_CODES.DEPOSIT_AGENT, counterparty: did, amount: -toDeposit }] : []),
      ]);
      const entry = this.record('COUNTER_PAID', '+', amount, did, reference, 'parcel', entryId);
      this.agents.refreshLock(did);
      return entry;
    });
  }

  /** …and off the balance again, back to being the payer's, where the parcel was undone or called off at the counter. */
  counterPaidBack(did: string, amount: number, reference: string, paymentId: string): PudoLedgerEntry {
    return allOrNothing(() => {
      const entryId = this.postAgent(did, 'counter-paid-back', reference, [
        { code: ACCOUNT_CODES.DEPOSIT_AGENT, counterparty: did, amount },
        { code: ACCOUNT_CODES.DEPOSIT_PERSON, counterparty: paymentId, amount: -amount },
      ]);
      const entry = this.record('COUNTER_PAID', '-', amount, did, reference, 'parcel', entryId);
      this.agents.refreshLock(did);
      return entry;
    });
  }

  /**
   * A confirmed top-up that came back — a mobile-money reversal, a recalled transfer, a chargeback.
   *
   * Its own entry, never an unwinding of the first: the money did arrive and did go back, and a book that
   * shows neither cannot be reconciled against a statement that shows both.
   *
   * THE FEE IS NOT GIVEN BACK, and the entry says so by leaving it alone. A provider that recalls a
   * payment takes the gross out of our account and keeps what it charged to carry it; the expense was
   * real and stays booked. The sister is out of pocket by exactly that fee, visibly, which is the true
   * position and the reason somebody should care about reversals.
   *
   * It is taken back out of the DEPOSIT in full, even where the original top-up went to clearing trade
   * credit. That position has moved on since; reconstructing the split would be guessing at a state that
   * no longer exists. A shop that has already spent the money goes honestly negative — it owes it.
   */
  reverseTopUp(did: string, amount: number, ref: string): PudoLedgerEntry | null {
    if (amount <= 0) return null;
    const entryId = this.postAgent(did, 'top-up-reversal', ref, [
      { code: ACCOUNT_CODES.DEPOSIT_AGENT, counterparty: did, amount },
      { code: ACCOUNT_CODES.CASH_CUSTODY, amount: -amount },
    ]);
    const entry = this.record('TOP_UP', '-', amount, did, ref, 'bank', entryId);
    this.agents.refreshLock(did);
    return entry;
  }

  /**
   * 2026-12-15 (E2) — A SHOP TAKES MONEY OUT OF ITS BALANCE: it leaves the deposit NOW, into what the shop is waiting to be paid
   * (payable.agent), so the same money cannot be spent at the counter while it is on its way. The payout run pays it to the shop's
   * payout number; a refused or failed payment puts it back (PayoutService.putBack). Never more than stands above zero, never the
   * credit: asked by ShopTakeOutService, which refuses first. One entry and its register row, all or nothing.
   */
  takeOut(did: string, amount: number, ref: string): PudoLedgerEntry {
    return allOrNothing(() => {
      const balance = this.agents.balance(did) ?? 0;
      if (!(amount > 0) || amount > balance + 1e-9) {
        const left = Math.max(0, balance);
        const currency = this.agentCurrency(did);
        throw refused('AMOUNT_INVALID', said('refuse.takeOut.moreThanAvailable', { available: money(`${left.toFixed(2)} ${currency}`, left, currency) }));
      }
      const entryId = this.postAgent(did, 'shop-take-out-asked', ref, [
        { code: ACCOUNT_CODES.DEPOSIT_AGENT, counterparty: did, amount },
        { code: ACCOUNT_CODES.PAYABLE_AGENT, counterparty: did, amount: -amount },
      ]);
      const entry = this.record('TAKE_OUT', '-', amount, did, ref, 'bank', entryId);
      this.agents.refreshLock(did);
      return entry;
    });
  }

  /**
   * 2026-12-15 (E2) — the register row for a take-out whose books moved elsewhere (PayoutService): put back into the balance (`+`),
   * or taken out of it again where it was paid after it came back (`-`). The row carries that entry, so register and books agree.
   */
  takeOutRow(did: string, sign: '+' | '-', amount: number, ref: string, entryId: string): PudoLedgerEntry {
    const entry = this.record('TAKE_OUT', sign, amount, did, ref, 'bank', entryId);
    this.agents.refreshLock(did);
    return entry;
  }

  /**
   * 2026-11-20 — MAY THIS SHOP BE CHARGED THIS MUCH NOW: its float and its credit cover the whole charge (the payments plan,
   * P4-a). Asked by a take-in before anything is written, with the parcel's real price — so a parcel is never kept, label and
   * all, and then found unpaid — and asked again by chargeShipping as it charges.
   */
  requireCharge(did: string, amount: number): void {
    // Null where we hold no money in that country; the paths below are money paths, so it is refused
    // upstream by entityIdOf before this is ever reached.
    const balance = this.agents.balance(did) ?? 0;
    // `amount` is the GROSS. The credit line is measured against it too: what a shop owes us is the whole
    // charge, and a tax we have already booked as payable is exactly as real a debt as the rest.
    if (balance - amount < -creditLimitOf(this.agents.amountsOf(did)) - 1e-9) {
      throw refused('WALLET_INSUFFICIENT', said('refuse.walletGate.tradeCreditUsed', { parcels: TRADE_CREDIT_PARCELS }));
    }
  }

  /** A parcel moves: the shop's deposit is drawn down and the sister finally EARNS it. On a cash walk-up
   *  the shop keeps the retail spread off-platform — we never see that money and never should. */
  // 2026-12-09 — every posting all in or all out: its entries, its recharge at cost and its row are one write (allOrNothing), and
  // inside an act that moves goods, one write with them.
  chargeShipping(did: string, amount: number, parcelId: string, tax = 0, provision = 0): PudoLedgerEntry {
    return allOrNothing(() => this.chargeShippingWhole(did, amount, parcelId, tax, provision));
  }

  private chargeShippingWhole(did: string, amount: number, parcelId: string, tax = 0, provision = 0): PudoLedgerEntry {
    this.requireCharge(did, amount);
    const balance = this.agents.balance(did) ?? 0;
    // Tax first, off the top — held for an authority, never ours, never revenue.
    const collected = Number.isFinite(tax) ? Math.min(Math.max(Math.round(tax * 100) / 100, 0), amount) : 0;
    const net = Math.round((amount - collected) * 100) / 100;
    // The cost-of-risk slice the customer already paid, set aside rather than earned — see billShipment.
    const risk = Number.isFinite(provision) ? Math.min(Math.max(Math.round(provision * 100) / 100, 0), Math.max(0, net)) : 0;
    // Draw the shop's own float first; whatever it cannot cover is drawn on the credit line, which is a
    // RECEIVABLE, not a mysteriously negative deposit. The operator can see exactly what is lent out.
    const fromDeposit = Math.min(Math.max(balance, 0), amount);
    const onCredit = Math.round((amount - fromDeposit) * 100) / 100;
    const entryId = this.postAgent(did, 'shipping', parcelId, [
      ...(fromDeposit > 0 ? [{ code: ACCOUNT_CODES.DEPOSIT_AGENT, counterparty: did, amount: fromDeposit }] : []),
      ...(onCredit > 0 ? [{ code: ACCOUNT_CODES.RECEIVABLE_AGENT, counterparty: did, amount: onCredit }] : []),
      { code: ACCOUNT_CODES.REVENUE, amount: -(Math.round((net - risk) * 100) / 100) },
      ...(collected > 0 ? [{ code: ACCOUNT_CODES.PAYABLE_TAX, amount: -collected }] : []),
      ...(risk > 0 ? [{ code: ACCOUNT_CODES.PROVISION_CLAIMS, amount: -risk }] : []),
    ]);
    const entry = this.record('FEE', '-', amount, did, parcelId, 'parcel', entryId);
    this.agents.refreshLock(did);
    return entry;
  }

  /** Pay the agent a labour/handover fee. It lands in their float (spendable credit, as it always has),
   *  and the sister books the cost — a fee that increased a balance out of nowhere is what we just fixed.
   *
   *  `sellerEntityId` is the sister that SOLD the shipment. When it is another company, this shop's own
   *  sister has just paid for work on somebody else's sale, and recovers it at cost (see recoverAtCost). */
  // 2026-12-09 — every posting all in or all out: its entries, its recharge at cost and its row are one write (allOrNothing), and
  // inside an act that moves goods, one write with them.
  payLabour(did: string, amount: number, reference: string, refType: PudoLedgerEntry['refType'], sellerEntityId?: string, work?: ShopWork, sellers?: Array<string | undefined>): PudoLedgerEntry | null {
    return allOrNothing(() => this.payLabourWhole(did, amount, reference, refType, sellerEntityId, work, sellers));
  }

  private payLabourWhole(did: string, amount: number, reference: string, refType: PudoLedgerEntry['refType'], sellerEntityId?: string, work?: ShopWork, sellers?: Array<string | undefined>): PudoLedgerEntry | null {
    // 2026-12-26 — the parcels carriers sold in their own name are theirs to pay, each its share (partner-ledger.service.ts); the rest as before.
    const byCarriers = this.partners?.oweCarriers({ country: this.agents.countryOf(this.agents.get(did)), payeeId: did, payeeKind: 'shop', amount, reference, refType, step: 'labour', ...(work ? { work } : {}) }, sellers ?? [sellerEntityId]);
    if (byCarriers && byCarriers.rest.length !== (sellers ?? [sellerEntityId]).length) {
      const rows = byCarriers.lines.map((line) => this.owedRow('LABOR_PAYOUT', line, did, reference, refType));
      if (!byCarriers.rest.length) return rows[0] ?? null;
      amount = byCarriers.left;
      sellers = byCarriers.rest;
    }
    // A company may pay nothing for a step (its list says so): then nothing is booked and no row is written.
    if (!(amount > 0)) return null;
    const agent = this.agents.get(did);
    if (!this.agents.entityIdOrNone(agent)) {
      /**
       * P4 — A SHOP WITH NO SISTER BEHIND IT.
       *
       * Working on a sale a sister made, it is a supplier that sister BOUGHT a service from: the seller books
       * the cost and owes the shop, exactly as it owes a hub or a fleet. There is no float to credit and no
       * sister of the shop's own to recharge from. What is owed is paid out only where money may leave to a
       * supplier in that country — "owed, not paid" (user, 2026-09-13) — see PayoutService's payee gate.
       *
       * With no seller named, nothing of ours owes it: goods taken in under the carrier's promise are the
       * carrier's to pay for, and inventing a payable here would promise the shopkeeper money nobody owes.
       *
       * 2026-11-20 — …and where that carrier is the partner of a Partnered country, the partner owes it, at its own rates:
       * kept on the partner's record and on the shop's own, named — never on our books (the payments plan, 3a).
       */
      // 2026-11-24 — WHERE A PARTNER CONTRACTS AND PAYS (route plan part 4; the owner: "we owe it weekly"): the partner pays its
      // shop, at its own list, and the company of ours that sold each parcel owes the partner its share — read into the week's
      // statement. Never also a payable of ours to the shop: the shop is the partner's to pay.
      const boughtBy = sellers ? splitBySeller(sellers, amount) : sellerEntityId ? [{ entityId: sellerEntityId, amount }] : undefined;
      const viaPartner = this.owedByPartner(did, amount, reference, refType, work, boughtBy);
      if (viaPartner || !sellerEntityId) return viaPartner;
      const entryId = this.books.post({
        entityId: sellerEntityId,
        kind: 'purchased-service',
        ref: reference,
        lines: [
          { code: ACCOUNT_CODES.EXPENSE_PROVIDER_FEES, amount },
          { code: ACCOUNT_CODES.PAYABLE_PROVIDER, counterparty: did, amount: -amount },
        ],
      }).entryId;
      return this.record('LABOR_PAYOUT', '+', amount, did, reference, refType, entryId);
    }
    const entryId = this.postAgent(did, 'labour', reference, [
      { code: ACCOUNT_CODES.EXPENSE_PROVIDER_FEES, amount },
      { code: ACCOUNT_CODES.DEPOSIT_AGENT, counterparty: did, amount: -amount },
    ]);
    this.recoverAtCost(this.agents.entityIdOf(this.agents.get(did)), sellerEntityId, amount, reference);
    const entry = this.record('LABOR_PAYOUT', '+', amount, did, reference, refType, entryId);
    this.agents.refreshLock(did);
    return entry;
  }

  /**
   * Recharge one sister's outlay to the sister that sold the shipment — AT COST, and no more.
   *
   * The rule, decided rather than derived (user, 2026-08-26): *"we will recover cost only."* The performing
   * sister takes no margin for handling somebody else's sale, and the way that is written down matters —
   * its own expense is REVERSED rather than matched with revenue, so its books show nothing at all for this
   * parcel. It was reimbursed; it did not sell anything.
   *
   * Two entries, one per book, linked by the same `ref` — the rule JournalEntry states. Each sister's book
   * stays internally complete and readable alone, and the pair is explicit rather than an artefact of some
   * clever cross-book entry. The amounts are deliberately NOT equal numbers: they are equal VALUE, each in
   * its own currency, converted at the MID rate. The buffer the buyer paid never enters here — that is the
   * whole point of it not being ours.
   */
  private recoverAtCost(payerEntityId: string, sellerEntityId: string | undefined, amount: number, ref: string): void {
    if (!sellerEntityId || sellerEntityId === payerEntityId || !(amount > 0)) return;
    // The performer: made whole, earning nothing. A receivable from the seller, and its expense undone.
    const performer = this.books.post({
      entityId: payerEntityId,
      kind: 'recharge-at-cost',
      ref,
      lines: [
        { code: ACCOUNT_CODES.INTERCOMPANY, counterparty: sellerEntityId, amount },
        { code: ACCOUNT_CODES.EXPENSE_PROVIDER_FEES, amount: -amount },
      ],
    });
    // The seller: it collected the price for this leg, so it carries the cost of it — in its own money. Its entry names the
    // performer's, so the pair can be undone together, exactly as booked (see undoRecovery).
    const cost = this.fx.convert(amount, this.currencyOf(payerEntityId), this.currencyOf(sellerEntityId));
    this.books.post({
      entityId: sellerEntityId,
      kind: 'recharge-at-cost',
      ref,
      memo: `At cost, the other half of ${performer.entryId}`,
      lines: [
        { code: ACCOUNT_CODES.EXPENSE_PROVIDER_FEES, amount: cost },
        { code: ACCOUNT_CODES.INTERCOMPANY, counterparty: payerEntityId, amount: -cost },
      ],
    });
  }

  /**
   * Record an upheld claim for somebody the network cannot simply credit.
   *
   * A walk-up sender paid cash over a counter and has no account here, so there is nothing to pay INTO.
   * The award becomes a payable that sits on the books, visibly, until an operator settles it in cash —
   * the same shape as any other obligation the network owes and has not yet discharged.
   *
   * It deliberately does NOT invent a balance for that person. A wallet conjured to hold a refund would
   * be an account nobody asked for, holding money nobody can spend here, and it would quietly make the
   * network a place that keeps consumers' funds — which is the one thing the money model refuses to be.
   */
  recordClaimPayable(entityId: string, parcelId: string, amount: number, claimant: string): { fromProvision: number; fromExpense: number } {
    const value = Math.round((Number.isFinite(amount) ? amount : 0) * 100) / 100;
    if (value <= 0) return { fromProvision: 0, fromExpense: 0 };
    const split = this.books.provisionSplit(entityId, value);
    this.books.post({
      entityId,
      kind: 'claim',
      ref: parcelId,
      lines: [
        ...(split.fromProvision > 0 ? [{ code: ACCOUNT_CODES.PROVISION_CLAIMS, amount: split.fromProvision }] : []),
        ...(split.fromExpense > 0 ? [{ code: ACCOUNT_CODES.EXPENSE_CLAIMS, amount: split.fromExpense }] : []),
        // Owed to this specific claimant, so "who is still waiting to be paid" is a balance rather than
        // a search through journal memos.
        { code: ACCOUNT_CODES.PAYABLE_CLAIM, counterparty: claimant, amount: -value },
      ],
    });
    return split;
  }

  /** The money a sister keeps its books in. */
  private currencyOf(entityId: string): string {
    const entity = this.entities.get(entityId);
    return entity.currency ?? currencyForJurisdiction(entity.jurisdiction);
  }

  /** Reverse a shipping charge within the void window. A 0 refund is a no-op (a zero-priced parcel was
   *  never charged) — never trip the positive-amount assertion on a reversal. */
  // 2026-12-09 — every posting all in or all out: its entries, its recharge at cost and its row are one write (allOrNothing), and
  // inside an act that moves goods, one write with them.
  refund(did: string, amount: number, parcelId: string, tax = 0, provision = 0): PudoLedgerEntry | null {
    return allOrNothing(() => this.refundWhole(did, amount, parcelId, tax, provision));
  }

  private refundWhole(did: string, amount: number, parcelId: string, tax = 0, provision = 0): PudoLedgerEntry | null {
    if (amount <= 0) return null;
    // The mirror of chargeShipping, tax included: a voided sale un-owes the tax it collected. Reversing
    // the gross out of revenue alone would leave the sister liable for tax on a sale that no longer exists.
    const collected = Number.isFinite(tax) ? Math.min(Math.max(Math.round(tax * 100) / 100, 0), amount) : 0;
    const net = Math.round((amount - collected) * 100) / 100;
    // …and un-provision what was set aside for it. A shipment that no longer exists carries no risk, so
    // leaving its cover in the pool would inflate the provision with journeys nobody is making.
    const risk = Number.isFinite(provision) ? Math.min(Math.max(Math.round(provision * 100) / 100, 0), Math.max(0, net)) : 0;
    const entryId = this.postAgent(did, 'refund', parcelId, [
      ...(net - risk > 0 ? [{ code: ACCOUNT_CODES.REVENUE, amount: Math.round((net - risk) * 100) / 100 }] : []),
      ...(risk > 0 ? [{ code: ACCOUNT_CODES.PROVISION_CLAIMS, amount: risk }] : []),
      ...(collected > 0 ? [{ code: ACCOUNT_CODES.PAYABLE_TAX, amount: collected }] : []),
      { code: ACCOUNT_CODES.DEPOSIT_AGENT, counterparty: did, amount: -amount },
    ]);
    const entry = this.record('REFUND', '+', amount, did, parcelId, 'parcel', entryId);
    this.agents.refreshLock(did);
    return entry;
  }

  /**
   * Reverse a labour fee when a paid intake is undone (a void, or a parcel called off at the shop) — the exact mirror of
   * payLabour, on every path it took, so each book nets to zero:
   *  - a shop with a company of ours: its float and that company's cost; and where ANOTHER company sold the shipment, the
   *    recharge at cost between the two, both entries exactly as booked (undoRecovery);
   *  - a shop with no company of ours behind it (P4): the seller booked the cost and owed the shop — it owes it no more.
   *    Before, this path posted to the shop's company, which does not exist: voiding a store's parcel there threw.
   * `sellerEntityId` is the one payLabour was given: the company that sold the shipment.
   */
  // 2026-12-09 — every posting all in or all out: its entries, its recharge at cost and its row are one write (allOrNothing), and
  // inside an act that moves goods, one write with them.
  clawbackLabour(did: string, amount: number, parcelId: string, sellerEntityId?: string, work?: ShopWork): PudoLedgerEntry | null {
    return allOrNothing(() => this.clawbackLabourWhole(did, amount, parcelId, sellerEntityId, work));
  }

  private clawbackLabourWhole(did: string, amount: number, parcelId: string, sellerEntityId?: string, work?: ShopWork): PudoLedgerEntry | null {
    if (!(amount > 0)) return null;
    const agent = this.agents.get(did);
    const carriers = this.partners?.isCarrier(sellerEntityId) ?? false;
    if (carriers || !this.agents.entityIdOrNone(agent)) {
      // Nothing of ours was owed where nobody of ours sold it (the carrier's promise): nothing of ours to take back.
      // 2026-11-20 — …save what a Partnered country's partner owed the shop for it: taken back from its record (3a). 2026-12-26 — asked
      // first whoever sold it: a carrier's own parcel, and one of ours whose step the partner paid, were booked back where nothing was owed.
      const line = this.partners?.takeBack({ payeeId: did, amount, reference: parcelId, step: 'labour', ...(work ? { work } : {}) });
      if (line) return this.owedRow('LABOR_PAYOUT', line, did, parcelId, 'parcel');
      if (!sellerEntityId || carriers) return null;
      const entryId = this.books.post({
        entityId: sellerEntityId,
        kind: 'purchased-service-reversal',
        ref: parcelId,
        lines: [
          { code: ACCOUNT_CODES.EXPENSE_PROVIDER_FEES, amount: -amount },
          { code: ACCOUNT_CODES.PAYABLE_PROVIDER, counterparty: did, amount },
        ],
      }).entryId;
      return this.record('LABOR_PAYOUT', '-', amount, did, parcelId, 'parcel', entryId);
    }
    const entryId = this.postAgent(did, 'labour-clawback', parcelId, [
      { code: ACCOUNT_CODES.DEPOSIT_AGENT, counterparty: did, amount },
      { code: ACCOUNT_CODES.EXPENSE_PROVIDER_FEES, amount: -amount },
    ]);
    this.undoRecovery(this.agents.entityIdOf(agent), sellerEntityId, parcelId, amount);
    const entry = this.record('LABOR_PAYOUT', '-', amount, did, parcelId, 'parcel', entryId);
    this.agents.refreshLock(did);
    return entry;
  }

  /**
   * Undo a recharge at cost — the newest pair for this reference and this amount not undone yet — as it was BOOKED: each
   * entry line for line, so the seller's side comes back at the rate it was converted at then, never today's, and neither
   * book keeps anything of it. Nothing to undo inside one company, or where no pair was booked.
   */
  private undoRecovery(payerEntityId: string, sellerEntityId: string | undefined, ref: string, amount: number): void {
    if (!sellerEntityId || sellerEntityId === payerEntityId) return;
    const undone = new Set(this.books.journal({ ref }).filter((e) => e.kind === 'recharge-undone').map((e) => e.memo));
    const performer = this.books
      .journal({ entityId: payerEntityId, ref })
      .find((e) => e.kind === 'recharge-at-cost' && !undone.has(`Undoes ${e.entryId}`) && this.intercompanyWith(e, sellerEntityId) === Math.round(amount * 100));
    if (!performer) return;
    const seller = this.books.journal({ entityId: sellerEntityId, ref }).find((e) => e.kind === 'recharge-at-cost' && e.memo === `At cost, the other half of ${performer.entryId}`);
    for (const e of seller ? [performer, seller] : [performer]) {
      this.books.post({
        entityId: e.entityId,
        currency: e.currency,
        kind: 'recharge-undone',
        ref,
        memo: `Undoes ${e.entryId}`,
        lines: e.lines.map((l) => {
          const account = this.books.accountById(l.accountId)!;
          return { code: account.code, counterparty: account.counterparty, amount: -l.amount / 100 };
        }),
      });
    }
  }

  /** What an entry moved on the intercompany account with one other company, in minor units (0 where it did not). */
  private intercompanyWith(entry: JournalEntry, otherEntityId: string): number {
    return entry.lines.reduce((sum, l) => {
      const account = this.books.accountById(l.accountId);
      return account?.code === ACCOUNT_CODES.INTERCOMPANY && account.counterparty === otherEntityId ? sum + l.amount : sum;
    }, 0);
  }

  // The admin overdraft was removed with the trade-credit line. It had become inert: what gates trading
  // is the CREDIT LIMIT, not the balance, and lending a shop money against the same limit moved nobody.
  // Every approved shop now has the same standing line of TRADE_CREDIT_PARCELS — one rule, no override,
  // and no staff member put under pressure to grant one.

  /**
   * Driver settlement — accrues what the sister owes the party it CONTRACTS with (a fleet, or an
   * independent courier). Never a payroll entry: see the settling-entity rule.
   *
   * IT RESOLVES THE PAYEE ITSELF, and that is the point. This used to take an optional `entityId` and post
   * to the books only when one was passed — and **not one of the three call sites passed it.** Every
   * driver payout the network has ever made wrote a register row and no double entry, so the money owed
   * to the people doing the driving was invisible in the books: absent from the trial balance, and missing
   * from `coverage().owed`, which is the one figure that says whether the sister could pay everybody
   * today. Making it a parameter made it forgettable. Resolving it here means no call site can forget.
   *
   * The REGISTER row stays keyed to the driver even when the money goes to their fleet — see
   * `DriverService.payeeOf` for why those are deliberately two different keys.
   */
  /** Scanning a bag aboard is paid at the figure of the company that settles this driver — the one their offer showed. */
  /** 2026-11-11 — the company that pays this driver (their fleet's, or their own as a courier): whose run pay applies. */
  payeeEntityOf(driverDid: string): string | undefined {
    return this.drivers.payeeOrNone(driverDid).entityId;
  }

  payBagLoad(driverDid: string, bagCode?: string, sellers?: Array<string | undefined>): PudoLedgerEntry | null {
    return this.driverPayout(driverDid, this.drivers.payTermsOf(driverDid).bagLoadPay, { work: 'bag_load', ...(bagCode ? { reference: bagCode } : {}), ...(sellers ? { sellers } : {}) });
  }

  // 2026-12-09 — every posting all in or all out: its entries, its recharge at cost and its row are one write (allOrNothing), and
  // inside an act that moves goods, one write with them.
  driverPayout(driverId: string, amount: number, opts: { ours?: boolean; work?: Extract<PartnerWork, 'bag_load' | 'road'>; reference?: string; sellers?: Array<string | undefined> } = {}): PudoLedgerEntry | null {
    return allOrNothing(() => this.driverPayoutWhole(driverId, amount, opts));
  }

  private driverPayoutWhole(driverId: string, amount: number, opts: { ours?: boolean; work?: Extract<PartnerWork, 'bag_load' | 'road'>; reference?: string; sellers?: Array<string | undefined> } = {}): PudoLedgerEntry | null {
    const { entityId, payeeDid } = this.drivers.payeeOrNone(driverId);
    // A fleet standing where no sister does is not paid by us: the job settles between the two parties, off the
    // platform, and nothing is accrued. Returning null rather than refusing, because this runs at DELIVERY — a
    // custody event must not fail because a money question has no answer (the P2 lesson, again).
    // 2026-11-20 — where a partner contracts and pays (Partnered), it owes the road: on its record, named (3a). Never a load
    // a company of ours was paid for, nor staff's own settlement (`ours`): the partner never held that money, so it cannot owe it.
    // 2026-12-26 — the bag's parcels carriers sold in their own name are theirs to pay, each its share: whoever pays this driver otherwise.
    const soldBy = opts.sellers;
    const byCarriers = !opts.ours && soldBy?.length ? this.partners?.oweCarriers({ country: this.drivers.countryOfWork(driverId), payeeId: payeeDid, payeeKind: payeeDid === driverId ? 'driver' : 'fleet', amount, reference: opts.reference ?? driverId, refType: opts.reference ? 'bag' : 'driver', step: 'haul', ...(opts.work ? { work: opts.work } : {}) }, soldBy) : undefined;
    if (byCarriers && soldBy && byCarriers.rest.length !== soldBy.length) {
      const rows = byCarriers.lines.map((line) => this.owedRow('DRIVER_PAYOUT', line, undefined, driverId, 'driver'));
      if (!byCarriers.rest.length) return rows[0] ?? null;
      amount = byCarriers.left;
      opts = { ...opts, sellers: byCarriers.rest };
    }
    if (!entityId && amount > 0 && !opts.ours) {
      // 2026-11-20 — the bag it was for, where it is said (3b): what the record shows, and what a road owed twice is read by.
      // 2026-11-24 — the bag's parcels a company of ours sold: that company owes the partner its share of the road (part 4).
      const boughtBy = opts.sellers ? splitBySeller(opts.sellers, amount) : undefined;
      const line = this.partners?.owe({ country: this.drivers.countryOfWork(driverId), payeeId: payeeDid, payeeKind: payeeDid === driverId ? 'driver' : 'fleet', amount, reference: opts.reference ?? driverId, refType: opts.reference ? 'bag' : 'driver', step: 'haul', ...(opts.work ? { work: opts.work } : {}), ...(boughtBy?.length ? { boughtBy } : {}) });
      return line ? this.owedRow('DRIVER_PAYOUT', line, undefined, driverId, 'driver') : null;
    }
    if (!entityId || !(amount > 0)) return null;
    const entryId = this.books.post({
      entityId,
      kind: 'driver-payout',
      ref: driverId,
      lines: [
        { code: ACCOUNT_CODES.EXPENSE_PROVIDER_FEES, amount },
        // Owed to whoever we contract with. A fleet driver's earning is their FLEET's receivable.
        { code: ACCOUNT_CODES.PAYABLE_PROVIDER, counterparty: payeeDid, amount: -amount },
      ],
    }).entryId;
    return this.record('DRIVER_PAYOUT', '-', amount, undefined, driverId, 'driver', entryId);
  }

  /**
   * FP8 — what the carrier bears of an upheld claim, taken back from what the sister owes them for the haul.
   *
   * The mirror of driverPayout, line for line: the provider expense comes down, the payable to whoever we
   * contract with comes down with it. Never more than was paid for the load — a carrier's liability beyond
   * the carriage price is a matter for their insurance and the courts, not for a ledger line. Null where no
   * sister pays this driver, for the same reason the payout was null: nothing was accrued to take back.
   */
  // 2026-12-09 — every posting all in or all out: its entries, its recharge at cost and its row are one write (allOrNothing), and
  // inside an act that moves goods, one write with them.
  driverClawback(driverId: string, amount: number, freightId: string, paidTo?: { payeeDid: string; entityId: string }): PudoLedgerEntry | null {
    return allOrNothing(() => this.driverClawbackWhole(driverId, amount, freightId, paidTo));
  }

  private driverClawbackWhole(driverId: string, amount: number, freightId: string, paidTo?: { payeeDid: string; entityId: string }): PudoLedgerEntry | null {
    if (amount <= 0) return null;
    // From the party that was PAID for the haul (kept on the load at delivery), on the books it was paid from. Read
    // from the driver only for a load delivered before that was kept — the driver has moved nowhere since then.
    const { entityId, payeeDid } = paidTo ?? this.drivers.payeeOrNone(driverId);
    if (!entityId) return null;
    const entryId = this.books.post({
      entityId,
      kind: 'driver-clawback',
      ref: freightId,
      lines: [
        { code: ACCOUNT_CODES.EXPENSE_PROVIDER_FEES, amount: -amount },
        { code: ACCOUNT_CODES.PAYABLE_PROVIDER, counterparty: payeeDid, amount },
      ],
    }).entryId;
    return this.record('DRIVER_CLAWBACK', '+', amount, undefined, driverId, 'driver', entryId);
  }

  /** MDP sort labour — the hub is a provider like any other, so the sister accrues what it owes. A hub in
   *  another country recharges its sister's outlay to the seller exactly as a shop does. */
  sortLabour(mdpId: string, amount: number, reference: string, entityId?: string, sellerEntityId?: string, hubCountry?: string): PudoLedgerEntry {
    return this.hubLabour('sort-labour', mdpId, amount, reference, entityId, sellerEntityId, hubCountry);
  }

  /** A hub's receiving work (D12): its own fee for the units it counted at its door, accrued as its sort labour is. */
  receivingLabour(mdpId: string, amount: number, arrivalId: string, entityId?: string, sellerEntityId?: string, hubCountry?: string): PudoLedgerEntry {
    return this.hubLabour('receiving-labour', mdpId, amount, arrivalId, entityId, sellerEntityId, hubCountry);
  }

  /** 2026-11-12 — a hub's pay for a whole bag it received on its seal and passed on unopened (D5): its own fee, a bag. */
  passOnLabour(mdpId: string, amount: number, code: string, entityId?: string, hubCountry?: string, sellers?: Array<string | undefined>): PudoLedgerEntry {
    return this.hubLabour('pass-on-labour', mdpId, amount, code, entityId, undefined, hubCountry, sellers);
  }

  // 2026-12-09 — every posting all in or all out: its entries, its recharge at cost and its row are one write (allOrNothing), and
  // inside an act that moves goods, one write with them.
  private hubLabour(kind: 'sort-labour' | 'receiving-labour' | 'pass-on-labour', mdpId: string, amount: number, reference: string, entityId?: string, sellerEntityId?: string, hubCountry?: string, sellers?: Array<string | undefined>): PudoLedgerEntry {
    return allOrNothing(() => this.hubLabourWhole(kind, mdpId, amount, reference, entityId, sellerEntityId, hubCountry, sellers));
  }

  private hubLabourWhole(kind: 'sort-labour' | 'receiving-labour' | 'pass-on-labour', mdpId: string, amount: number, reference: string, entityId?: string, sellerEntityId?: string, hubCountry?: string, sellers?: Array<string | undefined>): PudoLedgerEntry {
    // 2026-12-26 — the parcels carriers sold in their own name are theirs to pay, each its share of the hub's fee; the rest as before.
    const sold = sellers ?? [sellerEntityId];
    const stepOf = kind === 'sort-labour' ? 'sort' : kind === 'receiving-labour' ? 'receiving' : 'pass_on';
    const byCarriers = this.partners?.oweCarriers({ country: hubCountry, payeeId: mdpId, payeeKind: 'hub', amount, reference: reference || mdpId, refType: 'mdp', step: stepOf, work: stepOf }, sold);
    if (byCarriers && byCarriers.rest.length !== sold.length) {
      const rows = byCarriers.lines.map((line) => this.owedRow('LABOR_PAYOUT', line, undefined, reference || mdpId, 'mdp'));
      if (!byCarriers.rest.length && rows[0]) return rows[0];
      amount = byCarriers.left;
      sellers = byCarriers.rest;
    }
    // 2026-11-20 — no company of ours: where a partner contracts and pays (Partnered), it owes the hub (3a). 2026-11-24 — and on
    // parcels a company of ours sold, that company owes the partner its share (route plan part 4): a sort on them booked nothing.
    if (!entityId) {
      const step = stepOf;
      const boughtBy = sellers ? splitBySeller(sellers, amount) : sellerEntityId ? [{ entityId: sellerEntityId, amount }] : undefined;
      const line = this.partners?.owe({ country: hubCountry, payeeId: mdpId, payeeKind: 'hub', amount, reference: reference || mdpId, refType: 'mdp', step, work: step, ...(boughtBy?.length ? { boughtBy } : {}) });
      if (line) return this.owedRow('LABOR_PAYOUT', line, undefined, reference || mdpId, 'mdp');
    }
    const entryId = entityId
      ? this.books.post({
          entityId,
          kind,
          ref: reference || mdpId,
          lines: [
            { code: ACCOUNT_CODES.EXPENSE_PROVIDER_FEES, amount },
            { code: ACCOUNT_CODES.PAYABLE_PROVIDER, counterparty: mdpId, amount: -amount },
          ],
        }).entryId
      : undefined;
    if (entityId) this.recoverAtCost(entityId, sellerEntityId, amount, reference || mdpId);
    // 2026-12-15 — A BAG PASSED ON UNOPENED IS IN ITS PARCELS' PRICE (E4): the companies that sold them collected their share of the
    // hub's fee, so each carries it at cost, as a sort is recharged to its parcel's seller — split by the bag's parcels, as the partner's
    // line is. The hub's own company bears none of a share it did not collect.
    if (entityId && !sellerEntityId && sellers?.length) for (const share of splitBySeller(sellers, amount) ?? []) this.recoverAtCost(entityId, share.entityId, share.amount, reference || mdpId);
    return this.record('LABOR_PAYOUT', '-', amount, undefined, reference || mdpId, 'mdp', entryId);
  }

  /**
   * Book an inbound shipment's split/contribution settlement: the buyer's capped contribution + the
   * vendor's share. GLOS holds no fiat — these are reconciliation records (who paid what), not wallet ops.
   */
  settleShipment(parcelId: string, vendorId: string, buyerContribution: number, vendorShare: number): void {
    if (buyerContribution > 0) this.record('SETTLEMENT', '+', buyerContribution, undefined, parcelId, 'parcel');
    if (vendorShare > 0) this.record('SETTLEMENT', '+', vendorShare, undefined, vendorId, 'vendor');
  }

  entries(filter: { did?: string; type?: LedgerType } = {}): PudoLedgerEntry[] {
    return [...this.ledger.values()].filter((e) => (!filter.did || e.did === filter.did) && (!filter.type || e.type === filter.type)).reverse();
  }

  /** 2027-01-02 — what one payment in cost them: the fee that stands beside it in their own register, 0 where there was none. */
  topUpFeeOf(did: string, entryId: string | undefined): number {
    return entryId ? (this.entries({ did, type: 'TOP_UP_FEE' }).find((e) => e.entryId === entryId)?.amount ?? 0) : 0;
  }

  // --- earnings register (R4): the shop's OWN ledger, server-side searched / filtered / sorted / paginated ---

  agentLedgerPage(did: string, q: AgentLedgerQuery): Page<AgentLedgerRow> {
    const filtered = filterAgentLedger(this.entries({ did }), q);
    const { items, total } = paginate(filtered, q.limit, q.offset);
    return { items: items.map(agentLedgerRowOf), total };
  }

  /** Running totals (in / out / net / count) for the CURRENT filtered view — the always-current balance
   *  stays on the wallet, not here (parity with the vendor bookkeeping register). */
  agentLedgerSummary(did: string, q: AgentLedgerQuery): AgentLedgerSummary {
    return agentLedgerSummaryOf(filterAgentLedger(this.entries({ did }), q), this.agentCurrency(did));
  }

  /**
   * The money a shop keeps: its company's — and, where no company of ours holds it, its own country's, as its float and its
   * prices are said (AgentService.amountsOf). It was the network's there: a Dutch shop's register read shillings under a
   * balance in euros (the owner, 2026-11-04: "The wallet balance is 0,00 in KES, but I am in the euro zone").
   */
  private agentCurrency(did: string): string {
    try {
      return this.agents.amountsOf(did).currency ?? NETWORK_CURRENCY;
    } catch {
      // Not a shop on record: its register is empty, and the network's money is as good a name as any for nothing.
      return NETWORK_CURRENCY;
    }
  }

  agentLedgerCsv(did: string, q: AgentLedgerQuery): string {
    return agentLedgerToCsv(filterAgentLedger(this.entries({ did }), q));
  }

  /**
   * The pre-paid liability the network is carrying in shop floats — PER COUNTRY, each in its own money.
   *
   * It used to be one number: every shop's balance added together, a shilling balance and a birr balance
   * summed into a figure denominated in nothing. You may compare across sisters, you may never total across
   * them. 2026-12-23 — and never one country's told as the network's (the owner, whose Overview said KES
   * under the Netherlands: "that should not be general but always specific per country"): two countries that
   * share a money are two lines, and there is no "home" figure any more. `within`: only these shops.
   *
   * The sister a shop belongs to decides its money, and that is where the currency comes from.
   */
  floats(within: (shopDid: string) => boolean = () => true): Array<{ country: string; currency: string; amount: number }> {
    const byCountry = new Map<string, { country: string; currency: string; amount: number }>();
    for (const agent of this.agents.list()) {
      if (!within(agent.did)) continue;
      // A shop we hold no float for adds nothing to the float we hold. Skipped, not counted as zero — and
      // skipped BEFORE its sister is asked for, because asking throws where none exists, and one shop in a
      // matching-only country would otherwise take the whole money screen down (the P2 defect, again).
      const entityId = this.agents.entityIdOrNone(agent);
      if (!entityId) continue;
      const currency = this.entities.get(entityId).currency ?? NETWORK_CURRENCY;
      const country = this.agents.countryOf(agent);
      const line = byCountry.get(`${country} ${currency}`) ?? { country, currency, amount: 0 };
      line.amount += this.agents.balance(agent.did) ?? 0;
      byCountry.set(`${country} ${currency}`, line);
    }
    return [...byCountry.values()]
      .map((f) => ({ ...f, amount: Math.round(f.amount * 100) / 100 }))
      .sort((a, b) => a.country.localeCompare(b.country) || a.currency.localeCompare(b.currency));
  }

  /**
   * 2026-12-23 — THE COUNTRY A LINE OF THE REGISTER IS IN: the company's whose books it was posted to (or a partner's that owes it), else
   * its shop's. Undefined where none can be told: such a line is read only by somebody who works in every country.
   */
  countryOfLine(e: PudoLedgerEntry): string | undefined {
    const entityId = (e.entryId ? this.books.entry(e.entryId)?.entityId : undefined) ?? e.owedBy?.entityId;
    const company = entityId ? this.entities.find(entityId)?.jurisdiction : undefined;
    if (company) return company;
    const shop = e.did ? this.agents.find(e.did) : undefined;
    return shop ? this.agents.countryOf(shop) : undefined;
  }

  /**
   * A line of the register, in THE MONEY OF THE BOOKS IT WAS POSTED TO. Every line was stamped with the network's
   * currency, which was right for a Kenyan shop and would have read “KES” beside a birr amount for a shop of
   * another company — on the screen and in every export. A line with no entry behind it (a reconciliation record,
   * kept outside the books) is what it always was.
   */
  private record(type: LedgerType, sign: '+' | '-', amount: number, did: string | undefined, reference: string, refType: PudoLedgerEntry['refType'], entryId?: string, extra?: { currency?: string; owedBy?: PudoLedgerEntry['owedBy'] }): PudoLedgerEntry {
    const currency = extra?.currency ?? (entryId ? this.books.entry(entryId)?.currency : undefined) ?? NETWORK_CURRENCY;
    const entry: PudoLedgerEntry = { id: `led_${randomBytes(8).toString('hex')}`, type, sign, amount: Math.round(amount * 100) / 100, currency, did, reference, refType, entryId, ...(extra?.owedBy ? { owedBy: extra.owedBy } : {}), at: new Date().toISOString() };
    this.ledger.set(entry.id, entry);
    return entry;
  }
}
