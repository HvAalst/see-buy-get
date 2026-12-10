import { CallHandler, ExecutionContext, Injectable, NestInterceptor, Optional } from '@nestjs/common';
import type { Request } from 'express';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { routeKeyOf } from '../../foundation/auth/staff-roles';
import { HubKind, LiveService } from './live.service';
import { MdpService } from './mdp.service';
import { ToteService } from './tote.service';

const WRITES = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * The writes that change no queue, no count and nothing an office reads from a list, and come every few seconds or
 * minutes from every phone that is open: where a driver is (the map hears of that from the position itself), and the
 * heartbeats that say a driver's or a shop's phone is still there. Named as STAFF_AREAS names a route, and each is
 * checked to be one there (live.spec.ts) — that table is itself checked against every route the application has — so
 * a renamed one cannot quietly start telling every console on every beat.
 */
export const QUIET_WRITES: readonly string[] = ['POST sbg/fleet/drivers/:did/locate', 'POST sbg/fleet/drivers/:did/ping', 'POST sbg/agents/:did/ping'];

/**
 * 2026-12-09 — WHERE THE HUB A WRITE CHANGED IS READ FROM (weakness A): the hub in the address (`mdps/:id`); the bag's — the hub's
 * own sign-in that did it, else the hub the bag stands at; the hub the answer names (an invitation to a hub's floor taken up); or
 * the hub's own sign-in that did it.
 */
export type HubAt = 'hub' | 'bag' | 'answer' | 'actor';

/** One write that changes what a hub's screens show: what kind of thing changed, where the hub is read from, whom it names. */
export interface HubLiveWrite {
  kinds: readonly HubKind[];
  at: HubAt;
  /** The hub person in the address (`:memberId`) is named, so their own phone reads who they are again. */
  member?: true;
}

/**
 * 2026-12-09 — THE HUB'S OWN ACTS, AND WHAT EACH CHANGES ON ITS SCREENS (weakness A: the desk, the wall board and the "Needs
 * attention" list re-read on a timer, and a role changed by the owner reached a person's phone only at their next sign-in). Once
 * answered, that hub's own phones and screens are told the kinds — one message for a run of acts, LIVE_GAP_MS apart. Named as
 * STAFF_AREAS names a route, each checked to be one there (live.spec.ts).
 */
export const HUB_LIVE_WRITES: Readonly<Record<string, HubLiveWrite>> = {
  // A parcel sorted, a bag received off the road, a new bag, a move made (hub plan parts 1 and 2).
  'POST sbg/mdps/:id/sort': { kinds: ['floor', 'attention'], at: 'hub' },
  'POST sbg/mdps/:id/drop-bag': { kinds: ['floor', 'attention'], at: 'hub' },
  'POST sbg/mdps/:id/totes': { kinds: ['floor'], at: 'hub' },
  'POST sbg/mdps/:id/moves/:moveId/done': { kinds: ['attention'], at: 'hub' },
  // A bag filled, closed for the road, loaded onto a vehicle, or taken by the driver who comes for it.
  'POST sbg/totes/:code/fill': { kinds: ['floor'], at: 'bag' },
  'POST sbg/totes/:code/close': { kinds: ['floor', 'attention'], at: 'bag' },
  'POST sbg/totes/:code/load': { kinds: ['floor', 'attention'], at: 'bag' },
  'POST sbg/totes/:code/take': { kinds: ['floor', 'attention'], at: 'bag' },
  // A bag checked in parcel by parcel (part 4); a vehicle's load-out list finished (part 5).
  'POST sbg/mdps/:id/check-ins/:code/scan': { kinds: ['floor', 'attention'], at: 'hub' },
  'POST sbg/mdps/:id/check-ins/:code/close': { kinds: ['floor', 'attention'], at: 'hub' },
  'POST sbg/mdps/:id/load-outs': { kinds: ['floor', 'attention'], at: 'hub' },
  // A store's parcels handed in at the door in bulk (reading B).
  'POST sbg/mdps/:id/arrivals/:arrivalId/receive': { kinds: ['floor', 'attention'], at: 'hub' },
  'POST sbg/mdps/:id/arrivals/:arrivalId/scan': { kinds: ['floor', 'attention'], at: 'hub' },
  'POST sbg/mdps/:id/arrivals/:arrivalId/finish': { kinds: ['floor', 'attention'], at: 'hub' },
  'POST sbg/mdps/:id/arrivals/:arrivalId/missed': { kinds: ['floor', 'attention'], at: 'hub' },
  // A short or extra parcel seen to (part 6); the cut-off times (part 5); the bays by next stop.
  'POST sbg/mdps/:id/attention/seen': { kinds: ['attention'], at: 'hub' },
  'PUT sbg/mdps/:id/cut-offs': { kinds: ['cutoffs'], at: 'hub' },
  // 2026-12-10 — the hub's clock chosen by its owner: its cut-offs are read on it.
  'PUT sbg/mdps/:id/clock': { kinds: ['cutoffs'], at: 'hub' },
  'PUT sbg/mdps/:id/bays': { kinds: ['floor'], at: 'hub' },
  // Its level, worked out from its doors, the parcels a day it says it sorts, and the people working its floor (part 3).
  'PUT sbg/mdps/:id/level': { kinds: ['level'], at: 'hub' },
  'PUT sbg/mdps/:id/space': { kinds: ['level'], at: 'hub' },
  // Its people (part 7): added, taken out, a role changed — the person named — and an invitation taken up.
  'POST sbg/hub/staff': { kinds: ['people'], at: 'actor' },
  'POST sbg/hub/staff/:memberId/remove': { kinds: ['people', 'level'], at: 'actor', member: true },
  'POST sbg/hub/staff/:memberId/role': { kinds: ['people'], at: 'actor', member: true },
  'POST sbg/shop-invitations/:memberId/accept': { kinds: ['people', 'level'], at: 'answer' },
  // 2026-12-09 — a parcel or a bag found tampered with, held where it stands: a row on the list (weakness A2, follow-up a). Its
  // release by operations is told by the minute's sweep (hub-live-watch.ts): the write does not say which hub.
  'POST sbg/mdps/:id/parcels/:parcelId/tamper': { kinds: ['floor', 'attention'], at: 'hub' },
  'POST sbg/totes/:code/tamper': { kinds: ['floor', 'attention'], at: 'bag' },
  // 2026-12-09 — a box called off here handed to its return load's driver, and parcels going abroad handed to the route's carrier:
  // each off the list (the owner's answer H5). A load taken by a driver, a box called off and a parcel set aside are told by the
  // minute's sweep (hub-live-watch.ts): those writes are a driver's, a store's or another place's and do not say this hub.
  'POST sbg/mdps/:id/handovers/:parcelId': { kinds: ['floor', 'attention'], at: 'hub' },
  'POST sbg/mdps/:id/abroad/hand': { kinds: ['floor', 'attention'], at: 'hub' },
};

