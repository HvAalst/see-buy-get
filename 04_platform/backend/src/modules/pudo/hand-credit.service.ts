import { Injectable, OnModuleInit, Optional } from '@nestjs/common';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { countriesPaying } from '../../foundation/auth/staff-country.registry';
import { holdsEvery } from '../../foundation/auth/staff-countries';
import { isStaffAccount } from '../../foundation/auth/setup-key';
import { staffMay } from '../../foundation/auth/staff-roles';
import { EntityService } from '../../foundation/entity/entity.service';
import { OperatorAccountService, operatorKey, staffIdOf } from '../../foundation/entity/operator-account.service';
import { sameSigner, type Signer } from '../../foundation/entity/same-person';
import { FundingService, normaliseReference, referencesApart } from '../../foundation/funding/funding.service';
import type { Funding, FundingPayerKind, UnmatchedPayment, UnmatchedWhy } from '../../foundation/funding/funding.types';
import { currencyForJurisdiction } from '../../foundation/money/currency';
import { FX_BASE, FxService } from '../../foundation/money/fx.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { AgentService } from './agent.service';
import { HAND_CREDIT_USD, handCreditsSet } from './country-checklist';
import { formerlyOf, formerNamesNow } from './former-names';
import {
  FOUND_MOST,
  HAND_KEEP_MONTHS,
  HAND_WHY_LEAST,
  LIKELY_MOST,
  NEAR_SIGNS,
  type HandCreditDto,
  type HandDone,
  type HandKind,
  type HandList,
  type HandPayee,
  type HandProof,
  type HandReach,
  type HandRow,
  type HandSheet,
  type TwoBecause,
  type UnnamedRow,
} from './hand-credit.types';
import { refused } from './notice-words/refuse';
import { money, said } from './notice-words/say';
import { StaffReadService } from './staff-reads.service';
import { VendorService } from './vendor.service';

const DAY = 86_400_000;
/** Whoever asked is told what became of it for this long. */
const TOLD_FOR_MS = 7 * DAY;
/** A request that was closed this long before the payment is still looked at: people ask again, and pay the first one. */
const ASKED_WITHIN_MS = 14 * DAY;
const PURPOSE = 'name-a-payment';

interface HandCase {
  id: string;
  kind: HandKind;
  amount: number;
  currency: string;
  to?: HandPayee;
  proof: HandProof;
  because: TwoBecause[];
  why?: string;
  receipt?: string;
  by: Signer;
  at: string;
  ended?: { became: 'credited' | 'returned' | 'not'; at: string; by: string; reason?: string };
  back?: { at: string; by: string; reason: string };
}

/** 2027-01-01 — MONEY CREDITED ON OUR WORD, step by step and by two of us where it has to be (hand-credit.types.ts says how it goes). */
@Injectable()
export class HandCreditService implements OnModuleInit {
  private readonly cases = new PersistentMap<string, HandCase>('pudo-hand-credit');

  constructor(
    private readonly funding: FundingService,
    private readonly agents: AgentService,
    private readonly vendors: VendorService,
    private readonly entities: EntityService,
    private readonly staff: OperatorAccountService,
    @Optional() private readonly reads?: StaffReadService,
    @Optional() private readonly fx?: FxService,
  ) {}

  /** The doors beside this one ask the same of a large sum. */
  onModuleInit(): void {
    this.funding.registerByHand((entityId, currency, amount) => {
      const above = this.twoAbove(this.countryOf(entityId), currency);
      if (amount > above) throw refused('APPROVAL_BLOCKED', said('refuse.handCredit.twoAbove', { amount: money(`${above} ${currency}`, above, currency) }), { field: 'amount' });
    });
  }

  /* ------------------------------------------------------------------------------------------- what is read -- */

