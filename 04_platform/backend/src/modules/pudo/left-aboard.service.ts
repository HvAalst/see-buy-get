import { Injectable, OnApplicationBootstrap, Optional } from '@nestjs/common';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { AgentService } from './agent.service';
import { DriverService } from './driver.service';
import { bagsOvernightOf, KEPT_WHERE, type KeptWhere } from './country-checklist';
import { clockAt, clocksOfCountry, momentAt } from './fleet-clock';
import { FleetService } from './fleet.service';
import { MdpService } from './mdp.service';
import type { NoticeKey } from './notice-words/catalog';
import { refused } from './notice-words/refuse';
import { andList, at, listOf, noticeOf, said } from './notice-words/say';
import { handedAt } from './observed-at';
import { NotificationService } from './notification.service';
import { ParcelService } from './parcel.service';
import { CARGO_AFTER_SHIFT_MIN } from './pudo.config';
import { LEFT_ABOARD_REASONS, type LeftAboardReason, type LeftAboardWhy, type Tote } from './pudo.types';
import { MORNING_HOUR } from './staff-notice.types';
import { ToteService } from './tote.service';

/** 2026-12-17 — "other takes a few words": at least this many letters, so a tap on a key is not a reason. */
export const LEFT_ABOARD_WORDS_MIN = 3;
/** …and at most this many, the length of a line on a case: a reason, not a report. */
export const LEFT_ABOARD_WORDS_MAX = 200;
/** 2026-12-17 (round 6) — the two clocks (the phone's, ours) may differ by this much before work is said to come after a shift's end. */
export const WORK_GRACE_MS = 60_000;

/** Where a bag goes next: a shop or a hub of ours, with the account told on its bell and the country whose clock it keeps. */
export interface LeftAboardPlace {
  kind: 'shop' | 'hub';
  id: string;
  name: string;
  did?: string;
  country?: string;
}

/** One bag kept aboard when its driver's shift ended: why, when, where it goes, and from when staff are told while it is still aboard. */
export interface LeftAboardRecord {
  toteId: string;
  code: string;
  driverDid: string;
  assignmentId: string;
  endedAt: string;
  why: LeftAboardWhy;
  /** The driver's own words for another reason: read by SeeBuyGet staff on the case, never on a parcel's steps or a bell. */
  words?: string;
  /** Claimed on a road route (Tote.roadClaimedOn): a run over several days, not chased before its planned arrival. */
  severalDays?: boolean;
  /** The earliest time any of its parcels is due (as re-planned, else as promised): a run over several days is chased from then. */
  plannedArrival?: string;
  /** From when it is a line for staff, if still aboard and its driver not on a shift again. */
  chaseFrom: string;
  next?: LeftAboardPlace;
  parcels: number;
  /** 2026-12-18 (L97) — where the driver said it is kept overnight, where the country asks it: read by staff and the fleet office only. */
  keptWhere?: KeptWhere;
}

/** How far back a driver's shifts ended with bags aboard are counted for the people who read their record. */
export const LEFT_ABOARD_PATTERN_DAYS = 30;

/** 2026-12-17 (round 5) — one shift that ended with bags aboard: whose, when, why, how many bags. Kept for the pattern window alone. */
export interface LeftAboardShift {
  assignmentId: string;
  driverDid: string;
  endedAt: string;
  why: LeftAboardWhy;
  bags: number;
  /** 2026-12-18 (L97) — where they were kept overnight, where the country asks it. */
  keptWhere?: KeptWhere;
}

/** A driver's shifts in the last LEFT_ABOARD_PATTERN_DAYS days that ended with bags aboard: how many, and by which reason. No score. */
export interface LeftAboardPattern {
  days: number;
  shifts: number;
  reasons: Partial<Record<LeftAboardWhy, number>>;
  /** 2026-12-18 (L97) — where the bags were kept overnight, by place, where the driver was asked: absent where never asked. */
  kept?: Partial<Record<KeptWhere, number>>;
}

/** A bag kept aboard, as the console's case lists it. */
export interface LeftAboardRow {
  code: string;
  why: LeftAboardWhy;
  words?: string;
  endedAt: string;
  chaseFrom: string;
  severalDays?: boolean;
  plannedArrival?: string;
  next?: string;
  nextKind?: 'shop' | 'hub';
  parcels: number;
  /** 2026-12-18 (L97) — where the driver said it is kept overnight (where the country asks it). */
  keptWhere?: KeptWhere;
}

