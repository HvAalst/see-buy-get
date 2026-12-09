import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { GlosError } from '../../foundation/http/glos-error';
import { allOrNothing } from '../../foundation/store/persistent-map';
import { AgentService } from './agent.service';
import { CallOffView, CalledOffView, HubHandoverView, MaxSpendView, WithdrawnView, WithdrawView } from './call-off.types';
import { DispatchService } from './dispatch.service';
import { DriverService } from './driver.service';
import { MdpService } from './mdp.service';
import { codeSaid } from './notice-words/codes';
import { noticeOf, number, said, sayEnglish, type Said } from './notice-words/say';
import { NotificationService } from './notification.service';
import { loadLink } from './notification.types';
import { ParcelService, parcelCurrency } from './parcel.service';
import { coverFor, DOOR_LOAD_REMIND_H, measuredFactor } from './pudo.config';
import type { Freight } from './dispatch.types';
import type { Agent, GeoPoint, Mdp, Parcel, ParcelStatus, Tote } from './pudo.types';
import { RoutingService, type ShipmentQuote } from './routing.service';
import { ToteService } from './tote.service';
import { VendorService } from './vendor.service';
import { inEnglish, refused, type SayWhy } from './notice-words/refuse';

/** Withdrawn, its money back in full: before it left the shop it was handed in at, or before it was handed in at all. */
const WITHDRAWN_BEFORE: ReadonlyArray<ParcelStatus> = ['Created', 'At_PUDO'];

/** Why it cannot be called off where it is, in the store's words. */
const WHY_NOT: Partial<Record<ParcelStatus, Said>> = {
  On_Bus: said('refuse.callOff.whyNotOnBus'),
  Ready_For_Pickup: said('refuse.callOff.whyNotWaiting'),
  Unclaimed: said('refuse.callOff.whyNotWaiting'),
  Delivered: said('refuse.callOff.itWasCollected'),
  Disputed: said('refuse.callOff.whyNotDisputed'),
  Voided: said('refuse.callOff.itWasCalledOffAlready'),
  Returned: said('refuse.callOff.itIsOnItsWayBackAlready'),
  Lost: said('refuse.callOff.itWasDeclaredLost'),
};

/** Why staff cannot withdraw a person's parcel where it is (2026-10-27). */
const WITHDRAW_WHY_NOT: Partial<Record<ParcelStatus, Said>> = {
  On_Bus: said('refuse.callOff.withdrawOnBus'),
  Ready_For_Pickup: said('refuse.callOff.withdrawWaiting'),
  Unclaimed: said('refuse.callOff.withdrawUnclaimed'),
  Delivered: said('refuse.callOff.itWasCollected'),
  Disputed: said('refuse.callOff.withdrawDisputed'),
  Voided: said('refuse.callOff.itWasWithdrawnAlready'),
  Returned: said('refuse.callOff.itIsOnItsWayBackAlready'),
  Lost: said('refuse.callOff.itWasDeclaredLost'),
};

/** The parcel bringing goods back to the store is the store's own goods on their way to it: there is nothing to call off. */
const BRINGS_BACK = said('refuse.callOff.itBringsYourGoodsBack');

/** A way back that is none: why, as English for a view and as a phrase for a refusal. */
function noWay(s: Said): { why: string; whySaid: Said } {
  return { why: sayEnglish(s), whySaid: s };
}

/** A shop that may receive a parcel picked for it: approved, whether or not it has put money in yet. */
const RECEIVING: ReadonlyArray<string> = ['APPROVED_UNFUNDED', 'ACTIVE'];

/** The store's own door: its collection point where it has one, else its own pin. */
type Door = { label: string; location: GeoPoint; country: string };

type WayBack =
  | { why: string; whySaid: Said }
  | { kind: 'pick'; hub: Mdp; door?: Door }
  | { kind: 'shop'; hub: Mdp; shop: Agent; quote: ShipmentQuote; price: number; door?: Door }
  | { kind: 'door'; hub: Mdp; door: Door; guide: number; currency: string };

/**
 * A STORE CALLS ONE OF ITS PARCELS OFF (call-off.types.ts). Withdrawn before it left the shop it was handed in at, the money
 * back in full — ParcelService.cancel, as it always was. AT A HUB (the user, 2026-10-27: "Comes back, store pays"): turned round
 * there, to the shop it was handed in at, as a new parcel the store pays for; what was carried is not given back. As with a
 * courier's intercept, the goods never sit nowhere: the hub is told, prints the new label, puts it over the old one, and sorts
 * it like any parcel there. NOT HANDED IN AT A SHOP — collected at the store's own door, or handed in at a hub — the store
 * picks where it comes back to ("let the store pick"): a shop, as above; or its own door ("As a load to its door"), a load
 * posted from the hub that the first driver whose vehicle fits takes, at their price and at most what the store allows. The
 * hub hands the box only to that driver, by their pass. Said before it is asked — what it would do and cost — and refused,
 * before anything is written, where it cannot be done.
 */
@Injectable()
export class CallOffService implements OnModuleInit {
  private readonly logger = new Logger(CallOffService.name);

