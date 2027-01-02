import { Inject, Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { refused } from '../../modules/pudo/notice-words/refuse';
import { said } from '../../modules/pudo/notice-words/say';
import { PersistentMap } from '../store/persistent-map';
import { FUNDING_BACK_OF, FUNDING_OPEN, FUNDING_RAIL, Funding, FundingBackTo, FundingPayer, FundingPayerKind, FundingPurpose, FundingRail, FundingStatus, HeldPayment, RailCheckAnswer, RailPayment, UnmatchedPayment, UnmatchedWhy, isPayment } from './funding.types';
import { codeSaid } from '../../modules/pudo/notice-words/codes';
import { at } from '../../modules/pudo/notice-words/say';

/**
 * The reference a payer quotes, and the reason it looks the way it does.
 *
 * Read off one phone screen and typed into another, often by somebody standing at a counter with a
 * customer waiting. So: no `0`/`O`, no `1`/`I`/`L`, uppercase, and short enough to hold in your head for
 * the three seconds between reading and typing. The prefix survives a screenshot with the number cut off,
 * which is how these actually reach us over WhatsApp.
 */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** A reference as the payer may have typed it: letters and digits only, upper case. See `byReference`. */
export function normaliseReference(reference: string): string {
  return reference.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

/** 2027-01-01 — in how many signs two references differ, a sign left out or too many counted as one: what a slip of the thumb does. */
export function referencesApart(a: string | undefined, b: string | undefined): number {
  const [x, y] = [normaliseReference(a ?? ''), normaliseReference(b ?? '')];
  let row = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= y.length; j += 1) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    row = next;
  }
  return row[y.length];
}

function payerReference(): string {
  const bytes = randomBytes(8);
  let out = '';
  for (let i = 0; i < 8; i += 1) out += ALPHABET[bytes[i] % ALPHABET.length];
  return `SBG-${out.slice(0, 4)}-${out.slice(4)}`;
}

/**
 * Money coming in, and the single door it comes through.
 *
 * See `funding.types.ts` for the three rules. This is where they are enforced, and the shape is the mirror
 * of `PayoutService` on purpose — a reader who knows how money leaves should recognise how it arrives.
 *
 * WHAT THIS SERVICE DOES NOT DO IS CREDIT ANYBODY. It owns the lifecycle and the idempotency; the posting
 * belongs to whoever knows which account a payer's money lives in, and that knowledge stays beside the
 * payer (`FundingPayer`, registered at boot). Foundation does not reach into modules, and a shop's float
 * and a store's prepaid balance are two different liabilities that must never be credited by one branch.
 */
@Injectable()
export class FundingService {
  private readonly fundings = new PersistentMap<string, Funding>('funding');
  private readonly unmatched = new PersistentMap<string, UnmatchedPayment>('funding-unmatched');
  /** Paybill payments held until M-Pesa, or a person reading its statement, says they are real (2026-11-01). */
  private readonly held = new PersistentMap<string, HeldPayment>('funding-held');
  private readonly payers = new Map<FundingPayerKind, FundingPayer>();

  constructor(@Inject(FUNDING_RAIL) private readonly rail: FundingRail) {}

  /** 2026-11-24 — whether paying in this money needs the payer's phone number: the rail the hub chooses for it says. */
  needsPhone(currency: string): boolean {
    return this.rail.needsPhone?.(currency) ?? true;
  }

  /**
   * 2026-12-14 — whether THIS payer's top-up asks for a phone: the rail its own money goes through says. A shop
   * or store paying in euros is sent to a payment page and never asked a number it would type for nothing.
   * NULL where we hold no money for it (its top-up is refused anyway): the sheet then keeps asking, as before.
   */
  payerNeedsPhone(kind: FundingPayerKind, did: string, purpose: FundingPurpose = 'float'): boolean | null {
    try {
      return this.needsPhone(this.payerFor(kind).resolve(did, purpose).currency);
    } catch {
      return null;
    }
  }

  /** 2026-11-26 — the provider a payment in this money goes through: never said to a user, read where it decides what follows. */
  providerFor(currency: string): string {
    return this.rail.providerFor?.(currency) ?? this.rail.provider;
  }

  /** Say how a kind of payer is resolved and credited. One registration at boot — see FundingPayer. */
  register(kind: FundingPayerKind, payer: FundingPayer): void {
    this.payers.set(kind, payer);
  }

