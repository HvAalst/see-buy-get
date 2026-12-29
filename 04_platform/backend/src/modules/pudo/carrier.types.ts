import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { ReadinessItem } from '../../foundation/entity/company-readiness.service';
import type { PartnerPayeeKind } from './partner-ledger.service';

/**
 * 2026-12-26 — A LOCAL CARRIER SELLS THE TRIP, WHERE WE ONLY MATCH (the owner: "the partner app should handle this while the permission
 * runs via staff console"). In a country with no company of ours, one named local company sells the whole trip in its own name, takes the
 * whole price, and pays every shop, hub and driver that handled the parcel once a week. Two members of our staff give it the
 * permission; its own people do the rest in the Partner app. SeeBuyGet holds none of the money: it counts, and says who owes whom.
 *
 * It is the forwarder's practice: one contract with the sender, one payer for every subcontractor, settled on a periodic statement.
 */

/* ------------------------------------------------------------------ the permission -- */

/** none: never asked · asked: the company asked · given: two of our staff gave it · ended: taken back. */
export const PERMIT_STATES = ['none', 'asked', 'given', 'ended'] as const;
export type PermitState = (typeof PERMIT_STATES)[number];

/**
 * Why a permitted carrier takes no new parcel now. What it already carries goes on, and is paid. `hold`: put on hold by a member of our
 * staff, for now (partner-hold.service.ts). `denied`: it said it paid, and the one who was to get it said twice that it never came — or
 * three of them said so within a month (CarrierSettleService).
 */
export const PERMIT_PAUSES = ['hold', 'denied', 'unpaid', 'paper', 'country', 'prices'] as const;
export type PermitPause = (typeof PERMIT_PAUSES)[number];

/** What was agreed with the carrier, put forward by one member of staff and confirmed by another. */
export interface PermitTerms {
  /** Our fee, a percentage of what its senders pay. */
  feePct: number;
  /** Which company of ours invoices that fee, once a month. Absent where there is none yet: the fee is counted, and waits. */
  feeEntityId?: string;
  /** It also does the work on parcels companies of ours send into the country: they owe it for that, week by week. One per country. */
  arrivals: boolean;
}

export interface CarrierPermit {
  entityId: string;
  country: string;
  state: PermitState;
  asked?: { at: string; by: string };
  /** The company's own word, by one of its people in the Partner app: it sells in its own name, answers for the parcels, and pays. */
  agreed?: { at: string; by: string };
  pending?: { at: string; by: string; byKey: string; terms: PermitTerms };
  given?: { at: string; by: string; confirmedBy: string; terms: PermitTerms };
  ended?: { at: string; by: string; reason: string };
  history: Array<{ at: string; by: string; what: 'asked' | 'put_forward' | 'given' | 'changed' | 'not_given' | 'ended'; note?: string }>;
}

export class PermitTermsView {
  @ApiProperty() feePct: number;
  @ApiPropertyOptional() feeEntityId?: string;
  @ApiPropertyOptional() feeEntityName?: string;
  @ApiProperty() arrivals: boolean;
}

export class PermitStepView {
  @ApiProperty() at: string;
  /** Staff read the name; the company reads "SeeBuyGet staff" where it was ours. */
  @ApiProperty() by: string;
  @ApiProperty() what: string;
  @ApiPropertyOptional() note?: string;
}

/** Its own way to be paid, as its own people and our staff read it: also while a change waits. */
export class CarrierPayWayView {
  @ApiPropertyOptional() payTo?: string;
  @ApiPropertyOptional() code?: string;
  @ApiPropertyOptional() payee?: string;
  @ApiPropertyOptional() setAt?: string;
  @ApiPropertyOptional() setBy?: string;
  @ApiPropertyOptional() pausedUntil?: string;
}