/**
 * 2026-12-17 — BAGS KEPT ABOARD WHEN A SHIFT ENDS (E13, the owner: "answer b, allowed with a reason").
 *
 * A driver may end a shift with bags of parcels still aboard, saying why in one tap: a run over several days, a breakdown, the hub or
 * shop was closed, or another reason in a few words. Without a reason the end is refused in words before anything ends (the driver's
 * door asks it first: SbgController.endSession). No bag aboard: nothing is asked. Staff standing in end it with no reason asked, and
 * every other way a shift ends (staff stopping a driver, a paper running out, a driver leaving a fleet) records the bags too, as kept
 * aboard when the shift was ended for the driver.
 *
 * Then, for every bag: a step on each of its parcels' trail with why (ParcelService.noteLeftAboard; its status and custody stay as they
 * were — the driver still answers for it); its next shop or hub told on its bell, once, opening where the bag is expected (a hub's
 * Coming in on its start screen, a shop's Receive a bag). The receiver of a parcel is never texted.
 *
 * And the carriers' practice: a load left aboard overnight on a local run is chased the next morning. A bag still aboard at the morning
 * hour (MORNING_HOUR, on the clock of the country it goes to) after the shift ended, its driver not on a shift again, is a line for
 * operations staff (the Cargo_After_Shift case, MonitorService.cargoAfterShift: the console's cases, where bags waiting are listed, and
 * the staff notice of cases). A bag claimed on a road route — the network's run over several days — is not chased until its planned
 * arrival passes. A shift ended with no reason given (by staff, or for the driver) is chased as it always was, CARGO_AFTER_SHIFT_MIN after.
 */
@Injectable()
export class LeftAboardService implements OnApplicationBootstrap {
  /** The latest time each bag was kept aboard, by the bag: what the console, the hub's list and the morning line read. */
  private readonly kept = new PersistentMap<string, LeftAboardRecord>('bags-left-aboard');
  /**
   * 2026-12-17 (round 5) — each shift ended with bags aboard, by the shift: a bag's own record above is overwritten when it is kept
   * aboard again, so the count of a driver's shifts needs its own line. Older than the pattern window (and a day): forgotten on write.
   */
  private readonly shifts = new PersistentMap<string, LeftAboardShift>('bags-left-aboard-shifts');
  /**
   * 2026-12-17 (round 6) — a driver's shifts, found without reading every driver's: the fleet office's list reads the count of each
   * of its drivers, and a full read per driver grew with the network (the practice: a lookup by the key it is asked by).
   */
  private readonly shiftsOf = this.shifts.indexBy('driver', (s) => s.driverDid);
  /** …and a shift's bags kept aboard, by the shift: "recorded already?" is asked at every shift's end, never by reading every bag. */
  private readonly keptOfShift = this.kept.indexBy('shift', (r) => r.assignmentId);
  /** When every driver's shifts past the window were last forgotten: at most once an hour, not on every write. */
  private sweptAt = 0;

  constructor(
    private readonly totes: ToteService,
    private readonly parcels: ParcelService,
    private readonly fleet: FleetService,
    private readonly drivers: DriverService,
    private readonly agents: AgentService,
    private readonly mdps: MdpService,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly events?: EventBus,
  ) {
    // The hub's Coming in says a bag on its way is kept aboard overnight, and why.
    this.mdps.registerLeftAboard((toteId) => {
      const r = this.current(toteId);
      return r ? { why: r.why, at: r.endedAt } : undefined;
    });
  }

  /**
   * Every other way a shift ends records its bags too: a stop by staff, a lapsed paper, a driver leaving a fleet. Looked at once the
   * door that ended it has written its own record (it writes before this runs), so a shift's bags are recorded once.
   */
  onApplicationBootstrap(): void {
    this.events?.subscribe<{ assignmentId?: string; driverDid?: string }>(GlosEvent.Pudo.DriverUncoupled, (e) => {
      const { assignmentId, driverDid } = e.payload ?? {};
      if (!assignmentId || !driverDid) return;
      queueMicrotask(() => {
        try {
          if (this.recordedFor(assignmentId)) return;
          const a = this.fleet.get(assignmentId);
          if (a.endedAt) this.record(driverDid, { assignmentId, endedAt: a.endedAt }, { why: 'system' });
        } catch {
          /* a shift nobody can find any more records nothing */
        }
      });
    });
  }

