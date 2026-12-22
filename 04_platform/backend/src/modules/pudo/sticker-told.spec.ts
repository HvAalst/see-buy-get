import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { NotificationService } from './notification.service';
import { OutboxPushSender } from './push-sender';
import { NotificationDispatcher } from './notification-dispatcher.service';
import { ToteService } from './tote.service';
import { STICKER_ALPHABET } from './sticker-proof';
import { NOTICE_EN, NOTICE_TRANSLATIONS, type NoticeKey } from './notice-words/catalog';
import type { AgentService } from './agent.service';
import type { DispatchService } from './dispatch.service';
import type { DriverPassNotice, FleetService, VehicleStickerNotice } from './fleet.service';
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
      { find: (id: string) => (id === 'mdp_told' ? { mdpId: 'mdp_told', did: HUB, name: 'Told Hub' } : undefined), list: () => [{ mdpId: 'mdp_told', did: HUB, name: 'Told Hub' }], byDid: (did: string) => (did === HUB ? { mdpId: 'mdp_told', did: HUB, name: 'Told Hub' } : undefined) } as unknown as MdpService,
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
    return { events, notifications, totes, dispatcher };
  };
  const told = (n: NotificationService, did: string, kind = 'bag_sticker') => n.inboxFor(did).filter((x) => x.kind === kind);
  // 2026-12-05 — five DIFFERENT wrong check codes, none a slip of the right one: the same one again now counts once.
  const wrongOf = (bag: Tote, totes: ToteService, k: number) => [...totes.sticker(bag).check].map((c) => STICKER_ALPHABET[(STICKER_ALPHABET.indexOf(c) + k) % STICKER_ALPHABET.length]).join('');
  const fiveWrong = (totes: ToteService, bag: Tote, by?: { did?: string; name?: string }) => {
    for (let i = 0; i < 5; i++) expect(() => totes.proveHeld(bag, { check: wrongOf(bag, totes, i + 1) }, by)).toThrow(i < 4 ? /not the check code of bag/ : /Typing is closed for bag/);
  };

  it('tells the hub holding it, once, with who typed the fifth — and the way to a new tag there', async () => {
    const { notifications, totes } = setUp();
    const bag = totes.register('mdp_told');
    let typed = 0;
    const tries = (n: number) => {
      for (let i = 0; i < n; i++) expect(() => totes.proveHeld(bag, { check: wrongOf(bag, totes, ++typed) }, { did: DRIVER, name: 'Amos' })).toThrow(/not the check code of bag/);
    };
    tries(4);
    await settle();
    expect(told(notifications, HUB)).toHaveLength(0);
    expect(() => totes.proveHeld(bag, { check: wrongOf(bag, totes, ++typed) }, { did: DRIVER, name: 'Amos' })).toThrow(/Typing is closed for bag/);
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
    // 2026-12-04 — each told what it can do itself (the review of 12-04): a shop makes it a new tag where it stands; a
    // driver hands it over on a scan, shown under My loads; a dock's bag is given one where it is received. Nobody is
    // sent to a hub that may renew only a bag standing at it.
    expect(shop[0].body).toMatch(/was typed by Told Hub\. .*If not, open it under “Bag for the bus” and make it a new tag/);
    const store = told(notifications, STORE);
    expect(store).toEqual([expect.objectContaining({ link: '/?go=dock' })]);
    expect(store[0].body).toMatch(new RegExp(`^The fifth wrong check code for bag ${atDock.code} was typed by someone\\.`));
    expect(store[0].body).toMatch(/If not, show its tag on your screen when the driver comes \(“Show its tag”\): that code changes every 30 seconds\.$/);
    const driver = told(notifications, DRIVER);
    expect(driver).toEqual([expect.objectContaining({ title: `Typing bag ${aboard.code} closed after five wrong check codes`, link: '/?go=loads' })]);
    expect(driver[0].body).toMatch(/was typed by Kilima Shop\..*show its QR code under “My loads”/);
    for (const n of [...shop, ...store, ...driver]) expect(n.body).not.toMatch(/ask the hub/);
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

  // 2026-12-04 — the review of 12-04: the fifth wrong code as it came, an old sticker or tag scanned or a check code typed.
  it('says a plate’s typing was closed by a QR code that is not the sticker’s now, when it was', async () => {
    const { events, notifications } = setUp();
    const notice: VehicleStickerNotice = { fleetDid: FLEET, vehicleId: 'veh_old', plate: 'KDT 200T', driverDid: DRIVER, driverName: 'Amos', shownBy: 'scanned' };
    await events.publish(GlosEvent.Pudo.StickerTypingClosed, notice, { source: 'pudo' });
    await settle();
    const n = told(notifications, FLEET, 'vehicle_sticker');
    expect(n).toEqual([expect.objectContaining({ title: 'Typing KDT 200T closed after five wrong check codes', link: '/?go=vehicles' })]);
    expect(n[0].body).toMatch(/^The fifth wrong code for KDT 200T was a QR code scanned by Amos that is not the one on its sticker now: an old sticker, or a copy of one\./);
    // Typed: said as typed.
    await events.publish(GlosEvent.Pudo.StickerTypingClosed, { ...notice, vehicleId: 'veh_typed', plate: 'KDT 201T', shownBy: 'typed' }, { source: 'pudo' });
    await settle();
    expect(told(notifications, FLEET, 'vehicle_sticker').find((x) => x.title.includes('KDT 201T'))!.body).toMatch(/^The fifth wrong check code for KDT 201T was typed by Amos\./);
  });

  it('says a bag’s typing was closed by an old tag scanned — and by SeeBuyGet staff, when staff typed the fifth', async () => {
    const { notifications, totes } = setUp();
    const bag = totes.register('mdp_told');
    // 2026-12-05 — the same old tag scanned again and again counts once: five DIFFERENT old tags close typing.
    const olds: string[] = [];
    for (let i = 0; i < 5; i++) {
      olds.push(totes.sticker(bag).qr);
      totes.renewSticker(bag);
    }
    for (let i = 0; i < 5; i++) expect(() => totes.proveHeld(bag, { qr: olds[0] }, { did: DRIVER, name: 'Amos' })).toThrow(/bag/);
    await settle();
    expect(totes.typingClosed(bag)).toBe(false);
    expect(told(notifications, HUB)).toHaveLength(0);
    for (const old of olds.slice(1)) expect(() => totes.proveHeld(bag, { qr: old }, { did: DRIVER, name: 'Amos' })).toThrow(/bag/);
    expect(totes.typingClosed(bag)).toBe(true);
    const typedByStaff = totes.register(SHOP);
    fiveWrong(totes, typedByStaff, { did: 'operator:opr_told', staff: true } as never);
    await settle();
    const scanned = told(notifications, HUB);
    expect(scanned).toHaveLength(1);
    expect(scanned[0].body).toMatch(new RegExp(`^The fifth wrong code for bag ${bag.code} was a QR code scanned by Amos that is not the one on its tag now: an old tag, or a copy of one\\.`));
    const byStaff = told(notifications, SHOP);
    expect(byStaff).toHaveLength(1);
    expect(byStaff[0].body).toMatch(new RegExp(`^The fifth wrong check code for bag ${typedByStaff.code} was typed by SeeBuyGet staff\\.`));
  });

  it('tells a driver and their office of a new badge code at most once an hour, and counts the rest in the next notice', async () => {
    const { events, notifications } = setUp();
    const notice: DriverPassNotice = { driverDid: DRIVER, driverName: 'Amos', fleetDid: FLEET, atName: 'Kilima Shop' };
    const t0 = Date.parse('2026-12-04T08:00:00Z');
    const clock = jest.spyOn(Date, 'now');
    try {
      for (const minutes of [0, 10, 20]) {
        clock.mockReturnValue(t0 + minutes * 60_000);
        await events.publish(GlosEvent.Pudo.DriverPassReplaced, notice, { source: 'pudo' });
        await settle();
      }
      const driver = told(notifications, DRIVER, 'driver_pass');
      // One, and it opens “Show my badge” itself.
      expect(driver).toEqual([expect.objectContaining({ title: 'Your badge has a new code', link: '/?go=badge' })]);
      expect(driver[0].body).toMatch(/^Five wrong codes were tried with your badge at Kilima Shop\./);
      expect(driver[0].body).not.toMatch(/more time/);
      expect(told(notifications, FLEET, 'driver_pass')).toEqual([expect.objectContaining({ title: 'Amos’s badge has a new code', link: '/?go=drivers' })]);
      // An hour on: told again, with the two new codes nobody was told of.
      clock.mockReturnValue(t0 + 61 * 60_000);
      await events.publish(GlosEvent.Pudo.DriverPassReplaced, notice, { source: 'pudo' });
      await settle();
      const later = told(notifications, DRIVER, 'driver_pass');
      expect(later).toHaveLength(2);
      expect(later.filter((n) => /Since the last notice about it, it was given a new code 2 more times\.$/.test(n.body))).toHaveLength(1);
      const office = told(notifications, FLEET, 'driver_pass');
      expect(office).toHaveLength(2);
      expect(office.filter((n) => /it was given a new code 2 more times\. Not expected\? Call Amos\.$/.test(n.body))).toHaveLength(1);
    } finally {
      clock.mockRestore();
    }
  });

  // 2026-12-04 — the second review of 12-04: another place is news; a held-back one is said when the hour runs out; a notice
  // that could not be stored is not lost.
  const passAt = (notice: DriverPassNotice, events: EventBus, clock: jest.SpyInstance<number, []>, t: number) => {
    clock.mockReturnValue(t);
    return events.publish(GlosEvent.Pudo.DriverPassReplaced, notice, { source: 'pudo' }).then(settle);
  };
  const ATSHOP: DriverPassNotice = { driverDid: DRIVER, driverName: 'Amos', fleetDid: FLEET, atName: 'Kilima Shop', atDid: SHOP };
  const ATHUB: DriverPassNotice = { driverDid: DRIVER, driverName: 'Amos', fleetDid: FLEET, atName: 'Told Hub', atDid: HUB };
  const T0 = Date.parse('2026-12-04T08:00:00Z');
  const MIN = 60_000;

  it('tells at once of a new badge code typed at a second place within the hour, with the one held back', async () => {
    const { events, notifications } = setUp();
    const clock = jest.spyOn(Date, 'now');
    try {
      await passAt(ATSHOP, events, clock, T0);
      await passAt(ATSHOP, events, clock, T0 + 10 * MIN);
      await passAt(ATHUB, events, clock, T0 + 20 * MIN);
      const driver = told(notifications, DRIVER, 'driver_pass');
      expect(driver).toHaveLength(2);
      expect(driver.filter((n) => /^Five wrong codes were tried with your badge at Kilima Shop\./.test(n.body) && !/more time/.test(n.body))).toHaveLength(1);
      expect(driver.filter((n) => /^Five wrong codes were tried with your badge at Told Hub\..*given a new code 1 more time\.$/.test(n.body))).toHaveLength(1);
      const office = told(notifications, FLEET, 'driver_pass');
      expect(office.filter((n) => /^Five wrong codes were tried with Amos’s badge at Told Hub\..*1 more time\. Not expected\? Call Amos\.$/.test(n.body))).toHaveLength(1);
      // Both places named this hour: a repeat from either is held.
      await passAt(ATSHOP, events, clock, T0 + 30 * MIN);
      await passAt(ATHUB, events, clock, T0 + 40 * MIN);
      expect(told(notifications, DRIVER, 'driver_pass')).toHaveLength(2);
    } finally {
      clock.mockRestore();
    }
  });

  it('says a new badge code held back once the hour has run out, when no later one comes', async () => {
    const { events, notifications, dispatcher } = setUp();
    const clock = jest.spyOn(Date, 'now');
    try {
      await passAt(ATSHOP, events, clock, T0);
      await passAt(ATSHOP, events, clock, T0 + 10 * MIN);
      await passAt(ATSHOP, events, clock, T0 + 20 * MIN);
      expect(told(notifications, DRIVER, 'driver_pass')).toHaveLength(1);
      // Within the hour, nothing; once it has run out, the last held, with the one before it.
      expect(await dispatcher.sweepPassNotices(T0 + 59 * MIN)).toBe(0);
      expect(await dispatcher.sweepPassNotices(T0 + 61 * MIN)).toBe(1);
      const driver = told(notifications, DRIVER, 'driver_pass');
      expect(driver).toHaveLength(2);
      expect(driver.filter((n) => /^Five wrong codes were tried with your badge at Kilima Shop\..*given a new code 1 more time\.$/.test(n.body))).toHaveLength(1);
      expect(told(notifications, FLEET, 'driver_pass')).toHaveLength(2);
      // That notice began a new hour: a repeat in it is held, and said when it runs out — alone.
      await passAt(ATSHOP, events, clock, T0 + 70 * MIN);
      expect(told(notifications, DRIVER, 'driver_pass')).toHaveLength(2);
      expect(await dispatcher.sweepPassNotices(T0 + 122 * MIN)).toBe(1);
      expect(told(notifications, DRIVER, 'driver_pass').filter((n) => !/more time/.test(n.body))).toHaveLength(2);
      // An hour run out with nothing held: nothing said.
      expect(await dispatcher.sweepPassNotices(T0 + 190 * MIN)).toBe(0);
      expect(told(notifications, DRIVER, 'driver_pass')).toHaveLength(3);
    } finally {
      clock.mockRestore();
    }
  });

  it('keeps a badge notice that could not be stored, and says it at the next sweep', async () => {
    const { events, notifications, dispatcher } = setUp();
    const real = notifications.notify.bind(notifications);
    let fail = true;
    const notify = jest.spyOn(notifications, 'notify').mockImplementation(async (did, payload, opts) => {
      if (fail && did === DRIVER) {
        fail = false;
        throw new Error('the inbox could not be written');
      }
      return real(did, payload, opts);
    });
    const clock = jest.spyOn(Date, 'now');
    try {
      await passAt(ATSHOP, events, clock, T0);
      // Neither told: the office hears once the driver's notice is stored.
      expect(told(notifications, DRIVER, 'driver_pass')).toHaveLength(0);
      expect(told(notifications, FLEET, 'driver_pass')).toHaveLength(0);
      expect(await dispatcher.sweepPassNotices(T0 + 5 * MIN)).toBe(1);
      expect(told(notifications, DRIVER, 'driver_pass')).toEqual([expect.objectContaining({ body: expect.stringMatching(/^Five wrong codes were tried with your badge at Kilima Shop\./) })]);
      expect(told(notifications, FLEET, 'driver_pass')).toHaveLength(1);
    } finally {
      clock.mockRestore();
      notify.mockRestore();
    }
  });

  // 2026-12-04 — the owner: "go ahead with your suggestions only": a badge notice held back for the hour is in the records,
  // so a restart in that hour (every release is one) neither loses it nor tells the next one at once as if none had been.
  it('keeps the badge notices told and held back in the records, not in memory', () => {
    const { dispatcher } = setUp();
    const kept = (dispatcher as unknown as { passToldAt: unknown }).passToldAt;
    expect(kept).toBeInstanceOf(PersistentMap);
    expect((kept as unknown as { name: string }).name).toBe('pudo-pass-told');
  });

  it('says SeeBuyGet staff in the console when the fifth wrong badge code came from there', async () => {
    const { events, notifications } = setUp();
    const notice: DriverPassNotice = { driverDid: DRIVER, driverName: 'Amos', fleetDid: FLEET, atStaff: true };
    await events.publish(GlosEvent.Pudo.DriverPassReplaced, notice, { source: 'pudo' });
    await settle();
    expect(told(notifications, DRIVER, 'driver_pass')[0].body).toMatch(/^Five wrong codes were tried with your badge by SeeBuyGet staff in the console\./);
    expect(told(notifications, FLEET, 'driver_pass')[0].body).toMatch(/^Five wrong codes were tried with Amos’s badge by SeeBuyGet staff in the console\./);
  });

  // 2026-12-06 — the owner: "fix as recommended", the third: staff gave the badge a new code from the console, on purpose.
  it('tells a driver and their office at once when staff gave the badge a new code — each time, in one tap where it is; never why', async () => {
    const { events, notifications } = setUp();
    const notice: DriverPassNotice = { driverDid: DRIVER, driverName: 'Amos', fleetDid: FLEET };
    await events.publish(GlosEvent.Pudo.DriverPassGivenByStaff, notice, { source: 'pudo' });
    await settle();
    expect(told(notifications, DRIVER, 'driver_pass')).toEqual([
      expect.objectContaining({
        title: 'Your badge has a new code',
        body: 'SeeBuyGet staff gave your badge a new code and a new QR code, and the old ones no longer work. Open “Show my badge” again before you show it.',
        link: '/?go=badge',
      }),
    ]);
    expect(told(notifications, FLEET, 'driver_pass')).toEqual([
      expect.objectContaining({
        title: 'Amos’s badge has a new code',
        body: 'SeeBuyGet staff gave Amos’s badge a new code and a new QR code; Amos opens “Show my badge” again to show it.',
        link: '/?go=drivers',
      }),
    ]);
    // Again within the hour: told again — staff do it on purpose, never held back as five wrong codes from one place are.
    await events.publish(GlosEvent.Pudo.DriverPassGivenByStaff, notice, { source: 'pudo' });
    await settle();
    expect(told(notifications, DRIVER, 'driver_pass')).toHaveLength(2);
    expect(told(notifications, FLEET, 'driver_pass')).toHaveLength(2);
    // A courier on their own: the driver alone is told.
    const COURIER = 'did:glos:courier-new-code';
    await events.publish(GlosEvent.Pudo.DriverPassGivenByStaff, { driverDid: COURIER, driverName: 'Wanjiru' } satisfies DriverPassNotice, { source: 'pudo' });
    await settle();
    expect(told(notifications, COURIER, 'driver_pass')).toEqual([expect.objectContaining({ title: 'Your badge has a new code', link: '/?go=badge' })]);
    expect(told(notifications, FLEET, 'driver_pass')).toHaveLength(2);
  });

  // 2026-12-05 — a place whose own sign-in reached the day's ten wrong badge codes, told where its people are added.
  it('tells a shop or a hub whose own sign-in reached the day’s limit, in one tap where its people are added — and nobody else', async () => {
    const { events, notifications } = setUp();
    void events.publish(GlosEvent.Pudo.CounterScanOnly, { placeDid: SHOP, placeName: 'Kilima Shop' });
    void events.publish(GlosEvent.Pudo.CounterScanOnly, { placeDid: HUB });
    void events.publish(GlosEvent.Pudo.CounterScanOnly, { placeDid: 'did:glos:nobody-told' });
    await settle();
    const [shop] = told(notifications, SHOP, 'driver_pass');
    expect(shop).toMatchObject({ title: 'Too many wrong badge codes at Kilima Shop', link: '/?go=people' });
    expect(shop.body).toMatch(/shop’s own sign-in, which everybody at the counter shares\. .*under “People at the counter”/);
    const [hub] = told(notifications, HUB, 'driver_pass');
    expect(hub).toMatchObject({ title: 'Too many wrong badge codes at Told Hub', link: '/?go=people' });
    expect(hub.body).toMatch(/hub’s own sign-in, which everybody on the floor shares\. .*under “People on the floor”/);
    expect(notifications.inboxFor('did:glos:nobody-told')).toHaveLength(0);
  });

  // 2026-12-05 — a badge photo compared with the driver's ID: whoever sent it is told, in one tap where a new one is sent.
  it('tells whoever sent a badge photo the answer — and a driver whose office sent it that their face changed', async () => {
    const { events, notifications } = setUp();
    const COURIER = 'did:glos:courier-face';
    const SECOND = 'did:glos:fleet-driver-2';
    void events.publish(GlosEvent.Pudo.DriverBadgePhotoDecided, { did: COURIER, name: 'Neema', accepted: false, sentBy: 'driver', senderDid: COURIER, reason: 'The photo is blurred.' });
    void events.publish(GlosEvent.Pudo.DriverBadgePhotoDecided, { did: DRIVER, name: 'Amos', accepted: true, sentBy: 'office', senderDid: FLEET });
    void events.publish(GlosEvent.Pudo.DriverBadgePhotoDecided, { did: SECOND, name: 'Baraka', accepted: false, sentBy: 'office', senderDid: FLEET, reason: 'Not the face on the ID.' });
    await settle();
    const [courier] = told(notifications, COURIER, 'papers_checked');
    expect(courier).toMatchObject({ title: 'The badge photo was not accepted', link: '/?go=badge-photo' });
    expect(courier.body).toMatch(/^The photo is blurred\. Both photos have been deleted\. .*Send new ones from Badge photo in the menu\.$/);
    const office = told(notifications, FLEET, 'papers_checked');
    expect(office.map((n) => n.title).sort()).toEqual(['The badge photo was not accepted', 'The new badge photo is accepted']);
    const accepted = office.find((n) => n.title === 'The new badge photo is accepted')!;
    expect(accepted).toMatchObject({ link: '/?go=drivers' });
    expect(accepted.body).toMatch(/compared it with the ID of Amos\. Counters show it from now/);
    const refused = office.find((n) => n.title === 'The badge photo was not accepted')!;
    expect(refused).toMatchObject({ link: '/?go=drivers' });
    expect(refused.body).toMatch(/^Not the face on the ID\. .*the badge photo of Baraka from before.*Send new ones from Drivers\.$/);
    // The driver whose office's photo was accepted hears their face changed; one whose was refused hears nothing.
    const [changed] = told(notifications, DRIVER, 'papers_checked');
    expect(changed).toMatchObject({ title: 'Your badge photo was changed', link: '/?go=badge-photo' });
    expect(told(notifications, SECOND, 'papers_checked')).toHaveLength(0);
    // The courier who sent their own is told once, not twice.
    expect(told(notifications, COURIER, 'papers_checked')).toHaveLength(1);
    // Their face changed, the driver is told how to take it off every counter if it is not them.
    expect(changed.body).toMatch(/If it is not you, tap “This is not me” in Badge photo: counters stop showing it at once\.$/);
  });

  // 2026-12-05 — "This is not me", and a badge photo staff took off or put back (the fourth of the five): the driver and their
  // office told, with staff's reason, in one tap where a new photo is sent.
  it('tells an office its driver said the badge photo is not them; the driver and office why staff took it off or put it back', async () => {
    const { events, notifications } = setUp();
    const COURIER = 'did:glos:courier-notme';
    void events.publish(GlosEvent.Pudo.DriverBadgePhotoDisputed, { did: DRIVER, name: 'Amos', managerDid: FLEET });
    // A courier saying it has no office to tell: they saw it happen.
    void events.publish(GlosEvent.Pudo.DriverBadgePhotoDisputed, { did: COURIER, name: 'Neema' });
    await settle();
    const [notMe] = told(notifications, FLEET, 'papers_checked');
    expect(notMe).toMatchObject({ title: 'Amos says the badge photo is not them', link: '/?go=drivers' });
    // 2026-12-06 ("fix as recommended", the first): with no photo, counters ask for the ID — the office is asked to say so.
    expect(notMe.body).toBe('Counters stopped showing it at once and see their name and plate only. SeeBuyGet looks at it and tells you what was decided. If it is the wrong photo, send a new one from Drivers. Ask them to carry the ID card or passport they signed up with: counters ask for it.');
    expect(told(notifications, DRIVER, 'papers_checked')).toHaveLength(0);
    expect(told(notifications, COURIER, 'papers_checked')).toHaveLength(0);

    void events.publish(GlosEvent.Pudo.DriverBadgePhotoTakenOff, { did: DRIVER, name: 'Amos', reason: 'It is somebody else.', disputed: true, managerDid: FLEET });
    void events.publish(GlosEvent.Pudo.DriverBadgePhotoTakenOff, { did: COURIER, name: 'Neema', reason: 'A photo of a poster.', disputed: false });
    await settle();
    const [offDriver] = told(notifications, DRIVER, 'papers_checked');
    expect(offDriver).toMatchObject({ title: 'Your badge photo was taken off', link: '/?go=badge-photo' });
    expect(offDriver.body).toBe('It is somebody else. Counters show your name and plate only, until your fleet office sends a new photo of you. Carry the ID card or passport you signed up with: counters ask for it.');
    const offOffice = told(notifications, FLEET, 'papers_checked').find((n) => n.title === 'The badge photo of Amos was taken off')!;
    expect(offOffice).toMatchObject({ link: '/?go=drivers' });
    expect(offOffice.body).toBe('It is somebody else. Counters show the name and plate of Amos only. Send a new photo of them with a photo of their ID from Drivers. Ask Amos to carry the ID card or passport they signed up with: counters ask for it.');
    // A courier sends their own new one.
    const [offCourier] = told(notifications, COURIER, 'papers_checked');
    expect(offCourier).toMatchObject({ title: 'Your badge photo was taken off', link: '/?go=badge-photo' });
    expect(offCourier.body).toBe('A photo of a poster. Counters show your name and plate only. Send a new photo with a photo of your ID from Badge photo in the menu. Carry the ID card or passport you signed up with: counters ask for it.');

    void events.publish(GlosEvent.Pudo.DriverBadgePhotoPutBack, { did: DRIVER, name: 'Amos', reason: 'Their office says it is them.', managerDid: FLEET });
    await settle();
    const back = told(notifications, DRIVER, 'papers_checked').find((n) => n.title === 'Your badge photo is shown again')!;
    expect(back).toMatchObject({ link: '/?go=badge-photo' });
    expect(back.body).toBe('Their office says it is them. SeeBuyGet looked at it after you said it is not you. If it is still not you, write to SeeBuyGet: Help in the menu, then “Write to us”.');
    const backOffice = told(notifications, FLEET, 'papers_checked').find((n) => n.title === 'The badge photo of Amos is shown again')!;
    expect(backOffice).toMatchObject({ link: '/?go=drivers' });
    expect(backOffice.body).toBe('Their office says it is them. Counters show it again beside the badge of Amos.');
  });

  it('tells a driver their renewed ID card is on record, where their badge photo is', async () => {
    const { events, notifications } = setUp();
    void events.publish(GlosEvent.Pudo.DriverIdRenewed, { did: DRIVER, name: 'Amos' });
    await settle();
    const [renewed] = told(notifications, DRIVER, 'papers_checked');
    expect(renewed).toMatchObject({ title: 'Your renewed ID card is on record', link: '/?go=badge-photo' });
    expect(renewed.body).toBe('Two of SeeBuyGet’s staff read its number off the photo of your ID. The number of your old card is no longer kept.');
    expect(told(notifications, FLEET, 'papers_checked')).toHaveLength(0);
  });

  // 2026-12-06 — the third ID number in a day typed at a counter that was not the driver's (the owner: "fix 3 and 4", the
  // third): the driver and their office told, each in one tap where a new photo is sent; where the last was typed, never it.
  it('tells a driver and their office that a counter could not match the ID, how often and where the last was typed — never a number', async () => {
    const { events, notifications } = setUp();
    const COURIER = 'did:glos:courier-idmiss';
    void events.publish(GlosEvent.Pudo.DriverIdMisses, { did: DRIVER, name: 'Amos', count: 3, managerDid: FLEET, atName: 'Kilima Shop' });
    void events.publish(GlosEvent.Pudo.DriverIdMisses, { did: COURIER, name: 'Neema', count: 4, atStaff: true });
    await settle();
    const [driver] = told(notifications, DRIVER, 'driver_pass');
    expect(driver).toMatchObject({ title: 'A counter could not match your ID', link: '/?go=badge-photo' });
    expect(driver.body).toBe('3 times within a day, a counter typed the number on the ID shown with your badge, and it was not the number you signed up with; the last one at Kilima Shop. Show the ID card or passport you signed up with. Card renewed? Your fleet office sends a new photo of you. Not you at the counter? Tell your office at once.');
    const [office] = told(notifications, FLEET, 'driver_pass');
    expect(office).toMatchObject({ title: 'A counter could not match the ID of Amos', link: '/?go=drivers' });
    expect(office.body).toBe('3 times within a day, a counter typed the number on the ID shown with the badge of Amos, and it was not the number on their registration; the last one at Kilima Shop. Ask Amos. Card renewed? Send a new photo of them with a photo of the new card from Drivers. SeeBuyGet staff have been told.');
    // A courier has no office: they are told themselves, with where to send a new photo and to write to us.
    const [courier] = told(notifications, COURIER, 'driver_pass');
    expect(courier).toMatchObject({ title: 'A counter could not match your ID', link: '/?go=badge-photo' });
    expect(courier.body).toBe('4 times within a day, a counter typed the number on the ID shown with your badge, and it was not the number you signed up with; the last one by SeeBuyGet staff in the console. Show the ID card or passport you signed up with. Card renewed? Send a new photo with a photo of the new card from Badge photo in the menu. Not you at the counter? Write to SeeBuyGet at once: Help in the menu, then “Write to us”.');
    // Told again on a later day, the last typed at a counter not named: a new notice, newest first; the bell keeps both.
    void events.publish(GlosEvent.Pudo.DriverIdMisses, { did: DRIVER, name: 'Amos', count: 3, managerDid: FLEET });
    await settle();
    const again = told(notifications, DRIVER, 'driver_pass');
    expect(again).toHaveLength(2);
    expect(again[0].body).toMatch(/the last one at a counter\. Show the ID card/);
    expect(told(notifications, FLEET, 'driver_pass')).toHaveLength(2);
    // Never a number: what is told carries none to read.
    expect(JSON.stringify([...again, ...told(notifications, FLEET, 'driver_pass'), courier])).not.toMatch(/idNumber|KE-\d/);
  });
});

