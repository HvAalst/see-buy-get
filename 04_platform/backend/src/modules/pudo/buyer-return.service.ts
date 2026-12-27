import { Injectable, Logger, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PersistentMap, allOrNothing } from '../../foundation/store/persistent-map';
import { AgentService } from './agent.service';
import { MediaService } from './media.service';
import { NotificationService } from './notification.service';
import { ParcelService, parcelCurrency } from './parcel.service';
import { QuoteBookService } from './quote-book.service';
import { RoutingService, type ShipmentQuote } from './routing.service';
import { VendorService } from './vendor.service';
import { SIZE_LIMITS, coverFor, measuredFactor } from './pudo.config';
import type { Agent, Parcel } from './pudo.types';
import { refused } from './notice-words/refuse';
import { day, noticeOf, number, said, type Said } from './notice-words/say';
import type { BuyerReturn, BuyerReturnTerms, BuyerReturnView, CounterReturnDone, CounterReturnView, ReturnPayer, StaffReturnRow, StoreReturnRow } from './buyer-return.types';

/** The days a store has to answer a return asked of it, and a buyer to hand it in once accepted: the EU's fourteen, as common practice. */
export const RETURN_ANSWER_DAYS = 14;
export const RETURN_CODE_DAYS = 14;
/** A store's days for a return where its policy names none: the European right of withdrawal, and the common practice elsewhere. */
export const DEFAULT_RETURN_WINDOW_DAYS = 14;
const DAY_MS = 86_400_000;

/** Who is asking: the buyer, as their account knows them. */
export interface ReturnAsker {
  personDid: string;
  phoneHash: string;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const ymd = (iso: string) => iso.slice(0, 10);

/**
 * 2026-12-15 — A RETURN A BUYER ASKS FOR, END TO END (exceptional-cases E7; the owner's design of 2026-09-06, next-work-returns).
 *
 * WHO AUTHORISES AND WHO ACTS ARE TWO PEOPLE, and that is the shape of the whole service: the store consents because it decides on
 * its own goods and, where its policy says so, pays; the buyer acts because the goods are in their hands. The store's "yes" is a
 * promise with a price and a clock — the way back priced from the parcel's own stamped facts (the same box: its measures, weight,
 * declared value; never re-measured) and that price held for days, not a checkout's hour — and the buyer's code spends it once.
 *
 * Checked at ACCEPT, not only at the counter: a store that pays is refused its "yes" while its balance is short, so a person is not
 * sent to a counter to be turned away. Billed at the counter, when the return is made (QuoteBookService's held price, billed as any
 * store's parcel is; or the buyer's cash, taken as any person's booking is).
 *
 * WHAT THIS IS NOT: a refund. The goods' money is between the buyer and the store; nothing here takes, holds or moves it.
 *
 * Kept apart from ReturnService (the uncollected parcel offered back to its store), whose pieces this reads and never changes.
 */
@Injectable()
export class BuyerReturnService {
  private readonly logger = new Logger(BuyerReturnService.name);
  private readonly returns = new PersistentMap<string, BuyerReturn>('pudo-buyer-returns');

  constructor(
    private readonly parcels: ParcelService,
    private readonly vendors: VendorService,
    private readonly agents: AgentService,
    private readonly routing: RoutingService,
    private readonly quotes: QuoteBookService,
    private readonly media: MediaService,
    @Optional() private readonly notifications?: NotificationService,
  ) {}

  /* ------------------------------------------------------------------ the buyer -- */

