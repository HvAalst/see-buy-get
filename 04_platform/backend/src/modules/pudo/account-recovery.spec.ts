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
import { PersonService, NUMBER_UNDO_MS, OLD_NUMBER_KEPT_MS } from './person.service';
import { hashPhone } from '../../foundation/identity/phone';
import { AccountService } from './account.service';
import { OtpService } from './otp.service';
import { EmailCodeService } from './email-code.service';
import { AccountRecoveryService, MAX_RECOVERY_MISSES } from './account-recovery.service';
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
import { MailService } from '../../foundation/mail/mail.service';
import { OutboxMailSender } from '../../foundation/mail/outbox-mail.sender';
import { MAIL_SENDER } from '../../foundation/mail/mail.types';
import { ReaderLanguageService } from './reader-language.service';
import { WordReviewService } from './word-review.service';
import { NOTICE_TRANSLATIONS } from './notice-words/catalog';

/**
 * GETTING BACK INTO AN ACCOUNT, AND KEEPING SOMEBODY ELSE OUT OF IT — on the real services, the real inbox and
 * the real mail outbox.
 *
 * The user's decisions (2026-10-01): somebody who still knows their PIN moves their own account to a new number;
 * every account has a confirmed email that is told what happens, can undo a number change and can recover the
 * account when the number is gone; a move can be undone for 24 hours, and the old number is then free for a new
 * person.
 */
