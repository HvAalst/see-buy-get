import { Test } from '@nestjs/testing';
import { ConsignmentNoteService } from './consignment-note.service';
import { DepartureNoteService } from './departure-note.service';
import { NoteArchiveService } from './note-archive.service';
import { BorderManifestService } from './border-manifest.service';
import { CommercialInvoiceService } from './commercial-invoice.service';
import { LoadPassageService } from './load-passage.service';
import { NoteBundleService } from './note-bundle.service';
import { DestinationService } from './destination.service';
import { MAIL_SENDER } from '../../foundation/mail/mail.types';
import { OutboxMailSender } from '../../foundation/mail/outbox-mail.sender';
import { MailService } from '../../foundation/mail/mail.service';
import { CompanyDocumentService } from '../../foundation/entity/company-documents.service';
import { HandleService } from '../../foundation/handle/handle.service';
import { HandleDirectory } from './handle-directory.service';
import { BusinessService } from './business.service';
import { BusinessMemberGuard } from './business-member.guard';
import { BusinessClientService } from './business-client.service';
import { BorderRuleService } from './border-rules.service';
import { CompanyReadinessService } from '../../foundation/entity/company-readiness.service';
import { AgentService } from './agent.service';
import { GazetteerGeocoder, GEOCODER } from './geocoder';
import { HeuristicRouter, ROUTER } from './router';
import { RoadRouter } from './road-router';
import { WalletGateService } from './wallet-gate.service';
import { CorridorService } from './corridor.service';
import { DamageReportService } from './damage-report.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { ParcelService } from './parcel.service';
import { ShopChoiceService } from './shop-choice.service';
import { ZoneMapService } from './zone-map.service';
import { BusinessRateService } from './business-rate.service';
import { PriceCardService } from './price-card.service';
import { CounterPriceService } from './counter-price.service';
import { PriceReportService } from './price-report.service';
import { CatchmentService } from './catchment.service';
import { RoadMapService } from './road-map.service';
import { SIZE_UNITS, SIZE_WEIGHT_KG } from './pudo.config';
import { CargoService } from './cargo.service';
import { SbgController } from './pudo.controller';
import { IdentityController } from './identity.controller';
import { MediaService } from './media.service';
import { MonitorService } from './monitor.service';
import { RatingService } from './rating.service';
import { GraduationService } from './graduation.service';
import { VendorService } from './vendor.service';
import { VendorCallbackService } from './vendor-callback.service';
import { ShelfService } from './shelf.service';
import { DropOffHoldService } from './drop-off-hold.service';
import { PickupAheadService } from './pickup-ahead.service';
import { DropOffMoveService } from './drop-off-move.service';
import { RoutePlanService } from './route-plan.service';
import { JourneyPlanService } from './journey-plan.service';
import { RoutingService } from './routing.service';
import { MdpService } from './mdp.service';
import { BagClosureService } from './bag-closure.service';
import { ToteService } from './tote.service';
import { ConsignmentService } from './consignment.service';
import { ImportService } from './import.service';
import { SiteService } from './site.service';
import { TransitAuthorityService } from './transit-authority.service';
import { FieldObservationService } from './field-observation.service';
import { ContainerBoxService } from './container-box.service';
import { EmptyDepotService } from './empty-depot.service';
import { DepotArrivalService } from './depot-arrival.service';
import { ContactCardService } from './contact-card.service';
import { VehicleService } from './vehicle.service';
import { DriverService } from './driver.service';
import { FleetService } from './fleet.service';
import { DispatchService } from './dispatch.service';
import { RouteConstraintService } from './route-constraint.service';
import { MarketPulseStore } from './market-pulse.store';
import { MarketPulseService } from './market-pulse.service';
import { FleetManagerService } from './fleet-manager.service';
import { FleetMoveService } from './fleet-move.service';
import { FleetOfferService } from './fleet-offer.service';
import { EmailCodeService } from './email-code.service';
import { AccountRecoveryService } from './account-recovery.service';
import { AccountService } from './account.service';
import { OtpService } from './otp.service';
import { PersonService } from './person.service';
import { PasskeyService } from './passkey.service';
import { InviteService } from './invite.service';
import { DigitalTwinService } from '../m7/digital-twin.service';
import { TrackingService } from '../m4/tracking.service';
import { TrackingContextService } from '../m4/tracking-context.service';
import { NormalizationService } from '../m4/normalization.service';
import { ConnectorRegistry, MobileSdkConnector, RestCarrierConnector } from '../m4/connectors/connectors';
import { WalletService } from '../m1/wallet/wallet.service';
import { AuthService } from '../../foundation/auth/auth.service';
import { ShopStaffService } from './shop-staff.service';
import { DidService } from '../../foundation/did/did.service';
import { EntityService } from '../../foundation/entity/entity.service';
import { EntityAdminService } from '../../foundation/entity/entity-admin.service';
import { OperatorAccountService } from '../../foundation/entity/operator-account.service';
import { PresenceService } from '../../foundation/presence/presence.service';
import { InterestService } from '../../foundation/interest/interest.service';
import { DepartureService } from './departure.service';
import { BooksService } from '../../foundation/books/books.service';
import { FxService } from '../../foundation/money/fx.service';
import { BagPlanService } from './bag-plan.service';
import { ForthcomingService } from './forthcoming.service';
import { DockService } from './dock.service';
import { ApiKeyService } from './api-key.service';
import { IdentityVault } from '../../foundation/data-firewall/identity-vault.service';
import { OperationalStore } from '../../foundation/data-firewall/operational-store.service';
import { FieldEncryption } from '../../foundation/data-firewall/field-encryption.service';
import { LedgerService } from '../../foundation/ledger/ledger.service';
import { InMemoryLedgerAdapter } from '../../foundation/ledger/in-memory-ledger.adapter';
import { LEDGER_ADAPTER } from '../../foundation/ledger/ledger.types';
import { EventBus } from '../../foundation/events/event-bus.service';
import { PayoutService } from '../../foundation/payouts/payout.service';
import { ReturnService } from './return.service';
import { UnclaimedService } from './unclaimed.service';
import { MerchantRatingService } from './merchant-rating.service';
import { SandboxPayoutRail } from '../../foundation/payouts/sandbox-rail.adapter';
import { PAYOUT_RAIL } from '../../foundation/payouts/payout.types';
import { FundingService } from '../../foundation/funding/funding.service';
import { FundingPayerRegistrar } from './funding-payers';
import { SandboxFundingRail } from '../../foundation/funding/sandbox-funding-rail.adapter';
import { FUNDING_RAIL } from '../../foundation/funding/funding.types';
import { evidencePhotos } from '../../../test/content-photo';
import type { Mdp, Parcel, Tote } from './pudo.types';

