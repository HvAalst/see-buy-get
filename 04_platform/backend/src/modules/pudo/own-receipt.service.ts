import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { FundingService, normaliseReference } from '../../foundation/funding/funding.service';
import type { Funding, UnmatchedPayment } from '../../foundation/funding/funding.types';
import { currencyForJurisdiction } from '../../foundation/money/currency';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { AgentService } from './agent.service';
import { countryOfSite } from './country';
import { HandCreditService } from './hand-credit.service';
import { MediaService } from './media.service';
import type { MediaLink } from './media.types';
import { NotificationService } from './notification.service';
import { refused } from './notice-words/refuse';
import { noticeOf, said } from './notice-words/say';
import { OWN_ASK_US_HOURS, OWN_AT_A_TIME, OWN_LEAST, OWN_LOOK_DAYS, OWN_TRIES, payerOf, whoOf, type NotFoundWhy, type OwnPayer, type OwnReceipt, type TypedRow } from './own-receipt.types';
import { VendorService } from './vendor.service';
import { WalletGateService } from './wallet-gate.service';

const DAY = 86_400_000;

interface Typed {
  receipt: string;
  at: string;
  /** What they showed of it, beside the number. */
  picture?: string;
  /** One of us looked on the statement, and it is not there. */
  looked?: { at: string; by: string; why: NotFoundWhy };
}

/** One shop or store: the numbers it typed, and how many of a day were not its own. What became of each is read from the payments, never kept here. */
interface PayerNumbers extends OwnPayer {
  numbers: Typed[];
  wrong?: { day: string; n: number };
}

/** 2027-01-01 — SOMEBODY FINDS THEIR OWN PAYMENT with the number on its receipt (own-receipt.types.ts says how it goes). */
@Injectable()
export class OwnReceiptService implements OnModuleInit {
  private readonly log = new Logger('OwnReceipt');
  private readonly payers = new PersistentMap<string, PayerNumbers>('pudo-own-receipts');

  constructor(
    private readonly funding: FundingService,
    private readonly agents: AgentService,
    private readonly vendors: VendorService,
    private readonly hand: HandCreditService,
    @Optional() private readonly media?: MediaService,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly gate?: WalletGateService,
  ) {}

  onModuleInit(): void {
    this.hand.registerTyped((receipt) => this.whoTyped(receipt));
    this.hand.registerNotHere(() => this.notHere());
    this.funding.registerUnnamed((u) => this.came(u));
  }

  /** THEY TYPE A NUMBER: what became of that payment, and into the wallet with it where it may. */
  say(who: OwnPayer, raw: string, now: number = Date.now()): OwnReceipt {
    const receipt = raw.trim();
    const ref = normaliseReference(receipt);
    if (ref.length < OWN_LEAST) throw refused('VALIDATION_FAILED', said('refuse.ownReceipt.short'), { field: 'receipt' });
    // The reference they pay with, typed in place of the number they got back: said, and no try is lost on it.
    if (this.funding.list({ payerDid: who.id }).some((f) => normaliseReference(f.reference) === ref)) throw refused('VALIDATION_FAILED', said('refuse.ownReceipt.ourReference'), { field: 'receipt' });
    const kept = this.kept(who, now);
    const before = kept.numbers.find((n) => normaliseReference(n.receipt) === ref);
    const today = new Date(now).toISOString().slice(0, 10);
    const wrong = kept.wrong?.day === today ? kept.wrong.n : 0;
    // Before anything is looked up: past this, a number that is right is not told either.
    if (!before && wrong >= OWN_TRIES) throw refused('RATE_LIMITED', said('refuse.ownReceipt.tomorrow'));

    const typed = before ?? { receipt, at: new Date(now).toISOString() };
    const found = this.settle(who, typed, now);
    const mine = found.state === 'here' || found.state === 'looks' || found.state === 'checking';
    if (found.state === 'here') this.dropPicture(who, typed);
    const numbers = [...kept.numbers.filter((n) => n !== before), ...(found.state === 'here' ? [] : [typed])];
    for (const n of numbers.slice(0, -OWN_AT_A_TIME)) this.dropPicture(who, n);
    this.payers.set(whoOf(who), {
      ...who,
      numbers: numbers.slice(-OWN_AT_A_TIME),
      ...(mine || before ? (kept.wrong ? { wrong: kept.wrong } : {}) : { wrong: { day: today, n: wrong + 1 } }),
    });
    return found.state === 'here' ? { ...found, ...this.feeOf(who, receipt) } : found;
  }

