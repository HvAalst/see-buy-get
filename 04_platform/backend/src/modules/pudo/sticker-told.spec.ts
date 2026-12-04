import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { NotificationService } from './notification.service';
import { OutboxPushSender } from './push-sender';
import { NotificationDispatcher } from './notification-dispatcher.service';
import { ToteService } from './tote.service';
import type { AgentService } from './agent.service';
import type { DispatchService } from './dispatch.service';
import type { FleetService, VehicleStickerNotice } from './fleet.service';
import type { MdpService } from './mdp.service';
import type { ParcelService } from './parcel.service';
import type { PersonService } from './person.service';
import type { UnclaimedService } from './unclaimed.service';
import type { VehicleCareService } from './vehicle-care.service';
import type { VendorService } from './vendor.service';
import type { Tote } from './pudo.types';

/**
 * 2026-12-03 — A BAG'S TAG WITH TYPING CLOSED, TOLD TO WHOEVER HOLDS THE BAG (the owner: "I agree on all the weaknesses").
 * Wired end to end: the real ToteService counts the wrong check codes and publishes onto one bus that the real dispatcher
 * listens to, and the assertions read the real inbox. And the fleet office's own rule: the bell's notice of a shift
 * started by a vehicle's sticker off a driver's list may be turned off; typing a plate closed is said all the same.
 */
