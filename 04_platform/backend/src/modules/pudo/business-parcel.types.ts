import { OwnBusinessRate } from './business-rate.types';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { NOTICE_LANGS } from './notice-words/say';

/** 2026-11-27 — the languages a receiver's emails can be written in. */
const RECEIVER_LANGS = [...NOTICE_LANGS];
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsEmail, IsIn, IsNumber, IsOptional, IsString, MaxLength, Min, ValidateNested } from 'class-validator';
import { HUMAN_OFF_PLAN_REASONS, type HumanOffPlanReason } from './route-plan.types';
import { CARGO_NATURES, type CargoNature } from './cargo.types';
import type { ParcelStatus } from './pudo.types';

/** Every state a parcel can be in, for the contract (the type in pudo.types is the source). */
export const PARCEL_STATUSES: readonly ParcelStatus[] = ['Created', 'At_PUDO', 'On_Bus', 'At_MDP', 'Ready_For_Pickup', 'Unclaimed', 'Delivered', 'Disputed', 'Voided', 'Returned', 'Lost'];

/**
 * A BUSINESS'S PARCELS (the user, 2026-10-29). Billed to the business, from "A prepaid balance" it tops up like a store's;
 * sent from the Business app and from its own system; and its own place may be where a parcel is collected or delivered
 * (later steps). A parcel goes shop to shop, as every parcel does: what is new is who pays for it.
 */

class ParcelSizeDto {
  // A millimetre floor, as at a store's mint: an envelope is a parcel.
  @IsNumber() @Min(0.1) l!: number;
  @IsNumber() @Min(0.1) w!: number;
  @IsNumber() @Min(0.1) h!: number;
}

/** Delivered to one of its own places: which, and the most it pays a driver for the last leg from the shop nearest it. */
class ToOwnPlaceDto {
  @IsString() @MaxLength(80) siteId!: string;
  @IsNumber() @Min(0.01) maxSpend!: number;
}

class ParcelLineDto {
  @IsString() @MaxLength(120) name!: string;
  @IsNumber() @Min(1) qty!: number;
}

/** Send one parcel: from a shop, to a shop, for somebody who collects it there. */
export class BusinessParcelDto {
  /** The shop it is handed in at. Absent: collected from the business's own place (`fromOwnPlace`). */
  @IsOptional() @IsString() @MaxLength(120) originPudoDid?: string;
  /** Collected by a driver from the place the business set for it (2026-10-29), not handed in at a shop. */
  @IsOptional() @IsBoolean() fromOwnPlace?: boolean;
  /** The shop the receiver collects it from. Absent: delivered to its own place (`toOwnPlace`). */
  @IsOptional() @IsString() @MaxLength(120) destPudoDid?: string;
  /** Delivered to one of its own places (2026-10-29): via the shop nearest it, then a driver's load to its door. */
  @IsOptional() @ValidateNested() @Type(() => ToOwnPlaceDto) toOwnPlace?: ToOwnPlaceDto;
  /** The person who collects it. Never sent a text by us; the code is the business's to pass on. */
  @IsString() @MaxLength(30) receiverMobile!: string;
  /** 2026-11-15 — the receiver's email and name: the collection code is emailed to them where the business chose it (plan R3). */
  @IsOptional() @IsEmail() @MaxLength(120) receiverEmail?: string;
  /** 2026-11-27 — the language the receiver reads: their emails are written in it (en, sw, nl, am, bg). */
  @ApiPropertyOptional({ enum: RECEIVER_LANGS, description: 'The language the receiver reads (en, sw, nl, am, bg, fr, ar): the emails to them are written in it. Left out: English, unless they have an account of their own.' }) @IsOptional() @IsIn(RECEIVER_LANGS) receiverLanguage?: string;
  @IsOptional() @IsString() @MaxLength(80) receiverName?: string;
  @IsOptional() @IsBoolean() emailCode?: boolean;
  /** Measured, so it is priced on what it is rather than on a size band. */
  @ValidateNested() @Type(() => ParcelSizeDto) dimensionsCm!: ParcelSizeDto;
  @IsNumber() @Min(0.01) weightKg!: number;
  /** A photograph of what is inside, uploaded first: what a damage report is read against. */
  @IsString() @MaxLength(80) contentPhotoRef!: string;
  @IsOptional() @IsBoolean() fragile?: boolean;
  @IsOptional() @IsIn(CARGO_NATURES) @ApiPropertyOptional({ enum: CARGO_NATURES }) natureCode?: CargoNature;
  /** The business's own reference — an order or an invoice number. */
  @IsOptional() @IsString() @MaxLength(60) reference?: string;
  /** What the goods are worth, for the cover. */
  @IsOptional() @IsNumber() @Min(0) declaredValue?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => ParcelLineDto) items?: ParcelLineDto[];
  /** `flexible` holds the most it can cost and gives back the rest on delivery; `locked` pays the cheapest route now. */
  @IsOptional() @IsIn(['flexible', 'locked']) @ApiPropertyOptional({ enum: ['flexible', 'locked'] }) routeMode?: 'flexible' | 'locked';
  /** The price shown when it was quoted. Moved since: refused with the new price, never billed silently. */
  @IsOptional() @IsNumber() @Min(0) expectedTotal?: number;
  /** 2026-11-23 — to another EU country on its road route, which has no customs and so no list of contents (BG-2, step 3b): true
   *  says it holds no alcohol, tobacco, medicines or weapons. Required there, and refused without; not asked anywhere else. */
  @IsOptional() @IsBoolean() noGoodsWithOwnRules?: boolean;
}

