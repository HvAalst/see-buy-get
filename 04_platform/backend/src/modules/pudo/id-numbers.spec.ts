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
import { GlosError } from '../../foundation/http/glos-error';
import { NATIONAL_RULES, useRuleBook, type RuleState } from '../../foundation/national-rules/national-rules';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { countriesOfRegistrations, ID_NUMBER_LEAST, idNumberUnlikely, looksLikeBsn, noBsnCountries, noBsnIn, refuseBsn, refuseBsnForAny, refuseBsnOnPassport, refuseUnlikelyIdNumber } from './id-numbers';
import { NationalRulesController } from './national-rules.controller';
import { NOTICE_EN, NOTICE_TRANSLATIONS } from './notice-words/catalog';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { BadgePhotoDecisionDto, RecoverAccountDto, RegisterAgentDto, RegisterDriverDto, RegisterFleetManagerDto } from './pudo.dto';
import { FleetSignupDto } from './fleet-signup.types';
import { AskMoveDto } from './account-move.types';
import { OpenDisputeDto, OwnIdDto, ReadCardDto } from './id-dispute.types';

/*
 * 2026-12-05 — A DUTCH ID NUMBER IS NEVER THE CITIZEN SERVICE NUMBER (the owner: "In the Netherlands it is recommended not
 * to share bsn as it is used for identity fraud. The use of id in combination with names should be minimum for public use
 * in fact"). A company may use the BSN only where a law prescribes it (UAVG art. 46): a Dutch driver, shop owner or fleet
 * owner gives the number of their ID card or passport, and a number shaped like a BSN is refused before it is
 * fingerprinted, compared or kept — unless the person says it is a card or passport from another country.
 */

/** Nine digits that pass the BSN's eleven-test, and two Dutch document numbers (two letters first, as every one has). */
const BSN = '111222333';
const BSN_2 = '123456782';
const CARD = 'NP1234567';
const PASSPORT = 'SPECI2014';

/** The refusal as the app receives it: the code, the field it names, and the phrase it says. */
const refusal = (fn: () => unknown): { code: string; params?: Record<string, unknown>; message: string } => {
  try {
    fn();
  } catch (err) {
    if (err instanceof GlosError) return { code: err.code, params: err.params, message: err.message };
    throw err;
  }
  throw new Error('it was not refused');
};
const BSN_REFUSED = { code: 'INVALID_INPUT', params: { bsn: true } };