describe('whoever holds a bag hears when five wrong check codes close typing its number', () => {
  const HUB = 'did:glos:hub-told';
  const SHOP = 'did:glos:shop-told';
  const STORE = 'did:glos:store-told';
  const DRIVER = 'did:glos:driver-told';
  const FLEET = 'did:glos:fleet-sticker-told';
  // A business's parcel account is a store record of its own, which nobody signs in to; the business reads its own bell.
  const BUSINESS_DOCK = 'did:glos:business-dock-told';
  const BUSINESS = 'did:glos:business-told';

  const settle = async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  };

  const setUp = (care?: Partial<VehicleCareService>) => {
    const events = new EventBus();
    const notifications = new NotificationService(new OutboxPushSender());
    const totes = new ToteService(events);
    const dispatcher = new NotificationDispatcher(
      events,
      notifications,
      { get: () => { throw new Error('no parcels here'); }, list: () => [] } as unknown as ParcelService,
      { findByHash: () => undefined } as unknown as PersonService,
      { get: () => { throw new Error('no agents here'); }, find: (did: string) => (did === SHOP ? { did: SHOP, shopName: 'Kilima Shop' } : undefined), unfinished: () => [] } as unknown as AgentService,
      { list: () => [], overHours: () => false } as unknown as FleetService,
      totes,
      { find: (id: string) => (id === 'mdp_told' ? { mdpId: 'mdp_told', did: HUB, name: 'Told Hub' } : undefined), list: () => [] } as unknown as MdpService,
      { freightCarryableByDriver: () => true, worksNear: () => true, pickupPlace: () => null, offerNear: () => null, activeOffersFor: () => [] } as unknown as DispatchService,
      { sweep: () => [] } as unknown as UnclaimedService,
      {
        notify: () => null,
        byDid: (did: string) => (did === STORE ? { did: STORE } : did === BUSINESS_DOCK ? { did: BUSINESS_DOCK, business: { entityId: 'ent_told', did: BUSINESS } } : undefined),
      } as unknown as VendorService,
      undefined,
      undefined,
      undefined,
      undefined,
      care as VehicleCareService | undefined,
    );
    dispatcher.onModuleInit();
    return { events, notifications, totes };
  };
  const told = (n: NotificationService, did: string, kind = 'bag_sticker') => n.inboxFor(did).filter((x) => x.kind === kind);
  const fiveWrong = (totes: ToteService, bag: Tote, by?: { did?: string; name?: string }) => {
    for (let i = 0; i < 5; i++) expect(() => totes.proveHeld(bag, { check: 'ZZZZZZ' }, by)).toThrow(i < 4 ? /not the check code of bag/ : /Typing is closed for bag/);
  };

  it('tells the hub holding it, once, with who typed the fifth — and the way to a new tag there', async () => {
    const { notifications, totes } = setUp();
    const bag = totes.register('mdp_told');
    const tries = (n: number) => {
      for (let i = 0; i < n; i++) expect(() => totes.proveHeld(bag, { check: 'ZZZZZZ' }, { did: DRIVER, name: 'Amos' })).toThrow(/not the check code of bag/);
    };
    tries(4);
    await settle();
    expect(told(notifications, HUB)).toHaveLength(0);
    expect(() => totes.proveHeld(bag, { check: 'ZZZZZZ' }, { did: DRIVER, name: 'Amos' })).toThrow(/Typing is closed for bag/);
    await settle();
    const notices = told(notifications, HUB);
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({ title: `Typing bag ${bag.code} closed after five wrong check codes`, link: '/?go=newtote' });
    expect(notices[0].body).toMatch(new RegExp(`^The fifth wrong check code for bag ${bag.code} was typed by Amos\\. .*the bag itself is not held\\. .*make it a new tag under “Print the tag of a bag you have”`));
    // Closed already: refused, and nobody is told again — not the typer either.
    expect(() => totes.proveHeld(bag, { check: totes.sticker(bag).check }, { did: DRIVER, name: 'Amos' })).toThrow(/Typing is closed for bag/);
    await settle();
    expect(told(notifications, HUB)).toHaveLength(1);
    expect(told(notifications, DRIVER)).toHaveLength(0);
    // A scan opens it again; five more wrong close it again, and that is said again.
    expect(totes.proveHeld(bag, { qr: totes.sticker(bag).qr })).toBe('scanned');
    fiveWrong(totes, bag, { did: DRIVER, name: 'Amos' });
    await settle();
    expect(told(notifications, HUB)).toHaveLength(2);
  });

  it('tells a shop its own bag, a store its dock’s, and the driver carrying one — each where they see it; nobody by name says “someone”', async () => {
    const { notifications, totes } = setUp();
    const atShop = totes.register(SHOP);
    fiveWrong(totes, atShop, { did: HUB, name: 'Told Hub' });
    const atDock = totes.register(STORE);
    fiveWrong(totes, atDock);
    const aboard = totes.register('bus:BADGE-TOLD');
    Object.assign(aboard, { status: 'in_transit', carriedBy: DRIVER });
    fiveWrong(totes, aboard, { did: SHOP, name: 'Kilima Shop' });
    await settle();
    const shop = told(notifications, SHOP);
    expect(shop).toEqual([expect.objectContaining({ title: `Typing bag ${atShop.code} closed after five wrong check codes`, link: '/?go=bag' })]);
    expect(shop[0].body).toMatch(/was typed by Told Hub\. .*If not, ask the hub it goes to for a new tag/);
    const store = told(notifications, STORE);
    expect(store).toEqual([expect.objectContaining({ link: '/?go=dock' })]);
    expect(store[0].body).toMatch(new RegExp(`^The fifth wrong check code for bag ${atDock.code} was typed by someone\\.`));
    const driver = told(notifications, DRIVER);
    expect(driver).toEqual([expect.objectContaining({ title: `Typing bag ${aboard.code} closed after five wrong check codes`, link: '/?go=loads' })]);
    expect(driver[0].body).toMatch(/was typed by Kilima Shop\./);
    // The hub is no holder of any of them.
    expect(told(notifications, HUB)).toHaveLength(0);
  });

  it('tells a business of a bag at its own place in its own bell, opened on its parcels — not the store record nobody reads', async () => {
    const { notifications, totes } = setUp();
    const atBusiness = totes.register(BUSINESS_DOCK);
    fiveWrong(totes, atBusiness, { did: DRIVER, name: 'Amos' });
    await settle();
    expect(told(notifications, BUSINESS)).toEqual([expect.objectContaining({ title: `Typing bag ${atBusiness.code} closed after five wrong check codes`, link: '/?go=parcels' })]);
    expect(told(notifications, BUSINESS_DOCK)).toHaveLength(0);
  });

  it('tells nobody of a bag on a bus whose driver has no account to tell', async () => {
    const { notifications, totes } = setUp();
    const onBus = totes.register('bus:STAFF-BUS');
    Object.assign(onBus, { status: 'in_transit' });
    fiveWrong(totes, onBus, { did: SHOP, name: 'Kilima Shop' });
    await settle();
    expect([HUB, SHOP, STORE, DRIVER].flatMap((did) => told(notifications, did))).toHaveLength(0);
  });

  it('lets a fleet office turn off the notice of a shift started by a sticker off a driver’s list — never the one of typing closed', async () => {
    const hears = new Set([FLEET]);
    const { events, notifications } = setUp({ hearsStickerStarts: (did: string) => hears.has(did) });
    const notice: VehicleStickerNotice = { fleetDid: FLEET, vehicleId: 'veh_told', plate: 'KDT 100T', driverDid: DRIVER, driverName: 'Amos', shownBy: 'scanned' };
    await events.publish(GlosEvent.Pudo.VehicleStartedBySticker, notice, { source: 'pudo' });
    await settle();
    expect(told(notifications, FLEET, 'vehicle_sticker')).toHaveLength(1);
    hears.delete(FLEET);
    await events.publish(GlosEvent.Pudo.VehicleStartedBySticker, { ...notice, driverDid: 'did:glos:other', driverName: 'Wanjiru' }, { source: 'pudo' });
    await settle();
    expect(told(notifications, FLEET, 'vehicle_sticker')).toHaveLength(1);
    await events.publish(GlosEvent.Pudo.StickerTypingClosed, { ...notice, shownBy: undefined }, { source: 'pudo' });
    await settle();
    const all = told(notifications, FLEET, 'vehicle_sticker');
    expect(all).toHaveLength(2);
    expect(all.some((n) => n.title === 'Typing KDT 100T closed after five wrong check codes')).toBe(true);
  });
});
