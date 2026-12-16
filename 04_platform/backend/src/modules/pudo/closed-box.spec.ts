import { Test } from '@nestjs/testing';
import { AgentService } from './agent.service';
import { MdpService } from './mdp.service';
import { BagClosureService } from './bag-closure.service';
import { RoutingService } from './routing.service';
import { CorridorService } from './corridor.service';
import { ShelfService } from './shelf.service';
import { VendorService } from './vendor.service';
import { ParcelService, custodianOf, parcelDoneAt } from './parcel.service';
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
import { ReturnService } from './return.service';
import { UnclaimedService } from './unclaimed.service';
import { ClosedBoxService } from './closed-box.service';
import { UNCOLLECTED_H } from './pudo.config';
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
import { PayoutService } from '../../foundation/payouts/payout.service';
import { SandboxPayoutRail } from '../../foundation/payouts/sandbox-rail.adapter';
import { PAYOUT_RAIL } from '../../foundation/payouts/payout.types';
import { IdentityVault } from '../../foundation/data-firewall/identity-vault.service';
import { OperationalStore } from '../../foundation/data-firewall/operational-store.service';
import { FieldEncryption } from '../../foundation/data-firewall/field-encryption.service';
import { LedgerService } from '../../foundation/ledger/ledger.service';
import { InMemoryLedgerAdapter } from '../../foundation/ledger/in-memory-ledger.adapter';
import { LEDGER_ADAPTER } from '../../foundation/ledger/ledger.types';
import { EventBus } from '../../foundation/events/event-bus.service';
import { contentPhotos } from '../../../test/content-photo';
import { ruleBookOf, useCountryRuleBook } from './country-checklist';
import type { Tote } from './pudo.types';
import { staffNoticeSources } from './staff-notice.sources';

/**
 * 2026-12-16 — THE CLOSED BOX GOES TO THE HUB (E8, `shopDoes: 'to_hub'`; closed-box.service.ts). Staff close a parcel nobody collected
 * in a country whose rule says the shop hands the box to the next driver for the hub: the shop scans it out to that driver, the hub
 * scans it in and keeps it for disposal, and staff record what was done with it under the rule. Every step is a hand-over in its
 * custody chain and a step on its trail; nothing in it sells, gives away or destroys the goods.
 */
const KE_RULE = { keptDays: 1, notice: 'app', after: 'charity', shopDoes: 'to_hub' } as const;