  /**
   * Ask to be paid. **Nothing moves here** — this hands back a reference and the words to pay against it.
   *
   * Any earlier open intent of the same payer for the same purpose is expired as superseded. A shop that
   * taps Top up twice has not asked for two payments, and two live references is how the second one gets
   * paid against the first one's number and lands in the unmatched pile.
   */
  async open(
    input: { payerKind: FundingPayerKind; payerDid: string; purpose?: FundingPurpose; amount: number; payerPhone?: string; back?: FundingBackTo; backUrl?: string; about?: string },
    now: number = Date.now(),
  ): Promise<Funding> {
    const amount = Math.round((Number.isFinite(input.amount) ? input.amount : 0) * 100) / 100;
    if (amount <= 0) throw refused('AMOUNT_INVALID', said('refuse.funding.amountAboveZero'));
    const purpose: FundingPurpose = input.purpose ?? 'float';
    const payer = this.payerFor(input.payerKind);
    // Refuses where we hold no money in their country, BEFORE a reference exists: an intent that could
    // never be posted is a promise to a shopkeeper that nobody can keep.
    const { entityId, currency, label } = payer.resolve(input.payerDid, purpose);

    for (const open of this.list({ payerDid: input.payerDid, purpose }).filter((f) => FUNDING_OPEN.includes(f.status))) {
      this.expire(open.fundingId, 'superseded by a newer request', now);
    }

    const fundingId = `fnd_${randomBytes(8).toString('hex')}`;
    const railed = await this.rail.open({ fundingId, payerDid: input.payerDid, purpose, amount, currency, payerPhone: input.payerPhone, back: input.back ?? FUNDING_BACK_OF[input.payerKind], ...(input.backUrl ? { backUrl: input.backUrl } : {}), ...(input.about ? { about: input.about } : {}) });
    const funding: Funding = {
      fundingId,
      entityId,
      payerKind: input.payerKind,
      payerDid: input.payerDid,
      payerName: label,
      purpose,
      amount,
      currency,
      status: 'awaiting',
      reference: railed.reference || payerReference(),
      provider: railed.provider ?? this.rail.provider,
      instructions: railed.instructions,
      ...(railed.link ? { link: railed.link } : {}),
      ...(railed.pushed ? { pushed: true } : {}),
      ...(railed.railRef ? { railRef: railed.railRef } : {}),
      openedAt: new Date(now).toISOString(),
    };
    return this.save(funding);
  }

  /**
   * THE RAIL SAYS MONEY ARRIVED. This is the only place money is created.
   *
   * Refused for exactly one reason: we have already recorded this provider reference. Not for an expired
   * intent, not for one that was marked failed, not for an amount that differs from what was asked —
   * none of those are facts about whether the money came, and our bookkeeping state does not get a vote
   * on that. The rail is the authority; we are the record.
   */
  /**
   * A PAYMENT THE RAIL REPORTS, credited or held (2026-11-01). One whose notice proves only where it came from (a paybill's)
   * is HELD where the rail can ask the provider about it — the question goes at once, and `asked` settles when M-Pesa has
   * taken it (its answer arrives later, at `answer`). Every other payment goes straight to `confirm`, as before.
   */
  receive(payment: RailPayment, now: number = Date.now()): { funding?: Funding; unmatched?: UnmatchedPayment; held?: HeldPayment; duplicate: boolean; asked?: Promise<HeldPayment> } {
    // 2026-11-24 — asked of the rail that carried it, where one router serves several.
    const rail = this.rail.forProvider?.(payment.provider) ?? this.rail;
    if (!payment.uncorroborated || !rail.canAsk?.() || !rail.askAbout) return this.confirm(payment, now);
    const seen = this.byProviderRef(payment.provider, payment.providerRef);
    if (seen) return { ...seen, duplicate: true };
    const match = this.byReference(payment.reference);
    const record: HeldPayment = {
      id: `hld_${randomBytes(6).toString('hex')}`,
      payment: { ...payment },
      at: new Date(now).toISOString(),
      ...(match ? { fundingId: match.fundingId } : {}),
    };
    this.held.set(record.id, record);
    if (match && match.status === 'awaiting') {
      match.checking = { amount: payment.amount, currency: payment.currency, providerRef: payment.providerRef, since: record.at };
      this.save(match);
    }
    const asked = rail
      .askAbout(payment)
      .then(({ askedRef }) => this.updateHeld(record.id, { askedRef, askedAt: new Date().toISOString() }))
      .catch((err: Error) => this.updateHeld(record.id, { askFailed: err.message || 'M-Pesa could not be asked' }));
    return { held: record, duplicate: false, asked };
  }

