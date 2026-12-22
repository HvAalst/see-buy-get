import { Injectable, Optional } from '@nestjs/common';
import { ZoneMapService } from './zone-map.service';
import { BusinessRateService } from './business-rate.service';
import { DropOffMoveService, MoveView, MovedView } from './drop-off-move.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { EntityService } from '../../foundation/entity/entity.service';
import { FundingService } from '../../foundation/funding/funding.service';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { isPlausiblePhone, normalizePhone } from '../../foundation/identity/phone';
import { AgentService } from './agent.service';
import { CallOffService } from './call-off.service';
import { CargoService } from './cargo.service';
import { dealtWithOf, ParcelService, parcelCurrency, type VendorOrdersQuery } from './parcel.service';
import { classifySize, measuredFactor } from './pudo.config';
import type { Parcel, Vendor } from './pudo.types';
import { RoutingService } from './routing.service';
import { VendorService, type VendorLedgerQuery } from './vendor.service';
import type { ActingMember } from './business.service';
import type { Entity } from '../../foundation/entity/entity.types';
import { MediaService } from './media.service';
import { DockService } from './dock.service';
import { DispatchService } from './dispatch.service';
import { BusinessDoorService } from './business-door.service';
import { SiteService, type SiteKind } from './site.service';
import { haversineKm } from './geo';
import type { Agent } from './pudo.types';
import type { ShipmentQuote } from './routing.service';
import type { HumanOffPlanReason } from './route-plan.types';
import { inEnglish, refused, type SayWhy } from './notice-words/refuse';
import { scanNoteOf } from './load-shown';
import { number, said } from './notice-words/say';
import type {
  BusinessCallOffView,
  BusinessParcelAccountView,
  BusinessParcelDetail,
  BusinessParcelDto,
  BusinessParcelLabel,
  BusinessParcelList,
  BusinessParcelRow,
  BusinessParcelSent,
  BusinessParcelTrial,
  BusinessSealBagDto,
  DockView,
  ParcelBook,
  ParcelCollection,
  ParcelPriceView,
  ParcelEnd,
  ParcelSender,
} from './business-parcel.types';

/**
 * WHO IS SENDING: a person in the business, signed in as themselves — or the business's own system, by its company key
 * (2026-10-29). Both go through the same steps and meet the same checks; the name is what the parcel's "sent by" says.
 */
export interface ParcelActor {
  entity: Entity;
  name: string;
  personDid?: string;
}

/** A member of the business, as a sender. */
export function memberActor(a: ActingMember): ParcelActor {
  return { entity: a.entity, name: a.member.name, ...(a.member.personDid ? { personDid: a.member.personDid } : {}) };
}

/** The places of its own a business can be collected from: not a port's gate, nor a clearing place. */
const OWN_PLACES: SiteKind[] = ['delivery', 'loading'];
/** How far the nearest shop may be from its place for the place to take that shop's delivery area. */
export const COLLECT_NEAR_KM = 30;

/** A parcel checked and priced, before anything is written. */
interface Checked {
  v: Vendor;
  /** The shop it is handed in at — or none, collected from its own place. */
  origin?: string;
  originZone?: string;
  dest: string;
  receiver: string;
  dims: { l: number; w: number; h: number };
  kg: number;
  size: string;
  quote: ShipmentQuote;
  routeMode: 'flexible' | 'locked';
  price: number;
  /** Delivered to its own place: the place, the shop nearest it it goes via, and the most for the last leg. */
  door?: { site: { siteId: string; name: string; location: { lat: number; lng: number } }; shop: Agent; maxSpend: number };
}

/** Parcels that have nothing more for the receiver to collect: the code is not shown for them. */
const DONE: Parcel['status'][] = ['Delivered', 'Voided', 'Returned', 'Lost'];

/**
 * A BUSINESS'S PARCELS (the user, 2026-10-29: "Billed to the business"; "A prepaid balance").
 *
 * The money is a store's money, on purpose: a business opens a PARCEL ACCOUNT — a till with the company of ours in its
 * country, held as a store record that nobody signs in to — tops it up by M-Pesa or bank, and every parcel is paid from it
 * when it is sent (no balance, no label). Refunds, the flexible route's money back and upheld claims go back into it, as
 * they do for a store, because they run through the same steps. Its loads stay what they were: a match it settles with
 * the carrier itself (rule: who pays for a load).
 *
 * WHO MAY: anybody in the business who may act sends, tops up and calls a parcel off; a viewer reads (the member guard).
 * Staff send nothing in a business's name — these routes answer a business sign-in and nobody else.
 */
@Injectable()
export class BusinessParcelService {
  /** Who in the business sent each parcel. Apart from the parcel, which travels. */
  private readonly senders = new PersistentMap<string, ParcelSender>('business-parcel-senders');

