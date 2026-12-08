import { Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PersistentMap } from '../../foundation/store/persistent-map';
import type { BagClosure } from './bag-closure.types';
import { handOf, type FloorHand } from './hub-floor-shown';
import type { Tote } from './pudo.types';
import { refused } from './notice-words/refuse';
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
    const mine = [...this.checkIns.values()].filter((c) => c.mdpId === mdpId);
    const dayAgo = now - 86_400_000;
    return {
      open: mine.filter((c) => !c.closedAt).sort((a, b) => a.openedAt.localeCompare(b.openedAt)),
      closed: mine.filter((c) => c.closedAt && Date.parse(c.closedAt) >= dayAgo).sort((a, b) => b.closedAt!.localeCompare(a.closedAt!)),
    };
  }

  /** The open check-in of this hub for a bag, by its code. */
  openFor(mdpId: string, code: string): BagCheckIn {
    const c = [...this.checkIns.values()].find((x) => x.mdpId === mdpId && !x.closedAt && x.code.toUpperCase() === code.trim().toUpperCase());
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
    const c = [...this.checkIns.values()].find((x) => x.mdpId === mdpId && !x.closedAt && x.listed.includes(parcelId));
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

  private finish(c: BagCheckIn, by: FloorHand, now: number, complete: boolean): void {
    const hand = handOf(by);
    c.closedAt = new Date(now).toISOString();
    c.closedByName = hand.name;
    if (hand.byStaff) c.closedByStaff = true;
    c.short = c.listed.filter((p) => !c.scanned.includes(p));
    if (complete) c.complete = true;
  }

  /** Closed check-ins kept for a while, then let go; an open one is never let go. */
  private forgetOld(now: number): void {
    const before = now - CHECK_IN_KEPT_DAYS * 86_400_000;
    for (const c of [...this.checkIns.values()]) if (c.closedAt && Date.parse(c.closedAt) < before) this.checkIns.delete(c.checkInId);
  }
}