  /**
   * M-PESA ANSWERED A QUESTION WE ASKED (2026-11-01). It agrees — completed, the same receipt, the same amount — and the
   * payment is credited, by "M-Pesa". Anything else leaves it held for a person, with M-Pesa's words beside it. An answer
   * to no open question of ours is ignored: it credits nothing.
   */
  answer(answer: RailCheckAnswer, now: number = Date.now()): HeldPayment | null {
    const record = [...this.held.values()].find((h) => !h.outcome && h.askedRef === answer.askedRef);
    if (!record) return null;
    const p = record.payment;
    const agrees =
      answer.paid &&
      answer.providerRef === p.providerRef &&
      answer.amount !== undefined &&
      Math.round(answer.amount * 100) === Math.round(p.amount * 100);
    if (agrees) return this.releaseHeld(record.id, 'M-Pesa', now);
    const words = answer.paid && answer.providerRef !== p.providerRef
      ? `M-Pesa answered about ${answer.providerRef ?? 'another payment'}, not ${p.providerRef}`
      : answer.paid
        ? `M-Pesa says ${answer.amount ?? 'no amount'} was paid, not ${p.amount}`
        : answer.words;
    return this.updateHeld(record.id, { answer: { at: new Date(now).toISOString(), paid: answer.paid, words } });
  }

  /** 2026-11-01 — the money of a payment with no name on it, or of a held one: whose countries' staff chase it. */
  unnamedCurrency(id: string): string | null {
    return this.unmatched.get(id)?.currency ?? this.held.get(id)?.payment.currency ?? null;
  }

  /** Held payments a person may decide on, newest first — and, asked for, the decided ones too. */
  heldPayments(includeDecided = false): HeldPayment[] {
    return [...this.held.values()].filter((h) => includeDecided || !h.outcome).sort((a, b) => b.at.localeCompare(a.at));
  }

  /**
   * CREDITED: on M-Pesa's statement, says the person reading it — or M-Pesa's own answer agreed. It then goes where any
   * payment goes: to the request its reference names, or, naming none, to the pile of payments with no name on them.
   */
  releaseHeld(heldId: string, by: string, now: number = Date.now()): HeldPayment {
    const record = this.requireOpenHeld(heldId);
    // Decided FIRST, so the payment is no longer "seen" as held when it is confirmed below.
    record.outcome = 'credited';
    record.decidedAt = new Date(now).toISOString();
    record.decidedBy = by;
    this.held.set(record.id, record);
    const { uncorroborated: _drop, ...payment } = record.payment;
    const result = this.confirm(payment, now);
    record.creditedTo = { ...(result.funding ? { fundingId: result.funding.fundingId } : {}), ...(result.unmatched ? { unmatchedId: result.unmatched.id } : {}) };
    this.held.set(record.id, record);
    return record;
  }

  /** REFUSED: not on M-Pesa's statement. Nothing was credited, so nothing is unwound; a retry of its notice stays refused. */
  refuseHeld(heldId: string, reason: string, by: string, now: number = Date.now()): HeldPayment {
    const record = this.requireOpenHeld(heldId);
    const why = reason.trim();
    if (why.length < 3) throw refused('FIELD_REQUIRED', said('refuse.funding.sayWhyRefused'));
    record.outcome = 'refused';
    record.decidedAt = new Date(now).toISOString();
    record.decidedBy = by;
    record.refusalReason = why;
    this.held.set(record.id, record);
    const funding = record.fundingId ? this.fundings.get(record.fundingId) : undefined;
    if (funding?.checking?.providerRef === record.payment.providerRef) {
      funding.checking = undefined;
      this.save(funding);
    }
    return record;
  }

  private requireOpenHeld(heldId: string): HeldPayment {
    const record = this.held.get(heldId);
    if (!record) throw refused('NOT_FOUND', said('refuse.funding.noHeldPayment', { id: heldId }));
    if (record.outcome) throw refused('INVALID_STATE', said('refuse.funding.alreadyDecided', { outcome: codeSaid('fundingOutcome', record.outcome), at: record.decidedAt ? at(record.decidedAt, record.decidedAt) : record.decidedAt }));
    return record;
  }

  private updateHeld(heldId: string, patch: Partial<HeldPayment>): HeldPayment {
    const record = this.held.get(heldId)!;
    Object.assign(record, patch);
    this.held.set(record.id, record);
    return record;
  }