  constructor(
    private readonly vendors: VendorService,
    private readonly parcels: ParcelService,
    private readonly routing: RoutingService,
    private readonly agents: AgentService,
    private readonly cargo: CargoService,
    private readonly funding: FundingService,
    private readonly entities: EntityService,
    private readonly callOffs: CallOffService,
    private readonly media: MediaService,
    private readonly dock: DockService,
    private readonly sites: SiteService,
    private readonly dispatch: DispatchService,
    private readonly doors: BusinessDoorService,
    @Optional() private readonly moves?: DropOffMoveService,
    // 2026-11-09 — a zone its company delivers no doors in, or does not serve (zone flags).
    @Optional() private readonly zones?: ZoneMapService,
    // 2026-11-12 — its own rate (the owner's D3).
    @Optional() private readonly rates?: BusinessRateService,
  ) {}

  /* ------------------------------------------------------------------ the account -- */

  /** The account, its balance and what waits to be confirmed — or whether one can be opened here. */
  account(who: ParcelActor): BusinessParcelAccountView {
    const v = this.vendors.forBusiness(who.entity.entityId);
    if (!v) {
      const whyNot = this.whyNoAccount(who.entity.jurisdiction ?? '');
      return { open: false, canOpen: !whyNot, ...(whyNot ? { whyNot } : {}), sent: 0, unpaid: 0, moving: 0 };
    }
    this.vendors.keepBusinessName(v.vendorId, who.entity.name);
    const stats = this.parcels.vendorOrderStats(v.vendorId);
    const company = this.vendors.settledBy(v);
    const waiting = this.funding.openFor(v.vendorId);
    const terms = this.entities.topUpFeeFor(this.vendors.entityIdOf(v), 0);
    return {
      open: true,
      canOpen: true,
      balance: this.vendors.balanceOrNone(v.vendorId),
      ...(company ? { company } : {}),
      ...(waiting ? { waiting: { reference: waiting.reference, amount: waiting.amount, currency: waiting.currency, openedAt: waiting.openedAt, ...(waiting.pushed ? { pushed: true } : {}), ...(waiting.instructions ? { instructions: waiting.instructions } : {}), ...(waiting.link ? { link: waiting.link } : {}) } } : {}),
      ...(terms.freeAbove > 0 && terms.charge > 0 ? { terms: { freeAbove: terms.freeAbove, amount: terms.charge } } : {}),
      sent: stats.total,
      unpaid: stats.unpaid,
      moving: stats.active,
      ...(v.collection ? { collection: this.collectionOf(v) } : {}),
      // 2026-11-12 — its own rate, where the country's staff gave it one (the owner's D3): read here, never changed.
      ...(this.rates?.ownRate(v.vendorId) ? { rate: this.rates.ownRate(v.vendorId) } : {}),
      ...(v.emailCodeToBuyers ? { emailCode: true } : {}),
    };
  }

  /** 2026-11-15 — email the collection code to its receivers, or stop (plan R3): the account's own setting. */
  emailCode(who: ParcelActor, on: boolean): BusinessParcelAccountView {
    const v = this.requireAccount(who);
    this.vendors.updateProfile(v.vendorId, { emailCodeToBuyers: on });
    return this.account(who);
  }

  /* -------------------------------------------------- collected from its own place -- */

  /**
   * ONE OF ITS OWN PLACES AS WHERE DRIVERS COLLECT ITS PARCELS (the user, 2026-10-29: "they can set their own (business
   * address) pick up"). A store's dock, made from a place the business saved: its pin, its name, and the delivery area of
   * the shop nearest to it — which is what routes a bag from there. Refused where no shop of ours is near: a driver has
   * nowhere to be routed to. Its parcels are then bagged there, and a driver collects the closed bag.
   */
  collectFrom(who: ParcelActor, siteId: string, bays?: number, closedRoom?: number): BusinessParcelAccountView {
    const v = this.requireAccount(who);
    const site = this.sites.require(who.entity.entityId, siteId);
    if (!OWN_PLACES.includes(site.kind)) throw refused('INVALID_INPUT', said('refuse.businessParcel.isAPortOrA', { name: site.name }), { field: 'siteId' });
    const near = this.nearestShop(site.location);
    if (!near) throw refused('INVALID_STATE', said('refuse.businessParcel.noShopOfOursIs', { COLLECT_NEAR_KM, name: site.name }), { field: 'siteId' });
    this.vendors.setCollectionPoint(v.vendorId, { label: site.name, zone: near.zone, country: this.agents.countryOf(near), location: site.location, ...(bays ? { bays } : {}), ...(closedRoom !== undefined ? { closedRoom } : {}), siteId: site.siteId, locationFrom: site.from });
    return this.account(who);
  }

