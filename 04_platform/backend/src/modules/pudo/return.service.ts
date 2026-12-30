import { Injectable, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { soldBy } from './bought-by';
import { ParcelService, parcelCurrency } from './parcel.service';
import { VendorService } from './vendor.service';
import { RoutingService } from './routing.service';
import { ShelfService } from './shelf.service';
import { WalletGateService } from './wallet-gate.service';
import { RETURN_OFFER_TTL_H, measuredFactor } from './pudo.config';
import { Parcel, ReturnOffer } from './pudo.types';
import { AgentService } from './agent.service';
import { returnToSenderOn, senderPaysHoldingOn } from './country-checklist';
import { addedHolding } from './fact-days';
import { refused } from './notice-words/refuse';
import { number, said } from './notice-words/say';
import { codeSaid } from './notice-words/codes';

/**
 * Getting a stranded parcel home.
 *
 * A parcel nobody collects used to have nowhere to go. It now has an exit, and this is the half that
 * decides whether anybody wants to pay for it.
 *
 * THE THING THAT SHAPES ALL OF THIS: the buyer paid for the goods, so the goods are the BUYER'S — sender
 * owns the shipment, receiver owns the goods, and COD is zero by construction so a store order is always
 * pre-paid by the time it reaches a shelf. A store therefore cannot abandon it, keep it, or dispose of it;
 * you cannot abandon what you do not own. What a store CAN do is offer to pay for its journey back. That
 * is the entire scope of this service, and the reason a decline leaves the parcel exactly where it was
 * rather than resolving anything.
 *
 * THE BUYER IS NOT IN THIS FLOW, and that is not an omission. For an uncollected parcel the goods never
 * left the network's custody: they are on a shop's shelf, so the return is one more leg between two nodes
 * and needs nobody to carry anything anywhere. A return the BUYER requests — where they have the goods at
 * home — is a different flow, and it is the one where a store's acceptance has to grant somebody else the
 * right to mint.
 */
@Injectable()
export class ReturnService {
  private readonly offers = new PersistentMap<string, ReturnOffer>('pudo-return-offers');

  constructor(
    private readonly parcels: ParcelService,
    private readonly vendors: VendorService,
    private readonly routing: RoutingService,
    private readonly shelf: ShelfService,
    private readonly gate: WalletGateService,
    // 2026-12-15 — the country of the shop holding a parcel, whose rule switches the offers on (E7). Optional so the specs that
    // build this by hand keep working: without it no country is known, and no offer is swept.
    @Optional() private readonly agents?: AgentService,
  ) {}

  /**
   * Offer every store the returns it might want, for parcels that have been stranded long enough.
   *
   * A sweep rather than a reaction, for the same reason the uncollected reminder is one: nothing HAPPENS
   * when a parcel is not collected, so there is no event to hang this on.
   *
   * Idempotent per parcel — a stranded parcel accumulates one offer, not one per sweep. A store that
   * declined is not asked again either: they answered, and asking again is nagging somebody to change
   * their mind about their own money.
   */
  sweep(now: number = Date.now()): ReturnOffer[] {
    const raised: ReturnOffer[] = [];
    // 'Unclaimed' rather than an arithmetic re-derivation of the same window. The status IS the fact
    // that nobody came; asking a store about a parcel the network has not yet admitted is stranded would
    // put two different answers to one question in front of two different people.
    for (const parcel of this.parcels.list({ status: 'Unclaimed' })) {
      // 2026-12-18 (L20) — a store's parcel, or a person's: a person who sent it is offered it back too (offerToSender).
      if (!parcel.vendorId && !parcel.senderPhoneHash) continue;
      // 2026-12-15 — SWITCHED ON PER COUNTRY (the owner, E7). 2026-12-18 (L20) — on wherever the country of the shop holding it has not
      // turned it off on its tick list (offersOn): going back to its sender is no disposal, so it does not wait for the country's rule.
      if (!this.offersOn(parcel)) continue;
      // A parcel its receiver gave up, or never answered about, is offered back too (E7): given up is not destroyed, and a store
      // standing ready to pay for the journey home outranks the staff list (UnclaimedService.awaitingDisposal waits for its answer).
      if (this.offersFor(parcel.parcelId).length) continue; // asked once
      const offer = this.offerFor(parcel.parcelId, now);
      if (offer) raised.push(offer);
    }
    return raised;
  }

  /**
   * 2026-12-15 — whether offers are on where this parcel waits (E7). 2026-12-18 (L20; the owner: "build as per the common practice, but
   * … let the rules be turned on or off by country staff") — the couriers' practice: goods nobody collects go back to their sender, never
   * abandoned. So on in the country of the shop holding it unless its rule for unclaimed goods turned `returnToSender` off — a country
   * with no rule confirmed yet included (one function, country-checklist.ts returnToSenderOn). The store decides on each, and pays.
   */
  offersOn(parcel: Parcel): boolean {
    const shop = parcel.destAgentDid ? this.agents?.find(parcel.destAgentDid) : undefined;
    return Boolean(shop && returnToSenderOn(this.agents!.countryOf(shop)));
  }

  /**
   * Build the offer for one stranded parcel, or nothing.
   *
   * Nothing, silently, is the common answer: a store that has declared no threshold has agreed to be
   * billed for nothing, and goods worth less than the journey home are not worth the journey home. Both
   * are ordinary outcomes rather than errors — this runs over the whole shelf on a timer.
   */
  offerFor(parcelId: string, now: number = Date.now()): ReturnOffer | null {
    const parcel = this.parcels.get(parcelId);
    if (parcel.status !== 'Unclaimed') return null;
    if (!parcel.vendorId) return this.offerToSender(parcel, now);
    if (!parcel.destAgentDid) return null;
    // Back to the shop it started from. A parcel that began at a store's own dock has no origin SHOP to
    // return to, and inventing one would send somebody's goods to a place nobody chose — left for the
    // dock-return case rather than guessed at.
    const toAgentDid = parcel.originAgentDid;
    if (!toAgentDid) return null;

    const vendor = this.vendors.get(parcel.vendorId);
    // A store the network cannot reach cannot be the receiver of anything: the parcel would arrive at a
    // shop with nobody expecting it, which is the situation this whole feature exists to end.
    if (!vendor.contactMobile) return null;
    const threshold = vendor.shippingPolicy?.recoverAboveValue;
    // Undefined is not zero. A store that has said nothing has not agreed to be billed for anything;
    // a store that typed 0 has said "always ask me", which is a different sentence and a real one.
    if (threshold == null) return null;

    // What the goods are worth. `declaredValue` where the store declared one, else what the buyer paid —
    // and a parcel with neither tells us nothing about whether it is worth recovering.
    const declaredValue = parcel.declaredValue ?? parcel.subtotal;
    if (declaredValue == null) return null;
    if (declaredValue <= threshold) return null;

    // THE JOURNEY HOME IS NOT THE JOURNEY OUT. A corridor runs in a direction, so a route that carried
    // this parcel here may not carry it back — and an unroutable one must be silence, not an exception.
    // This runs over the whole shelf on a timer: one parcel that cannot get home would otherwise take
    // every parcel behind it down with it, and the sweep would look like it was working.
    let quote;
    try {
      quote = this.routing.quoteShipment(
        parcel.destAgentDid,
        toAgentDid,
        parcel.size,
        parcel.dimensionsCm ? measuredFactor({ ...parcel.dimensionsCm, kg: parcel.weightKg }) : undefined,
        { kg: parcel.weightKg, fragile: parcel.fragile, dims: parcel.dimensionsCm, replan: true },
      );
    } catch {
      return null; // nowhere to send it back through — offering a return we cannot perform is worse than none
    }
    // The shelf's half in the store's own money, beside the journey's. With no rate between the two moneys today there
    // is no figure the store could be held to, so no offer — as with a journey that cannot be routed.
    // 2026-12-18 — with the days it stands for and a day's rate, as the offer to a person carries them: one rule for both.
    const held = this.holdingLine(parcelId, quote.currency, now);
    if (!held) return null;
    const offer: ReturnOffer = {
      offerId: `ret_${randomBytes(8).toString('hex')}`,
      parcelId,
      vendorId: parcel.vendorId,
      fromAgentDid: parcel.destAgentDid,
      toAgentDid,
      declaredValue,
      returnCost: quote.locked.gross,
      ...held,
      currency: quote.currency,
      status: 'offered',
      offeredAt: new Date(now).toISOString(),
      // Days, not the hour a checkout quote gets. A person has to read this, think about a box they
      // cannot see, and decide about their own money — and the parcel is not going anywhere meanwhile.
      expiresAt: new Date(now + RETURN_OFFER_TTL_H * 3_600_000).toISOString(),
    };
    this.offers.set(offer.offerId, offer);
    return offer;
  }

  /**
   * The store says yes: mint the journey home and bill them for it.
   *
   * Billed here, at the figure the offer showed. A store that agreed to one number and was charged
   * another would be right to stop trusting every number this network gives them.
   *
   * The stranded parcel is CLOSED as it goes — its shelf slot released, which is the whole reason any of
   * this exists. It is not "delivered": nobody collected it, and recording it as though somebody had
   * would put a lie in the one history a damage claim is judged against.
   */
  /**
   * 2026-12-18 (L20) — A PERSON'S PARCEL NOBODY COLLECTED, OFFERED BACK TO WHOEVER SENT IT (the couriers' practice: goods nobody
   * collects go back to their sender; the rule "who pays for a load": the poster pays). As a store is offered its parcel, under the
   * same switch (offersOn) and with the same window to answer: the way back from the shop holding it to the shop it was handed in at,
   * priced as a parcel of that size on that way today, paid in cash at that counter as they collect it. No value threshold: a person
   * decides on their own goods.
   * 2026-12-18 (the owner: "add the holding days to the return price, paid by the sender when they collect it, with a country switch to
   * leave it out") — THE DAYS IT WAITED ARE ADDED, as a store's return carries them (one rule for both; the couriers' practice: storage
   * past the free days is the shipper's once the receiver is gone): two lines and their total, the days counted and a day's rate said,
   * before they answer — still counting while they think, as a store's do, and stopping when they say yes. Where the country of the
   * shop holding it turned `senderPaysHolding` off, the way back only. No rate between the two moneys: the way back only, never no offer.
   * Nothing, silently, where it cannot be done: no shop it was handed in at, the same shop, no account to ask, or no way back.
   */
  private offerToSender(parcel: Parcel, now: number): ReturnOffer | null {
    const offer = this.senderOffer(parcel, now);
    if (offer) this.offers.set(offer.offerId, offer);
    return offer;
  }

  /**
   * 2026-12-30 — GOODS SOLD IN A CHAT THAT NOBODY TOOK (sale.service.ts): what sending them back to the shop they were handed in at costs
   * their seller, asked before they choose. Undefined where it cannot be done: the one shop, or no way back of ours.
   */
  priceHome(parcelId: string, now: number = Date.now()): { amount: number; currency: string } | undefined {
    const offer = this.senderOffer(this.parcels.get(parcelId), now);
    return offer ? { amount: Math.round((offer.returnCost + (offer.holdingCost ?? 0)) * 100) / 100, currency: offer.currency } : undefined;
  }

  /** …and the seller's yes: an offer of its own, answered at once, as any parcel its sender takes back. */
  sendHome(parcelId: string, personDid: string, now: number = Date.now()): ReturnOffer {
    const parcel = this.parcels.get(parcelId);
    const open = this.offersFor(parcelId).some((o) => o.senderDid === personDid && this.lapse(o, now).status === 'offered');
    if (!open && !this.offerToSender(parcel, now)) throw refused('INVALID_STATE', said('refuse.sale.noWayHome'));
    return this.answerBySender(parcelId, personDid, true, now);
  }

  private senderOffer(parcel: Parcel, now: number): ReturnOffer | null {
    const from = parcel.destAgentDid;
    const to = parcel.originAgentDid;
    if (!from || !to || from === to || !parcel.senderPhoneHash) return null;
    const senderDid = this.parcels.senderAccountOf(parcel);
    if (!senderDid) return null;
    let quote;
    try {
      quote = this.routing.quoteShipment(from, to, parcel.size, parcel.dimensionsCm ? measuredFactor({ ...parcel.dimensionsCm, kg: parcel.weightKg }) : undefined, {
        kg: parcel.weightKg,
        fragile: parcel.fragile,
        dims: parcel.dimensionsCm,
        replan: true,
      });
    } catch {
      return null;
    }
    const held = this.senderPaysHolding(parcel) ? this.holdingLine(parcel.parcelId, quote.currency, now) : undefined;
    const offer: ReturnOffer = {
      offerId: `ret_${randomBytes(8).toString('hex')}`,
      parcelId: parcel.parcelId,
      senderDid,
      fromAgentDid: from,
      toAgentDid: to,
      declaredValue: parcel.declaredValue ?? 0,
      returnCost: quote.locked.gross,
      ...(held ?? {}),
      currency: quote.currency,
      status: 'offered',
      offeredAt: new Date(now).toISOString(),
      expiresAt: new Date(now + RETURN_OFFER_TTL_H * 3_600_000).toISOString(),
    };
    return offer;
  }

  /**
   * 2026-12-18 (L20) — the offer to its sender on this parcel, as the Send app shows it: the latest, or none. `amount` is the total;
   * `way` the way back; `holding` the days it waited, with `days`, `perDay` and `capped` — absent where they are not added.
   */
  senderOfferView(
    parcelId: string,
    personDid: string,
    now: number = Date.now(),
  ): { offerId: string; status: ReturnOffer['status']; amount: number; way: number; holding?: number; days?: number; perDay?: number; capped?: boolean; currency: string; until: string } | undefined {
    const mine = this.offersFor(parcelId)
      .filter((o) => o.senderDid === personDid)
      .map((o) => this.lapse(o, now))
      .sort((a, b) => b.offeredAt.localeCompare(a.offeredAt))[0];
    if (!mine) return undefined;
    const holding = mine.holdingCost && mine.holdingCost > 0 ? mine.holdingCost : undefined;
    return {
      offerId: mine.offerId,
      status: mine.status,
      amount: Math.round((mine.returnCost + (holding ?? 0)) * 100) / 100,
      way: mine.returnCost,
      ...(holding !== undefined
        ? { holding, ...(mine.holdingDays ? { days: mine.holdingDays } : {}), ...(mine.holdingPerDay !== undefined ? { perDay: mine.holdingPerDay } : {}), ...(mine.holdingCapped ? { capped: true } : {}) }
        : {}),
      currency: mine.currency,
      until: mine.expiresAt,
    };
  }

  /**
   * 2026-12-18 (L20) — ITS SENDER ANSWERS, in the Send app. Yes: a new parcel from the shop holding the box back to the shop it was
   * handed in at, addressed to them and paid as they collect it there; the first one closed and its slot released. No, or no answer by
   * the offer's end: it goes on to staff as before (UnclaimedService waits while an offer is open). Every refusal before anything is written.
   */
  answerBySender(parcelId: string, personDid: string, accept: boolean, now: number = Date.now()): ReturnOffer {
    const open = this.offersFor(parcelId)
      .filter((o) => o.senderDid === personDid)
      .map((o) => this.lapse(o, now))
      .find((o) => o.status === 'offered');
    if (!open) throw refused('NOT_FOUND', said('refuse.return.noOfferToYou'));
    const parcel = this.parcels.get(parcelId);
    // 2026-12-30 — or goods sold in a chat that their buyer looked at and did not take: they need not wait for the free days to run out.
    if (parcel.status !== 'Unclaimed' && !(parcel.sale?.unwantedAt && parcel.status === 'Ready_For_Pickup')) {
      open.status = 'expired';
      open.decidedAt = new Date(now).toISOString();
      this.offers.set(open.offerId, open);
      throw refused('INVALID_STATE', said('refuse.return.thatParcelIsNoLonger'));
    }
    if (!accept) {
      open.status = 'declined';
      open.decidedAt = new Date(now).toISOString();
      this.offers.set(open.offerId, open);
      return open;
    }
    this.parcels.refuseIfHeld(parcel);
    const quote = this.routing.quoteShipment(open.fromAgentDid, open.toAgentDid, parcel.size, parcel.dimensionsCm ? measuredFactor({ ...parcel.dimensionsCm, kg: parcel.weightKg }) : undefined, {
      kg: parcel.weightKg,
      fragile: parcel.fragile,
      dims: parcel.dimensionsCm,
      replan: true,
    });
    // 2026-12-18 — THE DAYS STOP HERE (the couriers' practice: storage ends when the return is ordered). What the shop holding it is owed
    // for them, in its own money; and, where the country leaves `senderPaysHolding` on, the same in the way back's money, added to what
    // the sender pays as they collect it. No rate between the two: the way back only, as the offer said.
    const owed = this.parcels.holdingOwed(parcel, now);
    const line = this.senderPaysHolding(parcel) && owed.amount > 0 ? this.holdingLine(parcel.parcelId, quote.currency, now) : undefined;
    const holding = line?.holdingCost && line.holdingCost > 0 ? { amount: line.holdingCost, days: line.holdingDays ?? 0 } : undefined;
    const back = this.parcels.mintBackFromShop(parcel, { quote, fromAgentDid: open.fromAgentDid, toAgentDid: open.toAgentDid, ...(holding ? { holding } : {}) }, now);
    // THE SHOP IS PAID FOR THE DAYS NOW, by the network, whether or not the sender ever comes (the rule "a shop is at least paid its
    // fee"; HOLDING_FEE_PER_DAY: the shop is paid on this clock) — the sender's cash at collection pays it back (ParcelService.pickup
    // charges the whole sum to the collecting counter's float). Switched off, nobody pays it back: the network carries it, as it does
    // where nobody collects at all (UnclaimedService.writeOff). Before, the days went unpaid on this path.
    if (owed.amount > 0) {
      this.gate.payLabour(open.fromAgentDid, owed.amount, parcel.parcelId, 'parcel', soldBy(parcel), 'holding');
      parcel.holdingSettled = (parcel.holdingSettled ?? 0) + owed.amount;
      // 2026-12-20 — not added to what the sender pays (the country's switch is off, or no rate between the two moneys): SeeBuyGet
      // carries it, kept for the daily counts (fact-days.ts, holdingByUs).
      if (!holding) parcel.holdingByUs = addedHolding(parcel.holdingByUs, owed.amount, owed.currency);
    }
    this.shelf.release(open.fromAgentDid, parcel.parcelId);
    this.parcels.closeAsReturned(parcel.parcelId, back.parcelId);
    open.status = 'accepted';
    open.decidedAt = new Date(now).toISOString();
    open.returnCost = quote.locked.gross;
    // Frozen at what they will pay, not left ticking on a closed offer.
    if (holding) Object.assign(open, line);
    else {
      delete open.holdingCost;
      delete open.holdingDays;
      delete open.holdingPerDay;
      delete open.holdingCapped;
    }
    open.returnParcelId = back.parcelId;
    this.offers.set(open.offerId, open);
    return open;
  }

  accept(offerId: string, vendorId: string, now: number = Date.now()): { offer: ReturnOffer; returnParcelId: string } {
    const offer = this.requireOpen(offerId, vendorId, now);
    const parcel = this.parcels.get(offer.parcelId);
    if (parcel.status !== 'Unclaimed') {
      // Somebody came for it after all. The best possible outcome, and not an error to shout about.
      offer.status = 'expired';
      offer.decidedAt = new Date(now).toISOString();
      this.offers.set(offer.offerId, offer);
      throw refused('INVALID_STATE', said('refuse.return.thatParcelIsNoLonger'));
    }

    const quote = this.routing.quoteShipment(
      offer.fromAgentDid,
      offer.toAgentDid,
      parcel.size,
      parcel.dimensionsCm ? measuredFactor({ ...parcel.dimensionsCm, kg: parcel.weightKg }) : undefined,
      { kg: parcel.weightKg, fragile: parcel.fragile, dims: parcel.dimensionsCm, replan: true },
    );
    const vendor = this.vendors.get(vendorId);
    // What the shop is owed for the days it held the slot. The store is ending the situation, so the
    // store settles it — and this is the whole of the "recover from whoever ends it" rule in one line.
    const held = this.holdingFor(offer.parcelId, quote.currency, now);
    if (held.billed === undefined) throw refused('FX_REQUIRED', said('refuse.return.noRateBetweenAndToday', { currency: held.owed.currency, currency2: quote.currency }));
    // What the store pays for the shelf, in its own money; the shop is paid what it is owed, in its own (below).
    const holding = held.billed;
    const total = Math.round((quote.locked.gross + holding) * 100) / 100;
    // Checked BEFORE anything moves. The forward path can leave a parcel unpaid and block its label,
    // which is fine for a warehouse; here a store's "yes" that fails afterwards leaves a shop holding a
    // parcel that is now nobody's problem. Checked against the TOTAL, so a store cannot afford the
    // transport, be billed for both, and go negative on the half it never saw coming.
    if (this.vendors.balanceOf(vendorId) < total) {
      const gross = quote.locked.gross;
      throw refused(
        'WALLET_INSUFFICIENT',
        holding > 0
          ? said('refuse.return.topUpFirstTheJourneyShelf', { gross: number(gross.toFixed(2), gross, 2), holding: number(holding.toFixed(2), holding, 2), total: number(total.toFixed(2), total, 2), currency: quote.currency })
          : said('refuse.return.topUpFirstTheJourneyHome', { gross: number(gross.toFixed(2), gross, 2), currency: quote.currency }),
      );
    }

    const { parcel: returned } = this.parcels.createInbound({
      vendorId,
      externalOrderId: parcel.externalOrderId,
      originAgentDid: offer.fromAgentDid,
      destAgentDid: offer.toAgentDid,
      // The store is the one collecting it now. Its own contact, not the buyer's — the buyer is the
      // person who did not come, and addressing the return to them would send it straight back.
      buyerMobile: vendor.contactMobile!,
      // THE SAME BOX. Copied rather than re-measured: re-measuring lets it change size between two legs
      // of one journey, which is how two people end up unable to settle what was in it.
      size: parcel.size,
      dimensionsCm: parcel.dimensionsCm,
      weightKg: parcel.weightKg,
      declaredValue: parcel.declaredValue,
      contentPhotoRef: parcel.contentPhotoRef ?? 'return',
      // The same box: its photo is the first leg's, already ours — not a new one the store must upload.
      photoOfParcel: parcel.parcelId,
      fragile: parcel.fragile,
      natureCode: parcel.natureCode,
      items: parcel.items,
      shippingPolicy: vendor.shippingPolicy,
      routeMode: 'locked',
      quote,
    });

    // The shop that held the slot is paid for it, and the store that just agreed to that is billed.
    // Both halves or neither: paying the shop out of a charge that never landed would be the network
    // quietly funding a store's return, which is not what anybody agreed to.
    if (held.owed.amount > 0) {
      this.vendors.billShipment(vendorId, parcel.parcelId, holding);
      this.gate.payLabour(offer.fromAgentDid, held.owed.amount, parcel.parcelId, 'parcel', soldBy(parcel), 'holding');
      parcel.holdingSettled = (parcel.holdingSettled ?? 0) + held.owed.amount;
    }

    // The stranded one is closed and its slot handed back. This is the point of the whole feature: a
    // return that left the shelf occupied would leave the network exactly as short of slots as before.
    this.shelf.release(offer.fromAgentDid, parcel.parcelId);
    this.parcels.closeAsReturned(parcel.parcelId, returned.parcelId);

    offer.status = 'accepted';
    offer.decidedAt = new Date(now).toISOString();
    offer.holdingCost = holding; // frozen at what was actually charged, not left ticking on a closed offer
    offer.returnParcelId = returned.parcelId;
    this.offers.set(offer.offerId, offer);
    return { offer, returnParcelId: returned.parcelId };
  }

  /**
   * The store says no.
   *
   * And the parcel stays exactly where it is, because it is still the buyer's. A decline settles who is
   * NOT paying for a journey home; it settles nothing about whose goods these are. What happens next —
   * notice to the owner, a holding period, then disposal under the rules of the sister's jurisdiction —
   * is a legal shape this system does not yet model, and inventing one here would be worse than the gap.
   */
  decline(offerId: string, vendorId: string, reason?: string, now: number = Date.now()): ReturnOffer {
    const offer = this.requireOpen(offerId, vendorId, now);
    offer.status = 'declined';
    offer.decidedAt = new Date(now).toISOString();
    offer.declineReason = reason?.trim() || undefined;
    this.offers.set(offer.offerId, offer);
    return offer;
  }

  /** What this store has been asked to decide. Expired ones are reported as expired, never as waiting. */
  pendingFor(vendorId: string, now: number = Date.now()): ReturnOffer[] {
    return [...this.offers.values()]
      .filter((o) => o.vendorId === vendorId)
      .map((o) => this.lapse(o, now))
      .filter((o) => o.status === 'offered')
      .sort((a, b) => a.offeredAt.localeCompare(b.offeredAt));
  }

  offersFor(parcelId: string): ReturnOffer[] {
    return [...this.offers.values()].filter((o) => o.parcelId === parcelId);
  }

  get(offerId: string): ReturnOffer {
    const offer = this.offers.get(offerId);
    if (!offer) throw refused('NOT_FOUND', said('refuse.return.returnOfferNotFound', { offerId }));
    return offer;
  }

  /** An offer past its date is expired as it is READ, so a store's screen and this service can never
   *  disagree about whether they still have a decision to make. */
  private lapse(offer: ReturnOffer, now: number): ReturnOffer {
    if (offer.status === 'offered' && new Date(offer.expiresAt).getTime() <= now) {
      offer.status = 'expired';
      this.offers.set(offer.offerId, offer);
    }
    // The holding meter is re-read here too, for the same reason the expiry is: a store's screen and
    // this service must never be able to disagree about what deciding nothing has cost so far.
    // 2026-12-18 — with its days and a day's rate; on an offer to a person, only where their country adds the days.
    if (offer.status === 'offered') {
      const parcel = this.parcels.get(offer.parcelId);
      if (offer.vendorId || this.senderPaysHolding(parcel)) {
        const line = this.holdingLine(offer.parcelId, offer.currency, now);
        if (line) Object.assign(offer, line);
      } else {
        delete offer.holdingCost;
        delete offer.holdingDays;
        delete offer.holdingPerDay;
        delete offer.holdingCapped;
      }
    }
    return offer;
  }

  /**
   * What the shop holding this parcel is owed for the slot right now, and what the store pays for it in `currency`.
   *
   * The shop is owed it in its own money (ParcelService.holdingOwed — the user, 2026-10-25); a store selling from
   * another country pays the converted sum, at the buffered rate every converted price carries. Within one country
   * the two are one figure. `billed` is undefined where no rate between the two moneys is known. Zero once settled.
   */
  private holdingFor(parcelId: string, currency: string, now: number): { owed: { amount: number; currency: string }; billed?: number } {
    const owed = this.parcels.holdingOwed(this.parcels.get(parcelId), now);
    return { owed, billed: this.parcels.inMoney(owed.amount, owed.currency, currency, true) };
  }

  /**
   * 2026-12-18 — THE OFFER'S HOLDING LINE, as it reads now: what the days cost in `currency`, how many days, what one costs, and whether
   * the journey's price stopped it. Undefined where no rate between the two moneys is known.
   */
  private holdingLine(parcelId: string, currency: string, now: number): Pick<ReturnOffer, 'holdingCost' | 'holdingDays' | 'holdingPerDay' | 'holdingCapped'> | undefined {
    const held = this.holdingFor(parcelId, currency, now);
    if (held.billed === undefined) return undefined;
    const d = this.parcels.holdingDaysOf(this.parcels.get(parcelId), now);
    const perDay = this.parcels.inMoney(d.perDay, d.currency, currency, true);
    return {
      holdingCost: held.billed,
      holdingDays: d.days,
      ...(perDay !== undefined ? { holdingPerDay: Math.round(perDay * 100) / 100 } : {}),
      // Always written, so a line re-read over an older one never keeps a stale mark.
      holdingCapped: d.capped ? true : undefined,
    };
  }

  /** 2026-12-18 — whether the sender taking this parcel back pays its days on the shelf: the switch of the country of the shop holding it. */
  senderPaysHolding(parcel: Parcel): boolean {
    const shop = parcel.destAgentDid ? this.agents?.find(parcel.destAgentDid) : undefined;
    return senderPaysHoldingOn(shop ? this.agents!.countryOf(shop) : undefined);
  }

  private requireOpen(offerId: string, vendorId: string, now: number): ReturnOffer {
    const offer = this.lapse(this.get(offerId), now);
    // Another store's offer is NOT FOUND, never FORBIDDEN — the same rule the public shipment read keeps.
    if (offer.vendorId !== vendorId) throw refused('NOT_FOUND', said('refuse.return.returnOfferNotFound', { offerId }));
    if (offer.status !== 'offered') throw refused('INVALID_STATE', said('refuse.return.thatReturnWasAlready', { status: codeSaid('returnOffer', offer.status) }));
    return offer;
  }
}
