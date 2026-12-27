import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { HubPaymentView, type HubWhy } from '../../foundation/payment-hub/hub.types';

/**
 * What a payment at a counter is for: a parcel handed in with no booking (`take_in`), one booked in the Send app and handed in (`booked`),
 * a parcel collected with something still to pay (`collection`), or goods a buyer sends back through the shop (`buyer_return`).
 */
export const COUNTER_PAY_FOR = ['take_in', 'booked', 'collection', 'buyer_return'] as const;
export type CounterPayFor = (typeof COUNTER_PAY_FOR)[number];

/** How a counter asks to be paid: by a QR code on its own screen (Mollie), or by a prompt on the payer's phone (M-Pesa). */
export type CounterPayBy = 'qr' | 'phone';

/** What the counter is told before anything is asked: that a payment by phone or QR code works here, and how. */
export interface CounterPayOffer {
  by: CounterPayBy;
  /** The shop company's own money: what is to be paid in another is taken in cash. */
  currency: string;
  /** Test money: a test key, or the sandbox. */
  test?: true;
}

/** What a counter asks to be paid: for what, how much, and the price it showed the payer. */
export interface CounterPayAsk {
  for: CounterPayFor;
  ref: string;
  amount: number;
  currency: string;
  expected?: number;
}

/** The counter's payments as the take-in asks them (CounterPayService registers itself with ParcelService: it stands above it). */
export interface CounterPayDoor {
  offerAt(agentDid: string): CounterPayOffer | undefined;
  paidFor(paymentId: string, want: { agentDid: string; for: CounterPayFor; ref: string; due: number }): PaidAtCounter;
  use(paymentId: string, due: number, parcelId: string): void;
  giveBack(paymentId: string, why: string): void;
}

/** Money on its way back to whoever paid it: all of it, or what was over. */
export interface CounterPayBack {
  n: number;
  amount: number;
  /**
   * `waiting`: Mollie has not taken the refund yet and is asked again; `sent`: Mollie took it, back to the account it came from;
   * `owed`: on the payout run of our company, to the phone it came from.
   */
  state: 'waiting' | 'sent' | 'owed';
  why: string;
  at: string;
  tries: number;
  lastTriedAt?: string;
  refundId?: string;
  error?: string;
}

export interface CounterPayment {
  paymentId: string;
  /** The shop whose counter asked; it alone reads it. */
  agentDid: string;
  for: CounterPayFor;
  /** The parcel's number, or the code of a buyer's return. */
  ref: string;
  /** The company of ours it is paid to, and the money it keeps. */
  entityId: string;
  country: string;
  currency: string;
  /** What was asked for. */
  amount: number;
  by: CounterPayBy;
  phone?: string;
  phoneEnds: string;
  fundingId?: string;
  reference?: string;
  link?: string;
  /** A prompt was sent to the phone. False on a phone payment: the payer pays the long way, by the reference. */
  pushed?: boolean;
  instructions?: string;
  provider?: string;
  /**
   * asked → paid (ours to keep for this parcel, on nobody's balance) → used (on the shop's balance, against the parcel's price); or failed
   * (not paid in time, or refused by the payer); or returned (paid, and given back).
   */
  state: 'asked' | 'paid' | 'used' | 'failed' | 'returned';
  why?: HubWhy;
  /** What arrived. */
  paid?: number;
  askedAt: string;
  until: string;
  paidAt?: string;
  usedAt?: string;
  /** The parcel it paid for: a buyer's return has its number only once it is taken in. */
  usedFor?: string;
  backs?: CounterPayBack[];
  test: boolean;
}

/** How a parcel says it was paid at the counter without cash. */
export interface PaidAtCounter {
  paymentId: string;
  amount: number;
  currency: string;
  at: string;
  by: CounterPayBy;
  test: boolean;
}

/** Where a counter's payment stands: a partner's, or — 2026-12-27 — one to our own company, with what only that has. */
export class CounterPaymentView extends HubPaymentView {
  @ApiPropertyOptional({ enum: COUNTER_PAY_FOR }) for?: CounterPayFor;
  @ApiPropertyOptional({ description: 'No prompt could be sent: the payer pays by this reference instead.' }) payRef?: string;
  @ApiPropertyOptional({ description: '…in the payment provider’s own words.' }) payHow?: string;
  @ApiPropertyOptional({ description: 'Paid, and given back: how much, and whether it left already.' }) givenBack?: number;
  @ApiPropertyOptional({ enum: ['waiting', 'sent', 'owed'] }) backState?: 'waiting' | 'sent' | 'owed';
}

/** A payment given back at the counter that asked it, before its parcel was taken in. */
export class CounterPayBackResult {
  @ApiProperty() paymentId: string;
  @ApiProperty() givenBack: number;
  @ApiProperty() currency: string;
}