  /**
   * 2026-11-06 — ITS ROOM FOR BAGS AT ITS OWN PLACE, SAID AGAIN (the owner: "go ahead"), as a shop says it under Set up
   * shelves: the bags it works on at once, and the closed bags it keeps in a corner. The place stays as it is — choosing it
   * again would read its area afresh from the shop nearest to it.
   */
  collectRoom(who: ParcelActor, bays: number, closedRoom: number): BusinessParcelAccountView {
    const v = this.requireCollecting(who);
    const c = v.collection!;
    this.vendors.setCollectionPoint(v.vendorId, { label: c.label, zone: c.zone, ...(c.country ? { country: c.country } : {}), location: c.location, bays, closedRoom, ...(c.siteId ? { siteId: c.siteId } : {}), ...(c.locationFrom ? { locationFrom: c.locationFrom } : {}) });
    return this.account(who);
  }

  /** Stop collecting there. Bags a driver has already taken stay with that driver. */
  stopCollecting(who: ParcelActor): BusinessParcelAccountView {
    const v = this.requireAccount(who);
    if (!v.collection) throw refused('INVALID_STATE', said('refuse.businessParcel.yourParcelsAreNotCollected'));
    this.vendors.clearCollectionPoint(v.vendorId);
    return this.account(who);
  }

  /** The day's bagging at its own place: what waits, by where it goes; the bags there; how much room is left. */
  dockView(who: ParcelActor): DockView {
    const v = this.requireCollecting(who);
    const plan = this.dock.plan(v.vendorId);
    return {
      collection: this.collectionOf(v),
      // What is still to be bagged: a parcel in a bag waits in the bag, not here.
      groups: plan.groups
        .map((g) => ({ key: g.key, label: g.label, parcels: g.parcelIds.map((id) => this.parcels.get(id)).filter((p) => !p.toteId).map((p) => this.rowOf(p)), ...(g.openBagCode ? { openBagCode: g.openBagCode } : {}) }))
        .filter((g) => g.parcels.length > 0),
      bags: plan.bags.map((b) => ({ code: b.code, ...(b.destinationLabel ? { destination: b.destinationLabel } : {}), parcelIds: b.parcelIds, fillPct: b.fillPct, status: b.status, check: b.check, ...(b.typingClosed ? { typingClosed: true } : {}) })),
      capacity: plan.staging.capacity,
      used: plan.staging.used,
      free: plan.staging.free,
      closedWaiting: plan.staging.closed.waiting,
      corner: plan.staging.closed.corner,
      ways: plan.ways,
    };
  }

  /**
   * 2026-12-04 — a bag at its own place, its code for the screen: it changes every 30 seconds, so a driver scans it there
   * (the owner: "I love the idea of point 1 and 2"). Only a bag standing there.
   */
  dockBagSticker(who: ParcelActor, code: string): { code: string; qr: string; check: string; changesAt: string; typingClosed: boolean } {
    return this.dock.liveTag(this.requireCollecting(who).vendorId, code);
  }

  /**
   * 2026-11-06 — its waiting parcels sent through another hub than their plans', the reason said (the owner: "I follow point
   * 1 to 6"): DockService.sendAnotherWay — kept on each, and from then they are bagged for that hub.
   */
  sendAnotherWay(who: ParcelActor, input: { parcelIds: string[]; toHubId: string; offPlanReason: HumanOffPlanReason; offPlanNote?: string }): DockView {
    const v = this.requireCollecting(who);
    for (const id of input.parcelIds) this.owned(v, id);
    this.dock.sendAnotherWay(v.vendorId, input.parcelIds, input.toHubId, { reason: input.offPlanReason, ...(input.offPlanNote?.trim() ? { note: input.offPlanNote.trim() } : {}) });
    return this.dockView(who);
  }

  openBag(who: ParcelActor, destZone: string): DockView {
    this.dock.openBag(this.requireCollecting(who).vendorId, destZone);
    return this.dockView(who);
  }

  fillBag(who: ParcelActor, code: string, parcelId: string): DockView {
    const v = this.requireCollecting(who);
    this.owned(v, parcelId);
    this.dock.fillBag(code, v.vendorId, parcelId);
    return this.dockView(who);
  }

  /** Close a bag for the road — its seal's number and a photograph — and the drivers near are told there is one to collect. */
  sealBag(who: ParcelActor, code: string, input: BusinessSealBagDto): DockView {
    const v = this.requireCollecting(who);
    this.dock.sealBag(code, v.vendorId, { closure: input.closure, ...(input.acknowledgeShortShip ? { acknowledgeShortShip: true } : {}), ...(input.shortShipReason?.trim() ? { shortShipReason: input.shortShipReason.trim() } : {}), by: who.name });
    return this.dockView(who);
  }

