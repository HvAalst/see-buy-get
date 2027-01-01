import { Injectable } from '@nestjs/common';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { AuthService } from '../../foundation/auth/auth.service';
import { AccountService } from './account.service';
import { DepartureService } from './departure.service';
import { DispatchService } from './dispatch.service';
import { DriverService } from './driver.service';
import { FleetManagerService } from './fleet-manager.service';
import { FleetService } from './fleet.service';
import { ParcelService } from './parcel.service';
import { PersonService } from './person.service';
import { VehicleService, vehicleClassSaid } from './vehicle.service';
import { betweenFleets } from './driver.service';
import { takeOffVehicle } from './vehicle-take-off';
import { TRUCK_SUBTYPE_CATALOG, type TruckSubtype, type VehicleClass, type VehicleEnergy } from './fleet.config';
import type { CourierAsk, FleetDriver, FleetRemovalReason, Vehicle } from './fleet.types';
import { inEnglish, refused, type SayWhy } from './notice-words/refuse';
import { criminalRecordAsked } from './country-checklist';
import { listOf, said, sayEnglish, type Said } from './notice-words/say';

/** What riding for themselves would take, said to the driver before anything is asked of them. */
export interface RideAloneTerms {
  /** Whether it can be done from the app at all — and when not, the sentence that says why. */
  offered: boolean;
  why?: string;
  /** What they are cleared to ride: the vehicle of their own has to be one of these. */
  classes: VehicleClass[];
  /** Where a courier can register, and the company of ours that would contract them there (none where we only match). */
  countries: Array<{ jurisdiction: string; companyName?: string }>;
  /**
   * Whether staff check them first: anything heavier than a motorcycle on their licence, as for anybody signing up on
   * one. Then the ask carries a photograph of their ID and of their licence, and they ride once two things are true:
   * staff read both, and staff checked their record.
   */
  check: boolean;
  /** An ask already with staff: what they asked for, and when. Nothing else can be asked while it waits. */
  waiting?: { country: string; vehicleClass: VehicleClass; plate: string; askedAt: string };
  /** Why the last ask was refused, in staff’s words. They may ask again. */
  refused?: { reason: string; at: string };
  /** A truck is registered with its body: the ones there are, when a truck is among what they may ride. */
  bodies?: Array<{ id: string; label: string }>;
}

/** What a fleet's own words may say when it takes a driver off: why, in a sentence the driver is shown. */
export const REMOVAL_REASONS: readonly FleetRemovalReason[] = ['left', 'ended', 'other'];

/**
 * A DRIVER CHANGES FLEET — the mechanics, whoever decided it.
 *
 * There are exactly two ways in and one way out, and none of them is a code:
 *   - IN: a fleet offers a place to a driver already registered, and THAT driver says yes from their own sign-in
 *     (FleetOfferService). The fleet decides who; the driver decides whether.
 *   - IN: a fleet adds a new driver itself (drivers/onboard) — a registration, not a move.
 *   - OUT: the fleet takes a driver off.
 *   - OUT: the driver leaves, by themselves, from their own sign-in — once their shift has ended and nothing is in
 *     their hands. No office is asked: a driver who had to be let go could be kept.
 *   - AND ON THEIR OWN: a driver who is in no fleet rides for themselves (rideAlone) — at once on a bicycle or a
 *     motorcycle, as anybody signing up on one would be. The sign-up itself refuses them, rightly: their ID, their
 *     number and their licence are already theirs, on the record they keep.
 *
 * It used to be "type the fleet's join code". That code also names the company at its own console sign-in, it is
 * handed round a depot, it never expires, and it is six characters of hexadecimal — so anybody who guessed it,
 * or was once shown it, could put themselves on a fleet's trucks, licence and insurance. A shared code can say
 * WHICH fleet. It cannot say WHO may join it.
 *
 * REFUSED WHILE ANYTHING IS UNFINISHED, both ways: a load in hand, a run of the fleet's still to go or with goods
 * aboard (and, for a driver choosing to move, a shift running). Stop new commitments, never the finishing of old
 * ones: the shippers on those planned around this driver.
 *
 * WHAT MOVES AND WHAT STAYS. Everything keyed to the driver goes with them — papers, trips, ratings, badge. What a
 * fleet did stays that fleet's: every haul carries the carrier it was taken for (Freight.carrierDid), so its
 * earnings statement, its track record and its consignment notes are untouched. The sign-in follows: the person
 * link and the email account are re-pointed, and every session the driver holds ends, because each carries the
 * old fleet as its tenant.
 */