/*
 * 2026-12-09 — A SORT ANSWER MEASURED UNDER LOAD (hub plan part 9: "the target is under 300 ms for one scan at 2,000 parcels an
 * hour. The server runs as one writer, so this is measured before a sort centre joins, not after").
 *
 * A network is seeded — one sort centre and its hubs, parcels in flight, bags — and parcels are sorted at the sort centre one
 * after another, as one writer takes them: each scan's answer, and the bag scanned to confirm it (a sort centre confirms each
 * sort, D5), timed apart. p50, p95 and the slowest are printed; p95 is held under 300 ms.
 *
 * TWO SIZES. GLOS_BENCH=on: the real one — 1 sort centre and 50 hubs, 20,000 parcels in flight, 2,000 bags, 200 scans — run by
 * hand, never in CI: it takes a minute of one CPU and a shared CI runner's clock says little about a server's. Without it (CI):
 * a small network, which checks the benchmark still runs, and — the index audit on, as in every test — that every lookup by
 * index gives what a full read gives. Sequential, one scan at a time: never a burst.
 *
 * What it does not measure: the database. Under Jest the stores are memory; in production each record written is a Postgres
 * write. So the records and bytes one sort writes are counted and printed too.
 */
const FULL = process.env.GLOS_BENCH === 'on';
const SIZE = FULL
  ? { hubs: 50, parcels: 20_000, bags: 2_000, scans: 200, warm: 10, fullHubs: 5, waiting: 30, inTransit: 400, centreFree: 300, shopBags: 120 }
  : { hubs: 4, parcels: 400, bags: 90, scans: 10, warm: 2, fullHubs: 1, waiting: 2, inTransit: 10, centreFree: 5, shopBags: 4 };
const TARGET_MS = 300;