  /** Whether this collected parcel may be asked back now, and on what terms. Its receiver only; anybody else is told it does not exist. */
  terms(parcelId: string, who: ReturnAsker, now: number = Date.now()): BuyerReturnTerms {
    const parcel = this.parcels.requireReceiver(parcelId, who);
    const current = this.latestFor(parcel.parcelId, now);
    if (!parcel.vendorId || !this.vendors.has(parcel.vendorId)) return { can: 'no' };
    const vendor = this.vendors.get(parcel.vendorId);
    const view = current ? this.buyerView(current) : undefined;
    if (current && current.state !== 'lapsed') return { can: 'asked', storeName: vendor.name, paidBy: current.paidBy, current: view };
    const collectedAt = this.collectedAt(parcel);
    if (parcel.status !== 'Delivered' || !collectedAt) return { can: 'no', storeName: vendor.name, ...(view ? { current: view } : {}) };
    const windowDays = vendor.shippingPolicy?.returnWindowDays ?? DEFAULT_RETURN_WINDOW_DAYS;
    const paidBy: ReturnPayer = vendor.shippingPolicy?.returnsPaidBy ?? 'vendor';
    if (windowDays === 0) return { can: 'none', storeName: vendor.name, windowDays };
    const windowEndsAt = new Date(Date.parse(collectedAt) + windowDays * DAY_MS).toISOString();
    const shop = parcel.destAgentDid ? this.agents.find(parcel.destAgentDid) : undefined;
    const base = { storeName: vendor.name, paidBy, windowDays, windowEndsAt, ...(shop ? { shop: { did: shop.did, name: shop.shopName } } : {}), ...(view ? { current: view } : {}) };
    return { can: Date.parse(windowEndsAt) < now ? 'closed' : 'yes', ...base };
  }

  /** The buyer asks. Every refusal comes before anything is written; the store is told (its bell, its system) once it is kept. */
  ask(parcelId: string, who: ReturnAsker, input: { reason: string; photoRefs?: string[]; fromShopDid?: string }, now: number = Date.now()): BuyerReturnView {
    const terms = this.terms(parcelId, who, now);
    const parcel = this.parcels.get(parcelId);
    const store = terms.storeName ?? '';
    if (terms.can === 'no') throw refused('INVALID_STATE', said(parcel.vendorId ? 'refuse.buyerReturn.notCollected' : 'refuse.buyerReturn.notAStoreOrder'));
    if (terms.can === 'asked') throw refused('INVALID_STATE', said('refuse.buyerReturn.alreadyAsked'));
    if (terms.can === 'none') throw refused('FORBIDDEN', said('refuse.buyerReturn.storeTakesNone', { store }));
    if (terms.can === 'closed') {
      const collected = this.collectedAt(parcel)!;
      throw refused('WINDOW_EXPIRED', said('refuse.buyerReturn.windowClosed', { store, days: terms.windowDays, day: day(ymd(collected), ymd(collected)) }));
    }
    const reason = (input.reason ?? '').trim().replace(/\s+/g, ' ').slice(0, 500);
    if (reason.length < 3) throw refused('FIELD_REQUIRED', said('refuse.buyerReturn.reasonNeeded'), { field: 'reason' });
    const photos = [...new Set((input.photoRefs ?? []).map((p) => p.trim()).filter(Boolean))];
    if (photos.length > 3) throw refused('INVALID_INPUT', said('refuse.buyerReturn.tooManyPhotos'), { field: 'photoRefs' });
    // Their own photos, of this parcel alone, held by us — asked before anything is written (round 31).
    for (const ref of photos) this.media.requireHeld(ref, who.personDid, { type: 'parcel', id: parcel.parcelId }, 'photoRefs');
    const from = this.shopThatTakes(input.fromShopDid?.trim() || parcel.destAgentDid, now);

    const record: BuyerReturn = {
      returnId: `brt_${randomBytes(8).toString('hex')}`,
      parcelId: parcel.parcelId,
      vendorId: parcel.vendorId!,
      country: this.countryOfParcel(parcel),
      buyerPersonDid: who.personDid,
      buyerPhoneHash: who.phoneHash,
      reason,
      photoRefs: photos,
      fromAgentDid: from.did,
      paidBy: terms.paidBy ?? 'vendor',
      askedAt: new Date(now).toISOString(),
      windowEndsAt: terms.windowEndsAt!,
      state: 'asked',
    };
    allOrNothing(() => {
      this.returns.set(record.returnId, record);
      for (const ref of photos) this.media.adopt(ref, who.personDid, { type: 'parcel', id: parcel.parcelId }, 'pod');
    });
    this.media.anchorParcelTerminal(parcel.parcelId);
    const vendor = this.vendors.get(record.vendorId);
    this.tell(vendor.did, 'return_asked', said('buyerReturn.asked.title', { parcel: parcel.parcelId }), said('buyerReturn.asked.body', { reason, who: said(record.paidBy === 'buyer' ? 'buyerReturn.asked.buyerPays' : 'buyerReturn.asked.storePays') }), '/?go=orders', record);
    this.vendors.notify(record.vendorId, 'return.requested', this.hookBody(record));
    return this.buyerView(record);
  }