  /** The bags on this driver's vehicle now: scanned aboard, carried by them. */
  aboard(driverDid: string): Tote[] {
    return this.totes.heldBy(driverDid).filter((t) => t.status === 'in_transit' && (t.carriedBy ?? t.claimedBy) === driverDid && t.parcels.length > 0);
  }

  /**
   * THE DRIVER'S DOOR ASKS WHY, BEFORE ANYTHING ENDS: bags aboard and no reason — refused in words, with the bags; "another reason" with
   * fewer than a few words — refused. No bag aboard: nothing is asked, whatever was sent.
   */
  assertReason(driverDid: string, reason?: string, words?: string, keptWhere?: string): void {
    const bags = this.aboard(driverDid);
    if (!bags.length) return;
    // 2026-12-18 (L97) — WHERE THE COUNTRY DOES NOT ALLOW BAGS ABOARD OVERNIGHT: refused, with the bags and what to do (hand them in at a hub
    // or a shop), whatever reason was given — an end kept on a phone with no signal and sent later comes through this same door.
    const rule = bagsOvernightOf(this.countryOf(driverDid));
    if (!rule.allowed) throw refused('INVALID_STATE', said('refuse.leftAboard.notAllowed', { count: bags.length, bags: listOf(bags.map((b) => b.code)) }), { field: 'bagsOvernight', count: bags.length, bags: bags.map((b) => b.code) });
    if (!reason || !(LEFT_ABOARD_REASONS as readonly string[]).includes(reason)) {
      // 2026-12-17 (round 5) — with the count the server found: an app that believed nothing aboard asks why in the same sheet, with this number.
      throw refused('FIELD_REQUIRED', said('refuse.leftAboard.reasonNeeded', { count: bags.length, bags: listOf(bags.map((b) => b.code)) }), { field: 'leftAboard', count: bags.length, bags: bags.map((b) => b.code) });
    }
    if (reason === 'other' && (words ?? '').trim().length < LEFT_ABOARD_WORDS_MIN) throw refused('FIELD_REQUIRED', said('refuse.leftAboard.otherNeedsWords'), { field: 'leftAboardNote' });
    // 2026-12-18 (L97) — and where it asks, where they are kept overnight: one of the places, or refused in words before anything ends.
    if (rule.askWhereKept && !(KEPT_WHERE as readonly string[]).includes(keptWhere ?? '')) throw refused('FIELD_REQUIRED', said('refuse.leftAboard.whereKept'), { field: 'keptWhere' });
  }

  /** 2026-12-18 — the country whose rule for bags kept aboard overnight holds for this driver: where they work. */
  private countryOf(driverDid: string): string | undefined {
    try {
      return this.drivers.countryOfWork(driverDid);
    } catch {
      return undefined;
    }
  }

  /** 2026-12-18 (L97) — where the bags are kept, kept only where the country asks it (and only a place it knows). */
  private keptWhereOf(driverDid: string, keptWhere: string | undefined): KeptWhere | undefined {
    if (!bagsOvernightOf(this.countryOf(driverDid)).askWhereKept) return undefined;
    return (KEPT_WHERE as readonly string[]).includes(keptWhere ?? '') ? (keptWhere as KeptWhere) : undefined;
  }

  /**
   * 2026-12-17 (round 6, E13) — A SHIFT END DATED BEFORE WORK THE DRIVER DID AFTER IT IS NOT APPLIED (the practice: a deferred write is
   * not applied over later contrary facts). A shift ended on the phone with no signal, refused when it was sent (bags aboard, no reason),
   * goes on at the server; when the driver later sends it again with the reason, it would end the shift at the phone's moment — before
   * the loads they took, the bags they handed on, the parcels scanned onto them since. Refused in words before anything ends, with when
   * they worked: the Driver app then offers to end the shift now. The moment the end would be dated is the one the door dates it by
   * (handedAt: never before the shift began or the phone was last heard from); a position heard is not work. A minute's grace for the
   * two clocks. No moment from the phone (ended now): nothing to ask.
   */
  assertNotWorkedSince(driverDid: string, observedAt: string | undefined, loadActedSince?: (since: number) => string | undefined, now: number = Date.now()): void {
    if (!observedAt) return;
    const shift = this.fleet.activeForDriver(driverDid);
    if (!shift) return; // not on a shift: the door says so itself
    const since = Date.parse(handedAt(observedAt, now, [shift.startedAt, shift.lastLocatedAt]).at) + WORK_GRACE_MS;
    if (since >= now) return;
    const driver = this.drivers.find(driverDid);
    const acts = [
      this.parcels.riderActedSince([driverDid, ...(driver?.badgeId ? [driver.badgeId] : [])], since),
      ...this.totes.heldBy(driverDid).map((t) => (t.claimedAt && Date.parse(t.claimedAt) > since ? t.claimedAt : undefined)),
      loadActedSince?.(since),
    ].filter((x): x is string => Boolean(x));
    if (!acts.length) return;
    const first = acts.reduce((a, b) => (Date.parse(a) <= Date.parse(b) ? a : b));
    // Said on the clock of the country they work in, as their shift's other times are.
    let country: string | undefined;
    try {
      country = this.drivers.countryOfWork(driverDid);
    } catch {
      country = undefined;
    }
    const zone = clocksOfCountry(country, Date.parse(first))[0] ?? 'UTC';
    throw refused('INVALID_STATE', said('refuse.leftAboard.workedSince', { time: at(clockAt(Date.parse(first), zone).clock, first, zone) }), { field: 'observedAt', workedAt: first });
  }

