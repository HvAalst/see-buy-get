import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsInt, IsNumber, IsOptional, IsString, Length, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { AgreementDto } from '../../foundation/documents/documents.types';
import { CODE_WAYS, type CodeWay } from '../../foundation/sms/code-routes.types';
import { GeoPoint, type OpenState } from './pudo.types';

/*
 * 2026-12-30 — SELLING IN A CHAT (the owner: "I have an idea to make it accessible for social sellers", then "build the store app as
 * recommended"). Somebody who sells on Telegram, TikTok, Instagram or WhatsApp has no web shop. They make an ORDER LINK in the Store app
 * and paste it in the chat; the buyer opens it without an app, chooses a shop of ours to collect at, and confirms their number. The
 * parcel is a person's booking like any other (ParcelService.createConsumerSend), paid by the seller at the counter that takes it in.
 *
 * THE MONEY FOR THE GOODS NEVER TOUCHES US (the rule "quotations, never payments"). The buyer pays the seller straight, on the seller's
 * own number, and the seller says it arrived. All we do is keep the parcel at the counter until then. It is not a deposit with us and is
 * never called one.
 *
 * LOOK FIRST, THEN PAY. At the counter the buyer proves who they are with the four digits, looks at the goods, and only then pays. A
 * seller may switch that off for a link, and the buyer reads it before they order.
 *
 * THE LINK SHOWS WHAT IT IS WHERE IT IS PASTED, AND THE SELLER HAS A PAGE (the same day; the owner: "is the shared link going to be a rich
 * content message?", "seebuyget.com/@hanafashion and she has a simple storefront with us"). The link's code stands in the address, so that our
 * server can answer whoever fetches a preview with the photo, the name and the price (order-card.ts). It opens no order: that takes the
 * buyer's own number. Once their ID was looked at, a seller holds a page name (HandleService) and everything they put on their page stands there.
 */

export const SALE_SIZES = ['S', 'M', 'L'] as const;
export type SaleSize = (typeof SALE_SIZES)[number];
/** Who pays the delivery in the end: the buyer, on top of the price, or the seller, inside it. The counter is paid by the seller either way. */
export const SALE_DELIVERY_BY = ['buyer', 'seller'] as const;
export type SaleDeliveryBy = (typeof SALE_DELIVERY_BY)[number];

/** How long a link takes orders. */
export const SALE_LINK_DAYS = [3, 7, 14, 30] as const;
/** The most pieces one link sells. */
export const SALE_PIECES_MOST = 100;
/** How many orders a seller may have open until this many went well: a stranger with fifty unpaid buyers is the case to prevent. */
export const SALE_OPEN_AT_FIRST = 5;
export const SALE_PROVEN_AFTER = 3;
/** Not handed in this long after the order: it ends by itself, and the buyer reads that (the marketplaces' practice: about a week). */
export const SALE_HAND_IN_DAYS = 7;
/** The seller is asked again after this, and our staff after the second (minutes since the buyer said they paid). */
export const SALE_REMIND_MIN = 10;
export const SALE_STAFF_MIN = 30;
/** A buyer stays inside on the phone they ordered with, this long. */
export const SALE_SESSION_DAYS = 30;
/**
 * What names a buyer (their number, their name) and the picture of the goods go this long after the order, or the link, ended. The account a
 * seller is paid on goes when nothing of theirs was open for as long.
 */
export const SALE_KEPT_DAYS = 90;
/** 2026-12-31 — what our own page for sellers is given at once, how many of one seller, and what is near: about an hour by bus. */
export const FOR_SALE_MOST = 40;
export const FOR_SALE_EACH = 3;
export const FOR_SALE_NEAR_KM = 50;
/** The print of a stopped seller's account, by which it is known when somebody else is paid on it, goes this long after the stop. */
export const SALE_PRINT_DAYS = 730;
/**
 * 2026-12-31 — A BUYER WHO NEVER COMES COSTS THE SELLER THE WAY THERE AND BACK (the owner: "build the buyer limit"). A number has at most this many
 * orders open at once, over all sellers; and after so many parcels that nobody came for within these days, it takes no order for as long. Whoever
 * comes, looks and says no is not counted: that is what looking first is for. A country turns it off (ChatSalesRule.limit).
 */
