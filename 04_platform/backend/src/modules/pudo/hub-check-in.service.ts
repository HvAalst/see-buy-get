import { Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PersistentMap } from '../../foundation/store/persistent-map';
import type { BagClosure } from './bag-closure.types';
import { handOf, type FloorHand } from './hub-floor-shown';
import type { Tote } from './pudo.types';
import { refused } from './notice-words/refuse';
import { ForgetByDay, utcDayOf } from './forget-by-day';
import { said } from './notice-words/say';

/**
 * 2026-12-08 — A BAG CHECKED IN, PARCEL BY PARCEL (hub plan part 4, D4 as recommended: "required at a sort centre, optional
 * below"). A bag received at a hub that checks bags in is opened with its list: each parcel scanned out of it is counted —
 * the sort scan counts too, because sorting a parcel is taking it out of the bag. Closing the check-in records the parcels
 * listed and never scanned (short) and those scanned and never listed (extra), each with the bag and its seal; the shop or hub
 * that closed the bag is told there and then. A bag whose every listed parcel is scanned, and nothing extra, closes by itself.
 *
 * Reported, never judged: who answers for a short parcel in a sealed bag is the lawyer's question (L82). The check-in says
 * what was found, by whom and when — the closing party's answer is theirs to give, beside it.
 */

/** A check-in kept this long after it closed; an open one stays until it is closed. */
export const CHECK_IN_KEPT_DAYS = 30;
/** The most extra parcels one bag's check-in records: a wrong bag scanned wholesale is not a list of a thousand. */
export const CHECK_IN_EXTRA_MOST = 200;

export interface BagCheckIn {
  checkInId: string;
  mdpId: string;
  code: string;
  toteId: string;
  /** The seal it came closed with, where it had one; how it was closed. */
  sealNumber?: string;
  closedWith?: 'seal' | 'photo';
  /** Who closed the bag: the shop or hub (did), the person, the place. Told of what is short or extra. */
  closedBy?: { did: string; name: string; place: string };
  /**
   * 2026-12-08 — the driver who carried the bag here, by account (the owner on L82: "Both the driver and the hub that closed
   * should be notified of the missing parcel but the hub should answer for it"). Told of what was short; never read by the hub.
   */
  carriedBy?: string;
  listed: string[];
  scanned: string[];
  extra: string[];
  openedAt: string;
  openedBy: string;
  /**
   * 2026-12-08 — opened (the bag received) or closed (its last parcel sorted) by SeeBuyGet staff standing in: named for staff, and
   * left out of what the hub reads (checkInShown; the staff-names sweep). Scanning and closing by hand are the hub's people's own.
   */
  openedByStaff?: true;
  closedAt?: string;
  closedByName?: string;
  closedByStaff?: true;
  /** Listed and never scanned, as the check-in closed. */
  short?: string[];
  /** Closed by itself: every listed parcel scanned, nothing extra. */
  complete?: boolean;
  /**
   * 2026-12-08 — hub plan part 6 ("Needs attention"): a short or extra parcel FOUND since the check-in closed — sorted at this hub,
   * which is taking it out of a bag by hand — and when. Off the hub's list from then.
   */
  found?: Array<{ parcelId: string; at: string }>;
  /**
   * 2026-12-08 — hub plan part 6: a short or extra parcel the hub's people said is SEEN TO (looked for and not here; or, extra, set
   * apart for operations), by whom of them and when. Off the hub's list from then. Never staff's: they read the floor.
   */
  seenTo?: Array<{ parcelId: string; by: string; at: string }>;
}

/** 2026-12-08 — a short or extra parcel of a closed check-in still open on the hub's "Needs attention" list (hub plan part 6). */
export interface CheckInLoose {
  checkIn: BagCheckIn;
  parcelId: string;
  kind: 'short' | 'extra';
}

/** What one scan did. */
export interface CheckInScan {
  checkIn: BagCheckIn;
  /** listed: counted out of its bag; extra: not on the bag's list, recorded; again: scanned before. */
  found: 'listed' | 'extra' | 'again';
}

@Injectable()
export class HubCheckInService {
  private readonly checkIns = new PersistentMap<string, BagCheckIn>('pudo-hub-check-ins');
  /** 2026-12-09 — each hub's check-ins, in a list per hub (hub plan part 9): every sort asks its own hub's, not the network's. */
  private readonly atHub = this.checkIns.indexBy('hub', (c) => c.mdpId);
  /** 2026-12-09 — the closed check-ins by the day they closed (the weaknesses of 12-09, B): let go a day at a time, never by reading all. */
  private readonly closedOn = this.checkIns.indexBy('closedDay', (c) => utcDayOf(c.closedAt));
  private readonly letGo = new ForgetByDay<BagCheckIn>(this.closedOn, () => this.checkIns.values(), (c) => this.checkIns.delete(c.checkInId));