  /**
   * WHAT IT COSTS, before anything is sent: from a shop, or from its own place, to a shop — priced on the measurements,
   * the way the send will price it.
   */
  price(who: ParcelActor, q: { origin: string; dest?: string; toPlace?: string; l: number; w: number; h: number; kg: number; fragile?: boolean }): ParcelPriceView {
    const v = this.requireAccount(who);
    const own = q.origin === 'own';
    const door = q.toPlace ? this.doorTo(who, q.toPlace) : undefined;
    const dest = door ? door.shop.did : q.dest;
    if (!dest) throw refused('FIELD_REQUIRED', said('refuse.businessParcel.chooseTheShopItIs'), { field: 'dest' });
    const { quote } = this.quoteOf(v, own ? undefined : q.origin, dest, { l: q.l, w: q.w, h: q.h }, q.kg, q.fragile ?? false);
    const suggestedMax = door ? this.dispatch.doorGuide({ from: door.shop.location, to: door.site.location, weightKg: q.kg, fragile: q.fragile ?? false, shipperDid: v.vendorId }).suggestedMax : undefined;
    return {
      flexible: quote.flexible.gross,
      locked: quote.locked.gross,
      currency: quote.currency,
      crossesBorder: quote.crossesBorder,
      // 2026-11-23 — to another EU country on its road route: the app asks the word on what it holds (step 3b).
      ...(quote.withinUnion ? { withinUnion: { fromCountry: quote.withinUnion.fromCountry, toCountry: quote.withinUnion.toCountry } } : {}),
      ...(door ? { door: { via: door.shop.shopName, viaDid: door.shop.did, suggestedMax: suggestedMax! } } : {}),
      ...(quote.zone ? { priceList: { from: quote.zone.fromName, to: quote.zone.toName, band: quote.zone.bandName } } : {}),
    };
  }

  /** Post the last leg to its own place now — after a top-up, where it waited for the money. */
  postDoor(who: ParcelActor, parcelId: string): BusinessParcelDetail {
    const v = this.requireAccount(who);
    this.owned(v, parcelId);
    this.doors.postNow(v.vendorId, parcelId);
    return this.detail(who, parcelId);
  }

  /** Raise the most it pays a driver for the last leg, while nobody has taken it. */
  raiseDoor(who: ParcelActor, parcelId: string, maxSpend: number): BusinessParcelDetail {
    const v = this.requireAccount(who);
    this.owned(v, parcelId);
    this.doors.raise(v.vendorId, parcelId, maxSpend);
    return this.detail(who, parcelId);
  }

  /** One of its own places as where a parcel is delivered: the place, and the shop nearest it the parcel goes via. */
  private doorTo(who: ParcelActor, siteId: string): { site: { siteId: string; name: string; location: { lat: number; lng: number } }; shop: Agent } {
    const site = this.sites.require(who.entity.entityId, siteId);
    if (!OWN_PLACES.includes(site.kind)) throw refused('INVALID_INPUT', said('refuse.businessParcel.isAPortOrA', { name: site.name }), { field: 'toOwnPlace.siteId' });
    // 2026-11-09 — a place in a zone its company delivers no doors in (or does not serve): said by name, before anything else.
    this.zones?.refuseNoDoor(who.entity.jurisdiction, site.location);
    const shop = this.nearestShop(site.location);
    if (!shop) throw refused('INVALID_STATE', said('refuse.businessParcel.noShopOfOursIs2', { COLLECT_NEAR_KM, name: site.name }), { field: 'toOwnPlace.siteId' });
    return { site: { siteId: site.siteId, name: site.name, location: site.location }, shop };
  }

  /** Open the account. Asked again, it answers the one there is. */
  open(who: ParcelActor): BusinessParcelAccountView {
    const e = who.entity;
    this.vendors.openForBusiness({ entityId: e.entityId, did: e.did, name: e.name, country: e.jurisdiction ?? '' });
    return this.account(who);
  }

  /** Ask to pay money in. A rail confirms it; nothing is credited on our word or the business's. */
  async topUp(who: ParcelActor, amount: number, phone?: string): Promise<BusinessParcelAccountView> {
    const v = this.requireAccount(who);
    await this.funding.open({ payerKind: 'vendor', payerDid: v.vendorId, amount, payerPhone: phone?.trim() || undefined, back: 'business' });
    return this.account(who);
  }

  /** The account's book: every top-up, every parcel paid, every refund. */
  book(who: ParcelActor, q: VendorLedgerQuery): ParcelBook {
    const v = this.requireAccount(who);
    const page = this.vendors.vendorLedgerPage(v.vendorId, q);
    const currency = this.vendors.currencyOf(v) ?? '';
    return {
      items: page.items.map((r) => ({ id: r.id, type: r.type, sign: r.sign, amount: r.amount, currency: r.currency ?? currency, ...(r.parcelId ? { parcelId: r.parcelId } : {}), ...(r.note ? { note: r.note } : {}), at: r.at })),
      total: page.total,
      balance: this.vendors.balanceOrNone(v.vendorId),
    };
  }

  /* -------------------------------------------------------------------- sending -- */

