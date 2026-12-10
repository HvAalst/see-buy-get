import { Injectable, Optional } from '@nestjs/common';
import { createHash, randomBytes, randomInt } from 'crypto';
import { AuthService } from '../../foundation/auth/auth.service';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { WALL_SCREEN_KEY_PREFIX, wallScreenIdOf } from '../../foundation/auth/for-the-wall';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { HubAttentionService } from './hub-attention.service';
import { HUB_MOST_WALL_SCREENS } from './hub-level';
import { LiveService } from './live.service';
import { MdpService } from './mdp.service';
import { ParcelService } from './parcel.service';
import type { Mdp } from './pudo.types';
import { ToteService } from './tote.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import type { WallBagView, WallBoardView, WallLateView, WallPairCodeView, WallPairedView, WallScreensView, WallScreenView, WallSessionView } from './wall-screen.types';

/** One wall screen of a hub: its name, its key's fingerprint (never the key), who paired it and who took it off. */
interface WallScreen {
  screenId: string;
  hubDid: string;
  name: string;
  keyHash: string;
  pairedAt: string;
  pairedBy: string;
  removedAt?: string;
  removedBy?: string;
  lastSeenAt?: string;
}

/** A pairing code: only its fingerprint is kept, used once, and only for ten minutes. */
interface WallPairCode {
  hubDid: string;
  name: string;
  by: string;
  askedAt: string;
  expiresAt: string;
  usedAt?: string;
  screenId?: string;
}

