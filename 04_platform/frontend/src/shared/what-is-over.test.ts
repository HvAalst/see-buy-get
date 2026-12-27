import { describe, expect, it } from 'vitest';
import { inboundOver } from '../apps/business/inbound';
import { runOver } from '../apps/fleet/logic';
import { parcelOver } from '../apps/genesis/logic';
import { arrivalOver } from '../apps/vendor/hubs';
import { bookingOver } from './bookingOver';
import { MESSAGES_ON_PAGE, messagesNow } from './messagesNow';

/*
 * 2026-12-27 — WHICH OF THEM ARE OVER. What is over goes behind a link (shared/ui/PastLink.tsx); what still waits for somebody, still
 * owes money or can still go wrong never does. Each rule is held to from both sides here.
 */
const NOW = Date.parse('2026-12-27T12:00:00Z');
const ago = (days: number) => new Date(NOW - days * 86_400_000).toISOString();

describe('a booking of space on a run', () => {
  type Booking = Parameters<typeof bookingOver>[0];
  const b = (over: Partial<Booking>): Booking => ({ bookingStatus: 'booked', runStatus: 'open', leavesAt: ago(3), ...over }) as Booking;
  it('one that travels is not over, one delivered is', () => {
    expect(bookingOver(b({}), NOW)).toBe(false);
    expect(bookingOver(b({ runStatus: 'departed' as never }), NOW)).toBe(false);
    expect(bookingOver(b({ bookingStatus: 'delivered' as never, deliveredAt: ago(1) }), NOW)).toBe(true);
  });
  it('never while a claim can be made, or waits for its answer', () => {
    expect(bookingOver(b({ bookingStatus: 'delivered' as never, claimable: true }), NOW)).toBe(false);
    expect(bookingOver(b({ bookingStatus: 'delivered' as never, claim: {} as never }), NOW)).toBe(false);
    expect(bookingOver(b({ bookingStatus: 'delivered' as never, claim: { answer: 'accepted' } as never }), NOW)).toBe(true);
  });
  it('standing time charged keeps it in sight for two months', () => {
    const waits = [{ amount: 40 }] as never;
    expect(bookingOver(b({ bookingStatus: 'delivered' as never, deliveredAt: ago(20), waits }), NOW)).toBe(false);
    expect(bookingOver(b({ bookingStatus: 'delivered' as never, deliveredAt: ago(61), waits }), NOW)).toBe(true);
    expect(bookingOver(b({ bookingStatus: 'delivered' as never, deliveredAt: ago(20), waits: [{ amount: 0 }] as never }), NOW)).toBe(true);
  });
  it('called off by the shipper it is over at once; by the carrier it stays news for two weeks', () => {
    expect(bookingOver(b({ bookingStatus: 'cancelled' as never, cancellation: { by: 'shipper' } as never, leavesAt: ago(-2) }), NOW)).toBe(true);
    expect(bookingOver(b({ bookingStatus: 'cancelled' as never, cancellation: { by: 'carrier' } as never, leavesAt: ago(-2) }), NOW)).toBe(false);
    expect(bookingOver(b({ bookingStatus: 'cancelled' as never, cancellation: { by: 'carrier' } as never, leavesAt: ago(15) }), NOW)).toBe(true);
    expect(bookingOver(b({ runStatus: 'cancelled' as never, leavesAt: ago(3) }), NOW)).toBe(false);
  });
});

