import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Test } from '@nestjs/testing';
import { runAsSystemsCall, type ApiRuleChange } from '../../foundation/http/api-rules';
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
import { DispatchService, driverJobRowOf, driverJobsSummaryOf } from './dispatch.service';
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
import { PersonService } from './person.service';
import { AccountService } from './account.service';
import { OtpService } from './otp.service';
import { FleetMoveService } from './fleet-move.service';
import { FleetBlockWatch } from './fleet-block-watch.service';
import { PayeeStandingRegistrar } from './payee-standing';
import { takeOffVehicle } from './vehicle-take-off';
import { FleetOfferService, MAX_OFFERS_PER_DAY, OFFER_DAYS } from './fleet-offer.service';
import { ownerDrivers } from './handle-directory.service';
import { ConsignmentNoteService } from './consignment-note.service';
import { NotificationService } from './notification.service';
import { NotificationDispatcher } from './notification-dispatcher.service';
import { OutboxPushSender } from './push-sender';
import { PUSH_SENDER } from './notification.types';
import { requiredLoadKeys, requiredUnloadKeys } from './heavy-cargo';
import { nearestPlace } from './geo-gazetteer';
import { GazetteerGeocoder, GEOCODER } from './geocoder';
import { HeuristicRouter, ROUTER } from './router';
import { DigitalTwinService } from '../m7/digital-twin.service';
import { TrackingService } from '../m4/tracking.service';
import { TrackingContextService } from '../m4/tracking-context.service';
import { NormalizationService } from '../m4/normalization.service';
import { ConnectorRegistry, MobileSdkConnector, RestCarrierConnector } from '../m4/connectors/connectors';
import { WalletService } from '../m1/wallet/wallet.service';
import { DidService } from '../../foundation/did/did.service';
import { AuthService } from '../../foundation/auth/auth.service';
import { EntityService } from '../../foundation/entity/entity.service';
import { PresenceService } from '../../foundation/presence/presence.service';
import { BooksService } from '../../foundation/books/books.service';
import { ACCOUNT_CODES } from '../../foundation/books/books.types';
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
import type { AgentService as Agents } from './agent.service';
import type { UnclaimedService } from './unclaimed.service';
import type { ImportService } from './import.service';
import type { FleetDriver } from './fleet.types';
import { FleetRosterService } from './fleet-roster.service';
import { clockAt } from './fleet-clock';
import { evidencePhotos } from '../../../test/content-photo';
import { ruleBookOf, useCountryRuleBook } from './country-checklist';

const DAY = 86_400_000;

/**
 * A DRIVER CHANGES FLEET — BECAUSE A FLEET NAMED THEM AND THEY SAID YES, AND NEVER BY A CODE.
 *
 * The user's catch (2026-10-01): the fleet code is six characters of hexadecimal, it names the company at its own
 * sign-in, and it is handed round a depot — anybody could guess or borrow their way onto somebody's trucks. Now a
 * fleet offers a place to a driver it names by the phone number they sign in with; only that driver's own sign-in
 * can take it; a fleet can take a driver off; and a fleet's trucks are for its own drivers.
 *
 * And the half that was never about the code: everything that asked "whose is this?" of the driver's fleet TODAY —
 * the earnings statement, the track record, the consignment notes, the money taken back on an upheld claim — is
 * exercised here across a real move, on the real services.
 */