  /** The buyer's own return of this parcel, as it stands. */
  mine(parcelId: string, who: ReturnAsker, now: number = Date.now()): BuyerReturnTerms {
    return this.terms(parcelId, who, now);
  }

  /* ------------------------------------------------------------------ the store -- */

  /** Every return asked of this store, newest first: the ones waiting for its answer first. */
  forStore(vendorId: string, now: number = Date.now()): StoreReturnRow[] {
    return [...this.returns.values()]
      .filter((r) => r.vendorId === vendorId)
      .map((r) => this.lapse(r, now))
      .sort((a, b) => Number(b.state === 'asked') - Number(a.state === 'asked') || b.askedAt.localeCompare(a.askedAt))
      .map((r) => this.storeRow(r));
  }

  /**
   * The store says yes. The way back is priced now, from the parcel's stamped facts, and the price held for the buyer's code; a store
   * that pays is refused while its balance is short of it — while it can still top up, not when the buyer stands at a counter.
   */
  accept(returnId: string, vendorId: string, by: string, input: { backTo?: string } = {}, now: number = Date.now()): StoreReturnRow {
    const r = this.requireWaiting(returnId, vendorId, now);
    const parcel = this.parcels.get(r.parcelId);
    const vendor = this.vendors.get(vendorId);
    // The return is addressed to the store: a parcel coming back to nobody who can be reached waits at a shop for nobody.
    if (!vendor.contactMobile) throw refused('INVALID_STATE', said('refuse.buyerReturn.storeHasNoPhone'));
    const toDid = input.backTo?.trim() || parcel.originAgentDid;
    if (!toDid) throw refused('FIELD_REQUIRED', said('refuse.buyerReturn.backToNeeded'), { field: 'backTo' });
    const to = this.shopThatTakes(toDid, now);
    const from = this.shopThatTakes(r.fromAgentDid, now);
    const quote = this.quoteBack(parcel, from, to, r.paidBy, vendorId);
    const premium = r.paidBy === 'vendor' ? coverFor({ declaredValue: parcel.declaredValue, ...quote.insurance }).premium : 0;
    const amount = round2(quote.locked.gross + premium);
    if (r.paidBy === 'vendor' && this.vendors.balanceOf(vendorId) + 1e-9 < amount) {
      throw refused('WALLET_INSUFFICIENT', said('refuse.buyerReturn.topUpFirst', { amount: number(amount.toFixed(2), amount, 2), currency: quote.currency }));
    }
    const held = this.quotes.hold(
      { vendorId, mode: 'live', quote, fromPointId: from.did, toPointId: to.did, size: parcel.size, weightKg: parcel.weightKg, dimensionsCm: parcel.dimensionsCm, holdForMs: RETURN_CODE_DAYS * DAY_MS },
      now,
    );
    Object.assign(r, {
      state: 'accepted',
      decidedAt: new Date(now).toISOString(),
      decidedBy: by,
      toAgentDid: to.did,
      quoteId: held.quoteId,
      price: { amount, currency: quote.currency },
      ...(premium > 0 ? { premium } : {}),
      // Unguessable, good once, and only at the shop named: what the buyer shows at the counter.
      code: `RET-${randomBytes(5).toString('hex').toUpperCase()}`,
      codeUntil: held.expiresAt,
    } satisfies Partial<BuyerReturn>);
    this.returns.set(r.returnId, r);
    this.tell(
      r.buyerPersonDid,
      'return_answered',
      said('buyerReturn.accepted.title', { store: vendor.name }),
      said('buyerReturn.accepted.body', { shop: from.shopName, day: day(ymd(r.codeUntil!), ymd(r.codeUntil!)), pay: said(r.paidBy === 'buyer' ? 'buyerReturn.accepted.youPay' : 'buyerReturn.accepted.storePays') }),
      `/?parcel=${encodeURIComponent(r.parcelId)}`,
      r,
    );
    this.vendors.notify(vendorId, 'return.accepted', this.hookBody(r));
    return this.storeRow(r);
  }