export const BUYER_OPEN_MOST = 3;
export const BUYER_MISSED_MOST = 2;
export const BUYER_MISSED_DAYS = 90;
export const BUYER_PAUSE_DAYS = 90;
/** Reports of one thing that wait for our staff: more than this say nothing new, and are not kept. */
export const SALE_REPORTS_MOST = 20;
/** Where a country set no figure of its own, the most one order may cost: about this many US dollars, said in its own money. */
export const SALE_MOST_USD = 200;

export const SALE_UNWANTED_WHY = ['not_as_shown', 'damaged', 'wrong_item', 'changed_mind'] as const;
export type SaleUnwantedWhy = (typeof SALE_UNWANTED_WHY)[number];

/** What somebody who saw a thing says is wrong with it. */
export const SALE_REPORT_WHY = ['forbidden', 'fake', 'indecent', 'scam', 'other'] as const;
export type SaleReportWhy = (typeof SALE_REPORT_WHY)[number];

/**
 * 2026-12-31 — WHAT ONE OF US SAID OF A THING, by its photo and its name (the owner: "build the photo check"). `ok`: it may stand on our own page
 * for sellers. `off`: not there, and its link and the seller's page go on. `down`: taken down, so its link takes no orders and nobody sees the
 * photo but a buyer who has ordered. A link's photo, name and price never change once it is made, so what was looked at is what stands there.
 */
export const SALE_LOOKS = ['ok', 'off', 'down'] as const;
export type SaleLookSay = (typeof SALE_LOOKS)[number];
export class SaleLook {
  at: string;
  by: string;
  say: SaleLookSay;
  /** Why, for the seller to read. Always there but for `ok`. */
  reason?: string;
}

/* ------------------------------------------------------------------------------------------------------ what is kept -- */

/** The seller's own number or code, as a buyer pays it. Read when it is shown, never kept with an order: a number given up yesterday is paid no more. */
export interface SalePayTo {
  payTo?: string;
  code?: string;
  payee?: string;
}

export class SellerStopped {
  at: string;
  by: string;
  reason: string;
}

export interface SellerRecord {
  vendorId: string;
  personDid: string;
  since: string;
  /** The photo of their ID, waiting for a member of staff. Deleted at the decision. */
  idPhoto?: { ref: string; sentAt: string };
  idOk?: { at: string; by: string };
  idRefused?: { at: string; by: string; reason: string };
  /** Our staff stopped them, with why: no link of theirs takes orders until one of us lets them go on. What is ordered goes on. */
  stopped?: SellerStopped;
  payWay?: SalePayTo & {
    setAt: string;
    pausedUntil?: string;
    before?: string;
    beforePayee?: string;
    beforeGone?: true;
    /** A stopped seller was paid on this account too, and one of us let them go on with it. */
    twinOk?: { at: string; by: string };
  };
  /** Nothing of theirs was open for SALE_KEPT_DAYS, so we deleted where they are paid. The next one asks their PIN all the same. */
  payWayGoneAt?: string;
  /** The shop they handed the last one in at, offered first for the next. */
  dropOffDid?: string;
}

export interface SaleLink {
  linkId: string;
  code: string;
  vendorId: string;
  country: string;
  currency: string;
  what: string;
  photoRef: string;
  price: number;
  size: SaleSize;
  pieces: number;
  deliveryBy: SaleDeliveryBy;
  lookFirst: boolean;
  dropOffDid: string;
  at: string;
  until: string;
  closedAt?: string;
  /** Agreed with one buyer: only whoever is sent the link sees it, and the seller's page does not show it. */
  offPage?: true;
  /** The language the seller made it in: what a chat shows of the link is said in it. */
  lang?: string;
  /** What one of our staff said of it. */
  look?: SaleLook;
}

