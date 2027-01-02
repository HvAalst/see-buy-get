import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * 2027-01-01 — A SHOP FINDS ITS OWN PAYMENT (the owner: "build the receipt number in the Shop app"), and since 2027-01-02 a store as well ("build
 * the same for the Store app"). It paid with a wrong reference or none, and the money stands without a name until one of us finds out whose it is
 * (hand-credit.types.ts). Whoever paid holds the one thing that proves it: the number on the receipt. Typed in their own app, it finds the payment
 * by itself. The common practice of who is paid by paybill.
 *
 * CREDITED AT ONCE, with nobody of ours, where nothing speaks against it. One of us looks first where the sum is above what the country sets for
 * one person, where the reference speaks for somebody else, where another one typed the same number, where it was taken back from somebody
 * before, or where the shop is stopped (hand-credit.service.ts: byThePayer).
 *
 * NOT HERE YET: the number is kept, and the payment goes to whoever typed it the moment it arrives.
 *
 * NEVER A WAY TO GUESS: so many numbers a day that are nobody's or somebody else's, and no more are looked up until tomorrow.
 *
 * A PICTURE WITH IT (the owner, 2027-01-02: "Can the agent send a screenshot … we want to contain proof"): of the message or the paper receipt, in
 * their own app and not on the phone of one of us. It is for the eyes of whoever looks: when, how much, and to which number it went. IT CREDITS
 * NOTHING: a picture of a payment is made in a minute, and what counts is whether the money stands with us. The common practice of every cash desk
 * that takes a proof of payment. One of us then looks on the statement, and whoever paid hears it also when the money is not there.
 */
export const OWN_LEAST = 6;
export const OWN_MOST = 40;
/** Numbers a day that were not theirs, before no more are looked up. */
export const OWN_TRIES = 5;
/** So many numbers of one shop or store are kept at a time. */
export const OWN_AT_A_TIME = 5;
/** How long a number is kept and looked for, and the picture with it. */
export const OWN_LOOK_DAYS = 30;
/** One that did not arrive within this is looked for by one of us, on the statement. With a picture, at once. */
export const OWN_ASK_US_HOURS = 24;

/** Who pays in ahead, and may find its own payment. */
export const OWN_KINDS = ['agent', 'vendor'] as const;
export type OwnKind = (typeof OWN_KINDS)[number];
export interface OwnPayer {
  kind: OwnKind;
  id: string;
}
/** One of them in an address. */
export const whoOf = (p: OwnPayer): string => `${p.kind}~${p.id}`;
export function payerOf(who: string): OwnPayer | null {
  const cut = who.indexOf('~');
  const kind = who.slice(0, cut) as OwnKind;
  return cut > 0 && OWN_KINDS.includes(kind) && who.length > cut + 1 ? { kind, id: who.slice(cut + 1) } : null;
}

/**
 * `here` in the wallet · `checking` arrived, the provider is asked about it · `looks` arrived, one of us looks first · `notYet` not arrived ·
 * `notFound` one of us looked on the statement, and it is not there · `other` credited to another account · `back` sent back to whoever paid ·
 * `refused` the provider does not know it.
 */
export const OWN_STATES = ['here', 'checking', 'looks', 'notYet', 'notFound', 'other', 'back', 'refused'] as const;
export type OwnState = (typeof OWN_STATES)[number];

/** What one of us found: it does not stand on our statement, or what they showed went to somebody else's number. */
export const NOT_FOUND_WHY = ['notThere', 'elsewhere'] as const;
export type NotFoundWhy = (typeof NOT_FOUND_WHY)[number];

export class OwnReceiptDto {
  @ApiProperty({ description: 'The number on the receipt of what they paid.' }) @IsString() @MinLength(1) @MaxLength(OWN_MOST) receipt: string;
}

export class OwnPictureDto extends OwnReceiptDto {
  @ApiPropertyOptional({ description: 'A picture they uploaded themselves (POST sbg/media, kind `payment_picture`). Absent: the one that stands there is taken off.' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  photoRef?: string;
}

export class OwnReceipt {
  @ApiProperty() receipt: string;
  @ApiProperty({ description: 'When it was typed.' }) at: string;
  @ApiProperty({ enum: OWN_STATES }) state: OwnState;
  @ApiPropertyOptional({ description: 'What arrived. Absent where it is not theirs, or not here.' }) amount?: number;
  @ApiPropertyOptional() currency?: string;
  @ApiPropertyOptional({ description: 'The top-up fee that came off it: what it put in the wallet is the amount less this. Absent where there was none.' }) fee?: number;
  @ApiPropertyOptional({ description: 'Since when it is in the wallet.' }) since?: string;
  @ApiPropertyOptional({ description: 'This number put it there just now.' }) found?: boolean;
  @ApiPropertyOptional({ enum: NOT_FOUND_WHY, description: 'What one of us found.' }) why?: NotFoundWhy;
  @ApiPropertyOptional({ description: 'The picture they sent with it.' }) picture?: string;
}

/** A number somebody typed that no payment has, for one of us to look for on the statement. */
export class TypedRow {
  @ApiProperty({ description: 'Who typed it, as their doors name them: agent~id or vendor~id.' }) who: string;
  @ApiProperty({ enum: OWN_KINDS }) kind: OwnKind;
  @ApiProperty() name: string;
  @ApiProperty() receipt: string;
  @ApiProperty() at: string;
  @ApiProperty() currency: string;
  @ApiPropertyOptional({ description: 'What they asked to pay, where that still waits.' }) fundingId?: string;
  @ApiPropertyOptional() askedAmount?: number;
  @ApiPropertyOptional({ description: 'The picture they sent with it.' }) picture?: string;
}

export class NotFoundDto extends OwnReceiptDto {
  @ApiProperty({ enum: NOT_FOUND_WHY }) @IsIn(NOT_FOUND_WHY as unknown as string[]) why: NotFoundWhy;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) by?: string;
}

export class NotFoundDone {
  @ApiProperty() told: boolean;
}