  /** The store says no, and why: the buyer reads it. The goods stay the buyer's; nothing else changes. */
  decline(returnId: string, vendorId: string, by: string, reason: string, now: number = Date.now()): StoreReturnRow {
    const r = this.requireWaiting(returnId, vendorId, now);
    const why = (reason ?? '').trim().replace(/\s+/g, ' ').slice(0, 300);
    if (why.length < 3) throw refused('FIELD_REQUIRED', said('refuse.buyerReturn.declineReasonNeeded'), { field: 'reason' });
    Object.assign(r, { state: 'declined', decidedAt: new Date(now).toISOString(), decidedBy: by, declineReason: why } satisfies Partial<BuyerReturn>);
    this.returns.set(r.returnId, r);
    const vendor = this.vendors.get(vendorId);
    this.tell(r.buyerPersonDid, 'return_answered', said('buyerReturn.declined.title', { store: vendor.name }), said('buyerReturn.declined.body', { reason: why }), `/?parcel=${encodeURIComponent(r.parcelId)}`, r);
    this.vendors.notify(vendorId, 'return.declined', this.hookBody(r));
    return this.storeRow(r);
  }

  /** One of the buyer's photos of a return asked of this store, for the store to judge it by: only those, only its own returns. */
  storePhoto(returnId: string, vendorId: string, mediaId: string): string {
    const r = this.returns.get(returnId);
    if (!r || r.vendorId !== vendorId || !r.photoRefs.includes(mediaId)) throw refused('NOT_FOUND', said('refuse.media.noSuchMedia'));
    return mediaId;
  }

  /* ------------------------------------------------------------------ the counter -- */

  /** What the counter reads of a code before it takes anything in: whose, where it goes, and the cash to take where the buyer pays. */
  atCounter(code: string, agentDid: string, now: number = Date.now()): CounterReturnView {
    const r = this.usable(code, agentDid, now);
    const parcel = this.parcels.get(r.parcelId);
    return {
      returnId: r.returnId,
      storeName: this.vendors.get(r.vendorId).name,
      toShop: this.agents.find(r.toAgentDid!)?.shopName ?? '',
      size: parcel.size,
      weightKg: parcel.weightKg,
      fragile: Boolean(parcel.fragile),
      paidBy: r.paidBy,
      ...(r.paidBy === 'buyer' ? { cashDue: r.price!.amount } : {}),
      currency: r.price!.currency,
      codeUntil: r.codeUntil!,
    };
  }

  /** 2026-12-27 — what the buyer pays here for the way back, for a payment by phone or QR code asked before it is taken in. */
  toPay(code: string, agentDid: string, now: number = Date.now()): { ref: string; amount: number; currency: string } {
    const r = this.usable(code, agentDid, now);
    if (r.paidBy !== 'buyer') throw refused('INVALID_STATE', said('refuse.counterPay.nothingToPay', { parcelId: r.code! }));
    return { ref: r.code!, amount: r.price!.amount, currency: r.price!.currency };
  }