/** Somebody told us that a thing may not be sold here. Their email address goes once they have our answer; the report 90 days after that. */
export interface SaleReport {
  reportId: string;
  linkId: string;
  at: string;
  why: SaleReportWhy;
  words?: string;
  email?: string;
  lang?: string;
  decidedAt?: string;
}

export interface SaleOrder {
  orderId: string;
  linkId: string;
  vendorId: string;
  personDid: string;
  country: string;
  what: string;
  photoRef: string;
  size: SaleSize;
  price: number;
  delivery: number;
  deliveryBy: SaleDeliveryBy;
  /** What the buyer pays the seller. */
  total: number;
  currency: string;
  lookFirst: boolean;
  buyer: { name: string; phone?: string; phoneHash: string; tail: string };
  sessions: { hash: string; until: string }[];
  dropOffDid: string;
  collectDid: string;
  parcelId: string;
  at: string;
  /** The four digits were right at the counter: this is the buyer, and they may look. */
  shownAt?: string;
  saidPaid?: { at: string; by: 'buyer' | 'shop'; reference?: string; remindedAt?: string };
  /** The seller looked and it is not there. */
  notSeen?: { at: string };
  paid?: { at: string; by: 'seller' | 'staff'; name?: string; reason?: string };
  /** Our staff looked and the money had not arrived. */
  staffNo?: { at: string; name: string; reason: string };
  unwanted?: { at: string; by: 'buyer' | 'shop'; why: SaleUnwantedWhy };
  /** What the seller chose for goods nobody took: sent back to the shop it was handed in at, or collected by them where it is. */
  back?: { at: string; way: 'home' | 'here'; parcelId?: string };
  cancelled?: { at: string; by: SaleCancelledBy };
  /** Nobody came for it in its free days, and the seller was told. */
  uncollectedToldAt?: string;
  /**
   * The buyer never came for it. `with`: the others they had not come for in the days before. `until`: with those it is as many as we allow, and
   * their number takes no orders until then. `ok`: one of us let them order again. Coming after all undoes it (SaleService.wasMissed).
   */
  missed?: { at: string; with: string[]; until?: string; ok?: { at: string; by: string } };
  /** When it ended, in whichever way: from here the buyer's number is kept SALE_KEPT_DAYS. */
  endedAt?: string;
}

/** Who ended it before it was collected: the buyer; the seller, here or in the Send app; nobody handed it in; or the shop it stood at. */
export type SaleCancelledBy = 'buyer' | 'seller' | 'time' | 'shop';

/* ------------------------------------------------------------------------------------------------------- what is shown -- */

export const SALE_STATES = ['placed', 'on_way', 'at_shop', 'said_paid', 'not_seen', 'paid', 'done', 'unwanted', 'back', 'back_done', 'cancelled', 'lost'] as const;
/**
 * Where an order stands, worked out from the order and its parcel each time it is read: `placed` ordered and not handed in; `on_way`;
 * `at_shop` waiting for the buyer; `said_paid` the buyer says they paid; `not_seen` the seller does not see it; `paid` it arrived, the
 * parcel may be handed over; `done` collected; `unwanted` the buyer did not take it, or nobody came, and the seller chooses; `back` on
 * its way back or waiting for the seller; `back_done`; `cancelled`; `lost`.
 */
export type SaleState = (typeof SALE_STATES)[number];

export class SellerCheck {
  /** `none` nothing sent; `waiting` our staff look at it; `ok`; `refused` with why. */
  state: 'none' | 'waiting' | 'ok' | 'refused';
  reason?: string;
  at?: string;
}

/**
 * A seller stopped by our staff, whose account is the same as this seller's: known by a keyed print, never by the number. Their name and why
 * are said to staff of the same country only.
 */
