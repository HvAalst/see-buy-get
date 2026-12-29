import { Controller, MessageEvent, Sse } from '@nestjs/common';
import { Observable } from 'rxjs';
import { Actor } from '../../foundation/auth/actor.decorator';
import { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { ToLookAlong } from '../../foundation/auth/looking-along';
import { isStaffAccount } from '../../foundation/auth/setup-key';
import { AtTheCounter, isShopStaff, SHOP_STAFF_KEY_PREFIX } from '../../foundation/auth/at-the-counter';
import { ForTheWall, wallScreenIdOf } from '../../foundation/auth/for-the-wall';
import { LIVE_BEAT_MS, LiveListener, LiveService } from './live.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/** Who a signed-in caller listens as: staff and our companies' administrators the console, a fleet office its fleet. */
export function listenerOf(actor: IntrospectionResult | undefined): LiveListener {
  // 2026-12-05 — a member of staff's own console says whose it is (their sign-in's key); the setup key and a company's
  // administrator are nobody a staff notice is for.
  // 2026-12-17 (w5) — and the countries they work in, as at sign-in, so a company's money is told only to staff of its country; the
  // setup key, and a sign-in from before countries, every country (staff-countries.ts).
  if (actor?.role === 'operator') {
    if (!isStaffAccount(actor)) return { kind: 'console' };
    // 2026-12-17 (y6) — and the roles they hold, as at sign-in: a company's money only to those whose roles open the Money screen.
    return { kind: 'console', staffKey: actor.revocationKey!, ...(actor.staffCountries ? { countries: [...actor.staffCountries] } : {}), ...(actor.staffRoles ? { roles: [...actor.staffRoles] } : {}) };
  }
  // 2026-12-17 (w5) — a company's administrator hears of the money of the company they administer, and of no other ('' is none).
  if (actor?.role === 'entity_admin') return { kind: 'console', adminOf: actor.tenant ?? '' };
  if (actor?.role === 'fleet_manager' && actor.tenant) return { kind: 'fleet', fleetDid: actor.tenant };
  // 2026-11-20 — a partner's own people, their own partner's screens (the payments plan, 3c).
  if (actor?.role === 'partner' && actor.tenant) return { kind: 'partner', partnerEntityId: actor.tenant };
  // 2026-12-09 — a hub's own sign-in, or one of its people signed in as the hub by PIN: that hub's own screens, never another's
  // (weakness A). A person is known by their place there, so a message naming them reaches their own phone.
  if (actor?.role === 'mdp' && actor.did) {
    const memberId = isShopStaff(actor) ? actor.revocationKey!.slice(SHOP_STAFF_KEY_PREFIX.length) : undefined;
    // 2026-12-09 — or one of its wall screens, by its own key (weakness A2): closed by the server the moment it is taken off.
    const wallId = wallScreenIdOf(actor);
    return { kind: 'hub', hubDid: actor.did, ...(memberId ? { memberId } : {}), ...(wallId ? { wallId } : {}) };
  }
  throw refused('FORBIDDEN', said('refuse.liveDoor.theLiveViewIsFor'));
}

/**
 * ONE LIVE VIEW (see LiveService). An open stream of server-sent events, read with the caller's own sign-in:
 * - `live` once, as it opens;
 * - `changed` with `{ topics }` whenever something its screens show may have changed (names only, never a record);
 * - `beat` every LIVE_BEAT_MS while nothing happens, so no proxy on the way takes it for a dead connection.
 * Closing the page closes it; the screen opens it again by itself after a dropped connection, and reads once.
 */
@Controller('sbg')
export class LiveController {
  constructor(private readonly live: LiveService) {}

  @Roles('fleet_manager', 'entity_admin', 'operator', 'partner', 'mdp')
  // 2026-12-09 — a hub's people listen as the hub they work, under their own name (weakness A): what they see, not what they do.
  @AtTheCounter()
  // 2026-12-09 — and the hub's paired wall screens (weakness A2): the wall board reads again as the floor changes.
  @ForTheWall()
  // 2026-12-29 — and one of our staff looking along in a partner's app: its figures move as they do for the partner.
  @ToLookAlong()
  @Sse('live')
  stream(@Actor() actor: IntrospectionResult): Observable<MessageEvent> {
    const who = listenerOf(actor);
    return new Observable<MessageEvent>((subscriber) => {
      subscriber.next({ type: 'live', data: { topics: [] } });
      // 2026-12-09 — closed from the server's side where its sign-in was taken away (weakness A2): a person taken out, a wall
      // screen taken off.
      const close = this.live.open(
        who,
        (topics, told) => subscriber.next({ type: 'changed', data: { topics, ...(told ?? {}) } }),
        () => subscriber.complete(),
      );
      const beat = setInterval(() => subscriber.next({ type: 'beat', data: {} }), LIVE_BEAT_MS);
      beat.unref?.();
      return () => {
        clearInterval(beat);
        close();
      };
    });
  }
}