/** What a parcel would cost: from a shop's id, or `own` — its own place — to a shop, at its measurements. */
export class ParcelPriceQueryDto {
  @IsString() @MaxLength(120) origin!: string;
  /** A shop's id — or absent, with `toPlace`. */
  @IsOptional() @IsString() @MaxLength(120) dest?: string;
  /** One of its own places, delivered to by a driver from the shop nearest it. */
  @IsOptional() @IsString() @MaxLength(80) toPlace?: string;
  @Type(() => Number) @IsNumber() @Min(0.1) l!: number;
  @Type(() => Number) @IsNumber() @Min(0.1) w!: number;
  @Type(() => Number) @IsNumber() @Min(0.1) h!: number;
  @Type(() => Number) @IsNumber() @Min(0.01) kg!: number;
  @IsOptional() @IsIn(['true', 'false']) fragile?: string;
}

export class BusinessTopUpDto {
  @IsNumber() @Min(0.01) amount!: number;
  /** The phone the payment prompt goes to. Without one, a paybill and a reference are shown. */
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
}

export class BusinessCallOffDto {
  @IsOptional() @IsString() @MaxLength(200) reason?: string;
  /** At a hub, for one collected from its own place: `door` brings it back there, as a driver's load. */
  @IsOptional() @IsIn(['door']) backTo?: 'door';
  /** Back to its door: the most it pays a driver for it. */
  @IsOptional() @IsNumber() @Min(0.01) maxSpend?: number;
}

/** One of its own places as where drivers collect its parcels. */
export class BusinessCollectFromDto {
  @IsString() @MaxLength(80) siteId!: string;
  /** How many bags it works on there at once. */
  @IsOptional() @IsNumber() @Min(1) bays?: number;
  /** 2026-11-06 — how many closed bags it can keep there in a corner, waiting for drivers. */
  @IsOptional() @IsNumber() @Min(0) closedRoom?: number;
}

/** 2026-11-06 — its room for bags at its own place, said again: the place itself stays as it is. */
export class BusinessCollectRoomDto {
  @IsNumber() @Min(1) bays!: number;
  @IsNumber() @Min(0) closedRoom!: number;
}

export class BusinessOpenBagDto {
  @IsString() @MaxLength(120) destZone!: string;
}

export class BusinessFillBagDto {
  @IsString() @MaxLength(60) parcelId!: string;
}