export class SellerTwin {
  at: string;
  country: string;
  name?: string;
  reason?: string;
}

/** Whose account is known by its print after they were stopped (seller-account.ts). Not the account, and no name: that is read from the store. */
export interface StoppedAccount {
  vendorId: string;
  country: string;
  prints: string[];
  at: string;
  reason: string;
}

/**
 * Where their buyers pay them, as the seller reads it back: its last four characters. The whole number, the name on it and the QR code are
 * shown to the buyer who has to pay, and to the counter, while the parcel waits for it (SellerPayWay), and to nobody else.
 */
export class SellerPayWaySet {
  ends?: string;
  /** There is a QR code. */
  byCode?: boolean;
  setAt?: string;
  /** Changed a moment ago: buyers see the one before it until then, or none when that one was taken away. */
  pausedUntil?: string;
  /** There was one before: a change asks their PIN. */
  asksPin?: boolean;
  /** Nothing of theirs was open for SALE_KEPT_DAYS, so we deleted it. */
  deletedAt?: string;
}

export class SellerPayWay {
  payTo?: string;
  code?: string;
  payee?: string;
  setAt?: string;
  /** Changed a moment ago: buyers see the one before it until then, or none when that one was taken away. */
  pausedUntil?: string;
}

export class SellerView {
  vendorId: string;
  name: string;
  country: string;
  currency: string;
  /** Selling in a chat is on in this country, and it is open for parcels. */
  on: boolean;
  check: SellerCheck;
  payWay: SellerPayWaySet;
  /** The most one order may cost here, in `currency`. */
  most?: number;
  /** Open orders now, and the most they may have open until some went well. Absent once they have. */
  open: number;
  openMost?: number;
  wentWell: number;
  dropOffDid?: string;
  /** Stopped by our staff, and why, as they read it: never by whom. */
  stoppedAt?: string;
  stoppedWhy?: string;
  /** Their page, once their ID was looked at: its name without the '@', and its whole address. */
  handle?: string;
  pageUrl?: string;
}

/** One thing for sale, as our staff look at it: the photo is asked for apart. */
export class SaleThing {
  linkId: string;
  code: string;
  vendorId: string;
  seller: string;
  country: string;
  what: string;
  price: number;
  currency: string;
  at: string;
  until: string;
  /** Takes orders now. */
  open: boolean;
  openOrders: number;
  /** For everybody, on the seller's own page; no: only for whoever is sent the link. */
  onPage: boolean;
  ours?: 'shown' | 'waits' | 'no';
  /** There is still a photo: it goes 90 days after the link ended. */
  photo: boolean;
  look?: SaleLook;
  /** What people told us of it that nobody of us answered yet, the oldest first. */
  reports: SaleReportSaid[];
  /** How many sales of this seller went well, and how many of their things we took down in the last 90 days. */
  wentWell: number;
  downBefore: number;
  /** Since when it waits for us: the first report, or since it could stand on our page. */
  since: string;
}

export class SaleReportSaid {
  at: string;
  why: SaleReportWhy;
  words?: string;
  /** They left an email address, and hear what we decide. */
  hears: boolean;
}

export class SaleLinkView {
  linkId: string;
  code: string;
  url: string;
  what: string;
  photoRef: string;
  price: number;
  currency: string;
  size: SaleSize;
  pieces: number;
  left: number;
  deliveryBy: SaleDeliveryBy;
  lookFirst: boolean;
  dropOffDid: string;
  at: string;
  until: string;
  /** Takes orders now. */
  open: boolean;
  /** On the seller's own page, for everybody who opens it. */
  onPage: boolean;
  /** On our own page for sellers: `shown`, `waits` for one of our staff to look at it, or `no` with why (`said`). Absent where it is not for everybody. */
  ours?: 'shown' | 'waits' | 'no';
  /** What our staff said against it, as the seller reads it: never by whom. `down`: its link takes no orders. */
  said?: SaleLinkSaid;
}