  /**
   * SEND ONE: priced on what it measures, paid from the balance, and given its label once paid. Refused before anything is
   * written where it cannot go as a parcel: too big (it goes as a load), across a border (its commercial invoice is not
   * taken here yet), or at a price that moved since it was shown.
   */
  private check(who: ParcelActor, input: BusinessParcelDto): Checked {
    const v = this.requireAccount(who);
    const origin = input.originPudoDid?.trim() || undefined;
    const toPlace = input.toOwnPlace;
    if (toPlace && input.destPudoDid?.trim()) throw refused('INVALID_INPUT', said('refuse.businessParcel.deliveredToYourPlaceOr'), { field: 'destPudoDid' });
    const door = toPlace ? this.doorTo(who, toPlace.siteId) : undefined;
    if (door && !(Number(toPlace!.maxSpend) > 0)) throw refused('FIELD_REQUIRED', said('refuse.businessParcel.sayTheMostYouWill'), { field: 'toOwnPlace.maxSpend' });
    const dest = door ? door.shop.did : input.destPudoDid?.trim();
    const own = input.fromOwnPlace === true;
    if (own && origin) throw refused('INVALID_INPUT', said('refuse.businessParcel.collectedFromYourPlaceOr'), { field: 'originPudoDid' });
    if (!own && !origin) throw refused('FIELD_REQUIRED', said('refuse.businessParcel.chooseTheShopItIs2'), { field: 'originPudoDid' });
    if (own && !v.collection) throw refused('INVALID_STATE', said('refuse.businessParcel.chooseThePlaceOfYours'), { field: 'fromOwnPlace' });
    if (!dest) throw refused('FIELD_REQUIRED', said('refuse.businessParcel.chooseTheShopItIs3'), { field: 'destPudoDid' });
    // 2026-11-05 — handed in and collected at the one shop is a same-shop parcel (it was refused): one stop, the shop's fee
    // once. Not yet where the shop then takes it on to the business's own place: that leg is its own, and not checked for it.
    if (origin && origin === dest && door) throw refused('INVALID_INPUT', said('refuse.businessParcel.itIsHandedInAt'), { field: 'originPudoDid' });
    if (origin) this.agents.assertNamedAtMint(origin);
    this.agents.assertNamedAtMint(dest);
    const dial = catalogueEntry(who.entity.jurisdiction ?? '')?.dialCode;
    const receiver = normalizePhone(input.receiverMobile ?? '', dial);
    if (!isPlausiblePhone(receiver)) throw refused('FIELD_REQUIRED', said('refuse.businessParcel.giveTheNumberOfThe'), { field: 'receiverMobile' });
    const dims = input.dimensionsCm;
    const kg = Number(input.weightKg);
    const { quote, size } = this.quoteOf(v, origin, dest, dims, kg, input.fragile ?? false);
    if (quote.crossesBorder) {
      throw refused('INVALID_STATE', said('refuse.businessParcel.aParcelAcrossABorder'), { crossings: quote.crossings.map((c) => `${c.fromCountry}→${c.toCountry}`) });
    }
    // 2026-11-23 — to another EU country: on its road route, at its price (the quote asked it, step 3b); the word on what it holds
    // is asked where the parcel is written (createInbound).
    const routeMode: 'flexible' | 'locked' = input.routeMode === 'locked' ? 'locked' : 'flexible';
    const price = (routeMode === 'locked' ? quote.locked : quote.flexible).gross;
    // Against the gross: the money that leaves the balance. A price that moved is said, never billed silently.
    if (input.expectedTotal != null && Math.abs(input.expectedTotal - price) > 0.001) {
      throw refused('PRICE_CHANGED', said('refuse.businessParcel.priceChanged', { amount: number(price.toFixed(2), price, 2), currency: quote.currency }), { newTotal: price });
    }
    // The photograph of what is inside: the business's own, held by us and used for nothing else — asked here, so a test key
    // is refused it exactly as a live one is.
    if (!this.media.mayAdopt(input.contentPhotoRef, who.entity.did)) {
      throw refused('PHOTO_REQUIRED', said('refuse.businessParcel.weDoNotHoldThat'), { field: 'contentPhotoRef' });
    }
    return { v, ...(origin ? { origin } : { originZone: v.collection!.zone }), dest, receiver, dims: { l: dims.l, w: dims.w, h: dims.h }, kg, size, quote, routeMode, price, ...(door ? { door: { ...door, maxSpend: Math.round(Number(toPlace!.maxSpend) * 100) / 100 } } : {}) };
  }

  /**
   * A TEST KEY'S SEND (2026-10-29): every check a live send meets, and the price — and nothing written, nothing paid. Says
   * whether the balance would cover it today.
   */
  trial(who: ParcelActor, input: BusinessParcelDto): BusinessParcelTrial {
    const c = this.check(who, input);
    const balance = this.vendors.balanceOrNone(c.v.vendorId);
    // Delivered to its own place, the balance must hold the last leg's most as well, by the time it is ready at the shop.
    const needed = c.price + (c.door?.maxSpend ?? 0);
    return { test: true, price: c.price, currency: c.quote.currency, routeMode: c.routeMode, size: c.size, covered: (balance ?? 0) + 1e-9 >= needed, balance };
  }