describe('a Dutch ID number is never the citizen service number', () => {
  describe('the rule’s own file', () => {
    let states: Record<string, RuleState>;
    beforeEach(() => {
      states = {};
      useRuleBook({ stateOf: (id) => states[id] ?? 'enforced', numberOf: () => undefined });
    });
    afterEach(() => useRuleBook(undefined));

    it('tells a BSN by its eleven-test, written any way, and never mistakes a document number for one', () => {
      const table: Array<[string | undefined, boolean]> = [
        [BSN, true],
        [BSN_2, true],
        ['1234.56.782', true],
        ['123 456 782', true],
        ['123-456-782', true],
        // Eight digits: a BSN written without its leading zero (011222335).
        ['11222335', true],
        // One digit off, or two side by side swapped: the eleven-test fails.
        ['111222334', false],
        ['123456728', false],
        [CARD, false],
        [PASSPORT, false],
        ['000000000', false],
        ['1234567', false],
        ['1112223330', false],
        ['', false],
        [undefined, false],
      ];
      expect(table.map(([n]) => [n, looksLikeBsn(n)])).toEqual(table);
    });

    it('is asked in the Netherlands only, as the register says, however the country is written', () => {
      expect([noBsnIn('NL'), noBsnIn('nl'), noBsnIn(' NL '), noBsnIn('KE'), noBsnIn('BG'), noBsnIn(undefined), noBsnIn('')]).toEqual([true, true, true, false, false, false, false]);
      expect(noBsnCountries()).toEqual(['NL']);
      // The register's own reader decides: a state nobody may set (the rule can be in no other) still reads through it.
      states['nl-no-bsn'] = 'hold';
      expect(noBsnIn('NL')).toBe(false);
      expect(noBsnCountries()).toEqual([]);
    });

    it('refuses with its phrase and the field it names; a document number, another country, or a foreign card said so passes', () => {
      const r = refusal(() => refuseBsn('NL', BSN, { field: 'nationalId' }));
      expect(r).toMatchObject({ code: 'INVALID_INPUT', params: { field: 'nationalId', bsn: true } });
      expect(r.message).toBe(NOTICE_EN['refuse.idNumber.bsn']);
      expect(r.message).toMatch(/type the number of the ID card or passport instead/);
      expect(() => refuseBsn('NL', CARD, { field: 'nationalId' })).not.toThrow();
      expect(() => refuseBsn('KE', BSN, { field: 'nationalId' })).not.toThrow();
      expect(() => refuseBsn('NL', BSN, { field: 'nationalId', foreignDocument: true })).not.toThrow();
      expect(() => refuseBsn(undefined, BSN, { field: 'nationalId' })).not.toThrow();
      expect(() => refuseBsn('NL', undefined, { field: 'nationalId' })).not.toThrow();
      // Only a real "yes": a form that sends the word, or anything else, has not said so.
      expect(() => refuseBsn('NL', BSN, { field: 'nationalId', foreignDocument: 'true' as never })).toThrow(GlosError);
    });

    it('is said in every language the apps are written in', () => {
      for (const key of ['refuse.idNumber.bsn', 'refuse.idNumber.bsnOnPassport'] as const) {
        expect(NOTICE_EN).toHaveProperty([key]);
        for (const lang of ['sw', 'nl', 'am', 'bg', 'fr', 'ar'] as const) expect(NOTICE_TRANSLATIONS[lang]).toHaveProperty([key]);
      }
    });

    it('a passport recorded for a border: a Dutch one never has a number of digits only, wherever the driver works', () => {
      const r = refusal(() => refuseBsnOnPassport('NL', BSN, { field: 'number' }));
      expect(r).toMatchObject({ code: 'INVALID_INPUT', params: { field: 'number', bsn: true } });
      expect(r.message).toBe(NOTICE_EN['refuse.idNumber.bsnOnPassport']);
      expect(() => refuseBsnOnPassport('nl', BSN_2, { field: 'number' })).toThrow(GlosError);
      // The passport's own number, and nine digits on another country's passport (some countries number them so).
      expect(() => refuseBsnOnPassport('NL', PASSPORT, { field: 'number' })).not.toThrow();
      expect(() => refuseBsnOnPassport('US', BSN, { field: 'number' })).not.toThrow();
      expect(() => refuseBsnOnPassport('KE', BSN, { field: 'number' })).not.toThrow();
      states['nl-no-bsn'] = 'hold';
      expect(() => refuseBsnOnPassport('NL', BSN, { field: 'number' })).not.toThrow();
    });

    it('asks every country a person’s registrations stand in, and leaves out one no longer on record', () => {
      expect(() => refuseBsnForAny(['KE', 'NL'], BSN, { field: 'nationalId' })).toThrow(GlosError);
      expect(() => refuseBsnForAny(['KE', undefined], BSN, { field: 'nationalId' })).not.toThrow();
      expect(() => refuseBsnForAny([], BSN, { field: 'nationalId' })).not.toThrow();
      const driverRecords = {
        countryOfWork: (did: string): string => {
          if (did === 'did:gone') throw new Error('no such driver');
          return did === 'did:nl' ? 'NL' : 'KE';
        },
      };
      const shopRecords = { find: (did: string) => (did === 'did:shop-nl' ? { country: 'nl' } : did === 'did:shop-home' ? {} : undefined) };
      expect(countriesOfRegistrations(['did:nl', 'did:ke', 'did:gone'], ['did:shop-nl', 'did:shop-home', 'did:shop-gone'], driverRecords, shopRecords).sort()).toEqual(['KE', 'NL']);
    });

    it('is a rule of the register nobody may set aside, and every screen reads where from the server', () => {
      expect(NATIONAL_RULES.find((r) => r.id === 'nl-no-bsn')).toMatchObject({ country: 'NL', can: [] });
      expect(new NationalRulesController({} as never).asked().noBsn).toEqual(['NL']);
    });
  });

  describe('the body of every door that takes an ID number', () => {
    // What the request pipe does (whitelist: true): a field with no rule of its own is dropped before any route sees it,
    // so a body that forgot "from another country" would refuse a foreign card's nine digits for ever, in silence.
    const BODIES: Array<[new () => object, string]> = [
      [RegisterDriverDto, 'foreignDocument'],
      [RegisterAgentDto, 'foreignDocument'],
      [BadgePhotoDecisionDto, 'foreignDocument'],
      [RecoverAccountDto, 'foreignDocument'],
      [AskMoveDto, 'foreignDocument'],
      [OpenDisputeDto, 'foreignDocument'],
      [OwnIdDto, 'foreignDocument'],
      [ReadCardDto, 'foreignDocument'],
      [RegisterFleetManagerDto, 'ownerForeignDocument'],
      [FleetSignupDto, 'ownerForeignDocument'],
    ];

    it('keeps the answer through the request pipe, and only a real yes', () => {
      for (const [Dto, field] of BODIES) {
        const kept = plainToInstance(Dto, { [field]: true }) as Record<string, unknown>;
        const errors = validateSync(kept, { whitelist: true });
        expect([Dto.name, kept[field], errors.some((e) => e.property === field)]).toEqual([Dto.name, true, false]);
        // The word, or anything that is not a yes or a no, is refused by name.
        const word = plainToInstance(Dto, { [field]: 'yes' });
        expect([Dto.name, validateSync(word, { whitelist: true }).some((e) => e.property === field)]).toEqual([Dto.name, true]);
      }
    });
  });

  describe('every door that takes an ID number', () => {
    let drivers: DriverService;
    let agents: AgentService;
    let managers: FleetManagerService;
    let accounts: AccountService;
    let otp: OtpService;
    let seq = 0;

    beforeEach(async () => {
      const moduleRef = await Test.createTestingModule({
        providers: [
          AgentService, WalletGateService, CorridorService, ParcelService, MonitorService, RatingService,
          GraduationService, VendorService, VendorCallbackService, ShelfService, RoutingService, MdpService, BagClosureService,
          BagPlanService, ForthcomingService, DockService, ToteService, ConsignmentService, VehicleService,
          DriverService, FleetService, DispatchService, RouteConstraintService, MarketPulseStore, MarketPulseService, FleetManagerService,
          PersonService, AccountService, OtpService, AuthService,
          MediaService, CargoService, DigitalTwinService, TrackingService, TrackingContextService, NormalizationService,
          ConnectorRegistry, RestCarrierConnector, MobileSdkConnector,
          WalletService, DidService, IdentityVault, OperationalStore, FieldEncryption, LedgerService, EventBus,
          EntityService, PresenceService, BooksService, FxService,
          { provide: LEDGER_ADAPTER, useClass: InMemoryLedgerAdapter },
          GazetteerGeocoder, { provide: GEOCODER, useExisting: GazetteerGeocoder },
          HeuristicRouter, { provide: ROUTER, useExisting: HeuristicRouter },
        ],
      }).compile();
      moduleRef.get(EntityService).seed();
      moduleRef.get(FxService).seed();
      // The Netherlands takes sign-ups, as where we only match.
      moduleRef.get(PresenceService).set({ jurisdiction: 'NL', level: 'matched' });
      drivers = moduleRef.get(DriverService);
      agents = moduleRef.get(AgentService);
      managers = moduleRef.get(FleetManagerService);
      accounts = moduleRef.get(AccountService);
      otp = moduleRef.get(OtpService);
    });

    const phone = (country: 'NL' | 'KE'): string => {
      seq += 1;
      return country === 'NL' ? `+316${String(10_000_000 + seq).slice(-8)}` : `+2547${String(10_000_000 + seq).slice(-8)}`;
    };
    const courier = (over: Record<string, unknown>) =>
      drivers.register({ displayName: 'Daan', fullName: 'Daan de Vries', mobile: phone('NL'), licenceClasses: ['bike'], jurisdiction: 'NL', ...over } as never);
    const shop = (over: Record<string, unknown>) =>
      agents.register({
        shopName: 'Winkel Noord', zone: 'Amsterdam', country: 'NL', location: { lat: 52.37, lng: 4.9 }, landmark: 'bij de brug',
        openingHours: { mon: { open: '08:00', close: '18:00' }, tue: { open: '08:00', close: '18:00' }, wed: { open: '08:00', close: '18:00' }, thu: { open: '08:00', close: '18:00' }, fri: { open: '08:00', close: '18:00' } }, shelf: { rows: 3, cols: 3 }, fullName: 'Sanne Bakker', mobile: phone('NL'), deviceImei: `IMEI-NL-${seq}`,
        requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'KVK-1', criminalRecordClear: true }, ...over,
      } as never);
    const fleet = (over: Record<string, unknown>) => {
      seq += 1;
      return managers.register({
        companyName: `Polder Transport ${seq}`, jurisdiction: 'NL', contactPhone: phone('NL'), ownerFullName: 'Pieter Polder', location: { lat: 52.37, lng: 4.9 },
        requirements: { businessRegistrationNo: `KVK-${seq}`, transportOperatorLicence: `NIWO-${seq}`, taxId: `NL-BTW-${seq}` }, ...over,
      } as never);
    };

    it('a courier in the Netherlands: the BSN refused before anything is kept, the card’s number taken, a foreign card’s nine digits once said so', () => {
      const mobile = phone('NL');
      expect(refusal(() => courier({ nationalId: BSN, mobile }))).toMatchObject({ ...BSN_REFUSED, params: { field: 'nationalId', bsn: true } });
      // Nothing was claimed: the same phone signs up at once with the card's own number.
      expect(courier({ nationalId: CARD, mobile }).did).toBeDefined();
      // Written with dots and spaces it is the same BSN.
      expect(refusal(() => courier({ nationalId: '1234 56.782' }))).toMatchObject(BSN_REFUSED);
      // A card from another country whose nine digits pass the test: said so, it is taken.
      expect(courier({ nationalId: BSN_2, foreignDocument: true }).did).toBeDefined();
    });

    it('a driver a Dutch fleet adds is asked by the fleet’s country; a courier in Kenya keeps nine digits as ever', () => {
      const m = fleet({ ownerNationalId: PASSPORT });
      managers.submitKyc(m.did, { businessRegCertRef: 'reg.pdf', operatorLicenceRef: 'lic.pdf', ownerIdRef: 'id.pdf', proofOfAddressRef: 'addr.pdf' });
      managers.decideKyc(m.did, true);
      managers.recordBond(m.did);
      // The fleet's country decides, whatever the form says of the driver's own.
      expect(refusal(() => drivers.register({ displayName: 'Bram', fullName: 'Bram B', nationalId: BSN, mobile: phone('NL'), licenceClasses: ['bike'], managerDid: m.did, jurisdiction: 'KE' } as never))).toMatchObject(BSN_REFUSED);
      expect(drivers.register({ displayName: 'Bram', fullName: 'Bram B', nationalId: CARD, mobile: phone('NL'), licenceClasses: ['bike'], managerDid: m.did }).managerDid).toBe(m.did);
      expect(drivers.register({ displayName: 'Wanjiru', fullName: 'Wanjiru K', nationalId: BSN, mobile: phone('KE'), licenceClasses: ['bike'], jurisdiction: 'KE' }).did).toBeDefined();
    });

    it('a shop in the Netherlands, and a fleet’s owner there', () => {
      expect(refusal(() => shop({ nationalId: BSN }))).toMatchObject({ ...BSN_REFUSED, params: { field: 'nationalId' } });
      expect(shop({ nationalId: CARD }).did).toBeDefined();
      expect(shop({ nationalId: BSN_2, foreignDocument: true }).did).toBeDefined();
      expect(refusal(() => fleet({ ownerNationalId: BSN }))).toMatchObject({ ...BSN_REFUSED, params: { field: 'ownerNationalId' } });
      expect(fleet({ ownerNationalId: PASSPORT }).did).toBeDefined();
      expect(fleet({ ownerNationalId: BSN, ownerForeignDocument: true }).did).toBeDefined();
      // A fleet in Kenya: nine digits as ever.
      expect(fleet({ ownerNationalId: BSN, jurisdiction: 'KE', contactPhone: phone('KE') }).did).toBeDefined();
    });

    it('through the sign-up form: refused, not counted against the phone’s code, and the same phone signs up with the card’s number', () => {
      const mobile = phone('NL');
      otp.verify(mobile, otp.request(mobile).code);
      const signup = (nationalId: string, more: Record<string, unknown> = {}) =>
        accounts.signup({ role: 'driver', email: `daan${seq}@sbg.test`, password: 'stroopwafel-met-thee-1', phone: mobile, profile: { driver: { displayName: 'Daan', fullName: 'Daan de Vries', nationalId, mobile, licenceClasses: ['bike'], jurisdiction: 'NL', ...more } } });
      for (let i = 0; i < 6; i += 1) expect(refusal(() => signup(BSN))).toMatchObject(BSN_REFUSED);
      expect(otp.isVerified(mobile)).toBe(true);
      expect(signup(CARD).did).toBeDefined();
    });

    it('a number put on record later, and the number staff read off a badge photo’s ID', () => {
      const d = courier({ nationalId: CARD });
      expect(refusal(() => drivers.takeNationalId(d.did, BSN))).toMatchObject(BSN_REFUSED);
      drivers.takeNationalId(d.did, 'NP7654321');
      drivers.takeNationalId(d.did, BSN_2, { foreignDocument: true });
      const s = shop({ nationalId: PASSPORT });
      expect(refusal(() => agents.takeNationalId(s.did, BSN))).toMatchObject(BSN_REFUSED);
      agents.takeNationalId(s.did, 'NP1111111');
      // A badge photo waiting: staff type the card's own number; a BSN is refused before it is compared.
      const e = courier({ nationalId: 'NP2222222' });
      drivers.get(e.did).portraitSent = { photoRef: 'med_face', idPhotoRef: 'med_id', sentAt: new Date().toISOString(), sentBy: 'driver', senderDid: e.did };
      expect(refusal(() => drivers.decideBadgePhoto(e.did, { accepted: true, idNumber: BSN }))).toMatchObject({ ...BSN_REFUSED, params: { field: 'idNumber', bsn: true } });
      // Said to be a foreign card, it is compared, and is not this driver's.
      const foreign = refusal(() => drivers.decideBadgePhoto(e.did, { accepted: true, idNumber: BSN, foreignDocument: true }));
      expect(foreign).toMatchObject({ code: 'INVALID_INPUT', params: { field: 'idNumber' } });
      expect(foreign.params?.bsn).toBeUndefined();
      expect(drivers.get(e.did).portraitSent).toBeDefined();
    });

    it('a driver’s passport for the Moyale border: a Dutch passport’s BSN refused before it is kept, its own number taken', () => {
      const d = drivers.register({ displayName: 'Otieno', fullName: 'Otieno O', nationalId: '12345678', mobile: phone('KE'), licenceClasses: ['bike'], jurisdiction: 'KE' });
      const until = new Date(Date.now() + 400 * 86_400_000).toISOString().slice(0, 10);
      expect(refusal(() => drivers.recordPassport(d.did, { name: 'OTIENO O', number: BSN, country: 'NL', expiresAt: until }))).toMatchObject({ ...BSN_REFUSED, params: { field: 'number' } });
      expect(drivers.get(d.did).passport).toBeUndefined();
      expect(drivers.recordPassport(d.did, { name: 'OTIENO O', number: 'np1234567', country: 'nl', expiresAt: until }).passport).toMatchObject({ number: 'NP1234567', country: 'NL' });
      // Nine digits on a passport of a country that numbers them so.
      expect(drivers.recordPassport(d.did, { name: 'OTIENO O', number: BSN, country: 'US', expiresAt: until }).passport).toMatchObject({ number: BSN, country: 'US' });
    });
  });
});

