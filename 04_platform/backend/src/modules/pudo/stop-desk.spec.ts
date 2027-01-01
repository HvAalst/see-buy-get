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

import { evidencePhotos } from '../../../test/content-photo';
import { FlagCaseService } from './flag-case.service';
import { requiredLoadKeys, requiredUnloadKeys } from './heavy-cargo';
import { LeftAboardService } from './left-aboard.service';
import { StaffReadService } from './staff-reads.service';
import { StopDeskService } from './stop-desk.service';
import { whoOf, type StopThemDto } from './stop-desk.types';
import type { Tote } from './pudo.types';

/**
 * 2027-01-01 — THE STOP DESK: what a stop is about, where we knew it from, whether they were heard, when we look again, their answer, and who
 * looked at that. On the real driver, fleet, dispatch, bag and notification services; shops and hubs over the wire
 * (test/stop-desk.e2e-spec.ts).
 */
describe('the stop desk', () => {
  let desk: StopDeskService;
  let fleet: FleetService;
  let drivers: DriverService;
  let vehicles: VehicleService;
  let managers: FleetManagerService;
  let notifications: NotificationService;
  let dispatcher: NotificationDispatcher;
  let dispatch: DispatchService;
  let totes: ToteService;
  let parcels: ParcelService;
  let mdps: MdpService;
  let cases: FlagCaseService;
  let monitor: MonitorService;
  let photoBy: (did: string) => string;

  const DAY = 86_400_000;
  const AMINA = { name: 'Amina Otieno', key: 'opr_amina' };
  const BRIAN = { name: 'Brian Kamau', key: 'opr_brian' };
  const WHY = 'Three parcels you had signed for on 30 December did not arrive at Kilima Shop.';
  const KEPT = 'We asked the shop once more: the parcels are still missing.';
  const SAID: StopThemDto = { cause: 'goods', source: 'person', sourceWords: 'The shop rang us', heard: 'spoke', heardWords: 'They say the shop took them in', reason: WHY, lookInDays: 7 };

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        AgentService, WalletGateService, CorridorService, ParcelService, MonitorService, RatingService,
        GraduationService, VendorService, VendorCallbackService, ShelfService, RoutingService, MdpService, BagClosureService,
        BagPlanService, ForthcomingService, DockService, ToteService, ConsignmentService, VehicleService,
        DriverService, FleetService, DispatchService, RouteConstraintService, MarketPulseStore, MarketPulseService, FleetManagerService,
        PersonService, AuthService, StaffReadService, LeftAboardService, FlagCaseService, StopDeskService,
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
    photoBy = evidencePhotos(moduleRef);
    desk = moduleRef.get(StopDeskService);
    fleet = moduleRef.get(FleetService);
    drivers = moduleRef.get(DriverService);
    vehicles = moduleRef.get(VehicleService);
    managers = moduleRef.get(FleetManagerService);
    notifications = moduleRef.get(NotificationService);
    dispatcher = moduleRef.get(NotificationDispatcher);
    dispatch = moduleRef.get(DispatchService);
    totes = moduleRef.get(ToteService);
    parcels = moduleRef.get(ParcelService);
    mdps = moduleRef.get(MdpService);
    cases = moduleRef.get(FlagCaseService);
    monitor = moduleRef.get(MonitorService);
    dispatcher.onModuleInit();
  });

  afterEach(() => {
    dispatcher.onModuleDestroy();
    desk.onModuleDestroy();
    jest.restoreAllMocks();
  });

  let seq = 0;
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
  const inbox = (did: string) => notifications.inboxFor(did);

  function aFleet(): string {
    seq += 1;
    const m = managers.register({ companyName: `Desk Haulage ${seq}`, contactPhone: `+2547010000${String(seq).padStart(2, '0')}`, ownerFullName: 'O O', ownerNationalId: `MGR-SD-${seq}`, location: { lat: -1.2, lng: 36.8 }, requirements: { businessRegistrationNo: `BRN-SD-${seq}`, transportOperatorLicence: `TOL-SD-${seq}`, taxId: `TAX-SD-${seq}` } });
    managers.submitKyc(m.did, { businessRegCertRef: 'r', operatorLicenceRef: 'l', ownerIdRef: 'i', proofOfAddressRef: 'a' });
    managers.decideKyc(m.did, true);
    managers.recordBond(m.did);
    return m.did;
  }

  function aDriver(name: string, managerDid?: string) {
    seq += 1;
    const d = drivers.register({ displayName: name, fullName: `${name} D`, nationalId: `ID-SD-${seq}`, mobile: `+2547561${String(seq).padStart(5, '0')}`, licenceClasses: ['truck'], licenceNumber: `L-SD-${seq}`, licenceExpiresAt: new Date(Date.now() + 365 * DAY).toISOString(), criminalRecordClear: true, ...(managerDid ? { managerDid } : {}) } as never);
    drivers.submitKyc(d.did, { idCopyRef: 'i', licenceCopyRef: 'l' });
    drivers.decideKyc(d.did, true);
    const truck = vehicles.register({ plate: `SD-${seq}`, vehicleClass: 'truck', truckSubtype: 'flatbed', capacityKg: 10_000, ownerName: 'X', equipment: ['TLT'], baseFee: 10, pricePerKm: 0.5, minMultiplier: 0.8, maxMultiplier: 1.5, ...(managerDid ? { managerDid } : {}) } as never);
    return { did: d.did, vehicleId: truck.vehicleId, who: whoOf('driver', d.did), mobile: `+2547561${String(seq).padStart(5, '0')}` };
  }

  const HERE = { lat: -1.2, lng: 36.8 };
  const aLoad = () => dispatch.registerFreight({ description: 'Pumps', pickupLocation: HERE, pickupLabel: 'Depot', destLabel: 'Mill Road', destLocation: HERE, weightKg: 200, packaging: 'palletised' });
  /** Offered to a driver on shift, and taken by themselves. */
  function take(freightId: string, did: string) {
    const offer = dispatch.suggest(did, { from: HERE, to: HERE }).find((o) => o.ref === freightId)!;
    dispatch.claim(offer.offerId);
  }
  /** A load on the driver's own vehicle, fetched. */
  function aLoadAboard(did: string) {
    const f = aLoad();
    take(f.freightId, did);
    dispatch.pickupFreight(f.freightId, did, { confirmed: requiredLoadKeys(f), securementPhotoId: photoBy(did) });
    return f;
  }
  const bring = (freightId: string, did: string) => dispatch.deliverFreight(freightId, did, { confirmed: requiredUnloadKeys(), receiverName: 'Wanjiru at the gate', podPhotoId: photoBy(did) });

  it('asks where we know it from, whether they were heard and why, and writes nothing while one of them is missing', () => {
    const d = aDriver('Achieng');
    const missing = (more: Partial<StopThemDto>) => refusal(() => desk.stop(d.who, { ...SAID, ...more }, AMINA));
    expect(missing({ sourceWords: ' ' })).toMatchObject({ code: 'FIELD_REQUIRED', params: { field: 'sourceWords' } });
    expect(missing({ source: 'case', sourceWords: undefined })).toMatchObject({ params: { field: 'sourceWords' } });
    expect(missing({ heardWords: '' })).toMatchObject({ params: { field: 'heardWords' }, message: expect.stringMatching(/what they said/i) });
    expect(missing({ heard: 'notYet', heardWords: undefined })).toMatchObject({ params: { field: 'heardWords' } });
    expect(missing({ reason: 'Bad driver' })).toMatchObject({ params: { field: 'reason' } });
    expect(drivers.stopOf(d.did)).toBeUndefined();
    expect(desk.list()).toEqual([]);
    expect(refusal(() => desk.stop('driver~nobody', SAID, AMINA))).toMatchObject({ code: 'NOT_FOUND' });
    expect(refusal(() => desk.subject('planet~mars'))).toMatchObject({ code: 'NOT_FOUND' });
    // Nobody picked up: that is enough. And a case of ours says where we know it from by itself.
    const row = desk.stop(d.who, { ...SAID, source: 'case', caseId: 'case_1', sourceWords: undefined, heard: 'noAnswer', heardWords: undefined }, AMINA);
    expect(row).toMatchObject({ source: 'case', caseId: 'case_1', heard: 'noAnswer', reason: WHY });
    expect(row).not.toHaveProperty('heardWords');
  });

  it('keeps the decision beside the stop: who, when, until when, and what became of things; the driver reads why and never who or where from', async () => {
    const d = aDriver('Baraka');
    fleet.couple(d.did, d.vehicleId);
    const now = Date.parse('2027-01-01T10:00:00.000Z');
    const row = desk.stop(d.who, { ...SAID, sourceWords: 'Wairimu of Kilima Shop rang us' }, AMINA, now);
    expect(row).toMatchObject({
      who: d.who, kind: 'driver', name: 'Baraka', at: '2027-01-01T10:00:00.000Z', by: 'Amina Otieno', cause: 'goods', source: 'person', sourceWords: 'Wairimu of Kilima Shop rang us',
      heard: 'spoke', heardWords: 'They say the shop took them in', lookAgainBy: '2027-01-08T00:00:00.000Z', due: false, yours: true, kept: [], aboard: [],
      done: { aboard: 0, released: 0, officeLoads: 0, shiftEnded: true },
    });
    expect(drivers.stopOf(d.did)).toMatchObject({ reason: WHY, by: 'Amina Otieno', at: row.at });
    expect(fleet.activeForDriver(d.did)).toBeUndefined();
    await settle();
    const mine = desk.mine('driver', d.did, now);
    expect(mine.stop).toEqual({ stopId: row.stopId, kind: 'driver', at: row.at, reason: WHY, lookAgainBy: '2027-01-08T00:00:00.000Z', mayAnswer: true, aboard: [] });
    for (const read of [JSON.stringify(mine), JSON.stringify(inbox(d.did))]) {
      expect(read).not.toContain('Amina');
      expect(read).not.toContain('Wairimu');
    }
    // Somebody who is not stopped reads nothing.
    expect(desk.mine('driver', aDriver('Chege').did)).toEqual({});
    expect(desk.mine('hub', undefined)).toEqual({});
  });

  it('a driver with a load aboard brings it first; what was not fetched goes to others at once; and the shift ends by itself when all is brought', async () => {
    const d = aDriver('Daudi');
    fleet.couple(d.did, d.vehicleId);
    const aboard = aLoadAboard(d.did);
    const toFetch = aLoad();
    take(toFetch.freightId, d.did);
    expect(desk.subject(d.who).driver).toMatchObject({ onShift: true, toFetch: 1, officeLoads: 0, aboard: [{ what: 'load', code: aboard.code, to: 'Mill Road' }] });

    const row = desk.stop(d.who, SAID, AMINA);
    expect(row.done).toEqual({ aboard: 1, released: 1, officeLoads: 0, shiftEnded: false, bringsFirst: true });
    expect(row).toMatchObject({ bringsFirst: true, aboard: [{ what: 'load', code: aboard.code }] });
    expect(dispatch.requireFreightPublic(toFetch.freightId).status).toBe('available');
    // The shift goes on, and takes nothing new.
    expect(fleet.activeForDriver(d.did)).toBeDefined();
    expect(fleet.takesNew(d.did)).toBe(false);
    expect(desk.mine('driver', d.did).stop).toMatchObject({ bringsFirst: true, aboard: [{ code: aboard.code }] });
    desk.sweep();
    expect(fleet.activeForDriver(d.did)).toBeDefined();
    // They stopped for the night: a shift may start again for what is aboard.
    fleet.endSession(d.did);
    expect(fleet.couple(d.did, d.vehicleId)).toMatchObject({ driverDid: d.did });

    bring(aboard.freightId, d.did);
    desk.sweep();
    expect(fleet.activeForDriver(d.did)).toBeUndefined();
    expect(drivers.stopOf(d.did)).toBeDefined();
    await settle();
    expect(inbox(d.did).filter((n) => n.kind === 'driver_pass')).toHaveLength(2);
    // And no shift starts now: nothing is aboard.
    expect(() => fleet.couple(d.did, d.vehicleId)).toThrow(/stopped you from driving/);
    desk.sweep();
    await settle();
    expect(inbox(d.did).filter((n) => n.kind === 'driver_pass')).toHaveLength(2);
  });

  it('a driver stopped at once keeps what is aboard, until staff let them bring it', async () => {
    const d = aDriver('Esther');
    fleet.couple(d.did, d.vehicleId);
    const load = aLoadAboard(d.did);
    const row = desk.stop(d.who, { ...SAID, cause: 'safety', when: 'now' }, AMINA);
    expect(row.done).toEqual({ aboard: 1, released: 0, officeLoads: 0, shiftEnded: true });
    expect(row.bringsFirst).toBeUndefined();
    expect(fleet.activeForDriver(d.did)).toBeUndefined();
    expect(() => fleet.couple(d.did, d.vehicleId)).toThrow(/stopped you from driving/);
    expect(desk.letBring(d.who, row.stopId, BRIAN)).toMatchObject({ bringsFirst: true });
    fleet.couple(d.did, d.vehicleId);
    expect(fleet.takesNew(d.did)).toBe(false);
    bring(load.freightId, d.did);
    desk.sweep();
    expect(fleet.activeForDriver(d.did)).toBeUndefined();
    expect(refusal(() => desk.letBring(d.who, row.stopId, BRIAN))).toMatchObject({ code: 'INVALID_STATE' });
  });

  it('bags on the vehicle and bags claimed are told apart: the first are brought, the second offered again', () => {
    const d = aDriver('Farah');
    fleet.couple(d.did, d.vehicleId);
    const bag = (code: string, status: string): Tote => ({ toteId: `tote_${code}`, code, status, claimedBy: d.did, locationId: 'did:glos:shop', parcels: ['P-1', 'P-2'], unitsUsed: 2, weightKg: 2, destinationLabel: 'Kisumu Hub' }) as unknown as Tote;
    const carried = { ...bag('BAG-CARRIED', 'in_transit'), carriedBy: d.did };
    const claimed = bag('BAG-CLAIMED', 'claimed');
    const unclaim = jest.spyOn(totes, 'unclaim').mockImplementation(() => Object.assign(claimed, { status: 'available', claimedBy: undefined }));
    const offered = jest.spyOn(mdps, 'offerBag').mockReturnValue(true);
    jest.spyOn(totes, 'heldBy').mockImplementation((did) => (did === d.did ? [carried, claimed].filter((t) => t.status === 'in_transit' || t.status === 'claimed') : []));
    expect(desk.subject(d.who).driver).toMatchObject({ toFetch: 1, aboard: [{ what: 'bag', code: 'BAG-CARRIED', parcels: 2, to: 'Kisumu Hub' }] });
    const row = desk.stop(d.who, SAID, AMINA);
    expect(row.done).toMatchObject({ aboard: 1, released: 1, bringsFirst: true });
    expect(row.aboard.map((a) => a.code)).toEqual(['BAG-CARRIED']);
    expect(unclaim.mock.calls).toEqual([['BAG-CLAIMED']]);
    expect(offered).toHaveBeenCalledWith('BAG-CLAIMED', 'driver_stopped', expect.any(Number));
  });

  it('parcels a counter handed them without a bag are aboard too, one line for each shop they go to, and are brought before the shift ends', () => {
    const d = aDriver('Gathoni');
    fleet.couple(d.did, d.vehicleId);
    const badge = drivers.get(d.did).badgeId;
    let held = [{ parcelId: 'PUD-1', destZone: 'Z-A' }, { parcelId: 'PUD-2', destZone: 'Z-A' }, { parcelId: 'PUD-3', destZone: 'Z-B' }];
    jest.spyOn(parcels, 'onBusWith').mockImplementation((b) => (b === badge ? held : []) as never);
    const lines = [{ what: 'parcel', code: '', parcels: 2, to: 'Z-A' }, { what: 'parcel', code: 'PUD-3', parcels: 1, to: 'Z-B' }];
    expect(desk.subject(d.who).driver!.aboard).toEqual(lines);

    const row = desk.stop(d.who, SAID, AMINA);
    expect(row.done).toMatchObject({ aboard: 2, bringsFirst: true, shiftEnded: false });
    expect(row.aboard).toEqual(lines);
    desk.sweep();
    expect(fleet.activeForDriver(d.did)).toBeDefined();
    held = [];
    desk.sweep();
    expect(fleet.activeForDriver(d.did)).toBeUndefined();
  });

  it('a fleet’s driver: loads their office gave them stay with the office, and the office is the one to call', () => {
    const office = aFleet();
    const d = aDriver('Gitau', office);
    fleet.couple(d.did, d.vehicleId);
    const f = aLoad();
    dispatch.assign(f.freightId, d.did, { managerDid: office, name: 'Desk Haulage' });
    expect(desk.subject(d.who)).toMatchObject({ callWho: 'office', callHeld: true, driver: { toFetch: 0, officeLoads: 1, fleet: expect.stringContaining('Desk Haulage') } });
    expect(desk.stop(d.who, SAID, AMINA).done).toMatchObject({ released: 0, officeLoads: 1, shiftEnded: true });
    expect(dispatch.requireFreightPublic(f.freightId)).toMatchObject({ status: 'claimed', claimedBy: d.did });
    expect(desk.reach(d.who, undefined, 'operator')).toMatchObject({ who: 'office', held: true, phone: expect.stringMatching(/^\+254701/) });
    expect(desk.reach(whoOf('fleet', office), undefined, 'operator')).toMatchObject({ who: 'own', held: true });
    const own = aDriver('Halima');
    expect(desk.reach(own.who, undefined, 'operator')).toEqual({ who: 'own', held: true, phone: own.mobile });
  });

  it('an answer never pushes back the day we said that we look again: two weeks at most, and three days for whoever reads it', () => {
    const t0 = Date.parse('2027-01-01T10:00:00.000Z');
    const by = (name: string, lookInDays: number, after: number) => {
      const d = aDriver(name);
      const { stopId } = desk.stop(d.who, { ...SAID, lookInDays }, AMINA, t0);
      return desk.answer('driver', d.did, stopId, 'I have a photo', t0 + after * DAY).stop?.answer?.answerBy.slice(0, 10);
    };
    expect([by('Baraka', 7, 1), by('Chebet', 30, 1), by('Dalila', 3, 3), by('Ekai', 3, 9)]).toEqual(['2027-01-08', '2027-01-16', '2027-01-07', '2027-01-13']);
  });

  it('they answer once for each decision; only somebody else keeps the stop, and the answer stands with the decision', async () => {
    const d = aDriver('Ismail');
    const t0 = Date.parse('2027-01-01T10:00:00.000Z');
    const { stopId } = desk.stop(d.who, SAID, AMINA, t0);
    expect(desk.staffWaiting(t0)).toEqual([]);
    expect(refusal(() => desk.answer('driver', d.did, stopId, ' ', t0))).toMatchObject({ params: { field: 'words' } });
    expect(refusal(() => desk.answer('driver', d.did, 'stp_other', 'I have a photo', t0))).toMatchObject({ code: 'INVALID_STATE' });
    const said = desk.answer('driver', d.did, stopId, '  I have a photo of the shop taking them in. ', t0 + DAY);
    expect(said.stop).toMatchObject({ mayAnswer: false, answer: { words: 'I have a photo of the shop taking them in.', at: '2027-01-02T10:00:00.000Z', answerBy: '2027-01-08T23:59:59.999Z' } });
    expect(refusal(() => desk.answer('driver', d.did, stopId, 'And more', t0 + DAY))).toMatchObject({ code: 'INVALID_STATE' });
    expect(desk.staffWaiting(t0 + DAY)).toEqual([expect.objectContaining({ who: d.who, what: 'answer', first: { name: 'Amina Otieno', key: 'opr_amina' } })]);

    expect(refusal(() => desk.keep(d.who, stopId, KEPT, 14, AMINA, t0 + 2 * DAY))).toMatchObject({ code: 'CONFLICT' });
    expect(refusal(() => desk.keep(d.who, stopId, 'No.', 14, BRIAN, t0 + 2 * DAY))).toMatchObject({ params: { field: 'reason' } });
    const kept = desk.keep(d.who, stopId, KEPT, 14, BRIAN, t0 + 2 * DAY);
    expect(kept).toMatchObject({ lookAgainBy: '2027-01-17T00:00:00.000Z', kept: [{ reason: KEPT, by: 'Brian Kamau', answered: { words: 'I have a photo of the shop taking them in.' } }] });
    expect(kept.answer).toBeUndefined();
    expect(desk.staffWaiting(t0 + 3 * DAY)).toEqual([]);
    // They read the decision and what it answered, and may answer that one too.
    expect(desk.mine('driver', d.did, t0 + 3 * DAY).stop).toMatchObject({ reason: WHY, keptReason: KEPT, keptAnswered: 'I have a photo of the shop taking them in.', mayAnswer: true });
    await settle();
    const told = inbox(d.did).find((n) => n.body.includes(KEPT));
    expect(told).toMatchObject({ kind: 'driver_pass', link: '/?go=home' });
    expect(JSON.stringify(inbox(d.did))).not.toContain('Brian');
    // Its day comes: it waits on us again, also with no answer.
    expect(desk.staffWaiting(Date.parse('2027-01-17T00:00:00.000Z'))).toEqual([expect.objectContaining({ what: 'look', at: '2027-01-17T00:00:00.000Z' })]);
  });

  it('an answer may carry pictures: their own, held by us, at most three; they stand with the answer, and go half a year after the stop is over', () => {
    const d = aDriver('Amos Kiprotich');
    const media = (desk as unknown as { media: MediaService }).media;
    const t0 = Date.now();
    const { stopId } = desk.stop(whoOf('driver', d.did), SAID, AMINA, t0);
    const [mine, second] = [photoBy(d.did), photoBy(d.did)];
    const other = photoBy('did:somebody-else');
    // Somebody else's, or one we do not hold: refused before anything is written, and their own stays free to send.
    for (const refs of [[mine, other], ['med_nobody']]) expect(refusal(() => desk.answer('driver', d.did, stopId, 'See the picture', t0, { refs, by: d.did }))).toMatchObject({ code: 'PHOTO_REQUIRED' });
    expect(desk.mine('driver', d.did, t0).stop).toMatchObject({ mayAnswer: true });
    expect(media.get(mine)?.link).toBeUndefined();

    expect(desk.answer('driver', d.did, stopId, 'See the pictures', t0, { refs: [mine, second, mine], by: d.did }).stop?.answer?.photoRefs).toEqual([mine, second]);
    expect(media.get(mine)).toMatchObject({ kind: 'stop_answer', retentionClass: 'dispute-evidence', link: { type: 'stop', id: stopId } });
    expect(desk.photosOf(whoOf('driver', d.did))).toEqual([mine, second]);
    expect(desk.photosOf(whoOf('driver', 'did:somebody-else'))).toEqual([]);
    expect(desk.photosOf('nonsense')).toEqual([]);

    // Kept, and answered again with one more: each picture stands with the words it came with.
    const kept = desk.keep(whoOf('driver', d.did), stopId, KEPT, 7, BRIAN, t0);
    expect(kept.kept[0].answered).toMatchObject({ words: 'See the pictures', photoRefs: [mine, second] });
    expect(desk.mine('driver', d.did, t0).stop).toMatchObject({ keptAnswered: 'See the pictures', keptPhotoRefs: [mine, second] });
    const third = photoBy(d.did);
    desk.answer('driver', d.did, stopId, 'And the place', t0, { refs: [third], by: d.did });
    expect(desk.myPhotos('driver', d.did, t0).sort()).toEqual([mine, second, third].sort());

    // While it runs nothing is deleted; once it is over their clock starts.
    media.sweep(new Date(t0 + 400 * DAY));
    expect(desk.photosOf(whoOf('driver', d.did))).toHaveLength(3);
    desk.lift(whoOf('driver', d.did), stopId, 'The parcels were found', AMINA, t0 + DAY);
    expect(desk.myPhotos('driver', d.did, t0 + DAY)).toEqual([]);
    media.sweep(new Date(t0 + 180 * DAY));
    expect(desk.photosOf(whoOf('driver', d.did))).toHaveLength(3);
    media.sweep(new Date(t0 + 182 * DAY));
    expect(desk.photosOf(whoOf('driver', d.did))).toEqual([]);
    const row = desk.list(AMINA).find((r) => r.stopId === stopId)!;
    expect(row.answer).toMatchObject({ words: 'And the place' });
    expect(row.answer).not.toHaveProperty('photoRefs');
    expect(row.kept[0].answered).not.toHaveProperty('photoRefs');
  });

  it('a closed account takes its pictures with it at once', () => {
    const d = aDriver('Amos Kiprotich');
    const media = (desk as unknown as { media: MediaService }).media;
    const { stopId } = desk.stop(whoOf('driver', d.did), SAID, AMINA);
    const ref = photoBy(d.did);
    desk.answer('driver', d.did, stopId, 'See the picture', Date.now(), { refs: [ref], by: d.did });
    desk.forget('driver', d.did);
    expect(media.get(ref)).toBeUndefined();
  });

  it('whoever stopped them may let them work again, with why; it is over for everybody then', () => {
    const d = aDriver('Juma');
    const row = desk.stop(d.who, SAID, AMINA);
    expect(refusal(() => desk.lift(d.who, row.stopId, ' ', AMINA))).toMatchObject({ params: { field: 'reason' } });
    const over = desk.lift(d.who, row.stopId, 'The parcels were found at the shop.', AMINA);
    expect(over.ended).toMatchObject({ why: 'lifted', reason: 'The parcels were found at the shop.', by: 'Amina Otieno' });
    expect(drivers.stopOf(d.did)).toBeUndefined();
    expect(desk.mine('driver', d.did)).toEqual({});
    expect(refusal(() => desk.lift(d.who, row.stopId, 'Again', AMINA))).toMatchObject({ code: 'INVALID_STATE' });
    expect(refusal(() => desk.keep(d.who, row.stopId, KEPT, 7, BRIAN))).toMatchObject({ code: 'INVALID_STATE' });
    expect(refusal(() => desk.answer('driver', d.did, row.stopId, 'Thank you'))).toMatchObject({ code: 'INVALID_STATE' });
    // Stopped once more: the earlier stop is named before it is done, and a page that is still open on the old one decides nothing.
    expect(desk.subject(d.who).before).toEqual([expect.objectContaining({ reason: WHY, by: 'Amina Otieno', endedAt: expect.any(String) })]);
    const again = desk.stop(d.who, SAID, BRIAN, Date.now() + 1000);
    expect(refusal(() => desk.lift(d.who, row.stopId, 'Found', AMINA))).toMatchObject({ code: 'INVALID_STATE' });
    expect(desk.list().map((r) => [r.stopId, Boolean(r.ended)])).toEqual([[again.stopId, false], [row.stopId, true]]);
  });

  it('a stop made or lifted without the desk is taken in as it is found, and a closed account takes what was written with it', () => {
    const d = aDriver('Kamau');
    const at = Date.parse('2026-12-30T09:00:00.000Z');
    drivers.stopDriver(d.did, 'Not them at the hub.', 'Brian Kamau', at);
    const [row] = desk.list(BRIAN);
    expect(row).toMatchObject({ who: d.who, reason: 'Not them at the hub.', by: 'Brian Kamau', lookAgainBy: '2027-01-06T00:00:00.000Z', yours: true });
    expect(row.cause).toBeUndefined();
    expect(refusal(() => desk.keep(d.who, row.stopId, KEPT, 7, BRIAN))).toMatchObject({ code: 'CONFLICT' });
    drivers.letDriveAgain(d.did, 'It was them.', 'Juma', Date.parse('2026-12-31T09:00:00.000Z'));
    expect(desk.staffWaiting(Date.parse('2027-02-01T00:00:00.000Z'))).toEqual([]);
    expect(desk.list()[0]).toMatchObject({ stopId: row.stopId, ended: { at: '2026-12-31T09:00:00.000Z', why: 'lifted', reason: 'It was them.', by: 'Juma' } });
    expect(desk.list()).toHaveLength(1);

    const gone = aDriver('Lemayan');
    desk.stop(gone.who, SAID, AMINA);
    desk.forget('driver', gone.did);
    drivers.forgetOwner(gone.did);
    expect(desk.list().filter((r) => r.who === gone.who)).toEqual([]);
  });

  it('what is over is forgotten after thirteen months, and not before', () => {
    const d = aDriver('Makena');
    const t0 = Date.parse('2027-01-01T10:00:00.000Z');
    const { stopId } = desk.stop(d.who, SAID, AMINA, t0);
    desk.lift(d.who, stopId, 'Found again.', AMINA, t0 + DAY);
    desk.sweep(Date.parse('2028-01-20T00:00:00.000Z'));
    expect(desk.list()).toHaveLength(1);
    desk.sweep(Date.parse('2028-02-20T00:00:00.000Z'));
    expect(desk.list()).toHaveLength(0);
  });

  it('finds somebody by a word of their name or their pass, and only where the reader works', () => {
    const office = aFleet();
    const d = aDriver('Naliaka Wafula', office);
    aDriver('Otieno');
    const found = (q: string, actor?: never) => desk.find(q, actor as never).map((f) => f.name);
    expect(found('wafu')).toEqual(['Naliaka Wafula']);
    expect(found('NAL')).toEqual(['Naliaka Wafula']);
    expect(found('wa')).toEqual([]);
    expect(found('aliaka')).toEqual([]);
    expect(found(drivers.get(d.did).badgeId!.toLowerCase())).toEqual(['Naliaka Wafula']);
    expect(found('desk haul').length).toBeGreaterThan(0);
    expect(desk.find('wafu', undefined)[0]).toMatchObject({ who: d.who, kind: 'driver', stopped: false, country: 'KE', line: expect.stringContaining('Desk Haulage') });
    const elsewhere = { role: 'operator', did: 'opr_x', revocationKey: 'operator:opr_x', staffCountries: ['BG'] } as never;
    expect(found('wafu', elsewhere)).toEqual([]);
    // Every country, as an account says it: the sandbox's own staff found nobody at all.
    expect(found('wafu', { role: 'operator', did: 'opr_y', revocationKey: 'operator:opr_y', staffCountries: ['*'] } as never)).toEqual(['Naliaka Wafula']);
    desk.stop(d.who, SAID, AMINA);
    expect(desk.find('wafu', undefined)[0].stopped).toBe(true);
  });

  it('a whole fleet: what its drivers carry is said before, each of its drivers stands still for new work, and the office answers', () => {
    const office = aFleet();
    const d = aDriver('Pendo', office);
    fleet.couple(d.did, d.vehicleId);
    const f = aLoad();
    dispatch.assign(f.freightId, d.did, { managerDid: office, name: 'Desk Haulage' });
    dispatch.pickupFreight(f.freightId, d.did, { confirmed: requiredLoadKeys(f), securementPhotoId: photoBy(d.did) });
    const who = whoOf('fleet', office);
    expect(desk.subject(who).fleet).toEqual({ drivers: 1, onShift: 1, loads: 1, bags: 0, parcels: 0 });
    const row = desk.stop(who, SAID, AMINA);
    expect(row).toMatchObject({ kind: 'fleet', done: {}, aboard: [] });
    expect(fleet.takesNew(d.did)).toBe(false);
    expect(fleet.activeForDriver(d.did)).toBeDefined();
    expect(desk.answer('fleet', office, row.stopId, 'Our papers are on their way').stop).toMatchObject({ mayAnswer: false });
    desk.lift(who, row.stopId, 'The papers are here.', BRIAN);
    expect(fleet.takesNew(d.did)).toBe(true);
  });

  it('names the open cases about them, and never somebody else’s', () => {
    const d = aDriver('Rashid');
    jest.spyOn(monitor, 'flags').mockReturnValue([] as never);
    jest.spyOn(cases, 'liveAbout').mockImplementation((names) => (names.includes(d.did) ? [{ caseId: 'case_9', kind: 'pod_refused', subject: d.did, openedAt: '2026-12-31T00:00:00.000Z' } as never] : []));
    expect(desk.subject(d.who).cases).toEqual([{ caseId: 'case_9', kind: 'pod_refused', subject: d.did, openedAt: '2026-12-31T00:00:00.000Z' }]);
    expect(desk.subject(aDriver('Saida').who).cases).toEqual([]);
  });
});