@Injectable()
export class FleetMoveService {
  constructor(
    private readonly drivers: DriverService,
    private readonly managers: FleetManagerService,
    private readonly fleet: FleetService,
    private readonly dispatch: DispatchService,
    private readonly departures: DepartureService,
    private readonly parcels: ParcelService,
    private readonly persons: PersonService,
    private readonly accounts: AccountService,
    private readonly auth: AuthService,
    private readonly events: EventBus,
    private readonly vehicles: VehicleService,
  ) {}

  /** What a driver has to finish before they may move to another fleet — as sentences they can act on. Empty: free to go. */
  blockersFor(driverDid: string, now: number = Date.now()): string[] {
    return this.blockersSaidFor(driverDid, now).map(sayEnglish);
  }

  /** The same, as phrases: each said in the reader's language, its English the sentence above. */
  private blockersSaidFor(driverDid: string, now: number): Said[] {
    const out: Said[] = [];
    if (this.fleet.activeForDriver(driverDid)) out.push(said('refuse.fleetMove.blocker.onShift'));
    out.push(...this.inHandSaid(driverDid, now));
    return out;
  }

  /**
   * JOIN a fleet — called only once that fleet's offer was accepted by the driver themselves. Refused by name while
   * anything is unfinished. Returns the driver as they now stand.
   */
  join(driverDid: string, fleetDid: string, now: number = Date.now()): { driver: FleetDriver; companyName: string } {
    const target = this.managers.requireActive(fleetDid);
    const before = this.drivers.get(driverDid);
    if (before.managerDid === fleetDid) throw refused('INVALID_STATE', said('refuse.fleetMove.youAlreadyDriveFor', { companyName: target.companyName }));
    const blockersSaid = this.blockersSaidFor(driverDid, now);
    const blockers = blockersSaid.map(sayEnglish);
    if (blockers.length) throw refused('INVALID_STATE', said('refuse.fleetMove.finishThisFirst', { blockers: listOf(blockersSaid, '; ') }), { blockers });

    const from = before.managerDid;
    const driver = this.drivers.setFleet(driverDid, fleetDid, now);
    this.repoint(driverDid, fleetDid);
    void this.events
      .publish(
        GlosEvent.Pudo.DriverChangedFleet,
        { driverDid, driverName: driver.displayName, ...(from ? { fromManagerDid: from } : {}), toManagerDid: fleetDid, toCompany: target.companyName },
        { source: 'pudo' },
      )
      .catch(() => undefined);
    return { driver, companyName: target.companyName };
  }