  /** One they typed wrong, taken off, and its picture with it. The count of the day stays. */
  forget(who: OwnPayer, receipt: string, now: number = Date.now()): OwnReceipt[] {
    const kept = this.kept(who, now);
    const gone = this.numberOf(kept, receipt);
    if (gone) {
      this.dropPicture(who, gone);
      this.payers.set(whoOf(who), { ...kept, numbers: kept.numbers.filter((n) => n !== gone) });
    }
    return this.of(who, now);
  }

  /**
   * A PICTURE WITH A NUMBER, or the one that stands there taken off. For whoever of us looks, so only where somebody does: it did not arrive, one of
   * us looks first, or it went to another account. Shown after one of us had looked, it is looked for once more.
   */
  show(who: OwnPayer, receipt: string, photoRef: string | undefined, owner: string, now: number = Date.now()): OwnReceipt[] {
    const kept = this.kept(who, now);
    const typed = this.numberOf(kept, receipt);
    const state = typed ? this.stateOf(who, typed).state : undefined;
    if (!typed || !(state === 'notYet' || state === 'notFound' || state === 'looks' || state === 'other')) throw refused('INVALID_STATE', said('refuse.handCredit.notWaiting'));
    const ref = photoRef?.trim();
    if (ref && ref === typed.picture) return this.of(who, now);
    const link = linkOf(who, typed);
    if (ref) {
      this.media?.requireHeld(ref, owner, link);
      this.media?.adopt(ref, owner, link, 'payment_picture');
      this.media?.keepPaymentPicture(ref, new Date(Date.parse(typed.at) + OWN_LOOK_DAYS * DAY));
    }
    this.dropPicture(who, typed);
    const { picture: _was, looked, ...rest } = typed;
    const next: Typed = { ...rest, ...(ref ? { picture: ref } : looked ? { looked } : {}) };
    this.payers.set(whoOf(who), { ...kept, numbers: kept.numbers.map((n) => (n === typed ? next : n)) });
    return this.of(who, now);
  }

  /** What stands of the numbers they typed. One that is in the wallet no longer does: the bell said so. */
  of(who: OwnPayer, now: number = Date.now()): OwnReceipt[] {
    return this.kept(who, now)
      .numbers.map((n) => this.stateOf(who, n))
      .filter((n) => n.state !== 'here')
      .sort((a, b) => b.at.localeCompare(a.at));
  }

  /* ---------------------------------------------------------------------------------------------- for staff -- */

  /** Typed a day ago or more, or shown with a picture, and nothing came: one of us looks for it on the statement. */
  notHere(now: number = Date.now()): TypedRow[] {
    this.tidy(now);
    return [...this.payers.values()].flatMap((p) => {
      const them = this.nameOf(p);
      if (!them) return [];
      const asked = this.funding.openFor(p.id);
      return this.kept(p, now)
        .numbers.filter((n) => !n.looked && (n.picture || now - Date.parse(n.at) >= OWN_ASK_US_HOURS * 3_600_000) && !this.funding.byReceipt(n.receipt))
        .map((n) => ({
          who: whoOf(p),
          kind: p.kind,
          name: them.name,
          receipt: n.receipt,
          at: n.at,
          currency: asked?.currency ?? currencyForJurisdiction(them.country),
          ...(asked ? { fundingId: asked.fundingId, askedAmount: asked.amount } : {}),
          ...this.pictureShown(n),
        }));
    });
  }

