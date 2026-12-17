import type { Screen } from './useTowerApp';

/**
 * ONE LIVE VIEW, the console's half: which screens read themselves again when told something changed.
 *
 * Lists and counts do. A screen showing a record somebody opened by its name — the parcel support is on the phone
 * about, a company's rates, books or record, a help topic's pictures — stays as they opened it until they press
 * Refresh: read again by itself every few seconds, it would count in what staff opened (staff-reads) as opened again
 * and again, by nobody's hand.
 */
export const LIVE_STAYS: ReadonlySet<Screen> = new Set<Screen>(['support', 'rates', 'money', 'pictures', 'companies', 'zones', 'zoneprices']);

/**
 * 2026-12-17 (w5) — WHAT A SCREEN THAT STAYS STILL READS AGAIN FOR: the one name that says its own figures changed. The Money screen
 * stays as it was opened when anything anywhere changed, and reads again when told `payouts` — a payout raised, sent, paid, failed or
 * called back, a shop's take-out asked or called back — which the server tells only staff of that company's country and its own
 * administrators. Seldom, by somebody's act on that money: opened again then is what staff would have pressed Refresh for.
 */
export const LIVE_READS_ON: Readonly<Partial<Record<Screen, readonly string[]>>> = { money: ['payouts'] };

/** Whether the screen that is open reads itself again when the live view says these names (any change, where none are given). */
export function readsAgainLive(screen: Screen, topics?: readonly string[]): boolean {
  if (!LIVE_STAYS.has(screen)) return true;
  const own = LIVE_READS_ON[screen];
  return Boolean(own && topics?.some((t) => own.includes(t)));
}
