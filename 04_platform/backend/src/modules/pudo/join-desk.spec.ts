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

import { OperatorAccountService } from '../../foundation/entity/operator-account.service';
import { OtpService } from './otp.service';
import { AccountService } from './account.service';
import { DepartureService } from './departure.service';
import { FleetMoveService } from './fleet-move.service';
import { JoinDeskService } from './join-desk.service';
import type { JoinLetInDto } from './join-desk.types';
import { throughTheSteps } from './staff-of';
import { whoOf } from './stop-desk.types';
import type { WeeklyHours } from './pudo.types';

/**
 * 2027-01-01 — LETTING SOMEBODY IN: what is on the photos is held against what they told us, one of us lets them in when everything is the
 * same, and a second person when something is not. On the real shop, hub, driver and fleet services; the rest over the wire
 * (test/join-desk.e2e-spec.ts).
 */
describe('letting somebody in', () => {
  let desk: JoinDeskService;
  let agents: AgentService;
  let drivers: DriverService;
  let mdps: MdpService;
  let onStaff: Array<{ operatorId: string; name: string; roles: string[]; countries: string[] }>;

  const AMINA = { name: 'Amina Otieno', key: 'operator:opr_amina' };
  const BRIAN = { name: 'Brian Kamau', key: 'operator:opr_brian' };
  const LATER = '2031-05-14';
  const WHY = 'Their card carries the name from before they married; the marriage paper was shown in a video call.';

  beforeEach(async () => {
    onStaff = [
      { operatorId: 'opr_amina', name: 'Amina Otieno', roles: ['vetting'], countries: ['*'] },
      { operatorId: 'opr_brian', name: 'Brian Kamau', roles: ['vetting'], countries: ['KE'] },
      { operatorId: 'opr_zara', name: 'Zara Mwangi', roles: ['vetting'], countries: ['TZ'] },
      { operatorId: 'opr_omar', name: 'Omar Ali', roles: ['finance'], countries: ['*'] },
    ];
    const moduleRef = await Test.createTestingModule({
      providers: [
        AgentService, WalletGateService, CorridorService, ParcelService, MonitorService, RatingService,
        GraduationService, VendorService, VendorCallbackService, ShelfService, RoutingService, MdpService, BagClosureService,
        BagPlanService, ForthcomingService, DockService, ToteService, ConsignmentService, VehicleService,
        DriverService, FleetService, DispatchService, RouteConstraintService, MarketPulseStore, MarketPulseService, FleetManagerService,
        DepartureService, PersonService, AccountService, OtpService, AuthService, FleetMoveService, JoinDeskService,
        { provide: OperatorAccountService, useValue: { onStaff: () => onStaff } },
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
    moduleRef.get(EntityService).seed();
    moduleRef.get(FxService).seed();
    desk = moduleRef.get(JoinDeskService);
    agents = moduleRef.get(AgentService);
    drivers = moduleRef.get(DriverService);
    mdps = moduleRef.get(MdpService);
  });

  let seq = 0;
  const refusal = (f: () => unknown): GlosError => {
    try {
      f();
    } catch (e) {
      if (e instanceof GlosError) return e;
      throw e;
    }
    throw new Error('expected a refusal');
  };
  const hours = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, { open: '07:00', close: '20:00' }])) as unknown as WeeklyHours;

  /** A shop that sent its papers; placed from its address only, when asked. */
  function aShop(placed: 'pin' | 'address' = 'pin') {
    seq += 1;
    const a = agents.register({
      shopName: `Joining Shop ${seq}`, zone: 'Nairobi', ...(placed === 'pin' ? { location: { lat: -1.2, lng: 36.8 } } : {}), physicalAddress: 'Moi Avenue, Nairobi', landmark: 'by the road', openingHours: hours,
      shelf: { rows: 3, cols: 3 }, fullName: 'Sarah Wanjiku', nationalId: `27-45 ${seq}81 93a`, mobile: `+2547420${String(seq).padStart(5, '0')}`,
      deviceImei: `IMEI-J${seq}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: `TL-${seq}`, criminalRecordClear: true },
    });
    agents.submitKyc(a.did, { idCopyRef: `id-${seq}`, tradingLicenceRef: `tl-${seq}`, shopPhotoRefs: [`front-${seq}`] });
    return { did: a.did, who: whoOf('shop', a.did) };
  }
  function aDriver(until = '2029-02-01') {
    seq += 1;
    const d = drivers.register({ displayName: `Juma ${seq}`, fullName: 'Juma Otieno', nationalId: `ID-J-${seq}-4471`, mobile: `+2547561${String(seq).padStart(5, '0')}`, licenceClasses: ['van'], licenceNumber: `L-J-${seq}`, licenceExpiresAt: until, criminalRecordClear: true });
    drivers.submitKyc(d.did, { idCopyRef: 'i', licenceCopyRef: 'l' });
    return { did: d.did, who: whoOf('driver', d.did) };
  }
  function aHub() {
    seq += 1;
    const h = mdps.register({ name: `Joining Hub ${seq}`, zones: ['Nairobi'], location: { lat: -1.2, lng: 36.8 } }, 'joining');
    mdps.submitPapers(h.mdpId, { idCopyRef: 'hi', licenceRef: 'hl', photoRefs: ['hp'] });
    return { id: h.mdpId, who: whoOf('hub', h.mdpId) };
  }
  const SAME: JoinLetInDto = { sameName: true, numberEnd: '193a', idValid: 'yes', licenceSame: true, licenceUntil: LATER, placeSame: true };
  const DRIVES: JoinLetInDto = { sameName: true, numberEnd: '4471', idValid: 'noDate', licenceSame: true, licenceUntil: LATER };

  it('shows what they told us to hold the photos against, and never the number of their card', () => {
    const shop = aShop();
    const sheet = desk.sheet(shop.who, AMINA);
    expect(sheet).toMatchObject({ kind: 'shop', person: 'Sarah Wanjiku', numberHeld: true, recordToCheck: false, place: { by: 'pin', address: 'Moi Avenue, Nairobi' } });
    expect(sheet.idPhoto).toBeTruthy();
    expect(sheet.licencePhoto).toBeTruthy();
    expect(sheet.placePhotos).toHaveLength(1);
    // Ids and times are drawn by chance and may hold those signs: left out of what is looked through.
    expect(JSON.stringify(sheet).replace(/[0-9a-f]{12,}|\d{4}-\d\d-\d\dT[\d:.]+Z/gi, '#')).not.toMatch(/193|27-45/);
    // Who else of us can be the second: one who checks papers, in that country, and not the one who reads.
    expect(sheet.seconds).toEqual(['Brian Kamau']);
    expect(desk.sheet(aDriver().who, BRIAN)).toMatchObject({ person: 'Juma Otieno', licence: { until: '2029-02-01', classes: ['van'] }, seconds: ['Amina Otieno'] });
    expect(desk.sheet(aHub().who, AMINA)).toMatchObject({ numberHeld: false, placePhotos: ['hp'] });
  });

  it('says whether the last signs are those of the number on record, however they are typed', () => {
    const { who } = aShop();
    expect(desk.sameNumber(who, '193A', AMINA)).toBe(true);
    expect(desk.sameNumber(who, '1 93-a', AMINA)).toBe(true);
    expect(desk.sameNumber(who, '194a', AMINA)).toBe(false);
    expect(desk.sameNumber(who, '3a', AMINA)).toBe(false);
  });

  it('lets a shop, a hub and a driver in with one of us when everything is the same', () => {
    const [shop, hub, driver] = [aShop(), aHub(), aDriver()];
    expect(desk.letIn(shop.who, SAME, AMINA)).toEqual({ state: 'in' });
    expect(agents.get(shop.did)).toMatchObject({ licence: { expiresAt: LATER, recordedBy: 'Amina Otieno' } });
    expect(agents.get(shop.did).status).not.toBe('KYC_PENDING');
    expect(desk.letIn(hub.who, { sameName: true, idValid: 'yes', licenceSame: true, placeSame: true }, AMINA)).toEqual({ state: 'in' });
    expect(mdps.find(hub.id)!.vetting).toMatchObject({ state: 'approved', approvedBy: 'Amina Otieno' });
    expect(desk.letIn(driver.who, DRIVES, AMINA)).toEqual({ state: 'in' });
    // The day read from the photo stands in place of the one they typed.
    expect(drivers.get(driver.did)).toMatchObject({ status: 'ACTIVE', licence: { expiresAt: LATER, recordedBy: 'Amina Otieno', recordedByRole: 'staff' } });
    expect(desk.list(AMINA)).toEqual([]);
    expect(refusal(() => desk.sheet(shop.who, AMINA)).code).toBe('INVALID_STATE');
  });

  it('asks every question, and writes nothing while one is open', () => {
    const { did, who } = aShop();
    for (const key of ['sameName', 'numberEnd', 'idValid', 'licenceSame', 'licenceUntil', 'placeSame'] as const) expect(refusal(() => desk.letIn(who, { ...SAME, [key]: undefined }, AMINA)).code).toBe('FIELD_REQUIRED');
    expect(refusal(() => desk.letIn(who, { ...SAME, numberEnd: '93a' }, AMINA)).code).toBe('FIELD_REQUIRED');
    expect(refusal(() => desk.letIn(who, { ...SAME, licenceUntil: '2020-01-01' }, AMINA)).code).toBe('VALIDATION_FAILED');
    expect(agents.get(did).status).toBe('KYC_PENDING');
  });

  it('lets nobody in on a paper that was never sent: there was nothing to hold against what they told us', () => {
    const { did, who } = aShop();
    const shop = agents.get(did);
    jest.spyOn(agents, 'find').mockReturnValue({ ...shop, kyc: { ...shop.kyc!, idCopyRef: undefined as unknown as string } });
    expect(refusal(() => desk.letIn(who, SAME, AMINA)).message).toContain('There is no photo of the ID card or of the licence');
    jest.restoreAllMocks();
    expect(agents.get(did).status).toBe('KYC_PENDING');
  });

  it('asks a second person when something is not the same, and says why it can be', () => {
    const { did, who } = aShop();
    const other: JoinLetInDto = { ...SAME, sameName: false, numberEnd: '0000' };
    expect(refusal(() => desk.letIn(who, other, AMINA))).toMatchObject({ code: 'REASON_REQUIRED', params: { field: 'why' } });
    const asked = desk.letIn(who, { ...other, why: WHY }, AMINA);
    expect(asked).toMatchObject({ state: 'waits', row: { differs: ['name', 'number'], why: WHY, by: 'Amina Otieno', yours: true } });
    expect(agents.get(did).status).toBe('KYC_PENDING');
    expect(desk.staffWaiting()).toEqual([expect.objectContaining({ who, first: AMINA })]);
    expect(desk.sheet(who, BRIAN).waits).toMatchObject({ differs: ['name', 'number'], yours: false });
    const at = asked.row!.at;
    // Not twice, not by the one who asked, and only on what was read.
    expect(refusal(() => desk.letIn(who, SAME, BRIAN)).code).toBe('INVALID_STATE');
    expect(refusal(() => desk.second(who, at, AMINA)).code).toBe('FORBIDDEN');
    expect(refusal(() => desk.second(who, '2026-01-01T00:00:00.000Z', BRIAN)).code).toBe('CONFLICT');
    expect(desk.second(who, at, BRIAN)).toMatchObject({ state: 'in', row: { second: 'Brian Kamau' } });
    expect(agents.get(did)).toMatchObject({ licence: { expiresAt: LATER } });
    expect(desk.list(AMINA)).toEqual([expect.objectContaining({ who, state: 'in', by: 'Amina Otieno', second: 'Brian Kamau', why: WHY })]);
    expect(desk.answers()).toEqual([expect.objectContaining({ who, became: 'in', staffId: 'opr_amina' })]);
    expect(desk.staffWaiting()).toEqual([]);
  });

  it('sends the papers back with why, and forgets who asked for a second person when others are sent', () => {
    const { did, who } = aShop();
    expect(refusal(() => desk.sendBack(who, 'no', AMINA)).code).toBe('REASON_REQUIRED');
    desk.letIn(who, { ...SAME, placeSame: false, why: WHY }, AMINA);
    expect(desk.sendBack(who, 'The photo of your shop is of another street. Send one of the front.', BRIAN)).toEqual({ state: 'back' });
    expect(agents.get(did)).toMatchObject({ status: 'DRAFT', kycRejection: { reason: 'The photo of your shop is of another street. Send one of the front.', by: 'Brian Kamau' } });
    expect(desk.answers()).toEqual([expect.objectContaining({ became: 'back', staffId: 'opr_amina' })]);
    expect(desk.list(AMINA)).toEqual([]);
    agents.submitKyc(did, { idCopyRef: 'new-id', tradingLicenceRef: 'new-tl', shopPhotoRefs: ['new-front'] });
    expect(desk.sheet(who, AMINA)).toMatchObject({ back: { reason: expect.stringContaining('another street') } });
    expect(desk.sheet(who, AMINA).waits).toBeUndefined();
  });

  it('lets nobody in who has not set their place on the map, and asks no second person for it either', () => {
    const { did, who } = aShop('address');
    expect(desk.sheet(who, AMINA).place).toMatchObject({ by: 'address' });
    expect(refusal(() => desk.letIn(who, { ...SAME, sameName: false, why: WHY }, AMINA)).code).toBe('APPROVAL_BLOCKED');
    expect(desk.staffWaiting()).toEqual([]);
    expect(agents.get(did).status).toBe('KYC_PENDING');
  });

  it('keeps who was let in by two for thirteen months, and nothing after their account is closed', () => {
    const { did, who } = aShop();
    desk.second(who, desk.letIn(who, { ...SAME, idValid: 'over', why: WHY }, AMINA).row!.at, BRIAN);
    const in12 = new Date(); in12.setUTCMonth(in12.getUTCMonth() + 12);
    expect(desk.list(AMINA, in12.getTime())).toHaveLength(1);
    const other = aShop();
    desk.second(other.who, desk.letIn(other.who, { ...SAME, idValid: 'over', why: WHY }, AMINA).row!.at, BRIAN);
    desk.forget('shop', did);
    expect(desk.list(AMINA).map((r) => r.who)).toEqual([other.who]);
    const in14 = new Date(); in14.setUTCMonth(in14.getUTCMonth() + 14);
    expect(desk.list(AMINA, in14.getTime())).toEqual([]);
  });

  it('knows nobody of a fleet, and nobody who does not wait', () => {
    for (const who of ['fleet~did:x', 'shop~nobody', 'hub~nobody', 'driver~nobody', 'nonsense']) expect(refusal(() => desk.sheet(who, AMINA)).code).toBe('INVALID_STATE');
  });

  it('closes the doors with one press outside a sandbox, for a yes only', () => {
    const was = process.env.GLOS_ENV;
    try {
      process.env.GLOS_ENV = 'production';
      expect(refusal(() => throughTheSteps(true)).code).toBe('INVALID_STATE');
      expect(() => throughTheSteps(false)).not.toThrow();
    } finally {
      if (was === undefined) delete process.env.GLOS_ENV;
      else process.env.GLOS_ENV = was;
    }
    expect(() => throughTheSteps(true)).not.toThrow();
  });
});
