/**
 * 2026-11-30 — WHAT A SHOP'S ROW SAYS OF IT, for staff: one word, worked out here so the console can ask for the shops
 * in one state (`GET agents?state=offline`). The console's list comes a page at a time and is searched on the server,
 * where the word the screen prints ("Offline", in the reader's language) is not a field of the row: typing it found
 * nothing.
 *
 * Read as a priority list, not as independent badges: a locked shop that is also quiet is LOCKED — saying "offline"
 * sends somebody to check a phone when the answer is a decision somebody made. A shop not approved yet is not offline:
 * it has never been on.
 */
export const SHOP_STATES = ['locked', 'kyc', 'draft', 'unfunded', 'offline', 'nofloat', 'low', 'active'] as const;
export type ShopState = (typeof SHOP_STATES)[number];

/** Hours without a sign of life after which a shop reads as offline. */
export const SHOP_QUIET_H = 1;

export function isShopState(word: unknown): word is ShopState {
  return typeof word === 'string' && (SHOP_STATES as readonly string[]).includes(word);
}

export function shopStateOf(row: { status?: string; lastPingAt?: string; balance?: number | null; parcelPrice?: number }, now: number): ShopState {
  if (row.status === 'LOCKED') return 'locked';
  if (row.status === 'KYC_PENDING') return 'kyc';
  if (row.status === 'DRAFT') return 'draft';
  if (row.status === 'APPROVED_UNFUNDED') return 'unfunded';
  // A shop that has NEVER checked in is offline, not "just seen".
  const seen = Date.parse(row.lastPingAt ?? '');
  if (Number.isNaN(seen) || (now - seen) / 3_600_000 > SHOP_QUIET_H) return 'offline';
  // Where the network holds no money the shop is outside the float entirely — not low on it.
  if (row.balance === null || row.balance === undefined) return 'nofloat';
  // Thin against the price of ONE parcel at the shop's own company; an empty float is thin at any price.
  if (row.balance <= 0 || (row.parcelPrice != null && row.balance < row.parcelPrice)) return 'low';
  return 'active';
}
