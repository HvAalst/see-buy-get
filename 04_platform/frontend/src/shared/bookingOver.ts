import type { MyBookingRow } from '../apps/agent/types';

/** Bad news stays news this long after the truck was to leave: the space is gone and another truck may still be needed. */
const OFF_IS_NEWS_DAYS = 14;
/** Standing time was charged and we do not know whether it was paid: it stays in sight as long as a finished record does. */
const CHARGE_IN_SIGHT_DAYS = 60;
const DAY_MS = 86_400_000;

/**
 * 2026-12-27 — A BOOKING OF SPACE THAT IS OVER, for the Shop and Business apps alike: it goes behind a link of its own (PastLink.tsx),
 * and is never thrown away. Not over: one that still travels, one a claim can be made about or is not answered yet, one the carrier
 * called off lately, and one with standing time charged on it lately.
 */
export function bookingOver(b: Pick<MyBookingRow, 'bookingStatus' | 'runStatus' | 'cancellation' | 'leavesAt' | 'deliveredAt' | 'claim' | 'claimable' | 'waits'>, now = Date.now()): boolean {
  const since = (iso: string) => (now - Date.parse(iso)) / DAY_MS;
  if (b.bookingStatus === 'delivered') {
    if (b.claimable || (b.claim && !b.claim.answer)) return false;
    const charged = (b.waits ?? []).some((w) => w.amount > 0);
    return !charged || since(b.deliveredAt ?? b.leavesAt) > CHARGE_IN_SIGHT_DAYS;
  }
  if (b.bookingStatus === 'cancelled' && b.cancellation?.by !== 'carrier') return true;
  if (b.bookingStatus === 'cancelled' || b.runStatus === 'cancelled') return since(b.leavesAt) > OFF_IS_NEWS_DAYS;
  return false;
}