describe('a fleet’s run', () => {
  type Run = Parameters<typeof runOver>[0];
  type Load = { status?: string; claim?: { answeredAt?: string }; waiting?: Array<Record<string, unknown>> };
  const run = ({ loads = [{}], ...over }: { status?: string; leavesAt?: string; loads?: Load[] } = {}): Run =>
    ({ status: 'departed', leavesAt: ago(5), ...over, bookings: loads.map((l) => ({ status: 'delivered', waiting: [], ...l })) }) as never;
  it('is over once gone and every load on it handed over, or called off', () => {
    expect(runOver(run(), NOW)).toBe(true);
    expect(runOver(run({ status: 'cancelled' }), NOW)).toBe(true);
    expect(runOver(run({ status: 'open' }), NOW)).toBe(false);
    expect(runOver(run({ loads: [{}, { status: 'booked' }] }), NOW)).toBe(false);
  });
  it('not while a claim on it waits for the fleet’s answer', () => {
    expect(runOver(run({ loads: [{ claim: {} }] }), NOW)).toBe(false);
    expect(runOver(run({ loads: [{ claim: { answeredAt: ago(1) } }] }), NOW)).toBe(true);
  });
  it('standing time charged keeps it in sight for two months, unless the fleet let it go', () => {
    const waiting = [{ billableMin: 90, amount: 40, currency: 'KES' }];
    expect(runOver(run({ leavesAt: ago(20), loads: [{ waiting }] }), NOW)).toBe(false);
    expect(runOver(run({ leavesAt: ago(61), loads: [{ waiting }] }), NOW)).toBe(true);
    expect(runOver(run({ leavesAt: ago(20), loads: [{ waiting: [{ ...waiting[0], waivedReason: 'ours' }] }] }), NOW)).toBe(true);
  });
});

describe('a parcel', () => {
  type Parcel = Parameters<typeof parcelOver>[0];
  const p = (over: Partial<Parcel>): Parcel => ({ status: 'Delivered', updatedAt: ago(31), ...over }) as Parcel;
  it('is over a month after it was done, never before, and never while it travels', () => {
    expect(parcelOver(p({}), NOW)).toBe(true);
    expect(parcelOver(p({ status: 'Voided' as never }), NOW)).toBe(true);
    expect(parcelOver(p({ updatedAt: ago(29) }), NOW)).toBe(false);
    expect(parcelOver(p({ status: 'Ready_For_Pickup' as never, updatedAt: ago(90) }), NOW)).toBe(false);
  });
  it('not while money is on its way back, nor a report is undecided', () => {
    expect(parcelOver(p({ refund: { amount: 4 } as never }), NOW)).toBe(false);
    expect(parcelOver(p({ status: 'Disputed' as never }), NOW)).toBe(false);
    expect(parcelOver(p({ status: 'Disputed' as never, disputeOutcome: 'refunded' as never }), NOW)).toBe(true);
  });
});

describe('a store’s arrival at a hub', () => {
  it('is over when all of it is in or it was withdrawn; one that did not come, or came short, is not', () => {
    expect(arrivalOver({ state: 'withdrawn' } as never)).toBe(true);
    expect(arrivalOver({ state: 'expected' } as never)).toBe(false);
    expect(arrivalOver({ state: 'expected', late: true } as never)).toBe(false);
    expect(arrivalOver({ state: 'missed' } as never)).toBe(false);
  });
});

describe('the messages to somebody’s own system', () => {
  const rows = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ n, failed: n !== 2 && n !== 1 }));
  it('the newest and those that did not arrive stay on the page, at most five; every other one is behind the link, none lost', () => {
    const { now, earlier } = messagesNow(rows, (m) => m.failed);
    expect(now.map((m) => m.n)).toEqual([1, 3, 4, 5, 6]);
    expect(now).toHaveLength(MESSAGES_ON_PAGE);
    expect(earlier.map((m) => m.n)).toEqual([2, 7, 8, 9]);
  });
  it('all arrived: the newest alone; none yet: nothing on either side', () => {
    expect(messagesNow(rows, () => false).now.map((m) => m.n)).toEqual([1]);
    expect(messagesNow([], () => true)).toEqual({ now: [], earlier: [] });
  });
});

describe('a load that came in to a business', () => {
  type Row = Parameters<typeof inboundOver>[0];
  const row = (over: Partial<Row>, days = 5): Row => ({ steps: [{ status: 'available', at: ago(20) }, { status: 'delivered', at: ago(days) }], ...over });
  it('is over three days after it arrived or was called off', () => {
    expect(inboundOver(row({}, 4), NOW)).toBe(true);
    expect(inboundOver(row({}, 2), NOW)).toBe(false);
  });
  it('not while this business may still claim about it, nor before its claim is decided', () => {
    expect(inboundOver(row({ canClaim: true }), NOW)).toBe(false);
    expect(inboundOver(row({ claim: { state: 'open' } as never }), NOW)).toBe(false);
    expect(inboundOver(row({ claim: { state: 'resolved' } as never, canClaim: true }), NOW)).toBe(true);
  });
});
