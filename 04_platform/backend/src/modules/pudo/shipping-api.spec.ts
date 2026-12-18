import { Test } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import type { ExecutionContext } from '@nestjs/common';
import { AgentService } from './agent.service';
import { MdpService } from './mdp.service';
import { BagClosureService } from './bag-closure.service';
import { RoutingService } from './routing.service';
import { CorridorService } from './corridor.service';
import { ShelfService } from './shelf.service';
import { ShippingApiService, type MintInput } from './shipping-api.service';
import { ZoneMapService } from './zone-map.service';
import { CallOffService } from './call-off.service';
import { ParcelInvoiceService } from './parcel-invoice.service';
import { QuoteBookService } from './quote-book.service';
import { TRADE_CREDIT_LIMIT } from './pudo.config';
import { ANONYMOUS, ApiKeyService, type Caller } from './api-key.service';
import { ShippingApiController } from './shipping-api.controller';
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
import { RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { IdempotencyService } from '../../foundation/http/idempotency.service';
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
import { contentPhotos } from '../../../test/content-photo';

/**
 * The public quote — a price a BUYER can see before deciding to buy.
 *
 * Every price before this was computed for a vendor who had already decided to ship: authenticated, against
 * two shop DIDs, with a parcel about to exist. These tests pin what changes when the person asking has
 * decided nothing, holds no account, and has never heard of a DID.
 */
describe('the public shipping quote', () => {
  let agents: AgentService;
  let corridors: CorridorService;
  let shipping: ShippingApiService;
  let controller: ShippingApiController;
  let gate: WalletGateService;
  let vendors: VendorService;
  let apiKeys: ApiKeyService;
  let parcels: ParcelService;
  let quoteBook: QuoteBookService;
  let mdps: MdpService;
  let zones: ZoneMapService;

  /** Round 30 — a store's real photo of the contents, as the order door requires: one we hold, its own. */
  let photoOf: (vendorId: string) => string;
  let moduleRefMedia: () => MediaService;
  /** …and every mint here sends one for the key's store in place of a made-up name. The refusals of a name we do not hold call the service itself. */
  const mint = (body: MintInput, caller: Caller) => shipping.mint(/\.jpg$/.test(body.contentPhotoRef ?? '') && caller.vendorId ? { ...body, contentPhotoRef: photoOf(caller.vendorId) } : body, caller);
  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ShippingApiController],
      providers: [
        AgentService, WalletGateService, CorridorService, ParcelService, MonitorService, RatingService,
        GraduationService, VendorService, VendorCallbackService, ShelfService, RoutingService, MdpService, BagClosureService,
        BagPlanService, ForthcomingService, DockService, ShippingApiService, CallOffService, ParcelInvoiceService, ToteService, ConsignmentService,
        VehicleService, DriverService, FleetService, DispatchService, RouteConstraintService, MarketPulseStore, MarketPulseService,
        FleetManagerService, MediaService, CargoService, DigitalTwinService, TrackingService,
        TrackingContextService, NormalizationService, ConnectorRegistry, RestCarrierConnector, MobileSdkConnector,
        WalletService, DidService, IdentityVault, OperationalStore, FieldEncryption, LedgerService, EventBus,
        EntityService, PresenceService, BooksService, FxService, RateLimitGuard, ApiKeyService, IdempotencyService, QuoteBookService,
        ZoneMapService, // 2026-11-09 — a shop's area is its price zone where its country keeps zones (D3)
        { provide: LEDGER_ADAPTER, useClass: InMemoryLedgerAdapter },
        GazetteerGeocoder, { provide: GEOCODER, useExisting: GazetteerGeocoder },
        HeuristicRouter, { provide: ROUTER, useExisting: HeuristicRouter },
      ],
    }).compile();
    photoOf = contentPhotos(moduleRef);
    moduleRefMedia = () => moduleRef.get(MediaService);
    moduleRef.get(EntityService).seed();
    moduleRef.get(FxService).seed();
    agents = moduleRef.get(AgentService);
    corridors = moduleRef.get(CorridorService);
    shipping = moduleRef.get(ShippingApiService);
    controller = moduleRef.get(ShippingApiController);
    zones = moduleRef.get(ZoneMapService);
    gate = moduleRef.get(WalletGateService);
    vendors = moduleRef.get(VendorService);
    apiKeys = moduleRef.get(ApiKeyService);
    parcels = moduleRef.get(ParcelService);
    quoteBook = moduleRef.get(QuoteBookService);
    mdps = moduleRef.get(MdpService);
    moduleRef.get(BooksService).reset();
  });

  let seq = 0;
  const hours = { mon: { open: '08:00', close: '18:00' }, tue: { open: '08:00', close: '18:00' }, wed: { open: '08:00', close: '18:00' }, thu: { open: '08:00', close: '18:00' }, fri: { open: '08:00', close: '18:00' }, sat: { open: '08:00', close: '18:00' }, sun: null };

  /** A shop somebody can actually stand at: signed up, vetted, funded. */
  function shop(shopName: string, zone: string, location: { lat: number; lng: number }, country?: string, active = true) {
    seq += 1;
    const a = agents.register({
      shopName, zone, country, location, landmark: 'by the road', openingHours: hours, shelf: { rows: 3, cols: 3 },
      fullName: `${shopName} owner`, nationalId: `ID-${seq}`, mobile: `+2547000${seq}`, deviceImei: `IMEI-${seq}`,
      requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true },
    });
    if (!active) return agents.get(a.did);
    agents.submitKyc(a.did, { idCopyRef: 'id.jpg', tradingLicenceRef: 'l.pdf', shopPhotoRefs: ['s.jpg'] });
    agents.decideKyc(a.did, true, undefined, undefined, '2099-12-31');
    gate.topUp(a.did, 50);
    return agents.get(a.did);
  }

  const NAIROBI = { lat: -1.286, lng: 36.817 };
  const KISUMU = { lat: -0.09, lng: 34.77 };
  const ADDIS = { lat: 9.03, lng: 38.74 };

  function domesticPair() {
    const from = shop('Nairobi CBD', 'Nairobi', NAIROBI);
    const to = shop('Kisumu Duka', 'Kisumu', KISUMU);
    corridors.addCorridor({ name: 'Nairobi–Kisumu', originZone: 'Nairobi', destZone: 'Kisumu' });
    return { from, to };
  }

  it('answers a place, not a DID — and creates nothing', () => {
    const { from, to } = domesticPair();
    const before = agents.list().map((a) => a.did).join();

    const q = shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { country: 'KE', area: 'Kisumu' }, dimensionsCm: { l: 30, w: 20, h: 10 }, weightKg: 2 });

    expect(q.from.pointId).toBe(from.did);
    expect(q.to).toMatchObject({ pointId: to.did, name: 'Kisumu Duka', area: 'Kisumu', country: 'KE' });
    expect(q.price.currency).toBe('KES');
    expect(q.price.amount).toBeGreaterThan(0);
    expect(q.eta.readyAt).toMatch(/^\d{4}-/);
    expect(q.route.hops[0]).toBe('Nairobi CBD');
    // Size or weight, whichever is more (2026-10-27): which one set the price, so a store can tell its buyer why.
    expect(q.parcel.chargedBy).toEqual({ by: 'weight', countsAsKg: 0.8, weighsKg: 2 });
    const bigLight = shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { country: 'KE', area: 'Kisumu' }, dimensionsCm: { l: 50, w: 40, h: 30 }, weightKg: 6 });
    expect(bigLight.parcel.chargedBy).toEqual({ by: 'size', countsAsKg: 7.6, weighsKg: 6 });
    // Only a tier, no tape measure: nothing of the kind is said.
    expect(shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { country: 'KE', area: 'Kisumu' }, size: 'M' }).parcel.chargedBy).toBeUndefined();
    // A quote is a question. Asking it changes nothing — no parcel, no account, no slot held.
    expect(agents.list().map((a) => a.did).join()).toBe(before);
  });

  it('never understates: the headline price is the ceiling, with the cheaper figure beside it', () => {
    // A buyer told 400 and charged 480 at checkout has been misled; one told 480 and charged 400 has not.
    domesticPair();
    const q = shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { country: 'KE', area: 'Kisumu' }, size: 'M' });
    expect(q.price.amount).toBeGreaterThanOrEqual(q.price.minimum);
  });

  it('derives the size from the measurements, exactly as every mint does', () => {
    domesticPair();
    const small = shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { country: 'KE', area: 'Kisumu' }, dimensionsCm: { l: 10, w: 8, h: 4 }, weightKg: 0.4 });
    const large = shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { country: 'KE', area: 'Kisumu' }, dimensionsCm: { l: 60, w: 45, h: 35 }, weightKg: 12 });
    expect(small.parcel.size).toBe('S');
    expect(large.parcel.size).toBe('L');
    expect(large.price.amount).toBeGreaterThan(small.price.amount); // a bigger box costs more to move
  });

  it('sends a load too big for the pick-up network to dedicated freight instead of pricing it', () => {
    domesticPair();
    expect(() =>
      shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { country: 'KE', area: 'Kisumu' }, dimensionsCm: { l: 200, w: 120, h: 120 }, weightKg: 400 }),
    ).toThrow(/dedicated freight/);
  });

  it('takes a collection point by id — what a checkout already holds', () => {
    const { from, to } = domesticPair();
    const q = shipping.quote({ from: { pointId: from.did }, to: { pointId: to.did }, size: 'M' });
    expect(q.to.pointId).toBe(to.did);
  });

  it('offers only shops somebody can actually stand at', () => {
    const from = shop('Nairobi CBD', 'Nairobi', NAIROBI);
    const draft = shop('Half Signed Up', 'Kisumu', KISUMU, 'KE', false);
    corridors.addCorridor({ name: 'Nairobi–Kisumu', originZone: 'Nairobi', destZone: 'Kisumu' });

    // Named directly, or found by area: both refuse — an appointment nobody will keep is not an answer.
    expect(() => shipping.quote({ from: { pointId: from.did }, to: { pointId: draft.did }, size: 'M' })).toThrow(/not taking parcels yet/);
    expect(() => shipping.quote({ from: { pointId: from.did }, to: { country: 'KE', area: 'Kisumu' }, size: 'M' })).toThrow(/no collection point in Kisumu/);
  });

  it('offers no shop that is held over its national ID — by id, by area or by address — and offers it again once the hold is over', () => {
    // The user, 2026-10-08: "the pause should be at mint indeed." A buyer is never sent to a shop that takes nothing new.
    const from = shop('Nairobi CBD', 'Nairobi', NAIROBI);
    const to = shop('Kisumu Duka', 'Kisumu', KISUMU);
    corridors.addCorridor({ name: 'Nairobi–Kisumu', originZone: 'Nairobi', destZone: 'Kisumu' });
    const ask = (where: Record<string, string>) => shipping.quote({ from: { pointId: from.did }, to: where as never, size: 'M' });
    const found = (where: Record<string, string>) => {
      try {
        return ask(where).to.pointId;
      } catch {
        return 'refused';
      }
    };
    expect(found({ pointId: to.did })).toBe(to.did);
    expect(found({ country: 'KE', area: 'Kisumu' })).toBe(to.did);
    expect(found({ address: 'Kisumu', country: 'KE' })).toBe(to.did);
    expect(shipping.areas().find((c) => c.country === 'KE')!.areas).toContain('Kisumu');

    agents.holdForId(to.did, { reference: 'ID-TEST-HELD', at: new Date().toISOString() });
    // Told which shop, and to choose another — never why.
    expect(() => ask({ pointId: to.did })).toThrow(/^Kisumu Duka is not taking new parcels for now — choose another collection point$/);
    expect(() => ask({ country: 'KE', area: 'Kisumu' })).toThrow(/no collection point in Kisumu/);
    expect(found({ address: 'Kisumu', country: 'KE' })).not.toBe(to.did);
    expect(shipping.areas().find((c) => c.country === 'KE')!.areas).not.toContain('Kisumu');

    agents.takeNationalId(to.did, '99887766');
    expect(found({ pointId: to.did })).toBe(to.did);
    expect(found({ country: 'KE', area: 'Kisumu' })).toBe(to.did);
  });

  describe('an address in the buyer’s own words', () => {
    it('places what they typed and finds the nearest point, saying how it read them', () => {
      const { to } = domesticPair();
      const q = shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { address: '12 Oginga Odinga St, Kisumu' }, size: 'M' });
      expect(q.to.pointId).toBe(to.did);
      // Shown back, so a buyer can see we understood them — and how far they would actually be walking.
      expect(q.to.matchedPlace).toBe('Kisumu');
      expect(q.to.distanceKm).toBeGreaterThanOrEqual(0);
    });

    it('will not send somebody to a shop picked by a hash of their own typo', () => {
      // The gazetteer answers an unknown address with a deterministic pseudo-point. That is right for a
      // provisional pin and completely wrong for choosing where a stranger will walk to collect a parcel.
      domesticPair();
      expect(() => shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { address: 'Nowhereville, Atlantis' }, size: 'M' })).toThrow(/could not place/);
    });

    it('gives an unplaceable text one more chance as the name of an area we serve', () => {
      // "Kisumu" and "12 Oginga Odinga St, Kisumu" should not feel like different products to whoever is
      // filling in the box, so a single input covers both.
      const { to } = domesticPair();
      agents.setShelf(to.did, { rows: 3, cols: 3 });
      const q = shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { country: 'KE', address: 'Kisumu' }, size: 'M' });
      expect(q.to.pointId).toBe(to.did);
    });

    it('reaches across the border on a typed address, now that the gazetteer knows Ethiopia', () => {
      shop('Nairobi CBD', 'Nairobi', NAIROBI);
      const bambi = shop("Bambi's Super Market", 'AddisAbaba', ADDIS, 'ET');
      corridors.addCorridor({ name: 'Nairobi–Addis', originZone: 'Nairobi', destZone: 'AddisAbaba' });

      const q = shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { address: 'Bole, Addis Ababa' }, size: 'M' });
      expect(q.to.pointId).toBe(bambi.did);
      expect(q.to.matchedPlace).toBe('Bole');
      expect(q.route.crossesBorder).toBe(true);
    });

    it('narrows to the country when one is given', () => {
      // Two shops, one in each country, both near enough to argue about. The hint settles it.
      shop('Nairobi CBD', 'Nairobi', NAIROBI);
      shop('Moyale KE', 'Moyale', { lat: 3.52, lng: 39.05 });
      const et = shop('Addis Duka', 'AddisAbaba', ADDIS, 'ET');
      corridors.addCorridor({ name: 'Nairobi–Addis', originZone: 'Nairobi', destZone: 'AddisAbaba' });
      corridors.addCorridor({ name: 'Nairobi–Moyale', originZone: 'Nairobi', destZone: 'Moyale' });

      const q = shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { country: 'ET', address: 'Addis Ababa' }, size: 'M' });
      expect(q.to.pointId).toBe(et.did);
    });
  });

  it('says what it needs rather than guessing', () => {
    domesticPair();
    expect(() => shipping.quote({ from: { country: 'KE' }, to: { country: 'KE', area: 'Kisumu' }, size: 'M' })).toThrow(/Say where to collect from/);
    expect(() => shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { country: 'KE' }, size: 'M' })).toThrow(/Say where to send to/);
    expect(() => shipping.quote({ from: { pointId: 'did:glos:nope' }, to: { country: 'KE', area: 'Kisumu' }, size: 'M' })).toThrow(/No collection point/);
  });

  it('quotes the one shop at both ends as one stop — collected where it is handed in (2026-11-05: it was refused)', () => {
    const { from } = domesticPair();
    const q: any = shipping.quote({ from: { pointId: from.did }, to: { pointId: from.did }, size: 'M' });
    expect(q.route.hops).toHaveLength(1);
    expect(q.route.km).toBe(0);
    expect(q.price.amount).toBeGreaterThan(0);
  });

  it('prices across a border, names the crossing, and says the declaration will be needed', () => {
    shop('Nairobi CBD', 'Nairobi', NAIROBI);
    shop("Bambi's Super Market", 'AddisAbaba', ADDIS, 'ET');
    corridors.addCorridor({ name: 'Nairobi–Addis', originZone: 'Nairobi', destZone: 'AddisAbaba' });

    const q = shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { country: 'ET', area: 'AddisAbaba' }, size: 'M' });
    expect(q.route.crossesBorder).toBe(true);
    expect(q.route.crossings[0]).toMatchObject({ fromCountry: 'KE', toCountry: 'ET' });
    // Said at QUOTE time, not left for the mint to refuse — an integrator should know before they build.
    expect(q.requires).toEqual(['customs_declaration']);
    // A converted price stands on a rate, so it has a shelf life; a domestic one does not.
    expect(q.expiresAt).toBeDefined();
  });

  it('shows the price and not the cost sheet', () => {
    // The participant stack — every shop, its fee, the sister owed it — is open data we publish
    // deliberately, but handing a competitor a costed route on an unauthenticated call is a different act.
    domesticPair();
    const q = shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { country: 'KE', area: 'Kisumu' }, size: 'M' }) as unknown as Record<string, unknown>;
    // The breakdown key is ABSENT rather than undefined, so there is nothing for a reader to probe at.
    expect(Object.keys(q).sort()).toEqual(['eta', 'expiresAt', 'from', 'mode', 'parcel', 'price', 'requires', 'route', 'to', 'waiting'].sort());
    // What waiting at the far counter costs is told before booking: the figures, never who sets them.
    expect(Object.keys(q.waiting as object).sort()).toEqual(['backToSender', 'currency', 'freeDays', 'maxDays', 'perDay', 'senderPaysDays']);
    expect(JSON.stringify(q)).not.toContain('entityId');
    expect(JSON.stringify(q)).not.toContain('nodeFees');
    expect(JSON.stringify(q)).not.toContain('platformFeePct');
  });

  describe('and who is asking', () => {
    const issue = (kind: 'publishable' | 'secret', mode: 'test' | 'live' = 'live') => {
      const store = vendors.register({ name: `Store ${(seq += 1)}`, country: 'KE' });
      return { store, ...apiKeys.issue(store.vendorId, kind, mode) };
    };
    const ask = (caller?: Caller) =>
      shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { country: 'KE', area: 'Kisumu' }, size: 'M' }, caller);

    it('answers a stranger, and keeps the cost sheet back', () => {
      // The quote surface stays public: a merchant should see a price before they have an account, or the
      // product never gets integrated in the first place.
      domesticPair();
      const q = ask();
      expect(q.price.amount).toBeGreaterThan(0);
      expect(q.breakdown).toBeUndefined();
      expect(q.mode).toBe('live');
    });

    it('gives a server-side key the costed route, and a page key nothing extra', () => {
      domesticPair();
      const secret = apiKeys.resolve(issue('secret').secret);
      const publishable = apiKeys.resolve(issue('publishable').secret);

      const open = ask(publishable);
      expect(open.breakdown).toBeUndefined(); // a key in a page is a key a competitor can read

      const full = ask(secret).breakdown!;
      expect(full.nodes.map((n) => n.label)).toEqual(['Nairobi CBD', 'Kisumu Duka']);
      expect(full.nodeFees).toBeGreaterThan(0);
      expect(full.platformFeePct).toBeGreaterThanOrEqual(0);
    });

    it('always says which world answered', () => {
      domesticPair();
      expect(ask(apiKeys.resolve(issue('publishable', 'test').secret)).mode).toBe('test');
      expect(ask(apiKeys.resolve(issue('publishable', 'live').secret)).mode).toBe('live');
    });

    it('spends the merchant’s own rate limit, not their visitors’ shared one', () => {
      const { secret } = issue('publishable');
      expect(apiKeys.resolve(secret).rateKey).toMatch(/^key_/);
      expect(ANONYMOUS.rateKey).toBeUndefined(); // …and a stranger falls back to their IP
    });
  });

  describe('turning a price into a shipment', () => {
    const merchant = (mode: 'test' | 'live' = 'live') => {
      const store = vendors.register({ name: `Store ${(seq += 1)}`, country: 'KE' });
      vendors.topUp(store.vendorId, 500);
      return { store, caller: apiKeys.resolve(apiKeys.issue(store.vendorId, 'secret', mode).secret) };
    };
    const order = (over: Record<string, unknown> = {}) => ({
      from: { country: 'KE', area: 'Nairobi' },
      to: { country: 'KE', area: 'Kisumu' },
      dimensionsCm: { l: 30, w: 20, h: 10 },
      weightKg: 2,
      buyerMobile: '+254700999',
      contentPhotoRef: 'contents.jpg',
      externalOrderId: 'SO-1',
      ...over,
    });

    it('mints against whoever the KEY belongs to — there is no store field to change', () => {
      domesticPair();
      const { store, caller } = merchant();
      const made = mint(order(), caller);
      expect(made.simulated).toBe(false);
      expect(made.paid).toBe(true);
      expect(made.shipmentId).toMatch(/^PUD-/);
      expect(made.trackingKey).toMatch(/^T-/);
      expect(made.externalOrderId).toBe('SO-1');
      expect(parcels.get(made.shipmentId).vendorId).toBe(store.vendorId);
    });

    it('takes the photo of the contents from the store’s own system, and mints only on one it sent and used for nothing else (round 30)', () => {
      domesticPair();
      const { store, caller } = merchant();
      const media = moduleRefMedia();
      // Sent with a secret key; a publishable one ships nothing, so it sends no photo either.
      const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
      const publishable = apiKeys.resolve(apiKeys.issue(store.vendorId, 'publishable', 'live').secret);
      expect(() => shipping.uploadPhoto({ dataUrl: PNG }, publishable)).toThrow(/secret key/);
      const sent = shipping.uploadPhoto({ dataUrl: PNG }, caller);
      expect(Date.parse(sent.keptUnusedUntil) - Date.parse(media.get(sent.photoId)!.createdAt)).toBe(48 * 3_600_000);
      expect(media.get(sent.photoId)).toMatchObject({ ownerDid: store.did, kind: 'content' });

      // A name, or an id we do not hold, is no photo — in test as in live, so a sandbox never mints what live refuses.
      const test = apiKeys.resolve(apiKeys.issue(store.vendorId, 'secret', 'test').secret);
      for (const who of [caller, test]) expect(() => shipping.mint(order({ contentPhotoRef: 'contents.jpg' }), who)).toThrow(/We do not hold that photo of the contents/);
      // Another store's photo is not this one's to use.
      const other = merchant();
      const theirs = shipping.uploadPhoto({ dataUrl: PNG }, other.caller);
      expect(() => shipping.mint(order({ contentPhotoRef: theirs.photoId }), caller)).toThrow(/We do not hold that photo/);

      // A test mint checks it and keeps nothing; a live one makes it the parcel's evidence — and only that parcel's.
      expect(shipping.mint(order({ contentPhotoRef: sent.photoId }), test).simulated).toBe(true);
      expect(media.get(sent.photoId)!.link).toBeUndefined();
      const made = shipping.mint(order({ contentPhotoRef: sent.photoId }), caller);
      expect(media.get(sent.photoId)!.link).toEqual({ type: 'parcel', id: made.shipmentId });
      expect(parcels.get(made.shipmentId).contentPhotoRef).toBe(sent.photoId);
      expect(() => shipping.mint(order({ contentPhotoRef: sent.photoId, externalOrderId: 'SO-2' }), caller)).toThrow(/used for no other/);
    });

    it('never hands the merchant the collection code', () => {
      // The handover secret is the only thing between a stranger and the parcel, and it belongs to the
      // person collecting, in their own app. A merchant does not need it.
      domesticPair();
      const made = mint(order(), merchant().caller);
      expect(JSON.stringify(made)).not.toContain(parcels.get(made.shipmentId).collectionCode);
      expect(JSON.stringify(made)).not.toContain('collectionCode');
    });

    it('refuses a publishable key and a stranger — a credential that ships things is not a page credential', () => {
      domesticPair();
      const store = vendors.register({ name: 'Page Key Store', country: 'KE' });
      const pk = apiKeys.resolve(apiKeys.issue(store.vendorId, 'publishable', 'live').secret);
      expect(() => mint(order(), pk)).toThrow(/secret key/);
      expect(() => mint(order(), ANONYMOUS)).toThrow(/secret key/);
    });

    it('asks for the two things a shipment cannot be sent without', () => {
      domesticPair();
      const { caller } = merchant();
      expect(() => mint(order({ buyerMobile: '  ' }), caller)).toThrow(/somebody has to be told/i);
      expect(() => mint(order({ contentPhotoRef: '' }), caller)).toThrow(/photo of the contents/i);
    });

    it('runs a TEST key through every check and then commits nothing', () => {
      // The whole promise of a sandbox: a request refused in test is refused live for the same reason, and
      // one that works in test would have worked. What it cannot give you is something to track.
      domesticPair();
      const before = parcels.list({}).length;
      const made = mint(order(), merchant('test').caller);

      expect(made.mode).toBe('test');
      expect(made.simulated).toBe(true);
      expect(made.shipmentId).toMatch(/^test_/);
      expect(made.price.amount).toBeGreaterThan(0); // priced by the same arithmetic a live one is
      expect(made.collect.name).toBe('Kisumu Duka');
      expect(made.did).toBeUndefined(); // nothing to track, and it does not pretend otherwise
      expect(made.label).toBeUndefined();
      expect(parcels.list({}).length).toBe(before); // no parcel
    });

    it('refuses in test for exactly the reasons it refuses live', () => {
      domesticPair();
      const live = merchant('live').caller;
      const test = merchant('test').caller;
      const tooBig = order({ dimensionsCm: { l: 200, w: 120, h: 120 }, weightKg: 400 });
      const nowhere = order({ to: { country: 'KE', area: 'Nowhere' } });

      for (const caller of [live, test]) {
        expect(() => mint(tooBig, caller)).toThrow(/dedicated freight/);
        expect(() => mint(nowhere, caller)).toThrow(/no collection point in Nowhere/);
        expect(() => mint(order({ contentPhotoRef: '' }), caller)).toThrow(/photo/i);
      }
    });

    it('will not sell a border crossing that cannot legally travel, in either mode', () => {
      shop('Nairobi CBD', 'Nairobi', NAIROBI);
      shop("Bambi's Super Market", 'AddisAbaba', ADDIS, 'ET');
      corridors.addCorridor({ name: 'Nairobi–Addis', originZone: 'Nairobi', destZone: 'AddisAbaba' });
      const abroad = order({ to: { country: 'ET', area: 'AddisAbaba' } });

      // Round 13 — a parcel crossing a border goes with its commercial invoice, in either mode.
      expect(() => mint(abroad, merchant('test').caller)).toThrow(/needs its commercial invoice/);
      expect(() => mint({ ...abroad, items: [{ name: 'Ankara shirt', qty: 2 }], subtotal: 3400 }, merchant('live').caller)).toThrow(/needs its commercial invoice/);
      const invoice = { number: 'INV-77', currency: 'KES', importer: { name: 'Abebe Kebede' }, lines: [{ description: 'Ankara shirt', quantity: 2, netKg: 0.6, unitValue: 1700, originCountry: 'KE' }], declare: true };
      const made = mint({ ...abroad, invoice } as never, merchant('live').caller);
      expect(made.route.crossesBorder).toBe(true);
      expect(made.papers).toEqual({ number: 'INV-77', copies: 3, currency: 'KES', totalValue: 3400 });
      // The declaration a border officer reads is the invoice's: its lines and its total.
      expect(parcels.get(made.shipmentId).customs).toMatchObject({ declaredValue: 3400, currency: 'KES', contents: expect.stringContaining('Ankara shirt') });
      // A shipment staying inside a country needs no invoice, and is told so rather than having one quietly dropped.
      shop('Kisumu Duka', 'Kisumu', KISUMU);
      corridors.addCorridor({ name: 'Nairobi–Kisumu', originZone: 'Nairobi', destZone: 'Kisumu' });
      expect(() => mint(order({ invoice }) as never, merchant('live').caller)).toThrow(/does not cross a border/);
    });

    it('a parcel crossing a border goes with its papers: the buyer’s address as entered, read back, printed, corrected until it is handed in — and the shop looks for them first', () => {
      const from = shop('Nairobi CBD', 'Nairobi', NAIROBI);
      const to = shop("Bambi's Super Market", 'AddisAbaba', ADDIS, 'ET');
      corridors.addCorridor({ name: 'Nairobi–Addis', originZone: 'Nairobi', destZone: 'AddisAbaba' });
      const abroad = order({ to: { country: 'ET', area: 'AddisAbaba' }, weightKg: 2 });
      const lines = [
        { description: 'Ankara shirt', quantity: 2, netKg: 0.6, unitValue: 1700, originCountry: 'KE', hsCode: '6205.20' },
        { description: 'Kitenge scarf', quantity: 1, netKg: 0.2, unitValue: 900, originCountry: 'KE' },
      ];
      // The address the store and the buyer settled on, on three lines: carried exactly so.
      const home = 'Bole Road, House 12\nNear the Edna Mall\nAddis Ababa';
      const papersOf = (over: Record<string, unknown> = {}) => ({ number: 'INV-1', currency: 'KES', importer: { name: 'Abebe Kebede', address: home }, lines, declare: true, ...over });
      const { store, caller } = merchant('live');

      // A test key: every check, and its papers as they would be — nothing kept.
      expect(mint({ ...abroad, invoice: papersOf({ number: 'T-1' }) } as never, merchant('test').caller).papers).toEqual({ number: 'T-1', copies: 3, currency: 'KES', totalValue: 4300 });
      // Refused before anything exists, in words naming what is wrong.
      expect(() => mint({ ...abroad, invoice: papersOf({ declare: false }) } as never, caller)).toThrow(/Confirm the declaration/);
      expect(() => mint({ ...abroad, invoice: papersOf({ importer: { name: 'Abebe', address: 'x'.repeat(301) } }) } as never, caller)).toThrow(/whole or not at all/);
      expect(() => mint({ ...abroad, invoice: papersOf({ lines: [{ ...lines[0], hsCode: '62' }] }) } as never, caller)).toThrow(/HS code is 6 to 10 digits/);
      expect(() => mint({ ...abroad, invoice: papersOf({ lines: [{ ...lines[0], netKg: 5 }] }) } as never, caller)).toThrow(/more than the parcel's 2 kg/);
      expect(parcels.list({}).filter((p) => p.vendorId === store.vendorId)).toHaveLength(0);

      const made = mint({ ...abroad, invoice: papersOf() } as never, caller);
      const read = shipping.papers(made.shipmentId, caller);
      expect(read.current).toMatchObject({
        number: 'INV-1',
        exporter: { name: store.name, country: 'KE' },
        importer: { name: 'Abebe Kebede', address: home, country: 'ET' },
        importerAddressFrom: 'entered',
        totalValue: 4300,
        totalNetKg: 0.8,
        grossKg: 2,
        statedGrossKg: 2,
        copies: 3,
        signed: { for: store.name },
      });
      // The store's own HS code where it gave one; none of ours where it gave none.
      expect(read.current!.lines[0].hsCode).toBe('620520');
      expect(read.current!.lines[1]).not.toHaveProperty('hsCode');
      expect(read.current!.fingerprint).toMatch(/^[0-9a-f]{64}$/);
      // Three copies, one a page, the address on its own three lines.
      const page = shipping.papersPage(made.shipmentId, caller);
      expect(page.match(/<section class="copy">/g)).toHaveLength(3);
      expect(page).toContain('Bole Road, House 12<br>Near the Edna Mall<br>Addis Ababa');
      expect(page).toContain(`Parcel ${made.shipmentId}`);
      expect(page).toContain('outside of the parcel, with its label');
      // Papers name the buyer: never with a publishable key, never another store's.
      const publishable = apiKeys.resolve(apiKeys.issue(store.vendorId, 'publishable', 'live').secret);
      expect(() => shipping.papers(made.shipmentId, publishable)).toThrow(/secret key/);
      expect(() => shipping.papers(made.shipmentId, merchant('live').caller)).toThrow(/No shipment/);

      // Corrected before it is handed in — the buyer chose to collect at the shop: a new invoice, the old one kept.
      const fixed = shipping.correctPapers(made.shipmentId, papersOf({ number: 'INV-1b', importer: { name: 'Abebe Kebede' } }) as never, caller);
      expect(fixed).toMatchObject({ number: 'INV-1b', importerAddressFrom: 'shop', supersedes: read.current!.invoiceId, statedGrossKg: 2 });
      expect(fixed.importer.address).toContain(`c/o ${to.shopName}`);
      expect(shipping.papers(made.shipmentId, caller)).toMatchObject({ current: { number: 'INV-1b' }, earlier: [{ number: 'INV-1', supersededBy: fixed.invoiceId }], correctable: true });

      // The label says where the papers are; the shop looks for them before it takes the parcel in.
      expect(parcels.labelFor(made.shipmentId).svg).toContain('Customs papers in the pouch');
      expect(() => parcels.intakeInbound(made.shipmentId, from.did)).toThrow(/look for its commercial invoice/);
      expect(parcels.get(made.shipmentId).status).toBe('Created');
      parcels.intakeInbound(made.shipmentId, from.did, true);
      expect(parcels.get(made.shipmentId)).toMatchObject({ status: 'At_PUDO', papersSeen: { by: from.did } });
      // In a shop's hands, its papers travel as they are.
      expect(() => shipping.correctPapers(made.shipmentId, papersOf({ number: 'INV-1c' }) as never, caller)).toThrow(/travel as they are/);
      expect(shipping.papers(made.shipmentId, caller).correctable).toBe(false);
    });

    it('spends an idempotency key at most once, through the endpoint', async () => {
      // The half that is not safe to repeat. A dropped response leaves a merchant unable to tell a request
      // that failed from one that succeeded silently, and both of their options are wrong without this.
      domesticPair();
      const { caller } = merchant();
      const dto = order({ contentPhotoRef: photoOf(caller.vendorId!) }) as never;

      const first = (await controller.mint(dto, caller, 'order-88')) as { shipmentId: string; replayed: boolean };
      const again = (await controller.mint(dto, caller, 'order-88')) as { shipmentId: string; replayed: boolean };

      expect(first.replayed).toBe(false);
      expect(again.replayed).toBe(true);
      expect(again.shipmentId).toBe(first.shipmentId); // the same shipment, not a second one
      expect(parcels.list({}).filter((p) => p.externalOrderId === 'SO-1')).toHaveLength(1);

      // The same name for a different order is the merchant's own bookkeeping going wrong — refused.
      await expect(controller.mint(order({ weightKg: 9 }) as never, caller, 'order-88')).rejects.toThrow(/already used/);
    });

    it('mints at the price the buyer was SHOWN, not the one the world moved to', () => {
      // The whole point. Between the product page and the checkout, everything a price rests on is free to
      // move — a shop's own advertised rate, a margin, a carrier range. Neither party did anything wrong,
      // and without this the buyer is simply charged the difference.
      const { from, to } = domesticPair();
      const { caller } = merchant();
      const quoted = shipping.quote({ from: { pointId: from.did }, to: { pointId: to.did }, size: 'M' }, caller);
      expect(quoted.quoteId).toMatch(/^qt_/);

      agents.setPrice(to.did, 40); // the destination shop puts its rate up, as it is free to do

      const fresh = shipping.quote({ from: { pointId: from.did }, to: { pointId: to.did }, size: 'M' }, caller);
      expect(fresh.price.amount).toBeGreaterThan(quoted.price.amount); // the world really did move

      const made = mint({ quoteId: quoted.quoteId, buyerMobile: '+254700999', contentPhotoRef: 'c.jpg' }, caller);
      expect(made.price.amount).toBe(quoted.price.amount);
      expect(parcels.get(made.shipmentId).shipmentCost).toBe(quoted.price.amount);
    });

    it('holds a price only for somebody it will recognise later', () => {
      // An anonymous quote is a calculation; a keyed one is a promise. We cannot promise a price to
      // somebody we have no way to know at the counter — and it is the honest reason a key is worth having.
      domesticPair();
      expect(shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { country: 'KE', area: 'Kisumu' }, size: 'M' }).quoteId).toBeUndefined();
    });

    it('spends a quote once, and only once a shipment exists', () => {
      domesticPair();
      const { caller } = merchant();
      const quoted = shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { country: 'KE', area: 'Kisumu' }, size: 'M' }, caller);

      // A mint that THREW leaves the price held: the merchant fixes what was wrong and redeems the same
      // promise, rather than going back to the buyer with a different number.
      expect(() => mint({ quoteId: quoted.quoteId, buyerMobile: '+254700999', contentPhotoRef: '' }, caller)).toThrow(/photo/i);
      expect(quoteBook.get(quoted.quoteId!)?.redeemedAt).toBeUndefined();

      const made = mint({ quoteId: quoted.quoteId, buyerMobile: '+254700999', contentPhotoRef: 'c.jpg' }, caller);
      expect(quoteBook.get(quoted.quoteId!)?.redeemedAs).toBe(made.shipmentId);
      // One name, one shipment. A promise made for one parcel is not a licence to mint ten at a stale price.
      expect(() => mint({ quoteId: quoted.quoteId, buyerMobile: '+254700999', contentPhotoRef: 'c.jpg' }, caller)).toThrow(/already been used/);
    });

    it('refuses a quote that has expired, that belongs to somebody else, or that was made in the other world', () => {
      domesticPair();
      const mine = merchant();
      const theirs = merchant();
      const quoted = shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { country: 'KE', area: 'Kisumu' }, size: 'M' }, mine.caller);
      const body = { quoteId: quoted.quoteId, buyerMobile: '+254700999', contentPhotoRef: 'c.jpg' };

      // A stranger's quote reads as one that never existed: that an id they guessed belongs to a real
      // merchant is a fact they have not earned.
      expect(() => mint(body, theirs.caller)).toThrow(/No such quote/);

      const testKey = apiKeys.resolve(apiKeys.issue(mine.store.vendorId, 'secret', 'test').secret);
      expect(() => mint(body, testKey)).toThrow(/cannot be used with a test one/);

      const held = quoteBook.get(quoted.quoteId!)!;
      held.expiresAt = new Date(Date.now() - 1000).toISOString();
      expect(() => mint(body, mine.caller)).toThrow(/expired/);
    });

    it('holds the price, not the world', () => {
      // A held quote survives the route getting dearer — that is the promise. It must not survive the
      // route becoming impossible: minting into a shop that has stopped taking parcels would turn a price
      // promise into an undeliverable parcel.
      const { to } = domesticPair();
      const { caller } = merchant();
      const quoted = shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { country: 'KE', area: 'Kisumu' }, size: 'M' }, caller);

      agents.setAvailability(to.did, false); // merely closed for the day — still honoured
      expect(mint({ quoteId: quoted.quoteId, buyerMobile: '+254700999', contentPhotoRef: 'c.jpg' }, caller).price.amount).toBe(quoted.price.amount);

      const second = shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { pointId: to.did }, size: 'M' }, caller);
      gate.chargeShipping(to.did, 50 + TRADE_CREDIT_LIMIT, 'drain'); // float AND credit line spent → LOCKED
      agents.refreshLock(to.did);
      expect(agents.get(to.did).status).toBe('LOCKED');
      expect(() => mint({ quoteId: second.quoteId, buyerMobile: '+254700999', contentPhotoRef: 'c.jpg' }, caller)).toThrow(/no longer taking parcels/);
    });

    it('will not mint a held price into a shop that has since been held over its ID', () => {
      const { to } = domesticPair();
      const { caller } = merchant();
      const quoted = shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { pointId: to.did }, size: 'M' }, caller);
      agents.holdForId(to.did, { reference: 'ID-TEST-HELD', at: new Date().toISOString() });
      expect(() => mint({ quoteId: quoted.quoteId, buyerMobile: '+254700999', contentPhotoRef: 'c.jpg' }, caller)).toThrow(/no longer taking parcels/);
    });

    it('2026-12-07: a held price that names a road route has the route asked again at the mint, before anything is written — refused by name, nothing billed, the price still held (the second review of W5)', () => {
      // What this proves is the ORDER: the route is asked before the parcel is written or the price spent. This setting has no
      // road route at all, so the route's own answer is "not sent yet". That a route whose fleet SeeBuyGet staff stopped is asked
      // as a new booking, and refuses, is proved in cross-border.spec (roadStillBookable, beside the stop) — the third review.
      domesticPair();
      const { caller } = merchant();
      const quoted = shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { country: 'KE', area: 'Kisumu' }, size: 'M' }, caller);
      quoteBook.get(quoted.quoteId!)!.quote.byRoad = { from: 'NL', to: 'BG', hubMdpId: 'mdp-sof', hubName: 'Sofia Central Hub', fleetDid: 'did:fleet:balkan', fleetName: 'Balkan Line' };
      const before = parcels.list({}).length;
      expect(() => mint({ quoteId: quoted.quoteId, buyerMobile: '+254700999', contentPhotoRef: 'c.jpg' }, caller)).toThrow(/^Parcels to Bulgaria are not sent from the Netherlands yet/);
      expect(parcels.list({}).length).toBe(before);
      expect(quoteBook.get(quoted.quoteId!)?.redeemedAt).toBeUndefined();
    });

    it('will not be told two different things about one shipment', () => {
      domesticPair();
      const { caller } = merchant();
      const quoted = shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { country: 'KE', area: 'Kisumu' }, size: 'M' }, caller);
      expect(() =>
        mint({ quoteId: quoted.quoteId, size: 'L', buyerMobile: '+254700999', contentPhotoRef: 'c.jpg' }, caller),
      ).toThrow(/not both/);
      expect(() => mint({ buyerMobile: '+254700999', contentPhotoRef: 'c.jpg' }, caller)).toThrow(/Send a quoteId, or say where/);
    });

    it('lets a developer rehearse the same checkout without minting a fresh quote each time', () => {
      // A dry run makes no commitment, and spending a name IS one. Same rule, not an exception to it.
      domesticPair();
      const { caller } = merchant('test');
      const quoted = shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { country: 'KE', area: 'Kisumu' }, size: 'M' }, caller);
      const body = { quoteId: quoted.quoteId, buyerMobile: '+254700999', contentPhotoRef: 'c.jpg' };
      expect(mint(body, caller).simulated).toBe(true);
      expect(mint(body, caller).simulated).toBe(true);
      expect(quoteBook.get(quoted.quoteId!)?.redeemedAt).toBeUndefined();
    });

    it('says so plainly when the store cannot pay for it', () => {
      // Not an error: the shipment exists and is waiting on money. A label is a claim on the network, so
      // it does not issue until it is paid for.
      domesticPair();
      const store = vendors.register({ name: 'Broke Store', country: 'KE' }); // no top-up
      const caller = apiKeys.resolve(apiKeys.issue(store.vendorId, 'secret', 'live').secret);
      const made = mint(order(), caller);
      expect(made.paid).toBe(false);
      expect(made.label).toBeUndefined();
    });
  });

  it('where its country keeps zones, an area is the price zone a shop stands in — by its name or its code; elsewhere the name it typed (D3, 2026-11-09)', () => {
    const { to } = domesticPair();
    shop("Bambi's Super Market", 'AddisAbaba', ADDIS, 'ET');
    const square = (c: { lat: number; lng: number }) => [[c.lng - 0.05, c.lat - 0.05], [c.lng + 0.05, c.lat - 0.05], [c.lng + 0.05, c.lat + 0.05], [c.lng - 0.05, c.lat + 0.05], [c.lng - 0.05, c.lat - 0.05]];
    const file = JSON.stringify({ type: 'FeatureCollection', features: [['Nairobi City', NAIROBI], ['Kisumu Central', KISUMU]].map(([name, c]) => ({ type: 'Feature', properties: { shapeName: name }, geometry: { type: 'Polygon', coordinates: [square(c as { lat: number; lng: number })] } })) });
    const ke = 'sbg-ke';
    zones.importAreas(ke, { geojson: file, source: 'A test survey', licence: 'CC BY 4.0', attribution: 'Its contributors' }, 'N');
    zones.publish(ke, undefined, 'N');
    expect(controller.areas()).toEqual([
      { country: 'ET', areas: ['AddisAbaba'] },
      { country: 'KE', areas: ['Kisumu Central', 'Nairobi City'] },
    ]);
    const kisumu = zones.zoneAt('KE', KISUMU)!.code;
    const q = shipping.quote({ from: { country: 'KE', area: 'nairobi city' }, to: { country: 'KE', area: 'Kisumu Central' }, dimensionsCm: { l: 30, w: 20, h: 10 }, weightKg: 2 });
    expect(q.to).toMatchObject({ pointId: to.did, area: 'Kisumu Central', areaCode: kisumu });
    expect(shipping.quote({ from: { country: 'KE', area: 'Nairobi City' }, to: { country: 'KE', area: kisumu }, size: 'M' }).to.pointId).toBe(to.did);
    // The name the shop typed is no longer its area there: one way of naming a place per country.
    expect(() => shipping.quote({ from: { country: 'KE', area: 'Nairobi' }, to: { country: 'KE', area: 'Kisumu' }, size: 'M' })).toThrow(/no collection point in Nairobi/);
  });

  it('lists the countries and areas a picker is built from, and no half-signed-up shop', () => {
    domesticPair();
    shop("Bambi's Super Market", 'AddisAbaba', ADDIS, 'ET');
    shop('Half Signed Up', 'Nakuru', { lat: -0.3, lng: 36.07 }, 'KE', false);

    expect(controller.areas()).toEqual([
      { country: 'ET', areas: ['AddisAbaba'] },
      { country: 'KE', areas: ['Kisumu', 'Nairobi'] }, // Nakuru is not an area we serve — nobody there is live
    ]);
  });

  /**
   * After the mint, a shipment lived only in the merchant console. A store that created it through the API
   * could not ask where it was, and could not call it off — so an integration had one door in and none out,
   * and the answer to "the buyer changed their mind" was "log in".
   */
  describe('reading and cancelling what you created', () => {
    const merchant = (mode: 'test' | 'live' = 'live') => {
      const store = vendors.register({ name: `Store ${(seq += 1)}`, country: 'KE' });
      vendors.topUp(store.vendorId, 500);
      return { store, caller: apiKeys.resolve(apiKeys.issue(store.vendorId, 'secret', mode).secret) };
    };
    const publishable = (vendorId: string) => apiKeys.resolve(apiKeys.issue(vendorId, 'publishable', 'live').secret);
    const order = (over: Record<string, unknown> = {}) => ({
      from: { country: 'KE', area: 'Nairobi' },
      to: { country: 'KE', area: 'Kisumu' },
      dimensionsCm: { l: 30, w: 20, h: 10 },
      weightKg: 2,
      buyerMobile: '+254700999',
      contentPhotoRef: 'contents.jpg',
      ...over,
    });

    it('reads back its state, at the price it was SOLD at', () => {
      // The price comes off the parcel, never from a fresh quote. Re-pricing on read would have this
      // endpoint disagree with the merchant's own invoice for the same shipment.
      domesticPair();
      const { caller } = merchant();
      const made = mint(order({ externalOrderId: 'SO-READ' }), caller);

      const read = shipping.shipment(made.shipmentId, caller);
      expect(read).toMatchObject({
        shipmentId: made.shipmentId,
        externalOrderId: 'SO-READ',
        status: 'Created',
        paid: true,
        cancellable: true,
      });
      expect(read.price).toEqual(made.price);
    });

    it('does not put the collection code on a pollable read', () => {
      // The same rule the mint already keeps. The store learns the code on the ready_for_pickup callback,
      // when it is useful; on a read it would sit in every log that ever recorded a response body.
      domesticPair();
      const { caller } = merchant();
      const made = mint(order(), caller);
      const read = shipping.shipment(made.shipmentId, caller);
      expect(JSON.stringify(read)).not.toContain(parcels.get(made.shipmentId).collectionCode);
    });

    it('answers NOT FOUND for somebody else’s shipment, never FORBIDDEN', () => {
      // "You may not see this" tells a stranger the id is real. Worth nothing to the owner, and something
      // to anybody working through a list of ids.
      domesticPair();
      const mine = merchant();
      const theirs = merchant();
      const made = mint(order(), mine.caller);
      expect(() => shipping.shipment(made.shipmentId, theirs.caller)).toThrow(/No shipment/);
    });

    it('says plainly that a TEST shipment was never created', () => {
      // A test mint runs every check and commits nothing. A bare 404 here reads like a bug in the
      // merchant's own integration, which is exactly the wrong thing for a sandbox to teach.
      domesticPair();
      const { caller } = merchant('test');
      const made = mint(order(), caller);
      expect(made.simulated).toBe(true);
      expect(() => shipping.shipment(made.shipmentId, caller)).toThrow(/simulated shipment/);
    });

    it('cancels a shipment nobody has picked up yet', () => {
      domesticPair();
      const { caller } = merchant();
      const made = mint(order(), caller);

      const cancelled = shipping.cancelShipment(made.shipmentId, caller, 'buyer changed their mind');
      expect(cancelled.status).toBe('Voided');
      expect(cancelled.cancellable).toBe(false);
      expect(parcels.get(made.shipmentId).status).toBe('Voided');
    });

    it('needs a SECRET key to cancel, exactly as it does to create', () => {
      // A credential that can undo a shipment must never sit in a page. A publishable key asks prices.
      domesticPair();
      const { store, caller } = merchant();
      const made = mint(order(), caller);
      expect(() => shipping.cancelShipment(made.shipmentId, publishable(store.vendorId))).toThrow(/secret key/);
      expect(parcels.get(made.shipmentId).status).toBe('Created');
    });

    it('refuses once somebody is actually carrying it', () => {
      // Not a limitation to apologise for: past this point calling it off is a conversation, not an API
      // call. The window is the network's own rule, not a second one invented for the API.
      domesticPair();
      const { caller } = merchant();
      const made = mint(order(), caller);
      parcels.get(made.shipmentId).status = 'On_Bus';
      expect(() => shipping.cancelShipment(made.shipmentId, caller)).toThrow(/cannot be called off on the road/);
      expect(shipping.callOffPreview(made.shipmentId, caller)).toMatchObject({ outcome: 'no', why: 'A driver is carrying it: it cannot be called off on the road.' });
    });

    it('at a hub, says first what bringing it back costs — then brings it back to the shop it was handed in at as a new shipment (2026-10-27)', () => {
      const { from } = domesticPair();
      const { store, caller } = merchant();
      const made = mint(order({ externalOrderId: 'SO-HUB' }), caller);
      // Taken in at the shop, and on at a hub serving both towns.
      parcels.intakeInbound(made.shipmentId, from.did);
      const hub = mdps.register({ name: 'Naivasha Hub', zones: ['Nairobi', 'Kisumu'], location: { lat: -0.72, lng: 36.43 } }, { approvedBy: 'staff' });
      Object.assign(parcels.get(made.shipmentId), { status: 'At_MDP', atMdpId: hub.mdpId });
      // Before: refunded in full while it was at the shop; now, brought back at a price.
      const ask = shipping.callOffPreview(made.shipmentId, caller);
      expect(ask).toMatchObject({ outcome: 'bring_back', backTo: 'Nairobi CBD', atHub: 'Naivasha Hub', currency: 'KES' });
      const before = vendors.balanceOf(store.vendorId);
      const called = shipping.cancelShipment(made.shipmentId, caller, 'the buyer cancelled');
      expect(called).toMatchObject({ shipmentId: made.shipmentId, status: 'Returned', cancellable: false, returnShipmentId: expect.stringMatching(/^PUD-/) });
      expect(vendors.balanceOf(store.vendorId)).toBeCloseTo(before - ask.amount!, 2);
      // The shipment bringing it back is the store's own to read: its price, and which one it brings back.
      const back = shipping.shipment(called.returnShipmentId!, caller);
      expect(back).toMatchObject({ status: 'At_MDP', externalOrderId: 'SO-HUB', returnOf: made.shipmentId, paid: true, price: { currency: 'KES', amount: ask.amount } });
      // And the preview, asked again, says it is on its way back.
      expect(shipping.callOffPreview(made.shipmentId, caller)).toMatchObject({ outcome: 'no', why: `It is on its way back already, as ${called.returnShipmentId}.` });
    });

    it('at a hub, not handed in at a shop: names where it comes back to — a collection point, or its own door as a load (2026-10-27)', () => {
      const { from } = domesticPair();
      const { store, caller } = merchant();
      const made = mint(order({ externalOrderId: 'SO-PICK' }), caller);
      const hub = mdps.register({ name: 'Naivasha Hub', zones: ['Nairobi', 'Kisumu'], location: { lat: -0.72, lng: 36.43 } }, { approvedBy: 'staff' });
      Object.assign(parcels.get(made.shipmentId), { status: 'At_MDP', atMdpId: hub.mdpId, originAgentDid: undefined });
      vendors.setCollectionPoint(store.vendorId, { label: 'Warehouse gate 2', zone: 'Nairobi', location: { lat: -1.3, lng: 36.85 } });
      expect(shipping.callOffPreview(made.shipmentId, caller)).toEqual({ parcelId: made.shipmentId, outcome: 'pick', atHub: 'Naivasha Hub', door: 'Warehouse gate 2' });
      expect(shipping.callOffPreview(made.shipmentId, caller, from.did)).toMatchObject({ outcome: 'bring_back', backTo: 'Nairobi CBD' });
      const door = shipping.callOffPreview(made.shipmentId, caller, 'door');
      expect(door).toMatchObject({ outcome: 'to_door', backTo: 'Warehouse gate 2', currency: 'KES' });
      // Without saying where, it is refused and nothing changes.
      expect(() => shipping.cancelShipment(made.shipmentId, caller, 'buyer cancelled')).toThrow(/say where it comes back to/);
      const called = shipping.cancelShipment(made.shipmentId, caller, 'buyer cancelled', { backTo: 'door', maxSpend: door.suggestedMax });
      expect(called).toMatchObject({ status: 'Returned', cancellable: false, returnLoad: expect.stringMatching(/^FRT-/) });
    });

    it('cannot cancel a stranger’s shipment either', () => {
      domesticPair();
      const mine = merchant();
      const theirs = merchant();
      const made = mint(order(), mine.caller);
      expect(() => shipping.cancelShipment(made.shipmentId, theirs.caller)).toThrow(/No shipment/);
      expect(parcels.get(made.shipmentId).status).toBe('Created');
    });
  });
});