  /** ONE OF US LOOKED, AND IT IS NOT THERE: whoever paid hears it, with what they can do. Should it come after all, it is credited all the same. */
  notOnStatement(who: string, receipt: string, why: NotFoundWhy, by: string, now: number = Date.now()): void {
    const p = payerOf(who);
    const kept = p ? this.kept(p, now) : undefined;
    const typed = kept ? this.numberOf(kept, receipt) : undefined;
    if (!p || !kept || !typed) throw refused('NOT_FOUND', said('refuse.handCredit.notHere'));
    if (typed.looked || this.funding.byReceipt(typed.receipt)) throw refused('INVALID_STATE', said('refuse.handCredit.notWaiting'));
    this.payers.set(who, { ...kept, numbers: kept.numbers.map((n) => (n === typed ? { ...typed, looked: { at: new Date(now).toISOString(), by, why } } : n)) });
    const did = p.kind === 'agent' ? p.id : this.vendors.get(p.id).did;
    if (!did) return;
    void this.notifications
      ?.notify(did, { kind: 'money_in', ...noticeOf(said('ownReceipt.notFound.title'), said(why === 'elsewhere' ? 'ownReceipt.notFound.elsewhere' : 'ownReceipt.notFound.body', { receipt: typed.receipt })), link: '/?go=receipt', tag: `own_receipt:${normaliseReference(typed.receipt)}`, data: {} })
      .catch(() => undefined);
  }

  /** The pictures one of them sent, which their door serves to staff who work with money in their country: with a number, or with what was decided. */
  picturesOf(who: string): string[] {
    const p = payerOf(who);
    if (!p) return [];
    return [...this.kept(p).numbers.flatMap((n) => (n.picture ? [n.picture] : [])), ...this.hand.picturesOf(p)].filter((ref) => this.media?.get(ref)?.status === 'active');
  }

  /** Whose countries' staff it is. */
  countriesOf(who: string): string[] | null {
    const p = payerOf(who);
    const them = p ? this.nameOf(p) : undefined;
    return them ? [them.country] : null;
  }

  /** They closed their account: what they typed and showed goes with it. */
  forgetPayer(who: OwnPayer): void {
    for (const n of this.payers.get(whoOf(who))?.numbers ?? []) this.dropPicture(who, n);
    this.payers.delete(whoOf(who));
    this.hand.forgetPictures(who);
  }

  /* ------------------------------------------------------------------------------------------- */

  /** Without a name, and nothing against it: into the wallet. Else what stands there. */
  private settle(who: OwnPayer, n: Typed, now: number): OwnReceipt {
    const u = this.funding.byReceipt(n.receipt)?.unmatched;
    if (!u || u.appliedAt || u.returnedAt) return this.stateOf(who, n);
    const others = this.whoTyped(n.receipt).some((x) => whoOf(x) !== whoOf(who));
    const became = others ? 'looks' : this.hand.byThePayer(u.id, who, n.receipt, now);
    return { ...this.stateOf(who, n), ...(became === 'here' ? { found: true } : {}) };
  }

  private stateOf(who: OwnPayer, n: Typed): OwnReceipt {
    const own = { receipt: n.receipt, at: n.at, ...this.pictureShown(n) };
    const hit = this.funding.byReceipt(n.receipt);
    if (!hit) return n.looked ? { ...own, state: 'notFound', why: n.looked.why } : { ...own, state: 'notYet' };
    const { unmatched: u, funding: f, held: h } = hit;
    if (f?.status === 'reversed') return { ...own, state: 'back' };
    if (f) return f.payerDid === who.id ? { ...own, state: 'here', ...sumOf(f), ...(f.confirmedAt ? { since: f.confirmedAt } : {}) } : { ...own, state: 'other' };
    if (u) return u.returnedAt ? { ...own, state: 'back' } : { ...own, state: 'looks', amount: u.amount, currency: u.currency };
    if (h?.outcome === 'refused') return { ...own, state: 'refused' };
    return { ...own, state: 'checking', ...(h ? { amount: h.payment.amount, currency: h.payment.currency } : {}) };
  }

  /** What of it did not reach the wallet, as their own register has it: "KES 700 is in your wallet" is not so where 20 of it was the fee. */
  private feeOf(who: OwnPayer, receipt: string): { fee?: number } {
    const entry = this.funding.byReceipt(receipt)?.funding?.entryId;
    const fee = who.kind === 'agent' ? (this.gate?.topUpFeeOf(who.id, entry) ?? 0) : this.vendors.topUpFeeOf(who.id, entry);
    return fee > 0 ? { fee } : {};
  }