  send(who: ParcelActor, input: BusinessParcelDto): BusinessParcelSent {
    const { v, origin, originZone, dest, receiver, dims, kg, quote, routeMode, door } = this.check(who, input);
    const { parcel, paid } = this.parcels.createInbound({
      vendorId: v.vendorId,
      ...(input.reference?.trim() ? { externalOrderId: input.reference.trim() } : {}),
      ...(origin ? { originAgentDid: origin } : { originZone }),
      destAgentDid: dest,
      buyerMobile: receiver,
      // 2026-11-15 — the receiver's email and name, and this parcel's choice to email the code (plan R3).
      ...(input.receiverEmail?.trim() ? { buyerEmail: input.receiverEmail.trim() } : {}),
      ...(input.receiverLanguage ? { buyerLang: input.receiverLanguage } : {}),
      ...(input.receiverName?.trim() ? { receiverName: input.receiverName.trim() } : {}),
      ...(input.emailCode !== undefined ? { emailCode: input.emailCode } : {}),
      dimensionsCm: { l: dims.l, w: dims.w, h: dims.h },
      weightKg: kg,
      contentPhotoRef: input.contentPhotoRef,
      fragile: input.fragile ?? false,
      ...(input.natureCode ? { natureCode: input.natureCode } : {}),
      ...(input.items?.length ? { items: input.items.map((i) => ({ name: i.name.trim(), qty: i.qty })) } : {}),
      ...(input.declaredValue != null ? { declaredValue: input.declaredValue } : {}),
      shippingPolicy: v.shippingPolicy,
      routeMode,
      quote,
      // 2026-11-23 — to another EU country on its road route: the business's word on what it holds (step 3b).
      noGoodsWithOwnRules: input.noGoodsWithOwnRules,
    });
    // Delivered to its own place: its last leg, posted once it is ready at the shop.
    if (door) {
      this.doors.open({ parcelId: parcel.parcelId, entityId: who.entity.entityId, vendorId: v.vendorId, siteId: door.site.siteId, label: door.site.name, location: door.site.location, country: this.agents.countryOf(door.shop), shopDid: door.shop.did, shopName: door.shop.shopName, maxSpend: door.maxSpend, currency: quote.currency });
    }
    const sender: ParcelSender = { parcelId: parcel.parcelId, entityId: who.entity.entityId, personDid: who.personDid ?? '', name: who.name, at: new Date().toISOString() };
    this.senders.set(parcel.parcelId, sender);
    return { parcel: this.detailOf(parcel), paid, balance: this.vendors.balanceOrNone(v.vendorId) };
  }

  /** Pay for one that the balance could not cover when it was sent — after a top-up. */
  settle(who: ParcelActor, parcelId: string): BusinessParcelSent {
    const v = this.requireAccount(who);
    this.owned(v, parcelId);
    const { parcel, paid } = this.parcels.settleUnpaid(parcelId);
    if (!paid) throw refused('WALLET_INSUFFICIENT', said('refuse.businessParcel.balanceDoesNotCoverIt', { amount: number((parcel.shipmentCost ?? 0).toFixed(2), parcel.shipmentCost ?? 0, 2), currency: parcelCurrency(parcel) }));
    return { parcel: this.detailOf(parcel), paid, balance: this.vendors.balanceOrNone(v.vendorId) };
  }

  /* ---------------------------------------------------------------- reading them -- */

  list(who: ParcelActor, q: VendorOrdersQuery): BusinessParcelList {
    const v = this.vendors.forBusiness(who.entity.entityId);
    if (!v) return { items: [], total: 0 };
    const page = this.parcels.vendorOrdersPage(v.vendorId, q);
    return { items: page.items.map((r) => this.rowOf(this.parcels.get(r.parcelId))), total: page.total };
  }

  /** `say`: each step's note in the reader's language (2026-12-09, weakness C); a program's key reads them in English. */
  detail(who: ParcelActor, parcelId: string, say: SayWhy = inEnglish): BusinessParcelDetail {
    return this.detailOf(this.owned(this.requireAccount(who), parcelId), say);
  }

  label(who: ParcelActor, parcelId: string): BusinessParcelLabel {
    const v = this.requireAccount(who);
    const label = this.parcels.orderLabel(v.vendorId, parcelId);
    return { parcelId, svg: label.svg, qrPayload: label.qrPayload };
  }

  /* --------------------------------------------------------------- calling it off -- */

  /** What calling it off would do now: withdrawn with its money back; brought back from a hub at a price; or why not. */
  callOffPreview(who: ParcelActor, parcelId: string, backTo?: 'door', say: SayWhy = inEnglish): BusinessCallOffView {
    const v = this.requireAccount(who);
    this.owned(v, parcelId);
    const p = this.callOffs.preview(v.vendorId, parcelId, backTo, say);
    return { parcelId, outcome: p.outcome, ...(p.amount != null ? { amount: p.amount } : {}), ...(p.currency ? { currency: p.currency } : {}), ...(p.backTo ? { backTo: p.backTo } : {}), ...(p.why ? { why: p.why } : {}), ...(p.door ? { door: p.door } : {}), ...(p.suggestedMax != null ? { suggestedMax: p.suggestedMax } : {}) };
  }

