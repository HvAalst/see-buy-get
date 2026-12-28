/**
 * Where each app keeps who it signed in as, cleared as they sign out. The apps are one site, so a page of ours can see which are there. Held to the
 * front page's own list (apps/home/logic.ts DEVICE_APPS) by shared/visits.test.ts.
 */
export const SIGNED_IN_KEYS = ['glos-driver-did', 'glos-agent-did', 'glos-mdp-did', 'glos-fleet-did', 'glos-vendor-id', 'glos-send-did', 'glos-business-did', 'glos-partner-did'] as const;

/**
 * 2026-12-28 — is one of our apps signed in to in this browser? Only whether a key is there, never what it says. A browser that keeps nothing, or
 * refuses to be asked, has nobody signed in: asked as a page starts, so it never throws.
 */
export function signedInHere(): boolean {
  try {
    return SIGNED_IN_KEYS.some((key) => Boolean(globalThis.localStorage?.getItem(key)));
  } catch {
    return false;
  }
}