  /**
   * THE FLEET TAKES A DRIVER OFF. The office's own decision about its own roster, with a reason the driver is shown.
   *
   * A shift with nothing aboard simply ends — the truck is the fleet's and so is the decision. A load in the driver's
   * hands, or a run of the fleet's they are on, is refused by name: goods are somebody's, and a fleet that wants a
   * driver gone still has to get its loads home and its runs crewed first.
   *
   * Afterwards they are BETWEEN FLEETS: everything that is theirs stays theirs, and they cannot start a shift until
   * a fleet offers them a place.
   */
  remove(fleetDid: string, driverDid: string, input: { reason: FleetRemovalReason; note?: string; by?: string }, now: number = Date.now()): FleetDriver {
    const company = this.managers.get(fleetDid).companyName;
    const driver = this.drivers.get(driverDid);
    if (driver.managerDid !== fleetDid) throw refused('FORBIDDEN', said('refuse.fleetMove.thatDriverIsNotIn'));
    if (!REMOVAL_REASONS.includes(input.reason)) throw refused('VALIDATION_FAILED', said('refuse.fleetMove.sayWhyTheyLeftYou'), { field: 'reason' });
    const note = input.note?.trim();
    if (input.reason === 'other' && !note) throw refused('REASON_REQUIRED', said('refuse.fleetMove.sayWhyInYourOwn'), { field: 'note' });

    const blockersSaid = this.inHandSaid(driverDid, now, driver.displayName);
    const blockers = blockersSaid.map(sayEnglish);
    if (blockers.length) throw refused('INVALID_STATE', said('refuse.fleetMove.notYet', { blockers: listOf(blockersSaid, '; ') }), { blockers });

    if (this.fleet.activeForDriver(driverDid)) this.fleet.uncouple(driverDid, undefined, undefined, 'leftFleet');
    const at = new Date(now).toISOString();
    const left = this.drivers.leaveFleet(driverDid, { fleetDid, companyName: company, reason: input.reason, ...(note ? { note } : {}), at, ...(input.by ? { by: input.by } : {}) });
    this.repoint(driverDid, undefined);
    void this.events
      .publish(
        GlosEvent.Pudo.DriverLeftFleet,
        { driverDid, driverName: left.displayName, fleetDid, companyName: company, reason: input.reason, ...(note ? { note } : {}), ...(input.by ? { by: input.by } : {}) },
        { source: 'pudo' },
      )
      .catch(() => undefined);
    return left;
  }

  /**
   * 2026-12-09 — A FLEET'S ACCOUNT CLOSED: ITS DRIVERS ARE FREE OF IT (the owner: "settle them the same way"; common practice: when
   * the company account closes, the affiliation ends). Each driver with nothing of the fleet's left in their hands — no load, bag,
   * parcel, or run still to go — is released at once: a shift with nothing aboard ends, they are between fleets (removedFrom, reason
   * `closed`), their sign-in names no fleet, and they are told (DriverLeftFleet). One with work in hand finishes it first — work
   * already taken goes on to the end — and is released by the next call once it is done (FleetBlockWatch asks again on its sweep).
   * Nothing for a fleet that is not closed.
   */
  releaseFromClosed(fleetDid: string, now: number = Date.now()): { released: string[]; finishing: string[] } {
    const released: string[] = [];
    const finishing: string[] = [];
    let company: string;
    try {
      const m = this.managers.get(fleetDid);
      if (m.status !== 'SUSPENDED') return { released, finishing };
      company = m.companyName;
    } catch {
      return { released, finishing };
    }
    const at = new Date(now).toISOString();
    for (const d of this.drivers.list({ managerDid: fleetDid })) {
      if (this.inHandSaid(d.did, now).length) {
        finishing.push(d.did);
        continue;
      }
      if (this.fleet.activeForDriver(d.did)) this.fleet.uncouple(d.did, undefined, undefined, 'leftFleet');
      const left = this.drivers.leaveFleet(d.did, { fleetDid, companyName: company, reason: 'closed', at });
      this.repoint(d.did, undefined);
      void this.events
        .publish(GlosEvent.Pudo.DriverLeftFleet, { driverDid: d.did, driverName: left.displayName, fleetDid, companyName: company, reason: 'closed' }, { source: 'pudo' })
        .catch(() => undefined);
      released.push(d.did);
    }
    return { released, finishing };
  }