describe('a driver changing fleet', () => {
  let drivers: DriverService;
  let vehicles: VehicleService;
  let fleet: FleetService;
  let managers: FleetManagerService;
  let dispatch: DispatchService;
  let departures: DepartureService;
  let corridors: CorridorService;
  let vendors: VendorService;
  let persons: PersonService;
  let auth: AuthService;
  let books: BooksService;
  let entities: EntityService;
  let moves: FleetMoveService;
  let media: MediaService;
  let parcels: ParcelService;
  let agents: AgentService;
  let gate: WalletGateService;
  let offers: FleetOfferService;
  let notes: ConsignmentNoteService;
  let notifications: NotificationService;
  let events: EventBus;
  let payouts: PayoutService;
  let presence: PresenceService;
  let moduleOtp: () => OtpService;
  let accounts: () => AccountService;

  /** Round 31 — an evidence photo we hold, uploaded by the party the act checks. */
  let photoBy: (ownerDid: string) => string;
  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        AgentService, WalletGateService, CorridorService, ParcelService, MonitorService, RatingService,
        GraduationService, VendorService, VendorCallbackService, ShelfService, RoutingService, MdpService, BagClosureService,
        BagPlanService, ForthcomingService, DockService, ToteService, ConsignmentService, VehicleService,
        DriverService, FleetService, DispatchService, RouteConstraintService, MarketPulseStore, MarketPulseService, FleetManagerService,
        DepartureService, PersonService, AccountService, OtpService, AuthService, FleetMoveService, FleetOfferService,
        NotificationService, OutboxPushSender, { provide: PUSH_SENDER, useExisting: OutboxPushSender },
        MediaService, CargoService, DigitalTwinService, TrackingService, TrackingContextService, NormalizationService,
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
    entities = moduleRef.get(EntityService);
    entities.seed();
    moduleRef.get(FxService).seed();
    books = moduleRef.get(BooksService);
    books.reset();
    drivers = moduleRef.get(DriverService);
    media = moduleRef.get(MediaService);
    vehicles = moduleRef.get(VehicleService);
    fleet = moduleRef.get(FleetService);
    managers = moduleRef.get(FleetManagerService);
    dispatch = moduleRef.get(DispatchService);
    departures = moduleRef.get(DepartureService);
    corridors = moduleRef.get(CorridorService);
    vendors = moduleRef.get(VendorService);
    persons = moduleRef.get(PersonService);
    auth = moduleRef.get(AuthService);
    moves = moduleRef.get(FleetMoveService);
    parcels = moduleRef.get(ParcelService);
    agents = moduleRef.get(AgentService);
    gate = moduleRef.get(WalletGateService);
    offers = moduleRef.get(FleetOfferService);
    notifications = moduleRef.get(NotificationService);
    events = moduleRef.get(EventBus);
    payouts = moduleRef.get(PayoutService);
    presence = moduleRef.get(PresenceService);
    moduleOtp = () => moduleRef.get(OtpService);
    accounts = () => moduleRef.get(AccountService);
    const none = {} as never;
    notes = new ConsignmentNoteService(dispatch, drivers, managers, none as Agents, vendors, events, none as ImportService);
    // The real dispatcher on the same bus, so what everybody is told is read from the real inbox.
    new NotificationDispatcher(
      events,
      notifications,
      moduleRef.get(ParcelService),
      persons,
      moduleRef.get(AgentService),
      fleet,
      moduleRef.get(ToteService),
      moduleRef.get(MdpService),
      dispatch,
      { sweep: () => [] } as unknown as UnclaimedService,
      vendors,
    ).onModuleInit();
  });

  const settle = async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  };

  let seq = 0;
  /** A fleet all the way through onboarding — papers, a decision, the bond — so it may employ and be owed. */
  function aFleet(name: string) {
    seq += 1;
    const m = managers.register({
      companyName: name, contactPhone: `+25480010${seq}0`, ownerFullName: 'O O', ownerNationalId: `MGR-MV-${seq}`,
      location: { lat: -1.2, lng: 36.8 },
      requirements: { businessRegistrationNo: `BRN-MV-${seq}`, transportOperatorLicence: `TOL-MV-${seq}`, taxId: `TAX-MV-${seq}` },
    });
    managers.submitKyc(m.did, { businessRegCertRef: 'reg.pdf', operatorLicenceRef: 'lic.pdf', ownerIdRef: 'id.pdf', proofOfAddressRef: 'addr.pdf' });
    managers.decideKyc(m.did, true);
    managers.recordBond(m.did);
    return managers.get(m.did);
  }

  /**
   * A truck driver cleared to drive, employed by `managerDid` (or driving for themselves), with a truck of that
   * fleet's to couple — and linked to the person behind their phone, exactly as registering them does.
   */
  function aDriver(managerDid?: string) {
    seq += 1;
    const phone = `+2547810${seq}00`;
    const d = drivers.register({
      displayName: `Mover ${seq}`, fullName: `M ${seq}`, nationalId: `ID-MV-${seq}`, mobile: phone,
      licenceClasses: ['truck'], licenceNumber: `L-MV-${seq}`, licenceExpiresAt: new Date(Date.now() + 365 * DAY).toISOString(), criminalRecordClear: true,
      ...(managerDid ? { managerDid } : {}),
    });
    persons.attachRole(phone, 'driver', d.did, managerDid);
    drivers.submitKyc(d.did, { idCopyRef: 'i', licenceCopyRef: 'l' });
    drivers.decideKyc(d.did, true);
    const truck = aTruck(managerDid);
    return { driver: drivers.get(d.did), truck, phone };
  }

  function aTruck(managerDid?: string, ownerDriverDid?: string) {
    seq += 1;
    return vehicles.register({ plate: `MV-${seq}`, vehicleClass: 'truck', truckSubtype: 'flatbed', capacityKg: 10_000, ownerName: 'X', equipment: ['TLT'], baseFee: 10, pricePerKm: 0.5, minMultiplier: 0.8, maxMultiplier: 1.5, ...(managerDid ? { managerDid } : {}), ...(ownerDriverDid ? { ownerDriverDid } : {}) } as never);
  }

  /** The number a helper-made driver was registered under ("Mover 7" → 7): their national ID is `ID-MV-7`. */
  const seqOf = (displayName: string) => displayName.replace(/\D/g, '');

  /** The whole way in: the fleet offers by phone, the driver says yes. */
  function joins(fleetDid: string, d: { driver: FleetDriver; phone: string }, now?: number) {
    const o = offers.offer(fleetDid, d.phone, undefined, now);
    return offers.accept(o.offerId, d.driver.did, now);
  }

  /** One haul, taken for whoever the driver drives for now, carried and delivered. The shift ends after. */
  function aDeliveredHaul(driverDid: string, truckId: string, managerDid: string) {
    const vendor = vendors.register({ name: `Shipper ${++seq}` });
    vendors.topUp(vendor.vendorId, 500);
    const at = { lat: -1.2, lng: 36.8 };
    const f = dispatch.registerFreight({ description: 'Machinery', pickupLocation: at, pickupLabel: 'Depot', destLabel: 'Site', destLocation: at, weightKg: 200, packaging: 'palletised', shipperDid: vendor.vendorId });
    fleet.couple(driverDid, truckId);
    dispatch.assign(f.freightId, driverDid, { managerDid });
    dispatch.pickupFreight(f.freightId, driverDid, { confirmed: requiredLoadKeys(f), securementPhotoId: photoBy(driverDid) });
    dispatch.deliverFreight(f.freightId, driverDid, { confirmed: requiredUnloadKeys(), receiverName: 'Wanjiru at the gate', podPhotoId: photoBy(driverDid) });
    fleet.uncouple(driverDid);
    return { freight: dispatch.findFreight(f.freightId)!, vendor };
  }

  const owedTo = (counterparty: string) => -books.balance(entities.requireForJurisdiction('KE').entityId, ACCOUNT_CODES.PAYABLE_PROVIDER, undefined, counterparty) || 0;

  /* ------------------------------------------------------------- the offer -- */

  describe('a fleet offers a place, and only the driver it named can take it', () => {
    it('is addressed by the number they sign in with, shows the driver who wants them, and changes nothing until they say yes', () => {
      const kilima = aFleet('Kilima Logistics');
      const pwani = aFleet('Pwani Haulage');
      const d = aDriver(kilima.did);
      const made = offers.offer(pwani.did, d.phone);
      expect(made).toMatchObject({ status: 'open', phoneEnding: d.phone.slice(-3) });
      // Before a yes, the number names nobody to the office — no name, nothing about where they drive now.
      expect(made).not.toHaveProperty('driverName');
      expect(JSON.stringify(offers.forFleet(pwani.did))).not.toContain(d.driver.displayName);
      expect(JSON.stringify(offers.forFleet(pwani.did))).not.toContain('Kilima');

      expect(offers.forDriver(d.driver.did)).toEqual([expect.objectContaining({ offerId: made.offerId, companyName: 'Pwani Haulage', fromCompany: 'Kilima Logistics', blockers: [] })]);
      expect(drivers.get(d.driver.did).managerDid).toBe(kilima.did);
    });

    it('moves them at once on yes; a courier drops the residence a fleet driver never carries; the office now sees who', () => {
      const pwani = aFleet('Pwani Haulage');
      const d = aDriver();
      expect(d.driver.jurisdiction).toBe('KE');
      const moved = joins(pwani.did, d);
      expect(moved.companyName).toBe('Pwani Haulage');
      expect(drivers.get(d.driver.did)).toMatchObject({ managerDid: pwani.did });
      expect(drivers.get(d.driver.did).jurisdiction).toBeUndefined();
      expect(drivers.get(d.driver.did).entityId).toBeUndefined();
      expect(offers.forFleet(pwani.did)).toEqual([expect.objectContaining({ status: 'accepted', driverName: d.driver.displayName })]);
    });

    it('refuses a number nobody signs in with and a driver already theirs; a second offer is the same offer', () => {
      const kilima = aFleet('Kilima Logistics');
      const pwani = aFleet('Pwani Haulage');
      const d = aDriver(kilima.did);
      expect(() => offers.offer(pwani.did, '+254799000111')).toThrow(/No driver signs in with that number/);
      expect(() => offers.offer(kilima.did, d.phone)).toThrow(/already drive for you/);
      const first = offers.offer(pwani.did, d.phone);
      expect(offers.offer(pwani.did, d.phone).offerId).toBe(first.offerId);
      expect(offers.forDriver(d.driver.did)).toHaveLength(1);
    });

    it('is bound to the DRIVER the number named: another driver cannot take it, not even a colleague in the same fleet', () => {
      const kilima = aFleet('Kilima Logistics');
      const pwani = aFleet('Pwani Haulage');
      const x = aDriver(kilima.did);
      const colleague = aDriver(kilima.did);
      const o = offers.offer(pwani.did, x.phone);
      expect(() => offers.accept(o.offerId, colleague.driver.did)).toThrow(/No such offer/);
      expect(() => offers.decline(o.offerId, colleague.driver.did)).toThrow(/No such offer/);
      expect(offers.forDriver(colleague.driver.did)).toHaveLength(0);
      expect(drivers.get(colleague.driver.did).managerDid).toBe(kilima.did);
      expect(drivers.get(x.driver.did).managerDid).toBe(kilima.did);
    });

    it('no closes it, and the fleet hears it by the number it typed — never by name', async () => {
      const pwani = aFleet('Pwani Haulage');
      const d = aDriver();
      const o = offers.offer(pwani.did, d.phone);
      offers.decline(o.offerId, d.driver.did);
      await settle();
      const [said] = notifications.inboxFor(pwani.did);
      expect(said).toMatchObject({ kind: 'roster_changed', title: `The driver on •••${d.phone.slice(-3)} said no` });
      expect(said.body).not.toContain(d.driver.displayName);
      expect(() => offers.accept(o.offerId, d.driver.did)).toThrow(/already answered/);
      expect(drivers.get(d.driver.did).managerDid).toBeUndefined();
    });

    it(`lapses after ${OFFER_DAYS} days by itself — nothing is left waiting on an answer`, () => {
      const pwani = aFleet('Pwani Haulage');
      const d = aDriver();
      const t0 = Date.now();
      const o = offers.offer(pwani.did, d.phone, undefined, t0);
      const later = t0 + OFFER_DAYS * DAY + 1;
      expect(offers.forDriver(d.driver.did, later)).toHaveLength(0);
      expect(offers.forFleet(pwani.did, later)).toEqual([expect.objectContaining({ offerId: o.offerId, status: 'lapsed' })]);
      expect(() => offers.accept(o.offerId, d.driver.did, later)).toThrow(/lapsed — ask Pwani Haulage to offer you a place again/);
      // …and the fleet can simply offer again.
      expect(offers.offer(pwani.did, d.phone, undefined, later).offerId).not.toBe(o.offerId);
    });

    it('the fleet can take an open offer back, and the driver is told it is gone', async () => {
      const pwani = aFleet('Pwani Haulage');
      const d = aDriver();
      const o = offers.offer(pwani.did, d.phone);
      await settle();
      expect(notifications.inboxFor(d.driver.did)[0]).toMatchObject({ kind: 'fleet_offer', title: 'Pwani Haulage offers you a place in their fleet' });
      offers.withdraw(o.offerId, pwani.did);
      await settle();
      expect(notifications.inboxFor(d.driver.did).map((n) => n.title)).toContain('Pwani Haulage took back its offer');
      expect(() => offers.accept(o.offerId, d.driver.did)).toThrow(/took this offer back/);
      expect(() => offers.withdraw(o.offerId, aFleet('Somebody Else').did)).toThrow(/No such offer/);
    });

    it(`caps a fleet at ${MAX_OFFERS_PER_DAY} offers a day, refused ones included — no going through a phone book`, () => {
      const pwani = aFleet('Pwani Haulage');
      const t0 = Date.now();
      for (let i = 0; i < MAX_OFFERS_PER_DAY; i++) expect(() => offers.offer(pwani.did, `+2547990${String(i).padStart(5, '0')}`, undefined, t0)).toThrow(/No driver signs in/);
      const d = aDriver();
      expect(() => offers.offer(pwani.did, d.phone, undefined, t0)).toThrow(/offers in a day — try again tomorrow/);
      expect(offers.offer(pwani.did, d.phone, undefined, t0 + DAY + 1).status).toBe('open');
    });
  });

  /* -------------------------------------------------- nothing unfinished left behind -- */

  describe('saying yes is refused while anything is unfinished — and nothing changes', () => {
    it('on a shift', () => {
      const kilima = aFleet('Kilima Logistics');
      const pwani = aFleet('Pwani Haulage');
      const d = aDriver(kilima.did);
      fleet.couple(d.driver.did, d.truck.vehicleId);
      const o = offers.offer(pwani.did, d.phone);
      expect(offers.forDriver(d.driver.did)[0].blockers).toEqual(['you are on a shift — end it first']);
      expect(() => offers.accept(o.offerId, d.driver.did)).toThrow(/on a shift — end it first/);
      expect(drivers.get(d.driver.did).managerDid).toBe(kilima.did);
      // Still open: finishing the shift and saying yes is the way through.
      fleet.uncouple(d.driver.did);
      expect(offers.accept(o.offerId, d.driver.did).companyName).toBe('Pwani Haulage');
    });

    it('with a load in hand', () => {
      const kilima = aFleet('Kilima Logistics');
      const pwani = aFleet('Pwani Haulage');
      const d = aDriver(kilima.did);
      const at = { lat: -1.2, lng: 36.8 };
      const f = dispatch.registerFreight({ description: 'Cement', pickupLocation: at, pickupLabel: 'Depot', destLabel: 'Site', destLocation: at, weightKg: 200, packaging: 'palletised' });
      fleet.couple(d.driver.did, d.truck.vehicleId);
      dispatch.assign(f.freightId, d.driver.did, { managerDid: kilima.did });
      const o = offers.offer(pwani.did, d.phone);
      expect(offers.forDriver(d.driver.did)[0].blockers.join(' | ')).toMatch(new RegExp(`carrying ${f.code}`));
      expect(() => offers.accept(o.offerId, d.driver.did)).toThrow(/Finish this first/);
      expect(drivers.get(d.driver.did).managerDid).toBe(kilima.did);
    });

    it('while rostered on a run of the current fleet that is still to go', () => {
      const kilima = aFleet('Kilima Logistics');
      const pwani = aFleet('Pwani Haulage');
      const d = aDriver(kilima.did);
      const line = corridors.publish(corridors.proposeLine({ managerDid: kilima.did, company: 'Kilima Logistics', name: 'Nairobi – Mombasa MV', originZone: 'Nairobi MV', destZone: 'Mombasa MV', vehicleType: 'truck' }).corridorId, 'did:glos:staff');
      const run = departures.declare({ managerDid: kilima.did, corridorId: line.corridorId, vehicleId: d.truck.vehicleId, leavesAt: new Date(Date.now() + DAY).toISOString(), capacityKg: 6000, capacityM3: 40, basis: 'per_trip', amount: 450 });
      departures.assignDriver(run.departureId, kilima.did, { did: d.driver.did, name: d.driver.displayName });
      const o = offers.offer(pwani.did, d.phone);
      expect(() => offers.accept(o.offerId, d.driver.did)).toThrow(/on the Nairobi – Mombasa MV run — your fleet office has to take you off it/);
      expect(drivers.get(d.driver.did).managerDid).toBe(kilima.did);
    });
  });

  /* --------------------------------------------------- the old fleet keeps its history -- */

  describe('what the old fleet did stays the old fleet’s', () => {
    it('its earnings statement keeps the haul, and the new fleet never sees it', () => {
      const kilima = aFleet('Kilima Logistics');
      const pwani = aFleet('Pwani Haulage');
      const d = aDriver(kilima.did);
      const { freight } = aDeliveredHaul(d.driver.did, d.truck.vehicleId, kilima.did);
      joins(pwani.did, d);

      const name = (did: string) => drivers.get(did).displayName;
      expect(dispatch.fleetJobsPage(kilima.did, name, {} as never).items.map((r) => r.freightId)).toEqual([freight.freightId]);
      expect(dispatch.fleetJobsPage(pwani.did, name, {} as never).items).toHaveLength(0);
      expect(dispatch.fleetJobsPage(kilima.did, name, {} as never).items[0].driverName).toBe(d.driver.displayName);
    });

    it('its track record keeps the haul', () => {
      const kilima = aFleet('Kilima Logistics');
      const pwani = aFleet('Pwani Haulage');
      const d = aDriver(kilima.did);
      aDeliveredHaul(d.driver.did, d.truck.vehicleId, kilima.did);
      joins(pwani.did, d);
      expect(dispatch.mobilisationFor(kilima.did).delivered).toBe(1);
      expect(dispatch.mobilisationFor(pwani.did).claimed).toBe(0);
      expect(dispatch.driversWhoCarriedFor(kilima.did)).toEqual([d.driver.did]);
    });

    it('a load given back keeps the fleet it was given back for', () => {
      const kilima = aFleet('Kilima Logistics');
      const pwani = aFleet('Pwani Haulage');
      const d = aDriver(kilima.did);
      const at = { lat: -1.2, lng: 36.8 };
      const f = dispatch.registerFreight({ description: 'Cement', pickupLocation: at, pickupLabel: 'Depot', destLabel: 'Site', destLocation: at, weightKg: 200, packaging: 'palletised' });
      fleet.couple(d.driver.did, d.truck.vehicleId);
      dispatch.assign(f.freightId, d.driver.did, { managerDid: kilima.did });
      dispatch.handBack(f.freightId, d.driver.did, 'Truck broke down');
      fleet.uncouple(d.driver.did);
      joins(pwani.did, d);
      expect(dispatch.handBacksFor(kilima.did).map((h) => h.code)).toEqual([f.code]);
      expect(dispatch.handBacksFor(pwani.did)).toHaveLength(0);
    });

    it('the lane keeps crediting the loads to the fleet that carried them', () => {
      const kilima = aFleet('Kilima Logistics');
      const pwani = aFleet('Pwani Haulage');
      const d = aDriver(kilima.did);
      const { freight } = aDeliveredHaul(d.driver.did, d.truck.vehicleId, kilima.did);
      joins(pwani.did, d);
      const place = nearestPlace(freight.pickupLocation!)!.name;
      const lane = dispatch.laneCarriage({ from: place, to: place, since: 0, until: Date.now() + 60_000 });
      expect(lane.carriers).toEqual([{ kind: 'fleet', id: kilima.did, loads: 1 }]);
    });

    it('its consignment notes stay readable by it, and are never readable by the new fleet', () => {
      const kilima = aFleet('Kilima Logistics');
      const pwani = aFleet('Pwani Haulage');
      const d = aDriver(kilima.did);
      const { freight } = aDeliveredHaul(d.driver.did, d.truck.vehicleId, kilima.did);
      joins(pwani.did, d);
      expect(notes.isParty(freight, kilima.did)).toBe(true);
      expect(notes.isParty(freight, pwani.did)).toBe(false);
      expect(notes.partiesOf(freight)).toContain(kilima.did);
      expect(notes.partiesOf(freight)).not.toContain(pwani.did);
      expect(notes.noteFor(freight.freightId).carrier).toMatchObject({ name: 'Kilima Logistics' });
    });

    it('an upheld claim weeks later takes the money back from the fleet that was paid, not the one they joined', () => {
      const kilima = aFleet('Kilima Logistics');
      const pwani = aFleet('Pwani Haulage');
      const d = aDriver(kilima.did);
      // An award needs a company that pays: one that has stated cover for dedicated freight (the user, 2026-10-13).
      entities.setInsurance(entities.requireForJurisdiction('KE').entityId, { lane: 'dedicated', freeLimit: 5000 }, 'Amina Otieno');
      const { freight, vendor } = aDeliveredHaul(d.driver.did, d.truck.vehicleId, kilima.did);
      expect(freight.driverPayee).toMatchObject({ payeeDid: kilima.did });
      const owedKilima = owedTo(kilima.did);
      joins(pwani.did, d);

      dispatch.openFreightClaim(freight.freightId, vendor.vendorId, { kind: 'damaged', description: 'Crushed' });
      const decided = dispatch.resolveFreightClaim(freight.freightId, { decision: 'upheld', award: 40, note: 'Photo shows crush damage' });
      expect(decided.clawback?.amount).toBeGreaterThan(0);
      expect(owedTo(kilima.did)).toBeCloseTo(owedKilima - decided.clawback!.amount, 2);
      expect(owedTo(pwani.did)).toBe(0);
      entities.setInsurance(entities.requireForJurisdiction('KE').entityId, { lane: 'dedicated', freeLimit: null }, 'Amina Otieno');
    });
  });

  /* ------------------------------------------------------------- the sign-in follows -- */

  describe('the sign-in follows the driver', () => {
    it('re-points their person link at the new fleet and ends every session that carried the old one', () => {
      const kilima = aFleet('Kilima Logistics');
      const pwani = aFleet('Pwani Haulage');
      const d = aDriver(kilima.did);
      const person = persons.findByPhone(d.phone)!;
      const old = auth.mintActorToken({ role: 'driver', did: d.driver.did, tenant: kilima.did, revocationKey: person.personDid, personDid: person.personDid });
      const consumer = auth.mintActorToken({ role: 'consumer', did: person.personDid, personDid: person.personDid });
      expect(auth.introspect(old.access_token).active).toBe(true);

      joins(pwani.did, d);

      expect(persons.findByDid(person.personDid)!.roles.find((r) => r.role === 'driver')!.tenant).toBe(pwani.did);
      expect(auth.introspect(old.access_token)).toMatchObject({ active: false, reason: 'revoked' });
      // The same person's other sign-ins have nothing to do with which fleet they drive for.
      expect(auth.introspect(consumer.access_token).active).toBe(true);
    });

    it('mints the next email sign-in with the new fleet', async () => {
      const pwani = aFleet('Pwani Haulage');
      const otp = moduleOtp();
      const phone = '+254781999002';
      otp.verify(phone, otp.request(phone).code);
      const opened = accounts().signup({ role: 'driver', email: 'rider@sbg.test', password: 'mkate-na-chai-1', phone, profile: { driver: { displayName: 'Rider', fullName: 'R R', nationalId: '88001122', mobile: phone, licenceClasses: ['bike'] } } });
      expect(auth.introspect(opened.token.access_token).tenant).toBeUndefined();
      const o = offers.offer(pwani.did, phone);
      offers.accept(o.offerId, opened.did);
      expect(auth.introspect(opened.token.access_token).active).toBe(false);
      const again = await accounts().login('rider@sbg.test', 'mkate-na-chai-1');
      expect(auth.introspect(again.token.access_token)).toMatchObject({ active: true, tenant: pwani.did });
    });
  });

  /* ------------------------------------------------------ nobody signs themselves in -- */

  describe('nobody signs themselves into a fleet', () => {
    it('refuses a sign-up carrying a fleet code, and ignores a fleet named inside the form', () => {
      const kilima = aFleet('Kilima Logistics');
      const otp = moduleOtp();
      const phone = '+254781999003';
      otp.verify(phone, otp.request(phone).code);
      expect(() =>
        accounts().signup({ role: 'driver', email: 'coded@sbg.test', password: 'mkate-na-chai-1', phone, profile: { fleetCode: kilima.loginCode, driver: { displayName: 'Coded', fullName: 'C C', nationalId: '88001133', mobile: phone, licenceClasses: ['bike'] } } }),
      ).toThrow(/A fleet adds its own drivers/);

      const phone2 = '+254781999004';
      otp.verify(phone2, otp.request(phone2).code);
      const sneaky = accounts().signup({ role: 'driver', email: 'sneaky@sbg.test', password: 'mkate-na-chai-1', phone: phone2, profile: { driver: { displayName: 'Sneaky', fullName: 'S S', nationalId: '88001144', mobile: phone2, licenceClasses: ['bike'], managerDid: kilima.did }, vehicle: { plate: 'KMSNK 1', vehicleClass: 'bike', energy: 'pedal', managerDid: kilima.did } } });
      expect(drivers.get(sneaky.did).managerDid).toBeUndefined();
      expect(vehicles.list({ managerDid: kilima.did })).toHaveLength(0);
    });
  });

  /* ------------------------------------------------------------- the fleet takes one off -- */

  describe('a fleet takes a driver off', () => {
    it('with a reason the driver is shown; they keep what is theirs and are between fleets, not their own boss', async () => {
      const kilima = aFleet('Kilima Logistics');
      const d = aDriver(kilima.did);
      const { freight } = aDeliveredHaul(d.driver.did, d.truck.vehicleId, kilima.did);
      const left = moves.remove(kilima.did, d.driver.did, { reason: 'left' });
      expect(left.managerDid).toBeUndefined();
      expect(left.removedFrom).toMatchObject({ fleetDid: kilima.did, companyName: 'Kilima Logistics', reason: 'left' });
      expect(drivers.isIndependent(left)).toBe(false);
      expect(drivers.canOperate(d.driver.did)).toBe(false);
      expect(drivers.offRoadReasons(d.driver.did)[0]).toMatch(/not in a fleet — Kilima Logistics took you off/);
      // The fleet keeps what it did.
      expect(dispatch.fleetJobsPage(kilima.did, (x) => x, {} as never).items.map((r) => r.freightId)).toEqual([freight.freightId]);
      // No public page: between fleets is not an owner-driver.
      expect(ownerDrivers(drivers.list()).map((x) => x.did)).not.toContain(d.driver.did);

      await settle();
      const [told] = notifications.inboxFor(d.driver.did);
      expect(told).toMatchObject({ kind: 'roster_changed', title: 'Kilima Logistics took you off their fleet' });
      expect(told.body).toContain('They say you no longer work for them.');
      expect(notifications.inboxFor(kilima.did)[0].title).toBe(`${d.driver.displayName} is off your fleet`);
    });

    it('cannot start a shift on the fleet’s truck — or anyone’s — until a fleet takes them on; then on that fleet’s', () => {
      const kilima = aFleet('Kilima Logistics');
      const pwani = aFleet('Pwani Haulage');
      const d = aDriver(kilima.did);
      moves.remove(kilima.did, d.driver.did, { reason: 'ended' });
      expect(() => fleet.couple(d.driver.did, d.truck.vehicleId)).toThrow(/not in a fleet — Kilima Logistics took you off/);
      expect(() => fleet.couple(d.driver.did, aTruck().vehicleId)).toThrow(/not in a fleet/);

      joins(pwani.did, d);
      expect(drivers.get(d.driver.did).removedFrom).toBeUndefined();
      expect(() => fleet.couple(d.driver.did, d.truck.vehicleId)).toThrow(/not one of your fleet's vehicles/);
      expect(fleet.couple(d.driver.did, aTruck(pwani.did).vehicleId).status).toBe('active');
    });

    it('ends a shift with nothing aboard; refuses while a load is in their hands or they are on one of the fleet’s runs', () => {
      const kilima = aFleet('Kilima Logistics');
      const onShift = aDriver(kilima.did);
      fleet.couple(onShift.driver.did, onShift.truck.vehicleId);
      moves.remove(kilima.did, onShift.driver.did, { reason: 'left' });
      expect(fleet.activeForDriver(onShift.driver.did)).toBeUndefined();

      const loaded = aDriver(kilima.did);
      const at = { lat: -1.2, lng: 36.8 };
      const f = dispatch.registerFreight({ description: 'Cement', pickupLocation: at, pickupLabel: 'Depot', destLabel: 'Site', destLocation: at, weightKg: 200, packaging: 'palletised' });
      fleet.couple(loaded.driver.did, loaded.truck.vehicleId);
      dispatch.assign(f.freightId, loaded.driver.did, { managerDid: kilima.did });
      expect(() => moves.remove(kilima.did, loaded.driver.did, { reason: 'left' })).toThrow(new RegExp(`${loaded.driver.displayName} is carrying ${f.code} — it has to be delivered or handed back`));
      expect(drivers.get(loaded.driver.did).managerDid).toBe(kilima.did);

      const rostered = aDriver(kilima.did);
      const line = corridors.publish(corridors.proposeLine({ managerDid: kilima.did, company: 'Kilima Logistics', name: 'Nairobi – Nakuru RM', originZone: 'Nairobi RM', destZone: 'Nakuru RM', vehicleType: 'truck' }).corridorId, 'did:glos:staff');
      const run = departures.declare({ managerDid: kilima.did, corridorId: line.corridorId, vehicleId: rostered.truck.vehicleId, leavesAt: new Date(Date.now() + DAY).toISOString(), capacityKg: 6000, capacityM3: 40, basis: 'per_trip', amount: 450 });
      departures.assignDriver(run.departureId, kilima.did, { did: rostered.driver.did, name: rostered.driver.displayName });
      expect(() => moves.remove(kilima.did, rostered.driver.did, { reason: 'left' })).toThrow(/is on the Nairobi – Nakuru RM run — put somebody else on it first/);
    });

    it('only its own drivers, and "other" needs the fleet’s own words', () => {
      const kilima = aFleet('Kilima Logistics');
      const pwani = aFleet('Pwani Haulage');
      const d = aDriver(kilima.did);
      expect(() => moves.remove(pwani.did, d.driver.did, { reason: 'left' })).toThrow(/not in your fleet/);
      expect(() => moves.remove(kilima.did, d.driver.did, { reason: 'other' })).toThrow(/in your own words/);
      expect(drivers.get(d.driver.did).managerDid).toBe(kilima.did);
      moves.remove(kilima.did, d.driver.did, { reason: 'other', note: 'Never came back after leave' });
      expect(drivers.get(d.driver.did).removedFrom?.note).toBe('Never came back after leave');
    });

    it('ends their sessions, and the person link names no fleet', () => {
      const kilima = aFleet('Kilima Logistics');
      const d = aDriver(kilima.did);
      const person = persons.findByPhone(d.phone)!;
      const old = auth.mintActorToken({ role: 'driver', did: d.driver.did, tenant: kilima.did, revocationKey: person.personDid, personDid: person.personDid });
      moves.remove(kilima.did, d.driver.did, { reason: 'left' });
      expect(auth.introspect(old.access_token)).toMatchObject({ active: false, reason: 'revoked' });
      expect(persons.findByDid(person.personDid)!.roles.find((r) => r.role === 'driver')!.tenant).toBeUndefined();
    });
  });

  /* ------------------------------------------------- the driver leaves, alone -- */

  /**
   * THE USER, 2026-10-11: a driver leaves a fleet BY THEMSELVES, once their shift has ended and no load is on them;
   * the office is told. Nobody's leave is asked — a driver who had to be let go could be kept.
   */
  /**
   * THE USER, 2026-10-12: "they should become courier at once if a bike or motorcycle."
   *
   * A driver who is in no fleet had one way back onto the road: another fleet's offer. Now the record they already
   * have becomes a courier's — at once on a bicycle, exactly as a stranger signing up on one is (a motorcycle has been
   * checked first, like a van, since 2026-10-30: the owner, "Motorcycle and up").
   */
  describe('a driver who is in no fleet rides for themselves', () => {
    /** A rider a fleet added itself: light registry, so cleared the moment they were registered. */
    function aRider(managerDid: string, classes: string[] = ['bike']) {
      seq += 1;
      const phone = `+2547820${seq}00`;
      const d = drivers.register({ displayName: `Rider ${seq}`, fullName: `R ${seq}`, nationalId: `ID-RA-${seq}`, mobile: phone, licenceClasses: classes, criminalRecordClear: true, managerDid } as never);
      persons.attachRole(phone, 'driver', d.did, managerDid);
      return { driver: drivers.get(d.did), phone };
    }
    const ownedBy = (did: string) => vehicles.list().filter((v) => (v as { ownerDriverDid?: string }).ownerDriverDid === did);

    it('on a bicycle they are a courier at once: the same record, a country, a company, and a vehicle of their own to start on', () => {
      const kilima = aFleet('Kilima Logistics');
      const r = aRider(kilima.did);
      const before = drivers.get(r.driver.did);
      const kept = { driverId: before.driverId, badgeId: before.badgeId, displayName: before.displayName, classes: [...before.licence.classes] };
      moves.leave(r.driver.did);
      expect(drivers.canOperate(r.driver.did)).toBe(false); // in no fleet: nobody to drive for
      expect(drivers.isIndependent(drivers.get(r.driver.did))).toBe(false);

      // What it would take, read before anything is asked of them.
      const terms = moves.rideAloneTerms(r.driver.did);
      const kenya = entities.forJurisdiction('KE')!;
      expect(terms).toMatchObject({ offered: true, classes: ['bike'] });
      expect(terms).not.toHaveProperty('why');
      expect(terms.countries).toEqual(expect.arrayContaining([{ jurisdiction: 'KE', companyName: kenya.name }]));

      const done = moves.rideAlone(r.driver.did, { country: 'ke', vehicleClass: 'bike', energy: 'pedal', plate: 'kmdx 123a' });
      const now = drivers.get(r.driver.did);
      // A COURIER: contracted where they live, by that country's company — and no longer "between fleets".
      expect(done.companyName).toBe(kenya.name);
      expect(now).toMatchObject({ jurisdiction: 'KE', entityId: kenya.entityId, status: 'ACTIVE' });
      expect(now.managerDid).toBeUndefined();
      expect(now.removedFrom).toBeUndefined();
      expect(drivers.isIndependent(now)).toBe(true);
      expect(drivers.canOperate(r.driver.did)).toBe(true);
      // THE SAME RECORD: nothing was registered twice, and what was theirs still is.
      expect({ driverId: now.driverId, badgeId: now.badgeId, displayName: now.displayName, classes: now.licence.classes }).toEqual(kept);
      // PAID AS ONE: the money for work they do now is theirs, from the company that contracts them.
      expect(drivers.payeeOf(r.driver.did)).toEqual({ entityId: kenya.entityId, payeeDid: r.driver.did });
      // THEIR OWN VEHICLE: no fleet's, recorded as theirs, and on their screen before they have ever driven it.
      expect(done.vehicle).toMatchObject({ plate: 'KMDX 123A', vehicleClass: 'bike', ownerType: 'driver_owned', ownerDriverDid: r.driver.did });
      expect(done.vehicle!.managerDid).toBeUndefined();
      expect(fleet.recentVehicles(r.driver.did).map((v) => v.vehicleId)).toEqual([done.vehicle!.vehicleId]);
      expect(() => fleet.couple(r.driver.did, done.vehicle!.vehicleId)).not.toThrow();
      // Asking again: they already are one.
      expect(moves.rideAloneTerms(r.driver.did)).toMatchObject({ offered: false, why: 'You already ride for yourself', classes: [], countries: [] });
    });

    it('a rider a fleet TOOK OFF has the same way back as one who left', () => {
      const kilima = aFleet('Kilima Logistics');
      const r = aRider(kilima.did, ['bike']);
      moves.remove(kilima.did, r.driver.did, { reason: 'ended' });
      expect(moves.rideAloneTerms(r.driver.did)).toMatchObject({ offered: true, classes: ['bike'] });
      moves.rideAlone(r.driver.did, { country: 'KE', vehicleClass: 'bike', energy: 'pedal', plate: 'BLUE FRAME 7' });
      expect(drivers.isIndependent(drivers.get(r.driver.did))).toBe(true);
    });

    /**
     * THE USER, 2026-10-15: "a driver with no fleet should be able to drive for themselves." On anything heavier than a
     * motorcycle that is what a courier signing up on a van meets: their ID and licence, read by staff, and their record
     * checked by the network itself — asked from the app, decided in the queue staff already have.
     */
    const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const papersOf = (did: string) => ({ idCopyRef: media.upload({ ownerDid: did, kind: 'kyc_id', dataUrl: PNG }).mediaId, licenceCopyRef: media.upload({ ownerDid: did, kind: 'kyc_licence', dataUrl: PNG }).mediaId });
    const aTruckerOutOf = (fleetName: string) => {
      const fleetCo = aFleet(fleetName);
      const t = aDriver(fleetCo.did);
      moves.leave(t.driver.did);
      return { fleetCo, did: t.driver.did };
    };

    it('a motorcycle or anything heavier is an ASK: offered, the check said, their own photographs — and nothing about them changes while it waits', () => {
      const { did } = aTruckerOutOf('Kilima Logistics');
      expect(moves.rideAloneTerms(did)).toMatchObject({ offered: true, check: true, classes: ['truck'], bodies: expect.arrayContaining([{ id: 'flatbed', label: 'Flatbed (open)' }]) });
      const owned = ownedBy(did).length;
      // Refused before anything is written: no photographs, a truck with no body, somebody else's photograph.
      expect(() => moves.rideAlone(did, { country: 'KE', vehicleClass: 'truck', energy: 'diesel', truckSubtype: 'flatbed', plate: 'KCA 001T' })).toThrow(/photograph of your ID card and one of your driving licence/);
      expect(() => moves.rideAlone(did, { country: 'KE', vehicleClass: 'truck', energy: 'diesel', plate: 'KCA 001T', ...papersOf(did) })).toThrow(/what body your truck has/);
      expect(() => moves.rideAlone(did, { country: 'KE', vehicleClass: 'truck', energy: 'diesel', truckSubtype: 'flatbed', plate: 'KCA 001T', ...papersOf('did:glos:somebody-else') })).toThrow(/could not be attached/);
      expect(drivers.get(did).courierAsk).toBeUndefined();

      const done = moves.rideAlone(did, { country: 'ke', vehicleClass: 'truck', energy: 'diesel', truckSubtype: 'flatbed', plate: 'kca 001t', ...papersOf(did) });
      expect(done.asked).toMatchObject({ country: 'KE', vehicleClass: 'truck', truckSubtype: 'flatbed', plate: 'KCA 001T' });
      expect(done.vehicle).toBeUndefined();
      // Still in no fleet, still nobody's courier, no vehicle of their own yet.
      const now = drivers.get(did);
      expect(now.removedFrom).toBeDefined();
      expect(drivers.isIndependent(now)).toBe(false);
      expect(drivers.canOperate(did)).toBe(false);
      expect(ownedBy(did)).toHaveLength(owned);
      // What they read now, and staff's queue has them.
      expect(moves.rideAloneTerms(did)).toMatchObject({ offered: false, check: true, waiting: { country: 'KE', vehicleClass: 'truck', plate: 'KCA 001T' }, classes: [], countries: [] });
      expect(moves.rideAloneTerms(did)).not.toHaveProperty('why');
      expect(drivers.kycQueue().map((d) => d.did)).toContain(did);
      // Asked twice: the one waiting stands.
      expect(() => moves.rideAlone(did, { country: 'KE', vehicleClass: 'truck', energy: 'diesel', truckSubtype: 'flatbed', plate: 'KCA 002T', ...papersOf(did) })).toThrow(/asked already/);
    });

    it('staff approve with their OWN record check, the vehicle is registered first, and the same record becomes a courier’s — told on their phone', async () => {
      const { did } = aTruckerOutOf('Kilima Logistics');
      const kept = { driverId: drivers.get(did).driverId, badgeId: drivers.get(did).badgeId };
      const papers = papersOf(did);
      moves.rideAlone(did, { country: 'KE', vehicleClass: 'truck', energy: 'diesel', truckSubtype: 'tipper', plate: 'KCB 777T', ...papers });
      // The fleet said its driver's record was clear; that is not the network's check of somebody it contracts itself — where
      // the law of the country asks a driver's record at all (2026-12-15, E5: the country's tick list, one function). 2026-12-16 —
      // and where the country did not ask it when the fleet signed them up, the fleet's tick was not even kept (data minimisation).
      expect(drivers.get(did).criminalRecordClear).toBe(false);
      useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['driver'] } } }));
      try {
        expect(() => moves.decideRideAlone(did, { approve: true, by: 'Amina Otieno' })).toThrow(/checked their record/);
      } finally {
        useCountryRuleBook(undefined);
      }
      expect(drivers.isIndependent(drivers.get(did))).toBe(false);

      const kenya = entities.forJurisdiction('KE')!;
      const rides = moves.decideRideAlone(did, { approve: true, by: 'Amina Otieno', criminalRecordClear: true });
      // Kenya asks no driver's record here (no tick list in this test): nothing of a record is kept, staff's tick neither.
      expect(rides).toMatchObject({ jurisdiction: 'KE', entityId: kenya.entityId, status: 'ACTIVE', criminalRecordClear: false, kyc: { checkedBy: 'Amina Otieno', photosDeletedAt: expect.any(String) } });
      // What was checked is kept; the two photographs are deleted at the decision (the owner, 2026-10-30).
      expect([rides.kyc?.idCopyRef, rides.kyc?.licenceCopyRef]).toEqual([undefined, undefined]);
      expect([media.get(papers.idCopyRef), media.get(papers.licenceCopyRef)]).toEqual([undefined, undefined]);
      expect(rides.courierAsk).toBeUndefined();
      expect(rides.removedFrom).toBeUndefined();
      expect(drivers.isIndependent(rides)).toBe(true);
      expect({ driverId: rides.driverId, badgeId: rides.badgeId }).toEqual(kept);
      const [truck] = ownedBy(did);
      expect(truck).toMatchObject({ plate: 'KCB 777T', vehicleClass: 'truck', truckSubtype: 'tipper', ownerType: 'driver_owned' });
      expect(fleet.recentVehicles(did).map((v) => v.vehicleId)).toEqual([truck.vehicleId]);
      expect(() => fleet.couple(did, truck.vehicleId)).not.toThrow();
      expect(drivers.kycQueue().map((d) => d.did)).not.toContain(did);
      expect(() => moves.decideRideAlone(did, { approve: true, criminalRecordClear: true })).toThrow(/already decided/);
      await settle();
      expect(notifications.inboxFor(did)[0]).toMatchObject({ kind: 'papers_checked', title: 'You ride for yourself now' });
      expect(notifications.inboxFor(did)[0].body).toContain(kenya.name);
    });

    it('where the law of the country asks no driver’s record, staff let an ask in without a tick, and none is recorded', () => {
      const { did } = aTruckerOutOf('Kilima Haulage');
      moves.rideAlone(did, { country: 'KE', vehicleClass: 'truck', energy: 'diesel', truckSubtype: 'tipper', plate: 'KCB 778T', ...papersOf(did) });
      useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['shop'] } } }));
      try {
        expect(drivers.recordAsked(drivers.get(did))).toBe(false);
        const rides = moves.decideRideAlone(did, { approve: true, by: 'Amina Otieno' });
        expect(rides).toMatchObject({ status: 'ACTIVE', jurisdiction: 'KE' });
        expect(drivers.isIndependent(rides)).toBe(true);
      } finally {
        useCountryRuleBook(undefined);
      }
    });

    /**
     * 2026-11-03 — WHAT THE VEHICLE RUNS ON (the owner, on ISO 14083: "go ahead"): asked at every door that registers one,
     * refused before anything is written, kept on the vehicle — and a company's system warned before it is refused.
     */
    describe('what the vehicle runs on', () => {
      it('riding alone at once: asked, refused before anything is written, and kept on the bicycle', () => {
        const kilima = aFleet('Kilima Logistics');
        const r = aRider(kilima.did);
        moves.leave(r.driver.did);
        expect(() => moves.rideAlone(r.driver.did, { country: 'KE', vehicleClass: 'bike', plate: 'KMEN 1' })).toThrow(/whether the bicycle is pedalled or electric/);
        expect(() => moves.rideAlone(r.driver.did, { country: 'KE', vehicleClass: 'bike', energy: 'diesel', plate: 'KMEN 1' })).toThrow(/A bicycle is pedalled or electric/);
        expect(() => moves.rideAlone(r.driver.did, { country: 'KE', vehicleClass: 'bike', energy: 'coal' as never, plate: 'KMEN 1' })).toThrow(/Unknown energy: coal/);
        expect(drivers.isIndependent(drivers.get(r.driver.did))).toBe(false);
        expect(ownedBy(r.driver.did)).toHaveLength(0);
        const done = moves.rideAlone(r.driver.did, { country: 'KE', vehicleClass: 'bike', energy: 'electric', plate: 'KMEN 1' });
        expect(done.vehicle).toMatchObject({ vehicleClass: 'bike', energy: 'electric' });
      });

      it('an ask carries it to the vehicle staff approve; an ask made before it was asked is approved without one', () => {
        const { did } = aTruckerOutOf('Kilima Logistics');
        expect(() => moves.rideAlone(did, { country: 'KE', vehicleClass: 'truck', truckSubtype: 'flatbed', plate: 'KCE 001T', ...papersOf(did) })).toThrow(/what the vehicle runs on/);
        expect(() => moves.rideAlone(did, { country: 'KE', vehicleClass: 'truck', energy: 'pedal', truckSubtype: 'flatbed', plate: 'KCE 001T', ...papersOf(did) })).toThrow(/Only a bicycle is pedalled/);
        expect(drivers.get(did).courierAsk).toBeUndefined();
        const asked = moves.rideAlone(did, { country: 'KE', vehicleClass: 'truck', energy: 'electric', truckSubtype: 'flatbed', plate: 'KCE 001T', ...papersOf(did) });
        expect(asked.asked).toMatchObject({ vehicleClass: 'truck', energy: 'electric' });
        moves.decideRideAlone(did, { approve: true, by: 'Amina Otieno', criminalRecordClear: true });
        expect(ownedBy(did)[0]).toMatchObject({ plate: 'KCE 001T', energy: 'electric' });

        // Asked before 2026-11-03: the ask had no energy. Staff approve it as it is; the vehicle says it is not on record.
        const old = aTruckerOutOf('Pwani Haulage');
        moves.rideAlone(old.did, { country: 'KE', vehicleClass: 'truck', energy: 'diesel', truckSubtype: 'tipper', plate: 'KCE 002T', ...papersOf(old.did) });
        delete drivers.get(old.did).courierAsk!.energy;
        moves.decideRideAlone(old.did, { approve: true, by: 'Amina Otieno', criminalRecordClear: true });
        expect(ownedBy(old.did)[0]).toMatchObject({ plate: 'KCE 002T' });
        expect(ownedBy(old.did)[0]).not.toHaveProperty('energy');
      });

      it('a courier signing up with their own vehicle is asked it before anything is written', () => {
        const otp = moduleOtp();
        const phone = '+254781999031';
        otp.verify(phone, otp.request(phone).code);
        const profile = (energy?: string) => ({ driver: { displayName: 'Wanjiru', fullName: 'W W', nationalId: '88003101', mobile: phone, licenceClasses: ['bike'] }, vehicle: { plate: 'KMEN 31', vehicleClass: 'bike', ...(energy ? { energy } : {}) } });
        const before = drivers.list().length;
        expect(() => accounts().signup({ role: 'driver', email: 'wanjiru@sbg.test', password: 'mkate-na-chai-1', phone, profile: profile() })).toThrow(/whether the bicycle is pedalled or electric/);
        expect(() => accounts().signup({ role: 'driver', email: 'wanjiru@sbg.test', password: 'mkate-na-chai-1', phone, profile: profile('petrol') })).toThrow(/A bicycle is pedalled or electric/);
        expect(drivers.list()).toHaveLength(before);
        const opened = accounts().signup({ role: 'driver', email: 'wanjiru@sbg.test', password: 'mkate-na-chai-1', phone, profile: profile('electric') });
        expect(ownedBy(opened.did)[0]).toMatchObject({ plate: 'KMEN 31', vehicleClass: 'bike', energy: 'electric' });
      });

      it('a company’s system is answered as before until the rule is in force, and told which rule and from when', () => {
        const before = Date.parse('2027-01-31T12:00:00Z');
        const after = Date.parse('2027-02-01T00:00:00Z');
        const store: { warned: ApiRuleChange[] } = { warned: [] };
        expect(() => runAsSystemsCall(store, () => vehicles.askEnergy('van', undefined, before))).not.toThrow();
        expect(store.warned.map((r) => r.id)).toEqual(['vehicle-energy']);
        expect(() => runAsSystemsCall({ warned: [] }, () => vehicles.askEnergy('van', undefined, after))).toThrow(/what the vehicle runs on/);
        // A wrong answer is wrong at once, for a system too: only a missing one is given notice.
        expect(() => runAsSystemsCall({ warned: [] }, () => vehicles.askEnergy('van', 'pedal', before))).toThrow(/Only a bicycle is pedalled/);
        // A person in an app is asked from the day it ships.
        expect(() => vehicles.askEnergy('van', '', before)).toThrow(/what the vehicle runs on/);
      });

      it('its owner adds it to a vehicle registered before it was asked, or corrects it', () => {
        const kilima = aFleet('Kilima Logistics');
        const van = vehicles.register({ plate: 'KDEN 1', vehicleClass: 'van', ownerName: 'Kilima', managerDid: kilima.did } as never);
        expect(van).not.toHaveProperty('energy');
        expect(() => vehicles.setEnergy(van.vehicleId, 'pedal')).toThrow(/Only a bicycle is pedalled/);
        expect(vehicles.setEnergy(van.vehicleId, 'diesel')).toMatchObject({ energy: 'diesel' });
        expect(vehicles.setEnergy(van.vehicleId, 'hybrid').energy).toBe('hybrid');
        expect(vehicles.get(van.vehicleId).energy).toBe('hybrid');
      });
    });

    it('staff refuse with a reason the driver reads; they stay as they were, and may ask again', async () => {
      const { did } = aTruckerOutOf('Kilima Logistics');
      const papers = papersOf(did);
      moves.rideAlone(did, { country: 'KE', vehicleClass: 'truck', energy: 'diesel', truckSubtype: 'flatbed', plate: 'KCC 100T', ...papers });
      expect(() => moves.decideRideAlone(did, { approve: false, by: 'Amina Otieno' })).toThrow(/must say why/);
      expect(() => moves.decideRideAlone(did, { approve: false, by: 'Amina Otieno', reason: '   ' })).toThrow(/must say why/);
      const no = moves.decideRideAlone(did, { approve: false, by: 'Amina Otieno', reason: 'The licence photograph is too dark to read.' });
      expect(no.courierAsk).toBeUndefined();
      // Refused: the two photographs are deleted too (the owner, 2026-10-30); they send new ones if they ask again.
      expect([media.get(papers.idCopyRef), media.get(papers.licenceCopyRef)]).toEqual([undefined, undefined]);
      expect(no.removedFrom).toBeDefined();
      expect(drivers.isIndependent(no)).toBe(false);
      expect(ownedBy(did)).toHaveLength(0);
      expect(moves.rideAloneTerms(did)).toMatchObject({ offered: true, check: true, refused: { reason: 'The licence photograph is too dark to read.' } });
      await settle();
      expect(notifications.inboxFor(did)[0]).toMatchObject({ kind: 'papers_checked', title: 'Your ask to ride for yourself was not approved' });
      expect(notifications.inboxFor(did)[0].body).toContain('The licence photograph is too dark to read.');
      // Asking again clears the refusal they read.
      moves.rideAlone(did, { country: 'KE', vehicleClass: 'truck', energy: 'diesel', truckSubtype: 'flatbed', plate: 'KCC 100T', ...papersOf(did) });
      expect(moves.rideAloneTerms(did)).not.toHaveProperty('refused');
    });

    it('a courier on a van is told when their papers are refused and when approved — and that the photos were deleted', async () => {
      // The owner, 2026-10-30: "a refusal message and notification to the driver"; the photos deleted either way.
      const v = drivers.register({ displayName: 'Vanessa', fullName: 'Vanessa Told', nationalId: 'DRV-TOLD-1', mobile: '+254700929292', licenceClasses: ['van'], licenceNumber: 'DL-TOLD-1', licenceExpiresAt: '2031-06-30', criminalRecordClear: true });
      drivers.submitKyc(v.did, papersOf(v.did));
      drivers.decideKyc(v.did, false, 'Amina Otieno', 'The ID photo is blurred.');
      await settle();
      expect(notifications.inboxFor(v.did)[0]).toMatchObject({ kind: 'signup_rejected', title: 'Your papers need another look' });
      expect(notifications.inboxFor(v.did)[0].body).toBe('The ID photo is blurred. The photos you sent have been deleted. Send your ID and licence again when you have them.');

      drivers.submitKyc(v.did, papersOf(v.did));
      drivers.decideKyc(v.did, true, 'Amina Otieno');
      await settle();
      expect(notifications.inboxFor(v.did)[0]).toMatchObject({ kind: 'papers_checked', title: 'Your papers are checked: you can drive' });
      expect(notifications.inboxFor(v.did)[0].body).toContain('The photos you sent have been deleted');

      // A bicycle rider switched on at sign-up: nobody looked at anything, so nothing is said.
      const b = drivers.register({ displayName: 'Bikey', fullName: 'Bikey Quiet', nationalId: 'DRV-TOLD-2', mobile: '+254700929293', licenceClasses: ['bike'] });
      await settle();
      expect(notifications.inboxFor(b.did).filter((n) => n.kind === 'papers_checked')).toEqual([]);
    });

    it('2026-12-27 — which fleet a driver was in is written down as it was then: a move changes nothing before it', () => {
      const kilima = aFleet('Kilima Logistics');
      const pwani = aFleet('Pwani Haulage');
      const { driver } = aDriver(kilima.did);
      const before = Date.now();
      moves.join(driver.did, pwani.did, before + 86_400_000);
      expect([before, before + 86_400_000 - 1, before + 86_400_000].map((at) => drivers.fleetAt(driver.did, at))).toEqual([kilima.did, kilima.did, pwani.did]);
      expect(drivers.fleetAt(driver.did, before - 86_400_000)).toBeUndefined();
      // Taken off: in no fleet from then on.
      const left = moves.remove(pwani.did, driver.did, { reason: 'left' }, before + 2 * 86_400_000);
      expect(drivers.fleetAt(driver.did, before + 2 * 86_400_000 + 1)).toBeUndefined();
      expect(drivers.fleetAt(driver.did, before + 86_400_000)).toBe(pwani.did);
      expect(left).toBeDefined();
    });

    it('taking a fleet’s place while the ask waits ends the ask: they chose', () => {
      const { did } = aTruckerOutOf('Kilima Logistics');
      moves.rideAlone(did, { country: 'KE', vehicleClass: 'truck', energy: 'diesel', truckSubtype: 'flatbed', plate: 'KCD 200T', ...papersOf(did) });
      const pwani = aFleet('Pwani Haulage');
      moves.join(did, pwani.did);
      expect(drivers.get(did).courierAsk).toBeUndefined();
      expect(drivers.kycQueue().map((d) => d.did)).not.toContain(did);
      expect(() => moves.decideRideAlone(did, { approve: true, criminalRecordClear: true })).toThrow(/has not asked/);
    });

    it('one licence that covers a van as well as a bicycle is checked as the van it covers', () => {
      const kilima = aFleet('Kilima Logistics');
      const both = aDriver(kilima.did);
      drivers.get(both.driver.did).licence.classes = ['truck', 'bike'];
      moves.leave(both.driver.did);
      expect(moves.rideAloneTerms(both.driver.did)).toMatchObject({ offered: true, check: true });
      expect(() => moves.rideAlone(both.driver.did, { country: 'KE', vehicleClass: 'bike', energy: 'pedal', plate: 'KMEE 1' })).toThrow(/photograph of your ID card/);
    });

    it('is refused by name — in a fleet, already a courier, suspended, no country, a country we are not in, a vehicle they are not cleared for, no plate — and a refusal leaves them as they were', () => {
      const kilima = aFleet('Kilima Logistics');
      const r = aRider(kilima.did);
      const ask = (over: Partial<{ country: string; vehicleClass: string; plate: string }> = {}) => () =>
        moves.rideAlone(r.driver.did, { country: 'KE', vehicleClass: 'bike', energy: 'pedal', plate: 'KMDY 456B', ...over } as never);

      // Still in a fleet: leaving is its own act, with its own questions.
      expect(ask()).toThrow('You drive for Kilima Logistics. Leave that fleet first: “Your fleet”, under your name');
      expect(moves.rideAloneTerms(r.driver.did)).toMatchObject({ offered: false, classes: [], countries: [] });
      expect(drivers.get(r.driver.did).managerDid).toBe(kilima.did);

      moves.leave(r.driver.did);
      const untouched = () => {
        const d = drivers.get(r.driver.did);
        expect({ own: drivers.isIndependent(d), between: Boolean(d.removedFrom), country: d.jurisdiction, vehicles: ownedBy(r.driver.did).length }).toEqual({ own: false, between: true, country: undefined, vehicles: 0 });
      };
      expect(ask({ country: '' })).toThrow('Say which country you live in: it decides which company you ride for');
      untouched();
      expect(ask({ country: 'Kenya' })).toThrow(/which country you live in/);
      untouched();
      expect(ask({ country: 'zz' })).toThrow('The network does not operate in ZZ yet, so a courier cannot register there');
      untouched();
      expect(ask({ vehicleClass: 'motorcycle' })).toThrow('You are not licence-cleared for a motorcycle. Choose a vehicle you are cleared for');
      untouched();
      expect(ask({ vehicleClass: 'truck' })).toThrow(/not licence-cleared for a truck/);
      untouched();
      expect(ask({ plate: '  ' })).toThrow('A number plate is required');
      untouched();

      drivers.get(r.driver.did).status = 'SUSPENDED';
      expect(ask()).toThrow('Your driver account is suspended, so this cannot be done from here');
      untouched();
      drivers.get(r.driver.did).status = 'ACTIVE';

      // And once done, it is done once.
      ask()();
      expect(ask({ plate: 'KMDZ 789C' })).toThrow('You already ride for yourself');
      expect(ownedBy(r.driver.did)).toHaveLength(1);
    });

    it('a courier who came this way can be offered a place by a fleet like any other — and the bicycle stays theirs', () => {
      const kilima = aFleet('Kilima Logistics');
      const pwani = aFleet('Pwani Haulage');
      const r = aRider(kilima.did);
      moves.leave(r.driver.did);
      const { vehicle } = moves.rideAlone(r.driver.did, { country: 'KE', vehicleClass: 'bike', energy: 'pedal', plate: 'KMEA 111A' });
      joins(pwani.did, r);
      const now = drivers.get(r.driver.did);
      expect(now.managerDid).toBe(pwani.did);
      // A fleet's driver carries neither a residence nor a company of ours: the fleet is who we contract.
      expect(now.jurisdiction).toBeUndefined();
      expect(now.entityId).toBeUndefined();
      // The bicycle is still theirs: joining a fleet does not hand it over.
      expect(vehicles.get(vehicle!.vehicleId)).toMatchObject({ ownerDriverDid: r.driver.did });
      expect(vehicles.get(vehicle!.vehicleId).managerDid).toBeUndefined();
    });

    /**
     * 2026-11-21 — THE OWNER: "can't edit the car details when I made a mistake in the number plate, also I can't add a second
     * car of mine." A courier corrects the plate of a vehicle of their own, adds another of a class their licence covers, and
     * takes one off their list — never two vehicles on one plate, never mid-shift.
     */
    describe('a courier’s own vehicles', () => {
      const courier = (classes: string[] = ['bike'], plate = 'KMDX 12A') => {
        const r = aRider(aFleet('Kilima Logistics').did, classes);
        moves.leave(r.driver.did);
        const { vehicle } = moves.rideAlone(r.driver.did, { country: 'KE', vehicleClass: 'bike', energy: 'pedal', plate });
        return { did: r.driver.did, first: vehicle! };
      };

      it('a plate typed wrong is corrected by its owner: the old one kept with who and when, never one another vehicle carries', () => {
        const { did, first } = courier();
        const fixed = vehicles.correctPlate(first.vehicleId, '  kmdx   123a ', { name: 'Rider', role: 'driver' });
        expect(fixed.plate).toBe('KMDX 123A');
        expect(fixed.plateHistory).toEqual([{ plate: 'KMDX 12A', until: expect.any(String), by: 'Rider', role: 'driver' }]);
        expect(fleet.recentVehicles(did).map((v) => v.plate)).toEqual(['KMDX 123A']);
        // The sticker's code is the same: a typed plate now finds it by the new plate only.
        expect(vehicles.byQr('KMDX 123A')?.vehicleId).toBe(first.vehicleId);
        expect(vehicles.byQr('KMDX 12A')).toBeUndefined();
        expect(() => vehicles.correctPlate(first.vehicleId, 'KMDX 123A', { name: 'Rider', role: 'driver' })).toThrow(/is its plate already/);
        expect(() => vehicles.correctPlate(first.vehicleId, '   ', { name: 'Rider', role: 'driver' })).toThrow(/A number plate is required/);
        // Another courier's plate: refused, and nothing changes on either.
        const other = courier(['bike'], 'KMZZ 900Z');
        expect(() => vehicles.correctPlate(first.vehicleId, 'kmzz 900z', { name: 'Rider', role: 'driver' })).toThrow(/^KMZZ 900Z is on another vehicle in the network already\. If you bought it, ask its owner whether they sold it$/);
        expect([vehicles.get(first.vehicleId).plate, vehicles.get(other.first.vehicleId).plate]).toEqual(['KMDX 123A', 'KMZZ 900Z']);
      });

      it('a second vehicle of their own, at once, of a class their licence covers — on their list beside the first', () => {
        const { did, first } = courier();
        const second = moves.addOwnVehicle(did, { vehicleClass: 'bike', energy: 'electric', plate: ' kmeb 456b ' });
        expect(second).toMatchObject({ plate: 'KMEB 456B', vehicleClass: 'bike', energy: 'electric', ownerType: 'driver_owned', ownerDriverDid: did, status: 'ACTIVE' });
        expect(second.managerDid).toBeUndefined();
        expect(fleet.recentVehicles(did).map((v) => v.vehicleId).sort()).toEqual([first.vehicleId, second.vehicleId].sort());
        expect(fleet.recentVehicles(did).every((v) => v.own === true)).toBe(true);
        expect(() => fleet.couple(did, second.vehicleId)).not.toThrow();
        fleet.uncouple(did);
        // What a signing-up courier is asked, no looser.
        expect(() => moves.addOwnVehicle(did, { vehicleClass: 'motorcycle', energy: 'petrol', plate: 'KMCA 1M' })).toThrow(/^You are not licence-cleared for a motorcycle\. Choose a vehicle you are cleared for$/);
        expect(() => moves.addOwnVehicle(did, { vehicleClass: 'bike', plate: 'KMEN 2' })).toThrow(/whether the bicycle is pedalled or electric/);
        expect(() => moves.addOwnVehicle(did, { vehicleClass: 'bike', energy: 'pedal', plate: ' ' })).toThrow(/A number plate is required/);
        expect(() => moves.addOwnVehicle(did, { vehicleClass: 'bike', energy: 'pedal', plate: 'kmeb 456b' })).toThrow(/^KMEB 456B is on another vehicle in the network already/);
        expect(vehicles.list().filter((v) => v.ownerDriverDid === did)).toHaveLength(2);
      });

      it('every vehicle of their own stays on their list, however many: the history keeps five', () => {
        const { did, first } = courier(['bike']);
        const more = [1, 2, 3, 4, 5].map((n) => moves.addOwnVehicle(did, { vehicleClass: 'bike', energy: 'pedal', plate: `KMOWN ${n}` }));
        expect(fleet.recentVehicles(did).map((v) => v.vehicleId).sort()).toEqual([first, ...more].map((v) => v.vehicleId).sort());
      });

      it('a fleet’s driver adds none — the office registers its vehicles; somebody between fleets rides for themselves first', () => {
        const kilima = aFleet('Kilima Logistics');
        const r = aRider(kilima.did);
        expect(() => moves.addOwnVehicle(r.driver.did, { vehicleClass: 'bike', energy: 'pedal', plate: 'KMFL 1' })).toThrow(/^You drive for Kilima Logistics: its office registers its vehicles$/);
        moves.leave(r.driver.did);
        expect(() => moves.addOwnVehicle(r.driver.did, { vehicleClass: 'bike', energy: 'pedal', plate: 'KMFL 1' })).toThrow(/You do not ride for yourself yet/);
        expect(vehicles.list().filter((v) => v.plate === 'KMFL 1')).toEqual([]);
      });

      it('one taken off their list: theirs alone, not mid-shift; its plate free again for the vehicle that really carries it', () => {
        const { did, first } = courier();
        const second = moves.addOwnVehicle(did, { vehicleClass: 'bike', energy: 'electric', plate: 'KMEC 789C' });
        const someone = courier(['bike'], 'KMYY 1Y');
        expect(() => moves.retireOwnVehicle(someone.did, second.vehicleId)).toThrow(/^Only the driver who owns this vehicle takes it off their list$/);
        fleet.couple(did, second.vehicleId);
        expect(() => moves.retireOwnVehicle(did, second.vehicleId)).toThrow(/^A shift is running on KMEC 789C: end it first$/);
        fleet.uncouple(did);
        expect(moves.retireOwnVehicle(did, second.vehicleId).status).toBe('RETIRED');
        expect(fleet.recentVehicles(did).map((v) => v.vehicleId)).toEqual([first.vehicleId]);
        expect(() => moves.retireOwnVehicle(did, second.vehicleId)).toThrow(/off your list already/);
        expect(() => vehicles.correctPlate(second.vehicleId, 'KMEC 790C', { name: 'Rider', role: 'driver' })).toThrow(/retired/);
        // Its plate is free: the vehicle that really carries it can be added.
        expect(moves.addOwnVehicle(did, { vehicleClass: 'bike', energy: 'electric', plate: 'KMEC 789C' }).status).toBe('ACTIVE');
        // A fleet's vehicle is never a courier's to take off.
        const truck = aTruck(aFleet('Pwani Haulage').did);
        expect(() => moves.retireOwnVehicle(did, truck.vehicleId)).toThrow(/Only the driver who owns this vehicle/);
      });

      it('a fleet corrects its truck’s plate: the runs it has not left on yet say the new one', () => {
        const kilima = aFleet('Kilima Logistics');
        const d = aDriver(kilima.did);
        const line = corridors.publish(corridors.proposeLine({ managerDid: kilima.did, company: 'Kilima Logistics', name: 'Nairobi – Mombasa PL', originZone: 'Nairobi PL', destZone: 'Mombasa PL', vehicleType: 'truck' }).corridorId, 'did:glos:staff');
        const run = departures.declare({ managerDid: kilima.did, corridorId: line.corridorId, vehicleId: d.truck.vehicleId, leavesAt: new Date(Date.now() + DAY).toISOString(), capacityKg: 6000, capacityM3: 40, basis: 'per_trip', amount: 450 });
        const was = d.truck.plate;
        const fixed = vehicles.correctPlate(d.truck.vehicleId, 'KCX 900T', { name: 'Kilima office', role: 'fleet' });
        expect(departures.plateCorrected(d.truck.vehicleId, fixed.plate)).toBe(1);
        expect(departures.require(run.departureId).plate).toBe('KCX 900T');
        expect(fixed.plateHistory).toEqual([expect.objectContaining({ plate: was, role: 'fleet' })]);
      });

      it('a plate is kept as typed — an S stays an S; spaces between its parts come to one', () => {
        const { did } = courier(['bike'], 'KSS 1A');
        expect(vehicles.list().filter((v) => v.ownerDriverDid === did).map((v) => v.plate)).toEqual(['KSS 1A']);
        expect(moves.addOwnVehicle(did, { vehicleClass: 'bike', energy: 'pedal', plate: ' kss   777s ' }).plate).toBe('KSS 777S');
        // Two spaces typed where the record has one are the same plate.
        expect(() => moves.addOwnVehicle(did, { vehicleClass: 'bike', energy: 'pedal', plate: 'KSS  777S' })).toThrow(/^KSS 777S is on another vehicle in the network already/);
        // Kept that way by every door, riding for yourself as much as adding one.
        expect(vehicles.get(courier(['bike'], ' kmsp   2a ').first.vehicleId).plate).toBe('KMSP 2A');
      });

      /**
       * 2026-11-21 — THE OWNER: "add the check". Every door that registers a vehicle asks the plate first, before anything is
       * written: riding for yourself, at once or as an ask; staff approving an ask whose plate went onto another vehicle since.
       */
      it('every door asks the plate first: riding for yourself, at once or as an ask; staff approving an ask taken since', () => {
        const { first } = courier(['bike'], 'KMDO 1A');
        const r = aRider(aFleet('Kilima Logistics').did);
        moves.leave(r.driver.did);
        expect(() => moves.rideAlone(r.driver.did, { country: 'KE', vehicleClass: 'bike', energy: 'pedal', plate: 'kmdo 1a' })).toThrow(/^KMDO 1A is on another vehicle in the network already\. If you bought it, ask its owner whether they sold it$/);
        // Nothing changed: still between fleets, no vehicle of theirs.
        expect(drivers.get(r.driver.did).removedFrom).toBeDefined();
        expect(ownedBy(r.driver.did)).toEqual([]);
        expect(vehicles.get(first.vehicleId).status).toBe('ACTIVE');

        const { did } = aTruckerOutOf('Pwani Haulage');
        expect(() => moves.rideAlone(did, { country: 'KE', vehicleClass: 'truck', energy: 'diesel', truckSubtype: 'flatbed', plate: 'KMDO 1A', ...papersOf(did) })).toThrow(/on another vehicle in the network already/);
        expect(drivers.get(did).courierAsk).toBeUndefined();
        moves.rideAlone(did, { country: 'KE', vehicleClass: 'truck', energy: 'diesel', truckSubtype: 'flatbed', plate: 'KCPT 9T', ...papersOf(did) });
        // While it waited, the plate went onto another vehicle: the approval is refused and nothing about them changes.
        vehicles.register({ plate: 'KCPT 9T', vehicleClass: 'truck', truckSubtype: 'flatbed', ownerName: 'X', managerDid: aFleet('Lake Haulage').did } as never);
        expect(() => moves.decideRideAlone(did, { approve: true, by: 'Amina Otieno', criminalRecordClear: true })).toThrow(/^KCPT 9T is on another vehicle in the network already/);
        expect(drivers.get(did).courierAsk).toMatchObject({ plate: 'KCPT 9T' });
        expect(ownedBy(did)).toEqual([]);
      });

      it('taken off, sold or scrapped: never with a run waiting for it — put the run on another vehicle first', () => {
        const kilima = aFleet('Kilima Logistics');
        const d = aDriver(kilima.did);
        const line = corridors.publish(corridors.proposeLine({ managerDid: kilima.did, company: 'Kilima Logistics', name: 'Nairobi – Mombasa TO', originZone: 'Nairobi TO', destZone: 'Mombasa TO', vehicleType: 'truck' }).corridorId, 'did:glos:staff');
        const run = departures.declare({ managerDid: kilima.did, corridorId: line.corridorId, vehicleId: d.truck.vehicleId, leavesAt: new Date(Date.now() + DAY).toISOString(), capacityKg: 6000, capacityM3: 40, basis: 'per_trip', amount: 450 });
        const take = () => takeOffVehicle({ vehicles, fleet, departures }, d.truck.vehicleId);
        expect(take).toThrow(new RegExp(`^${d.truck.plate} is on the Nairobi – Mombasa TO run leaving ${run.leavesAt.slice(0, 10)}, not left yet: put the run on another vehicle first$`));
        departures.swapVehicle(run.departureId, kilima.did, aTruck(kilima.did).vehicleId);
        fleet.couple(d.driver.did, d.truck.vehicleId);
        expect(take).toThrow(/^A shift is running on .*: end it first$/);
        fleet.uncouple(d.driver.did);
        expect(take().status).toBe('RETIRED');
        expect(take).toThrow(/is off the list already/);
        // Its plate is free for whoever carries it now.
        expect(vehicles.plateTaken(d.truck.plate)).toBe(false);
      });
    });
  });

  describe('a driver leaves their fleet, by themselves', () => {
    /** A parcel a shop scanned to this driver's badge over its counter: not in a bag, not a freight load. */
    function handedAParcel(badgeId: string) {
      seq += 1;
      const hours = { open: '08:00', close: '18:00' };
      const shop = agents.register({
        shopName: `Counter ${seq}`, zone: 'Nairobi', location: { lat: -1.2, lng: 36.8 }, landmark: 'x', shelf: { rows: 3, cols: 3 },
        openingHours: { mon: hours, tue: hours, wed: hours, thu: hours, fri: hours, sat: hours, sun: null },
        fullName: `Owner ${seq}`, nationalId: `ID-LV-${seq}`, mobile: `+2547990${seq}0`, deviceImei: `IMEI-LV-${seq}`,
        requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true },
      } as never);
      agents.submitKyc(shop.did, { idCopyRef: 'i.jpg', tradingLicenceRef: 'l.jpg', shopPhotoRefs: ['s.jpg'] } as never);
      agents.decideKyc(shop.did, true, undefined, undefined, '2099-12-31');
      gate.topUp(shop.did, 50);
      const parcelId = `QR-LV-${seq}`;
      parcels.accept({ agentDid: shop.did, parcelId, size: 'M', destZone: 'Z', senderMobile: '+1', receiverMobile: '+2', dropoffPhotoRef: photoBy(shop.did) } as never);
      const p = parcels.get(parcelId);
      p.status = 'On_Bus';
      p.driverBadgeId = badgeId;
      return p;
    }
    const aRunTomorrow = (fleetDid: string, d: { driver: FleetDriver; truck: { vehicleId: string } }, name = 'Nairobi – Nakuru LV') => {
      const line = corridors.publish(corridors.proposeLine({ managerDid: fleetDid, company: 'Kilima Logistics', name, originZone: `${name} A`, destZone: `${name} B`, vehicleType: 'truck' }).corridorId, 'did:glos:staff');
      const run = departures.declare({ managerDid: fleetDid, corridorId: line.corridorId, vehicleId: d.truck.vehicleId, leavesAt: new Date(Date.now() + DAY).toISOString(), capacityKg: 6000, capacityM3: 40, basis: 'per_trip', amount: 450 });
      departures.assignDriver(run.departureId, fleetDid, { did: d.driver.did, name: d.driver.displayName });
      return run;
    };

    it('leaves at once: between fleets, told what that means in their own voice — and the office is told, and keeps what it did', async () => {
      const kilima = aFleet('Kilima Logistics');
      const d = aDriver(kilima.did);
      const { freight } = aDeliveredHaul(d.driver.did, d.truck.vehicleId, kilima.did);

      const { driver: left, companyName, runs } = moves.leave(d.driver.did);
      expect([companyName, runs]).toEqual(['Kilima Logistics', []]);
      expect(left.managerDid).toBeUndefined();
      expect(left.removedFrom).toMatchObject({ fleetDid: kilima.did, companyName: 'Kilima Logistics', reason: 'own' });
      // Nobody's words and nobody's name are on it: nobody else did this.
      expect(left.removedFrom).not.toHaveProperty('note');
      expect(left.removedFrom).not.toHaveProperty('by');
      expect(drivers.isIndependent(left)).toBe(false);
      expect(drivers.canOperate(d.driver.did)).toBe(false);
      expect(drivers.offRoadReasons(d.driver.did)[0]).toMatch(/^you are not in a fleet — you left Kilima Logistics on .+, and a fleet has to offer you a place first$/);
      // The fleet keeps what it did.
      expect(dispatch.fleetJobsPage(kilima.did, (x) => x, {} as never).items.map((r) => r.freightId)).toEqual([freight.freightId]);

      await settle();
      const [told] = notifications.inboxFor(d.driver.did);
      expect(told).toMatchObject({ kind: 'roster_changed', title: 'You left Kilima Logistics' });
      expect(told.body).not.toMatch(/took you off|They say/);
      const [office] = notifications.inboxFor(kilima.did);
      expect(office.title).toBe(`${d.driver.displayName} left your fleet`);
      expect(office.body).toBe(`${d.driver.displayName} left Kilima Logistics by their own choice. Every trip they did for you stays in your records and on your earnings statement.`);
    });

    it('not while a shift is running: they end it first, and then nothing else is asked', () => {
      const kilima = aFleet('Kilima Logistics');
      const d = aDriver(kilima.did);
      fleet.couple(d.driver.did, d.truck.vehicleId);
      expect(() => moves.leave(d.driver.did)).toThrow('Finish this first: you are on a shift — end it first');
      expect(drivers.get(d.driver.did).managerDid).toBe(kilima.did);
      expect(fleet.activeForDriver(d.driver.did)).toBeDefined(); // not ended for them, as an office taking them off would
      fleet.uncouple(d.driver.did);
      expect(moves.leave(d.driver.did).driver.managerDid).toBeUndefined();
    });

    it('not with anything in their hands — a load, a parcel a shop handed over, a run that has left — each said by name', () => {
      const kilima = aFleet('Kilima Logistics');
      const at = { lat: -1.2, lng: 36.8 };

      const loaded = aDriver(kilima.did);
      const freight = dispatch.registerFreight({ description: 'Cement', pickupLocation: at, pickupLabel: 'Depot', destLabel: 'Site', destLocation: at, weightKg: 200, packaging: 'palletised' });
      fleet.couple(loaded.driver.did, loaded.truck.vehicleId);
      dispatch.assign(freight.freightId, loaded.driver.did, { managerDid: kilima.did });
      fleet.uncouple(loaded.driver.did);
      expect(() => moves.leave(loaded.driver.did)).toThrow(`Finish this first: you are carrying ${freight.code} — deliver it or hand it back`);
      expect(drivers.get(loaded.driver.did).managerDid).toBe(kilima.did);

      // Parcels handed over a counter were in nobody's count of what a driver carries.
      const handed = aDriver(kilima.did);
      const first = handedAParcel(handed.driver.badgeId!);
      expect(() => moves.leave(handed.driver.did)).toThrow('Finish this first: you are carrying a parcel a shop handed you — deliver it first');
      handedAParcel(handed.driver.badgeId!);
      expect(() => moves.leave(handed.driver.did)).toThrow('you are carrying 2 parcels shops handed you — deliver them first');
      // They are in THIS driver's hands and nobody else's: a colleague with nothing aboard goes freely.
      const colleague = aDriver(kilima.did);
      expect(parcels.onBusWith(colleague.driver.badgeId)).toEqual([]);
      expect(moves.leave(colleague.driver.did).driver.managerDid).toBeUndefined();
      // A driver with no badge yet is carrying nothing, not everything nobody's badge is on.
      expect(parcels.onBusWith(undefined)).toEqual([]);
      // …and the office cannot take them off with those in the van either, which it could.
      expect(() => moves.remove(kilima.did, handed.driver.did, { reason: 'left' })).toThrow(`${handed.driver.displayName} is carrying 2 parcels shops handed over — they have to be delivered first`);
      // Delivered, they are no longer in the driver's hands.
      for (const p of parcels.onBusWith(handed.driver.badgeId)) p.status = 'Ready_For_Pickup';
      expect(parcels.onBusWith(handed.driver.badgeId)).toEqual([]);
      expect(parcels.get(first.parcelId).status).toBe('Ready_For_Pickup');
      expect(moves.leave(handed.driver.did).driver.managerDid).toBeUndefined();

      // A run that HAS left, with goods aboard, is in their hands.
      const away = aDriver(kilima.did);
      const run = aRunTomorrow(kilima.did, away, 'Nairobi – Eldoret LV');
      const kept = departures.list().find((x) => x.departureId === run.departureId)!;
      kept.status = 'departed';
      kept.bookings.push({ status: 'booked' } as never);
      expect(() => moves.leave(away.driver.did)).toThrow('Finish this first: the Nairobi – Eldoret LV run has left with goods aboard — finish it first');
      expect(departures.list().find((x) => x.departureId === run.departureId)!.driverDid).toBe(away.driver.did);
    });

    it('a run that has NOT left does not hold them: they come off it, the run stands, and the office is told which has no driver', async () => {
      const kilima = aFleet('Kilima Logistics');
      const d = aDriver(kilima.did);
      const run = aRunTomorrow(kilima.did, d);
      // A run of theirs that has already left, with nothing aboard: it holds nobody, and it is HISTORY — who drove it
      // is not rewritten because that driver later left.
      const gone = aRunTomorrow(kilima.did, d, 'Nairobi – Kisumu LV');
      departures.list().find((x) => x.departureId === gone.departureId)!.status = 'departed';
      // An office taking them off is still refused while they are on it — it has to crew its own run first.
      expect(() => moves.remove(kilima.did, d.driver.did, { reason: 'left' })).toThrow(/put somebody else on it first/);

      expect(moves.leave(d.driver.did).runs).toEqual(['Nairobi – Nakuru LV']);
      const after = departures.list().find((x) => x.departureId === run.departureId)!;
      expect(after.status).toBe('open');
      expect(after).not.toHaveProperty('driverDid');
      expect(after).not.toHaveProperty('driverName');
      expect(departures.forDriver(d.driver.did).map((x) => x.departureId)).toEqual([gone.departureId]);
      expect(departures.list().find((x) => x.departureId === gone.departureId)).toMatchObject({ status: 'departed', driverDid: d.driver.did, driverName: d.driver.displayName });

      await settle();
      expect(notifications.inboxFor(kilima.did)[0].body).toBe(
        `${d.driver.displayName} left Kilima Logistics by their own choice. They were on the Nairobi – Nakuru LV run: it has no driver now. Every trip they did for you stays in your records and on your earnings statement.`,
      );
    });

    it('is nobody else’s to do or to write: an office cannot record that a driver "left by themselves", and only a driver in a fleet can leave one', () => {
      const kilima = aFleet('Kilima Logistics');
      const d = aDriver(kilima.did);
      expect(() => moves.remove(kilima.did, d.driver.did, { reason: 'own' as never })).toThrow(/Say why/);
      expect(drivers.get(d.driver.did).managerDid).toBe(kilima.did);

      const courier = aDriver();
      expect(() => moves.leave(courier.driver.did)).toThrow('You are not in a fleet');
      moves.leave(d.driver.did);
      expect(() => moves.leave(d.driver.did)).toThrow('You are not in a fleet');
    });

    /**
     * THE SIGN-UP STILL REFUSES THEM, AND RIGHTLY. Their national ID, their number and their licence are registered
     * already — to them. A second registration would be a second driver with the same ID. The way onto the road on
     * their own is the record they already have (the tests after this one), not a new one.
     */
    it('does not let them sign up a second time: their ID is already registered, to them', () => {
      const kilima = aFleet('Kilima Logistics');
      const d = aDriver(kilima.did);
      moves.leave(d.driver.did);
      const phone = `+2547833${++seq}00`;
      moduleOtp().verify(phone, moduleOtp().request(phone).code);
      const again = () =>
        accounts().signup({
          role: 'driver', email: `left${seq}@d.test`, password: 'mkate-na-chai-1', phone,
          profile: { driver: { displayName: 'Rider', fullName: 'R', nationalId: `ID-MV-${seqOf(d.driver.displayName)}`, mobile: phone, licenceClasses: ['bike'] } },
        } as never);
      expect(again).toThrow('A driver with this national ID already exists');
      expect(drivers.isIndependent(drivers.get(d.driver.did))).toBe(false);
    });

    it('ends their sessions, and the person link names no fleet; a fleet can then offer them a place — the one they left, or another', () => {
      const kilima = aFleet('Kilima Logistics');
      const pwani = aFleet('Pwani Haulage');
      const d = aDriver(kilima.did);
      const person = persons.findByPhone(d.phone)!;
      const old = auth.mintActorToken({ role: 'driver', did: d.driver.did, tenant: kilima.did, revocationKey: person.personDid, personDid: person.personDid });
      moves.leave(d.driver.did);
      expect(auth.introspect(old.access_token)).toMatchObject({ active: false, reason: 'revoked' });
      expect(persons.findByDid(person.personDid)!.roles.find((r) => r.role === 'driver')!.tenant).toBeUndefined();

      joins(pwani.did, d);
      expect(drivers.get(d.driver.did)).toMatchObject({ managerDid: pwani.did });
      expect(drivers.get(d.driver.did).removedFrom).toBeUndefined();
      moves.leave(d.driver.did);
      joins(kilima.did, d);
      expect(drivers.get(d.driver.did).managerDid).toBe(kilima.did);
    });
  });

  /* ------------------------------------------------------ whose vehicle it is -- */

  describe('a driver’s days on their fleet’s roster', () => {
    it('are told to the driver by the day’s name: put on, and taken off with who to speak to', async () => {
      const roster = new FleetRosterService(drivers, managers, events);
      const fleet = aFleet('Kilima Logistics');
      const { driver } = aDriver(fleet.did);
      const day = clockAt(Date.now() + 2 * DAY, 'Africa/Nairobi').day;
      const named = new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
      roster.set(fleet.did, day, [driver.did], 'Amina');
      await settle();
      expect(notifications.inboxFor(driver.did)[0]).toMatchObject({ kind: 'driver_roster', title: `Kilima Logistics has you down to drive on ${named}` });
      expect(named).toMatch(/^[A-Z][a-z]+day \d{1,2} [A-Z][a-z]+$/);
      roster.set(fleet.did, day, [], 'Amina');
      await settle();
      // Newest first in the inbox; on the phone the second replaces the first (the same day, the same tag).
      const forDay = notifications.inboxFor(driver.did).filter((n) => n.kind === 'driver_roster');
      expect(forDay).toHaveLength(2);
      expect(forDay[0]).toMatchObject({ title: `Kilima Logistics no longer has you down to drive on ${named}` });
      expect(forDay[0].body).toMatch(/speak to your fleet’s office/);
    });
  });

  describe('a vehicle is driven by the drivers it belongs to', () => {
    it('a fleet’s truck only by that fleet’s drivers — not a driver of another fleet, not a courier on their own', () => {
      const kilima = aFleet('Kilima Logistics');
      const pwani = aFleet('Pwani Haulage');
      const theirs = aDriver(pwani.did);
      const courier = aDriver();
      const kilimaTruck = aTruck(kilima.did);
      expect(() => fleet.couple(theirs.driver.did, kilimaTruck.vehicleId)).toThrow(/not one of your fleet's vehicles/);
      expect(() => fleet.couple(courier.driver.did, kilimaTruck.vehicleId)).toThrow(/not one of your fleet's vehicles/);
      expect(fleet.couple(aDriver(kilima.did).driver.did, kilimaTruck.vehicleId).status).toBe('active');
    });

    it('a courier’s own van only by that courier — and that is never something the public sees', () => {
      const owner = aDriver();
      const other = aDriver();
      const van = aTruck(undefined, owner.driver.did);
      expect(() => fleet.couple(other.driver.did, van.vehicleId)).toThrow(/another courier's own vehicle/);
      expect(fleet.couple(owner.driver.did, van.vehicleId).status).toBe('active');
      expect(vehicles.viewFor(van.vehicleId, undefined, false)).not.toHaveProperty('ownerDriverDid');
    });
  });

  /* ------------------------------------------------------------------ who is told -- */

  /**
   * 2026-12-09 — A FLEET WHOSE ACCOUNT CLOSES RELEASES ITS DRIVERS (common practice: when the company account closes, the affiliation
   * ends): one with nothing of its in their hands at once, one finishing a load once it is delivered — work already taken goes on to
   * the end. Each is told, and stands between fleets as one taken off does: free to say yes to another fleet's offer, or to ride for
   * themselves where the country allows. Only a closed account releases: a paused, lapsed or unapproved fleet keeps its drivers.
   */
  describe('a fleet whose account closes releases its drivers', () => {
    it('releases a driver with nothing in hand at once and one with a load once it is delivered, each told, free to join another', async () => {
      const kilima = aFleet('Kilima Logistics');
      const watch = new FleetBlockWatch(managers, drivers, events, notifications, moves);
      const free = aDriver(kilima.did);
      const busy = aDriver(kilima.did);
      const at = { lat: -1.2, lng: 36.8 };
      const vendor = vendors.register({ name: `Shipper ${++seq}` });
      vendors.topUp(vendor.vendorId, 500);
      const f = dispatch.registerFreight({ description: 'Machinery', pickupLocation: at, pickupLabel: 'Depot', destLabel: 'Site', destLocation: at, weightKg: 200, packaging: 'palletised', shipperDid: vendor.vendorId });
      fleet.couple(busy.driver.did, busy.truck.vehicleId);
      dispatch.assign(f.freightId, busy.driver.did, { managerDid: kilima.did });

      managers.forgetOwner(kilima.did);
      await settle();
      // Nothing in hand: released at once, between fleets, said as what happened — never "took you off".
      const gone = drivers.get(free.driver.did);
      expect(gone.managerDid).toBeUndefined();
      expect(gone.removedFrom).toMatchObject({ fleetDid: kilima.did, companyName: 'Kilima Logistics', reason: 'closed' });
      expect(gone.removedFrom).not.toHaveProperty('by');
      expect(gone.removedFrom).not.toHaveProperty('note');
      expect(drivers.canOperate(free.driver.did)).toBe(false);
      expect(drivers.offRoadReasons(free.driver.did)[0]).toMatch(/^you are not in a fleet — Kilima Logistics closed its account on .+, and a fleet has to offer you a place first$/);
      const told = notifications.inboxFor(free.driver.did).filter((n) => n.kind === 'roster_changed');
      expect(told).toEqual([expect.objectContaining({ title: 'Kilima Logistics closed its account: you no longer drive for it', link: '/?go=fleet', data: { fleetDid: kilima.did, closed: true } })]);
      expect(told[0].body).toBe('Your trips, papers and ratings stay yours. To drive again, say yes to another fleet’s offer of a place, or ride for yourself where you may: open “Your fleet” in the app.');
      // Released, they are not also told the fleet closed as one still finishing is.
      expect(notifications.inboxFor(free.driver.did).filter((n) => n.kind === 'fleet_stop')).toEqual([]);
      // A load in hand: kept on to finish it, told the fleet closed, and nothing new.
      expect(drivers.get(busy.driver.did).managerDid).toBe(kilima.did);
      expect(fleet.takesNew(busy.driver.did)).toBe(false);
      expect(notifications.inboxFor(busy.driver.did).filter((n) => n.kind === 'fleet_stop')).toEqual([expect.objectContaining({ title: 'Kilima Logistics has closed its account', data: { fleetDid: kilima.did, stopped: true, blocked: 'closed' } })]);
      // Looked at again before it is delivered: nothing changes.
      watch.check(kilima.did);
      expect(drivers.get(busy.driver.did).managerDid).toBe(kilima.did);
      // Delivered: released by the delivery itself — no wait for the clock's look — their shift ended with it.
      dispatch.pickupFreight(f.freightId, busy.driver.did, { confirmed: requiredLoadKeys(f), securementPhotoId: photoBy(busy.driver.did) });
      dispatch.deliverFreight(f.freightId, busy.driver.did, { confirmed: requiredUnloadKeys(), receiverName: 'Wanjiru at the gate', podPhotoId: photoBy(busy.driver.did) });
      await settle();
      expect(drivers.get(busy.driver.did).managerDid).toBeUndefined();
      expect(drivers.get(busy.driver.did).removedFrom).toMatchObject({ fleetDid: kilima.did, reason: 'closed' });
      expect(fleet.activeForDriver(busy.driver.did)).toBeUndefined();
      expect(watch.sweep()).toBe(0); // nobody is told the fleet closed twice
      expect(watch.releaseClosed()).toBe(0); // and nobody is released twice
      expect(notifications.inboxFor(busy.driver.did).map((n) => n.title)).toContain('Kilima Logistics closed its account: you no longer drive for it');
      // What they did for it stays its.
      expect(dispatch.fleetJobsPage(kilima.did, (x) => x, {} as never).items.map((r) => r.freightId)).toEqual([f.freightId]);
      // …and is paid under its contract: earned by the fleet, held on its books for its final settlement, never sent by the run.
      const registrar = new PayeeStandingRegistrar(payouts, agents, presence, entities, managers);
      registrar.onModuleInit();
      expect(owedTo(kilima.did)).toBeGreaterThan(0);
      const held = 'Kilima Logistics closed its account: what it is owed stays on the books for its final settlement';
      expect(registrar.reasonNotToPay(kilima.did)).toBe(held);
      const run = payouts.runFor(entities.requireForJurisdiction('KE').entityId);
      expect(run.skipped).toContainEqual({ payeeDid: kilima.did, reason: held });
      expect(run.raised.map((p) => p.payeeDid)).not.toContain(kilima.did);
      expect(owedTo(kilima.did)).toBeGreaterThan(0);
      // Free to say yes to another fleet's offer.
      const pwani = aFleet('Pwani Haulage');
      expect(joins(pwani.did, free).driver.managerDid).toBe(pwani.did);
      // A fleet that works is paid as before.
      expect(registrar.reasonNotToPay(pwani.did)).toBeNull();
    });

    it('only a closed account releases: a working, unapproved or stopped fleet keeps every driver', () => {
      const kilima = aFleet('Kilima Logistics');
      const d = aDriver(kilima.did);
      expect(moves.releaseFromClosed(kilima.did)).toEqual({ released: [], finishing: [] });
      managers.get(kilima.did).status = 'KYC_PENDING';
      expect(moves.releaseFromClosed(kilima.did)).toEqual({ released: [], finishing: [] });
      managers.get(kilima.did).status = 'ACTIVE';
      managers.stopFleet(kilima.did, 'Checks.', 'Brian');
      expect(moves.releaseFromClosed(kilima.did)).toEqual({ released: [], finishing: [] });
      expect(drivers.get(d.driver.did).managerDid).toBe(kilima.did);
      expect(moves.releaseFromClosed('did:glos:nobody')).toEqual({ released: [], finishing: [] });
    });
  });

  describe('who is told', () => {
    it('tells the fleet they joined who it is, and the fleet they left what it keeps — never where they went', async () => {
      const kilima = aFleet('Kilima Logistics');
      const pwani = aFleet('Pwani Haulage');
      const d = aDriver(kilima.did);
      joins(pwani.did, d);
      await settle();

      const [joined] = notifications.inboxFor(pwani.did);
      expect(joined).toMatchObject({ kind: 'roster_changed', title: `${d.driver.displayName} joined your fleet` });
      expect(joined.body).toContain('said yes to your offer');
      const [left] = notifications.inboxFor(kilima.did);
      expect(left.title).toBe(`${d.driver.displayName} left your fleet`);
      expect(left.body).toContain('stays in your records');
      expect(left.body).not.toContain('Pwani');
      // The driver was told of the offer, and that their papers were checked when they first joined (the owner,
      // 2026-10-30) — and of nothing else; they did the rest themselves.
      expect(notifications.inboxFor(d.driver.did).map((n) => n.kind)).toEqual(['fleet_offer', 'papers_checked']);
    });

    it('five wrong PINs tell the person — in their own inbox and their driver’s, never the fleet’s', async () => {
      const kilima = aFleet('Kilima Logistics');
      const d = aDriver(kilima.did);
      const person = persons.findByPhone(d.phone)!;
      persons.setPin(person.personDid, '13570');
      // The phone the PIN is typed on was confirmed by a code — and THAT is news: their PIN works somewhere it never had.
      const theirPhone = persons.trustDevice(d.phone);
      await settle();
      // Besides "your papers are checked" from when their fleet joined them (the owner, 2026-10-30): this, and only this.
      const security = () => notifications.inboxFor(d.driver.did).filter((n) => n.kind === 'security');
      expect(security()).toHaveLength(1);
      expect(notifications.inboxFor(d.driver.did)[0]).toMatchObject({ kind: 'security', title: 'A new phone or browser can use your PIN' });
      expect(notifications.inboxFor(d.driver.did)[0].body).toContain('forgot your PIN');
      expect(notifications.inboxFor(person.personDid)[0]).toMatchObject({ kind: 'security', title: 'A new phone or browser can use your PIN' });
      expect(notifications.inboxFor(kilima.did)).toHaveLength(0);
      for (let i = 0; i < 4; i++) expect(() => persons.loginWithPin(d.phone, '00000', theirPhone)).toThrow(/Wrong phone or PIN/);
      await settle();
      expect(security()).toHaveLength(1); // four wrong is a typo, not news
      expect(() => persons.loginWithPin(d.phone, '00000', theirPhone)).toThrow(/Too many wrong PINs/);
      await settle();
      expect(notifications.inboxFor(d.driver.did)[0]).toMatchObject({ kind: 'security', title: 'Your PIN was locked' });
      expect(notifications.inboxFor(d.driver.did)[0].body).toContain('verify your phone by code');
      expect(notifications.inboxFor(person.personDid)[0]).toMatchObject({ kind: 'security' });
      expect(notifications.inboxFor(kilima.did)).toHaveLength(0);
    });
  });

  /**
   * B2 — A LOAD A CUSTOMER'S BUSINESS POSTED IS SETTLED BETWEEN THE PARTIES.
   *
   * The user, 2026-10-04: "we don't handle their payments at all." The network's older rule owes a carrier we contract
   * with their earning on delivery whoever the shipper was; for a business's load that would be a second debt for the
   * same work, owed by a company that never held the money.
   */
  describe('a business’s own load', () => {
    it('owes the carrier nothing on our books, and their register says the shipper pays them', () => {
      const kilima = aFleet('Kilima Freight');
      const d = aDriver(kilima.did);
      const business = entities.createBusiness({ name: `Abebe Import ${++seq}`, jurisdiction: 'KE', profile: { activities: ['shipper'], registrationNo: `R-${seq}`, createdBy: 'Abebe', createdByPersonDid: 'did:glos:abebe' } });
      const at = { lat: -1.2, lng: 36.8 };
      const before = owedTo(kilima.did);
      const f = dispatch.registerFreight({ description: 'Coffee, 40 bags', pickupLocation: at, pickupLabel: 'Warehouse', destLabel: 'Port', destLocation: at, weightKg: 200, packaging: 'palletised', postedByDid: business.did, postedByName: 'Abebe Kebede' });
      expect(f.settlement).toBe('between_parties');
      expect(f.postedByName).toBe('Abebe Kebede');
      fleet.couple(d.driver.did, d.truck.vehicleId);
      dispatch.assign(f.freightId, d.driver.did, { managerDid: kilima.did });
      dispatch.pickupFreight(f.freightId, d.driver.did, { confirmed: requiredLoadKeys(f), securementPhotoId: photoBy(d.driver.did) });
      dispatch.deliverFreight(f.freightId, d.driver.did, { confirmed: requiredUnloadKeys(), receiverName: 'Wanjiru at the gate', podPhotoId: photoBy(d.driver.did) });
      fleet.uncouple(d.driver.did);

      const done = dispatch.findFreight(f.freightId)!;
      expect(done.lockedPrice).toBeGreaterThan(0);
      expect(owedTo(kilima.did)).toBe(before);
      const row = driverJobRowOf(done);
      expect(row).toMatchObject({ paid: false, direct: true });
      const summary = driverJobsSummaryOf([done]);
      expect(summary).toMatchObject({ unpaid: 0, direct: done.lockedPrice });
    });

    it('still owes the carrier for a load somebody else posted — the older rule is untouched', () => {
      const kilima = aFleet('Kilima Older');
      const d = aDriver(kilima.did);
      const before = owedTo(kilima.did);
      const { freight } = aDeliveredHaul(d.driver.did, d.truck.vehicleId, kilima.did);
      expect(freight.settlement).toBeUndefined();
      expect(owedTo(kilima.did)).toBeGreaterThan(before);
    });

    /*
     * 2026-11-19 — PAID AS THE GOODS CHANGE HANDS (the payments plan, part 1). On a load the shipper pays directly, the driver
     * says at the handover that the price agreed was paid: sent with the delivery, so it waits with it where there is no
     * signal; dated at the handover; the shipper is told. A load SeeBuyGet pays the carrier for has no such payment.
     */
    describe('paid, said at the handover', () => {
      function aBusinessLoadOnTheRoad(name: string) {
        const carrier = aFleet(name);
        const d = aDriver(carrier.did);
        const business = entities.createBusiness({ name: `Abebe Import ${++seq}`, jurisdiction: 'KE', profile: { activities: ['shipper'], registrationNo: `R-${seq}`, createdBy: 'Abebe', createdByPersonDid: 'did:glos:abebe' } });
        const at = { lat: -1.2, lng: 36.8 };
        const f = dispatch.registerFreight({ description: 'Coffee, 40 bags', pickupLocation: at, pickupLabel: 'Warehouse', destLabel: 'Port', destLocation: at, weightKg: 200, packaging: 'palletised', postedByDid: business.did, postedByName: 'Abebe Kebede' });
        fleet.couple(d.driver.did, d.truck.vehicleId);
        dispatch.assign(f.freightId, d.driver.did, { managerDid: carrier.did });
        dispatch.pickupFreight(f.freightId, d.driver.did, { confirmed: requiredLoadKeys(f), securementPhotoId: photoBy(d.driver.did) });
        return { f, d };
      }
      const handover = (driverDid: string) => ({ confirmed: requiredUnloadKeys(), receiverName: 'Wanjiru at the gate', podPhotoId: photoBy(driverDid) });

      it('the driver says it with the delivery: the price agreed, dated at the handover, by the driver — and the shipper is told', () => {
        const { f, d } = aBusinessLoadOnTheRoad('Kilima Paid');
        const told = jest.spyOn(events, 'publish');
        // No signal at the door: the delivery waited on the phone and reached us half an hour after the goods changed hands.
        const handed = new Date(Date.now() + 1_000).toISOString();
        const reached = Date.now() + 30 * 60_000;
        const done = dispatch.deliverFreight(f.freightId, d.driver.did, { ...handover(d.driver.did), observedAt: handed, paidSeen: true }, reached);
        fleet.uncouple(d.driver.did);
        expect(done.status).toBe('delivered');
        expect(done.deliveredAt).toBe(handed);
        expect(done.paidDirect).toEqual({ at: handed, amount: done.lockedPrice, currency: expect.any(String), by: 'driver' });
        expect(dispatch.findFreight(f.freightId)!.paidDirect).toEqual(done.paidDirect);
        expect(told).toHaveBeenCalledWith(GlosEvent.Pudo.FreightPaidDirect, expect.objectContaining({ freightId: f.freightId, by: 'driver', amount: done.lockedPrice }), expect.anything());
        told.mockRestore();
      });

      it('not said, nothing is said: the questions after the delivery carry on', () => {
        const { f, d } = aBusinessLoadOnTheRoad('Kilima Unsaid');
        const done = dispatch.deliverFreight(f.freightId, d.driver.did, handover(d.driver.did));
        fleet.uncouple(d.driver.did);
        expect(done.status).toBe('delivered');
        expect(done.paidDirect).toBeUndefined();
      });

      it('a delivery refused writes nothing — the payment included', () => {
        const { f, d } = aBusinessLoadOnTheRoad('Kilima Refused');
        expect(() => dispatch.deliverFreight(f.freightId, d.driver.did, { ...handover(d.driver.did), receiverName: '', paidSeen: true })).toThrow(/Record who received the goods/);
        const still = dispatch.findFreight(f.freightId)!;
        expect(still.status).toBe('in_transit');
        expect(still.paidDirect).toBeUndefined();
        fleet.uncouple(d.driver.did);
      });

      it('a load SeeBuyGet pays the carrier for has no such payment: delivered, and nothing said', () => {
        const kilima = aFleet('Kilima Billed');
        const d = aDriver(kilima.did);
        const vendor = vendors.register({ name: `Shipper ${++seq}` });
        vendors.topUp(vendor.vendorId, 500);
        const at = { lat: -1.2, lng: 36.8 };
        const f = dispatch.registerFreight({ description: 'Machinery', pickupLocation: at, pickupLabel: 'Depot', destLabel: 'Site', destLocation: at, weightKg: 200, packaging: 'palletised', shipperDid: vendor.vendorId });
        fleet.couple(d.driver.did, d.truck.vehicleId);
        dispatch.assign(f.freightId, d.driver.did, { managerDid: kilima.did });
        dispatch.pickupFreight(f.freightId, d.driver.did, { confirmed: requiredLoadKeys(f), securementPhotoId: photoBy(d.driver.did) });
        const done = dispatch.deliverFreight(f.freightId, d.driver.did, { ...handover(d.driver.did), paidSeen: true });
        fleet.uncouple(d.driver.did);
        expect(done.status).toBe('delivered');
        expect(done.settlement).toBeUndefined();
        expect(done.paidDirect).toBeUndefined();
      });

      // 2026-11-19 — CONFIRMED BY MOLLIE (part 2b): not anybody's word; Mollie's id for the payment kept, and both told.
      it('confirmed by Mollie: said so on the load with Mollie’s id, and the shipper and the driver are both told', async () => {
        const { f, d } = aBusinessLoadOnTheRoad('Kilima Mollie');
        const poster = String(dispatch.findFreight(f.freightId)!.postedByDid);
        const paidAt = Date.parse('2026-11-20T10:03:00Z');
        const done = dispatch.confirmPaidDirect(f.freightId, 'mollie', paidAt, 'tr_WDqYK6vllg');
        fleet.uncouple(d.driver.did);
        expect(done.paidDirect).toEqual({ at: '2026-11-20T10:03:00.000Z', amount: done.lockedPrice, currency: expect.any(String), by: 'mollie', reference: 'tr_WDqYK6vllg' });
        await settle();
        expect(notifications.inboxFor(poster).map((n) => n.title)).toContain(`Load ${f.code}: paid, confirmed by Mollie`);
        expect(notifications.inboxFor(d.driver.did).map((n) => n.title).some((title) => title.startsWith(`Load ${f.code}: paid `) && title.endsWith('confirmed by Mollie'))).toBe(true);
      });

      it('the delivery door passes it on, and the request may carry it', () => {
        const src = (p: string) => readFileSync(join(__dirname, p), 'utf8');
        expect(src('pudo.controller.ts')).toMatch(/freightDeliver\([\s\S]{0,1200}\.\.\.\(dto\.paidSeen \? \{ paidSeen: true \} : \{\}\)/);
        expect(src('pudo.dto.ts')).toMatch(/export class FreightActionDto \{[\s\S]{0,2400}@IsOptional\(\) @IsBoolean\(\) paidSeen\?: boolean;/);
      });
    });
  });
});