  list(me: Signer | undefined, now: number = Date.now()): HandList {
    this.tidy(now);
    const all = [...this.cases.values()];
    const waits = all.filter((c) => this.stands(c));
    return {
      items: this.funding.unmatchedPayments().map((u) => this.rowOf(u)),
      waits: waits.sort((a, b) => a.at.localeCompare(b.at)).map((c) => this.row(c, me)),
      past: all
        .filter((c) => c.ended && c.ended.became !== 'not' && c.ended.at >= keptSince(now))
        .sort((a, b) => b.ended!.at.localeCompare(a.ended!.at))
        .map((c) => this.row(c, me)),
    };
  }

  sheet(id: string, actor: IntrospectionResult | undefined, me: Signer | undefined): HandSheet {
    const c = this.cases.get(id);
    const open = c && this.stands(c) ? c : undefined;
    const ask = open ? { ask: this.row(open, me) } : {};
    const u = this.funding.unmatchedPayment(id);
    if (!u) {
      if (!c || (!open && (!c.ended || c.ended.became === 'not'))) throw refused('NOT_FOUND', said('refuse.handCredit.notHere'));
      // One typed from a statement, or one M-Pesa did not confirm: what there is to read of it stands in the asking.
      return { id, kind: c.kind, amount: c.amount, currency: c.currency, at: c.at, because: 'nothing', likely: [], ...ask, ...(open ? {} : { decided: this.row(c, me) }), seconds: this.secondsFor(c, me) };
    }
    const over = u.appliedAt || u.returnedAt ? c : undefined;
    const last = u.before?.at(-1);
    return {
      ...this.rowOf(u),
      kind: 'unnamed',
      through: u.provider,
      ...(u.providerRef ? { receiptStarts: u.providerRef.slice(0, 3) } : {}),
      likely: over || open ? [] : this.likelyFor(u, actor),
      ...ask,
      ...(last ? { before: last.reason } : c?.ended?.became === 'not' && c.ended.reason ? { before: c.ended.reason } : {}),
      ...(over ? { decided: this.row(over, me) } : {}),
      seconds: this.secondsFor(open ?? { currency: u.currency }, me),
    };
  }

  /** Shops and stores by name, in the countries whose money it is and the reader works in. */
  find(id: string, raw: string | undefined, actor: IntrospectionResult | undefined): HandPayee[] {
    const u = this.waiting(id);
    const q = String(raw ?? '').trim().slice(0, 80);
    if (q.length < 2) return [];
    const mine = this.mine(actor);
    const here = (country: string | undefined) => Boolean(country && (!mine || mine.includes(country)) && currencyForJurisdiction(country) === u.currency.toUpperCase());
    const shops = this.agents
      .list()
      .filter((a) => a.status !== 'DRAFT' && a.status !== 'KYC_PENDING' && here(a.country) && (fits(a.shopName, q) || fits(a.zone, q) || formerNamesNow(a).some((n) => fits(n, q))))
      .map((a) => ({ ...this.payee('agent', a.did), ...formerlyOf(a) }));
    const stores = this.vendors
      .list()
      .filter((v) => here(v.country) && fits(v.name, q))
      .map((v) => this.payee('vendor', v.vendorId));
    return [...shops, ...stores].sort((a, b) => a.name.localeCompare(b.name)).slice(0, FOUND_MOST);
  }

  /** What they read out from their receipt, held against the payment: the same or not, and never what it is. */
  sameReceipt(id: string, receipt: string): boolean {
    return same(this.waiting(id).providerRef, receipt);
  }

  /** The number of a shop, for one of us to call it on: asked when it is pressed, kept nowhere, and noted. */
  reach(id: string, did: string | undefined, actor: IntrospectionResult | undefined, requester: string): HandReach {
    this.waiting(id);
    const shop = did ? this.agents.find(did) : undefined;
    const mine = this.mine(actor);
    const country = shop?.country ?? '';
    if (!shop || (mine && !mine.includes(country))) throw refused('NOT_FOUND', said('refuse.handCredit.notHere'));
    const phone = this.agents.phoneForStaff(shop.did, requester, PURPOSE);
    if (phone) this.reads?.note(actor, 'GET sbg/hand-credits/:id/reach', `the number of shop~${shop.did}`, Date.now(), country ? [country] : undefined);
    return { held: Boolean(phone), ...(phone ? { phone } : {}) };
  }