export class SaleLinkSaid {
  down: boolean;
  at: string;
  why: string;
}

export class SaleBackView {
  way: 'home' | 'here';
  parcelId: string;
  status: string;
  shopDid?: string;
  /** The digits the seller shows at the counter, once it is there. */
  code?: string;
  due?: number;
  dueCurrency?: string;
}

export class SaleOrderView {
  orderId: string;
  linkId: string;
  state: SaleState;
  what: string;
  photoRef: string;
  size: SaleSize;
  price: number;
  delivery: number;
  deliveryBy: SaleDeliveryBy;
  total: number;
  currency: string;
  lookFirst: boolean;
  buyer: string;
  /** The last digits of the buyer's number, to know them by in the chat. */
  tail: string;
  at: string;
  dropOffDid: string;
  collectDid: string;
  parcelId: string;
  /** To be handed in: the code to show at the counter, and by when before the order ends by itself. */
  handIn?: string;
  handInBy?: string;
  saidPaidAt?: string;
  reference?: string;
  notSeenAt?: string;
  staffNo?: string;
  paidAt?: string;
  paidBy?: 'seller' | 'staff';
  /** Our staff found that it arrived: why they say so, which both sides read. */
  staffYes?: string;
  unwantedWhy?: SaleUnwantedWhy;
  /** `true`: nobody came for it. */
  uncollected?: boolean;
  /** Goods nobody took: what sending them back costs, where that can be done. */
  homePrice?: number;
  homeCurrency?: string;
  back?: SaleBackView;
  cancelledBy?: SaleCancelledBy;
  endedAt?: string;
}

export class SellerSales {
  links: SaleLinkView[];
  orders: SaleOrderView[];
}

export class BuyerLimit {
  /** Orders open at once. */
  open: number;
  /** Parcels nobody came for within 90 days… */
  missed: number;
  /** …after which the number takes no orders for so many days. */
  days: number;
}

/** A link as whoever holds it reads it: no number of the seller, and nothing about another buyer. */
export class OrderLinkView {
  /** `open` takes orders; `waiting` our staff still check the seller; `busy` a new seller with as many open
   *  orders as they may have; `full` nothing left; `over` ended; `off` not sold here now. */
  state: 'open' | 'waiting' | 'busy' | 'full' | 'over' | 'off';
  seller: string;
  what: string;
  price: number;
  currency: string;
  country: string;
  size: SaleSize;
  deliveryBy: SaleDeliveryBy;
  lookFirst: boolean;
  until: string;
  left: number;
  /** The seller's page name, where they have one: what else they sell. */
  page?: string;
  /** What a buyer may have open, and what it means not to come: absent where the country turned that off. */
  limit?: BuyerLimit;
  /** The picture, whole, as a data URL: nobody signed in reads this page. */
  photo?: string;
  /** This phone ordered here already, and is still inside. */
  mine?: BuyerOrderView;
}

/** One thing on a seller's page: what a stranger may read of a link, and no more. */
export class SellerPageLink {
  code: string;
  what: string;
  price: number;
  currency: string;
  left: number;
  until: string;
}

/** A seller's page, as anybody reads it at /@name (ProfileView.sale). */
export class SellerPageView {
  /** When our staff looked at their ID. */
  idSeenAt: string;
  /** Their links take orders now: false where our staff stopped them, or the country turned it off. Never why. */
  takes: boolean;
  links: SellerPageLink[];
}

/** 2026-12-31 — one thing for sale on our own page for sellers (/store): what a stranger may read of it, and whose it is. Never where it is handed in. */
export class ForSaleItem {
  code: string;
  what: string;
  price: number;
  currency: string;
  size: SaleSize;
  deliveryBy: SaleDeliveryBy;
  seller: string;
  /** The seller's page name. */
  page?: string;
}