  /**
   * The buyer hands it in. The return is made from the held price and taken in by this counter as one act: billed to the store, or
   * the buyer's cash taken as any booking's is — or, 2026-12-27, paid by phone or QR code at this counter (`paymentId`). Refused, nothing of it is kept — no parcel, no bill, the code still good.
   */
  takeIn(code: string, agentDid: string, photoRef: string, now: number = Date.now(), paymentId?: string): CounterReturnDone {
    const r = this.usable(code, agentDid, now);
    if (!photoRef?.trim()) throw refused('PHOTO_REQUIRED', said('refuse.buyerReturn.photoNeeded'), { field: 'photoRef' });
    if (!this.media.mayAdopt(photoRef.trim(), agentDid)) throw refused('PHOTO_REQUIRED', said('refuse.media.weDoNotHoldThat'), { field: 'photoRef' });
    const held = this.quotes.require(r.quoteId!, r.vendorId, 'live', now);
    const original = this.parcels.get(r.parcelId);
    const vendor = this.vendors.get(r.vendorId);
    if (r.paidBy === 'vendor' && this.vendors.balanceOf(r.vendorId) + 1e-9 < r.price!.amount) {
      this.storeShort(r, vendor.did);
      throw refused('WALLET_INSUFFICIENT', said('refuse.buyerReturn.storeShort'));
    }
    const at = new Date(now).toISOString();
    const taken = allOrNothing(() => {
      let made: Parcel;
      if (r.paidBy === 'vendor') {
        const minted = this.parcels.createInbound({
          vendorId: r.vendorId,
          externalOrderId: original.externalOrderId,
          originAgentDid: held.fromPointId,
          destAgentDid: held.toPointId,
          // The store collects its own goods again: its own number, never the buyer's.
          buyerMobile: vendor.contactMobile!,
          // THE SAME BOX: copied, never re-measured, its photo the first leg's.
          size: original.size,
          dimensionsCm: original.dimensionsCm,
          weightKg: original.weightKg,
          declaredValue: original.declaredValue,
          contentPhotoRef: original.contentPhotoRef ?? 'return',
          photoOfParcel: original.parcelId,
          fragile: original.fragile,
          natureCode: original.natureCode,
          items: original.items,
          shippingPolicy: vendor.shippingPolicy,
          routeMode: 'locked',
          quote: held.quote,
        });
        // Billed at the held price as it was made; short since the check above, the whole act is put back.
        if (!minted.paid) throw refused('WALLET_INSUFFICIENT', said('refuse.buyerReturn.storeShort'));
        made = minted.parcel;
      } else {
        made = this.parcels.createConsumerSend({
          senderPersonDid: r.buyerPersonDid,
          senderPhoneHash: r.buyerPhoneHash,
          receiverMobile: vendor.contactMobile!,
          originAgentDid: held.fromPointId,
          destAgentDid: held.toPointId,
          dimensionsCm: original.dimensionsCm ?? this.measuresOf(original),
          weightKg: original.weightKg,
          fragile: original.fragile,
          natureCode: original.natureCode,
          quote: held.quote,
        }).parcel;
      }
      this.parcels.markBuyerReturn(made.parcelId, { personDid: r.buyerPersonDid, returnOf: r.parcelId, returnId: r.returnId });
      const inHand = r.paidBy === 'vendor' ? this.parcels.intakeInbound(made.parcelId, agentDid, false, undefined, { photoRef: photoRef.trim() }) : this.parcels.intakeConsumerSend(made.parcelId, agentDid, photoRef.trim(), undefined, undefined, paymentId ? { paymentId, paidAs: { for: 'buyer_return', ref: r.code! } } : {});
      this.quotes.markRedeemed(held.quoteId, inHand.parcelId);
      Object.assign(r, { state: 'handed_in', returnParcelId: inHand.parcelId, handedInAt: at, handedInBy: agentDid } satisfies Partial<BuyerReturn>);
      this.returns.set(r.returnId, r);
      return inHand;
    });
    const shop = this.agents.get(agentDid);
    this.tell(r.buyerPersonDid, 'return_answered', said('buyerReturn.handedIn.title', { store: vendor.name }), said('buyerReturn.handedIn.body', { shop: shop.shopName, parcel: taken.parcelId }), `/?parcel=${encodeURIComponent(taken.parcelId)}`, r);
    this.vendors.notify(r.vendorId, 'return.handed_in', this.hookBody(r));
    return {
      returnId: r.returnId,
      parcelId: taken.parcelId,
      ...(r.paidBy === 'buyer' && !taken.paidAtCounter ? { cashTaken: taken.shipmentCost ?? r.price!.amount } : {}),
      currency: parcelCurrency(taken),
      ...(taken.label ? { label: taken.label } : {}),
    };
  }

