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
import { PersonService } from './person.service';
import { NotificationService } from './notification.service';
import { NotificationDispatcher } from './notification-dispatcher.service';
import { UnclaimedService } from './unclaimed.service';
import { ReturnService } from './return.service';
import { OutboxPushSender } from './push-sender';
import { PUSH_SENDER } from './notification.types';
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
import { GlosError } from '../../foundation/http/glos-error';
import { ruleBookOf, useCountryRuleBook } from './country-checklist';

/**
 * 2026-12-06 — A DRIVER STOPPED BY STAFF, AND LET DRIVE AGAIN (the owner: "fix all as recommended", the first). It was a
 * `suspend` that asked no reason, named nobody, told nobody, had no way back, and marked the account as a closed one is.
 * On the real driver, fleet, vehicle, media and notification services, read where it arrives: the inboxes.
 */
describe('a driver stopped by staff, and let drive again', () => {
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  let fleet: FleetService;
  let drivers: DriverService;
  let vehicles: VehicleService;
  let managers: FleetManagerService;
  let media: MediaService;
  let notifications: NotificationService;
  let dispatcher: NotificationDispatcher;
  let dispatch: DispatchService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        AgentService, WalletGateService, CorridorService, ParcelService, MonitorService, RatingService,
        GraduationService, VendorService, VendorCallbackService, ShelfService, RoutingService, MdpService, BagClosureService,
        BagPlanService, ForthcomingService, DockService, ToteService, ConsignmentService, VehicleService,
        DriverService, FleetService, DispatchService, RouteConstraintService, MarketPulseStore, MarketPulseService, FleetManagerService,
        PersonService, AuthService,
        NotificationService, OutboxPushSender, { provide: PUSH_SENDER, useExisting: OutboxPushSender },
        NotificationDispatcher, UnclaimedService, ReturnService,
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
    moduleRef.get(EntityService).seed();
    moduleRef.get(FxService).seed();
    fleet = moduleRef.get(FleetService);
    drivers = moduleRef.get(DriverService);
    vehicles = moduleRef.get(VehicleService);
    managers = moduleRef.get(FleetManagerService);
    media = moduleRef.get(MediaService);
    notifications = moduleRef.get(NotificationService);
    dispatcher = moduleRef.get(NotificationDispatcher);
    dispatch = moduleRef.get(DispatchService);
    dispatcher.onModuleInit();
  });

  afterEach(() => dispatcher.onModuleDestroy());

  let seq = 0;
  const at = (iso: string) => Date.parse(iso);
  /** The bus delivers, and the dispatcher's notices are written: a turn or two of the loop. */
  const settle = async () => {
    for (let i = 0; i < 3; i += 1) await new Promise((r) => setImmediate(r));
  };
  const refusal = (f: () => unknown): GlosError => {
    try {
      f();
    } catch (e) {
      if (e instanceof GlosError) return e;
      throw e;
    }
    throw new Error('expected a refusal');
  };

  function aFleet() {
    seq += 1;
    const m = managers.register({ companyName: `Stop Haulage ${seq}`, contactPhone: `+25480088${seq}0`, ownerFullName: 'O O', ownerNationalId: `MGR-ST-${seq}`, location: { lat: -1.2, lng: 36.8 }, requirements: { businessRegistrationNo: `BRN-ST-${seq}`, transportOperatorLicence: `TOL-ST-${seq}`, taxId: `TAX-ST-${seq}` } });
    managers.submitKyc(m.did, { businessRegCertRef: 'r', operatorLicenceRef: 'l', ownerIdRef: 'i', proofOfAddressRef: 'a' });
    managers.decideKyc(m.did, true);
    managers.recordBond(m.did);
    return m.did;
  }
  /** An approved driver with a truck — their fleet's, or their own. Not on shift yet. */
  function aDriver(managerDid?: string) {
    seq += 1;
    const d = drivers.register({ displayName: `Driver ${seq}`, fullName: `D ${seq}`, nationalId: `ID-ST-${seq}`, mobile: `+2547560${String(seq).padStart(5, '0')}`, licenceClasses: ['truck'], licenceNumber: `L-ST-${seq}`, licenceExpiresAt: new Date(Date.now() + 365 * 86_400_000).toISOString(), criminalRecordClear: true, ...(managerDid ? { managerDid } : {}) } as never);
    drivers.submitKyc(d.did, { idCopyRef: 'i', licenceCopyRef: 'l' });
    drivers.decideKyc(d.did, true);
    const truck = vehicles.register({ plate: `ST-${seq}`, vehicleClass: 'truck', truckSubtype: 'flatbed', capacityKg: 10_000, ownerName: 'X', equipment: ['TLT'], baseFee: 10, pricePerKm: 0.5, minMultiplier: 0.8, maxMultiplier: 1.5, ...(managerDid ? { managerDid } : {}) } as never);
    return { did: d.did, name: `Driver ${seq}`, vehicleId: truck.vehicleId };
  }
  const inbox = (did: string) => notifications.inboxFor(did).filter((n) => n.kind === 'driver_pass');

  // 2026-12-14 (found writing the lesson on letting people in): the record check was kept before anything was checked.
  it('2026-12-14: keeps the record check only as the driver is let in — never on a refusal, never for a driver not waiting', () => {
    // 2026-12-15 (E5) — where the law of the driver's country asks a driver's record (its tick list, one function).
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['driver'] } } }));
    try {
      keepsTheCheckOnlyAsLetIn();
    } finally {
      useCountryRuleBook(undefined);
    }
  });

  it('2026-12-15 (E5): where the law of the driver’s country asks no driver’s record, the driver is let in without a tick, and none is kept', () => {
    seq += 1;
    const d = drivers.register({ displayName: `Driver ${seq}`, fullName: `D ${seq}`, nationalId: `ID-ST-${seq}`, mobile: `+2547560${String(seq).padStart(5, '0')}`, licenceClasses: ['truck'], licenceNumber: `L-ST-${seq}`, licenceExpiresAt: new Date(Date.now() + 365 * 86_400_000).toISOString() } as never);
    expect(drivers.recordAsked(drivers.get(d.did))).toBe(false);
    drivers.submitKyc(d.did, { idCopyRef: 'i', licenceCopyRef: 'l' });
    // A tick sent all the same is not kept: the law asks nothing of it.
    drivers.decideKyc(d.did, true, 'Vetting', undefined, true);
    expect(drivers.get(d.did).criminalRecordClear).toBeFalsy();
    expect(drivers.get(d.did).status).not.toBe('KYC_PENDING');
  });

  const keepsTheCheckOnlyAsLetIn = () => {
    seq += 1;
    const d = drivers.register({ displayName: `Driver ${seq}`, fullName: `D ${seq}`, nationalId: `ID-ST-${seq}`, mobile: `+2547560${String(seq).padStart(5, '0')}`, licenceClasses: ['truck'], licenceNumber: `L-ST-${seq}`, licenceExpiresAt: new Date(Date.now() + 365 * 86_400_000).toISOString() } as never);
    expect(drivers.get(d.did).criminalRecordClear).toBeFalsy();
    // Not waiting for a decision: refused, and nothing kept.
    expect(refusal(() => drivers.decideKyc(d.did, true, 'Vetting', undefined, true)).code).toBe('INVALID_STATE');
    expect(drivers.get(d.did).criminalRecordClear).toBeFalsy();
    drivers.submitKyc(d.did, { idCopyRef: 'i', licenceCopyRef: 'l' });
    // Refused, with the box ticked all the same: the record is not kept as clear.
    drivers.decideKyc(d.did, false, 'Vetting', 'The licence photo cannot be read.', true);
    expect(drivers.get(d.did).criminalRecordClear).toBeFalsy();
    // Let in without the tick: refused, and nothing kept.
    drivers.submitKyc(d.did, { idCopyRef: 'i2', licenceCopyRef: 'l2' });
    expect(refusal(() => drivers.decideKyc(d.did, true, 'Vetting')).code).toBe('APPROVAL_BLOCKED');
    expect(drivers.get(d.did).criminalRecordClear).toBeFalsy();
    // Let in with it: kept.
    drivers.decideKyc(d.did, true, 'Vetting', undefined, true);
    expect(drivers.get(d.did)).toMatchObject({ criminalRecordClear: true });
    expect(drivers.get(d.did).status).not.toBe('KYC_PENDING');
  };

  it('needs a reason, and refuses a closed account or a driver stopped already, keeping nothing when it refuses', () => {
    const d = aDriver(aFleet());
    expect(refusal(() => drivers.stopDriver(d.did, '   ', 'Brian'))).toMatchObject({ code: 'REASON_REQUIRED', message: expect.stringMatching(/Say why the driver is stopped: the driver and their office are shown your words/) });
    expect(drivers.get(d.did).stoppedByStaff).toBeUndefined();
    expect(drivers.badgePhotoHistory(d.did)).toEqual([]);
    const t0 = at('2026-12-06T09:00:00.000Z');
    const after = drivers.stopDriver(d.did, '  Three counters typed ID numbers that were not theirs.  ', 'Brian', t0);
    // On the driver: why and when. Who is staff's alone, in the history.
    expect(after.stoppedByStaff).toEqual({ reason: 'Three counters typed ID numbers that were not theirs.', at: '2026-12-06T09:00:00.000Z' });
    expect(JSON.stringify(drivers.get(d.did))).not.toContain('Brian');
    expect(drivers.badgePhotoHistory(d.did)).toEqual([{ act: 'stopped', at: '2026-12-06T09:00:00.000Z', who: 'staff', by: 'Brian', reason: 'Three counters typed ID numbers that were not theirs.' }]);
    expect(drivers.stopOf(d.did)).toEqual({ reason: 'Three counters typed ID numbers that were not theirs.', at: '2026-12-06T09:00:00.000Z', by: 'Brian' });
    // The status stays: a stop is not a closed account.
    expect(drivers.get(d.did).status).toBe('ACTIVE');
    expect(refusal(() => drivers.stopDriver(d.did, 'Again.', 'Juma'))).toMatchObject({ code: 'INVALID_STATE', message: expect.stringMatching(/stopped already/) });
    expect(drivers.badgePhotoHistory(d.did)).toHaveLength(1);
    // A closed account: nobody to stop.
    const gone = aDriver();
    drivers.forgetOwner(gone.did);
    expect(refusal(() => drivers.stopDriver(gone.did, 'Too late.', 'Brian'))).toMatchObject({ code: 'INVALID_STATE', message: expect.stringMatching(/account is closed/) });
    expect(refusal(() => drivers.stopDriver('did:glos:nobody', 'Who?', 'Brian'))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('starts no shift and is handed nothing at a counter, says why to the driver, and still takes a new badge photo', () => {
    const d = aDriver(aFleet());
    // On shift, a counter reads the badge.
    fleet.couple(d.did, d.vehicleId);
    const badgeId = drivers.get(d.did).badgeId!;
    expect(fleet.resolveBadge(badgeId)?.driverDid).toBe(d.did);
    drivers.stopDriver(d.did, 'The ID shown at Mawe Shop was somebody else’s.', 'Brian', at('2026-12-06T09:00:00.000Z'));
    expect(drivers.canOperate(d.did)).toBe(false);
    // Every counter: nobody to hand to, and never why.
    expect(fleet.resolveBadge(badgeId)).toBeUndefined();
    expect(fleet.cannotLoadSaid(d.did, 'counter')).toEqual({ key: 'refuse.fleet.driverCannotLoadNow' });
    // The driver is told why, in the words staff wrote.
    expect(drivers.offRoadReasons(d.did)).toEqual(['SeeBuyGet staff stopped you from driving on 6 Dec 2026: The ID shown at Mawe Shop was somebody else’s.']);
    expect(drivers.offRoadReasonsSaid(d.did)[0]).toMatchObject({ key: 'refuse.driver.offRoad.stopped', vars: { reason: 'The ID shown at Mawe Shop was somebody else’s.' } });
    // Their shift ended (the controller does it, as a lapsed paper does): no new one starts, saying why.
    fleet.endSession(d.did);
    expect(() => fleet.couple(d.did, d.vehicleId)).toThrow(/SeeBuyGet staff stopped you from driving on 6 Dec 2026: The ID shown at Mawe Shop was somebody else’s\./);
    // A new badge photo is how a stop is cleared up: still taken, and waits on staff.
    const photoRef = media.upload({ ownerDid: d.did, kind: 'avatar', dataUrl: PNG, thumbDataUrl: PNG }).mediaId;
    const idPhotoRef = media.upload({ ownerDid: d.did, kind: 'kyc_id', dataUrl: PNG }).mediaId;
    expect(drivers.sendBadgePhoto(d.did, { photoRef, idPhotoRef }, { did: d.did, as: 'driver' }).portraitSent).toMatchObject({ photoRef, idPhotoRef });
  });

  it('tells the driver and their office why — never who — and tells them again when staff let them drive again', async () => {
    const office = aFleet();
    const d = aDriver(office);
    drivers.stopDriver(d.did, 'The ID shown at Mawe Shop was somebody else’s.', 'Brian');
    await settle();
    // Each says it is a stop (data.stopped), so the bell draws it as one and a lift apart (the third review of W5).
    expect(inbox(d.did)).toEqual([expect.objectContaining({ title: 'SeeBuyGet staff stopped you from driving', link: '/?go=home', data: { driverDid: d.did, stopped: true } })]);
    // 2027-01-01 — and what goes on, and where to answer (the stop desk).
    expect(inbox(d.did)[0].body).toBe('Staff wrote: “The ID shown at Mawe Shop was somebody else’s.” You start no shift and nobody hands you anything new until staff let you drive again. Your fleet office has been told. You can answer in the app.');
    expect(inbox(office)).toEqual([expect.objectContaining({ title: `SeeBuyGet staff stopped ${d.name} from driving`, link: `/?go=drivers&record=${encodeURIComponent(d.did)}`, data: { driverDid: d.did, stopped: true } })]);
    expect(inbox(office)[0].body).toContain('The ID shown at Mawe Shop was somebody else’s.');
    expect(JSON.stringify([...inbox(d.did), ...inbox(office)])).not.toContain('Brian');
    // A courier for themselves: no office, and the way to answer is ours.
    const own = aDriver();
    drivers.stopDriver(own.did, 'Not them at the hub.', 'Brian');
    await settle();
    expect(inbox(own.did)[0].body).toContain('You can answer in the app.');
    expect(inbox(own.did)[0].body).not.toContain('office');

    // Let drive again: a reason too; the stop lifted, a step in the history, both told.
    expect(refusal(() => drivers.letDriveAgain(d.did, ' ', 'Juma'))).toMatchObject({ code: 'REASON_REQUIRED', message: expect.stringMatching(/Say why the driver may drive again/) });
    expect(drivers.get(d.did).stoppedByStaff).toBeDefined();
    drivers.letDriveAgain(d.did, ' We called the office: it was them, with a renewed card. ', 'Juma', at('2026-12-06T12:00:00.000Z'));
    expect(drivers.get(d.did).stoppedByStaff).toBeUndefined();
    expect(drivers.stopOf(d.did)).toBeUndefined();
    expect(drivers.canOperate(d.did)).toBe(true);
    expect(drivers.badgePhotoHistory(d.did)[0]).toEqual({ act: 'driveAgain', at: '2026-12-06T12:00:00.000Z', who: 'staff', by: 'Juma', reason: 'We called the office: it was them, with a renewed card.' });
    await settle();
    expect(inbox(d.did).map((n) => n.title)).toContain('You can drive again');
    expect(inbox(office).map((n) => n.title)).toContain(`${d.name} can drive again`);
    // And each lift says it is one.
    expect(inbox(d.did).find((n) => n.title === 'You can drive again')!.data).toEqual({ driverDid: d.did, stopped: false });
    expect(inbox(office).find((n) => n.title === `${d.name} can drive again`)!.data).toEqual({ driverDid: d.did, stopped: false });
    expect(JSON.stringify([...inbox(d.did), ...inbox(office)])).not.toContain('Juma');
    expect(refusal(() => drivers.letDriveAgain(d.did, 'Again.', 'Juma'))).toMatchObject({ code: 'INVALID_STATE', message: expect.stringMatching(/not stopped: there is nothing to lift/) });
    // And a shift starts again.
    expect(fleet.couple(d.did, d.vehicleId)).toMatchObject({ driverDid: d.did });
  });

  it('2026-12-07: lifts only the stop staff read — one made again since, for another reason, is refused and stays (the second review of W5)', () => {
    const office = aFleet();
    const d = aDriver(office);
    const first = drivers.stopDriver(d.did, 'The ID shown at Mawe Shop was somebody else’s.', 'Brian', at('2026-12-07T09:00:00.000Z')).stoppedByStaff!.at;
    drivers.letDriveAgain(d.did, 'It was them, with a renewed card.', 'Juma', at('2026-12-07T10:00:00.000Z'), first);
    expect(drivers.stopOf(d.did)).toBeUndefined();
    const second = drivers.stopDriver(d.did, 'Not them at the hub.', 'Wanjiru', at('2026-12-07T11:00:00.000Z')).stoppedByStaff!.at;
    expect(refusal(() => drivers.letDriveAgain(d.did, 'It was them, with a renewed card.', 'Juma', at('2026-12-07T11:05:00.000Z'), first))).toMatchObject({
      code: 'INVALID_STATE',
      message: 'This driver was stopped again since you read their record, for a reason you have not seen: read it again before you lift the stop',
    });
    expect(drivers.stopOf(d.did)).toMatchObject({ reason: 'Not them at the hub.', at: second, by: 'Wanjiru' });
    expect(drivers.canOperate(d.did)).toBe(false);
    drivers.letDriveAgain(d.did, 'Spoken to them at the hub.', 'Juma', at('2026-12-07T12:00:00.000Z'), second);
    expect(drivers.stopOf(d.did)).toBeUndefined();
  });

  it('2026-12-07: collects nothing new while stopped — the load taken waits to be handed back; the office reads why about the driver, a counter only that they cannot', () => {
    const office = aFleet();
    const d = aDriver(office);
    fleet.couple(d.did, d.vehicleId);
    const pickup = { lat: -1.2, lng: 36.8 };
    const load = () => dispatch.registerFreight({ description: 'Machinery', pickupLocation: pickup, pickupLabel: 'Depot', destLabel: 'Site', destLocation: pickup, weightKg: 200, packaging: 'palletised' });
    const byOffice = { managerDid: office, name: 'Stop Haulage' };
    const taken = load();
    const open = load();
    dispatch.assign(taken.freightId, d.did, byOffice);
    drivers.stopDriver(d.did, 'The ID shown at Mawe Shop was somebody else’s.', 'Brian', at('2026-12-06T09:00:00.000Z'));
    expect(fleet.takesNew(d.did)).toBe(false);
    // The driver: why, in their own words, before anything else a pickup asks.
    expect(refusal(() => dispatch.pickupFreight(taken.freightId, d.did, {}))).toMatchObject({ code: 'DRIVER_OFF_ROAD', message: 'You cannot take on a load now: SeeBuyGet staff stopped you from driving on 6 Dec 2026: The ID shown at Mawe Shop was somebody else’s.' });
    // Their office: the driver by name, and why said about them.
    expect(refusal(() => dispatch.assign(open.freightId, d.did, byOffice))).toMatchObject({ code: 'DRIVER_OFF_ROAD', message: `${d.name} cannot take on a load now: SeeBuyGet staff stopped them from driving on 6 Dec 2026: The ID shown at Mawe Shop was somebody else’s.` });
    // A counter: only that they cannot — never why, never who.
    expect(fleet.notTakingSaid(d.did, 'counter')).toEqual({ key: 'refuse.fleet.driverCannotLoadNow' });
    // A refusal writes nothing; what was taken and not collected is handed back.
    expect(dispatch.requireFreightPublic(taken.freightId)).toMatchObject({ status: 'claimed', claimedBy: d.did });
    expect(dispatch.requireFreightPublic(open.freightId).status).toBe('available');
    expect(dispatch.handBack(taken.freightId, d.did, 'Stopped by staff').status).toBe('available');
    // Let drive again: the doors open — the next thing a pickup asks is the load-safety checklist.
    drivers.letDriveAgain(d.did, 'Spoken to them.', 'Juma');
    expect(fleet.takesNew(d.did)).toBe(true);
    dispatch.assign(open.freightId, d.did, byOffice);
    expect(refusal(() => dispatch.pickupFreight(open.freightId, d.did, {}))).toMatchObject({ code: 'SAFETY_CHECK_INCOMPLETE' });
  });

  it('lists every stopped driver for staff, the longest stopped first; staff may call while stopped; a closed account takes it away', () => {
    const later = aDriver();
    const sooner = aDriver(aFleet());
    drivers.stopDriver(later.did, 'Later.', 'Brian', at('2026-12-06T11:00:00.000Z'));
    drivers.stopDriver(sooner.did, 'Sooner.', 'Brian', at('2026-12-06T08:00:00.000Z'));
    expect(drivers.stoppedDrivers().map((x) => x.did)).toEqual([sooner.did, later.did]);
    // Nothing else waits on staff about them, but the stop does: the call that clears it up.
    const call = drivers.badgePhotoReach(later.did, 'operator:opr_amina', 'Amina');
    expect(call).toMatchObject({ who: 'driver', held: true });
    expect(drivers.badgePhotoHistory(later.did)[0]).toMatchObject({ act: 'called', who: 'staff', by: 'Amina', reach: 'driver' });
    expect(drivers.badgePhotoReach(sooner.did, 'operator:opr_amina', 'Amina')).toMatchObject({ who: 'office', held: true });
    drivers.letDriveAgain(later.did, 'Spoken to them.', 'Amina');
    expect(refusal(() => drivers.badgePhotoReach(later.did, 'operator:opr_amina', 'Amina'))).toMatchObject({ code: 'INVALID_STATE' });
    // A closed account drives nowhere, and its stop goes with it.
    drivers.forgetOwner(sooner.did);
    expect(drivers.get(sooner.did).stoppedByStaff).toBeUndefined();
    expect(drivers.stoppedDrivers()).toEqual([]);
  });
});