  /** 2026-11-06 — what handing it in at another shop would do: the new price beside the old, and its balance after. */
  movePreview(who: ParcelActor, parcelId: string, to: string, say: SayWhy = inEnglish): MoveView {
    const v = this.requireAccount(who);
    this.owned(v, parcelId);
    if (!this.moves) throw refused('NOT_FOUND', said('refuse.businessParcel.movingAParcelIsNot'));
    return this.moves.preview(parcelId, to, say);
  }

  /** Hand it in at another shop instead, at the price it was shown. */
  move(who: ParcelActor, parcelId: string, to: string, expectedTotal: number): MovedView {
    const v = this.requireAccount(who);
    this.owned(v, parcelId);
    if (!this.moves) throw refused('NOT_FOUND', said('refuse.businessParcel.movingAParcelIsNot'));
    return this.moves.move(parcelId, to, expectedTotal, who.name);
  }

  /** Call it off. Collected from its own place and at a hub now: `door` brings it back there, at most `maxSpend` to a driver. */
  callOff(who: ParcelActor, parcelId: string, reason?: string, choice: { backTo?: 'door'; maxSpend?: number } = {}): BusinessCallOffView {
    const v = this.requireAccount(who);
    this.owned(v, parcelId);
    const done = this.callOffs.callOff(v.vendorId, parcelId, who.name, reason?.trim() || `called off by ${who.name}`, Date.now(), choice);
    return { parcelId, outcome: done.outcome, amount: done.amount, currency: done.currency, ...(done.backTo ? { backTo: done.backTo } : {}), ...(done.returnLoadCode ? { loadCode: done.returnLoadCode } : {}), done: true };
  }

  /** One parcel as its business's Parcels screen reads it, and whose it is — for its own system's messages. A store's: nothing. */
  rowFor(parcelId: string): { entityId: string; row: BusinessParcelRow } | undefined {
    let p: Parcel;
    try {
      p = this.parcels.get(parcelId);
    } catch {
      return undefined;
    }
    const v = p.vendorId && this.vendors.has(p.vendorId) ? this.vendors.get(p.vendorId) : undefined;
    if (!v?.business) return undefined;
    return { entityId: v.business.entityId, row: this.rowOf(p) };
  }

  /* ------------------------------------------------------------------- helpers -- */

  /** The account, collecting from one of its places — or a refusal that says how. */
  private requireCollecting(who: ParcelActor): Vendor {
    const v = this.requireAccount(who);
    if (!v.collection) throw refused('INVALID_STATE', said('refuse.businessParcel.chooseThePlaceOfYours'));
    return v;
  }

  private collectionOf(v: Vendor): ParcelCollection {
    const c = v.collection!;
    return { ...(c.siteId ? { siteId: c.siteId } : {}), label: c.label, zone: c.zone, bays: c.bays, closedRoom: c.closedRoom ?? 0, since: c.enabledAt };
  }

  /** The shop nearest to a point, within reach, that takes new parcels. */
  private nearestShop(at: { lat: number; lng: number }): Agent | undefined {
    let best: { agent: Agent; km: number } | undefined;
    for (const a of this.agents.list()) {
      // 2026-12-09 — nor a shop SeeBuyGet staff stopped (S3): it takes no new parcel.
      if (!a.location || a.idHold || a.status === 'DRAFT' || a.status === 'KYC_PENDING' || this.agents.isResting(a.did) || this.agents.stopNow(a.did)) continue;
      const km = haversineKm(at, a.location);
      if (km <= COLLECT_NEAR_KM && (!best || km < best.km)) best = { agent: a, km };
    }
    return best?.agent;
  }

  /**
   * Priced on what it measures — from a shop, or from its own place as a store's dock is priced — and refused where it
   * cannot go as a parcel: too big for a shop (a load), or across a border (its commercial invoice is not taken here yet).
   */
  private quoteOf(v: Vendor, origin: string | undefined, dest: string, dims: { l: number; w: number; h: number }, kg: number, fragile: boolean): { quote: ShipmentQuote; size: string } {
    const size = classifySize({ ...dims, kg });
    const cargoClass = this.cargo.classify({ kg, dimsCm: [dims.l, dims.w, dims.h] });
    if (this.cargo.dedicatedRequired(cargoClass)) {
      throw refused('CARGO_REQUIRES_DEDICATED', said('refuse.businessParcel.thisIsTooBigOr', { cargoClass }), { cargoClass });
    }
    const measured = measuredFactor({ ...dims, kg });
    const dock = origin ? undefined : v.collection;
    if (!origin && !dock) throw refused('INVALID_STATE', said('refuse.businessParcel.chooseThePlaceOfYours'));
    const quote = dock
      ? this.routing.quoteShipmentFrom({ type: 'dock', id: v.did, label: dock.label, zone: dock.zone, country: this.vendors.dockCountryOf(v), location: dock.location }, dest, size, this.vendors.entityIdOf(v), measured, { kg, fragile, dims, vendorId: v.vendorId })
      : this.routing.quoteShipment(origin!, dest, size, measured, { kg, fragile, dims, vendorId: v.vendorId });
    return { quote, size };
  }