  constructor(
    private readonly parcels: ParcelService,
    private readonly vendors: VendorService,
    private readonly routing: RoutingService,
    private readonly agents: AgentService,
    private readonly mdps: MdpService,
    private readonly totes: ToteService,
    @Optional() private readonly notifications?: NotificationService,
    // Back to the store's own door, as a load (2026-10-27). Optional for the specs that build this by hand.
    @Optional() private readonly dispatch?: DispatchService,
    @Optional() private readonly events?: EventBus,
    @Optional() private readonly drivers?: DriverService,
  ) {}

  onModuleInit(): void {
    // Back at the store's door: the box's chain of custody ends with the store holding it.
    this.events?.subscribe<{ freightId: string }>(GlosEvent.Pudo.FreightDelivered, (e) => this.cameHome(e.payload.freightId));
  }

  /** What calling it off would do now — for a parcel not handed in at a shop, to where `backTo` says (a shop's id, or `door`). */
  preview(vendorId: string, parcelId: string, backTo?: string, say: SayWhy = inEnglish): CallOffView {
    const p = this.owned(vendorId, parcelId);
    if (p.returnOf) return { parcelId, outcome: 'no', why: say(BRINGS_BACK) };
    if (WITHDRAWN_BEFORE.includes(p.status)) return { parcelId, outcome: 'refund', amount: this.refundOf(p), currency: parcelCurrency(p) };
    if (p.status !== 'At_MDP') return { parcelId, outcome: 'no', why: say(this.whyNot(p)) };
    const way = this.wayBack(p, vendorId, backTo);
    if ('why' in way) return { parcelId, outcome: 'no', why: say(way.whySaid) };
    if (way.kind === 'pick') return { parcelId, outcome: 'pick', atHub: way.hub.name, ...(way.door ? { door: way.door.label } : {}) };
    if (way.kind === 'door') return { parcelId, outcome: 'to_door', atHub: way.hub.name, backTo: way.door.label, suggestedMax: way.guide, currency: way.currency };
    // Back to the shop it was handed in at — and, where the store has a door on the map, its door too.
    return { parcelId, outcome: 'bring_back', amount: way.price, currency: way.quote.currency, backTo: way.shop.shopName, atHub: way.hub.name, ...(way.door ? { door: way.door.label } : {}) };
  }

  /** Call it off: withdrawn and refunded, or turned round at the hub that has it — or refused, saying why. */
  callOff(vendorId: string, parcelId: string, by: string, reason?: string, now: number = Date.now(), choice: { backTo?: string; maxSpend?: number } = {}): CalledOffView {
    const p = this.owned(vendorId, parcelId);
    if (p.returnOf) throw refused('INVALID_STATE', BRINGS_BACK);
    if (WITHDRAWN_BEFORE.includes(p.status)) {
      const amount = this.refundOf(p);
      // 2026-12-09 — withdrawn and its money back in ONE write: both kept, or neither (one act, one write).
      const done = allOrNothing(() => this.parcels.cancel(parcelId, by, reason));
      return { parcelId, status: done.status, outcome: 'refund', amount, currency: parcelCurrency(done) };
    }
    if (p.status !== 'At_MDP') throw refused('INVALID_STATE', this.whyNot(p));
    const way = this.wayBack(p, vendorId, choice.backTo);
    if ('why' in way) throw refused('INVALID_STATE', way.whySaid);
    if (way.kind === 'pick') throw refused('FIELD_REQUIRED', said('refuse.callOff.itWasNotHandedIn'), { field: 'backTo' });
    // Sorted already: in a bag still at the hub (one on the road would have taken the parcel with it). It comes out of it.
    const bag = this.totes.byIdMaybe(p.toteId); // 2026-12-09 — by its id, not every bag read (weakness B)
    if (bag?.status === 'in_transit') throw refused('INVALID_STATE', said('refuse.callOff.itsBagHasLeftThe'));
    if (way.kind === 'door') return this.toDoor(p, vendorId, way, choice.maxSpend, by, reason, bag, now);
    const { hub, shop, quote, price } = way;
    // Checked BEFORE anything moves, against the whole price: a store's "call it off" that failed afterwards would leave the
    // goods at a hub with no parcel to carry them.
    if (this.vendors.balanceOf(vendorId) + 1e-9 < price) {
      throw refused('WALLET_INSUFFICIENT', said('refuse.callOff.topUpBringBack', { shop: shop.shopName, amount: number(price.toFixed(2), price, 2), currency: quote.currency }));
    }
    const vendor = this.vendors.get(vendorId);
    const zone = this.routing.hubEnd(hub.mdpId).zone;
    // 2026-12-09 — ONE ACT, ONE WRITE (the hub plan's recommendation): turned round with the store charged for the way back, out
    // of its bag, and the hub told — kept together, or none of it.
    const { back } = allOrNothing(() => {
      const turned = this.parcels.turnBackAtHub(
        parcelId,
        { quote, hub: { mdpId: hub.mdpId, name: hub.name, zone }, toAgentDid: shop.did, receiverMobile: vendor.contactMobile ?? '', shippingPolicy: vendor.shippingPolicy, by, reason },
        now,
      );
      if (bag?.parcels.includes(parcelId)) this.totes.takeOut(bag.code, parcelId, p.size);
      this.tellHub(hub, p, said('callOff.where.backToShop', { shop: shop.shopName, back: turned.back.parcelId }), said('callOff.todo.relabel', { back: turned.back.parcelId }), said('callOff.hub.titleNewLabel'), bag?.code, { returnParcelId: turned.back.parcelId });
      return turned;
    });
    return { parcelId, status: 'Returned', outcome: 'bring_back', amount: back.shipmentCost ?? price, currency: parcelCurrency(back), returnParcelId: back.parcelId, backTo: shop.shopName, atHub: hub.name };
  }

