import { SetMetadata } from '@nestjs/common';
import type { IntrospectionResult } from './auth.types';
import { STAFF_KEY_PREFIX } from './setup-key';

/**
 * 2026-12-29 — A MEMBER OF STAFF LOOKING ALONG IN A PARTNER'S APP (the owner: "signing in in the partner app via the console would allow
 * them to see everything first hand and would allow us to see friction"). Opened from the console, for one partner, for an hour: the
 * Partner app as that partner sees it. The sign-in carries the partner's role and DID, so every door the partner's opens would open for
 * it too — its prices, its payment account, "I paid this shop". So it is turned round, as a hub's wall screen is (for-the-wall.ts): it is
 * let through ONLY a door marked `@ToLookAlong()`, ONLY to read, and refused at every other in the guard, before the handler runs. A
 * route added later is closed to it until somebody decides.
 *
 * It answers to the member of staff's own sign-out key, never to a person of the partner's: signing them out, or taking their account
 * away, ends it. It has no `personDid`, so nothing that belongs to a person — an account, a PIN, an invitation — is behind it.
 */
export const TO_LOOK_ALONG_KEY = 'authToLookAlong';
export const ToLookAlong = () => SetMetadata(TO_LOOK_ALONG_KEY, true);

/** How long one look lasts. Opened again from the console with one tap. */
export const LOOK_SECONDS = 60 * 60;

/** Is this one of our staff looking along, and nobody of the partner's? */
export function isLookingAlong(actor: Pick<IntrospectionResult, 'role' | 'revocationKey'> | undefined): boolean {
  return actor?.role === 'partner' && typeof actor.revocationKey === 'string' && actor.revocationKey.startsWith(STAFF_KEY_PREFIX);
}

/** Only ever to read: a door marked for looking along that changes something is a mistake, and stays shut. */
export const readsOnly = (method: string | undefined): boolean => method === 'GET' || method === 'HEAD';
