import 'reflect-metadata';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { WALL_SCREEN_KEY_PREFIX } from '../../foundation/auth/for-the-wall';
import { GlosError } from '../../foundation/http/glos-error';
import { BusinessScreenService } from './business-screen.service';
import { NotificationService } from './notification.service';
import { NOTIFICATION_KINDS, type NotificationKind } from './notification.types';
import { NotificationsController } from './notifications.controller';
import { PartyScreensService } from './party-screens.service';
import { OutboxPushSender } from './push-sender';
import { ScreenNoticeService } from './screen-notice.service';
import {
  SCREEN_NOTICE_KEPT_MS,
  SCREEN_NOTICES_MOST,
  SCREEN_PARTIES,
  SCREEN_TOPIC_IDS,
  SCREEN_TOPICS,
  SHOWN_BY_HAND_MOST,
  SHOWN_BY_HAND_MS,
  screenNoticesOf,
  topicsFirst,
  topicsGiven,
  topicsOffered,
  topicsOn,
} from './screen-notices';
import { ShopScreenService } from './shop-screen.service';
import { TvService } from './tv.service';
import { WallScreenService } from './wall-screen.service';

/*
 * 2026-12-25 — WHAT COMES THROUGH ON A SCREEN (screen-notices.ts): which topics a screen says, that it says the topic and never the
 * notice, when a line leaves it, the one notice somebody chose to show — and the three kinds of screen that carry it.
 */

const codeOf = (fn: () => unknown): string | undefined => {
  try {
    fn();
  } catch (e) {
    return (e as GlosError).code ?? (e as Error).message;
  }
  return undefined;
};

const NOW = Date.parse('2026-12-25T10:00:00.000Z');
const ago = (minutes: number): string => new Date(NOW - minutes * 60_000).toISOString();
const MIN = 60_000;

let n = 0;
/** A notice as a bell keeps it, with words a wall must never say. */
const notice = (kind: NotificationKind, minutesAgo: number, id = `n${++n}`) => ({ id, kind, createdAt: ago(minutesAgo), title: 'Wanjiru Kamau owes KES 4,999', body: 'Call +254700111222 about FRT-SECRET' });

describe('the tick list of each party', () => {
  it('every topic is offered to somebody, names real notices, and within a party neither a topic nor a notice kind stands twice', () => {
    for (const id of SCREEN_TOPIC_IDS) expect(SCREEN_PARTIES.some((p) => topicsOffered(p).includes(id))).toBe(true);
    for (const party of SCREEN_PARTIES) {
      const topics = SCREEN_TOPICS[party];
      expect(topics.length).toBeGreaterThan(3);
      expect(new Set(topics.map((t) => t.id)).size).toBe(topics.length);
      const kinds = topics.flatMap((t) => [...t.kinds]);
      expect(new Set(kinds).size).toBe(kinds.length);
      for (const k of kinds) expect(NOTIFICATION_KINDS).toContain(k);
      for (const t of topics) expect(t.kinds.length).toBeGreaterThan(0);
    }
  });

  it('a screen nobody chose for says the everyday ones; trouble, plans and messages are ticked by hand', () => {
    expect(topicsFirst('hub')).toEqual(['cut_off', 'sort_first', 'box_coming', 'arrivals']);
    expect(topicsFirst('shop')).toEqual(['parcel_coming', 'bus', 'bag_close', 'bag_left']);
    expect(topicsFirst('business')).toEqual(['goods', 'delivered', 'late']);
    for (const party of SCREEN_PARTIES) {
      expect(topicsOn(party, undefined)).toEqual(topicsFirst(party));
      expect(topicsFirst(party)).not.toContain('message');
      expect(topicsOffered(party)).toContain('message');
    }
    expect(topicsFirst('business')).not.toContain('problem');
  });

  it('what was kept for a screen is what it says, in the list’s order — none kept is none, and a topic no longer its party’s is left out', () => {
    expect(topicsOn('shop', [])).toEqual([]);
    expect(topicsOn('shop', ['message', 'bus'])).toEqual(['bus', 'message']);
    expect(topicsOn('shop', ['bus', 'cut_off', 'made_up'])).toEqual(['bus']);
  });

  it('the ticks as given: another party’s topic or a made-up one is refused, twice is once, none is none', () => {
    expect(topicsGiven('hub', ['message', 'cut_off', 'cut_off'])).toEqual(['cut_off', 'message']);
    expect(topicsGiven('hub', [])).toEqual([]);
    expect(codeOf(() => topicsGiven('hub', ['bus']))).toBe('INVALID_INPUT');
    expect(codeOf(() => topicsGiven('shop', ['bus', 'made_up']))).toBe('INVALID_INPUT');
    expect(codeOf(() => topicsGiven('business', 'goods' as never))).toBe('INVALID_INPUT');
  });
});

