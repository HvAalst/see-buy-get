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
import { GlosEvent } from '../../foundation/events/glos-events';
import { PayoutService } from '../../foundation/payouts/payout.service';
import { SandboxPayoutRail } from '../../foundation/payouts/sandbox-rail.adapter';
import { PAYOUT_RAIL } from '../../foundation/payouts/payout.types';
import type { ContractRef } from './carriage-contract.types';

import { FleetPlanService } from './fleet-plan.service';
import { ROUTER as ROUTER_TOKEN, type Router } from './router';
import { clockAt } from './fleet-clock';

import { FleetSiteService } from './fleet-site.service';
import { FleetUseService } from './fleet-use.service';
import { VehicleCareService } from './vehicle-care.service';
import { VehicleBreakdownService } from './vehicle-breakdown.service';
import { requiredLoadKeys, requiredUnloadKeys } from './heavy-cargo';
import { FleetRosterService } from './fleet-roster.service';
import { SiteService } from './site.service';
import { CarriageContractService } from './carriage-contract.service';
import { shipperWhy } from './dispatch.types';
import { evidencePhotos } from '../../../test/content-photo';
const DAY = 86_400_000;

/**
 * A FLEET'S SITES — and the day's plan from each of them. On the real vehicles, drivers, roster and plan.
 */
