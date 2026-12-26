import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUrl, Max, MaxLength, Min, MinLength } from 'class-validator';
import { PRESENCE_LEVELS, type PresenceLevel } from '../../foundation/presence/presence.types';

/**
 * 2026-12-26 — HOW MONEY IS PAID IN EACH COUNTRY (the owner: "this requires a country by country solution … If it's not planned carefully we
 * will lose oversight and margin on PSP's"). One card per country: the ways a parcel can be paid for there, what each costs whoever is
 * paid on a parcel of the usual price, whether a lawyer looked, and which way was chosen.
 *
 * THREE STEPS, one after another (step):
 *   1 — the carrier's own number or code at the counter: its own account, its own contract, nothing of ours in it;
 *   2 — the same account, and the provider tells us when the money came;
 *   3 — a company of ours sells the parcel and collects: the only step whose cost is ours.
 *
 * What was researched is written with the code (country-payment.facts.ts, made from 05_engineering/payments); staff correct a figure here
 * when a tariff changes. A CHOICE IS A DECISION, NOT A SWITCH: it says what is built or tried next, and nothing connects by it.
 */
export const PAY_STEPS = [1, 2, 3] as const;
export type PayStep = (typeof PAY_STEPS)[number];

/** Where a figure was read: the operator, bank, provider or law itself; the press; or nobody publishes it. */
export const FEE_SOURCES = ['official', 'press', 'not_found'] as const;
export type FeeSource = (typeof FEE_SOURCES)[number];

export const LICENCE_STATES = ['not_asked', 'asked', 'clear', 'needed'] as const;
export type LicenceState = (typeof LICENCE_STATES)[number];

/** A way that costs more than this share of the usual parcel is not chosen without saying why. */
export const FEE_CEILING_PCT = 3;
/** Figures read longer ago than this are said to be old: tariffs move about once a year. */
export const FIGURES_OLD_DAYS = 180;

/** One way to pay, as researched or as staff corrected it. A figure left out is one nobody publishes. */
export interface PayWayFact {
  id: string;
  name: string;
  step: PayStep;
  /** What whoever is paid gives up: a share of the amount, and a fixed part, in the country's money. */
  pct?: number;
  fixed?: number;
  /** Nothing up to this amount; never less, never more than these. */
  freeUpTo?: number;
  least?: number;
  most?: number;
  /** A fee per month beside it: said, never spread over a payment, because nobody knows how many there will be. */
  monthly?: number;
  /** What the one who pays is charged on a parcel of the usual price, where they are. */
  payer?: number;
  /** One connection that covers other countries too. */
  several?: boolean;
  from: FeeSource;
  link?: string;
  /** What else to know before it is chosen, in a sentence or two of English. */
  note?: string;
}

export interface CountryPaymentFacts {
  country: string;
  /** What a small parcel costs there, for the sum, until enough were sold to know. */
  example: number;
  /** None: nobody looked into it, and it is here because its lawyer answers first. */
  readOn?: string;
  ways: PayWayFact[];
  /** Nothing is chosen here before a lawyer answered (sanctions). */
  lawyerFirst?: boolean;
}

export class PayWayChosen {
  @ApiProperty() by: string;
  @ApiProperty() at: string;
  @ApiPropertyOptional() reason?: string;
}

