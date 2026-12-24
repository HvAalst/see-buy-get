import 'reflect-metadata';
import { GlosError } from '../../foundation/http/glos-error';
import type { Parcel } from './pudo.types';
import { NOW_MOST, PUT_SHOWN_MS, refOf, SHOP_BOARD_MOST_ROWS, shopComingIn, shopDoingNow, shopGoingOut, TAKE_SHOWN_MS } from './shop-board';
import { SHOP_MOST_SCREENS, SHOP_SCREEN_ON_MS, ShopScreenService } from './shop-screen.service';
import { keyFingerprint, TvService } from './tv.service';
import { TvController } from './tv.controller';

/*
 * 2026-12-24 — A SHOP'S SCREEN (shop-screen.service.ts, shop-board.ts): what comes in, what waits to leave and on which shelf place,
 * the place of the parcel in the counter's hands — and what a wall a customer can read never says.
 */

const codeOf = (fn: () => unknown): string | undefined => {
  try {
    fn();
  } catch (e) {
    return (e as GlosError).code ?? (e as Error).message;
  }
  return undefined;
};

/** Noon in Nairobi on Thursday 24 December 2026. */
const NOW = Date.parse('2026-12-24T09:00:00.000Z');
const ago = (minutes: number): string => new Date(NOW - minutes * 60_000).toISOString();
const SHOP = 'did:shop:mama';
const OTHER = 'did:shop:other';

let n = 0;
/** A parcel with everything a wall must not say filled in, so a leak shows. */
const parcel = (over: Partial<Parcel> = {}): Parcel =>
  ({
    parcelId: `SBG-KE-${String(100000 + ++n)}`,
    size: 'M',
    status: 'Ready_For_Pickup',
    destAgentDid: SHOP,
    acceptedAt: ago(600),
    senderMobile: '+254700111222',
    receiverMobile: '+254700333444',
    receiverName: 'Wanjiru Kamau',
    collectionCode: '482915',
    otp: '7713',
    trackingKey: 'trk_secretkey',
    shipmentCost: 350,
    buyerCharge: 4999,
    ...over,
  }) as Parcel;

describe('the number said on a wall', () => {
  it('is the end of the sticker’s number, as it is written there', () => {
    expect(refOf('SBG-KE-100234')).toBe('100234');
    expect(refOf('AB-12345')).toBe('12345');
    expect(refOf('X9')).toBe('X9');
  });
});

describe('coming in', () => {
  it('what a driver has, what a hub holds, what is booked — the late ones first, then the nearest, the longest on its way first', () => {
    const withDriver = parcel({ parcelId: 'P-DRIVER', status: 'On_Bus', acceptedAt: ago(90) });
    const atHub = parcel({ parcelId: 'P-ATHUB', status: 'At_MDP', acceptedAt: ago(300) });
    const lateAtHub = parcel({ parcelId: 'P-LATEHB', status: 'At_MDP', acceptedAt: ago(50) });
    const older = parcel({ parcelId: 'P-OLDERD', status: 'On_Bus', acceptedAt: ago(200) });
    const booked = parcel({ parcelId: 'P-BOOKED', status: 'Created', destAgentDid: OTHER, originAgentDid: SHOP });
    // Not coming here: for another shop, already on this shelf, or leaving this shop on a bus.
    const elsewhere = parcel({ status: 'On_Bus', destAgentDid: OTHER });
    const here = parcel({ status: 'Ready_For_Pickup' });
    const leaving = parcel({ status: 'On_Bus', destAgentDid: OTHER, originAgentDid: SHOP });
    const board = shopComingIn(SHOP, [withDriver, atHub, lateAtHub, older, elsewhere, here, leaving], [booked], (p) => p.parcelId === 'P-LATEHB');
    expect(board.rows).toEqual([
      { ref: 'LATEHB', way: 'hub', size: 'M', late: true },
      { ref: 'OLDERD', way: 'driver', size: 'M' },
      { ref: 'DRIVER', way: 'driver', size: 'M' },
      { ref: 'ATHUB', way: 'hub', size: 'M' },
      { ref: 'BOOKED', way: 'booked', size: 'M' },
    ]);
    expect(board).toMatchObject({ onTheWay: 4, booked: 1, late: 1, more: 0 });
  });

  it('lists only so many; the rest are counted, and the counts are of all of them', () => {
    const many = Array.from({ length: SHOP_BOARD_MOST_ROWS + 7 }, () => parcel({ status: 'On_Bus' }));
    const board = shopComingIn(SHOP, many, [], () => false);
    expect([board.rows.length, board.more, board.onTheWay]).toEqual([SHOP_BOARD_MOST_ROWS, 7, SHOP_BOARD_MOST_ROWS + 7]);
  });
});

