import type { Equipment } from './cargo.types';
import { Injectable, Optional } from '@nestjs/common';
import { RestingAccounts } from '../../foundation/auth/resting-accounts';
import { RiskRegisterService } from './risk-register.service';
import { inEnglish, refused, type SayWhy } from './notice-words/refuse';
import { at, listOf, number as numberShown, said, type Said } from './notice-words/say';
import { randomBytes, randomInt, timingSafeEqual } from 'crypto';
import { freshStickerCode, SECRET_LENGTH, slipOf, stickerParts } from './sticker-proof';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { CorridorService } from './corridor.service';
import { DriverService } from './driver.service';
import { VehicleService, vehicleClassSaid } from './vehicle.service';
import { CLASS_TO_CORRIDOR_VEHICLE } from './fleet.config';
import { MAX_SNOOZE_MIN, MAX_WORK_RADIUS_KM, NEAR_LOCATED_H } from './pudo.config';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { Assignment, DeclaredLeg, DeclaredWork, ResolvedBadge, type DriverAppState, type FixSaid, type HitchedTrailer, type ShiftEndedBy, type ShiftLeftAboard, type Vehicle } from './fleet.types';
import { TrailerService, type TrailerInput } from './trailer.service';
import { payloadOf, towingRefusalSaid, type TrailerSpec } from './trailer-rules';
import { catalogueEntry } from '../../foundation/countries/catalogue';
// 2026-12-18 (helper K) — a country's driving hours: the shift limit and the rest after it, read for the driver's country.
import { DRIVER_HOURS_DEFAULT, driverHoursOf, hoursForVehicle, vehicleIsHeavy, type DriverHours } from './country-checklist';
import { clocksOfCountry } from './fleet-clock';
import { hoursOnShiftSince, weeklyRestEnd, weekStartOf } from './shift-week';

/**
 * 2026-11-13 — THE VEHICLE WITH ITS TRAILER (trailer plan D2, D5): what the two carry and hold together — the trailer's load space
 * counted only where the vehicle's is known, so nothing unmeasured is promised — its ramps among the equipment, the rate while
 * towing where one is set, and the trailer itself for the time it takes (D4). A copy: the vehicle's own record never changes.
 */
export function withTrailer(v: Vehicle, t: HitchedTrailer | undefined): Vehicle {
  if (!t) return v;
  return {
    ...v,
    capacityKg: v.capacityKg + t.payloadKg,
    ...(v.volumeM3 != null ? { volumeM3: Math.round((v.volumeM3 + (t.volumeM3 ?? 0)) * 100) / 100 } : {}),
    equipment: t.ramp && !v.equipment.includes('RMP') ? [...v.equipment, 'RMP'] : v.equipment,
    pricePerKm: v.pricePerKmWithTrailer ?? v.pricePerKm,
    towing: t,
  };
}
import { Driver as BusDriver, GeoPoint } from './pudo.types';
import { haversineKm } from './geo';

/**
 * 2026-12-22 — how near the end of the road said a position must be to count as there: 300 m, a block in a town, the size of a depot's
 * yard or a market. A phone's position in a town is often 20–50 m out; the Driver app asks with the same figure (apps/driver/arrival.ts).
 */
export const LEG_ARRIVED_KM = 0.3;
import { handedAt } from './observed-at';
import { beside, placeShown, takenWhen } from './live-place';
// 2026-12-18 (helper J) — a driver's break within a shift, and a shift left running (shift-breaks.ts).
import { BREAK_MAX_MIN, BREAK_MIN_MIN, BREAKS_KEPT, breakDue, breakEnd, breakLeftMs, breakNow, dayStartOf, withRest, type BreakDue } from './shift-breaks';
import { codeSaid } from './notice-words/codes';
// 2026-12-18 (helper M) — a driver's shifts as a spreadsheet file, for the driver and their fleet office.
import { isShiftDay, shiftPeriod, shiftsToCsv, shiftsWithin } from './shift-export';
import type { NoticeKey } from './notice-words/catalog';
import type { FleetWorkBlock } from './fleet.types';

/**
 * 2026-12-09 — why a driver's fleet takes nothing new, said to the driver ("your fleet, …") and, after the driver's name, to their
 * office ("their fleet, …"): by the fleet's name, each with what still goes on and the way back (F3).
 */
const FLEET_BLOCK_OWN: Record<FleetWorkBlock, NoticeKey> = {
  closed: 'refuse.driver.offRoad.fleetClosed',
  notApproved: 'refuse.driver.offRoad.fleetNotApproved',
  stopped: 'refuse.driver.offRoad.fleetStopped',
  paused: 'refuse.driver.offRoad.fleetPaused',
  lapsed: 'refuse.driver.offRoad.fleetLapsed',
};
const FLEET_BLOCK_OF: Record<FleetWorkBlock, NoticeKey> = {
  closed: 'refuse.driver.offRoadOf.fleetClosed',
  notApproved: 'refuse.driver.offRoadOf.fleetNotApproved',
  stopped: 'refuse.driver.offRoadOf.fleetStopped',
  paused: 'refuse.driver.offRoadOf.fleetPaused',
  lapsed: 'refuse.driver.offRoadOf.fleetLapsed',
};

/** What a caller declares: the two ends, each named and pinned. */
export interface LegInput {
  fromLabel: string;
  from: GeoPoint;
  toLabel: string;
  to: GeoPoint;
}

/** How many past legs a driver is offered to re-pick from. A working driver runs a handful of roads. */
const LEG_HISTORY = 5;
/** …and how many vehicles. A driver has one bus, or swaps between a couple; nobody scrolls their history. */
const VEHICLE_HISTORY = 5;
/** Wrong handover codes said against one shift before its code is replaced. A clerk mistypes; a guesser keeps going. */
export const WRONG_HANDOVER_CODES = 5;
/**
 * 2026-12-04 — wrong pass codes one counter (or one driver taking over loads) may type in a day; past them it takes only a
 * scanned pass until the day is out (the review of 12-04). Five wrong codes give a shift a new code, so a counter could
 * otherwise go on trying new codes for ever, about one chance in a million each. Counted per person where the place's
 * people sign in under their own name (PassTypedAt.by), and a slip of one digit is not counted at all (slipOf).
 */
export const COUNTER_WRONG_PASSES = 10;
const COUNTER_WRONG_DAY_MS = 24 * 3_600_000;
/** 2026-12-04 — how many wrong codes already counted are remembered (countedWrong), so a repeat is not counted again. */
const COUNTED_WRONG_KEPT = 20_000;
/** 2026-12-04 — how far back a pass of an earlier shift is still recognised as one (a step kept on a counter's phone without signal). */
const EARLIER_SHIFT_MS = 7 * 24 * 3_600_000;
/** Six digits: short enough to read out at a counter whose scanner is broken. */
const freshHandoverCode = (): string => String(randomInt(0, 1_000_000)).padStart(6, '0');

/**
 * FP8 — hours of service. Two limits: how long one shift may run before no new load is taken, and how long a driver
 * rests after a real working day before the next shift starts. 2026-12-18 — EACH COUNTRY'S OWN (the owner, item 4):
 * read for the driver's country of work by `driverHoursOf` (country-checklist.ts), set on the country's tick list by
 * one member of staff and confirmed by a second. These two are only the defaults' figures, for tests and nothing else:
 * the code reads the driver's country, never them.
 */
export const MAX_ON_DUTY_HOURS = DRIVER_HOURS_DEFAULT.shiftHours;
export const MIN_REST_HOURS = DRIVER_HOURS_DEFAULT.restHours;
/** A coupling shorter than this was not a working day — a wrong scan, a five-minute move — so no rest is owed after it. */
export const REST_OWED_AFTER_HOURS = 4;
/** How long before the limit a driver is told it is coming: time to finish, and to stop looking for more. */
export const HOURS_NEAR_LIMIT_H = 1;
/**
 * "Your rest is over" is worth saying at the minute it is true, and not much later. If the server was not looking
 * then — a restart, a long night — a driver told half a day afterwards is being told nothing; they have long since
 * seen it on their own screen, or started.
 */
export const REST_NOTICE_LATE_MS = 30 * 60 * 1000;

/**
 * Something to tell a driver about their hours, by the clock and not because they tried something.
 *
 *   near    an hour before the shift limit: nothing changes yet, and it is the last moment the news is of any use
 *   over    the limit is passed: what is aboard is delivered, nothing new is offered or taken
 *   rested  the rest they were waiting for is over — told only to somebody who ASKED (see askRestNotice)
 *   weekNear / weekOver  2026-12-18 — the same for the week's hours, where the country counts a week: once a week each
 */
export interface HoursNotice {
  kind: 'near' | 'over' | 'rested' | 'weekNear' | 'weekOver';
  /** 2026-12-18 — for the week's notices: whole hours on shift this week, and its limit. */
  weekHours?: number;
  weekLimit?: number;
  driverDid: string;
  driverName: string;
  /** The fleet whose driver this is, where there is one: its office hears when the limit is passed. */
  managerDid?: string;
  plate?: string;
  /** Whole hours on this shift, for the words. Absent for `rested`. */
  onDuty?: number;
  /** 2026-12-18 — the driver's country's shift limit and rest, in hours, as the notice says them. */
  limit: number;
  rest: number;
}

/**
 * 2026-12-03 — what a fleet's office is told of its vehicle's dashboard sticker: a shift started on it by the sticker by a
 * driver it was not on the list of (`shownBy` how), or typing its plate closed by five wrong check codes (by `driverName`'s).
 */
export interface VehicleStickerNotice {
  fleetDid: string;
  vehicleId: string;
  plate: string;
  driverDid: string;
  driverName: string;
  shownBy?: 'scanned' | 'typed';
}

/** 2026-12-03 — five wrong codes with a driver's pass gave it a new code: whose pass, their office, and where the fifth was typed. */
export interface DriverPassNotice {
  driverDid: string;
  driverName: string;
  fleetDid?: string;
  /** The shop or hub where the fifth was typed — or, with `atDriver`, the driver taking over loads after a breakdown. */
  atName?: string;
  atDriver?: boolean;
  /** 2026-12-04 — typed by SeeBuyGet staff in the console, acting for a counter (the review of 12-04). */
  atStaff?: boolean;
  /** 2026-12-04 — whose door it was, by its id: a second place within the hour is told at once (the second review of 12-04). */
  atDid?: string;
}

/**
 * 2026-12-05 — a shop's or hub's own sign-in reached the day's limit of wrong badge codes: told to the place, with the way to
 * add its people under their own name (FleetService.countTypedWrong).
 */
export interface CounterScanOnlyNotice {
  placeDid: string;
  placeName?: string;
}

/** 2026-12-04 — who typed or scanned a pass at a door: a counter, a driver taking over loads, or staff acting for a counter. */
export interface PassTypedAt {
  did?: string;
  name?: string;
  driver?: boolean;
  staff?: boolean;
  /**
   * 2026-12-04 — one of the place's own people, by the key of their own sign-in (staffKeyOf): their wrong codes are counted
   * as theirs, not the place's, so one person's slips at a busy counter do not stop the others typing (the owner: "go ahead
   * with your suggestions"). The place is still `did` and `name`: it is the place a notice names.
   */
  by?: string;
}

/**
 * 2026-12-04 — A SLIP, NOT A GUESS (the owner: "go ahead with your suggestions"): a code one digit off this shift's, or with
 * two digits side by side swapped, is the code mistyped by somebody reading it off the driver's phone. It is refused in the
 * same words as any wrong code and counted nowhere — not against the counter's day, not towards the driver's new code. A
 * guesser learns nothing from it: the answer is the same, and about sixty codes in a million are a slip of any one code.
 * 2026-12-05 — the same rule for a vehicle's sticker and a bag's tag: it lives with them now (sticker-proof.ts).
 */
export { slipOf };

/** One vehicle a driver could start today on — projected for the picker, with whether it is free right now. */
export interface RecentVehicle {
  vehicleId: string;
  plate: string;
  vehicleClass: string;
  truckSubtype?: string;
  capacityKg: number;
  verified: boolean;
  /** Someone else is on shift with it — shown, not hidden, so "where is my bus?" has an answer. */
  busy: boolean;
  /** FP4 — the papers that have lapsed, in words. Non-empty: listed, marked, and refused at the coupling. */
  offRoad: string[];
  /** 2026-12-09 — taken out of service by SeeBuyGet staff (w2-fleet 1): why and since when, never who. */
  outOfService?: { reason: string; at: string };
  /** 2026-11-03 — what it runs on, as its owner said; absent where it was registered before it was asked. */
  energy?: string;
  /** 2026-11-12 — its load space in m³, where its owner or driver said it. */
  volumeM3?: number;
  /** 2026-11-13 — the loading equipment it carries besides handling by hand (a tail-lift, straps …). */
  equipment: Equipment[];
  /** 2026-11-13 — what it may tow, from its registration. */
  towLimits?: { brakedKg: number; unbrakedKg: number; grossKg?: number };
  /** 2026-11-03 — the courier’s own: theirs to say what it runs on (POST vehicles/:id/energy). */
  own?: true;
  /**
   * THE DASHBOARD STICKER — only for a vehicle NO FLEET OWNS.
   *
   * A shift starts by scanning the sticker on the dashboard, and a fleet prints those for its own
   * vehicles. An independent courier who registered their own van at signup had nowhere to get one: the
   * code existed on the record and appeared on no screen they could reach, which is what the user asked.
   *
   * Withheld where a fleet DOES own the vehicle, and that is not squeamishness. The sticker is a physical
   * thing on a dashboard, and handing its code to somebody's phone is handing them a coupling they could
   * do from anywhere — for a fleet's van that is the fleet's decision to make, not ours.
   */
  qr?: string;
}

/**
 * FleetService — the flexible driver↔vehicle coupling (Compendium Ch 19). Drivers and vehicles are
 * independent; an Assignment couples one driver to one vehicle (optionally on a corridor) for as long
 * as it is active, and can be ended + re-formed freely. Rules: both must be usable (driver ACTIVE +
 * licence valid, vehicle ACTIVE), the driver must be licence-cleared for the vehicle's class, and
 * neither may already be in an active coupling. `resolveBadge` is what the handover / bag-load flow
 * calls once a driver badge is scanned — it returns the coupled vehicle + its capacity/handling rules.
 */
