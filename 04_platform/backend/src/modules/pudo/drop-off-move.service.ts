import { Injectable } from '@nestjs/common';
import { AgentService } from './agent.service';
import { measuredFactor } from './pudo.config';
import { ParcelService } from './parcel.service';
import { Parcel } from './pudo.types';
import type { ParcelCarrierBooked } from './carrier.types';
import { bookedOnOf, RoutingService, ShipmentQuote } from './routing.service';
import { VendorService } from './vendor.service';
import { inEnglish, refused, whyOf, type SayWhy } from './notice-words/refuse';
import { number, said } from './notice-words/say';

/**
 * 2026-11-06 — MOVING A BOOKING TO ANOTHER DROP-OFF SHOP (the owner: "moving needs a re-price, but it's not automated by us
 * so the user is aware of the implication").
 *
 * The booker — a store, a business, a person in the Send app — asks first what moving would do: the new price beside the
 * old, what it does to their balance (or what the counter takes in cash), and whether it can move at all. Then they move it,
 * saying the price they were shown; if it changed since, the move is refused with the new one (the PRICE_CHANGED pattern
 * the Send app's booking uses). We never move a booking ourselves.
 */
export interface MoveView {
  parcelId: string;
  from: { did: string; shopName: string };
  to: { did: string; shopName: string };
  /** What it cost booked where it is, and what it would cost from the new shop. */
  was: number;
  now: number;
  difference: number;
  currency?: string;
  /** Who pays it: a store's or business's balance, or the person in cash at the counter. */
  pays: 'balance' | 'counter';
  balance?: number;
  balanceAfter?: number;
  canMove: boolean;
  why?: string;
}

export interface MovedView {
  parcelId: string;
  moved: true;
  from: { did: string; shopName: string };
  to: { did: string; shopName: string };
  was: number;
  now: number;
  currency?: string;
  /** The label, made again: it names where it is handed in. */
  svg?: string;
}

@Injectable()
export class DropOffMoveService {
  constructor(
    private readonly parcels: ParcelService,
    private readonly routing: RoutingService,
    private readonly agents: AgentService,
    private readonly vendors: VendorService,
  ) {}

  /** What moving it to `toAgentDid` would do now — or why it cannot. Never writes. */
  preview(parcelId: string, toAgentDid: string, say: SayWhy = inEnglish): MoveView {
    const parcel = this.parcels.get(parcelId);
    const to = this.agents.find(toAgentDid);
    if (!to) throw refused('NOT_FOUND', said('refuse.dropOffMove.noSuchShop'));
    const base = this.frame(parcel, to.did, to.shopName);
    let quote: ShipmentQuote | ParcelCarrierBooked;
    try {
      quote = this.quoteFor(parcel, to.did);
    } catch (err) {
      // A refusal's own phrase, said to whoever asks; an internal fault is never shown as it is.
      const was = parcel.carrierBooked?.price ?? parcel.shipmentCost ?? 0;
      return { ...base, was, now: was, difference: 0, canMove: false, why: say(whyOf(err, said('refuse.dropOffMove.cannotPriceFromThere'))) };
    }
    const now = this.parcels.moveCostOf(parcel, quote);
    const was = parcel.carrierBooked?.price ?? parcel.shipmentCost ?? 0;
    const moveRefusal = this.parcels.moveRefusal(parcel, to.did, now);
    const balance = parcel.vendorId ? this.vendors.balanceOf(parcel.vendorId) : undefined;
    const paidStore = Boolean(parcel.vendorId && parcel.paidStatus === 'ParcelPaid');
    return {
      ...base,
      was,
      now,
      difference: Math.round((now - was) * 100) / 100,
      currency: quote.currency,
      ...(balance != null ? { balance, ...(paidStore ? { balanceAfter: Math.round((balance + was - now) * 100) / 100 } : {}) } : {}),
      canMove: !moveRefusal,
      ...(moveRefusal ? { why: say(moveRefusal.why) } : {}),
    };
  }