describe('a box staff closed, going to the hub (E8)', () => {
  let agents: AgentService;
  let corridors: CorridorService;
  let parcels: ParcelService;
  let vendors: VendorService;
  let routing: RoutingService;
  let unclaimed: UnclaimedService;
  let boxes: ClosedBoxService;
  let mdps: MdpService;
  let fleet: FleetService;
  let totes: ToteService;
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
        PayoutService, ReturnService, UnclaimedService, ClosedBoxService, SandboxPayoutRail, { provide: PAYOUT_RAIL, useExisting: SandboxPayoutRail },
        { provide: LEDGER_ADAPTER, useClass: InMemoryLedgerAdapter },
        GazetteerGeocoder, { provide: GEOCODER, useExisting: GazetteerGeocoder },
        HeuristicRouter, { provide: ROUTER, useExisting: HeuristicRouter },
      ],
    }).compile();
    photoOf = contentPhotos(moduleRef);
    moduleRef.get(EntityService).seed();
    moduleRef.get(FxService).seed();
    moduleRef.get(BooksService).reset();
    agents = moduleRef.get(AgentService);
    corridors = moduleRef.get(CorridorService);
    parcels = moduleRef.get(ParcelService);
    vendors = moduleRef.get(VendorService);
    routing = moduleRef.get(RoutingService);
    unclaimed = moduleRef.get(UnclaimedService);
    boxes = moduleRef.get(ClosedBoxService);
    mdps = moduleRef.get(MdpService);
    fleet = moduleRef.get(FleetService);
    totes = moduleRef.get(ToteService);
    useCountryRuleBook(ruleBookOf({ KE: { unclaimed_goods: KE_RULE } }));
  });
  afterEach(() => {
    useCountryRuleBook(undefined);
    jest.restoreAllMocks();
  });

  const DAY = 86_400_000;
  const daysAgo = (d: number) => new Date(Date.now() - (d * DAY + 3_600_000)).toISOString();
  let seq = 0;
  const hours = { mon: { open: '08:00', close: '18:00' }, tue: { open: '08:00', close: '18:00' }, wed: { open: '08:00', close: '18:00' }, thu: { open: '08:00', close: '18:00' }, fri: { open: '08:00', close: '18:00' }, sat: { open: '08:00', close: '18:00' }, sun: null };

  function shop(shopName: string, zone: string) {
    seq += 1;
    const a = agents.register({
      shopName, zone, location: { lat: -1.2 + seq / 100, lng: 36.8 }, landmark: 'by the road', openingHours: hours,
      shelf: { rows: 3, cols: 3 }, fullName: `${shopName} owner`, nationalId: `ID-CB${seq}`, mobile: `+2547820${seq}`,
      deviceImei: `IMEI-CB${seq}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true },
    });
    agents.submitKyc(a.did, { idCopyRef: 'id.jpg', tradingLicenceRef: 'tl.jpg', shopPhotoRefs: ['shop.jpg'] });
    agents.decideKyc(a.did, true, undefined, undefined, '2099-12-31');
    return agents.get(a.did);
  }

  /** A parcel nobody collected at a Kisumu shop, given up by its receiver, its days after notice over: ready for staff to close. */
  function givenUp() {
    seq += 1;
    const from = shop(`CB Origin ${seq}`, 'Nairobi');
    const to = shop(`CB Dest ${seq}`, 'Kisumu');
    corridors.addCorridor({ name: 'Nairobi-Kisumu', originZone: 'Nairobi', destZone: 'Kisumu' });
    const store = vendors.register({ name: `CB Store ${seq}`, country: 'KE', ownerPhone: `+2547920${seq}` } as never);
    vendors.topUp(store.vendorId, 500);
    const { parcel } = parcels.createInbound({
      vendorId: store.vendorId, originAgentDid: from.did, destAgentDid: to.did, buyerMobile: `+25470088${seq}`,
      contentPhotoRef: photoOf(store.vendorId), size: 'M', dimensionsCm: { l: 30, w: 20, h: 10 }, weightKg: 2,
      declaredValue: 500, routeMode: 'locked', shippingPolicy: store.shippingPolicy, quote: routing.quoteShipment(from.did, to.did, 'M'),
    } as never);
    const p = parcels.get(parcel.parcelId);
    p.status = 'On_Bus';
    parcels.arrive(p.parcelId, to.did);
    p.readyAt = new Date(Date.now() - (UNCOLLECTED_H + 2) * 3_600_000).toISOString();
    unclaimed.sweep();
    parcels.get(p.parcelId).unclaimedAt = daysAgo(4);
    unclaimed.respond(p.parcelId, 'relinquish');
    return { parcel: p, to };
  }

  /** The hub serving the Kisumu shops, registered after the parcel was priced (so its journey is the one it was sold on). */
  const kisumuHub = () => mdps.register({ name: 'Kisumu Sort', zones: ['Kisumu'], location: { lat: -0.09, lng: 34.76 } }, { approvedBy: 'staff' });

  /** A driver of ours on shift, by their pass, who has claimed a bag to `hubId` (or to nowhere of the sort). */
  function driverGoingTo(hubId: string | undefined) {
    jest.spyOn(fleet, 'resolveBadge').mockImplementation((badge: string) => (badge === 'DRV-1' ? ({ driverDid: 'did:driver:1', badgeId: 'DRV-1' } as never) : undefined));
    jest.spyOn(fleet, 'assertTakesNew').mockImplementation(() => undefined);
    const bag = { code: 'BAG-1', status: 'claimed', claimedBy: 'did:driver:1', destinationNodeId: hubId ?? 'elsewhere', locationId: 'x', parcels: [] } as unknown as Tote;
    jest.spyOn(totes, 'heldBy').mockImplementation((did: string) => (did === 'did:driver:1' ? [bag] : []));
  }

  it('closing it under a rule that sends it to the hub names the hub, keeps the box in the network’s hands, and lists it at its shop', () => {
    const { parcel, to } = givenUp();
    const hub = kisumuHub();
    const shut = unclaimed.writeOff(parcel.parcelId, 'ops', 'under KE rules');
    expect(shut).toMatchObject({ kept: false, toHub: 'Kisumu Sort' });
    const p = parcels.get(parcel.parcelId);
    expect(p.disposal).toMatchObject({ rule: KE_RULE, toHub: { mdpId: hub.mdpId, hubName: 'Kisumu Sort' } });
    // Still the shop's to answer for, and never archived as done while it is on its way.
    expect(custodianOf(p)).toMatchObject({ holderKind: 'shop', holderId: to.did });
    expect(parcelDoneAt(p)).toBeUndefined();
    // Its trail says where the box goes.
    expect(p.scans[p.scans.length - 1].note).toContain('the box goes to Kisumu Sort');
    expect(boxes.atShop(to.did).items).toEqual([expect.objectContaining({ parcelId: p.parcelId, hubName: 'Kisumu Sort' })]);
    // On the console's list, at its shop, until staff record what was done.
    expect(unclaimed.awaitingDisposal().find((r) => r.parcelId === p.parcelId)?.box).toMatchObject({ where: 'shop', hubName: 'Kisumu Sort', after: 'charity' });
  });

  it('with no hub serving the shop’s area, the box is kept at the shop as under “keep”, and goes nowhere', () => {
    const { parcel, to } = givenUp();
    expect(unclaimed.writeOff(parcel.parcelId, 'ops', 'under KE rules').toHub).toBeUndefined();
    expect(parcels.get(parcel.parcelId).disposal?.toHub).toBeUndefined();
    expect(boxes.atShop(to.did).items).toEqual([]);
  });

  it('goes only to a driver of ours taking a bag to its hub — refused before anything is written', () => {
    const { parcel, to } = givenUp();
    const hub = kisumuHub();
    unclaimed.writeOff(parcel.parcelId, 'ops', 'under KE rules');
    const scans = parcels.get(parcel.parcelId).scans.length;
    driverGoingTo('another-hub');
    expect(() => boxes.handToDriver(to.did, 'NOBODY', [parcel.parcelId])).toThrow(/only to a SeeBuyGet driver on shift/);
    expect(() => boxes.handToDriver(to.did, 'DRV-1', [parcel.parcelId])).toThrow(/not taking a bag to Kisumu Sort/);
    expect(() => boxes.handToDriver(to.did, 'DRV-1', [])).toThrow(/Scan the closed box/);
    // Another shop cannot hand it on.
    const other = shop('CB Other', 'Kisumu');
    driverGoingTo(hub.mdpId);
    expect(() => boxes.handToDriver(other.did, 'DRV-1', [parcel.parcelId])).toThrow(/is not at this shop/);
    // The hub cannot take in what no driver brought, nor staff record an end before the hub has it.
    expect(() => boxes.takeIn(hub.mdpId, parcel.parcelId, 'floor')).toThrow(/not scanned out to a driver/);
    expect(() => boxes.dispose(parcel.parcelId, 'ops')).toThrow(/is not at Kisumu Sort yet/);
    const p = parcels.get(parcel.parcelId);
    expect(p.scans).toHaveLength(scans);
    expect(custodianOf(p)).toMatchObject({ holderKind: 'shop' });
  });

  it('shop → driver → hub → the end under the rule: every step a hand-over in its chain and a step on its trail', () => {
    const { parcel, to } = givenUp();
    const hub = kisumuHub();
    unclaimed.writeOff(parcel.parcelId, 'ops', 'under KE rules');
    driverGoingTo(hub.mdpId);

    // The driver sees it to collect at the shop where they take their bag.
    jest.spyOn(totes, 'heldBy').mockImplementation(() => [{ code: 'BAG-1', status: 'claimed', claimedBy: 'did:driver:1', destinationNodeId: hub.mdpId, locationId: to.did, parcels: [] } as unknown as Tote]);
    expect(boxes.forDriver('did:driver:1').toCollect).toEqual([expect.objectContaining({ parcelId: parcel.parcelId, hubName: 'Kisumu Sort', shopName: to.shopName })]);

    expect(boxes.handToDriver(to.did, 'DRV-1', [parcel.parcelId])).toMatchObject({ handed: [parcel.parcelId], hubName: 'Kisumu Sort' });
    let p = parcels.get(parcel.parcelId);
    expect(custodianOf(p)).toMatchObject({ holderKind: 'driver', holderId: 'did:driver:1' });
    expect(p.scans[p.scans.length - 1]).toMatchObject({ by: 'DRV-1', note: expect.stringContaining('handed by') });
    expect(boxes.atShop(to.did).items).toEqual([]);
    expect(boxes.forDriver('did:driver:1').withMe.map((b) => b.parcelId)).toEqual([parcel.parcelId]);
    expect(boxes.atHub(hub.mdpId).coming.map((b) => b.parcelId)).toEqual([parcel.parcelId]);
    expect(unclaimed.awaitingDisposal().find((r) => r.parcelId === parcel.parcelId)?.box?.where).toBe('driver');

    // Another hub cannot take it in; its own hub can, once.
    const other = mdps.register({ name: 'Nakuru Sort', zones: ['Nakuru'], location: { lat: -0.3, lng: 36.07 } }, { approvedBy: 'staff' });
    expect(() => boxes.takeIn(other.mdpId, parcel.parcelId, 'floor')).toThrow(/goes to Kisumu Sort, not here/);
    const atHub = boxes.takeIn(hub.mdpId, parcel.parcelId.toLowerCase(), 'Wanjiru');
    expect(atHub.kept.map((b) => b.parcelId)).toEqual([parcel.parcelId]);
    expect(atHub.coming).toEqual([]);
    expect(() => boxes.takeIn(hub.mdpId, parcel.parcelId, 'floor')).toThrow(/taken in here already/);
    p = parcels.get(parcel.parcelId);
    expect(custodianOf(p)).toMatchObject({ holderKind: 'hub', holderId: 'Kisumu Sort' });
    expect(p.scans[p.scans.length - 1].note).toContain('kept for disposal');
    expect(unclaimed.awaitingDisposal().find((r) => r.parcelId === parcel.parcelId)?.box?.where).toBe('hub');

    // Staff record what was done, under the rule as it stood: who and when. Custody ends; it leaves every list, once.
    const done = boxes.dispose(parcel.parcelId, 'Achieng (staff)', 'Receipt 42');
    expect(done).toMatchObject({ parcelId: parcel.parcelId, after: 'charity', by: 'Achieng (staff)' });
    p = parcels.get(parcel.parcelId);
    expect(p.disposal?.done).toMatchObject({ after: 'charity', by: 'Achieng (staff)', note: 'Receipt 42' });
    expect(custodianOf(p)).toBeUndefined();
    expect(p.scans[p.scans.length - 1].note).toContain('given to charity');
    expect(p.status).toBe('Voided');
    expect(boxes.atHub(hub.mdpId).kept).toEqual([]);
    expect(unclaimed.awaitingDisposal().map((r) => r.parcelId)).not.toContain(parcel.parcelId);
    expect(() => boxes.dispose(parcel.parcelId, 'ops')).toThrow(/recorded already/);
    // The chain: shop, driver, hub, each leg closed where the next began.
    expect((p.custody ?? []).slice(-3).map((l) => l.holderKind)).toEqual(['shop', 'driver', 'hub']);
  });

  it('staff record the end only once its days after notice are over, as closing asked', () => {
    const { parcel, to } = givenUp();
    const hub = kisumuHub();
    unclaimed.writeOff(parcel.parcelId, 'ops', 'under KE rules');
    driverGoingTo(hub.mdpId);
    boxes.handToDriver(to.did, 'DRV-1', [parcel.parcelId]);
    boxes.takeIn(hub.mdpId, parcel.parcelId, 'floor');
    // Its notice moved on (a later notice), so its days are not over: refused, nothing written.
    parcels.get(parcel.parcelId).unclaimedAt = new Date().toISOString();
    expect(() => boxes.dispose(parcel.parcelId, 'ops')).toThrow(/may be closed from/);
    expect(parcels.get(parcel.parcelId).disposal?.done).toBeUndefined();
  });
  it('E10: a box kept at its hub reports itself to staff once its days are over — never before, never on its way — and the hub sees from when', () => {
    const { parcel, to } = givenUp();
    const hub = kisumuHub();
    unclaimed.writeOff(parcel.parcelId, 'ops', 'under KE rules');
    const disposal = staffNoticeSources({ unclaimed }).find((s) => s.key === 'disposal')!;
    const reported = (now = Date.now()) => disposal.read(now).map((r) => r.id);
    // At the shop, and with a driver: nothing for staff to do yet, so nothing reported.
    expect(reported()).not.toContain(`disposal:${parcel.parcelId}`);
    driverGoingTo(hub.mdpId);
    boxes.handToDriver(to.did, 'DRV-1', [parcel.parcelId]);
    expect(reported()).not.toContain(`disposal:${parcel.parcelId}`);
    boxes.takeIn(hub.mdpId, parcel.parcelId, 'floor');
    // At the hub, its days over: reported, and still reported the next day while it waits.
    expect(reported()).toContain(`disposal:${parcel.parcelId}`);
    expect(reported(Date.now() + DAY)).toContain(`disposal:${parcel.parcelId}`);
    const kept = boxes.atHub(hub.mdpId).kept[0];
    expect(Date.parse(kept.readyFrom)).toBeLessThanOrEqual(Date.now());
    // A later notice moves its days on: kept, not reported, until they are over — the hub sees the day.
    parcels.get(parcel.parcelId).unclaimedAt = new Date().toISOString();
    const from = Date.parse(boxes.atHub(hub.mdpId).kept[0].readyFrom);
    expect(from).toBeGreaterThan(Date.now());
    expect(reported()).not.toContain(`disposal:${parcel.parcelId}`);
    expect(reported(from)).toContain(`disposal:${parcel.parcelId}`);
    // Recorded: it reports no more.
    boxes.dispose(parcel.parcelId, 'ops', undefined, from);
    expect(reported(from)).not.toContain(`disposal:${parcel.parcelId}`);
  });
});