  /**
   * TO THE STORE'S OWN DOOR, AS A LOAD (the user, 2026-10-27: "As a load to its door"): posted from the hub like any load, for
   * the first driver whose vehicle fits — at their price, at most what the store allows, billed when a driver takes it. The
   * store's balance must cover the most it allows: a load nobody can pay for would leave the box at the hub for nobody.
   */
  private toDoor(p: Parcel, vendorId: string, way: Extract<WayBack, { kind: 'door' }>, maxSpend: number | undefined, by: string, reason: string | undefined, bag: Tote | undefined, now: number): CalledOffView {
    const most = Math.round(Number(maxSpend) * 100) / 100;
    if (maxSpend == null || !Number.isFinite(most) || most <= 0) {
      throw refused('FIELD_REQUIRED', said('refuse.callOff.sayTheMostYouWill', { guide: way.guide, currency: way.currency }), { field: 'maxSpend' });
    }
    if (this.vendors.balanceOf(vendorId) + 1e-9 < most) throw refused('WALLET_INSUFFICIENT', said('refuse.callOff.topUpDoor', { amount: number(most.toFixed(2), most, 2), currency: way.currency }));
    const vendor = this.vendors.get(vendorId);
    const end = this.routing.hubEnd(way.hub.mdpId);
    // 2026-12-09 — ONE ACT, ONE WRITE: the load posted, the parcel closed as going home, out of its bag, and the hub told — kept
    // together, or none of it.
    return allOrNothing(() => this.postDoorLoad(p, vendorId, way, most, by, reason, bag, now, vendor, end));
  }

  /** toDoor's writes, everything that could refuse it having asked (allOrNothing). */
  private postDoorLoad(p: Parcel, vendorId: string, way: Extract<WayBack, { kind: 'door' }>, most: number, by: string, reason: string | undefined, bag: Tote | undefined, now: number, vendor: ReturnType<VendorService['get']>, end: ReturnType<RoutingService['hubEnd']>): CalledOffView {
    const load = this.dispatch!.registerFreight(
      {
        description: `Parcel ${p.parcelId}, called off: back to ${vendor.name}`,
        pickupLocation: end.location,
        pickupLabel: way.hub.name,
        destLabel: way.door.label,
        destLocation: way.door.location,
        weightKg: p.weightKg,
        fragile: p.fragile,
        packaging: 'piece',
        packages: 1,
        natureCode: p.natureCode,
        ...(p.dimensionsCm ? { dimensionsCm: [p.dimensionsCm.l, p.dimensionsCm.w, p.dimensionsCm.h] as [number, number, number] } : {}),
        shipperDid: vendorId,
        pickupCountry: end.country,
        destCountry: way.door.country,
        ...(p.externalOrderId ? { externalOrderId: p.externalOrderId } : {}),
        maxSpend: most,
        ...(vendor.contactMobile ? { contactName: vendor.name, contactPhone: vendor.contactMobile } : {}),
        bringsBack: { parcelId: p.parcelId, atMdpId: way.hub.mdpId, hubName: way.hub.name },
      },
      now,
    );
    this.parcels.closeAsGoingHome(p.parcelId, { freightId: load.freightId, code: load.code }, way.hub.name, by, reason, now);
    if (bag?.parcels.includes(p.parcelId)) this.totes.takeOut(bag.code, p.parcelId, p.size);
    this.tellHub(way.hub, p, said('callOff.where.toDoor', { code: load.code }), said('callOff.todo.keepAside', { code: load.code }), said('callOff.hub.titleSetAside'), bag?.code, { loadCode: load.code });
    return { parcelId: p.parcelId, status: 'Returned', outcome: 'to_door', amount: most, currency: way.currency, returnLoadId: load.freightId, returnLoadCode: load.code, backTo: way.door.label, atHub: way.hub.name };
  }

  /** The boxes called off at this hub waiting for the driver of the load that takes them to their store's door. */
  handoversAt(mdpId: string): HubHandoverView[] {
    this.mdps.require(mdpId);
    if (!this.dispatch) return [];
    const out: HubHandoverView[] = [];
    // 2026-12-09 — the parcels filed at this hub, by its index, not every returned parcel on the network: asked now by its "Needs
    // attention" list too, and that by every sweep of a hub whose screens listen (the owner's answer H5).
    // 2026-12-09 — and only those set aside for their load and not yet handed on, by their own list (w-stop 4): never every parcel
    // the hub ever returned.
    for (const p of this.parcels.waitingForLoad(mdpId)) {
      if (!p.returnLoad || p.atMdpId !== mdpId) continue;
      let f;
      try {
        f = this.dispatch.requireFreightPublic(p.returnLoad.freightId);
      } catch {
        continue;
      }
      if (!f.bringsBack || f.bringsBack.handedAt || f.status === 'cancelled') continue;
      const name = f.claimedBy ? this.nameOf(f.claimedBy) : undefined;
      out.push({ parcelId: p.parcelId, size: p.size, calledOffAt: f.createdAt, load: { freightId: f.freightId, code: f.code, status: f.status, ...(name ? { driverName: name } : {}) } });
    }
    return out.sort((a, b) => a.calledOffAt.localeCompare(b.calledOffAt));
  }