  confirm(payment: RailPayment, now: number = Date.now()): { funding?: Funding; unmatched?: UnmatchedPayment; held?: HeldPayment; duplicate: boolean } {
    const amount = Math.round((Number.isFinite(payment.amount) ? payment.amount : 0) * 100) / 100;
    // A provider that names no fee charged none that we know of: nought, never "not a number" (2026-12-27: Mollie and M-Pesa name none,
    // and whoever books it as a line of its own was handed one).
    const fee = typeof payment.fee === 'number' && Number.isFinite(payment.fee) ? Math.max(0, Math.round(payment.fee * 100) / 100) : 0;

    // Idempotency, first and before anything else can have an effect. A provider that retries its
    // callback until it gets a 200 — which is how every one of them behaves — must not credit twice.
    const seen = this.byProviderRef(payment.provider, payment.providerRef);
    if (seen) return { ...seen, duplicate: true };

    if (amount <= 0) {
      return { unmatched: this.recordUnmatched(payment, 'the rail reported an amount of zero or less', now, 'nothing'), duplicate: false };
    }

    const match = this.byReference(payment.reference);
    if (!match) {
      // Real money, no name on it. Recorded, not posted — see UnmatchedPayment.
      const reason = payment.reference ? `no request is open under reference ${payment.reference}` : 'the payer quoted no reference';
      return { unmatched: this.recordUnmatched(payment, reason, now, payment.reference ? 'unknownReference' : 'noReference'), duplicate: false };
    }

    /*
     * PAID IN A DIFFERENT CURRENCY FROM THE ONE THE ACCOUNT IS KEPT IN.
     *
     * The rule above says the rail decides the AMOUNT. It does not get to decide what that amount is
     * denominated in, and the difference matters: a shop's deposit account is per sister and per currency,
     * so crediting "500" from a USD callback into a KES deposit produces a balance that is a figure
     * denominated in nothing — the exact failure the money model refuses everywhere else ("you may compare
     * across sisters, you may never total across them").
     *
     * NOT CONVERTED HERE, deliberately, even though an FX service exists. A conversion needs a rate, a
     * moment and somebody who carries the spread; the shipment path stamps its rate on the parcel and shows
     * the buyer both figures. Doing it silently on a callback would hand a shopkeeper a balance set by our
     * mid-rate at a moment they never saw, on a number they cannot check. So it is held, visibly, with both
     * currencies named, and a person decides — the same answer as a payment with nobody's name on it, for
     * the same reason: we would be guessing.
     */
    if (payment.currency && match.currency && payment.currency.toUpperCase() !== match.currency.toUpperCase()) {
      return {
        unmatched: this.recordUnmatched(payment, `paid in ${payment.currency} against a request in ${match.currency} — this account is kept in ${match.currency}, and converting it here would invent a rate`, now, 'otherMoney', match.fundingId),
        duplicate: false,
      };
    }

    /*
     * PAID TWICE AGAINST ONE REFERENCE. It happens: a paybill payment that looked like it failed is made
     * again, quoting the same number. Both payments are real and both are this shop's money, so the second
     * one is credited as a funding of its own that was paid without being asked for — openedAt equal to
     * confirmedAt, which is exactly what happened. Refusing it would leave a shopkeeper short by the
     * amount of a payment we can see in our own account.
     *
     * ONLY FROM THE SAME RAIL, though. Two references from one provider are two payments. The same
     * reference confirmed by a DIFFERENT provider — a statement line typed in by staff for a payment a
     * mobile-money callback has already confirmed — is far more likely to be one payment recorded twice,
     * and crediting it would double a shop's float on an operator's slip. Held as unmatched instead:
     * visible, unposted, and somebody goes and looks.
     */
    const settled = match.status === 'confirmed' || match.status === 'reversed';
    if (settled && match.provider !== payment.provider) {
      return {
        unmatched: this.recordUnmatched(payment, `reference ${match.reference} was already paid via ${match.provider} — confirm by hand only if this is a second, separate payment`, now, 'paidAlready', match.fundingId),
        duplicate: false,
      };
    }
    const target = settled ? this.followOn(match, amount, now) : match;
    return { funding: this.settle(target, { ...payment, amount, fee }, now), duplicate: false };
  }

  /** Money that came, put where it belongs: the one way a request becomes money, whether the rail named it or a person did. */
  private settle(target: Funding, payment: Pick<RailPayment, 'provider' | 'providerRef' | 'paidAt'> & { amount: number; fee: number }, now: number): Funding {
    const { amount, fee } = payment;
    const payer = this.payerFor(target.payerKind);
    const { entryId } = payer.credit(target.payerDid, { purpose: target.purpose, gross: amount, fee, reference: payment.providerRef, fundingId: target.fundingId });

    target.status = 'confirmed';
    // The rail that actually carried it, which is not always the one the intent was opened against — a
    // shop can be told a paybill number and pay by bank transfer instead. What paid is what is recorded.
    target.provider = payment.provider;
    target.providerRef = payment.providerRef;
    target.confirmedAmount = amount;
    target.fee = fee;
    target.confirmedAt = payment.paidAt ?? new Date(now).toISOString();
    target.entryId = entryId;
    target.failureReason = undefined;
    target.checking = undefined;
    return this.save(target);
  }

  /** The payer said no, or the rail did. Nothing moved, so nothing is unwound. */
  fail(fundingId: string, reason: string, now: number = Date.now()): Funding {
    const funding = this.require(fundingId);
    if (funding.status !== 'awaiting') throw refused('INVALID_STATE', said('refuse.funding.failWaiting', { status: codeSaid('funding', funding.status) }));
    funding.status = 'failed';
    funding.failedAt = new Date(now).toISOString();
    funding.failureReason = reason;
    return this.save(funding);
  }

