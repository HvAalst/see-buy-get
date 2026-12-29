import { Injectable, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { reaches } from '../../foundation/auth/staff-countries';
import { STAFF_AREAS } from '../../foundation/auth/staff-areas.table';
import { staffMay } from '../../foundation/auth/staff-roles';

/**
 * What changed, named the way a screen would ask about it again. A name only: whoever hears it reads what changed
 * through its own doors, which decide what it may see — the live connection itself carries no record of anybody's.
 */
export const LIVE_TOPICS = ['changed', 'bell', 'orders', 'loads', 'plan', 'vehicles', 'runs', 'cases', 'map', 'owed', 'floor', 'attention', 'cutoffs', 'people', 'level', 'payouts'] as const;
export type LiveTopic = (typeof LIVE_TOPICS)[number];

/**
 * 2026-12-09 — WHAT CHANGED AT A HUB, as its own screens read it again (weakness A: "a hub receives the live view"): its floor
 * (bags, parcels waiting, bays), its "Needs attention" list, its cut-off times, its people and their roles, its level. A kind
 * only — never a parcel, never a name; a person is named by their place at the hub (`ssm_…`) where their own phone must know.
 */
export const HUB_KINDS = ['floor', 'attention', 'cutoffs', 'people', 'level'] as const;
export type HubKind = (typeof HUB_KINDS)[number];

/**
 * Who is listening: the network's console (staff, and the administrators of our companies), or one fleet's office. A member
 * of staff's console carries their sign-in's key (2026-12-05): whose console is open, so what is told to them while it is
 * open reaches their bell at once and is not also pushed to a computer they are already looking at.
 * 2026-12-09 — or one hub's own phones and screens: its own sign-in, or one of its people by their place there (weakness A).
 */
export type LiveListener =
  /**
   * 2026-12-17 (w5) — a member of staff's console says the countries they work in (as at sign-in), and a company administrator's the
   * company they administer (`adminOf`): what one company's money changed is told to those who may read it, and nobody else.
   */
  // 2026-12-17 (y6) — and the roles a member of staff holds, as at sign-in: a company's money is told only to staff whose roles open
  // the Money screen (MONEY_DOOR). A console without a staff key (the setup key) is held to no role, as at every door.
  | { kind: 'console'; staffKey?: string; countries?: string[]; roles?: string[]; adminOf?: string }
  | { kind: 'fleet'; fleetDid: string }
  | { kind: 'partner'; partnerEntityId: string }
  | { kind: 'hub'; hubDid: string; memberId?: string; wallId?: string };

/** What a message says beside its names: the hub it is about and the hub people it names (ids only) — a hub's screens alone. */
export interface LiveSaid {
  hub?: string;
  members?: string[];
}

/**
 * 2026-12-17 (y6) — THE DOOR THE MONEY SCREEN READS A COMPANY'S PAYOUTS THROUGH: whose roles pass it (STAFF_AREAS) hear that company's
 * `payouts`; staff of other roles do not, as the screen is not theirs to open.
 */
export const MONEY_DOOR = 'GET sbg/entities/:entityId/payouts';

/** The least time between two messages to one connection: what changes in between is said together, once. */
export const LIVE_GAP_MS = 2_000;

/**
 * 2026-12-07 — what staff do to one fleet that changes what it may put on the board, each carrying the fleet as `did`: its
 * office's screens read everything again (the review of W5: a stop and its lift; the third review: its papers recorded, or a
 * paper it sent turned down).
 */
export const FLEET_READS_AGAIN: ReadonlySet<string> = new Set([GlosEvent.Pudo.FleetStopped, GlosEvent.Pudo.FleetWorksAgain, GlosEvent.Pudo.FleetPaperChecked, GlosEvent.Pudo.FleetPapersRecorded]);
/** How often a quiet connection is told it is still open: inside every proxy's idle limit (Cloudflare's is 100 s). */
export const LIVE_BEAT_MS = 25_000;

interface Connection {
  id: number;
  who: LiveListener;
  send: (topics: LiveTopic[], said?: LiveSaid) => void;
  /** 2026-12-09 — closes the connection from the server's side (somebody taken out, a wall screen taken off: weakness A2). */
  end?: () => void;
  pending: Set<LiveTopic>;
  /** 2026-12-09 — the hub people named since the last message (a hub's screens only): said with it, each once. */
  members: Set<string>;
  /** When this connection was last told something; 0 before the first. */
  lastAt: number;
  timer?: ReturnType<typeof setTimeout>;
}

/**
 * ONE LIVE VIEW (assessment.html P4; the user, 2026-10-25: "Console and fleet offices"). The console and a fleet office's
 * screens are told the moment something they show may have changed, instead of waiting for somebody to press Refresh
 * (the console never read anything again by itself) or for the map's 45-second turn. Phones stay as they are, on push.
 *
 * WHAT IS SAID, TO WHOM:
 * - The console hears "changed" after any write anybody makes, and after any event the network publishes — except a
 *   phone saying where it is, which happens every few seconds and changes no queue. Staff may read the whole network,
 *   so being told something somewhere changed tells them nothing they could not ask.
 * - A fleet's office hears only of its own: what its own people did (their sign-in carries the fleet), each step of the
 *   orders, loads, runs, vehicles and plan its own screens show — the same fleets its own system's webhooks are told
 *   of, fleet-hooks.service.ts — a notice into its bell, and where its vehicles are.
 * - 2026-12-09 — a hub's phones and screens (its own sign-in and its people's) hear only of their own hub: a step on its floor,
 *   its list, its cut-offs, its people and its level changed (live.interceptor.ts, HUB_LIVE_WRITES), and a notice in its bell.
 *
 * HOW: names only, at most one message every LIVE_GAP_MS a connection, the names in between gathered into it. One
 * server writes the records (store-postgres), so the connections live in its memory; a restart drops them, and each
 * screen connects again by itself and reads again once.
 */
@Injectable()
export class LiveService implements OnModuleInit, OnModuleDestroy {
  private readonly connections = new Map<number, Connection>();
  private nextId = 1;
  private stopListening?: () => void;

  constructor(@Optional() private readonly events?: EventBus) {}

  onModuleInit(): void {
    // Every event the network publishes may change a queue or a count on the console. A phone saying where it is does
    // neither, and comes every few seconds from every driver on a shift: that one goes only to its own fleet (map).
    this.stopListening = this.events?.subscribeAll((e) => {
      if (e.type !== GlosEvent.Pudo.DriverMoved) this.toConsole('changed');
      // 2026-11-20 — a step the partner owes, or one taken back: told to that partner's own screens, and nobody else's (3c).
      if (e.type === GlosEvent.Pudo.PartnerOwed || e.type === GlosEvent.Pudo.PartnerPayout || e.type === GlosEvent.Pudo.PartnerBank || e.type === GlosEvent.Pudo.PartnerMail) this.toPartner((e.payload as { partnerEntityId?: string } | undefined)?.partnerEntityId, 'owed');
      // 4e — and money asked of a phone, paid or failed, in a partner's account: its own screens read it again.
      if (e.type === GlosEvent.Pudo.HubPayment) this.toPartner((e.payload as { ownerEntityId?: string } | undefined)?.ownerEntityId, 'owed');
      // 2026-12-07 — SeeBuyGet staff stopped a fleet, or let it work again: its office's screens read everything again, so its
      // dashboard, runs and lines say one state — never the lift on one and the stop on another (the review of W5).
      // 2026-12-07 — and its papers recorded or a sent one turned down by staff: what may be put on the board changed with them (the
      // third review of W5).
      if (FLEET_READS_AGAIN.has(e.type)) this.toFleet((e.payload as { did?: string } | undefined)?.did, 'changed');
      // 2026-12-09 — one of its vehicles out of service by staff's order, or back in service (w2-fleet 1): its screens read again.
      if (e.type === GlosEvent.Pudo.VehicleOutOfService || e.type === GlosEvent.Pudo.VehicleBackInService) this.toFleet((e.payload as { fleetDid?: string } | undefined)?.fleetDid, 'changed');
    });
  }

  onModuleDestroy(): void {
    this.stopListening?.();
    for (const c of this.connections.values()) if (c.timer) clearTimeout(c.timer);
    this.connections.clear();
  }

  /** A screen starts listening. Returns what ends it, which is also what a closed connection calls. */
  open(who: LiveListener, send: (topics: LiveTopic[], said?: LiveSaid) => void, end?: () => void): () => void {
    const id = this.nextId++;
    this.connections.set(id, { id, who, send, ...(end ? { end } : {}), pending: new Set(), members: new Set(), lastAt: 0 });
    return () => {
      const c = this.connections.get(id);
      if (c?.timer) clearTimeout(c.timer);
      this.connections.delete(id);
    };
  }

  /** Something the console shows may have changed. */
  toConsole(topic: LiveTopic, now: number = Date.now()): void {
    for (const c of this.connections.values()) if (c.who.kind === 'console') this.queue(c, topic, now);
  }

  /**
   * 2026-12-17 (w5) — ONE COMPANY'S MONEY MAY HAVE CHANGED: a payout raised, sent, paid, failed, cancelled or reversed, a shop's take-out
   * asked or called back. Told as `payouts` to the consoles that may read that company's money — staff whose countries take in the
   * company's own (as the morning run's email is: staff separated by country), and the administrators of that company — and to nobody
   * else's. A name only; the Money screen reads again through its own doors. 2026-12-17 (y6) — of that staff, only those whose roles
   * open the Money screen (MONEY_DOOR): a member of support of the same country is not told the money moved.
   */
  toMoneyOf(company: { entityId: string; country?: string }, administers: (adminOf: string, entityId: string) => boolean, now: number = Date.now()): void {
    for (const c of this.connections.values()) {
      if (c.who.kind !== 'console') continue;
      const may =
        c.who.adminOf !== undefined
          ? administers(c.who.adminOf, company.entityId)
          : reaches(c.who.countries, company.country ? [company.country] : []) && (c.who.staffKey === undefined || staffMay(c.who.roles, STAFF_AREAS[MONEY_DOOR]));
      if (may) this.queue(c, 'payouts', now);
    }
  }

  /** Something one fleet's office shows may have changed — told to that fleet's screens and nobody else's. */
  toFleet(fleetDid: string | undefined, topic: LiveTopic, now: number = Date.now()): void {
    if (!fleetDid) return;
    for (const c of this.connections.values()) if (c.who.kind === 'fleet' && c.who.fleetDid === fleetDid) this.queue(c, topic, now);
  }

  /**
   * A notice put into somebody's bell, or read there. The screens that listen and have a bell are a fleet office's, whose
   * notices are kept under the fleet's own did (every manager shares it); anybody else's bell has no live screen.
   */
  toOwner(ownerDid: string | undefined, topic: LiveTopic = 'bell', now: number = Date.now()): void {
    this.toFleet(ownerDid, topic, now);
    // 2026-12-05 — a member of staff's bell, kept under their sign-in's key: their own console screens, nobody else's.
    if (!ownerDid) return;
    for (const c of this.connections.values()) if (c.who.kind === 'console' && c.who.staffKey === ownerDid) this.queue(c, topic, now);
    // 2026-12-09 — a hub's bell, kept under the hub's own did: every phone and screen of that hub, nobody else's (weakness A).
    for (const c of this.connections.values()) if (c.who.kind === 'hub' && c.who.hubDid === ownerDid) this.queue(c, topic, now);
  }

  /**
   * 2026-12-09 — SOMETHING ONE HUB'S SCREENS SHOW MAY HAVE CHANGED (weakness A): told to that hub's own phones and screens and
   * nobody else's — never another hub's, never a fleet's; the console hears of the same write as it always did. The kinds only,
   * and the hub people it was about by their place there (a role changed, somebody taken out), so their own phone knows.
   */
  toHub(hubDid: string | undefined, kinds: readonly HubKind[], members: readonly string[] = [], now: number = Date.now()): void {
    if (!hubDid || !kinds.length) return;
    for (const c of this.connections.values()) {
      if (c.who.kind !== 'hub' || c.who.hubDid !== hubDid) continue;
      for (const m of members) c.members.add(m);
      // Every kind of one act in one message: gathered first, then sent (or kept for the gap) once.
      for (const k of kinds) c.pending.add(k);
      this.queue(c, kinds[0], now);
    }
  }

  /**
   * 2026-12-09 — ONE OF A HUB'S PEOPLE TAKEN OUT (weakness A2): every live view open under their name at that hub is told once,
   * at once, that they were named — so their phone reads who it is, is refused, and signs out — and is then closed by the server.
   * Their sign-in ended with it, so it cannot open again.
   */
  dropMember(hubDid: string, memberId: string): number {
    return this.drop((who) => who.kind === 'hub' && who.hubDid === hubDid && who.memberId === memberId, ['people'], [memberId]);
  }

  /**
   * 2026-12-09 — A WALL SCREEN TAKEN OFF (weakness A2): its live view is closed at once by the server, as its key and sign-in end
   * with it; the screen is refused when it asks again and says it was taken off.
   */
  dropWall(hubDid: string, wallId: string): number {
    return this.drop((who) => who.kind === 'hub' && who.hubDid === hubDid && who.wallId === wallId, [], []);
  }

  /** 2026-12-09 — the hubs with a phone or screen listening now, by their did: the only ones a sweep reads for (weakness A2). */
  hubsHeard(): Set<string> {
    const out = new Set<string>();
    for (const c of this.connections.values()) if (c.who.kind === 'hub') out.add(c.who.hubDid);
    return out;
  }

  /** Close the connections that match: told the kinds first (if any) and whom they named, then ended. How many were closed. */
  private drop(match: (who: LiveListener) => boolean, kinds: readonly LiveTopic[], members: readonly string[]): number {
    let n = 0;
    for (const c of [...this.connections.values()]) {
      if (!match(c.who)) continue;
      if (c.timer) clearTimeout(c.timer);
      this.connections.delete(c.id);
      n += 1;
      try {
        if (kinds.length && c.who.kind === 'hub') c.send([...kinds], { hub: c.who.hubDid, ...(members.length ? { members: [...members] } : {}) });
      } catch {
        // gone already
      }
      try {
        c.end?.();
      } catch {
        // gone already
      }
    }
    return n;
  }

  /** 2026-12-05 — whether this member of staff has a console open now (their sign-in's key): what waits is on their screen. */
  consoleOpenFor(staffKey: string): boolean {
    for (const c of this.connections.values()) if (c.who.kind === 'console' && c.who.staffKey === staffKey) return true;
    return false;
  }

  /** 2026-11-20 — something one partner's own people read may have changed: told to that partner's screens only (3c). */
  toPartner(partnerEntityId: string | undefined, topic: LiveTopic, now: number = Date.now()): void {
    if (!partnerEntityId) return;
    for (const c of this.connections.values()) if (c.who.kind === 'partner' && c.who.partnerEntityId === partnerEntityId) this.queue(c, topic, now);
  }

  /** How many screens are listening — for the server's own picture of itself, never who. */
  count(): { console: number; fleets: number; partners: number; hubs: number } {
    // 2026-12-09 — a hub's wall screens count among its screens (weakness A2).
    let consoleN = 0;
    let fleets = 0;
    let partners = 0;
    let hubs = 0;
    for (const c of this.connections.values()) {
      if (c.who.kind === 'console') consoleN += 1;
      else if (c.who.kind === 'fleet') fleets += 1;
      else if (c.who.kind === 'hub') hubs += 1;
      else partners += 1;
    }
    return { console: consoleN, fleets, partners, hubs };
  }

  private queue(c: Connection, topic: LiveTopic, now: number): void {
    c.pending.add(topic);
    if (c.timer) return; // a message is already due: this name goes with it
    // The first message goes at once, and so does one after a quiet gap; one soon after the last waits out the gap.
    const wait = c.lastAt ? c.lastAt + LIVE_GAP_MS - now : 0;
    if (wait <= 0) {
      this.flush(c, now);
      return;
    }
    c.timer = setTimeout(() => this.flush(c, Date.now()), wait);
    c.timer.unref?.();
  }

  private flush(c: Connection, now: number): void {
    c.timer = undefined;
    if (!this.connections.has(c.id) || !c.pending.size) return;
    const topics = [...c.pending];
    c.pending.clear();
    const members = [...c.members];
    c.members.clear();
    c.lastAt = now;
    try {
      // A hub's screens are told which hub, and whom it named; nobody else's message carries either.
      if (c.who.kind === 'hub') c.send(topics, { hub: c.who.hubDid, ...(members.length ? { members } : {}) });
      else c.send(topics);
    } catch {
      // A connection that went away mid-message closes by itself; the others are not held up by it.
    }
  }
}
