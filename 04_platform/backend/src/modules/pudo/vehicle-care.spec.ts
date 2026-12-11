import { Test } from '@nestjs/testing';
import { AgentService } from './agent.service';
import { MdpService } from './mdp.service';
import { BagClosureService } from './bag-closure.service';
import { RoutingService } from './routing.service';
import { CorridorService } from './corridor.service';
import { ShelfService } from './shelf.service';
import { VendorService } from './vendor.service';
import { ParcelService } from './parcel.service';
import { ToteService } from './tote.service';
import { VehicleService } from './vehicle.service';
import { DriverService } from './driver.service';
import { FleetService } from './fleet.service';
import { DispatchService } from './dispatch.service';
import { RouteConstraintService } from './route-constraint.service';
import { WalletGateService } from './wallet-gate.service';
import { CargoService } from './cargo.service';
import { MediaService } from './media.service';
import { MarketPulseStore } from './market-pulse.store';
import { MarketPulseService } from './market-pulse.service';
import { RatingService } from './rating.service';
import { MonitorService } from './monitor.service';
import { GraduationService } from './graduation.service';
import { VendorCallbackService } from './vendor-callback.service';
import { ConsignmentService } from './consignment.service';
import { BagPlanService } from './bag-plan.service';
import { ForthcomingService } from './forthcoming.service';
import { DockService } from './dock.service';
import { FleetManagerService } from './fleet-manager.service';
import { DepartureService } from './departure.service';
import { GazetteerGeocoder, GEOCODER } from './geocoder';
import { HeuristicRouter, ROUTER } from './router';
import { DigitalTwinService } from '../m7/digital-twin.service';
import { TrackingService } from '../m4/tracking.service';
import { TrackingContextService } from '../m4/tracking-context.service';
import { NormalizationService } from '../m4/normalization.service';
import { ConnectorRegistry, MobileSdkConnector, RestCarrierConnector } from '../m4/connectors/connectors';
import { WalletService } from '../m1/wallet/wallet.service';
import { DidService } from '../../foundation/did/did.service';
import { EntityService } from '../../foundation/entity/entity.service';
import { PresenceService } from '../../foundation/presence/presence.service';
import { BooksService } from '../../foundation/books/books.service';
import { FxService } from '../../foundation/money/fx.service';
import { IdentityVault } from '../../foundation/data-firewall/identity-vault.service';
import { OperationalStore } from '../../foundation/data-firewall/operational-store.service';
import { FieldEncryption } from '../../foundation/data-firewall/field-encryption.service';
import { LedgerService } from '../../foundation/ledger/ledger.service';
import { InMemoryLedgerAdapter } from '../../foundation/ledger/in-memory-ledger.adapter';
import { LEDGER_ADAPTER } from '../../foundation/ledger/ledger.types';
import { EventBus } from '../../foundation/events/event-bus.service';
import { PayoutService } from '../../foundation/payouts/payout.service';
import { SandboxPayoutRail } from '../../foundation/payouts/sandbox-rail.adapter';
import { PAYOUT_RAIL } from '../../foundation/payouts/payout.types';
import type { ContractRef } from './carriage-contract.types';

import { FleetPlanService } from './fleet-plan.service';
import { ROUTER as ROUTER_TOKEN, type Router } from './router';
import { clockAt } from './fleet-clock';
import { CHECKLIST, VehicleCareService } from './vehicle-care.service';
import { VehicleBreakdownService, meetingClosedAt } from './vehicle-breakdown.service';
import { MemoryShelf, archiveShelvesForTests } from '../../foundation/store/persistent-map';
import { ConsignmentNoteService } from './consignment-note.service';
import { DepartureNoteService } from './departure-note.service';
import { requiredLoadKeys, requiredUnloadKeys } from './heavy-cargo';
import { GlosEvent } from '../../foundation/events/glos-events';
import { evidencePhotos } from '../../../test/content-photo';
import { sayEnglish } from './notice-words/say';
import { sayWhyFor } from '../../foundation/http/problem.filter';

const DAY = 86_400_000;

/**
 * A VEHICLE'S UPKEEP — what decides whether a vehicle goes out, on the real vehicles, drivers, shifts and plans. See
 * vehicle-care.types for what it is and, by decision, what it is not (no parts, no mechanics' time, no costs).
 */