export class ForSaleView {
  /** By chance, a new order each time it is asked: first one thing of each seller, then a second, then a third. */
  items: ForSaleItem[];
  /** From sellers near the place that was asked for; false: none are near, and these are from the whole country. */
  near: boolean;
}

export class OrderPriceView {
  price: number;
  delivery: number;
  total: number;
  currency: string;
  deliveryBy: SaleDeliveryBy;
  /** Where we only match: the carrier that brings it. */
  carrier?: string;
}

export class SaleShopView {
  shopName: string;
  zone: string;
  landmark?: string;
  lat?: number;
  lng?: number;
}

/** Days a shop planned to be closed, first and last (YYYY-MM-DD), never why. */
export class OrderShopClosed {
  from: string;
  to: string;
}

/** 2026-12-31 — a shop the buyer may choose, as the public map has it: where it stands and when it is open. */
export class OrderShopView {
  did: string;
  shopName: string;
  zone: string;
  country: string;
  landmark?: string;
  location?: GeoPoint;
  /** Its own switch: open, or closed for now. */
  openState: OpenState;
  openNow: boolean;
  /** False: no new parcel may name it. */
  takesNew: boolean;
  @ApiPropertyOptional({ description: 'Sunday first; each day its spans [open, close], HH:MM on the shop’s clock', type: 'array', items: { type: 'array', items: { type: 'array', items: { type: 'string' } } } })
  week?: string[][][];
  clock?: string;
  @ApiPropertyOptional({ type: [OrderShopClosed] })
  closures?: OrderShopClosed[];
}

export class BuyerOrderView {
  orderId: string;
  state: SaleState;
  seller: string;
  what: string;
  price: number;
  delivery: number;
  deliveryBy: SaleDeliveryBy;
  total: number;
  currency: string;
  lookFirst: boolean;
  name: string;
  at: string;
  shopDid: string;
  /** Where that is, as the shop says it: read where the public map does not load, or no longer has it. */
  shop?: SaleShopView;
  parcelId: string;
  handInBy?: string;
  /** When it can be collected, as planned. */
  expectedAt?: string;
  readyAt?: string;
  /** The free days on the shelf end then. */
  keptUntil?: string;
  /** The four digits the counter asks for, once it is there. */
  code?: string;
  /** Closed by too many wrong ones: no `code`, until a new one is taken. */
  codeClosed?: boolean;
  /** Whom to pay, once it is there and not before. */
  pay?: SellerPayWay;
  shownAt?: string;
  saidPaidAt?: string;
  reference?: string;
  notSeenAt?: string;
  staffNo?: string;
  paidAt?: string;
  /** Our staff found that it arrived: why they say so. */
  staffYes?: string;
  cancelledBy?: SaleCancelledBy;
  /** Nobody came for it, and that is counted. */
  missed?: boolean;
  /** This number takes no orders until then. */
  pausedUntil?: string;
}

export class OrderPlaced {
  session: string;
  order: BuyerOrderView;
  /** They had ordered here already: that order, and no second one. */
  had?: boolean;
}

export class OrderCodeSent {
  sent: boolean;
  code?: string;
  review?: boolean;
  via?: string;
}

/** What the counter that holds the parcel reads and does. */
export class SaleAtCounter {
  orderId: string;
  parcelId: string;
  state: SaleState;
  seller: string;
  buyer: string;
  what: string;
  total: number;
  currency: string;
  lookFirst: boolean;
  shown: boolean;
  saidPaidAt?: string;
  notSeenAt?: string;
  /** For a buyer who has no internet at the counter: whom to pay. */
  pay?: SellerPayWay;
  staffNo?: string;
}

export class SellerToCheck {
  vendorId: string;
  name: string;
  country: string;
  since: string;
  sentAt: string;
  /** Absent where their ID was looked at, and only their account is asked about (`twin`). */
  photoRef?: string;
  /** Buyers pay them on the account of a seller we stopped. */
  twin?: SellerTwin;
}