  /**
   * THE BAGS KEPT ABOARD AS A SHIFT ENDED, written once for the shift: each parcel's step, the bag's record, its next place told. The
   * bags it recorded (none where nothing was aboard, or the shift was recorded already).
   */
  record(driverDid: string, shift: { assignmentId: string; endedAt: string }, given: { why: LeftAboardWhy; words?: string; keptWhere?: string }, now: number = Date.now()): LeftAboardRecord[] {
    if (this.recordedFor(shift.assignmentId)) return [];
    const bags = this.aboard(driverDid);
    if (!bags.length) return [];
    const driver = this.drivers.find(driverDid);
    const by = given.why === 'staff' ? 'SeeBuyGet staff' : given.why === 'system' ? 'SeeBuyGet' : (driver?.displayName ?? driver?.badgeId ?? 'driver');
    const words = given.why === 'other' ? given.words?.trim().slice(0, LEFT_ABOARD_WORDS_MAX) || undefined : undefined;
    const note = said('scanNote.leftAboard', { reason: said(`leftAboard.reason.${given.why}` as NoticeKey) });
    // Never on the parcel's step (its tracking): kept on the bag's record and the shift's line, for staff and the fleet office.
    const keptWhere = given.why === 'staff' || given.why === 'system' ? undefined : this.keptWhereOf(driverDid, given.keptWhere);
    const out: LeftAboardRecord[] = [];
    for (const bag of bags) {
      const next = this.nextOf(bag);
      const plannedArrival = this.plannedArrivalOf(bag);
      const severalDays = Boolean(bag.roadClaimedOn);
      const record: LeftAboardRecord = {
        toteId: bag.toteId,
        code: bag.code,
        driverDid,
        assignmentId: shift.assignmentId,
        endedAt: shift.endedAt,
        why: given.why,
        ...(words ? { words } : {}),
        ...(severalDays ? { severalDays } : {}),
        ...(plannedArrival ? { plannedArrival } : {}),
        chaseFrom: new Date(this.chaseFrom(given.why, shift.endedAt, next?.country, severalDays ? plannedArrival : undefined)).toISOString(),
        ...(next ? { next } : {}),
        parcels: bag.parcels.length,
        ...(keptWhere ? { keptWhere } : {}),
      };
      this.parcels.noteLeftAboard(bag.parcels, by, note, given.why, shift.endedAt);
      this.kept.set(bag.toteId, record);
      out.push(record);
    }
    this.noteShift({ assignmentId: shift.assignmentId, driverDid, endedAt: shift.endedAt, why: given.why, bags: out.length, ...(keptWhere ? { keptWhere } : {}) }, now);
    // 2026-12-18 — and on the shift itself, for its download (shift-export.ts): why and how many, never the driver's own words.
    this.fleet.noteLeftAboard?.(shift.assignmentId, { why: given.why, bags: out.length });
    this.tellPlaces(out, driver?.displayName ?? driver?.badgeId ?? '', now);
    return out;
  }