  /* ------------------------------------------------------------------------------------------- what is decided -- */

  /** THIS PAYMENT IS THEIRS. By one of us where the server sees for itself that it fits, below what the country sets; else by two. */
  credit(id: string, dto: HandCreditDto, by: Signer, now: number = Date.now()): HandDone {
    const u = this.waiting(id);
    const asked = dto.fundingId ? this.requestOf(dto.fundingId, dto.kind, dto.payee) : undefined;
    const to = asked ? this.ofRequest(asked, u) : this.payee(dto.kind, dto.payee);
    if (!asked && dto.kind !== 'agent' && dto.kind !== 'vendor') throw refused('VALIDATION_FAILED', said('refuse.handCredit.needsRequest'), { field: 'fundingId' });
    // One with no account to credit is refused here, and not after a second person was asked.
    if (!asked) this.funding.canCredit(dto.kind, dto.payee);
    const theirs = asked ? asked.currency : currencyForJurisdiction(to.country);
    if (theirs.toUpperCase() !== u.currency.toUpperCase()) throw refused('AMOUNT_INVALID', said('refuse.funding.currencyMismatch', { paid: u.currency, label: to.name, currency: theirs }));
    if (dto.proof === 'receipt' && !same(u.providerRef, dto.receipt ?? '')) throw refused('VALIDATION_FAILED', said('refuse.handCredit.receiptOther'), { field: 'receipt' });
    if (dto.proof === 'near' && !this.near(to)) throw refused('VALIDATION_FAILED', said('refuse.handCredit.notNear'), { field: 'proof' });
    const because = this.because(dto.proof, to.country, u.currency, u.amount);
    const why = dto.why?.trim() ?? '';
    if (dto.proof === 'word' && why.length < HAND_WHY_LEAST) throw refused('REASON_REQUIRED', said('refuse.handCredit.sayHow'), { field: 'why' });
    return this.take({ id, kind: 'unnamed', amount: u.amount, currency: u.currency, to, proof: dto.proof, because, ...(why ? { why } : {}), by: signer(by), at: iso(now) }, now);
  }

  /** NOBODY'S OF OURS: it was sent back at the provider, and a second person holds its receipt against the statement. */
  sendBack(id: string, receipt: string, why: string, by: Signer, now: number = Date.now()): HandDone {
    const u = this.waiting(id);
    if (why.trim().length < HAND_WHY_LEAST) throw refused('REASON_REQUIRED', said('refuse.handCredit.sayWhoseNot'), { field: 'why' });
    if (same(u.providerRef, receipt)) throw refused('VALIDATION_FAILED', said('refuse.handCredit.receiptOfItself'), { field: 'receipt' });
    return this.take({ id, kind: 'unnamed', amount: u.amount, currency: u.currency, proof: 'word', because: ['back'], why: why.trim(), receipt: receipt.trim(), by: signer(by), at: iso(now) }, now);
  }

  /** Read on a statement, against what somebody asked to pay. */
  fromStatement(fundingId: string, receipt: string, amount: number, why: string | undefined, by: Signer, now: number = Date.now()): HandDone {
    const f = this.funding.get(fundingId);
    if (f.status !== 'awaiting') throw refused('INVALID_STATE', said('refuse.handCredit.notWaiting'));
    const seen = this.funding.receiptSeen(receipt);
    if (seen) throw refused('CONFLICT', said(seen.unmatchedId ? 'refuse.funding.receiptWaits' : 'refuse.funding.receiptSeen'), { field: 'receipt' });
    const to = this.ofRequest(f);
    return this.take({ id: fundingId, kind: 'statement', amount: Math.round(amount * 100) / 100, currency: f.currency, to, proof: 'receipt', because: this.because('receipt', to.country, f.currency, amount), ...(why?.trim() ? { why: why.trim() } : {}), receipt: receipt.trim(), by: signer(by), at: iso(now) }, now);
  }

