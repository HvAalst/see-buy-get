import { SetMetadata } from '@nestjs/common';
import type { IntrospectionResult } from './auth.types';

/**
 * 2026-12-09 — A HUB'S WALL SCREEN, PAIRED ONCE (weakness A2; the owner: "go ahead"): a browser on a TV or a computer on the hub's
 * floor, paired by the hub's owner or a supervisor with a one-time code, and from then on signed in with a key of its own that
 * names no person (modules/pudo/wall-screen.service.ts). Its sign-in carries the hub's role and DID, so every door the hub's opens
 * would open for it too. So it is turned round, as the counter's and the developer's are (at-the-counter.ts,
 * for-the-developer.ts): a wall screen is let through ONLY a door marked `@ForTheWall()` — the wall board's own read and the hub's
 * live view — and refused at every other, in the guard, before the handler runs. A route added later is nobody's on the wall.
 */
export const FOR_THE_WALL_KEY = 'authForTheWall';
export const ForTheWall = () => SetMetadata(FOR_THE_WALL_KEY, true);

/** The key a wall screen's sessions are revoked by: one per screen, so taking one off ends only that one. */
export const WALL_SCREEN_KEY_PREFIX = 'wallscreen:';

/** Is this sign-in a hub's wall screen — not the hub's own, not one of its people? */
export function isWallScreen(actor: IntrospectionResult | undefined): boolean {
  return actor?.role === 'mdp' && typeof actor.revocationKey === 'string' && actor.revocationKey.startsWith(WALL_SCREEN_KEY_PREFIX);
}

/** Which wall screen this is (`wsc_…`), or nothing for any other sign-in. */
export function wallScreenIdOf(actor: IntrospectionResult | undefined): string | undefined {
  return isWallScreen(actor) ? actor!.revocationKey!.slice(WALL_SCREEN_KEY_PREFIX.length) : undefined;
}

/** Said to a wall screen at any door that is not the wall board's. */
export const WALL_ONLY = 'A wall screen shows the hub’s wall board and nothing else. Sign in on the Hub app to do anything at the hub.';