  /* ------------------------------------------------------------------ staff -- */

  /** Every return, for support: each row in its parcel's country (the staff interceptor shows each where it is the reader's). */
  forStaff(now: number = Date.now()): StaffReturnRow[] {
    return [...this.returns.values()]
      .map((r) => this.lapse(r, now))
      .sort((a, b) => b.askedAt.localeCompare(a.askedAt))
      .map((r) => ({
        returnId: r.returnId,
        parcelId: r.parcelId,
        country: r.country,
        storeName: this.vendors.has(r.vendorId) ? this.vendors.get(r.vendorId).name : r.vendorId,
        state: r.state,
        paidBy: r.paidBy,
        askedAt: r.askedAt,
        reason: r.reason,
        photoCount: r.photoRefs.length,
        // 2026-12-16 — the photos still kept, opened through support's own door to them (StaffPicturesController.buyerReturnPhoto).
        photoRefs: this.staffPhotos(r.returnId),
        ...(r.decidedAt ? { decidedAt: r.decidedAt } : {}),
        ...(r.declineReason ? { declineReason: r.declineReason } : {}),
        ...(r.codeUntil && r.state === 'accepted' ? { codeUntil: r.codeUntil } : {}),
        ...(r.returnParcelId ? { returnParcelId: r.returnParcelId, handedInAt: r.handedInAt } : {}),
      }));
  }

  /**
   * 2026-12-16 — THE BUYER'S PHOTOS OF A RETURN, for support's own door to them (StaffPicturesController.buyerReturnPhoto): the photos
   * the buyer added when asking, while they are kept (deleted 90 days after the return was asked for, with the parcel's other proof).
   * A lasting record of what the buyer said, as a claim's evidence is: support answer the buyer or the store from it, whatever the
   * store decided, and decide nothing on it. Only this return's own; none for a return that does not exist.
   */
  staffPhotos(returnId: string): string[] {
    const r = this.returns.get(String(returnId ?? '').trim());
    return r ? r.photoRefs.filter((ref) => Boolean(this.media.get(ref))) : [];
  }

  /** 2026-12-16 — the country a return is read in by staff (its parcel's), or null where there is no such return. */
  countryOf(returnId: string): string | null {
    const r = this.returns.get(String(returnId ?? '').trim());
    return r ? r.country : null;
  }

  /** For the tests and the store API: one return as kept. */
  get(returnId: string): BuyerReturn | undefined {
    return this.returns.get(returnId);
  }

  /* ------------------------------------------------------------------ inside -- */

  /** A code at this counter, still good — or why not, said to the counter. */
  private usable(code: string, agentDid: string, now: number): BuyerReturn {
    const c = (code ?? '').trim().toUpperCase();
    const r = c ? [...this.returns.values()].find((x) => x.code === c) : undefined;
    if (!r) throw refused('NOT_FOUND', said('refuse.buyerReturn.noSuchCode'));
    this.lapse(r, now);
    if (r.state === 'handed_in') throw refused('INVALID_STATE', said('refuse.buyerReturn.codeUsed', { parcel: r.returnParcelId }));
    if (r.state === 'lapsed') throw refused('WINDOW_EXPIRED', said('refuse.buyerReturn.codeLapsed', { day: day(ymd(r.codeUntil!), ymd(r.codeUntil!)) }));
    if (r.state !== 'accepted') throw refused('NOT_FOUND', said('refuse.buyerReturn.noSuchCode'));
    if (r.fromAgentDid !== agentDid) throw refused('WRONG_PUDO', said('refuse.buyerReturn.wrongShop', { shop: this.agents.find(r.fromAgentDid)?.shopName ?? r.fromAgentDid }));
    return r;
  }