/**
 * 2026-12-06 — WITH NO BADGE PHOTO, COUNTERS ASK FOR THE ID (the owner: "fix as recommended", the first). A counter that shows
 * no badge photo asks for the ID card or passport the driver signed up with, and may check its number. So every notice that
 * tells a driver or their fleet office that counters see the name and plate only also says to carry it, in every language.
 * The apps' own lines are held to the same in the frontend's carry-id-words.test.
 */
describe('a notice saying counters see the name and plate only asks for the ID', () => {
  const ONLY_NAME_AND_PLATE = /name and (the )?plate( of \{name\})? only|only the name and (the )?plate/i;
  const NAMES_THE_ID: Record<'en' | 'sw' | 'nl' | 'am' | 'bg' | 'fr' | 'ar', RegExp> = {
    en: /ID card or passport/,
    nl: /paspoort/,
    sw: /pasipoti/,
    am: /ፓስፖርት/,
    bg: /паспорт/,
    fr: /passeport/,
    ar: /جواز السفر/,
  };
  const lines = Object.entries(NOTICE_EN).filter(([, text]) => ONLY_NAME_AND_PLATE.test(text)) as [NoticeKey, string][];

  it('found them: the take-off to a driver, a courier and an office, and "This is not me" to an office', () => {
    expect(lines.map(([key]) => key)).toEqual(
      expect.arrayContaining(['dispatch.badgePhoto.notMe.body', 'dispatch.badgePhoto.takenOff.driverBody', 'dispatch.badgePhoto.takenOff.courierBody', 'dispatch.badgePhoto.takenOff.officeBody']),
    );
  });

  it('each says to carry the ID card or passport, in every language', () => {
    // The key and the language are in what is compared, so a failure names them.
    for (const [key, text] of lines) {
      expect({ key, lang: 'en', text }).toEqual({ key, lang: 'en', text: expect.stringMatching(NAMES_THE_ID.en) });
      for (const lang of ['sw', 'nl', 'am', 'bg', 'fr', 'ar'] as const) {
        expect({ key, lang, text: NOTICE_TRANSLATIONS[lang][key] }).toEqual({ key, lang, text: expect.stringMatching(NAMES_THE_ID[lang]) });
      }
    }
  });
});