/** How long a pairing code works. */
export const WALL_CODE_MS = 10 * 60_000;
/** Eight of these: nothing that reads as another (no 0/O, 1/I/L) — as a new phone's pairing code is. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** As typed: any case, with or without a dash or spaces. */
export const wallCodeOf = (typed: string): string => String(typed ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const fingerprint = (secret: string) => createHash('sha256').update(secret).digest('hex');
/** Bags on the floor and going out: filling, closed and offered, or taken by a driver not gone yet. */
const ON_FLOOR = new Set(['filling', 'available', 'claimed']);

/**
 * 2026-12-09 — A HUB'S WALL SCREEN, PAIRED ONCE (weakness A2; the owner: "go ahead" with the recommendation). The wall board (hub
 * plan part 8) ended when the sign-in on its screen ended, and a screen on the wall had to be signed in by a person. Now:
 * - the hub's owner or a supervisor asks for a one-time code (ten minutes), shown on their phone as a code and a QR code;
 * - the wall screen types it or opens it, once, and is given a key of its own — shown to it this once, kept here only as a
 *   fingerprint — that it exchanges for a session as the hub which the guard lets through the wall board's doors and no other
 *   (foundation/auth/for-the-wall.ts);
 * - the owner and supervisors see the hub's wall screens, by the name typed when pairing, and take one off: its key, its session
 *   and its live view end at once. At most five at once (2026-12-09: twenty at a sort centre, by its level); every one paired is kept, with who paired it and who took it off.
 * A hub that is not approved, or down, shows its wall screens that it is closed, and nothing else.
 */
@Injectable()
export class WallScreenService {
  private readonly screens = new PersistentMap<string, WallScreen>('hub-wall-screens');
  private readonly codes = new PersistentMap<string, WallPairCode>('hub-wall-codes');
  private readonly screensAt = this.screens.indexBy('hub', (s) => s.hubDid);

  constructor(
    private readonly mdps: MdpService,
    private readonly auth: AuthService,
    private readonly totes: ToteService,
    private readonly parcels: ParcelService,
    @Optional() private readonly attention?: HubAttentionService,
    @Optional() private readonly live?: LiveService,
  ) {}

  /** The hub's wall screens: those paired now, newest first, then those taken off, newest first. */
  list(hubDid: string): WallScreensView {
    const all = this.screensAt.of(hubDid).filter((s) => s.hubDid === hubDid);
    const paired = all.filter((s) => !s.removedAt).sort((a, b) => b.pairedAt.localeCompare(a.pairedAt));
    const off = all.filter((s) => s.removedAt).sort((a, b) => (b.removedAt ?? '').localeCompare(a.removedAt ?? ''));
    const hub = this.hubOf(hubDid);
    return { items: [...paired, ...off].map(viewOf), paired: paired.length, most: this.mostAt(hub), ...(hub.wallReloadHour !== undefined ? { reloadHour: hub.wallReloadHour } : {}) };
  }

  /**
   * 2026-12-09 — HOW MANY WALL SCREENS A HUB HAS PAIRED NOW, AND NOTHING ELSE (the owner: SeeBuyGet staff see "just the number"):
   * no name, no history, no code. Staff read it on the hub's row of their list of hubs.
   */
  countOf(hubDid: string): number {
    return this.pairedAt(hubDid);
  }

  /** 2026-12-09 — the most wall screens this hub may have paired at once, at its level now (hub-level.ts HUB_MOST_WALL_SCREENS). */
  mostAt(hub: Mdp): number {
    return HUB_MOST_WALL_SCREENS[this.mdps.levelOf(hub.mdpId).level];
  }

  /**
   * Refused once the hub has as many paired as its level allows. 2026-12-09 — a hub whose level dropped below the screens it has
   * keeps them all, and is told so: it pairs no more until fewer than its new most are left.
   */
  private assertRoom(hub: Mdp): void {
    const paired = this.pairedAt(hub.did);
    const most = this.mostAt(hub);
    if (paired > most) throw refused('INVALID_STATE', said('refuse.wallScreen.over', { paired, most }));
    if (paired >= most) throw refused('INVALID_STATE', said('refuse.wallScreen.full', { most }));
  }

  /** A one-time code to pair a screen under a name: refused where the hub has as many paired as its level allows. */
  pair(hubDid: string, name: string, by: string, now: number = Date.now()): WallPairCodeView {
    const hub = this.hubOf(hubDid);
    const named = (name ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
    if (named.length < 2) throw refused('FIELD_REQUIRED', said('refuse.wallScreen.sayItsName'), { field: 'name' });
    this.assertRoom(hub);
    let code = '';
    do {
      code = '';
      for (let i = 0; i < 8; i++) code += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
    } while (this.codes.has(fingerprint(code)));
    const expiresAt = new Date(now + WALL_CODE_MS).toISOString();
    this.codes.set(fingerprint(code), { hubDid, name: named, by, askedAt: new Date(now).toISOString(), expiresAt });
    return { code, expiresAt, name: named };
  }

  /**
   * THE WALL SCREEN TYPES OR OPENS THE CODE: once, within its ten minutes, while the hub has room for another screen. It is given
   * its key — this once — and the code is spent.
   */
  claim(typed: string, now: number = Date.now()): WallPairedView {
    const code = wallCodeOf(typed);
    const key = fingerprint(code);
    const asked = code.length === 8 ? this.codes.get(key) : undefined;
    if (!asked || asked.usedAt || Date.parse(asked.expiresAt) <= now) throw refused('FORBIDDEN', said('refuse.wallScreen.codeWrong'));
    const hub = this.hubOf(asked.hubDid);
    this.assertRoom(hub);
    const secret = randomBytes(32).toString('base64url');
    const screen: WallScreen = { screenId: `wsc_${randomBytes(8).toString('hex')}`, hubDid: asked.hubDid, name: asked.name, keyHash: fingerprint(secret), pairedAt: new Date(now).toISOString(), pairedBy: asked.by };
    this.screens.set(screen.screenId, screen);
    asked.usedAt = screen.pairedAt;
    asked.screenId = screen.screenId;
    this.codes.set(key, asked);
    this.live?.toHub(asked.hubDid, ['people'], [], now); // the owner's list of wall screens, on every phone of the hub
    return { screenId: screen.screenId, key: `${screen.screenId}.${secret}`, hubName: hub.name, screenName: screen.name };
  }

  /** The screen's key, for a session as the hub that opens the wall board and its live view only. Refused once taken off. */
  session(typedKey: string, now: number = Date.now()): WallSessionView {
    const [screenId, secret] = String(typedKey ?? '').trim().split('.');
    const screen = screenId ? this.screens.get(screenId) : undefined;
    if (!screen || !secret || screen.removedAt || screen.keyHash !== fingerprint(secret)) throw refused('UNAUTHORIZED', said('refuse.wallScreen.keyGone'));
    const hub = this.hubOf(screen.hubDid);
    screen.lastSeenAt = new Date(now).toISOString();
    this.screens.set(screen.screenId, screen);
    const token = this.auth.mintActorToken({ role: 'mdp', did: screen.hubDid, actorName: `${screen.name} (wall screen)`, revocationKey: `${WALL_SCREEN_KEY_PREFIX}${screen.screenId}` });
    return { screenId: screen.screenId, hubName: hub.name, screenName: screen.name, token };
  }

  /** Take a screen off: kept, with who did it; its key, its sign-in and its live view end now. */
  remove(hubDid: string, screenId: string, by: string, now: number = Date.now()): WallScreenView {
    const screen = this.screens.get(screenId);
    if (!screen || screen.hubDid !== hubDid) throw refused('NOT_FOUND', said('refuse.wallScreen.notFound'));
    if (!screen.removedAt) {
      screen.removedAt = new Date(now).toISOString();
      screen.removedBy = by;
      this.screens.set(screen.screenId, screen);
      this.auth.revokeAll(`${WALL_SCREEN_KEY_PREFIX}${screen.screenId}`);
      this.live?.dropWall(hubDid, screen.screenId);
      this.live?.toHub(hubDid, ['people'], [], now);
    }
    return viewOf(screen);
  }

  /**
   * WHAT A PAIRED WALL SCREEN SHOWS: its hub's bags going out, the parcels waiting to be sorted, the cut-offs, the late bags and the
   * bags coming in — never a parcel's number, never a person. A hub not open says only that it is closed.
   */
  board(actor: IntrospectionResult | undefined, now: number = Date.now()): WallBoardView {
    const screenId = wallScreenIdOf(actor);
    const screen = screenId ? this.screens.get(screenId) : undefined;
    if (!screen || screen.removedAt || screen.hubDid !== actor?.did) throw refused('FORBIDDEN', said('refuse.wallScreen.onlyTheWall'));
    const hub = this.hubOf(screen.hubDid);
    // 2026-12-09 — the hub's clock, for the screen's quiet hour (a new version taken at night): closed or open alike.
    const clock = this.mdps.clockOfHub(hub, now);
    const head = { mdpId: hub.mdpId, hubName: hub.name, screenName: screen.name, ...(clock ? { clock } : {}), ...(hub.wallReloadHour !== undefined ? { reloadHour: hub.wallReloadHour } : {}) };
    if (this.closed(hub, now)) return { ...head, closed: true };
    const here = this.parcels.atHub(hub.mdpId, 'At_MDP');
    const bags: WallBagView[] = this.totes
      .atLocation(hub.mdpId)
      .filter((b) => ON_FLOOR.has(b.status))
      .map((b) => {
        const bay = b.destinationNodeId && b.destinationNodeId !== hub.mdpId ? this.mdps.bayOf(hub, b.destinationNodeId) : undefined;
        return {
          code: b.code,
          status: b.status,
          ...(b.destinationNodeId ? { destinationNodeId: b.destinationNodeId } : {}),
          ...(b.destinationLabel ? { destinationLabel: b.destinationLabel } : {}),
          ...(bay ? { bay } : {}),
          unitsUsed: b.unitsUsed,
          ...(b.capacityUnits ? { capacityUnits: b.capacityUnits } : {}),
        };
      });
    return {
      ...head,
      closed: false,
      bags,
      toSort: here.filter((p) => !p.toteId && !p.held).length,
      cutOffs: this.mdps.cutOffsOf(hub.mdpId, now),
      late: this.lateAt(hub.mdpId, now),
      coming: (this.mdps.comingTo(hub.mdpId).items ?? []).length,
    };
  }

  /** Not approved, in a country not open yet, or down: the wall says it is closed. */
  closed(hub: Mdp, now: number = Date.now()): boolean {
    return !this.mdps.isApproved(hub) || this.mdps.notOpenYet(hub) || this.mdps.isDown(hub, now);
  }

  /** The late bags of the hub's "Needs attention" list: a closed bag no driver came for, a bag holding a parcel too long. */
  private lateAt(mdpId: string, now: number): WallLateView[] {
    const rows = this.attention?.of(mdpId, (s) => (typeof s === 'string' ? s : s.key), now).items ?? [];
    const out: WallLateView[] = [];
    for (const r of rows) {
      if (!r.bag || (r.kind !== 'driver' && r.kind !== 'late')) continue;
      out.push({ kind: r.kind, bag: r.bag, since: r.since, ...(r.to ? { to: r.to } : {}) });
    }
    return out;
  }

  private pairedAt(hubDid: string): number {
    return this.screensAt.of(hubDid).filter((s) => s.hubDid === hubDid && !s.removedAt).length;
  }

  /**
   * 2026-12-10 — the hour of the hub's clock its wall screens take a new version of the app, set by its owner (the controller
   * says who may); null: back to the quiet hour found by itself. Answered with the hub's wall screens, the hour on them.
   */
  setReloadHour(hubDid: string, hour: number | null): WallScreensView {
    this.mdps.setWallReloadHour(this.hubOf(hubDid).mdpId, hour);
    return this.list(hubDid);
  }

  private hubOf(hubDid: string): Mdp {
    const hub = this.mdps.list().find((m) => m.did === hubDid);
    if (!hub) throw refused('NOT_FOUND', said('refuse.wallScreen.notFound'));
    return hub;
  }
}

const viewOf = (s: WallScreen): WallScreenView => ({
  screenId: s.screenId,
  name: s.name,
  pairedAt: s.pairedAt,
  pairedBy: s.pairedBy,
  ...(s.removedAt ? { removedAt: s.removedAt } : {}),
  ...(s.removedBy ? { removedBy: s.removedBy } : {}),
  ...(s.lastSeenAt ? { lastSeenAt: s.lastSeenAt } : {}),
});