  /**
   * The hub hands a box going to its store's door to the driver who took its load (2026-10-27), by their pass — that driver
   * and nobody else, and not before a driver has taken it. From here the driver answers for it; then they take the load over.
   */
  handToDriver(mdpId: string, parcelId: string, badgeId: string, byName: string, now: number = Date.now(), by?: string): HubHandoverView[] {
    const hub = this.mdps.require(mdpId);
    let p: Parcel | undefined;
    try {
      p = this.parcels.get(parcelId);
    } catch {
      p = undefined;
    }
    if (!p || !p.returnLoad || p.atMdpId !== mdpId || p.status !== 'Returned') throw refused('NOT_FOUND', said('refuse.callOff.noBoxCalledOffHere', { parcelId }));
    if (!this.dispatch) throw refused('INVALID_STATE', said('refuse.callOff.loadsAreNotOpenHere'));
    // 2026-12-04 — the hub is where the pass was shown, should its fifth wrong code give the driver a new one; a wrong code is
    // counted as the person's on its floor who typed it (`by`).
    const { load, driverDid } = this.dispatch.handBringsBack(p.returnLoad.freightId, mdpId, badgeId, byName, now, { did: hub.did, name: hub.name, ...(by ? { by } : {}) });
    this.parcels.handOnHome(parcelId, { kind: 'driver', id: driverDid }, said('custodyNote.handedToLoadDriverAtHub', { code: load.code, hub: hub.name }), new Date(now).toISOString());
    return this.handoversAt(mdpId);
  }

  /**
   * WHAT SENDING THE BOX TO A SHOP INSTEAD WOULD DO (the user, 2026-10-27: "Switch to a shop") — for a store's load to its door
   * that no driver has taken: the shops to pick from (`pick`), then the price to the one picked, said first.
   */
  switchPreview(vendorId: string, freightId: string, backTo?: string, say: SayWhy = inEnglish): CallOffView {
    const { load, parcel, hub } = this.doorLoadOf(vendorId, freightId);
    const parcelId = parcel.parcelId;
    if (load.status !== 'available') return { parcelId, outcome: 'no', why: say(this.notSwitchable(load)) };
    if (!backTo) return { parcelId, outcome: 'pick', atHub: hub.name };
    const way = this.pickedShop(parcel, hub, backTo);
    if ('why' in way) return { parcelId, outcome: 'no', why: say(way.whySaid) };
    if (way.kind !== 'shop') return { parcelId, outcome: 'no', why: say(said('refuse.callOff.pickAShop')) };
    return { parcelId, outcome: 'bring_back', amount: way.price, currency: way.quote.currency, backTo: way.shop.shopName, atHub: hub.name };
  }

  /**
   * THE BOX TO A SHOP INSTEAD, while no driver has taken the load to the store's door: it goes on from the hub as a new parcel
   * to the shop the store picked, paid by the store — the parcel first, so a refusal leaves the load as it was — and then the
   * load is withdrawn. Nothing of it was billed: a load is billed when a driver takes it.
   */
  switchToShop(vendorId: string, freightId: string, backTo: string | undefined, by: string, now: number = Date.now()): CalledOffView {
    const { load, parcel, hub } = this.doorLoadOf(vendorId, freightId);
    if (load.status !== 'available') throw refused('INVALID_STATE', this.notSwitchable(load));
    if (!backTo) throw refused('FIELD_REQUIRED', said('refuse.callOff.sayWhichShopItGoes'), { field: 'backTo' });
    const way = this.pickedShop(parcel, hub, backTo);
    if ('why' in way) throw refused('INVALID_STATE', way.whySaid);
    if (way.kind !== 'shop') throw refused('INVALID_STATE', said('refuse.callOff.pickAShop'));
    if (this.vendors.balanceOf(vendorId) + 1e-9 < way.price) {
      throw refused('WALLET_INSUFFICIENT', said('refuse.callOff.topUpToShop', { shop: way.shop.shopName, amount: number(way.price.toFixed(2), way.price, 2), currency: way.quote.currency }));
    }
    const vendor = this.vendors.get(vendorId);
    const zone = this.routing.hubEnd(hub.mdpId).zone;
    // 2026-12-09 — ONE ACT, ONE WRITE: the new parcel paid by the store, the load withdrawn, and the hub told — kept together, or
    // none of it.
    const { back } = allOrNothing(() => {
      const rerouted = this.parcels.rerouteGoingHome(
        parcel.parcelId,
        { quote: way.quote, hub: { mdpId: hub.mdpId, name: hub.name, zone }, toAgentDid: way.shop.did, receiverMobile: vendor.contactMobile ?? '', shippingPolicy: vendor.shippingPolicy, by },
        now,
      );
      this.dispatch!.withdrawBringsBack(freightId, vendorId, now);
      this.tellHub(hub, parcel, said('callOff.where.loadWithdrawn', { code: load.code, shop: way.shop.shopName, back: rerouted.back.parcelId }), said('callOff.todo.relabel', { back: rerouted.back.parcelId }), said('callOff.hub.titleNewLabel'), undefined, { returnParcelId: rerouted.back.parcelId });
      return rerouted;
    });
    return { parcelId: parcel.parcelId, status: 'Returned', outcome: 'bring_back', amount: back.shipmentCost ?? way.price, currency: parcelCurrency(back), returnParcelId: back.parcelId, backTo: way.shop.shopName, atHub: hub.name };
  }