  /** The account, or a refusal that says how to get one. */
  requireAccount(who: ParcelActor): Vendor {
    const v = this.vendors.forBusiness(who.entity.entityId);
    if (!v) throw refused('INVALID_STATE', said('refuse.businessParcel.openYourParcelAccountFirst'));
    return v;
  }

  /** The business's own parcel. Another's is "not found" — never "not yours", which would say that it exists. */
  private owned(v: Vendor, parcelId: string): Parcel {
    let p: Parcel | undefined;
    try {
      p = this.parcels.get(parcelId);
    } catch {
      p = undefined;
    }
    if (!p || p.vendorId !== v.vendorId) throw refused('NOT_FOUND', said('refuse.businessParcel.noParcelWasSentBy', { parcelId }));
    return p;
  }

  /** Why an account cannot be opened in this country, or nothing. */
  private whyNoAccount(country: string): string | undefined {
    if (!this.entities.forJurisdiction(country)) return `SeeBuyGet holds no money in ${country} yet, so parcels cannot be paid for from a balance there.`;
    return undefined;
  }

  private ownPlaceName(p: Parcel): string {
    const v = p.vendorId && this.vendors.has(p.vendorId) ? this.vendors.get(p.vendorId) : undefined;
    return v?.collection?.label ?? p.birthplace?.label ?? '';
  }

  private endOf(did: string | undefined): ParcelEnd | undefined {
    if (!did) return undefined;
    try {
      const a = this.agents.get(did);
      return { did, name: a.shopName, zone: a.zone };
    } catch {
      return undefined;
    }
  }

  private rowOf(p: Parcel): BusinessParcelRow {
    const sender = this.senders.get(p.parcelId);
    return {
      parcelId: p.parcelId,
      status: p.status,
      paid: p.paidStatus === 'ParcelPaid',
      ...(p.externalOrderId ? { reference: p.externalOrderId } : {}),
      receiver: p.receiverMobile,
      ...(this.endOf(p.originAgentDid) ? { from: this.endOf(p.originAgentDid) } : {}),
      // No first shop and no hub: collected from its own place.
      ...(!p.originAgentDid && !p.handInMdpId && !p.returnOf ? { fromOwnPlace: true, from: { did: '', name: this.ownPlaceName(p), zone: p.originZone } } : {}),
      to: this.endOf(p.destAgentDid) ?? { did: p.destAgentDid ?? '', name: p.destZone, zone: p.destZone },
      size: p.size,
      ...(p.shipmentCost != null ? { cost: p.shipmentCost } : {}),
      currency: parcelCurrency(p),
      // Only once paid (no label, nothing to collect) and while there is something to collect.
      ...(p.paidStatus === 'ParcelPaid' && !DONE.includes(p.status) && p.collectionCode ? { collectionCode: p.collectionCode } : {}),
      ...(p.trackingKey ? { trackingKey: p.trackingKey } : {}),
      ...(sender ? { sentBy: sender.name } : {}),
      createdAt: p.acceptedAt ?? p.scans?.[0]?.at ?? '',
      ...(p.returnParcelId ? { returnParcelId: p.returnParcelId } : {}),
      ...(this.doors.viewOf(p.parcelId) ? { toOwnPlace: this.doors.viewOf(p.parcelId) } : {}),
      // 2026-12-17 (q4 1) — a closed box dealt with under its country's rule: what was done, read off its last step as its steps read
      // it, so the row is tagged in the list and never reads as called off.
      ...(dealtWithOf(p) ? { dealtWith: dealtWithOf(p) } : {}),
    };
  }

  private detailOf(p: Parcel, say: SayWhy = inEnglish): BusinessParcelDetail {
    return {
      ...this.rowOf(p),
      weightKg: p.weightKg,
      fragile: p.fragile ?? false,
      ...(p.routeMode ? { routeMode: p.routeMode } : {}),
      ...(p.platformFee != null ? { platformFee: p.platformFee } : {}),
      ...(p.shipmentTax ? { tax: p.shipmentTax } : {}),
      ...(p.taxLabel ? { taxLabel: p.taxLabel } : {}),
      ...(p.declaredValue != null ? { declaredValue: p.declaredValue } : {}),
      // No cover, nothing said: a limit of nothing reads as a promise of something (rule: damage is reported, not judged).
      ...(p.coverLimit ? { coverLimit: p.coverLimit } : {}),
      // The first step's note is ours (how the parcel was made), not the sender's; the rest say what happened.
      steps: (p.scans ?? []).map((s) => ({ at: s.at, status: String(s.status), ...(s.note && s.status !== 'CREATED' ? { note: scanNoteOf(s, say) } : {}), ...(s.dealtWith ? { dealtWith: s.dealtWith } : {}) })),
    };
  }
}