describe('what a screen says now', () => {
  it('a ticked topic once, with how many notices of it stand and when the newest came', () => {
    const lines = screenNoticesOf('shop', ['parcel_coming', 'bus'], [notice('intake_expected', 20, 'a'), notice('intake_expected', 3, 'b'), notice('intake_expected', 9, 'c'), notice('bus_inbound', 5, 'd')], [], NOW);
    expect(lines).toEqual([
      { id: 'b', topic: 'parcel_coming', at: ago(3), count: 3 },
      { id: 'd', topic: 'bus', at: ago(5), count: 1 },
    ]);
  });

  it('nothing of a topic that is not ticked, of a notice of no topic, or of a topic another party has', () => {
    const unread = [notice('shelf_full', 2), notice('money_in', 2), notice('hub_cut_off', 2), notice('bus_inbound', 4, 'bus')];
    expect(screenNoticesOf('shop', ['bus'], unread, [], NOW)).toEqual([{ id: 'bus', topic: 'bus', at: ago(4), count: 1 }]);
    expect(screenNoticesOf('shop', [], unread, [], NOW)).toEqual([]);
    // A hub's own tick on a shop's screen says nothing: the list is the party's.
    expect(screenNoticesOf('shop', ['cut_off'], unread, [], NOW)).toEqual([]);
  });

  it('never the notice’s own words: the screen is given a topic, a time and a count', () => {
    const said = JSON.stringify(screenNoticesOf('business', topicsOffered('business'), [notice('freight_problem', 1), notice('inbound', 2), notice('message', 3)], [], NOW));
    for (const secret of ['Wanjiru', 'Kamau', '4,999', 'KES', '+254', 'FRT-SECRET']) expect(said).not.toContain(secret);
    expect(JSON.parse(said)).toHaveLength(3);
  });

  it('a notice half an hour old has left the screen, and one a wrong clock dated ahead is not said', () => {
    const old = notice('bus_inbound', SCREEN_NOTICE_KEPT_MS / MIN, 'old');
    const justIn = notice('bus_inbound', SCREEN_NOTICE_KEPT_MS / MIN - 1, 'in');
    expect(screenNoticesOf('shop', ['bus'], [old], [], NOW)).toEqual([]);
    expect(screenNoticesOf('shop', ['bus'], [old, justIn], [], NOW)).toEqual([{ id: 'in', topic: 'bus', at: justIn.createdAt, count: 1 }]);
    expect(screenNoticesOf('shop', ['bus'], [notice('bus_inbound', -5)], [], NOW)).toEqual([]);
    expect(screenNoticesOf('shop', ['bus'], [{ id: 'x', kind: 'bus_inbound', createdAt: 'not a date' }], [], NOW)).toEqual([]);
  });

  it('what somebody chose to show: its words for ten minutes, new each time it is shown, and not counted under its topic as well', () => {
    const unread = [notice('bus_inbound', 4, 'bus-1'), notice('bus_inbound', 6, 'bus-2')];
    const shown = { notificationId: 'bus-1', words: 'A bus is inbound', at: NOW - 2 * MIN };
    expect(screenNoticesOf('shop', ['bus'], unread, [shown], NOW)).toEqual([
      { id: `hand:bus-1:${shown.at}`, words: 'A bus is inbound', at: ago(2), count: 1 },
      { id: 'bus-2', topic: 'bus', at: ago(6), count: 1 },
    ]);
    // Shown with nothing ticked, it is still said; after its ten minutes it is not, and its notice is its topic's again.
    expect(screenNoticesOf('shop', [], unread, [shown], NOW)).toHaveLength(1);
    const later = NOW + SHOWN_BY_HAND_MS - 2 * MIN;
    expect(screenNoticesOf('shop', ['bus'], unread, [shown], later - 1).map((l) => l.id)).toContain(`hand:bus-1:${shown.at}`);
    expect(screenNoticesOf('shop', ['bus'], unread, [shown], later)).toEqual([{ id: 'bus-1', topic: 'bus', at: ago(4), count: 2 }]);
  });

  it('newest first, and no more than a wall holds', () => {
    const unread = [notice('message', 1, 'm'), notice('shelf_uncollected', 2, 'u'), notice('shelf_full', 3, 's'), notice('bag_left', 4, 'l'), notice('bag_ready_to_close', 5, 'c'), notice('bus_inbound', 6, 'b')];
    const lines = screenNoticesOf('shop', topicsOffered('shop'), unread, [], NOW);
    expect(lines.map((l) => l.topic)).toEqual(['message', 'not_collected', 'shelf', 'bag_left']);
    expect(lines).toHaveLength(SCREEN_NOTICES_MOST);
  });
});

