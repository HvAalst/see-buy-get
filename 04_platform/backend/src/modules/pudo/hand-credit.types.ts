import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNumber, IsOptional, IsPositive, IsString, MaxLength, MinLength } from 'class-validator';
import type { FundingPayerKind, UnmatchedWhy } from '../../foundation/funding/funding.types';
import { TypedRow } from './own-receipt.types';

/**
 * 2027-01-01 — A PAYMENT THAT CAME WITHOUT A NAME (the owner: "recommend the next console steps to guard" … "Build them"). One press on a shop's
 * name credited it, whatever the sum and whoever stood under the finger. Now one of us says whose it is step by step, with a check in it:
 *
 *  1. WHAT CAME IN: how much, when, from where, what they wrote as a reference. Never the number on its receipt: that is the proof.
 *  2. WHOSE IT IS: those who asked to pay a sum like it, the nearest first, or anybody found by name, or nobody of ours.
 *  3. HOW WE KNOW: whoever paid reads the number on their receipt, and the server says whether it is the same. Or their own reference with a
 *     slip of the thumb in it, and the very sum they asked to pay. Anything else is a word of somebody, and a second person reads it too.
 *  4. THE DECISION. Above what a country sets, two of us, however well it is known.
 *
 * It can be taken back: the money then waits for a name again. And where it is nobody's of ours it goes back to whoever paid, by two of us.
 *
 * THE SAME TWO PEOPLE for the other ways money is credited on our word, above that sum: a payment typed from a statement, and one M-Pesa did
 * not confirm. Else this door is guarded and the one beside it is not.
 */
export const HAND_KINDS = ['unnamed', 'statement', 'held'] as const;
export type HandKind = (typeof HAND_KINDS)[number];

/**
 * How we know whose it is. `receipt` and `near` the server sees for itself; `word` is what one of us heard or saw. `own`: they typed the number
 * on its receipt in their own app (own-receipt.service.ts).
 */
export const HAND_PROOFS = ['receipt', 'near', 'word', 'own'] as const;
export type HandProof = (typeof HAND_PROOFS)[number];

/** Why two of us: what we know is a word, the sum is above what the country sets, or it goes back to whoever paid. */
export const TWO_BECAUSE = ['word', 'sum', 'back'] as const;
export type TwoBecause = (typeof TWO_BECAUSE)[number];

/** A reference with no more signs wrong than this, beside the very sum that was asked, is a slip of the thumb. */
export const NEAR_SIGNS = 2;
/** So many of those who asked to pay are shown by themselves. */
export const LIKELY_MOST = 5;
export const FOUND_MOST = 20;
export const HAND_WHY_LEAST = 15;
export const HAND_WHY_MOST = 500;
/** What one of us wrote down about it is kept this many months. That it was credited, to whom and by whom, stays. */
export const HAND_KEEP_MONTHS = 13;

export class HandPayee {
  @ApiProperty({ enum: ['agent', 'vendor', 'person', 'counter'] }) kind: FundingPayerKind;
  @ApiProperty() id: string;
  @ApiProperty() name: string;
  @ApiPropertyOptional({ description: 'The name it was known by, within 90 days of a rename: found by it, and shown beside the one it has.' }) formerly?: string;
  @ApiPropertyOptional() country?: string;
  /** Where a shop is, as its own people say it: two shops may have one name. */
  @ApiPropertyOptional() line?: string;
  @ApiPropertyOptional({ description: 'What they asked to pay, where the payment goes to that request.' }) fundingId?: string;
  @ApiPropertyOptional() askedAmount?: number;
  @ApiPropertyOptional() askedAt?: string;
  @ApiPropertyOptional() askedReference?: string;
  @ApiPropertyOptional({ description: 'Their request is no longer open.' }) askedOver?: boolean;
  @ApiPropertyOptional({ description: 'In how many signs the reference they wrote differs from theirs, where it is a few.' }) signsApart?: number;
  @ApiPropertyOptional({ description: 'The very sum they asked to pay.' }) sameSum?: boolean;
  @ApiPropertyOptional() stopped?: boolean;
  @ApiPropertyOptional({ description: 'They typed the number of this payment in their own app, and when.' }) typedAt?: string;
  @ApiPropertyOptional({ description: 'The picture of the payment they sent with that number.' }) picture?: string;
  @ApiPropertyOptional({ description: 'We hold a number to call them on.' }) callHeld?: boolean;
  @ApiPropertyOptional({ description: 'Above this, two of us credit it in their country.' }) twoAbove?: number;
}

/** One that waits for a second person, or was decided. */
export class HandRow {
  @ApiProperty() id: string;
  @ApiProperty({ enum: HAND_KINDS }) kind: HandKind;
  @ApiProperty() amount: number;
  @ApiProperty() currency: string;
  @ApiProperty({ enum: ['waits', 'credited', 'returned', 'takenBack'] }) state: 'waits' | 'credited' | 'returned' | 'takenBack';
  @ApiPropertyOptional({ type: HandPayee, description: 'Absent where it goes back to whoever paid.' }) to?: HandPayee;
  @ApiProperty({ enum: HAND_PROOFS }) proof: HandProof;
  @ApiProperty({ enum: TWO_BECAUSE, isArray: true }) because: TwoBecause[];
  @ApiPropertyOptional() why?: string;
  @ApiPropertyOptional({ description: 'The number on the receipt: of the statement, or of what went back.' }) receipt?: string;
  @ApiProperty() by: string;
  @ApiProperty() at: string;
  @ApiProperty() yours: boolean;
  @ApiPropertyOptional() second?: string;
  @ApiPropertyOptional() decidedAt?: string;
  @ApiPropertyOptional() backBy?: string;
  @ApiPropertyOptional() backAt?: string;
  @ApiPropertyOptional() backWhy?: string;
  @ApiPropertyOptional({ description: 'The picture whoever it was credited to had sent, kept as long as what one of us wrote.' }) picture?: string;
}