/** A seller as our staff see them: who, how it goes, and whether one of us stopped them. No number, and nothing of their buyers. */
export class SellerForStaff {
  vendorId: string;
  name: string;
  country: string;
  since: string;
  check: SellerCheck;
  openLinks: number;
  openOrders: number;
  wentWell: number;
  stopped?: SellerStopped;
  /** Buyers pay them on the account of a seller we stopped. */
  twin?: SellerTwin;
  /** What they sell now, and what we said something against: the newest first. */
  things: SaleThing[];
}

/** An order as our staff read it, from its case. */
export class SaleForStaff {
  orderId: string;
  vendorId: string;
  parcelId: string;
  state: SaleState;
  seller: string;
  buyer: string;
  tail: string;
  what: string;
  total: number;
  currency: string;
  at: string;
  shopDid: string;
  saidPaidAt?: string;
  reference?: string;
  notSeenAt?: string;
  paidAt?: string;
  paidBy?: 'seller' | 'staff';
  decidedBy?: string;
  reason?: string;
  staffNo?: { at: string; name: string; reason: string };
  /** The buyer did not come for as many parcels as we allow: their number takes no orders until then, unless one of us lets them. */
  buyerPausedUntil?: string;
  /** How many of them that were, this one among them or not. */
  buyerMissed?: number;
}

/* -------------------------------------------------------------------------------------------------------- what is sent -- */

export class SellerSignupDto {
  @IsString() @Length(5, 24) phone: string;
  @IsString() @Length(2, 60) name: string;
  @IsOptional() @IsString() @Length(2, 2) country?: string;
  /** What they agreed to in the sign-up (AgreementService). */
  @IsOptional() @ValidateNested() @Type(() => AgreementDto) agreement?: AgreementDto;
}

export class SellerSignedUp {
  vendorId: string;
  did: string;
}

export class SellerPayWayDto {
  @IsOptional() @IsString() @MaxLength(120) payTo?: string;
  @IsOptional() @IsString() @MaxLength(500) code?: string;
  /** Asked where there was an account before: whoever holds an open phone does not send the money of the buyers elsewhere. */
  @IsOptional() @IsString() @MaxLength(128) pin?: string;
}

export class SellerPhotoDto {
  @IsString() @Length(4, 80) photoRef: string;
  /** The name their buyers know them by, where they change it: looked at together with the photo. */
  @IsOptional() @IsString() @Length(2, 60) name?: string;
}

export class SaleLinkDto {
  @IsString() @Length(2, 80) what: string;
  @IsString() @Length(4, 80) photoRef: string;
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(1_000_000_000) price: number;
  @IsIn(SALE_SIZES as unknown as string[]) size: SaleSize;
  @Type(() => Number) @IsInt() @Min(1) @Max(SALE_PIECES_MOST) pieces: number;
  @IsIn(SALE_DELIVERY_BY as unknown as string[]) deliveryBy: SaleDeliveryBy;
  @IsBoolean() lookFirst: boolean;
  @IsString() @Length(4, 120) dropOffDid: string;
  @Type(() => Number) @IsIn(SALE_LINK_DAYS as unknown as number[]) days: number;
  /** The seller's word that nothing in it is on the list of goods we never carry. */
  @IsBoolean() nothingForbidden: boolean;
  /** Also on their own page, for everybody (left out: yes); no: only whoever is sent the link. */
  @IsOptional() @IsBoolean() onPage?: boolean;
}

export class SalePageDto {
  @IsBoolean() onPage: boolean;
}

export class SaleMoneyDto {
  /** Yes: it arrived. No: not there. */
  @IsBoolean() here: boolean;
}

export class SaleBackDto {
  @IsIn(['home', 'here']) way: 'home' | 'here';
}

export class OrderLinkDto {
  @IsString() @Length(4, 40) code: string;
  @IsOptional() @IsString() @MaxLength(80) session?: string;
  /** The picture with it: asked for once, as the page opens, and not at every look after. */
  @IsOptional() @IsBoolean() photo?: boolean;
}