  /** One M-Pesa did not confirm, and one of us reads on its statement. */
  fromHeld(heldId: string, why: string | undefined, by: Signer, now: number = Date.now()): HandDone {
    const h = this.funding.heldPayment(heldId);
    if (!h || h.outcome) throw refused('INVALID_STATE', said('refuse.handCredit.notWaiting'));
    const f = h.fundingId ? this.funding.get(h.fundingId) : undefined;
    const to = f ? this.ofRequest(f) : undefined;
    // Naming no request, it is credited to nobody yet: it goes to the payments without a name, and is asked about there.
    const because = to ? this.because('receipt', to.country, h.payment.currency, h.payment.amount) : [];
    return this.take({ id: heldId, kind: 'held', amount: h.payment.amount, currency: h.payment.currency, ...(to ? { to } : {}), proof: 'receipt', because, ...(why?.trim() ? { why: why.trim() } : {}), receipt: h.payment.providerRef, by: signer(by), at: iso(now) }, now);
  }

  /** The second person says yes: never the one who asked, and only on what they read. */
  second(id: string, at: string, by: Signer, now: number = Date.now()): HandDone {
    const c = this.standing(id, at);
    if (sameSigner(c.by, by)) throw refused('FORBIDDEN', said('refuse.handCredit.somebodyElse'));
    return this.execute(c, by.name, now);
  }

  /** …or no, by either of the two: nothing was credited, and the payment waits again. */
  notThis(id: string, at: string, reason: string, by: Signer, now: number = Date.now()): HandDone {
    const c = this.standing(id, at);
    if (reason.trim().length < HAND_WHY_LEAST) throw refused('REASON_REQUIRED', said('refuse.handCredit.sayWhyNot'), { field: 'reason' });
    this.cases.set(id, { ...c, ended: { became: 'not', at: iso(now), by: by.name, reason: reason.trim() } });
    return { state: 'again' };
  }

  /** IT WAS SOMEBODY ELSE'S after all: taken back from whoever was credited, and it waits for a name again. */
  takeBack(id: string, reason: string, by: Signer, now: number = Date.now()): HandDone {
    const c = this.cases.get(id);
    if (!c || c.kind !== 'unnamed' || c.ended?.became !== 'credited' || c.back) throw refused('INVALID_STATE', said('refuse.funding.notNamed'));
    if (reason.trim().length < HAND_WHY_LEAST) throw refused('REASON_REQUIRED', said('refuse.handCredit.sayWhyBack'), { field: 'reason' });
    this.funding.takeBack(id, reason.trim(), by.name, now);
    const made: HandCase = { ...c, back: { at: iso(now), by: by.name, reason: reason.trim() } };
    this.cases.set(id, made);
    return { state: 'again', row: this.row(made, by) };
  }

  /* ------------------------------------------------------------------------------------------- what is told -- */

  /** For the notices of staff: what has no name and waits for nobody yet, since when. */
  unnamed(): Array<{ id: string; currency: string; at: string }> {
    return this.funding.unmatchedPayments().filter((u) => !this.asked(u.id)).map((u) => ({ id: u.id, currency: u.currency, at: u.at }));
  }

  staffWaiting(): Array<{ id: string; at: string; currency: string; country?: string; first: Signer }> {
    return [...this.cases.values()].filter((c) => this.stands(c)).map((c) => ({ id: c.id, at: c.at, currency: c.currency, ...(c.to?.country ? { country: c.to.country } : {}), first: c.by }));
  }

  /** What became of it, once, to whoever asked for a second person, and to whoever named a payment that was taken back. */
  answers(now: number = Date.now()): Array<{ id: string; at: string; became: 'credited' | 'returned' | 'not' | 'back'; currency: string; country?: string; staffId: string }> {
    return [...this.cases.values()].flatMap((c) => {
      const end = c.back ? { became: 'back' as const, at: c.back.at, by: c.back.by } : c.ended;
      const staffId = end && end.by !== c.by.name && now - Date.parse(end.at) < TOLD_FOR_MS ? staffIdOf(c.by.key) : undefined;
      return end && staffId ? [{ id: c.id, at: end.at, became: end.became, currency: c.currency, ...(c.to?.country ? { country: c.to.country } : {}), staffId }] : [];
    });
  }