  /**
   * THE DRIVER LEAVES, BY THEMSELVES. Their own decision about who they drive for, from their own sign-in.
   *
   * TWO CONDITIONS AND NO THIRD: their shift has ended, and nothing is in their hands — a load, a bag, parcels handed
   * to them at a counter, or a run that has left with goods aboard. Whatever stands is said by name, and they finish
   * it first: the goods are somebody's.
   *
   * NOT A CONDITION: the office's leave. A run of the fleet's that has NOT left yet does not hold them — they are
   * taken off it and the office is told which, so it can put somebody else on. (A driver saying yes to ANOTHER
   * fleet's offer is still refused while rostered, as before: that rule is older than this one and was not asked to
   * change. It no longer holds anybody, since they can leave first and say yes after.)
   *
   * Afterwards they are between fleets exactly as a driver a fleet took off is: everything that is theirs stays
   * theirs, and they cannot start a shift until a fleet offers them a place.
   */
  leave(driverDid: string, now: number = Date.now()): { driver: FleetDriver; companyName: string; runs: string[] } {
    const driver = this.drivers.get(driverDid);
    const fleetDid = driver.managerDid;
    if (!fleetDid) throw refused('INVALID_STATE', said('refuse.fleetMove.youAreNotInA'));
    const company = this.managers.get(fleetDid).companyName;

    const blockersSaid: Said[] = [];
    if (this.fleet.activeForDriver(driverDid)) blockersSaid.push(said('refuse.fleetMove.blocker.onShift'));
    blockersSaid.push(...this.cargoInHandSaid(driverDid));
    const underway = this.departures.forDriver(driverDid).filter((d) => d.status === 'departed' && d.bookings.some((b) => b.status === 'booked'));
    if (underway.length === 1) blockersSaid.push(said('refuse.fleetMove.blocker.underwayOne', { line: underway[0].lineName }));
    else if (underway.length > 1) blockersSaid.push(said('refuse.fleetMove.blocker.underwayMany', { n: underway.length }));
    const blockers = blockersSaid.map(sayEnglish);
    if (blockers.length) throw refused('INVALID_STATE', said('refuse.fleetMove.finishThisFirst', { blockers: listOf(blockersSaid, '; ') }), { blockers });

    const runs = this.departures.takeOffRuns(driverDid).map((d) => d.lineName);
    const at = new Date(now).toISOString();
    const left = this.drivers.leaveFleet(driverDid, { fleetDid, companyName: company, reason: 'own', at });
    this.repoint(driverDid, undefined);
    void this.events
      .publish(GlosEvent.Pudo.DriverLeftFleet, { driverDid, driverName: left.displayName, fleetDid, companyName: company, reason: 'own', ...(runs.length ? { runs } : {}) }, { source: 'pudo' })
      .catch(() => undefined);
    return { driver: left, companyName: company, runs };
  }

  /**
   * WHY THIS DRIVER CANNOT BECOME A COURIER FROM THE APP, as a sentence they can act on — or nothing, when they can.
   *
   * The rule is the one a stranger signing up meets, no stricter and no looser: a bicycle or a motorcycle starts at
   * once; anything heavier is checked by network staff first. A fleet's driver has not been through THAT check as a
   * courier, and the app has no way to ask for it yet, so it says so instead of offering a button that would refuse.
   */
  private rideAloneBlockSaid(driver: FleetDriver): Said | null {
    if (driver.managerDid) return said('refuse.fleetMove.youDriveForLeaveThatFleet', { companyName: this.managers.get(driver.managerDid).companyName });
    if (!betweenFleets(driver)) return said('refuse.fleetMove.youAlreadyRideForYourself');
    if (driver.status === 'SUSPENDED') return said('refuse.fleetMove.yourDriverAccountIsSuspendedSo');
    if (driver.idHold) return said('refuse.fleetMove.theNationalIdOnYour', { reference: driver.idHold.reference });
    if (driver.status !== 'ACTIVE') return said('refuse.fleetMove.yourRegistrationHasNotBeen');
    return null;
  }

  /**
   * 2027-01-01 — WHETHER AN ASK TO RIDE FOR THEMSELVES CAN BE SAID YES TO AT ALL: not in a fleet meanwhile, a country we work in, and a plate
   * that is not on another vehicle. Asked before anything changes, and before a second person is asked for it (join-desk.service.ts).
   */
  assertRideAloneCan(driver: FleetDriver): void {
    const ask = driver.courierAsk;
    if (!ask) throw refused('INVALID_STATE', said('refuse.fleetMove.hasNotAskedToRide', { displayName: driver.displayName }));
    const why = this.rideAloneBlockSaid(driver);
    if (why) throw refused('INVALID_STATE', why);
    if (!this.drivers.courierCountries().some((c) => c.jurisdiction === ask.country)) {
      throw refused('FORBIDDEN', said('refuse.fleetMove.theNetworkDoesNotOperate2', { country: ask.country }));
    }
    // 2026-11-21 — the plate may have gone onto another vehicle since it was asked.
    this.vehicles.requirePlateFree(ask.plate);
  }