/** A carrier's permission, as our staff and its own people read it. */
export class CarrierPermitView {
  @ApiProperty() entityId: string;
  @ApiProperty() name: string;
  @ApiProperty() country: string;
  @ApiProperty({ enum: PERMIT_STATES }) state: PermitState;
  @ApiProperty({ description: 'It may take new parcels now.' }) sells: boolean;
  @ApiProperty({ enum: PERMIT_PAUSES, isArray: true }) pauses: PermitPause[];
  /** This country is one where a carrier may sell: only matched, and not turned off there. */
  @ApiProperty() possible: boolean;
  @ApiProperty({ type: [ReadinessItem], description: 'What is still missing before the permission can be given.' }) missing: ReadinessItem[];
  @ApiPropertyOptional() askedAt?: string;
  @ApiPropertyOptional() agreedAt?: string;
  @ApiPropertyOptional() agreedBy?: string;
  @ApiPropertyOptional({ type: PermitTermsView }) terms?: PermitTermsView;
  @ApiPropertyOptional() givenAt?: string;
  @ApiPropertyOptional() endedAt?: string;
  @ApiPropertyOptional() endedReason?: string;
  /** 2026-12-26 — on hold since then, with why in our staff's words: to be lifted by them. */
  @ApiPropertyOptional() heldAt?: string;
  @ApiPropertyOptional() heldReason?: string;
  /** Put forward by one member of staff, waiting for another: staff only. */
  @ApiPropertyOptional({ type: PermitTermsView }) pending?: PermitTermsView;
  @ApiPropertyOptional() pendingAt?: string;
  @ApiPropertyOptional() pendingBy?: string;
  /** Put forward by the reader: somebody else confirms it. */
  @ApiPropertyOptional() pendingMine?: boolean;
  @ApiPropertyOptional({ type: [PermitStepView] }) history?: PermitStepView[];
  /** Where senders pay it directly: staff only, to set beside what a sender says they paid to. */
  @ApiPropertyOptional({ type: CarrierPayWayView }) payWay?: CarrierPayWayView;
}