/** 2026-11-06 — its waiting parcels sent through another hub than their plans', the reason said (as a shop can). */
export class BusinessAnotherWayDto {
  @ApiProperty({ type: [String] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @IsString({ each: true }) @MaxLength(60, { each: true }) parcelIds!: string[];
  @ApiProperty() @IsString() @MaxLength(80) toHubId!: string;
  @ApiProperty({ enum: HUMAN_OFF_PLAN_REASONS }) @IsIn([...HUMAN_OFF_PLAN_REASONS]) offPlanReason!: HumanOffPlanReason;
  @ApiPropertyOptional({ maxLength: 100 }) @IsOptional() @IsString() @MaxLength(100) offPlanNote?: string;
}

/** A hub its parcels could be sent through instead, and how far from its place. */
export class DockWayView {
  @ApiProperty() id!: string;
  @ApiProperty() label!: string;
  @ApiProperty() km!: number;
}

class BagCloseDto {
  /** Its coded seal's number, when it has one. */
  @IsOptional() @IsString() @MaxLength(40) seal?: string;
  /** A photograph of the bag closed, its seal in view. */
  @IsString() @MaxLength(80) photoRef!: string;
}

export class BusinessSealBagDto {
  @ValidateNested() @Type(() => BagCloseDto) closure!: BagCloseDto;
  /** Close it with paid parcels for its destination still waiting here, on purpose. */
  @IsOptional() @IsBoolean() acknowledgeShortShip?: boolean;
  @IsOptional() @IsString() @MaxLength(200) shortShipReason?: string;
}

/** Where drivers collect its parcels: one of its own places. */
export class ParcelCollection {
  @ApiPropertyOptional() siteId?: string;
  @ApiProperty() label!: string;
  /** The delivery area it is in, from the shop nearest to it: what routes a bag from there. */
  @ApiProperty() zone!: string;
  @ApiProperty() bays!: number;
  /** 2026-11-06 — the closed bags it keeps in a corner, waiting for drivers (0: none said). */
  @ApiProperty() closedRoom!: number;
  @ApiProperty() since!: string;
}

/** Delivered to its own place: the shop it goes via, and the most we suggest for the last leg. */
export class ParcelDoorPrice {
  @ApiProperty() via!: string;
  @ApiProperty() viaDid!: string;
  @ApiProperty() suggestedMax!: number;
}

/** 2026-11-08 — priced from the country's price card: its two zones and their band (zone pricing). */
export class ParcelPriceList {
  @ApiProperty() from!: string;
  @ApiProperty() to!: string;
  @ApiProperty() band!: string;
}

/** What it costs, before anything is sent. */
export class ParcelPriceView {
  /** Held when sent, and what it costs less given back once it is collected. */
  @ApiProperty() flexible!: number;
  /** The cheapest route, paid at once. */
  @ApiProperty() locked!: number;
  @ApiProperty() currency!: string;
  @ApiProperty() crossesBorder!: boolean;
  /** Delivered to its own place: the shop it goes via, and the most we suggest allowing a driver for the last leg. */
  @ApiPropertyOptional({ type: () => ParcelDoorPrice }) door?: ParcelDoorPrice;
  /** Priced from the country's price card: one price whoever carries it, nothing given back. */
  @ApiPropertyOptional({ type: () => ParcelPriceList }) priceList?: ParcelPriceList;
}

/** A parcel's last leg to its own place, as the business reads it. */
export class ParcelDoorView {
  @ApiProperty() label!: string;
  /** The shop it goes via, where a driver collects it. */
  @ApiProperty() via!: string;
  @ApiProperty() maxSpend!: number;
  @ApiProperty() currency!: string;
  /** `waiting` for it at the shop · `short` the balance does not cover the most · `posted` a load waits for a driver · `handed` on the road to it · `delivered` · `collected` at the shop instead. */
  @ApiProperty({ enum: ['waiting', 'short', 'posted', 'handed', 'delivered', 'collected'] }) state!: string;
  @ApiPropertyOptional() loadCode?: string;
  @ApiPropertyOptional() loadStatus?: string;
  @ApiPropertyOptional() driverName?: string;
  @ApiPropertyOptional() receivedBy?: string;
}

export class DoorRaiseDto {
  @IsNumber() @Min(0.01) maxSpend!: number;
}

/** A bag on its own place. */
export class DockBagView {
  @ApiProperty() code!: string;
  @ApiPropertyOptional() destination?: string;
  @ApiProperty({ type: [String] }) parcelIds!: string[];
  @ApiProperty() fillPct!: number;
  /** `filling` open, `available` closed and waiting for a driver, `claimed` a driver is coming. */
  @ApiProperty() status!: string;
  /**
   * The check code a driver types with its number when the camera cannot read the QR code. 2026-12-04 — its QR code is no
   * longer in this list: the screen asks for the code that changes every 30 seconds (GET business/me/parcels/dock/bags/
   * {code}/sticker), and the printed tag's stays on the tag.
   */
  @ApiProperty() check!: string;
  /** 2026-12-04 — typing its number is closed after five wrong check codes, until its QR code is scanned or it gets a new tag. */
  @ApiPropertyOptional() typingClosed?: boolean;
}

/** Parcels waiting at its place for one next stop, and the bag open for it. */
export class DockGroupView {
  /** 2026-11-06 — the stop they go to next, as a bag for it is opened: a hub's id, or the shop a direct route runs to. */
  @ApiProperty() key!: string;
  /** Its name: the hub's, or the shop's. */
  @ApiProperty() label!: string;
  @ApiProperty({ type: () => [BusinessParcelRow] }) parcels!: BusinessParcelRow[];
  @ApiPropertyOptional() openBagCode?: string;
}

/** The day's bagging at its own place. */
export class DockView {
  @ApiProperty({ type: ParcelCollection }) collection!: ParcelCollection;
  @ApiProperty({ type: [DockGroupView] }) groups!: DockGroupView[];
  @ApiProperty({ type: [DockBagView] }) bags!: DockBagView[];
  @ApiProperty() capacity!: number;
  @ApiProperty() used!: number;
  /** 2026-11-06 — the bags it may open now: the places less the open bags and the closed ones with no corner left. */
  @ApiProperty() free!: number;
  /** Closed bags waiting there for drivers, and the corner it keeps them in. */
  @ApiProperty() closedWaiting!: number;
  @ApiProperty() corner!: number;
  /** 2026-11-06 — the hubs its parcels could be sent through instead: working, nearest first. */
  @ApiProperty({ type: [DockWayView] }) ways!: DockWayView[];
}

/** The company of ours that holds the balance, and in what money. */
export class ParcelAccountCompany {
  @ApiProperty() name!: string;
  @ApiProperty() currency!: string;
}

/** A payment asked for and not yet confirmed by the rail. */
export class ParcelTopUpOpen {
  @ApiProperty() reference!: string;
  @ApiProperty() amount!: number;
  @ApiProperty() currency!: string;
  @ApiProperty() openedAt!: string;
  /** The phone was sent a prompt to approve. */
  @ApiPropertyOptional() pushed?: boolean;
  /** How to pay where no prompt was sent: a paybill and the reference to give. */
  @ApiPropertyOptional() instructions?: string;
  /** 2026-12-22 — the page to pay on, where the rail gives one (Mollie's iDEAL checkout): it was dropped, and nothing opened it. */
  @ApiPropertyOptional() link?: string;
}

/** What a top-up costs: free above an amount, a fee below it. Absent: no fee. */
export class ParcelTopUpTerms {
  @ApiPropertyOptional() freeAbove?: number;
  @ApiPropertyOptional() amount?: number;
}

/** The parcel account, or why there is none yet. */
export class BusinessParcelAccountView {
  /** It has been opened. */
  @ApiProperty() open!: boolean;
  /** Not open: whether it can be, here. False where no company of ours holds money in its country. */
  @ApiProperty() canOpen!: boolean;
  @ApiPropertyOptional() whyNot?: string;
  @ApiPropertyOptional({ type: Number, nullable: true }) balance?: number | null;
  @ApiPropertyOptional({ type: ParcelAccountCompany }) company?: ParcelAccountCompany;
  @ApiPropertyOptional({ type: ParcelTopUpOpen }) waiting?: ParcelTopUpOpen;
  @ApiPropertyOptional({ type: ParcelTopUpTerms }) terms?: ParcelTopUpTerms;
  /** Counted over every parcel it sent, never a filtered page. */
  @ApiProperty() sent!: number;
  @ApiProperty() unpaid!: number;
  @ApiProperty() moving!: number;
  /** Where drivers collect its parcels, where it set one of its places for it. */
  @ApiPropertyOptional({ type: () => ParcelCollection }) collection?: ParcelCollection;
  /** 2026-11-12 — its own rate, where the country's staff gave it one (the owner's D3): a contract card, or a discount. */
  @ApiPropertyOptional({ type: () => OwnBusinessRate }) rate?: OwnBusinessRate;
  /** 2026-11-15 — the collection code is emailed to receivers who are given an email and a name (plan R3). */
  @ApiPropertyOptional() emailCode?: boolean;
  /** 2026-12-23 — its address comes before money is paid in: the invoice carries it (StoreInvoiceService.addressNeeded). */
  @ApiPropertyOptional() addressNeeded?: boolean;
}

/** 2026-11-15 — email the collection code to receivers, or stop (plan R3). */
export class BusinessEmailCodeDto {
  @IsBoolean() on!: boolean;
}

/** A shop at one end of a parcel. */
export class ParcelEnd {
  @ApiProperty() did!: string;
  @ApiProperty() name!: string;
  @ApiProperty() zone!: string;
}

/** One parcel the business sent, as its list reads it. */
export class BusinessParcelRow {
  @ApiProperty() parcelId!: string;
  @ApiProperty({ enum: PARCEL_STATUSES }) status!: ParcelStatus;
  /** Paid from the balance; until then it has no label and no shop takes it in. */
  @ApiProperty() paid!: boolean;
  @ApiPropertyOptional() reference?: string;
  @ApiProperty() receiver!: string;
  @ApiPropertyOptional({ type: ParcelEnd }) from?: ParcelEnd;
  /** Collected by a driver from its own place, not handed in at a shop. */
  @ApiPropertyOptional() fromOwnPlace?: boolean;
  /** Delivered to its own place: the last leg from the shop. */
  @ApiPropertyOptional({ type: () => ParcelDoorView }) toOwnPlace?: ParcelDoorView;
  @ApiProperty({ type: ParcelEnd }) to!: ParcelEnd;
  @ApiProperty() size!: string;
  @ApiPropertyOptional() cost?: number;
  @ApiProperty() currency!: string;
  /** What the receiver says at the shop, for the business to pass on — while there is something to collect. */
  @ApiPropertyOptional() collectionCode?: string;
  @ApiPropertyOptional() trackingKey?: string;
  /** Who in the business sent it. */
  @ApiPropertyOptional() sentBy?: string;
  @ApiProperty() createdAt!: string;
  /** Called off at a hub: the parcel bringing it back. */
  @ApiPropertyOptional() returnParcelId?: string;
  /** 2026-12-17 — a closed box dealt with under its country's rule: what was done (its last step's), tagged on the row. */
  @ApiPropertyOptional({ enum: ['kept', 'charity', 'destroyed', 'sold'] }) dealtWith?: string;
}

export class BusinessParcelList {
  @ApiProperty({ type: [BusinessParcelRow] }) items!: BusinessParcelRow[];
  @ApiProperty() total!: number;
}

/** One step of its journey. */
export class ParcelStep {
  @ApiProperty() at!: string;
  @ApiProperty() status!: string;
  @ApiPropertyOptional() note?: string;
  /** 2026-12-16 — a closed box dealt with under its country's rule: what was done, so the step never reads as called off. */
  @ApiPropertyOptional({ enum: ['kept', 'charity', 'destroyed', 'sold'] }) dealtWith?: string;
}

/** One parcel, opened: the row, and what it was charged and where it has been. */
export class BusinessParcelDetail extends BusinessParcelRow {
  @ApiPropertyOptional() weightKg?: number;
  @ApiPropertyOptional() fragile?: boolean;
  @ApiPropertyOptional() routeMode?: string;
  /** The platform fee inside the cost — one line, never what it is made of. */
  @ApiPropertyOptional() platformFee?: number;
  @ApiPropertyOptional() tax?: number;
  @ApiPropertyOptional() taxLabel?: string;
  @ApiPropertyOptional() declaredValue?: number;
  @ApiPropertyOptional() coverLimit?: number;
  @ApiProperty({ type: [ParcelStep] }) steps!: ParcelStep[];
}

/** Sent: the parcel, whether the balance paid for it, and what that left. */
export class BusinessParcelSent {
  @ApiProperty({ type: BusinessParcelDetail }) parcel!: BusinessParcelDetail;
  @ApiProperty() paid!: boolean;
  @ApiPropertyOptional({ type: Number, nullable: true }) balance?: number | null;
}

/** A test key's send: every check run and the price worked out — nothing made, nothing paid. */
export class BusinessParcelTrial {
  @ApiProperty() test!: boolean;
  @ApiProperty() price!: number;
  @ApiProperty() currency!: string;
  @ApiProperty({ enum: ['flexible', 'locked'] }) routeMode!: string;
  @ApiProperty() size!: string;
  /** Whether the balance would pay for it today. */
  @ApiProperty() covered!: boolean;
  @ApiPropertyOptional({ type: Number, nullable: true }) balance?: number | null;
}

/** Its label, to print: the picture, and what the QR on it says. */
export class BusinessParcelLabel {
  @ApiProperty() parcelId!: string;
  @ApiProperty() svg!: string;
  @ApiProperty() qrPayload!: string;
}

/** One line of the parcel account's book. */
export class ParcelBookLine {
  @ApiProperty() id!: string;
  @ApiProperty() type!: string;
  @ApiProperty({ enum: ['+', '-'] }) sign!: '+' | '-';
  @ApiProperty() amount!: number;
  @ApiProperty() currency!: string;
  @ApiPropertyOptional() parcelId?: string;
  @ApiPropertyOptional() note?: string;
  @ApiProperty() at!: string;
}

export class ParcelBook {
  @ApiProperty({ type: [ParcelBookLine] }) items!: ParcelBookLine[];
  @ApiProperty() total!: number;
  @ApiPropertyOptional({ type: Number, nullable: true }) balance?: number | null;
}

/** What calling a parcel off would do now, or did. */
export class BusinessCallOffView {
  @ApiProperty() parcelId!: string;
  /** `refund` withdrawn with its money back · `bring_back` back to the shop it was handed in at, at a price · `none` it cannot be. */
  @ApiProperty({ enum: ['refund', 'bring_back', 'pick', 'to_door', 'no'] }) outcome!: string;
  @ApiPropertyOptional() amount?: number;
  @ApiPropertyOptional() currency?: string;
  @ApiPropertyOptional() backTo?: string;
  @ApiPropertyOptional() why?: string;
  @ApiPropertyOptional() done?: boolean;
  /** pick: its own place, which it can come back to. to_door: the most we suggest allowing a driver. */
  @ApiPropertyOptional() door?: string;
  @ApiPropertyOptional() suggestedMax?: number;
  /** to_door: the load bringing it back, by its code. */
  @ApiPropertyOptional() loadCode?: string;
}

/** Who in a business sent one of its parcels — kept apart from the parcel, which travels (lesson: a record that travels). */
export interface ParcelSender {
  parcelId: string;
  entityId: string;
  personDid: string;
  name: string;
  at: string;
}
