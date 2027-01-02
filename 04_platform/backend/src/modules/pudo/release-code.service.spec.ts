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
import { AccountService } from './account.service';
import { OtpService } from './otp.service';
import { EmailCodeService } from './email-code.service';
import { AccountRecoveryService } from './account-recovery.service';
import { NotificationService } from './notification.service';
import { NotificationDispatcher } from './notification-dispatcher.service';
import { UnclaimedService } from './unclaimed.service';
import { ReturnService } from './return.service';
import { ConversationService } from './conversation.service';
import { MerchantRatingService } from './merchant-rating.service';
import { BusinessService } from './business.service';
import { OutboxPushSender } from './push-sender';
import { PUSH_SENDER } from './notification.types';
import { OTP_MAX_ATTEMPTS } from './pudo.config';
import { ReleaseCodeService } from './release-code.service';
import { StaffReadService } from './staff-reads.service';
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
import { CompanyDocumentService } from '../../foundation/entity/company-documents.service';
import { HandleService } from '../../foundation/handle/handle.service';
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
import { MailService } from '../../foundation/mail/mail.service';
import { OutboxMailSender } from '../../foundation/mail/outbox-mail.sender';
import { MAIL_SENDER } from '../../foundation/mail/mail.types';
import { evidencePhotos } from '../../../test/content-photo';

/**
 * 2027-01-02 — A NEW CODE TO COLLECT A PARCEL (release-code.types.ts), on the real parcels, people, notices and number change.
 *
 * Staff gave a new code with one press and read it out to whoever called, also where its receiver reads it in the app. These hold that a code goes to
 * whom it belongs: in the app and never on our screen, or on the phone to whoever answers on the number on the parcel. And that whoever it is for is
 * told when too many wrong codes closed it, and takes a new one without calling us.
 */
