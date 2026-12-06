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
import { GlosEvent } from '../../foundation/events/glos-events';
import { GlosError } from '../../foundation/http/glos-error';
import { RenewedIdService } from './renewed-id.service';
import type { IdDisputeService } from './id-dispute.service';

/**
 * 2026-12-05 — "THIS IS NOT ME", A BADGE PHOTO TAKEN OFF OR PUT BACK BY STAFF, AND A RENEWED CARD'S NUMBER READ BY TWO MEMBERS
 * OF STAFF (the owner: "build in the order as recommended", the fourth of the five).
 */
describe('a badge photo said not to be the driver, taken off or put back, and a renewed card read by two', () => {
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  // A Dutch citizen service number (passes the eleven-test): never kept, never compared.
  const BSN = '123456782';
  const AMINA = { name: 'Amina', key: 'rk-amina' };
  const BRIAN = { name: 'Brian', key: 'rk-brian' };
  const OFFICE = 'did:glos:office-polder';

  let drivers: DriverService;
  let managers: FleetManagerService;
  let media: MediaService;
  let vault: IdentityVault;
  let events: EventBus;
  let renewed: RenewedIdService;
  let alive: Set<string>;
  let told: Array<{ type: string; payload: Record<string, unknown> }>;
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
    managers = moduleRef.get(FleetManagerService);
    media = moduleRef.get(MediaService);
    vault = moduleRef.get(IdentityVault);
    events = moduleRef.get(EventBus);
    alive = new Set();
    renewed = new RenewedIdService(drivers, { aliveAbout: (did: string) => alive.has(did) } as unknown as IdDisputeService, events);
    told = [];
    for (const type of [GlosEvent.Pudo.DriverBadgePhotoDisputed, GlosEvent.Pudo.DriverBadgePhotoTakenOff, GlosEvent.Pudo.DriverBadgePhotoPutBack, GlosEvent.Pudo.DriverIdRenewed]) {
      events.subscribe(type, (e) => void told.push({ type, payload: e.payload as Record<string, unknown> }));
    }
  });

  const refusal = (f: () => unknown): GlosError => {
    try {
      f();
    } catch (e) {
      if (e instanceof GlosError) return e;
      throw e;
    }
    throw new Error('expected a refusal');
  };
  const phone = (country: 'NL' | 'KE'): string => {
    seq += 1;
    return country === 'NL' ? `+316${String(10_000_000 + seq).slice(-8)}` : `+2547${String(10_000_000 + seq).slice(-8)}`;
  };
  /** A rider in Kenya, on record with this number; with `office`, their fleet's driver. */
  const rider = (nationalId: string, office?: string) => {
    const d = drivers.register({ displayName: `Otieno ${seq}`, fullName: 'Otieno Odhiambo', nationalId, mobile: phone('KE'), licenceClasses: ['bike'], jurisdiction: 'KE' } as never);
    if (office) drivers.get(d.did).managerDid = office;
    return d;
  };
  const face = (owner: string) => media.upload({ ownerDid: owner, kind: 'avatar', dataUrl: PNG, thumbDataUrl: PNG }).mediaId;
  const idPhoto = (owner: string) => media.upload({ ownerDid: owner, kind: 'kyc_id', dataUrl: PNG }).mediaId;
  /** The photo counters show, uploaded by `owner` (their office, or the courier) and compared with their ID by staff. */
  const shows = (did: string, owner: string) => {
    const photoRef = face(owner);
    drivers.get(did).portrait = { photoRef, addedAt: '2026-12-01T09:00:00.000Z', checkedAt: '2026-12-01T10:00:00.000Z', checkedBy: 'Amina' };
    return photoRef;
  };
  /** A new badge photo waiting on staff, with a photo of the ID, sent at this time. */
  const waits = (did: string, sentAt = new Date().toISOString()) => {
    drivers.get(did).portraitSent = { photoRef: face(did), idPhotoRef: idPhoto(did), sentAt, sentBy: 'driver', senderDid: did };
    return drivers.get(did).portraitSent!;
  };
  const governmentIdOf = (did: string) => vault.reveal(drivers.get(did).vaultRef!, { purpose: 'test', requesterDid: did }).governmentId;

  describe('“This is not me”', () => {
    it('takes the photo counters show off every counter at once, keeps it for staff, and tells their office', () => {
      const d = rider('KE-10001', OFFICE);
      expect(refusal(() => drivers.disputeBadgePhoto(d.did))).toMatchObject({ code: 'INVALID_STATE', message: expect.stringMatching(/no badge photo of you: there is nothing to take off/) });
      const photo = shows(d.did, OFFICE);
      const at = Date.parse('2026-12-05T08:00:00.000Z');
      const after = drivers.disputeBadgePhoto(d.did, at);
      // Off every counter: no photo shown. Kept, with when it was shown, checked and said.
      expect(after.portrait).toBeUndefined();
      expect(after.portraitDisputed).toEqual({ photoRef: photo, addedAt: '2026-12-01T09:00:00.000Z', checkedAt: '2026-12-01T10:00:00.000Z', checkedBy: 'Amina', saidAt: '2026-12-05T08:00:00.000Z' });
      expect(drivers.get(d.did).portrait).toBeUndefined();
      expect(media.get(photo)).toBeDefined();
      expect(told).toEqual([{ type: GlosEvent.Pudo.DriverBadgePhotoDisputed, payload: { did: d.did, name: d.displayName, managerDid: OFFICE } }]);
      // Said again: there is nothing on the counters to take off.
      expect(refusal(() => drivers.disputeBadgePhoto(d.did))).toMatchObject({ code: 'INVALID_STATE' });
    });

    it('a courier’s says no office; staff see who said it, oldest first', () => {
      const later = rider('KE-10002');
      const sooner = rider('KE-10003');
      shows(later.did, later.did);
      shows(sooner.did, sooner.did);
      drivers.disputeBadgePhoto(later.did, Date.parse('2026-12-05T09:00:00.000Z'));
      drivers.disputeBadgePhoto(sooner.did, Date.parse('2026-12-05T07:00:00.000Z'));
      expect(told.map((t) => t.payload)).toEqual([
        { did: later.did, name: later.displayName },
        { did: sooner.did, name: sooner.displayName },
      ]);
      expect(drivers.badgePhotoDisputes().map((x) => x.did)).toEqual([sooner.did, later.did]);
    });
  });

  describe('taken off by staff', () => {
    it('needs a photo and a reason; then deletes it, whoever uploaded it, and tells the driver and their office why', () => {
      const d = rider('KE-10011', OFFICE);
      expect(refusal(() => drivers.takeOffBadgePhoto(d.did, 'Not them'))).toMatchObject({ code: 'INVALID_STATE', message: expect.stringMatching(/no badge photo of this driver/) });
      const photo = shows(d.did, OFFICE);
      drivers.disputeBadgePhoto(d.did);
      told.length = 0;
      expect(refusal(() => drivers.takeOffBadgePhoto(d.did, '   '))).toMatchObject({ code: 'REASON_REQUIRED', message: expect.stringMatching(/Say why the photo is taken off/) });
      // Refused, nothing changed.
      expect(drivers.get(d.did).portraitDisputed?.photoRef).toBe(photo);
      expect(media.get(photo)).toBeDefined();
      const after = drivers.takeOffBadgePhoto(d.did, '  We called the driver: it is somebody else.  ', 'Brian', Date.parse('2026-12-05T11:00:00.000Z'));
      expect(media.get(photo)).toBeUndefined();
      expect(after.portraitDisputed).toBeUndefined();
      expect(after.portrait).toBeUndefined();
      expect(after.portraitTakenOff).toEqual({ reason: 'We called the driver: it is somebody else.', at: '2026-12-05T11:00:00.000Z', by: 'Brian' });
      expect(told).toEqual([{ type: GlosEvent.Pudo.DriverBadgePhotoTakenOff, payload: { did: d.did, name: d.displayName, reason: 'We called the driver: it is somebody else.', disputed: true, managerDid: OFFICE } }]);
      // Nothing left to take off.
      expect(refusal(() => drivers.takeOffBadgePhoto(d.did, 'Again'))).toMatchObject({ code: 'INVALID_STATE' });
    });

    it('takes off a photo counters show that nobody disputed, a courier’s own, and says it was not disputed', () => {
      const d = rider('KE-10012');
      const photo = shows(d.did, d.did);
      drivers.takeOffBadgePhoto(d.did, 'A photo of a poster, not a face.');
      expect(media.get(photo)).toBeUndefined();
      expect(drivers.get(d.did).portrait).toBeUndefined();
      expect(drivers.get(d.did).portraitTakenOff?.by).toBeUndefined();
      expect(told).toEqual([{ type: GlosEvent.Pudo.DriverBadgePhotoTakenOff, payload: { did: d.did, name: d.displayName, reason: 'A photo of a poster, not a face.', disputed: false } }]);
    });

    it('a new photo sent answers why the last was taken off', () => {
      const d = rider('KE-10013');
      shows(d.did, d.did);
      drivers.takeOffBadgePhoto(d.did, 'Blurred.');
      drivers.sendBadgePhoto(d.did, { photoRef: face(d.did), idPhotoRef: idPhoto(d.did) }, { did: d.did, as: 'driver' });
      expect(drivers.get(d.did).portraitTakenOff).toBeUndefined();
      expect(drivers.get(d.did).portraitSent).toBeDefined();
    });
  });

  describe('put back by staff', () => {
    it('only a photo said not to be them, with a reason; shown again, kept, and not taken off again by the driver', () => {
      const d = rider('KE-10021', OFFICE);
      const photo = shows(d.did, OFFICE);
      expect(refusal(() => drivers.putBackBadgePhoto(d.did, 'It is them'))).toMatchObject({ code: 'INVALID_STATE', message: expect.stringMatching(/has not said a badge photo is not them/) });
      drivers.disputeBadgePhoto(d.did);
      told.length = 0;
      expect(refusal(() => drivers.putBackBadgePhoto(d.did, ''))).toMatchObject({ code: 'REASON_REQUIRED', message: expect.stringMatching(/Say why the photo is put back/) });
      expect(drivers.get(d.did).portrait).toBeUndefined();
      const after = drivers.putBackBadgePhoto(d.did, 'Their office says it is them, taken last month.', 'Amina', Date.parse('2026-12-05T12:00:00.000Z'));
      expect(after.portrait).toEqual({
        photoRef: photo,
        addedAt: '2026-12-01T09:00:00.000Z',
        checkedAt: '2026-12-01T10:00:00.000Z',
        checkedBy: 'Amina',
        upheld: { reason: 'Their office says it is them, taken last month.', at: '2026-12-05T12:00:00.000Z', by: 'Amina' },
      });
      expect(after.portraitDisputed).toBeUndefined();
      expect(media.get(photo)).toBeDefined();
      expect(told).toEqual([{ type: GlosEvent.Pudo.DriverBadgePhotoPutBack, payload: { did: d.did, name: d.displayName, reason: 'Their office says it is them, taken last month.', managerDid: OFFICE } }]);
      // The driver who still says so writes to us: “This is not me” no longer takes this one off.
      expect(refusal(() => drivers.disputeBadgePhoto(d.did))).toMatchObject({ code: 'INVALID_STATE', message: expect.stringMatching(/looked at this photo after you said it is not you, and kept it/) });
      expect(drivers.get(d.did).portrait?.photoRef).toBe(photo);
      // Staff may still take it off.
      drivers.takeOffBadgePhoto(d.did, 'The driver wrote to us with their ID.');
      expect(media.get(photo)).toBeUndefined();
    });
  });

  describe('a new photo compared with the ID, and an account closed', () => {
    it('a photo accepted deletes the one said not to be them and settles what was said', () => {
      const d = rider('KE-10031', OFFICE);
      const disputedPhoto = shows(d.did, OFFICE);
      drivers.disputeBadgePhoto(d.did);
      drivers.get(d.did).portraitTakenOff = { reason: 'Old.', at: '2026-12-04T10:00:00.000Z' };
      const sent = waits(d.did);
      drivers.decideBadgePhoto(d.did, { accepted: true, idNumber: 'KE-10031' }, 'Brian');
      expect(media.get(disputedPhoto)).toBeUndefined();
      expect(drivers.get(d.did).portrait?.photoRef).toBe(sent.photoRef);
      expect(drivers.get(d.did).portraitDisputed).toBeUndefined();
      expect(drivers.get(d.did).portraitTakenOff).toBeUndefined();
    });

    it('a photo sent back leaves the one said not to be them for staff', () => {
      const d = rider('KE-10032', OFFICE);
      const disputedPhoto = shows(d.did, OFFICE);
      drivers.disputeBadgePhoto(d.did);
      waits(d.did);
      drivers.decideBadgePhoto(d.did, { accepted: false, reason: 'Two different people.' }, 'Brian');
      expect(drivers.get(d.did).portraitDisputed?.photoRef).toBe(disputedPhoto);
      expect(media.get(disputedPhoto)).toBeDefined();
    });

    it('closing the account deletes the photo said not to be them, and nothing of theirs waits on staff', () => {
      const d = rider('KE-10033', OFFICE);
      const disputedPhoto = shows(d.did, OFFICE);
      drivers.disputeBadgePhoto(d.did);
      waits(d.did);
      drivers.forgetOwner(d.did);
      expect(media.get(disputedPhoto)).toBeUndefined();
      expect(drivers.get(d.did).portraitDisputed).toBeUndefined();
      expect(drivers.get(d.did).portraitSent).toBeUndefined();
      expect(drivers.badgePhotoDisputes()).toEqual([]);
      expect(drivers.badgePhotoQueue().map((x) => x.did)).not.toContain(d.did);
    });
  });

  describe('a renewed card’s number, read by two members of staff', () => {
    it('is read only off a photo of the ID waiting, as a number that is new, nobody else’s and not under dispute', () => {
      const d = rider('KE-20001');
      const other = rider('KE-20002');
      expect(refusal(() => renewed.read(d.did, 'KE-29999', AMINA))).toMatchObject({ code: 'INVALID_STATE', message: expect.stringMatching(/none is waiting for this driver/) });
      waits(d.did);
      expect(refusal(() => renewed.read(d.did, '  ', AMINA))).toMatchObject({ code: 'FIELD_REQUIRED', params: { field: 'idNumber' } });
      expect(refusal(() => renewed.read(d.did, 'KE-20001', AMINA))).toMatchObject({ code: 'INVALID_STATE', message: expect.stringMatching(/already the number on record/) });
      expect(refusal(() => renewed.read(d.did, 'KE-20002', AMINA))).toMatchObject({ code: 'DUPLICATE', params: { field: 'idNumber', register: 'driver' } });
      expect(drivers.nationalIdHolderOfKey(drivers.nationalIdKey('KE-20002'))).toBe(other.did);
      alive.add(d.did);
      expect(refusal(() => renewed.read(d.did, 'KE-29999', AMINA))).toMatchObject({ code: 'INVALID_STATE', message: expect.stringMatching(/ID dispute about this driver’s number is open/) });
      alive.delete(d.did);
      expect(renewed.waitingFor(d.did)).toBeUndefined();
      expect(renewed.waiting()).toEqual([]);
    });

    it('a Dutch BSN is refused before anything is kept; a foreign card’s nine digits, once said so, are read', () => {
      const d = drivers.register({ displayName: 'Daan', fullName: 'Daan de Vries', nationalId: 'NP2222222', mobile: phone('NL'), licenceClasses: ['bike'], jurisdiction: 'NL' } as never);
      waits(d.did);
      expect(refusal(() => renewed.read(d.did, BSN, AMINA))).toMatchObject({ code: 'INVALID_INPUT', params: { field: 'idNumber', bsn: true } });
      expect(renewed.waitingFor(d.did)).toBeUndefined();
      expect(renewed.read(d.did, BSN, AMINA, { foreignDocument: true }).first).toEqual(AMINA);
    });

    it('records nothing alone; a second, different member of staff typing the same number puts it on record in place of the old', () => {
      const d = rider('KE-20011');
      const sent = waits(d.did);
      const reading = renewed.read(d.did, 'KE-20999', AMINA, {}, Date.parse('2026-12-05T13:00:00.000Z'));
      expect(reading).toMatchObject({ did: d.did, photoSentAt: sent.sentAt, at: '2026-12-05T13:00:00.000Z', first: AMINA });
      // The number typed is never kept: the key it would be held under.
      expect(JSON.stringify(reading)).not.toContain('KE-20999');
      expect(renewed.waitingFor(d.did)).toEqual(reading);
      expect(renewed.waiting()).toEqual([reading]);
      // Nothing on record yet: the old number is still theirs, the new one nobody's.
      expect(governmentIdOf(d.did)).toBe('KE-20011');
      expect(drivers.nationalIdHolderOfKey(drivers.nationalIdKey('KE-20999'))).toBeUndefined();
      // Not by the same person again, not under another session of theirs.
      expect(refusal(() => renewed.confirm(d.did, 'KE-20999', AMINA))).toMatchObject({ code: 'FORBIDDEN', message: expect.stringMatching(/read this number yourself/) });
      // Somebody else reading another number: said so, and the first reading still waits.
      expect(refusal(() => renewed.confirm(d.did, 'KE-20998', BRIAN))).toMatchObject({ code: 'INVALID_INPUT', params: { field: 'idNumber', differs: true } });
      expect(renewed.waitingFor(d.did)).toEqual(reading);
      expect(told).toEqual([]);
      renewed.confirm(d.did, 'KE-20999', BRIAN);
      expect(governmentIdOf(d.did)).toBe('KE-20999');
      expect(drivers.nationalIdHolderOfKey(drivers.nationalIdKey('KE-20999'))).toBe(d.did);
      // The old card's number is let go: nobody holds it any more.
      expect(drivers.nationalIdHolderOfKey(drivers.nationalIdKey('KE-20011'))).toBeUndefined();
      expect(renewed.waitingFor(d.did)).toBeUndefined();
      expect(told).toEqual([{ type: GlosEvent.Pudo.DriverIdRenewed, payload: { did: d.did, name: d.displayName } }]);
      // The photo can now be accepted with the renewed card's number.
      drivers.decideBadgePhoto(d.did, { accepted: true, idNumber: 'KE-20999' }, 'Brian');
      expect(drivers.get(d.did).portrait?.photoRef).toBe(sent.photoRef);
    });

    it('anybody may put their own reading in its place, and the check is then somebody else’s', () => {
      const d = rider('KE-20021');
      waits(d.did);
      renewed.read(d.did, 'KE-20997', AMINA);
      // Brian is sure of another number: his reading in place of Amina's.
      expect(renewed.read(d.did, 'KE-20996', BRIAN).first).toEqual(BRIAN);
      expect(refusal(() => renewed.confirm(d.did, 'KE-20996', BRIAN))).toMatchObject({ code: 'FORBIDDEN' });
      renewed.confirm(d.did, 'KE-20996', AMINA);
      expect(governmentIdOf(d.did)).toBe('KE-20996');
    });

    it('lapses with the photo it was read from: another sent, or the photo decided', () => {
      const d = rider('KE-20031');
      waits(d.did, '2026-12-05T08:00:00.000Z');
      renewed.read(d.did, 'KE-20995', AMINA);
      waits(d.did, '2026-12-05T09:00:00.000Z');
      expect(renewed.waitingFor(d.did)).toBeUndefined();
      expect(renewed.waiting()).toEqual([]);
      expect(refusal(() => renewed.confirm(d.did, 'KE-20995', BRIAN))).toMatchObject({ code: 'INVALID_STATE', message: expect.stringMatching(/No renewed card’s number waits/) });
      // The lapsed reading is gone: reading again starts over.
      renewed.read(d.did, 'KE-20995', AMINA);
      drivers.decideBadgePhoto(d.did, { accepted: false, reason: 'Blurred.' }, 'Brian');
      expect(renewed.waitingFor(d.did)).toBeUndefined();
      expect(governmentIdOf(d.did)).toBe('KE-20031');
    });

    it('an ID dispute opened after the first reading stops the second', () => {
      const d = rider('KE-20041');
      waits(d.did);
      renewed.read(d.did, 'KE-20994', AMINA);
      alive.add(d.did);
      expect(refusal(() => renewed.confirm(d.did, 'KE-20994', BRIAN))).toMatchObject({ code: 'INVALID_STATE', message: expect.stringMatching(/ID dispute/) });
      expect(governmentIdOf(d.did)).toBe('KE-20041');
    });

    it('a number somebody registered with after the first reading is refused at the second', () => {
      const d = rider('KE-20051');
      waits(d.did);
      renewed.read(d.did, 'KE-20993', AMINA);
      rider('KE-20993');
      expect(refusal(() => renewed.confirm(d.did, 'KE-20993', BRIAN))).toMatchObject({ code: 'DUPLICATE' });
      expect(governmentIdOf(d.did)).toBe('KE-20051');
    });
  });

  /**
   * 2026-12-06 — THE NUMBER ON A DRIVER'S CARD, CHECKED AT A COUNTER THAT HAS NO BADGE PHOTO TO COMPARE (the owner: "we can ask
   * the number on the id document for dutch nationals"): whether it is the number on record, and nothing else.
   */
  describe('the number on the card, checked at a counter with no badge photo', () => {
    it('says whether it is the number they signed up with, typed as people type it, and keeps nothing of it', () => {
      const d = rider('KE-30001');
      const other = rider('KE-30002');
      expect(drivers.numberOnCardMatches(d.did, 'KE-30001')).toBe(true);
      expect(drivers.numberOnCardMatches(d.did, ' ke 30001 ')).toBe(true);
      expect(drivers.numberOnCardMatches(d.did, 'KE-30002')).toBe(false);
      expect(drivers.numberOnCardMatches(d.did, 'KE-39999')).toBe(false);
      expect(drivers.numberOnCardMatches(other.did, 'KE-30002')).toBe(true);
      // Nothing kept: a number checked is held by nobody afterwards; the vault and the register are as they were.
      expect(drivers.nationalIdHolderOfKey(drivers.nationalIdKey('KE-39999'))).toBeUndefined();
      expect(governmentIdOf(d.did)).toBe('KE-30001');
      expect(told).toEqual([]);
      // No number: said, in the field's name.
      expect(refusal(() => drivers.numberOnCardMatches(d.did, '  '))).toMatchObject({ code: 'FIELD_REQUIRED', params: { field: 'idNumber' } });
      expect(refusal(() => drivers.numberOnCardMatches(d.did, undefined))).toMatchObject({ code: 'FIELD_REQUIRED', message: expect.stringMatching(/Type the number on the driver’s ID card or passport/) });
    });

    it('in the Netherlands: the card’s own number; a BSN refused before it is compared; nine digits from another country, once said so', () => {
      const d = drivers.register({ displayName: 'Sanne', fullName: 'Sanne Bakker', nationalId: 'NP3333333', mobile: phone('NL'), licenceClasses: ['bike'], jurisdiction: 'NL' } as never);
      expect(drivers.numberOnCardMatches(d.did, 'np3333333')).toBe(true);
      expect(refusal(() => drivers.numberOnCardMatches(d.did, BSN))).toMatchObject({ code: 'INVALID_INPUT', params: { field: 'idNumber', bsn: true } });
      expect(refusal(() => drivers.numberOnCardMatches(d.did, '1234.56.782'))).toMatchObject({ params: { bsn: true } });
      expect(drivers.numberOnCardMatches(d.did, BSN, { foreignDocument: true })).toBe(false);
      // A driver in Kenya: nine digits are a number like any other.
      const k = rider('123456782');
      expect(drivers.numberOnCardMatches(k.did, BSN)).toBe(true);
    });
  });

  /**
   * 2026-12-06 — WHO STAFF CALL ABOUT A BADGE PHOTO A DRIVER SAID IS NOT THEM (the owner: "fixthe recommended weaknesses", the
   * third of the five): the number behind the console's call button.
   */
  describe('the call button on a badge photo said not to be the driver', () => {
    const receipts = (vaultRef: string) => vault.getAccessLog().filter((r) => r.vaultRef === vaultRef);

    it('rings a courier themselves, their phone revealed from the vault with a receipt naming who asked; only while their word waits', () => {
      const d = rider('KE-40001');
      const mobile = vault.reveal(drivers.get(d.did).vaultRef!, { purpose: 'test', requesterDid: d.did }).phone;
      // Nothing said yet: nobody to call about it, and nothing revealed.
      const before = receipts(drivers.get(d.did).vaultRef!).length;
      expect(refusal(() => drivers.badgePhotoReach(d.did, 'operator:opr_amina'))).toMatchObject({ code: 'INVALID_STATE', message: expect.stringMatching(/Nothing about this driver waits for staff: no badge photo after “This is not me”, no ID numbers that were not theirs, and they are not stopped/) });
      expect(receipts(drivers.get(d.did).vaultRef!).length).toBe(before);
      shows(d.did, d.did);
      expect(refusal(() => drivers.badgePhotoReach(d.did, 'operator:opr_amina'))).toMatchObject({ code: 'INVALID_STATE' });
      drivers.disputeBadgePhoto(d.did);
      expect(drivers.badgePhotoReach(d.did, 'operator:opr_amina')).toEqual({ who: 'driver', held: true, phone: mobile });
      // Each look is receipted against the member of staff, for this purpose.
      expect(receipts(drivers.get(d.did).vaultRef!).slice(before)).toEqual(expect.arrayContaining([expect.objectContaining({ purpose: 'badge-photo-dispute', requesterDid: 'operator:opr_amina' })]));
      expect(receipts(drivers.get(d.did).vaultRef!).filter((r) => r.purpose === 'badge-photo-dispute')).toHaveLength(1);
      // Decided: put back, nothing waits, and nobody is called about it any more.
      drivers.putBackBadgePhoto(d.did, 'We called them: it is them.', 'Amina');
      expect(refusal(() => drivers.badgePhotoReach(d.did, 'operator:opr_amina'))).toMatchObject({ code: 'INVALID_STATE' });
      expect(receipts(drivers.get(d.did).vaultRef!).filter((r) => r.purpose === 'badge-photo-dispute')).toHaveLength(1);
    });

    it('a courier whose record is gone, or holds no phone, is an answer: nobody to call', () => {
      const d = rider('KE-40002');
      shows(d.did, d.did);
      drivers.disputeBadgePhoto(d.did);
      const ref = drivers.get(d.did).vaultRef!;
      vault.update(ref, { fullName: 'Otieno Odhiambo', governmentId: 'KE-40002' });
      expect(drivers.badgePhotoReach(d.did, 'operator:opr_amina')).toEqual({ who: 'driver', held: false });
      vault.forget(ref, { purpose: 'test', requesterDid: d.did });
      expect(drivers.badgePhotoReach(d.did, 'operator:opr_amina')).toEqual({ who: 'driver', held: false });
    });

    it('rings a fleet’s driver through their office, never the driver’s own phone; an office with no number, or none on record, is nobody to call', () => {
      const m = managers.register({ companyName: 'Reach Haulage', contactPhone: '+254800770010', ownerFullName: 'O O', ownerNationalId: 'MGR-RCH-1', location: { lat: -1.2, lng: 36.8 }, requirements: { businessRegistrationNo: 'BRN-RCH-1', transportOperatorLicence: 'TOL-RCH-1', taxId: 'TAX-RCH-1' } });
      const d = rider('KE-40003', m.did);
      shows(d.did, m.did);
      drivers.disputeBadgePhoto(d.did);
      const before = receipts(drivers.get(d.did).vaultRef!).length;
      expect(drivers.badgePhotoReach(d.did, 'operator:opr_amina')).toEqual({ who: 'office', held: true, phone: '+254800770010' });
      // The driver's own record is not opened for a fleet's driver.
      expect(receipts(drivers.get(d.did).vaultRef!).length).toBe(before);
      // The office's account closed: no number left to ring.
      managers.get(m.did).contactPhone = '';
      expect(drivers.badgePhotoReach(d.did, 'operator:opr_amina')).toEqual({ who: 'office', held: false });
      // An office we hold no record of.
      const e = rider('KE-40004', OFFICE);
      shows(e.did, OFFICE);
      drivers.disputeBadgePhoto(e.did);
      expect(drivers.badgePhotoReach(e.did, 'operator:opr_amina')).toEqual({ who: 'office', held: false });
    });

    // 2026-12-06 — the owner: "fix as recommended", the fourth: the same call while ID numbers that were not theirs wait.
    it('rings the driver, or their office, while ID numbers that were not theirs wait — a courier’s look receipted for that; not once looked into', () => {
      const SHOP = { did: 'did:glos:shop-reach', name: 'Reach Shop' };
      const t0 = Date.parse('2026-12-06T08:00:00.000Z');
      const d = rider('KE-40005');
      const ref = drivers.get(d.did).vaultRef!;
      const mobile = vault.reveal(ref, { purpose: 'test', requesterDid: d.did }).phone!;
      for (let i = 0; i < 2; i += 1) drivers.checkNumberOnCard(d.did, `KE-4500${i}`, {}, SHOP, t0 + i * 1000);
      // Two in a day: nothing waits for staff yet, nothing revealed.
      const before = receipts(ref).length;
      expect(refusal(() => drivers.badgePhotoReach(d.did, 'operator:opr_amina'))).toMatchObject({ code: 'INVALID_STATE' });
      drivers.checkNumberOnCard(d.did, 'KE-45002', {}, SHOP, t0 + 2000);
      expect(drivers.badgePhotoReach(d.did, 'operator:opr_amina', 'Amina')).toEqual({ who: 'driver', held: true, phone: mobile });
      // Receipted against the member of staff, for this purpose; a step in the history by their name, never the number.
      expect(receipts(ref).slice(before)).toEqual([expect.objectContaining({ purpose: 'badge-id-misses', requesterDid: 'operator:opr_amina' })]);
      expect(drivers.badgePhotoHistory(d.did)[0]).toEqual({ act: 'called', at: expect.any(String), who: 'staff', by: 'Amina', reach: 'driver' });
      expect(JSON.stringify(drivers.badgePhotoHistory(d.did))).not.toContain(mobile);
      // Looked into: nothing waits, and nobody is called about it any more.
      drivers.idMissesSeen(d.did, 'Called them: their card was renewed.', 'Amina');
      expect(refusal(() => drivers.badgePhotoReach(d.did, 'operator:opr_amina'))).toMatchObject({ code: 'INVALID_STATE' });
      expect(receipts(ref).length).toBe(before + 1);
      // A fleet's driver: their office is rung, and the driver's own record is not opened.
      const m = managers.register({ companyName: 'Reach Misses Haulage', contactPhone: '+254800770020', ownerFullName: 'O O', ownerNationalId: 'MGR-RCH-2', location: { lat: -1.2, lng: 36.8 }, requirements: { businessRegistrationNo: 'BRN-RCH-2', transportOperatorLicence: 'TOL-RCH-2', taxId: 'TAX-RCH-2' } });
      const e = rider('KE-40006', m.did);
      for (let i = 0; i < 3; i += 1) drivers.checkNumberOnCard(e.did, `KE-4600${i}`, {}, SHOP, t0 + i * 1000);
      const officeBefore = receipts(drivers.get(e.did).vaultRef!).length;
      expect(drivers.badgePhotoReach(e.did, 'operator:opr_amina')).toEqual({ who: 'office', held: true, phone: '+254800770020' });
      expect(receipts(drivers.get(e.did).vaultRef!).length).toBe(officeBefore);
    });
  });

  /**
   * 2026-12-06 — A DRIVER'S BADGE PHOTO HISTORY (the owner: "fixthe recommended weaknesses", the fifth of the five): what was
   * done to it, when, by whom and why, for staff alone; never a number, never a photo.
   */
  describe('the history of a driver’s badge photo', () => {
    const at = (iso: string) => Date.parse(iso);

    it('each act is a step, newest first, with who did it and why; never a number, a phone or a photo', () => {
      const d = rider('KE-50001');
      const mobile = vault.reveal(drivers.get(d.did).vaultRef!, { purpose: 'test', requesterDid: d.did }).phone as string;
      expect(drivers.badgePhotoHistory(d.did)).toEqual([]);
      const photoRef = face(d.did);
      const idPhotoRef = idPhoto(d.did);
      drivers.sendBadgePhoto(d.did, { photoRef, idPhotoRef }, { did: d.did, as: 'driver' }, at('2026-12-06T08:00:00.000Z'));
      drivers.decideBadgePhoto(d.did, { accepted: true, idNumber: 'KE-50001' }, 'Amina', at('2026-12-06T09:00:00.000Z'));
      drivers.disputeBadgePhoto(d.did, at('2026-12-06T10:00:00.000Z'));
      drivers.badgePhotoReach(d.did, 'operator:opr_brian', 'Brian');
      drivers.putBackBadgePhoto(d.did, 'We called them: it is them.', 'Brian', at('2026-12-06T11:00:00.000Z'));
      drivers.takeOffBadgePhoto(d.did, 'Their office wrote: it is an old photo.', 'Amina', at('2026-12-06T12:00:00.000Z'));
      const steps = drivers.badgePhotoHistory(d.did);
      expect(steps).toEqual([
        { act: 'takenOff', at: '2026-12-06T12:00:00.000Z', who: 'staff', by: 'Amina', reason: 'Their office wrote: it is an old photo.' },
        { act: 'putBack', at: '2026-12-06T11:00:00.000Z', who: 'staff', by: 'Brian', reason: 'We called them: it is them.' },
        { act: 'called', at: expect.any(String), who: 'staff', by: 'Brian', reach: 'driver' },
        { act: 'notMe', at: '2026-12-06T10:00:00.000Z', who: 'driver' },
        { act: 'accepted', at: '2026-12-06T09:00:00.000Z', who: 'staff', by: 'Amina' },
        { act: 'sent', at: '2026-12-06T08:00:00.000Z', who: 'driver' },
      ]);
      // Never the number read off the ID, the phone handed to the call button, or a photo.
      const said = JSON.stringify(steps);
      for (const kept of ['KE-50001', mobile, mobile.slice(1), photoRef, idPhotoRef]) expect(said).not.toContain(kept);
      // A copy: what a reader does with it changes nothing kept.
      steps.pop();
      expect(drivers.badgePhotoHistory(d.did)).toHaveLength(6);
    });

    it('an office’s photo sent back says the office and why; one taken off after “This is not me” says so', () => {
      const m = managers.register({ companyName: 'History Haulage', contactPhone: '+254800770020', ownerFullName: 'O O', ownerNationalId: 'MGR-HIS-1', location: { lat: -1.2, lng: 36.8 }, requirements: { businessRegistrationNo: 'BRN-HIS-1', transportOperatorLicence: 'TOL-HIS-1', taxId: 'TAX-HIS-1' } });
      const d = rider('KE-50002', m.did);
      drivers.sendBadgePhoto(d.did, { photoRef: face(m.did), idPhotoRef: idPhoto(m.did) }, { did: m.did, as: 'office', name: 'History Haulage' }, at('2026-12-06T08:00:00.000Z'));
      drivers.decideBadgePhoto(d.did, { accepted: false, reason: 'Two different people.' }, 'Brian', at('2026-12-06T09:00:00.000Z'));
      shows(d.did, m.did);
      drivers.disputeBadgePhoto(d.did, at('2026-12-06T10:00:00.000Z'));
      drivers.badgePhotoReach(d.did, 'operator:opr_amina', 'Amina');
      drivers.takeOffBadgePhoto(d.did, 'We called their office: it is somebody else.', 'Amina', at('2026-12-06T11:00:00.000Z'));
      expect(drivers.badgePhotoHistory(d.did)).toEqual([
        { act: 'takenOff', at: '2026-12-06T11:00:00.000Z', who: 'staff', by: 'Amina', reason: 'We called their office: it is somebody else.', disputed: true },
        { act: 'called', at: expect.any(String), who: 'staff', by: 'Amina', reach: 'office' },
        { act: 'notMe', at: '2026-12-06T10:00:00.000Z', who: 'driver' },
        { act: 'sentBack', at: '2026-12-06T09:00:00.000Z', who: 'staff', by: 'Brian', reason: 'Two different people.' },
        { act: 'sent', at: '2026-12-06T08:00:00.000Z', who: 'office', by: 'History Haulage' },
      ]);
      expect(JSON.stringify(drivers.badgePhotoHistory(d.did))).not.toContain('+254800770020');
    });

    it('a number looked up is a step only when one was handed out; a refused act is no step', () => {
      const d = rider('KE-50003');
      shows(d.did, d.did);
      // Refused: nothing waits to be called about, nothing to put back, no reason: no step.
      expect(refusal(() => drivers.badgePhotoReach(d.did, 'operator:opr_amina', 'Amina'))).toMatchObject({ code: 'INVALID_STATE' });
      expect(refusal(() => drivers.putBackBadgePhoto(d.did, 'It is them.', 'Amina'))).toMatchObject({ code: 'INVALID_STATE' });
      expect(refusal(() => drivers.takeOffBadgePhoto(d.did, '  ', 'Amina'))).toMatchObject({ code: 'REASON_REQUIRED' });
      expect(drivers.badgePhotoHistory(d.did)).toEqual([]);
      drivers.disputeBadgePhoto(d.did);
      // The record holds no phone: nothing handed out, nothing written.
      vault.update(drivers.get(d.did).vaultRef!, { fullName: 'Otieno Odhiambo', governmentId: 'KE-50003' });
      expect(drivers.badgePhotoReach(d.did, 'operator:opr_amina', 'Amina')).toEqual({ who: 'driver', held: false });
      expect(drivers.badgePhotoHistory(d.did).map((s) => s.act)).toEqual(['notMe']);
      // Asked with no name, the token's own.
      const e = rider('KE-50004');
      shows(e.did, e.did);
      drivers.disputeBadgePhoto(e.did);
      drivers.badgePhotoReach(e.did, 'glos-operator');
      expect(drivers.badgePhotoHistory(e.did)[0]).toMatchObject({ act: 'called', by: 'glos-operator', reach: 'driver' });
    });

    it('a renewed card’s two readings are steps by who read them, never the number; a refused reading is no step', () => {
      const d = rider('KE-50005');
      waits(d.did);
      expect(refusal(() => renewed.read(d.did, 'KE-50005', AMINA))).toMatchObject({ code: 'INVALID_STATE' });
      expect(drivers.badgePhotoHistory(d.did)).toEqual([]);
      renewed.read(d.did, 'KE-50999', AMINA, {}, at('2026-12-06T13:00:00.000Z'));
      expect(refusal(() => renewed.confirm(d.did, 'KE-50998', BRIAN))).toMatchObject({ code: 'INVALID_INPUT' });
      renewed.confirm(d.did, 'KE-50999', BRIAN, {}, at('2026-12-06T14:00:00.000Z'));
      const steps = drivers.badgePhotoHistory(d.did);
      expect(steps).toEqual([
        { act: 'renewedRecorded', at: '2026-12-06T14:00:00.000Z', who: 'staff', by: 'Brian' },
        { act: 'renewedRead', at: '2026-12-06T13:00:00.000Z', who: 'staff', by: 'Amina' },
      ]);
      for (const n of ['KE-50999', 'KE-50998', 'KE-50005']) expect(JSON.stringify(steps)).not.toContain(n);
    });

    it('the face sent with the papers at sign-up is a step', () => {
      const d = drivers.register({ displayName: 'Wanjiku', fullName: 'Wanjiku Muthoni', nationalId: 'KE-50006', mobile: phone('KE'), licenceClasses: ['truck'], licenceNumber: 'L-HIS-6', licenceExpiresAt: '2031-01-01', criminalRecordClear: true, jurisdiction: 'KE' } as never);
      drivers.submitKyc(d.did, { idCopyRef: 'i', licenceCopyRef: 'l' });
      expect(drivers.badgePhotoHistory(d.did)).toEqual([]);
      drivers.get(d.did).status = 'DRAFT';
      drivers.submitKyc(d.did, { idCopyRef: 'i', licenceCopyRef: 'l', photoRef: face(d.did) });
      expect(drivers.badgePhotoHistory(d.did)).toEqual([{ act: 'withPapers', at: expect.any(String) }]);
    });

    it('keeps the latest 200 steps; closing the account deletes them; a driver nobody holds is refused', () => {
      const d = rider('KE-50007');
      const base = at('2026-12-06T00:00:00.000Z');
      for (let i = 0; i < 205; i += 1) drivers.noteBadgePhoto(d.did, { act: 'notMe', who: 'driver' }, base + i * 1000);
      const steps = drivers.badgePhotoHistory(d.did);
      expect(steps).toHaveLength(200);
      expect(steps[0].at).toBe(new Date(base + 204_000).toISOString());
      expect(steps[199].at).toBe(new Date(base + 5_000).toISOString());
      drivers.forgetOwner(d.did);
      expect(drivers.badgePhotoHistory(d.did)).toEqual([]);
      expect(refusal(() => drivers.badgePhotoHistory('did:glos:nobody'))).toMatchObject({ code: 'NOT_FOUND' });
    });
  });

  /**
   * 2026-12-06 — ID NUMBERS TYPED AT COUNTERS THAT WERE NOT THE DRIVER'S (the owner: "fix 3 and 4", the third): counted per
   * driver with where they were typed, never the number; the third in a day tells the driver, their office and staff.
   */
  describe('numbers typed at counters that were not the driver’s', () => {
    const at = (iso: string) => Date.parse(iso);
    const HOUR = 60 * 60 * 1000;
    const SHOP = { did: 'did:glos:shop-mawe', name: 'Mawe Shop' };
    const HUB = { did: 'did:glos:hub-kati', name: 'Kati Hub' };
    const STAFF = { did: 'rk-amina', staff: true };
    const misses = () => told.filter((t) => t.type === GlosEvent.Pudo.DriverIdMisses);
    const caseOf = (did: string) => drivers.badgeIdMissCases().find((c) => c.did === did);
    /** What the server keeps of a driver's misses, as stored: the day and what waits on staff. */
    const stored = (did: string) => JSON.stringify([(drivers as unknown as { idMissDays: Map<string, unknown> }).idMissDays.get(did), (drivers as unknown as { idMissCases: Map<string, unknown> }).idMissCases.get(did)]);

    beforeEach(() => {
      events.subscribe(GlosEvent.Pudo.DriverIdMisses, (e) => void told.push({ type: GlosEvent.Pudo.DriverIdMisses, payload: e.payload as Record<string, unknown> }));
    });

    it('the third in a day tells once: the driver, with where it was typed; a case for staff with how many, since when and where; a step in the history', () => {
      const d = rider('KE-60001');
      const t0 = at('2026-12-06T08:00:00.000Z');
      expect(drivers.checkNumberOnCard(d.did, 'KE-69991', {}, SHOP, t0)).toBe(false);
      expect(drivers.checkNumberOnCard(d.did, 'KE-69992', {}, HUB, t0 + 2 * HOUR)).toBe(false);
      // Two: nobody told, nothing before staff, no step.
      expect(misses()).toEqual([]);
      expect(caseOf(d.did)).toBeUndefined();
      expect(drivers.badgePhotoHistory(d.did)).toEqual([]);
      expect(drivers.checkNumberOnCard(d.did, 'KE-69993', {}, SHOP, t0 + 3 * HOUR)).toBe(false);
      expect(misses()).toEqual([{ type: GlosEvent.Pudo.DriverIdMisses, payload: { did: d.did, name: d.displayName, count: 3, atName: 'Mawe Shop' } }]);
      expect(caseOf(d.did)).toEqual({
        did: d.did,
        count: 3,
        since: '2026-12-06T08:00:00.000Z',
        toldAt: '2026-12-06T11:00:00.000Z',
        places: [
          { at: '2026-12-06T08:00:00.000Z', name: 'Mawe Shop' },
          { at: '2026-12-06T10:00:00.000Z', name: 'Kati Hub' },
          { at: '2026-12-06T11:00:00.000Z', name: 'Mawe Shop' },
        ],
      });
      // The step names each place once, never the time of each or who typed it.
      expect(drivers.badgePhotoHistory(d.did)).toEqual([{ act: 'idMisses', at: '2026-12-06T11:00:00.000Z', count: 3, where: [{ name: 'Mawe Shop' }, { name: 'Kati Hub' }] }]);
      // A fourth in that day: before staff too, but nobody is told twice in a day.
      expect(drivers.checkNumberOnCard(d.did, 'KE-69994', {}, STAFF, t0 + 4 * HOUR)).toBe(false);
      expect(misses()).toHaveLength(1);
      expect(caseOf(d.did)).toMatchObject({ count: 4, toldAt: '2026-12-06T11:00:00.000Z', places: expect.arrayContaining([{ at: '2026-12-06T12:00:00.000Z', staff: true }]) });
      expect(drivers.badgePhotoHistory(d.did)).toHaveLength(1);
      // Never a number typed, nor which counter or person typed it: in what staff see, in the history, or in what is kept.
      const seen = JSON.stringify([drivers.badgeIdMissCases(), drivers.badgePhotoHistory(d.did), misses()]);
      for (const n of ['KE-69991', 'KE-69992', 'KE-69993', 'KE-69994']) {
        expect(seen).not.toContain(n);
        expect(stored(d.did)).not.toContain(n);
      }
      for (const who of [SHOP.did, HUB.did, STAFF.did]) expect(seen).not.toContain(who);
    });

    it('a fleet’s driver: the office is in what is told, and staff’s typing is said as staff', () => {
      const d = rider('KE-60002', OFFICE);
      const t0 = at('2026-12-06T08:00:00.000Z');
      for (let i = 0; i < 3; i += 1) drivers.checkNumberOnCard(d.did, `KE-6888${i}`, {}, STAFF, t0 + i * 1000);
      expect(misses()).toEqual([{ type: GlosEvent.Pudo.DriverIdMisses, payload: { did: d.did, name: d.displayName, count: 3, managerDid: OFFICE, atStaff: true } }]);
      expect(caseOf(d.did)?.places).toEqual([0, 1, 2].map((i) => ({ at: new Date(t0 + i * 1000).toISOString(), staff: true })));
      expect(drivers.badgePhotoHistory(d.did)[0]).toEqual({ act: 'idMisses', at: new Date(t0 + 2000).toISOString(), count: 3, where: [{ staff: true }] });
    });

    it('the right number at the same counter within the hour takes that counter’s misses back; another counter’s, or after the hour, stay', () => {
      const d = rider('KE-60003');
      const t0 = at('2026-12-06T08:00:00.000Z');
      // One of a shop's people typed it wrong twice, then right: slips of the finger.
      const amos = { ...SHOP, by: 'person:amos' };
      drivers.checkNumberOnCard(d.did, 'KE-60300', {}, amos, t0);
      drivers.checkNumberOnCard(d.did, 'KE-60301', {}, amos, t0 + 1000);
      expect(drivers.checkNumberOnCard(d.did, 'KE-60003', {}, amos, t0 + 2000)).toBe(true);
      expect(stored(d.did)).toBe(JSON.stringify([undefined, undefined]));
      // Another of that shop's people: their own slips, not Amos's.
      drivers.checkNumberOnCard(d.did, 'KE-60302', {}, amos, t0 + 3000);
      drivers.checkNumberOnCard(d.did, 'KE-60303', {}, { ...SHOP, by: 'person:zawadi' }, t0 + 4000);
      drivers.checkNumberOnCard(d.did, 'KE-60003', {}, { ...SHOP, by: 'person:zawadi' }, t0 + 5000);
      // Amos's slip, typed more than an hour before his right one, stays; the day holds one.
      drivers.checkNumberOnCard(d.did, 'KE-60003', {}, amos, t0 + 3000 + HOUR + 1);
      drivers.checkNumberOnCard(d.did, 'KE-60304', {}, HUB, t0 + 2 * HOUR);
      expect(misses()).toEqual([]);
      drivers.checkNumberOnCard(d.did, 'KE-60305', {}, HUB, t0 + 2 * HOUR + 1000);
      // Amos's one and the hub's two: three, told.
      expect(misses()).toHaveLength(1);
      expect(caseOf(d.did)?.places.map((p) => p.name)).toEqual(['Mawe Shop', 'Kati Hub', 'Kati Hub']);
      // Once told, the right number takes nothing back.
      drivers.checkNumberOnCard(d.did, 'KE-60003', {}, HUB, t0 + 2 * HOUR + 2000);
      expect(caseOf(d.did)?.count).toBe(3);
      // A place with one sign-in for all its people is the counter itself; a check with no counter takes nothing back.
      const e = rider('KE-60004');
      drivers.checkNumberOnCard(e.did, 'KE-60400', {}, SHOP, t0);
      drivers.checkNumberOnCard(e.did, 'KE-60004', {}, undefined, t0 + 1000);
      drivers.checkNumberOnCard(e.did, 'KE-60401', {}, undefined, t0 + 2000);
      drivers.checkNumberOnCard(e.did, 'KE-60004', {}, SHOP, t0 + 3000);
      drivers.checkNumberOnCard(e.did, 'KE-60402', {}, HUB, t0 + 4000);
      expect(misses()).toHaveLength(1);
      drivers.checkNumberOnCard(e.did, 'KE-60403', {}, HUB, t0 + 5000);
      expect(misses()).toHaveLength(2);
      expect(caseOf(e.did)?.places).toEqual([{ at: new Date(t0 + 2000).toISOString() }, { at: new Date(t0 + 4000).toISOString(), name: 'Kati Hub' }, { at: new Date(t0 + 5000).toISOString(), name: 'Kati Hub' }]);
      // A told day stays told: the right number at that counter takes nothing back, so three more that day tell nobody again.
      const f = rider('KE-60011');
      for (let i = 0; i < 3; i += 1) drivers.checkNumberOnCard(f.did, `KE-6110${i}`, {}, HUB, t0 + i * 1000);
      drivers.checkNumberOnCard(f.did, 'KE-60011', {}, HUB, t0 + 4000);
      for (let i = 0; i < 3; i += 1) drivers.checkNumberOnCard(f.did, `KE-6111${i}`, {}, HUB, t0 + 5000 + i * 1000);
      expect(misses().filter((m) => m.payload.did === f.did)).toHaveLength(1);
      expect(caseOf(f.did)?.count).toBe(6);
    });

    it('a day runs 24 hours from its first: two then two the next day tell nobody, and a day run out is let go', () => {
      const d = rider('KE-60005');
      const t0 = at('2026-12-06T08:00:00.000Z');
      drivers.checkNumberOnCard(d.did, 'KE-60500', {}, SHOP, t0);
      drivers.checkNumberOnCard(d.did, 'KE-60501', {}, SHOP, t0 + 23 * HOUR);
      drivers.checkNumberOnCard(d.did, 'KE-60502', {}, SHOP, t0 + 24 * HOUR);
      drivers.checkNumberOnCard(d.did, 'KE-60503', {}, SHOP, t0 + 25 * HOUR);
      expect(misses()).toEqual([]);
      // Another driver's check, a day after their last: the old day is gone from what is kept.
      const e = rider('KE-60006');
      drivers.checkNumberOnCard(e.did, 'KE-60006', {}, SHOP, t0 + 49 * HOUR);
      expect(stored(d.did)).toBe(JSON.stringify([undefined, undefined]));
    });

    it('told again on a later day while staff have not looked: the case adds that day’s, told anew, and is one more step', () => {
      const d = rider('KE-60007');
      const t0 = at('2026-12-06T08:00:00.000Z');
      for (let i = 0; i < 3; i += 1) drivers.checkNumberOnCard(d.did, `KE-6070${i}`, {}, SHOP, t0 + i * 1000);
      const t1 = t0 + 30 * HOUR;
      for (let i = 0; i < 3; i += 1) drivers.checkNumberOnCard(d.did, `KE-6071${i}`, {}, HUB, t1 + i * 1000);
      expect(misses()).toHaveLength(2);
      expect(caseOf(d.did)).toMatchObject({ count: 6, since: '2026-12-06T08:00:00.000Z', toldAt: new Date(t1 + 2000).toISOString() });
      expect(caseOf(d.did)?.places).toHaveLength(6);
      expect(drivers.badgePhotoHistory(d.did).map((s) => [s.act, s.count])).toEqual([['idMisses', 3], ['idMisses', 3]]);
      // Staff's list: told longest ago first.
      const e = rider('KE-60008');
      for (let i = 0; i < 3; i += 1) drivers.checkNumberOnCard(e.did, `KE-6080${i}`, {}, SHOP, t0 + HOUR + i * 1000);
      expect(drivers.badgeIdMissCases().map((c) => c.did)).toEqual([e.did, d.did]);
    });

    it('looked into by staff: with what they found, a step; off the list, and counting starts again; refused with nothing waiting or no words', () => {
      const d = rider('KE-60009');
      const t0 = at('2026-12-06T08:00:00.000Z');
      expect(refusal(() => drivers.idMissesSeen(d.did, 'Called them.', 'Amina'))).toMatchObject({ code: 'INVALID_STATE', message: expect.stringMatching(/Nothing waits about this driver’s ID numbers/) });
      for (let i = 0; i < 3; i += 1) drivers.checkNumberOnCard(d.did, `KE-6090${i}`, {}, SHOP, t0 + i * 1000);
      expect(refusal(() => drivers.idMissesSeen(d.did, '   ', 'Amina'))).toMatchObject({ code: 'REASON_REQUIRED', message: expect.stringMatching(/Write what you found or did/) });
      expect(caseOf(d.did)).toBeDefined();
      drivers.idMissesSeen(d.did, ' The shop had the wrong driver in front of them. ', 'Amina', t0 + HOUR);
      expect(caseOf(d.did)).toBeUndefined();
      expect(drivers.badgePhotoHistory(d.did)[0]).toEqual({ act: 'idMissesSeen', at: '2026-12-06T09:00:00.000Z', who: 'staff', by: 'Amina', reason: 'The shop had the wrong driver in front of them.', count: 3 });
      // Counting starts again from nothing, the same day: two more tell nobody, a third does.
      drivers.checkNumberOnCard(d.did, 'KE-60910', {}, SHOP, t0 + 2 * HOUR);
      drivers.checkNumberOnCard(d.did, 'KE-60911', {}, SHOP, t0 + 2 * HOUR + 1000);
      expect(misses()).toHaveLength(1);
      drivers.checkNumberOnCard(d.did, 'KE-60912', {}, SHOP, t0 + 2 * HOUR + 2000);
      expect(misses()).toHaveLength(2);
      expect(caseOf(d.did)).toMatchObject({ count: 3, since: '2026-12-06T10:00:00.000Z' });
      // Looked into again, with no name: the step says none; nothing waits after it.
      drivers.idMissesSeen(d.did, 'Spoken to the shop.');
      expect(drivers.badgePhotoHistory(d.did)[0]).toEqual({ act: 'idMissesSeen', at: expect.any(String), who: 'staff', reason: 'Spoken to the shop.', count: 3 });
      expect(refusal(() => drivers.idMissesSeen(d.did, 'Again.', 'Amina'))).toMatchObject({ code: 'INVALID_STATE' });
      expect(refusal(() => drivers.idMissesSeen('did:glos:nobody', 'Called.', 'Amina'))).toMatchObject({ code: 'NOT_FOUND' });
    });

    // 2026-12-06 — the owner: "fix as recommended", the third (FleetService.giveBadgeNewCode writes it).
    it('a new badge code given while it waits: the case says when and by whom, a later day keeps it, looking into it ends it', () => {
      const d = rider('KE-60012');
      const t0 = at('2026-12-06T08:00:00.000Z');
      // With nothing waiting: a step in the history, and no case made of it.
      drivers.noteNewBadgeCode(d.did, 'Amina', 'Said their phone was stolen', t0);
      expect(caseOf(d.did)).toBeUndefined();
      expect(drivers.badgePhotoHistory(d.did)).toEqual([{ act: 'newCode', at: '2026-12-06T08:00:00.000Z', who: 'staff', by: 'Amina', reason: 'Said their phone was stolen' }]);
      for (let i = 0; i < 3; i += 1) drivers.checkNumberOnCard(d.did, `KE-6120${i}`, {}, SHOP, t0 + HOUR + i * 1000);
      expect(caseOf(d.did)).not.toHaveProperty('newCode');
      drivers.noteNewBadgeCode(d.did, 'Amina', 'Three numbers at Mawe Shop were not theirs', t0 + 2 * HOUR);
      expect(caseOf(d.did)).toMatchObject({ count: 3, newCode: { at: '2026-12-06T10:00:00.000Z', by: 'Amina' } });
      // A later day's third: told anew, and the new code still said, so nobody gives it another unknowing.
      const t1 = t0 + 30 * HOUR;
      for (let i = 0; i < 3; i += 1) drivers.checkNumberOnCard(d.did, `KE-6121${i}`, {}, HUB, t1 + i * 1000);
      expect(misses().filter((m) => m.payload.did === d.did)).toHaveLength(2);
      expect(caseOf(d.did)).toMatchObject({ count: 6, toldAt: new Date(t1 + 2000).toISOString(), newCode: { at: '2026-12-06T10:00:00.000Z', by: 'Amina' } });
      // Given again with no name: the case says when only.
      drivers.noteNewBadgeCode(d.did, undefined, 'Again, after the hub', t1 + HOUR);
      expect(caseOf(d.did)?.newCode).toEqual({ at: new Date(t1 + HOUR).toISOString() });
      // Looked into: off the list; the next case starts without it.
      drivers.idMissesSeen(d.did, 'They had changed phones.', 'Juma', t1 + 2 * HOUR);
      expect(caseOf(d.did)).toBeUndefined();
      for (let i = 0; i < 3; i += 1) drivers.checkNumberOnCard(d.did, `KE-6122${i}`, {}, SHOP, t1 + 3 * HOUR + i * 1000);
      expect(caseOf(d.did)).toBeDefined();
      expect(caseOf(d.did)).not.toHaveProperty('newCode');
      expect(drivers.badgePhotoHistory(d.did).map((s) => s.act)).toEqual(['idMisses', 'idMissesSeen', 'newCode', 'idMisses', 'newCode', 'idMisses', 'newCode']);
    });

    it('a number refused before it is compared is not counted; a closed account takes its day and its case with it', () => {
      const n = drivers.register({ displayName: 'Daan', fullName: 'Daan de Vries', nationalId: 'NP4444444', mobile: phone('NL'), licenceClasses: ['bike'], jurisdiction: 'NL' } as never);
      const t0 = at('2026-12-06T08:00:00.000Z');
      for (let i = 0; i < 3; i += 1) expect(refusal(() => drivers.checkNumberOnCard(n.did, BSN, {}, SHOP, t0 + i * 1000))).toMatchObject({ params: { bsn: true } });
      for (let i = 0; i < 3; i += 1) expect(refusal(() => drivers.checkNumberOnCard(n.did, ' ', {}, SHOP, t0 + i * 1000))).toMatchObject({ code: 'FIELD_REQUIRED' });
      expect(stored(n.did)).toBe(JSON.stringify([undefined, undefined]));
      expect(misses()).toEqual([]);
      const d = rider('KE-60010');
      for (let i = 0; i < 4; i += 1) drivers.checkNumberOnCard(d.did, `KE-6100${i}`, {}, SHOP, t0 + i * 1000);
      expect(caseOf(d.did)).toBeDefined();
      drivers.forgetOwner(d.did);
      expect(stored(d.did)).toBe(JSON.stringify([undefined, undefined]));
      expect(caseOf(d.did)).toBeUndefined();
    });

    // 2026-12-06 — and for the shop or hub they were typed at (the owner: "fix as recommended", the fifth).
    it('and for the shop or hub: its fifth different driver of a day is before staff — staff’s own typing is no counter; a closed account is no longer named', () => {
      const t0 = at('2026-12-06T08:00:00.000Z');
      const PLACE = { did: 'did:glos:shop-five', name: 'Five Shop', kind: 'shop' as const, country: 'KE' };
      const five = ['KE-60021', 'KE-60022', 'KE-60023', 'KE-60024', 'KE-60025'].map((n) => rider(n));
      // Staff typing for five drivers: counted against each driver, never as a counter.
      five.forEach((d, i) => drivers.checkNumberOnCard(d.did, 'KE-69000', {}, STAFF, t0 + i * 1000));
      expect(drivers.badgeIdMissCounterCases()).toEqual([]);
      // Four drivers at the shop, then the right number for the fourth there within the hour: a slip, taken back.
      five.slice(0, 4).forEach((d, i) => drivers.checkNumberOnCard(d.did, 'KE-69001', {}, PLACE, t0 + HOUR + i * 1000));
      expect(drivers.checkNumberOnCard(five[3].did, 'KE-60024', {}, PLACE, t0 + HOUR + 10_000)).toBe(true);
      drivers.checkNumberOnCard(five[4].did, 'KE-69001', {}, PLACE, t0 + HOUR + 20_000);
      expect(drivers.badgeIdMissCounterCases()).toEqual([]);
      // Nothing waits: its number is handed to nobody (the owner: "fix all as recommended", the second).
      expect(drivers.idMissCounterWaiting(PLACE.did)).toBe(false);
      // A sixth driver's own number at the shop: one more driver checked there (the owner: "fix all as recommended", the third).
      const sixth = rider('KE-60026');
      expect(drivers.checkNumberOnCard(sixth.did, 'KE-60026', {}, PLACE, t0 + HOUR + 30_000)).toBe(true);
      // The fourth again, past the hour: five different drivers, of the six checked there.
      drivers.checkNumberOnCard(five[3].did, 'KE-69002', {}, PLACE, t0 + 3 * HOUR);
      expect(drivers.badgeIdMissCounterCases()).toEqual([{ did: PLACE.did, name: 'Five Shop', kind: 'shop', country: 'KE', drivers: 5, since: '2026-12-06T09:00:00.000Z', toldAt: '2026-12-06T11:00:00.000Z', share: { missed: 5, checked: 6 } }]);
      expect(drivers.idMissCounterWaiting(PLACE.did)).toBe(true);
      expect(drivers.idMissCounterWaiting('did:glos:shop-elsewhere')).toBe(false);
      const shown = JSON.stringify(drivers.badgeIdMissCounterCases());
      for (const d of five) expect(shown).not.toContain(d.did);
      expect(shown).not.toContain('KE-6900');
      // A driver who closes their account is no longer named in what is kept of the counter.
      drivers.forgetOwner(five[0].did);
      const kept = (drivers as unknown as { idMissCounters: { days: Map<string, unknown>; open: Map<string, unknown> } }).idMissCounters;
      expect(JSON.stringify([...kept.days.values(), ...kept.open.values()])).not.toContain(five[0].did);
      expect(drivers.badgeIdMissCounterCases()[0]).toMatchObject({ drivers: 5 });
      // Looked into, with what was found: off the list.
      expect(refusal(() => drivers.idMissCounterSeen(PLACE.did, ' ', 'Amina', t0 + 4 * HOUR))).toMatchObject({ code: 'REASON_REQUIRED' });
      drivers.idMissCounterSeen(PLACE.did, 'Spoke to the shop: a new clerk read the wrong line.', 'Amina', t0 + 4 * HOUR);
      expect(drivers.badgeIdMissCounterCases()).toEqual([]);
      expect(drivers.idMissCounterWaiting(PLACE.did)).toBe(false);
      // Its history, newest first: what was found and by whom, then staff told, of how many (the owner: "fix all as recommended", the fourth).
      expect(drivers.idMissCounterHistory(PLACE.did)).toEqual([
        { act: 'seen', at: '2026-12-06T12:00:00.000Z', drivers: 5, by: 'Amina', reason: 'Spoke to the shop: a new clerk read the wrong line.' },
        { act: 'told', at: '2026-12-06T11:00:00.000Z', drivers: 5, checked: 6 },
      ]);
      expect(drivers.idMissCounterHistory('did:glos:shop-elsewhere')).toEqual([]);
    });
  });
});