describe('going out', () => {
  it('for a driver first, with its waiting place or its bag; then for its receiver, with its shelf place, the longest there first', () => {
    const shelf = parcel({ parcelId: 'P-SHELF1', binSlot: 'Green-3', readyAt: ago(30) });
    const longest = parcel({ parcelId: 'P-SHELF0', binSlot: 'Blue-1', readyAt: ago(5000), status: 'Unclaimed' });
    const noPlace = parcel({ parcelId: 'P-NOSLOT', readyAt: ago(10) });
    const forBus = parcel({ parcelId: 'P-FORBUS', status: 'At_PUDO', destAgentDid: OTHER, originAgentDid: SHOP, originSlot: 'Red-2', acceptedAt: ago(40) });
    const inBag = parcel({ parcelId: 'P-INABAG', status: 'At_PUDO', destAgentDid: OTHER, originAgentDid: SHOP, goesInBag: { code: 'BAG-7781', label: 'Nakuru' }, acceptedAt: ago(20) });
    // Not waiting here: handed out, or waiting at another shop.
    const done = parcel({ status: 'Delivered', binSlot: 'Green-1' });
    const theirs = parcel({ status: 'At_PUDO', originAgentDid: OTHER, destAgentDid: SHOP, originSlot: 'Red-9' });
    const board = shopGoingOut(SHOP, [shelf, longest, noPlace, forBus, inBag, done, theirs]);
    expect(board.rows).toEqual([
      { ref: 'FORBUS', for: 'driver', size: 'M', slot: 'Red-2', since: ago(40) },
      { ref: 'INABAG', for: 'driver', size: 'M', bag: 'BAG-7781', since: ago(20) },
      { ref: 'SHELF0', for: 'receiver', size: 'M', slot: 'Blue-1', since: ago(5000), long: true },
      { ref: 'SHELF1', for: 'receiver', size: 'M', slot: 'Green-3', since: ago(30) },
      { ref: 'NOSLOT', for: 'receiver', size: 'M', since: ago(10) },
    ]);
    expect(board).toMatchObject({ drivers: 2, receivers: 3, long: 1, more: 0 });
  });
});