  /**
   * A DAY WITH NO DRIVER (2026-10-27): a store whose load to its door nobody has taken in DOOR_LOAD_REMIND_H hours is told, once —
   * it can raise the most it pays, or send the box to a shop instead. Answers which, for a test with a fixed clock.
   */
  remindDoorLoads(now: number = Date.now()): string[] {
    if (!this.dispatch) return [];
    const told: string[] = [];
    for (const f of this.dispatch.bringsBackLoads()) {
      if (f.status !== 'available' || !f.bringsBack || f.bringsBack.remindedAt) continue;
      if (now - Date.parse(f.createdAt) < DOOR_LOAD_REMIND_H * 3_600_000) continue;
      // A store's load. A person's — paid first, with nobody's id on it — is told to them by PersonDoorService.
      if (!f.shipperDid || !this.vendors.has(f.shipperDid)) continue;
      this.dispatch.markBringsBackReminded(f.freightId, now);
      told.push(f.freightId);
      const storeDid = this.vendors.get(f.shipperDid).did;
      if (!storeDid) continue;
      void this.notifications
        ?.notify(storeDid, {
          kind: 'freight_problem',
          ...noticeOf(said('callOff.untaken.title', { code: f.code }), said('callOff.untaken.body', { parcel: f.bringsBack.parcelId, hub: f.bringsBack.hubName })),
          // 2026-11-02 — the store's own load, where both are done (the owner: "wire it in").
          link: loadLink(f.freightId),
          tag: `door-load:${f.freightId}:remind`,
          data: { freightId: f.freightId },
        })
        .catch((err: Error) => this.logger.warn(`door-load reminder not sent: ${err.message}`));
    }
    return told;
  }

  private notSwitchable(load: Freight): Said {
    return load.status === 'cancelled' ? said('refuse.callOff.loadWithdrawnAlready', { code: load.code }) : said('refuse.callOff.driverHasTakenLoad', { code: load.code });
  }

  /** A store's own load to its door: the load, the parcel it brings back, and the hub it waits at. */
  private doorLoadOf(vendorId: string, freightId: string): { load: Freight; parcel: Parcel; hub: Mdp } {
    if (!this.dispatch) throw refused('INVALID_STATE', said('refuse.callOff.loadsAreNotOpenHere'));
    let load: Freight;
    try {
      load = this.dispatch.requireFreightPublic(freightId);
    } catch {
      throw refused('NOT_FOUND', said('refuse.callOff.noLoadOfYoursBrings'));
    }
    if (!load.bringsBack || load.shipperDid !== vendorId) throw refused('NOT_FOUND', said('refuse.callOff.noLoadOfYoursBrings'));
    return { load, parcel: this.parcels.get(load.bringsBack.parcelId), hub: this.mdps.require(load.bringsBack.atMdpId) };
  }

  /**
   * WHAT WITHDRAWING A PERSON'S PARCEL WOULD DO NOW, for staff (the user, 2026-10-27: "Back to its shop, sender pays"): not yet
   * handed in, or still at the shop it was handed in at — withdrawn there; at a hub — turned round to the shop it was handed
   * in at, as a new parcel to its sender, at the price they pay there in cash as they collect it; anywhere else, why not.
   */
  withdrawPreview(parcelId: string, say: SayWhy = inEnglish): WithdrawView {
    const p = this.parcelOf(parcelId);
    const no = this.notWithdrawable(p);
    if (no) return { parcelId, outcome: 'no', why: say(no) };
    if (WITHDRAWN_BEFORE.includes(p.status)) return { parcelId, outcome: 'void', ...(p.status === 'At_PUDO' && p.originAgentDid ? { atShop: this.agents.get(p.originAgentDid).shopName } : {}) };
    const way = this.senderWay(p);
    if ('why' in way) return { parcelId, outcome: 'no', why: say(way.whySaid) };
    if (way.kind !== 'shop') return { parcelId, outcome: 'no', why: say(said('refuse.callOff.itCannotBeTurnedRound')) };
    return { parcelId, outcome: 'turn_round', amount: way.price, currency: way.quote.currency, backTo: way.shop.shopName, atHub: way.hub.name };
  }