  /**
   * THE PROVIDER SAYS THE PAYER DID NOT PAY — a prompt cancelled, a phone that never answered, a wrong PIN.
   *
   * Separate from `fail` because the caller is different and so is what it may assume. `fail` is a person
   * closing a request they are looking at, and it refuses anything that is not still waiting, loudly.
   * This is a callback: it arrives out of nowhere, possibly twice, possibly about a request somebody
   * already expired by asking again. None of that is worth an exception — the money did not arrive either
   * way, and a provider retrying a cancellation must not be answered with an error it will retry again.
   *
   * Idempotent and total: it closes the one awaiting request that prompt belongs to, and otherwise does
   * nothing at all.
   */
  notePaymentRefused(outcome: { railRef?: string; reason: string }, now: number = Date.now()): Funding | undefined {
    if (!outcome.railRef) return undefined;
    const funding = this.list().find((f) => f.railRef === outcome.railRef);
    if (!funding || funding.status !== 'awaiting') return funding;
    funding.status = 'failed';
    funding.failedAt = new Date(now).toISOString();
    funding.failureReason = outcome.reason;
    return this.save(funding);
  }

  /**
   * 2026-12-27 — WHAT BECAME OF IT, ASKED OF THE PROVIDER NOW (FundingRail.look), for a counter with somebody waiting at it: paid, it is
   * confirmed here exactly as the provider's own notice would; refused, it is closed. Still open, or a rail that cannot ask, or one that
   * did not answer: as it stands.
   */
  async look(fundingId: string, now: number = Date.now()): Promise<Funding> {
    const funding = this.require(fundingId);
    if (funding.status !== 'awaiting' || !funding.railRef) return funding;
    const rail = this.rail.forProvider?.(funding.provider) ?? this.rail;
    const outcome = rail.look ? await rail.look(funding.railRef).catch(() => undefined) : undefined;
    if (!outcome) return this.require(fundingId);
    if (isPayment(outcome)) this.confirm(outcome, now);
    else this.notePaymentRefused(outcome, now);
    return this.require(fundingId);
  }

  /** Nobody ever paid it. A list full of stale "waiting" rows reads as money on its way, and it is not. */
  expire(fundingId: string, reason: string, now: number = Date.now()): Funding {
    const funding = this.require(fundingId);
    if (funding.status !== 'awaiting') throw refused('INVALID_STATE', said('refuse.funding.closeWaiting', { status: codeSaid('funding', funding.status) }));
    funding.status = 'expired';
    funding.expiredAt = new Date(now).toISOString();
    funding.failureReason = reason;
    return this.save(funding);
  }

  /**
   * A confirmed payment that came back — a mobile-money reversal, a recalled transfer, a chargeback.
   *
   * The credit is undone by its exact mirror rather than by deleting the first entry: the money did
   * arrive and did go back, and a book that shows neither cannot be reconciled against a statement that
   * shows both. A shop that has already spent it goes honestly negative, which the float has always
   * allowed and which is the true state of affairs.
   */
  reverse(fundingId: string, reason: string, now: number = Date.now(), notTheirs = false): Funding {
    const funding = this.require(fundingId);
    if (funding.status !== 'confirmed') throw refused('INVALID_STATE', said('refuse.funding.reverseConfirmed', { status: codeSaid('funding', funding.status) }));
    const payer = this.payerFor(funding.payerKind);
    const { entryId } = payer.reverse(funding.payerDid, {
      purpose: funding.purpose,
      gross: funding.confirmedAmount ?? funding.amount,
      fee: funding.fee ?? 0,
      reference: funding.providerRef ?? funding.reference,
      fundingId: funding.fundingId,
      ...(notTheirs ? { notTheirs } : {}),
    });
    funding.status = 'reversed';
    funding.reversedAt = new Date(now).toISOString();
    funding.reversalEntryId = entryId;
    funding.failureReason = reason;
    return this.save(funding);
  }

  list(filter: { entityId?: string; payerDid?: string; status?: FundingStatus; purpose?: FundingPurpose } = {}): Funding[] {
    return [...this.fundings.values()]
      .filter(
        (f) =>
          (!filter.entityId || f.entityId === filter.entityId) &&
          (!filter.payerDid || f.payerDid === filter.payerDid) &&
          (!filter.status || f.status === filter.status) &&
          (!filter.purpose || f.purpose === filter.purpose),
      )
      .sort((a, b) => b.openedAt.localeCompare(a.openedAt));
  }

  get(fundingId: string): Funding {
    return this.require(fundingId);
  }

  /** What this payer is waiting on right now, if anything — the shop's own view of its own request. */
  openFor(payerDid: string, purpose: FundingPurpose = 'float'): Funding | null {
    return this.list({ payerDid, purpose }).find((f) => FUNDING_OPEN.includes(f.status)) ?? null;
  }

