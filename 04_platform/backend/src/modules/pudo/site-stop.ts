import { PersistentMap } from '../../foundation/store/persistent-map';
import { refused } from './notice-words/refuse';
import { at as momentAt, said } from './notice-words/say';

/**
 * 2026-12-09 — A SHOP OR A HUB STOPPED BY SEEBUYGET STAFF (the owner's S3: "The same stop for shops and hubs: only new work
 * refused, work already taken in goes on" — build as recommended). The same stop as a fleet's (fleet.types.ts FleetStop): staff
 * write why and act under their own sign-in, there is a way back with why, the record stays as it was (a shop ACTIVE, a hub
 * approved), and only NEW work is refused — a shop takes no new parcel in and is named by no new booking; a hub is sent no new bag
 * and named by no new booking. What it already holds goes on: a shop's shelf is handed out and collected, a hub's floor is sorted
 * and its bags go out. The place reads why; drivers and the public read nothing of it. Who stopped it is staff's alone: kept
 * beside the place in its staff history (SiteStopBook), never on the record the place reads.
 *
 * It is not a hub's "down" (hub-down.types.ts): down is the hub's own word, or staff's for it, that it cannot work for a while.
 */
export class SiteStop {
  reason: string;
  at: string;
}

/** The stop as staff read it on their lists: when, why, and who did it, from the staff history. */
export class SiteStopShown extends SiteStop {
  by?: string;
  /**
   * 2026-12-09 — a hub's only (w-stop 1): how many bags wait where they stand because of the stop — zone bags whose only hub it is,
   * held at their shop or wherever they stand. A count, never which bags or whose.
   */
  bagsWaiting?: number;
}

/**
 * 2026-12-09 — A HUB STAFF STOPPED, on staff's list of stops (w-stop 1): where it is, the stop as staff read it, and since when it
 * has held a bag more than STOP_HELD_TELL_H hours where it has — from then until the stop is lifted, its country's staff who vet
 * places are told once (staff-notice.sources.ts, 'hub-stops').
 */
export class HubStopRow {
  mdpId: string;
  name: string;
  /** The country it is in, as the hub list says it: whose staff read it. */
  country: string;
  stoppedByStaff: SiteStopShown;
  /** When this stop was first seen holding a bag more than STOP_HELD_TELL_H hours. Absent: it has not. */
  heldLongSince?: string;
  /**
   * 2026-12-09 — since when the bag it has held longest has been held by the stop (w2-hub 1): what every notice of it says, as how
   * long the oldest bag has waited. Absent while no bag waits.
   */
  oldestHeldSince?: string;
}

/** 2026-12-09 — a bag held this many hours because of a hub's stop is told to staff, once for the stop (w-stop 1). */
export const STOP_HELD_TELL_H = 24;

/**
 * 2026-12-09 — how long a bag has been held because of this stop at `now` (ms): from when it began to wait, or from the stop where
 * it was waiting before it (for room, or for the hub's hours) — it is the stop that holds it from then.
 */
export function heldByStopMs(stop: SiteStop, waitingSince: string, now: number): number {
  const from = Math.max(Date.parse(stop.at) || 0, Date.parse(waitingSince) || 0);
  return now - from;
}

/**
 * One step in a shop's or a hub's staff history: stopped, or let work again — when, by whom, and why. Only staff read it.
 * 2026-12-09 — or (a hub's, w2-hub 2) `heldLong`: the moment its stop first held a bag more than STOP_HELD_TELL_H hours, with how
 * many bags waited then — written by the network, so no one's name and no why.
 * 2026-12-09 — or its name refused (moderation, former-names.ts): the name refused, and the one it went back to.
 */
export class SiteStaffStep {
  /** 2026-12-10 (w6-hub round 4) — or `pinAsked`: staff asked it, after its address changed, to drop its own pin (by whom; the address then). */
  act: 'stopped' | 'workAgain' | 'heldLong' | 'nameRefused' | 'addressChanged' | 'addressSeen' | 'pinAsked';
  at: string;
  by?: string;
  /** Why staff stopped it, let it work again, or refused its name; none on a `heldLong` line. */
  reason?: string;
  /** 2026-12-09 — a `heldLong` line's: how many bags waited because of the stop at that moment. A count, never which. */
  bagsWaiting?: number;
  /** A name refused: the name. */
  name?: string;
  /**
   * 2026-12-10 (w6-hub round 3) — an approved place's address changed (`addressChanged`, the place's own word: no name) and staff
   * looked at it (`addressSeen`, by whom): the address it gives now. `previous` is the one it gave before.
   */
  address?: string;
  /** A name refused: the name it went back to; an address changed: the address before. */
  previous?: string;
}

/** 2026-12-09 — what a name refused publishes for the place to be told (NotificationDispatcher): the name, why, never who. */
export interface SiteNameRefusedTold {
  kind: 'shop' | 'hub';
  /** The account the place signs in with: its bell. */
  did: string;
  mdpId?: string;
  name: string;
  previous: string;
  reason: string;
}

/**
 * 2026-12-09 (w6-hub round 2) — what papers sent by a place still standing where its address placed it publish (NotificationDispatcher):
 * the place is told, once, that its approval waits for its own pin, and the notice opens its pin in one tap (`?go=pin`).
 */
