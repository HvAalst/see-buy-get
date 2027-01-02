import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

/*
 * 2027-01-02 — A NEW CODE TO COLLECT A PARCEL, STEP BY STEP (the owner: steps with a check in them wherever it applies).
 *
 * The code is the only thing between a parcel on a shelf and somebody it is not for. Staff gave a new one with one press, and for a parcel between
 * two people it was put on their screen to be read out on the phone: also where its receiver or its sender has the app and reads it there, and
 * without a question about who was calling. Somebody who knows the number on a label could ask us for the code of somebody else's parcel.
 *
 * THE CODE GOES TO WHOM IT BELONGS, WHOEVER CALLS:
 *
 *  - SOMEBODY READS IT BY THEMSELVES (CODE_READERS): staff send a new one there, and never see it.
 *  - NOBODY DOES, or they cannot open it: one of us calls the number ON THE PARCEL, never the number that called. What is asked stands beside what
 *    we hold, and only the one of us who heard the right answer is shown the code, once, to read it out.
 *
 * And the calls need not come: after too many wrong codes its receiver is told, and takes a new one in the app (ParcelService.renewOwnCode) or on
 * the page of their order (SaleService.newCode).
 */

/**
 * Who reads the code of this parcel by themselves: its receiver or its sender in the app · its buyer, in the email it was sent in or on the page of
 * what they ordered in a chat · the store that sold it, which passes it on · whoever sold it in a chat and collects it again.
 */
export const CODE_READERS = ['receiver', 'sender', 'email', 'order', 'store', 'seller'] as const;
export type CodeReader = (typeof CODE_READERS)[number];

/** Whom we can call about it: whoever it is for, or whoever sent it. */
export const CODE_SIDES = ['receiver', 'sender'] as const;
export type CodeSide = (typeof CODE_SIDES)[number];

/** What came of the call. `another`: somebody else has this number, or knows of no parcel. `theirs`: it is theirs, and they were asked the question. */
export const CODE_CALLS = ['noAnswer', 'notInUse', 'another', 'theirs'] as const;
export type CodeCallSaid = (typeof CODE_CALLS)[number];

/** Why there is no new code to give: it does not lie ready, or its buyer did not take it and it goes back. */
export const CODE_NOT_NOW = ['notReady', 'notTaken'] as const;
export type CodeNotNow = (typeof CODE_NOT_NOW)[number];

/** From opening the number to the code: the one call, and the same one of us. */
export const CODE_CALL_MINUTES = 30;

/** What we hold, to hold their answer against: where it was handed in and when, who sent it, and what was ordered. */
export class CodeHeld {
  /** The shop it was handed in at, and where that is. */
  @ApiPropertyOptional() fromShop?: string;
  @ApiPropertyOptional() fromPlace?: string;
  @ApiPropertyOptional() handedInAt?: string;
  /** Who sent it, as they call themselves in the app. */
  @ApiPropertyOptional() senderName?: string;
  /** Ordered in a chat: what, and of whom. */
  @ApiPropertyOptional() ordered?: string;
  @ApiPropertyOptional() seller?: string;
}

/** The call, as it was written down. Kept for the half hour it counts, and not on the parcel. */
export class CodeCalled {
  @ApiProperty({ enum: CODE_SIDES }) side: CodeSide;
  @ApiProperty({ enum: CODE_CALLS }) said: CodeCallSaid;
  /** Whether what they answered is what we hold. */
  @ApiPropertyOptional() right?: boolean;
  at: string;
  by: string;
}

/** A parcel's code, as staff are shown it: never the code itself. */
export class ReleaseCodeDesk {
  parcelId: string;
  /** The shop it waits at. */
  @ApiPropertyOptional() atShop?: string;
  @ApiPropertyOptional({ enum: CODE_NOT_NOW }) notNow?: CodeNotNow;
  /** Closed by too many wrong codes, and since when. */
  @ApiPropertyOptional() closedAt?: string;
  @ApiProperty({ enum: CODE_READERS, isArray: true }) readers: CodeReader[];
  /** Nobody is given the code before then: the account of whoever collects it was moved to another number. */
  @ApiPropertyOptional() heldUntil?: string;
  /** Whom it can be read out to on the phone. None for a store's parcel: the store passes its code on. */
  @ApiProperty({ enum: CODE_SIDES, isArray: true }) call: CodeSide[];
  @ApiProperty({ type: CodeHeld }) held: CodeHeld;
  /** What came of your own call, while it counts. */
  @ApiPropertyOptional({ type: CodeCalled }) called?: CodeCalled;
  /** You heard the right answer: the code may be read out to them. */
  mayRead: boolean;
}

export class CodeReach {
  held: boolean;
  @ApiPropertyOptional() phone?: string;
}

/** A new code was given: whom it went to, and, on the phone alone, the code itself, this once. */
export class ReleaseCodeGiven {
  @ApiProperty({ enum: CODE_READERS, isArray: true }) sentTo: CodeReader[];
  @ApiPropertyOptional() code?: string;
}

export class CodeCalledDto {
  @IsIn(CODE_SIDES) side!: CodeSide;
  @IsIn(CODE_CALLS) said!: CodeCallSaid;
  @IsOptional() @IsBoolean() right?: boolean;
  /** On a laptop, where nobody has an account of their own. */
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class NewCodeDto {
  /** It is read out on the phone, to whoever was called. Left out: it goes to whoever reads it by themselves. */
  @IsOptional() @IsBoolean() onThePhone?: boolean;
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}