  /**
   * STAFF WITHDRAW A PERSON'S PARCEL: voided where it has not left its first shop (ParcelService.cancel, as it always was);
   * at a hub, turned round there — its sender told where to collect it and what they pay, its receiver that it will not
   * come, the hub what to put on the box. Refused, before anything is written, where it cannot be done.
   */
  withdraw(parcelId: string, by: string, reason: string, now: number = Date.now()): WithdrawnView {
    const p = this.parcelOf(parcelId);
    const no = this.notWithdrawable(p);
    if (no) throw refused('INVALID_STATE', no);
    if (WITHDRAWN_BEFORE.includes(p.status)) {
      const done = this.parcels.cancel(parcelId, by, reason);
      return { parcelId, status: done.status, outcome: 'void' };
    }
    const way = this.senderWay(p);
    if ('why' in way) throw refused('INVALID_STATE', way.whySaid);
    if (way.kind !== 'shop') throw refused('INVALID_STATE', said('refuse.callOff.itCannotBeTurnedRound'));
    // Sorted already: in a bag still at the hub (one on the road would have taken the parcel with it). It comes out of it.
    const bag = this.totes.byIdMaybe(p.toteId); // 2026-12-09 — by its id, not every bag read (weakness B)
    if (bag?.status === 'in_transit') throw refused('INVALID_STATE', said('refuse.callOff.itsBagHasLeftThe2'));
    const { hub, shop, quote, price } = way;
    const { back } = this.parcels.turnRoundForSender(parcelId, { quote, hub: { mdpId: hub.mdpId, name: hub.name, zone: this.routing.hubEnd(hub.mdpId).zone }, toAgentDid: shop.did, by, reason }, now);
    if (bag?.parcels.includes(parcelId)) this.totes.takeOut(bag.code, parcelId, p.size);
    this.tellHub(hub, p, said('callOff.where.backToShopHandedIn', { shop: shop.shopName, back: back.parcelId }), said('callOff.todo.relabel', { back: back.parcelId }), said('callOff.hub.titleWithdrawnLabel'), bag?.code, { returnParcelId: back.parcelId }, said('callOff.hub.withdrawn'));
    const amount = back.shipmentCost ?? price;
    // (Its journey starts at the hub, now — said where it is made, ParcelService.startsAtHub, as for every parcel made at a hub.)
    // Its sender is told where to collect it and what they pay there; its receiver, that it will not come — in the app.
    void this.events?.publish(GlosEvent.Pudo.ParcelWithdrawn, { parcelId, returnParcelId: back.parcelId, hubName: hub.name, shopName: shop.shopName, amount, currency: parcelCurrency(back) }, { source: 'pudo' }).catch(() => undefined);
    return { parcelId, status: 'Returned', outcome: 'turn_round', amount, currency: parcelCurrency(back), returnParcelId: back.parcelId, backTo: shop.shopName, atHub: hub.name };
  }

  /**
   * The way to a shop for goods at a hub, worked out — the shop, the hub, the price — or why there is none. For a person's
   * goods whose load to their door no driver took (PersonDoorService, 2026-10-27): to the shop they would have gone to.
   */
  wayToShopFor(p: Parcel, shopDid: string): { hub: Mdp; shop: Agent; quote: ShipmentQuote; price: number } | { why: string; whySaid: Said } {
    if (!p.atMdpId) return noWay(said('refuse.callOff.nobodyRecordedHub'));
    let shop: Agent;
    try {
      shop = this.agents.get(shopDid);
    } catch {
      return noWay(said('refuse.callOff.shopGoneFromNetwork'));
    }
    const way = this.toShop(p, this.mdps.require(p.atMdpId), shop, false);
    if ('why' in way) return way;
    if (way.kind !== 'shop') return noWay(said('refuse.callOff.cannotGoToShopFromThere'));
    return { hub: way.hub, shop: way.shop, quote: way.quote, price: way.price };
  }

  /** Why staff cannot withdraw it where it is — or nothing. A store's parcel is the store's to call off. */
  private notWithdrawable(p: Parcel): Said | undefined {
    if (p.vendorId) return said('refuse.callOff.storesParcelIsTheStores');
    if (p.returnOf) return said('refuse.callOff.takesGoodsBackToSender');
    if (p.held) return said('refuse.callOff.itIsHeld');
    if (WITHDRAWN_BEFORE.includes(p.status) || p.status === 'At_MDP') return undefined;
    if (p.status === 'Returned' && p.returnParcelId) return said('refuse.callOff.backToSenderAlready', { parcel: p.returnParcelId });
    return WITHDRAW_WHY_NOT[p.status] ?? said('refuse.callOff.cannotBeWithdrawnNow', { status: codeSaid('parcel', p.status) });
  }

  /** The way back for a person's goods at a hub: to the shop they were handed in at, worked out — or why there is none. */
  private senderWay(p: Parcel): WayBack {
    if (!p.atMdpId) return noWay(said('refuse.callOff.nobodyRecordedHub'));
    if (!p.originAgentDid) return noWay(said('refuse.callOff.nobodyRecordedShop'));
    return this.toShop(p, this.mdps.require(p.atMdpId), this.agents.get(p.originAgentDid), false);
  }

