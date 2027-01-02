import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsNumber, IsOptional, IsPositive, IsString, MaxLength, MinLength } from 'class-validator';
import { PAYOUT_WAYS, type PayoutWay } from '../../foundation/payouts/payout-ways';

/**
 * 2027-01-02 — WHAT BECAME OF A PAYMENT, SAID BY ONE OF US (the owner: "Build the last 2 you recommend"). M-Pesa says it by itself; where it does
 * not, or where we pay at the bank, one press on "The rail paid it", "The rail refused it" or "It came back" closed it. Nothing asked where that
 * was read, and nobody's name stood by it. Yet a payment said not to have gone is raised again the next morning, and paid twice where it had gone.
 * Now it goes step by step, with a check in it:
 *
 *  1. WHICH PAYMENT: to whom by name, how much, for which day, to which number; and what became of it.
 *  2. WHAT THE STATEMENT SAYS: paid or back, its number and its amount are typed from there, and the amount has to be the same. Not gone: whether
 *     any money left our account.
 *  3. THE DECISION. Where the money can go out again (it did not go, it came back) always two of us; paid, above what the country sets.
 *
 * The second person looks at the statement as well: they type how its number ends, and the server says whether it is the same.
 */
export const PAYOUT_BECAME = ['paid', 'failed', 'back'] as const;
export type PayoutBecame = (typeof PAYOUT_BECAME)[number];

/** Why it did not arrive, or came back. `nothing`: there is no line of it on the statement at all. Codes, so that no words about anybody are kept. */
export const PAYOUT_WHYS = ['number', 'closed', 'refused', 'nothing', 'recalled'] as const;
export type PayoutWhy = (typeof PAYOUT_WHYS)[number];
export const WHYS_OF: Readonly<Record<PayoutBecame, readonly PayoutWhy[]>> = { paid: [], failed: ['number', 'closed', 'refused', 'nothing'], back: ['number', 'closed', 'refused', 'recalled'] };

/** Why two of us: the money can go out a second time, or the sum is above what the country sets. */
export const PAYOUT_TWO = ['again', 'sum'] as const;
export type PayoutTwo = (typeof PAYOUT_TWO)[number];

/** Why the second person says no; `mine`: whoever asked takes it back themselves. */
export const PAYOUT_NOTS = ['notThere', 'otherSum', 'otherPayee', 'there', 'mine'] as const;
export type PayoutNot = (typeof PAYOUT_NOTS)[number];

/** `partner`: a company that stands in for us somewhere, paid by another company of ours. `gone`: an account that is no longer here, still owed. */
export const PAYEE_KINDS = ['shop', 'hub', 'driver', 'fleet', 'person', 'partner', 'gone'] as const;
export type PayeeKind = (typeof PAYEE_KINDS)[number];

/** The least signs of a payment's own number, and how many of its last ones the second person types. */
export const PAYOUT_REF_LEAST = 6;
export const PAYOUT_ENDS = 4;

/** What one of us said of it: waiting for a second person, done, or not agreed with. */
export class PayoutAnswerRow {
  @ApiProperty({ enum: PAYOUT_BECAME }) became: PayoutBecame;
  @ApiProperty({ enum: ['waits', 'done', 'not'] }) state: 'waits' | 'done' | 'not';
  @ApiProperty({ enum: PAYOUT_TWO, isArray: true }) because: PayoutTwo[];
  @ApiPropertyOptional({ enum: PAYOUT_WHYS }) why?: PayoutWhy;
  @ApiPropertyOptional({ description: 'Its number on the statement. Never while it waits: the second person reads it there themselves.' }) ref?: string;
  @ApiProperty() by: string;
  @ApiProperty() at: string;
  @ApiProperty({ description: 'The reader said it.' }) yours: boolean;
  @ApiPropertyOptional({ description: 'The second person.' }) second?: string;
  @ApiPropertyOptional() decidedAt?: string;
  @ApiPropertyOptional({ enum: PAYOUT_NOTS }) not?: PayoutNot;
}

