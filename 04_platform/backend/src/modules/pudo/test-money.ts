import type { PresenceService } from '../../foundation/presence/presence.service';
import { isSandbox } from '../../foundation/runtime/sandbox';

/**
 * 2026-12-31 — WHERE TEST MONEY COUNTS: in the sandbox, and in a country open to its testers only. Anywhere else it is nobody's money. Before,
 * a partner without an account that works with real money had its counters' payments answered "paid" by the stand-in, and its shops and
 * drivers shown as paid out of it, on the real server too: a parcel went out unpaid, and a debt was gone that nobody had paid.
 */
export function testMoneyCounts(presence: Pick<PresenceService, 'testing'> | undefined, country: string | undefined): boolean {
  return isSandbox() || Boolean(country && presence?.testing(country));
}