/**
 * ONE LIVE VIEW, the writes (see LiveService): once a write anybody makes has been answered, the console is told
 * something changed, and so is the fleet office of whoever made it when they act for a fleet — a manager, or one of its
 * drivers, whose sign-in carries the fleet. A refused write changed nothing and says nothing.
 * 2026-12-09 — and a write HUB_LIVE_WRITES names tells the hub it changed (weakness A), that hub only.
 */
@Injectable()
export class LiveInterceptor implements NestInterceptor {
  constructor(
    private readonly live: LiveService,
    @Optional() private readonly mdps?: MdpService,
    @Optional() private readonly totes?: ToteService,
  ) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (ctx.getType() !== 'http') return next.handle();
    const req = ctx.switchToHttp().getRequest<Request & { auth?: IntrospectionResult }>();
    const key = routeKeyOf(ctx.getHandler(), ctx.getClass()) ?? '';
    if (!WRITES.has(req.method) || QUIET_WRITES.includes(key)) return next.handle();
    const hubWrite = HUB_LIVE_WRITES[key];
    return next.handle().pipe(
      tap((answer) => {
        this.changed(req.auth);
        if (hubWrite) this.hubChanged(hubWrite, req, answer);
      }),
    );
  }

  private changed(actor: IntrospectionResult | undefined): void {
    this.live.toConsole('changed');
    if ((actor?.role === 'fleet_manager' || actor?.role === 'driver') && actor.tenant) this.live.toFleet(actor.tenant, 'changed');
  }

  private hubChanged(write: HubLiveWrite, req: Request & { auth?: IntrospectionResult }, answer: unknown): void {
    const params = (req.params ?? {}) as Record<string, string | undefined>;
    const hubDid = this.hubOf(write.at, req.auth, params, answer);
    if (!hubDid) return;
    const member = write.member && typeof params.memberId === 'string' ? [params.memberId] : [];
    this.live.toHub(hubDid, write.kinds, member);
  }

  /** The hub a write changed, by its did; nothing where none can be said for certain. */
  private hubOf(at: HubAt, actor: IntrospectionResult | undefined, params: Record<string, string | undefined>, answer: unknown): string | undefined {
    const ownHub = actor?.role === 'mdp' && actor.did ? actor.did : undefined;
    if (at === 'actor') return ownHub;
    if (at === 'hub') return this.hubDidOf(params.id);
    if (at === 'answer') {
      const a = (answer ?? {}) as { kind?: unknown; shopDid?: unknown };
      return a.kind === 'hub' && typeof a.shopDid === 'string' ? a.shopDid : undefined;
    }
    // A bag: the hub's own sign-in did it there; else the hub the bag stands at (a driver taking it).
    if (ownHub) return ownHub;
    const standsAt = params.code ? this.totes?.byCodeMaybe(params.code)?.locationId : undefined;
    return this.hubDidOf(standsAt);
  }

  private hubDidOf(mdpId: string | undefined): string | undefined {
    if (!mdpId || !this.mdps) return undefined;
    try {
      return this.mdps.require(mdpId).did;
    } catch {
      return undefined; // not a hub (a shop's counter, a vehicle): nobody's hub to tell
    }
  }
}