  /** A payment came without a name: is it one somebody typed the number of before it was here? */
  private came(u: UnmatchedPayment): void {
    const [who, another] = this.whoTyped(u.providerRef);
    if (!who || another) return;
    try {
      // It is in the wallet and nobody of us had to look: the picture is of no use any more.
      if (this.hand.byThePayer(u.id, who, who.receipt) === 'here') this.withoutPicture(who, who.receipt);
    } catch (e) {
      // It waits for a name as any other does, and whoever typed it stands first in its steps.
      this.log.warn(`a typed receipt did not settle its payment: ${(e as Error).message}`);
    }
  }

  private whoTyped(receipt: string): Array<OwnPayer & { at: string; receipt: string; picture?: string }> {
    const ref = normaliseReference(receipt);
    if (!ref) return [];
    return [...this.payers.values()]
      .flatMap((p) =>
        this.kept(p)
          .numbers.filter((n) => normaliseReference(n.receipt) === ref)
          .map((n) => ({ kind: p.kind, id: p.id, at: n.at, receipt: n.receipt, ...this.pictureShown(n) })),
      )
      .sort((a, b) => a.at.localeCompare(b.at));
  }

  private nameOf(p: OwnPayer): { name: string; country: string } | undefined {
    if (p.kind === 'agent') {
      const shop = this.agents.find(p.id);
      return shop ? { name: shop.shopName, country: countryOfSite(shop) } : undefined;
    }
    const store = this.vendors.has(p.id) ? this.vendors.get(p.id) : undefined;
    return store ? { name: store.name, country: countryOfSite(store) } : undefined;
  }

  private numberOf(kept: PayerNumbers, receipt: string): Typed | undefined {
    const ref = normaliseReference(receipt);
    return kept.numbers.find((n) => normaliseReference(n.receipt) === ref);
  }

  /** The picture, while we have it: one deleted in its time is not shown as one that will not open. */
  private pictureShown(n: Typed): { picture?: string } {
    return n.picture && this.media?.get(n.picture)?.status === 'active' ? { picture: n.picture } : {};
  }

  /** Deleted, unless it went with what one of us decided: that one is kept with the decision (hand-credit.service.ts). */
  private dropPicture(who: OwnPayer, n: Typed): void {
    if (n.picture) this.media?.dropPaymentPicture(n.picture, linkOf(who, n).id);
  }

  private withoutPicture(who: OwnPayer, receipt: string): void {
    const p = this.payers.get(whoOf(who));
    const typed = p ? this.numberOf(p, receipt) : undefined;
    if (!p || !typed?.picture) return;
    this.dropPicture(who, typed);
    const { picture: _gone, ...rest } = typed;
    this.payers.set(whoOf(who), { ...p, numbers: p.numbers.map((n) => (n === typed ? rest : n)) });
  }

  /** What is past its days is forgotten, and how many were wrong on a day that is over. Read for the notices of staff, so it runs by itself. */
  private tidy(now: number): void {
    const today = new Date(now).toISOString().slice(0, 10);
    for (const p of [...this.payers.values()]) {
      const { numbers } = this.kept(p, now);
      const wrong = p.wrong?.day === today ? p.wrong : undefined;
      if (numbers.length === p.numbers.length && wrong === p.wrong) continue;
      for (const n of p.numbers.filter((x) => !numbers.includes(x))) this.dropPicture(p, n);
      if (!numbers.length && !wrong) this.payers.delete(whoOf(p));
      else this.payers.set(whoOf(p), { kind: p.kind, id: p.id, numbers, ...(wrong ? { wrong } : {}) });
    }
  }

  /** The numbers of one of them that are still looked for; what is older is gone. */
  private kept({ kind, id }: OwnPayer, now: number = Date.now()): PayerNumbers {
    const p = this.payers.get(whoOf({ kind, id }));
    if (!p) return { kind, id, numbers: [] };
    return { ...p, numbers: p.numbers.filter((n) => now - Date.parse(n.at) < OWN_LOOK_DAYS * DAY) };
  }
}

const linkOf = (who: OwnPayer, n: Typed): MediaLink => ({ type: 'payment', id: `${whoOf(who)}:${normaliseReference(n.receipt)}` });
const sumOf = (f: Funding): { amount: number; currency: string } => ({ amount: f.confirmedAmount ?? f.amount, currency: f.currency });