  /** Whose countries' staff it is: of whoever is credited, or of the money where nobody is named yet. */
  countriesOf(id: string): string[] | null {
    const c = this.cases.get(id);
    if (c?.kind === 'statement' && c.to?.country) return [c.to.country];
    const currency = this.funding.unnamedCurrency(id);
    if (currency) return countriesPaying(currency);
    try {
      const country = this.countryOf(this.funding.get(id).entityId);
      return country ? [country] : null;
    } catch {
      return null;
    }
  }

  /* ------------------------------------------------------------------------------------------- */

  private take(c: HandCase, now: number): HandDone {
    if (this.asked(c.id)) throw refused('INVALID_STATE', said('refuse.handCredit.waitsForSecond'));
    if (!c.because.length) return this.execute(c, c.by.name, now);
    this.cases.set(c.id, c);
    return { state: 'waits', row: this.row(c, c.by) };
  }

  /** Credited, or written down as gone back. The record is made after the money moved: what is refused there is refused here. */
  private execute(c: HandCase, by: string, now: number): HandDone {
    const names = c.by.name === by ? by : `${c.by.name}, ${by}`;
    if (c.kind === 'held') this.funding.releaseHeld(c.id, names, now);
    else if (c.kind === 'statement') {
      const f = this.funding.get(c.id);
      this.funding.confirm({ provider: 'statement', providerRef: c.receipt!, reference: f.reference, amount: c.amount, currency: c.currency, fee: 0, payerLabel: `confirmed by ${names}` }, now);
    } else if (c.to) this.funding.apply(c.id, { payerKind: c.to.kind, payerDid: c.to.id, ...(c.to.fundingId ? { fundingId: c.to.fundingId } : {}) }, names, now);
    else this.funding.wentBack(c.id, c.receipt!, names, now);
    const became = c.to || c.kind !== 'unnamed' ? ('credited' as const) : ('returned' as const);
    const made: HandCase = { ...c, ended: { became, at: iso(now), by } };
    this.cases.set(c.id, made);
    return { state: became, row: this.row(made, { name: by }) };
  }

  private waiting(id: string): UnmatchedPayment {
    const u = this.funding.unmatchedPayment(id);
    if (!u) throw refused('NOT_FOUND', said('refuse.handCredit.notHere'));
    if (u.appliedAt || u.returnedAt) throw refused('INVALID_STATE', said('refuse.handCredit.notWaiting'));
    return u;
  }

  private asked(id: string): boolean {
    const c = this.cases.get(id);
    return Boolean(c && this.stands(c));
  }

  /** It waits for a second person, and what it is about still waits too: the provider may have said whose it was meanwhile. */
  private stands(c: HandCase): boolean {
    if (c.ended) return false;
    if (c.kind === 'held') {
      const h = this.funding.heldPayment(c.id);
      return Boolean(h && !h.outcome);
    }
    if (c.kind === 'statement') {
      try {
        return this.funding.get(c.id).status === 'awaiting';
      } catch {
        return false;
      }
    }
    const u = this.funding.unmatchedPayment(c.id);
    return Boolean(u && !u.appliedAt && !u.returnedAt);
  }

  private standing(id: string, at: string): HandCase {
    const c = this.cases.get(id);
    if (!c || c.at !== at || !this.stands(c)) throw refused('CONFLICT', said('refuse.handCredit.changedSince'));
    return c;
  }

  private because(proof: HandProof, country: string | undefined, currency: string, amount: number): TwoBecause[] {
    return [...(proof === 'word' ? (['word'] as const) : []), ...(amount > this.twoAbove(country, currency) ? (['sum'] as const) : [])];
  }