  /** A parcel by its number, or one that does not exist. */
  private parcelOf(parcelId: string): Parcel {
    try {
      return this.parcels.get(parcelId);
    } catch {
      throw refused('NOT_FOUND', said('refuse.callOff.noParcel', { parcelId }));
    }
  }

  /** A store raises the most it pays for its parcel's way to its door, while no driver has taken the load. */
  raiseMaxSpend(vendorId: string, freightId: string, amount: number): MaxSpendView {
    if (!this.dispatch) throw refused('INVALID_STATE', said('refuse.callOff.loadsAreNotOpenHere'));
    const f = this.dispatch.raiseMaxSpend(freightId, vendorId, amount);
    return { freightId: f.freightId, code: f.code, maxSpend: f.maxSpend ?? amount };
  }

  /** Delivered at the store's door: the store holds its goods again. */
  private cameHome(freightId: string): void {
    try {
      const f = this.dispatch?.requireFreightPublic(freightId);
      if (!f?.bringsBack) return;
      // 2026-12-09 — said as phrases beside the English, so a reader is told it in their language (C2).
      const name = f.proofOfDelivery?.receiverName;
      const at = f.deliveredAt ?? new Date().toISOString();
      if (f.shipperDid && this.vendors.has(f.shipperDid)) {
        this.parcels.handOnHome(f.bringsBack.parcelId, { kind: 'sender', id: f.shipperDid }, name ? said('custodyNote.backAtStoreDoorReceivedBy', { name }) : said('custodyNote.backAtStoreDoor'), at);
        return;
      }
      // A person's own door, paid first (2026-10-27): the goods end in their hands — known by the number, as at a counter.
      const p = this.parcels.get(f.bringsBack.parcelId);
      this.parcels.handOnHome(p.parcelId, { kind: 'receiver', id: p.receiverPhoneHash ?? 'receiver' }, name ? said('custodyNote.atSenderDoorReceivedBy', { name }) : said('custodyNote.atSenderDoor'), at);
    } catch (err) {
      this.logger.warn(`home leg of load ${freightId} not written: ${(err as Error).message}`);
    }
  }

  /** Where it can come back to, for this parcel and this choice — or why nowhere. Nothing is written. */
  private wayBack(p: Parcel, vendorId: string, backTo: string | undefined): WayBack {
    if (p.held) return noWay(said('refuse.callOff.itIsHeld'));
    if (!p.atMdpId) return noWay(said('refuse.callOff.nobodyRecordedHub'));
    const hub = this.mdps.require(p.atMdpId);
    const door = this.dispatch ? this.doorOf(vendorId) : undefined;
    // Its own door, wherever it was handed in (the user, 2026-10-27: "parcel return to a door should be optional too").
    if (backTo === 'door') return this.doorWay(p, vendorId, hub, door);
    if (p.originAgentDid) {
      // Handed in at a shop: back to that shop (the user, 2026-10-27) — or the store's door, above. No other shop.
      if (backTo && backTo !== p.originAgentDid) return noWay(said('refuse.callOff.onlyOriginOrDoor'));
      const way = this.toShop(p, hub, this.agents.get(p.originAgentDid), false);
      return 'why' in way || !door || way.kind !== 'shop' ? way : { ...way, door };
    }
    // NOT HANDED IN AT A SHOP — collected at the store's own door, or handed in at a hub: the store says where it comes back
    // to (the user, 2026-10-27: "let the store pick"; "the store door could be a location as well").
    if (!backTo) return { kind: 'pick', hub, ...(door ? { door } : {}) };
    return this.pickedShop(p, hub, backTo);
  }

  /** A shop the store picked by its id: one that receives, that the hub sends toward — or why not. */
  private pickedShop(p: Parcel, hub: Mdp, backTo: string): WayBack {
    let shop: Agent;
    try {
      shop = this.agents.get(backTo);
    } catch {
      return noWay(said('refuse.callOff.noSuchShop'));
    }
    return this.toShop(p, hub, shop, true);
  }

  /** The way to the store's own door as a load, worked out — or why there is none. */
  private doorWay(p: Parcel, vendorId: string, hub: Mdp, door: Door | undefined): WayBack {
    if (!this.dispatch) return noWay(said('refuse.callOff.doorNotOpen'));
    if (!door) return noWay(said('refuse.callOff.noPlaceOnMap'));
    const end = this.routing.hubEnd(hub.mdpId);
    if (end.country !== door.country) return noWay(said('refuse.callOff.doorCrossesBorder'));
    const guide = this.dispatch.doorGuide({ from: end.location, to: door.location, weightKg: p.weightKg, fragile: p.fragile ?? false, shipperDid: vendorId }).suggestedMax;
    return { kind: 'door', hub, door, guide, currency: this.vendors.currencyOf(this.vendors.get(vendorId)) ?? parcelCurrency(p) };
  }