/** A payment that waits for a name. */
export class UnnamedRow {
  @ApiProperty() id: string;
  @ApiProperty() amount: number;
  @ApiProperty() currency: string;
  @ApiProperty() at: string;
  @ApiPropertyOptional({ description: 'What the provider says of who paid: a name, a number with its middle left out.' }) from?: string;
  @ApiPropertyOptional() reference?: string;
  @ApiProperty({ enum: ['nothing', 'noReference', 'unknownReference', 'otherMoney', 'paidAlready'] }) because: UnmatchedWhy;
  @ApiPropertyOptional({ description: 'It waits for a second person.' }) waits?: boolean;
  @ApiPropertyOptional({ type: [String], description: 'Who typed its number in their own app.' }) typedBy?: string[];
}

export class HandList {
  @ApiProperty({ type: [UnnamedRow] }) items: UnnamedRow[];
  @ApiProperty({ type: [HandRow] }) waits: HandRow[];
  @ApiProperty({ type: [HandRow] }) past: HandRow[];
  @ApiProperty({ type: [TypedRow], description: 'Numbers somebody typed a day ago or more, or sent a picture with, that no payment has.' }) typed: TypedRow[];
}

export class HandSheet extends UnnamedRow {
  @ApiProperty({ enum: HAND_KINDS }) kind: HandKind;
  @ApiPropertyOptional({ description: 'Who carried it: a mobile money provider, or a statement one of us read.' }) through?: string;
  @ApiPropertyOptional({ description: 'The first signs of the number on its receipt, to find it on a statement by.' }) receiptStarts?: string;
  @ApiProperty({ type: [HandPayee] }) likely: HandPayee[];
  @ApiPropertyOptional({ type: HandRow }) ask?: HandRow;
  @ApiPropertyOptional({ description: 'It was said to be somebody’s before, and taken back.' }) before?: string;
  @ApiPropertyOptional({ type: HandRow, description: 'It is decided.' }) decided?: HandRow;
  @ApiPropertyOptional({ type: [HandPayee], description: 'Credited to one, and its number was typed by another.' }) alsoTyped?: HandPayee[];
  @ApiProperty({ type: [String], description: 'Who else of us may be the second person.' }) seconds: string[];
}

export class HandFound {
  @ApiProperty({ type: [HandPayee] }) items: HandPayee[];
}

export class HandReceiptDto {
  @ApiProperty() @IsString() @MinLength(4) @MaxLength(80) receipt: string;
}
export class HandReceiptView {
  @ApiProperty() same: boolean;
}

export class HandReach {
  @ApiProperty() held: boolean;
  @ApiPropertyOptional() phone?: string;
}

class ByDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) by?: string;
}

export class HandCreditDto extends ByDto {
  @ApiProperty({ enum: ['agent', 'vendor', 'person', 'counter'] }) @IsIn(['agent', 'vendor', 'person', 'counter']) kind: FundingPayerKind;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(160) payee: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) fundingId?: string;
  @ApiProperty({ enum: HAND_PROOFS }) @IsIn(HAND_PROOFS as unknown as string[]) proof: HandProof;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) receipt?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(HAND_WHY_MOST) why?: string;
}

export class HandReturnDto extends ByDto {
  @ApiProperty({ description: 'The number on the receipt of what went back.' }) @IsString() @MinLength(4) @MaxLength(80) receipt: string;
  @ApiProperty() @IsString() @MaxLength(HAND_WHY_MOST) why: string;
}

/** A payment one of us reads on a statement, against what somebody asked to pay. */
export class HandStatementDto extends ByDto {
  @ApiProperty() @IsString() @MinLength(4) @MaxLength(80) receipt: string;
  @ApiProperty() @IsNumber() @IsPositive() amount: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(HAND_WHY_MOST) why?: string;
}

export class HandHeldDto extends ByDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(HAND_WHY_MOST) why?: string;
}

/** The second person: on what they read, and not on what changed since. */
export class HandSecondDto extends ByDto {
  @ApiProperty() @IsString() @MaxLength(40) at: string;
}

export class HandNotDto extends ByDto {
  @ApiProperty() @IsString() @MaxLength(40) at: string;
  @ApiProperty() @IsString() @MaxLength(HAND_WHY_MOST) reason: string;
}

export class HandBackDto extends ByDto {
  @ApiProperty() @IsString() @MaxLength(HAND_WHY_MOST) reason: string;
}

export class HandDone {
  @ApiProperty({ enum: ['credited', 'waits', 'returned', 'again'] }) state: 'credited' | 'waits' | 'returned' | 'again';
  @ApiPropertyOptional({ type: HandRow }) row?: HandRow;
}