describe('a new code to collect a parcel', () => {
  let persons: PersonService;
  let parcels: ParcelService;
  let agents: AgentService;
  let gate: WalletGateService;
  let otp: OtpService;
  let recovery: AccountRecoveryService;
  let notifications: NotificationService;
  let dispatcher: NotificationDispatcher;
  let codes: ReleaseCodeService;
  let reads: StaffReadService;
  let photoBy: (ownerDid: string) => string;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        AgentService, WalletGateService, CorridorService, ParcelService, MonitorService, RatingService,
        GraduationService, VendorService, VendorCallbackService, ShelfService, RoutingService, MdpService, BagClosureService,
        BagPlanService, ForthcomingService, DockService, ToteService, ConsignmentService, VehicleService,
        DriverService, FleetService, DispatchService, RouteConstraintService, MarketPulseStore, MarketPulseService, FleetManagerService,
        PersonService, AccountService, OtpService, AuthService, EmailCodeService, AccountRecoveryService,
        NotificationService, OutboxPushSender, { provide: PUSH_SENDER, useExisting: OutboxPushSender },
        NotificationDispatcher, ReleaseCodeService, StaffReadService, UnclaimedService, ReturnService, ConversationService, MerchantRatingService,
        BusinessService, CompanyDocumentService, HandleService,
        MailService, OutboxMailSender, { provide: MAIL_SENDER, useExisting: OutboxMailSender },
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
    moduleRef.get(EntityService).seed();
    moduleRef.get(FxService).seed();
    persons = moduleRef.get(PersonService);
    parcels = moduleRef.get(ParcelService);
    agents = moduleRef.get(AgentService);
    gate = moduleRef.get(WalletGateService);
    otp = moduleRef.get(OtpService);
    recovery = moduleRef.get(AccountRecoveryService);
    notifications = moduleRef.get(NotificationService);
    dispatcher = moduleRef.get(NotificationDispatcher);
    codes = moduleRef.get(ReleaseCodeService);
    reads = moduleRef.get(StaffReadService);
    dispatcher.onModuleInit(); // compile() runs no lifecycle hooks
  });
  afterEach(() => dispatcher.onModuleDestroy());

  const flush = async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  };
  let seq = 0;
  const PIN = '48261';
  const MIN = 60_000;
  const AMINA = { name: 'Amina', key: 'staff:1' };
  const BRIAN = { name: 'Brian', key: 'staff:2' };
  const signedIn = { role: 'operator', actorName: 'Amina', revocationKey: 'op-acct:1' } as never;

  /** A shop that takes parcels in at its counter, with money to do it. */
  function aShop(zone: string) {
    seq += 1;
    const hours = { open: '08:00', close: '18:00' };
    const a = agents.register({
      shopName: `Shop ${seq}`, zone, location: { lat: -1.2 - seq / 1000, lng: 36.8 }, landmark: 'next to the market',
      openingHours: { mon: hours, tue: hours, wed: hours, thu: hours, fri: hours, sat: hours, sun: null }, shelf: { rows: 3, cols: 3 },
      fullName: `Owner ${seq}`, nationalId: `ID-PF-${seq}`, mobile: `+2547001${String(seq).padStart(5, '0')}`, deviceImei: `IMEI-PF-${seq}`,
      requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-100', criminalRecordClear: true },
    } as never);
    agents.submitKyc(a.did, { idCopyRef: 'id.jpg', tradingLicenceRef: 'licence.pdf', shopPhotoRefs: ['shop-1.jpg'] } as never);
    agents.decideKyc(a.did, true, undefined, undefined, '2099-12-31');
    gate.topUp(a.did, 500);
    return agents.get(a.did);
  }
  const aNumber = () => `+2547110${String((seq += 1)).padStart(5, '0')}`;
  function aPerson(name?: string) {
    const phone = aNumber();
    const person = persons.ensurePerson(phone);
    persons.setPin(person.personDid, PIN);
    persons.setEmail(person.personDid, `code${(seq += 1)}@example.com`);
    if (name) persons.setProfile(person.personDid, { displayName: name });
    return { personDid: person.personDid, phone };
  }
  const me = (personDid: string) => persons.requireByDid(personDid);
  /** A parcel between two numbers, ready on the shelf of its shop. */
  function ready(input: { from?: string; to?: string } = {}) {
    const origin = aShop('NorthTown');
    const dest = aShop('SouthTown');
    const parcelId = `QR-RC-${(seq += 1)}`;
    const to = input.to ?? aNumber();
    parcels.accept({ agentDid: origin.did, parcelId, size: 'M', destZone: 'SouthTown', destPudoDid: dest.did, senderMobile: input.from ?? aNumber(), receiverMobile: to, dropoffPhotoRef: photoBy(origin.did) } as never);
    const p = parcels.get(parcelId);
    p.status = 'Ready_For_Pickup';
    p.readyAt = new Date().toISOString();
    return { parcelId, origin, dest, to, p };
  }
  const closeIt = (r: { parcelId: string; dest: { did: string }; p: { otp?: string } }) => {
    const wrong = r.p.otp === '0000' ? '1111' : '0000';
    for (let i = 0; i < OTP_MAX_ATTEMPTS; i++) expect(() => parcels.pickup(r.parcelId, r.dest.did, wrong, photoBy(r.dest.did))).toThrow();
  };
  const lastNote = (r: { p: { scans: Array<{ note?: string; by: string }> } }) => r.p.scans[r.p.scans.length - 1];
  const titles = (did: string) => notifications.inboxFor(did).map((n) => n.title);

  /* ------------------------------------------------------------------------------------- whoever it is for, without us -- */

  it('closed by too many wrong codes: both people on it are told, neither is shown the dead code, and one of them takes a new one', async () => {
    const [to, from] = [aPerson(), aPerson()];
    const r = ready({ from: from.phone, to: to.phone });
    const old = parcels.consumerParcel(r.parcelId, me(to.personDid)).collectToken!.code;
    closeIt(r);
    await flush();
    for (const who of [to, from]) {
      expect(titles(who.personDid)).toContain('The code of your parcel is closed');
      const view = parcels.consumerParcel(r.parcelId, me(who.personDid));
      expect([view.codeClosed, view.collectToken]).toEqual([true, undefined]);
    }
    parcels.renewOwnCode(r.parcelId, me(to.personDid));
    await flush();
    const view = parcels.consumerParcel(r.parcelId, me(to.personDid));
    expect(view.codeClosed).toBeUndefined();
    expect(view.collectToken!.code).not.toBe(old);
    // Whoever took it has it in front of them; the other one is told that the code they hold is dead.
    expect(titles(to.personDid)).not.toContain('The pickup code has changed');
    expect(titles(from.personDid)).toContain('The pickup code has changed');
    expect(lastNote(r)).toMatchObject({ by: 'receiver', note: 'a new code was taken after too many wrong ones' });
    expect(parcels.pickup(r.parcelId, r.dest.did, view.collectToken!.code, photoBy(r.dest.did)).status).toBe('Delivered');
  });

  it('a new one is taken only once the code is closed, by somebody on the parcel, and not in the day after their number moved without the PIN', () => {
    const to = aPerson();
    const r = ready({ to: to.phone });
    const code = r.p.otp;
    parcels.renewOwnCode(r.parcelId, me(to.personDid));
    expect(r.p.otp).toBe(code); // it still works: nothing is turned round
    expect(() => parcels.renewOwnCode(r.parcelId, me(aPerson().personDid))).toThrow(/No such parcel/);
    closeIt(r);
    const fresh = aNumber();
    otp.verify(fresh, otp.request(fresh).code);
    recovery.moveByStaff(to.personDid, fresh);
    expect(() => parcels.renewOwnCode(r.parcelId, me(to.personDid))).toThrow(/moved to another number/);
    expect(r.p.otpLockedAt).toBeTruthy();
  });

  /* ------------------------------------------------------------------------------------------------------------- staff -- */

  it('somebody on it has the app: the new code goes there, and staff are told where and never what', async () => {
    const to = aPerson();
    const r = ready({ to: to.phone });
    const old = r.p.otp;
    expect(codes.desk(r.parcelId, AMINA)).toMatchObject({ readers: ['receiver'], atShop: r.dest.shopName, mayRead: false });
    const given = codes.give(r.parcelId, AMINA, false);
    expect(given).toEqual({ sentTo: ['receiver'] });
    expect(r.p.otp).not.toBe(old);
    await flush();
    expect(titles(to.personDid)).toContain('The pickup code has changed');
    expect(JSON.stringify(codes.desk(r.parcelId, AMINA))).not.toContain(r.p.otp);
  });

  it('nobody has the app: no code before the number on the parcel was called by the same one of us and the answer was right', () => {
    const r = ready();
    const old = r.p.otp;
    expect(codes.desk(r.parcelId, AMINA)).toMatchObject({ readers: [], call: ['receiver', 'sender'], held: { fromShop: r.origin.shopName, fromPlace: 'next to the market, NorthTown', handedInAt: expect.any(String) } });
    expect(() => codes.give(r.parcelId, AMINA, false)).toThrow(/Nobody on this parcel reads the new code/);
    expect(() => codes.give(r.parcelId, AMINA, true)).toThrow(/Call them first/);
    // What came of a call nobody made is not written down.
    expect(() => codes.called(r.parcelId, AMINA, { side: 'receiver', said: 'theirs', right: true })).toThrow(/Call them first/);

    expect(codes.reach(r.parcelId, 'receiver', AMINA, signedIn)).toEqual({ held: true, phone: r.to });
    expect(reads.list({}).items[0].record).toBe(`the receiver's number of ${r.parcelId}`);
    expect(() => codes.called(r.parcelId, AMINA, { side: 'receiver', said: 'theirs' })).toThrow(/Say whether/);
    expect(codes.called(r.parcelId, AMINA, { side: 'receiver', said: 'theirs', right: false }).mayRead).toBe(false);
    expect(() => codes.give(r.parcelId, AMINA, true)).toThrow(/Call them first/);

    // Nobody answers, so the sender is called: an answer counts for the one who gave it.
    codes.reach(r.parcelId, 'sender', AMINA, signedIn);
    expect(codes.desk(r.parcelId, AMINA).called).toBeUndefined();
    expect(() => codes.called(r.parcelId, AMINA, { side: 'receiver', said: 'theirs', right: true })).toThrow(/Call them first/);
    expect(codes.called(r.parcelId, AMINA, { side: 'sender', said: 'theirs', right: true })).toMatchObject({ mayRead: true, called: { side: 'sender', right: true, by: 'Amina' } });
    // Their call is theirs: another of us has heard nothing.
    expect(codes.desk(r.parcelId, BRIAN).mayRead).toBe(false);
    expect(() => codes.give(r.parcelId, BRIAN, true)).toThrow(/Call them first/);
    expect(r.p.otp).toBe(old);

    const given = codes.give(r.parcelId, AMINA, true);
    expect(given.code).toMatch(/^\d{4}$/);
    expect(given.code).not.toBe(old);
    expect(lastNote(r)).toMatchObject({ by: 'Amina', note: 'new code read out on the phone to the sender, called on the number on the parcel' });
    // Once: a second code asks for a second call.
    expect(() => codes.give(r.parcelId, AMINA, true)).toThrow(/Call them first/);
  });

  it('half an hour after the number was opened the call no longer counts', () => {
    const r = ready();
    const t0 = Date.now();
    codes.reach(r.parcelId, 'receiver', AMINA, signedIn, t0);
    codes.called(r.parcelId, AMINA, { side: 'receiver', said: 'theirs', right: true }, t0 + 5 * MIN);
    expect(codes.desk(r.parcelId, AMINA, t0 + 29 * MIN).mayRead).toBe(true);
    expect(codes.desk(r.parcelId, AMINA, t0 + 31 * MIN).mayRead).toBe(false);
    expect(() => codes.give(r.parcelId, AMINA, true, t0 + 31 * MIN)).toThrow(/Call them first/);
  });

  it('a number they have moved off is not called, and in the day after a move without the PIN no code is read out to anybody', () => {
    const to = aPerson();
    const r = ready({ to: to.phone, from: aPerson('Njeri').phone });
    expect(codes.desk(r.parcelId, AMINA)).toMatchObject({ readers: ['receiver', 'sender'], call: ['receiver', 'sender'], held: { senderName: 'Njeri' } });
    const fresh = aNumber();
    otp.verify(fresh, otp.request(fresh).code);
    const t0 = Date.now();
    recovery.moveByStaff(to.personDid, fresh, t0);
    expect(codes.desk(r.parcelId, AMINA, t0)).toMatchObject({ call: [], heldUntil: expect.any(String) });
    expect(() => codes.give(r.parcelId, AMINA, true, t0)).toThrow(/moved to another number/);
    expect(codes.reach(r.parcelId, 'receiver', AMINA, signedIn, t0)).toEqual({ held: false });
    // A day later codes are given again: the sender on their number, and never the number the receiver has left.
    expect(codes.desk(r.parcelId, AMINA, t0 + 25 * 60 * MIN).call).toEqual(['sender']);
  });

  it('a store passes its own code on: it is never read out here, and a parcel that does not lie ready has none to give', () => {
    const r = ready();
    Object.assign(r.p, { vendorId: 'VND-1', collectionCode: 'COL-AAAA1111' });
    expect(codes.desk(r.parcelId, AMINA)).toMatchObject({ readers: ['store'], call: [] });
    expect(() => codes.give(r.parcelId, AMINA, true)).toThrow(/The store that sold it passes this code on/);
    expect(codes.give(r.parcelId, AMINA, false)).toEqual({ sentTo: ['store'] });
    expect(r.p).not.toMatchObject({ collectionCode: 'COL-AAAA1111' });
    const later = ready();
    later.p.status = 'On_Bus';
    expect(codes.desk(later.parcelId, AMINA)).toMatchObject({ notNow: 'notReady', readers: [], call: [] });
    for (const onThePhone of [true, false]) expect(() => codes.give(later.parcelId, AMINA, onThePhone)).toThrow(/expected/);
  });
});