describe('a fleet’s sites', () => {
  let vehicles: VehicleService;
  let drivers: DriverService;
  let managers: FleetManagerService;
  let dispatch: DispatchService;
  let fleet: FleetService;
  let sites: FleetSiteService;
  let roster: FleetRosterService;
  let plans: FleetPlanService;
  let care: VehicleCareService;
  let breakdowns: VehicleBreakdownService;
  let use: FleetUseService;
  let places: SiteService;
  let contracts: CarriageContractService;
  let entities: EntityService;
  let bus: EventBus;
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
          EntityService, PresenceService, BooksService, FxService, SiteService,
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
    dispatch = moduleRef.get(DispatchService);
    fleet = moduleRef.get(FleetService);
    bus = moduleRef.get(EventBus);
    sites = new FleetSiteService(managers, vehicles, drivers);
    roster = new FleetRosterService(drivers, managers, bus, sites);
    // 2026-12-25 — the places the dispatch service reads a door's receiving hours from are these same ones.
    places = moduleRef.get(SiteService);
    contracts = new CarriageContractService();
    entities = moduleRef.get(EntityService);
    plans = new FleetPlanService(dispatch, vehicles, drivers, managers, moduleRef.get<Router>(ROUTER_TOKEN), fleet, bus, undefined, roster, sites, places, contracts, entities);
    breakdowns = new VehicleBreakdownService(vehicles, managers, fleet, drivers, dispatch, moduleRef.get(DepartureService), moduleRef.get(MediaService), bus);
    care = new VehicleCareService(vehicles, managers, fleet, drivers, moduleRef.get(MediaService), bus, breakdowns);
    use = new FleetUseService(managers, vehicles, fleet, dispatch, moduleRef.get(DepartureService), sites, care, breakdowns);
  });

  const dayPlus = (n: number, from = Date.now()) => clockAt(from + n * DAY, 'Africa/Nairobi').day;
  const NAIROBI = { lat: -1.2, lng: 36.8 };
  const MOMBASA = { lat: -4.04, lng: 39.66 };

  function aFleet(name = 'Kilima Logistics') {
    seq += 1;
    const m = managers.register({
      companyName: name, contactPhone: `+25480050${seq}0`, ownerFullName: 'O O', ownerNationalId: `MGR-ST-${seq}`, location: NAIROBI, depotAddress: 'Enterprise Road, Nairobi',
      requirements: { businessRegistrationNo: `BRN-ST-${seq}`, transportOperatorLicence: `TOL-ST-${seq}`, taxId: `TAX-ST-${seq}` },
    } as never);
    managers.submitKyc(m.did, { businessRegCertRef: 'reg.pdf', operatorLicenceRef: 'lic.pdf', ownerIdRef: 'id.pdf', proofOfAddressRef: 'addr.pdf' });
    managers.decideKyc(m.did, true);
    managers.recordBond(m.did);
    return managers.get(m.did);
  }
  function aDriver(managerDid: string) {
    seq += 1;
    const d = drivers.register({
      displayName: `Driver ${seq}`, fullName: `D ${seq}`, nationalId: `ID-ST-${seq}`, mobile: `+2547850${seq}00`,
      licenceClasses: ['truck'], licenceNumber: `L-ST-${seq}`, licenceExpiresAt: new Date(Date.now() + 365 * DAY).toISOString(), criminalRecordClear: true, managerDid,
    });
    drivers.submitKyc(d.did, { idCopyRef: 'i', licenceCopyRef: 'l' });
    drivers.decideKyc(d.did, true);
    return drivers.get(d.did);
  }
  function aTruck(managerDid: string, plate: string) {
    seq += 1;
    return vehicles.register({ plate, vehicleClass: 'truck', truckSubtype: 'flatbed', capacityKg: 8000, ownerName: 'X', equipment: ['TLT', 'FLT'], baseFee: 10, pricePerKm: 0.5, minMultiplier: 0.8, maxMultiplier: 1.5, managerDid } as never);
  }
  const contractOf = (f: { did: string; companyName: string }): ContractRef => ({ contractId: 'ctr_st', fleetDid: f.did, fleetName: f.companyName, shipperName: 'Jenga Bricks' });
  function anOrder(f: { did: string; companyName: string }, day: string, near: { lat: number; lng: number }) {
    seq += 1;
    return dispatch.registerFreight({
      description: `Bricks ${seq}`, pickupLocation: { lat: near.lat - 0.05, lng: near.lng + 0.03 }, pickupLabel: 'Yard', destLabel: `Site ${seq}`, destLocation: { lat: near.lat + 0.03, lng: near.lng + 0.06 },
      weightKg: 2000, packaging: 'palletised', postedByDid: f.did, postedByName: 'Amina', contract: contractOf(f), deliverOn: day, orderRef: `ST-${seq}`,
    });
  }

  describe('the sites themselves', () => {
    it('starts with the depot the fleet signed up with; the office adds sites, changes them, and closes one nobody works from', () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KST 100T');
      expect(sites.view(f.did).sites).toEqual([expect.objectContaining({ siteId: 'depot', name: 'Depot', address: 'Enterprise Road, Nairobi', main: true, shifts: [], vehicles: 1, drivers: 0 })]);
      // How many load there at once is the office's to say: nobody said, nothing is counted.
      expect(sites.view(f.did).sites[0]).not.toHaveProperty('loadingBays');
      // A site is a name and a point on the map.
      expect(() => sites.add(f.did, { name: 'Mombasa yard' }, 'Amina')).toThrow('Put the site on the map: a plan measures from where it is');
      expect(() => sites.add(f.did, { name: '  ', ...MOMBASA }, 'Amina')).toThrow('Name the site');
      const two = sites.add(f.did, { name: 'Mombasa yard', ...MOMBASA, loadingBays: 3, hours: { mon: { open: '06:00', close: '18:00' }, sun: null } }, 'Amina');
      const mombasa = two.sites.find((s) => s.name === 'Mombasa yard')!;
      expect(mombasa).toMatchObject({ main: false, loadingBays: 3, location: MOMBASA, hours: { mon: { open: '06:00', close: '18:00' }, sun: null } });
      expect(() => sites.add(f.did, { name: 'mombasa YARD', ...MOMBASA }, 'Amina')).toThrow('There is already a site called mombasa YARD');
      expect(() => sites.update(f.did, mombasa.siteId, { hours: { tue: { open: '18:00', close: '06:00' } } }, 'Amina')).toThrow('On tue the site closes before it opens');
      // The depot is renamed like any other site, and stays the main one.
      expect(sites.update(f.did, 'depot', { name: 'Nairobi depot' }, 'Amina').sites[0]).toMatchObject({ siteId: 'depot', name: 'Nairobi depot', main: true });
      // Nobody's home quietly becomes somewhere else: a site is closed only when nobody works from it.
      sites.setHome(f.did, 'vehicle', truck.vehicleId, mombasa.siteId, 'Amina');
      expect(() => sites.close(f.did, mombasa.siteId, 'Amina')).toThrow('Move 1 vehicle to another site before closing Mombasa yard');
      sites.setHome(f.did, 'vehicle', truck.vehicleId, 'depot', 'Amina');
      expect(sites.close(f.did, mombasa.siteId, 'Amina').sites.map((s) => s.name)).toEqual(['Nairobi depot']);
      expect(() => sites.close(f.did, 'depot', 'Amina')).toThrow('This is the fleet’s only site: add another before closing it');
    });

    it('keeps another fleet’s vehicles and drivers out, and a site that is not open', () => {
      const f = aFleet();
      const other = aFleet('Pwani Haulage');
      const theirs = aTruck(other.did, 'KST 200T');
      const two = sites.add(f.did, { name: 'Mombasa yard', ...MOMBASA }, 'Amina');
      const mombasa = two.sites[1].siteId;
      expect(() => sites.setHome(f.did, 'vehicle', theirs.vehicleId, mombasa, 'Amina')).toThrow('KST 200T is not one of this fleet’s vehicles');
      expect(() => sites.setHome(f.did, 'driver', aDriver(other.did).did, mombasa, 'Amina')).toThrow('That driver is not in this fleet');
      expect(() => sites.setHome(f.did, 'vehicle', aTruck(f.did, 'KST 201T').vehicleId, 'site_nope', 'Amina')).toThrow('No such open site of this fleet');
    });
  });

  describe('the plan from every site', () => {
    /** A fleet in Nairobi and Mombasa, a truck and a driver at each, and an order near each. */
    function twoCities() {
      const f = aFleet();
      const mombasa = sites.add(f.did, { name: 'Mombasa yard', ...MOMBASA }, 'Amina').sites[1].siteId;
      const nbi = aTruck(f.did, 'KST 300T');
      const msa = aTruck(f.did, 'KST 301T');
      sites.setHome(f.did, 'vehicle', msa.vehicleId, mombasa, 'Amina');
      const wanjiru = aDriver(f.did);
      const baraka = aDriver(f.did);
      sites.setHome(f.did, 'driver', baraka.did, mombasa, 'Amina');
      const nbiOrder = anOrder(f, dayPlus(1), NAIROBI);
      const msaOrder = anOrder(f, dayPlus(1), MOMBASA);
      return { f, mombasa, nbi, msa, wanjiru, baraka, nbiOrder, msaOrder };
    }

    it('starts each truck from the site it works from', () => {
      const { f, mombasa, nbi, msa, nbiOrder, msaOrder } = twoCities();
      const plan = plans.propose(f.did, { day: dayPlus(1) });
      const nbiRoute = plan.routes.find((r) => r.vehicleId === nbi.vehicleId)!;
      const msaRoute = plan.routes.find((r) => r.vehicleId === msa.vehicleId)!;
      expect(nbiRoute).toMatchObject({ siteId: 'depot', siteName: 'Depot' });
      expect(msaRoute).toMatchObject({ siteId: mombasa, siteName: 'Mombasa yard' });
      expect(nbiRoute.trips[0].stops.map((s) => s.code)).toEqual([nbiOrder.code]);
      expect(msaRoute.trips[0].stops.map((s) => s.code)).toEqual([msaOrder.code]);
      // From its own yard: a few kilometres to the collection, not the 450 from Nairobi.
      expect(msaRoute.trips[0].emptyKm).toBeLessThan(20);
      expect(plan.sites).toEqual([
        { siteId: 'depot', name: 'Depot', trucksAvailable: 1, trucksUsed: 1, drivers: 1, loadings: 0, bayWaits: 0, afterClose: 0 },
        { siteId: mombasa, name: 'Mombasa yard', trucksAvailable: 1, trucksUsed: 1, drivers: 1, loadings: 0, bayWaits: 0, afterClose: 0 },
      ]);
    });

    it('sends no more trucks out of a site than drivers start there — and the roster says where a driver starts for a day', () => {
      const { f, mombasa, msa, wanjiru, baraka, nbiOrder, msaOrder } = twoCities();
      // Only Wanjiru drives that day, from Nairobi: Mombasa's truck has nobody, and its order says why.
      roster.set(f.did, dayPlus(1), [wanjiru.did], 'Amina');
      let plan = plans.propose(f.did, { day: dayPlus(1) });
      expect(plan.unplanned).toEqual([expect.objectContaining({ code: msaOrder.code, reason: 'no_driver' })]);
      expect(plan.sites!.find((s) => s.siteId === mombasa)).toMatchObject({ drivers: 0, trucksUsed: 0 });
      // That day she starts in Mombasa instead: Mombasa's truck goes out, and now Nairobi's order waits for a driver.
      const view = roster.set(f.did, dayPlus(1), [wanjiru.did], 'Amina', Date.now(), [{ driverDid: wanjiru.did, siteId: mombasa }]);
      expect(view.list.find((d) => d.driverDid === wanjiru.did)).toMatchObject({ rostered: true, siteId: mombasa, homeSiteId: 'depot' });
      expect(view.list.find((d) => d.driverDid === baraka.did)).toMatchObject({ rostered: false, siteId: mombasa, homeSiteId: mombasa });
      plan = plans.propose(f.did, { day: dayPlus(1) });
      expect(plan.routes.map((r) => r.vehicleId)).toEqual([msa.vehicleId]);
      expect(plan.unplanned).toEqual([expect.objectContaining({ code: nbiOrder.code, reason: 'no_driver' })]);
      // A start at a site that is not the fleet's, or for a driver who is not on the day: refused, and nothing kept.
      expect(() => roster.set(f.did, dayPlus(1), [wanjiru.did], 'Amina', Date.now(), [{ driverDid: wanjiru.did, siteId: 'site_nope' }])).toThrow('A start names a site that is not one of this fleet’s open sites');
      expect(() => roster.set(f.did, dayPlus(1), [wanjiru.did], 'Amina', Date.now(), [{ driverDid: baraka.did, siteId: mombasa }])).toThrow('A start is given for a driver who is not on the day');
      expect(roster.view(f.did, dayPlus(1)).list.find((d) => d.driverDid === wanjiru.did)!.siteId).toBe(mombasa);
    });

    it('says when a site is short of trucks while another has one standing — and which would carry what was left there; the office moves it', () => {
      const f = aFleet();
      const mombasa = sites.add(f.did, { name: 'Mombasa yard', ...MOMBASA }, 'Amina').sites[1].siteId;
      const msa = aTruck(f.did, 'KST 401T');
      sites.setHome(f.did, 'vehicle', msa.vehicleId, mombasa, 'Amina');
      // In Nairobi one truck has a short job of its own; the other stands in the depot all day.
      const busy = aTruck(f.did, 'KST 400T');
      const spare = aTruck(f.did, 'KST 402T');
      const baraka = aDriver(f.did);
      sites.setHome(f.did, 'driver', baraka.did, mombasa, 'Amina');
      const wanjiru = aDriver(f.did);
      const otieno = aDriver(f.did);
      anOrder(f, dayPlus(1), NAIROBI);
      // Two full loads collected in Mombasa, on a day too short for one truck to take both, and far too short to come from Nairobi.
      for (const i of [0, 1]) {
        seq += 1;
        dispatch.registerFreight({
          description: `Cement ${seq}`, pickupLocation: { lat: MOMBASA.lat + 0.01, lng: MOMBASA.lng }, pickupLabel: 'Port yard', destLabel: `Site ${seq}`, destLocation: { lat: MOMBASA.lat + 0.28, lng: MOMBASA.lng - i * 0.05 },
          weightKg: 7000, packaging: 'palletised', postedByDid: f.did, postedByName: 'Amina', contract: contractOf(f), deliverOn: dayPlus(1), orderRef: `LEND-${seq}`,
        });
      }
      // Nobody starts in Mombasa that day: its own truck stands for want of a driver. Short of a driver, not of a truck.
      roster.set(f.did, dayPlus(1), [wanjiru.did, otieno.did], 'Amina');
      let plan = plans.propose(f.did, { day: dayPlus(1), dayHours: 4 });
      expect(plan.unplanned.map((u) => u.reason)).toEqual(['no_driver', 'no_driver']);
      expect(plan).not.toHaveProperty('lend');
      // Baraka starts there: one load goes, and the other has no truck in Mombasa — but one stands in Nairobi.
      roster.set(f.did, dayPlus(1), [baraka.did, wanjiru.did], 'Amina');
      plan = plans.propose(f.did, { day: dayPlus(1), dayHours: 4 });
      expect(plan.routes.map((r) => r.vehicleId).sort()).toEqual([msa.vehicleId, busy.vehicleId].sort());
      expect(plan.unplanned).toHaveLength(1);
      // The one out on its Nairobi job is not offered: only the one standing.
      expect(plan.lend).toEqual([{ siteId: mombasa, siteName: 'Mombasa yard', orders: 1, weightKg: 7000, trucks: [{ vehicleId: spare.vehicleId, plate: 'KST 402T', fromSiteId: 'depot', fromSiteName: 'Depot' }] }]);
      // Said, never done: the truck still works from the depot until the office moves it.
      expect(sites.view(f.did).vehicles.find((v) => v.id === spare.vehicleId)!.siteId).toBe('depot');
      // The office moves it, and has Wanjiru start in Mombasa that day: both loads go, and nobody is short.
      sites.setHome(f.did, 'vehicle', spare.vehicleId, mombasa, 'Amina');
      roster.set(f.did, dayPlus(1), [baraka.did, wanjiru.did, otieno.did], 'Amina', Date.now(), [{ driverDid: otieno.did, siteId: mombasa }]);
      plan = plans.propose(f.did, { day: dayPlus(1), dayHours: 4 });
      expect(plan.unplanned).toEqual([]);
      expect(plan).not.toHaveProperty('lend');
    });
  });

  describe('shifts at a site', () => {
    /** An order collected at its own yard and taken 30 km off: a trip of its own, a couple of hours of a truck's day. */
    function farOrder(f: { did: string; companyName: string }, day: string, i: number) {
      seq += 1;
      const pickup = { lat: -1.2 + i * 0.03, lng: 36.8 + i * 0.03 };
      return dispatch.registerFreight({
        description: `Bricks ${seq}`, pickupLocation: pickup, pickupLabel: `Yard ${i}`, destLabel: `Site ${seq}`, destLocation: { lat: pickup.lat - 0.27, lng: pickup.lng },
        weightKg: 2000, packaging: 'palletised', postedByDid: f.did, postedByName: 'Amina', contract: contractOf(f), deliverOn: day, orderRef: `SH-${seq}`,
      });
    }
    /** A fleet whose depot works an early and a late shift, one truck, and enough far orders to need both. */
    function twoShifts(late = '13:00') {
      const f = aFleet();
      const v = sites.update(f.did, 'depot', { shifts: [{ name: 'Early', start: '05:00', hours: 8 }, { name: 'Late', start: late, hours: 8 }] }, 'Amina');
      const [early, lateShift] = v.sites[0].shifts;
      const truck = aTruck(f.did, 'KST 500T');
      const wanjiru = aDriver(f.did);
      const baraka = aDriver(f.did);
      for (let i = 0; i < 6; i++) farOrder(f, dayPlus(1), i);
      return { f, early, late: lateShift, truck, wanjiru, baraka };
    }

    it('sends one truck out on two shifts with two drivers — numbered through as one day — and says what each shift needs', () => {
      const { f, early, late, truck, wanjiru, baraka } = twoShifts();
      roster.set(f.did, dayPlus(1), [wanjiru.did, baraka.did], 'Amina', Date.now(), [
        { driverDid: wanjiru.did, siteId: 'depot', shiftId: early.shiftId },
        { driverDid: baraka.did, siteId: 'depot', shiftId: late.shiftId },
      ]);
      const plan = plans.propose(f.did, { day: dayPlus(1) });
      const mine = plan.routes.filter((r) => r.vehicleId === truck.vehicleId);
      expect(mine.map((r) => [r.shiftName, r.leaves])).toEqual([
        ['Early', '05:00'],
        ['Late', '13:00'],
      ]);
      // Never on both at once: the early day is home by the time the late one leaves.
      expect(mine[0].home <= '13:00').toBe(true);
      // Its trips are one queue: numbered through both shifts, in the order they are driven.
      expect(mine.flatMap((r) => r.trips.map((t) => t.no))).toEqual(mine.flatMap((r) => r.trips).map((_, i) => i + 1));
      expect(plan.shifts).toEqual([
        { siteId: 'depot', siteName: 'Depot', shiftId: early.shiftId, shiftName: 'Early', start: '05:00', rostered: 1, needed: 1, trucksUsed: 1 },
        { siteId: 'depot', siteName: 'Depot', shiftId: late.shiftId, shiftName: 'Late', start: '13:00', rostered: 1, needed: 1, trucksUsed: 1 },
      ]);
      expect(plan.sites![0]).toMatchObject({ trucksUsed: 1, drivers: 2 });
    });

    it('says a shift needs a driver where nobody is rostered on it, and refuses a shift that is not the site’s', () => {
      const { f, early, wanjiru } = twoShifts();
      // Only the early shift is driven: what the late one would carry is left for want of a driver, and it says so.
      roster.set(f.did, dayPlus(1), [wanjiru.did], 'Amina', Date.now(), [{ driverDid: wanjiru.did, siteId: 'depot', shiftId: early.shiftId }]);
      const plan = plans.propose(f.did, { day: dayPlus(1) });
      expect(plan.routes.map((r) => r.shiftName)).toEqual(['Early']);
      expect(plan.unplanned.some((u) => u.reason === 'no_driver')).toBe(true);
      expect(plan.shifts!.find((s) => s.shiftName === 'Late')).toMatchObject({ rostered: 0, needed: 1, trucksUsed: 0 });
      expect(roster.view(f.did, dayPlus(1)).list.find((d) => d.driverDid === wanjiru.did)).toMatchObject({ siteId: 'depot', shiftId: early.shiftId });
      expect(() => roster.set(f.did, dayPlus(1), [wanjiru.did], 'Amina', Date.now(), [{ driverDid: wanjiru.did, siteId: 'depot', shiftId: 'shf_nope' }])).toThrow('A start names a shift that is not one of that site’s');
    });

    it('never has one vehicle out on two shifts that overlap', () => {
      const { f, early, late, truck, wanjiru, baraka } = twoShifts('10:00');
      roster.set(f.did, dayPlus(1), [wanjiru.did, baraka.did], 'Amina', Date.now(), [
        { driverDid: wanjiru.did, siteId: 'depot', shiftId: early.shiftId },
        { driverDid: baraka.did, siteId: 'depot', shiftId: late.shiftId },
      ]);
      const plan = plans.propose(f.did, { day: dayPlus(1) });
      expect(plan.routes.filter((r) => r.vehicleId === truck.vehicleId)).toHaveLength(1);
    });
  });

  describe('loading at the fleet’s own sites', () => {
    const EVERY_DAY = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, { open: '08:00', close: '18:00' }]));
    /** A full truckload collected at the fleet's own depot — a yard it keeps goods in — and taken 30 km off. */
    function fromTheDepot(f: { did: string; companyName: string }, day: string, i: number) {
      seq += 1;
      return dispatch.registerFreight({
        description: `Cement ${seq}`, pickupLocation: { ...NAIROBI }, pickupLabel: 'Our yard', destLabel: `Site ${seq}`, destLocation: { lat: NAIROBI.lat - 0.27, lng: NAIROBI.lng + i * 0.05 },
        weightKg: 7000, packaging: 'palletised', postedByDid: f.did, postedByName: 'Amina', contract: contractOf(f), deliverOn: day, orderRef: `LD-${seq}`,
      });
    }
    /** Three trucks and three drivers at a depot that opens at 08:00 with one bay, and a load each; a day too short for two. */
    function oneBay() {
      const f = aFleet();
      sites.update(f.did, 'depot', { hours: EVERY_DAY, loadingBays: 1 }, 'Amina');
      for (const plate of ['KST 601T', 'KST 602T', 'KST 603T']) aTruck(f.did, plate);
      for (let i = 0; i < 3; i++) aDriver(f.did);
      for (let i = 0; i < 3; i++) fromTheDepot(f, dayPlus(1), i);
      return f;
    }

    it('loads when the site opens, one truck at a time at one bay — and says who waited, and how long', () => {
      const f = oneBay();
      const plan = plans.propose(f.did, { day: dayPlus(1), dayHours: 5 });
      expect(plan.unplanned).toEqual([]);
      const trips = plan.routes.map((r) => r.trips[0]).sort((a, b) => a.start.localeCompare(b.start));
      // Out at 07:00, at the gate an hour before it opens; then one after another at the one bay, fifteen minutes each.
      expect(trips.map((t) => [t.siteName, t.start, t.openWaitMin, t.bayWaitMin])).toEqual([
        ['Depot', '08:00', 60, undefined],
        ['Depot', '08:15', 60, 15],
        ['Depot', '08:30', 60, 30],
      ]);
      expect(plan.sites![0]).toMatchObject({ loadings: 3, bays: 1, bayWaits: 2, longestBayWaitMin: 30, hours: '08:00–18:00', afterClose: 0 });
      expect(plan.routes.every((r) => r.overMin === undefined)).toBe(true);
      // Bays no longer counted: all three load at the opening.
      sites.update(f.did, 'depot', { loadingBays: null }, 'Amina');
      const any = plans.propose(f.did, { day: dayPlus(1), dayHours: 5 });
      expect(any.routes.map((r) => r.trips[0].start)).toEqual(['08:00', '08:00', '08:00']);
      expect(any.sites![0]).not.toHaveProperty('bays');
      expect(any.sites![0].bayWaits).toBe(0);
    });

    it('collects nothing at a site on a day it is closed, and says why', () => {
      const f = oneBay();
      const weekday = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date(`${dayPlus(1)}T12:00:00Z`).getUTCDay()];
      sites.update(f.did, 'depot', { hours: { ...EVERY_DAY, [weekday]: null } }, 'Amina');
      const plan = plans.propose(f.did, { day: dayPlus(1), dayHours: 5 });
      expect(plan.routes).toEqual([]);
      expect(plan.unplanned.map((u) => u.reason)).toEqual(['site_closed', 'site_closed', 'site_closed']);
      expect(plan.sites![0]).toMatchObject({ closed: true, loadings: 0 });
      expect(plan.sites![0]).not.toHaveProperty('hours');
    });
  });

  describe('loading at a shipper’s own place', () => {
    const OPEN = { open: '08:00', close: '18:00' };
    const EVERY_DAY = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, OPEN]));
    const YARD = { lat: -1.33, lng: 36.87 };
    /** A shipper's business, and its yard saved among its own places. */
    function aShipper() {
      seq += 1;
      const b = entities.createBusiness({ name: `Jenga Bricks ${seq}`, jurisdiction: 'KE', profile: { activities: ['shipper'], registrationNo: `R-SD-${seq}`, createdBy: 'Achieng', createdByPersonDid: 'did:glos:achieng' } });
      const yard = places.declare(b.entityId, { kind: 'delivery', name: 'Jenga yard', location: YARD }, 'Achieng');
      return { b, yard };
    }
    /** A full truckload collected at the yard (a few steps from the pin) and taken 30 km off. */
    function fromTheYard(postedByDid: string, contract: ContractRef, i: number) {
      seq += 1;
      return dispatch.registerFreight({
        description: `Bricks ${seq}`, pickupLocation: { lat: YARD.lat + 0.001, lng: YARD.lng }, pickupLabel: 'Jenga yard', destLabel: `Site ${seq}`, destLocation: { lat: YARD.lat - 0.27, lng: YARD.lng + i * 0.05 },
        weightKg: 7000, packaging: 'palletised', postedByDid, postedByName: 'Achieng', contract, deliverOn: dayPlus(1), orderRef: `SD-${seq}`,
      });
    }

    it('loads where the shipper says, within the hours and bays it keeps there — the bays counting this fleet’s trucks only', () => {
      const f = aFleet();
      for (const plate of ['KST 701T', 'KST 702T']) aTruck(f.did, plate);
      for (let i = 0; i < 2; i++) aDriver(f.did);
      const { b, yard } = aShipper();
      places.setLoading(b.entityId, yard.siteId, { hours: EVERY_DAY, bays: 1 }, 'Achieng');
      // Placed by the business itself, on the contract.
      for (const i of [0, 1]) fromTheYard(b.did!, contractOf(f), i);
      const plan = plans.propose(f.did, { day: dayPlus(1), dayHours: 6 });
      expect(plan.unplanned).toEqual([]);
      const trips = plan.routes.map((r) => r.trips[0]).sort((a, c) => a.start.localeCompare(c.start));
      // Not before it opens; then one at a time at its one bay.
      expect(trips.map((t) => [t.dockName, t.start, t.bayWaitMin])).toEqual([
        ['Jenga yard', '08:00', undefined],
        ['Jenga yard', '08:15', 15],
      ]);
      expect(trips[0].openWaitMin).toBeGreaterThan(0);
      expect(trips[0]).not.toHaveProperty('siteId');
      expect(plan.docks).toEqual([{ siteId: yard.siteId, name: 'Jenga yard', shipperName: b.name, loadings: 2, bays: 1, bayWaits: 1, longestBayWaitMin: 15, hours: '08:00–18:00', afterClose: 0 }]);
      // The shipper takes its hours away: any hour, any number — and the plan reads no dock there at all.
      places.setLoading(b.entityId, yard.siteId, { hours: null, bays: null }, 'Achieng');
      const free = plans.propose(f.did, { day: dayPlus(1), dayHours: 6 });
      expect(free).not.toHaveProperty('docks');
      expect(free.routes.every((r) => !r.trips[0].dockName)).toBe(true);
    });

    it('knows the shipper of an order the fleet typed in under a contract the shipper linked, and collects nothing where it says it is closed that day', () => {
      const f = aFleet();
      aTruck(f.did, 'KST 703T');
      aDriver(f.did);
      const { b, yard } = aShipper();
      const contract = contracts.create({ did: f.did, name: f.companyName }, { shipperName: 'Jenga' }, 'Amina');
      contracts.link({ entityId: b.entityId, name: b.name }, contracts.issueInvite(f.did, contract.contractId).code, 'Achieng');
      const weekday = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date(`${dayPlus(1)}T12:00:00Z`).getUTCDay()];
      places.setLoading(b.entityId, yard.siteId, { hours: { ...EVERY_DAY, [weekday]: null } }, 'Achieng');
      fromTheYard(f.did, { contractId: contract.contractId, fleetDid: f.did, fleetName: f.companyName, shipperName: b.name }, 0);
      const plan = plans.propose(f.did, { day: dayPlus(1) });
      expect(plan.unplanned.map((u) => u.reason)).toEqual(['dock_closed']);
      expect(plan.docks).toEqual([expect.objectContaining({ siteId: yard.siteId, closed: true, loadings: 0 })]);
      // Told to its shipper as its own hours, never as the fleet's business.
      expect(shipperWhy('dock_closed')).toBe('closed');
    });

    it('is the shipper’s own word: on its own places only, a whole number of bays, and cleared by saying nothing', () => {
      const { b, yard } = aShipper();
      const port = places.declare(b.entityId, { kind: 'port', name: 'Mombasa port', location: MOMBASA }, 'Achieng');
      expect(() => places.setLoading(b.entityId, port.siteId, { bays: 2 }, 'Achieng')).toThrow('Only a place of your own keeps loading hours');
      expect(() => places.setLoading(b.entityId, yard.siteId, { bays: 0 }, 'Achieng')).toThrow('Loading bays are a whole number from 1 to 50');
      expect(() => places.setLoading(b.entityId, yard.siteId, { hours: { mon: { open: '18:00', close: '06:00' } } }, 'Achieng')).toThrow('On mon the site closes before it opens');
      expect(() => places.setLoading('biz-ke-somebody-else', yard.siteId, { bays: 2 }, 'X')).toThrow('No such place on your list');
      expect(places.setLoading(b.entityId, yard.siteId, { bays: 2 }, 'Achieng').loading).toMatchObject({ bays: 2, setBy: 'Achieng' });
      // What is not said stays; null clears; nothing left, nothing kept.
      expect(places.setLoading(b.entityId, yard.siteId, { hours: { mon: OPEN } }, 'Achieng').loading).toMatchObject({ bays: 2, hours: { mon: OPEN } });
      expect(places.setLoading(b.entityId, yard.siteId, { bays: null }, 'Achieng').loading).not.toHaveProperty('bays');
      expect(places.setLoading(b.entityId, yard.siteId, { hours: null }, 'Achieng')).not.toHaveProperty('loading');
      expect(places.loadingPlaces(b.entityId)).toEqual([]);
    });
  });

  /**
   * 2026-12-25 — THE DOOR'S OWN RECEIVING HOURS (the owner: "a driver can arrive at a closed door and the sender pays for the
   * refusal"). A business says when goods are received at a receiving point; the carrier's plan plans to those hours where the
   * sender asked for no window of its own, leaves the order out in words on a day the door takes nothing, and the driver reads
   * the hours and whether it is open now — on the board before a load is taken, and on the load once it is theirs.
   */
  describe('delivering to a receiver’s own door, by the receiving hours it keeps', () => {
    const DOOR = { lat: NAIROBI.lat + 0.03, lng: NAIROBI.lng + 0.06 };
    const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
    const weekdayOf = (day: string) => DAYS[new Date(`${day}T12:00:00Z`).getUTCDay()];
    const everyDay = (hours: { open: string; close: string }) => Object.fromEntries(DAYS.map((d) => [d, hours]));
    /** A business that receives goods at its own door, with a code its suppliers write. */
    function aReceiver() {
      seq += 1;
      const b = entities.createBusiness({ name: `Duka Wholesale ${seq}`, jurisdiction: 'KE', profile: { activities: ['shipper'], registrationNo: `R-RH-${seq}`, createdBy: 'Wanjiru', createdByPersonDid: 'did:glos:wanjiru' } });
      const door = places.declare(b.entityId, { kind: 'delivery', name: 'Duka goods-in', location: DOOR }, 'Wanjiru');
      places.openReceiving(b.entityId, door.siteId, 'Wanjiru');
      return { b, door };
    }
    /** A load addressed to that door: for tomorrow under the fleet's contract, or (no fleet) open on the board. */
    function toTheDoor(r: ReturnType<typeof aReceiver>, f?: { did: string; companyName: string }, window?: string) {
      seq += 1;
      return dispatch.registerFreight({
        description: `Flour ${seq}`, pickupLocation: { lat: NAIROBI.lat - 0.05, lng: NAIROBI.lng + 0.03 }, pickupLabel: 'Mill', destLabel: 'Duka goods-in', destLocation: DOOR,
        weightKg: 2000, packaging: 'palletised', postedByName: 'Amina', receiver: { entityId: r.b.entityId, siteId: r.door.siteId, name: r.b.name, siteName: r.door.name },
        ...(f ? { postedByDid: f.did, contract: contractOf(f), deliverOn: dayPlus(1), orderRef: `RH-${seq}` } : {}),
        ...(window ? { deliveryWindow: window } : {}),
      });
    }
    const stopsOf = (plan: ReturnType<FleetPlanService['propose']>) => plan.routes.flatMap((r) => r.trips.flatMap((t) => t.stops));
    function aFleetWithATruck() {
      const f = aFleet();
      aTruck(f.did, `KRH ${100 + seq}T`);
      aDriver(f.did);
      return f;
    }

    it('plans to the door’s hours that day where the sender asked for no window — and to the sender’s own window where it did', () => {
      const f = aFleetWithATruck();
      const r = aReceiver();
      places.setReceivingHours(r.b.entityId, r.door.siteId, everyDay({ open: '13:00', close: '15:00' }), 'Wanjiru');
      const plain = toTheDoor(r, f);
      const asked = toTheDoor(r, f, 'after 15:30');
      const stops = stopsOf(plans.propose(f.did, { day: dayPlus(1), dayHours: 10 }));
      const stopOf = (id: string) => stops.find((s) => s.freightId === id)!;
      expect(stopOf(plain.freightId).window).toBe('13:00–15:00');
      expect(stopOf(plain.freightId)).not.toHaveProperty('deliveryWindow');
      expect(stopOf(plain.freightId).arrive >= '13:00').toBe(true);
      expect(stopOf(asked.freightId)).toMatchObject({ deliveryWindow: 'after 15:30', window: 'from 15:30' });
    });

    it('leaves the order out, in words, on a day the door takes nothing — and its shipper is told it is the door', () => {
      const f = aFleetWithATruck();
      const r = aReceiver();
      places.setReceivingHours(r.b.entityId, r.door.siteId, { ...everyDay({ open: '08:00', close: '17:00' }), [weekdayOf(dayPlus(1))]: null }, 'Wanjiru');
      const order = toTheDoor(r, f);
      const plan = plans.propose(f.did, { day: dayPlus(1), dayHours: 10 });
      expect(plan.routes).toEqual([]);
      expect(plan.unplanned.map((u) => [u.freightId, u.reason])).toEqual([[order.freightId, 'door_closed']]);
      expect(shipperWhy('door_closed')).toBe('door');
      // The day after, when the door is open again, it is planned.
      expect(dispatch.doorClosedOn(dispatch.requireFreightPublic(order.freightId), dayPlus(2))).toBe(false);
    });

    it('says nothing of a door that keeps no hours, took them away, or no longer receives', () => {
      const f = aFleetWithATruck();
      const r = aReceiver();
      const order = toTheDoor(r, f);
      const closedThatDay = { ...everyDay({ open: '08:00', close: '17:00' }), [weekdayOf(dayPlus(1))]: null };
      const planned = () => stopsOf(plans.propose(f.did, { day: dayPlus(1), dayHours: 10 })).find((s) => s.freightId === order.freightId);
      expect(planned()).toBeDefined();
      expect(planned()).not.toHaveProperty('window');
      places.setReceivingHours(r.b.entityId, r.door.siteId, closedThatDay, 'Wanjiru');
      expect(planned()).toBeUndefined();
      places.setReceivingHours(r.b.entityId, r.door.siteId, null, 'Wanjiru');
      expect(planned()).toBeDefined();
      places.setReceivingHours(r.b.entityId, r.door.siteId, closedThatDay, 'Wanjiru');
      places.closeReceiving(r.b.entityId, r.door.siteId);
      expect(planned()).toBeDefined();
    });

    it('shows a driver the hours and whether the door is open now, on the board before the load is taken — read from the place as it is now', () => {
      const r = aReceiver();
      const load = toTheDoor(r);
      const rowOf = () => dispatch.board({ from: NAIROBI, radiusKm: 500 }).find((row) => row.freightId === load.freightId)!;
      expect(rowOf()).toBeDefined();
      expect(rowOf()).not.toHaveProperty('destDoor');
      const always = everyDay({ open: '00:00', close: '23:59' });
      places.setReceivingHours(r.b.entityId, r.door.siteId, always, 'Wanjiru');
      expect(rowOf().destDoor).toEqual({ receivingHours: always, openNow: { open: true, until: '23:59' } });
      // Open on one day only, and that day is not today on the door's own clock (Nairobi's): closed, and when it next opens.
      const today = weekdayOf(clockAt(Date.now(), 'Africa/Nairobi').day);
      const other = DAYS[(DAYS.indexOf(today) + 3) % 7];
      places.setReceivingHours(r.b.entityId, r.door.siteId, { [other]: { open: '09:00', close: '16:00' } }, 'Wanjiru');
      expect(rowOf().destDoor).toEqual({ receivingHours: { [other]: { open: '09:00', close: '16:00' } }, openNow: { open: false, opensDay: other, opensAt: '09:00', opensToday: false } });
      places.closeReceiving(r.b.entityId, r.door.siteId);
      expect(rowOf()).not.toHaveProperty('destDoor');
    });

    it('…and on the load once it is theirs, until it is delivered', () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KRH 900T');
      const amos = aDriver(f.did);
      fleet.couple(amos.did, truck.vehicleId);
      const r = aReceiver();
      const always = everyDay({ open: '00:00', close: '23:59' });
      places.setReceivingHours(r.b.entityId, r.door.siteId, always, 'Wanjiru');
      const order = dispatch.registerFreight({
        description: 'Flour', pickupLocation: { lat: NAIROBI.lat - 0.05, lng: NAIROBI.lng + 0.03 }, pickupLabel: 'Mill', destLabel: 'Duka goods-in', destLocation: DOOR,
        weightKg: 2000, packaging: 'palletised', packages: 10, postedByDid: f.did, postedByName: 'Amina', contract: contractOf(f), deliverOn: dayPlus(0), orderRef: 'RH-MINE',
        receiver: { entityId: r.b.entityId, siteId: r.door.siteId, name: r.b.name, siteName: r.door.name },
      });
      dispatch.assign(order.freightId, amos.did, { managerDid: f.did, name: 'Amina' });
      const mine = () => dispatch.claimsFor(amos.did).find((c) => c.ref === order.freightId);
      expect(mine()!.destDoor).toEqual({ receivingHours: always, openNow: { open: true, until: '23:59' } });
      places.setReceivingHours(r.b.entityId, r.door.siteId, null, 'Wanjiru');
      expect(mine()).not.toHaveProperty('destDoor');
      // On the way it is still read. Delivered, with a part refused that the driver keeps until the sender decides, the load is
      // still among theirs — and says nothing of the door: there is nothing left to bring there.
      places.setReceivingHours(r.b.entityId, r.door.siteId, always, 'Wanjiru');
      dispatch.pickupFreight(order.freightId, amos.did, { confirmed: requiredLoadKeys(dispatch.requireFreightPublic(order.freightId)), securementPhotoId: photoBy(amos.did) });
      expect(mine()!.destDoor).toEqual({ receivingHours: always, openNow: { open: true, until: '23:59' } });
      dispatch.deliverFreight(order.freightId, amos.did, { confirmed: requiredUnloadKeys(), receiverName: 'Wanjiru at goods-in', podPhotoId: photoBy(amos.did), exceptions: [{ kind: 'refused', count: 2 }] });
      expect(mine()).toBeDefined();
      expect(mine()).not.toHaveProperty('destDoor');
    });

    /**
     * 2026-12-25 — THE THREE WEAKNESSES OF THE DOOR, closed by common practice (the owner: "fix the weaknesses as per common
     * practice"): a single closed day (a public holiday), the sender told at once when the door closes on its load's day, and
     * a failed attempt that says whether the driver was there inside the stated hours.
     */
    it('leaves the order out on a single day the door keeps closed, whatever its week says — with a week or with none — and plans it again once the day is taken away', () => {
      const f = aFleetWithATruck();
      const r = aReceiver();
      const order = toTheDoor(r, f);
      const left = () => plans.propose(f.did, { day: dayPlus(1), dayHours: 10 }).unplanned.map((u) => [u.freightId, u.reason]);
      places.setReceivingHours(r.b.entityId, r.door.siteId, everyDay({ open: '08:00', close: '17:00' }), 'Wanjiru', Date.now(), [dayPlus(1)]);
      expect(left()).toEqual([[order.freightId, 'door_closed']]);
      expect(dispatch.doorClosedOn(dispatch.requireFreightPublic(order.freightId), dayPlus(1))).toBe(true);
      expect(dispatch.doorClosedOn(dispatch.requireFreightPublic(order.freightId), dayPlus(2))).toBe(false);
      places.setReceivingHours(r.b.entityId, r.door.siteId, null, 'Wanjiru', Date.now(), [dayPlus(1)]);
      expect(left()).toEqual([[order.freightId, 'door_closed']]);
      places.setReceivingHours(r.b.entityId, r.door.siteId, null, 'Wanjiru', Date.now(), []);
      expect(left()).toEqual([]);
      expect(stopsOf(plans.propose(f.did, { day: dayPlus(1), dayHours: 10 })).some((s) => s.freightId === order.freightId)).toBe(true);
    });

    it('shows a driver the closed days of the coming fortnight, and the door as closed today where today is one', () => {
      const r = aReceiver();
      const load = toTheDoor(r);
      const rowOf = () => dispatch.board({ from: NAIROBI, radiusKm: 500 }).find((row) => row.freightId === load.freightId)!;
      const always = everyDay({ open: '00:00', close: '23:59' });
      places.setReceivingHours(r.b.entityId, r.door.siteId, always, 'Wanjiru', Date.now(), [dayPlus(3), dayPlus(40)]);
      expect(rowOf().destDoor).toEqual({ receivingHours: always, closedDays: [dayPlus(3)], openNow: { open: true, until: '23:59' } });
      // Today is a closed day on the door's own clock: closed now, and open again when tomorrow begins.
      places.setReceivingHours(r.b.entityId, r.door.siteId, always, 'Wanjiru', Date.now(), [dayPlus(0)]);
      expect(rowOf().destDoor).toEqual({ receivingHours: always, closedDays: [dayPlus(0)], openNow: { open: false, opensDay: weekdayOf(dayPlus(1)), opensAt: '00:00', opensToday: false } });
      // Closed days and no week: the days alone, and open at any hour today.
      places.setReceivingHours(r.b.entityId, r.door.siteId, null, 'Wanjiru', Date.now(), [dayPlus(3)]);
      expect(rowOf().destDoor).toEqual({ closedDays: [dayPlus(3)], openNow: { open: true } });
      places.setReceivingHours(r.b.entityId, r.door.siteId, null, 'Wanjiru', Date.now(), []);
      expect(rowOf()).not.toHaveProperty('destDoor');
    });

    it('tells the sender at once when the door closes on the day its load is booked for — once for a day — and answers how many loads stand so', async () => {
      const f = aFleetWithATruck();
      const r = aReceiver();
      const first = toTheDoor(r, f);
      const second = toTheDoor(r, f);
      const later = dispatch.registerFreight({
        description: 'Flour, the day after', pickupLocation: { lat: NAIROBI.lat - 0.05, lng: NAIROBI.lng + 0.03 }, pickupLabel: 'Mill', destLabel: 'Duka goods-in', destLocation: DOOR,
        weightKg: 2000, packaging: 'palletised', postedByDid: f.did, postedByName: 'Amina', contract: contractOf(f), deliverOn: dayPlus(2), orderRef: 'RH-LATER',
        receiver: { entityId: r.b.entityId, siteId: r.door.siteId, name: r.b.name, siteName: r.door.name },
      });
      // Another receiver closes the same day at its own door: its loads are its own news, never this place's.
      const other = aReceiver();
      const elsewhere = toTheDoor(other, f);
      places.setReceivingHours(other.b.entityId, other.door.siteId, null, 'Wanjiru', Date.now(), [dayPlus(1)]);
      const told: Array<Record<string, unknown>> = [];
      bus.subscribe<Record<string, unknown>>(GlosEvent.Pudo.OrderDoorClosed, (e) => {
        told.push(e.payload);
      });
      const heard = async () => {
        await new Promise((done) => setImmediate(done));
        return told.map((p) => p.freightId);
      };
      const close = (days: string[]) => places.setReceivingHours(r.b.entityId, r.door.siteId, null, 'Wanjiru', Date.now(), days);
      // A door that keeps nothing closes nothing.
      expect(dispatch.tellDoorClosed(r.door.siteId)).toBe(0);
      close([dayPlus(1)]);
      expect(dispatch.tellDoorClosed(r.door.siteId)).toBe(2);
      expect(await heard()).toEqual([first.freightId, second.freightId]);
      expect(told[0]).toEqual({ freightId: first.freightId, code: first.code, shipperDid: f.did, day: dayPlus(1), name: r.b.name, place: r.door.name });
      // Saved again as it is: nobody is told twice, and the count is still read.
      expect(dispatch.tellDoorClosed(r.door.siteId)).toBe(2);
      expect(await heard()).toHaveLength(2);
      // The day after closes too: the load booked for it is told, the two told before are not told again.
      close([dayPlus(1), dayPlus(2)]);
      expect(dispatch.tellDoorClosed(r.door.siteId)).toBe(3);
      expect(await heard()).toEqual([first.freightId, second.freightId, later.freightId]);
      // A load called off is nobody's to move.
      dispatch.cancelFreight(second.freightId, { did: f.did, role: 'shipper' }, 'Not needed any more');
      expect(dispatch.tellDoorClosed(r.door.siteId)).toBe(2);
      // Opened again, then closed again: it is news again.
      close([]);
      expect(dispatch.tellDoorClosed(r.door.siteId)).toBe(0);
      close([dayPlus(1)]);
      expect(dispatch.tellDoorClosed(r.door.siteId)).toBe(1);
      expect(await heard()).toEqual([first.freightId, second.freightId, later.freightId, first.freightId]);
      // A change of the week closes a day as a closed day does.
      close([]);
      dispatch.tellDoorClosed(r.door.siteId);
      places.setReceivingHours(r.b.entityId, r.door.siteId, { ...everyDay({ open: '08:00', close: '17:00' }), [weekdayOf(dayPlus(2))]: null }, 'Wanjiru');
      expect(dispatch.tellDoorClosed(r.door.siteId)).toBe(1);
      expect((await heard()).slice(4)).toEqual([later.freightId]);
      // Another receiver's door heard none of it.
      expect(told.some((p) => p.freightId === elsewhere.freightId)).toBe(false);
    });

    it('writes on a failed attempt whether the driver was there inside the door’s hours — as the door was kept at that moment, never rewritten', async () => {
      const f = aFleet();
      const truck = aTruck(f.did, 'KRH 901T');
      const amos = aDriver(f.did);
      fleet.couple(amos.did, truck.vehicleId);
      const r = aReceiver();
      const always = everyDay({ open: '00:00', close: '23:59' });
      places.setReceivingHours(r.b.entityId, r.door.siteId, always, 'Wanjiru');
      const order = dispatch.registerFreight({
        description: 'Flour', pickupLocation: { lat: NAIROBI.lat - 0.05, lng: NAIROBI.lng + 0.03 }, pickupLabel: 'Mill', destLabel: 'Duka goods-in', destLocation: DOOR,
        weightKg: 2000, packaging: 'palletised', packages: 10, postedByDid: f.did, postedByName: 'Amina', contract: contractOf(f), deliverOn: dayPlus(0), orderRef: 'RH-FAIL',
        receiver: { entityId: r.b.entityId, siteId: r.door.siteId, name: r.b.name, siteName: r.door.name },
      });
      dispatch.assign(order.freightId, amos.did, { managerDid: f.did, name: 'Amina' });
      dispatch.pickupFreight(order.freightId, amos.did, { confirmed: requiredLoadKeys(dispatch.requireFreightPublic(order.freightId)), securementPhotoId: photoBy(amos.did) });
      const said: Array<string | undefined> = [];
      bus.subscribe<{ door?: string }>(GlosEvent.Pudo.FreightDeliveryFailed, (e) => {
        said.push(e.payload.door);
      });
      const doors = () => (dispatch.requireFreightPublic(order.freightId).deliveryAttempts ?? []).map((a) => a.door);
      dispatch.failDelivery(order.freightId, amos.did, { outcome: 'absent' });
      expect(doors()).toEqual([{ inside: true, from: '00:00', to: '23:59' }]);
      // The place then closes today as a single day: the next attempt is outside its hours, with none to quote that day.
      places.setReceivingHours(r.b.entityId, r.door.siteId, always, 'Wanjiru', Date.now(), [dayPlus(0)]);
      dispatch.failDelivery(order.freightId, amos.did, { outcome: 'absent' });
      expect(doors()).toEqual([{ inside: true, from: '00:00', to: '23:59' }, { inside: false }]);
      // A door that keeps nothing any more: nothing is written of it, and what was written stays.
      places.setReceivingHours(r.b.entityId, r.door.siteId, null, 'Wanjiru', Date.now(), []);
      dispatch.failDelivery(order.freightId, amos.did, { outcome: 'unreachable' });
      expect(doors()).toEqual([{ inside: true, from: '00:00', to: '23:59' }, { inside: false }, undefined]);
      await new Promise((done) => setImmediate(done));
      expect(said).toEqual(['inside', 'outside', undefined]);
    });
  });

  describe('how the vehicles were used', () => {
    it('counts, per vehicle and per site, days out, off the road and idle, hours on shift, km, loads and runs — from what was recorded', () => {
      const f = aFleet();
      const mombasa = sites.add(f.did, { name: 'Mombasa yard', ...MOMBASA }, 'Amina').sites[1].siteId;
      const out = aTruck(f.did, 'KST 400T');
      const broken = aTruck(f.did, 'KST 401T');
      const idle = aTruck(f.did, 'KST 402T');
      sites.setHome(f.did, 'vehicle', broken.vehicleId, mombasa, 'Amina');
      const amos = aDriver(f.did);
      // Out today: a shift, two readings, one load delivered.
      fleet.couple(amos.did, out.vehicleId);
      care.recordReading(out.vehicleId, 10_000, { by: 'Amos', source: 'shift_start' });
      const load = anOrder(f, dayPlus(0), NAIROBI);
      dispatch.assign(load.freightId, amos.did, { managerDid: f.did, name: 'Amina' });
      dispatch.pickupFreight(load.freightId, amos.did, { confirmed: requiredLoadKeys(dispatch.requireFreightPublic(load.freightId)), securementPhotoId: photoBy(amos.did) });
      dispatch.deliverFreight(load.freightId, amos.did, { confirmed: requiredUnloadKeys(), receiverName: 'Site foreman', podPhotoId: photoBy(amos.did) });
      care.recordReading(out.vehicleId, 10_180, { by: 'Amos', source: 'shift_end' }, Date.now() + 1000);
      fleet.endSession(amos.did);
      // One reading alone says nothing about km driven.
      care.recordReading(idle.vehicleId, 5_000, { by: 'Amina', source: 'office' });
      // Broken down today, and not out.
      breakdowns.report(broken.vehicleId, { by: 'Amina' }, { cause: 'engine', note: 'Will not start' });

      const week = use.view(f.did, dayPlus(-6), dayPlus(0));
      expect(week.days).toBe(7);
      const of = (id: string) => week.vehicles.find((v) => v.vehicleId === id)!;
      expect(of(out.vehicleId)).toMatchObject({ siteId: 'depot', daysOut: 1, daysOffRoad: 0, daysIdle: 6, shifts: 1, km: 180, loads: 1, kgDelivered: 2000, runs: 0 });
      expect(of(out.vehicleId).loadedKm).toBeGreaterThan(0);
      expect(of(broken.vehicleId)).toMatchObject({ siteId: mombasa, siteName: 'Mombasa yard', daysOut: 0, daysOffRoad: 1, daysIdle: 6, shifts: 0, loads: 0 });
      expect(of(broken.vehicleId)).not.toHaveProperty('km'); // no readings: no number, never a guess
      expect(of(idle.vehicleId)).toMatchObject({ daysOut: 0, daysOffRoad: 0, daysIdle: 7 });
      expect(of(idle.vehicleId)).not.toHaveProperty('km');
      // A total says km only where every vehicle has it.
      expect(week.totals).toMatchObject({ vehicles: 3, daysOut: 1, daysOffRoad: 1, daysIdle: 19, shifts: 1, loads: 1, kgDelivered: 2000 });
      expect(week.totals).not.toHaveProperty('km');
      expect(week.sites).toEqual([
        expect.objectContaining({ siteId: 'depot', vehicles: 2, daysOut: 1, daysIdle: 13 }),
        expect.objectContaining({ siteId: mombasa, vehicles: 1, daysOffRoad: 1, daysIdle: 6 }),
      ]);
      expect(week.sites[0]).not.toHaveProperty('km'); // the idle truck at the depot gave no readings
      // Days still to come are not counted; wrong days are refused.
      expect(use.view(f.did, dayPlus(-2), dayPlus(5)).days).toBe(3);
      expect(() => use.view(f.did, dayPlus(0), dayPlus(-1))).toThrow('The last day comes on or after the first');
      expect(() => use.view(f.did, dayPlus(-40), dayPlus(0))).toThrow('At most 31 days at a time');
    });
  });
});