describe('what the counter is doing now', () => {
  const justIn = () => parcel({ parcelId: 'P-JUSTIN', status: 'At_PUDO', destAgentDid: OTHER, originAgentDid: SHOP, originSlot: 'Red-2', acceptedAt: ago(1) });
  const arrived = () => parcel({ parcelId: 'P-ARRIVE', binSlot: 'Green-3', readyAt: ago(2) });

  it('the parcel just taken in or arrived, with the place chosen for it — for the minutes it takes to walk there', () => {
    const { doing, more } = shopDoingNow(SHOP, [justIn(), arrived(), parcel({ binSlot: 'Blue-4', readyAt: ago(60) })], [], NOW);
    expect(doing).toEqual([
      { kind: 'put', ref: 'JUSTIN', slot: 'Red-2', at: ago(1) },
      { kind: 'put', ref: 'ARRIVE', slot: 'Green-3', at: ago(2) },
    ]);
    expect(more).toBe(0);
    expect(shopDoingNow(SHOP, [justIn(), arrived()], [], NOW + PUT_SHOWN_MS).doing).toEqual([]);
  });

  it('a parcel taken in with nowhere said for it is not shown large, and one going into a bag names the bag', () => {
    const nowhere = parcel({ status: 'At_PUDO', destAgentDid: OTHER, originAgentDid: SHOP, acceptedAt: ago(1) });
    const bagged = parcel({ parcelId: 'P-BAGGED', status: 'At_PUDO', destAgentDid: OTHER, originAgentDid: SHOP, acceptedAt: ago(1), goesInBag: { code: 'BAG-7781', label: 'Nakuru' } });
    expect(shopDoingNow(SHOP, [nowhere, bagged], [], NOW).doing).toEqual([{ kind: 'put', ref: 'BAGGED', bag: 'BAG-7781', at: ago(1) }]);
  });

  it('the parcel looked up for its receiver is taken from its place — whatever came before, until it is handed out or the minutes pass', () => {
    const p = arrived();
    const takes = [{ parcelId: p.parcelId, at: NOW - 30_000 }];
    expect(shopDoingNow(SHOP, [p], takes, NOW).doing).toEqual([{ kind: 'take', ref: 'ARRIVE', slot: 'Green-3', at: new Date(NOW - 30_000).toISOString() }]);
    // Handed out: the parcel no longer waits, so its place is no longer said — even with the note still there.
    expect(shopDoingNow(SHOP, [{ ...p, status: 'Delivered' } as Parcel], takes, NOW).doing).toEqual([]);
    expect(shopDoingNow(SHOP, [{ ...p, readyAt: ago(60) } as Parcel], takes, NOW - 30_000 + TAKE_SHOWN_MS).doing).toEqual([]);
    // Looked up at another shop's counter: nothing of it here.
    expect(shopDoingNow(SHOP, [parcel({ destAgentDid: OTHER, binSlot: 'Green-3', readyAt: ago(60) })], takes, NOW).doing).toEqual([]);
  });

  it('shows only so many at once, the newest first; the rest are counted', () => {
    const bag = Array.from({ length: NOW_MOST + 3 }, (_, i) => parcel({ parcelId: `P-BAG${i}00`, binSlot: `Green-${i + 1}`, readyAt: new Date(NOW - 60_000 - i * 1000).toISOString() }));
    const { doing, more } = shopDoingNow(SHOP, bag, [], NOW);
    expect(doing.map((d) => d.ref)).toEqual(['BAG000', 'BAG100', 'BAG200', 'BAG300']);
    expect(more).toBe(3);
  });
});

