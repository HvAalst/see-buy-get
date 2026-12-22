import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ACCOUNT_CODES } from '../../foundation/books/books.types';
import type { Payout, PayoutStatus } from '../../foundation/payouts/payout.types';

/**
 * 2026-12-22 — PAYMENTS TO YOU (the owner: "make sure that every/all expected actions works in all apps", money slice 2). Every
 * payment SeeBuyGet raised to a payee of its own — a courier, a fleet, a hub — newest first, a page at a time: its state and the
 * day it reached it, the masked number it went to and the payment's own reference, the line a payee quotes when they say they
 * were not paid. As a payment provider's payout list has it, and read in the payee's own app: before, a courier and a fleet saw
 * two totals and a hub its last payment only.
 *
 * Not listed: one stopped before it was sent (`cancelled`) — nothing was sent, so it was never a payment (hubPayStanding skips it
 * too); what a person is owed back from a load (`payable.person`) and a shop's take-out (`payable.agent`), each said in its own place.
 */
export type PayeePayoutState = Exclude<PayoutStatus, 'cancelled'>;
export const PAYEE_PAYOUT_STATES: readonly PayeePayoutState[] = ['requested', 'submitted', 'settled', 'failed', 'reversed'];

export class PayeePayoutRow {
  @ApiProperty() payoutId: string;
  @ApiProperty() amount: number;
  @ApiProperty() currency: string;
  @ApiProperty({ enum: PAYEE_PAYOUT_STATES, description: 'requested: being prepared; submitted: sent; settled: paid in; failed: did not go (still owed); reversed: came back (owed again).' })
  status: PayeePayoutState;
  @ApiProperty({ description: 'When it reached that state.' }) at: string;
  @ApiProperty({ description: 'The day of work it pays for, YYYY-MM-DD.' }) day: string;
  @ApiPropertyOptional({ description: 'The masked number it was sent to, where the way pays to one: enough to recognise your own.' }) to?: string;
  @ApiPropertyOptional({ description: 'The payment’s own reference from the way it was paid (an M-Pesa receipt), once it has one.' }) reference?: string;
}

export class PayeePayoutsView {
  @ApiProperty({ type: [PayeePayoutRow], description: 'Newest first.' }) items: PayeePayoutRow[];
  @ApiProperty({ description: 'How many there are in all.' }) total: number;
}

/** When a payout reached the state it is in: raised, sent, paid in, failed or came back. */
export const payoutAt = (p: Payout): string =>
  (p.status === 'settled' ? p.settledAt : p.status === 'failed' ? p.failedAt : p.status === 'reversed' ? p.reversedAt : p.status === 'submitted' ? p.submittedAt : undefined) ?? p.requestedAt;

/** A payee's earnings paid out: a provider's payable (or one raised before there were others), never stopped before it was sent. */
const isEarningsPayment = (p: Payout): p is Payout & { status: PayeePayoutState } =>
  p.status !== 'cancelled' && (p.owed === undefined || p.owed === ACCOUNT_CODES.PAYABLE_PROVIDER);

/** The page size asked, 1–50; 20 where absent or unreadable. The offset, 0 or more. */
export const payoutsPageOf = (offset?: string, limit?: string): { from: number; size: number } => ({
  from: Math.max(0, Math.floor(Number(offset) || 0)),
  size: Math.min(50, Math.max(1, Math.floor(Number(limit) || 20))),
});

/**
 * One page of the payments to a payee, newest first (the payouts are listed so). `entityId` narrows it to what one company of ours
 * paid, as a hub's standing reads it; without it, every company of ours that paid this payee.
 */
export function payeePayoutsPage(
  payouts: { list(filter: { entityId?: string; payeeDid?: string }): Payout[] } | undefined,
  who: { payeeDid: string; entityId?: string },
  from: number,
  size: number,
): PayeePayoutsView {
  if (!payouts) return { items: [], total: 0 };
  const all = payouts.list({ payeeDid: who.payeeDid, ...(who.entityId ? { entityId: who.entityId } : {}) }).filter(isEarningsPayment);
  const items = all.slice(from, from + size).map(
    (p): PayeePayoutRow => ({
      payoutId: p.payoutId,
      amount: p.amount,
      currency: p.currency,
      status: p.status,
      at: payoutAt(p),
      day: p.day,
      ...(p.destination?.masked ? { to: p.destination.masked } : {}),
      ...(p.providerRef ? { reference: p.providerRef } : {}),
    }),
  );
  return { items, total: all.length };
}