/*
 * 2026-12-25 — A NUMBER NO ID CARD OR PASSPORT CARRIES (the owner: "I typed 11 for my national id and I was able to move on …
 * a number like that should be rejected"). A floor, not a format: five letters and digits at least, and not one character
 * repeated. The check against the photograph of the document stays a person's.
 */
describe('an ID number no card or passport carries', () => {
  it('is told by its length and its sameness, however it is written — and nothing given is not this rule’s to say', () => {
    for (const no of ['11', '1', 'A1', '12 34', 'AB-12', '1.2.3.4', '11111', '0000000', 'AAAAAAA', '1 1 1 1 1 1']) expect([no, idNumberUnlikely(no)]).toEqual([no, true]);
    for (const no of ['12345', '27781234', 'NP2222222', 'SPECI2014', 'AB 123 4', 'KE-ID-AMOS', '11112', '١٢٣٤٥٦٧']) expect([no, idNumberUnlikely(no)]).toEqual([no, false]);
    for (const none of ['', '   ', '-', undefined, null, 12345, {}]) expect(idNumberUnlikely(none)).toBe(false);
    expect(ID_NUMBER_LEAST).toBe(5);
  });

  it('is refused with its own phrase and the field it names, in every language', () => {
    const r = refusal(() => refuseUnlikelyIdNumber('11', { field: 'ownerNationalId' }));
    expect(r).toMatchObject({ code: 'INVALID_INPUT', params: { field: 'ownerNationalId' } });
    expect(r.params).not.toHaveProperty('bsn');
    expect(r.message).toBe(NOTICE_EN['refuse.idNumber.unlikely']);
    expect(r.message).toMatch(/at least 5 letters and digits/);
    expect(() => refuseUnlikelyIdNumber('27781234', { field: 'nationalId' })).not.toThrow();
    expect(() => refuseUnlikelyIdNumber(undefined, { field: 'nationalId' })).not.toThrow();
    for (const lang of ['sw', 'nl', 'am', 'bg', 'fr', 'ar'] as const) {
      expect(NOTICE_TRANSLATIONS[lang]).toHaveProperty(['refuse.idNumber.unlikely']);
      expect(String((NOTICE_TRANSLATIONS[lang] as Record<string, string>)['refuse.idNumber.unlikely'])).toMatch(/5/);
    }
  });

  it('stands at every door a new ID number comes in through, before the record is written', () => {
    const doors = readFileSync(join(__dirname, 'pudo.controller.ts'), 'utf8');
    for (const door of ['async signup(@Body() dto: SignupDto) {', 'async register(@Body() dto: RegisterAgentDto) {', 'registerManager(@Body() dto: RegisterFleetManagerDto) {', 'registerDriver(@Body() dto: RegisterDriverDto, @Actor() actor: IntrospectionResult) {']) {
      const from = doors.indexOf(door);
      expect([door, from > 0]).toEqual([door, true]);
      expect([door, doors.slice(from, from + 700).includes('refuseUnlikelyIdNumber(')]).toEqual([door, true]);
    }
    // A driver under their own sign-in: before the account's own door is asked.
    const driver = readFileSync(join(__dirname, 'driver-signup.controller.ts'), 'utf8');
    expect(driver.indexOf('refuseUnlikelyIdNumber(')).toBeGreaterThan(driver.indexOf("@Post('drivers/signups')"));
    expect(driver.indexOf('refuseUnlikelyIdNumber(')).toBeLessThan(driver.indexOf('this.accounts.signUpDriver('));
    const fleet = readFileSync(join(__dirname, 'fleet-signup.controller.ts'), 'utf8');
    const asked = fleet.indexOf('refuseUnlikelyIdNumber(dto.ownerNationalId');
    expect(asked).toBeGreaterThan(0);
    expect(asked).toBeLessThan(fleet.indexOf('this.managers.register('));
  });
});
