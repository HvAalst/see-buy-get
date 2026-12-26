import { loadsAboard } from './vehicle-manifest.service';
import { Injectable, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { allOrNothing, PersistentMap } from '../../foundation/store/persistent-map';
import { DepartureService } from './departure.service';
import { DispatchService } from './dispatch.service';
import { DriverService } from './driver.service';
import { clockAt } from './fleet-clock';
import { FleetManagerService } from './fleet-manager.service';
import { FleetService } from './fleet.service';
import { Vehicle } from './fleet.types';
import { MediaService } from './media.service';
import { dayWords } from './upkeep-words';
import { VehicleService } from './vehicle.service';
import { BreakdownCause, BreakdownHandover, BreakdownLoad, BreakdownTaker, BreakdownToTakeOver, TakeOverResult, VehicleBreakdown } from './vehicle-care.types';
import { whenSeen } from './observed-at';
import { ToteService } from './tote.service';
import { ParcelService } from './parcel.service';
import { WalletGateService } from './wallet-gate.service';
import { roadPartAt } from './pricing';
import { haversineKm } from './geo';
import { kmSaid, nearProblem, positionAtAct, type HandoverPositionDto } from './handover-position';
import { THE_COURIER } from './notice-words/system-words';
import { refused } from './notice-words/refuse';
import { at as momentShown, listOf, said, type Said } from './notice-words/say';
import type { NoticeKey } from './notice-words/catalog';
import { badgePicture } from './badge-picture';
import { HANDOVER_UNCONFIRMED_ENDS_DAYS, HANDOVER_UNCONFIRMED_H } from './pudo.config';

/**
 * How near a courier on a shift must be to be told another courier broke down with bags and parcels to take over, and
 * to see it among theirs to take: a ride across town, not across the country.
 */
export const TAKEOVER_NEAR_KM = 25;

/** What broke, as the line every refusal, notice and screen says. */
export const CAUSE_WORDS: Record<BreakdownCause, string> = {
  engine: 'Engine',
  tyre: 'A tyre',
  electrical: 'Electrics',
  brakes: 'Brakes',
  fuel: 'Fuel',
  accident: 'An accident',
  other: 'Something else',
};

/** How long a resolved breakdown stays on the vehicle's sheet. */
const RESOLVED_SHOWN_DAYS = 30;

/**
 * 2026-12-04 — how fresh the broken-down driver's own phone position must be to measure a taker from: that phone stays
 * with the vehicle, and is asked every few minutes while the shift runs.
 */
export const GIVER_FRESH_MS = 10 * 60_000;

/**
 * 2026-12-09 — how long the badge the driver handing over read stays the one that may take their loads over (F7): the two of them
 * at the vehicle together, the one taking over typing or scanning the other's code next. Longer, and it is read again.
 */
export const BADGE_READ_FOR_MS = 15 * 60_000;

/** 2026-12-09 — who the driver handing over read, as their own phone shows it (F7): never kept on a phone. */
export interface TakersBadge {
  badgeId: string;
  takerDid: string;
  name: string;
  plate?: string;
  photo?: string;
  /** When the driver handing over said it is them: from then the badge's driver may take the loads over. */
  readAt?: string;
  /** 2026-12-09 — the office had moved the loads to this driver already: the read is the hand at the meeting, nothing to take over. */
  office?: true;
}

/**
 * 2026-12-09 — LOADS THE OFFICE MOVED, WAITING FOR THE HAND AT THE MEETING (F7): who hands, to whom, when, in which vehicle and
 * which loads, when the driver handing over read the named driver's badge, and whether the office was told it was not read
 * (w4-console 1). A record from before the vehicle and the loads were kept has neither.
 *
 * 2026-12-09 (w4-console gap 3) — ONE RECORD PER HAND-OVER, kept under `breakdownId|at`: a second office hand-over on the same
 * breakdown no longer replaces the first, so each is read, escalated and shown on its own.
 *
 * 2026-12-09 (w4-console round 3) — found by breakdown and by the driver handing over through indexes, never by reading them all;
 * CONFIRMED BY PHONE (`phoned`) when the fleet's office says so, as its own kind of proof; and archived 60 days after it was
 * closed (meetingClosedAt). Production starts from zero, so every record names its breakdown: none kept the earlier way is read.
 */
export interface OfficeMeeting {
  breakdownId: string;
  giverDid: string;
  takerDid: string;
  takerName: string;
  at: string;
  readAt?: string;
  toVehicleId?: string;
  /** `kind:id` of each load the office moved. */
  loads?: string[];
  /** Looked at once HANDOVER_UNCONFIRMED_H after it: whether the office was told — once, whatever comes after. */
  looked?: { at: string; told: boolean };
  /**
   * 2026-12-09 (w4-console round 3) — the fleet's office said it was confirmed by phone (a manual word that leaves a trail): when,
   * and which of its members — the fleet's own record. Never staff: they are refused at the door.
   */
  phoned?: { at: string; by: string; byDid?: string };
  /**
   * 2026-12-09 (w4-console round 4) — the office was told and nobody confirmed it since: CLOSED UNCONFIRMED, HANDOVER_UNCONFIRMED_ENDS_DAYS
   * after it was made or when its breakdown ended, whichever came first (common practice: an open item has an end). Nothing waits
   * on it from then; the sheet says it was never confirmed, and when it was closed.
   */
  ended?: { at: string; why: 'breakdown_ended' | 'unconfirmed_too_long' };
}

/**
 * 2026-12-09 (w4-console round 3) — WHEN AN OFFICE HAND-OVER'S RECORD IS CLOSED, for the archive (as parcels, loads and notices are,
 * GLOS_ARCHIVE_DAYS after): its badge read at the meeting, its confirmation by phone, or the look two hours on that found its loads
 * moved on (they met). (Round 4) One the office was told of closes too, unconfirmed (`ended`): 30 days on, or when its breakdown
 * ends. Only one still waiting within that stays in memory, where the sheet and the sweep read it.
 */
export function meetingClosedAt(m: Pick<OfficeMeeting, 'readAt' | 'phoned' | 'looked' | 'ended'>): number | undefined {
  const at = m.readAt ?? m.phoned?.at ?? m.ended?.at ?? (m.looked && !m.looked.told ? m.looked.at : undefined);
  const t = at ? Date.parse(at) : NaN;
  return Number.isFinite(t) ? t : undefined;
}

/** 2026-12-09 — the key an office hand-over's record is kept under: its breakdown and its moment (gap 3). */
const meetingKey = (m: Pick<OfficeMeeting, 'breakdownId' | 'at'>): string => `${m.breakdownId}|${m.at}`;

/** 2026-12-09 (w4-console round 4) — the office was told of it two hours on, and nothing has closed it since: read, phoned or ended. */
const toldAndOpen = (m: OfficeMeeting): boolean => Boolean(m.looked?.told) && !m.readAt && !m.phoned && !m.ended;

/** 2026-12-09 — an office hand-over not confirmed at the meeting two hours on, for the office's bell (NotificationDispatcher). */
export interface HandoverUnconfirmed {
  fleetDid: string;
  breakdownId: string;
  /** 2026-12-09 (gap 4) — the driver the loads were with, reminded in their own bell to read the badge when they meet. */
  giverDid: string;
  /** The vehicle that broke down: its upkeep sheet is where the hand-over is. */
  vehicleId: string;
  plate: string;
  /** The driver the loads were with; none known, "the driver". */
  giverName?: string;
  takerName: string;
  /** When the office moved them: "16 Oct 2026 at 14:05" on the fleet's clock, the moment, and that clock. */
  when: string;
  at: string;
  zone?: string;
  /**
   * 2026-12-10 (w4-console round 5) — its breakdown had already ended when it was told, so it closed in the same step: the driver is
   * not reminded to read a badge for it (they are told it closed instead, HandoverClosedUnconfirmed).
   */
  closedNow?: boolean;
}

/**
 * 2026-12-10 (w4-console round 5) — an office hand-over the office was told of closed unconfirmed: the driver the loads were with and
 * the fleet's office are told, quietly (in the bell, no ring) — the driver that nothing waits for them to read, the office why.
 */
export interface HandoverClosedUnconfirmed {
  fleetDid?: string;
  giverDid: string;
  breakdownId: string;
  vehicleId: string;
  plate: string;
  takerName: string;
  why: 'breakdown_ended' | 'unconfirmed_too_long';
  /** How many days an unconfirmed one is kept open (HANDOVER_UNCONFIRMED_ENDS_DAYS), for the office's words. */
  days: number;
  at: string;
  /** 2026-12-10 (round 6) — closed as the office was told: its "not confirmed" notice said so, so it gets no second line. */
  officeToldAlready?: boolean;
}

/**
 * 2026-12-09 (w4-console round 4) — the fleet's office confirmed an office hand-over by phone: the driver the loads were with is told,
 * quietly (in the bell, no ring), that no badge waits to be read for it (NotificationDispatcher).
 */
export interface HandoverConfirmedByPhone {
  /** 2026-12-10 (round 7) — the fleet's office: its unread "not yet confirmed" notice for this hand-over gives way to the word. */
  fleetDid?: string;
  giverDid: string;
  breakdownId: string;
  vehicleId: string;
  plate: string;
  takerName: string;
  at: string;
}

/** Of the places the loads may be, the one nearest the phone's reading — or the first, with no reading. */
function nearestTo(given: HandoverPositionDto | undefined, places: Array<{ lat: number; lng: number }>): { lat: number; lng: number } | undefined {
  if (!places.length) return undefined;
  if (!given || given.none || !Number.isFinite(given.lat) || !Number.isFinite(given.lng)) return places[0];
  const here = { lat: given.lat!, lng: given.lng! };
  return places.reduce((best, p) => (haversineKm(here, p) < haversineKm(here, best) ? p : best));
}

/** One party to tell about a load on a broken-down vehicle — never by the vehicle's plate. */
export interface BreakdownTell {
  shipperDid: string;
  kind: 'freight' | 'booking';
  /** The order's code, or the booking's description. */
  label: string;
  state: 'aboard' | 'to_collect';
  /** The run, for a booking. */
  lineName?: string;
  departureId?: string;
  freightId?: string;
}

/** A breakdown reported, for the notices (NotificationDispatcher). */
export interface VehicleBrokeDown {
  fleetDid?: string;
  /** Who carries the goods, as their shippers know them: the fleet, or the courier. */
  carrier: string;
  plate: string;
  breakdown: VehicleBreakdown;
  /** "16 Oct 2026 at 14:05", on the fleet's clock. */
  when: string;
  /** 2026-11-27 — that clock (an IANA zone), so each language writes the moment its own way on it. */
  zone?: string;
  tell: BreakdownTell[];
  /**
   * A courier's vehicle broke down with bags or parcels aboard: the couriers on a shift near it, told so one of them can
   * come and take them over — and what there is to take.
   */
  nearby?: Array<{ driverDid: string; km: number }>;
  toTakeOver?: { bags: number; parcels: number };
}

/**
 * A breakdown's loads taken over, for the notices: the office, the two drivers, and the shippers of what moved. No fleet
 * where a courier's bags and parcels went on with another courier.
 */
export interface VehicleLoadsHandedOver {
  fleetDid?: string;
  /** Loads moved while aboard, and runs that went on: their notes are frozen with the reload on them. */
  reloadedFreightIds: string[];
  reloadedDepartureIds: string[];
  carrier: string;
  fromPlate: string;
  /** 2026-12-09 (w4-console gap 1) — the vehicle that broke down: the office's notice opens its upkeep sheet in one tap. */
  fromVehicleId: string;
  breakdownId: string;
  /** The driver the loads were with, and the driver and truck that took them. */
  fromDriverDid: string;
  toDriverDid: string;
  toVehicleId: string;
  fromDriverName?: string;
  handover: BreakdownHandover;
  tell: BreakdownTell[];
}

/**
 * A load as a breakdown reads it: what to tell about it, and what it weighs. A bag, or a parcel a shop handed the driver,
 * has no shipper to tell here — its receiver hears by the parcel's own running-late rule — and moves the same way.
 */
type Load = Omit<BreakdownTell, 'kind' | 'shipperDid'> & { kind: BreakdownLoad['kind']; id: string; shipperDid?: string; weightKg: number };

/** What of a breakdown's loads a courier takes over from another courier: bags and loose parcels. A load stays with its carrier. */
const ROAD_GOODS: ReadonlySet<BreakdownLoad['kind']> = new Set(['bag', 'parcel']);

/** A breakdown resolved, for the notices: the driver who reported it, and the shippers of what is still aboard. */
export interface VehicleBreakdownResolved {
  fleetDid?: string;
  carrier: string;
  plate: string;
  breakdown: VehicleBreakdown;
  tell: BreakdownTell[];
}

/**
 * A VEHICLE BROKEN DOWN ON THE ROAD. A defect is something wrong with a vehicle that can still be driven to the yard,
 * or not; a breakdown is a vehicle that has STOPPED, somewhere, with a driver beside it and perhaps goods aboard. So it
 * is told at once, with where: to the office, and to the shippers of every load aboard it or on its way to be collected
 * by it — never by the plate, which a shipper is not shown. Today's planned orders that were waiting for it are held, so
 * the plan does not send it another trip, and the office plans the day again. Until the office says how it ended — back
 * on the road, or into the workshop — it is off the road through the same gate as every other reason.
 *
 * Parcels and bags are not told here: a parcel that will be late is told by its own rule, and a receiver is never
 * texted. What was aboard is kept on the breakdown as it was at that moment, so the next word to the shippers goes to
 * the same people.
 */
@Injectable()
export class VehicleBreakdownService {
  private readonly breakdowns = new PersistentMap<string, VehicleBreakdown & { photoRef?: string }>('vehicle-breakdowns');
  /**
   * 2026-12-09 — THE BADGE THE DRIVER HANDING OVER READ, by breakdown (F7): whose, when. Kept apart from the breakdown, so nothing
   * of it is ever in a breakdown anybody reads. Spent by the take-over it allowed.
   */
  private readonly badgeReads = new PersistentMap<string, { takerDid: string; at: string }>('breakdown-badge-reads');
  /**
   * 2026-12-09 — LOADS THE OFFICE MOVED, WAITING FOR THE HAND AT THE MEETING (F7, the coordinator: "the giver reads the taker's
   * badge when they meet, through the same door"): by breakdown, the latest office hand-over — who handed, to whom, when — and when
   * the driver handing over read the badge of the one the office named. Shown on the hand-over the breakdown lists (badgeReadAt).
   */
  private readonly officeMeetings = new PersistentMap<string, OfficeMeeting>('breakdown-office-meetings');
  // 2026-12-09 (w4-console round 3) — by breakdown (its sheet, the office's list) and by the driver handing over (their badge read,
  // their Home line); declared before the archive, as the scaling plan asks, so an archived record is found under them.
  private readonly meetingsOfBreakdown = this.officeMeetings.indexBy('breakdown', (m) => m.breakdownId);
  private readonly meetingsOfGiver = this.officeMeetings.indexBy('giver', (m) => m.giverDid);
  private readonly meetingsArchiving = this.officeMeetings.archiveWhen(meetingClosedAt);

  constructor(
    private readonly vehicles: VehicleService,
    private readonly managers: FleetManagerService,
    private readonly fleet: FleetService,
    private readonly drivers: DriverService,
    private readonly dispatch: DispatchService,
    private readonly departures: DepartureService,
    private readonly media: MediaService,
    private readonly events: EventBus,
    // Bags and loose parcels move in a takeover, and a bag's road is paid in parts (the user, 2026-10-25: "Split by the
    // road"). Optional so a service built by hand for its loads alone keeps compiling; without them, loads move alone.
    @Optional() private readonly totes?: ToteService,
    @Optional() private readonly parcels?: ParcelService,
    @Optional() private readonly gate?: WalletGateService,
  ) {
    // Registered here rather than on module start, so a service built by hand in a test reads the same gate.
    this.vehicles.addOffRoadSource(
      (v) => this.openOf(v.vehicleId).map((b) => this.line(v, b)),
      (v) => this.openOf(v.vehicleId).map((b) => this.lineSaid(v, b)),
    );
  }

  /**
   * REPORTED BROKEN DOWN — by the driver out in it, or by the office the driver rang. What happened, in words; where,
   * from the phone now, or else the shift's last known position. Refused before anything is kept when it says nothing,
   * it is already reported broken down, a position is half a position, or a photograph is not the reporter's own.
   */
  report(vehicleId: string, who: { by: string; byDid?: string }, input: { cause: BreakdownCause; note: string; photoRef?: string; lat?: number; lng?: number; observedAt?: string }, now: number = Date.now()): VehicleBreakdown {
    // Dated when it happened, not when the phone found a signal (observed-at.ts).
    const seen = whenSeen(input.observedAt, now);
    const v = this.vehicles.get(vehicleId);
    if (v.status === 'RETIRED') throw refused('INVALID_STATE', said('refuse.breakdown.isRetiredItIsNot', { plate: v.plate }));
    const note = input.note?.trim();
    if (!note) throw refused('INVALID_INPUT', said('refuse.breakdown.sayWhatHappened'), { field: 'note' });
    if ((input.lat === undefined) !== (input.lng === undefined)) throw refused('INVALID_INPUT', said('refuse.breakdown.aPositionIsALatitude'), { field: 'lat' });
    const open = this.openOf(vehicleId)[0];
    if (open) throw refused('INVALID_STATE', said('refuse.breakdown.isAlreadyReportedBrokenDown', { plate: v.plate, by: open.reportedBy, when: momentShown(this.when(v, open.reportedAt), open.reportedAt, this.zoneOf(v, open.reportedAt)) }));
    if (input.photoRef && who.byDid) this.assertOwnPhoto(input.photoRef, who.byDid);

    const shift = this.fleet.activeForVehicle(vehicleId);
    const driver = shift ? this.drivers.get(shift.driverDid) : undefined;
    const fromPhone = input.lat !== undefined && input.lng !== undefined;
    const location = fromPhone ? { lat: input.lat!, lng: input.lng! } : shift?.location;
    const locatedAt = fromPhone ? new Date(seen.at).toISOString() : shift?.lastLocatedAt;
    const loads = shift ? this.loadsOf(v, shift.driverDid) : [];
    // A COURIER'S vehicle with bags or parcels aboard: the couriers on a shift near it are told, so that one of them can
    // come and take them on (a fleet's go to another of its own vehicles, which its office arranges).
    const goods = loads.filter((l) => ROAD_GOODS.has(l.kind));
    const nearby = !v.managerDid && goods.length && location && shift ? this.couriersNear(location, shift.driverDid) : [];
    const breakdown: VehicleBreakdown & { photoRef?: string } = {
      breakdownId: `brk_${randomBytes(6).toString('hex')}`,
      vehicleId,
      plate: v.plate,
      cause: input.cause,
      note,
      reportedBy: who.by,
      ...(who.byDid ? { reportedByDid: who.byDid } : {}),
      ...(shift ? { driverDid: shift.driverDid } : {}),
      ...(driver ? { driverName: driver.displayName } : {}),
      reportedAt: new Date(seen.at).toISOString(),
      ...(seen.receivedAt ? { receivedAt: seen.receivedAt } : {}),
      ...(location ? { location: { lat: location.lat, lng: location.lng }, locationFrom: fromPhone ? 'phone' : 'last_known' } : {}),
      ...(location && locatedAt ? { locatedAt } : {}),
      aboard: loads.map((l) => ({ kind: l.kind, id: l.id, label: l.label, state: l.state, ...(l.departureId ? { departureId: l.departureId } : {}), shipperTold: Boolean(l.shipperDid) })),
      held: this.holdTodaysTrips(v, seen.at),
      stillAboard: [],
      handovers: [],
      status: 'open',
      ...(!v.managerDid && goods.length ? { couriersTold: nearby.length } : {}),
    };
    // The photograph becomes the vehicle's record, as a defect's does.
    if (input.photoRef && who.byDid && this.media.adopt(input.photoRef, who.byDid, { type: 'vehicle', id: vehicleId }, 'defect')) {
      breakdown.photoRef = input.photoRef;
      breakdown.hasPhoto = true;
    }
    this.breakdowns.set(breakdown.breakdownId, breakdown);
    const told: VehicleBrokeDown = {
      ...(v.managerDid ? { fleetDid: v.managerDid } : {}),
      carrier: this.carrierOf(v, driver?.displayName),
      plate: v.plate,
      breakdown: publicBreakdown(breakdown),
      when: this.when(v, breakdown.reportedAt),
      zone: this.zoneOf(v, breakdown.reportedAt),
      tell: tellsOf(loads),
      ...(nearby.length ? { nearby } : {}),
      ...(!v.managerDid && goods.length ? { toTakeOver: { bags: goods.filter((l) => l.kind === 'bag').length, parcels: goods.filter((l) => l.kind === 'parcel').length } } : {}),
    };
    void this.events.publish(GlosEvent.Pudo.VehicleBrokeDown, told, { source: 'pudo' }).catch(() => undefined);
    return this.view(breakdown);
  }

  /** Whether a breakdown can be resolved, asked before anything is written — the workshop's spell is written first. */
  assertResolvable(vehicleId: string, breakdownId: string, note: string): void {
    const b = this.breakdowns.get(breakdownId);
    if (!b || b.vehicleId !== vehicleId) throw refused('NOT_FOUND', said('refuse.breakdown.noSuchBreakdownOnThis'));
    if (b.status !== 'open') throw refused('INVALID_STATE', said('refuse.breakdown.thatBreakdownHasAlreadyBeen'));
    if (!note?.trim()) throw refused('INVALID_INPUT', said('refuse.breakdown.sayWhatWasDone'), { field: 'note' });
  }

  /**
   * HOW IT ENDED, in the office's words: back on the road, or into the workshop. The driver who reported it is told,
   * and so are the shippers of whatever is still aboard — that it moves again, or that it waits for another vehicle.
   */
  resolve(vehicleId: string, breakdownId: string, outcome: 'back_on_road' | 'workshop', note: string, by: string, now: number = Date.now()): VehicleBreakdown {
    this.assertResolvable(vehicleId, breakdownId, note);
    const b = this.breakdowns.get(breakdownId)!;
    const v = this.vehicles.get(vehicleId);
    const done: VehicleBreakdown & { photoRef?: string } = { ...b, status: 'resolved', outcome, resolvedBy: by, resolvedAt: new Date(now).toISOString(), resolutionNote: note.trim() };
    this.breakdowns.set(breakdownId, done);
    // 2026-12-09 (w4-console round 4) — its office hand-overs the office was told of and nobody confirmed end with it, unconfirmed.
    for (const m of this.meetingsOf(breakdownId)) if (toldAndOpen(m)) this.endUnconfirmed(m, 'breakdown_ended', now);
    const told: VehicleBreakdownResolved ={ ...(v.managerDid ? { fleetDid: v.managerDid } : {}), carrier: this.carrierOf(v, b.driverName), plate: v.plate, breakdown: publicBreakdown(done), tell: tellsOf(this.stillWith(v, b)) };
    void this.events.publish(GlosEvent.Pudo.VehicleBreakdownResolved, told, { source: 'pudo' }).catch(() => undefined);
    return this.view(done);
  }

  /**
   * WHAT THE DRIVER COMING FOR THE LOADS SEES: the broken-down vehicles of their own fleet that still have loads with
   * the driver they broke down under — never the one they are out in themselves. Nothing while they are not on a shift.
   */
  toTakeOver(takerDid: string): BreakdownToTakeOver[] {
    // 2026-12-07 — nothing to a driver kept off the road: taking them over would be refused. Their own fleet's loads are not
    // new to a fleet SeeBuyGet staff stopped (W5), so those are still listed; another courier's are.
    if (!this.fleet.takesNew(takerDid, Date.now(), true)) return [];
    const shift = this.fleet.activeForDriver(takerDid);
    const mine = shift ? this.vehicles.get(shift.vehicleId) : undefined;
    if (mine && !mine.managerDid) return this.fleet.takesNew(takerDid) ? this.courierTakeOvers(takerDid, mine.vehicleId, shift!.location) : [];
    if (!mine?.managerDid) return [];
    return this.all()
      .filter((b) => b.vehicleId !== mine.vehicleId && b.driverDid && b.driverDid !== takerDid)
      .map((b) => ({ b, v: this.vehicles.get(b.vehicleId) }))
      .filter(({ v }) => v.managerDid === mine.managerDid)
      .map(({ b, v }) => ({ b, v, loads: this.stillWith(v, b) }))
      .filter(({ loads }) => loads.length > 0)
      .map(({ b, v, loads }) => ({
        breakdownId: b.breakdownId,
        vehicleId: v.vehicleId,
        plate: v.plate,
        ...(b.driverName ? { driverName: b.driverName } : {}),
        reportedAt: b.reportedAt,
        ...(b.location ? { location: { ...b.location } } : {}),
        loads: loads.map((l) => ({ kind: l.kind, label: l.label, state: l.state, weightKg: l.weightKg })),
        totalKg: Math.round(loads.reduce((n, l) => n + l.weightKg, 0) * 100) / 100,
      }));
  }

  /**
   * WHAT A COURIER COMING FOR ANOTHER'S BAGS SEES (the user, 2026-10-25: "Split by the road"): couriers' vehicles broken
   * down within TAKEOVER_NEAR_KM of where this courier's phone last said it was, with bags or parcels still with the
   * courier they broke down under — nearest first, and how far. Only what is still to be done: not one back on the road.
   * Nothing while this courier's phone has not said where it is: "near" needs a where.
   */
  private courierTakeOvers(takerDid: string, ownVehicleId: string, at: { lat: number; lng: number } | undefined): BreakdownToTakeOver[] {
    if (!at) return [];
    return this.all()
      .filter((b) => (b.status === 'open' || b.outcome === 'workshop') && b.vehicleId !== ownVehicleId && b.driverDid && b.driverDid !== takerDid && b.location)
      .map((b) => ({ b, v: this.vehicles.get(b.vehicleId), km: Math.round(haversineKm(at, b.location!) * 10) / 10 }))
      .filter(({ v, km }) => !v.managerDid && km <= TAKEOVER_NEAR_KM)
      .map(({ b, v, km }) => ({ b, v, km, loads: this.stillWith(v, b).filter((l) => ROAD_GOODS.has(l.kind)) }))
      .filter(({ loads }) => loads.length > 0)
      .sort((x, y) => x.km - y.km)
      .map(({ b, v, km, loads }) => ({
        breakdownId: b.breakdownId,
        vehicleId: v.vehicleId,
        plate: v.plate,
        ...(b.driverName ? { driverName: b.driverName } : {}),
        reportedAt: b.reportedAt,
        location: { ...b.location! },
        km,
        loads: loads.map((l) => ({ kind: l.kind, label: l.label, state: l.state, weightKg: l.weightKg })),
        totalKg: Math.round(loads.reduce((n, l) => n + l.weightKg, 0) * 100) / 100,
      }));
  }

  /** The couriers on a shift near a place, out in a vehicle fit for the road — not the one asking — nearest first. */
  private couriersNear(point: { lat: number; lng: number }, exceptDid: string): Array<{ driverDid: string; km: number }> {
    return this.fleet
      .onShiftNear(point, TAKEOVER_NEAR_KM)
      .map((vehicleId) => ({ vehicleId, shift: this.fleet.activeForVehicle(vehicleId) }))
      .filter(({ vehicleId, shift }) => shift && shift.location && shift.driverDid !== exceptDid && !this.vehicles.get(vehicleId).managerDid && this.vehicles.isUsable(vehicleId) && this.fleet.takesNew(shift.driverDid))
      .map(({ shift }) => ({ driverDid: shift!.driverDid, km: Math.round(haversineKm(shift!.location!, point) * 10) / 10 }))
      .sort((x, y) => x.km - y.km);
  }

  /** The fleet's drivers out in another vehicle now that is on the road, who could take a breakdown's loads — and the room each has. */
  takersFor(vehicleId: string, breakdownId: string): BreakdownTaker[] {
    const b = this.find(vehicleId, breakdownId);
    const v = this.vehicles.get(b.vehicleId);
    if (!v.managerDid) return [];
    return this.drivers
      .list({ managerDid: v.managerDid })
      .filter((d) => d.did !== b.driverDid)
      .map((d) => ({ d, shift: this.fleet.activeForDriver(d.did) }))
      // 2026-12-07 — and only a driver who may take on something new: the office is not offered one the hand-over would refuse.
      // The fleet's own loads are not new to it when SeeBuyGet staff stopped it (W5).
      .filter(({ d, shift }) => shift && shift.vehicleId !== v.vehicleId && this.vehicles.isUsable(shift.vehicleId) && this.fleet.takesNew(d.did, Date.now(), this.sameFleet(v, d.did)))
      .map(({ d, shift }) => ({ driverDid: d.did, driverName: d.displayName, vehicleId: shift!.vehicleId, plate: this.vehicles.get(shift!.vehicleId).plate, roomKg: this.dispatch.remainingCapacity(d.did) }));
  }

  /**
   * TAKEN OVER AT THE VEHICLE: the driver who came for the loads, with the pass of the driver handing them over — the six
   * digits under "Show my badge", which only the two of them together have. Every load still with that driver moves, or
   * none does.
   *
   * 2026-12-03 — AT THE VEHICLE (the owner: "build a to e as with your recommendations"): a sure reading of the taker's phone
   * farther than 300 m from where it broke down refuses it; the six digits typed need a sure reading near it, and without
   * one the pass's QR code is scanned off the other driver's phone (handover-position.ts nearProblem). Asked before the pass
   * is, so a phone away from the vehicle gets no try at its code.
   */
  takeOverByPass(breakdownId: string, takerDid: string, input: { pass: string; lat?: number; lng?: number; position?: HandoverPositionDto; observedAt?: string }, now: number = Date.now()): TakeOverResult {
    const b = this.breakdowns.get(breakdownId);
    if (!b) throw refused('NOT_FOUND', said('refuse.breakdown.noSuchBreakdown'));
    if ((input.lat === undefined) !== (input.lng === undefined)) throw refused('INVALID_INPUT', said('refuse.breakdown.aPositionIsALatitude'), { field: 'lat' });
    const plan = this.planHandover(b, takerDid, said('refuse.breakdown.youAreNotOnAShift'), 'driver');
    // 2026-12-09 — THE DRIVER HANDING OVER READ THIS DRIVER'S BADGE FIRST (F7): asked before the position and the pass, so a driver
    // whose badge was not read gets no try at the other's code.
    this.assertReadFirst(b, takerDid, now);
    // 2026-12-04 — the act timed by the phone's own clock, as its reading is, and never later than now: a phone whose clock ran
    // a little slow had its fresh reading judged old by ours, as a bag load never did (the review of 12-04).
    const told = Date.parse(input.observedAt ?? '');
    const actAt = new Date(Number.isFinite(told) && told <= now ? told : now).toISOString();
    const given = input.position ?? (input.lat !== undefined && input.lng !== undefined ? { lat: input.lat, lng: input.lng } : undefined);
    const at = positionAtAct(given, nearestTo(given, this.loadsAt(b, now)), actAt);
    const scanned = this.fleet.passScanned(input.pass, b.driverDid!);
    const problem = nearProblem(at, scanned ? 'scanned' : 'typed', actAt);
    if (problem === 'far') throw refused('NOT_NEAR', said('refuse.near.takeOverFar', { plate: plan.v.plate, km: kmSaid(at.metresFromPlace ?? 0) }), { metres: at.metresFromPlace });
    if (problem === 'unsure') throw refused('NOT_NEAR', said('refuse.near.takeOverUnsure', { plate: plan.v.plate, name: b.driverName ?? this.drivers.get(b.driverDid!).displayName }), { field: 'pass' });
    this.assertPass(b, input.pass, { did: takerDid, name: plan.taker.displayName, driver: true });
    const location = at.lat !== undefined && at.lng !== undefined ? { lat: at.lat, lng: at.lng } : b.location;
    // 2026-12-09 — ONE ACT, ONE WRITE (the hub plan's recommendation): the loads, bags and parcels moved, the first driver paid
    // the road they drove, and the badge read used up — kept together, or none of it.
    return allOrNothing(() => {
      const result = this.carryOut(b, plan, { proof: 'pass', by: plan.taker.displayName, ...(location ? { location } : {}) }, now);
      // One read, one hand-over: whatever is left is read again.
      this.badgeReads.delete(b.breakdownId);
      return result;
    });
  }

  /**
   * 2026-12-09 — THE DRIVER HANDING OVER READS THE OTHER DRIVER'S BADGE FIRST (F7; the owner, settled by common practice: "the
   * driver handing over reads the other driver's badge first — chain of custody checked at every hand, as at hubs and
   * counters"). From the phone of the driver the vehicle broke down under, the pass on the phone of the driver come for the
   * loads — scanned, or its badge and six digits typed — read by the one door every counter uses (FleetService.badgeShown), so a
   * wrong code is counted against that driver's shift as at a counter, the fifth gives it a new one, and a slip is not counted.
   * Answered with who it is — their name, the plate of their shift, their badge photo — so the face can be compared, as at a
   * counter. Nothing is kept until the driver handing over says it is them (`confirmed`): from then, for BADGE_READ_FOR_MS, that
   * driver, and only they, may take the loads over with this driver's code (takeOverByPass). Asked with signal only, as every
   * hand-over to a driver is. Whatever would refuse the take-over is said here first: another fleet's driver, not on a shift, no
   * room, kept off the road.
   */
  readTakersBadge(giverDid: string, input: { pass: string; confirmed?: boolean }, now: number = Date.now()): TakersBadge {
    const b = this.all().find((x) => x.driverDid === giverDid && this.stillWith(this.vehicles.get(x.vehicleId), x).length > 0);
    // 2026-12-09 — nothing left aboard, but the office moved it and the hand at the meeting is not read yet: that is read here.
    const meeting = b ? undefined : this.meetingOf(giverDid);
    if (!b && !meeting) throw refused('INVALID_STATE', said('refuse.breakdown.nothingOfYoursToHandOver'));
    const shown = (input.pass ?? '').trim();
    if (!shown) throw refused('FIELD_REQUIRED', said('refuse.breakdown.scanTheOtherDriversBadge'), { field: 'pass' });
    const giver = this.drivers.get(giverDid);
    // Their own badge is not the one to read: said before it is tried, so their own code is never counted against them.
    if (this.fleet.passHolder(shown) === giverDid) throw refused('INVALID_INPUT', said('refuse.breakdown.thatIsYourOwnBadge'), { field: 'pass' });
    const badgeId = this.fleet.badgeShown(shown, { did: giverDid, name: giver.displayName, driver: true }, now);
    const ours = this.fleet.resolveBadge(badgeId);
    if (!ours) {
      const known = this.drivers.byBadge(badgeId);
      throw refused('INVALID_INPUT', known ? this.fleet.cannotLoadSaid(known.did, 'counter') : said('refuse.parcel.unknownDriverBadgeNotARegistered'), { field: 'pass' });
    }
    const takerDid = ours.driverDid;
    // 2026-12-09 (gap 3) — two office hand-overs waiting: the one to the driver whose badge this is; none, the latest.
    if (meeting) {
      const theirs = this.meetingOf(giverDid, takerDid) ?? meeting;
      return this.readAtMeeting(theirs.id, theirs.m, { badgeId, takerDid, plate: ours.vehicle.plate }, Boolean(input.confirmed), now);
    }
    if (!b) throw refused('INVALID_STATE', said('refuse.breakdown.nothingOfYoursToHandOver'));
    // What the take-over would refuse, said to the driver handing over before anybody is told it is them.
    this.planHandover(b, takerDid, said('refuse.breakdown.thatDriverIsNotOnA'), 'office');
    const photo = badgePicture(this.drivers, this.media, takerDid);
    const who: TakersBadge = { badgeId, takerDid, name: this.drivers.get(takerDid).displayName, plate: ours.vehicle.plate, ...(photo ? { photo } : {}) };
    if (!input.confirmed) return who;
    const at = new Date(now).toISOString();
    this.badgeReads.set(b.breakdownId, { takerDid, at });
    return { ...who, readAt: at };
  }

  /**
   * 2026-12-09 — this driver's latest office hand-over whose hand at the meeting is not read yet — nor confirmed by phone (round 3);
   * to `takerDid`, where named. Read by the index of who hands over, never by reading them all.
   */
  private meetingOf(giverDid: string, takerDid?: string): { id: string; m: OfficeMeeting } | undefined {
    let found: OfficeMeeting | undefined;
    for (const m of this.meetingsOfGiver.of(giverDid)) {
      if (m.readAt || m.phoned || m.ended || (takerDid && m.takerDid !== takerDid)) continue;
      if (!found || m.at > found.at) found = m;
    }
    return found ? { id: meetingKey(found), m: found } : undefined;
  }

  /**
   * 2026-12-09 — THE HAND AT THE MEETING (F7): the badge read is the one the office named, or nothing is handed — said with both
   * names. Who it is comes back to compare the face; "It is them" keeps when, shown on that hand-over. Nothing moves: the office
   * moved it already.
   */
  private readAtMeeting(id: string, m: OfficeMeeting, read: { badgeId: string; takerDid: string; plate: string }, confirmed: boolean, now: number): TakersBadge {
    if (read.takerDid !== m.takerDid) throw refused('INVALID_STATE', said('refuse.breakdown.officeNamedAnother', { name: m.takerName, other: this.drivers.get(read.takerDid).displayName }), { reason: 'office_named_another', field: 'pass' });
    const photo = badgePicture(this.drivers, this.media, read.takerDid);
    const who: TakersBadge = { badgeId: read.badgeId, takerDid: read.takerDid, name: this.drivers.get(read.takerDid).displayName, plate: read.plate, ...(photo ? { photo } : {}), office: true };
    if (!confirmed) return who;
    const at = new Date(now).toISOString();
    this.officeMeetings.set(id, { ...m, readAt: at });
    return { ...who, readAt: at };
  }

  /**
   * 2026-12-09 — the take-over is the driver's whose badge the driver handing over read, in the last BADGE_READ_FOR_MS (F7). Not
   * read, another's read, or read too long ago: said with the name of the driver handing over, and how to go on.
   */
  private assertReadFirst(b: VehicleBreakdown, takerDid: string, now: number): void {
    const read = this.badgeReads.get(b.breakdownId);
    const fresh = read && read.takerDid === takerDid && now - Date.parse(read.at) <= BADGE_READ_FOR_MS && Date.parse(read.at) <= now;
    if (fresh) return;
    const name = b.driverName ?? (b.driverDid ? this.drivers.find(b.driverDid)?.displayName : undefined) ?? said('scanNote.theDriver');
    throw refused('INVALID_STATE', said('refuse.breakdown.giverReadsYourBadgeFirst', { name }), { reason: 'badge_not_read', field: 'pass' });
  }

  /**
   * 2026-12-04 — WHERE THE LOADS ARE NOW, to measure the taker's phone from (the review of 12-04): where the broken-down
   * driver's own phone was in the last GIVER_FRESH_MS (it stays with the vehicle), and where it broke down when the phone
   * said so and it has not gone to the workshop since. A breakdown placed by the shift's last ping, or a vehicle towed away
   * with the bags in it, refused someone standing at it as far from it. Neither known: a scan goes on, digits need a scan.
   */
  private loadsAt(b: VehicleBreakdown, now: number): Array<{ lat: number; lng: number }> {
    const places: Array<{ lat: number; lng: number }> = [];
    const shift = b.driverDid ? this.fleet.activeForDriver(b.driverDid) : undefined;
    const pinged = shift?.lastLocatedAt ? Date.parse(shift.lastLocatedAt) : NaN;
    if (shift?.location && Number.isFinite(pinged) && now - pinged <= GIVER_FRESH_MS) places.push(shift.location);
    if (b.location && b.locationFrom === 'phone' && b.status === 'open') places.push(b.location);
    return places;
  }

  /**
   * MOVED BY THE OFFICE, to a driver of the fleet out in another vehicle — when the driver the loads are with can no
   * longer show a pass (their shift has ended), or the office arranges it before the other truck arrives. The record
   * says it was the office's word; the driver taking them over is told.
   */
  handOverByOffice(vehicleId: string, breakdownId: string, toDriverDid: string, by: string, now: number = Date.now()): TakeOverResult {
    const b = this.find(vehicleId, breakdownId);
    const plan = this.planHandover(b, toDriverDid, said('refuse.breakdown.thatDriverIsNotOnA'), 'office');
    // 2026-12-09 — ONE ACT, ONE WRITE (the hub plan’s recommendation): the loads moved, the first driver paid the road they drove,
    // and the meeting still to be read — kept together, or none of it.
    return allOrNothing(() => {
      const result = this.carryOut(b, plan, { proof: 'office', by, ...(b.location ? { location: b.location } : {}) }, now);
      // 2026-12-09 — the hand at the meeting waits for the driver handing over to read this driver’s badge (F7): told in their bell.
      // Which vehicle and loads, so two hours on it can be said whether they are still waiting with that driver (w4-console 1).
      // 2026-12-09 (gap 3) — one record per hand-over, under the breakdown and its moment: a second never replaces the first.
      const at = new Date(now).toISOString();
      if (b.driverDid) this.officeMeetings.set(meetingKey({ breakdownId: b.breakdownId, at }), { breakdownId: b.breakdownId, giverDid: b.driverDid, takerDid: plan.taker.did, takerName: plan.taker.displayName, at, toVehicleId: plan.to.vehicleId, loads: plan.loads.map((l) => `${l.kind}:${l.id}`) });
      return result;
    });
  }

  /** 2026-12-09 (gap 3; round 3) — the office hand-overs of one breakdown, by its index: never every record read for each. */
  private meetingsOf(breakdownId: string): OfficeMeeting[] {
    return this.meetingsOfBreakdown.of(breakdownId);
  }

  /**
   * 2026-12-09 (gap 2) — AN OFFICE HAND-OVER STILL WAITING FOR THE HAND AT THE MEETING: no badge read, nor confirmed by phone (round
   * 3), and every load it moved still with the driver it went to. A load delivered or handed on since means they met (as for the
   * bell): no longer waiting.
   */
  private awaited(m: OfficeMeeting, b: VehicleBreakdown): boolean {
    return !m.readAt && !m.phoned && !m.ended && this.stillWaiting(m, b);
  }

  /** 2026-12-09 (w4-console round 4) — an office hand-over the office was told of, closed unconfirmed: kept with when and why. */
  private endUnconfirmed(m: OfficeMeeting, why: NonNullable<OfficeMeeting['ended']>['why'], now: number): void {
    this.officeMeetings.set(meetingKey(m), { ...m, ended: { at: new Date(now).toISOString(), why } });
    this.tellClosed(m, why);
  }

  /**
   * 2026-12-10 (w4-console round 5; common practice: news that asks nothing of them is kept in the bell, not rung) — a hand-over
   * closed unconfirmed: the driver the loads were with, and the fleet's office, told quietly (NotificationDispatcher).
   */
  private tellClosed(m: OfficeMeeting, why: NonNullable<OfficeMeeting['ended']>['why'], officeToldAlready = false): void {
    const b = this.breakdowns.get(m.breakdownId);
    const v = b ? this.vehicleOrNone(b.vehicleId) : undefined;
    if (!v) return;
    const notice: HandoverClosedUnconfirmed = { ...(v.managerDid ? { fleetDid: v.managerDid } : {}), giverDid: m.giverDid, breakdownId: m.breakdownId, vehicleId: v.vehicleId, plate: v.plate, takerName: m.takerName, why, days: HANDOVER_UNCONFIRMED_ENDS_DAYS, at: m.at, ...(officeToldAlready ? { officeToldAlready: true } : {}) };
    void this.events.publish(GlosEvent.Pudo.HandoverClosedUnconfirmed, notice, { source: 'pudo' }).catch(() => undefined);
  }

  /**
   * 2026-12-09 (w4-console round 3) — CONFIRMED BY PHONE (settled by common practice: a manual override that leaves a trail). The
   * fleet's office rang the two drivers and they say the loads changed hands, though no badge was read at the meeting — the driver
   * handing over unreachable, or the read forgotten. Kept on that hand-over with when and which of the fleet's members said so, its
   * own kind of proof beside a badge read; from then nothing waits on it: not the sheet, not the bell, not the driver's Home line.
   * Only the fleet's own office says it (the door refuses staff by name). Said once: a read, or an earlier word, stands.
   */
  confirmHandOverByPhone(vehicleId: string, breakdownId: string, at: string, by: { name: string; did?: string }, now: number = Date.now()): void {
    const b = this.find(vehicleId, breakdownId);
    // 2026-12-09 (round 4) — found by its own key, which finds an archived record too: a word on one long closed changes nothing.
    const moment = Date.parse(at);
    const m = Number.isFinite(moment) ? this.officeMeetings.get(meetingKey({ breakdownId: b.breakdownId, at: new Date(moment).toISOString() })) : undefined;
    if (!m) throw refused('NOT_FOUND', said('refuse.breakdown.noSuchOfficeHandOver'), { field: 'at' });
    if (m.readAt || m.phoned || m.ended) return;
    this.officeMeetings.set(meetingKey(m), { ...m, phoned: { at: new Date(now).toISOString(), by: by.name, ...(by.did ? { byDid: by.did } : {}) } });
    // 2026-12-09 (w4-console round 4) — the driver the loads were with is told quietly: no badge waits to be read for it.
    const v = this.vehicleOrNone(b.vehicleId);
    if (!v) return;
    const told: HandoverConfirmedByPhone = { ...(v.managerDid ? { fleetDid: v.managerDid } : {}), giverDid: m.giverDid, breakdownId: b.breakdownId, vehicleId: v.vehicleId, plate: v.plate, takerName: m.takerName, at: m.at };
    void this.events.publish(GlosEvent.Pudo.HandoverConfirmedByPhone, told, { source: 'pudo' }).catch(() => undefined);
  }

  /**
   * 2026-12-09 (w4-console round 3) — THE OFFICE HAND-OVERS WAITING FOR THIS DRIVER to read the other driver's badge when they meet,
   * for the line on their Home screen: who, from which vehicle, since when. Read by the index of who hands over.
   */
  waitingReadsOf(giverDid: string): Array<{ breakdownId: string; takerName: string; plate: string; at: string }> {
    const waiting: Array<{ breakdownId: string; takerName: string; plate: string; at: string }> = [];
    for (const m of this.meetingsOfGiver.of(giverDid)) {
      const b = this.breakdowns.get(m.breakdownId);
      const v = b ? this.vehicleOrNone(b.vehicleId) : undefined;
      if (b && v && this.awaited(m, b)) waiting.push({ breakdownId: m.breakdownId, takerName: m.takerName, plate: v.plate, at: m.at });
    }
    return waiting.sort((x, y) => y.at.localeCompare(x.at));
  }

  /**
   * 2026-12-09 — AN OFFICE HAND-OVER NOBODY CONFIRMED (w4-console 1; settled by common practice: an unconfirmed custody transfer is
   * escalated to whoever ordered it). Asked by the minute sweep (VehicleStandstillService.sweep): each office hand-over whose badge
   * was not read at the meeting HANDOVER_UNCONFIRMED_H after the office made it is looked at once. Every load it moved still with
   * the driver it was moved to, undelivered: the fleet's office is told, in its bell, and the driver handing over is reminded in
   * theirs (gap 4). One delivered or handed on since: they met,
   * and nobody is told. Either way never looked at again, so never told twice; a read after the bell asks for nothing more.
   */
  tellUnconfirmedHandovers(now: number = Date.now()): HandoverUnconfirmed[] {
    const told: HandoverUnconfirmed[] = [];
    // NOTE (2026-12-10, w4-console round 5) — this walks every live meeting each minute. Closed ones are archived 60 days on, so the
    // walk stays small today; if fleets' offices grow large, keep an index of the meetings not yet closed (indexBy on an open key,
    // emptied as each is read, phoned or ended) and walk only that.
    for (const [id, m] of [...this.officeMeetings.entries()]) {
      if (m.readAt || m.phoned || m.ended) continue;
      // 2026-12-09 (w4-console round 4) — told, and nobody confirmed since: closed unconfirmed when its breakdown has ended, or
      // HANDOVER_UNCONFIRMED_ENDS_DAYS after it was made, whichever comes first. Never told again either way.
      if (m.looked) {
        if (!m.looked.told) continue;
        const status = this.breakdowns.get(m.breakdownId)?.status;
        if (status !== 'open') this.endUnconfirmed(m, 'breakdown_ended', now);
        else if (now - Date.parse(m.at) >= HANDOVER_UNCONFIRMED_ENDS_DAYS * 86_400_000) this.endUnconfirmed(m, 'unconfirmed_too_long', now);
        continue;
      }
      const at = Date.parse(m.at);
      if (!Number.isFinite(at) || now - at < HANDOVER_UNCONFIRMED_H * 3_600_000) continue;
      const breakdownId = m.breakdownId;
      const b = this.breakdowns.get(breakdownId);
      const v = b ? this.vehicleOrNone(b.vehicleId) : undefined;
      const waiting = b && v ? this.stillWaiting(m, b) : false;
      const tell = Boolean(waiting && v?.managerDid);
      // 2026-12-10 (w4-console round 5) — its breakdown has ended already: told, and closed unconfirmed in the same step, not a sweep
      // later. Kept before anything is said, so a sweep that fails after it never says it a second time.
      const closedNow = tell && b?.status !== 'open';
      const nowAt = new Date(now).toISOString();
      this.officeMeetings.set(id, { ...m, looked: { at: nowAt, told: tell }, ...(closedNow ? { ended: { at: nowAt, why: 'breakdown_ended' as const } } : {}) });
      if (!tell || !b || !v?.managerDid) continue;
      const giverName = b.driverName ?? this.drivers.find(m.giverDid)?.displayName;
      // 2026-12-09 (gap 4) — the driver the loads were with is reminded too, in their own bell, at the same moment — unless it closed
      // now (round 5): then nothing waits for them to read, and they are told it closed.
      const notice: HandoverUnconfirmed = { fleetDid: v.managerDid, breakdownId, giverDid: m.giverDid, vehicleId: v.vehicleId, plate: v.plate, ...(giverName ? { giverName } : {}), takerName: m.takerName, when: this.when(v, m.at), at: m.at, zone: this.zoneOf(v, m.at), ...(closedNow ? { closedNow: true } : {}) };
      told.push(notice);
      void this.events.publish(GlosEvent.Pudo.HandoverUnconfirmed, notice, { source: 'pudo' }).catch(() => undefined);
      // 2026-12-10 (round 6) — the office's notice above says it closed: the driver alone is told it here.
      if (closedNow) this.tellClosed(m, 'breakdown_ended', true);
    }
    return told;
  }

  /**
   * 2026-12-09 — whether every load the office moved is still with the driver it went to, undelivered: none handed on, none
   * delivered. A record from before the loads were kept is read by what was aboard when it broke down, as far as it is there.
   */
  private stillWaiting(m: OfficeMeeting, b: VehicleBreakdown): boolean {
    const vehicleId = m.toVehicleId ?? this.fleet.activeForDriver(m.takerDid)?.vehicleId;
    if (!vehicleId) return false;
    let withTaker: Set<string>;
    try {
      withTaker = new Set(this.loadsOf(this.vehicles.get(vehicleId), m.takerDid).map((l) => `${l.kind}:${l.id}`));
    } catch {
      return false;
    }
    const moved = m.loads ?? b.aboard.map((l) => `${l.kind}:${l.id}`).filter((k) => withTaker.has(k));
    return moved.length > 0 && moved.every((k) => withTaker.has(k));
  }

  /** A vehicle gone from the register is no vehicle to tell about. */
  private vehicleOrNone(vehicleId: string): Vehicle | undefined {
    try {
      return this.vehicles.get(vehicleId);
    } catch {
      return undefined;
    }
  }

  /** 2026-12-07 — whether the taker drives for the fleet the broken-down vehicle is of: then its loads stay that fleet's work (W5). */
  private sameFleet(v: Vehicle, takerDid: string): boolean {
    return Boolean(v.managerDid) && this.drivers.find(takerDid)?.managerDid === v.managerDid;
  }

  /** Everything that can say no, asked before anything moves: who, which vehicle, what is left, room and fitness for it all. */
  private planHandover(b: VehicleBreakdown, takerDid: string, notOnShift: Said, voice: 'driver' | 'office'): { v: Vehicle; to: Vehicle; taker: { did: string; displayName: string }; loads: Load[] } {
    const v = this.vehicles.get(b.vehicleId);
    if (!b.driverDid) throw refused('INVALID_STATE', said('refuse.breakdown.nobodyWasOutInWhen', { plate: v.plate }));
    if (takerDid === b.driverDid) throw refused('INVALID_INPUT', said('refuse.breakdown.theLoadsAreAlreadyWith', { name: b.driverName ?? 'that driver' }));
    // 2026-12-07 — a fleet's loads go only to a driver of that fleet, and that is asked FIRST (the review of W5): an office that
    // named another fleet's driver was told that driver's name and why they could take nothing (their fleet stopped by staff,
    // an ID hold), or that they were not on a shift, before it was told the driver is not its own. Said the same for any of them.
    if (v.managerDid && !this.sameFleet(v, takerDid)) throw refused('FORBIDDEN', voice === 'office' ? said('refuse.driver.notInYourFleet') : said('refuse.breakdown.isNotOneOfYourFleet', { plate: v.plate }));
    // 2026-12-07 — the TAKER takes on new loads, so not while kept off the road: in their words, or by name to the office. The
    // driver handing over is never asked: giving what they carry to someone who may take it is finishing, not starting.
    // A fleet SeeBuyGet staff stopped still finishes what it carries (W5): loads moving from one of its vehicles to another
    // driver of the same fleet are not new to it, so its stop does not keep them at the roadside.
    this.fleet.assertTakesNew(takerDid, voice, Date.now(), this.sameFleet(v, takerDid));
    const shift = this.fleet.activeForDriver(takerDid);
    if (!shift) throw refused('INVALID_STATE', notOnShift);
    const to = this.vehicles.get(shift.vehicleId);
    // A fleet's vehicle hands over to another of the same fleet's. A COURIER's own goes on with another courier, out in
    // their own vehicle (the user, 2026-10-25): its bags and parcels — a load stays with the carrier its note names.
    const courier = !v.managerDid;
    if (courier ? Boolean(to.managerDid) : to.managerDid !== v.managerDid) {
      throw refused('FORBIDDEN', said(courier ? 'refuse.breakdown.isACourierSOwnIts' : 'refuse.breakdown.isNotOneOfYourFleet', { plate: v.plate }));
    }
    if (to.vehicleId === v.vehicleId) throw refused('INVALID_INPUT', said('refuse.breakdown.isTheVehicleThatBroke', { plate: to.plate }));
    if (!this.vehicles.isUsable(to.vehicleId)) {
      const why = this.vehicles.offRoadReasonsSaid?.(to.vehicleId) ?? this.vehicles.offRoadReasons(to.vehicleId);
      throw refused('INVALID_STATE', said('refuse.breakdown.isOffTheRoad', { plate: to.plate, why: why.length ? listOf(why, '; ') : to.status }));
    }
    const loads = this.stillWith(v, b).filter((l) => !courier || ROAD_GOODS.has(l.kind));
    if (!loads.length) throw refused('INVALID_STATE', said('refuse.breakdown.nothingOfSIsLeft', { plate: v.plate }));
    const taker = this.drivers.get(takerDid);
    const bookings = loads.filter((l) => l.kind === 'booking');
    const goodsKg = loads.filter((l) => ROAD_GOODS.has(l.kind)).reduce((n, l) => n + l.weightKg, 0);
    // 2026-11-03 — its bags too, against the cold loads already on the truck taking them over: one body, one temperature.
    this.dispatch.assertCanTakeLoads(loads.filter((l) => l.kind === 'freight').map((l) => l.id), takerDid, bookings.reduce((n, l) => n + l.weightKg, 0) + goodsKg, loads.filter((l) => l.kind === 'bag').map((l) => l.id));
    // Bags take a space each in the hold, whatever they weigh — a big bag (hub plan part 3) the places of the standard bags it holds.
    const bags = loads.filter((l) => l.kind === 'bag').reduce((n, l) => n + this.dispatch.bagPlacesFor(l.id), 0);
    const spaces = bags ? this.dispatch.remainingTotes(takerDid) : 0;
    if (bags > spaces) {
      const room = spaces === 0 ? said('refuse.breakdown.noRoomForAnotherBag') : said('refuse.breakdown.roomForMoreBags', { spaces });
      throw refused('CAPACITY_EXCEEDED', said('refuse.breakdown.hasThereToTakeOver', { plate: to.plate, room, bags }));
    }
    for (const departureId of new Set(bookings.map((l) => l.departureId!))) this.departures.continueOn(departureId, to.vehicleId, { did: takerDid, name: taker.displayName });
    return { v, to, taker: { did: taker.did, displayName: taker.displayName }, loads };
  }

  /** The handover itself, once nothing can say no: the loads move, it is recorded, and everybody concerned is told. */
  private carryOut(b: VehicleBreakdown & { photoRef?: string }, plan: { v: Vehicle; to: Vehicle; taker: { did: string; displayName: string }; loads: Load[] }, how: { proof: 'pass' | 'office'; by: string; location?: { lat: number; lng: number } }, now: number): TakeOverResult {
    const { v, to, taker, loads } = plan;
    const location = how.location ? { lat: how.location.lat, lng: how.location.lng } : undefined;
    // The reload is written where the consignment notes read it — on each load, and on each run — and nowhere else.
    this.dispatch.moveLoads(loads.filter((l) => l.kind === 'freight').map((l) => l.id), taker.did, { fromPlate: v.plate, toDriverName: taker.displayName, breakdownId: b.breakdownId, proof: how.proof, by: how.by, ...(location ? { location } : {}) }, now);
    const runs = [...new Set(loads.filter((l) => l.kind === 'booking').map((l) => l.departureId!))];
    for (const departureId of runs) this.departures.continueOn(departureId, to.vehicleId, { did: taker.did, name: taker.displayName }, { breakdownId: b.breakdownId, proof: how.proof, by: how.by, ...(location ? { location } : {}), at: new Date(now).toISOString() });
    this.moveRoadGoods(b, v, taker.did, loads, location, now);
    const handover: BreakdownHandover = {
      at: new Date(now).toISOString(),
      toDriverName: taker.displayName,
      toPlate: to.plate,
      loads: loads.map((l) => l.label),
      proof: how.proof,
      by: how.by,
      ...(how.location ? { location: { lat: how.location.lat, lng: how.location.lng } } : {}),
    };
    const told: VehicleLoadsHandedOver = {
      ...(v.managerDid ? { fleetDid: v.managerDid } : {}),
      reloadedFreightIds: loads.filter((l) => l.kind === 'freight' && l.state === 'aboard').map((l) => l.id),
      reloadedDepartureIds: runs,
      carrier: this.carrierOf(v, b.driverName),
      fromPlate: v.plate,
      fromVehicleId: v.vehicleId,
      breakdownId: b.breakdownId,
      fromDriverDid: b.driverDid!,
      toDriverDid: taker.did,
      toVehicleId: to.vehicleId,
      ...(b.driverName ? { fromDriverName: b.driverName } : {}),
      handover,
      tell: tellsOf(loads),
    };
    void this.events.publish(GlosEvent.Pudo.VehicleLoadsHandedOver, told, { source: 'pudo' }).catch(() => undefined);
    return { breakdownId: b.breakdownId, fromPlate: v.plate, toPlate: to.plate, moved: handover.loads };
  }

  /**
   * BAGS AND LOOSE PARCELS GO ON with the driver who took them over. Each bag is the other's now — on their vehicle, or
   * theirs to collect — and every parcel in it, and every parcel a shop handed the first driver, changes hands in its
   * chain of custody, saying how. THE ROAD IS PAID ONCE (the user, 2026-10-25: "Split by the road"): for a bag on the
   * vehicle with a road to pay, the stretch the first driver drove — the trip less what is left from where it was taken
   * over — is paid them now, and kept on the bag; whoever arrives with it is paid the rest. Where nobody's phone said
   * where, that stretch is not measured and not paid, and the bag says so.
   */
  private moveRoadGoods(b: VehicleBreakdown, v: Vehicle, takerDid: string, loads: Load[], location: { lat: number; lng: number } | undefined, now: number): void {
    const goods = loads.filter((l) => ROAD_GOODS.has(l.kind));
    if (!goods.length || !this.totes || !this.parcels) return;
    const giverDid = b.driverDid!;
    // 2026-12-09 — the chain's note as phrases beside the English, so a reader is told it in their language (C2).
    const giver = b.driverName ?? said('scanNote.theDriver');
    const badgeId = this.drivers.get(takerDid).badgeId;
    const at = new Date(now).toISOString();
    const codes = new Set(goods.filter((l) => l.kind === 'bag').map((l) => l.id));
    for (const tote of this.dispatch.bagsWith(giverDid).filter((t) => codes.has(t.code))) {
      const owed = tote.status === 'in_transit' && tote.haul && tote.haul.road > 0 ? roadPartAt(tote.haul, location ? this.dispatch.bagRoadLeftKm(tote, location) : undefined) : undefined;
      const part = owed ? { driverDid: giverDid, amount: owed.amount, leftKm: owed.leftKm, at, breakdownId: b.breakdownId, basis: owed.basis } : undefined;
      this.totes.takeOver(tote.code, takerDid, badgeId, part);
      // 2026-12-26 — with the bag's sellers, as the road's other half is paid (MdpService.payHaul): a carrier's own parcels are its to pay.
      if (part && part.amount > 0) this.gate?.driverPayout(giverDid, part.amount, { sellers: tote.parcels.map((id) => this.parcels?.sellerOfOrNone?.(id)) });
      this.parcels.takenOverOnTheRoad(tote.parcels, { driverDid: takerDid }, said('custodyNote.takenOverInBag', { bag: tote.code, giver, plate: v.plate }));
    }
    const loose = goods.filter((l) => l.kind === 'parcel').map((l) => l.id);
    if (loose.length) this.parcels.takenOverOnTheRoad(loose, { driverDid: takerDid, ...(badgeId ? { badgeId } : {}) }, said('custodyNote.takenOverLoose', { giver, plate: v.plate }));
  }

  /**
   * The pass of the driver the loads are with: the six digits they read out, or the whole pass. Checked by the one door
   * every counter uses (FleetService.badgeShown), so wrong codes are counted and the fifth replaces it.
   */
  private assertPass(b: VehicleBreakdown, pass: string, taker?: { did: string; name?: string; driver: true }): void {
    const giver = this.drivers.get(b.driverDid!);
    if (!this.fleet.activeForDriver(giver.did)) throw refused('INVALID_STATE', said('refuse.breakdown.hasEndedTheirShiftSo', { displayName: giver.displayName }));
    const typed = (pass ?? '').replace(/\s/g, '');
    const shown = /^\d{6}$/.test(typed) && giver.badgeId ? `${giver.badgeId}-${typed}` : typed;
    // 2026-12-04 — the giver's pass, or nobody's tried: another driver's pass is refused before a wrong code is counted
    // against them, and a right guess at it is never told as right (the review of 12-04).
    if (this.fleet.passHolder(shown) !== giver.did) throw refused('INVALID_INPUT', said('refuse.breakdown.thatIsNotSCode', { displayName: giver.displayName }), { field: 'pass' });
    // 2026-12-03 — the driver taking over is where the code was typed, should the fifth wrong one give the pass a new code.
    const badge = this.fleet.badgeShown(shown, taker);
    if (!giver.badgeId || badge !== giver.badgeId.toUpperCase()) throw refused('INVALID_INPUT', said('refuse.breakdown.thatIsNotSCode', { displayName: giver.displayName }), { field: 'pass' });
  }

  /** What was aboard when it broke down and is still with the driver it broke down under: what a handover moves. */
  private stillWith(v: Vehicle, b: VehicleBreakdown): Load[] {
    if (!b.driverDid) return [];
    const was = new Set(b.aboard.map((l) => `${l.kind}:${l.id}`));
    return this.loadsOf(v, b.driverDid).filter((l) => was.has(`${l.kind}:${l.id}`));
  }

  private find(vehicleId: string, breakdownId: string): VehicleBreakdown & { photoRef?: string } {
    const b = this.breakdowns.get(breakdownId);
    if (!b || b.vehicleId !== vehicleId) throw refused('NOT_FOUND', said('refuse.breakdown.noSuchBreakdownOnThis'));
    return b;
  }

  /**
   * A breakdown as its owner reads it: what is still aboard, and who took what over — both worked out now. The
   * handovers are read back from the loads and runs that moved, where their consignment notes write them; the breakdown
   * keeps no copy.
   */
  private view(b: VehicleBreakdown & { photoRef?: string }): VehicleBreakdown {
    const v = this.vehicles.get(b.vehicleId);
    return { ...publicBreakdown(b), stillAboard: this.stillWith(v, b).map((l) => l.label), handovers: this.handoversOf(b) };
  }

  /** Who took what over, grouped by the moment and the truck, from the reloads written on the loads and runs it carried. */
  private handoversOf(b: VehicleBreakdown): BreakdownHandover[] {
    const moves: Array<{ at: string; toPlate: string; toDriverName: string; proof: 'pass' | 'office'; by: string; location?: { lat: number; lng: number }; label: string }> = [];
    for (const l of b.aboard.filter((x) => x.kind === 'freight')) for (const r of this.dispatch.reloadsAfter(l.id, b.breakdownId)) moves.push({ ...r, label: l.label });
    for (const departureId of new Set(b.aboard.filter((x) => x.kind === 'booking').map((x) => x.departureId!))) {
      const labels = b.aboard.filter((x) => x.departureId === departureId).map((x) => x.label);
      for (const r of this.departures.reloadsAfter(departureId, b.breakdownId)) for (const label of labels) moves.push({ ...r, label });
    }
    const byMoment = new Map<string, BreakdownHandover>();
    for (const m of moves.sort((x, y) => x.at.localeCompare(y.at))) {
      const key = `${m.at}|${m.toPlate}`;
      const h = byMoment.get(key) ?? { at: m.at, toDriverName: m.toDriverName, toPlate: m.toPlate, loads: [], proof: m.proof, by: m.by, ...(m.location ? { location: { ...m.location } } : {}) };
      h.loads.push(m.label);
      byMoment.set(key, h);
    }
    // 2026-12-09 — an office hand-over, with when the driver handing over read the taker's badge at the meeting (F7) — each its own
    // (gap 3) — or that it still waits for that read, the loads still with the driver they went to (gap 2).
    // 2026-12-09 (w4-console round 4) — each by its own key, which finds an archived record too: a breakdown read long after (its
    // history, a fleet's own system) keeps its "read at" line once the meeting is archived.
    return [...byMoment.values()].map((h) => {
      const met = h.proof === 'office' ? this.officeMeetings.get(meetingKey({ breakdownId: b.breakdownId, at: h.at })) : undefined;
      if (!met) return h;
      if (met.readAt) return { ...h, badgeReadAt: met.readAt };
      // 2026-12-09 (round 3) — confirmed by phone: its own kind of proof, with when and which of the fleet's members said so.
      if (met.phoned) return { ...h, phonedAt: met.phoned.at, phonedBy: met.phoned.by };
      // 2026-12-09 (round 4) — told, never confirmed, and closed: said so, with when.
      if (met.ended) return { ...h, closedUnconfirmedAt: met.ended.at };
      return this.awaited(met, b) ? { ...h, badgeAwaited: true } : h;
    });
  }

  /** 2026-12-09 (gap 2) — whether one of a breakdown's office hand-overs still waits for the badge read at the meeting. */
  private waitsForARead(b: VehicleBreakdown): boolean {
    return this.meetingsOf(b.breakdownId).some((m) => this.awaited(m, b));
  }

  /**
   * A vehicle's breakdowns for its sheet: the open one, and those resolved in the last month, newest first — and (gap 2) any older
   * one whose office hand-over still waits for the badge read at the meeting: shown until it is confirmed.
   */
  of(vehicleId: string, now: number = Date.now()): VehicleBreakdown[] {
    const since = new Date(now - RESOLVED_SHOWN_DAYS * 86_400_000).toISOString();
    return this.all()
      .filter((b) => b.vehicleId === vehicleId && (b.status === 'open' || (b.resolvedAt ?? '') >= since || this.waitsForARead(b)))
      .map((b) => this.view(b));
  }

  /** One breakdown as its owner reads it, whenever it was: what a fleet's own system is told (fleet-hooks.service.ts). */
  viewOf(breakdownId: string): VehicleBreakdown | undefined {
    const b = this.breakdowns.get(breakdownId);
    return b ? this.view(b) : undefined;
  }

  /**
   * A fleet's vehicles broken down now — or resolved with loads still waiting to be taken over, or (gap 2) with an office hand-over
   * still waiting for the badge read at the meeting, until it is read or the loads move on: for the top of its office's screen.
   */
  openForFleet(fleetDid: string): VehicleBreakdown[] {
    const mine = new Set(this.vehicles.list({ managerDid: fleetDid }).map((v) => v.vehicleId));
    return this.all()
      .filter((b) => mine.has(b.vehicleId))
      .map((b) => this.view(b))
      .filter((b) => b.status === 'open' || b.stillAboard.length > 0 || b.handovers.some((h) => h.badgeAwaited));
  }

  /** When a vehicle was broken down: from the report to how it ended, or still. */
  spansOf(vehicleId: string): Array<{ from: string; until?: string }> {
    return this.all()
      .filter((b) => b.vehicleId === vehicleId)
      .map((b) => ({ from: b.reportedAt, ...(b.resolvedAt ? { until: b.resolvedAt } : {}) }));
  }

  /** A breakdown's photograph, for the vehicle's owner — the upkeep routes decide who that is. */
  photo(vehicleId: string, breakdownId: string, variant: 'full' | 'thumb'): { bytes: Buffer; contentType: string } {
    const b = this.breakdowns.get(breakdownId);
    if (!b || b.vehicleId !== vehicleId || !b.photoRef) throw refused('NOT_FOUND', said('refuse.breakdown.noPhotographForThisBreakdown'));
    return this.media.blob(b.photoRef, variant);
  }

  /**
   * What is on the vehicle, or coming to it, and who to tell: the loads its driver has taken on and not delivered — in
   * it now, or still to be collected — and the bookings on a run of it that has left. The fleet's own bookings and its
   * own orders are told to nobody: the office is the one telling.
   */
  private loadsOf(v: Vehicle, driverDid: string): Load[] {
    // 2026-11-24 — one list with the master manifest (vehicle-manifest.service.ts), so the two never read the vehicle differently.
    return loadsAboard({ dispatch: this.dispatch, departures: this.departures, parcels: this.parcels, drivers: this.drivers }, v, driverDid) as Load[];
  }

  /** Today's planned orders that were waiting for this vehicle, held in the plan's own words: their codes. */
  private holdTodaysTrips(v: Vehicle, now: number): string[] {
    if (!v.managerDid) return [];
    const today = this.managers.todayOf(v.managerDid, now);
    const waiting = this.dispatch.plannedOrdersOn(v.managerDid, today, v.vehicleId);
    for (const f of waiting) this.dispatch.holdPlanned(f.freightId, `${v.plate} broke down on the road: plan the day again to put it on another truck`, now);
    return waiting.map((f) => f.code);
  }

  private line(v: Vehicle, b: VehicleBreakdown): string {
    return `Broken down (${CAUSE_WORDS[b.cause].toLowerCase()}), reported by ${b.reportedBy} on ${this.when(v, b.reportedAt)}: ${b.note}`;
  }

  /** The same line as phrases: its cause, and the moment each written the reader's way. */
  private lineSaid(v: Vehicle, b: VehicleBreakdown): Said {
    return said('refuse.breakdown.offRoadLine', {
      cause: said(`refuse.breakdown.causeLower.${b.cause}` as NoticeKey),
      by: b.reportedBy,
      when: momentShown(this.when(v, b.reportedAt), b.reportedAt, this.zoneOf(v, b.reportedAt)),
      note: b.note,
    });
  }

  /** "16 Oct 2026 at 14:05" — on the owner's clock. */
  private when(v: Vehicle, iso: string): string {
    const at = clockAt(Date.parse(iso), this.zoneOf(v, iso));
    return `${dayWords(at.day)} at ${at.clock}`;
  }

  /** The owner's clock, as a zone: UTC where none is known. */
  private zoneOf(v: Vehicle, iso: string): string {
    return this.managers.zoneOf(v.managerDid, Date.parse(iso)) ?? 'UTC';
  }

  /** Who carries the goods, as their shippers know them. */
  private carrierOf(v: Vehicle, driverName?: string): string {
    return v.managerDid ? this.managers.get(v.managerDid).companyName : (driverName ?? THE_COURIER);
  }

  private assertOwnPhoto(photoRef: string, ownerDid: string): void {
    const ref = this.media.get(photoRef);
    if (!ref || ref.ownerDid !== ownerDid || ref.status !== 'active' || (ref.link && ref.link.type !== 'vehicle')) throw refused('INVALID_INPUT', said('refuse.breakdown.thatPhotographIsNotOne'), { field: 'photoRef' });
  }

  private openOf(vehicleId: string): VehicleBreakdown[] {
    return this.all().filter((b) => b.vehicleId === vehicleId && b.status === 'open');
  }

  /** Newest first. */
  private all(): Array<VehicleBreakdown & { photoRef?: string }> {
    return [...this.breakdowns.values()].sort((a, b) => b.reportedAt.localeCompare(a.reportedAt));
  }
}

/** The parties to tell, each load once: only those somebody here can be told about. */
function tellsOf(loads: Load[]): BreakdownTell[] {
  return loads
    .filter((l): l is Load & { kind: BreakdownTell['kind'] } => Boolean(l.shipperDid) && (l.kind === 'freight' || l.kind === 'booking'))
    .map((l) => ({
      shipperDid: l.shipperDid!,
      kind: l.kind,
      label: l.label,
      state: l.state,
      ...(l.lineName ? { lineName: l.lineName } : {}),
      ...(l.departureId ? { departureId: l.departureId } : {}),
      ...(l.freightId ? { freightId: l.freightId } : {}),
    }));
}

/** A breakdown as it is shown: never the photograph's id, only that there is one. */
function publicBreakdown(b: VehicleBreakdown & { photoRef?: string }): VehicleBreakdown {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { photoRef, ...rest } = b;
  // What is still aboard and who took what over are read afresh by view(); nothing of them is kept here.
  return { ...rest, aboard: rest.aboard.map((l: BreakdownLoad) => ({ ...l })), stillAboard: [], handovers: [] };
}