  /** A return of this store's still waiting for its answer. Another store's is one that does not exist. */
  private requireWaiting(returnId: string, vendorId: string, now: number): BuyerReturn {
    const r = this.returns.get(returnId);
    if (!r || r.vendorId !== vendorId) throw refused('NOT_FOUND', said('refuse.buyerReturn.notFound'));
    this.lapse(r, now);
    if (r.state !== 'asked') throw refused('INVALID_STATE', said('refuse.buyerReturn.notWaiting'));
    return r;
  }

  /** Lapsed as it is read: unanswered in the store's days, or accepted and not handed in before its code ran out. */
  private lapse(r: BuyerReturn, now: number): BuyerReturn {
    const unanswered = r.state === 'asked' && Date.parse(r.askedAt) + RETURN_ANSWER_DAYS * DAY_MS <= now;
    const unused = r.state === 'accepted' && r.codeUntil != null && Date.parse(r.codeUntil) <= now;
    if (unanswered || unused) {
      r.state = 'lapsed';
      this.returns.set(r.returnId, r);
    }
    return r;
  }

  private latestFor(parcelId: string, now: number): BuyerReturn | undefined {
    return [...this.returns.values()]
      .filter((r) => r.parcelId === parcelId)
      .map((r) => this.lapse(r, now))
      .sort((a, b) => b.askedAt.localeCompare(a.askedAt))[0];
  }

  /** When the buyer collected it: the moment it was handed over, else its last step to Delivered. */
  private collectedAt(p: Parcel): string | undefined {
    return p.deliveredAt ?? [...p.scans].reverse().find((s) => s.status === 'Delivered')?.at;
  }

  private countryOfParcel(p: Parcel): string {
    const shop = p.destAgentDid ? this.agents.find(p.destAgentDid) : undefined;
    return shop ? this.agents.countryOf(shop) : this.vendors.get(p.vendorId!).country;
  }

  /** A shop that takes parcels now, by its id — or why not. */
  private shopThatTakes(did: string | undefined, now: number): Agent {
    const shop = did ? this.agents.find(did) : undefined;
    if (!shop) throw refused('NOT_FOUND', said('refuse.buyerReturn.noSuchShop'));
    try {
      this.agents.assertNamedAtMint(shop.did, now);
    } catch {
      throw refused('INVALID_STATE', said('refuse.buyerReturn.shopNotTaking', { shop: shop.shopName }));
    }
    return shop;
  }

  /** The way back, priced as the one who pays would be: a store's parcel, or a person's own at a counter. One country only. */
  private quoteBack(parcel: Parcel, from: Agent, to: Agent, paidBy: ReturnPayer, vendorId: string): ShipmentQuote {
    const measured = parcel.dimensionsCm ? measuredFactor({ ...parcel.dimensionsCm, kg: parcel.weightKg }) : undefined;
    let quote: ShipmentQuote;
    try {
      quote = this.routing.quoteShipment(from.did, to.did, parcel.size, measured, {
        kg: parcel.weightKg,
        fragile: parcel.fragile,
        dims: parcel.dimensionsCm ?? (paidBy === 'buyer' ? this.measuresOf(parcel) : undefined),
        ...(paidBy === 'buyer' ? { consumer: true } : { vendorId, replan: true }),
      });
    } catch {
      throw refused('INVALID_STATE', said('refuse.buyerReturn.noWayBack', { from: from.shopName, to: to.shopName }));
    }
    // Across a border the goods go back under a declaration of their own (returned goods), which no counter here writes yet.
    if (quote.crossesBorder || quote.withinUnion) throw refused('FORBIDDEN', said('refuse.buyerReturn.acrossBorder'));
    return quote;
  }

  /** A box measured by its size where the store gave no measures: the largest its size holds, so it is never under-said. */
  private measuresOf(p: Parcel): { l: number; w: number; h: number } {
    const lim = SIZE_LIMITS.find((s) => s.size === p.size) ?? SIZE_LIMITS[1];
    return { l: lim.maxCm[0], w: lim.maxCm[1], h: lim.maxCm[2] };
  }

