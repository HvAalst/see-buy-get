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
import { CarriageContractService } from './carriage-contract.service';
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

/**
 * 2026-12-07 — A FLEET STOPPED BY SEEBUYGET STAFF, AND LET WORK AGAIN (the owner: "Still many weaknesses, fix them as well", W5).
 * It was a bare `suspend` that asked no reason, named nobody, told nobody, had no way back, and marked the fleet as a closed
 * account is. On the real fleet, driver, dispatch and notification services, read where it arrives: the refusals and the inboxes.
 */
describe('a fleet stopped by staff, and let work again', () => {
  let fleet: FleetService;
  let drivers: DriverService;
  let vehicles: VehicleService;
  let managers: FleetManagerService;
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

  /** A fleet registered, checked and bonded: working on the network. */
  function aFleet(working = true) {
    seq += 1;
    const companyName = `Halt Haulage ${seq}`;
    const m = managers.register({ companyName, contactPhone: `+25480077${seq}0`, ownerFullName: 'O O', ownerNationalId: `MGR-HT-${seq}`, location: { lat: -1.2, lng: 36.8 }, requirements: { businessRegistrationNo: `BRN-HT-${seq}`, transportOperatorLicence: `TOL-HT-${seq}`, taxId: `TAX-HT-${seq}` } });
    if (working) {
      managers.submitKyc(m.did, { businessRegCertRef: 'r', operatorLicenceRef: 'l', ownerIdRef: 'i', proofOfAddressRef: 'a' });
      managers.decideKyc(m.did, true);
      managers.recordBond(m.did);
    }
    return { did: m.did, company: companyName };
  }
  /** A driver of the fleet with its truck — approved unless said, not on a shift yet. */
  function aDriver(managerDid: string, approved = true) {
    seq += 1;
    const d = drivers.register({ displayName: `Driver ${seq}`, fullName: `D ${seq}`, nationalId: `ID-HT-${seq}`, mobile: `+2547570${String(seq).padStart(5, '0')}`, licenceClasses: ['truck'], licenceNumber: `L-HT-${seq}`, licenceExpiresAt: new Date(Date.now() + 365 * 86_400_000).toISOString(), criminalRecordClear: true, managerDid } as never);
    if (approved) {
      drivers.submitKyc(d.did, { idCopyRef: 'i', licenceCopyRef: 'l' });
      drivers.decideKyc(d.did, true);
    }
    const truck = vehicles.register({ plate: `HT-${seq}`, vehicleClass: 'truck', truckSubtype: 'flatbed', capacityKg: 10_000, ownerName: 'X', equipment: ['TLT'], baseFee: 10, pricePerKm: 0.5, minMultiplier: 0.8, maxMultiplier: 1.5, managerDid } as never);
    return { did: d.did, name: `Driver ${seq}`, vehicleId: truck.vehicleId };
  }
  const inbox = (did: string) => notifications.inboxFor(did).filter((n) => n.kind === 'fleet_stop');

  it('needs a reason, and refuses a closed account, a fleet not working yet or one stopped already, keeping nothing when it refuses', () => {
    const f = aFleet();
    expect(refusal(() => managers.stopFleet(f.did, '   ', 'Brian'))).toMatchObject({ code: 'REASON_REQUIRED', message: expect.stringMatching(/^Say why the fleet is stopped: its office is shown your words/) });
    expect(managers.get(f.did).stoppedByStaff).toBeUndefined();
    expect(managers.staffHistory(f.did)).toEqual([]);
    const after = managers.stopFleet(f.did, '  Two parcels went missing on its runs this week.  ', 'Brian', at('2026-12-07T09:00:00.000Z'));
    // On the fleet: why and when. Who is staff's alone, in the history.
    expect(after.stoppedByStaff).toEqual({ reason: 'Two parcels went missing on its runs this week.', at: '2026-12-07T09:00:00.000Z' });
    expect(JSON.stringify(managers.get(f.did))).not.toContain('Brian');
    expect(managers.staffHistory(f.did)).toEqual([{ act: 'stopped', at: '2026-12-07T09:00:00.000Z', by: 'Brian', reason: 'Two parcels went missing on its runs this week.' }]);
    expect(managers.stopOf(f.did)).toEqual({ reason: 'Two parcels went missing on its runs this week.', at: '2026-12-07T09:00:00.000Z', by: 'Brian' });
    // A stop is not a closed account: it stays active, and its office still signs in and reads why.
    expect(managers.get(f.did).status).toBe('ACTIVE');
    expect(managers.isStopped(f.did)).toBe(true);
    // Asked at a moment (a take-in made with no signal reaches the server later): before the stop it was not stopped yet.
    expect(managers.isStopped(f.did, Date.parse('2026-12-07T08:59:59.999Z'))).toBe(false);
    expect(managers.isStopped(f.did, Date.parse('2026-12-07T09:00:00.000Z'))).toBe(true);
    expect(managers.isStopped(f.did, Date.parse('2026-12-07T12:00:00.000Z'))).toBe(true);
    expect(refusal(() => managers.stopFleet(f.did, 'Again.', 'Juma'))).toMatchObject({ code: 'INVALID_STATE', message: expect.stringMatching(/stopped already/) });
    expect(managers.staffHistory(f.did)).toHaveLength(1);
    // Not working yet, or closed: nothing to stop.
    const draft = aFleet(false);
    expect(refusal(() => managers.stopFleet(draft.did, 'Why?', 'Brian'))).toMatchObject({ code: 'INVALID_STATE', message: `${draft.company} is not working on the network yet: there is nothing to stop` });
    const closed = aFleet();
    managers.get(closed.did).status = 'SUSPENDED';
    expect(refusal(() => managers.stopFleet(closed.did, 'Too late.', 'Brian'))).toMatchObject({ code: 'INVALID_STATE', message: expect.stringMatching(/account is closed/) });
    expect(refusal(() => managers.stopFleet('did:glos:nobody', 'Who?', 'Brian'))).toMatchObject({ code: 'NOT_FOUND' });
    expect(managers.staffHistory(draft.did)).toEqual([]);
  });

  it('takes on nothing new as a carrier — a run, space or a contract order — and an outsider never reads staff’s words', () => {
    const f = aFleet();
    const contracts = new CarriageContractService(undefined, managers);
    const c = contracts.create({ did: f.did, name: f.company }, { shipperName: 'Jenga Bricks' }, 'Amina');
    expect(contracts.orderable(c, '2026-12-08')).toMatchObject({ fleetDid: f.did });
    managers.stopFleet(f.did, 'Two parcels went missing on its runs this week.', 'Brian');
    // Every door that begins new work with the carrier asks one question, and is told by name.
    expect(managers.tradingBlocks(f.did)).toEqual([`SeeBuyGet staff stopped ${f.company}`]);
    expect(refusal(() => managers.assertMayTakeWork(f.did))).toMatchObject({ code: 'CARRIER_NOT_TRADING', message: `This carrier is not taking new work: SeeBuyGet staff stopped ${f.company}` });
    // An order under a contract that stands: refused while stopped, said so to the business placing it.
    expect(refusal(() => contracts.orderable(c, '2026-12-08'))).toMatchObject({ code: 'CARRIER_NOT_TRADING', message: expect.stringMatching(new RegExp(`^SeeBuyGet staff stopped ${f.company}: no new order goes to it until it may work again\\. Orders already placed are still delivered`)) });
    // What a shipper or another fleet reads of it: never staff's words, nor when.
    expect(managers.viewFor(managers.get(f.did), 'did:glos:someone-else', false)).not.toHaveProperty('stoppedByStaff');
    // Its own office reads why; staff read it with who in the history.
    expect(managers.viewFor(managers.get(f.did), f.did, false)).toMatchObject({ stoppedByStaff: { reason: 'Two parcels went missing on its runs this week.' } });
    managers.letWorkAgain(f.did, 'Both found at its depot.', 'Juma');
    expect(managers.tradingBlocks(f.did)).toEqual([]);
    expect(contracts.orderable(c, '2026-12-08')).toMatchObject({ fleetDid: f.did });
  });

  it('its drivers keep their shift and deliver; nothing new — in their words, by name to the office, only that they cannot at a counter — but work already its own goes on', () => {
    const f = aFleet();
    const d = aDriver(f.did);
    fleet.couple(d.did, d.vehicleId);
    const badgeId = drivers.get(d.did).badgeId!;
    const pickup = { lat: -1.2, lng: 36.8 };
    const load = () => dispatch.registerFreight({ description: 'Machinery', pickupLocation: pickup, pickupLabel: 'Depot', destLabel: 'Site', destLocation: pickup, weightKg: 200, packaging: 'palletised' });
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const ordered = dispatch.registerFreight({ description: 'Blocks', pickupLocation: pickup, pickupLabel: 'Yard', destLabel: 'Site', destLocation: pickup, weightKg: 300, packaging: 'palletised', postedByDid: 'did:glos:biz-jenga', postedByName: 'Baraka', contract: { contractId: 'ctr_halt', fleetDid: f.did, fleetName: f.company, shipperName: 'Jenga Bricks' }, deliverOn: tomorrow });
    const byOffice = { managerDid: f.did, name: f.company };
    const taken = load();
    const open = load();
    dispatch.assign(taken.freightId, d.did, byOffice);
    managers.stopFleet(f.did, 'Two parcels went missing on its runs this week.', 'Brian');

    // Still on the road: their shift goes on, and a counter still takes from them what they bring.
    expect(drivers.canOperate(d.did)).toBe(true);
    expect(fleet.activeForDriver(d.did)).toBeDefined();
    expect(fleet.resolveBadge(badgeId)?.driverDid).toBe(d.did);
    // Nothing new.
    expect(fleet.takesNew(d.did)).toBe(false);
    expect(drivers.fleetStopOf(d.did)).toEqual({ company: f.company });
    // The driver: their fleet by name, and that they deliver what they carry — never staff's reason.
    const own = refusal(() => fleet.assertTakesNew(d.did, 'driver'));
    expect(own).toMatchObject({ code: 'DRIVER_OFF_ROAD', message: `You cannot take on a load now: your fleet, ${f.company}, is stopped by SeeBuyGet staff — deliver what you carry as usual; nothing new is taken on until it may work again` });
    // The office: the driver by name, and why said about them.
    expect(refusal(() => dispatch.assign(open.freightId, d.did, byOffice))).toMatchObject({ code: 'DRIVER_OFF_ROAD', message: `${d.name} cannot take on a load now: their fleet, ${f.company}, is stopped by SeeBuyGet staff — what they carry is still delivered` });
    // A counter: only that they cannot.
    expect(fleet.notTakingSaid(d.did, 'counter')).toEqual({ key: 'refuse.fleet.driverCannotLoadNow' });
    expect(JSON.stringify([own.message, fleet.notTakingSaid(d.did, 'office')])).not.toMatch(/missing|Brian/);
    expect(dispatch.requireFreightPublic(open.freightId).status).toBe('available');
    // Its own work goes on: an order placed with it is put on its driver, and a load taken before the stop is collected —
    // the next thing a pickup asks is the load-safety checklist, not the stop.
    expect(dispatch.assign(ordered.freightId, d.did, byOffice)).toMatchObject({ claimedBy: d.did });
    expect(refusal(() => dispatch.pickupFreight(taken.freightId, d.did, {}))).toMatchObject({ code: 'SAFETY_CHECK_INCOMPLETE' });
    // …and a counter hands its driver, by their pass, the parcel for a load taken before the stop: the load is theirs already.
    const stored = (dispatch as unknown as { freights: { get(id: string): Record<string, unknown>; set(id: string, f: unknown): void } }).freights;
    stored.set(taken.freightId, { ...stored.get(taken.freightId), deliversParcel: { atShopDid: 'did:glos:shop-halt', parcelId: 'PCL-HALT-1' } });
    expect(dispatch.handDeliversParcel(taken.freightId, 'did:glos:shop-halt', fleet.handoverQrFor(d.did)!, 'Clerk')).toMatchObject({ driverDid: d.did });
    // Let work again: the doors open.
    managers.letWorkAgain(f.did, 'Both found at its depot.', 'Juma');
    expect(fleet.takesNew(d.did)).toBe(true);
    expect(dispatch.assign(open.freightId, d.did, byOffice)).toMatchObject({ claimedBy: d.did });
  });

  it('tells the office why and each driver only that it is stopped — never who — and both again when it may work again', async () => {
    const f = aFleet();
    const d = aDriver(f.did);
    const pending = aDriver(f.did, false);
    managers.stopFleet(f.did, 'Two parcels went missing on its runs this week.', 'Brian');
    await settle();
    expect(inbox(f.did)).toEqual([expect.objectContaining({ title: 'SeeBuyGet staff stopped your fleet from taking new work', link: '/?go=dash', data: { fleetDid: f.did, stopped: true } })]);
    // Staff's words in quotes: a reason written with no full stop does not run into the sentence after it.
    expect(inbox(f.did)[0].body).toMatch(/^Staff wrote: “Two parcels went missing on its runs this week\.” Your drivers deliver what they carry, runs already sold leave with what was booked/);
    expect(inbox(d.did)).toEqual([expect.objectContaining({ title: `${f.company} is stopped by SeeBuyGet staff`, link: '/?go=home', data: { fleetDid: f.did, stopped: true } })]);
    expect(inbox(d.did)[0].body).toBe(`Deliver what you carry as usual, and collect a load or bag you claimed already. You take on no new load, parcel or bag until ${f.company} may work again. Your fleet office knows why.`);
    // A driver not yet approved works for nobody yet: not told.
    expect(inbox(pending.did)).toEqual([]);
    expect(JSON.stringify([...inbox(f.did), ...inbox(d.did)])).not.toContain('Brian');
    expect(JSON.stringify(inbox(d.did))).not.toContain('missing');

    expect(refusal(() => managers.letWorkAgain(f.did, ' ', 'Juma'))).toMatchObject({ code: 'REASON_REQUIRED', message: expect.stringMatching(/^Say why the fleet may work again/) });
    expect(managers.isStopped(f.did)).toBe(true);
    managers.letWorkAgain(f.did, ' Both found at its depot. ', 'Juma', at('2026-12-07T15:00:00.000Z'));
    expect(managers.isStopped(f.did)).toBe(false);
    expect(managers.stopOf(f.did)).toBeUndefined();
    expect(managers.staffHistory(f.did)[0]).toEqual({ act: 'workAgain', at: '2026-12-07T15:00:00.000Z', by: 'Juma', reason: 'Both found at its depot.' });
    await settle();
    expect(inbox(f.did).map((n) => n.title)).toContain('Your fleet can take new work again');
    expect(inbox(f.did).find((n) => n.title === 'Your fleet can take new work again')!.body).toBe('SeeBuyGet staff lifted the stop. They wrote: “Both found at its depot.”');
    expect(inbox(d.did).map((n) => n.title)).toContain(`${f.company} can take new work again`);
    // Which of the two each notice is, so the bell draws the lift with a tick (the second review of W5).
    expect(inbox(f.did).find((n) => n.title === 'Your fleet can take new work again')!.data).toEqual({ fleetDid: f.did, stopped: false });
    expect(inbox(d.did).find((n) => n.title === `${f.company} can take new work again`)!.data).toEqual({ fleetDid: f.did, stopped: false });
    expect(JSON.stringify([...inbox(f.did), ...inbox(d.did)])).not.toContain('Juma');
    expect(refusal(() => managers.letWorkAgain(f.did, 'Again.', 'Juma'))).toMatchObject({ code: 'INVALID_STATE', message: expect.stringMatching(/not stopped: there is nothing to lift/) });
  });

  it('lifts only the stop staff read: one made again since, for another reason, is refused and stays (the second review of W5)', () => {
    const f = aFleet();
    const first = managers.stopFleet(f.did, 'Two parcels went missing on its runs this week.', 'Brian', at('2026-12-07T09:00:00.000Z')).stoppedByStaff!.at;
    managers.letWorkAgain(f.did, 'Both found at its depot.', 'Juma', at('2026-12-07T10:00:00.000Z'), first);
    expect(managers.isStopped(f.did)).toBe(false);
    const second = managers.stopFleet(f.did, 'Its insurance lapsed.', 'Wanjiru', at('2026-12-07T11:00:00.000Z')).stoppedByStaff!.at;
    // Words written about the first stop, sent from a screen read before the second.
    expect(refusal(() => managers.letWorkAgain(f.did, 'Both found at its depot.', 'Juma', at('2026-12-07T11:05:00.000Z'), first))).toMatchObject({
      code: 'INVALID_STATE',
      message: 'This fleet was stopped again since you read its record, for a reason you have not seen: read it again before you lift the stop',
    });
    expect(managers.stopOf(f.did)).toMatchObject({ reason: 'Its insurance lapsed.', at: second, by: 'Wanjiru' });
    expect(managers.staffHistory(f.did)[0]).toMatchObject({ act: 'stopped', by: 'Wanjiru' });
    // Read again, it is lifted; with no moment said, as before.
    managers.letWorkAgain(f.did, 'The insurance is renewed.', 'Juma', at('2026-12-07T12:00:00.000Z'), second);
    expect(managers.isStopped(f.did)).toBe(false);
    managers.stopFleet(f.did, 'Checks.', 'Brian', at('2026-12-07T13:00:00.000Z'));
    managers.letWorkAgain(f.did, 'Checked.', 'Juma', at('2026-12-07T14:00:00.000Z'));
    expect(managers.isStopped(f.did)).toBe(false);
  });

  it('keeps fifty steps of staff history, newest first; a closed account takes the stop with it', () => {
    const f = aFleet();
    for (let i = 0; i < 30; i += 1) {
      managers.stopFleet(f.did, `Stop ${i}.`, 'Brian', at('2026-12-07T09:00:00.000Z') + i * 2000);
      managers.letWorkAgain(f.did, `Back ${i}.`, 'Juma', at('2026-12-07T09:00:00.000Z') + i * 2000 + 1000);
    }
    const history = managers.staffHistory(f.did);
    expect(history).toHaveLength(50);
    expect(history[0]).toMatchObject({ act: 'workAgain', reason: 'Back 29.' });
    expect(history[49]).toMatchObject({ act: 'stopped', reason: 'Stop 5.' });
    managers.stopFleet(f.did, 'Last.', 'Brian');
    managers.forgetOwner(f.did);
    expect(managers.get(f.did).stoppedByStaff).toBeUndefined();
    expect(managers.isStopped(f.did)).toBe(false);
  });

  /*
   * 2026-12-09 — ONE VEHICLE OUT OF SERVICE, AND A FLEET'S CODE REPLACED, BY STAFF (w2-fleet 1 and 2): who is told, and what. The fleet
   * and the driver on a shift in the vehicle read why and since when; the fleet reads its code was replaced, and why — never who.
   */
  it('a vehicle out of service: its fleet and its driver are told why, never who; and told again when it is back', async () => {
    const f = aFleet();
    const d = aDriver(f.did);
    fleet.couple(d.did, d.vehicleId);
    const plate = vehicles.get(d.vehicleId).plate;
    const told = (did: string) => notifications.inboxFor(did).filter((n) => n.kind === 'vehicle_order');
    vehicles.takeOutOfService(d.vehicleId, 'Brakes failed the roadside check', 'Brian Otieno');
    await settle();
    expect(told(f.did)).toEqual([expect.objectContaining({ title: `SeeBuyGet staff took ${plate} out of service`, link: '/?go=vehicles', data: { vehicleId: d.vehicleId, plate, stopped: true } })]);
    expect(told(f.did)[0].body).toMatch(/^Staff wrote: “Brakes failed the roadside check” What is aboard .* is still delivered\./);
    expect(told(d.did)).toEqual([expect.objectContaining({ title: `SeeBuyGet staff took ${plate} out of service`, link: '/?go=home', data: { vehicleId: d.vehicleId, plate, stopped: true } })]);
    vehicles.putBackInService(d.vehicleId, 'Brakes replaced', 'Grace Wanjiku');
    await settle();
    expect(told(f.did).map((n) => n.title)).toContain(`${plate} is back in service`);
    expect(told(d.did).find((n) => n.title === `${plate} is back in service`)!.body).toBe(`SeeBuyGet staff put ${plate} back in service. They wrote: “Brakes replaced”`);
    expect(JSON.stringify([...told(f.did), ...told(d.did)])).not.toMatch(/Brian|Grace/);
  });

  it('a fleet’s code replaced by staff: its office is told in its bell, with why and the office of its country — never who', async () => {
    const f = aFleet();
    managers.rotateCode(f.did, { by: 'Brian Otieno', reason: 'The code was posted in a public group', office: { company: 'SeeBuyGet Kenya', phone: '+254 20 765 4321', website: 'https://ke.seebuyget.example' } });
    await settle();
    const [notice] = notifications.inboxFor(f.did).filter((n) => n.title === 'SeeBuyGet staff gave your fleet a new sign-in code');
    expect(notice).toMatchObject({ kind: 'security', link: '/?go=dash' });
    expect(notice.body).toMatch(/^They wrote: “The code was posted in a public group” The old code no longer works\./);
    expect(notice.body).toContain('Questions: SeeBuyGet Kenya (+254 20 765 4321, https://ke.seebuyget.example).');
    expect(JSON.stringify(notice)).not.toContain(managers.get(f.did).loginCode!);
    expect(JSON.stringify(notice)).not.toContain('Brian');
    // The fleet replacing its own code is told nothing in its bell: it did it (its email says so, as before).
    managers.rotateCode(f.did);
    await settle();
    expect(notifications.inboxFor(f.did).filter((n) => n.title === 'SeeBuyGet staff gave your fleet a new sign-in code')).toHaveLength(1);
  });
});