export interface SitePinAskedTold {
  kind: 'shop' | 'hub';
  /** The account the place signs in with: its bell. */
  did: string;
  mdpId?: string;
  /**
   * 2026-12-10 (w6-hub round 4) — why it is asked: its papers wait for its own pin (absent, as before), or staff asked an approved
   * place whose address changed (`addressChanged`) — the same one-tap notice, in words that do not speak of approval.
   */
  why?: 'addressChanged';
}

/** What a stop, or its lift, publishes for the place to be told (NotificationDispatcher): never who. */
export interface SiteStopTold {
  kind: 'shop' | 'hub';
  /** The account the place signs in with: its bell. */
  did: string;
  /** A hub's own id. */
  mdpId?: string;
  name: string;
  reason: string;
}

/** How many steps of a place's staff history are kept: the newest, the oldest let go (as a fleet's). */
export const SITE_STAFF_STEPS_KEPT = 50;

/** The longest reason kept, as a fleet's. */
export const SITE_STOP_REASON_MAX = 500;

/**
 * Whether this stop counts at `at` (ms): a stop counts from the moment it was made, so an act made with no signal before it and
 * sent once the signal came back is judged as when it was made (as a fleet's, FleetManagerService.isStopped). Without `at`: now.
 */
export function stoppedAt(stop: SiteStop | undefined, at?: number): boolean {
  if (!stop) return false;
  if (at == null) return true;
  const since = Date.parse(stop.at);
  return !Number.isFinite(since) || since <= at;
}

/** The reason staff wrote, trimmed and cut to its length — refused, before anything is written, when there is none. */
export function stopWhy(reason: string | undefined, again: boolean): string {
  const why = reason?.trim()?.slice(0, SITE_STOP_REASON_MAX);
  if (!why) throw refused('REASON_REQUIRED', said(again ? 'refuse.siteStop.workAgainNeedsWhy' : 'refuse.siteStop.stopNeedsWhy'));
  return why;
}

/**
 * WHO OF SEEBUYGET STAFF STOPPED A PLACE, OR LET IT WORK AGAIN, when and why: kept BESIDE the place, never on it, because the record
 * is the place's own to read and it has no business holding a member of staff's name. Oldest first, the last SITE_STAFF_STEPS_KEPT.
 */
export class SiteStopBook {
  private readonly steps: PersistentMap<string, SiteStaffStep[]>;

  constructor(name: 'pudo-shop-staff-steps' | 'pudo-hub-staff-steps') {
    this.steps = new PersistentMap<string, SiteStaffStep[]>(name);
  }

  note(id: string, step: Omit<SiteStaffStep, 'at'>, now: number): void {
    const steps = [...(this.steps.get(id) ?? []), { ...step, at: new Date(now).toISOString() }];
    this.steps.set(id, steps.slice(-SITE_STAFF_STEPS_KEPT));
  }

  /** Newest first. Staff's alone. */
  history(id: string): SiteStaffStep[] {
    return [...(this.steps.get(id) ?? [])].reverse();
  }

  /** The stop as staff read it: the stop on the record, and who made it, from the history. */
  shown(id: string, stop: SiteStop | undefined): SiteStopShown | undefined {
    if (!stop) return undefined;
    const step = this.history(id).find((s) => s.act === 'stopped');
    return { ...stop, ...(step?.by ? { by: step.by } : {}) };
  }
}

/**
 * 2026-12-10 (w6-hub round 3) — AN APPROVED PLACE CHANGED ITS ADDRESS: what waits for staff to look. Where one already waits, its
 * `from` stays — the address staff last saw — and only the moment moves, so two changes in a row read as one change from there.
 */
export function addressChangedFrom(waiting: { from?: string; at: string } | undefined, before: string | undefined, now: number): { from?: string; at: string } {
  const from = waiting ? waiting.from : before;
  return { ...(from ? { from } : {}), at: new Date(now).toISOString() };
}

/** 2026-12-10 (w6-hub round 5) — the least time between two asks for a place's own pin after one change: a day. */
export const PIN_ASK_AGAIN_H = 24;

/**
 * 2026-12-10 (w6-hub rounds 4 and 5) — WHETHER A PLACE WHOSE ADDRESS CHANGED MAY BE ASKED FOR ITS OWN PIN, asked before anything is
 * written, the same for a shop and a hub: refused when no change waits, when it has dropped its own pin since the change, and when
 * one of us asked less than PIN_ASK_AGAIN_H hours ago — saying when, in the reader's language (a reminder at most once a day).
 */
export function assertPinAskable<C extends { pinAskedAt?: string; pinnedAt?: string }>(c: C | undefined, now: number): asserts c is C {
  if (!c) throw refused('INVALID_STATE', said('refuse.addressChange.nothingWaits'));
  if (c.pinnedAt) throw refused('INVALID_STATE', said('refuse.addressChange.pinnedSince'));
  if (c.pinAskedAt && now - Date.parse(c.pinAskedAt) < PIN_ASK_AGAIN_H * 3_600_000) {
    throw refused('INVALID_STATE', said('refuse.addressChange.askedRecently', { at: momentAt(`${c.pinAskedAt.slice(0, 16).replace('T', ' ')} UTC`, c.pinAskedAt) }), { askedAt: c.pinAskedAt });
  }
}