  /**
   * 2026-12-17 (round 5) — A DRIVER'S SHIFTS ENDED WITH BAGS ABOARD, the last LEFT_ABOARD_PATTERN_DAYS days: how many, and by which
   * reason. Shown to SeeBuyGet staff on the case and to the driver's fleet office beside the driver; a plain count, no score and nothing
   * done by itself (the carriers' practice: a pattern is shown to a person who decides).
   */
  patternOf(driverDid: string, now: number = Date.now()): LeftAboardPattern {
    const since = now - LEFT_ABOARD_PATTERN_DAYS * 86_400_000;
    const reasons: Partial<Record<LeftAboardWhy, number>> = {};
    const kept: Partial<Record<KeptWhere, number>> = {};
    let shifts = 0;
    for (const s of this.shiftsOf.of(driverDid)) {
      if (Date.parse(s.endedAt) < since) continue;
      shifts += 1;
      reasons[s.why] = (reasons[s.why] ?? 0) + 1;
      if (s.keptWhere) kept[s.keptWhere] = (kept[s.keptWhere] ?? 0) + 1;
    }
    return { days: LEFT_ABOARD_PATTERN_DAYS, shifts, reasons, ...(Object.keys(kept).length ? { kept } : {}) };
  }

  /** The same, for a case named after a driver by their pass or their account; nothing for a subject that names no driver. */
  patternOfSubject(subject: string, now: number = Date.now()): LeftAboardPattern | undefined {
    const did = subject.startsWith('did:') ? subject : this.drivers.byBadge(subject)?.did;
    return did ? this.patternOf(did, now) : undefined;
  }

  /**
   * The shift written, and the ones past the window (and a day) forgotten: kept no longer than the count reads them. This driver's at
   * once (read through their own index); every driver's at most once an hour, so a driver who stopped driving is forgotten too.
   */
  private noteShift(s: LeftAboardShift, now: number): void {
    this.shifts.set(s.assignmentId, s);
    const before = now - (LEFT_ABOARD_PATTERN_DAYS + 1) * 86_400_000;
    const old = (x: LeftAboardShift) => Date.parse(x.endedAt) < before;
    for (const x of this.shiftsOf.of(s.driverDid)) if (old(x)) this.shifts.delete(x.assignmentId);
    if (now - this.sweptAt < 3_600_000) return;
    this.sweptAt = now;
    for (const [id, x] of [...this.shifts.entries()]) if (old(x)) this.shifts.delete(id);
  }

  /** The bag's record while it is still aboard with the driver who kept it there; else nothing (it has moved on since). */
  current(toteId: string): LeftAboardRecord | undefined {
    const r = this.kept.get(toteId);
    if (!r) return undefined;
    const bag = this.totes.byIdMaybe(toteId);
    if (!bag || bag.status !== 'in_transit' || (bag.carriedBy ?? bag.claimedBy) !== r.driverDid || !bag.parcels.length) return undefined;
    return r;
  }

  /** The console's case of a driver's day ended with cargo aboard (by their pass, or their account): the bags they kept aboard. */
  rowsOf(subject: string): LeftAboardRow[] {
    const did = subject.startsWith('did:') ? subject : this.drivers.byBadge(subject)?.did;
    if (!did) return [];
    return this.aboard(did)
      .map((t) => this.current(t.toteId))
      .filter((r): r is LeftAboardRecord => Boolean(r))
      .map((r) => ({
        code: r.code,
        why: r.why,
        ...(r.words ? { words: r.words } : {}),
        endedAt: r.endedAt,
        chaseFrom: r.chaseFrom,
        ...(r.severalDays ? { severalDays: true } : {}),
        ...(r.plannedArrival ? { plannedArrival: r.plannedArrival } : {}),
        ...(r.next ? { next: r.next.name, nextKind: r.next.kind } : {}),
        parcels: r.parcels,
        ...(r.keptWhere ? { keptWhere: r.keptWhere } : {}),
      }));
  }

  /**
   * FROM WHEN STAFF ARE TOLD: a reason the driver gave — the morning hour after the shift ended on the clock of the country the bag goes
   * to (a shift ended after midnight and before that hour: that same morning), or a run over several days' planned arrival where later.
   * No reason given (staff, or for the driver): as every day's end with cargo aboard always was, CARGO_AFTER_SHIFT_MIN after.
   */
  chaseFrom(why: LeftAboardWhy, endedAt: string, country: string | undefined, plannedArrival?: string): number {
    const ended = Date.parse(endedAt);
    if (why === 'staff' || why === 'system') return ended + CARGO_AFTER_SHIFT_MIN * 60_000;
    const morning = nextMorning(ended, clocksOfCountry(country, ended)[0] ?? 'UTC');
    const arrival = plannedArrival ? Date.parse(plannedArrival) : NaN;
    return Number.isFinite(arrival) && arrival > morning ? arrival : morning;
  }

