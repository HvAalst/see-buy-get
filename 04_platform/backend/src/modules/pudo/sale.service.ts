import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'crypto';
import { GlosEvent } from '../../foundation/events/glos-events';
import { EventBus } from '../../foundation/events/event-bus.service';
import { hashPhone, isPlausiblePhone } from '../../foundation/identity/phone';
import { appUrl } from '../../foundation/mail/mail.kit';
import { MailService } from '../../foundation/mail/mail.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { AgentService } from './agent.service';
import { chatSalesOf } from './country-checklist';
import { requireNothingForbidden } from './forbidden-goods';
import { haversineKm } from './geo';
import { openNowAndNext, shopWeekOf } from './hours';
import { formatLinkCode, newLinkCode, normaliseLinkCode } from './link-code';
import { MediaService } from './media.service';
import { NotificationService } from './notification.service';
import { refused } from './notice-words/refuse';
import { dayOfMoment, noticeOf, number, said, sayEnglish, sayIn, sumOfMoney, wholeLangOf, type Said, type WholeLang } from './notice-words/say';
import type { NotificationPayload } from './notification.types';
import { orderCard, sellerCard } from './order-card';
import { OtpService } from './otp.service';
import { ParcelService } from './parcel.service';
import { PersonService } from './person.service';
import { SIZE_LIMITS, SIZE_WEIGHT_KG, UNCOLLECTED_H, measuredFactor } from './pudo.config';
import { isCollectable, type Parcel } from './pudo.types';
import { ReturnService } from './return.service';
import { RoutingService, type ShipmentQuote } from './routing.service';
import {
  BUYER_MISSED_DAYS,
  BUYER_MISSED_MOST,
  BUYER_OPEN_MOST,
  BUYER_PAUSE_DAYS,
  FOR_SALE_EACH,
  FOR_SALE_MOST,
  FOR_SALE_NEAR_KM,
  SALE_HAND_IN_DAYS,
  SALE_KEPT_DAYS,
  SALE_OPEN_AT_FIRST,
  SALE_PROVEN_AFTER,
  SALE_REMIND_MIN,
  SALE_REPORTS_MOST,
  SALE_SESSION_DAYS,
  type BuyerLimit,
  type BuyerOrderView,
  type ForSaleView,
  type OrderLinkView,
  type OrderPlaced,
  type OrderPriceView,
  type OrderShopView,
  type SaleAtCounter,
  type SaleBackView,
  type SaleCancelledBy,
  type SaleForStaff,
  type SellerForStaff,
  type SellerPageView,
  type SaleLink,
  type SaleLinkDto,
  type SaleLinkView,
  type SaleLookSay,
  type SaleOrder,
  type SaleOrderView,
  type SaleReport,
  type SaleReportDto,
  type SaleShopView,
  type SaleSize,
  type SaleState,
  type SaleThing,
  type SaleUnwantedWhy,
  type SellerPayWay,
  type SellerSales,
  type SellerView,
} from './sale.types';
import { SellerService } from './seller.service';
import { closedDaysOf } from './shop-closure';
import type { Vendor } from './pudo.types';
import { VendorService } from './vendor.service';

const DAY = 86_400_000;
const MINUTE = 60_000;
/** The digits a buyer typed count this long for the same order: refused for its price or its shop, they are not texted again. */
const PROVED_MS = 10 * MINUTE;
const SESSIONS_MOST = 5;
const iso = (ms: number): string => new Date(ms).toISOString();
const round2 = (n: number): number => Math.round(n * 100) / 100;
const hashOf = (token: string): string => createHash('sha256').update(token).digest('hex');
const ENDED: ReadonlySet<SaleState> = new Set<SaleState>(['done', 'back_done', 'cancelled', 'lost']);
/** Nothing is asked of the buyer any more, though the order is not over: it counts for none of what they may have open. */
const OFF_THE_BUYER: ReadonlySet<SaleState> = new Set<SaleState>(['paid', 'unwanted', 'back']);
/** What our staff see of one seller's things at once: the newest. */
const THINGS_MOST = 60;
/** The most a seller's page shows: the newest. */
const PAGE_MOST = 60;
/** Our own page for sellers reads a country's links this often; whether each may still be sold is asked again every time. */
const FOR_SALE_READ_MS = MINUTE;
/**
 * A place as our own page for sellers uses it, on both sides of the comparison: about ten kilometres. Asked from many places in turn, a finer one
 * would tell at which shop a seller hands in, which is near where they live.
 */
const roughly = (p: { lat: number; lng: number }): { lat: number; lng: number } => ({ lat: Math.round(p.lat * 10) / 10, lng: Math.round(p.lng * 10) / 10 });
const home = (): string => appUrl('home').replace(/\/+$/, '');
/** A seller's page. */
export const pageUrl = (handle: string): string => `${home()}/@${handle}`;
/**
 * A link's address: under the seller's page once they have one, so whoever reads it in a chat reads whose it is. The code alone finds it,
 * whatever stands before: a link shared before there was a page works for as long as the link does. Until 2026-12-30 the code stood after a
 * `#`, which no server is told, and nobody's chat could show what the link was; those open still (OrderScreen.tsx).
 */
export const orderUrl = (code: string, handle?: string): string => `${handle ? pageUrl(handle) : `${home()}/order`}/${formatLinkCode(code)}`;

/** What a size chosen from a picture is measured as: the largest the size may be, so the counter never finds more than was paid for. */
function measured(size: SaleSize): { dims: { l: number; w: number; h: number }; kg: number } {
  const [l, w, h] = SIZE_LIMITS.find((x) => x.size === size)!.maxCm;
  return { dims: { l, w, h }, kg: SIZE_WEIGHT_KG[size] };
}

/**
 * 2026-12-30 — SELLING IN A CHAT (sale.types.ts says why, and what it is not). A seller's links and the orders on them; the buyer's page,
 * which needs no app and no account; the counter, where the buyer looks before they pay; and the seller's word that the money is there,
 * which alone lets the parcel go. The parcel itself is a person's booking (ParcelService.createConsumerSend) and goes as any other.
 *
 * WHERE AN ORDER STANDS IS WORKED OUT, NEVER KEPT: from its own few facts and its parcel's status, each time it is read (stateOf).
 */