/** Quantiles of what was measured, in milliseconds. */
function spread(ms: number[]): { n: number; p50: number; p95: number; max: number; mean: number } {
  const s = [...ms].sort((a, b) => a - b);
  const at = (q: number) => s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)] ?? 0;
  const r = (n: number) => Math.round(n * 100) / 100;
  return { n: s.length, p50: r(at(0.5)), p95: r(at(0.95)), max: r(s[s.length - 1] ?? 0), mean: r(s.reduce((a, b) => a + b, 0) / (s.length || 1)) };
}

const msSince = (t0: bigint) => Number(process.hrtime.bigint() - t0) / 1e6;
const drain = () => new Promise<void>((resolve) => setImmediate(resolve));

describe(`a sort answer at a sort centre, under load (hub plan part 9; ${FULL ? 'the full network' : 'the small network CI runs'})`, () => {
  const env = { worker: process.env.JEST_WORKER_ID, persist: process.env.GLOS_PERSIST };

  afterAll(() => {
    if (env.worker !== undefined) process.env.JEST_WORKER_ID = env.worker;
    if (env.persist === undefined) delete process.env.GLOS_PERSIST;
    else process.env.GLOS_PERSIST = env.persist;
  });

  it(`sorts ${SIZE.scans} parcels one after another, each answer under ${TARGET_MS} ms at p95`, async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        AgentService, WalletGateService, CorridorService, ParcelService, MonitorService, RatingService,
        GraduationService, VendorService, VendorCallbackService, ShelfService, DropOffHoldService, PickupAheadService, DropOffMoveService, RoutePlanService, JourneyPlanService, DamageReportService, RoutingService, MdpService, BagClosureService, BagPlanService, ForthcomingService, DockService, ToteService, ConsignmentService, ImportService, SiteService, TransitAuthorityService, FieldObservationService, ContainerBoxService, EmptyDepotService, DepotArrivalService, ContactCardService, VehicleService, DriverService, FleetService, DispatchService, RouteConstraintService, MarketPulseStore, MarketPulseService, FleetManagerService, FleetMoveService, FleetOfferService, EmailCodeService, AccountRecoveryService, AccountService, OtpService, PersonService, PasskeyService, InviteService, MediaService, CargoService, DigitalTwinService, TrackingService, TrackingContextService, NormalizationService,
        ConnectorRegistry, RestCarrierConnector, MobileSdkConnector,
        WalletService, AuthService, DidService, IdentityVault, OperationalStore, FieldEncryption, LedgerService, EventBus, EntityService, EntityAdminService, OperatorAccountService, ConsignmentNoteService, DepartureNoteService, NoteArchiveService, BorderManifestService, CommercialInvoiceService, LoadPassageService, NoteBundleService, DestinationService, MailService, OutboxMailSender, { provide: MAIL_SENDER, useExisting: OutboxMailSender }, PresenceService, InterestService, DepartureService, CompanyDocumentService, HandleService, HandleDirectory, BusinessService, BusinessMemberGuard, BusinessClientService, CompanyReadinessService, BorderRuleService, BooksService, FxService, ApiKeyService,
        ShopStaffService, ShopChoiceService, ZoneMapService, PriceCardService, BusinessRateService, CounterPriceService, PriceReportService, CatchmentService, RoadMapService,
        PayoutService, ReturnService, UnclaimedService, MerchantRatingService, SandboxPayoutRail, { provide: PAYOUT_RAIL, useExisting: SandboxPayoutRail },
        FundingService, FundingPayerRegistrar, SandboxFundingRail, { provide: FUNDING_RAIL, useExisting: SandboxFundingRail },
        { provide: LEDGER_ADAPTER, useClass: InMemoryLedgerAdapter },
        GazetteerGeocoder, { provide: GEOCODER, useExisting: GazetteerGeocoder },
        HeuristicRouter, RoadRouter, { provide: ROUTER, useExisting: RoadRouter },
      ],
      controllers: [SbgController, IdentityController],
    }).compile();
    // compile() runs no lifecycle hooks: what the app seeds at boot, seeded by hand (as pudo.service.spec does).
    moduleRef.get(EntityService).seed();
    moduleRef.get(JourneyPlanService).onModuleInit();
    moduleRef.get(FxService).seed();
    moduleRef.get(BooksService).reset();
    moduleRef.get(CatchmentService).onModuleInit();
    moduleRef.get(RoadMapService).onModuleInit();
    const photoBy = evidencePhotos(moduleRef);
    const agents = moduleRef.get(AgentService);
    const gate = moduleRef.get(WalletGateService);
    const corridors = moduleRef.get(CorridorService);
    const parcels = moduleRef.get(ParcelService);
    const mdps = moduleRef.get(MdpService);
    const totes = moduleRef.get(ToteService);
    const controller = moduleRef.get(SbgController);
    const staffLog = moduleRef.get(ShopStaffService);

    // --- the network: a sort centre, its hubs, a shop sending from the centre's area and one shop in each hub's ---
    const at = (i: number) => ({ lat: -1.28 + 0.05 * Math.sin(i), lng: 36.82 + 0.05 * Math.cos(i) });
    const centre = mdps.register({ name: 'Bench Sort Centre', zones: ['BXC'], location: at(0) }, { approvedBy: 'staff' });
    const hubs: Mdp[] = [];
    for (let k = 1; k <= SIZE.hubs; k++) hubs.push(mdps.register({ name: `Bench Hub ${k}`, zones: [`BX${k}`], location: at(k) }, { approvedBy: 'staff' }));
    let seq = 0;
    const hours = { mon: { open: '00:00', close: '23:59' }, tue: { open: '00:00', close: '23:59' }, wed: { open: '00:00', close: '23:59' }, thu: { open: '00:00', close: '23:59' }, fri: { open: '00:00', close: '23:59' }, sat: { open: '00:00', close: '23:59' }, sun: { open: '00:00', close: '23:59' } };
    const shop = (name: string, zone: string, i: number) => {
      seq += 1;
      const a = agents.register({ shopName: name, zone, location: at(i), landmark: 'by the market', openingHours: hours, shelf: { rows: 3, cols: 3 }, fullName: `${name} owner`, nationalId: `BX-ID-${seq}`, mobile: `+25471${String(seq).padStart(7, '0')}`, deviceImei: `BX-IMEI-${seq}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-100', criminalRecordClear: true } } as never);
      agents.submitKyc(a.did, { idCopyRef: 'id.jpg', tradingLicenceRef: 'licence.pdf', shopPhotoRefs: ['shop-1.jpg'] });
      agents.decideKyc(a.did, true, undefined, undefined, '2099-12-31');
      gate.topUp(a.did, 500);
      return agents.get(a.did);
    };
    const sender = shop('Bench Sender', 'BXC', 0);
    const receivers = hubs.map((h, i) => shop(`Bench Receiver ${i + 1}`, h.zones[0], i + 1));
    for (const h of hubs) corridors.addCorridor({ name: `bench-${h.zones[0]}`, originZone: 'BXC', destZone: h.zones[0] });

    // --- one parcel for each hub's area taken in at the sender, carried to the sort centre in a bag, and dropped there ---
    const templates: Parcel[] = [];
    const bag = mdps.openShopBag(sender.did, centre.mdpId);
    receivers.forEach((r, i) => {
      parcels.accept({ agentDid: sender.did, parcelId: `BXT-${i + 1}`, size: 'S', destZone: r.zone, destPudoDid: r.did, senderMobile: '+254700000001', receiverMobile: '+254700000002', dropoffPhotoRef: photoBy(sender.did) } as never);
      mdps.fillShopBag(bag.code, sender.did, `BXT-${i + 1}`);
    });
    mdps.sealShopBag(bag.code, sender.did, { closure: { photoRef: photoBy(sender.did) } });
    mdps.loadBag(bag.code, 'BUS-BENCH');
    mdps.dropBag(centre.mdpId, bag.code, { photoRef: photoBy(centre.did), asClosed: true });
    receivers.forEach((_, i) => templates.push(parcels.get(`BXT-${i + 1}`)));
    expect(templates.every((t) => t.status === 'At_MDP' && t.atMdpId === centre.mdpId)).toBe(true);
    // A sort centre by what it declares (D1): it confirms each sort by the bag (D5).
    mdps.setSpace(centre.mdpId, { bagPlaces: 2_000, sortPerDay: 48_000 });
    expect(mdps.levelOf(centre.mdpId).level).toBe('sort_centre');

    // From here, production-like: no index audit (each lookup done again the slow way), nothing written to disk.
    if (FULL) {
      delete process.env.JEST_WORKER_ID;
      process.env.GLOS_PERSIST = 'off';
    }

    // --- the parcels in flight, copies of those real ones, written straight into the store ---
    const parcelStore = (parcels as unknown as { parcels: PersistentMap<string, Parcel> }).parcels;
    const toteStore = (totes as unknown as { totes: PersistentMap<string, Tote> }).totes;
    const copyOf = (k: number, parcelId: string, over: Partial<Parcel>): Parcel => {
      const t = templates[k % templates.length];
      const p = structuredClone(t);
      p.parcelId = parcelId;
      if (p.trackingKey) p.trackingKey = `${p.trackingKey}-${parcelId}`;
      return Object.assign(p, over);
    };
    const toSort = Math.max(SIZE.scans + SIZE.warm + 25, Math.round(SIZE.parcels * 0.1)); // A: waiting to be sorted at the centre
    const inCentreBags = SIZE.hubs * 2 * 3; // B: sorted at the centre, in its filling bags
    const history = Math.round(SIZE.parcels * 0.4); // C: passed through the centre (gone on, or collected)
    const elsewhere = SIZE.parcels - toSort - inCentreBags - history; // D: at other hubs, on vehicles, at shops
    const batch: Array<[string, Parcel]> = [];
    const flush = () => {
      parcelStore.setMany(batch.splice(0));
    };
    for (let i = 0; i < toSort; i++) batch.push([`BXA-${i}`, copyOf(i, `BXA-${i}`, { status: 'At_MDP', atMdpId: centre.mdpId, toteId: undefined })]);
    flush();
    for (let i = 0; i < history; i++) batch.push([`BXC-${i}`, copyOf(i, `BXC-${i}`, { status: i % 2 ? 'On_Bus' : 'Ready_For_Pickup', atMdpId: centre.mdpId })]);
    flush();
    for (let i = 0; i < elsewhere; i++) {
      const k = i % SIZE.hubs;
      const where = i % 3;
      batch.push([`BXD-${i}`, copyOf(k, `BXD-${i}`, where === 0 ? { status: 'At_MDP', atMdpId: hubs[k].mdpId } : where === 1 ? { status: 'On_Bus' } : { status: 'At_PUDO' })]);
      if (batch.length >= 2_000) flush();
    }
    flush();

    // --- the bags: the centre's filling and closed ones, its empties, each hub's, those on the road, a shop's ---
    let bagNo = 0;
    const bagOf = (over: Partial<Tote> & Pick<Tote, 'status' | 'locationId'>): Tote => {
      bagNo += 1;
      const ps = over.parcels ?? [];
      return { toteId: `tote_bx${bagNo}`, code: `BAG-X${bagNo.toString(36).toUpperCase().padStart(5, '0')}`, parcels: ps, unitsUsed: Math.round(ps.length * SIZE_UNITS.S * 1000) / 1000, weightKg: Math.round(ps.length * SIZE_WEIGHT_KG.S * 100) / 100, ...over } as Tote;
    };
    const bags: Tote[] = [];
    let b = 0;
    hubs.forEach((h, k) => {
      for (let j = 0; j < 2; j++) {
        const ids = [0, 1, 2].map(() => `BXB-${b++}`);
        const t = bagOf({ status: 'filling', locationId: centre.mdpId, destinationNodeId: h.mdpId, destinationLabel: h.name, parcels: ids, filledAt: new Date().toISOString() });
        ids.forEach((id) => batch.push([id, copyOf(k, id, { status: 'At_MDP', atMdpId: centre.mdpId, toteId: t.toteId })]));
        bags.push(t);
      }
      bags.push(bagOf({ status: 'available', locationId: centre.mdpId, destinationNodeId: h.mdpId, destinationLabel: h.name, parcels: [`BXC-${k}`, `BXC-${k + SIZE.hubs}`], availableAt: new Date().toISOString() }));
    });
    flush();
    for (let i = 0; i < SIZE.centreFree; i++) bags.push(bagOf({ status: 'free', locationId: centre.mdpId }));
    for (let i = 0; i < SIZE.inTransit; i++) {
      const to = i % 4 === 0 ? centre : hubs[i % SIZE.hubs];
      bags.push(bagOf({ status: 'in_transit', locationId: `bus:BX-${i}`, destinationNodeId: to.mdpId, destinationLabel: to.name, parcels: [`BXD-${(3 * i + 1) % elsewhere}`] }));
    }
    for (let i = 0; i < SIZE.shopBags; i++) bags.push(bagOf({ status: 'filling', locationId: receivers[i % receivers.length].did, destinationNodeId: centre.mdpId, destinationLabel: centre.name, parcels: [`BXD-${(3 * i + 2) % elsewhere}`], sealRequired: true }));
    const perHub = Math.max(0, Math.floor((SIZE.bags - bags.length - SIZE.waiting) / SIZE.hubs));
    hubs.forEach((h, k) => {
      for (let j = 0; j < perHub; j++) {
        const kind = j % 10 < 4 ? 'filling' : j % 10 < 7 ? 'available' : 'free';
        bags.push(bagOf(kind === 'free' ? { status: 'free', locationId: h.mdpId } : { status: kind, locationId: h.mdpId, destinationNodeId: centre.mdpId, destinationLabel: centre.name, parcels: [`BXD-${(3 * (k + j * SIZE.hubs)) % elsewhere}`] }));
      }
    });
    toteStore.setMany(bags.map((t) => [t.toteId, t] as const));

    // --- bags held for room: the last hubs say they are full, and bags for them are offered, and wait (the real way) ---
    const full = hubs.slice(-SIZE.fullHubs);
    for (const h of full) mdps.setSpace(h.mdpId, { bagPlaces: 1, sortPerDay: 100 });
    let waited = 0;
    for (let i = 0; i < SIZE.waiting; i++) {
      const to = full[i % full.length];
      const k = hubs.indexOf(to);
      const id = `BXW-${i}`;
      const t = bagOf({ status: 'available', locationId: hubs[i % (SIZE.hubs - SIZE.fullHubs)].mdpId, destinationNodeId: to.mdpId, destinationLabel: to.name, parcels: [id], availableAt: new Date().toISOString() });
      parcelStore.set(id, copyOf(k, id, { status: 'At_MDP', atMdpId: t.locationId, toteId: t.toteId }));
      toteStore.set(t.toteId, t);
      if (!mdps.offerBag(t.code, 'full')) waited += 1;
    }
    expect(waited).toBe(SIZE.waiting);
    /**
     * Every hub's space as counted now (kept as bags change) against the rules as they read every bag before: going out, coming
     * in — never a bag still filling or held for room — and held for room. Asked before the scans and after them.
     */
    const spaceAsBefore = () => {
      const every = totes.list();
      for (const h of [centre, ...hubs]) {
        const id = h.mdpId;
        const outbound = every.filter((t) => t.locationId === id && (t.status === 'filling' || t.status === 'available' || t.status === 'claimed')).length;
        const comingIn = every.filter((t) => !t.waitsForRoom && (t.status === 'available' || t.status === 'claimed' || t.status === 'in_transit') && t.locationId !== id && (t.toHubId ? t.toHubId === id : t.destinationNodeId === id)).length;
        const waiting = every.filter((t) => t.waitsForRoom?.hubId === id && t.status === 'available').length;
        expect([id, mdps.spaceOf(mdps.require(id))]).toEqual([id, expect.objectContaining({ outbound, comingIn, waiting })]);
      }
    };
    spaceAsBefore();
    const seeded = { hubs: SIZE.hubs + 1, parcels: [...parcelStore.keys()].length, bags: [...toteStore.keys()].length, waiting: waited };

    // --- the scans, one after another, at the sort centre ---
    const actor = { active: true, role: 'mdp', did: centre.did } as never;
    const answerMs: number[] = [];
    const putMs: number[] = [];
    const floorMs: number[] = [];
    const sortOne = (parcelId: string, timed: boolean) => {
      const t0 = process.hrtime.bigint();
      const a = controller.sortParcel(centre.mdpId, { parcelId } as never, actor) as { confirm?: boolean; toteCode: string };
      const t1 = process.hrtime.bigint();
      expect(a).toMatchObject({ confirm: true, toteCode: expect.any(String) });
      const sorted = controller.sortParcel(centre.mdpId, { parcelId, put: a.toteCode } as never, actor);
      staffLog.note(actor, 'sortParcel', parcelId, { parcelId }, Date.now(), sorted); // what the floor log's interceptor adds
      const t2 = process.hrtime.bigint();
      expect(parcels.get(parcelId).toteId).toBeDefined();
      if (timed) {
        answerMs.push(Number(t1 - t0) / 1e6);
        putMs.push(Number(t2 - t1) / 1e6);
      }
    };
    let next = 0;
    for (let i = 0; i < SIZE.warm; i++) {
      sortOne(`BXA-${next++}`, false);
      await drain();
    }
    const wall0 = process.hrtime.bigint();
    for (let i = 0; i < SIZE.scans; i++) {
      sortOne(`BXA-${next++}`, true);
      await drain(); // what each sort set going after its answer runs here, as it would before the next request
      if (i % 20 === 19) {
        const f0 = process.hrtime.bigint();
        controller.hubFloor(centre.mdpId, actor);
        floorMs.push(msSince(f0));
      }
    }
    const wallMs = msSince(wall0);
    const spaceMs: number[] = [];
    for (let i = 0; i < 5; i++) {
      const s0 = process.hrtime.bigint();
      mdps.spaceOf(mdps.require(centre.mdpId));
      spaceMs.push(msSince(s0));
    }

    // --- what one sort writes: records and bytes, as Postgres would be sent them (counted apart, never timed) ---
    const proto = PersistentMap.prototype as unknown as { set: (k: string, v: unknown) => unknown; setMany: (e: Iterable<readonly [string, unknown]>) => unknown };
    const [set, setMany] = [proto.set, proto.setMany];
    let records = 0;
    let bytes = 0;
    const byStore = new Map<string, number>();
    const count = (store: string, v: unknown) => {
      records += 1;
      bytes += JSON.stringify(v)?.length ?? 0;
      byStore.set(store, (byStore.get(store) ?? 0) + 1);
    };
    proto.set = function (this: { name: string }, k: string, v: unknown) {
      count(this.name, v);
      return set.call(this, k, v);
    };
    proto.setMany = function (this: { name: string }, e: Iterable<readonly [string, unknown]>) {
      const all = [...e];
      for (const [, v] of all) count(this.name, v);
      return setMany.call(this, all);
    };
    const counted = 20;
    try {
      for (let i = 0; i < counted; i++) {
        sortOne(`BXA-${next++}`, false);
        await drain();
      }
    } finally {
      proto.set = set;
      proto.setMany = setMany;
    }

    spaceAsBefore();
    const answer = spread(answerMs);
    const put = spread(putMs);
    const both = spread(answerMs.map((ms, i) => ms + putMs[i]));
    const report = [
      '',
      `HUB PLAN PART 9 — SORT AT SCALE (${FULL ? 'full network' : 'small network'}; ${new Date().toISOString()})`,
      `seeded: ${seeded.hubs} hubs (1 sort centre), ${seeded.parcels} parcels, ${seeded.bags} bags, ${seeded.waiting} waiting for room`,
      `scan answer (ms):          n=${answer.n} p50=${answer.p50} p95=${answer.p95} max=${answer.max} mean=${answer.mean}`,
      `bag scanned to confirm (ms): n=${put.n} p50=${put.p50} p95=${put.p95} max=${put.max} mean=${put.mean}`,
      `both together (ms):        n=${both.n} p50=${both.p50} p95=${both.p95} max=${both.max} mean=${both.mean}`,
      `floor read, every 20th scan (ms): ${JSON.stringify(spread(floorMs))}`,
      `free space of the centre (ms): ${JSON.stringify(spread(spaceMs))}`,
      `${SIZE.scans} scans, wall time with what each set going: ${Math.round(wallMs)} ms -> ${Math.round((SIZE.scans / wallMs) * 3_600_000)} parcels an hour on one writer`,
      `one sort writes: ${Math.round((records / counted) * 10) / 10} records, ${Math.round(bytes / counted / 102.4) / 10} KB (by store, over ${counted} sorts: ${[...byStore.entries()].sort((x, y) => y[1] - x[1]).map(([n, c]) => `${n} ${c}`).join(', ')})`,
      '',
    ].join('\n');
    process.stdout.write(report);

    expect(answer.n).toBe(SIZE.scans);
    if (FULL) {
      expect(answer.p95).toBeLessThan(TARGET_MS);
      expect(both.p95).toBeLessThan(TARGET_MS);
    }
  }, 900_000);
});