describe('the public rate limit', () => {
  /** A minimal context: the guard only ever reads the decorator's spec and who is calling. */
  const contextFor = (ip: string, handler: () => void): ExecutionContext =>
    ({
      getHandler: () => handler,
      getClass: () => class {},
      switchToHttp: () => ({ getRequest: () => ({ ip, route: { path: '/v1/sbg/shipping/quotes' } }) }),
    }) as unknown as ExecutionContext;

  it('lets an unmarked route through untouched', () => {
    const guard = new RateLimitGuard(new Reflector());
    expect(guard.canActivate(contextFor('1.1.1.1', () => undefined))).toBe(true);
  });

  it('counts per caller, and says how long to wait', () => {
    // An endpoint anybody can call is an endpoint anybody can call a million times — the whole reason this
    // exists. One caller running out must not touch another.
    const reflector = { getAllAndOverride: () => ({ limit: 2, windowSec: 60 }) } as unknown as Reflector;
    const guard = new RateLimitGuard(reflector);
    const handler = () => undefined;

    expect(guard.canActivate(contextFor('1.1.1.1', handler))).toBe(true);
    expect(guard.canActivate(contextFor('1.1.1.1', handler))).toBe(true);
    expect(() => guard.canActivate(contextFor('1.1.1.1', handler))).toThrow(/try again in \d+s/);
    expect(guard.canActivate(contextFor('2.2.2.2', handler))).toBe(true); // a different caller is unaffected
  });

  it('forgets a caller once their window has passed', () => {
    const reflector = { getAllAndOverride: () => ({ limit: 1, windowSec: 60 }) } as unknown as Reflector;
    const guard = new RateLimitGuard(reflector);
    const handler = () => undefined;
    jest.useFakeTimers({ now: new Date('2026-08-26T10:00:00Z') });
    try {
      expect(guard.canActivate(contextFor('1.1.1.1', handler))).toBe(true);
      expect(() => guard.canActivate(contextFor('1.1.1.1', handler))).toThrow();
      jest.setSystemTime(new Date('2026-08-26T10:01:01Z'));
      expect(guard.canActivate(contextFor('1.1.1.1', handler))).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });
});