export class CountryPayWay {
  @ApiProperty() id: string;
  @ApiProperty() name: string;
  @ApiProperty({ enum: PAY_STEPS }) step: PayStep;
  @ApiPropertyOptional() pct?: number;
  @ApiPropertyOptional() fixed?: number;
  @ApiPropertyOptional() freeUpTo?: number;
  @ApiPropertyOptional() least?: number;
  @ApiPropertyOptional() most?: number;
  @ApiPropertyOptional() monthly?: number;
  @ApiPropertyOptional() payer?: number;
  @ApiProperty() several: boolean;
  @ApiProperty({ enum: FEE_SOURCES }) from: FeeSource;
  @ApiPropertyOptional() link?: string;
  @ApiPropertyOptional() note?: string;
  /** What it costs whoever is paid on the usual parcel, and as a share of it. Absent: nobody publishes the fee. */
  @ApiPropertyOptional() cost?: number;
  @ApiPropertyOptional() costPct?: number;
  @ApiProperty({ description: 'Costs more than the ceiling: chosen only with a reason.' }) over: boolean;
  @ApiProperty({ description: 'It works in the apps today.' }) built: boolean;
  @ApiPropertyOptional({ type: PayWayChosen }) chosen?: PayWayChosen;
  /** A figure staff corrected, or a way they added. */
  @ApiPropertyOptional() editedBy?: string;
  @ApiPropertyOptional() editedAt?: string;
  @ApiProperty() added: boolean;
}

export class CountryPaymentChange {
  @ApiProperty() at: string;
  @ApiProperty() by: string;
  @ApiProperty({ enum: ['way', 'removed', 'chosen', 'unchosen', 'ceiling', 'licence'] }) what: 'way' | 'removed' | 'chosen' | 'unchosen' | 'ceiling' | 'licence';
  @ApiPropertyOptional() name?: string;
  @ApiPropertyOptional() note?: string;
}

export class CountryPaymentCard {
  @ApiProperty() country: string;
  @ApiProperty() currency: string;
  @ApiProperty({ enum: PRESENCE_LEVELS }) level: PresenceLevel;
  /** Who a sender pays there: a carrier or a partner, into its own account — or a company of ours. */
  @ApiProperty({ enum: ['carrier', 'partner', 'us', 'nobody'] }) paid: 'carrier' | 'partner' | 'us' | 'nobody';
  /** The usual parcel's price: of those sold in the last 90 days, or an example until there are enough. */
  @ApiProperty() parcel: number;
  @ApiProperty() parcelsCounted: number;
  @ApiProperty() ceilingPct: number;
  /** Carriers there that gave their own number or code. */
  @ApiProperty() carriersWithOwn: number;
  @ApiProperty({ type: [CountryPayWay] }) ways: CountryPayWay[];
  @ApiProperty({ enum: LICENCE_STATES }) licence: LicenceState;
  @ApiPropertyOptional() licenceNote?: string;
  @ApiProperty() lawyerFirst: boolean;
  /** The day its figures were last read or corrected; absent: nobody researched it yet. */
  @ApiPropertyOptional() readOn?: string;
  @ApiProperty() old: boolean;
  @ApiProperty({ type: [CountryPaymentChange] }) changes: CountryPaymentChange[];
}

export class CountryPaymentCards {
  @ApiProperty({ type: [CountryPaymentCard] }) countries: CountryPaymentCard[];
}

const MONEY_MAX = 1_000_000_000;

export class PayWayDto {
  @IsString() @MinLength(2) @MaxLength(80) name!: string;
  @IsInt() @IsIn(PAY_STEPS) step!: PayStep;
  @IsOptional() @IsNumber() @Min(0) @Max(100) pct?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(MONEY_MAX) fixed?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(MONEY_MAX) freeUpTo?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(MONEY_MAX) least?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(MONEY_MAX) most?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(MONEY_MAX) monthly?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(MONEY_MAX) payer?: number;
  @IsOptional() @IsBoolean() several?: boolean;
  /** Where the figures were read. */
  @IsOptional() @IsUrl({ protocols: ['https', 'http'], require_protocol: true }) @MaxLength(300) link?: string;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class PayWayChooseDto {
  @IsBoolean() on!: boolean;
  @IsOptional() @IsString() @MaxLength(400) reason?: string;
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class CountryPaymentDto {
  @IsOptional() @IsNumber() @Min(0) @Max(50) ceilingPct?: number;
  @IsOptional() @IsIn(LICENCE_STATES) licence?: LicenceState;
  @IsOptional() @IsString() @MaxLength(400) licenceNote?: string;
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