export class OrderShopsDto {
  @IsString() @Length(4, 40) code: string;
}

export class OrderPriceDto {
  @IsString() @Length(4, 40) code: string;
  @IsString() @Length(4, 120) shopDid: string;
}

export class OrderCodeDto {
  @IsString() @Length(4, 40) code: string;
  @IsString() @Length(5, 24) phone: string;
  @IsOptional() @IsIn(CODE_WAYS as unknown as string[]) via?: CodeWay;
}

export class OrderPlaceDto {
  @IsString() @Length(4, 40) code: string;
  @IsString() @Length(5, 24) phone: string;
  @Matches(/^\s*\d{4,8}\s*$/) otp: string;
  @IsOptional() @IsString() @MaxLength(60) name?: string;
  @IsOptional() @IsString() @MaxLength(120) shopDid?: string;
  /** What the buyer read they would pay: refused with the new sum where it changed since. */
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) total?: number;
}

export class OrderSessionDto {
  @IsString() @Length(4, 40) code: string;
  @IsString() @Length(20, 80) session: string;
}

export class OrderPaidDto extends OrderSessionDto {
  @IsOptional() @IsString() @MaxLength(60) reference?: string;
}

export class OrderUnwantedDto extends OrderSessionDto {
  @IsOptional() @IsIn(SALE_UNWANTED_WHY as unknown as string[]) why?: SaleUnwantedWhy;
}

export class CounterCodeDto {
  @Matches(/^\s*\d{4}\s*$/) otp: string;
}

export class CounterUnwantedDto {
  @IsIn(SALE_UNWANTED_WHY as unknown as string[]) why: SaleUnwantedWhy;
}

export class SellerDecisionDto {
  /** The photo that was looked at: the seller may have sent another one meanwhile, and that one nobody saw. */
  @IsString() @Length(4, 200) photoRef: string;
  @IsBoolean() ok: boolean;
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

/** Their account is the one of a seller we stopped: they may go on with it, or they are stopped too, with why. */
export class SellerAccountDecisionDto {
  @IsBoolean() ok: boolean;
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

export class SellerStopDto {
  /** Yes: no link of theirs takes orders. No: they may go on. */
  @IsBoolean() stop: boolean;
  /** Why, for the seller to read. Asked for a stop. */
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

/** What one of us says of a thing, by its photo and its name. Why is asked for `off` and `down`: the seller reads it. */
export class SaleLookDto {
  @IsIn(SALE_LOOKS as unknown as string[]) say: SaleLookSay;
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

/** One thing of a seller taken down, with why; or put back. */
export class SaleDownDto {
  @IsBoolean() down: boolean;
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

/** Anybody who sees a thing tells us what is wrong with it. An email address only for whoever wants to hear what we decide. */
export class SaleReportDto {
  @IsString() @Length(4, 40) code: string;
  @IsIn(SALE_REPORT_WHY as unknown as string[]) why: SaleReportWhy;
  @IsOptional() @IsString() @MaxLength(500) words?: string;
  @IsOptional() @IsEmail() @MaxLength(200) email?: string;
}

export class SaleReported {
  got: boolean;
}

export class SaleDecisionDto {
  /** Yes: the money arrived, hand it over. No: it did not. */
  @IsBoolean() paid: boolean;
  @IsString() @Length(3, 300) reason: string;
}

/** On the parcel: just enough for the counter's door and the clocks to ask, without asking the order. */
export interface ParcelSale {
  orderId: string;
  total: number;
  currency: string;
  lookFirst: boolean;
  /** The buyer says they paid and nobody confirmed it: the free days on the shelf stand still. */
  waitingSince?: string;
  paidAt?: string;
  unwantedAt?: string;
  /** The seller collects it where it is: the digits are theirs now. */
  backAt?: string;
}