export class PayoutSheet {
  @ApiProperty() payoutId: string;
  @ApiProperty({ description: 'The company of ours that pays.' }) company: string;
  @ApiProperty({ enum: PAYEE_KINDS }) kind: PayeeKind;
  @ApiPropertyOptional({ description: 'Whoever is paid, as they are known here.' }) payee?: string;
  @ApiProperty() amount: number;
  @ApiProperty() currency: string;
  @ApiProperty({ enum: ['requested', 'submitted', 'settled', 'failed', 'reversed', 'cancelled'] }) status: 'requested' | 'submitted' | 'settled' | 'failed' | 'reversed' | 'cancelled';
  @ApiPropertyOptional({ enum: PAYOUT_WAYS }) way?: PayoutWay;
  @ApiPropertyOptional({ description: 'The number it was sent to, masked as the payment keeps it.' }) to?: string;
  @ApiProperty() day: string;
  @ApiPropertyOptional() raisedBy?: string;
  @ApiPropertyOptional() approvedBy?: string;
  @ApiPropertyOptional() sentAt?: string;
  @ApiPropertyOptional() paidAt?: string;
  @ApiPropertyOptional({ description: 'Its number, once it was paid.' }) ref?: string;
  @ApiPropertyOptional({ description: 'What M-Pesa left unsaid.' }) note?: string;
  @ApiPropertyOptional({ description: 'A shop took this out of its balance: where it does not arrive, it is in the balance again.' }) takeOut?: boolean;
  @ApiPropertyOptional({ description: 'M-Pesa may still answer: before this nobody says that it did not go.' }) waitsUntil?: string;
  @ApiProperty({ description: 'Above this, two of us say that it was paid.' }) twoAbove: number;
  @ApiPropertyOptional({ type: PayoutAnswerRow, description: 'What was said of it and waits for a second person.' }) ask?: PayoutAnswerRow;
  @ApiPropertyOptional({ type: PayoutAnswerRow, description: 'What was said of it last, once that is over.' }) last?: PayoutAnswerRow;
  @ApiProperty({ type: [String], description: 'Who can be the second person.' }) seconds: string[];
}

export class PayoutSaid {
  @ApiProperty({ enum: ['done', 'waits', 'again'] }) state: 'done' | 'waits' | 'again';
  @ApiProperty({ type: PayoutSheet }) sheet: PayoutSheet;
}

/** One that waits for a second person, wherever its company is: for whoever works with its money. */
export class PayoutWaitRow {
  @ApiProperty() payoutId: string;
  @ApiPropertyOptional() payee?: string;
  @ApiProperty({ enum: PAYEE_KINDS }) kind: PayeeKind;
  @ApiProperty() amount: number;
  @ApiProperty() currency: string;
  @ApiProperty({ enum: PAYOUT_BECAME }) became: PayoutBecame;
  @ApiProperty() by: string;
  @ApiProperty() at: string;
  @ApiProperty() yours: boolean;
}
export class PayoutWaits {
  @ApiProperty({ type: [PayoutWaitRow] }) waits: PayoutWaitRow[];
}

/** Beside a payment in the list: who it is for, and what waits. */
export class PayoutBeside {
  @ApiPropertyOptional() payeeName?: string;
  @ApiPropertyOptional({ enum: PAYOUT_BECAME, description: 'Said by one of us, and waiting for a second.' }) waitsFor?: PayoutBecame;
}

export class PayoutAnswerDto {
  @IsIn(PAYOUT_BECAME) became!: PayoutBecame;
  /** Paid or back: its number, as it stands on the statement. */
  @IsOptional() @IsString() @MinLength(PAYOUT_REF_LEAST) @MaxLength(60) ref?: string;
  /** Paid or back: its amount, as it stands there. */
  @IsOptional() @IsNumber() @IsPositive() amount?: number;
  /** Not gone or back: why. */
  @IsOptional() @IsIn(PAYOUT_WHYS) why?: PayoutWhy;
  /** Not gone: they looked, and no money left our account. */
  @IsOptional() @IsBoolean() nothingLeft?: boolean;
  /** Who says it, typed: on a laptop's shared staff key only. */
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class PayoutSecondDto {
  /** When the first said it: what they read is what they agree with. */
  @IsString() @MaxLength(40) at!: string;
  /** Paid or back: how its number ends on the statement they look at themselves. */
  @IsOptional() @IsString() @MaxLength(12) ends?: string;
  /** Not gone: they looked too, and no money left our account. */
  @IsOptional() @IsBoolean() nothingLeft?: boolean;
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class PayoutNotDto {
  @IsString() @MaxLength(40) at!: string;
  @IsIn(PAYOUT_NOTS) why!: PayoutNot;
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}