  /**
   * Money that arrived with nobody's name on it — the operator's chase list, newest first.
   *
   * Applied ones are excluded: this list is work, and a payment somebody has already attributed is not
   * work any more. It is still held (see `UnmatchedPayment.appliedAt`) so the decision can be traced.
   */
  unmatchedPayments(includeApplied = false): UnmatchedPayment[] {
    return [...this.unmatched.values()].filter((u) => includeApplied || (!u.appliedAt && !u.returnedAt)).sort((a, b) => b.at.localeCompare(a.at));
  }

  /** 2027-01-01 — one of them, whatever became of it. */
  unmatchedPayment(id: string): UnmatchedPayment | undefined {
    return this.unmatched.get(id);
  }

  /** 2027-01-01 — did one of us put this name to a payment that came without one? It is then taken back there, or the payment is lost. */
  namedByHand(fundingId: string): boolean {
    return [...this.unmatched.values()].some((u) => u.appliedTo === fundingId);
  }

  heldPayment(id: string): HeldPayment | undefined {
    return this.held.get(id);
  }

  /** 2027-01-01 — ONE RECEIPT, wherever its payment stands: without a name, with somebody, or being asked about. Nothing where it never came. */
  byReceipt(receipt: string): { unmatched?: UnmatchedPayment; funding?: Funding; held?: HeldPayment } | undefined {
    const wanted = normaliseReference(receipt);
    if (!wanted) return undefined;
    const same = (ref: string | undefined) => normaliseReference(ref ?? '') === wanted;
    const unmatched = [...this.unmatched.values()].find((u) => same(u.providerRef));
    if (unmatched) return { unmatched, ...(unmatched.appliedTo ? { funding: this.fundings.get(unmatched.appliedTo) } : {}) };
    const funding = [...this.fundings.values()].find((f) => same(f.providerRef));
    if (funding) return { funding };
    const held = [...this.held.values()].find((h) => h.outcome !== 'credited' && same(h.payment.providerRef));
    return held ? { held } : undefined;
  }

  /** 2027-01-01 — a payment came without a name: the modules may know whose it is (own-receipt.service.ts). Its answer never stops the payment. */
  private unnamedCame?: (record: UnmatchedPayment) => void;
  registerUnnamed(tell: (record: UnmatchedPayment) => void): void {
    this.unnamedCame = tell;
  }

  /** 2027-01-01 — has this receipt been seen, whoever reported it? One typed from a statement may have come by itself already. */
  receiptSeen(receipt: string): { provider: string; unmatchedId?: string } | undefined {
    const hit = this.byReceipt(receipt);
    if (hit?.unmatched) return { provider: hit.unmatched.provider, unmatchedId: hit.unmatched.id };
    const provider = hit?.funding?.provider ?? hit?.held?.payment.provider;
    return provider ? { provider } : undefined;
  }

  /**
   * 2027-01-01 — MONEY CREDITED ON THE WORD OF A PERSON OF OURS ASKS FOR TWO ABOVE WHAT A COUNTRY SETS (hand-credit.service.ts). What that is
   * belongs to the modules, so they say it here once, as the payers do: throws where one person is not enough.
   */
  private byHand?: (entityId: string, currency: string, amount: number) => void;
  registerByHand(check: (entityId: string, currency: string, amount: number) => void): void {
    this.byHand = check;
  }
  assertOneMay(entityId: string, currency: string, amount: number): void {
    this.byHand?.(entityId, currency, amount);
  }

  /**
   * SAY WHOSE PAYMENT THIS WAS, and credit it.
   *
   * The only way out of the unmatched list, and deliberately a judgement rather than a rule: somebody
   * looked at a paybill payment with a mistyped reference, rang the shop, and now says it is theirs. The
   * alternative was what existed before — the money sat visible and unposted for ever, and the shopkeeper
   * who paid it was short.
   *
   * WHAT IT PRODUCES IS AN ORDINARY CONFIRMED FUNDING, on purpose: the posting path is the same one a
   * rail-matched payment takes, so the books cannot be told apart by an auditor and no second code path
   * exists for crediting money. What is NOT the same is the record — the funding carries the provider's
   * reference, and the unmatched record keeps who applied it and when.
   *
   * Refused if already applied. A payment applied twice is a shop credited twice for money that arrived
   * once, and it would be the easiest mistake on the whole screen to make.
   */
  // 2027-01-01 — and where they had asked to pay, THEIR REQUEST is what is paid (`fundingId`): it stood on “waiting for your payment” after
  // the money was theirs, and could be credited a second time from a statement. A load or a door is paid only this way.
  /** Refuses a payer with no account to credit, before anybody is asked about it. */
  canCredit(kind: FundingPayerKind, did: string): void {
    this.payerFor(kind).resolve(did);
  }