  /** Opened as the bag is received and emptied: its list as it was closed. */
  open(mdpId: string, tote: Pick<Tote, 'code' | 'toteId'>, parcels: string[], closure: BagClosure | undefined, by: FloorHand, now: number = Date.now(), carriedBy?: string): BagCheckIn {
    const hand = handOf(by);
    const c: BagCheckIn = {
      checkInId: `ci_${randomBytes(8).toString('hex')}`,
      mdpId,
      code: tote.code,
      toteId: tote.toteId,
      ...(closure?.number ? { sealNumber: closure.number } : {}),
      ...(closure ? { closedWith: closure.kind, closedBy: { did: closure.closedBy.did, name: closure.closedBy.name, place: closure.closedBy.place } } : {}),
      ...(carriedBy ? { carriedBy } : {}),
      listed: [...parcels],
      scanned: [],
      extra: [],
      openedAt: new Date(now).toISOString(),
      openedBy: hand.name,
      ...(hand.byStaff ? { openedByStaff: true } : {}),
    };
    this.checkIns.set(c.checkInId, c);
    this.forgetOld(now);
    return c;
  }

  /** The hub's check-ins still open, the oldest first; and those closed in the last day, the newest first. */
  of(mdpId: string, now: number = Date.now()): { open: BagCheckIn[]; closed: BagCheckIn[] } {
    const mine = this.atHub.of(mdpId).filter((c) => c.mdpId === mdpId);
    const dayAgo = now - 86_400_000;
    return {
      open: mine.filter((c) => !c.closedAt).sort((a, b) => a.openedAt.localeCompare(b.openedAt)),
      closed: mine.filter((c) => c.closedAt && Date.parse(c.closedAt) >= dayAgo).sort((a, b) => b.closedAt!.localeCompare(a.closedAt!)),
    };
  }

  /** The open check-in of this hub for a bag, by its code. */
  openFor(mdpId: string, code: string): BagCheckIn {
    const c = this.atHub.of(mdpId).find((x) => x.mdpId === mdpId && !x.closedAt && x.code.toUpperCase() === code.trim().toUpperCase());
    if (!c) throw refused('NOT_FOUND', said('refuse.mdp.checkInNoneOpen', { code }));
    return c;
  }

  /**
   * One parcel scanned out of a bag being checked in. Listed: counted. Not listed: recorded as extra in that bag. Scanned
   * before: said so, nothing counted twice. Every listed parcel counted and nothing extra: closed by itself.
   */
  scan(mdpId: string, code: string, parcelId: string, by: FloorHand, now: number = Date.now()): CheckInScan {
    const c = this.openFor(mdpId, code);
    const id = parcelId.trim().toUpperCase();
    const listed = c.listed.find((p) => p.toUpperCase() === id);
    if (listed ? c.scanned.includes(listed) : c.extra.includes(id)) return { checkIn: c, found: 'again' };
    if (listed) c.scanned.push(listed);
    else {
      if (c.extra.length >= CHECK_IN_EXTRA_MOST) throw refused('INVALID_STATE', said('refuse.mdp.checkInTooManyExtra', { most: CHECK_IN_EXTRA_MOST, code: c.code }));
      c.extra.push(id);
    }
    if (c.scanned.length === c.listed.length && !c.extra.length) this.finish(c, by, now, true);
    this.checkIns.set(c.checkInId, c);
    return { checkIn: c, found: listed ? 'listed' : 'extra' };
  }

  /**
   * A parcel sorted at this hub: taking it out of its bag counts it, in whichever open check-in lists it. Nothing where no
   * open check-in lists it. Never refuses: a sort is not stopped by a check-in.
   */
  sorted(mdpId: string, parcelId: string, by: FloorHand, now: number = Date.now()): BagCheckIn | undefined {
    // 2026-12-08 — a parcel a closed check-in found short or extra, sorted here since: found, and off the hub's list (part 6).
    this.foundAgain(mdpId, parcelId, now);
    const c = this.atHub.of(mdpId).find((x) => x.mdpId === mdpId && !x.closedAt && x.listed.includes(parcelId));
    if (!c || c.scanned.includes(parcelId)) return undefined;
    c.scanned.push(parcelId);
    if (c.scanned.length === c.listed.length && !c.extra.length) this.finish(c, by, now, true);
    this.checkIns.set(c.checkInId, c);
    return c;
  }