@Injectable()
export class SaleService implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(SaleService.name);
  private readonly links = new PersistentMap<string, SaleLink>('pudo-sale-links');
  private readonly orders = new PersistentMap<string, SaleOrder>('pudo-sale-orders', { sealed: true });
  /** Locked: an email address stands beside what somebody says of somebody else. */
  private readonly reports = new PersistentMap<string, SaleReport>('pudo-sale-reports', { sealed: true });
  private readonly linkByCode = this.links.indexBy('code', (l) => l.code);
  private readonly linksOf = this.links.indexBy('vendor', (l) => l.vendorId);
  private readonly ordersOn = this.orders.indexBy('link', (o) => o.linkId);
  private readonly ordersOf = this.orders.indexBy('vendor', (o) => o.vendorId);
  private readonly ordersBy = this.orders.indexBy('buyer', (o) => o.buyer.phoneHash || undefined);
  private readonly reportsOn = this.reports.indexBy('link', (r) => r.linkId);
  /** A number confirmed for an order a moment ago, by its mark and the digits: in memory, minutes. */
  private readonly proved = new Map<string, number>();
  /** A country's links that stand on our own page for sellers, read once a minute. */
  private readonly forSaleIn = new Map<string, { at: number; links: { linkId: string; near: { lat: number; lng: number } }[] }>();
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly sellers: SellerService,
    private readonly vendors: VendorService,
    private readonly parcels: ParcelService,
    private readonly agents: AgentService,
    private readonly routing: RoutingService,
    private readonly returns: ReturnService,
    private readonly persons: PersonService,
    private readonly otp: OtpService,
    private readonly media: MediaService,
    private readonly events: EventBus,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly mail?: MailService,
  ) {}

  onModuleInit(): void {
    this.events.subscribe<{ parcelId?: string }>(GlosEvent.Pudo.ParcelReadyForPickup, (e) => {
      if (e.payload?.parcelId) this.arrived(String(e.payload.parcelId));
    });
    this.events.subscribe<{ parcelId?: string }>(GlosEvent.Pudo.ParcelDelivered, (e) => {
      const o = e.payload?.parcelId ? this.ofParcel(String(e.payload.parcelId)) : undefined;
      if (o) this.endIfOver(o, Date.now());
    });
  }

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => {
      try {
        this.sweep();
      } catch (err) {
        this.logger.warn(`the sweep of orders in a chat did not run: ${(err as Error).message}`);
      }
    }, MINUTE);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /* ------------------------------------------------------------------------------------------------------ the seller -- */

  seller(did: string | undefined, now: number = Date.now()): SellerView {
    const { vendor, seller } = this.sellers.ofActor(did);
    const { open, wentWell } = this.standing(vendor.vendorId);
    const most = this.sellers.mostIn(vendor.country);
    const handle = this.sellers.handleOf(vendor.vendorId);
    return {
      vendorId: vendor.vendorId,
      name: vendor.name,
      country: vendor.country,
      currency: this.sellers.currencyOf(vendor.country),
      on: this.sellers.onIn(vendor.country),
      check: this.sellers.checkOf(seller),
      payWay: this.sellers.payWayOf(seller, now),
      ...(most ? { most } : {}),
      open,
      ...(wentWell < SALE_PROVEN_AFTER ? { openMost: SALE_OPEN_AT_FIRST } : {}),
      wentWell,
      ...(seller.dropOffDid ? { dropOffDid: seller.dropOffDid } : {}),
      ...(seller.stopped ? { stoppedAt: seller.stopped.at, stoppedWhy: seller.stopped.reason } : {}),
      ...(handle ? { handle, pageUrl: pageUrl(handle) } : {}),
    };
  }

  sales(did: string | undefined, now: number = Date.now()): SellerSales {
    const { vendor } = this.sellers.ofActor(did);
    const newest = <T extends { at: string }>(a: T, b: T): number => b.at.localeCompare(a.at);
    return {
      links: this.linksOf.of(vendor.vendorId).sort(newest).map((l) => this.linkView(l, now)),
      orders: this.ordersOf.of(vendor.vendorId).sort(newest).map((o) => this.orderView(o, now)),
    };
  }

  makeLink(did: string | undefined, dto: SaleLinkDto, lang?: string, now: number = Date.now()): SaleLinkView {
    const { vendor, seller } = this.sellers.ofActor(did);
    requireNothingForbidden(dto.nothingForbidden);
    if (seller.stopped) throw refused('FORBIDDEN', said('refuse.sale.stopped', { reason: seller.stopped.reason }));
    if (!this.sellers.onIn(vendor.country)) throw refused('FORBIDDEN', said('refuse.sale.notOnHere'));
    if (!this.sellers.payToNow(seller, now)) throw refused('FIELD_REQUIRED', said('refuse.sale.payWayFirst'), { field: 'payWay' });
    const what = dto.what.trim().replace(/\s+/g, ' ');
    if (what.length < 2) throw refused('FIELD_REQUIRED', said('refuse.sale.whatFirst'), { field: 'what' });
    const currency = this.sellers.currencyOf(vendor.country);
    const most = this.sellers.mostIn(vendor.country);
    if (most && dto.price > most) throw refused('VALIDATION_FAILED', said('refuse.sale.tooDear', { sum: sumOfMoney(most, currency) }), { field: 'price' });
    this.requireShop(dto.dropOffDid, vendor.country, 'dropOffDid', now);
    const linkId = `SL-${randomBytes(5).toString('hex').toUpperCase()}`;
    if (!this.media.adopt(dto.photoRef, vendor.did, { type: 'vendor', id: linkId }, 'goods')) throw refused('PHOTO_REQUIRED', said('refuse.media.weDoNotHoldThat'), { field: 'photoRef' });
    const link: SaleLink = {
      linkId,
      code: newLinkCode(),
      vendorId: vendor.vendorId,
      country: vendor.country,
      currency,
      what,
      photoRef: dto.photoRef,
      price: round2(dto.price),
      size: dto.size,
      pieces: dto.pieces,
      deliveryBy: dto.deliveryBy,
      lookFirst: dto.lookFirst,
      dropOffDid: dto.dropOffDid,
      at: iso(now),
      until: iso(now + dto.days * DAY),
      ...(dto.onPage === false ? { offPage: true as const } : {}),
      ...(wholeLangOf(lang) ? { lang: wholeLangOf(lang) } : {}),
    };
    this.links.set(linkId, link);
    this.sellers.noteDropOff(vendor.vendorId, dto.dropOffDid);
    return this.linkView(link, now);
  }

  /** On the seller's page, or only for whoever is sent the link. */
  putOnPage(did: string | undefined, linkId: string, onPage: boolean, now: number = Date.now()): SaleLinkView {
    const { vendor } = this.sellers.ofActor(did);
    const link = this.links.get(linkId);
    if (!link || link.vendorId !== vendor.vendorId) throw refused('NOT_FOUND', said('refuse.sale.noSuchLink'));
    const { offPage: _was, ...rest } = link;
    const next: SaleLink = onPage ? rest : { ...rest, offPage: true };
    this.links.set(linkId, next);
    return this.linkView(next, now);
  }

  /** No new orders on it. What was ordered goes on. */
  closeLink(did: string | undefined, linkId: string, now: number = Date.now()): SaleLinkView {
    const { vendor } = this.sellers.ofActor(did);
    const link = this.links.get(linkId);
    if (!link || link.vendorId !== vendor.vendorId) throw refused('NOT_FOUND', said('refuse.sale.noSuchLink'));
    if (link.closedAt) return this.linkView(link, now);
    const next = { ...link, closedAt: iso(now) };
    this.links.set(linkId, next);
    return this.linkView(next, now);
  }

  /** The seller looked at their own account: the money is there, or it is not. */
  money(did: string | undefined, orderId: string, here: boolean, now: number = Date.now()): SaleOrderView {
    const { vendor, order } = this.sellersOrder(did, orderId);
    if (here) return this.orderView(this.confirm(order, { by: 'seller', name: vendor.name }, now), now);
    const state = this.stateOf(order);
    if (state !== 'said_paid' && state !== 'not_seen') throw refused('INVALID_STATE', said('refuse.sale.nobodySaidPaid'));
    return this.orderView(this.keep({ ...order, notSeen: { at: iso(now) } }), now);
  }

  /** Called off by the seller before they handed it in: the buyer reads it on their page. */
  cancelBySeller(did: string | undefined, orderId: string, now: number = Date.now()): SaleOrderView {
    const { order } = this.sellersOrder(did, orderId);
    return this.orderView(this.callOff(order, 'seller', now), now);
  }

  /** Goods nobody took: back to the shop they were handed in at, or collected by the seller where they are. */
  takeBack(did: string | undefined, orderId: string, way: 'home' | 'here', now: number = Date.now()): SaleOrderView {
    const { order } = this.sellersOrder(did, orderId);
    const parcel = this.parcels.get(order.parcelId);
    const state = this.stateOf(order, parcel);
    if (state !== 'unwanted' && parcel.status !== 'Unclaimed') throw refused('INVALID_STATE', said('refuse.sale.stillTheBuyers'));
    if (order.saidPaid || order.paid) throw refused('INVALID_STATE', said('refuse.sale.paidAlready'));
    if (way === 'here') {
      this.parcels.saleTakenBackHere(order.parcelId, now);
      return this.orderView(this.keep({ ...order, back: { at: iso(now), way } }), now);
    }
    const offer = this.returns.sendHome(order.parcelId, order.personDid, now);
    return this.orderView(this.keep({ ...order, back: { at: iso(now), way, parcelId: offer.returnParcelId } }), now);
  }

  /* ------------------------------------------------------------------------------------------- the buyer, with the link -- */

  look(rawCode: string, session: string | undefined, photo: boolean, now: number = Date.now()): OrderLinkView {
    const link = this.linkOf(rawCode);
    const vendor = this.vendors.get(link.vendorId);
    const mine = session ? this.ordersOn.of(link.linkId).find((o) => this.holds(o, session, now)) : undefined;
    const page = this.sellers.handleOf(link.vendorId);
    return {
      state: this.linkState(link, now),
      seller: vendor.name,
      what: link.what,
      price: link.price,
      currency: link.currency,
      country: link.country,
      size: link.size,
      deliveryBy: link.deliveryBy,
      lookFirst: link.lookFirst,
      until: link.until,
      left: this.leftOf(link),
      ...(page ? { page } : {}),
      ...(this.limitIn(link.country) ? { limit: this.limitIn(link.country) } : {}),
      ...(photo && (mine || !this.hidden(link)) ? this.picture(link.photoRef) : {}),
      ...(mine ? { mine: this.buyerView(mine, now) } : {}),
    };
  }

  price(rawCode: string, shopDid: string, now: number = Date.now()): OrderPriceView {
    const link = this.linkOf(rawCode);
    this.requireTaking(link, now);
    const { quote: _quote, carrierId: _id, ...view } = this.priceTo(link, shopDid, now);
    return view;
  }

  /**
   * 2026-12-31 — THE SHOPS A BUYER CHOOSES FROM: those of the seller's country, for whoever holds the link. The public map says nothing of a
   * country that is open to testers only, so there the buyer was shown no shop at all; a link of one tester, sent to another, is how they come
   * to be here, and whoever is not on the list still cannot order (NOT_A_TESTER as the code is asked).
   */
  shopsFor(rawCode: string, now: number = Date.now()): OrderShopView[] {
    const { country } = this.linkOf(rawCode);
    return this.agents
      .list()
      .filter((a) => this.agents.countryOf(a) === country && !this.agents.isResting(a.did) && !this.agents.notOpenYet(a))
      .map((a) => {
        const { week, clock } = shopWeekOf(a, country, now, false);
        const closures = closedDaysOf(a.closures, now, this.agents.clockOf(a, now));
        return {
          did: a.did,
          shopName: a.shopName,
          zone: a.zone,
          country,
          ...(a.landmark ? { landmark: a.landmark } : {}),
          ...(a.location ? { location: a.location } : {}),
          openState: a.openState,
          openNow: openNowAndNext(a, country, now).openNow,
          takesNew: this.agents.takesNew(a, now),
          ...(week ? { week } : {}),
          ...(clock ? { clock } : {}),
          ...(closures.length ? { closures } : {}),
        };
      });
  }

  /** The picture of a link by itself, for a chat's preview and the seller's page: whoever holds the code sees it on the link's page too. */
  photoOf(rawCode: string, small: boolean): { bytes: Buffer; contentType: string } {
    const link = this.linkOf(rawCode);
    const { photoRef } = link;
    if (!photoRef || this.hidden(link)) throw refused('NOT_FOUND', said('refuse.media.noSuchMedia'));
    return this.media.blob(photoRef, small ? 'thumb' : 'full');
  }

  /** What a chat shows of a link that is pasted in it (order-card.ts): the photo, what it is, the price and whose it is. */
  cardOf(rawCode: string, now: number = Date.now()): string {
    const link = this.linkOf(rawCode);
    const state = this.linkState(link, now);
    return orderCard({
      lang: this.langOf(link),
      seller: this.vendors.get(link.vendorId).name,
      what: link.what,
      price: link.price,
      currency: link.currency,
      lookFirst: link.lookFirst,
      over: state === 'over' || state === 'full' || this.hidden(link),
      url: orderUrl(link.code, this.sellers.handleOf(link.vendorId)),
      ...(link.photoRef && !this.hidden(link) ? { photo: `${home()}/v1/sbg/order-links/${link.code}/photo` } : {}),
    });
  }

  /** …and of a seller's page: their name, with the picture of the newest thing on it. */
  pageCardOf(did: string, handle: string, now: number = Date.now()): string | undefined {
    const at = this.sellers.ofDid(did);
    if (!at) return undefined;
    const [newest] = this.onPageOf(at.vendor.vendorId, now);
    return sellerCard({
      lang: newest ? this.langOf(newest) : 'en',
      seller: at.vendor.name,
      url: pageUrl(handle),
      ...(newest?.photoRef ? { photo: `${home()}/v1/sbg/order-links/${newest.code}/photo` } : {}),
    });
  }

  /** WHAT ANYBODY READS AT /@name: what the seller put there and still sells, the newest first, and nothing of any buyer. */
  pageOf(did: string, now: number = Date.now()): SellerPageView | undefined {
    const at = this.sellers.ofDid(did);
    if (!at?.seller.idOk) return undefined;
    const { vendor, seller } = at;
    return {
      idSeenAt: seller.idOk!.at,
      takes: !seller.stopped && !this.vendors.isResting(vendor.vendorId) && this.sellers.onIn(vendor.country) && Boolean(this.sellers.payToNow(seller, now)),
      links: this.onPageOf(vendor.vendorId, now).map((l) => ({ code: l.code, what: l.what, price: l.price, currency: l.currency, left: this.leftOf(l), until: l.until })),
    };
  }

  /**
   * 2026-12-31 — WHAT IS FOR SALE NOW, FOR OUR OWN PAGE FOR SELLERS (/store; the owner: "an overview of chat sellers near the user, with just a few
   * featured products and they should be random"). Only what its seller lets everybody see and what can be ordered this minute, in a country that
   * did not turn it off. BY CHANCE, and nobody can pay to stand higher: every seller comes once before any of them comes twice. Of a seller who is
   * new, only what one of us looked at (`ours`).
   */
  forSale(rawCountry: string, place?: { lat: number; lng: number }, now: number = Date.now()): ForSaleView {
    const country = rawCountry.trim().toUpperCase();
    if (!this.sellers.onIn(country) || chatSalesOf(country).shown === false) return { items: [], near: false };
    const all = this.linksForAll(country, now);
    const around = place ? all.filter((l) => haversineKm(l.near, roughly(place)) <= FOR_SALE_NEAR_KM) : [];
    const items = this.byChance(around, now);
    return items.length ? { items, near: true } : { items: this.byChance(all, now), near: false };
  }

  /**
   * SOMEBODY SAYS THAT A THING MAY NOT BE SOLD HERE. Whoever sees it can: no name, no account. It waits for our staff under Joining the network,
   * and until one of us looked, it does not stand on our own page. Nothing is taken down by a report alone: whoever wants a competitor gone
   * would only have to send one.
   */
  report(dto: SaleReportDto, lang?: string, now: number = Date.now()): void {
    const link = this.linkOf(dto.code);
    if (this.openReports(link.linkId).length >= SALE_REPORTS_MOST) return;
    const reportId = `SR-${randomBytes(4).toString('hex').toUpperCase()}`;
    const words = dto.words?.trim().replace(/\s+/g, ' ');
    const email = dto.email?.trim().toLowerCase();
    this.reports.set(reportId, {
      reportId,
      linkId: link.linkId,
      at: iso(now),
      why: dto.why,
      ...(words ? { words } : {}),
      ...(email ? { email, ...(wholeLangOf(lang) ? { lang: wholeLangOf(lang) } : {}) } : {}),
    });
  }

  /** The number a code goes to, asked before one is sent: never for a link that takes no orders, unless they ordered on it before. */
  mayAsk(rawCode: string, phone: string, now: number = Date.now()): void {
    const link = this.linkOf(rawCode);
    if (!isPlausiblePhone(phone)) throw refused('PHONE_INVALID', said('refuse.identity.receiverPhoneInvalid'), { field: 'phone' });
    if (!this.openOrderOf(link, hashPhone(phone))) this.requireTaking(link, now);
  }

  /**
   * THE BUYER ORDERS: their number confirmed by the digits, the shop they collect at, the sum they read. One open order a number on each
   * link: whoever ordered already and opens it on another phone is let into that order. The parcel is booked here, in the seller's name.
   */
  place(rawCode: string, dto: { phone: string; otp: string; name?: string; shopDid?: string; total?: number }, now: number = Date.now()): OrderPlaced {
    const link = this.linkOf(rawCode);
    const phone = dto.phone.trim();
    if (!isPlausiblePhone(phone)) throw refused('PHONE_INVALID', said('refuse.identity.receiverPhoneInvalid'), { field: 'phone' });
    const hash = hashPhone(phone);
    this.prove(phone, hash, dto.otp, now);
    const had = this.openOrderOf(link, hash);
    if (had) return { ...this.enter(had, now), had: true };
    this.requireTaking(link, now);
    const { person } = this.behind(link);
    if (hash === person.phoneHash) throw refused('VALIDATION_FAILED', said('refuse.sale.ownNumber'), { field: 'phone' });
    // Only now, with the digits right: asked before them, anybody could read of a number that is not theirs whether its owner comes.
    this.requireComes(link.country, hash, now);
    const name = dto.name?.trim().replace(/\s+/g, ' ') ?? '';
    if (name.length < 2) throw refused('FIELD_REQUIRED', said('refuse.sale.yourName'), { field: 'name' });
    if (!dto.shopDid) throw refused('FIELD_REQUIRED', said('refuse.sale.shopFirst'), { field: 'shopDid' });
    const { quote, carrierId, ...sums } = this.priceTo(link, dto.shopDid, now);
    if (dto.total !== undefined && Math.abs(dto.total - sums.total) > 0.005) {
      throw refused('PRICE_CHANGED', said('refuse.identity.priceChanged', { price: number(sums.total.toFixed(2), sums.total, 2) }), { newTotal: sums.total });
    }
    const orderId = `SO-${randomBytes(4).toString('hex').toUpperCase()}`;
    const { dims, kg } = measured(link.size);
    const { parcel } = this.parcels.createConsumerSend({
      sale: { orderId, total: sums.total, currency: sums.currency, lookFirst: link.lookFirst },
      senderPersonDid: person.personDid,
      senderPhoneHash: person.phoneHash,
      receiverMobile: phone,
      originAgentDid: link.dropOffDid,
      destAgentDid: dto.shopDid,
      dimensionsCm: dims,
      weightKg: kg,
      nothingForbidden: true,
      ...(quote ? { quote } : { carrier: { entityId: carrierId, expectedTotal: sums.delivery } }),
    });
    const order: SaleOrder = {
      orderId,
      linkId: link.linkId,
      vendorId: link.vendorId,
      personDid: person.personDid,
      country: link.country,
      what: link.what,
      photoRef: link.photoRef,
      size: link.size,
      price: link.price,
      delivery: sums.delivery,
      deliveryBy: link.deliveryBy,
      total: sums.total,
      currency: sums.currency,
      lookFirst: link.lookFirst,
      buyer: { name, phone, phoneHash: hash, tail: phone.replace(/\D/g, '').slice(-3) },
      sessions: [],
      dropOffDid: link.dropOffDid,
      collectDid: dto.shopDid,
      parcelId: parcel.parcelId,
      at: iso(now),
    };
    this.orders.set(orderId, order);
    this.tell(order, 'sale_order', said('sale.order.title', { what: order.what }), said('sale.order.body', { name, to: this.shopName(order.collectDid), from: this.shopName(order.dropOffDid) }), 'order');
    return this.enter(order, now);
  }

  mine(rawCode: string, session: string, now: number = Date.now()): BuyerOrderView {
    return this.buyerView(this.inside(rawCode, session, now), now);
  }

  saidPaid(rawCode: string, session: string, reference: string | undefined, now: number = Date.now()): BuyerOrderView {
    const order = this.inside(rawCode, session, now);
    return this.buyerView(this.waits(order, 'buyer', reference, now), now);
  }

  /** The buyer calls it off before it was handed in, or does not take it at the counter. */
  unwanted(rawCode: string, session: string, why: SaleUnwantedWhy | undefined, now: number = Date.now()): BuyerOrderView {
    const order = this.inside(rawCode, session, now);
    if (this.stateOf(order) === 'placed') return this.buyerView(this.callOff(order, 'buyer', now), now);
    return this.buyerView(this.notTaken(order, 'buyer', why ?? 'changed_mind', now), now);
  }

  /** Their code was closed by too many wrong ones: a new one, for whoever ordered it. Where it is not closed, the one that stands. */
  newCode(rawCode: string, session: string, now: number = Date.now()): BuyerOrderView {
    const order = this.inside(rawCode, session, now);
    if (this.parcels.find(order.parcelId)) this.parcels.renewSaleCode(order.parcelId);
    return this.buyerView(order, now);
  }

  /* -------------------------------------------------------------------------------------------------------- the counter -- */

  atCounter(shopDid: string, parcelId: string, now: number = Date.now()): SaleAtCounter {
    const order = this.heldAt(shopDid, parcelId);
    return this.counterView(order, now);
  }

  /** The buyer's four digits, before they look: from here the counter opens the parcel in front of them, or not until it is paid. */
  proveBuyer(shopDid: string, parcelId: string, otp: string, now: number = Date.now()): SaleAtCounter {
    const order = this.heldAt(shopDid, parcelId);
    this.parcels.proveSaleBuyer(parcelId, shopDid, otp);
    return this.counterView(order.shownAt ? order : this.keep({ ...order, shownAt: iso(now) }), now);
  }

  /** For a buyer with no internet at the counter: they paid by a text menu, and the counter says so for them. The seller still answers. */
  saidPaidAtCounter(shopDid: string, parcelId: string, now: number = Date.now()): SaleAtCounter {
    const order = this.heldAt(shopDid, parcelId);
    if (!order.shownAt) throw refused('INVALID_STATE', said('refuse.sale.codeFirst'));
    return this.counterView(this.waits(order, 'shop', undefined, now), now);
  }

  unwantedAtCounter(shopDid: string, parcelId: string, why: SaleUnwantedWhy, now: number = Date.now()): SaleAtCounter {
    const order = this.heldAt(shopDid, parcelId);
    if (!order.shownAt) throw refused('INVALID_STATE', said('refuse.sale.codeFirst'));
    return this.counterView(this.notTaken(order, 'shop', why, now), now);
  }

  /* ---------------------------------------------------------------------------------------------------------- our staff -- */

  /**
   * WHAT WAITS FOR ONE OF US TO LOOK AT: what a new seller wants to have on our own page, and whatever somebody told us of. Reported first, then
   * the longest waiting.
   */
  thingsToLook(now: number = Date.now()): SaleThing[] {
    const rows: { thing: SaleThing; told: number }[] = [];
    for (const l of this.links.values()) {
      const told = this.openReports(l.linkId).length;
      if ((!told && !this.asksALook(l, now)) || !this.vendors.has(l.vendorId)) continue;
      rows.push({ thing: this.thingOf(l, now), told });
    }
    return rows.sort((a, b) => Number(b.told > 0) - Number(a.told > 0) || a.thing.since.localeCompare(b.thing.since)).map((r) => r.thing);
  }

  /** The photo of a thing for our staff, also of one that was taken down. */
  thingPhoto(vendorId: string, linkId: string): { bytes: Buffer; contentType: string } {
    const { photoRef } = this.thingOfSeller(vendorId, linkId);
    if (!photoRef) throw refused('NOT_FOUND', said('refuse.media.noSuchMedia'));
    return this.media.blob(photoRef, 'full');
  }

  /**
   * ONE OF US LOOKED: it may stand on our page, or not there, or it is taken down. The seller reads why, and can answer through Help; whoever told
   * us, and left an address, hears what we did. Said again otherwise at any time: a photo misjudged is put back in one act.
   */
  lookAt(vendorId: string, linkId: string, say: SaleLookSay, by: string, reason?: string, now: number = Date.now()): SaleThing {
    const link = this.thingOfSeller(vendorId, linkId);
    const why = reason?.trim() ?? '';
    if (say !== 'ok' && why.length < 3) throw refused('REASON_REQUIRED', said('refuse.sale.stopReason'), { field: 'reason' });
    const was = link.look?.say;
    const next: SaleLink = { ...link, look: { at: iso(now), by, say, ...(why ? { reason: why } : {}) } };
    this.links.set(linkId, next);
    this.answerReports(next, now);
    const { what } = link;
    if (say === 'down' && was !== 'down') this.tellSeller(next, said('sale.down.title', { what }), said('sale.down.body', { reason: why }));
    else if (say !== 'down' && was === 'down') this.tellSeller(next, said('sale.up.title', { what }), said('sale.up.body'));
    else if (say === 'off' && was !== 'off') this.tellSeller(next, said('sale.offOurs.title', { what }), said('sale.offOurs.body', { reason: why }));
    return this.thingOf(next, now);
  }

  /** Their number may order again, though they did not come: a hospital, a shop that was closed. It starts from nothing again. */
  letBuyerOrder(parcelId: string, by: string, now: number = Date.now()): SaleForStaff {
    const { phoneHash } = this.requireParcel(parcelId).buyer;
    for (const o of phoneHash ? this.ordersBy.of(phoneHash) : []) {
      if (this.wasMissed(o)) this.keep({ ...o, missed: { ...o.missed!, ok: { at: iso(now), by } } });
    }
    return this.forStaff(parcelId, now);
  }

  /** One seller, for our staff: beside a case about an order of theirs, and on their store. */
  sellerForStaff(vendorId: string, now: number = Date.now()): SellerForStaff {
    const seller = this.sellers.find(vendorId);
    if (!seller || !this.vendors.has(vendorId)) throw refused('NOT_FOUND', said('refuse.sale.noSuchSeller'));
    const v = this.vendors.get(vendorId);
    const { open, wentWell } = this.standing(vendorId);
    const twin = this.sellers.twinOf(seller);
    return {
      vendorId,
      name: v.name,
      country: v.country,
      since: seller.since,
      check: this.sellers.checkOf(seller),
      openLinks: this.linksOf.of(vendorId).filter((l) => this.linkState(l, now) === 'open').length,
      openOrders: open,
      wentWell,
      ...(seller.stopped ? { stopped: seller.stopped } : {}),
      ...(twin ? { twin } : {}),
      things: this.linksOf
        .of(vendorId)
        .filter((l) => (!l.closedAt && Date.parse(l.until) > now) || (l.photoRef && l.look && l.look.say !== 'ok') || this.openReports(l.linkId).length)
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, THINGS_MOST)
        .map((l) => this.thingOf(l, now)),
    };
  }

  forStaff(parcelId: string, now: number = Date.now()): SaleForStaff {
    const o = this.requireParcel(parcelId);
    const paused = this.pausedOf(o.country, o.buyer.phoneHash, now);
    return {
      orderId: o.orderId,
      vendorId: o.vendorId,
      parcelId: o.parcelId,
      state: this.stateOf(o),
      seller: this.vendors.get(o.vendorId).name,
      buyer: o.buyer.name,
      tail: o.buyer.tail,
      what: o.what,
      total: o.total,
      currency: o.currency,
      at: o.at,
      shopDid: o.collectDid,
      ...(o.saidPaid ? { saidPaidAt: o.saidPaid.at, ...(o.saidPaid.reference ? { reference: o.saidPaid.reference } : {}) } : {}),
      ...(o.notSeen ? { notSeenAt: o.notSeen.at } : {}),
      ...(o.paid ? { paidAt: o.paid.at, paidBy: o.paid.by, ...(o.paid.by === 'staff' ? { decidedBy: o.paid.name, reason: o.paid.reason } : {}) } : {}),
      ...(o.staffNo ? { staffNo: o.staffNo } : {}),
      ...(paused ? { buyerPausedUntil: paused.until, buyerMissed: paused.n } : {}),
    };
  }

  /**
   * OUR STAFF HEARD BOTH AND SAY WHAT THEY FOUND (the rule "both sides heard"). Yes: it arrived, and the parcel may go. No: it did not;
   * the buyer reads why, the free days run again, and the buyer may pay and say so once more.
   */
  decide(parcelId: string, paid: boolean, reason: string, by: string, now: number = Date.now()): SaleForStaff {
    const o = this.requireParcel(parcelId);
    if (!o.saidPaid || o.paid) throw refused('INVALID_STATE', said('refuse.sale.nothingToDecide'));
    const why = reason.trim();
    if (why.length < 3) throw refused('REASON_REQUIRED', said('refuse.sale.staffReason'), { field: 'reason' });
    if (paid) this.confirm(o, { by: 'staff', name: by, reason: why }, now);
    else {
      const { saidPaid: _said, notSeen: _seen, ...rest } = o;
      this.keep({ ...rest, staffNo: { at: iso(now), name: by, reason: why } });
      this.parcels.saleWaitEnds(parcelId, now);
    }
    this.tell(o, 'sale_order', said(paid ? 'sale.staffYes.title' : 'sale.staffNo.title', { what: o.what }), said(paid ? 'sale.staffYes.body' : 'sale.staffNo.body', { name: o.buyer.name, reason: why }), 'decided');
    return this.forStaff(parcelId);
  }

  /** Who a case about this parcel can call (case-reach.service.ts): the seller and the buyer, by the numbers this order holds. */
  toCall(parcelId: string): { seller: { name: string; phone?: string }; buyer: { name: string; phone?: string } } | undefined {
    const o = this.ofParcel(parcelId);
    if (!o) return undefined;
    const v = this.vendors.get(o.vendorId);
    return { seller: { name: v.name, phone: v.contactMobile }, buyer: { name: o.buyer.name, phone: o.buyer.phone } };
  }

  /* --------------------------------------------------------------------------------------------------------- the clocks -- */

  sweep(now: number = Date.now()): void {
    for (const o of this.orders.values()) {
      try {
        this.lookAfter(o, now);
      } catch (err) {
        // One order that cannot be read is no reason for the others to wait.
        this.logger.warn(`the order ${o.orderId} was not looked after: ${(err as Error).message}`);
      }
    }
    for (const l of this.links.values()) {
      if (!l.photoRef || Date.parse(l.closedAt ?? l.until) + SALE_KEPT_DAYS * DAY > now) continue;
      if (this.ordersOn.of(l.linkId).some((o) => !o.endedAt || now - Date.parse(o.endedAt) < SALE_KEPT_DAYS * DAY)) continue;
      this.media.dropGoods(l.photoRef);
      this.links.set(l.linkId, { ...l, photoRef: '' });
    }
    // A report goes 90 days after our answer, or with the photo it is about.
    for (const r of [...this.reports.values()]) {
      if (r.decidedAt ? now - Date.parse(r.decidedAt) > SALE_KEPT_DAYS * DAY : !this.links.get(r.linkId)?.photoRef) this.reports.delete(r.reportId);
    }
    this.sellers.tidyPayWays((vendorId) => this.lastOpen(vendorId, now), now);
  }

  /** When the last link or order of a seller ended; 0 where there never was one; undefined while one is open. */
  private lastOpen(vendorId: string, now: number): number | undefined {
    let last = 0;
    for (const l of this.linksOf.of(vendorId)) {
      const end = Date.parse(l.closedAt ?? l.until);
      if (end > now) return undefined;
      last = Math.max(last, end);
    }
    for (const o of this.ordersOf.of(vendorId)) {
      if (!o.endedAt) return undefined;
      last = Math.max(last, Date.parse(o.endedAt));
    }
    return last;
  }

  private lookAfter(o: SaleOrder, now: number): void {
    if (o.endedAt) {
      // What names a buyer goes: their number and their name. The order stays, with what was sold and for how much.
      if (o.buyer.phone && now - Date.parse(o.endedAt) > SALE_KEPT_DAYS * DAY) this.orders.set(o.orderId, { ...o, buyer: { name: '', phoneHash: '', tail: '' }, sessions: [] });
      return;
    }
    if (this.endIfOver(o, now)) return;
    const state = this.stateOf(o);
    if (state === 'placed' && now - Date.parse(o.at) > SALE_HAND_IN_DAYS * DAY) {
      this.callOff(o, 'time', now);
      return;
    }
    if (o.saidPaid && !o.saidPaid.remindedAt && !o.paid && !o.notSeen && now - Date.parse(o.saidPaid.at) >= SALE_REMIND_MIN * MINUTE) {
      const next = this.keep({ ...o, saidPaid: { ...o.saidPaid, remindedAt: iso(now) } });
      this.askMoney(next, true);
    }
    if (state === 'at_shop' && !o.uncollectedToldAt && this.parcels.get(o.parcelId).status === 'Unclaimed') {
      this.keep(this.missed({ ...o, uncollectedToldAt: iso(now) }, now));
      this.tell(o, 'sale_order', said('sale.uncollected.title', { what: o.what }), said('sale.uncollected.body', { name: o.buyer.name, shop: this.shopName(o.collectDid) }), 'back');
    }
  }

  /* ------------------------------------------------------------------------------------------------------------ inside -- */

  private linkOf(rawCode: string): SaleLink {
    const link = this.linkByCode.one(normaliseLinkCode(rawCode));
    if (!link || !this.vendors.has(link.vendorId)) throw refused('NOT_FOUND', said('refuse.sale.noSuchLink'));
    return link;
  }

  /** Stopped by our staff, or gone: their photos are shown to nobody any more but a buyer who holds an order for the thing. */
  private stopped(link: SaleLink): boolean {
    const seller = this.sellers.find(link.vendorId);
    return !seller || Boolean(seller.stopped);
  }

  /** …and so is what one of us took down by itself. */
  private hidden(link: SaleLink): boolean {
    return link.look?.say === 'down' || this.stopped(link);
  }

  private linkState(link: SaleLink, now: number): OrderLinkView['state'] {
    const seller = this.sellers.find(link.vendorId);
    if (link.closedAt || Date.parse(link.until) <= now) return 'over';
    if (link.look?.say === 'down') return 'off';
    if (!seller || seller.stopped || this.vendors.isResting(link.vendorId) || !this.sellers.onIn(link.country) || !this.sellers.payToNow(seller, now)) return 'off';
    if (!seller.idOk) return 'waiting';
    if (this.leftOf(link) <= 0) return 'full';
    const { open, wentWell } = this.standing(link.vendorId);
    return wentWell < SALE_PROVEN_AFTER && open >= SALE_OPEN_AT_FIRST ? 'busy' : 'open';
  }

  private onPageOf(vendorId: string, now: number): SaleLink[] {
    return this.linksOf
      .of(vendorId)
      .filter((l) => !l.offPage && ['open', 'busy'].includes(this.linkState(l, now)))
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, PAGE_MOST);
  }

  /* -- what stands on our own page, and what one of us has to look at first -- */

  private openReports(linkId: string): SaleReport[] {
    return this.reportsOn.of(linkId).filter((r) => !r.decidedAt);
  }

  private downOf(vendorId: string, now: number): number {
    return this.linksOf.of(vendorId).filter((l) => l.look?.say === 'down' && now - Date.parse(l.look.at) < SALE_KEPT_DAYS * DAY).length;
  }

  /**
   * WHETHER IT STANDS ON OUR OWN PAGE FOR SELLERS. A stranger sees there what we show, so of a seller who is new to us one of us looks at each
   * photo first; from three sales that went well it stands there by itself, until something of theirs is taken down. What somebody told us of
   * waits as well, unless one of us said before that it is fine: else one message a day would keep a competitor off it.
   */
  private ours(l: SaleLink, now: number): SaleLinkView['ours'] {
    if (l.offPage || chatSalesOf(l.country).shown === false) return undefined;
    if (l.look) return l.look.say === 'ok' ? 'shown' : 'no';
    if (this.openReports(l.linkId).length) return 'waits';
    return this.standing(l.vendorId).wentWell >= SALE_PROVEN_AFTER && !this.downOf(l.vendorId, now) ? 'shown' : 'waits';
  }

  /** The cheap questions first: this is asked of every link there is. */
  private asksALook(l: SaleLink, now: number): boolean {
    if (l.look || l.offPage || l.closedAt || Date.parse(l.until) <= now) return false;
    return ['open', 'busy'].includes(this.linkState(l, now)) && this.ours(l, now) === 'waits';
  }

  private thingOfSeller(vendorId: string, linkId: string): SaleLink {
    const link = this.links.get(linkId);
    if (!link || link.vendorId !== vendorId || !this.vendors.has(vendorId)) throw refused('NOT_FOUND', said('refuse.sale.noSuchLink'));
    return link;
  }

  private thingOf(l: SaleLink, now: number): SaleThing {
    const reports = this.openReports(l.linkId).sort((a, b) => a.at.localeCompare(b.at));
    const ours = this.ours(l, now);
    const idOkAt = this.sellers.find(l.vendorId)?.idOk?.at ?? l.at;
    return {
      linkId: l.linkId,
      code: l.code,
      vendorId: l.vendorId,
      seller: this.vendors.get(l.vendorId).name,
      country: l.country,
      what: l.what,
      price: l.price,
      currency: l.currency,
      at: l.at,
      until: l.closedAt ?? l.until,
      open: this.linkState(l, now) === 'open',
      openOrders: this.ordersOn.of(l.linkId).filter((o) => !ENDED.has(this.stateOf(o))).length,
      onPage: !l.offPage,
      ...(ours ? { ours } : {}),
      photo: Boolean(l.photoRef),
      ...(l.look ? { look: l.look } : {}),
      reports: reports.map((r) => ({ at: r.at, why: r.why, ...(r.words ? { words: r.words } : {}), hears: Boolean(r.email) })),
      wentWell: this.standing(l.vendorId).wentWell,
      downBefore: this.downOf(l.vendorId, now),
      since: reports[0]?.at ?? (idOkAt > l.at ? idOkAt : l.at),
    };
  }

  /** Whoever told us hears what we did, in the language they wrote from; then their address goes. */
  private answerReports(l: SaleLink, now: number): void {
    const seller = this.vendors.get(l.vendorId).name;
    const { say } = l.look!;
    for (const r of this.openReports(l.linkId)) {
      const { email, lang, ...rest } = r;
      this.reports.set(r.reportId, { ...rest, decidedAt: iso(now) });
      if (!email) continue;
      const to = wholeLangOf(lang) ?? 'en';
      const vars = { what: l.what, seller };
      const answer = said(say === 'down' ? 'sale.report.down' : say === 'off' ? 'sale.report.off' : 'sale.report.ok', vars);
      void this.mail?.send('support-answer', { address: email, lang: to, country: l.country }, { reference: r.reportId, asked: r.words ?? '', answer: sayIn(to, answer) ?? sayEnglish(answer) }, now).catch(() => undefined);
    }
  }

  private tellSeller(l: SaleLink, title: Said, body: Said): void {
    void this.notifications?.notify(this.vendors.get(l.vendorId).did, { kind: 'papers_checked', ...noticeOf(title, body), link: '/?go=orders', tag: `sale-look:${l.linkId}` }).catch(() => undefined);
  }

  /* -- a buyer who does not come -- */

  private limitIn(country: string): BuyerLimit | undefined {
    return chatSalesOf(country).limit === false ? undefined : { open: BUYER_OPEN_MOST, missed: BUYER_MISSED_MOST, days: BUYER_PAUSE_DAYS };
  }

  /** Nobody came for it, and it still counts: whoever came after all, looked or paid, or was let go on by one of us, has nothing standing. */
  private wasMissed(o: SaleOrder | undefined): boolean {
    return Boolean(o?.missed && !o.missed.ok && !o.shownAt && !o.saidPaid && !o.paid);
  }

  /** It stood at the shop and its buyer did not come: with the others of these 90 days that may be as many as we allow. */
  private missed(o: SaleOrder, now: number): SaleOrder {
    if (o.missed || o.shownAt || !o.buyer.phoneHash || !this.limitIn(o.country)) return o;
    const before = this.ordersBy.of(o.buyer.phoneHash).filter((x) => x.orderId !== o.orderId && this.wasMissed(x) && now - Date.parse(x.missed!.at) < BUYER_MISSED_DAYS * DAY);
    return { ...o, missed: { at: iso(now), with: before.map((x) => x.orderId), ...(before.length + 1 >= BUYER_MISSED_MOST ? { until: iso(now + BUYER_PAUSE_DAYS * DAY) } : {}) } };
  }

  /** Worked out from the orders each time, as where an order stands is: one of them collected after all, and there is nothing to wait for. */
  private pausedOf(country: string, phoneHash: string, now: number): { until: string; n: number; parcelId: string } | undefined {
    if (!phoneHash || !this.limitIn(country)) return undefined;
    let last: { until: string; n: number; parcelId: string } | undefined;
    for (const o of this.ordersBy.of(phoneHash)) {
      const until = o.missed?.until;
      if (!until || Date.parse(until) <= now || !this.wasMissed(o) || (last && last.until >= until)) continue;
      const n = 1 + o.missed!.with.filter((id) => this.wasMissed(this.orders.get(id))).length;
      if (n >= BUYER_MISSED_MOST) last = { until, n, parcelId: o.parcelId };
    }
    return last;
  }

  private requireComes(country: string, phoneHash: string, now: number): void {
    const limit = this.limitIn(country);
    if (!limit) return;
    const paused = this.pausedOf(country, phoneHash, now);
    if (paused) throw refused('FORBIDDEN', said('refuse.sale.buyerPaused', { n: paused.n, day: dayOfMoment(paused.until), parcel: paused.parcelId }), { paused: paused.until, parcelId: paused.parcelId });
    const open = this.ordersBy.of(phoneHash).filter((o) => {
      const s = this.stateOf(o);
      return !ENDED.has(s) && !OFF_THE_BUYER.has(s);
    }).length;
    if (open >= limit.open) throw refused('INVALID_STATE', said('refuse.sale.buyerTooMany', { n: open }), { open });
  }

  /** A country's links that anybody may see, by a shop that takes parcels in and stands on the public map. */
  private linksForAll(country: string, now: number): { linkId: string; near: { lat: number; lng: number } }[] {
    const had = this.forSaleIn.get(country);
    if (had && now >= had.at && now - had.at < FOR_SALE_READ_MS) return had.links;
    const links: { linkId: string; near: { lat: number; lng: number } }[] = [];
    for (const l of this.links.values()) {
      if (l.country !== country || l.offPage || this.linkState(l, now) !== 'open' || this.ours(l, now) !== 'shown') continue;
      const shop = this.agents.find(l.dropOffDid);
      if (shop && !this.agents.publicHidden(shop) && this.agents.takesNew(shop, now)) links.push({ linkId: l.linkId, near: roughly(shop.location) });
    }
    this.forSaleIn.set(country, { at: now, links });
    return links;
  }

  private byChance(from: readonly { linkId: string }[], now: number): ForSaleView['items'] {
    const mixed = [...from];
    for (let i = mixed.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
    }
    const rounds: SaleLink[][] = Array.from({ length: FOR_SALE_EACH }, () => []);
    const has = new Map<string, number>();
    for (const { linkId } of mixed) {
      if (rounds[0].length >= FOR_SALE_MOST) break;
      const link = this.links.get(linkId);
      const n = link ? (has.get(link.vendorId) ?? 0) : 0;
      // Read up to a minute ago: sold, ended, taken off the page or down, told us of, or its seller stopped since, it is not shown.
      if (!link || n >= FOR_SALE_EACH || this.linkState(link, now) !== 'open' || this.ours(link, now) !== 'shown') continue;
      has.set(link.vendorId, n + 1);
      rounds[n].push(link);
    }
    return rounds
      .flat()
      .slice(0, FOR_SALE_MOST)
      .map((l) => {
        const page = this.sellers.handleOf(l.vendorId);
        return { code: l.code, what: l.what, price: l.price, currency: l.currency, size: l.size, deliveryBy: l.deliveryBy, seller: this.vendors.get(l.vendorId).name, ...(page ? { page } : {}) };
      });
  }

  private langOf(link: SaleLink): WholeLang {
    return wholeLangOf(link.lang) ?? 'en';
  }

  private requireTaking(link: SaleLink, now: number): void {
    const state = this.linkState(link, now);
    if (state === 'open') return;
    const why: Record<Exclude<OrderLinkView['state'], 'open'>, Said> = {
      over: said('refuse.sale.linkOver'),
      full: said('refuse.sale.linkFull'),
      waiting: said('refuse.sale.linkWaiting'),
      // Said before a code is sent: nobody types their number and gets a text for an order that cannot be taken.
      busy: said('refuse.sale.tooManyOpen', { seller: this.vendors.get(link.vendorId).name }),
      off: said('refuse.sale.linkOff'),
    };
    throw refused('INVALID_STATE', why[state], { link: state });
  }

  /** Pieces nobody has: an order called off, or goods nobody took, gives its piece back only by the seller making a new link. */
  private leftOf(link: SaleLink): number {
    const sold = this.ordersOn.of(link.linkId).filter((o) => !o.cancelled).length;
    return Math.max(0, link.pieces - sold);
  }

  private standing(vendorId: string): { open: number; wentWell: number } {
    let open = 0;
    let wentWell = 0;
    for (const o of this.ordersOf.of(vendorId)) {
      const s = this.stateOf(o);
      if (s === 'done') wentWell += 1;
      else if (!ENDED.has(s)) open += 1;
    }
    return { open, wentWell };
  }

  private behind(link: SaleLink): { vendor: Vendor; person: ReturnType<PersonService['requireByDid']> } {
    const vendor = this.vendors.get(link.vendorId);
    return { vendor, person: this.persons.requireByDid(vendor.seller!.personDid) };
  }

  private requireShop(did: string, country: string, field: string, now: number): void {
    const shop = this.agents.find(did);
    if (!shop || !this.agents.takesNew(shop, now)) throw refused('NOT_FOUND', said('refuse.sale.shopNotHere'), { field });
    if (this.agents.countryOf(shop) !== country) throw refused('FORBIDDEN', said('refuse.sale.shopAbroad'), { field });
  }

  /** What the way there costs, by the prices of now: our own quote, or the cheapest carrier where we only match. */
  private priceTo(link: SaleLink, shopDid: string, now: number): OrderPriceView & { quote?: ShipmentQuote; carrierId?: string } {
    this.requireShop(shopDid, link.country, 'shopDid', now);
    this.requireShop(link.dropOffDid, link.country, 'dropOffDid', now);
    const { dims, kg } = measured(link.size);
    let delivery: number;
    let currency: string;
    let way: { quote?: ShipmentQuote; carrierId?: string; carrier?: string };
    if (this.parcels.soldByCarriersFrom(link.dropOffDid)) {
      const cheapest = this.parcels.carrierQuote(link.dropOffDid, shopDid, link.size).carriers[0];
      delivery = cheapest.price;
      currency = cheapest.currency;
      way = { carrierId: cheapest.entityId, carrier: cheapest.name };
    } else {
      const quote = this.routing.quoteShipment(link.dropOffDid, shopDid, link.size, measuredFactor({ ...dims, kg }), { kg, dims, consumer: true });
      delivery = quote.locked.gross;
      currency = quote.currency;
      way = { quote };
    }
    // One sum in one money, or none: a buyer pays the seller once.
    if (currency !== link.currency) throw refused('INVALID_STATE', said('refuse.sale.noPrice'));
    return { price: link.price, delivery, total: link.deliveryBy === 'buyer' ? round2(link.price + delivery) : link.price, currency, deliveryBy: link.deliveryBy, ...way };
  }

  private prove(phone: string, hash: string, otp: string, now: number): void {
    for (const [k, until] of this.proved) if (until <= now) this.proved.delete(k);
    const key = `${hash}:${otp.trim()}`;
    if (this.proved.has(key)) return;
    this.otp.verify(phone, otp.trim());
    // It proved the number for this order and nothing else: it is not left standing as confirmed for an account.
    this.otp.consume(phone);
    this.proved.set(key, now + PROVED_MS);
  }

  private openOrderOf(link: SaleLink, phoneHash: string): SaleOrder | undefined {
    return this.ordersOn.of(link.linkId).find((o) => o.buyer.phoneHash === phoneHash && !ENDED.has(this.stateOf(o)));
  }

  private enter(order: SaleOrder, now: number): { session: string; order: BuyerOrderView } {
    const session = randomBytes(32).toString('base64url');
    const sessions = [...order.sessions.filter((s) => Date.parse(s.until) > now), { hash: hashOf(session), until: iso(now + SALE_SESSION_DAYS * DAY) }].slice(-SESSIONS_MOST);
    return { session, order: this.buyerView(this.keep({ ...order, sessions }), now) };
  }

  private holds(order: SaleOrder, session: string, now: number): boolean {
    const given = Buffer.from(hashOf(session));
    return order.sessions.some((s) => Date.parse(s.until) > now && timingSafeEqual(Buffer.from(s.hash), given));
  }

  private inside(rawCode: string, session: string, now: number): SaleOrder {
    const link = this.linkOf(rawCode);
    const order = this.ordersOn.of(link.linkId).find((o) => this.holds(o, session, now));
    if (!order) throw refused('FORBIDDEN', said('refuse.sale.codeAgain'), { reason: 'session' });
    return order;
  }

  private sellersOrder(did: string | undefined, orderId: string): { vendor: Vendor; order: SaleOrder } {
    const { vendor } = this.sellers.ofActor(did);
    const order = this.orders.get(orderId);
    if (!order || order.vendorId !== vendor.vendorId) throw refused('NOT_FOUND', said('refuse.sale.noSuchOrder'));
    return { vendor, order };
  }

  private ofParcel(parcelId: string): SaleOrder | undefined {
    const parcel = this.parcels.find(parcelId);
    return parcel?.sale ? this.orders.get(parcel.sale.orderId) : undefined;
  }

  private requireParcel(parcelId: string): SaleOrder {
    const o = this.ofParcel(parcelId);
    if (!o) throw refused('NOT_FOUND', said('refuse.sale.noSuchOrder'));
    return o;
  }

  /** An order whose parcel stands on this shop's shelf. Another shop's is not here. */
  private heldAt(shopDid: string, parcelId: string): SaleOrder {
    const o = this.requireParcel(parcelId);
    const parcel = this.parcels.get(parcelId);
    if (parcel.destAgentDid !== shopDid) throw refused('WRONG_PUDO', said('refuse.parcel.thisParcelIsOnAnotherShop'));
    return o;
  }

  private stateOf(o: SaleOrder, parcel: Parcel | undefined = this.parcels.find(o.parcelId)): SaleState {
    if (o.cancelled || !parcel || parcel.status === 'Voided') return 'cancelled';
    if (parcel.status === 'Lost') return 'lost';
    if (parcel.sale?.backAt) return parcel.status === 'Returned' ? 'back_done' : 'back';
    if (parcel.status === 'Returned') return this.homeOf(o, parcel)?.status === 'Delivered' ? 'back_done' : 'back';
    if (parcel.status === 'Delivered' || parcel.status === 'Disputed') return 'done';
    if (o.unwanted) return 'unwanted';
    if (parcel.status === 'Created') return 'placed';
    if (!isCollectable(parcel.status)) return 'on_way';
    if (o.paid) return 'paid';
    if (o.notSeen) return 'not_seen';
    return o.saidPaid ? 'said_paid' : 'at_shop';
  }

  /** The parcel bringing it back to its seller. */
  private homeOf(o: SaleOrder, parcel: Parcel): Parcel | undefined {
    const id = o.back?.parcelId ?? parcel.returnParcelId;
    return id ? this.parcels.find(id) : undefined;
  }

  /** Its parcel was called off, and not from the order: before it was handed in that is its seller, in the Send app; after that, the shop. */
  private calledOffBy(parcel: Parcel | undefined): SaleCancelledBy {
    return parcel?.scans.some((s) => s.status !== 'CREATED' && s.status !== 'Created' && s.status !== 'Voided') ? 'shop' : 'seller';
  }

  private keep(o: SaleOrder): SaleOrder {
    this.orders.set(o.orderId, o);
    return o;
  }

  private endIfOver(o: SaleOrder, now: number): boolean {
    if (o.endedAt) return true;
    const parcel = this.parcels.find(o.parcelId);
    if (!ENDED.has(this.stateOf(o, parcel))) return false;
    this.keep({ ...o, ...(this.stateOf(o, parcel) === 'cancelled' ? { cancelled: o.cancelled ?? { at: iso(now), by: this.calledOffBy(parcel) } } : {}), endedAt: iso(now) });
    return true;
  }

  private confirm(o: SaleOrder, by: { by: 'seller' | 'staff'; name?: string; reason?: string }, now: number): SaleOrder {
    if (o.paid) return o;
    const state = this.stateOf(o);
    if (ENDED.has(state) || state === 'unwanted' || state === 'back') throw refused('INVALID_STATE', said('refuse.sale.tooLateToPay'));
    this.parcels.salePaid(o.parcelId, now);
    const { notSeen: _seen, staffNo: _no, ...rest } = o;
    return this.keep({ ...rest, paid: { at: iso(now), ...by } });
  }

  private waits(o: SaleOrder, by: 'buyer' | 'shop', reference: string | undefined, now: number): SaleOrder {
    if (o.paid) return o;
    const state = this.stateOf(o);
    // Whoever pays before it is at the shop pays for something nobody has seen: their page shows no number until then.
    if (state !== 'at_shop' && state !== 'said_paid' && state !== 'not_seen') throw refused('INVALID_STATE', said('refuse.sale.notAtShopYet'));
    const ref = reference?.trim().slice(0, 60) || o.saidPaid?.reference;
    if (state === 'said_paid') return ref === o.saidPaid?.reference ? o : this.keep({ ...o, saidPaid: { ...o.saidPaid!, ...(ref ? { reference: ref } : {}) } });
    this.parcels.saleWaits(o.parcelId, now);
    const { notSeen: _seen, staffNo: _no, ...rest } = o;
    // Said again after “not here”: the clock to our staff goes on from the first time.
    const next = this.keep({ ...rest, saidPaid: { at: o.saidPaid?.at ?? iso(now), by, ...(ref ? { reference: ref } : {}), ...(o.saidPaid?.remindedAt ? { remindedAt: o.saidPaid.remindedAt } : {}) } });
    this.askMoney(next, false);
    return next;
  }

  private notTaken(o: SaleOrder, by: 'buyer' | 'shop', why: SaleUnwantedWhy, now: number): SaleOrder {
    if (o.unwanted) return o;
    const state = this.stateOf(o);
    if (o.paid || o.saidPaid) throw refused('INVALID_STATE', said('refuse.sale.paidTalkToSeller'));
    if (state !== 'at_shop') throw refused('INVALID_STATE', said('refuse.sale.notAtShopYet'));
    this.parcels.saleUnwanted(o.parcelId, now);
    // Said from home about goods that stand at the shop, the seller pays the way back as if nobody had come: it is counted the same.
    const next = this.keep(this.missed({ ...o, unwanted: { at: iso(now), by, why } }, now));
    this.tell(next, 'sale_order', said('sale.unwanted.title', { what: o.what }), said('sale.unwanted.body', { name: o.buyer.name, shop: this.shopName(o.collectDid) }), 'back');
    return next;
  }

  private callOff(o: SaleOrder, by: 'buyer' | 'seller' | 'time', now: number): SaleOrder {
    if (o.cancelled) return o;
    if (this.stateOf(o) !== 'placed') throw refused('INVALID_STATE', said('refuse.sale.handedInAlready'));
    this.parcels.cancelByItsSender(o.parcelId, { phoneHash: this.parcels.get(o.parcelId).senderPhoneHash ?? '', personDid: o.personDid });
    const next = this.keep({ ...o, cancelled: { at: iso(now), by }, endedAt: iso(now) });
    if (by !== 'seller') this.tell(next, 'sale_order', said('sale.cancelled.title', { what: o.what }), by === 'time' ? said('sale.cancelled.time', { days: SALE_HAND_IN_DAYS }) : said('sale.cancelled.buyer', { name: o.buyer.name }), 'order');
    return next;
  }

  /** It stands at the shop: the seller passes that on in the chat. Or their own goods came back. */
  private arrived(parcelId: string): void {
    const parcel = this.parcels.find(parcelId);
    const o = this.ofParcel(parcelId);
    if (o && !o.unwanted && !o.back) {
      this.tell(o, 'sale_order', said('sale.atShop.title', { what: o.what, shop: this.shopName(o.collectDid) }), said('sale.atShop.body', { name: o.buyer.name }), 'order');
      return;
    }
    const first = parcel?.returnOf ? this.ofParcel(parcel.returnOf.parcelId) : undefined;
    if (first) this.tell(first, 'sale_order', said('sale.backReady.title', { what: first.what, shop: this.shopName(parcel!.destAgentDid ?? '') }), said('sale.backReady.body'), 'back');
  }

  private askMoney(o: SaleOrder, again: boolean): void {
    const sum = sumOfMoney(o.total, o.currency);
    this.tell(o, 'sale_paid', said(again ? 'sale.again.title' : 'sale.paid.title', { name: o.buyer.name, sum }), said(o.saidPaid?.reference ? 'sale.paid.bodyRef' : 'sale.paid.body', { what: o.what, reference: o.saidPaid?.reference }), 'paid');
  }

  private tell(o: SaleOrder, kind: NotificationPayload['kind'], title: Said, body: Said, tag: string): void {
    const vendor = this.vendors.get(o.vendorId);
    void this.notifications
      ?.notify(vendor.did, { kind, ...noticeOf(title, body), link: `/?go=orders&order=${encodeURIComponent(o.orderId)}`, tag: `sale:${o.orderId}:${tag}`, data: { orderId: o.orderId } })
      .catch((err: Error) => this.logger.warn(`a seller was not told: ${err.message}`));
  }

  private shopName(did: string): string {
    return this.agents.find(did)?.shopName ?? '';
  }

  private shopSaid(did: string): { shop?: SaleShopView } {
    const s = this.agents.find(did);
    if (!s) return {};
    return { shop: { shopName: s.shopName, zone: s.zone, ...(s.landmark ? { landmark: s.landmark } : {}), ...(s.location ? { lat: s.location.lat, lng: s.location.lng } : {}) } };
  }

  private picture(ref: string): { photo?: string } {
    if (!ref) return {};
    try {
      const { bytes, contentType } = this.media.blob(ref);
      return { photo: `data:${contentType};base64,${bytes.toString('base64')}` };
    } catch {
      return {};
    }
  }

  /** The seller's number, once it is at the shop and until the money is there. */
  private payNow(o: SaleOrder, state: SaleState, now: number): { pay?: SellerPayWay } {
    if (state !== 'at_shop' && state !== 'said_paid' && state !== 'not_seen') return {};
    const seller = this.sellers.find(o.vendorId);
    return { pay: (seller && this.sellers.payToNow(seller, now)) ?? {} };
  }

  private linkView(l: SaleLink, now: number): SaleLinkView {
    const ours = this.ours(l, now);
    return {
      linkId: l.linkId,
      code: l.code,
      url: orderUrl(l.code, this.sellers.handleOf(l.vendorId)),
      what: l.what,
      photoRef: l.photoRef,
      price: l.price,
      currency: l.currency,
      size: l.size,
      pieces: l.pieces,
      left: this.leftOf(l),
      deliveryBy: l.deliveryBy,
      lookFirst: l.lookFirst,
      dropOffDid: l.dropOffDid,
      at: l.at,
      until: l.closedAt ?? l.until,
      open: !l.closedAt && Date.parse(l.until) > now && this.leftOf(l) > 0 && l.look?.say !== 'down',
      onPage: !l.offPage,
      ...(ours ? { ours } : {}),
      ...(l.look && l.look.say !== 'ok' ? { said: { down: l.look.say === 'down', at: l.look.at, why: l.look.reason ?? '' } } : {}),
    };
  }

  private orderView(o: SaleOrder, now: number): SaleOrderView {
    const parcel = this.parcels.find(o.parcelId);
    const state = this.stateOf(o, parcel);
    const uncollected = state === 'at_shop' && parcel?.status === 'Unclaimed';
    const home = state === 'unwanted' || uncollected ? this.returns.priceHome(o.parcelId, now) : undefined;
    return {
      orderId: o.orderId,
      linkId: o.linkId,
      state,
      what: o.what,
      photoRef: o.photoRef,
      size: o.size,
      price: o.price,
      delivery: o.delivery,
      deliveryBy: o.deliveryBy,
      total: o.total,
      currency: o.currency,
      lookFirst: o.lookFirst,
      buyer: o.buyer.name,
      tail: o.buyer.tail,
      at: o.at,
      // Moved to another shop in the Send app: the parcel says where it is handed in now.
      dropOffDid: parcel?.originAgentDid ?? o.dropOffDid,
      collectDid: o.collectDid,
      parcelId: o.parcelId,
      ...(state === 'placed' && parcel ? { handIn: this.parcels.bookingCode(parcel).svg, handInBy: iso(Date.parse(o.at) + SALE_HAND_IN_DAYS * DAY) } : {}),
      ...(o.saidPaid ? { saidPaidAt: o.saidPaid.at, ...(o.saidPaid.reference ? { reference: o.saidPaid.reference } : {}) } : {}),
      ...(o.notSeen ? { notSeenAt: o.notSeen.at } : {}),
      ...(o.staffNo ? { staffNo: o.staffNo.reason } : {}),
      ...(o.paid ? { paidAt: o.paid.at, paidBy: o.paid.by, ...(o.paid.by === 'staff' && o.paid.reason ? { staffYes: o.paid.reason } : {}) } : {}),
      ...(o.unwanted ? { unwantedWhy: o.unwanted.why } : {}),
      ...(uncollected ? { uncollected: true } : {}),
      ...(home ? { homePrice: home.amount, homeCurrency: home.currency } : {}),
      ...(parcel && (state === 'back' || state === 'back_done') ? { back: this.backView(o, parcel) } : {}),
      ...(state === 'cancelled' ? { cancelledBy: o.cancelled?.by ?? this.calledOffBy(parcel) } : {}),
      ...(o.endedAt ? { endedAt: o.endedAt } : {}),
    };
  }

  private backView(o: SaleOrder, parcel: Parcel): SaleBackView {
    const here = Boolean(parcel.sale?.backAt);
    const p = here ? parcel : (this.homeOf(o, parcel) ?? parcel);
    const due = p.payAtCollection && !p.payAtCollection.paidAt ? p.payAtCollection : undefined;
    return {
      way: here ? 'here' : 'home',
      parcelId: p.parcelId,
      status: p.status,
      ...(p.destAgentDid ? { shopDid: p.destAgentDid } : {}),
      ...(isCollectable(p.status) && p.otp ? { code: p.otp } : {}),
      ...(due ? { due: due.amount, dueCurrency: due.currency } : {}),
    };
  }

  private buyerView(o: SaleOrder, now: number): BuyerOrderView {
    const parcel = this.parcels.find(o.parcelId);
    const state = this.stateOf(o, parcel);
    const there = parcel ? isCollectable(parcel.status) && !o.unwanted && !o.back : false;
    const expectedAt = parcel?.plan?.expectedAt ?? parcel?.plan?.pickupReadyAt;
    const paused = this.wasMissed(o) ? this.pausedOf(o.country, o.buyer.phoneHash, now) : undefined;
    return {
      orderId: o.orderId,
      state,
      seller: this.vendors.get(o.vendorId).name,
      what: o.what,
      price: o.price,
      delivery: o.delivery,
      deliveryBy: o.deliveryBy,
      total: o.total,
      currency: o.currency,
      lookFirst: o.lookFirst,
      name: o.buyer.name,
      at: o.at,
      shopDid: o.collectDid,
      ...this.shopSaid(o.collectDid),
      parcelId: o.parcelId,
      ...(state === 'placed' ? { handInBy: iso(Date.parse(o.at) + SALE_HAND_IN_DAYS * DAY) } : {}),
      ...(state === 'on_way' && expectedAt ? { expectedAt } : {}),
      ...(there && parcel?.readyAt ? { readyAt: parcel.readyAt, keptUntil: iso(Date.parse(parcel.readyAt) + UNCOLLECTED_H * 3_600_000) } : {}),
      ...(there && parcel?.otp ? (parcel.otpLockedAt ? { codeClosed: true } : { code: parcel.otp }) : {}),
      ...this.payNow(o, state, now),
      ...(o.shownAt ? { shownAt: o.shownAt } : {}),
      ...(o.saidPaid ? { saidPaidAt: o.saidPaid.at, ...(o.saidPaid.reference ? { reference: o.saidPaid.reference } : {}) } : {}),
      ...(o.notSeen ? { notSeenAt: o.notSeen.at } : {}),
      ...(o.staffNo ? { staffNo: o.staffNo.reason } : {}),
      ...(o.paid ? { paidAt: o.paid.at, ...(o.paid.by === 'staff' && o.paid.reason ? { staffYes: o.paid.reason } : {}) } : {}),
      ...(state === 'cancelled' ? { cancelledBy: o.cancelled?.by ?? this.calledOffBy(parcel) } : {}),
      ...(this.wasMissed(o) && this.limitIn(o.country) ? { missed: true } : {}),
      ...(paused ? { pausedUntil: paused.until } : {}),
    };
  }

  private counterView(o: SaleOrder, now: number): SaleAtCounter {
    const state = this.stateOf(o);
    return {
      orderId: o.orderId,
      parcelId: o.parcelId,
      state,
      seller: this.vendors.get(o.vendorId).name,
      buyer: o.buyer.name,
      what: o.what,
      total: o.total,
      currency: o.currency,
      lookFirst: o.lookFirst,
      shown: Boolean(o.shownAt),
      ...(o.saidPaid ? { saidPaidAt: o.saidPaid.at } : {}),
      ...(o.notSeen ? { notSeenAt: o.notSeen.at } : {}),
      ...(o.staffNo ? { staffNo: o.staffNo.reason } : {}),
      ...this.payNow(o, state, now),
    };
  }
}