export class PermitTermsDto {
  @IsNumber() @Min(0) @Max(50) feePct!: number;
  @IsOptional() @IsString() @MaxLength(80) feeEntityId?: string;
  @IsBoolean() arrivals!: boolean;
  /** Only where the sign-in carries no name (a laptop's demo). */
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class PermitDecisionDto {
  @IsBoolean() give!: boolean;
  @IsOptional() @IsString() @MaxLength(400) note?: string;
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class PermitEndDto {
  @IsString() @MinLength(10) @MaxLength(400) reason!: string;
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class PermitAskDto {
  /** We sell the trip in our own name, answer for every parcel, and pay everyone who handles it, every week. */
  @IsBoolean() agreed!: boolean;
}

/* ----------------------------------------------------------------------- its prices -- */

export const CARRIER_SIZES = ['S', 'M', 'L', 'HEAVY'] as const;
export type CarrierSize = (typeof CARRIER_SIZES)[number];
/** Near: to a shop this many kilometres away at most, as the crow flies — a town and its edge. Farther is another town. */
export const CARRIER_NEAR_KM = 25;

export class SizePrices {
  @ApiProperty() @IsNumber() @Min(0) @Max(10_000_000) S!: number;
  @ApiProperty() @IsNumber() @Min(0) @Max(10_000_000) M!: number;
  @ApiProperty() @IsNumber() @Min(0) @Max(10_000_000) L!: number;
  @ApiProperty() @IsNumber() @Min(0) @Max(10_000_000) HEAVY!: number;
}

/** What each step pays whoever does it. A hub is paid the fee it set itself, and a driver the road at the price they took it for. */
export class StepPays {
  @ApiProperty() @IsNumber() @Min(0) @Max(10_000_000) takeIn!: number;
  @ApiProperty() @IsNumber() @Min(0) @Max(10_000_000) handover!: number;
  @ApiProperty() @IsNumber() @Min(0) @Max(10_000_000) shelving!: number;
  @ApiProperty() @IsNumber() @Min(0) @Max(10_000_000) release!: number;
  @ApiProperty() @IsNumber() @Min(0) @Max(10_000_000) bagLoad!: number;
}

export interface CarrierPrices {
  entityId: string;
  /** To a shop up to CARRIER_NEAR_KM away as the crow flies, and farther. */
  near: Record<CarrierSize, number>;
  far: Record<CarrierSize, number>;
  /** The list before this one: what a parcel taken in with no signal before it changed was sold at. */
  was?: { near: Record<CarrierSize, number>; far: Record<CarrierSize, number> };
  /** The most of its cash one shop may hold before it hands it over. Absent: no limit. */
  cashLimit?: number;
  setAt: string;
  setBy: string;
}

/**
 * 2026-12-26 — WHERE A SENDER PAYS THE CARRIER ITSELF (the owner: "this requires a country by country solution"): the number of its own till
 * or account, in its own words, and its own payment code, drawn again on the shop's screen for the sender to scan. The money goes straight
 * to the carrier: we never pay, hold or see it, so this works in any country with nobody's contract but the carrier's own.
 *
 * Whoever changes this changes who is paid. So a change waits a day before a shop shows it, as a shop's changed payout number does
 * (payout-number.types.ts), and the whole company is told at once; cash at the shop goes on meanwhile. Going back to what was there
 * before the change waits for nothing.
 */
export const PAY_WAY_PAUSE_MS = 24 * 60 * 60 * 1000;

export interface CarrierPayWay {
  entityId: string;
  payTo?: string;
  code?: string;
  /** The name the payer's app shows, where the code carries one. */
  payee?: string;
  setAt: string;
  setBy: string;
  /** Changed, and not shown at a counter before this moment. */
  pausedUntil?: string;
  /** What the shops showed last before a change: put back, it waits for nothing. */
  before?: string;
}

/** Each only where it changes: the number, the code; empty takes it off. */
export class CarrierPayWayDto {
  @IsOptional() @IsString() @MaxLength(120) payTo?: string;
  @IsOptional() @IsString() @MaxLength(500) code?: string;
}

export class CarrierPricesView {
  @ApiProperty() currency: string;
  @ApiPropertyOptional({ type: SizePrices }) near?: SizePrices;
  @ApiPropertyOptional({ type: SizePrices }) far?: SizePrices;
  /** How far "near" reaches, in kilometres. */
  @ApiProperty() nearKm: number;
  @ApiProperty({ type: StepPays }) pays: StepPays;
  /** The step pays are its own, not the figures every company starts from. */
  @ApiProperty() paysSet: boolean;
  @ApiProperty({ type: CarrierPayWayView }) payWay: CarrierPayWayView;
  @ApiPropertyOptional() cashLimit?: number;
  @ApiPropertyOptional() setAt?: string;
  @ApiPropertyOptional() setBy?: string;
}

export class CarrierPricesDto {
  @ValidateNested() @Type(() => SizePrices) near!: SizePrices;
  @ValidateNested() @Type(() => SizePrices) far!: SizePrices;
  @ValidateNested() @Type(() => StepPays) pays!: StepPays;
  @IsOptional() @IsNumber() @Min(1) @Max(1_000_000_000) cashLimit?: number;
}

/* -------------------------------------------------------------------- at the counter -- */

/** How the sender paid the carrier: in cash to the shop, which holds it for the carrier — or straight to the carrier. */
export const CARRIER_PAID = ['cash', 'direct'] as const;
export type CarrierPaid = (typeof CARRIER_PAID)[number];

/** On a parcel a permitted carrier sold: who, for how much, and how it was paid. */
export interface ParcelCarrier {
  entityId: string;
  name: string;
  price: number;
  currency: string;
  paid: CarrierPaid;
  /** The sender's payment reference, where they paid the carrier directly. */
  reference?: string;
}

/**
 * 2026-12-26 — A TRIP BOOKED WITH A CARRIER IN THE SEND APP, before the parcel is handed in: which carrier, and the price the sender was
 * shown. Nothing is sold, owed or paid until a shop takes the parcel in; the sale (ParcelCarrier) is written there, at this price.
 */
export interface ParcelCarrierBooked {
  entityId: string;
  name: string;
  price: number;
  currency: string;
  near: boolean;
}

/** One carrier's price for a trip, as a sender reads it. */
export class CarrierOffer {
  @ApiProperty() entityId: string;
  @ApiProperty() name: string;
  @ApiProperty() price: number;
  @ApiProperty() currency: string;
  /** It can be paid straight, on its own number, beside cash at the shop. The number itself is shown at the counter. */
  @ApiProperty() straight: boolean;
}

/** What each carrier that sells in this country asks for this parcel between these two shops, the lowest first. */
export class CarrierQuote {
  @ApiProperty() country: string;
  @ApiProperty({ enum: ['S', 'M', 'L', 'HEAVY'] }) size: 'S' | 'M' | 'L' | 'HEAVY';
  /** Priced as a short trip: the shops lie near each other (CARRIER_NEAR_KM). */
  @ApiProperty() near: boolean;
  @ApiProperty({ type: [CarrierOffer] }) carriers: CarrierOffer[];
}

/** A booked trip as the counter reads it before taking the parcel in: what the sender pays now, how they may, and what the shop earns. */
export class CarrierAtIntake {
  @ApiProperty() entityId: string;
  @ApiProperty() name: string;
  @ApiProperty() price: number;
  @ApiProperty() currency: string;
  /** False: it takes no new parcels now, so this one is not taken in. Nothing was paid: the sender books again. */
  @ApiProperty() sells: boolean;
  @ApiProperty() youEarn: number;
  @ApiProperty() youHold: number;
  @ApiPropertyOptional() payTo?: string;
  /** Its own payment code, drawn on the shop's screen, and the name the payer's app shows for it. */
  @ApiPropertyOptional() payCode?: string;
  @ApiPropertyOptional() payee?: string;
  /** Where it is paid changed: cash only until this moment. */
  @ApiPropertyOptional() payPausedUntil?: string;
  @ApiPropertyOptional() cashLimit?: number;
  @ApiPropertyOptional({ enum: ['country', 'limit', 'overdue'] }) cashStop?: 'country' | 'limit' | 'overdue';
}

/** Why this shop may not take cash for this carrier now: `country` (2026-12-27), its country takes none where the carrier can be paid itself. */
export const CASH_STOPS = ['country', 'limit', 'overdue'] as const;
export type CashStop = (typeof CASH_STOPS)[number];

/** A carrier a shop may take a parcel in for. */
export class CarrierChoice {
  @ApiProperty() entityId: string;
  @ApiProperty() name: string;
  @ApiProperty() currency: string;
  @ApiProperty({ type: SizePrices }) near: SizePrices;
  @ApiProperty({ type: SizePrices }) far: SizePrices;
  @ApiProperty() nearKm: number;
  /** What the shop earns for taking it in. */
  @ApiProperty() youEarn: number;
  @ApiPropertyOptional() payTo?: string;
  @ApiPropertyOptional() payCode?: string;
  @ApiPropertyOptional() payee?: string;
  @ApiPropertyOptional() payPausedUntil?: string;
  /** What this shop holds of the carrier's cash now, less what the carrier owes it. */
  @ApiProperty() youHold: number;
  @ApiPropertyOptional() cashLimit?: number;
  @ApiPropertyOptional({ enum: CASH_STOPS }) cashStop?: CashStop;
}

/* ------------------------------------------------------------------------ the weeks -- */

export const SETTLE_WAYS = ['phone', 'bank', 'cash'] as const;
export type SettleWay = (typeof SETTLE_WAYS)[number];

/**
 * said: the payer says it is paid · received: the payee says so too · silent: nobody said otherwise in time · not_received: the payee says
 * no · proven: the payee said no, and a member of our staff saw the proof of the payment.
 */
export const SETTLE_STATES = ['said', 'received', 'silent', 'not_received', 'proven'] as const;
export type SettleState = (typeof SETTLE_STATES)[number];

export interface CarrierSettlement {
  settlementId: string;
  carrierEntityId: string;
  carrierName: string;
  payeeId: string;
  payeeKind: PartnerPayeeKind;
  currency: string;
  /** Above zero, always; `from` says which way it goes. */
  amount: number;
  from: 'carrier' | 'hand';
  /** What it is made of: the steps, less the cash held. Each line is settled once, by this and no other. */
  lineIds: string[];
  steps: number;
  earned: number;
  cash: number;
  firstDay: string;
  lastDay: string;
  way: SettleWay;
  reference?: string;
  saidAt: string;
  saidBy: string;
  state: SettleState;
  answeredAt?: string;
  answeredBy?: string;
  note?: string;
  /** Said paid again after "not received": how often. */
  again?: number;
  /** 2026-12-26 — who of our staff saw its proof, for the record: never sent to either side. */
  provenBy?: string;
}

export class SettlementRow {
  @ApiProperty() settlementId: string;
  @ApiProperty() carrierEntityId: string;
  @ApiProperty() carrierName: string;
  @ApiProperty() payeeId: string;
  @ApiProperty({ enum: ['shop', 'hub', 'driver', 'fleet'] }) payeeKind: PartnerPayeeKind;
  @ApiProperty() name: string;
  @ApiProperty() currency: string;
  @ApiProperty() amount: number;
  @ApiProperty({ enum: ['carrier', 'hand'], description: 'Who pays: the carrier its hand, or a shop the cash it held.' }) from: 'carrier' | 'hand';
  @ApiProperty() steps: number;
  @ApiProperty() earned: number;
  @ApiProperty() cash: number;
  @ApiProperty() firstDay: string;
  @ApiProperty() lastDay: string;
  @ApiProperty({ enum: SETTLE_WAYS }) way: SettleWay;
  @ApiPropertyOptional() reference?: string;
  @ApiProperty() saidAt: string;
  @ApiProperty({ enum: SETTLE_STATES }) state: SettleState;
  @ApiPropertyOptional() answeredAt?: string;
  @ApiPropertyOptional() note?: string;
  @ApiPropertyOptional({ description: 'How often it was said to be paid again, after "it never came".' }) again?: number;
  @ApiPropertyOptional({ description: 'It never came, says who was to get it: with no new word from the carrier by this day, the carrier takes no new parcel.' }) stopsOn?: string;
}

export class SettleSum {
  /** Above zero: the carrier owes the hand. Below: the hand holds more of the carrier's cash than it earned. */
  @ApiProperty() amount: number;
  @ApiProperty() steps: number;
  @ApiProperty() earned: number;
  @ApiProperty() cash: number;
  @ApiPropertyOptional() firstDay?: string;
  @ApiPropertyOptional() lastDay?: string;
}

/** What stands between a carrier and one hand. */
export class HandAccount {
  @ApiProperty() carrierEntityId: string;
  @ApiProperty() carrierName: string;
  @ApiProperty() payeeId: string;
  @ApiProperty({ enum: ['shop', 'hub', 'driver', 'fleet'] }) payeeKind: PartnerPayeeKind;
  @ApiProperty() name: string;
  @ApiProperty() currency: string;
  /** The weeks that are over and not settled. */
  @ApiProperty({ type: SettleSum }) due: SettleSum;
  /** This week so far. */
  @ApiProperty({ type: SettleSum }) running: SettleSum;
  /** The last day the closed weeks are paid by — absent while `waitsForNumber`. */
  @ApiPropertyOptional() payBy?: string;
  @ApiProperty() overdue: boolean;
  /** The day the carrier stops selling if it has not paid by then. */
  @ApiPropertyOptional() stopsOn?: string;
  /** The number or account the hand asked to be paid on: to the carrier that owes it, and to nobody else. */
  @ApiPropertyOptional() payOn?: string;
  /** 2026-12-29 (E14) — it never said where its money goes: the days to pay it have not started, so `payBy` is absent and nothing is late. */
  @ApiPropertyOptional() waitsForNumber?: boolean;
  /** 2026-12-29 — it set none yet: when we last asked it to, in its own bell. */
  @ApiPropertyOptional() numberAskedAt?: string;
  /** Said paid, not answered yet — or answered "not received". */
  @ApiPropertyOptional({ type: SettlementRow }) open?: SettlementRow;
}

export class CarrierAccounts {
  @ApiProperty() currency: string;
  @ApiProperty() payDays: number;
  /** What the carrier still has to pay for closed weeks, and to how many. */
  @ApiProperty() toPay: number;
  @ApiProperty() toPayHands: number;
  /** Its cash still with shops. */
  @ApiProperty() cashOut: number;
  /** Of what it has to pay: how much is past its day, and to how many — money and a count, as a carrier's row says them. */
  @ApiProperty() overdue: number;
  @ApiProperty() overdueHands: number;
  @ApiProperty({ type: [HandAccount] }) hands: HandAccount[];
  @ApiProperty({ type: [SettlementRow], description: 'Newest first.' }) history: SettlementRow[];
}

export class MyCarrierAccounts {
  @ApiProperty({ type: [HandAccount] }) items: HandAccount[];
  @ApiProperty({ type: [SettlementRow] }) history: SettlementRow[];
  /** 2026-12-29 — something is owed, and it has not said where it wants its money. */
  @ApiPropertyOptional() needsNumber?: boolean;
}

export class SayPaidDto {
  @IsIn(SETTLE_WAYS as unknown as string[]) way!: SettleWay;
  @IsOptional() @IsString() @MaxLength(80) reference?: string;
  /** What the screen showed: refused if it has moved since, so nobody pays yesterday's figure. */
  @IsNumber() expected!: number;
  /** This week's too, rather than only the weeks that are over. */
  @IsOptional() @IsBoolean() all?: boolean;
}

/** Said paid once more, after "not received". */
export class SayAgainDto {
  @IsIn(SETTLE_WAYS as unknown as string[]) way!: SettleWay;
  @IsOptional() @IsString() @MaxLength(80) reference?: string;
}

export class AnswerPaidDto {
  @IsBoolean() received!: boolean;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

/** Our staff saw the proof of a payment that its hand says never came: what they saw, read by both sides. */
export class ProvenDto {
  @IsString() @MinLength(10) @MaxLength(300) reason!: string;
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

/* ---------------------------------------------------------------------- our own fee -- */

/** A parcel a carrier sold, for our monthly fee: what it was sold for, and our share of it. */
export interface CarrierSale {
  parcelId: string;
  entityId: string;
  at: string;
  price: number;
  currency: string;
  feePct: number;
  fee: number;
  /** Taken in while its country was tested: counted apart, never money. */
  test?: boolean;
  /** Called off before it left the shop: no fee. */
  undoneAt?: string;
}

export class CarrierFeeInvoiceRow {
  @ApiProperty() invoiceId: string;
  @ApiProperty() number: string;
  @ApiProperty() test: boolean;
  @ApiProperty() month: string;
  @ApiProperty() issuedAt: string;
  @ApiProperty() payBy: string;
  @ApiProperty() currency: string;
  @ApiProperty() amount: number;
  @ApiProperty() parcels: number;
  @ApiProperty() sellerName: string;
  @ApiPropertyOptional() paidAt?: string;
  @ApiPropertyOptional() paidReference?: string;
}

export class CarrierFeeView {
  @ApiProperty() currency: string;
  @ApiProperty() feePct: number;
  /** This month so far, and the months that ended and wait for an invoice. */
  @ApiProperty() counting: number;
  @ApiProperty() parcels: number;
  @ApiProperty() waiting: number;
  /** Why ended months wait: no company of ours invoices it, or its address is not on record. */
  @ApiPropertyOptional({ enum: ['no_company', 'company_record'] }) waitsFor?: 'no_company' | 'company_record';
  @ApiProperty() unpaid: number;
  @ApiProperty({ type: [CarrierFeeInvoiceRow] }) invoices: CarrierFeeInvoiceRow[];
}

export class FeePaidDto {
  @IsString() @MinLength(3) @MaxLength(80) reference!: string;
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

/** One line of the console's list of carriers. */
export class CarrierRow {
  @ApiProperty() entityId: string;
  @ApiProperty() name: string;
  @ApiProperty() country: string;
  @ApiProperty({ enum: PERMIT_STATES }) state: PermitState;
  @ApiProperty() sells: boolean;
  @ApiProperty({ enum: PERMIT_PAUSES, isArray: true }) pauses: PermitPause[];
  /** Waiting for a member of staff: asked by the company, or put forward and to be confirmed. */
  @ApiPropertyOptional({ enum: ['look', 'confirm'] }) waits?: 'look' | 'confirm';
  /** Put forward by the reader: it waits for somebody else. */
  @ApiPropertyOptional() mine?: boolean;
  /** 2026-12-26 — on hold since then: a carrier, or the partner that stands in for us in a country (PartnerHoldService). */
  @ApiPropertyOptional() heldAt?: string;
  @ApiProperty() overdue: number;
  @ApiProperty() overdueHands: number;
  @ApiProperty() notReceived: number;
  @ApiProperty() currency: string;
}

export class CarrierRows {
  @ApiProperty({ type: [CarrierRow] }) items: CarrierRow[];
}