  /**
   * 2026-12-18 — WHETHER A BAG KEPT ABOARD AS THIS SHIFT ENDED IS ABOARD STILL (shift-keeping.service.ts): such a shift is kept past its
   * twelve months until the bag has moved on.
   */
  stillAboardOn(assignmentId: string): boolean {
    return this.keptOfShift.of(assignmentId).some((r) => this.current(r.toteId)?.assignmentId === assignmentId);
  }

  /**
   * 2026-12-18 — A SHIFT'S DETAILS DELETED (shift-keeping.service.ts): its line in the count, and the record of each bag kept aboard as it
   * ended — the driver's own words with it — once that bag has moved on. A bag still aboard is never forgotten here.
   */
  forgetShift(assignmentId: string): void {
    this.shifts.delete(assignmentId);
    for (const r of [...this.keptOfShift.of(assignmentId)]) if (r.assignmentId === assignmentId && !this.current(r.toteId)) this.kept.delete(r.toteId);
  }

  private recordedFor(assignmentId: string): boolean {
    return this.shifts.has(assignmentId) || this.keptOfShift.one(assignmentId) !== undefined;
  }

  /** The shop or hub the bag goes to next: the hub it is driven to, else the place it is addressed to. 2027-01-01 — the stop desk says it too. */
  nextOf(bag: Tote): LeftAboardPlace | undefined {
    const id = bag.toHubId ?? bag.destinationNodeId;
    if (!id) return undefined;
    const hub = this.mdps.find(id);
    if (hub) return { kind: 'hub', id: hub.mdpId, name: hub.name, ...(hub.did ? { did: hub.did } : {}), country: this.mdps.countryOf(hub) };
    const shop = this.agents.find(id);
    if (shop) return { kind: 'shop', id: shop.did, name: shop.shopName, did: shop.did, country: this.agents.countryOf(shop) };
    return undefined;
  }

  /** The earliest time any parcel in it is due: as re-planned, else as promised. */
  private plannedArrivalOf(bag: Tote): string | undefined {
    let first: number | undefined;
    for (const id of bag.parcels) {
      let due: number;
      try {
        const plan = this.parcels.get(id).plan;
        due = Date.parse(plan?.expectedAt ?? plan?.pickupReadyAt ?? '');
      } catch {
        continue;
      }
      if (Number.isFinite(due) && (first === undefined || due < first)) first = due;
    }
    return first === undefined ? undefined : new Date(first).toISOString();
  }

  /** Each next place told once, on its bell, of its bags kept aboard: opening where they are expected. */
  private tellPlaces(records: LeftAboardRecord[], driver: string, now: number): void {
    if (!this.notifications) return;
    const byPlace = new Map<string, { place: LeftAboardPlace; bags: LeftAboardRecord[] }>();
    for (const r of records) {
      if (!r.next?.did) continue;
      const entry = byPlace.get(r.next.did) ?? { place: r.next, bags: [] };
      entry.bags.push(r);
      byPlace.set(r.next.did, entry);
    }
    for (const { place, bags } of byPlace.values()) {
      const why = [...new Set(bags.map((b) => b.why))];
      void this.notifications
        .notify(place.did!, {
          kind: 'bag_left_aboard',
          ...noticeOf(
            said('leftAboard.place.title', { count: bags.length }),
            // 2027-01-01 — a driver staff stopped drives no later shift: it comes another way, and nobody but the driver is told of the stop.
            why.every((w) => w === 'staff')
              ? said('leftAboard.place.staffBody', { count: bags.length, bags: andList(bags.map((b) => b.code)) })
              : said('leftAboard.place.body', { driver, count: bags.length, bags: andList(bags.map((b) => b.code)), reason: andList(why.map((w) => said(`leftAboard.reason.${w}` as NoticeKey))) }),
          ),
          // A hub: its start screen, where Coming in lists the bag kept aboard. A shop: Receive a bag, where it is scanned in when it comes.
          link: place.kind === 'hub' ? '/?go=home' : '/?go=receivebag',
          tag: `left-aboard:${place.id}:${bags[0].assignmentId}`,
          data: { codes: bags.map((b) => b.code), at: new Date(now).toISOString() },
        })
        .catch(() => undefined);
    }
  }
}

/** The morning hour after a moment, on a clock: that day's where it is before the hour, else the next day's. */
export function nextMorning(at: number, zone: string): number {
  const here = clockAt(at, zone);
  const day = here.minutes < MORNING_HOUR * 60 ? here.day : new Date(Date.parse(`${here.day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  return momentAt(day, MORNING_HOUR * 60, zone);
}

export type { LeftAboardReason };
