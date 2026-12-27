import { ArrayMaxSize, IsArray, IsBoolean, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { COUNTER_PAYMENT_ID } from '../../foundation/payment-hub/hub.types';

/**
 * 2026-12-15 — A RETURN A BUYER ASKS FOR (exceptional-cases E7, decided "as per recommendation": built to the owner's design of
 * 2026-09-06, next-work-returns). The buyer of a store's parcel, once they collected it and within the store's days for it, asks to
 * send it back, with why and photos if they like. The store is told and accepts or declines, with a reason the buyer reads. Accepted,
 * the way back is priced from the parcel's own stamped facts and that price held, and the buyer is given one code, good once, to
 * hand it in at the shop they chose. There the return is made from the held price and billed: to the store, or to the buyer at the
 * counter, as the store's policy says. It goes back as any parcel does. Refunding the goods is the store's business, never ours.
 */

export const BUYER_RETURN_STATES = ['asked', 'accepted', 'declined', 'handed_in', 'lapsed'] as const;
export type BuyerReturnState = (typeof BUYER_RETURN_STATES)[number];

/** Who pays for the way back: the store, from its balance, or the buyer, at the counter. */
export type ReturnPayer = 'vendor' | 'buyer';

/** One return, as it is kept. */
export interface BuyerReturn {
  returnId: string;
  /** The parcel the buyer collected. */
  parcelId: string;
  vendorId: string;
  /** The parcel's country (the shop it was collected at): whose staff read it. */
  country: string;
  buyerPersonDid: string;
  buyerPhoneHash: string;
  /** Why, in the buyer's words; and the photos they took (their own, kept with the parcel). */
  reason: string;
  photoRefs: string[];
  /** The shop the buyer hands it in at: the one they collected it at, or one they named. */
  fromAgentDid: string;
  /** Fixed when asked, from the store's policy then: a change of policy does not change a return already asked for. */
  paidBy: ReturnPayer;
  askedAt: string;
  /** The last moment it could have been asked: collection + the store's days. Kept, so the record says why it was in time. */
  windowEndsAt: string;
  state: BuyerReturnState;
  decidedAt?: string;
  /** Who of the store answered (its sign-in's name, or its system for an answer by key). */
  decidedBy?: string;
  declineReason?: string;
  /** Accepted: where it goes back to, the held price and the code that spends it, good until `codeUntil`. */
  toAgentDid?: string;
  quoteId?: string;
  price?: { amount: number; currency: string };
  /** Accepted and paid by the store: the cover premium inside the price, said to the store so it is not found later. */
  premium?: number;
  code?: string;
  codeUntil?: string;
  /** Handed in: the parcel taking it back, where and when. */
  returnParcelId?: string;
  handedInAt?: string;
  handedInBy?: string;
}

/** What the buyer reads of their return. */
export class BuyerReturnView {
  returnId!: string;
  parcelId!: string;
  state!: BuyerReturnState;
  storeName!: string;
  reason!: string;
  photoCount!: number;
  paidBy!: ReturnPayer;
  askedAt!: string;
  fromShop!: string;
  decidedAt?: string;
  declineReason?: string;
  toShop?: string;
  /** Paid by the buyer: what the counter will ask. Paid by the store: absent (the buyer pays nothing). */
  price?: { amount: number; currency: string };
  code?: string;
  codeUntil?: string;
  returnParcelId?: string;
  handedInAt?: string;
}

/** Whether a collected parcel may be asked back now, and on what terms — read before the buyer writes anything. */
export class BuyerReturnTerms {
  /** `yes`: it may be asked; `asked`: it was (see `current`); `none`: the store takes no returns here; `closed`: the days ran out; `no`: not a store's collected parcel. */
  can!: 'yes' | 'asked' | 'none' | 'closed' | 'no';
  storeName?: string;
  paidBy?: ReturnPayer;
  windowDays?: number;
  windowEndsAt?: string;
  /** The shop it was collected at: where it is handed in unless the buyer names another. */
  shop?: { did: string; name: string };
  current?: BuyerReturnView;
}

/** What the store reads of a return asked of it. */
export class StoreReturnRow {
  returnId!: string;
  parcelId!: string;
  externalOrderId?: string;
  state!: BuyerReturnState;
  reason!: string;
  photoRefs!: string[];
  paidBy!: ReturnPayer;
  askedAt!: string;
  fromShop!: string;
  /** Where it would come back to by default: the shop the parcel was handed in at. Absent: the store names one. */
  backTo?: { did: string; name: string };
  decidedAt?: string;
  decidedBy?: string;
  declineReason?: string;
  toShop?: string;
  price?: { amount: number; currency: string };
  premium?: number;
  codeUntil?: string;
  returnParcelId?: string;
  handedInAt?: string;
}

/** What the counter reads of a return code before it takes the parcel in. */
export class CounterReturnView {
  returnId!: string;
  storeName!: string;
  toShop!: string;
  size!: string;
  weightKg!: number;
  fragile!: boolean;
  paidBy!: ReturnPayer;
  /** Paid by the buyer: the cash the counter takes, in its money. */
  cashDue?: number;
  currency!: string;
  codeUntil!: string;
}

/** What the counter did: the parcel made, taken in, and the label to stick on. */
export class CounterReturnDone {
  returnId!: string;
  parcelId!: string;
  cashTaken?: number;
  currency!: string;
  label?: unknown;
}

/**
 * What a member of staff reads of a return (support), in the parcel's country. 2026-12-16 — with the buyer's photos still kept, each
 * opened only through support's door to this return's own (GET sbg/buyer-returns/:returnId/photos/:mediaId), every look noted.
 */
export class StaffReturnRow {
  returnId!: string;
  parcelId!: string;
  country!: string;
  storeName!: string;
  state!: BuyerReturnState;
  paidBy!: ReturnPayer;
  askedAt!: string;
  reason!: string;
  photoCount!: number;
  photoRefs!: string[];
  decidedAt?: string;
  declineReason?: string;
  codeUntil?: string;
  returnParcelId?: string;
  handedInAt?: string;
}

export class AskReturnDto {
  @IsString() @MinLength(3) @MaxLength(500) reason!: string;
  @IsOptional() @IsArray() @ArrayMaxSize(3) @IsString({ each: true }) photoRefs?: string[];
  /** The shop it will be handed in at, where not the one it was collected at. */
  @IsOptional() @IsString() @MaxLength(200) fromShopDid?: string;
}

export class AcceptReturnDto {
  /** The shop it comes back to, where the parcel was not handed in at one (or the store wants another). */
  @IsOptional() @IsString() @MaxLength(200) backTo?: string;
}

export class DeclineBuyerReturnDto {
  @IsString() @MinLength(3) @MaxLength(300) reason!: string;
}

/** The store's system answers by its key: yes (with where it comes back to, where needed), or no with why. */
export class AnswerReturnDto {
  @IsBoolean() accept!: boolean;
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
  @IsOptional() @IsString() @MaxLength(200) backTo?: string;
}

export class TakeInReturnDto {
  @IsString() @MaxLength(200) photoRef!: string;
  /** 2026-12-27 — the buyer paid the way back by phone or QR code at this counter: that payment's number. */
  @IsOptional() @IsString() @Matches(COUNTER_PAYMENT_ID) paymentId?: string;
}