  /** Move it, at the price the booker was shown: refused — with the new price — if it is no longer that. */
  move(parcelId: string, toAgentDid: string, expectedTotal: number, by: string): MovedView {
    const parcel = this.parcels.get(parcelId);
    const fromDid = parcel.originAgentDid ?? '';
    const quote = this.quoteFor(parcel, toAgentDid);
    const price = this.parcels.moveCostOf(parcel, quote);
    if (!Number.isFinite(expectedTotal) || Math.abs(expectedTotal - price) > 0.001) {
      throw refused('PRICE_CHANGED', said('refuse.dropOffMove.thePriceFromThatShop', { price: number(price.toFixed(2), price, 2) }), { newTotal: price });
    }
    const done = this.parcels.moveDropOff(parcelId, toAgentDid, quote, by);
    return {
      parcelId,
      moved: true,
      from: { did: fromDid, shopName: this.agents.find(fromDid)?.shopName ?? '' },
      to: { did: toAgentDid, shopName: this.agents.get(toAgentDid).shopName },
      was: done.was,
      now: done.now,
      currency: done.parcel.carrierBooked?.currency ?? done.parcel.currency,
      ...(done.parcel.label?.svg ? { svg: done.parcel.label.svg } : {}),
    };
  }

  /**
   * The parcel's own route from the new shop, priced on what it is — as it was priced when it was booked. 2026-12-07 — moved within
   * the country it leaves from, it stays on the road route it was booked on: priced as booked, so a route whose fleet SeeBuyGet staff
   * stopped since still takes it (the review of W5). Moved to another country, it is a route it was never booked on. 2026-12-09 —
   * priced from the route's card it was booked at, whatever the route's state now: switched off, or given to another fleet (F1).
   */
  private quoteFor(parcel: Parcel, toAgentDid: string): ShipmentQuote | ParcelCarrierBooked {
    if (!parcel.destAgentDid) throw refused('INVALID_STATE', said('refuse.dropOffMove.thisParcelHasNoShop'));
    // 2026-12-26 — booked with a carrier: the same carrier, at its price from the new shop, near or far.
    const booked = parcel.carrierBooked;
    if (booked) {
      const { carriers, near } = this.parcels.carrierQuote(toAgentDid, parcel.destAgentDid, parcel.size);
      const c = carriers.find((x) => x.entityId === booked.entityId);
      if (!c) throw refused('INVALID_STATE', said('refuse.sells.bookedCarrierStopped', { carrier: booked.name }));
      return { entityId: c.entityId, name: c.name, price: c.price, currency: c.currency, near };
    }
    const measured = parcel.dimensionsCm ? measuredFactor({ ...parcel.dimensionsCm, kg: parcel.weightKg }) : undefined;
    const from = parcel.originAgentDid ? this.agents.find(parcel.originAgentDid) : undefined;
    const sameCountry = Boolean(from) && this.agents.countryOf(from!) === this.agents.countryOf(this.agents.get(toAgentDid));
    return this.routing.quoteShipment(toAgentDid, parcel.destAgentDid, parcel.size, measured, { kg: parcel.weightKg, fragile: parcel.fragile, dims: parcel.dimensionsCm, replan: true, ...(sameCountry ? { booked: true, ...bookedOnOf(parcel) } : {}) });
  }

  private frame(parcel: Parcel, toDid: string, toName: string): Pick<MoveView, 'parcelId' | 'from' | 'to' | 'pays'> {
    const fromDid = parcel.originAgentDid ?? '';
    return {
      parcelId: parcel.parcelId,
      from: { did: fromDid, shopName: this.agents.find(fromDid)?.shopName ?? '' },
      to: { did: toDid, shopName: toName },
      pays: parcel.vendorId ? 'balance' : 'counter',
    };
  }
}