describe('account recovery', () => {
  let persons: PersonService;
  let drivers: DriverService;
  let managers: FleetManagerService;
  let otp: OtpService;
  let recovery: AccountRecoveryService;
  let auth: AuthService;
  let notifications: NotificationService;
  let readers: ReaderLanguageService;
  let reviews: WordReviewService;
  let outbox: OutboxMailSender;
  let presence: PresenceService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        AgentService, WalletGateService, CorridorService, ParcelService, MonitorService, RatingService,
        GraduationService, VendorService, VendorCallbackService, ShelfService, RoutingService, MdpService, BagClosureService,
        BagPlanService, ForthcomingService, DockService, ToteService, ConsignmentService, VehicleService,
        DriverService, FleetService, DispatchService, RouteConstraintService, MarketPulseStore, MarketPulseService, FleetManagerService,
        PersonService, AccountService, OtpService, AuthService, EmailCodeService, AccountRecoveryService,
        NotificationService, OutboxPushSender, { provide: PUSH_SENDER, useExisting: OutboxPushSender },
        MailService, OutboxMailSender, { provide: MAIL_SENDER, useExisting: OutboxMailSender },
        ReaderLanguageService, WordReviewService,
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
    persons = moduleRef.get(PersonService);
    drivers = moduleRef.get(DriverService);
    managers = moduleRef.get(FleetManagerService);
    otp = moduleRef.get(OtpService);
    recovery = moduleRef.get(AccountRecoveryService);
    auth = moduleRef.get(AuthService);
    notifications = moduleRef.get(NotificationService);
    outbox = moduleRef.get(OutboxMailSender);
    readers = moduleRef.get(ReaderLanguageService);
    readers.onModuleInit(); // the mail is told who reads an address (no lifecycle hooks run here)
    reviews = moduleRef.get(WordReviewService);
    presence = moduleRef.get(PresenceService);
    recovery.onModuleInit(); // compile() runs no lifecycle hooks: the PIN-lock email is subscribed here
  });

  afterEach(() => recovery.onModuleDestroy());

  const settle = async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  };

  let seq = 0;
  const PIN = '48261';
  /** A fleet, so a driver's office can be told. */
  function aFleet() {
    seq += 1;
    const m = managers.register({ companyName: `Recovery Haulage ${seq}`, contactPhone: `+25480055${seq}0`, ownerFullName: 'O O', ownerNationalId: `MGR-RC-${seq}`, location: { lat: -1.2, lng: 36.8 }, requirements: { businessRegistrationNo: `BRN-RC-${seq}`, transportOperatorLicence: `TOL-RC-${seq}`, taxId: `TAX-RC-${seq}` } });
    managers.submitKyc(m.did, { businessRegCertRef: 'r', operatorLicenceRef: 'l', ownerIdRef: 'i', proofOfAddressRef: 'a' });
    managers.decideKyc(m.did, true);
    managers.recordBond(m.did);
    return m.did;
  }
  /** A driver with a PIN and a confirmed email — as somebody who registered after launch stands. */
  function aDriver(managerDid?: string) {
    seq += 1;
    const phone = `+2547220${String(seq).padStart(5, '0')}`;
    const nationalId = `ID-RC-${seq}`;
    const email = `driver${seq}@example.com`;
    const d = drivers.register({ displayName: `Rider ${seq}`, fullName: `R ${seq}`, nationalId, mobile: phone, licenceClasses: ['bike'], ...(managerDid ? { managerDid } : {}) });
    const person = persons.attachRole(phone, 'driver', d.did, managerDid);
    persons.setPin(person.personDid, PIN);
    persons.setEmail(person.personDid, email);
    return { did: d.did, personDid: person.personDid, phone, nationalId, email };
  }
  /** A fresh number, confirmed by a code as the app would. */
  function aVerifiedNumber() {
    seq += 1;
    const phone = `+2547330${String(seq).padStart(5, '0')}`;
    otp.verify(phone, otp.request(phone).code);
    return phone;
  }
  const mailTo = (address: string, template = 'account-safety') => outbox.recent(address).filter((m) => m.template === template);

  /* ------------------------------------------------------------------ the old number, for a week -- */

  /**
   * The user, 2026-10-08: "the user blocks their own old phone number in the account. We remind them to do that for 7
   * days, after that we free the account and a dual phone number doesn't work anymore."
   */
  describe('the old number, for the week it is still the account’s', () => {
    const DAY = 24 * 3_600_000;
    const iso = (ms: number) => new Date(ms).toISOString();
    const codeOf = (fn: () => unknown) => {
      try {
        fn();
        return 'DID NOT REFUSE';
      } catch (e) {
        return (e as { code?: string }).code;
      }
    };
    const aboutTheOldNumber = (did: string) => notifications.inboxFor(did).map((n) => n.title).filter((x) => /old number/i.test(x));

    it('its holder blocks it themselves — the PIN again, and not while the move can still be undone — and it is free at once', async () => {
      const d = aDriver();
      const t0 = Date.now();
      recovery.changeNumber(d.personDid, PIN, aVerifiedNumber(), t0);
      // Their own Settings say it from the first minute: still theirs until when, and not to be blocked yet.
      expect(persons.view(persons.requireByDid(d.personDid), t0 + 1000).oldNumber).toEqual({ since: iso(t0), until: iso(t0 + OLD_NUMBER_KEPT_MS), canBlock: false });
      expect(codeOf(() => recovery.blockOldNumber(d.personDid, '00000', t0 + 1000))).toBe('PIN_WRONG');
      expect(() => recovery.blockOldNumber(d.personDid, PIN, t0 + 1000)).toThrow(/can still be undone/);
      // Refused, and nothing given up: the old number is still where the account can go back to.
      expect(persons.keptFor(hashPhone(d.phone), t0 + 2000)!.personDid).toBe(d.personDid);

      // The day over — whether or not the sweep has been round.
      const later = t0 + NUMBER_UNDO_MS + 1000;
      expect(persons.view(persons.requireByDid(d.personDid), later).oldNumber).toEqual({ since: iso(t0), until: iso(t0 + OLD_NUMBER_KEPT_MS), canBlock: true });
      expect(codeOf(() => recovery.blockOldNumber(d.personDid, '00000', later))).toBe('PIN_WRONG');
      expect(persons.keptFor(hashPhone(d.phone), later)!.personDid).toBe(d.personDid);
      const after = recovery.blockOldNumber(d.personDid, PIN, later);
      expect(persons.view(after, later).oldNumber).toBeUndefined();
      expect(persons.keptFor(hashPhone(d.phone), later)).toBeUndefined();

      // Free at once, for a person and for a registration — and there is nothing left to block, or to let go later.
      expect(drivers.register({ displayName: 'New', fullName: 'New Holder', nationalId: 'ID-RC-BLOCKED', mobile: d.phone, licenceClasses: ['bike'] as never }).did).not.toBe(d.did);
      expect(persons.ensurePerson(d.phone).personDid).not.toBe(d.personDid);
      expect(() => recovery.blockOldNumber(d.personDid, PIN, later)).toThrow(/no old number any more/);
      expect(recovery.settle(t0 + OLD_NUMBER_KEPT_MS + 1)).toBe(0);

      // Told in the app and by email — so that somebody who did NOT block it hears that it was done.
      await settle();
      const told = notifications.inboxFor(d.personDid)[0];
      expect(told).toMatchObject({ kind: 'security', title: 'Your old number is no longer part of your account' });
      expect(told.body).toContain('You blocked the phone number your account used to have.');
      expect(told.body).toContain('If you did not block it yourself');
      expect(mailTo(d.email).some((m) => /old number is no longer part of your account/i.test(m.subject))).toBe(true);
    });

    it('reminds its holder once a day for as long as it is theirs — in the app every day, by email the day before it ends', async () => {
      const d = aDriver();
      // Moved on a Monday at ten in the morning (UTC). It can be undone until Tuesday at ten; it is theirs until the Monday after.
      const midnight = Date.parse('2026-11-02T00:00:00.000Z');
      const at = (day: number, hour: number) => midnight + day * DAY + hour * 3_600_000;
      recovery.changeNumber(d.personDid, PIN, aVerifiedNumber(), at(0, 10));
      const run = (now: number) => {
        recovery.settle(now);
        return recovery.remindOldNumbers(now);
      };
      // While it can still be undone they were told everything a moment ago: nothing more is said.
      expect(run(at(0, 12))).toBe(0);
      expect(run(at(1, 7))).toBe(0);
      // From the day that is over: once a day, in the morning and never in the night.
      expect(run(at(1, 12))).toBe(1);
      expect(run(at(1, 18))).toBe(0);
      expect(run(at(2, 3))).toBe(0);
      expect(run(at(2, 6))).toBe(1);
      for (const day of [3, 4, 5, 6, 7]) expect(run(at(day, 6))).toBe(1);
      expect(run(at(7, 9))).toBe(0);
      await settle();
      expect(aboutTheOldNumber(d.personDid).sort()).toEqual(
        ['Your old number: 6 days left', 'Your old number: 5 days left', 'Your old number: 4 days left', 'Your old number: 3 days left', 'Your old number: 2 days left', 'Your old number stops being yours tomorrow', 'Your old number stops being yours today'].sort(),
      );
      // The app the driver works in hears it as well as their own bell.
      expect(aboutTheOldNumber(d.did)).toHaveLength(7);
      const reminder = notifications.inboxFor(d.personDid).find((n) => n.title === 'Your old number: 6 days left')!;
      expect(reminder.body).toContain('For 6 more days, a parcel sent to the phone number your account used to have still reaches you.');
      expect(reminder.body).toContain('open Settings and block the old number');
      // One email, the day before — not seven.
      const mailed = mailTo(d.email).map((m) => m.subject).filter((s) => /old number/i.test(s));
      expect(mailed).toHaveLength(1);
      expect(mailed[0]).toMatch(/stops being yours tomorrow/i);

      // The week is over: it is let go, said once, and nobody is reminded of what they no longer have.
      expect(recovery.settle(at(7, 11))).toBe(1);
      expect(recovery.remindOldNumbers(at(8, 6))).toBe(0);
      await settle();
      expect(aboutTheOldNumber(d.personDid).filter((x) => x === 'Your old number is no longer part of your account')).toHaveLength(1);
    });

    it('goes by the clock, with nobody calling anything: the hourly sweep closes the day, reminds each morning, and lets the number go', () => {
      const d = aDriver();
      recovery.onModuleDestroy();
      jest.useFakeTimers({ now: Date.parse('2026-11-02T10:00:00.000Z') });
      try {
        recovery.onModuleInit();
        recovery.changeNumber(d.personDid, PIN, aVerifiedNumber());
        jest.advanceTimersByTime(23 * 3_600_000);
        expect(persons.requireByDid(d.personDid).phoneChange).toBeDefined();
        // Tuesday, eleven: the day is over, and it is morning.
        jest.advanceTimersByTime(2 * 3_600_000);
        expect(persons.requireByDid(d.personDid).phoneChange).toBeUndefined();
        expect(persons.oldNumberOf(d.personDid)!.remindedOn).toBe('2026-11-03');
        jest.advanceTimersByTime(DAY);
        expect(persons.oldNumberOf(d.personDid)!.remindedOn).toBe('2026-11-04');
        // The Monday after: let go.
        jest.advanceTimersByTime(5 * DAY);
        expect(persons.requireByDid(d.personDid).oldNumber).toBeUndefined();
        expect(persons.keptFor(hashPhone(d.phone))).toBeUndefined();
        // And stopped with the server: nothing more is swept.
        recovery.onModuleDestroy();
        expect(jest.getTimerCount()).toBe(0);
      } finally {
        jest.useRealTimers();
      }
    });

    it('stops reminding the moment it is blocked', () => {
      const d = aDriver();
      const t0 = Date.parse('2026-11-02T10:00:00.000Z');
      recovery.changeNumber(d.personDid, PIN, aVerifiedNumber(), t0);
      recovery.settle(t0 + 2 * DAY);
      expect(recovery.remindOldNumbers(t0 + 2 * DAY)).toBe(1);
      recovery.blockOldNumber(d.personDid, PIN, t0 + 2 * DAY + 3_600_000);
      expect(recovery.remindOldNumbers(t0 + 3 * DAY)).toBe(0);
    });

    it('an account has one old number: moving again lets the earlier one go, there and then', () => {
      const d = aDriver();
      const second = aVerifiedNumber();
      const third = aVerifiedNumber();
      const t0 = Date.now();
      recovery.changeNumber(d.personDid, PIN, second, t0);
      // Three days on — the first number still kept — they move again.
      const t1 = t0 + 3 * DAY;
      expect(persons.keptFor(hashPhone(d.phone), t1)!.personDid).toBe(d.personDid);
      recovery.changeNumber(d.personDid, PIN, third, t1);
      expect(persons.keptFor(hashPhone(d.phone), t1 + 1000)).toBeUndefined();
      expect(persons.keptFor(hashPhone(second), t1 + 1000)!.personDid).toBe(d.personDid);
      // …with the registration that was held on it: somebody else can drive with that number now.
      expect(drivers.register({ displayName: 'New', fullName: 'New Holder', nationalId: 'ID-RC-EARLIER', mobile: d.phone, licenceClasses: ['bike'] as never }).did).not.toBe(d.did);
      // And the second move can be undone like any other, back onto the number it left.
      expect(recovery.undoWithOldNumber(second, PIN, t1 + 60_000).personDid).toBe(d.personDid);
    });
  });

  /* ------------------------------------------------------------------ still know your PIN -- */

  describe('somebody who still knows their PIN moves their own account', () => {
    it('needs the PIN again and a code on the new number — then the new number signs in and the old one does not', () => {
      const d = aDriver();
      const fresh = aVerifiedNumber();
      expect(() => recovery.changeNumber(d.personDid, '00000', fresh)).toThrow(/That is not your PIN/);
      expect(() => recovery.changeNumber(d.personDid, PIN, '+254733999999')).toThrow(/Verify the new number first/);

      const session = auth.mintActorToken({ role: 'driver', did: d.did, revocationKey: d.personDid, personDid: d.personDid });
      const theirPhone = persons.trustDevice(d.phone); // the device they have been signing in on
      const moved = recovery.changeNumber(d.personDid, PIN, fresh);
      expect(moved.personDid).toBe(d.personDid); // the same person, every role and all their history with them
      // No device went with the number: the PIN works on a device a code to the NEW number confirmed, and nowhere else.
      expect(() => persons.loginWithPin(d.phone, PIN, theirPhone)).toThrow(/has not signed in to this account before/);
      expect(() => persons.loginWithPin(fresh, PIN, theirPhone)).toThrow(/has not signed in to this account before/);
      expect(persons.loginWithPin(fresh, PIN, persons.trustDevice(fresh)).person.personDid).toBe(d.personDid);
      expect(auth.introspect(session.access_token)).toMatchObject({ active: false, reason: 'revoked' });
    });

    it('holds the old number for its owner — a day to move back to, a week for what is still sent to it — then frees it for a new person', async () => {
      const d = aDriver();
      const t0 = Date.now();
      recovery.changeNumber(d.personDid, PIN, aVerifiedNumber(), t0);
      const newcomer = { displayName: 'New', fullName: 'New Holder', nationalId: 'ID-RC-NEWCOMER', mobile: d.phone, licenceClasses: ['bike'] as never };
      // Inside the first day the number is still its old owner's to take back: not a driver's, not a person's.
      expect(() => drivers.register(newcomer)).toThrow(/mobile already exists/);
      expect(() => persons.ensurePerson(d.phone)).toThrow(/moved off another account less than 7 days ago/);
      expect(recovery.settle(t0 + NUMBER_UNDO_MS - 1000)).toBe(0);
      expect(persons.requireByDid(d.personDid).phoneChange).toBeDefined();

      // The day passes: the move stands and can no longer be undone — and the number is still not anybody else's.
      expect(recovery.settle(t0 + NUMBER_UNDO_MS + 1)).toBe(0);
      expect(persons.requireByDid(d.personDid).phoneChange).toBeUndefined();
      expect(() => recovery.undoWithOldNumber(d.phone, PIN, t0 + NUMBER_UNDO_MS + 2)).toThrow(/Wrong phone or PIN/);
      expect(() => drivers.register(newcomer)).toThrow(/mobile already exists/);
      expect(() => persons.ensurePerson(d.phone)).toThrow(/moved off another account less than 7 days ago/);
      // Its week is judged by the clock, not by whether the sweep has been round: the moment it is over the number is
      // nobody's, and the account's own Settings stop saying it is theirs.
      expect(persons.keptFor(hashPhone(d.phone), t0 + OLD_NUMBER_KEPT_MS - 1000)!.personDid).toBe(d.personDid);
      expect(persons.keptFor(hashPhone(d.phone), t0 + OLD_NUMBER_KEPT_MS + 1)).toBeUndefined();
      expect(persons.view(persons.requireByDid(d.personDid), t0 + OLD_NUMBER_KEPT_MS - 1000).oldNumber).toMatchObject({ canBlock: true });
      expect(persons.view(persons.requireByDid(d.personDid), t0 + OLD_NUMBER_KEPT_MS + 1).oldNumber).toBeUndefined();
      expect(recovery.settle(t0 + OLD_NUMBER_KEPT_MS - 1000)).toBe(0);

      // The week passes: it is let go, its holder is told, and somebody else may have it.
      expect(recovery.settle(t0 + OLD_NUMBER_KEPT_MS + 1)).toBe(1);
      expect(recovery.settle(t0 + OLD_NUMBER_KEPT_MS + 2)).toBe(0);
      expect(drivers.register(newcomer).did).not.toBe(d.did);
      expect(persons.ensurePerson(d.phone).personDid).not.toBe(d.personDid);
      await settle();
      expect(notifications.inboxFor(d.personDid)[0]).toMatchObject({ kind: 'security', title: 'Your old number is no longer part of your account' });
      expect(notifications.inboxFor(d.personDid)[0].body).toContain('Seven days have passed');
      expect(mailTo(d.email).some((m) => /old number is no longer part of your account/i.test(m.subject))).toBe(true);
    });

    it('refuses a number another account or another driver already holds, and moves nothing', () => {
      const d = aDriver();
      const other = aDriver();
      otp.verify(other.phone, otp.request(other.phone).code);
      expect(() => recovery.changeNumber(d.personDid, PIN, other.phone)).toThrow(/already/);
      expect(persons.loginWithPin(d.phone, PIN, persons.trustDevice(d.phone)).person.personDid).toBe(d.personDid);
    });

    it('refuses a number a driver is REGISTERED on even when no account holds it yet — asked before anything moves', () => {
      const d = aDriver();
      // Registered by a fleet, never signed in: the register holds the number, the identity spine has never seen it.
      const taken = aVerifiedNumber();
      drivers.register({ displayName: 'Waiting', fullName: 'W W', nationalId: 'ID-RC-WAITING', mobile: taken, licenceClasses: ['bike'] });
      expect(() => recovery.changeNumber(d.personDid, PIN, taken)).toThrow(/already/);
      // Nothing moved: not the person, not the driver record.
      expect(persons.loginWithPin(d.phone, PIN, persons.trustDevice(d.phone)).person.personDid).toBe(d.personDid);
      expect(persons.requireByDid(d.personDid).phoneChange).toBeUndefined();
    });

    it('will not move onto a number that is being held for the person who just left it', () => {
      const sender = (email: string) => {
        const phone = aVerifiedNumber();
        const person = persons.enroll(phone, true, PIN).person;
        persons.setEmail(person.personDid, email);
        return { phone, personDid: person.personDid };
      };
      const first = sender('held-first@example.com');
      const second = sender('held-second@example.com');
      recovery.changeNumber(first.personDid, PIN, aVerifiedNumber());
      // The old number is the first person's — to take back for a day, and kept for a week; nobody else's account may land on it.
      // (Its code-proof from sign-up still stands in this test, so the refusal below is about the hold and nothing else.)
      expect(otp.isVerified(first.phone)).toBe(true);
      expect(() => recovery.changeNumber(second.personDid, PIN, first.phone)).toThrow(/moved off another account less than 7 days ago/);
      expect(recovery.undoWithOldNumber(first.phone, PIN).personDid).toBe(first.personDid);
    });

    it('tells the person in the app and by email, and tells their fleet — with how to undo it', async () => {
      const fleet = aFleet();
      const d = aDriver(fleet);
      recovery.changeNumber(d.personDid, PIN, aVerifiedNumber());
      await settle();
      const [mail] = mailTo(d.email);
      expect(mail.subject).toMatch(/your phone number was changed/);
      expect(mail.text).toContain('Undo a number change');
      expect(notifications.inboxFor(d.did)[0]).toMatchObject({ kind: 'security', title: 'Your phone number was changed' });
      expect(notifications.inboxFor(fleet)[0].title).toMatch(/changed the phone number they sign in with/);
    });
  });

  /* ------------------------------------------------------------------ undoing it -- */

  describe('a number change can be undone for 24 hours', () => {
    it('with the OLD number and the PIN as it was — even after the mover changed the PIN', () => {
      const d = aDriver();
      const theirs = aVerifiedNumber();
      recovery.changeNumber(d.personDid, PIN, theirs);
      const moversDevice = persons.trustDevice(theirs); // …confirms a device of their own on the number they moved it to…
      persons.setPin(d.personDid, '73914'); // the colleague who knew the PIN makes it their own
      expect(persons.loginWithPin(theirs, '73914', moversDevice).person.personDid).toBe(d.personDid); // …and is in

      expect(() => recovery.undoWithOldNumber(d.phone, '73914')).toThrow(/Wrong phone or PIN/);
      const back = recovery.undoWithOldNumber(d.phone, PIN);
      expect(back.personDid).toBe(d.personDid);
      // Back on the old number, and LOCKED: whoever moved it knew the PIN. A code to the owner's number opens it.
      expect(() => persons.loginWithPin(d.phone, PIN, persons.trustDevice(d.phone))).toThrow(/Too many wrong PINs/);
      // The number it was moved to has no account any more — and the device the mover confirmed there went with the undo.
      expect(persons.findByPhone(theirs)).toBeUndefined();
      expect(() => persons.loginWithPin(theirs, '73914', moversDevice)).toThrow(/has not signed in to this account before/);
      expect(() => persons.loginWithPin(d.phone, '73914', moversDevice)).toThrow(/has not signed in to this account before/);
      // …and the number it was moved to is let go.
      expect(persons.ensurePerson(theirs).personDid).not.toBe(d.personDid);
      expect(drivers.register({ displayName: 'T', fullName: 'T T', nationalId: 'ID-RC-THEIRS', mobile: theirs, licenceClasses: ['bike'] }).did).toBeTruthy();
    });

    it('answers a stranger the same whether or not that number was ever moved, and shuts after five wrong PINs', () => {
      const d = aDriver();
      recovery.changeNumber(d.personDid, PIN, aVerifiedNumber());
      expect(() => recovery.undoWithOldNumber('+254733000001', PIN)).toThrow(/Wrong phone or PIN/);
      for (let i = 0; i < MAX_RECOVERY_MISSES; i++) expect(() => recovery.undoWithOldNumber(d.phone, '00000')).toThrow(/Wrong phone or PIN/);
      expect(() => recovery.undoWithOldNumber(d.phone, PIN)).toThrow(/Undo it with the code we send to your email/);
    });

    it('with a code to the account’s email', async () => {
      const d = aDriver();
      recovery.changeNumber(d.personDid, PIN, aVerifiedNumber());
      const { code } = recovery.sendAccountCode(d.email, 'undo');
      expect(() => recovery.undoWithEmail(d.email, '000000')).toThrow(/Wrong or expired code/);
      recovery.undoWithEmail(d.email, code as string);
      expect(persons.requireByDid(d.personDid).phoneChange).toBeUndefined();
      await settle();
      expect(mailTo(d.email).map((m) => m.subject)).toEqual(expect.arrayContaining([expect.stringMatching(/number change was undone/)]));
    });

    it('not after the 24 hours', () => {
      const d = aDriver();
      const t0 = Date.now();
      recovery.changeNumber(d.personDid, PIN, aVerifiedNumber(), t0);
      expect(() => recovery.undoWithOldNumber(d.phone, PIN, t0 + NUMBER_UNDO_MS + 1)).toThrow(/Wrong phone or PIN/);
    });

    it('nor by email after the 24 hours, however fresh the code', () => {
      const d = aDriver();
      const t0 = Date.now();
      const theirs = aVerifiedNumber();
      recovery.changeNumber(d.personDid, PIN, theirs, t0);
      // A day later the owner asks for a code and types it straight away: the code is good, the window is not.
      const clock = jest.spyOn(Date, 'now').mockReturnValue(t0 + NUMBER_UNDO_MS + 1);
      try {
        const { code } = recovery.sendAccountCode(d.email, 'undo');
        expect(() => recovery.undoWithEmail(d.email, code as string)).toThrow(/no number change to undo/);
      } finally {
        clock.mockRestore();
      }
      expect(persons.requireByDid(d.personDid).phoneChange).toBeDefined(); // untouched: the sweep settles it, not a refused undo
      // Refused WHOLE — the driver record did not let go of the number it now stands on while the person kept it.
      expect(() => drivers.register({ displayName: 'Late', fullName: 'L L', nationalId: 'ID-RC-LATE', mobile: theirs, licenceClasses: ['bike'] })).toThrow(/already/);
    });
  });

  /* ------------------------------------------------------------------ the number is gone and the PIN forgotten -- */

  describe('the number is gone and the PIN forgotten: the inbox is the way back', () => {
    it('a driver needs their national ID number as well as the code — then a new number and a new PIN', () => {
      const d = aDriver();
      const fresh = aVerifiedNumber();
      const { code } = recovery.sendAccountCode(d.email, 'recover');
      const ask = { email: d.email, code, newPhone: fresh, pin: '73914' };
      expect(() => recovery.recoverByEmail(ask)).toThrow(/Type the national ID number you registered with/);
      expect(() => recovery.recoverByEmail({ ...ask, nationalId: 'ID-NOT-THEIRS' })).toThrow(/not the one on this account/);
      // Refused as itself, not as a 401: every app words a 401 as "that PIN is not right", which would send them to the wrong box.
      let refused: { code?: string; params?: { field?: string } } = {};
      try {
        recovery.recoverByEmail({ ...ask, nationalId: 'ID-STILL-NOT-THEIRS' });
      } catch (e) {
        refused = e as typeof refused;
      }
      expect(refused.code).toBe('FORBIDDEN');
      expect(refused.params?.field).toBe('nationalId');
      const back = recovery.recoverByEmail({ ...ask, nationalId: d.nationalId.toLowerCase() });
      expect(back.personDid).toBe(d.personDid);
      expect(persons.loginWithPin(fresh, '73914', persons.trustDevice(fresh)).person.personDid).toBe(d.personDid);
      // It is a number change like any other: the owner of the old number can still undo it.
      expect(recovery.undoWithOldNumber(d.phone, PIN).personDid).toBe(d.personDid);
    });

    // 2026-12-05 — a Dutch citizen service number is never compared (UAVG art. 46): the registration there was made with the
    // card's own number, so a BSN typed here is answered as itself, and is no wrong try.
    it('a Dutch courier who types their BSN is asked for the card’s number, and it counts as no wrong try', () => {
      presence.set({ jurisdiction: 'NL', level: 'matched' });
      seq += 1;
      const phone = `+316220${String(seq).padStart(5, '0')}`;
      const card = `NP${String(seq).padStart(7, '0')}`;
      const email = `koerier${seq}@example.com`;
      const d = drivers.register({ displayName: `Koerier ${seq}`, fullName: `K ${seq}`, nationalId: card, mobile: phone, licenceClasses: ['bike'], jurisdiction: 'NL' });
      const person = persons.attachRole(phone, 'driver', d.did);
      persons.setPin(person.personDid, PIN);
      persons.setEmail(person.personDid, email);
      const fresh = aVerifiedNumber();
      const { code } = recovery.sendAccountCode(email, 'recover');
      const ask = { email, code, newPhone: fresh, pin: '73914' };
      for (let i = 0; i <= MAX_RECOVERY_MISSES; i++) expect(() => recovery.recoverByEmail({ ...ask, nationalId: '111.222.333' })).toThrow(/citizen service number \(BSN\)/);
      // A card from another country, said so, is compared — and is not theirs.
      expect(() => recovery.recoverByEmail({ ...ask, nationalId: '123456782', foreignDocument: true })).toThrow(/not the one on this account/);
      expect(recovery.recoverByEmail({ ...ask, nationalId: card }).personDid).toBe(person.personDid);
    });

    it('shuts for the day after five wrong ID numbers', () => {
      const d = aDriver();
      const fresh = aVerifiedNumber();
      const { code } = recovery.sendAccountCode(d.email, 'recover');
      for (let i = 0; i < MAX_RECOVERY_MISSES; i++) expect(() => recovery.recoverByEmail({ email: d.email, code, nationalId: `WRONG-${i}`, newPhone: fresh, pin: '73914' })).toThrow(/not the one on this account/);
      expect(() => recovery.recoverByEmail({ email: d.email, code, nationalId: d.nationalId, newPhone: fresh, pin: '73914' })).toThrow(/Too many wrong tries/);
    });

    it('will not land the account on a number nobody proved they hold', () => {
      const d = aDriver();
      const { code } = recovery.sendAccountCode(d.email, 'recover');
      expect(() => recovery.recoverByEmail({ email: d.email, code, nationalId: d.nationalId, newPhone: '+254733777001', pin: '73914' })).toThrow(/Verify the new number first/);
      // Refused whole: the old number and the old PIN still stand.
      expect(persons.loginWithPin(d.phone, PIN, persons.trustDevice(d.phone)).person.personDid).toBe(d.personDid);
    });

    it('somebody who only sends and collects gave us no ID, so the inbox stands alone', () => {
      const phone = aVerifiedNumber();
      const person = persons.enroll(phone, true, PIN).person;
      persons.setEmail(person.personDid, 'sender@example.com');
      const fresh = aVerifiedNumber();
      const { code } = recovery.sendAccountCode('Sender@Example.com ', 'recover');
      expect(recovery.recoverByEmail({ email: 'sender@example.com', code, newPhone: fresh, pin: '73914' }).personDid).toBe(person.personDid);
    });

    it('says nothing about whether an address has an account, and a wrong code opens nothing', () => {
      const d = aDriver();
      expect(recovery.sendAccountCode('nobody@example.com', 'recover')).toEqual({});
      expect(outbox.recent('nobody@example.com')).toHaveLength(0);
      expect(() => recovery.recoverByEmail({ email: d.email, code: '000000', nationalId: d.nationalId, newPhone: aVerifiedNumber(), pin: '73914' })).toThrow(/Wrong or expired code/);
      expect(persons.loginWithPin(d.phone, PIN, persons.trustDevice(d.phone)).person.personDid).toBe(d.personDid);
    });
  });

  /* ------------------------------------------------------------------ the address itself -- */

  describe('the recovery email', () => {
    it('is one account’s: a second account cannot take the same address', () => {
      const a = aDriver();
      const b = aDriver();
      expect(() => persons.setEmail(b.personDid, a.email.toUpperCase())).toThrow(/already used by another account/);
      expect(persons.view(persons.requireByDid(a.personDid)).email).toBe(`d…@example.com`);
    });

    it('is replaced with the PIN and a code to the NEW address — and the old address is told', async () => {
      const d = aDriver();
      const { code } = recovery.sendConfirmCode('new@example.com');
      expect(() => recovery.changeEmail(d.personDid, '00000', 'new@example.com', code)).toThrow(/That is not your PIN/);
      expect(() => recovery.changeEmail(d.personDid, PIN, 'new@example.com', '000000')).toThrow(/Wrong or expired code/);
      recovery.changeEmail(d.personDid, PIN, 'new@example.com', code);
      await settle();
      expect(persons.findByEmail('new@example.com')?.personDid).toBe(d.personDid);
      expect(persons.findByEmail(d.email)).toBeUndefined();
      expect(mailTo(d.email)[0].subject).toMatch(/recovery email was changed/);
    });

    it('survives the person setting their name — one vault record, merged, never replaced', () => {
      const d = aDriver();
      persons.setProfile(d.personDid, { displayName: 'Rider R.', address: '12 Ngong Road' });
      expect(persons.emailOf(persons.requireByDid(d.personDid))).toBe(d.email);
    });

    it('is told when five wrong PINs lock the account', async () => {
      const d = aDriver();
      for (let i = 0; i < 4; i++) expect(() => persons.loginWithPin(d.phone, '00000', persons.trustDevice(d.phone))).toThrow(/Wrong phone or PIN/);
      expect(() => persons.loginWithPin(d.phone, '00000', persons.trustDevice(d.phone))).toThrow(/Too many wrong PINs/);
      await settle();
      expect(mailTo(d.email)[0].subject).toMatch(/your PIN was locked/);
    });

    /*
     * 2026-11-27 — THE EMAIL IN THE PERSON'S LANGUAGE (the owner: "fix as recommended"). Written in the language they last read
     * their app in, its own words too, with their country's review of the phrases laid over version 1 — or all in English.
     */
    it('is written in the language the person reads their app in, with their country’s own words, else in English', async () => {
      const bg = NOTICE_TRANSLATIONS.bg;
      const lockOut = async (phone: string) => {
        for (let i = 0; i < 5; i++) expect(() => persons.loginWithPin(phone, '00000', persons.trustDevice(phone))).toThrow();
        await settle();
      };
      const d = aDriver();
      readers.heard(d.personDid, 'bg', 'BG');
      await lockOut(d.phone);
      const mail = mailTo(d.email)[0];
      expect(mail.subject).toBe(`SeeBuyGet: ${bg['accountSafety.pinLocked.title']}`);
      expect(mail.html).toContain('<html lang="bg">');
      expect(mail.text).toContain(bg['accountSafety.pinLocked.what']!);
      expect(mail.text).toContain(bg['mail.safety.whatToDo']!);
      expect(mail.text).toContain(bg['mail.safety.reason']!);
      expect(mail.text).not.toContain('You are getting this email');
      expect(mail.text).toContain(bg['mail.footer.noReply']!);
      expect(mail.text).not.toContain('Please do not reply');

      // Bulgaria says the headline in its own words: its readers' next email says it so; a reader in Kenya reads version 1.
      reviews.review('bg', 'BG', 'notice.accountSafety.pinLocked.title', { text: 'Вашият ПИН е заключен' }, 'Proofreader BG');
      const e = aDriver();
      readers.heard(e.personDid, 'bg', 'BG');
      await lockOut(e.phone);
      expect(mailTo(e.email)[0].subject).toBe('SeeBuyGet: Вашият ПИН е заключен');
      const k = aDriver();
      readers.heard(k.personDid, 'bg', 'KE');
      await lockOut(k.phone);
      expect(mailTo(k.email)[0].subject).toBe(`SeeBuyGet: ${bg['accountSafety.pinLocked.title']}`);

      // Back to English in the app: the email is the English, word for word as before.
      const n = aDriver();
      readers.heard(n.personDid, 'bg', 'BG');
      readers.heard(n.personDid, 'en');
      await lockOut(n.phone);
      expect(mailTo(n.email)[0].subject).toBe('SeeBuyGet: your PIN was locked');
      expect(mailTo(n.email)[0].html).toContain('<html lang="en">');
      expect(mailTo(n.email)[0].text).toContain('Please do not reply — this address is not read.');
    });

    it('a recovery email replaced is told to the old address in the person’s language', async () => {
      const d = aDriver();
      readers.heard(d.personDid, 'nl', 'NL');
      const { code } = recovery.sendConfirmCode('nieuw@example.com');
      recovery.changeEmail(d.personDid, PIN, 'nieuw@example.com', code);
      await settle();
      const mail = mailTo(d.email)[0];
      expect(mail.subject).toBe(`SeeBuyGet: ${NOTICE_TRANSLATIONS.nl['accountSafety.emailChanged.title']}`);
      expect(mail.text).toContain('n…@example.com');
    });
  });
});