  /** What the country set; else about HAND_CREDIT_USD dollars in its money, rounded to two figures; no rate for it: always two. */
  private twoAbove(country: string | undefined, currency: string): number {
    const set = handCreditsSet(country);
    if (set !== undefined) return set;
    try {
      const v = this.fx?.convert(HAND_CREDIT_USD, FX_BASE, currency);
      return v ? Number(v.toPrecision(2)) : 0;
    } catch {
      return 0;
    }
  }

  /** A slip of the thumb: nearly their reference, and the very sum they asked to pay. */
  private near(p: HandPayee): boolean {
    return Boolean(p.signsApart && p.sameSum);
  }

  private likelyFor(u: UnmatchedPayment, actor: IntrospectionResult | undefined): HandPayee[] {
    const mine = this.mine(actor);
    const paidAt = Date.parse(u.at);
    return this.funding
      .list()
      .filter((f) => f.fundingId === u.namedFundingId || f.status === 'awaiting' || ((f.status === 'expired' || f.status === 'failed') && paidAt - Date.parse(f.openedAt) < ASKED_WITHIN_MS))
      .filter((f) => f.currency.toUpperCase() === u.currency.toUpperCase() && Date.parse(f.openedAt) <= paidAt + DAY)
      .map((f) => this.ofRequest(f, u))
      .filter((p) => !mine || Boolean(p.country && mine.includes(p.country)))
      .filter((p) => !p.askedOver || Boolean(p.signsApart) || p.sameSum || p.fundingId === u.namedFundingId)
      .sort((a, b) => rank(a, u) - rank(b, u) || Math.abs(a.askedAmount! - u.amount) - Math.abs(b.askedAmount! - u.amount) || b.askedAt!.localeCompare(a.askedAt!))
      .slice(0, LIKELY_MOST);
  }

  private requestOf(fundingId: string, kind: FundingPayerKind, payee: string): Funding {
    const f = this.funding.get(fundingId);
    if (f.payerKind !== kind || f.payerDid !== payee) throw refused('NOT_FOUND', said('refuse.funding.requestNotFound', { id: fundingId }));
    return f;
  }

  private ofRequest(f: Funding, u?: UnmatchedPayment): HandPayee {
    const apart = u?.reference ? referencesApart(u.reference, f.reference) : undefined;
    return {
      ...this.payee(f.payerKind, f.payerDid, f),
      fundingId: f.fundingId,
      askedAmount: f.amount,
      askedAt: f.openedAt,
      askedReference: f.reference,
      ...(f.status === 'awaiting' ? {} : { askedOver: true }),
      ...(apart && apart <= NEAR_SIGNS ? { signsApart: apart } : {}),
      ...(u && f.amount === u.amount ? { sameSum: true } : {}),
    };
  }

  private payee(kind: FundingPayerKind, id: string, f?: Funding): HandPayee {
    const shop = kind === 'agent' ? this.agents.find(id) : undefined;
    const store = kind === 'vendor' && this.vendors.has(id) ? this.vendors.get(id) : undefined;
    if (!f && !shop && !store) throw refused('NOT_FOUND', said('refuse.handCredit.notHere'));
    const country = shop?.country ?? store?.country ?? (f ? this.countryOf(f.entityId) : undefined);
    return {
      kind,
      id,
      name: shop?.shopName ?? store?.name ?? f?.payerName ?? id,
      ...(country ? { country, twoAbove: this.twoAbove(country, f?.currency ?? currencyForJurisdiction(country)) } : {}),
      ...(shop?.zone ? { line: shop.zone } : {}),
      ...(shop?.stoppedByStaff ? { stopped: true } : {}),
      ...(shop && this.agents.hasPhone(id) ? { callHeld: true } : {}),
    };
  }

  private countryOf(entityId: string): string | undefined {
    try {
      return this.entities.get(entityId).jurisdiction;
    } catch {
      return undefined;
    }
  }

  /** The countries a member of staff works in; nothing where it is every one. */
  private mine(actor: IntrospectionResult | undefined): string[] | undefined {
    return actor && isStaffAccount(actor) && !holdsEvery(actor.staffCountries) ? (actor.staffCountries ?? []) : undefined;
  }