  /** Closed by the hub: what is listed and not scanned is short, recorded with what was extra. */
  close(mdpId: string, code: string, by: FloorHand, now: number = Date.now()): BagCheckIn {
    const c = this.openFor(mdpId, code);
    this.finish(c, by, now, false);
    this.checkIns.set(c.checkInId, c);
    return c;
  }

  /**
   * 2026-12-08 — THE SHORT AND EXTRA PARCELS STILL OPEN AT A HUB (hub plan part 6): of its closed check-ins, each parcel listed and
   * never scanned, or scanned and never listed, that is neither found since nor seen to by its people. The oldest check-in first.
   * `gone` says of a short parcel that the records have it away from this hub since (sent on, declared lost): settled too.
   */
  loose(mdpId: string, gone: (parcelId: string) => boolean = () => false, now: number = Date.now()): CheckInLoose[] {
    const out: CheckInLoose[] = [];
    const closed = this.atHub.of(mdpId).filter((c) => c.mdpId === mdpId && c.closedAt && kept(c, now)).sort((a, b) => a.closedAt!.localeCompare(b.closedAt!));
    for (const c of closed) {
      const settled = settledIn(c);
      for (const parcelId of c.short ?? []) if (!settled.has(parcelId.toUpperCase()) && !gone(parcelId)) out.push({ checkIn: c, parcelId, kind: 'short' });
      for (const parcelId of c.extra) if (!settled.has(parcelId.toUpperCase())) out.push({ checkIn: c, parcelId, kind: 'extra' });
    }
    return out;
  }

  /**
   * 2026-12-08 — ONE OF THE HUB'S PEOPLE SAYS A SHORT OR EXTRA PARCEL IS SEEN TO (hub plan part 6): by their name, now. Refused where
   * the check-in is not this hub's, not closed, or the parcel neither short nor extra in it. Said again, nothing more.
   */
  seeTo(mdpId: string, checkInId: string, parcelId: string, by: string, now: number = Date.now()): BagCheckIn {
    const c = this.checkIns.get(checkInId);
    const id = parcelId.trim().toUpperCase();
    const inIt = c && c.mdpId === mdpId && c.closedAt && kept(c, now) && [...(c.short ?? []), ...c.extra].find((p) => p.toUpperCase() === id);
    if (!c || !inIt) throw refused('NOT_FOUND', said('refuse.mdp.attentionNotFound', { parcelId }), { parcelId });
    if (settledIn(c).has(id)) return c;
    c.seenTo = [...(c.seenTo ?? []), { parcelId: inIt, by: by.trim() || '—', at: new Date(now).toISOString() }];
    this.checkIns.set(c.checkInId, c);
    return c;
  }

  /** A parcel sorted here: found, in each closed check-in of this hub that had it short or extra and had not settled it. */
  private foundAgain(mdpId: string, parcelId: string, now: number): void {
    const id = parcelId.toUpperCase();
    for (const c of this.atHub.of(mdpId)) {
      if (c.mdpId !== mdpId || !c.closedAt || !kept(c, now)) continue;
      const inIt = [...(c.short ?? []), ...c.extra].find((p) => p.toUpperCase() === id);
      if (!inIt || settledIn(c).has(id)) continue;
      c.found = [...(c.found ?? []), { parcelId: inIt, at: new Date(now).toISOString() }];
      this.checkIns.set(c.checkInId, c);
    }
  }

  private finish(c: BagCheckIn, by: FloorHand, now: number, complete: boolean): void {
    const hand = handOf(by);
    c.closedAt = new Date(now).toISOString();
    c.closedByName = hand.name;
    if (hand.byStaff) c.closedByStaff = true;
    c.short = c.listed.filter((p) => !c.scanned.includes(p));
    if (complete) c.complete = true;
  }

  /** Closed check-ins kept for a while, then let go; an open one is never let go. 2026-12-09 — a day at a time (ForgetByDay). */
  private forgetOld(now: number): void {
    this.letGo.run(now - CHECK_IN_KEPT_DAYS * 86_400_000, (c) => !kept(c, now));
  }
}

/** Still kept: open, or closed within CHECK_IN_KEPT_DAYS — read so to the moment, whether or not it has been let go yet (ForgetByDay). */
function kept(c: BagCheckIn, now: number): boolean {
  return !(c.closedAt && Date.parse(c.closedAt) < now - CHECK_IN_KEPT_DAYS * 86_400_000);
}

/** The parcels of a closed check-in found since or seen to, by their number in capitals. */
function settledIn(c: BagCheckIn): Set<string> {
  return new Set([...(c.found ?? []), ...(c.seenTo ?? [])].map((s) => s.parcelId.toUpperCase()));
}