@Injectable()
export class FleetService {
  // Durable: a running shift is what a counter hands parcels to. Kept in a plain Map, every restart ended
  // every shift in the network silently — found in the browser pass, when the fleet app said "0 on shift"
  // minutes after the demo had put a driver on the road. (Corridors had the same flaw, fixed in F1.)
  private readonly assignments = new PersistentMap<string, Assignment>('pudo-fleet-assignments');
  /**
   * The roads each driver has declared before, most recent first — durable, unlike the coupling itself.
   * A shift ends every evening and the app may be reinstalled, but "Hawassa → Addis" is still the road this
   * driver runs, and re-typing it every morning is exactly the friction that makes a driver skip declaring
   * at all — which is how the network stops knowing where anyone is going.
   */
  private readonly legHistory = new PersistentMap<string, DeclaredLeg[]>('pudo-driver-legs');
  /**
   * The vehicles each driver has actually driven, most recent first. Durable for the same reason the legs
   * are: a driver opens the app at a coffee table, not at the vehicle, and the honest answer to "which one
   * today?" is the one they drove yesterday. Scanning the dashboard QR stays the way a NEW vehicle enters
   * this list — the list is a shortcut for vehicles already known to this driver, not a way to name any
   * vehicle in the network.
   */
  private readonly vehicleHistory = new PersistentMap<string, string[]>('pudo-driver-vehicles');
  /**
   * What each shift's driver has already been told about its hours — kept beside the shifts, not on one: it is this
   * service's bookkeeping, and a shift is read by the driver, their office and the counter. By assignment id.
   */
  private readonly hoursTold = new PersistentMap<string, { near?: string; over?: string; breakDue?: string; breakOver?: string }>('pudo-fleet-hours-told');
  /**
   * 2026-12-18 — what each driver was told of their week's hours, by driver: the start of the week each was said in, so each is said once
   * a week however many shifts it runs over. Nothing else.
   */
  private readonly weekTold = new PersistentMap<string, { near?: string; over?: string }>('pudo-fleet-week-told');
  /**
   * The drivers WAITING for their rest to end, and when it does. Somebody is here because they asked — by pressing
   * "tell me when", or by trying to start and being turned away. Nobody else is told: nine hours after most working
   * days is the middle of the night, and a driver asleep has no use for the news. By driver.
   */
  private readonly restAsks = new PersistentMap<string, { askedAt: string; until: string }>('pudo-fleet-rest-asks');
  /**
   * THE CODE A DRIVER SHOWS AT A COUNTER, one per shift — kept beside the shifts, never on one: a shift is read by the
   * driver's office and by staff, and this is the one thing about it only the driver holds. By assignment id.
   *
   * A badge number alone handed parcels over. It is printed under the badge, a shop sees it at every handover, and the
   * list of them was readable by any sign-in — so anybody who had one could say it at a counter and be handed other
   * people's goods. The user, 2026-10-15: "only drivers can do what drivers can do".
   */
  private readonly handoverCodes = new PersistentMap<string, string>('pudo-fleet-handover-codes');
  /**
   * 2026-12-04 — the codes a shift had before five wrong ones replaced them, by assignment id: a step kept on a counter's
   * phone with one of them and sent after the driver began another shift is said as an earlier shift's, as one with that
   * shift's last code is (earlierShiftHad; the second review of 12-04).
   */
  private readonly replacedCodes = new PersistentMap<string, string[]>('pudo-fleet-handover-codes-replaced');
  /**
   * Wrong codes said against a shift, by assignment id. Kept over a restart since 2026-12-03: a server updated while
   * somebody guessed gave them five more tries.
   */
  private readonly wrongCodes = new PersistentMap<string, number>('pudo-fleet-handover-wrong');
  /**
   * 2026-12-04 — wrong pass codes typed by one counter (or one driver taking over loads) in its day, by its account: past
   * COUNTER_WRONG_PASSES it takes only a scanned pass until the day is out (the review of 12-04).
   */
  private readonly wrongPassesAt = new PersistentMap<string, { count: number; since: string }>('pudo-fleet-pass-wrong-at');
  /**
   * 2026-12-04 — the wrong codes already counted, by who typed them, the shift they were tried on and the code, with when:
   * the same wrong code again is no new guess (a counter that read who a badge is and then pressed hand over with the same
   * code, or pressed it twice), so it is refused in the same words and counted once (the owner: "go ahead with your
   * suggestions": a counter shows who a badge is as the pass is typed). In memory: a restart counts a repeat once more.
   */
  private readonly countedWrong = new Map<string, number>();
  /**
   * 2026-12-04 — the drivers who put a vehicle on their own list by starting a shift with its sticker though it was not on
   * it, by vehicle id. A new sticker for the vehicle takes it off their lists again: the office told of such a start makes
   * one, and the driver it was about could otherwise start the vehicle from their list the next day, with no sticker and
   * nobody told (the review of 12-04).
   */
  private readonly stickerReached = new PersistentMap<string, string[]>('pudo-fleet-sticker-reached');
  /**
   * 2026-12-03 — the secret in the pass's QR code, by assignment id: what a scan of the driver's phone carries and the six
   * digits read out do not. Where a code typed is not enough (a breakdown's loads taken over with no sure position), the
   * pass is scanned. Replaced with the code.
   */
  private readonly passSecrets = new PersistentMap<string, string>('pudo-fleet-pass-secrets');

  constructor(
    private readonly drivers: DriverService,
    private readonly vehicles: VehicleService,
    private readonly corridors: CorridorService,
    private readonly events: EventBus,
    // Round 39 — the risk register asks which corridor a driver is on, to propose a raise where tampering was carried.
    @Optional() risk?: RiskRegisterService,
    // Optional for the same reason: without it no driver is ever at rest.
    @Optional() private readonly rest?: RestingAccounts,
    // 2026-11-13 — the trailers kept by couriers and fleets, hitched on a shift (trailer plan D2). Optional: without it none is.
    @Optional() private readonly trailers?: TrailerService,
  ) {
    risk?.registerCorridorOf((did) => this.activeForDriver(did)?.corridorId);
  }

  /** 2027-01-01 — whether something is still on this driver's vehicle, bag, load or parcel: asked of the stop desk, which knows both (stop-desk.service.ts). */
  private holdsAboard?: (driverDid: string) => boolean;
  registerAboard(holds: (driverDid: string) => boolean): void {
    this.holdsAboard = holds;
  }