  /** What it would take, for the sheet that offers it — why not said to its reader (`say`, English by default). Reads only. */
  rideAloneTerms(driverDid: string, say: SayWhy = inEnglish): RideAloneTerms {
    const driver = this.drivers.get(driverDid);
    const whySaid = this.rideAloneBlockSaid(driver);
    const why = whySaid ? say(whySaid) : null;
    const check = driver.registry === 'heavy';
    const refused = driver.courierAskRefusal ? { refused: { reason: driver.courierAskRefusal.reason, at: driver.courierAskRefusal.at } } : {};
    if (!why && driver.courierAsk) {
      const { country, vehicleClass, plate, askedAt } = driver.courierAsk;
      return { offered: false, check, waiting: { country, vehicleClass, plate, askedAt }, classes: [], countries: [] };
    }
    const bodies = !why && driver.licence.classes.includes('truck') ? { bodies: Object.entries(TRUCK_SUBTYPE_CATALOG).map(([id, s]) => ({ id, label: s.label })) } : {};
    return { offered: !why, ...(why ? { why } : {}), check, ...refused, ...bodies, classes: why ? [] : [...driver.licence.classes], countries: why ? [] : this.drivers.courierCountries() };
  }

  /**
   * A DRIVER WHO IS IN NO FLEET RIDES FOR THEMSELVES — the user, 2026-10-12: "they should become courier at once if
   * a bike or motorcycle."
   *
   * Until this a driver a fleet took off, or who left one, had exactly one way back onto the road: another fleet's
   * offer. Signing up again as a courier was refused, because their ID, number and licence are already registered —
   * to them. So it is the SAME record that becomes a courier's: their trips, papers, rating and badge are theirs
   * already and nothing is registered twice.
   *
   * WHAT A COURIER HAS THAT A FLEET'S DRIVER NEVER DID, asked for here: where they legally reside — which decides
   * the company of ours that contracts them — and a vehicle of their own, of a class they are cleared for.
   *
   * THE VEHICLE IS REGISTERED FIRST. It is the one step that can still be refused once the questions are answered,
   * and a refusal must leave them exactly as they were: in no fleet, and not half a courier.
   */
  rideAlone(
    driverDid: string,
    input: { country: string; vehicleClass: VehicleClass; plate: string; truckSubtype?: TruckSubtype; energy?: VehicleEnergy; idCopyRef?: string; licenceCopyRef?: string },
    now: number = Date.now(),
  ): { driver: FleetDriver; vehicle?: Vehicle; companyName?: string; asked?: CourierAsk } {
    const driver = this.drivers.get(driverDid);
    const why = this.rideAloneBlockSaid(driver);
    if (why) throw refused('INVALID_STATE', why);
    if (driver.courierAsk) throw refused('INVALID_STATE', said('refuse.fleetMove.youHaveAskedAlreadyThe'));
    const country = (input.country ?? '').trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(country)) throw refused('FIELD_REQUIRED', said('refuse.fleetMove.sayWhichCountryYouLive'));
    const where = this.drivers.courierCountries().find((c) => c.jurisdiction === country);
    if (!where) throw refused('FORBIDDEN', said('refuse.fleetMove.theNetworkDoesNotOperate', { country }));
    if (!driver.licence.classes.includes(input.vehicleClass)) {
      throw refused('CANNOT_COUPLE', said('refuse.fleetMove.youAreNotLicenceCleared', { vehicleClass: vehicleClassSaid(input.vehicleClass) }));
    }
    if (input.vehicleClass === 'truck' && !TRUCK_SUBTYPE_CATALOG[input.truckSubtype as TruckSubtype]) {
      throw refused('FIELD_REQUIRED', said('refuse.fleetMove.sayWhatBodyYourTruck'));
    }
    // 2026-11-03 — what it runs on, asked whether they ride at once or ask first.
    this.vehicles.askEnergy(input.vehicleClass, input.energy, now);
    // 2026-11-21 — and a plate no other vehicle in use carries, at once or as an ask.
    this.vehicles.requirePlateFree(input.plate ?? '');
    // ANYTHING HEAVIER THAN A MOTORCYCLE ON THEIR LICENCE: an ask, read by staff before they ride — refused before
    // anything is written, and nothing about them changes while it waits.
    if (driver.registry === 'heavy') {
      if (!input.plate?.trim()) throw refused('FIELD_REQUIRED', said('refuse.fleetMove.aNumberPlateIsRequired'));
      const asked = this.drivers.askToRideAlone(driverDid, {
        country,
        vehicleClass: input.vehicleClass,
        plate: input.plate.trim().toUpperCase(),
        ...(input.vehicleClass === 'truck' ? { truckSubtype: input.truckSubtype } : {}),
        ...(input.energy ? { energy: input.energy } : {}),
        idCopyRef: input.idCopyRef ?? '',
        licenceCopyRef: input.licenceCopyRef ?? '',
      }, now);
      return { driver: asked, asked: asked.courierAsk, ...(where.companyName ? { companyName: where.companyName } : {}) };
    }
    // Theirs, and nobody else's: no fleet, and the courier recorded as the one who owns and drives it.
    const vehicle = this.vehicles.register({ plate: input.plate, vehicleClass: input.vehicleClass, ...(input.energy ? { energy: input.energy } : {}), managerDid: undefined, ownerType: 'driver_owned', ownerName: driver.displayName, ownerDriverDid: driverDid, country } as never);
    const rides = this.drivers.rideAlone(driverDid, country);
    // On their screen from the first morning: the vehicle list is a history, and they have none of their own yet.
    this.fleet.claimOwnVehicle(driverDid, vehicle.vehicleId);
    return { driver: rides, vehicle, ...(where.companyName ? { companyName: where.companyName } : {}) };
  }

  /**
   * STAFF DECIDE AN ASK TO RIDE FOR THEMSELVES — the check a van or truck courier signing up meets, no looser.
   *
   * Approving takes what vetting takes, by the member of staff who looked: they read the ID and the licence (on the
   * row, not behind a tap), and THEY tick that the record check is clear — a fleet said so of its own driver once, and
   * a fleet's word is not the network's check of somebody it is about to contract with directly. The licence must not
   * have lapsed. The vehicle is registered FIRST, so a refusal there leaves the driver as they were; then the record
   * they have becomes a courier's, exactly as a rider's does at once.
   *
   * Refusing takes a reason, which the driver reads. They stay in no fleet, and may ask again.
   */
  decideRideAlone(driverDid: string, input: { approve: boolean; by?: string; reason?: string; criminalRecordClear?: boolean }, now: number = Date.now()): FleetDriver {
    const driver = this.drivers.get(driverDid);
    const ask = driver.courierAsk;
    if (!ask) throw refused('INVALID_STATE', said('refuse.fleetMove.hasNotAskedToRide', { displayName: driver.displayName }));
    const at = new Date(now).toISOString();
    if (!input.approve) {
      const reason = input.reason?.trim();
      if (!reason) throw refused('REASON_REQUIRED', said('refuse.fleetMove.aRefusalMustSayWhy'));
      const closed = this.drivers.closeCourierAsk(driverDid, { reason, at, ...(input.by ? { by: input.by } : {}) });
      this.tellRideAlone(closed, false, reason);
      return closed;
    }
    // 2026-12-15 — staff's own check, ticked, only where the country asked for asks a criminal record of a driver (E5; one function).
    const recordAsked = criminalRecordAsked(ask.country, 'driver');
    if (recordAsked && !input.criminalRecordClear) throw refused('APPROVAL_BLOCKED', said('refuse.fleetMove.tickThatYouCheckedTheir'));
    if (driver.licence.expiresAt && Date.parse(driver.licence.expiresAt) <= now) throw refused('APPROVAL_BLOCKED', said('refuse.fleetMove.cannotApproveTheDrivingLicence'));
    this.assertRideAloneCan(driver);
    const vehicle = this.vehicles.register({ plate: ask.plate, vehicleClass: ask.vehicleClass, ...(ask.truckSubtype ? { truckSubtype: ask.truckSubtype } : {}), ...(ask.energy ? { energy: ask.energy } : {}), managerDid: undefined, ownerType: 'driver_owned', ownerName: driver.displayName, ownerDriverDid: driverDid, country: ask.country } as never);
    this.drivers.recordCourierCheck(driverDid, { at: ask.askedAt, ...(input.by ? { by: input.by } : {}) }, now, recordAsked && Boolean(input.criminalRecordClear));
    this.drivers.rideAlone(driverDid, ask.country);
    this.fleet.claimOwnVehicle(driverDid, vehicle.vehicleId);
    const rides = this.drivers.closeCourierAsk(driverDid);
    this.tellRideAlone(rides, true);
    return rides;
  }

  /**
   * 2026-11-21 — ANOTHER VEHICLE OF THEIR OWN (the owner: "I can't add a second car of mine"). A courier — in no fleet, riding
   * for themselves — registers it from their own app, as they registered their first: of a class their licence covers, with
   * what it runs on, and a truck with its body. At once: the network checked the person, and the vehicle is theirs. A fleet's
   * driver drives the fleet's vehicles, which its office registers; somebody between fleets rides for themselves first.
   */
  addOwnVehicle(driverDid: string, input: { vehicleClass: VehicleClass; plate: string; truckSubtype?: TruckSubtype; energy?: VehicleEnergy }, now: number = Date.now()): Vehicle {
    const driver = this.drivers.get(driverDid);
    if (driver.managerDid) throw refused('FORBIDDEN', said('refuse.fleetMove.youDriveForItsOffice', { companyName: this.managers.get(driver.managerDid).companyName }));
    if (betweenFleets(driver)) throw refused('INVALID_STATE', said('refuse.fleetMove.youDoNotRideFor'));
    if (driver.status === 'SUSPENDED') throw refused('INVALID_STATE', said('refuse.fleetMove.yourDriverAccountIsSuspended'));
    if (!driver.licence.classes.includes(input.vehicleClass)) {
      throw refused('CANNOT_COUPLE', said('refuse.fleetMove.youAreNotLicenceCleared', { vehicleClass: vehicleClassSaid(String(input.vehicleClass).replace(/_/g, ' ')) }), { field: 'vehicleClass' });
    }
    if (input.vehicleClass === 'truck' && !TRUCK_SUBTYPE_CATALOG[input.truckSubtype as TruckSubtype]) {
      throw refused('FIELD_REQUIRED', said('refuse.fleetMove.sayWhatBodyYourTruck'), { field: 'truckSubtype' });
    }
    this.vehicles.askEnergy(input.vehicleClass, input.energy, now);
    const plate = this.vehicles.requirePlateFree(input.plate);
    // Theirs, and nobody else's: no fleet, and the courier recorded as the one who owns and drives it — in the country they ride in.
    const vehicle = this.vehicles.register({ plate, vehicleClass: input.vehicleClass, ...(input.vehicleClass === 'truck' ? { truckSubtype: input.truckSubtype } : {}), ...(input.energy ? { energy: input.energy } : {}), managerDid: undefined, ownerType: 'driver_owned', ownerName: driver.displayName, ownerDriverDid: driverDid, country: driver.jurisdiction } as never);
    this.fleet.claimOwnVehicle(driverDid, vehicle.vehicleId);
    return vehicle;
  }

  /**
   * 2026-11-21 — A VEHICLE OF THEIR OWN TAKEN OFF THEIR LIST: sold, scrapped, or added by mistake. Only the courier who owns it,
   * and not while anybody is on a shift with it. It is retired, as a fleet retires one: its history stays, it is offered no
   * more, and its plate is free for the vehicle that really carries it.
   */
  retireOwnVehicle(driverDid: string, vehicleId: string): Vehicle {
    const v = this.vehicles.get(vehicleId); // 404 if unknown
    if (v.managerDid || v.ownerDriverDid !== driverDid) throw refused('FORBIDDEN', said('refuse.fleetMove.onlyTheDriverWhoOwns'));
    if (v.status === 'RETIRED') throw refused('INVALID_STATE', said('refuse.fleetMove.isOffYourListAlready', { plate: v.plate }));
    return takeOffVehicle({ vehicles: this.vehicles, fleet: this.fleet, departures: this.departures }, vehicleId);
  }

  private tellRideAlone(driver: FleetDriver, approved: boolean, reason?: string): void {
    const companyName = approved && driver.entityId ? this.drivers.courierCountries().find((c) => c.jurisdiction === driver.jurisdiction)?.companyName : undefined;
    void this.events
      .publish(GlosEvent.Pudo.DriverRideAloneDecided, { did: driver.did, approved, ...(reason ? { reason } : {}), ...(companyName ? { companyName } : {}) }, { source: 'pudo' })
      .catch(() => undefined);
  }

  /**
   * The sign-in follows the driver: the person link and the email account now name the new fleet (or none), and
   * every token already issued to this driver — each of which carries the OLD fleet as its tenant — ends. Keyed to
   * the driver, not the person: the same person's shop or consumer sign-in has nothing to do with this.
   */
  private repoint(driverDid: string, tenant: string | undefined): void {
    this.persons.retenant('driver', driverDid, tenant);
    this.accounts.retenant(driverDid, tenant);
    this.auth.revokeAll(driverDid);
  }

  /**
   * Loads in the driver's hands and runs of their fleet's still to go — said to the driver, or, given `about` (their
   * name), to the office that wants them gone.
   */
  private inHandSaid(driverDid: string, now: number, about?: string): Said[] {
    const out: Said[] = this.cargoInHandSaid(driverDid, about);
    const runs = this.departures.unfinishedFor(driverDid, now);
    if (runs.length === 1) out.push(about ? said('refuse.fleetMove.blocker.runOneAbout', { name: about, line: runs[0].lineName }) : said('refuse.fleetMove.blocker.runOneYou', { line: runs[0].lineName }));
    else if (runs.length > 1) out.push(about ? said('refuse.fleetMove.blocker.runManyAbout', { name: about, n: runs.length }) : said('refuse.fleetMove.blocker.runManyYou', { n: runs.length }));
    return out;
  }

  /**
   * What is physically in the driver's hands: loads and bags, and the parcels handed to them over a counter. The
   * last were counted by nobody — a driver holding parcels a shop had scanned to their badge was "carrying nothing",
   * and could be taken off a fleet, or move to another, with them in the van.
   */
  private cargoInHandSaid(driverDid: string, about?: string): Said[] {
    const out: Said[] = [];
    const cargo = this.dispatch.activeCargo(new Set([driverDid])).items;
    if (cargo.length === 1) out.push(about ? said('refuse.fleetMove.blocker.cargoOneAbout', { name: about, ref: cargo[0].ref }) : said('refuse.fleetMove.blocker.cargoOneYou', { ref: cargo[0].ref }));
    else if (cargo.length > 1) out.push(about ? said('refuse.fleetMove.blocker.cargoManyAbout', { name: about, n: cargo.length }) : said('refuse.fleetMove.blocker.cargoManyYou', { n: cargo.length }));
    const loose = this.parcels.onBusWith(this.drivers.get(driverDid).badgeId).length;
    if (loose === 1) out.push(about ? said('refuse.fleetMove.blocker.looseOneAbout', { name: about }) : said('refuse.fleetMove.blocker.looseOneYou'));
    else if (loose > 1) out.push(about ? said('refuse.fleetMove.blocker.looseManyAbout', { name: about, n: loose }) : said('refuse.fleetMove.blocker.looseManyYou', { n: loose }));
    return out;
  }
}