describe('a vehicle’s upkeep', () => {
  let vehicles: VehicleService;
  let drivers: DriverService;
  let managers: FleetManagerService;
  let fleet: FleetService;
  let dispatch: DispatchService;
  let plans: FleetPlanService;
  let care: VehicleCareService;
  let breakdowns: VehicleBreakdownService;
  let departures: DepartureService;
  let notes: ConsignmentNoteService;
  let runNotes: DepartureNoteService;
  let corridors: CorridorService;
  let bus: EventBus;
  let media: MediaService;
  let seq = 0;

  /** Round 31 — an evidence photo we hold, uploaded by the party the act checks. */
  let photoBy: (ownerDid: string) => string;
  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
        providers: [
          AgentService, WalletGateService, CorridorService, ParcelService, MonitorService, RatingService,
          GraduationService, VendorService, VendorCallbackService, ShelfService, RoutingService, MdpService, BagClosureService,
          BagPlanService, ForthcomingService, DockService, ToteService, ConsignmentService, VehicleService,
          DriverService, FleetService, DispatchService, RouteConstraintService, MarketPulseStore, MarketPulseService, FleetManagerService,
          DepartureService, MediaService, CargoService, DigitalTwinService, TrackingService, TrackingContextService, NormalizationService,
          ConnectorRegistry, RestCarrierConnector, MobileSdkConnector,
          WalletService, DidService, IdentityVault, OperationalStore, FieldEncryption, LedgerService, EventBus,
          EntityService, PresenceService, BooksService, FxService,
          PayoutService, SandboxPayoutRail, { provide: PAYOUT_RAIL, useExisting: SandboxPayoutRail },
          { provide: LEDGER_ADAPTER, useClass: InMemoryLedgerAdapter },
          GazetteerGeocoder, { provide: GEOCODER, useExisting: GazetteerGeocoder },
          HeuristicRouter, { provide: ROUTER, useExisting: HeuristicRouter },
        ],
      }).compile();
      photoBy = evidencePhotos(moduleRef);
    moduleRef.get(EntityService).seed();
    moduleRef.get(FxService).seed();
    vehicles = moduleRef.get(VehicleService);
    drivers = moduleRef.get(DriverService);
    managers = moduleRef.get(FleetManagerService);
    fleet = moduleRef.get(FleetService);
    dispatch = moduleRef.get(DispatchService);
    plans = new FleetPlanService(dispatch, vehicles, drivers, managers, moduleRef.get<Router>(ROUTER_TOKEN), fleet, moduleRef.get(EventBus));
    bus = moduleRef.get(EventBus);
    media = moduleRef.get(MediaService);
    departures = moduleRef.get(DepartureService);
    corridors = moduleRef.get(CorridorService);
    breakdowns = new VehicleBreakdownService(vehicles, managers, fleet, drivers, dispatch, departures, media, bus);
    notes = new ConsignmentNoteService(dispatch, drivers, managers, moduleRef.get(AgentService), moduleRef.get(VendorService), bus, { papersOnNote: () => [], customsLineOnNote: () => undefined } as never);
    runNotes = new DepartureNoteService(departures, notes, moduleRef.get(CargoService), moduleRef.get(AgentService), moduleRef.get(VendorService));
    care = new VehicleCareService(vehicles, managers, fleet, drivers, media, bus, breakdowns);
  });

  // Kenyan fleets: their days are Nairobi's.
  const dayPlus = (n: number, from = Date.now()) => clockAt(from + n * DAY, 'Africa/Nairobi').day;

  function aFleet(name = 'Kilima Logistics') {
    seq += 1;
    const m = managers.register({
      companyName: name, contactPhone: `+25480040${seq}0`, ownerFullName: 'O O', ownerNationalId: `MGR-VC-${seq}`, location: { lat: -1.2, lng: 36.8 },
      requirements: { businessRegistrationNo: `BRN-VC-${seq}`, transportOperatorLicence: `TOL-VC-${seq}`, taxId: `TAX-VC-${seq}` },
    });
    managers.submitKyc(m.did, { businessRegCertRef: 'reg.pdf', operatorLicenceRef: 'lic.pdf', ownerIdRef: 'id.pdf', proofOfAddressRef: 'addr.pdf' });
    managers.decideKyc(m.did, true);
    managers.recordBond(m.did);
    return managers.get(m.did);
  }
  function aDriver(managerDid: string) {
    seq += 1;
    const d = drivers.register({
      displayName: `Driver ${seq}`, fullName: `D ${seq}`, nationalId: `ID-VC-${seq}`, mobile: `+2547840${seq}00`,
      licenceClasses: ['truck'], licenceNumber: `L-VC-${seq}`, licenceExpiresAt: new Date(Date.now() + 365 * DAY).toISOString(), criminalRecordClear: true, managerDid,
    });
    drivers.submitKyc(d.did, { idCopyRef: 'i', licenceCopyRef: 'l' });
    drivers.decideKyc(d.did, true);
    return drivers.get(d.did);
  }
  function aTruck(managerDid: string, plate = `KVC ${100 + seq}T`) {
    seq += 1;
    return vehicles.register({ plate, vehicleClass: 'truck', truckSubtype: 'flatbed', capacityKg: 8000, ownerName: 'X', equipment: ['TLT', 'FLT'], baseFee: 10, pricePerKm: 0.5, minMultiplier: 0.8, maxMultiplier: 1.5, managerDid } as never);
  }
  const contractOf = (f: { did: string; companyName: string }): ContractRef => ({ contractId: 'ctr_vc', fleetDid: f.did, fleetName: f.companyName, shipperName: 'Jenga Bricks' });
  /** An order under the fleet's contract — typed in by its own office, unless the shipper placed it. */
  function anOrder(f: { did: string; companyName: string }, day: string, postedByDid = f.did) {
    seq += 1;
    return dispatch.registerFreight({
      description: `Bricks ${seq}`, pickupLocation: { lat: -1.3, lng: 36.85 }, pickupLabel: 'Jenga yard', destLabel: `Site ${seq}`, destLocation: { lat: -1.25, lng: 36.9 },
      weightKg: 2000, packaging: 'palletised', postedByDid, postedByName: 'Amina', contract: contractOf(f), deliverOn: day, orderRef: `WS-${seq}`,
    });
  }

  describe('off the road, and back', () => {
    it('takes a vehicle off the road from today, says why at every door, and puts it back', () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KVC 100T');
      const amos = aDriver(f.did);
      const view = care.takeOffRoad(truck.vehicleId, { reason: 'repair', note: 'brakes', untilDay: dayPlus(2) }, 'Amina');
      const line = `In the workshop until ${new Date(`${dayPlus(2)}T12:00:00Z`).getUTCDate()} `;
      expect(view).toMatchObject({ usable: false, inUse: false, today: dayPlus(0) }); // the fleet's day, Nairobi's
      expect(view.offRoad[0]).toMatch(new RegExp(`^${line}.*: brakes$`));
      expect(vehicles.isUsable(truck.vehicleId)).toBe(false);
      // The door a driver uses says the same words.
      expect(() => fleet.couple(amos.did, truck.vehicleId)).toThrow(/KVC 100T is off the road: In the workshop until .*: brakes/);
      // Back on the road, now.
      expect(care.backOnTheRoad(truck.vehicleId, 'Amina')).toMatchObject({ usable: true, offRoad: [], spells: [] });
      expect(() => fleet.couple(amos.did, truck.vehicleId)).not.toThrow();
    });

    it('comes back by itself the day after its last day, and keeps a spell to come off the days before it', () => {
      const f = aFleet();
      const truck = aTruck(f.did);
      care.takeOffRoad(truck.vehicleId, { reason: 'service', fromDay: dayPlus(1), untilDay: dayPlus(2) }, 'Amina');
      expect(vehicles.isUsable(truck.vehicleId)).toBe(true); // today: still on the road
      expect(vehicles.isUsable(truck.vehicleId, Date.now() + DAY)).toBe(false);
      expect(vehicles.isUsable(truck.vehicleId, Date.now() + 3 * DAY)).toBe(true); // the day after the last
      // Asked for a day, not for now: what a plan asks.
      expect(vehicles.offRoadReasons(truck.vehicleId, Date.now(), dayPlus(2))[0]).toMatch(/^In for a service until /);
      expect(vehicles.offRoadReasons(truck.vehicleId, Date.now(), dayPlus(3))).toEqual([]);
    });

    it('is left out of the plan for its days only, and says why on the plan', () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KVC 200T');
      aDriver(f.did);
      anOrder(f, dayPlus(1));
      anOrder(f, dayPlus(2));
      care.takeOffRoad(truck.vehicleId, { reason: 'repair', fromDay: dayPlus(1), untilDay: dayPlus(1) }, 'Amina');
      const tomorrow = plans.propose(f.did, { day: dayPlus(1) });
      expect(tomorrow.routes).toEqual([]);
      expect(tomorrow.vehicles[0].offRoad).toEqual([expect.stringMatching(/^In the workshop until /)]);
      expect(plans.propose(f.did, { day: dayPlus(2) }).routes.map((r) => r.plate)).toEqual(['KVC 200T']);
    });

    it('refuses wrong days, a second reason for the same days, and a retired vehicle — before anything is kept', () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KVC 300T');
      expect(() => care.takeOffRoad(truck.vehicleId, { reason: 'repair', fromDay: dayPlus(-1) }, 'Amina')).toThrow(/starts today or later/);
      expect(() => care.takeOffRoad(truck.vehicleId, { reason: 'repair', fromDay: dayPlus(3), untilDay: dayPlus(2) }, 'Amina')).toThrow(/on or after the first/);
      expect(() => care.takeOffRoad(truck.vehicleId, { reason: 'repair', fromDay: dayPlus(400) }, 'Amina')).toThrow(/next 365 days at most/);
      care.takeOffRoad(truck.vehicleId, { reason: 'repair', fromDay: dayPlus(2), untilDay: dayPlus(4) }, 'Amina');
      expect(() => care.takeOffRoad(truck.vehicleId, { reason: 'service', fromDay: dayPlus(4) }, 'Amina')).toThrow(/KVC 300T is already off the road from .* to .* \(in the workshop\): end that first/);
      // Days that do not touch it are fine.
      expect(() => care.takeOffRoad(truck.vehicleId, { reason: 'service', fromDay: dayPlus(5), untilDay: dayPlus(5) }, 'Amina')).not.toThrow();
      expect(care.view(truck.vehicleId).spells.map((s) => s.reason)).toEqual(['repair', 'service']);
      vehicles.retire(truck.vehicleId);
      expect(() => care.takeOffRoad(truck.vehicleId, { reason: 'repair', fromDay: dayPlus(9) }, 'Amina')).toThrow(/retired/);
    });

    it('calls off a spell that has not begun, ends one once, and finds none of another vehicle’s', () => {
      const f = aFleet();
      const [a, b] = [aTruck(f.did), aTruck(f.did)];
      const { spells } = care.takeOffRoad(a.vehicleId, { reason: 'service', fromDay: dayPlus(3) }, 'Amina');
      expect(() => care.endSpell(b.vehicleId, spells[0].spellId, 'Amina')).toThrow(/No such spell/);
      expect(care.endSpell(a.vehicleId, spells[0].spellId, 'Amina').spells).toEqual([]);
      expect(() => care.endSpell(a.vehicleId, spells[0].spellId, 'Amina')).toThrow(/already ended/);
      expect(vehicles.isUsable(a.vehicleId, Date.now() + 4 * DAY)).toBe(true);
    });

    it('back on the road ends today’s spell and keeps the ones to come; and returns a vehicle grounded the old way', () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KVC 400T');
      care.takeOffRoad(truck.vehicleId, { reason: 'accident', untilDay: dayPlus(1) }, 'Amina');
      care.takeOffRoad(truck.vehicleId, { reason: 'service', fromDay: dayPlus(5), untilDay: dayPlus(5) }, 'Amina');
      const back = care.backOnTheRoad(truck.vehicleId, 'Amina');
      expect(back.usable).toBe(true);
      expect(back.spells.map((s) => s.reason)).toEqual(['service']);
      expect(() => care.backOnTheRoad(truck.vehicleId, 'Amina')).toThrow(/not off the road for a reason this can end/);
      const old = aTruck(f.did, 'KVC 401T');
      // Grounded the old way: a status kept from before 2026-12-09, when `ground` gave way to staff's out-of-service order.
      Object.assign(vehicles.get(old.vehicleId), { status: 'GROUNDED' });
      expect(care.view(old.vehicleId)).toMatchObject({ grounded: true, usable: false, offRoad: ['Grounded'] });
      // 2026-12-09 — said in the language the screen asks in (weakness C).
      expect(care.view(old.vehicleId, Date.now(), sayWhyFor({ headers: { 'x-sbg-lang': 'sw' } })).offRoad).toEqual(['Imezuiwa barabarani']);
      expect(care.backOnTheRoad(old.vehicleId, 'Amina')).toMatchObject({ usable: true });
      expect(vehicles.get(old.vehicleId).status).toBe('ACTIVE');
    });

    it('a vehicle SeeBuyGet staff took out of service: the fleet reads why and since when, and cannot put it back on the road itself (w2-fleet 1)', () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KVC 402T');
      vehicles.takeOutOfService(truck.vehicleId, 'Brakes failed the roadside check', 'Brian Otieno');
      const view = care.view(truck.vehicleId);
      expect(view).toMatchObject({ usable: false, outOfService: { reason: 'Brakes failed the roadside check', at: expect.any(String) } });
      expect(view.offRoad[0]).toBe('Out of service — SeeBuyGet staff: “Brakes failed the roadside check”');
      expect(JSON.stringify(view)).not.toContain('Brian');
      expect(() => care.backOnTheRoad(truck.vehicleId, 'Amina')).toThrow(/SeeBuyGet staff took KVC 402T out of service/);
      // Its own upkeep spell ends as ever, and the order stays: still not usable until staff lift it.
      care.takeOffRoad(truck.vehicleId, { reason: 'repair' }, 'Amina');
      expect(care.backOnTheRoad(truck.vehicleId, 'Amina')).toMatchObject({ usable: false });
      vehicles.putBackInService(truck.vehicleId, 'Brakes replaced, checked again', 'Brian Otieno');
      expect(care.view(truck.vehicleId)).toMatchObject({ usable: true });
      expect(care.view(truck.vehicleId)).not.toHaveProperty('outOfService');
    });

    /*
     * 2026-12-09 — ONE VEHICLE OUT OF SERVICE BY STAFF'S ORDER (w2-fleet 1; common practice: an out-of-service order — why, when,
     * who in staff's history only, a way back that says why). It starts no shift and is put on no new run; the driver on a shift in
     * it takes on nothing new, and delivers what is aboard; the fleet and the driver are told why, never who.
     */
    it('staff take a vehicle out of service: refused before anything is written, only new work refused, told without a name, and back', () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KVC 600T');
      const amos = aDriver(f.did);
      fleet.couple(amos.did, truck.vehicleId);
      const orders = [GlosEvent.Pudo.VehicleOutOfService, GlosEvent.Pudo.VehicleBackInService] as string[];
      const heardOf = () => bus.getLog().filter((e) => orders.includes(e.type)).map((e) => ({ type: e.type, payload: e.payload as Record<string, unknown> }));
      let heard = heardOf();
      // Refused before anything is written: no why; nothing to lift; a retired vehicle.
      expect(() => vehicles.takeOutOfService(truck.vehicleId, '   ', 'Brian Otieno')).toThrow(/Say why this vehicle is out of service/);
      expect(() => vehicles.putBackInService(truck.vehicleId, 'fixed', 'Brian Otieno')).toThrow(/KVC 600T is not out of service/);
      expect(vehicles.isOutOfService(truck.vehicleId)).toBe(false);
      expect(vehicles.staffHistory(truck.vehicleId)).toEqual([]);
      expect(heard).toEqual([]);
      expect(heardOf()).toEqual([]);

      const t0 = Date.now();
      vehicles.takeOutOfService(truck.vehicleId, 'Brakes failed the roadside check', 'Brian Otieno', t0);
      expect(() => vehicles.takeOutOfService(truck.vehicleId, 'again', 'Brian Otieno')).toThrow(/out of service already/);
      // The shift running in it goes on; the driver takes on nothing new in it — what they already took is still theirs to deliver.
      expect(fleet.activeForVehicle(truck.vehicleId)).toBeDefined();
      expect(fleet.takesNew(amos.did, t0 + 1)).toBe(false);
      expect(fleet.takesNew(amos.did, t0 + 1, true)).toBe(true);
      expect(() => fleet.assertTakesNew(amos.did, 'driver', t0 + 1)).toThrow(/the vehicle of this shift, KVC 600T, is out of service by SeeBuyGet staff’s order/);
      // No new shift in it, and no plan for it.
      fleet.uncouple(amos.did);
      expect(vehicles.isUsable(truck.vehicleId)).toBe(false);
      expect(() => fleet.couple(amos.did, truck.vehicleId)).toThrow(/KVC 600T is off the road: Out of service — SeeBuyGet staff: “Brakes failed the roadside check”/);
      // The driver's list of vehicles and the fleet's read say why and since when; neither says who.
      const listed = fleet.recentVehicles(amos.did).find((v) => v.vehicleId === truck.vehicleId)!;
      expect(listed).toMatchObject({ outOfService: { reason: 'Brakes failed the roadside check', at: new Date(t0).toISOString() } });
      const fleetRead = vehicles.viewFor(truck.vehicleId, f.did, false);
      expect(fleetRead).toMatchObject({ outOfService: { reason: 'Brakes failed the roadside check' } });
      expect(JSON.stringify([listed, fleetRead])).not.toContain('Brian');
      // Anybody else reads no order at all.
      expect(vehicles.viewFor(truck.vehicleId, 'did:glos:someone-else', false)).not.toHaveProperty('outOfService');
      // Staff read who, in its staff history; the event that tells the fleet and the driver carries no name.
      expect(vehicles.outOfServiceShown(truck.vehicleId)).toMatchObject({ reason: 'Brakes failed the roadside check', by: 'Brian Otieno' });
      heard = heardOf();
      expect(heard).toHaveLength(1);
      expect(heard[0].payload).toMatchObject({ vehicleId: truck.vehicleId, plate: 'KVC 600T', fleetDid: f.did, reason: 'Brakes failed the roadside check' });
      expect(JSON.stringify(heard)).not.toContain('Brian');

      // The way back: staff who read an older order are refused; with why, it is lifted, and the vehicle works again.
      expect(() => vehicles.putBackInService(truck.vehicleId, 'fixed', 'Brian Otieno', Date.now(), '2020-01-01T00:00:00.000Z')).toThrow(/taken out of service again since you read it/);
      expect(() => vehicles.putBackInService(truck.vehicleId, ' ', 'Brian Otieno')).toThrow(/Say why this vehicle may be used again/);
      vehicles.putBackInService(truck.vehicleId, 'Brakes replaced, checked again', 'Grace Wanjiku', Date.now(), new Date(t0).toISOString());
      expect(vehicles.isUsable(truck.vehicleId)).toBe(true);
      expect(() => fleet.couple(amos.did, truck.vehicleId)).not.toThrow();
      expect(fleet.takesNew(amos.did)).toBe(true);
      expect(vehicles.staffHistory(truck.vehicleId).map((s) => [s.act, s.by])).toEqual([['backInService', 'Grace Wanjiku'], ['outOfService', 'Brian Otieno']]);
      expect(heardOf().map((h) => h.type)).toEqual([GlosEvent.Pudo.VehicleOutOfService, GlosEvent.Pudo.VehicleBackInService]);
      // A retired vehicle has nothing to take out of service.
      const old = aTruck(f.did, 'KVC 601T');
      Object.assign(vehicles.get(old.vehicleId), { status: 'RETIRED' });
      expect(() => vehicles.takeOutOfService(old.vehicleId, 'x', 'Brian Otieno')).toThrow(/KVC 601T is retired/);
    });

    it('leaves a shift that is running alone, says the vehicle is in use, and stops the next one', () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KVC 500T');
      const amos = aDriver(f.did);
      fleet.couple(amos.did, truck.vehicleId);
      const view = care.takeOffRoad(truck.vehicleId, { reason: 'repair' }, 'Amina');
      expect(view).toMatchObject({ inUse: true, usable: false });
      expect(fleet.activeForVehicle(truck.vehicleId)).toBeDefined();
      fleet.uncouple(amos.did);
      expect(() => fleet.couple(amos.did, truck.vehicleId)).toThrow(/off the road: In the workshop$/);
      // The driver's own list of vehicles says why, before they get to the yard.
      expect(fleet.recentVehicles(amos.did).find((v) => v.vehicleId === truck.vehicleId)!.offRoad).toEqual(['In the workshop']);
      // 2026-12-09 — the driver reading in Swahili is told it in Swahili (weakness C).
      expect(fleet.recentVehicles(amos.did, sayWhyFor({ headers: { 'x-sbg-lang': 'sw' } })).find((v) => v.vehicleId === truck.vehicleId)!.offRoad).toEqual(['Karakana']);
    });
  });
  describe('the odometer', () => {
    const HOUR = 3_600_000;

    it('keeps each reading, newest first, and refuses one lower than the last — in words a driver can act on', () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KVC 600T');
      const t0 = Date.now() - 2 * DAY;
      care.recordReading(truck.vehicleId, 120_000, { by: 'Amos', source: 'shift_start' }, t0);
      care.recordReading(truck.vehicleId, 120_340, { by: 'Amos', source: 'shift_end' }, t0 + 9 * HOUR);
      const view = care.view(truck.vehicleId);
      expect(view.odometer).toMatchObject({ km: 120_340, source: 'shift_end', by: 'Amos' });
      expect(view.readings.map((r) => r.km)).toEqual([120_340, 120_000]);
      expect(() => care.checkReading(truck.vehicleId, 119_999)).toThrow("KVC 600T's last reading was 120,340 km: a reading cannot go back. If the meter was changed, the office records the new one.");
      expect(() => care.checkReading(truck.vehicleId, 12.5)).toThrow(/whole kilometres/);
      expect(() => care.checkReading(truck.vehicleId, 120_340)).not.toThrow();
    });

    it('takes a new meter from the office, lower than the last, and counts on from it', () => {
      const f = aFleet();
      const truck = aTruck(f.did);
      care.recordReading(truck.vehicleId, 300_000, { by: 'Amos', source: 'shift_end' });
      const fresh = care.recordReading(truck.vehicleId, 12, { by: 'Amina', source: 'office', newMeter: true }, Date.now() + 1000);
      expect(fresh).toMatchObject({ km: 12, newMeter: true });
      expect(fresh).not.toHaveProperty('doubtful');
      expect(care.view(truck.vehicleId).odometer!.km).toBe(12);
      expect(() => care.checkReading(truck.vehicleId, 11)).toThrow(/last reading was 12 km/);
    });

    it('keeps a jump bigger than a vehicle can drive, and says it is doubtful', () => {
      const f = aFleet();
      const truck = aTruck(f.did);
      const t0 = Date.now() - 3 * DAY;
      care.recordReading(truck.vehicleId, 50_000, { by: 'Amos', source: 'shift_start' }, t0);
      // Three days: up to 4,500 km is likely.
      expect(care.recordReading(truck.vehicleId, 54_000, { by: 'Amos', source: 'shift_start' }, t0 + 3 * DAY)).not.toHaveProperty('doubtful');
      // An hour later, 5,000 km more: a slip of the finger, kept and said.
      const slip = care.recordReading(truck.vehicleId, 59_000, { by: 'Amos', source: 'shift_end' }, t0 + 3 * DAY + HOUR);
      expect(slip.doubtful).toBe('5,000 km since the last reading — more than 1,500 km in a day');
    });

    it('never stands in the way of a shift ending: a reading that cannot be kept is not kept, and says why', () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KVC 700T');
      care.recordReading(truck.vehicleId, 80_000, { by: 'Amos', source: 'shift_start' });
      expect(care.recordEndReading(truck.vehicleId, 79_000, { by: 'Amos' }, Date.now() + HOUR)).toEqual({ kept: false, why: expect.stringMatching(/^KVC 700T's last reading was 80,000 km/) });
      expect(care.recordEndReading(truck.vehicleId, 80_250, { by: 'Amos' }, Date.now() + HOUR)).toEqual({ kept: true });
      expect(care.view(truck.vehicleId).odometer!.km).toBe(80_250);
    });
  });
  describe('service due dates', () => {
    const HOUR = 3_600_000;
    // Later the SAME day on the fleet's clock: an hour on, but never past midnight in Nairobi, where it would be tomorrow's.
    const laterToday = (ms: number) => Math.min(Date.now() + ms, Date.parse(`${dayPlus(1)}T00:00:00+03:00`) - 1);
    const words = (day: string) => {
      const d = new Date(`${day}T12:00:00Z`);
      return `${d.getUTCDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]} ${d.getUTCFullYear()}`;
    };
    const shift = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
    const noonOf = (day: string) => Date.parse(`${day}T09:00:00Z`); // noon in Nairobi

    it('counts from when it was registered: six months or 15,000 km for a truck, whichever comes first — soon a fortnight before, overdue after', () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KVC 900T');
      const v = vehicles.get(truck.vehicleId);
      const first = care.view(truck.vehicleId).service;
      expect(first).toMatchObject({ plan: { everyKm: 15_000, everyMonths: 6, source: 'class' }, state: 'ok', from: 'registered' });
      expect(first).not.toHaveProperty('dueKm'); // no reading yet to count km from
      const due = first.dueDay!;
      expect(first.line).toBe(`Next service by ${words(due)}`);
      // The first reading starts the km count.
      care.recordReading(truck.vehicleId, 120_000, { by: 'Amos', source: 'shift_start' });
      expect(care.view(truck.vehicleId).service).toMatchObject({ dueKm: 135_000, currentKm: 120_000, state: 'ok', line: `Next service by ${words(due)} or at 135,000 km, whichever comes first` });
      // By the day: soon a fortnight before, overdue the day after.
      expect(care.serviceDue(v, Date.now(), shift(due, -15)).state).toBe('ok');
      expect(care.serviceDue(v, Date.now(), shift(due, -14)).state).toBe('soon');
      expect(care.serviceDue(v, Date.now(), due).state).toBe('soon');
      expect(care.serviceDue(v, Date.now(), shift(due, 1))).toMatchObject({ state: 'overdue', line: `Service overdue: it was due by ${words(due)}` });
      // By the km: a tenth of the 15,000 before, it is soon; at 135,000, overdue.
      care.recordReading(truck.vehicleId, 133_499, { by: 'Amos', source: 'shift_end' }, Date.now() + 9 * HOUR);
      expect(care.view(truck.vehicleId).service.state).toBe('ok');
      care.recordReading(truck.vehicleId, 133_500, { by: 'Amos', source: 'shift_start' }, Date.now() + DAY);
      expect(care.view(truck.vehicleId, Date.now() + DAY).service).toMatchObject({ state: 'soon', line: `Service due soon: by ${words(due)} or at 135,000 km, whichever comes first (it reads 133,500 km)` });
      care.recordReading(truck.vehicleId, 135_000, { by: 'Amos', source: 'shift_end' }, Date.now() + DAY + 9 * HOUR);
      const late = care.view(truck.vehicleId, Date.now() + DAY + 9 * HOUR).service;
      expect(late).toMatchObject({ state: 'overdue', line: 'Service overdue: it was due at 135,000 km, and reads 135,000 km' });
      // Most fleets only want to be told: it still goes out, and its row says so.
      expect(vehicles.isUsable(truck.vehicleId)).toBe(true);
      const row = vehicles.listFor({ managerDid: f.did }, f.did, false).find((x) => x.vehicleId === truck.vehicleId)!;
      expect(row.notes).toEqual(['Service overdue: it was due at 135,000 km, and reads 135,000 km']);
      // Another fleet does not see it.
      expect(vehicles.listFor({ managerDid: f.did }, aFleet('Pwani Haulage').did, false).find((x) => x.vehicleId === truck.vehicleId)).not.toHaveProperty('notes');
    });

    it('a service recorded starts the count again; a repair does not — and a km that cannot be is refused before anything is kept', () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KVC 910T');
      const today = dayPlus(0);
      care.recordReading(truck.vehicleId, 120_000, { by: 'Amos', source: 'shift_start' }, Date.now() - 5 * DAY);
      care.recordReading(truck.vehicleId, 121_000, { by: 'Amos', source: 'shift_start' }, Date.now() - 2 * DAY);
      // A service before the first reading at more km than it showed later, or after one at fewer: neither can be.
      expect(() => care.recordService(truck.vehicleId, { day: dayPlus(-3), what: 'service', km: 119_000 }, { by: 'Amina' })).toThrow(`KVC 910T read 120,000 km on ${words(dayPlus(-5))}: a service after that is not at fewer`);
      expect(() => care.recordService(truck.vehicleId, { day: dayPlus(-3), what: 'service', km: 121_500 }, { by: 'Amina' })).toThrow(`KVC 910T read 121,000 km on ${words(dayPlus(-2))}: a service before that is not at more`);
      expect(() => care.recordService(truck.vehicleId, { day: dayPlus(1), what: 'service' }, { by: 'Amina' })).toThrow('A service is recorded once it is done: the day is today or earlier');
      expect(care.view(truck.vehicleId).services).toEqual([]);
      // Serviced today at 121,400 km: the next is 15,000 km on, and today's reading is kept too.
      const view = care.recordService(truck.vehicleId, { day: today, what: 'service', km: 121_400, workshop: 'Mombasa Road Motors', note: 'Oil, filters, brake pads' }, { by: 'Amina' });
      expect(view.service).toMatchObject({ from: 'service', dueKm: 136_400, currentKm: 121_400, state: 'ok' });
      expect(view.odometer).toMatchObject({ km: 121_400, source: 'office', by: 'Amina' });
      expect(view.services[0]).toMatchObject({ day: today, what: 'service', km: 121_400, workshop: 'Mombasa Road Motors', note: 'Oil, filters, brake pads', by: 'Amina' });
      expect(view.services[0]).not.toHaveProperty('photoRef');
      // A repair afterwards — 50 km on, at another garage — is on the record, and the next service is due where it was.
      const after = care.recordService(truck.vehicleId, { day: today, what: 'repair', km: 121_450, note: 'Mirror replaced' }, { by: 'Amina' }, laterToday(HOUR));
      expect(after.services.map((s) => s.what)).toEqual(['repair', 'service']);
      expect(after.service).toMatchObject({ from: 'service', fromDay: today, dueKm: 136_400, currentKm: 121_450, dueDay: view.service.dueDay });
      // A service a while ago, recorded now, with no km: the count runs from the first reading on or after that day.
      const older = aTruck(f.did, 'KVC 920T');
      care.recordReading(older.vehicleId, 40_000, { by: 'Amos', source: 'shift_start' }, Date.now() - 20 * DAY);
      care.recordReading(older.vehicleId, 42_000, { by: 'Amos', source: 'shift_start' }, Date.now() - 10 * DAY);
      care.recordReading(older.vehicleId, 43_000, { by: 'Amos', source: 'shift_start' }, Date.now() - DAY);
      expect(care.recordService(older.vehicleId, { day: dayPlus(-12), what: 'service' }, { by: 'Amina' }).service).toMatchObject({ dueKm: 57_000, currentKm: 43_000 });
    });

    it('does not lose the count when the meter is changed', () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KVC 930T');
      care.recordReading(truck.vehicleId, 299_900, { by: 'Amos', source: 'shift_start' }, Date.now() - 5 * DAY);
      care.recordService(truck.vehicleId, { day: dayPlus(-4), what: 'service', km: 300_000 }, { by: 'Amina' });
      care.recordReading(truck.vehicleId, 305_000, { by: 'Amos', source: 'shift_end' }, Date.now() - 3 * DAY);
      care.recordReading(truck.vehicleId, 0, { by: 'Amina', source: 'office', newMeter: true }, Date.now() - 2 * DAY);
      care.recordReading(truck.vehicleId, 4_000, { by: 'Amos', source: 'shift_end' }, Date.now() - DAY);
      // 5,000 km on the old meter and 4,000 on the new: 6,000 to go, on the new meter's count.
      expect(care.view(truck.vehicleId).service).toMatchObject({ dueKm: 10_000, currentKm: 4_000, state: 'ok' });
    });

    it('takes the office’s own schedule, and goes back to the class’s usual', () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KVC 940T');
      expect(() => care.setServicePlan(truck.vehicleId, {}, 'Amina')).toThrow('Say how often: every so many km, every so many months, or both');
      const own = care.setServicePlan(truck.vehicleId, { everyKm: 5000 }, 'Amina').service;
      expect(own).toMatchObject({ plan: { everyKm: 5000, source: 'office' }, state: 'unknown', line: 'Serviced every 5,000 km — no odometer reading yet to count from' });
      expect(own.plan).not.toHaveProperty('everyMonths');
      expect(care.setServicePlan(truck.vehicleId, { useClassUsual: true }, 'Amina').service.plan).toEqual({ everyKm: 15_000, everyMonths: 6, source: 'class' });
      // A bike goes by the calendar alone; a month that is shorter ends on its last day.
      seq += 1;
      const bike = vehicles.register({ plate: `KVC ${seq}B`, vehicleClass: 'bike', capacityKg: 20, ownerName: 'X', baseFee: 1, pricePerKm: 0.1, minMultiplier: 0.8, maxMultiplier: 1.5, managerDid: f.did } as never);
      expect(care.recordService(bike.vehicleId, { day: '2026-08-31', what: 'service' }, { by: 'Amina' }).service).toMatchObject({ plan: { everyMonths: 3, source: 'class' }, dueDay: '2026-11-30' });
      expect(care.setServicePlan(bike.vehicleId, { everyMonths: 6 }, 'Amina').service.dueDay).toBe('2027-02-28');
    });

    it('where the fleet says so, an overdue service keeps it off the road — at every door, and on a day a plan asks about — until a service is recorded', () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KVC 950T');
      const amos = aDriver(f.did);
      const due = care.recordService(truck.vehicleId, { day: dayPlus(0), what: 'service', km: 60_000 }, { by: 'Amina' }).service.dueDay!;
      // One rule changed leaves the other as it was.
      care.setSettings(f.did, { requireDailyCheck: true });
      care.setSettings(f.did, { serviceOverdue: 'off_road' });
      expect(care.settingsOf(f.did)).toEqual({ requireDailyCheck: true, serviceOverdue: 'off_road', stickerStarts: true });
      // A plan for the day it falls due may use it; one for the day after may not.
      expect(vehicles.isUsable(truck.vehicleId, Date.now(), due)).toBe(true);
      expect(vehicles.isUsable(truck.vehicleId, Date.now(), shift(due, 1))).toBe(false);
      expect(vehicles.offRoadReasons(truck.vehicleId, Date.now(), shift(due, 1))).toEqual([`Service overdue: it was due by ${words(due)}`]);
      // Overdue by the km, today: off the road, said at the door a driver uses.
      care.recordReading(truck.vehicleId, 75_000, { by: 'Amina', source: 'office' }, laterToday(HOUR));
      expect(vehicles.isUsable(truck.vehicleId)).toBe(false);
      expect(() => fleet.couple(amos.did, truck.vehicleId)).toThrow('KVC 950T is off the road: Service overdue: it was due at 75,000 km, and reads 75,000 km');
      // The row says it once — off the road, not also a note.
      const row = vehicles.listFor({ managerDid: f.did }, f.did, false).find((x) => x.vehicleId === truck.vehicleId)!;
      expect(row.offRoad).toEqual(['Service overdue: it was due at 75,000 km, and reads 75,000 km']);
      expect(row.notes).toEqual([]);
      // Serviced: back on the road.
      care.recordService(truck.vehicleId, { day: dayPlus(0), what: 'service', km: 75_010 }, { by: 'Amina' }, laterToday(2 * HOUR));
      expect(vehicles.isUsable(truck.vehicleId)).toBe(true);
      expect(() => fleet.couple(amos.did, truck.vehicleId)).not.toThrow();
      // Back to warning only: a fleet's rule, changed by itself alone.
      expect(care.setSettings(f.did, { serviceOverdue: 'warn' })).toEqual({ requireDailyCheck: true, serviceOverdue: 'warn', stickerStarts: true });
    });

    it('tells the office once when a service comes due soon, once when it is overdue — and again only for the next one', () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KVC 960T');
      const told: Array<{ fleetDid: string; plate: string; state: string; line: string; offRoad: boolean }> = [];
      bus.subscribe<{ fleetDid: string; plate: string; state: string; line: string; offRoad: boolean }>(GlosEvent.Pudo.VehicleServiceDue, (e) => {
        told.push(e.payload);
      });
      const due = care.recordService(truck.vehicleId, { day: dayPlus(0), what: 'service' }, { by: 'Amina' }).service.dueDay!;
      const mine = () => care.sweepServiceDue(noonOf(shift(due, 0)) - 10 * DAY).filter((n) => n.plate === 'KVC 960T');
      expect(care.sweepServiceDue().filter((n) => n.plate === 'KVC 960T')).toEqual([]);
      const soon = mine();
      expect(soon).toMatchObject([{ fleetDid: f.did, vehicleId: truck.vehicleId, plate: 'KVC 960T', state: 'soon', line: `Service due soon: by ${words(due)}`, offRoad: false }]);
      // 2026-11-27 — the same line as phrases, for the office's own language: word for word the line on the screen.
      expect(sayEnglish(soon[0].lineSaid!)).toBe(soon[0].line);
      expect(mine()).toEqual([]); // told once
      const late = () => care.sweepServiceDue(noonOf(shift(due, 2))).filter((n) => n.plate === 'KVC 960T');
      const overdue = late();
      expect(overdue).toMatchObject([{ state: 'overdue', line: `Service overdue: it was due by ${words(due)}`, offRoad: false }]);
      expect(sayEnglish(overdue[0].lineSaid!)).toBe(overdue[0].line);
      expect(late()).toEqual([]);
      expect(told.filter((n) => n.plate === 'KVC 960T').map((n) => n.state)).toEqual(['soon', 'overdue']);
      // A service recorded: a new count, told afresh when it comes due.
      const next = care.recordService(truck.vehicleId, { day: dayPlus(0), what: 'service' }, { by: 'Amina' }, laterToday(HOUR)).service.dueDay!;
      expect(care.sweepServiceDue(noonOf(shift(next, -3))).filter((n) => n.plate === 'KVC 960T').map((n) => n.state)).toEqual(['soon']);
      // A courier's own vehicle tells no office.
      const own = vehicles.register({ plate: 'KVC 961M', vehicleClass: 'motorcycle', capacityKg: 50, ownerName: 'X', baseFee: 1, pricePerKm: 0.1, minMultiplier: 0.8, maxMultiplier: 1.5 } as never);
      expect(care.sweepServiceDue(noonOf(shift(dayPlus(0), 400))).some((n) => n.vehicleId === own.vehicleId)).toBe(false);
    });

    it('keeps the job card only when it is the uploader’s own, and makes it the vehicle’s', () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KVC 970T');
      const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      const theirs = media.upload({ ownerDid: f.did, kind: 'job_card', dataUrl: png });
      const someoneElses = media.upload({ ownerDid: 'did:glos:somebody', kind: 'job_card', dataUrl: png });
      expect(() => care.recordService(truck.vehicleId, { day: dayPlus(0), what: 'service', photoRef: someoneElses.mediaId }, { by: 'Amina', byDid: f.did })).toThrow(/not one you took/);
      expect(care.view(truck.vehicleId).services).toEqual([]);
      const view = care.recordService(truck.vehicleId, { day: dayPlus(0), what: 'service', photoRef: theirs.mediaId }, { by: 'Amina', byDid: f.did });
      expect(view.services[0]).toMatchObject({ hasPhoto: true });
      expect(care.servicePhoto(truck.vehicleId, view.services[0].recordId, 'full').contentType).toBe('image/png');
      expect(() => care.servicePhoto(truck.vehicleId, 'svc_nope', 'full')).toThrow(/No job card/);
      expect(() => media.removeByOwner(theirs.mediaId, f.did)).toThrow(/kept as evidence/);
    });
  });

  describe('a breakdown on the road', () => {
    const JENGA = 'did:glos:jenga-bricks';
    const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    type Told = { fleetDid?: string; plate: string; carrier: string; breakdown: { breakdownId: string }; tell: Array<Record<string, unknown>> };
    let broke: Told[];
    let ended: Told[];
    beforeEach(() => {
      broke = [];
      ended = [];
      bus.subscribe<Told>(GlosEvent.Pudo.VehicleBrokeDown, (e) => {
        broke.push(e.payload);
      });
      bus.subscribe<Told>(GlosEvent.Pudo.VehicleBreakdownResolved, (e) => {
        ended.push(e.payload);
      });
    });
    /** A truck of a fleet, out on a shift with one of its drivers. */
    function outOnTheRoad(plate: string) {
      const f = aFleet();
      const truck = aTruck(f.did, plate);
      const amos = aDriver(f.did);
      fleet.couple(amos.did, truck.vehicleId);
      return { f, truck, amos, who: { by: amos.displayName, byDid: amos.did } };
    }
    const onTruck = (f: { did: string }, freightId: string, driverDid: string, pickUp: boolean) => {
      dispatch.assign(freightId, driverDid, { managerDid: f.did, name: 'Amina' });
      if (pickUp) dispatch.pickupFreight(freightId, driverDid, { confirmed: requiredLoadKeys(dispatch.requireFreightPublic(freightId)), securementPhotoId: photoBy(driverDid) });
    };

    it('is dated when it happened when it was kept on a phone with no signal — and says when the office heard', () => {
      const { truck, who } = outOnTheRoad('KVC 981T');
      const now = Date.now();
      const b = breakdowns.report(truck.vehicleId, who, { cause: 'tyre', note: 'Two tyres gone', lat: -1.31, lng: 36.84, observedAt: new Date(now - 2 * 3_600_000).toISOString() }, now);
      expect(b.reportedAt).toBe(new Date(now - 2 * 3_600_000).toISOString());
      expect(b.locatedAt).toBe(b.reportedAt);
      expect(b.receivedAt).toBe(new Date(now).toISOString());
      expect(broke.at(-1)?.breakdown).toMatchObject({ reportedAt: b.reportedAt });
    });

    it('is reported by the driver with where the phone is: off the road at once, and the office and the shippers told — never by the plate', () => {
      const { f, truck, amos, who } = outOnTheRoad('KVC 980T');
      const aboard = anOrder(f, dayPlus(0), JENGA);
      onTruck(f, aboard.freightId, amos.did, true);
      const toCollect = anOrder(f, dayPlus(0), JENGA);
      onTruck(f, toCollect.freightId, amos.did, false);
      const own = anOrder(f, dayPlus(0)); // typed in by the fleet's own office: nobody to tell
      onTruck(f, own.freightId, amos.did, false);
      const b = breakdowns.report(truck.vehicleId, who, { cause: 'engine', note: 'Steam from the bonnet', lat: -1.31, lng: 36.84 });
      expect(b).toMatchObject({ plate: 'KVC 980T', cause: 'engine', driverDid: amos.did, driverName: amos.displayName, location: { lat: -1.31, lng: 36.84 }, locationFrom: 'phone', status: 'open', held: [] });
      expect(b.aboard).toHaveLength(3);
      expect(b.aboard).toEqual(
        expect.arrayContaining([
          { kind: 'freight', id: aboard.freightId, label: aboard.code, state: 'aboard', shipperTold: true },
          { kind: 'freight', id: toCollect.freightId, label: toCollect.code, state: 'to_collect', shipperTold: true },
          { kind: 'freight', id: own.freightId, label: own.code, state: 'to_collect', shipperTold: false },
        ]),
      );
      // Off the road at once, said at every door.
      expect(vehicles.isUsable(truck.vehicleId)).toBe(false);
      expect(vehicles.offRoadReasons(truck.vehicleId)).toEqual([expect.stringMatching(new RegExp(`^Broken down \\(engine\\), reported by ${amos.displayName} on \\d+ \\w{3} \\d{4} at \\d\\d:\\d\\d: Steam from the bonnet$`))]);
      // The office, and the shippers to tell: by what they sent, never the plate.
      expect(broke).toHaveLength(1);
      expect(broke[0]).toMatchObject({ fleetDid: f.did, plate: 'KVC 980T', carrier: 'Kilima Logistics' });
      expect(broke[0].tell).toHaveLength(2);
      expect(broke[0].tell).toEqual(
        expect.arrayContaining([
          { shipperDid: JENGA, kind: 'freight', label: aboard.code, state: 'aboard', freightId: aboard.freightId },
          { shipperDid: JENGA, kind: 'freight', label: toCollect.code, state: 'to_collect', freightId: toCollect.freightId },
        ]),
      );
      expect(JSON.stringify(broke[0].tell)).not.toContain('KVC 980T');
      // The driver's shift goes on: they are standing beside it.
      expect(fleet.activeForDriver(amos.did)?.vehicleId).toBe(truck.vehicleId);
    });

    it('is refused before anything is kept when it says nothing, half a position, a photo not theirs, or twice — and takes the last known position', () => {
      const { truck, amos, who } = outOnTheRoad('KVC 981T');
      expect(() => breakdowns.report(truck.vehicleId, who, { cause: 'tyre', note: '  ' })).toThrow('Say what happened');
      expect(() => breakdowns.report(truck.vehicleId, who, { cause: 'tyre', note: 'Blow-out', lat: -1.3 })).toThrow('A position is a latitude and a longitude together');
      const someoneElses = media.upload({ ownerDid: 'did:glos:somebody', kind: 'defect', dataUrl: PNG });
      expect(() => breakdowns.report(truck.vehicleId, who, { cause: 'tyre', note: 'Blow-out', photoRef: someoneElses.mediaId })).toThrow(/not one you took/);
      expect(vehicles.isUsable(truck.vehicleId)).toBe(true);
      expect(broke).toEqual([]);
      // No position from the phone: the shift's last known one.
      fleet.reportLocation(amos.did, { lat: -1.28, lng: 36.81 });
      const theirs = media.upload({ ownerDid: amos.did, kind: 'defect', dataUrl: PNG });
      const b = breakdowns.report(truck.vehicleId, who, { cause: 'tyre', note: 'Blow-out, rear left', photoRef: theirs.mediaId });
      expect(b).toMatchObject({ location: { lat: -1.28, lng: 36.81 }, locationFrom: 'last_known', hasPhoto: true, aboard: [], held: [] });
      expect(b).not.toHaveProperty('photoRef');
      expect(breakdowns.photo(truck.vehicleId, b.breakdownId, 'full').contentType).toBe('image/png');
      expect(() => media.removeByOwner(theirs.mediaId, amos.did)).toThrow(/kept as evidence/);
      expect(() => breakdowns.report(truck.vehicleId, who, { cause: 'engine', note: 'Again' })).toThrow(/^KVC 981T is already reported broken down \(.+\): the office has it$/);
    });

    it('holds today’s planned trips for it, and the plan sends it nothing more while it is off the road', () => {
      const { f, truck, who } = outOnTheRoad('KVC 982T');
      const one = anOrder(f, dayPlus(0));
      const two = anOrder(f, dayPlus(0));
      plans.accept(f.did, { day: dayPlus(0) }, 'Amina');
      expect(dispatch.plannedOrdersOn(f.did, dayPlus(0), truck.vehicleId).map((x) => x.code).sort()).toEqual([one.code, two.code].sort());
      const b = breakdowns.report(truck.vehicleId, who, { cause: 'fuel', note: 'Ran dry outside Athi River' });
      expect([...b.held].sort()).toEqual([one.code, two.code].sort());
      expect(dispatch.requireFreightPublic(one.freightId).planned?.held?.why).toBe('KVC 982T broke down on the road: plan the day again to put it on another truck');
      // Its driver is on the shift with nothing aboard — the plan would have sent the next trip. Not to a truck off the road.
      const sent = plans.send(f.did, dayPlus(0)).trucks.find((t) => t.vehicleId === truck.vehicleId)!;
      expect(sent).toMatchObject({ state: 'off_road', sent: [] });
      expect(sent.held).toHaveLength(2);
      expect(sent.held[0].why).toMatch(/^KVC 982T is off the road: Broken down \(fuel\)/);
      expect(dispatch.requireFreightPublic(one.freightId).status).toBe('ordered');
    });

    it('ends back on the road as the office says, with what was done: the driver and the shippers of what is still aboard are told', () => {
      const { f, truck, amos, who } = outOnTheRoad('KVC 983T');
      const load = anOrder(f, dayPlus(0), JENGA);
      onTruck(f, load.freightId, amos.did, true);
      const b = breakdowns.report(truck.vehicleId, who, { cause: 'engine', note: 'Overheating' });
      expect(() => care.resolveBreakdown(truck.vehicleId, b.breakdownId, { outcome: 'back_on_road', note: ' ' }, 'Amina')).toThrow('Say what was done');
      expect(() => care.resolveBreakdown(truck.vehicleId, 'brk_nope', { outcome: 'back_on_road', note: 'x' }, 'Amina')).toThrow('No such breakdown on this vehicle');
      const view = care.resolveBreakdown(truck.vehicleId, b.breakdownId, { outcome: 'back_on_road', note: 'Fan belt replaced at the roadside' }, 'Amina');
      expect(view).toMatchObject({ usable: true, offRoad: [] });
      expect(view.breakdowns[0]).toMatchObject({ breakdownId: b.breakdownId, status: 'resolved', outcome: 'back_on_road', resolvedBy: 'Amina', resolutionNote: 'Fan belt replaced at the roadside' });
      expect(ended).toHaveLength(1);
      expect(ended[0].tell).toEqual([{ shipperDid: JENGA, kind: 'freight', label: load.code, state: 'aboard', freightId: load.freightId }]);
      expect(() => care.resolveBreakdown(truck.vehicleId, b.breakdownId, { outcome: 'back_on_road', note: 'Again' }, 'Amina')).toThrow('That breakdown has already been resolved');
      // A load delivered since is nobody's news any more.
      const again = breakdowns.report(truck.vehicleId, who, { cause: 'engine', note: 'Overheating again' });
      dispatch.deliverFreight(load.freightId, amos.did, { confirmed: requiredUnloadKeys(), receiverName: 'Site foreman', podPhotoId: photoBy(amos.did) });
      care.resolveBreakdown(truck.vehicleId, again.breakdownId, { outcome: 'back_on_road', note: 'Radiator topped up' }, 'Amina');
      expect(ended[1].tell).toEqual([]);
    });

    it('ends in the workshop: off the road as a repair until the day said — refused whole when those days are taken', () => {
      const { truck, who } = outOnTheRoad('KVC 984T');
      const b = breakdowns.report(truck.vehicleId, who, { cause: 'electrical', note: 'Dead, will not crank' });
      care.takeOffRoad(truck.vehicleId, { reason: 'service', fromDay: dayPlus(2), untilDay: dayPlus(2) }, 'Amina');
      expect(() => care.resolveBreakdown(truck.vehicleId, b.breakdownId, { outcome: 'workshop', note: 'Towed to Mombasa Road Motors' }, 'Amina')).toThrow(/already off the road from/);
      expect(breakdowns.of(truck.vehicleId)[0].status).toBe('open'); // nothing written
      const view = care.resolveBreakdown(truck.vehicleId, b.breakdownId, { outcome: 'workshop', note: 'Towed to Mombasa Road Motors', untilDay: dayPlus(1) }, 'Amina');
      expect(view.usable).toBe(false);
      expect(view.offRoad).toEqual([expect.stringMatching(/^In the workshop until .+: Towed to Mombasa Road Motors$/)]);
      expect(view.breakdowns[0]).toMatchObject({ status: 'resolved', outcome: 'workshop' });
      expect(ended[0]).toMatchObject({ plate: 'KVC 984T', tell: [] });
    });

    describe('its loads, taken over by another of the fleet’s vehicles', () => {
      type Moved = { fleetDid: string; fromPlate: string; handover: { proof: string; toPlate: string; loads: string[] }; tell: Array<Record<string, unknown>> };
      let moved: Moved[];
      beforeEach(() => {
        moved = [];
        bus.subscribe<Moved>(GlosEvent.Pudo.VehicleLoadsHandedOver, (e) => {
          moved.push(e.payload);
        });
      });
      /** A broken-down truck with a load aboard and one still to collect, and a second truck of the fleet out with another driver. */
      function brokenWithLoads(plate: string, rescuePlate: string, rescueKg = 8000) {
        const { f, truck, amos, who } = outOnTheRoad(plate);
        const aboard = anOrder(f, dayPlus(0), JENGA);
        onTruck(f, aboard.freightId, amos.did, true);
        const toCollect = anOrder(f, dayPlus(0), JENGA);
        onTruck(f, toCollect.freightId, amos.did, false);
        const b = breakdowns.report(truck.vehicleId, who, { cause: 'engine', note: 'Head gasket', lat: -1.33, lng: 36.87 });
        seq += 1;
        const rescue = vehicles.register({ plate: rescuePlate, vehicleClass: 'truck', truckSubtype: 'flatbed', capacityKg: rescueKg, ownerName: 'X', equipment: ['TLT', 'FLT'], baseFee: 10, pricePerKm: 0.5, minMultiplier: 0.8, maxMultiplier: 1.5, managerDid: f.did } as never);
        const baraka = aDriver(f.did);
        fleet.couple(baraka.did, rescue.vehicleId);
        const amosCode = fleet.handoverPassFor(amos.did)!.split('-').pop()!;
        return { f, truck, amos, b, rescue, baraka, aboard, toCollect, amosCode };
      }
      /** 2026-12-09 — the driver handing over reads the badge of the driver come for the loads, and says it is them (F7). */
      const readBy = (giver: { did: string }, taker: { did: string }, at?: number) => breakdowns.readTakersBadge(giver.did, { pass: fleet.handoverQrFor(taker.did)!, confirmed: true }, at);

      it('moves every load to the driver who came for them, with the other driver’s code — recorded, the shippers told, never the plate', () => {
        const { truck, amos, b, rescue, baraka, aboard, toCollect, amosCode } = brokenWithLoads('KVC 986T', 'KVC 987T');
        const list = breakdowns.toTakeOver(baraka.did);
        expect(list).toEqual([expect.objectContaining({ breakdownId: b.breakdownId, plate: 'KVC 986T', driverName: amos.displayName, totalKg: 4000 })]);
        expect(list[0].loads.map((l) => l.state).sort()).toEqual(['aboard', 'to_collect']);
        // The driver whose truck broke down sees nothing to take over from themselves.
        expect(breakdowns.toTakeOver(amos.did)).toEqual([]);
        // 2026-12-09 — nothing moves until the driver handing over has read this driver's badge (F7): no try at their code before.
        expect(() => breakdowns.takeOverByPass(b.breakdownId, baraka.did, { pass: amosCode, position: { lat: -1.33, lng: 36.87, accuracyM: 10, fixAt: new Date().toISOString() } })).toThrow(`${amos.displayName} reads your badge first: show them “Show my badge” to scan, then take the loads over`);
        readBy(amos, baraka);
        // A wrong code, or the driver's own, moves nothing.
        // 2026-12-03 — at the vehicle: a sure reading 7.8 km away is refused, and so is a typed code from a phone that cannot say where it is.
        expect(() => breakdowns.takeOverByPass(b.breakdownId, baraka.did, { pass: amosCode, position: { lat: -1.40, lng: 36.87, accuracyM: 10, fixAt: new Date().toISOString() } })).toThrow(/about 7.8 km from KVC 986T, where it broke down/);
        expect(() => breakdowns.takeOverByPass(b.breakdownId, baraka.did, { pass: amosCode })).toThrow(/not sure enough to show you are at KVC 986T. Scan the QR code on .+’s badge/);
        expect(() => breakdowns.takeOverByPass(b.breakdownId, baraka.did, { pass: amosCode === '000000' ? '111111' : '000000', position: { lat: -1.33, lng: 36.87, accuracyM: 10, fixAt: new Date().toISOString() } })).toThrow(/That is not the code on the driver’s phone/);
        const barakaCode = fleet.handoverPassFor(baraka.did)!;
        expect(() => breakdowns.takeOverByPass(b.breakdownId, baraka.did, { pass: barakaCode, position: { lat: -1.33, lng: 36.87, accuracyM: 10, fixAt: new Date().toISOString() } })).toThrow(`That is not ${amos.displayName}'s code: ask them to open “Show my badge” and read you the six digits under it`);
        // 2026-12-04 — a pass that is not the giver's is refused before it is tried: five wrong codes on it count against
        // nobody, and no right guess is confirmed (the review of 12-04).
        const wrongOnBaraka = `${barakaCode.slice(0, -6)}${barakaCode.endsWith('000000') ? '111111' : '000000'}`;
        for (let i = 0; i < 5; i += 1) expect(() => breakdowns.takeOverByPass(b.breakdownId, baraka.did, { pass: wrongOnBaraka, position: { lat: -1.33, lng: 36.87, accuracyM: 10, fixAt: new Date().toISOString() } })).toThrow(`That is not ${amos.displayName}'s code`);
        expect(fleet.handoverPassFor(baraka.did)).toBe(barakaCode);
        expect(dispatch.requireFreightPublic(aboard.freightId).claimedBy).toBe(amos.did);
        // The right code, read out at the roadside.
        const result = breakdowns.takeOverByPass(b.breakdownId, baraka.did, { pass: amosCode, lat: -1.33, lng: 36.87, position: { lat: -1.33, lng: 36.87, accuracyM: 10, fixAt: new Date().toISOString() } });
        expect(result).toEqual({ breakdownId: b.breakdownId, fromPlate: 'KVC 986T', toPlate: 'KVC 987T', moved: expect.arrayContaining([aboard.code, toCollect.code]) });
        const goods = dispatch.requireFreightPublic(aboard.freightId);
        // Written on the load, where its consignment note reads it — the one record of the reload.
        expect(goods).toMatchObject({ claimedBy: baraka.did, status: 'in_transit', carriage: { vehicleId: truck.vehicleId, plate: 'KVC 986T' } });
        expect(goods.reloads).toEqual([{ at: expect.any(String), aboard: true, fromPlate: 'KVC 986T', toVehicleId: rescue.vehicleId, toPlate: 'KVC 987T', toVehicleClass: 'truck', toDriverName: baraka.displayName, breakdownId: b.breakdownId, proof: 'pass', by: baraka.displayName, location: { lat: -1.33, lng: 36.87 } }]);
        // THE NOTE: box 16 keeps the truck and driver the goods were taken over by; box 18 says the reload.
        const note = notes.noteFor(aboard.freightId);
        expect(note.carrier).toMatchObject({ plate: 'KVC 986T', driverName: amos.displayName });
        expect(note.reservations).toEqual([expect.stringMatching(new RegExp(`^Reloaded .+ onto KVC 987T \\(${baraka.displayName}\\) after KVC 986T broke down at -1\\.33000, 36\\.87000: handed over at the vehicle, confirmed with the code of the driver handing over$`))]);
        // The tracking link shows who comes to the door now.
        expect(notes.trackView(dispatch.requireFreightPublic(aboard.freightId)).carrier).toMatchObject({ plate: 'KVC 987T', driverName: baraka.displayName });
        // The shipper's own list says who carries it now, and in what.
        expect(dispatch.postedBy(JENGA).find((r) => r.freightId === aboard.freightId)?.carrier).toEqual({ driverName: baraka.displayName, plate: 'KVC 987T', vehicleClass: 'truck' });
        expect(dispatch.requireFreightPublic(toCollect.freightId)).toMatchObject({ claimedBy: baraka.did, status: 'claimed' });
        // Not yet taken over: only the truck coming for it changed, and its note says nothing of it.
        expect(dispatch.requireFreightPublic(toCollect.freightId).reloads).toEqual([expect.objectContaining({ aboard: false, toPlate: 'KVC 987T' })]);
        expect(notes.noteFor(toCollect.freightId).reservations).toEqual([]);
        // If the rescuing truck breaks down in turn, what it carries is found on it.
        expect(dispatch.loadsOnVehicle(baraka.did, rescue.vehicleId).map((l) => l.code).sort()).toEqual([aboard.code, toCollect.code].sort());
        // Recorded on the breakdown; nothing left to take over.
        const kept = breakdowns.of(truck.vehicleId)[0];
        expect(kept.stillAboard).toEqual([]);
        // The breakdown keeps no copy: who took what over is read back from the loads.
        expect(kept.handovers).toEqual([{ at: expect.any(String), toDriverName: baraka.displayName, toPlate: 'KVC 987T', loads: expect.arrayContaining([aboard.code, toCollect.code]), proof: 'pass', by: baraka.displayName, location: { lat: -1.33, lng: 36.87 } }]);
        expect(kept.handovers[0].loads).toHaveLength(2);
        expect(breakdowns.toTakeOver(baraka.did)).toEqual([]);
        expect(() => breakdowns.takeOverByPass(b.breakdownId, baraka.did, { pass: amosCode })).toThrow("Nothing of KVC 986T's is left to hand over");
        // Told: the office (in the notices), and the shippers of what moved — never by the plate.
        expect(moved).toHaveLength(1);
        expect(moved[0]).toMatchObject({ fromPlate: 'KVC 986T', handover: { proof: 'pass', toPlate: 'KVC 987T' } });
        expect(moved[0].tell).toHaveLength(2);
        expect(JSON.stringify(moved[0].tell)).not.toMatch(/KVC 98[67]T/);
      });

      /*
       * 2026-12-04 — WHERE THE LOADS ARE NOW (the review of 12-04): the taker is measured from where the broken-down driver's
       * own phone was in the last ten minutes (it stays with the vehicle), and from where it broke down only when the phone
       * said so. A breakdown placed by the shift's last reading, or a truck towed on with the loads in it, refused someone
       * standing at it as far from it.
       */
      it('measures the taker from the broken-down driver’s phone while its reading is fresh, and from the nearer of that and where the phone said it broke down', () => {
        const { amos, b, baraka, aboard, amosCode } = brokenWithLoads('KVC 994T', 'KVC 995T');
        const sure = (lat: number, at = Date.now()) => ({ lat, lng: 36.87, accuracyM: 10, fixAt: new Date(at).toISOString() });
        readBy(amos, baraka);
        // Amos's phone, with the truck, 7.8 km on from where it was reported broken down (pushed on, or towed).
        fleet.reportLocation(amos.did, { lat: -1.40, lng: 36.87 });
        // Measured from the nearer of the two: 3.3 km from where it broke down, not 11.1 km from the phone.
        expect(() => breakdowns.takeOverByPass(b.breakdownId, baraka.did, { pass: amosCode, position: sure(-1.30) })).toThrow(/about 3\.3 km from KVC 994T/);
        // Eleven minutes on, the phone's reading no longer says where the truck is: where it broke down does.
        const later = Date.now() + 11 * 60_000;
        expect(() => breakdowns.takeOverByPass(b.breakdownId, baraka.did, { pass: amosCode, position: sure(-1.40, later) }, later)).toThrow(/about 7\.8 km from KVC 994T/);
        expect(dispatch.requireFreightPublic(aboard.freightId).claimedBy).toBe(amos.did);
        // Fresh, standing by the phone is standing by the loads: the six digits typed are taken.
        expect(breakdowns.takeOverByPass(b.breakdownId, baraka.did, { pass: amosCode, position: sure(-1.40) })).toMatchObject({ fromPlate: 'KVC 994T', toPlate: 'KVC 995T' });
        expect(dispatch.requireFreightPublic(aboard.freightId).claimedBy).toBe(baraka.did);
      });

      it('a breakdown placed by the shift’s last reading, not by the phone, refuses no scanned pass as far: typed digits need the scan', () => {
        const { f, truck, amos, who } = outOnTheRoad('KVC 996T');
        const aboard = anOrder(f, dayPlus(0), JENGA);
        onTruck(f, aboard.freightId, amos.did, true);
        fleet.reportLocation(amos.did, { lat: -1.33, lng: 36.87 });
        const b = breakdowns.report(truck.vehicleId, who, { cause: 'engine', note: 'Will not start' });
        expect(b).toMatchObject({ locationFrom: 'last_known' });
        seq += 1;
        const rescue = vehicles.register({ plate: 'KVC 997T', vehicleClass: 'truck', truckSubtype: 'flatbed', capacityKg: 8000, ownerName: 'X', equipment: ['TLT', 'FLT'], baseFee: 10, pricePerKm: 0.5, minMultiplier: 0.8, maxMultiplier: 1.5, managerDid: f.did } as never);
        const baraka = aDriver(f.did);
        fleet.couple(baraka.did, rescue.vehicleId);
        // An hour on, nothing says where the truck stands now: a sure reading 63 km from that last one is no reason to refuse.
        const later = Date.now() + 60 * 60_000;
        const there = { lat: -1.9, lng: 36.87, accuracyM: 10, fixAt: new Date(later).toISOString() };
        readBy(amos, baraka, later);
        expect(() => breakdowns.takeOverByPass(b.breakdownId, baraka.did, { pass: fleet.handoverPassFor(amos.did)!.split('-').pop()!, position: there }, later)).toThrow(/not sure enough to show you are at KVC 996T/);
        expect(breakdowns.takeOverByPass(b.breakdownId, baraka.did, { pass: fleet.handoverQrFor(amos.did)!, position: there }, later)).toMatchObject({ fromPlate: 'KVC 996T', toPlate: 'KVC 997T' });
        expect(dispatch.requireFreightPublic(aboard.freightId).claimedBy).toBe(baraka.did);
      });

      it('moves nothing when the other vehicle is not this fleet’s, nobody is out in it, it is the one that broke down, or there is no room', () => {
        const { truck, amos, b, baraka, aboard, amosCode } = brokenWithLoads('KVC 988T', 'KVC 989T', 3000);
        // Room for 3,000 kg; the two loads weigh 4,000.
        expect(() => breakdowns.takeOverByPass(b.breakdownId, baraka.did, { pass: amosCode })).toThrow('KVC 989T has room for 3,000 kg — the loads weigh 4,000 kg');
        expect(dispatch.requireFreightPublic(aboard.freightId).claimedBy).toBe(amos.did);
        expect(breakdowns.of(truck.vehicleId)[0].handovers).toEqual([]);
        // Another fleet's driver.
        const other = aFleet('Pwani Haulage');
        const stranger = aDriver(other.did);
        fleet.couple(stranger.did, aTruck(other.did).vehicleId);
        expect(() => breakdowns.takeOverByPass(b.breakdownId, stranger.did, { pass: amosCode })).toThrow("KVC 988T is not one of your fleet's vehicles: its loads stay with the fleet that carries them");
        expect(breakdowns.toTakeOver(stranger.did)).toEqual([]);
        // Nobody out in a vehicle; the driver they are with.
        const idle = aDriver(truck.managerDid!);
        expect(() => breakdowns.takeOverByPass(b.breakdownId, idle.did, { pass: amosCode })).toThrow('You are not on a shift: the loads go onto the vehicle you are out in');
        expect(() => breakdowns.takeOverByPass(b.breakdownId, amos.did, { pass: amosCode })).toThrow(`The loads are already with ${amos.displayName}`);
      });

      it('the office moves them when the driver they are with has gone home: the driver taking them is told, and the record says it was the office', () => {
        const { truck, amos, b, rescue, baraka, aboard, amosCode } = brokenWithLoads('KVC 990T', 'KVC 991T');
        readBy(amos, baraka);
        fleet.endSession(amos.did);
        expect(() => breakdowns.takeOverByPass(b.breakdownId, baraka.did, { pass: amosCode, position: { lat: -1.33, lng: 36.87, accuracyM: 10, fixAt: new Date().toISOString() } })).toThrow(`${amos.displayName} has ended their shift, so their pass is gone: the office can move the loads to you`);
        expect(breakdowns.takersFor(truck.vehicleId, b.breakdownId)).toEqual([{ driverDid: baraka.did, driverName: baraka.displayName, vehicleId: rescue.vehicleId, plate: 'KVC 991T', roomKg: 8000 }]);
        breakdowns.handOverByOffice(truck.vehicleId, b.breakdownId, baraka.did, 'Amina');
        expect(dispatch.requireFreightPublic(aboard.freightId)).toMatchObject({ claimedBy: baraka.did, reloads: [expect.objectContaining({ toPlate: 'KVC 991T', proof: 'office', by: 'Amina' })] });
        expect(notes.noteFor(aboard.freightId).reservations).toEqual([expect.stringMatching(/onto KVC 991T .+ after KVC 990T broke down at -1\.33000, 36\.87000: moved on the carrier’s word \(Amina\)$/)]);
        expect(breakdowns.of(truck.vehicleId)[0].handovers[0]).toMatchObject({ proof: 'office', by: 'Amina', toPlate: 'KVC 991T' });
        expect(moved[0]).toMatchObject({ handover: { proof: 'office' } });
      });

      /*
       * 2026-12-09 — THE OFFICE MOVED THEM, AND THE HAND AT THE MEETING IS READ (F7, the coordinator: "the giver reads the taker's
       * badge when they meet, through the same door"): the badge of the driver the office named, or nothing is handed — said with both
       * names. Who it is shows to compare the face; "It is them" is kept on that hand-over. Nothing moves again: the office moved it.
       */
      it('the office moved them: the driver handing over reads the named driver’s badge as they meet; another’s is refused with both names; the read is kept on the hand-over', () => {
        const { f, truck, amos, b, baraka } = brokenWithLoads('KVC 970T', 'KVC 971T');
        expect(breakdowns.handOverByOffice(truck.vehicleId, b.breakdownId, baraka.did, 'Amina').moved.length).toBeGreaterThan(0);
        // Another driver of the fleet, out too: not the one the office named.
        const other = aDriver(f.did);
        seq += 1;
        fleet.couple(other.did, vehicles.register({ plate: 'KVC 972T', vehicleClass: 'truck', truckSubtype: 'flatbed', capacityKg: 8000, ownerName: 'X', equipment: ['TLT', 'FLT'], baseFee: 10, pricePerKm: 0.5, minMultiplier: 0.8, maxMultiplier: 1.5, managerDid: f.did } as never).vehicleId);
        expect(() => breakdowns.readTakersBadge(amos.did, { pass: fleet.handoverQrFor(other.did)!, confirmed: true })).toThrow(`The office handed your loads to ${baraka.displayName}: that badge is ${other.displayName}’s. Hand nothing over`);
        // The one named: who it is, to compare the face; nothing kept until they say it is them.
        expect(breakdowns.readTakersBadge(amos.did, { pass: fleet.handoverQrFor(baraka.did)! })).toEqual({ badgeId: baraka.badgeId, takerDid: baraka.did, name: baraka.displayName, plate: 'KVC 971T', office: true });
        expect(breakdowns.of(truck.vehicleId)[0].handovers[0].badgeReadAt).toBeUndefined();
        const said = breakdowns.readTakersBadge(amos.did, { pass: fleet.handoverPassFor(baraka.did)!, confirmed: true });
        expect(said).toMatchObject({ takerDid: baraka.did, office: true, readAt: expect.any(String) });
        expect(breakdowns.of(truck.vehicleId)[0].handovers[0]).toMatchObject({ proof: 'office', by: 'Amina', badgeReadAt: said.readAt });
        // Read once: nothing more of theirs waits to be handed.
        expect(() => breakdowns.readTakersBadge(amos.did, { pass: fleet.handoverQrFor(baraka.did)! })).toThrow('Nothing you carry waits to be handed over: that is for loads aboard a vehicle reported broken down');
      });

      /*
       * 2026-12-09 — AN OFFICE HAND-OVER NOBODY CONFIRMED (w4-console 1; common practice: an unconfirmed custody transfer goes back to
       * whoever ordered it). Two hours after the office moved them, the badge not read at the meeting and every load still with the
       * driver they went to: the office is told once, by the two drivers' names. Not before; not after a read; not once a load was
       * delivered; never twice, and a read after the bell asks for nothing more.
       */
      describe('an office hand-over not confirmed at the meeting', () => {
        type Unconfirmed = { fleetDid: string; breakdownId: string; vehicleId: string; plate: string; giverName?: string; takerName: string; when: string; at: string };
        let unconfirmed: Unconfirmed[];
        // 2026-12-09 (round 4) — what the driver handing over is told when the office confirms by phone.
        let phoned: Array<Record<string, unknown>>;
        beforeEach(() => {
          unconfirmed = [];
          phoned = [];
          bus.subscribe<Unconfirmed>(GlosEvent.Pudo.HandoverUnconfirmed, (e) => {
            unconfirmed.push(e.payload);
          });
          bus.subscribe<Record<string, unknown>>(GlosEvent.Pudo.HandoverConfirmedByPhone, (e) => {
            phoned.push(e.payload);
          });
          closed = [];
          bus.subscribe<Record<string, unknown>>(GlosEvent.Pudo.HandoverClosedUnconfirmed, (e) => {
            closed.push(e.payload);
          });
        });
        // 2026-12-10 (round 5) — what the driver handing over and the office are told when a hand-over closes unconfirmed.
        let closed: Array<Record<string, unknown>>;
        const H = 3_600_000;

        it('tells the office once, two hours on, by both drivers’ names — not a minute before, never twice, nothing more after a late read', async () => {
          const { f, truck, amos, b, baraka } = brokenWithLoads('KVC 960T', 'KVC 961T');
          const t0 = Date.now();
          breakdowns.handOverByOffice(truck.vehicleId, b.breakdownId, baraka.did, 'Amina', t0);
          expect(breakdowns.tellUnconfirmedHandovers(t0 + 2 * H - 60_000)).toEqual([]);
          const told = breakdowns.tellUnconfirmedHandovers(t0 + 2 * H);
          expect(told).toEqual([
            { fleetDid: f.did, breakdownId: b.breakdownId, giverDid: amos.did, vehicleId: truck.vehicleId, plate: 'KVC 960T', giverName: amos.displayName, takerName: baraka.displayName, when: expect.any(String), at: new Date(t0).toISOString(), zone: expect.any(String) },
          ]);
          // Never who in the office moved them.
          expect(JSON.stringify(told)).not.toContain('Amina');
          await Promise.resolve();
          expect(unconfirmed).toHaveLength(1);
          // Never twice for one hand-over.
          expect(breakdowns.tellUnconfirmedHandovers(t0 + 3 * H)).toEqual([]);
          // A read after the bell is kept on the hand-over, and asks for no second bell.
          const read = breakdowns.readTakersBadge(amos.did, { pass: fleet.handoverQrFor(baraka.did)!, confirmed: true });
          expect(breakdowns.of(truck.vehicleId)[0].handovers[0]).toMatchObject({ proof: 'office', badgeReadAt: read.readAt });
          expect(breakdowns.tellUnconfirmedHandovers(t0 + 4 * H)).toEqual([]);
          expect(unconfirmed).toHaveLength(1);
        });

        it('tells nobody when the badge was read at the meeting in time', () => {
          const { truck, amos, b, baraka } = brokenWithLoads('KVC 962T', 'KVC 963T');
          const t0 = Date.now();
          breakdowns.handOverByOffice(truck.vehicleId, b.breakdownId, baraka.did, 'Amina', t0);
          breakdowns.readTakersBadge(amos.did, { pass: fleet.handoverQrFor(baraka.did)!, confirmed: true }, t0 + 30 * 60_000);
          expect(breakdowns.tellUnconfirmedHandovers(t0 + 2 * H)).toEqual([]);
          expect(unconfirmed).toEqual([]);
        });

        it('tells nobody once a load it moved was delivered since: they met — and does not look again', () => {
          const { truck, b, baraka, aboard } = brokenWithLoads('KVC 964T', 'KVC 965T');
          const t0 = Date.now();
          breakdowns.handOverByOffice(truck.vehicleId, b.breakdownId, baraka.did, 'Amina', t0);
          dispatch.deliverFreight(aboard.freightId, baraka.did, { confirmed: requiredUnloadKeys(), receiverName: 'Site foreman', podPhotoId: photoBy(baraka.did) });
          expect(dispatch.requireFreightPublic(aboard.freightId).status).toBe('delivered');
          expect(breakdowns.tellUnconfirmedHandovers(t0 + 2 * H)).toEqual([]);
          expect(breakdowns.tellUnconfirmedHandovers(t0 + 5 * H)).toEqual([]);
          expect(unconfirmed).toEqual([]);
        });

        it('a hand-over the drivers made between them, with the code, is no office hand-over: nobody is told', () => {
          const { truck, amos, b, baraka, amosCode } = brokenWithLoads('KVC 966T', 'KVC 967T');
          const t0 = Date.now();
          readBy(amos, baraka, t0);
          breakdowns.takeOverByPass(b.breakdownId, baraka.did, { pass: amosCode, position: { lat: -1.33, lng: 36.87, accuracyM: 10, fixAt: new Date(t0).toISOString() } }, t0);
          expect(breakdowns.tellUnconfirmedHandovers(t0 + 3 * H)).toEqual([]);
          expect(breakdowns.of(truck.vehicleId).flatMap((x) => x.handovers).some((h) => h.badgeAwaited)).toBe(false);
        });

        /*
         * 2026-12-09 (w4-console gap 2; common practice: an unconfirmed custody transfer stays open on the board until it is closed) —
         * the hand-over waits in sight: on the upkeep sheet and at the top of the office's Vehicles, even once the breakdown has ended
         * and past the month a breakdown is kept on the sheet, until the badge is read or a load it moved is delivered or handed on.
         */
        it('stays in sight until it is confirmed: awaited on the sheet and the office’s list, after the breakdown ended and past the month; gone once read', () => {
          const { f, truck: v, amos, b, baraka } = brokenWithLoads('KVC 950T', 'KVC 951T');
          const t0 = Date.now();
          breakdowns.handOverByOffice(v.vehicleId, b.breakdownId, baraka.did, 'Amina', t0);
          expect(breakdowns.of(v.vehicleId, t0)[0].handovers[0]).toMatchObject({ proof: 'office', badgeAwaited: true });
          breakdowns.resolve(v.vehicleId, b.breakdownId, 'back_on_road', 'New gasket', 'Amina', t0 + H);
          expect(breakdowns.openForFleet(f.did).map((x) => [x.breakdownId, x.status])).toEqual([[b.breakdownId, 'resolved']]);
          const later = t0 + 40 * 24 * H;
          expect(breakdowns.of(v.vehicleId, later).map((x) => x.breakdownId)).toEqual([b.breakdownId]);
          readBy(amos, baraka, t0 + 3 * H);
          const read = breakdowns.of(v.vehicleId, t0 + 2 * H)[0].handovers[0];
          expect(read.badgeReadAt).toBe(new Date(t0 + 3 * H).toISOString());
          expect(read.badgeAwaited).toBeUndefined();
          expect(breakdowns.openForFleet(f.did)).toEqual([]);
          expect(breakdowns.of(v.vehicleId, later)).toEqual([]);
        });

        it('is no longer awaited once a load it moved was delivered: they met, and it leaves the office’s list', () => {
          const { f, truck: v, b, baraka, aboard } = brokenWithLoads('KVC 952T', 'KVC 953T');
          const t0 = Date.now();
          breakdowns.handOverByOffice(v.vehicleId, b.breakdownId, baraka.did, 'Amina', t0);
          breakdowns.resolve(v.vehicleId, b.breakdownId, 'back_on_road', 'New gasket', 'Amina', t0 + H);
          expect(breakdowns.openForFleet(f.did)).toHaveLength(1);
          dispatch.deliverFreight(aboard.freightId, baraka.did, { confirmed: requiredUnloadKeys(), receiverName: 'Site foreman', podPhotoId: photoBy(baraka.did) });
          expect(breakdowns.of(v.vehicleId)[0].handovers[0].badgeAwaited).toBeUndefined();
          expect(breakdowns.openForFleet(f.did)).toEqual([]);
        });

        /*
         * 2026-12-09 (w4-console gap 3) — EACH OFFICE HAND-OVER ITS OWN MEETING, kept under its breakdown and its moment, so another
         * never replaces it. A driver with two waiting — their truck broke down twice, the office moving the loads each time — has
         * each read on its own: the badge read goes to the hand-over to that driver; and each is told on its own.
         */
        it('keeps each office hand-over’s meeting on its own: under its breakdown and moment; a read goes to the hand-over to that driver, and each is told on its own', async () => {
          const { f, truck: v, amos, b, baraka } = brokenWithLoads('KVC 954T', 'KVC 955T');
          const t0 = Date.now();
          breakdowns.handOverByOffice(v.vehicleId, b.breakdownId, baraka.did, 'Amina', t0);
          const store = (breakdowns as unknown as { officeMeetings: { entries(): Iterable<[string, { breakdownId?: string }]> } }).officeMeetings;
          expect([...store.entries()].filter(([k]) => k.startsWith(b.breakdownId)).map(([k, m]) => [k, m.breakdownId])).toEqual([[`${b.breakdownId}|${new Date(t0).toISOString()}`, b.breakdownId]]);
          // Amos goes on in another of the fleet's trucks, with another load, and it breaks down too: the office moves it to Chebet.
          fleet.endSession(amos.did);
          seq += 1;
          const register = (plate: string) => vehicles.register({ plate, vehicleClass: 'truck', truckSubtype: 'flatbed', capacityKg: 8000, ownerName: 'X', equipment: ['TLT', 'FLT'], baseFee: 10, pricePerKm: 0.5, minMultiplier: 0.8, maxMultiplier: 1.5, managerDid: f.did } as never);
          const spare = register('KVC 956T');
          seq += 1;
          const third = register('KVC 957T');
          fleet.couple(amos.did, spare.vehicleId);
          const more = anOrder(f, dayPlus(0), JENGA);
          onTruck(f, more.freightId, amos.did, true);
          const b2 = breakdowns.report(spare.vehicleId, { by: amos.displayName, byDid: amos.did }, { cause: 'tyre', note: 'Blow-out', lat: -1.33, lng: 36.87 });
          const chebet = aDriver(f.did);
          fleet.couple(chebet.did, third.vehicleId);
          breakdowns.handOverByOffice(spare.vehicleId, b2.breakdownId, chebet.did, 'Amina', t0 + 10 * 60_000);
          const awaited = () => [v.vehicleId, spare.vehicleId].map((id) => breakdowns.of(id, t0)[0].handovers.map((h) => [h.toPlate, Boolean(h.badgeReadAt), Boolean(h.badgeAwaited)]));
          expect(awaited()).toEqual([[['KVC 955T', false, true]], [['KVC 957T', false, true]]]);
          // Baraka's badge, read now, confirms the hand-over to Baraka — not the later one to Chebet.
          readBy(amos, baraka, t0 + 20 * 60_000);
          expect(awaited()).toEqual([[['KVC 955T', true, false]], [['KVC 957T', false, true]]]);
          // Two hours on: only the one to Chebet is told.
          const told = breakdowns.tellUnconfirmedHandovers(t0 + 3 * H);
          expect(told.map((x) => [x.breakdownId, x.takerName])).toEqual([[b2.breakdownId, chebet.displayName]]);
          await Promise.resolve();
          expect(unconfirmed.map((x) => x.takerName)).toEqual([chebet.displayName]);
        });

        /*
         * 2026-12-09 (w4-console round 3; common practice: a manual override that leaves a trail) — CONFIRMED BY PHONE. The fleet's
         * office rang both drivers: kept on that hand-over with when and which of its members said so, its own kind of proof; from
         * then nothing waits on it — not the sheet, the office's list, the bell, the driver's badge read or their Home line.
         */
        it('confirmed by phone: kept with when and who of the office, its own proof; nothing waits on it after, and it is said once', async () => {
          const { f, truck: v, amos, b, baraka } = brokenWithLoads('KVC 940T', 'KVC 941T');
          const t0 = Date.now();
          breakdowns.handOverByOffice(v.vehicleId, b.breakdownId, baraka.did, 'Amina', t0);
          breakdowns.resolve(v.vehicleId, b.breakdownId, 'back_on_road', 'New gasket', 'Amina', t0 + 10 * 60_000);
          expect(breakdowns.waitingReadsOf(amos.did)).toEqual([{ breakdownId: b.breakdownId, takerName: baraka.displayName, plate: 'KVC 940T', at: new Date(t0).toISOString() }]);
          // Which hand-over is named by its moment: another moment is no hand-over of the office's.
          expect(() => breakdowns.confirmHandOverByPhone(v.vehicleId, b.breakdownId, new Date(t0 + 1000).toISOString(), { name: 'Wanjiku' })).toThrow('The office made no hand-over at that time on this breakdown');
          breakdowns.confirmHandOverByPhone(v.vehicleId, b.breakdownId, new Date(t0).toISOString(), { name: 'Wanjiku', did: f.did }, t0 + H);
          const h = breakdowns.of(v.vehicleId, t0 + H)[0].handovers[0];
          expect(h).toMatchObject({ proof: 'office', phonedAt: new Date(t0 + H).toISOString(), phonedBy: 'Wanjiku' });
          expect(h.badgeAwaited).toBeUndefined();
          expect(h.badgeReadAt).toBeUndefined();
          // Nothing waits on it: the office's list, the bell two hours on, the driver's Home line, the driver's badge read.
          expect(breakdowns.openForFleet(f.did)).toEqual([]);
          expect(breakdowns.tellUnconfirmedHandovers(t0 + 3 * H)).toEqual([]);
          await Promise.resolve();
          expect(unconfirmed).toEqual([]);
          expect(breakdowns.waitingReadsOf(amos.did)).toEqual([]);
          expect(() => readBy(amos, baraka, t0 + 3 * H)).toThrow('Nothing you carry waits to be handed over');
          // Said once: a second word keeps the first.
          breakdowns.confirmHandOverByPhone(v.vehicleId, b.breakdownId, new Date(t0).toISOString(), { name: 'Otieno' }, t0 + 4 * H);
          expect(breakdowns.of(v.vehicleId, t0 + H)[0].handovers[0]).toMatchObject({ phonedAt: new Date(t0 + H).toISOString(), phonedBy: 'Wanjiku' });
        });

        it('a badge read stands: confirmed by phone after it changes nothing, and the read is what is shown', async () => {
          const { truck: v, amos, b, baraka } = brokenWithLoads('KVC 942T', 'KVC 943T');
          const t0 = Date.now();
          breakdowns.handOverByOffice(v.vehicleId, b.breakdownId, baraka.did, 'Amina', t0);
          readBy(amos, baraka, t0 + 60_000);
          breakdowns.confirmHandOverByPhone(v.vehicleId, b.breakdownId, new Date(t0).toISOString(), { name: 'Wanjiku' }, t0 + H);
          const h = breakdowns.of(v.vehicleId, t0)[0].handovers[0];
          expect(h.badgeReadAt).toBe(new Date(t0 + 60_000).toISOString());
          expect(h.phonedAt).toBeUndefined();
          // Nor is a word by phone kept beside it, on the fleet's record.
          // (Round 4) Read by its own key: in the run that archives at once, a read meeting is archived already.
          const kept = (breakdowns as unknown as { officeMeetings: { get(key: string): { readAt?: string; phoned?: unknown } | undefined } }).officeMeetings.get(`${b.breakdownId}|${new Date(t0).toISOString()}`);
          expect(kept?.readAt).toBeDefined();
          expect(kept?.phoned).toBeUndefined();
          expect(() => breakdowns.confirmHandOverByPhone(v.vehicleId, 'brk_none', new Date(t0).toISOString(), { name: 'Wanjiku' })).toThrow('No such breakdown on this vehicle');
          // Nobody is told of a word that changed nothing (round 4).
          await Promise.resolve();
          expect(phoned).toEqual([]);
        });

        /** 2026-12-09 (round 3) — the driver's Home line: each office hand-over waiting for their read, until it is read or the loads move on. */
        it('lists for the driver handing over each hand-over waiting for their read — none once read, or once a load it moved was delivered', () => {
          const { truck: v, amos, b, baraka, aboard } = brokenWithLoads('KVC 944T', 'KVC 945T');
          const t0 = Date.now();
          expect(breakdowns.waitingReadsOf(amos.did)).toEqual([]);
          breakdowns.handOverByOffice(v.vehicleId, b.breakdownId, baraka.did, 'Amina', t0);
          expect(breakdowns.waitingReadsOf(amos.did).map((w) => w.takerName)).toEqual([baraka.displayName]);
          // Only the driver handing over: never the one taking over.
          expect(breakdowns.waitingReadsOf(baraka.did)).toEqual([]);
          dispatch.deliverFreight(aboard.freightId, baraka.did, { confirmed: requiredUnloadKeys(), receiverName: 'Site foreman', podPhotoId: photoBy(baraka.did) });
          expect(breakdowns.waitingReadsOf(amos.did)).toEqual([]);
        });

        /*
         * 2026-12-09 (round 3; as the scaling plan does for parcels, loads and notices) — WHEN A MEETING'S RECORD IS CLOSED, for the
         * archive 60 days on: read, confirmed by phone, or found moved on two hours after. One waiting — or told and waiting — is not.
         */
        it('closes a meeting’s record when read, confirmed by phone or found moved on; one still waiting stays open', () => {
          const at = '2026-12-09T08:00:00.000Z';
          expect(meetingClosedAt({ readAt: at })).toBe(Date.parse(at));
          expect(meetingClosedAt({ phoned: { at, by: 'Wanjiku' } })).toBe(Date.parse(at));
          expect(meetingClosedAt({ looked: { at, told: false } })).toBe(Date.parse(at));
          expect(meetingClosedAt({ looked: { at, told: true } })).toBeUndefined();
          expect(meetingClosedAt({})).toBeUndefined();
          // 2026-12-09 (round 4) — told and closed unconfirmed: closed then.
          const ended = '2027-01-08T08:00:00.000Z';
          expect(meetingClosedAt({ looked: { at, told: true }, ended: { at: ended, why: 'unconfirmed_too_long' } })).toBe(Date.parse(ended));
        });

        /*
         * 2026-12-09 (w4-console round 4; common practice: an open item has an end) — TOLD AND NEVER CONFIRMED, a hand-over closes 30
         * days after the office made it, or when its breakdown ends, whichever comes first: nothing waits on it from then, the sheet
         * says it was never confirmed and when it closed, and it is archived like the others.
         */
        it('told and never confirmed: closed 30 days after it was made — not a minute before — and never told again', async () => {
          const { f, truck: v, amos, b, baraka } = brokenWithLoads('KVC 930T', 'KVC 931T');
          const t0 = Date.now();
          const DAYS = 24 * H;
          breakdowns.handOverByOffice(v.vehicleId, b.breakdownId, baraka.did, 'Amina', t0);
          expect(breakdowns.tellUnconfirmedHandovers(t0 + 2 * H)).toHaveLength(1);
          expect(breakdowns.tellUnconfirmedHandovers(t0 + 30 * DAYS - 60_000)).toEqual([]);
          expect(breakdowns.of(v.vehicleId, t0)[0].handovers[0]).toMatchObject({ badgeAwaited: true });
          expect(breakdowns.tellUnconfirmedHandovers(t0 + 30 * DAYS)).toEqual([]);
          const h = breakdowns.of(v.vehicleId, t0)[0].handovers[0];
          expect(h).toMatchObject({ proof: 'office', closedUnconfirmedAt: new Date(t0 + 30 * DAYS).toISOString() });
          expect(h.badgeAwaited).toBeUndefined();
          expect(breakdowns.waitingReadsOf(amos.did)).toEqual([]);
          expect(breakdowns.openForFleet(f.did).flatMap((x) => x.handovers).some((x) => x.badgeAwaited)).toBe(false);
          expect(() => readBy(amos, baraka, t0 + 31 * DAYS)).toThrow('Nothing you carry waits to be handed over');
          // Closed, it asks nothing more: no second bell, and a word by phone after it changes nothing.
          breakdowns.confirmHandOverByPhone(v.vehicleId, b.breakdownId, new Date(t0).toISOString(), { name: 'Wanjiku' }, t0 + 31 * DAYS);
          expect(breakdowns.of(v.vehicleId, t0)[0].handovers[0].phonedAt).toBeUndefined();
          await Promise.resolve();
          expect(unconfirmed).toHaveLength(1);
          expect(phoned).toEqual([]);
          // (Round 5) The driver handing over and the office told it closed, once, and why.
          expect(closed).toEqual([{ fleetDid: f.did, giverDid: amos.did, breakdownId: b.breakdownId, vehicleId: v.vehicleId, plate: 'KVC 930T', takerName: baraka.displayName, why: 'unconfirmed_too_long', days: 30, at: new Date(t0).toISOString() }]);
        });

        it('told and never confirmed: closed when its breakdown ends, if that comes first; one not yet told waits for its two hours', async () => {
          const { f, truck: v, amos, b, baraka } = brokenWithLoads('KVC 932T', 'KVC 933T');
          const t0 = Date.now();
          breakdowns.handOverByOffice(v.vehicleId, b.breakdownId, baraka.did, 'Amina', t0);
          expect(breakdowns.tellUnconfirmedHandovers(t0 + 2 * H)).toHaveLength(1);
          breakdowns.resolve(v.vehicleId, b.breakdownId, 'back_on_road', 'New gasket', 'Amina', t0 + 3 * H);
          const h = breakdowns.viewOf(b.breakdownId)!.handovers[0];
          expect(h).toMatchObject({ proof: 'office', closedUnconfirmedAt: new Date(t0 + 3 * H).toISOString() });
          expect(h.badgeAwaited).toBeUndefined();
          expect(breakdowns.openForFleet(f.did)).toEqual([]);
          expect(breakdowns.waitingReadsOf(amos.did)).toEqual([]);
          await Promise.resolve();
          expect(closed).toEqual([expect.objectContaining({ breakdownId: b.breakdownId, giverDid: amos.did, fleetDid: f.did, why: 'breakdown_ended' })]);
          // Not told yet when the breakdown ended: still waits until its two hours, then is told and closed in the same step (round 5),
          // the driver not reminded to read a badge for it.
          const other = brokenWithLoads('KVC 934T', 'KVC 935T');
          breakdowns.handOverByOffice(other.truck.vehicleId, other.b.breakdownId, other.baraka.did, 'Amina', t0);
          breakdowns.resolve(other.truck.vehicleId, other.b.breakdownId, 'back_on_road', 'New clutch', 'Amina', t0 + H);
          expect(breakdowns.viewOf(other.b.breakdownId)!.handovers[0]).toMatchObject({ badgeAwaited: true });
          const told = breakdowns.tellUnconfirmedHandovers(t0 + 2 * H);
          expect(told.map((x) => [x.breakdownId, x.closedNow])).toEqual([[other.b.breakdownId, true]]);
          expect(breakdowns.viewOf(other.b.breakdownId)!.handovers[0]).toMatchObject({ closedUnconfirmedAt: new Date(t0 + 2 * H).toISOString() });
          expect(breakdowns.waitingReadsOf(other.amos.did)).toEqual([]);
          await Promise.resolve();
          // (Round 6) Closed as the office was told: its "not confirmed" notice says so, so it gets no second line.
          expect(closed.map((x) => [x.breakdownId, x.why, x.officeToldAlready])).toEqual([
            [b.breakdownId, 'breakdown_ended', undefined],
            [other.b.breakdownId, 'breakdown_ended', true],
          ]);
          // Nothing more at the next look.
          expect(breakdowns.tellUnconfirmedHandovers(t0 + 2 * H + 60_000)).toEqual([]);
          await Promise.resolve();
          expect(closed).toHaveLength(2);
        });

        /*
         * 2026-12-09 (w4-console round 4) — A BREAKDOWN READ LONG AFTER keeps its "read at" line: each meeting is found by its own key,
         * which finds an archived record too — never only by the index, which gives what is not archived.
         */
        it('a meeting archived 60 days after it was read: the breakdown read long after still says when the badge was read', () => {
          // About what is in memory and when: the suite-wide mode that archives at once (GLOS_ARCHIVE_EAGER) is off here.
          const eagerWas = process.env.GLOS_ARCHIVE_EAGER;
          delete process.env.GLOS_ARCHIVE_EAGER;
          archiveShelvesForTests((name) => (name === 'breakdown-office-meetings' ? new MemoryShelf() : undefined));
          try {
            breakdowns = new VehicleBreakdownService(vehicles, managers, fleet, drivers, dispatch, departures, media, bus);
            const { truck: v, amos, b, baraka } = brokenWithLoads('KVC 936T', 'KVC 937T');
            const t0 = Date.now();
            breakdowns.handOverByOffice(v.vehicleId, b.breakdownId, baraka.did, 'Amina', t0);
            readBy(amos, baraka, t0 + 60_000);
            const store = (breakdowns as unknown as { officeMeetings: { archiveNow(now: number): number } }).officeMeetings;
            expect(store.archiveNow(t0 + 61 * 24 * H)).toBe(1);
            expect((breakdowns as unknown as { meetingsOf(id: string): unknown[] }).meetingsOf(b.breakdownId)).toEqual([]);
            expect(breakdowns.viewOf(b.breakdownId)!.handovers[0]).toMatchObject({ proof: 'office', badgeReadAt: new Date(t0 + 60_000).toISOString() });
            // And a word by phone on it, archived, is no refusal and changes nothing.
            breakdowns.confirmHandOverByPhone(v.vehicleId, b.breakdownId, new Date(t0).toISOString(), { name: 'Wanjiku' });
            expect(breakdowns.viewOf(b.breakdownId)!.handovers[0].phonedAt).toBeUndefined();
          } finally {
            archiveShelvesForTests(undefined);
            if (eagerWas !== undefined) process.env.GLOS_ARCHIVE_EAGER = eagerWas;
          }
        });

        // (round 7) The office is named too, so its unread "not yet confirmed" notice for this hand-over gives way to the word.
        it('confirmed by phone: the driver handing over and the office are told, once, naming the driver it went to', async () => {
          const { f, truck: v, amos, b, baraka } = brokenWithLoads('KVC 938T', 'KVC 939T');
          const t0 = Date.now();
          breakdowns.handOverByOffice(v.vehicleId, b.breakdownId, baraka.did, 'Amina', t0);
          breakdowns.confirmHandOverByPhone(v.vehicleId, b.breakdownId, new Date(t0).toISOString(), { name: 'Wanjiku' }, t0 + H);
          breakdowns.confirmHandOverByPhone(v.vehicleId, b.breakdownId, new Date(t0).toISOString(), { name: 'Otieno' }, t0 + 2 * H);
          await Promise.resolve();
          expect(phoned).toEqual([{ fleetDid: f.did, giverDid: amos.did, breakdownId: b.breakdownId, vehicleId: v.vehicleId, plate: 'KVC 938T', takerName: baraka.displayName, at: new Date(t0).toISOString() }]);
        });
      });

      /*
       * 2026-12-09 — THE DRIVER HANDING OVER READS THE OTHER DRIVER'S BADGE FIRST (F7; settled by common practice: chain of custody
       * checked at every hand, as at hubs and counters). Who it is is shown to compare the face; nothing is kept until they say it
       * is them; then that driver alone, for fifteen minutes, may take the loads over with the other's code. A wrong code is
       * counted against the badge's shift as at a counter; what the take-over would refuse is said at the read.
       */
      it('the driver handing over reads the badge first: who it is, nothing kept until they say it is them, then that driver alone takes over', () => {
        const { f, amos, b, baraka, aboard, amosCode } = brokenWithLoads('KVC 980T', 'KVC 981T');
        const here = { lat: -1.33, lng: 36.87, accuracyM: 10, fixAt: new Date().toISOString() };
        // Read, not yet said to be them: who it is, and nothing kept.
        const seen = breakdowns.readTakersBadge(amos.did, { pass: fleet.handoverQrFor(baraka.did)! });
        expect(seen).toEqual({ badgeId: baraka.badgeId, takerDid: baraka.did, name: baraka.displayName, plate: 'KVC 981T' });
        expect(() => breakdowns.takeOverByPass(b.breakdownId, baraka.did, { pass: amosCode, position: here })).toThrow(/reads your badge first/);
        // Typed, the badge and its six digits do as the scan does.
        const said = breakdowns.readTakersBadge(amos.did, { pass: fleet.handoverPassFor(baraka.did)!, confirmed: true });
        expect(said).toMatchObject({ takerDid: baraka.did, readAt: expect.any(String) });
        // Another driver of the fleet, out too, whose badge was not read: refused, with no try at the code.
        const other = aDriver(f.did);
        seq += 1;
        fleet.couple(other.did, vehicles.register({ plate: 'KVC 982T', vehicleClass: 'truck', truckSubtype: 'flatbed', capacityKg: 8000, ownerName: 'X', equipment: ['TLT', 'FLT'], baseFee: 10, pricePerKm: 0.5, minMultiplier: 0.8, maxMultiplier: 1.5, managerDid: f.did } as never).vehicleId);
        expect(() => breakdowns.takeOverByPass(b.breakdownId, other.did, { pass: amosCode, position: here })).toThrow(/reads your badge first/);
        expect(breakdowns.takeOverByPass(b.breakdownId, baraka.did, { pass: amosCode, position: here })).toMatchObject({ fromPlate: 'KVC 980T', toPlate: 'KVC 981T' });
        expect(dispatch.requireFreightPublic(aboard.freightId).claimedBy).toBe(baraka.did);
        // Nothing left of theirs: nothing to read a badge for.
        expect(() => breakdowns.readTakersBadge(amos.did, { pass: fleet.handoverQrFor(other.did)! })).toThrow('Nothing you carry waits to be handed over: that is for loads aboard a vehicle reported broken down');
      });

      it('a badge read more than fifteen minutes ago, or another driver’s read since, no longer lets them take over', () => {
        const { amos, b, baraka, amosCode } = brokenWithLoads('KVC 983T', 'KVC 984T');
        const t0 = Date.now();
        readBy(amos, baraka, t0);
        const late = t0 + 16 * 60_000;
        const there = { lat: -1.33, lng: 36.87, accuracyM: 10, fixAt: new Date(late).toISOString() };
        expect(() => breakdowns.takeOverByPass(b.breakdownId, baraka.did, { pass: amosCode, position: there }, late)).toThrow(/reads your badge first/);
        // Read again: taken over.
        readBy(amos, baraka, late);
        expect(breakdowns.takeOverByPass(b.breakdownId, baraka.did, { pass: amosCode, position: there }, late)).toMatchObject({ toPlate: 'KVC 984T' });
      });

      it('the read refuses their own badge, a wrong code counted as at a counter, and what the take-over would refuse — keeping nothing', () => {
        const { amos, b, baraka, amosCode } = brokenWithLoads('KVC 985T', 'KVC 979T', 3000);
        // Their own badge: never tried, never counted.
        expect(() => breakdowns.readTakersBadge(amos.did, { pass: fleet.handoverQrFor(amos.did)! })).toThrow('That is your own badge: scan the badge on the phone of the driver taking the loads over');
        expect(() => breakdowns.readTakersBadge(amos.did, { pass: '  ' })).toThrow(/Scan the badge on the other driver’s phone/);
        // No room for 4,000 kg: said to the driver handing over, before anybody is told it is them.
        expect(() => breakdowns.readTakersBadge(amos.did, { pass: fleet.handoverQrFor(baraka.did)!, confirmed: true })).toThrow('KVC 979T has room for 3,000 kg — the loads weigh 4,000 kg');
        expect(() => breakdowns.takeOverByPass(b.breakdownId, baraka.did, { pass: amosCode })).toThrow('KVC 979T has room for 3,000 kg');
        // Five wrong codes on the other driver's badge give their shift a new code, as five at a counter do.
        const pass = fleet.handoverPassFor(baraka.did)!;
        const code = pass.slice(-6);
        const wrongs = [3, 4, 5, 6, 7].map((d) => [...code].map((c) => String((Number(c) + d) % 10)).join(''));
        for (const w of wrongs) expect(() => breakdowns.readTakersBadge(amos.did, { pass: `${pass.slice(0, -6)}${w}` })).toThrow(/code/i);
        expect(fleet.handoverPassFor(baraka.did)).not.toBe(pass);
      });

      it('a run that has left goes on in the truck that took its goods over, driven by the driver who came for them', () => {
        const { f, truck, amos, who } = outOnTheRoad('KVC 992T');
        const line = corridors.publish(corridors.proposeLine({ managerDid: f.did, company: f.companyName, name: 'Nairobi–Mombasa', originZone: 'Nairobi', destZone: 'Mombasa', vehicleType: 'truck' }).corridorId, 'did:glos:network-staff');
        const run = departures.declare({ managerDid: f.did, corridorId: line.corridorId, vehicleId: truck.vehicleId, leavesAt: new Date(Date.now() + 3_600_000).toISOString(), capacityKg: 6000, capacityM3: 40, basis: 'per_trip', amount: 450 });
        departures.book(run.departureId, { shipperDid: JENGA, description: 'Maize, 20 bags', weightKg: 1000 });
        departures.setStatus(run.departureId, 'departed', f.did);
        const b = breakdowns.report(truck.vehicleId, who, { cause: 'tyre', note: 'Two tyres gone near Mtito Andei' });
        expect(b.aboard).toEqual([expect.objectContaining({ kind: 'booking', label: 'Maize, 20 bags', state: 'aboard', departureId: run.departureId, shipperTold: true })]);
        seq += 1;
        const rescue = vehicles.register({ plate: 'KVC 993T', vehicleClass: 'truck', truckSubtype: 'flatbed', capacityKg: 8000, ownerName: 'X', equipment: ['TLT', 'FLT'], baseFee: 10, pricePerKm: 0.5, minMultiplier: 0.8, maxMultiplier: 1.5, managerDid: f.did } as never);
        const baraka = aDriver(f.did);
        fleet.couple(baraka.did, rescue.vehicleId);
        // Nobody said where it broke down: the pass's QR code, scanned off the other driver's phone.
        readBy(amos, baraka);
        breakdowns.takeOverByPass(b.breakdownId, baraka.did, { pass: fleet.handoverQrFor(amos.did)! });
        expect(departures.require(run.departureId)).toMatchObject({ status: 'departed', vehicleId: rescue.vehicleId, plate: 'KVC 993T', driverDid: baraka.did, driverName: baraka.displayName });
        expect(departures.require(run.departureId).reloads).toEqual([expect.objectContaining({ fromPlate: 'KVC 992T', toPlate: 'KVC 993T', toDriverName: baraka.displayName, breakdownId: b.breakdownId, proof: 'pass' })]);
        // The booking's note: taken over in the truck that broke down, the reload in box 18.
        const run2 = departures.require(run.departureId);
        const runNote = runNotes.build(run2, run2.bookings[0]);
        expect(runNote.carrier).toMatchObject({ plate: 'KVC 992T' });
        expect(runNote.reservations).toEqual([expect.stringMatching(/^Reloaded .+ onto KVC 993T .+ after KVC 992T broke down: handed over at the vehicle/)]);
        expect(breakdowns.of(truck.vehicleId)[0].handovers).toEqual([expect.objectContaining({ toPlate: 'KVC 993T', loads: ['Maize, 20 bags'] })]);
        expect(moved[0].tell).toEqual([expect.objectContaining({ shipperDid: JENGA, kind: 'booking', label: 'Maize, 20 bags' })]);
      });
    });

    it('is the owning fleet’s to see: on the vehicle’s sheet, and on the fleet’s list of what is broken down now', () => {
      const { f, truck, who } = outOnTheRoad('KVC 985T');
      breakdowns.report(truck.vehicleId, who, { cause: 'accident', note: 'Hit by a matatu, nobody hurt' });
      expect(care.view(truck.vehicleId).breakdowns).toHaveLength(1);
      expect(breakdowns.openForFleet(f.did).map((b) => b.plate)).toEqual(['KVC 985T']);
      expect(breakdowns.openForFleet(aFleet('Pwani Haulage').did)).toEqual([]);
    });
  });

  describe('the daily check, and defects', () => {
    const allOk = (vehicleClass: keyof typeof CHECKLIST) => CHECKLIST[vehicleClass].map((c) => ({ item: c.item, ok: true }));
    let told: Array<{ fleetDid?: string; plate: string; defect: { item: string; safety: boolean } }>;
    beforeEach(() => {
      told = [];
      bus.subscribe<{ fleetDid?: string; plate: string; defect: { item: string; safety: boolean } }>(GlosEvent.Pudo.VehicleDefectReported, (e) => {
        told.push(e.payload);
      });
    });

    it('asks a truck about its brakes, tyres and lights, and the rest; says who checked it today', () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KVC 800T');
      const amos = aDriver(f.did);
      const sheet = care.checkSheet(amos.did, { vehicleQr: truck.qr });
      expect(sheet).toMatchObject({ vehicleId: truck.vehicleId, plate: 'KVC 800T', vehicleClass: 'truck', required: false });
      expect(sheet.items.filter((i) => i.safety).map((i) => i.item)).toEqual(['tyres', 'brakes', 'lights']);
      expect(sheet).not.toHaveProperty('checkedTodayBy');
      const result = care.submitCheck(amos.did, { vehicleId: truck.vehicleId }, allOk('truck'));
      expect(result).toMatchObject({ clean: true, found: [], alreadyOpen: [], usable: true });
      expect(care.checkSheet(amos.did, { vehicleId: truck.vehicleId }).checkedTodayBy).toBe(amos.displayName);
      expect(care.view(truck.vehicleId)).toMatchObject({ lastCheckBy: amos.displayName, lastCheckClean: true });
    });

    it('takes a vehicle off the road for a safety problem found at the check, tells its office, and not for a minor one', async () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KVC 810T');
      const amos = aDriver(f.did);
      const answers = allOk('truck').map((a) => (a.item === 'brakes' ? { ...a, ok: false, note: 'pulling left' } : a.item === 'mirrors' ? { ...a, ok: false, note: 'cracked' } : a));
      const result = care.submitCheck(amos.did, { vehicleId: truck.vehicleId }, answers);
      expect(result.clean).toBe(false);
      expect(result.found.map((d) => [d.item, d.safety])).toEqual([
        ['brakes', true],
        ['mirrors', false],
      ]);
      expect(result.usable).toBe(false);
      expect(result.offRoad).toEqual([expect.stringMatching(new RegExp(`^Brakes reported unsafe by ${amos.displayName} on .*: pulling left$`))]);
      expect(() => fleet.couple(amos.did, truck.vehicleId)).toThrow(/KVC 810T is off the road: Brakes reported unsafe/);
      await new Promise((r) => setImmediate(r));
      expect(told.map((t) => [t.fleetDid, t.plate, t.defect.item, t.defect.safety])).toEqual([
        [f.did, 'KVC 810T', 'brakes', true],
        [f.did, 'KVC 810T', 'mirrors', false],
      ]);
      // A second check the next morning finds the same brakes: not reported twice.
      const again = care.submitCheck(amos.did, { vehicleId: truck.vehicleId }, answers, Date.now() + DAY);
      expect(again.found).toEqual([]);
      expect(again.alreadyOpen.map((d) => d.item)).toEqual(['brakes', 'mirrors']);
    });

    it('is refused whole when an item is missing or twice, a problem says nothing, or the vehicle is not theirs to drive', () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KVC 820T');
      const amos = aDriver(f.did);
      const other = aDriver(aFleet('Pwani Haulage').did);
      const answers = allOk('truck');
      expect(() => care.submitCheck(amos.did, { vehicleId: truck.vehicleId }, answers.slice(1))).toThrow(/Answer every item: tyres is not answered/);
      expect(() => care.submitCheck(amos.did, { vehicleId: truck.vehicleId }, [...answers, answers[0]])).toThrow(/Tyres is answered twice/);
      expect(() => care.submitCheck(amos.did, { vehicleId: truck.vehicleId }, [...answers.slice(0, -1), { item: 'chain', ok: true }])).toThrow(/A truck is not checked for chain/);
      expect(() => care.submitCheck(amos.did, { vehicleId: truck.vehicleId }, answers.map((a) => (a.item === 'lights' ? { ...a, ok: false } : a)))).toThrow(/Say what is wrong with the lights, or add a photo/);
      expect(() => care.submitCheck(other.did, { vehicleId: truck.vehicleId }, answers)).toThrow(/KVC 820T is not a vehicle you drive/);
      expect(() => care.submitCheck(amos.did, { vehicleQr: 'NO-SUCH-QR' }, answers)).toThrow(/No vehicle has that QR/);
      expect(care.view(truck.vehicleId)).not.toHaveProperty('lastCheckBy');
      expect(told).toEqual([]);
    });

    it('takes a defect reported later off the road only when the driver says it is not safe — and not twice', () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KVC 830T');
      const amos = aDriver(f.did);
      const minor = care.reportDefect(truck.vehicleId, { by: amos.displayName, byDid: amos.did }, { item: 'horn', note: 'quiet', safe: true });
      expect(minor).toMatchObject({ item: 'horn', safety: false, found: 'report', status: 'open' });
      expect(vehicles.isUsable(truck.vehicleId)).toBe(true);
      care.reportDefect(truck.vehicleId, { by: amos.displayName, byDid: amos.did }, { item: 'other', note: 'steering shakes at speed', safe: false });
      expect(vehicles.offRoadReasons(truck.vehicleId)).toEqual([expect.stringMatching(/^Something else reported unsafe by .*: steering shakes at speed$/)]);
      expect(() => care.reportDefect(truck.vehicleId, { by: 'Grace' }, { item: 'horn', note: 'still quiet', safe: true })).toThrow(/Horn on KVC 830T is already reported/);
      expect(() => care.reportDefect(truck.vehicleId, { by: 'Grace' }, { item: 'body', note: '  ', safe: true })).toThrow(/Say what is wrong/);
    });

    it('is back on the road when the office says fixed, or safe to drive as it is — each with its reason — and the driver is told', async () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KVC 840T');
      const amos = aDriver(f.did);
      const decided: Array<{ defect: { status: string; decisionNote?: string; reportedByDid?: string } }> = [];
      bus.subscribe<{ defect: { status: string; decisionNote?: string; reportedByDid?: string } }>(GlosEvent.Pudo.VehicleDefectDecided, (e) => {
        decided.push(e.payload);
      });
      const brakes = care.reportDefect(truck.vehicleId, { by: amos.displayName, byDid: amos.did }, { item: 'brakes', note: 'pulling left', safe: false });
      const tyre = care.reportDefect(truck.vehicleId, { by: amos.displayName, byDid: amos.did }, { item: 'tyres', note: 'worn front left', safe: false });
      expect(() => care.decideDefect(truck.vehicleId, brakes.defectId, 'fixed', ' ', 'Amina')).toThrow(/Say what was done/);
      expect(() => care.decideDefect(truck.vehicleId, tyre.defectId, 'cleared', '', 'Amina')).toThrow(/Say why it is safe to drive as it is/);
      care.decideDefect(truck.vehicleId, brakes.defectId, 'fixed', 'New pads at Ngong Road workshop', 'Amina');
      expect(vehicles.isUsable(truck.vehicleId)).toBe(false); // the tyre still
      const view = care.decideDefect(truck.vehicleId, tyre.defectId, 'cleared', 'Within the legal tread; replaced at the next service', 'Amina');
      expect(view.usable).toBe(true);
      expect(view.defects).toEqual([]);
      expect(view.decided.map((d) => [d.item, d.status, d.decidedBy])).toEqual([
        ['tyres', 'cleared', 'Amina'],
        ['brakes', 'fixed', 'Amina'],
      ]);
      expect(() => care.decideDefect(truck.vehicleId, brakes.defectId, 'fixed', 'again', 'Amina')).toThrow(/already been decided/);
      await new Promise((r) => setImmediate(r));
      expect(decided.map((d) => [d.defect.status, d.defect.reportedByDid])).toEqual([
        ['fixed', amos.did],
        ['cleared', amos.did],
      ]);
    });

    it('refuses a shift in an unchecked vehicle only where the fleet asks for a check, and not once it is checked today', () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KVC 850T');
      const amos = aDriver(f.did);
      expect(care.checkBlocker(truck.vehicleId)).toBeUndefined();
      expect(care.setSettings(f.did, { requireDailyCheck: true })).toEqual({ requireDailyCheck: true, serviceOverdue: 'warn', stickerStarts: true });
      expect(care.checkBlocker(truck.vehicleId)).toBe('Check KVC 850T first: Kilima Logistics asks for a daily check before a shift');
      expect(care.checkSheet(amos.did, { vehicleId: truck.vehicleId }).required).toBe(true);
      care.submitCheck(amos.did, { vehicleId: truck.vehicleId }, allOk('truck'));
      expect(care.checkBlocker(truck.vehicleId)).toBeUndefined();
      // Tomorrow is another day.
      expect(care.checkBlocker(truck.vehicleId, Date.now() + DAY)).toMatch(/^Check KVC 850T first/);
      // Another fleet's rule is not this one's.
      expect(care.settingsOf(aFleet('Pwani Haulage').did)).toEqual({ requireDailyCheck: false, serviceOverdue: 'warn', stickerStarts: true });
    });

    it('lets an office turn off the bell for a shift started by a sticker off a driver’s list, and keeps its other rules as they were', () => {
      const f = aFleet();
      expect(care.hearsStickerStarts(f.did)).toBe(true);
      care.setSettings(f.did, { requireDailyCheck: true });
      expect(care.setSettings(f.did, { stickerStarts: false })).toEqual({ requireDailyCheck: true, serviceOverdue: 'warn', stickerStarts: false });
      expect(care.hearsStickerStarts(f.did)).toBe(false);
      // Another rule changed later leaves it off; only the office turns it on again.
      expect(care.setSettings(f.did, { serviceOverdue: 'off_road' }).stickerStarts).toBe(false);
      expect(care.hearsStickerStarts(f.did)).toBe(false);
      care.setSettings(f.did, { stickerStarts: true });
      expect(care.hearsStickerStarts(f.did)).toBe(true);
      // Another fleet hears as before.
      expect(care.hearsStickerStarts(aFleet('Pwani Haulage').did)).toBe(true);
    });

    it('keeps a photo only when it is the driver’s own, and makes it the vehicle’s: no longer theirs to delete', () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KVC 860T');
      const amos = aDriver(f.did);
      const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      const theirs = media.upload({ ownerDid: amos.did, kind: 'defect', dataUrl: png });
      const someoneElses = media.upload({ ownerDid: 'did:glos:somebody', kind: 'defect', dataUrl: png });
      expect(() => care.reportDefect(truck.vehicleId, { by: amos.displayName, byDid: amos.did }, { item: 'body', note: 'dent', photoRef: someoneElses.mediaId, safe: true })).toThrow(/not one you took/);
      const d = care.reportDefect(truck.vehicleId, { by: amos.displayName, byDid: amos.did }, { item: 'body', note: 'dent in the left door', photoRef: theirs.mediaId, safe: true });
      expect(d).toMatchObject({ hasPhoto: true });
      expect(d).not.toHaveProperty('photoRef');
      expect(care.defectPhoto(truck.vehicleId, d.defectId, 'full').contentType).toBe('image/png');
      expect(() => care.defectPhoto(truck.vehicleId, 'dft_nope', 'full')).toThrow(/No photograph/);
      expect(() => media.removeByOwner(theirs.mediaId, amos.did)).toThrow(/kept as evidence/);
    });
  });
});
