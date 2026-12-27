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
import { GazetteerGeocoder, GEOCODER } from './geocoder';
import { HeuristicRouter, ROUTER } from './router';
import { PapersWatchService, shopLicenceNotice } from './papers-watch.service';
import { LICENCE_GRACE_DAYS, licenceStopped, requireLicenceDate, shopLicenceStanding } from './shop-licence';
import { locatedByOf, pinApartOf, pinFromAddressKm, setUpLeftOf } from './shop-set-up';
import { lookupPlace } from './geo-gazetteer';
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
import { contentPhotos, evidencePhotos } from '../../../test/content-photo';
import type { FleetManagerService as Managers } from './fleet-manager.service';
import type { VehicleService as Vehicles } from './vehicle.service';
import type { DriverService as Drivers } from './driver.service';
import type { FleetService as Fleet } from './fleet.service';
import type { NotificationService } from './notification.service';
import type { Agent } from './pudo.types';

/**
 * Round 40 — A SHOP'S TRADING LICENCE THAT LAPSES (the user: "Expiry, notice, grace"). Staff note the date at approval; the
 * shop is told thirty days before; fourteen days' grace after it lapses; then no new parcel starts at the shop, or names it,
 * until the renewed licence is recorded — while what is booked, on the shelf, or on its way goes on.
 */
const DAY = 86_400_000;
const at = (iso: string) => Date.parse(iso);
/** A day still ahead whenever this runs: a licence recorded today runs to one. */
const ahead = (days: number) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
const RUNS_TO = ahead(370);
const RENEWED_TO = ahead(550);