  apply(unmatchedId: string, to: { payerKind: FundingPayerKind; payerDid: string; fundingId?: string }, by: string, now: number = Date.now()): { funding: Funding; unmatchedId: string } {
    const record = this.unmatched.get(unmatchedId);
    if (!record) throw refused('NOT_FOUND', said('refuse.funding.noUnattributed', { id: unmatchedId }));
    if (record.returnedAt) throw refused('INVALID_STATE', said('refuse.funding.wentBack', { at: at(record.returnedAt, record.returnedAt) }));
    if (record.appliedAt) throw refused('INVALID_STATE', said('refuse.funding.alreadyApplied', { at: at(record.appliedAt, record.appliedAt) }));

    const asked = to.fundingId ? this.require(to.fundingId) : undefined;
    if (asked && (asked.payerDid !== to.payerDid || asked.payerKind !== to.payerKind)) throw refused('NOT_FOUND', said('refuse.funding.requestNotFound', { id: asked.fundingId }));
    const payer = this.payerFor(to.payerKind);
    // Refuses a payer with no account to credit, exactly as opening a request does. A request was resolved when it was opened.
    const { entityId, currency, label } = asked ? { entityId: asked.entityId, currency: asked.currency, label: asked.payerName ?? asked.payerDid } : payer.resolve(to.payerDid);
    if (record.currency && record.currency.toUpperCase() !== currency.toUpperCase()) {
      // The same rule `confirm` holds: we do not convert on somebody's behalf at a rate they never saw.
      throw refused('AMOUNT_INVALID', said('refuse.funding.currencyMismatch', { paid: record.currency, label, currency }));
    }

    if (asked) {
      const target = asked.status === 'confirmed' || asked.status === 'reversed' ? this.followOn(asked, record.amount, now) : asked;
      const paid = this.settle(target, { provider: record.provider, providerRef: record.providerRef, paidAt: record.at, amount: record.amount, fee: 0 }, now);
      return this.markApplied(record, paid, by, now);
    }
    const { entryId } = payer.credit(to.payerDid, { purpose: 'float', gross: record.amount, fee: 0, reference: record.providerRef, fundingId: unmatchedId });
    const funding: Funding = {
      fundingId: `fnd_${randomBytes(8).toString('hex')}`,
      entityId,
      payerKind: to.payerKind,
      payerDid: to.payerDid,
      payerName: label,
      purpose: 'float',
      // Asked for and received are the same figure here: nobody asked for it, it simply arrived.
      amount: record.amount,
      currency: record.currency,
      status: 'confirmed',
      reference: record.reference || record.providerRef,
      provider: record.provider,
      instructions: `Attributed by hand: this payment arrived with no request open against it (${record.reason}).`,
      openedAt: new Date(now).toISOString(),
      providerRef: record.providerRef,
      confirmedAmount: record.amount,
      fee: 0,
      confirmedAt: record.at,
      entryId,
    };
    return this.markApplied(record, this.save(funding), by, now);
  }

  private markApplied(record: UnmatchedPayment, funding: Funding, by: string, now: number): { funding: Funding; unmatchedId: string } {
    record.appliedAt = new Date(now).toISOString();
    record.appliedTo = funding.fundingId;
    record.appliedBy = by;
    this.unmatched.set(record.id, record);
    return { funding, unmatchedId: record.id };
  }

  /**
   * 2027-01-01 — IT WAS SOMEBODY ELSE'S: taken back from whoever was credited, by the mirror of that entry, and waiting for a name again. The
   * payment itself never left our account, so “it came back” alone would have lost it.
   */
  takeBack(unmatchedId: string, reason: string, by: string, now: number = Date.now()): UnmatchedPayment {
    const record = this.unmatched.get(unmatchedId);
    if (!record) throw refused('NOT_FOUND', said('refuse.funding.noUnattributed', { id: unmatchedId }));
    if (!record.appliedAt || !record.appliedTo) throw refused('INVALID_STATE', said('refuse.funding.notNamed'));
    this.reverse(record.appliedTo, reason, now, true);
    record.before = [...(record.before ?? []), { fundingId: record.appliedTo, by: record.appliedBy ?? '', at: record.appliedAt, backBy: by, backAt: new Date(now).toISOString(), reason }];
    record.appliedAt = undefined;
    record.appliedTo = undefined;
    record.appliedBy = undefined;
    this.unmatched.set(record.id, record);
    return record;
  }