  /** The store is told its balance turned a buyer away, so it can top up and the buyer try again with the same code. */
  private storeShort(r: BuyerReturn, storeDid: string): void {
    const amount = r.price!.amount;
    this.tell(storeDid, 'return_asked', said('buyerReturn.storeShort.title'), said('buyerReturn.storeShort.body', { parcel: r.parcelId, amount: number(amount.toFixed(2), amount, 2), currency: r.price!.currency }), '/?go=orders', r);
  }

  private tell(to: string, kind: 'return_asked' | 'return_answered', title: Said, body: Said, link: string, r: BuyerReturn): void {
    void this.notifications
      ?.notify(to, { kind, ...noticeOf(title, body), link, tag: `buyer-return:${r.returnId}:${r.state}`, data: { returnId: r.returnId, parcelId: r.parcelId } })
      .catch((err: Error) => this.logger.warn(`return notice not sent: ${err.message}`));
  }

  /** What the store's own system hears: the return, its state, why, and where it stands. Never the buyer's number or code. */
  private hookBody(r: BuyerReturn): Record<string, unknown> {
    const p = this.parcels.get(r.parcelId);
    return {
      returnId: r.returnId,
      parcelId: r.parcelId,
      externalOrderId: p.externalOrderId,
      state: r.state,
      reason: r.reason,
      paidBy: r.paidBy,
      askedAt: r.askedAt,
      ...(r.declineReason ? { declineReason: r.declineReason } : {}),
      ...(r.price ? { price: r.price } : {}),
      ...(r.returnParcelId ? { returnParcelId: r.returnParcelId, handedInAt: r.handedInAt } : {}),
    };
  }

  private buyerView(r: BuyerReturn): BuyerReturnView {
    const store = this.vendors.has(r.vendorId) ? this.vendors.get(r.vendorId).name : '';
    return {
      returnId: r.returnId,
      parcelId: r.parcelId,
      state: r.state,
      storeName: store,
      reason: r.reason,
      photoCount: r.photoRefs.length,
      paidBy: r.paidBy,
      askedAt: r.askedAt,
      fromShop: this.agents.find(r.fromAgentDid)?.shopName ?? '',
      ...(r.decidedAt ? { decidedAt: r.decidedAt } : {}),
      ...(r.declineReason ? { declineReason: r.declineReason } : {}),
      ...(r.toAgentDid ? { toShop: this.agents.find(r.toAgentDid)?.shopName ?? '' } : {}),
      // What the buyer pays, and only where they pay: a store's own price for its return is the store's to know.
      ...(r.paidBy === 'buyer' && r.price ? { price: r.price } : {}),
      ...(r.state === 'accepted' ? { code: r.code, codeUntil: r.codeUntil } : {}),
      ...(r.returnParcelId ? { returnParcelId: r.returnParcelId, handedInAt: r.handedInAt } : {}),
    };
  }

  private storeRow(r: BuyerReturn): StoreReturnRow {
    const p = this.parcels.get(r.parcelId);
    const back = p.originAgentDid ? this.agents.find(p.originAgentDid) : undefined;
    return {
      returnId: r.returnId,
      parcelId: r.parcelId,
      ...(p.externalOrderId ? { externalOrderId: p.externalOrderId } : {}),
      state: r.state,
      reason: r.reason,
      photoRefs: r.photoRefs,
      paidBy: r.paidBy,
      askedAt: r.askedAt,
      fromShop: this.agents.find(r.fromAgentDid)?.shopName ?? '',
      ...(back ? { backTo: { did: back.did, name: back.shopName } } : {}),
      ...(r.decidedAt ? { decidedAt: r.decidedAt, decidedBy: r.decidedBy } : {}),
      ...(r.declineReason ? { declineReason: r.declineReason } : {}),
      ...(r.toAgentDid ? { toShop: this.agents.find(r.toAgentDid)?.shopName ?? '' } : {}),
      ...(r.price ? { price: r.price } : {}),
      ...(r.premium ? { premium: r.premium } : {}),
      ...(r.state === 'accepted' ? { codeUntil: r.codeUntil } : {}),
      ...(r.returnParcelId ? { returnParcelId: r.returnParcelId, handedInAt: r.handedInAt } : {}),
    };
  }
}
