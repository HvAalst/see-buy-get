import 'reflect-metadata';
import { GlosError } from '../../foundation/http/glos-error';
import { BOARD_MOST_ROWS, boardSideOf, boardStateOf, inRowOf, leavesFrom, outRowOf, type BoardClock } from './business-board';
import { BUSINESS_MOST_SCREENS, BusinessScreenService, SCREEN_ON_MS } from './business-screen.service';
import type { BusinessBoardRow } from './business-screen.types';
import type { Freight, FreightTrackView } from './dispatch.types';
import type { InboundRow } from './inbound.types';
import { keyFingerprint, TV_CODE_MS, TV_MOST_WAITING, TvService } from './tv.service';
import { TvController } from './tv.controller';

/*
 * 2026-12-24 — A TELEVISION CONNECTED FROM THE PHONE, and a business's board on it (tv.service.ts, business-screen.service.ts,
 * business-board.ts): the codes on waiting screens; what a board says of a load, and what it never says; and a business's screens,
 * connected, changed and taken off.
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
const KE: BoardClock = { now: NOW, zone: 'Africa/Nairobi' };

describe('the codes on screens waiting to be connected', () => {
  it('each screen has a code and a secret of its own; a restart, or ten minutes, and it is gone', () => {
    const tv = new TvService();
    const a = tv.ask(NOW);
    const b = tv.ask(NOW);
    expect(a.code).not.toBe(b.code);
    expect(a.secret).not.toBe(b.secret);
    expect(tv.showing(a.code, NOW).keyHash).toBe(keyFingerprint(a.secret));
    // Taken by one phone: the other screen still waits.
    tv.taken(tv.showing(a.code, NOW));
    expect([tv.waits(keyFingerprint(a.secret), NOW), tv.waits(keyFingerprint(b.secret), NOW)]).toEqual([false, true]);
    expect(codeOf(() => tv.showing(b.code, NOW + TV_CODE_MS))).toBe('NOT_FOUND');
    expect(tv.waits(keyFingerprint(b.secret), NOW + TV_CODE_MS)).toBe(false);
    expect(new TvService().waits(keyFingerprint(b.secret), NOW)).toBe(false);
  });

  it('holds only so many: past it the screen waiting longest is let go, never the newest', () => {
    const tv = new TvService();
    const first = tv.ask(NOW);
    const second = tv.ask(NOW);
    for (let i = 2; i < TV_MOST_WAITING; i++) tv.ask(NOW);
    expect(tv.waits(keyFingerprint(first.secret), NOW)).toBe(true);
    const last = tv.ask(NOW);
    expect([first, second, last].map((x) => tv.waits(keyFingerprint(x.secret), NOW))).toEqual([false, true, true]);
    // Run out, they are swept away: a flood does not stay in memory.
    tv.ask(NOW + TV_CODE_MS);
    expect((tv as unknown as { byCode: Map<string, unknown> }).byCode.size).toBe(1);
  });

  it('the door says waiting, connected or gone — the key only to the screen that holds the secret', () => {
    const tv = new TvService();
    const walls = { connectedAs: (h: string) => (h === keyFingerprint('hub-secret-hub-secret-1') ? { screenId: 'wsc_1', place: 'Juja Hub', screenName: 'Dock' } : undefined) };
    const businesses = { connectedAs: (h: string) => (h === keyFingerprint('biz-secret-biz-secret-1') ? { screenId: 'bsc_1', place: 'Jenga', screenName: 'Office' } : undefined) };
    const door = new TvController(tv, walls as never, businesses as never, { connectedAs: () => undefined } as never);
    const waiting = tv.ask();
    expect(door.collect({ secret: waiting.secret })).toEqual({ state: 'waiting' });
    expect(door.collect({ secret: 'hub-secret-hub-secret-1' })).toEqual({ state: 'connected', kind: 'hub', key: 'wsc_1.hub-secret-hub-secret-1', place: 'Juja Hub', screenName: 'Dock' });
    expect(door.collect({ secret: 'biz-secret-biz-secret-1' })).toEqual({ state: 'connected', kind: 'business', key: 'bsc_1.biz-secret-biz-secret-1', place: 'Jenga', screenName: 'Office' });
    expect(door.collect({ secret: 'never-given-never-given' })).toEqual({ state: 'gone' });
  });
});

const track = (over: Partial<FreightTrackView> = {}): FreightTrackView => ({ kind: 'freight', ref: 'FRT-018', status: 'in_transit', description: 'Cement', weightKg: 900, pickupLabel: 'Athi River works', destLabel: 'Kerkstraat 5, Anna de Vries', steps: [], ...over }) as FreightTrackView;
const inRow = (over: Partial<InboundRow> = {}): InboundRow =>
  ({ ...track(), freightId: 'frt_1', site: { siteId: 'site_yard', name: 'Mombasa Road yard' }, from: 'Mlima Cement', packages: 12, carrier: { name: 'Rift Haulage', driverName: 'Amos', plate: 'KDA 123X' }, due: { zone: 'Africa/Nairobi', zoneName: 'East Africa Time', day: '2026-12-24', about: '14:30', today: true }, ...over }) as InboundRow;
const load = (over: Partial<Freight> = {}): Freight =>
  ({ freightId: 'frt_9', code: 'FRT-020', status: 'available', createdAt: '2026-12-24T06:00:00.000Z', pickupLocation: { lat: -1.33, lng: 36.88 }, destLabel: 'Kerkstraat 5, Anna de Vries', destLocation: { lat: -0.3, lng: 36.07 }, destCountry: 'KE', packages: 6, lockedPrice: 41000, ...over }) as Freight;

describe('what a board says of a load', () => {
  it('how far it has got, in a wall’s few words; what is the matter is not said on a wall', () => {
    const of = (over: Partial<FreightTrackView>, held = false) => boardStateOf(track(over), held);
    expect(['scheduled', 'available', 'ordered', 'claimed', 'in_transit', 'delivered'].map((status) => of({ status: status as never }))).toEqual(['waiting', 'waiting', 'ordered', 'collecting', 'on_the_way', 'done']);
    expect(['cancelled', 'refused'].map((status) => of({ status: status as never }))).toEqual([undefined, undefined]);
    expect(of({ rejoined: true })).toBeUndefined();
    expect(of({ crossing: { state: 'at_post' } as never })).toBe('at_border');
    expect(of({ crossing: { state: 'ahead' } as never })).toBe('on_the_way');
    expect(of({ heldOnTheWay: { since: 'x' } as never })).toBe('see_app');
    expect(of({ refused: { at: 'x' } })).toBe('see_app');
    expect(of({ refused: { at: 'x', choice: 'return' as never } })).toBe('on_the_way');
    expect(of({ attempts: [{ outcome: 'absent', at: 'x' }] })).toBe('see_app');
    expect(of({}, true)).toBe('see_app');
    // Delivered is delivered, whatever happened on the way.
    expect(of({ status: 'delivered', attempts: [{ outcome: 'absent', at: 'x' }] })).toBe('done');
  });

  it('coming in: its own number, its place, the packages, about when, the plate — by the row’s own reading of late', () => {
    const at = Date.parse('2026-12-24T11:30:00.000Z');
    expect(inRowOf(inRow({ reference: 'PO-7781' }), at, KE)).toEqual({ ref: 'PO-7781', place: 'Mombasa Road yard', packages: 12, state: 'on_the_way', day: '2026-12-24', today: true, at: '2026-12-24T11:30:00.000Z', plate: 'KDA 123X' });
    // With no number of its own, the load's code; late as its "Coming in" says it.
    expect(inRowOf(inRow({ due: { zone: 'Africa/Nairobi', zoneName: 'x', day: '2026-12-23', today: false, late: 'day' } }), undefined, KE)).toMatchObject({ ref: 'FRT-018', day: '2026-12-23', today: false, late: true });
    // The carrier's reading where the place's clock is not known.
    expect(inRowOf(inRow({ due: undefined, expectedOn: '2026-12-24', late: 'hour' }), undefined, KE)).toMatchObject({ day: '2026-12-24', today: true, late: true });
    // Delivered: when, on the day it was, and never late. No plate: the vehicle is gone.
    const done = inRowOf(inRow({ status: 'delivered', steps: [{ status: 'delivered', at: '2026-12-24T07:15:00.000Z' }], due: undefined, late: 'day' }), undefined, KE);
    expect(done).toMatchObject({ state: 'done', at: '2026-12-24T07:15:00.000Z', day: '2026-12-24', today: true });
    expect(done).not.toHaveProperty('late');
    expect(done).not.toHaveProperty('plate');
  });

  it('going out: a town, never the address or a name; not left yet, the day is the day it leaves', () => {
    // On the market with no day: it waits for a driver now.
    expect(outRowOf(load(), track({ status: 'available' }), undefined, 'ent_me', KE)).toEqual({ ref: 'FRT-020', place: 'Nakuru', packages: 6, state: 'waiting', day: '2026-12-24', today: true });
    // Its day has gone and nobody collected it.
    expect(outRowOf(load({ status: 'claimed', scheduledPickupAt: '2026-12-23T05:00:00.000Z', orderRef: 'SO-4' }), track({ status: 'claimed', carrier: { name: 'Rift Haulage', driverName: 'Amos', plate: 'KDA 123X' } }), undefined, 'ent_me', KE)).toEqual({ ref: 'SO-4', place: 'Nakuru', packages: 6, state: 'collecting', day: '2026-12-23', today: false, late: true, plate: 'KDA 123X' });
    // Tomorrow's is not late.
    expect(outRowOf(load({ status: 'scheduled', scheduledPickupAt: '2026-12-25T05:00:00.000Z' }), track({ status: 'scheduled' }), undefined, 'ent_me', KE)).toMatchObject({ state: 'waiting', day: '2026-12-25', today: false });
    // On the road: about when it is there; half an hour past that is late, less is not.
    const at = NOW - 20 * 60_000;
    expect(outRowOf(load({ status: 'in_transit' }), track(), at, 'ent_me', KE)).not.toHaveProperty('late');
    expect(outRowOf(load({ status: 'in_transit' }), track(), NOW - 31 * 60_000, 'ent_me', KE)).toMatchObject({ state: 'on_the_way', late: true, today: true });
    // To another of its own places: that place's name. To somebody else's receiving point: the town.
    expect(outRowOf(load({ receiver: { entityId: 'ent_me', siteId: 's', siteName: 'Thika store' } as never }), track({ status: 'available' }), undefined, 'ent_me', KE)?.place).toBe('Thika store');
    expect(outRowOf(load({ receiver: { entityId: 'ent_other', siteId: 's', siteName: 'Customer’s store' } as never }), track({ status: 'available' }), undefined, 'ent_me', KE)?.place).toBe('Nakuru');
    // Far from every town we know: the country, never the label.
    const far = outRowOf(load({ destLocation: undefined, destCountry: 'SO' }), track({ status: 'available' }), undefined, 'ent_me', KE);
    expect([far?.place, far?.country]).toEqual([undefined, 'SO']);
    // Held apart: said in the app, not here.
    expect(outRowOf(load({ status: 'in_transit', held: {} as never }), track(), undefined, 'ent_me', KE)?.state).toBe('see_app');
  });

  it('the day is the board’s clock’s: past midnight in Nairobi is tomorrow there, not in UTC', () => {
    const late: BoardClock = { now: Date.parse('2026-12-24T21:30:00.000Z'), zone: 'Africa/Nairobi' };
    expect(outRowOf(load(), track({ status: 'available' }), undefined, 'ent_me', late)).toMatchObject({ day: '2026-12-25', today: true });
    expect(outRowOf(load(), track({ status: 'available' }), undefined, 'ent_me', { now: late.now })).toMatchObject({ day: '2026-12-24', today: true });
  });

  it('is collected at a place within a quarter of a kilometre of it', () => {
    expect(leavesFrom({ pickupLocation: { lat: -1.33, lng: 36.88 } }, { lat: -1.3305, lng: 36.8805 })).toBe(true);
    expect(leavesFrom({ pickupLocation: { lat: -1.33, lng: 36.88 } }, { lat: -1.34, lng: 36.88 })).toBe(false);
  });
});

describe('one side of the board', () => {
  const row = (ref: string, over: Partial<BusinessBoardRow> = {}): BusinessBoardRow => ({ ref, state: 'on_the_way', today: true, day: '2026-12-24', ...over });

  it('late first, then by day and hour, what arrived today last with the latest first; another day’s arrival is off the wall', () => {
    const side = boardSideOf([
      row('done-early', { state: 'done', at: '2026-12-24T05:00:00.000Z' }),
      row('no-hour'),
      row('done-late', { state: 'done', at: '2026-12-24T08:00:00.000Z' }),
      row('at-two', { at: '2026-12-24T11:00:00.000Z' }),
      row('tomorrow', { day: '2026-12-25', today: false, state: 'waiting' }),
      row('late', { day: '2026-12-23', today: false, late: true }),
      row('at-one', { at: '2026-12-24T10:00:00.000Z' }),
      row('no-day', { day: undefined, today: false }),
      row('done-yesterday', { state: 'done', today: false, day: '2026-12-23', at: '2026-12-23T08:00:00.000Z' }),
    ]);
    expect(side.rows.map((r) => r.ref)).toEqual(['late', 'at-one', 'at-two', 'no-hour', 'tomorrow', 'no-day', 'done-late', 'done-early']);
    // Today: what is still to come today, and what is late from before; tomorrow's is not today's.
    expect(side).toMatchObject({ today: 4, late: 1, onTheWay: 5, done: 2, more: 0 });
  });

  it('lists only so many, and says how many more; its numbers count them all', () => {
    const side = boardSideOf(Array.from({ length: BOARD_MOST_ROWS + 3 }, (_, i) => row(`L${String(i).padStart(3, '0')}`)));
    expect([side.rows.length, side.more, side.today]).toEqual([BOARD_MOST_ROWS, 3, BOARD_MOST_ROWS + 3]);
  });
});

describe('a business’s screens', () => {
  const YARD = { siteId: 'site_yard', entityId: 'ent_me', name: 'Mombasa Road yard', kind: 'delivery', location: { lat: -1.33, lng: 36.88 } };
  const STORE = { siteId: 'site_store', entityId: 'ent_me', name: 'Thika store', kind: 'delivery', location: { lat: -1.03, lng: 37.07 } };
  const loads: Freight[] = [
    load({ freightId: 'a', code: 'FRT-A', postedByDid: 'did:me' } as never),
    load({ freightId: 'b', code: 'FRT-B', shipperDid: 'did:me', pickupLocation: STORE.location } as never),
    load({ freightId: 'c', code: 'FRT-C', postedByDid: 'did:other' } as never),
    load({ freightId: 'd', code: 'FRT-D', postedByDid: 'did:me', status: 'cancelled' } as never),
    load({ freightId: 'e', code: 'FRT-E', postedByDid: 'did:me', rejoinedInto: 'a' } as never),
  ];
  const incoming = [inRow({ freightId: 'i1', ref: 'FRT-I1', reference: 'PO-1' }), inRow({ freightId: 'i2', ref: 'FRT-I2', site: { siteId: 'site_store', name: 'Thika store' } })];

  function setUp() {
    const entities: Record<string, { entityId: string; did: string; name: string; jurisdiction: string }> = {
      ent_me: { entityId: 'ent_me', did: 'did:me', name: 'Jenga Builders', jurisdiction: 'KE' },
      ent_other: { entityId: 'ent_other', did: 'did:other', name: 'Somebody Else', jurisdiction: 'KE' },
    };
    const tv = new TvService();
    const sites = {
      list: (e: string) => (e === 'ent_me' ? [YARD, STORE] : []),
      require: (e: string, id: string) => {
        const s = e === 'ent_me' ? [YARD, STORE].find((x) => x.siteId === id) : undefined;
        if (!s) throw new Error('no such place');
        return s;
      },
    };
    const service = new BusinessScreenService(
      { find: (id: string) => entities[id] } as never,
      { comingTo: (e: string) => ({ points: [], items: e === 'ent_me' ? incoming : [] }) } as never,
      { listFreight: () => loads, findFreight: () => undefined, expectedAtOf: () => undefined } as never,
      { trackView: (f: Freight) => track({ ref: f.code, status: f.status }) } as never,
      sites as never,
      tv,
    );
    const connect = (input: { name?: string; shows?: 'both' | 'in' | 'out'; siteId?: string } = {}, entityId = 'ent_me', now = NOW) => {
      const asked = tv.ask(now);
      const screen = service.connect(entityId, { code: asked.code, name: input.name ?? 'Loading dock', ...input }, 'Wanjiru', now);
      return { ...screen, key: `${screen.screenId}.${asked.secret}`, secret: asked.secret };
    };
    return { service, tv, connect, entities };
  }

  it('is connected by the code on it, shows both sides, and is named with who connected it — never its key', () => {
    const { service, connect } = setUp();
    const screen = connect({ name: '  Loading   dock ' });
    expect(service.connectedAs(keyFingerprint(screen.secret))).toEqual({ screenId: screen.screenId, place: 'Jenga Builders', screenName: 'Loading dock' });
    const list = service.list('ent_me', NOW);
    expect(list).toMatchObject({ connected: 1, most: BUSINESS_MOST_SCREENS, places: [{ siteId: 'site_yard', name: 'Mombasa Road yard' }, { siteId: 'site_store', name: 'Thika store' }], items: [{ name: 'Loading dock', shows: 'both', connectedBy: 'Wanjiru', on: false }] });
    expect(JSON.stringify(list)).not.toContain(screen.secret);
    expect(JSON.stringify(list)).not.toContain(keyFingerprint(screen.secret));
    const board = service.board(screen.key, NOW);
    expect(board).toMatchObject({ businessName: 'Jenga Builders', screenName: 'Loading dock', clock: 'Africa/Nairobi', now: new Date(NOW).toISOString() });
    expect(board.in?.rows.map((r) => r.ref)).toEqual(['FRT-I2', 'PO-1']);
    // What it posted or is the sender of: not another's, not a withdrawn one, not one put back with its order.
    expect(board.out?.rows.map((r) => r.ref)).toEqual(['FRT-A', 'FRT-B']);
  });

  it('its code is spent: the same code connects nothing more, for this business or another', () => {
    const { service, tv } = setUp();
    const asked = tv.ask(NOW);
    service.connect('ent_me', { code: asked.code, name: 'Dock' }, 'Wanjiru', NOW);
    for (const who of ['ent_me', 'ent_other']) expect(codeOf(() => service.connect(who, { code: asked.code, name: 'Again' }, 'Somebody', NOW))).toBe('NOT_FOUND');
    expect(service.list('ent_me', NOW).connected).toBe(1);
  });

  it('says no price, no person, no supplier, no customer, no carrier and no address', () => {
    const { service, connect } = setUp();
    const said = JSON.stringify(service.board(connect().key, NOW));
    expect(said).not.toMatch(/41000|Amos|Mlima|Rift Haulage|Kerkstraat|Anna|Athi River|Cement|Wanjiru/);
  });

  it('one side, or one place, as its phone says — and taken over at its next reading', () => {
    const { service, connect } = setUp();
    const screen = connect({ shows: 'in', siteId: 'site_store' });
    const first = service.board(screen.key, NOW);
    expect([first.placeName, first.in?.rows.map((r) => r.ref), first.out]).toEqual(['Thika store', ['FRT-I2'], undefined]);
    service.change('ent_me', screen.screenId, { shows: 'out' });
    const second = service.board(screen.key, NOW);
    expect([second.in, second.out?.rows.map((r) => r.ref)]).toEqual([undefined, ['FRT-B']]);
    // An empty place is every place; what is left out stays.
    expect(service.change('ent_me', screen.screenId, { siteId: '' })).toMatchObject({ shows: 'out', name: 'Loading dock' });
    expect(service.board(screen.key, NOW).placeName).toBeUndefined();
    expect(service.change('ent_me', screen.screenId, { name: 'Gate' }).name).toBe('Gate');
    expect(codeOf(() => service.change('ent_me', screen.screenId, { name: ' x ' }))).toBe('FIELD_REQUIRED');
    expect(codeOf(() => service.change('ent_other', screen.screenId, { name: 'Mine' }))).toBe('NOT_FOUND');
  });

  it('taken off, its key opens nothing and it waits for nothing; kept in the list with who did it', () => {
    const { service, connect } = setUp();
    const screen = connect();
    expect(codeOf(() => service.remove('ent_other', screen.screenId, 'Somebody'))).toBe('NOT_FOUND');
    service.remove('ent_me', screen.screenId, 'Otieno', NOW + 1000);
    service.remove('ent_me', screen.screenId, 'Later', NOW + 9000);
    expect(codeOf(() => service.board(screen.key, NOW + 2000))).toBe('UNAUTHORIZED');
    expect(service.connectedAs(keyFingerprint(screen.secret))).toBeUndefined();
    expect(service.list('ent_me')).toMatchObject({ connected: 0, items: [{ removedBy: 'Otieno', removedAt: new Date(NOW + 1000).toISOString(), on: false }] });
    expect(codeOf(() => service.change('ent_me', screen.screenId, { shows: 'in' }))).toBe('INVALID_STATE');
  });

  it('a wrong key, another screen’s secret, or a business that is gone: nothing', () => {
    const { service, connect, entities } = setUp();
    const a = connect({ name: 'Dock' });
    const b = connect({ name: 'Gate' });
    expect(codeOf(() => service.board(`${a.screenId}.${b.secret}`, NOW))).toBe('UNAUTHORIZED');
    expect(codeOf(() => service.board(a.screenId, NOW))).toBe('UNAUTHORIZED');
    expect(codeOf(() => service.board('', NOW))).toBe('UNAUTHORIZED');
    delete entities.ent_me;
    expect(codeOf(() => service.board(a.key, NOW))).toBe('UNAUTHORIZED');
    expect(service.connectedAs(keyFingerprint(a.secret))).toBeUndefined();
  });

  it('at most ten; refused, the code is not spent; a place that is not its own is refused first', () => {
    const { service, tv, connect } = setUp();
    const spare = tv.ask(NOW);
    expect(() => service.connect('ent_me', { code: spare.code, name: 'Dock', siteId: 'site_else' }, 'Wanjiru', NOW)).toThrow('no such place');
    const all = Array.from({ length: BUSINESS_MOST_SCREENS }, (_, i) => connect({ name: `Screen ${i}` }));
    expect(codeOf(() => service.connect('ent_me', { code: spare.code, name: 'Eleventh' }, 'Wanjiru', NOW))).toBe('INVALID_STATE');
    connect({ name: 'Theirs' }, 'ent_other');
    service.remove('ent_me', all[0].screenId, 'Wanjiru', NOW);
    expect(service.connect('ent_me', { code: spare.code, name: 'Eleventh' }, 'Wanjiru', NOW).name).toBe('Eleventh');
    expect(codeOf(() => service.connect('ent_me', { code: spare.code, name: 'Again' }, 'Wanjiru', NOW))).toBe('INVALID_STATE');
  });

  it('says whether it is on: it read its board in the last three minutes', () => {
    const { service, connect } = setUp();
    const screen = connect();
    service.board(screen.key, NOW);
    service.board(screen.key, NOW + 60_000);
    expect(service.list('ent_me', NOW + 60_000 + SCREEN_ON_MS - 1).items[0]).toMatchObject({ on: true, lastSeenAt: new Date(NOW + 60_000).toISOString() });
    expect(service.list('ent_me', NOW + 60_000 + SCREEN_ON_MS).items[0].on).toBe(false);
  });
});