  /** 2027-01-01 — NOBODY'S OF OURS: sent back to whoever paid, at the provider, and its receipt written down here. Nothing was credited. */
  wentBack(unmatchedId: string, receipt: string, by: string, now: number = Date.now()): UnmatchedPayment {
    const record = this.unmatched.get(unmatchedId);
    if (!record) throw refused('NOT_FOUND', said('refuse.funding.noUnattributed', { id: unmatchedId }));
    if (record.appliedAt) throw refused('INVALID_STATE', said('refuse.funding.alreadyApplied', { at: at(record.appliedAt, record.appliedAt) }));
    if (record.returnedAt) throw refused('INVALID_STATE', said('refuse.funding.wentBack', { at: at(record.returnedAt, record.returnedAt) }));
    record.returnedAt = new Date(now).toISOString();
    record.returnedBy = by;
    record.returnReceipt = receipt.trim();
    this.unmatched.set(record.id, record);
    return record;
  }

  private followOn(paid: Funding, amount: number, now: number): Funding {
    const clone: Funding = {
      ...paid,
      fundingId: `fnd_${randomBytes(8).toString('hex')}`,
      amount,
      status: 'awaiting',
      openedAt: new Date(now).toISOString(),
      providerRef: undefined,
      confirmedAmount: undefined,
      fee: undefined,
      confirmedAt: undefined,
      entryId: undefined,
      reversedAt: undefined,
      reversalEntryId: undefined,
      failureReason: undefined,
    };
    return this.save(clone);
  }

  private recordUnmatched(payment: RailPayment, reason: string, now: number, why: UnmatchedWhy, namedFundingId?: string): UnmatchedPayment {
    const record: UnmatchedPayment = {
      id: `unm_${randomBytes(6).toString('hex')}`,
      provider: payment.provider,
      providerRef: payment.providerRef,
      reference: payment.reference,
      amount: Math.round((Number.isFinite(payment.amount) ? payment.amount : 0) * 100) / 100,
      currency: payment.currency,
      payerLabel: payment.payerLabel,
      at: payment.paidAt ?? new Date(now).toISOString(),
      reason,
      why,
      ...(namedFundingId ? { namedFundingId } : {}),
    };
    this.unmatched.set(record.id, record);
    this.unnamedCame?.(record);
    return record;
  }

  /** Have we already recorded this exact payment? Both piles are searched — a payment that landed as
   *  unmatched yesterday must not be credited when the provider retries its callback today. */
  private byProviderRef(provider: string, providerRef: string): { funding?: Funding; unmatched?: UnmatchedPayment; held?: HeldPayment } | null {
    if (!providerRef) return null;
    const funding = [...this.fundings.values()].find((f) => f.provider === provider && f.providerRef === providerRef);
    if (funding) return { funding };
    const unmatched = [...this.unmatched.values()].find((u) => u.provider === provider && u.providerRef === providerRef);
    if (unmatched) return { unmatched };
    // A payment held, or refused, is seen too: a provider retrying its notice must not credit it around the check.
    // (A credited one has become a request's or the pile's, found above.)
    const held = [...this.held.values()].find((h) => h.outcome !== 'credited' && h.payment.provider === provider && h.payment.providerRef === providerRef);
    return held ? { held } : null;
  }

  /**
   * Match what the payer actually typed — WHICH IS NOT WHAT WE PRINTED FOR THEM.
   *
   * We show `SBG-QNTS-QP5D`. On a paybill the customer types the account number on a phone keypad, from
   * memory or off a screenshot, and what reaches the callback is `SBGQNTSQP5D`, `sbg qnts qp5d`, or the
   * same thing with a stray full stop. An exact match would send every one of those to the unmatched pile
   * — a pile whose only recovery today is a phone call — and the first live payment would probably land
   * in it.
   *
   * So separators and case are ignored on both sides. That is NOT guessing at a typo: it is the same
   * string written differently, and the alphabet was chosen with no 0/O and no 1/I/L precisely so that
   * two different references cannot collapse into one. A genuinely mistyped CHARACTER still misses, and
   * it should — inventing a nearest match would credit the wrong shop.
   */
  private byReference(reference?: string): Funding | undefined {
    const wanted = normaliseReference(reference ?? '');
    if (!wanted) return undefined;
    // Newest first (list() sorts that way), so a reference reused across a superseded intent resolves to
    // the live one rather than to whichever the map happened to hold first.
    return this.list().find((f) => normaliseReference(f.reference) === wanted);
  }

  private payerFor(kind: FundingPayerKind): FundingPayer {
    const payer = this.payers.get(kind);
    // A wiring failure, not a caller's mistake: nothing registered this kind at boot. It surfaces as an
    // error rather than a silent no-op, because the silent version would leave money confirmed by a rail
    // and credited to nobody.
    if (!payer) throw refused('INTERNAL', said('refuse.funding.noPayerFor', { kind }));
    return payer;
  }

  private save(funding: Funding): Funding {
    this.fundings.set(funding.fundingId, funding);
    return funding;
  }

  private require(fundingId: string): Funding {
    const funding = this.fundings.get(fundingId);
    if (!funding) throw refused('NOT_FOUND', said('refuse.funding.requestNotFound', { id: fundingId }));
    return funding;
  }
}
