/*
 * 2026-12-24 — WHAT A CONNECTED SCREEN KEEPS ON ITSELF: its key, for good, until it is taken off. One name for a hub's, which the Hub
 * app's wall board has kept since 2026-12-09 (apps/mdp/wallScreen.ts), one for a business's and one for a shop's. All are of one
 * address, so the page at seebuyget.com/tv finds whichever it has and opens its board. A person's sign-in is never kept here.
 */

export const HUB_SCREEN_KEY = 'glos-mdp-wall-screen';
export const BUSINESS_SCREEN_KEY = 'glos-business-screen';
export const SHOP_SCREEN_KEY = 'glos-shop-screen';

export function screenKeyKept(name: string): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(name);
  } catch {
    return null;
  }
}

/** Keep this screen's key — or forget it (null). */
export function keepScreenKey(name: string, key: string | null): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (key) localStorage.setItem(name, key);
    else localStorage.removeItem(name);
  } catch {
    /* a browser that keeps nothing: the screen is connected until the page is closed */
  }
}