  /** Couple a driver to a vehicle (the flexible bond), optionally declaring the leg they are running. */
  couple(driverDid: string, vehicleId: string, corridorId?: string, leg?: LegInput): Assignment {
    const driver = this.drivers.get(driverDid);
    const vehicle = this.vehicles.get(vehicleId);
    // FP4 — a refusal names the paper: "off the road: Insurance lapsed 3 Sep 2026" is something a driver can act on
    // at six in the morning; "cannot be coupled" is not.
    // 2027-01-01 — a driver staff stopped, who brings what is aboard first, starts a shift to do that (the stop desk): nothing new is given.
    if (!this.drivers.canOperate(driverDid) && !(this.drivers.bringsFirst?.(driverDid) && this.holdsAboard?.(driverDid))) {
      const why = this.drivers.offRoadReasonsSaid?.(driverDid) ?? this.drivers.offRoadReasons(driverDid);
      throw refused('CANNOT_COUPLE', why.length ? said('refuse.fleet.driverCannotStart', { why: listOf(why, '; ') }) : said('refuse.fleet.driverStatusNotCoupled', { status: codeSaid('driver', driver.status) }));
    }
    if (!this.vehicles.isUsable(vehicleId)) {
      const why = this.vehicles.offRoadReasonsSaid?.(vehicleId) ?? this.vehicles.offRoadReasons(vehicleId);
      throw refused('CANNOT_COUPLE', why.length ? said('refuse.fleet.vehicleOffRoad', { plate: vehicle.plate, why: listOf(why, '; ') }) : said('refuse.fleet.vehicleStatusNotCoupled', { status: codeSaid('vehicle', vehicle.status) }));
    }
    if (!this.drivers.clearedFor(driverDid, vehicle.vehicleClass)) throw refused('CANNOT_COUPLE', said('refuse.fleet.driverNotCleared', { kind: vehicleClassSaid(vehicle.vehicleClass) }));
    /*
     * WHOSE VEHICLE IT IS decides who may drive it.
     *
     * Nothing asked. Any driver who scanned a dashboard sticker — or typed a vehicle id, which is the same act —
     * started a shift on it, and every load that followed was recorded against their own fleet: a fleet's truck,
     * its insurance, under somebody else's name. Taking a driver off a fleet meant nothing while they could still
     * scan its stickers. A fleet's vehicle is for that fleet's drivers; a courier's own van is for that courier.
     */
    this.assertWhoseVehicle(driver, vehicle);
    if (this.activeForDriver(driverDid)) throw refused('ALREADY_COUPLED', said('refuse.fleet.driverAlreadyCoupled'));
    if (this.activeForVehicle(vehicleId)) throw refused('ALREADY_COUPLED', said('refuse.fleet.vehicleAlreadyCoupled'));
    if (corridorId) this.corridors.requireUsableBy(corridorId, driver.managerDid);
    // FP8 — rest after a working day, before the next one starts. A short coupling owes none. 2026-12-18 — the rest of
    // the driver's country.
    const rest = this.restHoursSince(driverDid);
    const restNeeded = this.hoursRuleOf(driverDid).restHours;
    if (rest != null && rest < restNeeded) {
      // Somebody turned away for rest has said, by trying, that they are waiting to start: they are told when they can.
      this.askRestNotice(driverDid);
      throw refused('HOURS_EXCEEDED', said('refuse.fleet.restFirst', { rested: numberShown(rest.toFixed(1), rest, 1), needed: restNeeded }));
    }
    // 2026-12-18 — and the weekly rest, where the country counts a week (shift-week.ts): no unbroken rest of its length in the 7 days
    // before this shift, refused with when they can start, and told then as for the daily rest.
    const weekly = this.weeklyRestEndsAt(driverDid, Date.now());
    if (weekly != null && weekly > Date.now()) {
      this.askRestNotice(driverDid);
      const zone = this.zoneOfDriver(driverDid, weekly);
      const startAt = new Date(weekly).toISOString();
      throw refused('HOURS_EXCEEDED', said('refuse.fleet.weeklyRestFirst', { needed: this.hoursRuleOf(driverDid).weeklyRestHours, time: at(new Date(weekly).toLocaleString('en-GB', { timeZone: zone, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), startAt, zone) }), { restUntil: startAt });
    }
    // On shift again: whatever they were waiting to hear, they no longer are.
    this.restAsks.delete(driverDid);

    const assignment: Assignment = {
      assignmentId: `asg_${randomBytes(6).toString('hex')}`,
      driverDid,
      vehicleId,
      // 2026-12-18 — whose download the shift is in: the fleet the driver drives for as it starts (shift-export.ts).
      ...(driver.managerDid ? { fleetDid: driver.managerDid } : {}),
      corridorId,
      work: leg ? this.normalizeLeg(leg) : undefined,
      status: 'active',
      startedAt: new Date().toISOString(),
    };
    this.assignments.set(assignment.assignmentId, assignment);
    this.rememberVehicle(driverDid, vehicleId);
    if (assignment.work?.kind === 'leg') this.rememberLeg(driverDid, assignment.work);
    this.drivers.setAssignedVehicle(driverDid, vehicleId);
    void this.events.publish(GlosEvent.Pudo.DriverCoupled, { assignmentId: assignment.assignmentId, driverDid, vehicleId, vehicleClass: vehicle.vehicleClass, corridorId }, { source: 'pudo' }).catch(() => undefined);
    return assignment;
  }

  /**
   * THE OFFICE SAYS WHICH VEHICLE — AND STARTS NOTHING.
   *
   * It used to couple a driver from the office, which is a shift started for somebody who may not be there: the
   * load that follows is on that driver's name, and the user's view (2026-10-01) is that this is not fair to the
   * driver — "the driver is responsible for his load", so nobody else says they are at the wheel. The office keeps
   * what is its own to decide, the vehicle: it goes to the head of the driver's "which vehicle today?" list, and
   * the shift begins when the DRIVER starts it, with their PIN.
   */
  suggestVehicle(driverDid: string, vehicleId: string): { driverDid: string; vehicleId: string; plate: string } {
    const driver = this.drivers.get(driverDid);
    const vehicle = this.vehicles.get(vehicleId);
    if (!driver.managerDid || vehicle.managerDid !== driver.managerDid) {
      throw refused('CANNOT_COUPLE', said('refuse.fleet.notSameFleet', { plate: vehicle.plate, driver: driver.displayName }));
    }
    if (!this.drivers.clearedFor(driverDid, vehicle.vehicleClass)) throw refused('CANNOT_COUPLE', said('refuse.fleet.nameNotCleared', { driver: driver.displayName, kind: vehicleClassSaid(vehicle.vehicleClass) }));
    this.rememberVehicle(driverDid, vehicleId);
    // 2026-12-04 — the office's own word: no longer a vehicle this driver reached by a sticker start off the list.
    const reached = this.stickerReached.get(vehicleId);
    if (reached?.includes(driverDid)) this.stickerReached.set(vehicleId, reached.filter((d) => d !== driverDid));
    void this.events.publish(GlosEvent.Pudo.DriverVehicleSuggested, { driverDid, vehicleId, plate: vehicle.plate, vehicleClass: vehicle.vehicleClass }, { source: 'pudo' }).catch(() => undefined);
    return { driverDid, vehicleId, plate: vehicle.plate };
  }

  /**
   * Start a work shift: the driver scans the vehicle's dashboard QR → couples to it. This is how both
   * the driver and the vehicle are "activated" for the day; closing the session decouples them.
   */
  startSession(driverDid: string, vehicleScan: string, leg?: LegInput, check?: string): Assignment {
    const vehicle = this.vehicles.byQr(vehicleScan);
    if (!vehicle) throw refused('NOT_FOUND', said('refuse.fleet.unknownQr'));
    // 2026-12-03 — whose it is first, so a driver it is not for is told so without a try counted against its sticker…
    const driver = this.drivers.get(driverDid);
    this.assertWhoseVehicle(driver, vehicle);
    // 2026-12-03 — not on the driver's own list (not driven lately, not put there by the office): its office hears of the
    // shift once it starts (below) — a photograph of the sticker scans like the sticker (the owner: "improve as recommended").
    const onList = this.recentVehicles(driverDid).some((v) => v.vehicleId === vehicle.vehicleId);
    // …then the sticker in front of the phone: its QR code, or its plate with the check code (the owner: "a QR and a code
    // that needs to match"). A plate alone, which anybody reads off the road, no longer starts a shift.
    const typingWasClosed = this.vehicles.typingClosed(vehicle);
    let shownBy: 'scanned' | 'typed';
    try {
      shownBy = this.vehicles.proveHeld(vehicle, { qr: vehicleScan, check });
    } catch (e) {
      // The try that closed typing (the fifth wrong one): the office is told, by whom — a mistyping driver of its own, or not.
      // 2026-12-04 — and how: a check code typed, or a QR code with another secret scanned — an old sticker still on it, or a
      // copy (the review of 12-04: the notice said a check code was typed when the old sticker had been scanned).
      if (vehicle.managerDid && !typingWasClosed && this.vehicles.typingClosed(vehicle)) {
        this.tellOffice(GlosEvent.Pudo.StickerTypingClosed, { fleetDid: vehicle.managerDid, vehicleId: vehicle.vehicleId, plate: vehicle.plate, driverDid, driverName: driver.displayName, shownBy: stickerParts(vehicleScan).secret ? 'scanned' : 'typed' });
      }
      throw e;
    }
    const assignment = this.couple(driverDid, vehicle.vehicleId, undefined, leg);
    if (vehicle.managerDid && !onList) {
      // 2026-12-04 — kept, so a new sticker for it takes it off this driver's list again (stickerRenewed).
      this.stickerReached.set(vehicle.vehicleId, [...new Set([...(this.stickerReached.get(vehicle.vehicleId) ?? []), driverDid])]);
      this.tellOffice(GlosEvent.Pudo.VehicleStartedBySticker, { fleetDid: vehicle.managerDid, vehicleId: vehicle.vehicleId, plate: vehicle.plate, driverDid, driverName: driver.displayName, shownBy });
    }
    return assignment;
  }

  /**
   * 2026-12-04 — A NEW STICKER FOR A VEHICLE TAKES IT OFF THE LISTS IT REACHED BY A STICKER START OFF THE LIST (the review of
   * 12-04): the office told "{driver} started a shift on {plate} by its sticker" makes a new sticker, and that driver could
   * still start it from their own list the next day, with no sticker and nobody told. A shift running now runs on: the
   * office ends it if it should not. Says whose lists it left.
   */
  stickerRenewed(vehicleId: string): string[] {
    const reached = this.stickerReached.get(vehicleId) ?? [];
    for (const did of reached) {
      const history = this.vehicleHistory.get(did);
      if (history?.includes(vehicleId)) this.vehicleHistory.set(did, history.filter((id) => id !== vehicleId));
    }
    this.stickerReached.delete(vehicleId);
    return reached;
  }

  /** 2026-12-03 — a fleet's office told of its vehicle's sticker (NotificationDispatcher, kind vehicle_sticker). Never in the way. */
  private tellOffice(event: string, payload: VehicleStickerNotice): void {
    void this.events.publish(event, payload, { source: 'pudo' }).catch(() => undefined);
  }

  /**
   * 2026-12-04 — whose vehicle it is, asked before anything about it is said to a driver starting a shift: its last reading,
   * or the company asking for its daily check (the review of 12-04).
   */
  assertMayDrive(driverDid: string, vehicleId: string): void {
    this.assertWhoseVehicle(this.drivers.get(driverDid), this.vehicles.get(vehicleId));
  }

  /** WHOSE VEHICLE IT IS decides who may drive it: a fleet's for its drivers, a courier's own for that courier. */
  private assertWhoseVehicle(driver: { did: string; managerDid?: string }, vehicle: { plate: string; managerDid?: string; ownerDriverDid?: string }): void {
    if (vehicle.managerDid && vehicle.managerDid !== driver.managerDid) {
      throw refused('CANNOT_COUPLE', said('refuse.fleet.notYourFleetVehicle', { plate: vehicle.plate }));
    }
    if (vehicle.ownerDriverDid && vehicle.ownerDriverDid !== driver.did) {
      throw refused('CANNOT_COUPLE', said('refuse.fleet.anotherCouriersVehicle', { plate: vehicle.plate }));
    }
  }

  /**
   * 2026-12-03 — A SHIFT STARTED FROM THE DRIVER'S OWN LIST, without the sticker: only a vehicle on it — one they drove
   * before (after scanning it), one of their own, or the one their fleet put there for today (suggestVehicle). Any other
   * vehicle id was taken as if scanned, so a driver who learned one could start a shift on any vehicle of the fleet from
   * home; that one is scanned, or its plate typed with its check code.
   */
  assertOnOwnList(driverDid: string, vehicleId: string): void {
    if (this.recentVehicles(driverDid).some((v) => v.vehicleId === vehicleId)) return;
    const vehicle = this.vehicles.get(vehicleId);
    throw refused('CANNOT_COUPLE', said('refuse.sticker.vehicleNotOnList', { plate: vehicle.plate }));
  }

  /**
   * The vehicles this driver could start on today: the ones they have driven before, newest first.
   *
   * A driver opens the app over a coffee, not at the vehicle, so requiring the dashboard QR to begin the
   * day made the first act of every morning "walk to the bus first". A vehicle someone ELSE is on shift with
   * is listed and marked, not hidden: "where is my bus?" deserves an answer, and the coupling rule refuses
   * it anyway. Unknown/retired ids simply fall out — a scrapped vehicle stops being offered.
   */
  recentVehicles(driverDid: string, say: SayWhy = inEnglish): RecentVehicle[] {
    const known = this.vehicles.list();
    const history = this.vehicleHistory.get(driverDid) ?? [];
    // 2026-11-21 — and every vehicle of their own, however many others they drove since: the history keeps five, and a
    // courier with a second car of their own must never find their first gone from the list it is started from.
    const own = known.filter((v) => !v.managerDid && v.ownerDriverDid === driverDid && !history.includes(v.vehicleId)).map((v) => v.vehicleId);
    return [...history, ...own]
      .map((id) => known.find((v) => v.vehicleId === id))
      .filter((v): v is NonNullable<typeof v> => !!v && v.status !== 'RETIRED')
      .map((v) => ({
        vehicleId: v.vehicleId,
        plate: v.plate,
        vehicleClass: v.vehicleClass,
        truckSubtype: v.truckSubtype,
        capacityKg: v.capacityKg,
        // 2026-11-12/13 — its load space and loading equipment, as its owner says (shown on the driver's list, changed by its owner).
        ...(v.volumeM3 != null ? { volumeM3: v.volumeM3 } : {}),
        equipment: v.equipment.filter((e) => e !== 'MAN'),
        // 2026-11-13 — what it may tow, from its registration (trailer plan D3).
        ...(v.towLimits ? { towLimits: { brakedKg: v.towLimits.brakedKg, unbrakedKg: v.towLimits.unbrakedKg, ...(v.towLimits.grossKg != null ? { grossKg: v.towLimits.grossKg } : {}) } } : {}),
        verified: v.verified,
        busy: !!this.activeForVehicle(v.vehicleId),
        // 2026-12-09 — said in the driver's language (weakness C).
        offRoad: (this.vehicles.offRoadReasonsSaid?.(v.vehicleId) ?? this.vehicles.offRoadReasons(v.vehicleId)).map(say),
        ...(v.outOfService ? { outOfService: { reason: v.outOfService.reason, at: v.outOfService.at } } : {}),
        ...(v.energy ? { energy: v.energy } : {}),
        ...(!v.managerDid && v.ownerDriverDid === driverDid ? { own: true as const } : {}),
        ...(v.managerDid ? {} : { qr: v.qr }),
      }));
  }

  /**
   * AN OWNER-DRIVER'S OWN VEHICLE, KNOWN BEFORE THEY HAVE EVER DRIVEN IT.
   *
   * `recentVehicles` is a history, so it is empty on somebody's first morning — which was fine while
   * every vehicle belonged to a fleet that had already put drivers in it, and wrong the moment a courier
   * could register their own van at signup. Without this they would open the app, be told to scan the
   * sticker on the dashboard, and find no sticker: the vehicle they had just declared existed in the
   * network and not on their screen.
   *
   * Seeding the history is the honest way to say it. It is their vehicle; the list is what they may start
   * on; and the first real coupling moves it to the head the same way any other would.
   */
  /**
   * 2026-11-21 — when a shift last ran on this vehicle: now, while one runs; absent where none ever did. 2026-12-18 — where its shifts
   * were deleted (12 months after they ended), the day it was last used, kept on the vehicle (VehicleService.noteUsedOn).
   */
  lastShiftOn(vehicleId: string, now: number = Date.now()): string | undefined {
    let last: string | undefined;
    for (const a of this.assignments.values()) {
      if (a.vehicleId !== vehicleId) continue;
      const at = a.status === 'ended' && a.endedAt ? a.endedAt : new Date(now).toISOString();
      if (!last || at > last) last = at;
    }
    return last ?? this.vehicles.vehicleOrNone?.(vehicleId)?.lastUsedOn;
  }

  claimOwnVehicle(driverDid: string, vehicleId: string): void {
    this.rememberVehicle(driverDid, vehicleId);
  }

  /** Keep the vehicle at the head of this driver's history (the same road-re-run rule as the legs). */
  private rememberVehicle(driverDid: string, vehicleId: string): void {
    const rest = (this.vehicleHistory.get(driverDid) ?? []).filter((id) => id !== vehicleId);
    this.vehicleHistory.set(driverDid, [vehicleId, ...rest].slice(0, VEHICLE_HISTORY));
  }

  /* --- the declared leg: where this driver is actually going --- */

  /**
   * Declare (or re-declare) the leg for the current shift. Re-declaring is the normal case, not an edit of a
   * mistake: a driver who has reached Addis turns round, and the road they are on now is the opposite of the
   * one they named this morning. Refused off shift — a leg belongs to a coupling, and there is nothing to
   * feed shipments into when nobody is driving.
   */
  declareLeg(driverDid: string, leg: LegInput): Assignment {
    const active = this.activeForDriver(driverDid);
    if (!active) throw refused('NOT_COUPLED', said('refuse.fleet.shiftBeforeGoing'));
    const declared = this.normalizeLeg(leg);
    active.work = declared;
    this.rememberLeg(driverDid, declared);
    return active;
  }

  /**
   * 2026-12-22 — THE ROAD IS DONE (the driver app's "Route done", asked on arriving at its end). The road is taken off the shift —
   * matching falls back to the patch around where the phone is, as before anything was said — and where and when it ended is kept
   * for the fleet office ("Arrived at …"). A shift with no road has nothing to finish: it is returned as it is.
   */
  legDone(driverDid: string, now: number = Date.now()): Assignment {
    const active = this.activeForDriver(driverDid);
    if (!active) throw refused('NOT_COUPLED', said('refuse.fleet.shiftBeforeGoing'));
    if (active.work?.kind !== 'leg') return active;
    active.lastArrival = { label: active.work.toLabel, at: active.work.arrivedAt ?? new Date(now).toISOString() };
    active.work = undefined;
    return active;
  }

  /**
   * Declare a PATCH instead of a road: "I take work within this many km of me". The radius is the whole
   * declaration — there is no centre, because the centre is wherever the rider currently is.
   */
  declareArea(driverDid: string, radiusKm: number): Assignment {
    const active = this.activeForDriver(driverDid);
    if (!active) throw refused('NOT_COUPLED', said('refuse.fleet.shiftBeforeWorking'));
    if (!Number.isFinite(radiusKm) || radiusKm < 1 || radiusKm > MAX_WORK_RADIUS_KM) {
      throw refused('INVALID_INPUT', said('refuse.fleet.pickDistance', { max: MAX_WORK_RADIUS_KM }));
    }
    active.work = { kind: 'area', radiusKm: Math.round(radiusKm), declaredAt: new Date().toISOString() };
    return active;
  }

  /**
   * Take the road implied by a load the driver just accepted — but only where they have not said one
   * themselves, and only if they have not switched this off.
   *
   * Claiming a load is a statement about where you are going, and the network used to discard it: a driver
   * who had just committed to carry a bag to Karen went on being matched against nothing, and the loads
   * sitting on that same road stayed invisible. This is the inference, and it is deliberately timid.
   *
   * It NEVER overrides a declaration. A driver who said "Nakuru" this morning and then carries a bag two
   * streets has not changed their mind, and quietly rewriting their road with something we worked out would
   * be the app arguing with the person driving. Same restraint for an area: a rider working a patch has
   * chosen a shape this cannot improve on.
   *
   * Returns whether it took, so the caller can tell the driver what just happened.
   */
  deriveLegFromLoad(driverDid: string, leg: LegInput): boolean {
    const active = this.activeForDriver(driverDid);
    if (!active || active.derivedLegOff) return false;
    if (active.work) return false; // they have already said — theirs wins, always
    active.work = { ...this.normalizeLeg(leg), source: 'derived' };
    // Deliberately NOT remembered in the leg history: that list is roads a driver chose and may want to
    // re-run, and seeding it with our own guesses would make their own history less useful every trip.
    return true;
  }

  /**
   * Switch off a road we worked out (or let it back on).
   *
   * Off also clears the derived road itself — leaving it in place while promising it is off would be the
   * worst of both. A road the DRIVER declared is untouched: this is not the control for that.
   */
  setDerivedLeg(driverDid: string, on: boolean): Assignment {
    const active = this.activeForDriver(driverDid);
    if (!active) throw refused('NOT_COUPLED', said('refuse.fleet.notOnShift'));
    active.derivedLegOff = !on;
    if (!on && active.work?.kind === 'leg' && active.work.source === 'derived') active.work = undefined;
    return active;
  }

  /** How this driver takes work on the shift they are on, if they have said. */
  workFor(driverDid: string): DeclaredWork | undefined {
    return this.activeForDriver(driverDid)?.work;
  }

  /* --- snoozing new offers --- */

  /**
   * Hold new offers for a while. `minutes` undefined means "until I say" — the driver comes back to it.
   *
   * The duration is chosen at the moment of snoozing rather than living in a settings screen, because the
   * only time anyone knows how long they need is when they are stopping. A snooze a tired driver forgets is
   * a driver who gets no work all afternoon and blames the app, so most of them expire on their own.
   */
  snooze(driverDid: string, minutes?: number, asBreak = false, now: number = Date.now()): Assignment {
    const active = this.activeForDriver(driverDid);
    if (!active) throw refused('NOT_COUPLED', said('refuse.fleet.notOnShift'));
    // 2026-12-18 — A BREAK (shift-breaks.ts): its length said, within reason; refused before anything is written.
    if (asBreak && (minutes == null || !Number.isInteger(minutes) || minutes < BREAK_MIN_MIN || minutes > BREAK_MAX_MIN)) {
      throw refused('INVALID_INPUT', said('refuse.fleet.breakRange', { min: BREAK_MIN_MIN, max: BREAK_MAX_MIN }));
    }
    if (!asBreak && minutes != null && (!Number.isFinite(minutes) || minutes <= 0 || minutes > MAX_SNOOZE_MIN)) {
      throw refused('INVALID_INPUT', said('refuse.fleet.snoozeRange', { max: MAX_SNOOZE_MIN }));
    }
    // A break running ends here, whatever follows: a new break in its place, or offers held while the driver goes on.
    this.endBreak(active, now);
    // No duration = the far end of this shift. It cannot outlive the coupling either way (uncouple drops it).
    const until = new Date(now + (minutes ?? MAX_SNOOZE_MIN) * 60_000).toISOString();
    if (asBreak) active.breaks = [...(active.breaks ?? []), { from: new Date(now).toISOString(), until }].slice(-BREAKS_KEPT);
    active.snoozedUntil = until;
    this.assignments.set(active.assignmentId, active);
    return active;
  }

  /** Take work again, now. Always available — a snooze must never be a state you cannot leave. 2026-12-18 — ends a break early too. */
  resume(driverDid: string, now: number = Date.now()): Assignment {
    const active = this.activeForDriver(driverDid);
    if (!active) throw refused('NOT_COUPLED', said('refuse.fleet.notOnShift'));
    this.endBreak(active, now);
    active.snoozedUntil = undefined;
    this.assignments.set(active.assignmentId, active);
    return active;
  }

  /** 2026-12-18 — the break running on this shift, ended now by its driver: its real end kept beside the planned one. */
  private endBreak(active: Assignment, now: number): void {
    const running = breakNow(active.breaks, now);
    if (!running) return;
    active.breaks = (active.breaks ?? []).map((b) => (b === running ? { ...b, endedAt: new Date(now).toISOString() } : b));
  }

  /** 2026-12-18 — until when this driver is on a break: the planned end of the break running now; nothing when none runs. */
  onBreakUntil(driverDid: string, now: number = Date.now()): string | undefined {
    return breakNow(this.activeForDriver(driverDid)?.breaks, now)?.until;
  }

  /** 2026-12-18 — what is left of this driver's break, in milliseconds (0 when none runs): what a receiver's expected time moves on by. */
  breakLeftMs(driverDid: string, now: number = Date.now()): number {
    return breakLeftMs(this.activeForDriver(driverDid)?.breaks, now);
  }

  /**
   * 2026-12-18 — THE BREAK AS THE DRIVER'S HOME SCREEN SAYS IT: the break running (from, until), or — for the driver's own sign-in only
   * (`own`) — whether one is due, how long they have been on shift since the last (breaks not counted) and since when. A break due is
   * the driver's own: their office sees only that they are on one. Nothing off shift.
   */
  breakFor(driverDid: string, own: boolean, now: number = Date.now()): { from?: string; until?: string; due?: Omit<BreakDue, 'due'> } | undefined {
    const active = this.activeForDriver(driverDid);
    if (!active) return undefined;
    const running = breakNow(active.breaks, now);
    if (running) return { from: running.from, until: running.until };
    if (!own) return {};
    // 2026-12-18 — "time for a break" only where the country keeps the reminder on.
    const rule = this.hoursOfDriver(driverDid);
    if (!rule.breakReminder) return {};
    const due = breakDue(active.startedAt, active.breaks, now, rule);
    return due.due ? { due: { workedMin: due.workedMin, since: due.since, afterBreak: due.afterBreak } } : {};
  }

  /** 2026-12-18 — the driving hours of the country this driver works in; the defaults where it cannot be read. */
  private hoursOfDriver(driverDid: string): DriverHours {
    // 2026-12-18 — by the shift's vehicle too, where the country keeps a heavy set (hoursRuleOf).
    return this.hoursRuleOf(driverDid);
  }

  /**
   * 2026-12-18 — WHAT IS DUE TO BE SAID ABOUT BREAKS, RIGHT NOW — taken, as the hours notices are: each noted as said before it is
   * handed over, so it is said once however often the sweep runs.
   *   due   a break is due (shift-breaks.ts breakDue): said once for each stretch of work, quietly — the driver may be driving
   *   over  a break reached its planned end without the driver ending it: said once, at that minute, and not long after it
   */
  takeBreakNotices(now: number = Date.now()): Array<{ kind: 'due' | 'over'; driverDid: string; workedMin?: number; since?: string; afterBreak?: boolean }> {
    const due: Array<{ kind: 'due' | 'over'; driverDid: string; workedMin?: number; since?: string; afterBreak?: boolean }> = [];
    for (const a of this.assignments.values()) {
      if (a.status !== 'active') continue;
      let told = this.hoursTold.get(a.assignmentId) ?? {};
      const last = a.breaks?.[a.breaks.length - 1];
      if (last && !last.endedAt && Date.parse(last.until) <= now && told.breakOver !== last.from) {
        told = { ...told, breakOver: last.from };
        this.hoursTold.set(a.assignmentId, told);
        // Told at the minute it is true: a server that was not looking then says nothing hours later.
        if (now - Date.parse(last.until) <= REST_NOTICE_LATE_MS) due.push({ kind: 'over', driverDid: a.driverDid });
      }
      // 2026-12-18 — the reminder only where the country keeps it on; the end of a break is said either way (it was the driver's own).
      const rule = this.hoursOfDriver(a.driverDid);
      if (!rule.breakReminder) continue;
      const d = breakDue(a.startedAt, a.breaks, now, rule);
      if (d.due && told.breakDue !== d.since) {
        this.hoursTold.set(a.assignmentId, { ...told, breakDue: d.since });
        due.push({ kind: 'due', driverDid: a.driverDid, workedMin: d.workedMin, since: d.since, afterBreak: d.afterBreak });
      }
    }
    return due;
  }

  /**
   * Is this driver taking new work right now? False while a snooze is live — and an expired snooze is cleared as it
   * is read, so the driver's own screen and the matcher can never disagree about whether it has run out — and while
   * the driver's account is muted (2026-10-22): a mute is the snooze that lasts until they lift it.
   */
  acceptingWork(driverDid: string, now: number = Date.now()): boolean {
    // 2026-12-07 — and never while kept off the road (an ID hold, a staff stop, a lapsed paper): nothing new is offered to a
    // driver every door would refuse, so the offers, the bag offers and the staff's list of who could take a bag fall silent.
    if (!this.takesNew(driverDid, now)) return false;
    if (this.rest?.isResting(driverDid)) return false;
    const active = this.activeForDriver(driverDid);
    // 2026-12-18 — never during a break, whatever became of the hold that came with it.
    if (breakNow(active?.breaks, now)) return false;
    if (!active?.snoozedUntil) return true;
    if (new Date(active.snoozedUntil).getTime() > now) return false;
    active.snoozedUntil = undefined;
    return true;
  }

  /** The roads this driver has run before, most recent first — what the app offers instead of re-typing. */
  recentLegs(driverDid: string): DeclaredLeg[] {
    return [...(this.legHistory.get(driverDid) ?? [])];
  }

  private normalizeLeg(leg: LegInput): DeclaredLeg {
    const fromLabel = leg?.fromLabel?.trim();
    const toLabel = leg?.toLabel?.trim();
    if (!fromLabel || !toLabel) throw refused('FIELD_REQUIRED', said('refuse.fleet.legNeedsEnds'));
    for (const p of [leg.from, leg.to]) {
      if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lng)) {
        throw refused('INVALID_INPUT', said('refuse.fleet.legNeedsPoint'));
      }
    }
    // 'declared' unless a caller overrides it — the safe default, because a road nobody marked is a road
    // somebody said, and the app must never present its own guess as the driver's word.
    return { kind: 'leg', fromLabel, from: { lat: leg.from.lat, lng: leg.from.lng }, toLabel, to: { lat: leg.to.lat, lng: leg.to.lng }, declaredAt: new Date().toISOString(), source: 'declared' };
  }

  /** Keep the leg at the head of this driver's history, deduped by its two ends (the same road, re-run). */
  private rememberLeg(driverDid: string, leg: DeclaredLeg): void {
    const key = (l: DeclaredLeg) => `${l.fromLabel.toLowerCase()}→${l.toLabel.toLowerCase()}`;
    const rest = (this.legHistory.get(driverDid) ?? []).filter((l) => key(l) !== key(leg));
    this.legHistory.set(driverDid, [leg, ...rest].slice(0, LEG_HISTORY));
  }

  /**
   * End the work shift (close session) → decouple driver + vehicle. `observedAt`: when the driver ended it, by their phone. 2026-12-18 —
   * `by`: who ended it, kept on the shift (the driver, unless the door says otherwise).
   */
  endSession(driverDid: string, observedAt?: string, by: ShiftEndedBy = 'driver'): Assignment {
    return this.uncouple(driverDid, observedAt, undefined, by);
  }

  /* ------------------------------------------------------------ FP8: hours of service -- */

  /** Hours of this working day on the current shift (2026-12-23 — since the last rest taken on it: dayStartOf); 0 off duty. */
  hoursOnDuty(driverDid: string, now: number = Date.now()): number {
    const a = this.activeForDriver(driverDid);
    if (!a) return 0;
    return Math.max(0, Math.round(((now - Date.parse(dayStartOf(a))) / 3_600_000) * 100) / 100);
  }

  /**
   * 2026-12-23 — A REST TAKEN WHILE THE SHIFT STAYED OPEN (shift-breaks.ts dayStartOf), kept on the shift: its hours begin again at `to`,
   * and what is said once a day about them may be said again. Written when it is new or five minutes longer than it was kept: a phone on
   * a table sends its place every few minutes all night.
   */
  recordRest(driverDid: string, from: number, to: number, how: 'stood' | 'said'): Assignment | undefined {
    const a = this.activeForDriver(driverDid);
    if (!a || to <= from) return a;
    const kept = a.breaks?.find((b) => b.rest && Date.parse(b.from) === from);
    if (kept && to - breakEnd(kept) < 5 * 60_000) return a;
    a.breaks = withRest(a.breaks, from, to, how);
    delete a.restAsk;
    this.assignments.set(a.assignmentId, a);
    const told = this.hoursTold.get(a.assignmentId);
    if (told?.near || told?.over) this.hoursTold.set(a.assignmentId, { ...(told.breakDue ? { breakDue: told.breakDue } : {}), ...(told.breakOver ? { breakOver: told.breakOver } : {}) });
    return a;
  }

  /** 2026-12-23 — nothing seen of this driver for as long as a rest, and nothing that proves it was one: they are asked (answerRest). */
  askRest(driverDid: string, from: number, to: number): void {
    const a = this.activeForDriver(driverDid);
    // Asked already of this silence: where it ended stays as it was first seen — a driver at work since has not rested till now.
    if (!a || to <= from || (a.restAsk && Date.parse(a.restAsk.from) === from)) return;
    a.restAsk = { from: new Date(from).toISOString(), to: new Date(to).toISOString() };
    this.assignments.set(a.assignmentId, a);
  }

  /**
   * "DID YOU REST?" ANSWERED (2026-12-23) — the driver's own word, as a tachograph takes a rest by hand (EU 165/2014 art. 34(3)): yes, and
   * their hours begin again where the silence ended; no, and they run on, and that silence is not asked about again. Nothing asked:
   * nothing happens. Only the times the server saw are kept, never times somebody typed.
   */
  answerRest(driverDid: string, rested: boolean, now: number = Date.now()): void {
    const a = this.activeForDriver(driverDid);
    if (!a) throw refused('NOT_COUPLED', said('refuse.fleet.notOnShift'));
    const ask = a.restAsk;
    if (!ask) return;
    a.restAnsweredAt = new Date(now).toISOString();
    delete a.restAsk;
    this.assignments.set(a.assignmentId, a);
    if (rested) this.recordRest(driverDid, Date.parse(ask.from), Date.parse(ask.to), 'said');
  }

  /** A shift whose last working day was one (REST_OWED_AFTER_HOURS or longer), ended: a rest is owed after it. */
  private owesRest(a: Assignment): boolean {
    return a.status === 'ended' && Boolean(a.endedAt) && Date.parse(a.endedAt!) - Date.parse(dayStartOf(a)) >= REST_OWED_AFTER_HOURS * 3_600_000;
  }

  /** Hours since the last REAL working day ended (a shift of at least REST_OWED_AFTER_HOURS); null when there was none. */
  restHoursSince(driverDid: string, now: number = Date.now()): number | null {
    const ended = [...this.assignments.values()]
      .filter((a) => a.driverDid === driverDid && this.owesRest(a))
      .sort((x, y) => new Date(y.endedAt!).getTime() - new Date(x.endedAt!).getTime());
    if (!ended.length) return null;
    return Math.round(((now - new Date(ended[0].endedAt!).getTime()) / 3_600_000) * 100) / 100;
  }

  /**
   * 2026-12-18 — THE DRIVING HOURS THIS DRIVER WORKS UNDER: those of their country of work (their fleet's, else their own),
   * as it set them on its tick list and a second person confirmed, else the defaults. A driver whose record cannot be read
   * works under the defaults: a shift somebody is on is still held to a limit.
   */
  hoursRuleOf(driverDid: string, vehicleId?: string): DriverHours {
    const rule = driverHoursOf(this.countryOfDriver(driverDid));
    if (!rule.heavySet) return rule;
    // 2026-12-18 — THE HEAVY SET, where the country switched it on, by the shift's vehicle: the one named (a shift starting), else the
    // shift running, else the last one ended (the rest after it is the rest of that day's vehicle).
    const vid = vehicleId ?? this.activeForDriver(driverDid)?.vehicleId ?? this.lastShiftOf(driverDid)?.vehicleId;
    return hoursForVehicle(rule, vehicleIsHeavy(vid ? this.vehicles.vehicleOrNone?.(vid) : undefined));
  }

  /** 2026-12-18 — the country this driver works in; nothing where their record cannot be read (the defaults then hold). */
  private countryOfDriver(driverDid: string): string | undefined {
    try {
      return this.drivers.countryOfWork(driverDid);
    } catch {
      return undefined;
    }
  }

  /** 2026-12-28 — whether a driver is at work now, for staff about to call them (case-reach.service.ts): on a shift, on a break in it, or off, with since when. */
  atWork(driverDid: string, now: number = Date.now()): { state: 'on' | 'break' | 'off'; since?: string } {
    const active = this.activeForDriver(driverDid);
    if (active) return { state: this.onBreakUntil(driverDid, now) ? 'break' : 'on', since: active.startedAt };
    const last = this.lastShiftOf(driverDid);
    return { state: 'off', ...(last?.endedAt ? { since: last.endedAt } : {}) };
  }

  /** 2026-12-18 — the driver's last ended shift, by its end. */
  private lastShiftOf(driverDid: string): Assignment | undefined {
    let last: Assignment | undefined;
    for (const a of this.assignments.values()) if (a.driverDid === driverDid && a.status === 'ended' && a.endedAt && (!last || a.endedAt > last.endedAt!)) last = a;
    return last;
  }

  /* --- 2026-12-18: the week (shift-week.ts), only where the country switched `weeklyLimits` on --- */

  /** The clock the driver's country keeps: its first; UTC where it keeps none we know. */
  private zoneOfDriver(driverDid: string, now: number): string {
    return clocksOfCountry(this.countryOfDriver(driverDid), now)[0] ?? 'UTC';
  }

  /** Hours on shift this week (Sunday to Saturday on the country's clock), breaks not counted. */
  weekHoursOf(driverDid: string, now: number = Date.now()): number {
    return hoursOnShiftSince(this.shiftsOfDriver(driverDid), weekStartOf(now, this.zoneOfDriver(driverDid, now)), now);
  }

  /** Past the week's hours, where the country counts a week: nothing new is taken; what is aboard is delivered. */
  overWeek(driverDid: string, now: number = Date.now()): boolean {
    const rule = this.hoursRuleOf(driverDid);
    return rule.weeklyLimits && this.weekHoursOf(driverDid, now) > rule.weekHours;
  }

  /**
   * When the weekly rest owed after the last shift ends, where the country counts a week (past or still ahead: a new shift waits for it
   * only while it is ahead); nothing where none is owed.
   */
  private weeklyRestEndsAt(driverDid: string, now: number): number | undefined {
    const rule = this.hoursRuleOf(driverDid);
    return rule.weeklyLimits ? weeklyRestEnd(this.shiftsOfDriver(driverDid), rule.weeklyRestHours, now) : undefined;
  }

  /**
   * 2026-12-18 — WHY NOTHING NEW IS TAKEN, in words, where `overHours` holds: past the shift's limit, else past the week's hours. Every door
   * that refuses new work for the hours says this, so a driver stopped by the week is not told about a shift limit they have not reached.
   */
  overHoursSaid(driverDid: string, now: number = Date.now()): Said {
    const h = this.hoursFor(driverDid, now);
    if (h.over || !h.week?.over) return said('refuse.dispatch.onDutyHOverThe', { onDuty: h.onDuty, limit: h.limit });
    return said('refuse.dispatch.weekHoursOver', { hours: Math.floor(h.week.hours), limit: h.week.limit });
  }

  /**
   * 2026-12-18 — WHAT NEW DRIVING HOURS WOULD DO AT ONCE in a country, before they are proposed and before a second person confirms
   * them (as a lower waiting figure says what it raises): `overShift`, drivers working there on shift now and within their limit who
   * would be past the new one — from that moment nothing new is offered them, and they are told; `restLonger`, drivers working there
   * off duty now after a working day whose rest is shorter than the new one asks, and shorter than it is today — they wait longer
   * before the next shift. Read only.
   */
  hoursImpact(country: string, next: Pick<DriverHours, 'shiftHours' | 'restHours'>, now: number = Date.now()): { overShift: number; restLonger: number } {
    const c = country.trim().toUpperCase();
    const works = new Map<string, boolean>();
    const worksThere = (did: string): boolean => {
      if (!works.has(did)) {
        let there = false;
        try {
          there = this.drivers.countryOfWork(did).trim().toUpperCase() === c;
        } catch {
          /* no record: counted nowhere */
        }
        works.set(did, there);
      }
      return works.get(did)!;
    };
    const onShift = new Set<string>();
    const offShift = new Set<string>();
    for (const a of this.assignments.values()) (a.status === 'active' ? onShift : offShift).add(a.driverDid);
    let overShift = 0;
    for (const did of onShift) {
      if (!worksThere(did)) continue;
      const h = this.hoursOnDuty(did, now);
      if (h <= this.hoursRuleOf(did).shiftHours && h > next.shiftHours) overShift += 1;
    }
    let restLonger = 0;
    for (const did of offShift) {
      if (onShift.has(did) || !worksThere(did)) continue;
      const rested = this.restHoursSince(did, now);
      if (rested != null && rested < next.restHours && next.restHours > this.hoursRuleOf(did).restHours) restLonger += 1;
    }
    return { overShift, restLonger };
  }

  /** Over the shift limit: no new load, though the ones already aboard are delivered. */
  overHours(driverDid: string, now: number = Date.now()): boolean {
    // 2026-12-18 — or past the week's hours, where the country counts a week: every door that asks this refuses new work by it.
    return this.hoursOnDuty(driverDid, now) > this.hoursRuleOf(driverDid).shiftHours || this.overWeek(driverDid, now);
  }

  /**
   * The driver's hours as their app says them: on duty, the limit, and whether it is passed — and, off duty after a
   * working day, until when they rest, so that the answer to "when can I start?" is on the screen and not behind a
   * refused attempt. `tellWhenRested`: they have asked to be told at that moment.
   */
  hoursFor(
    driverDid: string,
    now: number = Date.now(),
  ): {
    onDuty: number;
    limit: number;
    over: boolean;
    near?: boolean;
    restOwed?: boolean;
    restHours: number;
    restUntil?: string;
    tellWhenRested?: boolean;
    /** 2026-12-18 — the rest running is the weekly one (`restHours` is then its length). */
    restWeekly?: boolean;
    /** 2026-12-18 — the week, where the country counts one: hours on shift since Sunday, its limit, past it, within the last hour of it. */
    week?: { hours: number; limit: number; over: boolean; near?: boolean };
    /** 2026-12-23 — nothing was seen of them between these two times, as long as a rest: did they rest? (answerRest) */
    restAsk?: { from: string; to: string };
  } {
    const restAsk = this.activeForDriver(driverDid)?.restAsk;
    const onDuty = this.hoursOnDuty(driverDid, now);
    const restUntil = this.restUntil(driverDid, now);
    const rule = this.hoursRuleOf(driverDid);
    const over = onDuty > rule.shiftHours;
    const weekHours = rule.weeklyLimits ? this.weekHoursOf(driverDid, now) : undefined;
    const weekly = restUntil ? this.weeklyRestEndsAt(driverDid, now) : undefined;
    const restWeekly = weekly != null && restUntil === new Date(weekly).toISOString() && weekly !== this.dailyRestEndsAt(driverDid);
    return {
      ...(weekHours !== undefined
        ? { week: { hours: weekHours, limit: rule.weekHours, over: weekHours > rule.weekHours, ...(weekHours <= rule.weekHours && weekHours >= rule.weekHours - HOURS_NEAR_LIMIT_H ? { near: true } : {}) } }
        : {}),
      ...(restWeekly ? { restWeekly: true } : {}),
      ...(restAsk ? { restAsk } : {}),
      onDuty,
      limit: rule.shiftHours,
      over,
      // The last hour before the limit — the same hour the notice is sent in, said by the one place that decides it.
      ...(!over && onDuty >= rule.shiftHours - HOURS_NEAR_LIMIT_H ? { near: true } : {}),
      // This shift is already a working day: ending it now owes the rest. Said to the sheet that ends it, which used
      // to promise "you can start a new shift any time".
      ...(onDuty >= REST_OWED_AFTER_HOURS ? { restOwed: true } : {}),
      restHours: restWeekly ? rule.weeklyRestHours : rule.restHours,
      ...(restUntil ? { restUntil, ...(this.restAsks.get(driverDid)?.until === restUntil ? { tellWhenRested: true } : {}) } : {}),
    };
  }

  /** When the rest owed after the last working day ends — only while it is still running, and the driver is off duty. */
  restUntil(driverDid: string, now: number = Date.now()): string | undefined {
    if (this.activeForDriver(driverDid)) return undefined;
    const ends = this.restEndsAt(driverDid, now);
    if (ends == null || ends <= now) return undefined;
    return new Date(ends).toISOString();
  }

  /**
   * 2026-12-18 — WHEN THE REST AFTER THE LAST WORKING DAY ENDS, by the rest figure of the driver's country as it is NOW (over or not):
   * the end of the last shift of at least REST_OWED_AFTER_HOURS, plus that rest. Undefined where there was no working day.
   * 2026-12-18 — or the end of the weekly rest owed, where the country counts a week and it ends later (weeklyRestEndsAt).
   */
  private restEndsAt(driverDid: string, now: number = Date.now()): number | undefined {
    const daily = this.dailyRestEndsAt(driverDid);
    const weekly = this.weeklyRestEndsAt(driverDid, now);
    if (weekly == null) return daily;
    return daily == null ? weekly : Math.max(daily, weekly);
  }

  /** The end of the rest after the last working day, by the day's rest figure. */
  private dailyRestEndsAt(driverDid: string): number | undefined {
    const ended = [...this.assignments.values()]
      .filter((a) => a.driverDid === driverDid && this.owesRest(a))
      .map((a) => new Date(a.endedAt as string).getTime())
      .sort((x, y) => y - x)[0];
    return ended == null ? undefined : ended + this.hoursRuleOf(driverDid).restHours * 3_600_000;
  }

  /**
   * "TELL ME WHEN I CAN START." A driver who is resting asks to be told the moment the rest is over. Asked for, never
   * assumed: for most working days that moment is in the small hours, and only somebody waiting for it wants it.
   * Asking twice is asking once. Refused for somebody who is not resting — there is nothing to wait for.
   */
  askRestNotice(driverDid: string, now: number = Date.now()): { restUntil: string; tellWhenRested: true } {
    const until = this.restUntil(driverDid, now);
    if (!until) throw refused('INVALID_STATE', said(this.activeForDriver(driverDid) ? 'refuse.fleet.onShiftNoRest' : 'refuse.fleet.notResting'));
    if (this.restAsks.get(driverDid)?.until !== until) this.restAsks.set(driverDid, { askedAt: new Date(now).toISOString(), until });
    return { restUntil: until, tellWhenRested: true };
  }

  /**
   * WHAT IS DUE TO BE SAID ABOUT HOURS, RIGHT NOW — taken: each is returned once, and noted as said before it is
   * handed over, so a sweep that runs twice, or fails half-way, never says a thing twice.
   *
   * Everything else about the limit waits to be asked: the home screen shows a line, the board marks a row, a claim is
   * refused. A driver who is DRIVING — the whole point of the limit — learned of it by being turned away, or by the
   * offers going quiet, which looks exactly like a slow afternoon. This is the half that speaks first.
   */
  takeHoursNotices(now: number = Date.now()): HoursNotice[] {
    const due: HoursNotice[] = [];
    const who = (driverDid: string, vehicleId?: string): Pick<HoursNotice, 'driverDid' | 'driverName' | 'managerDid' | 'plate'> => {
      let driverName = 'A driver';
      let managerDid: string | undefined;
      let plate: string | undefined;
      try {
        const d = this.drivers.get(driverDid);
        driverName = d.displayName;
        managerDid = d.managerDid;
      } catch {
        /* a shift whose driver record cannot be read is still a shift somebody is on */
      }
      try {
        if (vehicleId) plate = this.vehicles.get(vehicleId).plate;
      } catch {
        /* the same for its vehicle */
      }
      return { driverDid, driverName, ...(managerDid ? { managerDid } : {}), ...(plate ? { plate } : {}) };
    };
    for (const a of this.assignments.values()) {
      if (a.status !== 'active') continue;
      const hours = (now - Date.parse(dayStartOf(a))) / 3_600_000;
      const told = this.hoursTold.get(a.assignmentId) ?? {};
      // 2026-12-18 — the limit of the driver's country.
      const rule = this.hoursRuleOf(a.driverDid);
      // Past the limit says everything the hour before it would have: one notice, the one that is true.
      const kind = hours > rule.shiftHours ? 'over' : hours >= rule.shiftHours - HOURS_NEAR_LIMIT_H ? 'near' : undefined;
      if (!kind || told[kind]) continue;
      this.hoursTold.set(a.assignmentId, { ...told, [kind]: new Date(now).toISOString() });
      due.push({ kind, ...who(a.driverDid, a.vehicleId), onDuty: Math.floor(hours), limit: rule.shiftHours, rest: rule.restHours });
    }
    // 2026-12-18 — THE WEEK, where the country counts one: the last hour before its limit, and past it — each once a week, to a driver on
    // shift (off shift there is nothing to stop). Past it says everything the hour before would have.
    for (const a of this.assignments.values()) {
      if (a.status !== 'active') continue;
      const rule = this.hoursRuleOf(a.driverDid);
      if (!rule.weeklyLimits) continue;
      const week = this.weekHoursOf(a.driverDid, now);
      const kind = week > rule.weekHours ? 'over' : week >= rule.weekHours - HOURS_NEAR_LIMIT_H ? 'near' : undefined;
      if (!kind) continue;
      const start = new Date(weekStartOf(now, this.zoneOfDriver(a.driverDid, now))).toISOString();
      const told = this.weekTold.get(a.driverDid) ?? {};
      if (told[kind] === start) continue;
      this.weekTold.set(a.driverDid, { ...told, [kind]: start });
      due.push({ kind: kind === 'over' ? 'weekOver' : 'weekNear', ...who(a.driverDid, a.vehicleId), weekHours: Math.floor(week), weekLimit: rule.weekHours, limit: rule.shiftHours, rest: rule.restHours });
    }
    for (const [driverDid, ask] of [...this.restAsks.entries()]) {
      // 2026-12-18 — worked out again, not as it was when they asked: a country whose rest figure changed meanwhile is followed,
      // so nobody is told "your rest is over" by an old figure, nor left waiting past a shorter one. Kept as the new answer, so
      // their screen still says they asked.
      const until = this.restEndsAt(driverDid, now) ?? new Date(ask.until).getTime();
      if (until !== new Date(ask.until).getTime()) this.restAsks.set(driverDid, { ...ask, until: new Date(until).toISOString() });
      if (until > now) continue;
      this.restAsks.delete(driverDid);
      // The moment is long past: there is nothing left to tell. (Somebody back on shift is not here at all — starting
      // a shift is what ends the waiting.)
      if (now - until > REST_NOTICE_LATE_MS) continue;
      const rule = this.hoursRuleOf(driverDid);
      due.push({ kind: 'rested', ...who(driverDid), limit: rule.shiftHours, rest: rule.restHours });
    }
    return due;
  }

  /** The driver's current shift session (active coupling + the vehicle), or null when off duty. */
  sessionFor(driverDid: string): { active: boolean; assignment: Assignment; vehicle: ReturnType<VehicleService['get']> } | { active: false } {
    const assignment = this.activeForDriver(driverDid);
    if (!assignment) return { active: false };
    return { active: true, assignment, vehicle: this.vehicles.get(assignment.vehicleId) };
  }

  /**
   * End the driver's active coupling (frees both the driver and the vehicle).
   *
   * Round 24 — ENDED WHEN IT ENDED: a shift ended on a phone with no signal is dated by the phone (within limits), and when
   * it reached us is kept beside it. Never before the shift began, and never before the last time the phone was heard
   * from on it: the end is what the rest owed is counted from, and a shift cannot be said to have ended while its phone
   * was still reporting from the road.
   */
  uncouple(driverDid: string, observedAt?: string, idle?: { now: number }, by?: ShiftEndedBy): Assignment {
    const active = this.activeForDriver(driverDid);
    if (!active) throw refused('NOT_COUPLED', said('refuse.fleet.driverNotCoupled'));
    // 2026-12-18 — A SHIFT LEFT RUNNING, ended by SeeBuyGet at its last sign of work (`idle`; shift-breaks.ts forgottenAt): not held after the
    // last position heard, which a phone left on at home goes on sending; when it was ended is kept as `endedIdle`.
    const ended = idle ? { at: handedAt(observedAt, idle.now, [active.startedAt]).at, receivedAt: undefined } : handedAt(observedAt, Date.now(), [active.startedAt, active.lastLocatedAt]);
    active.status = 'ended';
    active.endedAt = ended.at;
    if (idle) active.endedIdle = new Date(idle.now).toISOString();
    // 2026-12-18 — how it ended, as the door that ended it says (the downloads say it in words: shift-export.ts).
    const endedBy = idle ? 'idle' : by;
    if (endedBy) active.endedBy = endedBy;
    // A break running when the shift ends ends with it.
    this.endBreak(active, Date.parse(ended.at));
    // 2026-12-23 — a rest kept on it that ran past its end is the rest after it, not one within it.
    if (active.breaks?.some((b) => b.rest && b.endedAt! > ended.at)) active.breaks = active.breaks.filter((b) => !(b.rest && b.endedAt! > ended.at));
    delete active.restAsk;
    if (ended.receivedAt) active.endReceivedAt = ended.receivedAt;
    // 2026-12-26 — nobody follows a driver whose shift is over: the trip they shared, their tracker's place and their app's word go with it.
    // 2026-12-28 — and the last place itself: kept with the shift for its twelve months, it was often the driver's home. When it was last
    // heard stays (`lastLocatedAt`): the end of the shift is read by it.
    for (const k of ['tripLink', 'tracker', 'app', 'lastFix', 'location'] as const) delete active[k];
    // 2026-12-18 — the vehicle's "last used on", kept on the vehicle when its shifts are long deleted (shift-keeping.service.ts).
    this.vehicles.noteUsedOn?.(active.vehicleId, ended.at);
    this.drivers.setAssignedVehicle(driverDid, undefined);
    void this.events.publish(GlosEvent.Pudo.DriverUncoupled, { assignmentId: active.assignmentId, driverDid, vehicleId: active.vehicleId }, { source: 'pudo' }).catch(() => undefined);
    return active;
  }

  /** Driver heartbeat — record the vehicle's GPS position on the active session (live fleet map). */
  reportLocation(driverDid: string, at: { lat: number; lng: number }, said: FixSaid = {}, now: number = Date.now()): Assignment | undefined {
    const active = this.activeForDriver(driverDid);
    if (!active) return undefined;
    const location = { lat: at.lat, lng: at.lng };
    // 2026-12-26 — dated by when the phone took it (never ahead of now). An older reading arriving late never takes the vehicle back.
    const takenAt = takenWhen(said.at, now);
    active.app = { state: 'open', at: new Date(now).toISOString() };
    if (active.lastLocatedAt && takenAt < active.lastLocatedAt) return active;
    active.location = location;
    active.lastLocatedAt = takenAt;
    active.lastFix = beside(said);
    // 2026-12-22 — at the end of the road they said: noted once, for the driver app's "You're at …" and the fleet office.
    if (active.work?.kind === 'leg' && !active.work.arrivedAt && haversineKm(location, active.work.to) <= LEG_ARRIVED_KM) active.work.arrivedAt = active.lastLocatedAt;
    // "The driver moved" is a fact worth publishing: it is the trigger for telling them about a load they
    // are about to drive past. Everything that decides whether that is worth an interruption — how far they
    // actually moved, their heading, the cooldown — lives with the rule, not here.
    void this.events.publish(GlosEvent.Pudo.DriverMoved, { driverDid, location }, { source: 'pudo' }).catch(() => undefined);
    return active;
  }

  /**
   * 2026-12-26 — WHERE A VEHICLE'S OWN GPS TRACKER SAYS IT IS, for the office's map alone (fleet-live.service.ts). Kept beside the phone's
   * place and never over it: the driver's rest and the loads near them are read from the phone in their hand, and a tracker goes on
   * all night in a vehicle nobody sits in.
   */
  trackerSaw(driverDid: string, at: { lat: number; lng: number }, said: FixSaid = {}, now: number = Date.now()): boolean {
    const active = this.activeForDriver(driverDid);
    if (!active) return false;
    const takenAt = takenWhen(said.at, now);
    // Older than what it said already, or from before this shift: not where it is now.
    if (takenAt < (active.tracker?.at ?? active.startedAt)) return false;
    active.tracker = { location: { lat: at.lat, lng: at.lng }, ...beside(said), at: takenAt };
    return true;
  }

  /** 2026-12-26 — what the Driver app says of itself: in front, put away, or refused the phone's location. Off shift nothing is kept. */
  appSays(driverDid: string, state: DriverAppState, now: number = Date.now()): boolean {
    const active = this.activeForDriver(driverDid);
    if (!active) return false;
    active.app = { state, at: new Date(now).toISOString() };
    return true;
  }

  /** 2026-12-26 — the driver's own link to their trip on Google Maps, for this shift; none takes it away. */
  setTripLink(driverDid: string, url: string | undefined, now: number = Date.now()): Assignment | undefined {
    const active = this.activeForDriver(driverDid);
    if (!active) return undefined;
    if (url) active.tripLink = { url, at: new Date(now).toISOString() };
    else delete active.tripLink;
    return active;
  }

  /**
   * Fleet-manager dashboard rollup: vehicle/driver/session counts, on-duty working hours, and live
   * vehicle positions (active sessions that have reported GPS).
   */
  overview(managerDid?: string, now: number = Date.now()): {
    vehicles: { total: number; active: number; inUse: number; byClass: Record<string, number> };
    drivers: { total: number; onShift: number; offShift: number; byStatus: Record<string, number> };
    sessions: { active: number; todayHours: number; list: Array<{ driverDid: string; driverName: string; vehicleId: string; plate: string; vehicleClass: string; startedAt: string; hoursOnDuty: number; overLimit: boolean; limit: number; location?: { lat: number; lng: number }; lastLocatedAt?: string }> };
    /**
     * FP8 — the limits every hours figure above is read against. 2026-12-18 — the office's country's (its drivers work there);
     * the network's own view, across countries, the defaults — each shift's row carries its own driver's `limit`.
     */
    hours: { limit: number; rest: number };
    /** A position carries WHEN it was reported: a vehicle that went dark an hour ago must not read as moving. */
    positions: Array<{ plate: string; vehicleClass: string; driverName: string; location: { lat: number; lng: number }; hoursOnDuty: number; lastLocatedAt?: string }>;
  } {
    const ownsDriver = (driverDid: string) => !managerDid || this.drivers.get(driverDid).managerDid === managerDid;
    const all = [...this.assignments.values()].filter((a) => ownsDriver(a.driverDid));
    const dayStart = new Date(new Date(now).toISOString().slice(0, 10) + 'T00:00:00.000Z').getTime();
    const hoursOf = (a: Assignment) => Math.round((((a.status === 'active' ? now : new Date(a.endedAt!).getTime()) - new Date(a.startedAt).getTime()) / 3_600_000) * 100) / 100;

    const activeSessions = all.filter((a) => a.status === 'active');
    const list = activeSessions.map((a) => {
      const d = this.drivers.get(a.driverDid);
      const v = this.vehicles.get(a.vehicleId);
      // 2026-12-18 — read against the shift limit of the driver's own country.
      const limit = this.hoursRuleOf(a.driverDid).shiftHours;
      // 2026-12-23 — this working day's, as the driver's own screen and the board count them (a rest on an open shift starts them again).
      const onDuty = this.hoursOnDuty(a.driverDid, now);
      // 2026-12-26 — its own tracker's place while that is heard, as the live map shows it.
      const place = placeShown(a, now);
      return { driverDid: a.driverDid, driverName: d.displayName, vehicleId: v.vehicleId, plate: v.plate, vehicleClass: v.vehicleClass, startedAt: a.startedAt, hoursOnDuty: onDuty, overLimit: onDuty > limit, limit, location: place?.location, ...(place ? { lastLocatedAt: place.at } : {}) };
    });
    const todayHours = Math.round(all.filter((a) => new Date(a.startedAt).getTime() >= dayStart).reduce((s, a) => s + hoursOf(a), 0) * 100) / 100;

    const allVehicles = this.vehicles.list({ managerDid });
    const byClass: Record<string, number> = {};
    for (const v of allVehicles) byClass[v.vehicleClass] = (byClass[v.vehicleClass] ?? 0) + 1;
    const allDrivers = this.drivers.list().filter((d) => !managerDid || d.managerDid === managerDid);
    const byStatus: Record<string, number> = {};
    for (const d of allDrivers) byStatus[d.status] = (byStatus[d.status] ?? 0) + 1;
    const onShift = new Set(activeSessions.map((a) => a.driverDid)).size;
    let officeCountry: string | undefined;
    try {
      officeCountry = managerDid ? this.drivers.countryOfOffice(managerDid) : undefined;
    } catch {
      /* an office no longer on record: the defaults */
    }
    const officeHours = driverHoursOf(officeCountry);

    return {
      vehicles: { total: allVehicles.length, active: allVehicles.filter((v) => v.status === 'ACTIVE').length, inUse: activeSessions.length, byClass },
      drivers: { total: allDrivers.length, onShift, offShift: allDrivers.length - onShift, byStatus },
      sessions: { active: activeSessions.length, todayHours, list },
      hours: { limit: officeHours.shiftHours, rest: officeHours.restHours },
      positions: list.filter((s) => s.location).map((s) => ({ plate: s.plate, vehicleClass: s.vehicleClass, driverName: s.driverName, location: s.location!, hoursOnDuty: s.hoursOnDuty, ...(s.lastLocatedAt ? { lastLocatedAt: s.lastLocatedAt } : {}) })),
    };
  }

  /** Set / change the corridor the active coupling serves. */
  assignCorridor(driverDid: string, corridorId: string): Assignment {
    const active = this.activeForDriver(driverDid);
    if (!active) throw refused('NOT_COUPLED', said('refuse.fleet.driverNotCoupled'));
    // A fleet's own line carries only that fleet's drivers, and a proposal carries nobody yet.
    this.corridors.requireUsableBy(corridorId, this.drivers.get(driverDid).managerDid);
    active.corridorId = corridorId;
    return active;
  }

  /** 2026-12-18 — bags kept aboard as this shift ended: why and how many, kept with the shift for its download (shift-export.ts). */
  noteLeftAboard(assignmentId: string, left: ShiftLeftAboard): void {
    const a = this.assignments.get(assignmentId);
    if (!a) return;
    this.assignments.set(assignmentId, { ...a, leftAboard: { why: left.why, bags: left.bags } });
  }

  /** 2026-12-18 — a driver's own shifts, running or ended, newest first: what their download holds. */
  shiftsOfDriver(driverDid: string): Assignment[] {
    return [...this.assignments.values()].filter((a) => a.driverDid === driverDid).sort((x, y) => y.startedAt.localeCompare(x.startedAt));
  }

  /**
   * 2026-12-18 — THE SHIFTS DRIVEN FOR A FLEET, newest first: each as its driver drove for it — the fleet kept on the shift as it
   * started, or, on one started before that was kept, the owner of its vehicle (a fleet's vehicle is for its own drivers alone:
   * assertWhoseVehicle). A driver's shifts with another office, or for themselves, are never in it.
   */
  shiftsOfFleet(fleetDid: string): Assignment[] {
    return [...this.assignments.values()].filter((a) => this.fleetOfShift(a) === fleetDid).sort((x, y) => y.startedAt.localeCompare(x.startedAt));
  }

  /** 2026-12-18 — the driver's own shifts as a spreadsheet file (shift-export.ts): every one SeeBuyGet still keeps. */
  shiftsCsvOfDriver(driverDid: string, now: number = Date.now(), say: SayWhy = inEnglish): string {
    return shiftsToCsv({ shifts: this.shiftsOfDriver(driverDid), plateOf: (id) => this.plateOrId(id), now, say });
  }

  /**
   * 2026-12-18 — a fleet's shifts as a spreadsheet file, for the days its office picked (the last month where it picked none), with each
   * driver's name: refused in words before anything is read where the days are wrong.
   */
  shiftsCsvOfFleet(fleetDid: string, from: string | undefined, to: string | undefined, now: number = Date.now(), say: SayWhy = inEnglish): string {
    if ((from?.trim() && !isShiftDay(from.trim())) || (to?.trim() && !isShiftDay(to.trim()))) throw refused('INVALID_INPUT', said('refuse.fleetUse.aDayIsYyyyMm'), { field: from?.trim() && !isShiftDay(from.trim()) ? 'from' : 'to' });
    const period = shiftPeriod(from, to, now);
    if (!period) throw refused('INVALID_INPUT', said('refuse.fleetUse.theLastDayComesOn'), { field: 'to' });
    const nameOf = (did: string) => this.drivers.find?.(did)?.displayName ?? did;
    return shiftsToCsv({ shifts: shiftsWithin(this.shiftsOfFleet(fleetDid), period), plateOf: (id) => this.plateOrId(id), nameOf, now, say });
  }

  private plateOrId(vehicleId: string): string {
    return this.vehicles.vehicleOrNone?.(vehicleId)?.plate ?? vehicleId;
  }

  /** 2026-12-18 — the fleet a shift was driven for (shiftsOfFleet). */
  fleetOfShift(a: Assignment): string | undefined {
    if (a.fleetDid) return a.fleetDid;
    return this.vehicles.vehicleOrNone?.(a.vehicleId)?.managerDid;
  }

  /**
   * 2026-12-18 — A SHIFT'S OWN DETAILS DELETED (shift-keeping.service.ts, 12 months after it ended): the shift itself — when, the vehicle,
   * its breaks, its last position, how it ended — and what this service kept beside it (what its driver was told of its hours, its
   * pass's codes and their wrong tries). Never a running shift. Nothing about money is kept here. Whether it was deleted.
   */
  forgetShift(assignmentId: string): boolean {
    const a = this.assignments.get(assignmentId);
    if (!a || a.status !== 'ended') return false;
    // 2026-12-18 — the vehicle keeps the day it was last used (never moved back), whoever drove it is not kept with it.
    if (a.endedAt) this.vehicles.noteUsedOn?.(a.vehicleId, a.endedAt);
    this.assignments.delete(assignmentId);
    this.hoursTold.delete(assignmentId);
    this.handoverCodes.delete(assignmentId);
    this.replacedCodes.delete(assignmentId);
    this.wrongCodes.delete(assignmentId);
    this.passSecrets.delete(assignmentId);
    return true;
  }

  /** Every shift started in a vehicle, running or ended: when, and who. For how it was used, never for how anybody drove. */
  shiftsOfVehicle(vehicleId: string): Array<{ startedAt: string; endedAt?: string; driverDid: string }> {
    return [...this.assignments.values()].filter((a) => a.vehicleId === vehicleId).map((a) => ({ startedAt: a.startedAt, ...(a.endedAt ? { endedAt: a.endedAt } : {}), driverDid: a.driverDid }));
  }

  /**
   * What the driver's phone shows at a counter while their shift runs: their badge and this shift's code, as one
   * string. Only for the driver's own sign-in (the controller asks). Nothing while no shift runs: a counter hands
   * parcels only to a driver on shift.
   */
  handoverPassFor(driverDid: string): string | undefined {
    const badge = this.drivers.get(driverDid).badgeId;
    const active = this.activeForDriver(driverDid);
    if (!badge || !active) return undefined;
    return `${badge}-${this.handoverCodeOf(active.assignmentId)}`;
  }

  /** 2026-12-03 — what the pass's QR code holds: the pass, and this shift's secret after it. Only for the driver's own sign-in. */
  handoverQrFor(driverDid: string): string | undefined {
    const pass = this.handoverPassFor(driverDid);
    const active = this.activeForDriver(driverDid);
    if (!pass || !active) return undefined;
    return `${pass}:${this.passSecretOf(active.assignmentId)}`;
  }

  /**
   * 2026-12-03 — WHETHER THE PASS WAS SCANNED off the driver's phone: what was shown carries this shift's secret. Asked
   * after badgeShown has taken the pass, never in its place.
   */
  passScanned(shown: string, driverDid: string): boolean {
    const { secret } = stickerParts(shown);
    const active = this.activeForDriver(driverDid);
    const kept = active ? this.passSecrets.get(active.assignmentId) : undefined;
    return Boolean(secret && kept && secret.length === kept.length && timingSafeEqual(Buffer.from(secret), Buffer.from(kept)));
  }

  /** This shift's pass secret, made the first time it is asked for. */
  private passSecretOf(assignmentId: string): string {
    const kept = this.passSecrets.get(assignmentId);
    if (kept) return kept;
    const secret = freshStickerCode(SECRET_LENGTH);
    this.passSecrets.set(assignmentId, secret);
    return secret;
  }

  /**
   * WHAT A COUNTER WAS SHOWN → THE BADGE IT PROVES. Asked at every door that hands parcels or a bag to a driver.
   *
   * A driver of ours proves it with the pass from their own phone; their badge number on its own is refused, with a
   * sentence that says where the pass is. A badge on the corridor list — a bus driver staff added, with no app — is
   * still taken as shown: that list is staff's alone to read. Anything else goes on as shown, and is refused as an
   * unknown badge where it is used. Five wrong codes against one shift replace its code: the driver's phone shows
   * the new one when the badge is opened again.
   *
   * 2026-12-03 — and the driver and their office are told, with `at`, the counter or driver where the fifth was typed (the
   * owner: "I agree on all the weaknesses").
   */
  badgeShown(shown: string, at?: PassTypedAt, now: number = Date.now()): string {
    // 2026-12-03 — the pass's QR code has this shift's secret after it (handoverQrFor): read the pass without it.
    const typed = stickerParts(shown ?? '').code.trim().toUpperCase();
    if (this.drivers.byBadge(typed)) {
      throw refused('DRIVER_PASS_NEEDED', said('refuse.fleet.passNeeded'));
    }
    // 2026-12-13 — a bus driver's badge on its own, as a fleet driver's: their card's code after it, or its QR code (round C).
    if (this.corridors.driverByBadge(typed)) throw refused('DRIVER_PASS_NEEDED', said('refuse.fleet.busCardNeeded'));
    const cut = typed.lastIndexOf('-');
    const badge = cut > 0 ? typed.slice(0, cut) : '';
    const code = typed.slice(cut + 1);
    const driver = badge ? this.drivers.byBadge(badge) : undefined;
    if (!driver) {
      const bus = badge ? this.corridors.driverByBadge(badge) : undefined;
      return bus ? this.busCardShown(bus, code, shown, at, now) : typed;
    }
    // 2026-12-04 — a driver's badge with something other than six digits after it is their pass mistyped: refused as a
    // wrong code, never taken on as a badge nobody has (the review of 12-04: a bag was loaded onto it), and not counted —
    // no code of theirs was tried.
    if (!/^\d{6}$/.test(code)) throw refused('DRIVER_PASS_WRONG', said(this.activeForDriver(driver.did) ? 'refuse.fleet.passWrong' : 'refuse.fleet.driverNotOnShift'));
    const active = this.activeForDriver(driver.did);
    // 2026-12-04 — counted as the person who typed it where the place's people sign in under their own name, else as the
    // place, or the driver taking over loads (the owner: "go ahead with your suggestions").
    const counted = at?.by ?? at?.did;
    // 2026-12-04 — A COUNTER THAT TYPED TOO MANY WRONG PASS CODES TODAY TAKES ONLY A SCANNED ONE until the day is out (the
    // review of 12-04). The badge still never locks for the driver: the QR code on their phone works there as anywhere.
    if (active && counted && this.typedTooMany(counted, now) && !this.passScanned(shown, driver.did)) {
      // 2026-12-04 — said to whoever tried: a counter, or a driver taking over loads at the roadside (the second review of 12-04).
      throw refused('CODE_LOCKED', said(at?.driver ? 'refuse.fleet.passScanOnlyTaker' : 'refuse.fleet.passScanOnly'), { field: 'driverBadgeId' });
    }
    const kept = active ? this.handoverCodes.get(active.assignmentId) : undefined;
    if (active && kept && timingSafeEqual(Buffer.from(kept), Buffer.from(code))) {
      this.wrongCodes.delete(active.assignmentId);
      return badge;
    }
    // 2026-12-04 — A PASS OF AN EARLIER SHIFT of this driver — a step kept on a counter's phone without signal and sent after
    // the driver began another shift — is said as such and counted nowhere: nobody guessed it, and five of them gave the
    // driver a new code in the middle of their day, with a notice naming the counter (the review of 12-04). With no shift
    // running, "not on shift" says more: there is no badge to open again.
    if (active && this.earlierShiftHad(driver.did, code, active.assignmentId, now)) {
      throw refused('DRIVER_PASS_WRONG', said('refuse.fleet.passOfEarlierShift'));
    }
    // 2026-12-04 — a slip of one digit, or two side by side swapped: refused as wrong, counted nowhere (slipOf).
    if (active && kept && slipOf(kept, code)) throw refused('DRIVER_PASS_WRONG', said('refuse.fleet.passWrong'));
    // 2026-12-04 — the same wrong code again from the same counter for this shift: refused, counted once (countedWrong).
    if (active && counted && this.countedAlready(`${counted}|${active.assignmentId}|${code}`, now)) throw refused('DRIVER_PASS_WRONG', said('refuse.fleet.passWrong'));
    if (active) {
      if (counted) this.countTypedWrong(counted, now, at);
      const wrong = (this.wrongCodes.get(active.assignmentId) ?? 0) + 1;
      if (wrong >= WRONG_HANDOVER_CODES) {
        this.replacePass(active.assignmentId);
        const where = at?.staff ? { atStaff: true as const } : at?.name?.trim() ? { atName: at.name.trim(), ...(at.driver ? { atDriver: true as const } : {}) } : {};
        const notice: DriverPassNotice = {
          driverDid: driver.did,
          driverName: driver.displayName,
          ...(driver.managerDid ? { fleetDid: driver.managerDid } : {}),
          ...where,
          ...(at?.did && !at.staff ? { atDid: at.did } : {}),
        };
        void this.events.publish(GlosEvent.Pudo.DriverPassReplaced, notice, { source: 'pudo' }).catch(() => undefined);
      } else this.wrongCodes.set(active.assignmentId, wrong);
    }
    throw refused('DRIVER_PASS_WRONG', said(active ? 'refuse.fleet.passWrong' : 'refuse.fleet.driverNotOnShift'));
  }

  /**
   * A NEW PASS FOR A SHIFT: its code replaced (the old one kept, so a step sent later with it is said as an earlier shift's
   * once the shift has ended), the secret of its QR code with it, and its count of wrong codes started again. Five wrong
   * codes do it (badgeShown); so do staff (giveBadgeNewCode).
   */
  private replacePass(assignmentId: string): void {
    const was = this.handoverCodes.get(assignmentId);
    if (was) this.replacedCodes.set(assignmentId, [...(this.replacedCodes.get(assignmentId) ?? []), was]);
    this.handoverCodes.set(assignmentId, freshHandoverCode());
    this.passSecrets.delete(assignmentId); // a new pass: a new QR code with it
    this.wrongCodes.delete(assignmentId);
  }

  /**
   * 2026-12-06 — STAFF GIVE A DRIVER'S BADGE A NEW CODE (the owner: "fix as recommended", the third), from the console's list
   * of ID numbers typed at counters that were not the driver's: what five wrong codes do, done on purpose. The shift's code
   * and its QR code stop at once; the driver opens "Show my badge" again for the new ones; the driver and their office are
   * told. Why is kept in the badge photo history with who did it; the driver and their office are not shown it. A driver not
   * on shift has no code running, and their next shift starts with a new one of its own: refused, and said so. Every refusal
   * comes before anything changes.
   */
  giveBadgeNewCode(driverDid: string, reason: string | undefined, by: string | undefined, now: number = Date.now()): { did: string; at: string } {
    const driver = this.drivers.get(driverDid);
    const why = reason?.trim();
    if (!why) throw refused('REASON_REQUIRED', said('refuse.fleet.passNewWhy'));
    const active = this.activeForDriver(driverDid);
    if (!active) throw refused('INVALID_STATE', said('refuse.fleet.passNewNotOnShift'));
    this.replacePass(active.assignmentId);
    this.drivers.noteNewBadgeCode(driverDid, by, why, now);
    const notice: DriverPassNotice = { driverDid, driverName: driver.displayName, ...(driver.managerDid ? { fleetDid: driver.managerDid } : {}) };
    void this.events.publish(GlosEvent.Pudo.DriverPassGivenByStaff, notice, { source: 'pudo' }).catch(() => undefined);
    return { did: driverDid, at: new Date(now).toISOString() };
  }

  /** 2026-12-04 — whether this counter (or driver) has typed COUNTER_WRONG_PASSES wrong pass codes in the day begun at its first. */
  private typedTooMany(atDid: string, now: number): boolean {
    const day = this.wrongPassesAt.get(atDid);
    return Boolean(day && now - Date.parse(day.since) < COUNTER_WRONG_DAY_MS && day.count >= COUNTER_WRONG_PASSES);
  }

  /**
   * 2026-12-13 — A BUS DRIVER'S CARD SHOWN AT A COUNTER (the counter reviewed by common practice, round C): the badge and the
   * card's six-digit code, typed, or the card's QR code scanned. A wrong code is refused and counted against whoever typed it, as a
   * fleet pass's is; a counter that typed too many today takes only the card's QR code. The card itself never locks — a bus driver
   * has no phone of ours to show a new one on — and staff give a new card when it is lost or its code seen (CorridorService.newCard).
   */
  private busCardShown(bus: BusDriver, code: string, shown: string, at: PassTypedAt | undefined, now: number): string {
    const { secret } = stickerParts(shown);
    const scanned = Boolean(secret && bus.cardSecret && secret.length === bus.cardSecret.length && timingSafeEqual(Buffer.from(secret), Buffer.from(bus.cardSecret)));
    const counted = at?.by ?? at?.did;
    if (counted && !scanned && this.typedTooMany(counted, now)) throw refused('CODE_LOCKED', said('refuse.fleet.busCardScanOnly'), { field: 'driverBadgeId' });
    const sixDigits = /^\d{6}$/.test(code);
    if (sixDigits && bus.cardCode && timingSafeEqual(Buffer.from(code), Buffer.from(bus.cardCode))) return bus.badgeId;
    // A slip of one digit, or two swapped, is refused and counted nowhere, as a fleet pass's; the same wrong code again, once.
    if (sixDigits && counted && !(bus.cardCode && slipOf(bus.cardCode, code)) && !this.countedAlready(`${counted}|${bus.badgeId}|${code}`, now)) this.countTypedWrong(counted, now, at);
    throw refused('DRIVER_PASS_WRONG', said('refuse.fleet.busCardWrong'));
  }

  /**
   * 2026-12-04 — whether this wrong code was counted already from there, for this shift, in the last day; noted as counted
   * when it was not. The oldest are let go past COUNTED_WRONG_KEPT, which only ever counts a repeat once more.
   */
  private countedAlready(key: string, now: number): boolean {
    const at = this.countedWrong.get(key);
    if (at !== undefined && now - at < COUNTER_WRONG_DAY_MS) return true;
    this.countedWrong.delete(key);
    this.countedWrong.set(key, now);
    for (const old of this.countedWrong.keys()) {
      if (this.countedWrong.size <= COUNTED_WRONG_KEPT) break;
      this.countedWrong.delete(old);
    }
    return false;
  }

  /**
   * …one more, kept: a day begins at the first wrong code after the last day ran out.
   *
   * 2026-12-05 — A PLACE'S OWN SIGN-IN AT THE LIMIT: shared by everybody at its counter, so one count of ten stops them all
   * typing. Its owner is told the moment it is reached — once in its day — with the way to add its people under their own
   * name, each counted on their own (the owner: "Improve as recommended"). Not for one of its people, staff or a driver.
   */
  private countTypedWrong(atDid: string, now: number, at?: PassTypedAt): void {
    const day = this.wrongPassesAt.get(atDid);
    const running = day && now - Date.parse(day.since) < COUNTER_WRONG_DAY_MS;
    const next = running ? { count: day.count + 1, since: day.since } : { count: 1, since: new Date(now).toISOString() };
    this.wrongPassesAt.set(atDid, next);
    if (next.count === COUNTER_WRONG_PASSES && at && !at.by && !at.staff && !at.driver) {
      const notice: CounterScanOnlyNotice = { placeDid: atDid, ...(at.name?.trim() ? { placeName: at.name.trim() } : {}) };
      void this.events.publish(GlosEvent.Pudo.CounterScanOnly, notice, { source: 'pudo' }).catch(() => undefined);
    }
  }

  /**
   * 2026-12-04 — whether `code` was the pass of one of this driver's shifts that ended in the last week (not `currentId`):
   * its last code, or one five wrong codes replaced during it (the second review of 12-04).
   */
  private earlierShiftHad(driverDid: string, code: string, currentId: string | undefined, now: number): boolean {
    const same = (was: string | undefined) => Boolean(was && was.length === code.length && timingSafeEqual(Buffer.from(was), Buffer.from(code)));
    for (const a of this.assignments.values()) {
      if (a.driverDid !== driverDid || a.assignmentId === currentId || a.status !== 'ended' || !a.endedAt) continue;
      if (now - Date.parse(a.endedAt) > EARLIER_SHIFT_MS) continue;
      if (same(this.handoverCodes.get(a.assignmentId)) || (this.replacedCodes.get(a.assignmentId) ?? []).some(same)) return true;
    }
    return false;
  }

  /**
   * 2026-12-04 — WHY A DRIVER WHOSE BADGE WE KNOW CANNOT TAKE A LOAD NOW (the second review of 12-04: one on shift but kept off
   * the road was told "You are not on shift", and a counter "Unknown driver badge"). To the driver: not on shift, or what
   * keeps them off the road. To a counter: not on shift, or only that they cannot now — never why: a suspension or a lapsed
   * paper is not said across a counter.
   */
  cannotLoadSaid(driverDid: string, to: 'driver' | 'counter'): Said {
    if (!this.activeForDriver(driverDid)) return said(to === 'driver' ? 'refuse.fleet.notOnShift' : 'refuse.fleet.driverNotOnShift');
    return this.notTakingSaid(driverDid, to);
  }

  /**
   * 2026-12-07 — MAY THIS DRIVER TAKE ON ANYTHING NEW (the owner: "Still many weaknesses, fix them as well" — a driver put on an
   * ID hold mid-shift could still claim loads): the one answer every door onto new work asks, and every offer, as FP8 does for
   * the hours. What is aboard is never asked about: a held driver delivers what they carry, hands back what they have not
   * collected, and starts nothing new.
   */
  takesNew(driverDid: string, now: number = Date.now(), committed = false): boolean {
    if (!this.drivers.canOperate(driverDid, now)) return false;
    // 2026-12-07 — and not while SeeBuyGet staff have stopped their fleet (W5), unless it is work the fleet took on before the
    // stop (`committed`: an order placed with it, a load or bag the driver claimed already). The stop leaves canOperate alone,
    // so the shift goes on and what they carry is handed over as ever. 2026-12-09 — and not while their fleet is closed, not
    // approved, paused or out of a paper it must hold either (F3): the same rule, the same way back to work already taken.
    // 2026-12-09 — nor while the vehicle of their shift is out of service by staff's order (w2-fleet 1): the same rule, one
    // vehicle wide. What is aboard is delivered; nothing new is taken on in it.
    return committed || (!this.fleetBlock(driverDid, now) && !this.shiftVehicleOut(driverDid, now));
  }

  /** 2026-12-09 — why the driver's fleet takes nothing new, and its name (F3); the stop alone where the registry asks no more. */
  private fleetBlock(driverDid: string, now: number): { company: string; why: FleetWorkBlock } | undefined {
    if (this.drivers.fleetBlockOf) return this.drivers.fleetBlockOf(driverDid, now);
    const stop = this.drivers.fleetStopOf?.(driverDid);
    return stop ? { company: stop.company, why: 'stopped' } : undefined;
  }

  /** 2026-12-09 — the vehicle of this driver's running shift, where staff took it out of service (w2-fleet 1). Never throws. */
  private shiftVehicleOut(driverDid: string, now: number): { plate: string } | undefined {
    const shift = this.activeForDriver(driverDid);
    if (!shift || !this.vehicles.isOutOfService?.(shift.vehicleId, now)) return undefined;
    return { plate: this.vehicles.vehicleOrNone?.(shift.vehicleId)?.plate ?? shift.vehicleId };
  }

  /**
   * Why not, said to whoever reads it. The driver: what keeps them off the road. Their office (or staff): the driver by name,
   * and the same reasons — the office was told of each already. Anyone else — a counter, a poster paying a driver's price —
   * only that they cannot now: a hold, a stop or a lapsed paper is not said across a counter.
   */
  notTakingSaid(driverDid: string, to: 'driver' | 'office' | 'counter', now: number = Date.now(), committed = false): Said {
    const driver = this.drivers.find(driverDid);
    // A counter, or a driver the register no longer has: only that they cannot now.
    if (to === 'counter' || !driver) return said('refuse.fleet.driverCannotLoadNow');
    // 2026-12-07 — their fleet stopped by staff: said by its name, never why (W5). 2026-12-09 — or closed, not approved, paused, or
    // out of a paper it must hold: each said by the fleet's name, never the fleet's own words (F3).
    const block = committed ? undefined : this.fleetBlock(driverDid, now);
    // 2026-12-09 — the vehicle of their shift taken out of service by staff (w2-fleet 1): said by its plate, the why is on the vehicle.
    const out = committed ? undefined : this.shiftVehicleOut(driverDid, now);
    const outLine = out ? [said('refuse.driver.offRoad.vehicleOutOfService', { plate: out.plate })] : [];
    if (to === 'office') {
      // Said about the driver, after their name: "stopped them", never the driver's own "stopped you".
      const theirs = [...(this.drivers.offRoadReasonsSaid?.(driverDid, now, 'theirs') ?? this.drivers.offRoadReasons(driverDid, now)), ...(block ? [said(FLEET_BLOCK_OF[block.why], { company: block.company })] : []), ...outLine];
      return theirs.length ? said('refuse.fleet.namedCannotLoadNow', { name: driver.displayName, why: listOf(theirs, '; ') }) : said('refuse.departure.isNotAnActiveDriver', { name: driver.displayName });
    }
    const why = [...(this.drivers.offRoadReasonsSaid?.(driverDid, now) ?? this.drivers.offRoadReasons(driverDid, now)), ...(block ? [said(FLEET_BLOCK_OWN[block.why], { company: block.company })] : []), ...outLine];
    return why.length ? said('refuse.fleet.cannotLoadNow', { why: listOf(why, '; ') }) : said('refuse.fleet.cannotLoadStatus', { status: codeSaid('driver', driver.status) });
  }

  /**
   * Refused, in the reader's words, when this driver may take on nothing new. Asked before anything is written. `committed`: the
   * work was the fleet's before any stop of it (an order placed with it, a load or bag the driver claimed): only a reason that
   * keeps the driver off the road refuses it, never the fleet's stop (W5).
   */
  assertTakesNew(driverDid: string, to: 'driver' | 'office' | 'counter', now: number = Date.now(), committed = false): void {
    if (!this.takesNew(driverDid, now, committed)) throw refused('DRIVER_OFF_ROAD', this.notTakingSaid(driverDid, to, now, committed));
  }

  /**
   * 2026-12-04 — WHOSE PASS IT IS, read without trying it: the driver whose badge it is, or starts with. For a door that
   * hands to one driver only — the driver of a load, the driver carrying a bag, the driver whose vehicle broke down — asked
   * before badgeShown, so somebody else's pass is refused with no wrong code counted against them (the review of 12-04: a
   * driver taking over loads could run up wrong codes on any driver's pass, and a right guess was told as such).
   */
  passHolder(shown: string): string | undefined {
    const typed = stickerParts(shown ?? '').code.trim().toUpperCase();
    const whole = this.drivers.byBadge(typed);
    if (whole) return whole.did;
    const cut = typed.lastIndexOf('-');
    return cut > 0 ? this.drivers.byBadge(typed.slice(0, cut))?.did : undefined;
  }

  /** This shift's code, made the first time it is asked for. */
  private handoverCodeOf(assignmentId: string): string {
    const kept = this.handoverCodes.get(assignmentId);
    if (kept) return kept;
    const code = freshHandoverCode();
    this.handoverCodes.set(assignmentId, code);
    return code;
  }

  /** Resolve a scanned badge → the coupled vehicle + capacity/handling, for handover / bag-load. */
  resolveBadge(badgeId: string): ResolvedBadge | undefined {
    const driver = this.drivers.byBadge(badgeId);
    if (!driver || !this.drivers.canOperate(driver.did)) return undefined;
    const active = this.activeForDriver(driver.did);
    if (!active) return undefined;
    // 2026-11-13 — with a trailer hitched, what the pair carries (trailer plan D2).
    const vehicle = withTrailer(this.vehicles.get(active.vehicleId), active.trailer);
    return {
      driverDid: driver.did,
      badgeId,
      vehicle,
      corridorId: active.corridorId,
      vehicleType: CLASS_TO_CORRIDOR_VEHICLE[vehicle.vehicleClass],
      capacityKg: vehicle.capacityKg,
      maxParcelKg: vehicle.maxParcelKg,
      allowsFragile: vehicle.allowsFragile,
    };
  }

  /** A vehicle by its id, or nothing: refused goods are priced on the vehicle they are in, whoever is coupled to it now. */
  vehicleOf(vehicleId: string): Vehicle | undefined {
    try {
      return this.vehicles.get(vehicleId);
    } catch {
      return undefined;
    }
  }

  /**
   * The vehicle the driver is currently coupled to (for dispatch capacity + handling rules). 2026-11-13 — with a trailer hitched,
   * the pair (trailer plan D2): what both carry and hold, the trailer's ramps among the equipment, and the rate while towing (D5).
   */
  vehicleForDriver(driverDid: string) {
    const active = this.activeForDriver(driverDid);
    return active ? withTrailer(this.vehicles.get(active.vehicleId), active.trailer) : undefined;
  }

  /**
   * 2026-11-13 — WHAT MAY BE HITCHED, CHECKED (trailer plan D2–D3), writing nothing: a kept trailer of the driver's own or their
   * fleet's, not on another shift; or one hired for the day, as typed. Then the pairing the vehicle and the driver's licence allow,
   * by the country's rule — refused saying why and what would allow it.
   */
  hitchable(driverDid: string, vehicleId: string, input: { trailerId?: string; hire?: TrailerInput }, now: number = Date.now()): HitchedTrailer {
    if (!this.trailers) throw refused('NOT_FOUND', said('refuse.fleet.trailersNotKept'));
    const driver = this.drivers.get(driverDid);
    let spec: TrailerSpec;
    let trailerId: string | undefined;
    if (input.trailerId) {
      const t = this.trailers.get(input.trailerId);
      if (!this.trailers.ownedBy(t, { driverDid, managerDid: driver.managerDid })) throw refused('FORBIDDEN', said('refuse.fleet.trailerNotYours', { plate: t.plate }));
      const elsewhere = [...this.assignments.values()].find((a) => a.status === 'active' && a.driverDid !== driverDid && a.trailer?.trailerId === t.trailerId);
      if (elsewhere) throw refused('ALREADY_COUPLED', said('refuse.fleet.trailerElsewhere', { plate: t.plate }));
      spec = { plate: t.plate, maxKg: t.maxKg, emptyKg: t.emptyKg, braked: t.braked, closed: t.closed, ...(t.volumeM3 != null ? { volumeM3: t.volumeM3 } : {}), ramp: t.ramp };
      trailerId = t.trailerId;
    } else if (input.hire) {
      spec = this.trailers.spec(input.hire);
    } else {
      throw refused('FIELD_REQUIRED', said('refuse.fleet.sayWhichTrailer'), { field: 'trailerId' });
    }
    const country = this.drivers.countryOfWork(driverDid);
    const refusal = towingRefusalSaid({ country, countryName: catalogueEntry(country)?.name ?? country, kinds: driver.licence?.towing ?? [], vehicle: this.vehicles.get(vehicleId), trailer: spec });
    if (refusal) throw refused('CANNOT_COUPLE', refusal);
    const maxKmh = catalogueEntry(country)?.towingMaxKmh;
    return { ...spec, ...(trailerId ? { trailerId } : { hired: true as const }), payloadKg: payloadOf(spec), ...(maxKmh ? { maxKmh } : {}), hitchedAt: new Date(now).toISOString() };
  }

  /** 2026-11-13 — hitch a trailer to the vehicle of this shift (D2): checked first, then on the shift until unhitched or it ends. */
  hitch(driverDid: string, input: { trailerId?: string; hire?: TrailerInput }, now: number = Date.now()): Assignment {
    const active = this.activeForDriver(driverDid);
    if (!active) throw refused('INVALID_STATE', said('refuse.fleet.shiftFirstTrailer'));
    const trailer = this.hitchable(driverDid, active.vehicleId, input, now);
    active.trailer = trailer;
    this.assignments.set(active.assignmentId, active);
    return active;
  }

  /** 2026-11-13 — the trailer off (D2): what the shift takes is the vehicle's alone again. */
  unhitch(driverDid: string): Assignment {
    const active = this.activeForDriver(driverDid);
    if (!active?.trailer) throw refused('INVALID_STATE', said('refuse.fleet.noTrailerHitched'));
    delete active.trailer;
    this.assignments.set(active.assignmentId, active);
    return active;
  }

  activeForDriver(driverDid: string): Assignment | undefined {
    return [...this.assignments.values()].find((a) => a.status === 'active' && a.driverDid === driverDid);
  }

  /**
   * The vehicles on shift whose driver's phone placed them within `km` of a place in the last NEAR_LOCATED_H hours —
   * the half of "near me" a phone can say (a quote's other half is a fleet's depot, VehicleService.basedNear).
   */
  onShiftNear(point: GeoPoint, km: number, now: number = Date.now()): string[] {
    return [...this.assignments.values()]
      .filter((a) => a.status === 'active' && a.location && a.lastLocatedAt && now - new Date(a.lastLocatedAt).getTime() <= NEAR_LOCATED_H * 3_600_000)
      .filter((a) => haversineKm(a.location!, point) <= km)
      .map((a) => a.vehicleId);
  }

  activeForVehicle(vehicleId: string): Assignment | undefined {
    return [...this.assignments.values()].find((a) => a.status === 'active' && a.vehicleId === vehicleId);
  }

  list(filter: { status?: Assignment['status'] } = {}): Assignment[] {
    return [...this.assignments.values()].filter((a) => !filter.status || a.status === filter.status);
  }

  get(assignmentId: string): Assignment {
    const a = this.assignments.get(assignmentId);
    if (!a) throw refused('NOT_FOUND', said('refuse.fleet.assignmentNotFound', { id: assignmentId }));
    return a;
  }
}