describe('a shop’s trading licence', () => {
  describe('where it stands, from the date alone', () => {
    const now = at('2026-10-22T09:00:00Z');
    const runsTo = (expiresAt?: string, sent = false) => shopLicenceStanding({ ...(expiresAt ? { licence: { expiresAt } } : {}), ...(sent ? { licenceRenewal: { sentAt: '2026-10-20T00:00:00Z' } } : {}) }, now);

    it('is undated until staff note a date — and an undated licence stops nothing', () => {
      expect(runsTo()).toEqual({ state: 'none', renewalSent: false });
      expect(licenceStopped({}, now)).toBe(false);
    });

    it('is in date more than thirty days out, and running out within them', () => {
      expect(runsTo('2026-11-22')).toMatchObject({ state: 'ok', daysLeft: 32 });
      expect(runsTo('2026-11-20')).toMatchObject({ state: 'due', daysLeft: 30, stopsOn: '2026-12-05' });
    });

    it('is valid all of its last day, and lapses the day after', () => {
      expect(runsTo('2026-10-22')).toMatchObject({ state: 'due', daysLeft: 1 });
      expect(runsTo('2026-10-21')).toMatchObject({ state: 'grace', daysLeft: 0 });
    });

    it('gives fourteen days of grace after it lapses, then stops new parcels', () => {
      // Lapsed at the start of 22 Oct: the grace runs to the start of 5 Nov.
      expect(runsTo('2026-10-21')).toMatchObject({ state: 'grace', graceDaysLeft: 14, stopsOn: '2026-11-05' });
      expect(shopLicenceStanding({ licence: { expiresAt: '2026-10-21' } }, at('2026-11-04T23:59:00Z'))).toMatchObject({ state: 'grace', graceDaysLeft: 1 });
      expect(shopLicenceStanding({ licence: { expiresAt: '2026-10-21' } }, at('2026-11-05T00:00:00Z'))).toMatchObject({ state: 'stopped' });
      expect(LICENCE_GRACE_DAYS).toBe(14);
    });

    it('says when a renewed licence is waiting on staff — and still stops on the date: the date is what counts', () => {
      expect(runsTo('2026-09-01', true)).toMatchObject({ state: 'stopped', renewalSent: true });
    });
  });

  describe('the date somebody types', () => {
    const now = at('2026-10-22T09:00:00Z');
    const refused = (day: string | undefined) => {
      try {
        requireLicenceDate(day, now);
      } catch (e) {
        const r = (e as { getResponse(): { code: string; detail: string; params?: { field?: string } } }).getResponse();
        return [r.code, r.params?.field];
      }
      return null;
    };

    it('is asked for, by name', () => {
      expect(refused(undefined)).toEqual(['FIELD_REQUIRED', 'licenceExpiresAt']);
      expect(refused('  ')).toEqual(['FIELD_REQUIRED', 'licenceExpiresAt']);
    });

    it('is a day of the calendar', () => {
      expect(refused('31/12/2027')).toEqual(['VALIDATION_FAILED', 'licenceExpiresAt']);
      expect(refused('2027-02-30')).toEqual(['VALIDATION_FAILED', 'licenceExpiresAt']);
    });

    it('is still ahead: a licence already run out is a typo', () => {
      expect(refused('2026-10-21')).toEqual(['VALIDATION_FAILED', 'licenceExpiresAt']);
      expect(refused('2026-10-22')).toBeNull(); // valid all of today
      expect(requireLicenceDate(' 2027-12-31 ', now)).toBe('2027-12-31');
    });
  });

  describe('at the shop', () => {
    let agents: AgentService;
    let parcels: ParcelService;
    let gate: WalletGateService;
    let routing: RoutingService;
    let vendors: VendorService;
    let corridors: CorridorService;
    let media: MediaService;
    let events: EventBus;
    let mdps: MdpService;
    let photoBy: (ownerDid: string) => string;
    let photoOf: (vendorId: string) => string;

    beforeEach(async () => {
      const moduleRef = await Test.createTestingModule({
        providers: [
          AgentService, WalletGateService, CorridorService, ParcelService, MonitorService, RatingService,
          GraduationService, VendorService, VendorCallbackService, ShelfService, RoutingService, MdpService, BagClosureService,
          BagPlanService, ForthcomingService, DockService, ToteService, ConsignmentService, VehicleService,
          DriverService, FleetService, DispatchService, RouteConstraintService, MarketPulseStore, MarketPulseService, FleetManagerService,
          MediaService, CargoService, DigitalTwinService, TrackingService, TrackingContextService, NormalizationService,
          ConnectorRegistry, RestCarrierConnector, MobileSdkConnector,
          WalletService, DidService, IdentityVault, OperationalStore, FieldEncryption, LedgerService, EventBus,
          EntityService, PresenceService, BooksService, FxService,
          { provide: LEDGER_ADAPTER, useClass: InMemoryLedgerAdapter },
          GazetteerGeocoder, { provide: GEOCODER, useExisting: GazetteerGeocoder },
          HeuristicRouter, { provide: ROUTER, useExisting: HeuristicRouter },
        ],
      }).compile();
      photoBy = evidencePhotos(moduleRef);
      photoOf = contentPhotos(moduleRef);
      moduleRef.get(EntityService).seed();
      moduleRef.get(FxService).seed();
      moduleRef.get(BooksService).reset();
      agents = moduleRef.get(AgentService);
      parcels = moduleRef.get(ParcelService);
      gate = moduleRef.get(WalletGateService);
      routing = moduleRef.get(RoutingService);
      vendors = moduleRef.get(VendorService);
      corridors = moduleRef.get(CorridorService);
      media = moduleRef.get(MediaService);
      events = moduleRef.get(EventBus);
      mdps = moduleRef.get(MdpService);
    });

    let seq = 0;
    const hours = { mon: { open: '08:00', close: '18:00' }, tue: { open: '08:00', close: '18:00' }, wed: { open: '08:00', close: '18:00' }, thu: { open: '08:00', close: '18:00' }, fri: { open: '08:00', close: '18:00' }, sat: { open: '08:00', close: '18:00' }, sun: null };

    /** A shop that has sent its papers and waits for staff. */
    function applying(zone = 'Nairobi') {
      seq += 1;
      const a = agents.register({
        shopName: `Licence Shop ${seq}`, zone, location: { lat: -1.2 + seq / 100, lng: 36.8 }, landmark: 'by the road', openingHours: hours,
        shelf: { rows: 3, cols: 3 }, fullName: 'Shopkeeper', nationalId: `ID-L${seq}`, mobile: `+2547420${seq}`,
        deviceImei: `IMEI-L${seq}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: `TL-${seq}`, criminalRecordClear: true },
      });
      agents.submitKyc(a.did, { idCopyRef: 'id.jpg', tradingLicenceRef: 'tl.jpg', shopPhotoRefs: ['shop.jpg'] });
      return a.did;
    }

    /** An approved, funded shop, open for parcels. */
    function open(zone = 'Nairobi'): string {
      const did = applying(zone);
      agents.decideKyc(did, true, 'Amina', undefined, '2099-12-31');
      gate.topUp(did, 50);
      return did;
    }

    /** Time has passed: its licence ran to `day`. Written straight onto the record, as a date in the past cannot be typed. */
    function ranTo(did: string, day: string): Agent {
      const a = agents.get(did);
      a.licence = { ...a.licence!, expiresAt: day };
      return a;
    }
    const daysAgo = (n: number) => new Date(Date.now() - n * DAY).toISOString().slice(0, 10);

    const walkUp = (agentDid: string, parcelId: string) =>
      parcels.accept({ parcelId, agentDid, destZone: 'Kisumu', size: 'M', senderMobile: '+254700111', receiverMobile: '+254700222', dropoffPhotoRef: photoBy(agentDid) } as never);

    const codeOf = (fn: () => unknown): string | undefined => {
      try {
        fn();
      } catch (e) {
        return (e as { getResponse(): { code: string } }).getResponse().code;
      }
      return undefined;
    };
    /** 2026-12-10 (w6-hub round 4) — which refusal, by its English: two refusals may share a code. */
    const whyOf = (fn: () => unknown): string | undefined => {
      try {
        fn();
      } catch (e) {
        return (e as Error).message;
      }
      return undefined;
    };

    // 2026-12-09 — the owner, S5: staff put a shop on the network without its hours, shelf or map pin; the shop sets them itself.
    describe('a shop put on the network by staff', () => {
      it('starts with no hours and no shelf of its own, and sends its papers only once it has set both', () => {
        seq += 1;
        const a = agents.register({
          shopName: `Staff Shop ${seq}`, zone: 'Nairobi', physicalAddress: 'Moi Avenue, Nairobi', landmark: 'by the road', fullName: 'Shopkeeper',
          nationalId: `ID-S${seq}`, mobile: `+2547421${seq}`, deviceImei: `IMEI-S${seq}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: `TL-S${seq}`, criminalRecordClear: true },
        });
        expect([a.status, a.openingHours, a.shelf]).toEqual(['DRAFT', {}, { rows: 0, cols: 0 }]);
        const papers = { idCopyRef: 'id.jpg', tradingLicenceRef: 'tl.jpg', shopPhotoRefs: ['shop.jpg'] };
        expect(codeOf(() => agents.submitKyc(a.did, papers))).toBe('REQUIREMENTS_NOT_MET');
        expect(agents.get(a.did).status).toBe('DRAFT');
        agents.setHours(a.did, hours);
        expect(codeOf(() => agents.submitKyc(a.did, papers))).toBe('REQUIREMENTS_NOT_MET');
        agents.setShelf(a.did, { rows: 3, cols: 3 });
        agents.submitKyc(a.did, papers);
        expect(agents.get(a.did).status).toBe('KYC_PENDING');
      });

      // 2026-12-09 (w2-shop) — the checklist the Shop app shows is the rule the papers are held to, and who placed the shop is kept.
      it('stands where its address places it until it drops its own pin, and lists what it has still to set', () => {
        seq += 1;
        const a = agents.register({
          shopName: `Staff Shop ${seq}`, zone: 'Nairobi', physicalAddress: 'Moi Avenue, Nairobi', landmark: 'by the road', fullName: 'Shopkeeper',
          nationalId: `ID-S${seq}`, mobile: `+2547421${seq}`, deviceImei: `IMEI-S${seq}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: `TL-S${seq}`, criminalRecordClear: true },
        });
        const nairobi = lookupPlace('Moi Avenue, Nairobi', ['KE'])!.entry.location;
        expect([a.locatedBy, a.location]).toEqual(['address', nairobi]);
        expect(setUpLeftOf(a)).toEqual(['pin', 'hours', 'shelf']);
        agents.setHours(a.did, { ...hours, mon: { open: '08:00', close: '10:00' }, tue: { open: '08:00', close: '10:00' }, wed: null, thu: null, fri: null, sat: null });
        expect(setUpLeftOf(agents.get(a.did))).toEqual(['pin', 'hours', 'shelf']); // two hours a day is not a shop's least
        agents.setHours(a.did, hours);
        agents.setShelf(a.did, { rows: 2, cols: 2 });
        expect(setUpLeftOf(agents.get(a.did))).toEqual(['pin', 'shelf']); // four slots is not a shop's least either
        agents.setShelf(a.did, { rows: 3, cols: 3 });
        expect(setUpLeftOf(agents.get(a.did))).toEqual(['pin']);
        // The pin never holds the papers up: the address found a real place.
        agents.submitKyc(a.did, { idCopyRef: 'id.jpg', tradingLicenceRef: 'tl.jpg', shopPhotoRefs: ['shop.jpg'] });
        agents.setLocation(a.did, { lat: -1.2921, lng: 36.8219 });
        expect([agents.get(a.did).locatedBy, setUpLeftOf(agents.get(a.did))]).toEqual(['pin', []]);
      });

      // 2026-12-09 (w2-shop) — a pick-up point goes live on its exact place: its papers may go in at any time, its approval waits for its pin.
      it('is approved only once it has dropped its own pin — refused by name before, with nothing written', () => {
        seq += 1;
        const a = agents.register({
          shopName: `Staff Shop ${seq}`, zone: 'Nairobi', physicalAddress: 'Moi Avenue, Nairobi', landmark: 'by the road', fullName: 'Shopkeeper',
          nationalId: `ID-S${seq}`, mobile: `+2547421${seq}`, deviceImei: `IMEI-S${seq}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: `TL-S${seq}`, criminalRecordClear: true },
        });
        agents.setHours(a.did, hours);
        agents.setShelf(a.did, { rows: 3, cols: 3 });
        agents.submitKyc(a.did, { idCopyRef: 'id.jpg', tradingLicenceRef: 'tl.jpg', shopPhotoRefs: ['shop.jpg'] });
        // A refusal from an earlier look stays the news while the approval is held.
        agents.get(a.did).kycRejection = { reason: 'The licence was not readable', at: '2026-12-01T08:00:00.000Z' };
        let said = '';
        try {
          agents.decideKyc(a.did, true, 'Amina', undefined, '2099-12-31');
        } catch (e) {
          const body = (e as { getResponse(): { code: string; detail?: string; message?: string } }).getResponse();
          expect(body.code).toBe('APPROVAL_BLOCKED');
          said = `${body.detail ?? ''} ${(e as Error).message}`;
        }
        expect(said).toMatch(/drops its own pin on the map before it is approved/);
        const held = agents.get(a.did);
        expect([held.status, held.licence, held.kycRejection?.reason, held.kyc?.idCopyRef]).toEqual(['KYC_PENDING', undefined, 'The licence was not readable', 'id.jpg']);
        agents.setLocation(a.did, { lat: -1.2921, lng: 36.8219 });
        expect(agents.decideKyc(a.did, true, 'Amina', undefined, '2099-12-31').status).toBe('APPROVED_UNFUNDED');
        expect(agents.get(a.did).kycRejection).toBeUndefined();
      });

      it('is refused at the door, with nothing written, where its address finds no place — never a stand-in position', () => {
        seq += 1;
        const before = agents.list().length;
        const form = {
          shopName: `Staff Shop ${seq}`, zone: 'Nairobi', physicalAddress: 'Behind the blue kiosk', landmark: 'by the road', fullName: 'Shopkeeper',
          nationalId: `ID-S${seq}`, mobile: `+2547421${seq}`, deviceImei: `IMEI-S${seq}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: `TL-S${seq}`, criminalRecordClear: true },
        };
        expect(codeOf(() => agents.register(form))).toBe('NOT_FOUND');
        expect(agents.list().length).toBe(before);
        // Found by the address search at the door instead (the outside geocoder, where one is set): placed there, from its address.
        const placed = agents.register(form, { placedFromAddress: { lat: -1.3, lng: 36.81 } });
        expect([placed.locatedBy, placed.location]).toEqual(['address', { lat: -1.3, lng: 36.81 }]);
      });

      it('a shop signing itself up with its pin is placed by its pin', () => {
        seq += 1;
        const a = agents.register({
          shopName: `Own Shop ${seq}`, zone: 'Nairobi', location: { lat: -1.25, lng: 36.8 }, landmark: 'by the road', openingHours: hours, shelf: { rows: 3, cols: 3 }, fullName: 'Shopkeeper',
          nationalId: `ID-O${seq}`, mobile: `+2547422${seq}`, deviceImei: `IMEI-O${seq}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: `TL-O${seq}`, criminalRecordClear: true },
        });
        expect([a.locatedBy, setUpLeftOf(a)]).toEqual(['pin', []]);
        // A record from before the field says nothing of who placed it: read as its address, never as confirmed.
        expect(locatedByOf({})).toBe('address');
      });

      // 2026-12-09 (w6-hub) — how far a shop's own pin is from where its typed address places it: advice for staff before approval.
      describe('its pin, measured against its typed address', () => {
        const form = (over: Record<string, unknown>) => {
          seq += 1;
          return {
            shopName: `Far Shop ${seq}`, zone: 'Nairobi', landmark: 'by the road', openingHours: hours, shelf: { rows: 3, cols: 3 }, fullName: 'Shopkeeper',
            nationalId: `ID-F${seq}`, mobile: `+2547423${seq}`, deviceImei: `IMEI-F${seq}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: `TL-F${seq}`, criminalRecordClear: true },
            ...over,
          };
        };
        const moi = () => lookupPlace('Moi Avenue, Nairobi', ['KE'])!.entry.location;

        // 2026-12-09 (w6-hub round 2) — measured only against a street-level place (a geocoder's rooftop, not its approximate result).
        const street = (at: { lat: number; lng: number }) => ({ placedFromAddress: at, addressFoundTo: 'street' as const });

        it('signed up with a pin and an address: kept apart, and measured — far, near, or nothing where the address finds no place', () => {
          const far = agents.register(form({ location: { lat: -1.2676, lng: 36.8108 }, physicalAddress: 'Moi Avenue, Nairobi' }), street(moi()));
          expect([far.addressPlace, far.addressFoundTo]).toEqual([moi(), 'street']);
          expect(pinFromAddressKm(far)).toBeGreaterThan(1);
          const near = agents.register(form({ location: { ...moi() }, physicalAddress: 'Moi Avenue, Nairobi' }), street(moi()));
          expect(pinFromAddressKm(near)).toBe(0);
          // Found to its town only (the offline gazetteer's places are a town's middle): kept, and never measured against.
          const town = agents.register(form({ location: { lat: -1.2676, lng: 36.8108 }, physicalAddress: 'Moi Avenue, Nairobi' }));
          expect([town.addressPlace, town.addressFoundTo, pinFromAddressKm(town)]).toEqual([moi(), 'town', undefined]);
          expect(pinApartOf(true, town)).toEqual({ addressFoundTo: 'town' });
          expect(pinApartOf(true, far)).toEqual({ addressFoundTo: 'street', pinFromAddressKm: pinFromAddressKm(far) });
          // A search that did not say how precisely it found it is read as the town: a distance is never measured on a guess.
          const unsaid = agents.register(form({ location: { lat: -1.2676, lng: 36.8108 }, physicalAddress: 'Moi Avenue, Nairobi' }), { placedFromAddress: moi() });
          expect([unsaid.addressFoundTo, pinFromAddressKm(unsaid)]).toEqual(['town', undefined]);
          // A pin is the shop's place: an address no search finds refuses nothing, and nothing is measured.
          const unknown = agents.register(form({ location: { lat: -1.25, lng: 36.8 }, physicalAddress: 'Behind the blue kiosk' }));
          expect([unknown.locatedBy, unknown.addressPlace, pinFromAddressKm(unknown)]).toEqual(['pin', undefined, undefined]);
          // Where the address search at the door found it, that place is the one kept.
          const found = agents.register(form({ location: { lat: -1.25, lng: 36.8 }, physicalAddress: 'Ngong Lane 14' }), { placedFromAddress: { lat: -1.2921, lng: 36.7853 } });
          expect(found.addressPlace).toEqual({ lat: -1.2921, lng: 36.7853 });
        });

        it('placed from its address: nothing to measure until it drops its own pin, then the distance from where it stood', () => {
          const a = agents.register(form({ physicalAddress: 'Moi Avenue, Nairobi' }), street(moi()));
          expect([a.locatedBy, pinFromAddressKm(a)]).toEqual(['address', undefined]);
          agents.setLocation(a.did, { lat: -1.2676, lng: 36.8108 });
          expect(pinFromAddressKm(agents.get(a.did))).toBeGreaterThan(1);
          // Its pin moved again: measured from the address, never from its own earlier pin.
          agents.setLocation(a.did, { ...moi() });
          expect(pinFromAddressKm(agents.get(a.did))).toBe(0);
          // A shop placed from its address before the place was kept apart: where it stood is taken as its address's place — found
          // then by the offline gazetteer, so to its town only, and not measured against.
          const old = agents.register(form({ physicalAddress: 'Moi Avenue, Nairobi' }));
          delete agents.get(old.did).addressPlace;
          delete agents.get(old.did).addressFoundTo;
          agents.setLocation(old.did, { lat: -1.2676, lng: 36.8108 });
          expect([agents.get(old.did).addressPlace, agents.get(old.did).addressFoundTo, pinFromAddressKm(agents.get(old.did))]).toEqual([moi(), 'town', undefined]);
        });
      });

      // 2026-12-09 (w6-hub round 2) — the address is placed again whenever the shop changes it, by the same search as at sign-up.
      describe('its address, changed', () => {
        const shop = (over: Record<string, unknown> = {}) => {
          seq += 1;
          return agents.register({
            shopName: `Moving Shop ${seq}`, zone: 'Nairobi', landmark: 'by the road', openingHours: hours, shelf: { rows: 3, cols: 3 }, fullName: 'Shopkeeper', physicalAddress: 'Moi Avenue, Nairobi',
            nationalId: `ID-M${seq}`, mobile: `+2547424${seq}`, deviceImei: `IMEI-M${seq}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: `TL-M${seq}`, criminalRecordClear: true },
            ...over,
          });
        };
        const nakuru = () => lookupPlace('Nakuru', ['KE'])!.entry.location;

        it('is refused before anything is written where no search finds it, or where nothing is typed', () => {
          const a = shop();
          const before = JSON.stringify(agents.get(a.did));
          expect(codeOf(() => agents.setAddress(a.did, 'Behind the blue kiosk'))).toBe('NOT_FOUND');
          expect(codeOf(() => agents.setAddress(a.did, '   '))).toBe('ADDRESS_REQUIRED');
          expect(JSON.stringify(agents.get(a.did))).toBe(before);
        });

        it('a shop still placed from its address moves with it; a shop with its own pin keeps the pin, measured against the new address', () => {
          const fromAddress = shop();
          const moved = agents.setAddress(fromAddress.did, '  Nakuru  ');
          expect([moved.physicalAddress, moved.locatedBy, moved.location, moved.addressPlace, moved.addressFoundTo]).toEqual(['Nakuru', 'address', nakuru(), nakuru(), 'town']);

          const pinned = shop({ location: { lat: -1.2676, lng: 36.8108 } });
          // Found by the outside search at the door, to the street: kept, with how precisely, and the pin measured against it.
          const kept = agents.setAddress(pinned.did, 'Ngong Lane 14', { placedFromAddress: { lat: -1.2921, lng: 36.7853 }, addressFoundTo: 'street' });
          expect([kept.locatedBy, kept.location, kept.addressPlace, kept.addressFoundTo]).toEqual(['pin', { lat: -1.2676, lng: 36.8108 }, { lat: -1.2921, lng: 36.7853 }, 'street']);
          expect(pinFromAddressKm(kept)).toBeGreaterThan(1);
          // Changed again, to an address found to its town only: no distance is measured from the town's middle.
          expect(pinFromAddressKm(agents.setAddress(pinned.did, 'Nakuru'))).toBeUndefined();
        });

        it('is not a hub counter’s: it stands at its hub’s address', () => {
          const a = shop();
          agents.get(a.did).hubCounterOf = 'mdp_x';
          expect(codeOf(() => agents.setAddress(a.did, 'Nakuru'))).toBe('INVALID_STATE');
        });

        // 2026-12-10 (w6-hub round 3) — an approved shop's new address is looked at by staff after the fact; it keeps working.
        it('an approved shop’s change waits for staff, from the address they last saw; seen, it waits no more — who looked, in its staff history', () => {
          const did = open();
          const was = agents.get(did).physicalAddress;
          const status = agents.get(did).status;
          agents.setAddress(did, 'Nakuru', {}, at('2026-12-10T09:00:00Z'));
          expect(agents.get(did).addressChanged).toEqual({ ...(was ? { from: was } : {}), at: '2026-12-10T09:00:00.000Z' });
          // It keeps working: never a hold.
          expect(agents.get(did).status).toBe(status);
          // Changed again before anyone looked: one change, from where staff last saw it, at the later moment.
          agents.setAddress(did, 'Moi Avenue, Nairobi', {}, at('2026-12-10T10:00:00Z'));
          expect(agents.get(did).addressChanged).toEqual({ ...(was ? { from: was } : {}), at: '2026-12-10T10:00:00.000Z' });
          // The same address again tells nobody anything new.
          agents.setAddress(did, 'Moi Avenue, Nairobi', {}, at('2026-12-10T11:00:00Z'));
          expect(agents.get(did).addressChanged?.at).toBe('2026-12-10T10:00:00.000Z');
          expect(agents.addressChangesWaiting().map((a) => a.did)).toContain(did);
          agents.addressSeen(did, 'Amina Otieno', at('2026-12-10T12:00:00Z'));
          expect(agents.get(did).addressChanged).toBeUndefined();
          expect(agents.addressChangesWaiting().map((a) => a.did)).not.toContain(did);
          expect(agents.staffHistory(did).slice(0, 3)).toEqual([
            { act: 'addressSeen', at: '2026-12-10T12:00:00.000Z', by: 'Amina Otieno', address: 'Moi Avenue, Nairobi' },
            { act: 'addressChanged', at: '2026-12-10T10:00:00.000Z', address: 'Moi Avenue, Nairobi', previous: 'Nakuru' },
            { act: 'addressChanged', at: '2026-12-10T09:00:00.000Z', address: 'Nakuru', ...(was ? { previous: was } : {}) },
          ]);
          // Nothing waiting: the second of two pressing at once is told, and nothing is written.
          expect(codeOf(() => agents.addressSeen(did, 'Juma'))).toBe('INVALID_STATE');
        });

        it('a shop still joining changes its address with nobody told: staff read it with its papers', () => {
          const a = shop();
          agents.setAddress(a.did, 'Nakuru');
          expect(agents.get(a.did).addressChanged).toBeUndefined();
          expect(agents.staffHistory(a.did)).toEqual([]);
        });

        // 2026-12-10 (w6-hub round 4) — from its row, staff ask it to drop its own pin: the one-tap pin notice, who in its history.
        it('asked for its own pin after the change: told by the pin notice, who asked in its staff history; refused once it has dropped one since', async () => {
          const told: unknown[] = [];
          events.subscribe(GlosEvent.Pudo.SitePinAsked, (e) => void told.push(e.payload));
          const did = open();
          // Nothing waits: refused, and nothing is written or told.
          expect(whyOf(() => agents.askPin(did, 'Amina Otieno'))).toMatch(/No changed address waits/);
          agents.setAddress(did, 'Nakuru', {}, at('2026-12-10T09:00:00Z'));
          agents.askPin(did, 'Amina Otieno', at('2026-12-10T09:30:00Z'));
          await new Promise((r) => setImmediate(r));
          expect(told).toEqual([{ kind: 'shop', did, why: 'addressChanged' }]);
          // The change keeps waiting, now saying when it was asked — never who.
          expect(agents.get(did).addressChanged).toMatchObject({ at: '2026-12-10T09:00:00.000Z', pinAskedAt: '2026-12-10T09:30:00.000Z' });
          expect(JSON.stringify(agents.get(did).addressChanged)).not.toContain('Amina');
          expect(agents.staffHistory(did)[0]).toEqual({ act: 'pinAsked', at: '2026-12-10T09:30:00.000Z', by: 'Amina Otieno', address: 'Nakuru' });
          // 2026-12-10 (w6-hub round 5) — asked again within a day: refused, saying when it was last asked; nothing written, nobody told.
          const asked = JSON.stringify(agents.get(did));
          const askedSteps = agents.staffHistory(did).length;
          told.length = 0;
          expect(codeOf(() => agents.askPin(did, 'Juma', at('2026-12-11T09:29:00Z')))).toBe('INVALID_STATE');
          expect(whyOf(() => agents.askPin(did, 'Juma', at('2026-12-11T09:29:00Z')))).toBe('One of us asked this place for its own pin at 2026-12-10 09:30 UTC: it can be asked again once a day has passed');
          await new Promise((r) => setImmediate(r));
          expect([JSON.stringify(agents.get(did)), agents.staffHistory(did).length, told]).toEqual([asked, askedSteps, []]);
          // A day on, nothing dropped yet: it may be asked again, and is told again.
          agents.askPin(did, 'Juma', at('2026-12-11T09:30:00Z'));
          await new Promise((r) => setImmediate(r));
          expect(told).toEqual([{ kind: 'shop', did, why: 'addressChanged' }]);
          expect(agents.get(did).addressChanged?.pinAskedAt).toBe('2026-12-11T09:30:00.000Z');
          // It drops its own pin: nothing left to ask, refused before anything is written or told.
          agents.setLocation(did, { lat: -0.31, lng: 36.07 }, at('2026-12-11T11:00:00Z'));
          expect(agents.get(did).addressChanged?.pinnedAt).toBe('2026-12-11T11:00:00.000Z');
          const before = JSON.stringify(agents.get(did));
          const steps = agents.staffHistory(did).length;
          await new Promise((r) => setImmediate(r));
          told.length = 0;
          expect(whyOf(() => agents.askPin(did, 'Juma'))).toMatch(/dropped its own pin after its address changed/);
          await new Promise((r) => setImmediate(r));
          expect([JSON.stringify(agents.get(did)), agents.staffHistory(did).length, told]).toEqual([before, steps, []]);
          // Its address changes again: a new change, and its pin may be asked for again.
          agents.setAddress(did, 'Moi Avenue, Nairobi', {}, at('2026-12-11T12:00:00Z'));
          expect(agents.get(did).addressChanged?.pinnedAt).toBeUndefined();
          // A new change is a new address: its own pin may be asked for at once, the day's wait counted from this ask.
          expect(() => agents.askPin(did, 'Juma', at('2026-12-11T12:30:00Z'))).not.toThrow();
          expect(codeOf(() => agents.askPin(did, 'Juma', at('2026-12-11T13:30:00Z')))).toBe('INVALID_STATE');
        });

        it('a pin dropped with no change waiting marks nothing', () => {
          const did = open();
          agents.setLocation(did, { lat: -1.28, lng: 36.82 });
          expect(agents.get(did).addressChanged).toBeUndefined();
        });
      });

      // 2026-12-09 (w6-hub round 2) — one notice when a shop placed from its address sends its papers: its pin is one tap away.
      it('sending its papers while placed from its address asks once for its own pin; a shop with its pin is not asked', async () => {
        const told: unknown[] = [];
        events.subscribe(GlosEvent.Pudo.SitePinAsked, (e) => void told.push(e.payload));
        const papers = { idCopyRef: 'id.jpg', tradingLicenceRef: 'tl.jpg', shopPhotoRefs: ['shop.jpg'] };
        seq += 1;
        const a = agents.register({
          shopName: `Pin Ask ${seq}`, zone: 'Nairobi', physicalAddress: 'Moi Avenue, Nairobi', landmark: 'by the road', openingHours: hours, shelf: { rows: 3, cols: 3 }, fullName: 'Shopkeeper',
          nationalId: `ID-P${seq}`, mobile: `+2547425${seq}`, deviceImei: `IMEI-P${seq}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: `TL-P${seq}`, criminalRecordClear: true },
        });
        agents.submitKyc(a.did, papers);
        const pinnedDid = applying();
        await new Promise((r) => setImmediate(r));
        expect(told).toEqual([{ kind: 'shop', did: a.did }]);
        expect(told).not.toContainEqual(expect.objectContaining({ did: pinnedDid }));
      });

      // 2026-12-09 (w6-hub round 2) — a hub signing itself up takes the shop's address-alone path, under the same hold.
      describe('a hub placed from its address', () => {
        const hubForm = (over: Record<string, unknown> = {}) => {
          seq += 1;
          return { name: `Ghala ${seq}`, zones: [`HA${seq}`], country: 'KE', address: 'Moi Avenue, Nairobi', ...over };
        };
        const papers = { idCopyRef: 'id.jpg', licenceRef: 'tl.jpg', photoRefs: ['hub.jpg'] };

        it('is refused before anything is written with no pin and no place found, or with neither pin nor address', () => {
          const before = mdps.list().length;
          expect(codeOf(() => mdps.register(hubForm(), 'joining'))).toBe('NOT_FOUND');
          expect(codeOf(() => mdps.register(hubForm({ address: ' ' }), 'joining'))).toBe('ADDRESS_REQUIRED');
          expect(mdps.list().length).toBe(before);
        });

        it('stands where its address places it, asks for its pin with its papers, and is approved only once it has dropped it', async () => {
          const told: unknown[] = [];
          events.subscribe(GlosEvent.Pudo.SitePinAsked, (e) => void told.push(e.payload));
          const hub = mdps.register(hubForm(), 'joining', { placedFromAddress: { lat: -1.2833, lng: 36.8233 }, addressFoundTo: 'street' });
          expect([hub.locatedBy, hub.location, hub.addressPlace, hub.addressFoundTo]).toEqual(['address', { lat: -1.2833, lng: 36.8233 }, { lat: -1.2833, lng: 36.8233 }, 'street']);
          mdps.submitPapers(hub.mdpId, papers);
          await new Promise((r) => setImmediate(r));
          expect(told).toEqual([{ kind: 'hub', did: hub.did, mdpId: hub.mdpId }]);
          // Approval waits for its own pin, refused by name with nothing written; refusing is never held.
          expect(codeOf(() => mdps.decidePapers(hub.mdpId, true, 'staff'))).toBe('APPROVAL_BLOCKED');
          expect([mdps.require(hub.mdpId).vetting?.state, mdps.require(hub.mdpId).vetting?.papers?.idCopyRef]).toEqual(['pending', 'id.jpg']);
          mdps.setLocation(hub.mdpId, { lat: -1.2676, lng: 36.8108 });
          const pinned = mdps.require(hub.mdpId);
          // Its pin now, with the place its address gave kept beside it, so staff see how far apart the two are.
          expect([pinned.locatedBy, pinned.addressPlace, pinApartOf(true, pinned).pinFromAddressKm! > 1]).toEqual(['pin', { lat: -1.2833, lng: 36.8233 }, true]);
          expect(mdps.decidePapers(hub.mdpId, true, 'staff').vetting?.state).toBe('approved');
        });

        it('a hub with its own pin is not asked for it, and is approved as before', async () => {
          const told: unknown[] = [];
          events.subscribe(GlosEvent.Pudo.SitePinAsked, (e) => void told.push(e.payload));
          const hub = mdps.register(hubForm({ location: { lat: -1.3, lng: 36.9 } }), 'joining');
          expect(hub.locatedBy).toBe('pin');
          mdps.submitPapers(hub.mdpId, papers);
          await new Promise((r) => setImmediate(r));
          expect(told).toEqual([]);
          expect(mdps.decidePapers(hub.mdpId, true, 'staff').vetting?.state).toBe('approved');
        });

        // 2026-12-10 (w6-hub round 3) — a hub changes its typed address as a shop does: the same search, the same refusal.
        it('changes its address: refused with nothing written where no search found it; placed again, it moves only while its address places it', () => {
          const hub = mdps.register(hubForm(), 'joining', { placedFromAddress: { lat: -1.2833, lng: 36.8233 }, addressFoundTo: 'street' });
          const before = JSON.stringify(mdps.require(hub.mdpId));
          expect(codeOf(() => mdps.setAddress(hub.mdpId, 'Behind the blue kiosk'))).toBe('NOT_FOUND');
          expect(codeOf(() => mdps.setAddress(hub.mdpId, '  '))).toBe('ADDRESS_REQUIRED');
          expect(JSON.stringify(mdps.require(hub.mdpId))).toBe(before);
          const moved = mdps.setAddress(hub.mdpId, ' Nakuru ', { placedFromAddress: { lat: -0.3031, lng: 36.08 }, addressFoundTo: 'town' });
          expect([moved.address, moved.locatedBy, moved.location, moved.addressPlace, moved.addressFoundTo]).toEqual(['Nakuru', 'address', { lat: -0.3031, lng: 36.08 }, { lat: -0.3031, lng: 36.08 }, 'town']);
          // Still joining: staff read it with its papers, nobody is told.
          expect(moved.addressChanged).toBeUndefined();
          mdps.setLocation(hub.mdpId, { lat: -0.31, lng: 36.07 });
          const kept = mdps.setAddress(hub.mdpId, 'Kenyatta Avenue, Nakuru', { placedFromAddress: { lat: -0.2833, lng: 36.0667 }, addressFoundTo: 'street' });
          expect([kept.locatedBy, kept.location, kept.addressPlace]).toEqual(['pin', { lat: -0.31, lng: 36.07 }, { lat: -0.2833, lng: 36.0667 }]);
        });

        // 2026-12-13 — the town it stands in, said with its name on a parcel's way: changed with its address, looked at as the address is.
        it('changes its town with its address: an empty town refused with nothing written; on an approved hub, staff look at it with the address', () => {
          const hub = mdps.register(hubForm({ zones: ['Westlands'] }), 'joining', { placedFromAddress: { lat: -1.2833, lng: 36.8233 }, addressFoundTo: 'street' });
          expect(mdps.require(hub.mdpId).town).toBe('Westlands');
          const at = { placedFromAddress: { lat: -0.3031, lng: 36.08 }, addressFoundTo: 'town' as const };
          const before = JSON.stringify(mdps.require(hub.mdpId));
          expect(codeOf(() => mdps.setAddress(hub.mdpId, 'Kenyatta Avenue', at, Date.now(), '   '))).toBe('INVALID_INPUT');
          expect(JSON.stringify(mdps.require(hub.mdpId))).toBe(before);
          // Not sent: kept as it was.
          expect(mdps.setAddress(hub.mdpId, 'Kenyatta Avenue', at).town).toBe('Westlands');
          mdps.require(hub.mdpId).vetting = { state: 'approved' } as never;
          // The same address, another town: looked at as a changed address, said with its town.
          const moved = mdps.setAddress(hub.mdpId, 'Kenyatta Avenue', at, Date.parse('2026-12-13T09:00:00Z'), ' Nakuru ');
          expect(moved.town).toBe('Nakuru');
          expect(moved.addressChanged).toEqual({ from: 'Kenyatta Avenue · Westlands', at: '2026-12-13T09:00:00.000Z', withTown: true });
          expect(mdps.staffHistory(hub.mdpId)[0]).toEqual({ act: 'addressChanged', at: '2026-12-13T09:00:00.000Z', address: 'Kenyatta Avenue · Nakuru', previous: 'Kenyatta Avenue · Westlands' });
          // Its town said again as it is: nothing more for staff.
          mdps.addressSeen(hub.mdpId, 'Amina Otieno');
          expect(mdps.setAddress(hub.mdpId, 'Kenyatta Avenue', at, Date.now(), 'Nakuru').addressChanged).toBeUndefined();
        });

        it('an approved hub’s change waits for staff, its counter carrying the new address; seen, it waits no more', () => {
          const hub = mdps.register(hubForm(), 'joining', { placedFromAddress: { lat: -1.2833, lng: 36.8233 }, addressFoundTo: 'street' });
          mdps.submitPapers(hub.mdpId, papers);
          // Approved on its papers, as one placed from its address cannot be: written straight on, as an older hub's record reads.
          mdps.require(hub.mdpId).vetting = { ...mdps.require(hub.mdpId).vetting!, state: 'approved' };
          // Its counter stands as its hub does: placed from the hub's address, with that place kept beside it.
          const counter = agents.openHubCounter(
            { mdpId: hub.mdpId, name: hub.name, country: 'KE', zone: hub.zones[0], location: hub.location, address: hub.address, locatedBy: hub.locatedBy, addressPlace: hub.addressPlace, addressFoundTo: hub.addressFoundTo },
            { shelf: { rows: 3, cols: 3 }, openingHours: hours, pricePerParcel: 0.5 },
            'owner',
          );
          expect([counter.locatedBy, counter.addressPlace, counter.addressFoundTo]).toEqual(['address', { lat: -1.2833, lng: 36.8233 }, 'street']);
          const moved = mdps.setAddress(hub.mdpId, 'Nakuru', { placedFromAddress: { lat: -0.3031, lng: 36.08 } }, at('2026-12-10T09:00:00Z'));
          expect(moved.addressChanged).toEqual({ from: 'Moi Avenue, Nairobi', at: '2026-12-10T09:00:00.000Z' });
          expect(mdps.addressChangesWaiting().map((m) => m.mdpId)).toContain(hub.mdpId);
          const followed = agents.followHubAddress(counter.did, moved);
          expect([followed.physicalAddress, followed.location, followed.addressPlace, followed.addressFoundTo, followed.addressChanged]).toEqual(['Nakuru', { lat: -0.3031, lng: 36.08 }, { lat: -0.3031, lng: 36.08 }, 'town', undefined]);
          mdps.addressSeen(hub.mdpId, 'Amina Otieno', at('2026-12-10T10:00:00Z'));
          expect(mdps.require(hub.mdpId).addressChanged).toBeUndefined();
          expect(mdps.staffHistory(hub.mdpId).slice(0, 2)).toEqual([
            { act: 'addressSeen', at: '2026-12-10T10:00:00.000Z', by: 'Amina Otieno', address: 'Nakuru' },
            { act: 'addressChanged', at: '2026-12-10T09:00:00.000Z', address: 'Nakuru', previous: 'Moi Avenue, Nairobi' },
          ]);
          expect(codeOf(() => mdps.addressSeen(hub.mdpId, 'Juma'))).toBe('INVALID_STATE');
          // A shop that is not a hub's counter does not follow a hub.
          expect(codeOf(() => agents.followHubAddress(open(), moved))).toBe('INVALID_STATE');
        });

        // 2026-12-10 (w6-hub round 4) — as a shop's: asked for its own pin from its row, refused once it has dropped one since.
        it('an approved hub asked for its own pin after the change: the pin notice to the hub’s account; refused once it has dropped one since', async () => {
          const told: unknown[] = [];
          events.subscribe(GlosEvent.Pudo.SitePinAsked, (e) => void told.push(e.payload));
          const hub = mdps.register(hubForm({ location: { lat: -1.3, lng: 36.9 } }), 'joining');
          mdps.require(hub.mdpId).vetting = { state: 'approved' } as never;
          expect(whyOf(() => mdps.askPin(hub.mdpId, 'Amina Otieno'))).toMatch(/No changed address waits/);
          mdps.setAddress(hub.mdpId, 'Nakuru', { placedFromAddress: { lat: -0.3031, lng: 36.08 } }, at('2026-12-10T09:00:00Z'));
          mdps.askPin(hub.mdpId, 'Amina Otieno', at('2026-12-10T09:30:00Z'));
          await new Promise((r) => setImmediate(r));
          expect(told).toEqual([{ kind: 'hub', did: hub.did, mdpId: hub.mdpId, why: 'addressChanged' }]);
          expect(mdps.require(hub.mdpId).addressChanged).toMatchObject({ pinAskedAt: '2026-12-10T09:30:00.000Z' });
          expect(mdps.staffHistory(hub.mdpId)[0]).toEqual({ act: 'pinAsked', at: '2026-12-10T09:30:00.000Z', by: 'Amina Otieno', address: 'Nakuru' });
          // 2026-12-10 (w6-hub round 5) — asked again within a day: refused, saying when; nothing written.
          const asked = JSON.stringify(mdps.require(hub.mdpId));
          expect(whyOf(() => mdps.askPin(hub.mdpId, 'Juma', at('2026-12-10T20:00:00Z')))).toMatch(/for its own pin at 2026-12-10 09:30 UTC: it can be asked again once a day has passed/);
          expect(JSON.stringify(mdps.require(hub.mdpId))).toBe(asked);
          mdps.setLocation(hub.mdpId, { lat: -0.31, lng: 36.07 }, at('2026-12-10T10:00:00Z'));
          expect(mdps.require(hub.mdpId).addressChanged?.pinnedAt).toBe('2026-12-10T10:00:00.000Z');
          const before = JSON.stringify(mdps.require(hub.mdpId));
          expect(whyOf(() => mdps.askPin(hub.mdpId, 'Juma'))).toMatch(/dropped its own pin after its address changed/);
          expect(JSON.stringify(mdps.require(hub.mdpId))).toBe(before);
        });
      });
    });

    describe('approval', () => {
      it('is refused without the date the licence runs to — and nothing about the shop is written', () => {
        const did = applying();
        expect(codeOf(() => agents.decideKyc(did, true, 'Amina'))).toBe('FIELD_REQUIRED');
        const after = agents.get(did);
        expect(after.status).toBe('KYC_PENDING');
        expect(after.licence).toBeUndefined();
      });

      it('notes the date, the licence it was read from, and who read it', () => {
        const did = applying();
        const a = agents.decideKyc(did, true, 'Amina', undefined, RUNS_TO);
        expect(a.status).toBe('APPROVED_UNFUNDED');
        expect(a.licence).toMatchObject({ expiresAt: RUNS_TO, copyRef: 'tl.jpg', recordedBy: 'Amina' });
      });

      it('asks nothing of a refusal', () => {
        const did = applying();
        expect(agents.decideKyc(did, false, 'Amina', 'The licence is not readable').status).toBe('DRAFT');
      });
    });

    describe('once the grace is over', () => {
      it('starts no walk-up at the counter, and says why and what ends it', () => {
        const did = open();
        ranTo(did, daysAgo(LICENCE_GRACE_DAYS + 1));
        expect(codeOf(() => walkUp(did, 'PUD-LIC-1'))).toBe('LICENCE_LAPSED');
        try {
          walkUp(did, 'PUD-LIC-1');
        } catch (e) {
          expect((e as Error).message).toMatch(/renewed licence/);
        }
      });

      it('is not offered for a new parcel, at either end, and a parcel being made cannot name it', () => {
        const did = open();
        expect(agents.takesNew(agents.get(did))).toBe(true);
        ranTo(did, daysAgo(LICENCE_GRACE_DAYS + 1));
        expect(agents.takesNew(agents.get(did))).toBe(false);
        expect(codeOf(() => agents.assertNamedAtMint(did))).toBe('FORBIDDEN');
      });

      it('tells the counter at the gate before anybody tries — and keeps the money side apart, for what was booked before', () => {
        const did = open();
        ranTo(did, daysAgo(LICENCE_GRACE_DAYS + 1));
        expect(gate.canTransact(did)).toMatchObject({ ok: false, code: 'LICENCE_LAPSED', moneyOk: true });
      });

      it('still takes in a parcel booked to be handed in there before, and hands out what is on the shelf', () => {
        const from = open('Nairobi');
        const to = open('Kisumu');
        corridors.addCorridor({ name: 'Nairobi-Kisumu', originZone: 'Nairobi', destZone: 'Kisumu' });
        const store = vendors.register({ name: `Store ${(seq += 1)}`, country: 'KE' });
        vendors.topUp(store.vendorId, 500);
        const { parcel } = parcels.createInbound({
          vendorId: store.vendorId, originAgentDid: from, destAgentDid: to, buyerMobile: '+254700999',
          contentPhotoRef: photoOf(store.vendorId), size: 'M', routeMode: 'locked', shippingPolicy: store.shippingPolicy,
          quote: routing.quoteShipment(from, to, 'M'),
        } as never);
        ranTo(from, daysAgo(LICENCE_GRACE_DAYS + 1));
        expect(parcels.intakeInbound(parcel.parcelId, from).status).toBe('At_PUDO');
      });

      it('changes nothing during the grace: the shop goes on as before', () => {
        const did = open();
        ranTo(did, daysAgo(3));
        expect(agents.licenceStandingOf(did).state).toBe('grace');
        expect(agents.takesNew(agents.get(did))).toBe(true);
        expect(walkUp(did, 'PUD-LIC-2').status).toBe('At_PUDO');
      });
    });

    describe('the renewal', () => {
      it('is sent by the shop: its own photograph, and the date it reads', () => {
        const did = open();
        const photo = photoBy(did);
        const a = agents.sendLicenceRenewal(did, { copyRef: photo, expiresAt: RENEWED_TO });
        expect(a.licenceRenewal).toMatchObject({ copyRef: photo, expiresAt: RENEWED_TO });
        expect(agents.licenceStandingOf(did).renewalSent).toBe(true);
        // What it sent switches nothing on: the date on record is still the one staff read.
        expect(agents.get(did).licence?.expiresAt).toBe('2099-12-31');
      });

      it('is refused as somebody else’s photograph, or the licence already on record', () => {
        const did = open();
        const other = open();
        expect(codeOf(() => agents.sendLicenceRenewal(did, { copyRef: photoBy(other), expiresAt: RENEWED_TO }))).toBe('PHOTO_REQUIRED');
        expect(codeOf(() => agents.sendLicenceRenewal(did, { copyRef: 'tl.jpg', expiresAt: RENEWED_TO }))).toBe('PHOTO_REQUIRED');
        expect(agents.get(did).licenceRenewal).toBeUndefined();
        // A photograph we hold, the shop's own — and already the licence on record: refused as not a renewed one.
        const first = photoBy(did);
        agents.sendLicenceRenewal(did, { copyRef: first, expiresAt: RENEWED_TO });
        agents.recordLicence(did, RENEWED_TO, 'Brian');
        expect(() => agents.sendLicenceRenewal(did, { copyRef: first, expiresAt: ahead(900) })).toThrow(/already on record/);
        expect(agents.get(did).licenceRenewal).toBeUndefined();
        expect(media.get(first)).toBeDefined();
      });

      it('is not sent by a shop still joining: its licence goes with its other papers', () => {
        const did = applying();
        expect(codeOf(() => agents.sendLicenceRenewal(did, { copyRef: photoBy(did), expiresAt: RENEWED_TO }))).toBe('INVALID_STATE');
      });

      it('is recorded by staff from the photograph sent — and a stopped shop starts new parcels again at once', () => {
        const did = open();
        ranTo(did, daysAgo(LICENCE_GRACE_DAYS + 1));
        const photo = photoBy(did);
        agents.sendLicenceRenewal(did, { copyRef: photo, expiresAt: RENEWED_TO });
        const told: unknown[] = [];
        events.subscribe(GlosEvent.Pudo.ShopLicenceChecked, (e) => void told.push(e.payload));
        const a = agents.recordLicence(did, RENEWED_TO, 'Brian');
        expect(a.licence).toMatchObject({ expiresAt: RENEWED_TO, copyRef: photo, recordedBy: 'Brian' });
        expect(a.licenceRenewal).toBeUndefined();
        expect(agents.takesNew(agents.get(did))).toBe(true);
        expect(walkUp(did, 'PUD-LIC-3').status).toBe('At_PUDO');
        expect(told).toEqual([{ did, accepted: true, expiresAt: RENEWED_TO }]);
      });

      it('can date a shop approved before a date was asked, from the licence on record', () => {
        const did = open();
        delete agents.get(did).licence;
        expect(agents.recordLicence(did, RUNS_TO, 'Brian').licence).toMatchObject({ expiresAt: RUNS_TO, copyRef: 'tl.jpg' });
      });

      it('is sent back with the reason the shop is shown, and the photograph is not kept', () => {
        const did = open();
        const photo = photoBy(did);
        agents.sendLicenceRenewal(did, { copyRef: photo, expiresAt: RENEWED_TO });
        expect(codeOf(() => agents.refuseLicenceRenewal(did, '  ', 'Brian'))).toBe('REASON_REQUIRED');
        const a = agents.refuseLicenceRenewal(did, 'The date on it is 2027, not 2028', 'Brian');
        expect(a.licenceRenewal).toBeUndefined();
        expect(a.licenceRenewalRefusal).toMatchObject({ reason: 'The date on it is 2027, not 2028', by: 'Brian' });
        expect(media.get(photo)).toBeUndefined();
        expect(codeOf(() => agents.refuseLicenceRenewal(did, 'again', 'Brian'))).toBe('INVALID_STATE');
      });

      it('is not recorded to a date already past', () => {
        const did = open();
        expect(codeOf(() => agents.recordLicence(did, '2020-01-01', 'Brian'))).toBe('VALIDATION_FAILED');
        expect(agents.get(did).licence?.expiresAt).toBe('2099-12-31');
      });
    });
  });

  describe('the notices', () => {
    const now = at('2026-10-22T09:00:00Z');
    const day = (d: number) => new Date(now + d * DAY).toISOString().slice(0, 10);

    function watch(shops: Array<Partial<Agent> & { did: string }>) {
      process.env.GLOS_PERSIST = 'off';
      const inbox: Array<{ did: string; kind: string; title: string; body: string }> = [];
      const notifications = { notify: async (did: string, n: { kind: string; title: string; body: string }) => void inbox.push({ did, kind: n.kind, title: n.title, body: n.body }) } as unknown as NotificationService;
      const none = { list: () => [] };
      const agentsFake = { list: () => shops.map((s) => ({ shopName: s.did, zone: 'Nairobi', status: 'ACTIVE', ...s })), countryOf: () => 'KE' } as unknown as AgentService;
      const svc = new PapersWatchService(none as unknown as Managers, none as unknown as Vehicles, none as unknown as Drivers, { activeForDriver: () => undefined } as unknown as Fleet, notifications, undefined, undefined, agentsFake);
      return { svc, inbox };
    }

    it('tells a shop thirty days out, once, with the day new parcels would stop', async () => {
      const { svc, inbox } = watch([{ did: 'did:shop:a', licence: { expiresAt: day(20), recordedAt: '' } }, { did: 'did:shop:far', licence: { expiresAt: day(60), recordedAt: '' } }]);
      await svc.sweep(now);
      await svc.sweep(now + DAY);
      expect(inbox).toHaveLength(1);
      expect(inbox[0]).toMatchObject({ did: 'did:shop:a', kind: 'papers_due', title: 'Your trading licence runs out in 21 days' }); // valid through day 20, so 20.6 days, said as 21
      expect(inbox[0].body).toMatch(/14 days after it lapses no new parcel/);
    });

    it('tells it again the day it lapses, and again when new parcels stop', async () => {
      const shop = { did: 'did:shop:b', licence: { expiresAt: day(-1), recordedAt: '' } };
      const { svc, inbox } = watch([shop]);
      await svc.sweep(now);
      expect(inbox.map((n) => n.title)).toEqual(['Your trading licence has lapsed']);
      expect(inbox[0].body).toMatch(/In 14 days, from 5 Nov 2026/);
      await svc.sweep(now + 14 * DAY);
      expect(inbox.map((n) => n.title)).toEqual(['Your trading licence has lapsed', 'New parcels have stopped at your shop']);
    });

    it('does not ask a shop that sent its renewed licence to send it — but still says the day it stops', async () => {
      const sent = { licenceRenewal: { copyRef: 'm1', expiresAt: day(400), sentAt: '' } };
      const { svc, inbox } = watch([
        { did: 'did:shop:c', licence: { expiresAt: day(10), recordedAt: '' }, ...sent },
        { did: 'did:shop:d', licence: { expiresAt: day(-20), recordedAt: '' }, ...sent },
      ]);
      await svc.sweep(now);
      expect(inbox.map((n) => n.did)).toEqual(['did:shop:d']);
      expect(inbox[0].body).toMatch(/The licence you sent has not been read yet/);
    });

    it('says nothing of a shop still joining, or one with no date', async () => {
      const { svc, inbox } = watch([{ did: 'did:shop:e', status: 'KYC_PENDING', licence: { expiresAt: day(5), recordedAt: '' } }, { did: 'did:shop:f' }]);
      await svc.sweep(now);
      expect(inbox).toEqual([]);
    });

    it('lists every shop for staff: a renewal waiting first, then stopped, in grace, running out, undated, in date', () => {
      const { svc } = watch([
        { did: 'ok', licence: { expiresAt: day(200), recordedAt: '' } },
        { did: 'none' },
        { did: 'due', licence: { expiresAt: day(10), recordedAt: '' } },
        { did: 'stopped', licence: { expiresAt: day(-30), recordedAt: '' } },
        { did: 'grace', licence: { expiresAt: day(-2), recordedAt: '' } },
        { did: 'sent', licence: { expiresAt: day(200), recordedAt: '' }, licenceRenewal: { copyRef: 'm', expiresAt: day(600), sentAt: '' } },
        { did: 'joining', status: 'DRAFT' },
      ]);
      expect(svc.shopRows(now).map((r) => r.did)).toEqual(['sent', 'stopped', 'grace', 'due', 'none', 'ok']);
    });

    it('words a running-out licence for the lock screen', () => {
      expect(shopLicenceNotice({ state: 'due', expiresAt: '2026-11-11', daysLeft: 1, stopsOn: '2026-11-26', renewalSent: false }).title).toBe('Your trading licence runs out in 1 day');
    });
  });
});