  /** The way back to a shop, worked out — or why there is none. `picked`: the store chose it, so it must be one that receives. */
  private toShop(p: Parcel, hub: Mdp, shop: Agent, picked: boolean): WayBack {
    const carriesOn = said(picked ? 'refuse.callOff.pickAnotherShop' : p.vendorId ? 'refuse.callOff.carriesOnToBuyer' : 'refuse.callOff.carriesOnToReceiver');
    if (picked && (!RECEIVING.includes(shop.status) || this.agents.notOpenYet(shop))) return noWay(said('refuse.callOff.shopNotTakingParcels', { shop: shop.shopName }));
    // The same test as any new parcel naming a shop: held over its ID, its licence lapsed, or resting, it is named by none.
    try {
      this.agents.assertNamedAtMint(shop.did);
    } catch {
      return noWay(picked ? said('refuse.callOff.shopNotTakingForNow', { shop: shop.shopName }) : said('refuse.callOff.shopNotTakingBack', { shop: shop.shopName, carriesOn }));
    }
    // The hub must be able to sort it toward that shop — to it, or to the hub serving its area — or the goods would wait there
    // under a new label with nowhere to go.
    try {
      this.mdps.nextHop(hub, shop.zone, shop.did);
    } catch {
      return noWay(said('refuse.callOff.hubSendsNothing', { hub: hub.name, zone: shop.zone, shop: shop.shopName, carriesOn }));
    }
    // Sold by the store's company — or, for a person's goods paid for at the counter they come back to, that shop's.
    const seller = p.vendorId ? this.vendors.entityIdOf(this.vendors.get(p.vendorId)) : this.agents.entityIdOf(shop);
    // The same box, measured as it was: re-measured, it could change size between two legs of one journey.
    const measured = p.dimensionsCm ? measuredFactor({ ...p.dimensionsCm, kg: p.weightKg }) : undefined;
    let quote: ShipmentQuote;
    try {
      quote = this.routing.quoteShipmentFrom(this.routing.hubEnd(hub.mdpId), shop.did, p.size, seller, measured, { kg: p.weightKg, fragile: p.fragile, dims: p.dimensionsCm, replan: true });
    } catch (e) {
      if (e instanceof GlosError) return noWay(said('refuse.callOff.cannotBeBroughtBack', { hub: hub.name, why: e.said ?? e.message }));
      throw e;
    }
    if (quote.crossesBorder) return noWay(said('refuse.callOff.crossesBorder', { carriesOn }));
    // What the new parcel will cost, exactly as it is billed: the cheapest way back, and the cover a store buys with it (a
    // person's send carries none, as a counter send never did).
    const premium = p.vendorId ? coverFor({ declaredValue: p.declaredValue, ...quote.insurance }).premium : 0;
    const price = Math.round((quote.locked.gross + premium) * 100) / 100;
    return { kind: 'shop', hub, shop, quote, price };
  }

  /** The store's own door: its collection point where it has one, else its own pin on the map. */
  private doorOf(vendorId: string): Door | undefined {
    const v = this.vendors.get(vendorId);
    const country = this.vendors.dockCountryOf(v);
    if (v.collection) return { label: v.collection.label, location: v.collection.location, country };
    if (v.location) return { label: v.address?.trim() || v.name, location: v.location, country };
    return undefined;
  }

  /** The hub has a box that is no longer going where its label says: what to do, said where the floor reads it. */
  private tellHub(hub: Mdp, old: Parcel, where: Said, todo: Said, title: Said, bagCode: string | undefined, data: Record<string, string>, what: Said = said('callOff.hub.calledOff')): void {
    const outOfBag = bagCode ? said('callOff.hub.outOfBag', { bag: bagCode }) : '';
    const body = said('callOff.hub.body', { parcel: old.parcelId, what, where, outOfBag, todo });
    void this.notifications
      ?.notify(hub.did, { kind: 'hub_arrival', ...noticeOf(title, body), link: '/', tag: `called-off:${old.parcelId}`, data: { parcelId: old.parcelId, ...data } })
      .catch((err: Error) => this.logger.warn(`called-off notice not sent: ${err.message}`));
  }

  private nameOf(driverDid: string): string | undefined {
    try {
      return this.drivers?.get(driverDid).displayName ?? undefined;
    } catch {
      return undefined;
    }
  }

  private refundOf(p: Parcel): number {
    return p.paidStatus === 'ParcelPaid' && (p.shipmentCost ?? 0) > 0 ? (p.shipmentCost ?? 0) : 0;
  }

  private whyNot(p: Parcel): Said {
    if (p.status === 'Returned' && p.returnParcelId) return said('refuse.callOff.backAlreadyAs', { parcel: p.returnParcelId });
    if (p.status === 'Returned' && p.returnLoad) return said('refuse.callOff.backAlreadyToDoor', { code: p.returnLoad.code });
    return WHY_NOT[p.status] ?? said('refuse.callOff.cannotBeCalledOffNow', { status: codeSaid('parcel', p.status) });
  }

  /** The store's own parcel, or one it cannot tell from a parcel that does not exist. */
  private owned(vendorId: string, parcelId: string): Parcel {
    let p: Parcel;
    try {
      p = this.parcels.get(parcelId);
    } catch {
      throw refused('NOT_FOUND', said('refuse.callOff.noOrder', { parcelId }));
    }
    if (p.vendorId !== vendorId) throw refused('NOT_FOUND', said('refuse.callOff.noOrder', { parcelId }));
    return p;
  }
}