describe('a party’s screens and its bell', () => {
  const HUB = 'did:glos:juja';
  const SHOP = 'did:shop:mama';
  const BIZ = 'did:biz:jenga';

  function setUp() {
    const notifications = new NotificationService(new OutboxPushSender());
    const through = new ScreenNoticeService(notifications);
    const told: Array<[string, string[]]> = [];
    const tv = new TvService();
    const hub = { mdpId: 'mdp_juja', did: HUB, name: 'Juja Hub' };
    const mdps = {
      list: () => [hub],
      levelOf: (mdpId: string) => ({ mdpId, level: 'thin' }),
      isApproved: () => !closed.hub,
      notOpenYet: () => false,
      isDown: () => false,
      bayOf: () => undefined,
      cutOffsOf: (mdpId: string) => ({ mdpId, required: false, missing: false, stops: [] }),
      comingTo: () => ({ items: [] }),
      clockOfHub: () => 'Africa/Nairobi',
    };
    const closed = { hub: false };
    const walls = new WallScreenService(mdps as never, { mintActorToken: () => ({}), revokeAll: () => undefined } as never, { atLocation: () => [] } as never, { atHub: () => [] } as never, tv, { of: () => ({ items: [] }) } as never, { toHub: (did: string, kinds: string[]) => told.push([did, [...kinds]]), dropWall: () => 0 } as never, through);
    const shops = new ShopScreenService({ find: (did: string) => (did === SHOP ? { did: SHOP, shopName: 'Mama Njeri Shop', country: 'KE', shelf: { rows: 2, cols: 2 } } : undefined) } as never, { list: () => [], get: () => undefined } as never, { capacity: () => 4, available: () => 4 } as never, tv, undefined, through);
    const entity = { entityId: 'ent_jenga', did: BIZ, name: 'Jenga Builders', jurisdiction: 'KE' };
    const businesses = new BusinessScreenService(
      { find: (id: string) => (id === entity.entityId ? entity : undefined), byDid: (did: string) => (did === BIZ ? entity : undefined) } as never,
      { comingTo: () => ({ points: [], items: [] }) } as never,
      { listFreight: () => [], findFreight: () => undefined, expectedAtOf: () => undefined } as never,
      { trackView: () => undefined } as never,
      { list: () => [], require: () => undefined } as never,
      tv,
      through,
    );
    const party = new PartyScreensService(walls, businesses, shops, through);
    const bell = new NotificationsController(notifications, undefined, party);
    const now = Date.now();
    const wall = () => {
      const asked = tv.ask(now);
      const screen = walls.connect(HUB, asked.code, 'Dock wall', 'the owner', now);
      return { ...screen, actor: { active: true, role: 'mdp', did: HUB, revocationKey: `${WALL_SCREEN_KEY_PREFIX}${screen.screenId}` } as IntrospectionResult };
    };
    const counter = () => {
      const asked = tv.ask(now);
      const screen = shops.connect(SHOP, { code: asked.code, name: 'Counter' }, now);
      return { ...screen, key: `${screen.screenId}.${asked.secret}` };
    };
    const dock = () => {
      const asked = tv.ask(now);
      const screen = businesses.connect(entity.entityId, { code: asked.code, name: 'Loading dock' }, 'Wanjiru', now);
      return { ...screen, key: `${screen.screenId}.${asked.secret}` };
    };
    const tell = (did: string, kind: NotificationKind, title = 'Wanjiru Kamau owes KES 4,999') => notifications.notify(did, { kind, title, body: 'Call +254700111222', link: '/' } as never, { push: false });
    return { notifications, through, walls, shops, businesses, party, bell, told, closed, entity, now, wall, counter, dock, tell };
  }

  const as = (role: string, did: string): IntrospectionResult => ({ active: true, role, did }) as IntrospectionResult;

  it('each kind of screen offers its own tick list and starts on the everyday ones, with its sound on', () => {
    const s = setUp();
    const wall = s.wall();
    const counter = s.counter();
    const dock = s.dock();
    expect(wall).toMatchObject({ topics: topicsFirst('hub'), sound: true });
    expect(counter).toMatchObject({ topics: topicsFirst('shop'), sound: true });
    expect(dock).toMatchObject({ topics: topicsFirst('business'), sound: true });
    expect(s.walls.list(HUB).offered).toEqual(topicsOffered('hub'));
    expect(s.shops.list(SHOP).offered).toEqual(topicsOffered('shop'));
    expect(s.businesses.list(s.entity.entityId).offered).toEqual(topicsOffered('business'));
  });

  it('a shop’s screen says what its bell got, by topic — and lets it go once somebody has read it in the app', async () => {
    const s = setUp();
    const counter = s.counter();
    const bus = await s.tell(SHOP, 'bus_inbound');
    await s.tell(SHOP, 'shelf_full'); // not ticked on a screen nobody chose for
    await s.tell('did:shop:other', 'bus_inbound'); // another shop's
    const board = s.shops.board(counter.key, s.now + 1000);
    expect(board.notices).toEqual([{ id: bus.id, topic: 'bus', at: bus.createdAt, count: 1 }]);
    expect(board.sound).toBe(true);
    expect(JSON.stringify(board.notices)).not.toContain('Wanjiru');
    s.notifications.markRead(SHOP, bus.id);
    expect(s.shops.board(counter.key, s.now + 2000).notices).toEqual([]);
  });

  it('the ticks and the sound are kept per screen, each left as it was where not given; a wrong topic is refused and nothing kept', async () => {
    const s = setUp();
    const counter = s.counter();
    expect(s.shops.setThrough(SHOP, counter.screenId, { topics: ['shelf', 'bus'], sound: false })).toMatchObject({ topics: ['bus', 'shelf'], sound: false });
    expect(s.shops.setThrough(SHOP, counter.screenId, { sound: true })).toMatchObject({ topics: ['bus', 'shelf'], sound: true });
    expect(s.shops.setThrough(SHOP, counter.screenId, { topics: [] })).toMatchObject({ topics: [], sound: true });
    expect(codeOf(() => s.shops.setThrough(SHOP, counter.screenId, { topics: ['bus', 'cut_off'], sound: false }))).toBe('INVALID_INPUT');
    expect(s.shops.list(SHOP).items[0]).toMatchObject({ topics: [], sound: true });
    // Nothing ticked: its board and nothing else, whatever the bell got.
    await s.tell(SHOP, 'bus_inbound');
    expect(s.shops.board(counter.key, s.now + 1000).notices).toEqual([]);
    // Never another shop's screen, and not one taken off.
    expect(codeOf(() => s.shops.setThrough('did:shop:other', counter.screenId, { topics: [] }))).toBe('NOT_FOUND');
    s.shops.remove(SHOP, counter.screenId);
    expect(codeOf(() => s.shops.setThrough(SHOP, counter.screenId, { topics: ['bus'] }))).toBe('INVALID_STATE');
  });

  it('a business’s screen: ticked with what else is changed on it, said on its board, its own bell only', async () => {
    const s = setUp();
    const dock = s.dock();
    const problem = await s.tell(BIZ, 'freight_problem');
    expect(s.businesses.board(dock.key, s.now + 1000).notices).toEqual([]);
    expect(s.businesses.change(s.entity.entityId, dock.screenId, { topics: ['problem'], sound: false })).toMatchObject({ topics: ['problem'], sound: false, name: 'Loading dock', shows: 'both' });
    const board = s.businesses.board(dock.key, s.now + 2000);
    expect(board.notices).toEqual([{ id: problem.id, topic: 'problem', at: problem.createdAt, count: 1 }]);
    expect(board.sound).toBe(false);
    // A change of its name leaves its ticks; a shop's topic is refused and the name with it is not kept.
    expect(s.businesses.change(s.entity.entityId, dock.screenId, { name: 'Gate' })).toMatchObject({ name: 'Gate', topics: ['problem'], sound: false });
    expect(codeOf(() => s.businesses.change(s.entity.entityId, dock.screenId, { name: 'Other', topics: ['bus'] }))).toBe('INVALID_INPUT');
    expect(s.businesses.list(s.entity.entityId).items[0]).toMatchObject({ name: 'Gate', topics: ['problem'] });
  });

  it('a hub’s wall screen: ticked by the hub, said on the wall board, the hub’s screens told to read — and nothing while the hub is closed', async () => {
    const s = setUp();
    const wall = s.wall();
    const cut = await s.tell(HUB, 'hub_cut_off');
    await s.tell(HUB, 'message');
    expect(s.walls.board(wall.actor, s.now + 1000)).toMatchObject({ closed: false, sound: true, notices: [{ id: cut.id, topic: 'cut_off', count: 1 }] });
    s.told.length = 0;
    expect(s.walls.setThrough(HUB, wall.screenId, { topics: ['message'], sound: false })).toMatchObject({ topics: ['message'], sound: false });
    expect(s.told).toEqual([[HUB, ['people', 'attention']]]);
    expect(s.walls.board(wall.actor, s.now + 2000).notices?.map((l) => l.topic)).toEqual(['message']);
    // The sound turned off for this wall is what its board says: a quiet hall stays quiet.
    expect(s.walls.board(wall.actor, s.now + 2000).sound).toBe(false);
    expect(codeOf(() => s.walls.setThrough('did:glos:thika', wall.screenId, { topics: [] }))).toBe('NOT_FOUND');
    expect(codeOf(() => s.walls.setThrough(HUB, wall.screenId, { topics: ['bus'] }))).toBe('INVALID_INPUT');
    s.closed.hub = true;
    const shut = s.walls.board(wall.actor, s.now + 3000);
    expect(shut).toMatchObject({ closed: true });
    expect(shut.notices).toBeUndefined();
    s.closed.hub = false;
    s.walls.remove(HUB, wall.screenId, 'the owner');
    expect(codeOf(() => s.walls.setThrough(HUB, wall.screenId, { topics: [] }))).toBe('INVALID_STATE');
  });

  it('the bell says how many screens its party has connected — none for anybody who has no screens', () => {
    const s = setUp();
    expect(s.bell.inbox(as('agent', SHOP)).screens).toBe(0);
    s.counter();
    s.wall();
    s.wall();
    s.dock();
    expect(s.bell.inbox(as('agent', SHOP)).screens).toBe(1);
    expect(s.bell.inbox(as('mdp', HUB)).screens).toBe(2);
    expect(s.bell.inbox(as('business', BIZ)).screens).toBe(1);
    expect(s.bell.inbox(as('driver', 'did:drv:amos')).screens).toBe(0);
    expect(s.bell.inbox(as('agent', 'did:shop:other')).screens).toBe(0);
    // A bell built without the screens (a test's own) says none, and shows nothing.
    const bare = new NotificationsController(s.notifications);
    expect(bare.inbox(as('agent', SHOP)).screens).toBe(0);
    expect(codeOf(() => bare.show('x', as('agent', SHOP)))).toBe('FORBIDDEN');
  });

  it('one notice shown on the party’s screens: its title for ten minutes, on its own screens only, though its topic is not ticked', async () => {
    const s = setUp();
    const counter = s.counter();
    const dock = s.dock();
    const full = await s.tell(SHOP, 'shelf_full', 'Bookings are going to other shops: your shelf is full');
    expect(s.shops.board(counter.key, s.now + 1000).notices).toEqual([]);
    const at = s.now + 2000;
    expect(s.party.show(as('agent', SHOP), full.id, {}, at)).toEqual({ minutes: SHOWN_BY_HAND_MS / MIN, screens: 1 });
    expect(s.shops.board(counter.key, at + 1000).notices).toEqual([{ id: `hand:${full.id}:${at}`, words: 'Bookings are going to other shops: your shelf is full', at: new Date(at).toISOString(), count: 1 }]);
    expect(s.businesses.board(dock.key, at + 1000).notices).toEqual([]);
    // Read in the app, it stays up: somebody chose to show it. After ten minutes it is gone.
    s.notifications.markRead(SHOP, full.id);
    expect(s.shops.board(counter.key, at + 2000).notices).toHaveLength(1);
    expect(s.shops.board(counter.key, at + SHOWN_BY_HAND_MS).notices).toEqual([]);
  });

  it('shown again it is new again, and a fourth takes the oldest one’s place', async () => {
    const s = setUp();
    const counter = s.counter();
    const ids: string[] = [];
    for (const title of ['one', 'two', 'three', 'four']) ids.push((await s.tell(SHOP, 'shelf_full', title)).id);
    const at = s.now + 5000;
    ids.forEach((id, i) => s.party.show(as('agent', SHOP), id, {}, at + i));
    expect(s.shops.board(counter.key, at + 100).notices.map((l) => l.words)).toEqual(['four', 'three', 'two']);
    expect(s.shops.board(counter.key, at + 100).notices).toHaveLength(SHOWN_BY_HAND_MOST);
    s.party.show(as('agent', SHOP), ids[1], {}, at + 50);
    const again = s.shops.board(counter.key, at + 100).notices;
    expect(again.map((l) => l.words)).toEqual(['two', 'four', 'three']);
    expect(again[0].id).toBe(`hand:${ids[1]}:${at + 50}`);
    // Shown twice with room to spare, it still stands once: the newer showing takes the older one's place.
    const dock = s.dock();
    const late = await s.tell(BIZ, 'order_late', 'An order is late');
    s.party.show(as('business', BIZ), late.id, {}, at);
    s.party.show(as('business', BIZ), late.id, {}, at + 70);
    expect(s.businesses.board(dock.key, at + 100).notices.map((l) => l.id)).toEqual([`hand:${late.id}:${at + 70}`]);
  });

  it('refused: somebody else’s notice, no screen connected, a sign-in with no screens, staff standing in, and the wall screen’s own sign-in', async () => {
    const s = setUp();
    const mine = await s.tell(SHOP, 'bus_inbound');
    const theirs = await s.tell('did:shop:other', 'bus_inbound');
    expect(codeOf(() => s.party.show(as('agent', SHOP), mine.id))).toBe('INVALID_STATE');
    const counter = s.counter();
    expect(codeOf(() => s.party.show(as('agent', SHOP), theirs.id))).toBe('NOT_FOUND');
    expect(codeOf(() => s.party.show(as('agent', SHOP), 'no-such-notice'))).toBe('NOT_FOUND');
    expect(codeOf(() => s.party.show(as('driver', SHOP), mine.id))).toBe('FORBIDDEN');
    expect(codeOf(() => s.party.show(as('operator', SHOP), mine.id))).toBe('FORBIDDEN');
    expect(codeOf(() => s.party.show(undefined, mine.id))).toBe('FORBIDDEN');
    const wall = s.wall();
    expect(codeOf(() => s.party.show(wall.actor, mine.id))).toBe('FORBIDDEN');
    expect(s.party.connectedOf(wall.actor)).toBe(0);
    // None of the refusals put anything up.
    s.shops.setThrough(SHOP, counter.screenId, { topics: [] });
    expect(s.shops.board(counter.key, s.now + 1000).notices).toEqual([]);
  });

  it('through the bell’s own door: a hub shows one of its notices, and its wall screens are told to read', async () => {
    const s = setUp();
    const wall = s.wall();
    s.walls.setThrough(HUB, wall.screenId, { topics: [] });
    const note = await s.tell(HUB, 'hub_space', 'Today’s sorting is full');
    s.told.length = 0;
    expect(s.bell.show(note.id, as('mdp', HUB))).toEqual({ minutes: 10, screens: 1 });
    expect(s.told).toEqual([[HUB, ['attention']]]);
    expect(s.walls.board(wall.actor).notices?.map((l) => l.words)).toEqual(['Today’s sorting is full']);
    // A business's notice on a business's screens, by the same door.
    const dock = s.dock();
    const late = await s.tell(BIZ, 'order_late', 'Load FRT-7 is late');
    expect(s.bell.show(late.id, as('business', BIZ))).toMatchObject({ screens: 1 });
    expect(s.businesses.board(dock.key).notices.find((l) => l.words)?.words).toBe('Load FRT-7 is late');
  });

  it('taken back off: gone from the party’s screens at once, the others stay, and one that is not up is no fault', async () => {
    const s = setUp();
    const counter = s.counter();
    const one = await s.tell(SHOP, 'shelf_full', 'one');
    const two = await s.tell(SHOP, 'shelf_full', 'two');
    const at = s.now + 5000;
    s.party.show(as('agent', SHOP), one.id, {}, at);
    s.party.show(as('agent', SHOP), two.id, {}, at + 1);
    expect(s.party.hide(as('agent', SHOP), one.id, at + 10)).toEqual({ minutes: 0, screens: 1 });
    expect(s.shops.board(counter.key, at + 100).notices.map((l) => l.words)).toEqual(['two']);
    // Not up (any more): nothing is refused and nothing else moves.
    expect(s.party.hide(as('agent', SHOP), one.id, at + 20)).toEqual({ minutes: 0, screens: 1 });
    expect(s.party.hide(as('agent', SHOP), 'no-such-notice', at + 20)).toEqual({ minutes: 0, screens: 1 });
    expect(s.shops.board(counter.key, at + 100).notices.map((l) => l.words)).toEqual(['two']);
    // Another party's people take nothing off this one's screens; a sign-in with no screens is refused.
    s.party.hide(as('agent', 'did:shop:other'), two.id, at + 30);
    s.party.hide(as('business', BIZ), two.id, at + 30);
    expect(s.shops.board(counter.key, at + 100).notices.map((l) => l.words)).toEqual(['two']);
    expect(codeOf(() => s.party.hide(as('driver', SHOP), two.id))).toBe('FORBIDDEN');
    expect(codeOf(() => s.party.hide(as('operator', SHOP), two.id))).toBe('FORBIDDEN');
    s.party.hide(as('agent', SHOP), two.id, at + 40);
    expect(s.shops.board(counter.key, at + 100).notices).toEqual([]);
  });

  it('taken back off through the bell’s own door: a hub’s wall screens are told to read, once, and only when something came off', async () => {
    const s = setUp();
    const wall = s.wall();
    s.walls.setThrough(HUB, wall.screenId, { topics: [] });
    const note = await s.tell(HUB, 'hub_space', 'Today’s sorting is full');
    s.bell.show(note.id, as('mdp', HUB));
    s.told.length = 0;
    expect(s.bell.hide(note.id, as('mdp', HUB))).toEqual({ minutes: 0, screens: 1 });
    expect(s.told).toEqual([[HUB, ['attention']]]);
    expect(s.walls.board(wall.actor).notices).toEqual([]);
    s.bell.hide(note.id, as('mdp', HUB));
    expect(s.told).toHaveLength(1);
    // The wall's board says the server's own moment, for a screen whose clock is wrong.
    expect(s.walls.board(wall.actor, s.now + 7000).now).toBe(new Date(s.now + 7000).toISOString());
    const bare = new NotificationsController(s.notifications);
    expect(codeOf(() => bare.hide('x', as('agent', SHOP)))).toBe('FORBIDDEN');
  });
});