  private secondsFor(c: { to?: HandPayee; currency: string }, me: Signer | undefined): string[] {
    const where = c.to?.country ? [c.to.country] : countriesPaying(c.currency);
    return this.staff
      .onStaff()
      .filter((p) => staffMay(p.roles, 'money') && (holdsEvery(p.countries) || where.some((x) => p.countries?.includes(x))) && !(me && sameSigner(me, { name: p.name, key: operatorKey(p.operatorId) })))
      .map((p) => p.name)
      .sort((a, b) => a.localeCompare(b));
  }

  private rowOf(u: UnmatchedPayment): UnnamedRow {
    return {
      id: u.id,
      amount: u.amount,
      currency: u.currency,
      at: u.at,
      ...(u.payerLabel ? { from: u.payerLabel } : {}),
      ...(u.reference ? { reference: u.reference } : {}),
      because: u.why ?? whyBefore(u),
      ...(this.asked(u.id) ? { waits: true } : {}),
    };
  }

  private row(c: HandCase, me: Signer | undefined): HandRow {
    return {
      id: c.id,
      kind: c.kind,
      amount: c.amount,
      currency: c.currency,
      state: !c.ended ? 'waits' : c.back ? 'takenBack' : c.ended.became === 'returned' ? 'returned' : 'credited',
      ...(c.to ? { to: c.to } : {}),
      proof: c.proof,
      because: c.because,
      ...(c.why ? { why: c.why } : {}),
      ...(c.receipt && (c.kind !== 'held' || c.to) ? { receipt: c.receipt } : {}),
      by: c.by.name,
      at: c.at,
      yours: Boolean(me && sameSigner(c.by, me)),
      ...(c.ended ? { ...(c.ended.by === c.by.name ? {} : { second: c.ended.by }), decidedAt: c.ended.at } : {}),
      ...(c.back ? { backBy: c.back.by, backAt: c.back.at, backWhy: c.back.reason } : {}),
    };
  }

  /** What one of us wrote is forgotten after thirteen months, and a no with it. What was credited, to whom and by whom stays: the books ask. */
  private tidy(now: number): void {
    const since = keptSince(now);
    for (const c of [...this.cases.values()]) {
      if (!c.ended) {
        if (!this.stands(c)) this.cases.delete(c.id);
      } else if (c.ended.at >= since) continue;
      else if (c.ended.became === 'not') this.cases.delete(c.id);
      else if (c.why || c.back?.reason) this.cases.set(c.id, { ...c, why: undefined, ...(c.back ? { back: { ...c.back, reason: '' } } : {}) });
    }
  }
}

const keptSince = (now: number): string => {
  const d = new Date(now);
  d.setUTCMonth(d.getUTCMonth() - HAND_KEEP_MONTHS);
  return d.toISOString();
};
const iso = (now: number): string => new Date(now).toISOString();
const signer = (by: Signer): Signer => ({ name: by.name, ...(by.key ? { key: by.key } : {}) });
const same = (ref: string | undefined, typed: string): boolean => Boolean(ref) && normaliseReference(ref!) === normaliseReference(typed);

/** Nearly their reference and the very sum; then the reference; then the sum; then the rest. The request its reference names comes first. */
function rank(p: HandPayee, u: UnmatchedPayment): number {
  if (p.fundingId === u.namedFundingId) return 0;
  return p.signsApart && p.sameSum ? 1 : p.signsApart ? 2 : p.sameSum ? 3 : 4;
}

/** A payment from before why it has no name was kept as a code. */
const whyBefore = (u: UnmatchedPayment): UnmatchedWhy => (u.amount <= 0 ? 'nothing' : u.reference ? 'unknownReference' : 'noReference');

/** Any word of a name begins with what was typed, or the whole of it does. */
function fits(name: string | undefined, q: string): boolean {
  const n = (name ?? '').toLowerCase();
  const typed = q.toLowerCase();
  return n.startsWith(typed) || n.split(/[\s\-.,'’]+/).some((w) => w.startsWith(typed));
}