describe('a shop’s screens', () => {
  function setUp(parcels: Parcel[] = [], booked: string[] = []) {
    const agents: Record<string, unknown> = {
      [SHOP]: { did: SHOP, shopName: 'Mama Njeri Shop', country: 'KE', location: { lat: -1.28, lng: 36.82 }, shelf: { rows: 4, cols: 5 }, mobile: '+254700999888' },
      [OTHER]: { did: OTHER, shopName: 'Another Shop', country: 'KE', location: { lat: -1.3, lng: 36.8 }, shelf: { rows: 2, cols: 2 } },
    };
    const tv = new TvService();
    const service = new ShopScreenService(
      { find: (did: string) => agents[did] } as never,
      {
        list: ({ agentDid }: { agentDid: string }) => parcels.filter((p) => p.originAgentDid === agentDid || p.destAgentDid === agentDid),
        get: (id: string) => {
          const p = parcels.find((x) => x.parcelId === id);
          if (!p) throw new Error('no such parcel');
          return p;
        },
      } as never,
      { capacity: (did: string) => (did === SHOP ? 20 : 4), available: (did: string) => (did === SHOP ? 13 : 4) } as never,
      tv,
      { forShop: (did: string) => (did === SHOP ? booked.map((parcelId) => ({ parcelId })) : []) } as never,
    );
    const connect = (name = 'Counter', shop = SHOP, now = NOW) => {
      const asked = tv.ask(now);
      const screen = service.connect(shop, { code: asked.code, name }, now);
      return { ...screen, key: `${screen.screenId}.${asked.secret}`, secret: asked.secret };
    };
    return { service, tv, connect };
  }

  it('is connected by the code on it and named — the list never has its key', () => {
    const { service, connect } = setUp();
    const screen = connect('  Counter   left ');
    expect(service.connectedAs(keyFingerprint(screen.secret))).toEqual({ screenId: screen.screenId, place: 'Mama Njeri Shop', screenName: 'Counter left' });
    const list = service.list(SHOP, NOW);
    expect(list).toMatchObject({ connected: 1, most: SHOP_MOST_SCREENS, items: [{ name: 'Counter left', on: false }] });
    expect(JSON.stringify(list)).not.toContain(screen.secret);
    expect(JSON.stringify(list)).not.toContain(keyFingerprint(screen.secret));
    expect(service.list(OTHER, NOW).items).toEqual([]);
    // The television's own door says whose it has become.
    const door = new TvController(tv(), { connectedAs: () => undefined } as never, { connectedAs: () => undefined } as never, service);
    expect(door.collect({ secret: screen.secret })).toEqual({ state: 'connected', kind: 'shop', key: screen.key, place: 'Mama Njeri Shop', screenName: 'Counter left' });
    function tv() {
      return new TvService();
    }
  });

  it('its code is spent; a name is asked; and a refusal spends no code', () => {
    const { service, tv, connect } = setUp();
    const asked = tv.ask(NOW);
    expect(codeOf(() => service.connect(SHOP, { code: asked.code, name: ' x ' }, NOW))).toBe('FIELD_REQUIRED');
    // Refused for its name: the code on the screen still connects.
    service.connect(SHOP, { code: asked.code, name: 'Counter' }, NOW);
    for (const who of [SHOP, OTHER]) expect(codeOf(() => service.connect(who, { code: asked.code, name: 'Again' }, NOW))).toBe('NOT_FOUND');
    connect('Shelves');
    connect('Back room');
    const fourth = tv.ask(NOW);
    expect(codeOf(() => service.connect(SHOP, { code: fourth.code, name: 'One more' }, NOW))).toBe('INVALID_STATE');
    expect(tv.waits(keyFingerprint(fourth.secret), NOW)).toBe(true);
    expect(service.list(SHOP, NOW).connected).toBe(SHOP_MOST_SCREENS);
    // One taken off makes room; another shop's count is its own.
    service.remove(SHOP, service.list(SHOP, NOW).items[0].screenId, NOW);
    expect(service.connect(SHOP, { code: fourth.code, name: 'One more' }, NOW).name).toBe('One more');
    expect(connect('Theirs', OTHER).name).toBe('Theirs');
  });

  it('taken off, its key opens nothing and it waits for nothing; kept in the list; never by another shop', () => {
    const { service, connect } = setUp();
    const screen = connect();
    expect(codeOf(() => service.remove(OTHER, screen.screenId, NOW))).toBe('NOT_FOUND');
    expect(service.board(screen.key, NOW).screenName).toBe('Counter');
    const off = service.remove(SHOP, screen.screenId, NOW + 1000);
    expect(service.remove(SHOP, screen.screenId, NOW + 9000).removedAt).toBe(off.removedAt);
    expect(codeOf(() => service.board(screen.key, NOW + 2000))).toBe('UNAUTHORIZED');
    expect(service.connectedAs(keyFingerprint(screen.secret))).toBeUndefined();
    expect(service.list(SHOP, NOW + 2000)).toMatchObject({ connected: 0, items: [{ screenId: screen.screenId, on: false, removedAt: off.removedAt }] });
  });

  it('opens for its own key alone: not a made-up one, not another screen’s secret, not half of one', () => {
    const { service, connect } = setUp();
    const a = connect('Counter');
    const b = connect('Shelves');
    for (const key of ['', 'nothing', `${a.screenId}.`, `${a.screenId}.${b.secret}`, `ssc_0000000000000000.${a.secret}`, a.secret]) expect(codeOf(() => service.board(key, NOW))).toBe('UNAUTHORIZED');
    expect(service.board(`${a.screenId}.${a.secret}`, NOW).screenName).toBe('Counter');
  });

  it('is on while it reads its board, and off when it has been silent', () => {
    const { service, connect } = setUp();
    const screen = connect();
    service.board(screen.key, NOW + 5000);
    expect(service.list(SHOP, NOW + 6000).items[0]).toMatchObject({ on: true, lastSeenAt: new Date(NOW + 5000).toISOString() });
    expect(service.list(SHOP, NOW + 5000 + SHOP_SCREEN_ON_MS).items[0].on).toBe(false);
  });

  it('shows the shop, its clock, its shelf, what comes in and what waits to leave', () => {
    const shelf = parcel({ parcelId: 'P-SHELF1', binSlot: 'Green-3', readyAt: ago(30) });
    const coming = parcel({ parcelId: 'P-COMING', status: 'On_Bus', plan: { pickupReadyAt: ago(10) } as never });
    const bookedHere = parcel({ parcelId: 'P-BOOKED', status: 'Created', destAgentDid: OTHER, originAgentDid: SHOP });
    const broughtAlready = parcel({ parcelId: 'P-BROUGH', status: 'At_PUDO', destAgentDid: OTHER, originAgentDid: SHOP, originSlot: 'Red-1', acceptedAt: ago(1) });
    const { service, connect } = setUp([shelf, coming, bookedHere, broughtAlready], ['P-BOOKED', 'P-BROUGH', 'P-GONE']);
    const board = service.board(connect().key, NOW);
    expect(board).toMatchObject({ shopName: 'Mama Njeri Shop', screenName: 'Counter', clock: 'Africa/Nairobi', now: new Date(NOW).toISOString(), shelf: { rows: 4, cols: 5, places: 20, free: 13 }, doingMore: 0 });
    // Late by its plan; a booking already brought, or whose parcel is gone, is not expected any more.
    expect(board.in).toEqual({ rows: [{ ref: 'COMING', way: 'driver', size: 'M', late: true }, { ref: 'BOOKED', way: 'booked', size: 'M' }], more: 0, onTheWay: 1, booked: 1, late: 1 });
    expect(board.out.rows.map((r) => [r.ref, r.for, r.slot])).toEqual([['BROUGH', 'driver', 'Red-1'], ['SHELF1', 'receiver', 'Green-3']]);
    expect(board.doing).toEqual([{ kind: 'put', ref: 'BROUGH', slot: 'Red-1', at: ago(1) }]);
  });

  it('says no name, no telephone, no code that hands a parcel out, no money and no whole sticker number', () => {
    const waiting = parcel({ parcelId: 'SBG-KE-555001', binSlot: 'Green-3', readyAt: ago(1) });
    const coming = parcel({ parcelId: 'SBG-KE-555002', status: 'On_Bus' });
    const { service, connect } = setUp([waiting, coming]);
    const screen = connect();
    service.lookedUp(SHOP, waiting.parcelId, NOW);
    const said = JSON.stringify(service.board(screen.key, NOW));
    expect(said).toContain('"555001"');
    expect(said).not.toMatch(/Wanjiru|Kamau|2547|482915|7713|trk_|350|4999|SBG-KE|did:shop/);
  });

  it('the parcel looked up at the counter shows where it is taken from, until it is handed out — only where a screen is connected', () => {
    const waiting = parcel({ parcelId: 'P-WAITS1', binSlot: 'Green-3', readyAt: ago(600) });
    const { service, connect } = setUp([waiting]);
    // No screen yet: nothing is kept for a shop that shows nothing.
    service.lookedUp(SHOP, waiting.parcelId, NOW);
    const screen = connect();
    expect(service.board(screen.key, NOW).doing).toEqual([]);
    service.lookedUp(SHOP, waiting.parcelId, NOW);
    service.lookedUp(SHOP, waiting.parcelId, NOW + 1000);
    expect(service.board(screen.key, NOW + 2000).doing).toEqual([{ kind: 'take', ref: 'WAITS1', slot: 'Green-3', at: new Date(NOW + 1000).toISOString() }]);
    // Another shop's screen never has it.
    expect(service.board(connect('Theirs', OTHER).key, NOW + 2000).doing).toEqual([]);
    service.handedOut(SHOP, waiting.parcelId);
    service.handedOut(SHOP, waiting.parcelId);
    expect(service.board(screen.key, NOW + 3000).doing).toEqual([]);
    // A parcel read as it comes off a bus is not being handed out: once it stands on the shelf it is shown as put there.
    const arriving = parcel({ parcelId: 'P-ARRIV9', status: 'On_Bus' });
    const again = setUp([arriving]);
    const theirScreen = again.connect();
    again.service.lookedUp(SHOP, arriving.parcelId, NOW);
    Object.assign(arriving, { status: 'Ready_For_Pickup', binSlot: 'Blue-2', readyAt: new Date(NOW + 1000).toISOString() });
    expect(again.service.board(theirScreen.key, NOW + 2000).doing).toEqual([{ kind: 'put', ref: 'ARRIV9', slot: 'Blue-2', at: new Date(NOW + 1000).toISOString() }]);
    // Never finished: it goes by itself.
    service.lookedUp(SHOP, waiting.parcelId, NOW);
    expect(service.board(screen.key, NOW + TAKE_SHOWN_MS).doing).toEqual([]);
  });
});
