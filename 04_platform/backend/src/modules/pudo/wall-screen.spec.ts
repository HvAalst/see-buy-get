import 'reflect-metadata';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { METHOD_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '../../foundation/auth/auth.guard';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { FOR_THE_WALL_KEY, WALL_ONLY, WALL_SCREEN_KEY_PREFIX, isWallScreen, wallScreenIdOf } from '../../foundation/auth/for-the-wall';
import { IS_PUBLIC_KEY } from '../../foundation/auth/public.decorator';
import { AT_THE_COUNTER_KEY } from '../../foundation/auth/at-the-counter';
import { MdpService } from './mdp.service';
import { HubLiveWatch, changedKinds } from './hub-live-watch';
import { HubSpaceController } from './hub-space.controller';
import { LiveController, listenerOf } from './live.controller';
import { LiveSaid, LiveService, LiveTopic } from './live.service';
import { SbgController } from './pudo.controller';
import { ShopStaffController } from './shop-staff.controller';
import { StoreDeveloperController } from './store-developer.controller';
import { WALL_CODE_MS, WallScreenService, wallCodeOf } from './wall-screen.service';
import { HUB_MOST_WALL_SCREENS, type HubLevel } from './hub-level';

/** A thin hub's most (five): the stand-in hubs start thin. */
const MOST_WALL_SCREENS = HUB_MOST_WALL_SCREENS.thin;
import { WallScreenController } from './wall-screen.controller';
import { GlosError } from '../../foundation/http/glos-error';

/*
 * 2026-12-09 — A HUB'S WALL SCREEN, PAIRED ONCE (weakness A2). The service with stand-ins for what it reads; the guard walking the
 * doors of the controllers a hub's sign-in reaches; the live view closed by the server; what changes by the clock told once a sweep.
 */

const JUJA = 'did:glos:juja';
const THIKA = 'did:glos:thika';
const hubs: Array<{ mdpId: string; did: string; name: string; wallReloadHour?: number }> = [
  { mdpId: 'mdp_juja', did: JUJA, name: 'Juja Hub' },
  { mdpId: 'mdp_thika', did: THIKA, name: 'Thika Hub' },
];

function standIns(opts: { closed?: boolean; level?: HubLevel; noClock?: boolean } = {}) {
  const minted: Array<Record<string, unknown>> = [];
  const revoked: string[] = [];
  const dropped: Array<[string, string]> = [];
  // 2026-12-09 — each hub's level, as MdpService works it out; a test moves it up or down.
  const levels: Record<string, HubLevel> = { mdp_juja: opts.level ?? 'thin', mdp_thika: 'thin' };
  const mdps = {
    list: () => hubs,
    levelOf: (mdpId: string) => ({ mdpId, level: levels[mdpId] }),
    isApproved: () => !opts.closed,
    notOpenYet: () => false,
    isDown: () => false,
    bayOf: (_hub: unknown, stop: string) => (stop === 'mdp_nakuru' ? 'Bay 3' : undefined),
    cutOffsOf: (mdpId: string) => ({ mdpId, required: false, missing: false, stops: [] }),
    comingTo: () => ({ items: [{ code: 'BAG-IN-1' }, { code: 'BAG-IN-2' }] }),
    // 2026-12-09 — Kenya keeps one clock; a hub whose country keeps several has none said.
    clockOfHub: (hub: { mdpId: string }) => (hub.mdpId === 'mdp_juja' && !opts.noClock ? 'Africa/Nairobi' : undefined),
    // 2026-12-10 — the hour its wall screens take a new version, kept on the hub (MdpService.setWallReloadHour checks it).
    setWallReloadHour: (mdpId: string, hour: number | null) => {
      const hub = hubs.find((h) => h.mdpId === mdpId)!;
      if (hour === null) delete hub.wallReloadHour;
      else hub.wallReloadHour = hour;
      return hub;
    },
  };
  const auth = {
    mintActorToken: (input: Record<string, unknown>) => {
      minted.push(input);
      return { access_token: `token-${minted.length}`, token_type: 'Bearer', expires_in: 36_000 };
    },
    revokeAll: (key: string) => revoked.push(key),
  };
  const totes = {
    atLocation: (id: string) =>
      id === 'mdp_juja'
        ? [
            { code: 'BAG-1', status: 'filling', destinationNodeId: 'mdp_nakuru', destinationLabel: 'Nakuru', unitsUsed: 4, capacityUnits: 20, parcels: ['P-SECRET-1'] },
            { code: 'BAG-2', status: 'empty', unitsUsed: 0, parcels: [] },
          ]
        : [],
  };
  const parcels = { atHub: (id: string) => (id === 'mdp_juja' ? [{ parcelId: 'P-SECRET-1', toteId: 't1' }, { parcelId: 'P-SECRET-2' }, { parcelId: 'P-HELD', held: { since: 'x' } }] : []) };
  const attention = { of: () => ({ items: [{ kind: 'driver', bag: 'BAG-9', since: '2026-12-09T08:00:00.000Z', to: 'Nakuru' }, { kind: 'late', parcelId: 'P-SECRET-2', since: '2026-12-09T07:00:00.000Z' }, { kind: 'held', bag: 'BAG-7', since: 'x' }] }) };
  const told: Array<[string, string[]]> = [];
  const live = { dropWall: (hub: string, id: string) => dropped.push([hub, id]), toHub: (hub: string, kinds: string[]) => told.push([hub, [...kinds]]) };
  const service = new WallScreenService(mdps as never, auth as never, totes as never, parcels as never, attention as never, live as never);
  return { service, minted, revoked, dropped, told, levels };
}

const wallActor = (screenId: string, did = JUJA): IntrospectionResult => ({ active: true, role: 'mdp', did, revocationKey: `${WALL_SCREEN_KEY_PREFIX}${screenId}` });
const codeOf = (fn: () => unknown): string | undefined => {
  try {
    fn();
  } catch (e) {
    return (e as GlosError).code ?? (e as Error).message;
  }
  return undefined;
};
/** The words a refusal is said in (its English). */
const messageOf = (fn: () => unknown): string | undefined => {
  try {
    fn();
  } catch (e) {
    return (e as Error).message;
  }
  return undefined;
};

describe('a hub’s wall screen, paired once', () => {
  it('pairs with a one-time code, given its own key once, kept only as a fingerprint', () => {
    const { service, minted } = standIns();
    const asked = service.pair(JUJA, '  Dock   wall ', 'the owner', 1_000);
    expect(asked).toMatchObject({ name: 'Dock wall', expiresAt: new Date(1_000 + WALL_CODE_MS).toISOString() });
    expect(asked.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    // Typed in small letters with a dash, as a person might: the same code.
    const typed = `${asked.code.slice(0, 4).toLowerCase()}-${asked.code.slice(4)}`;
    expect(wallCodeOf(typed)).toBe(asked.code);
    const paired = service.claim(typed, 2_000);
    expect(paired).toMatchObject({ hubName: 'Juja Hub', screenName: 'Dock wall' });
    expect(paired.key.startsWith(`${paired.screenId}.`)).toBe(true);
    // Never shown again: the list names it, never its key; nothing kept holds the key's secret.
    const listed = service.list(JUJA);
    expect(listed).toMatchObject({ paired: 1, most: MOST_WALL_SCREENS, items: [{ screenId: paired.screenId, name: 'Dock wall', pairedBy: 'the owner' }] });
    expect(JSON.stringify(listed)).not.toContain(paired.key.split('.')[1]);
    // The key opens a session as the hub, under the screen's own revocation key — nobody's name.
    const session = service.session(paired.key, 3_000);
    expect(session).toMatchObject({ screenId: paired.screenId, hubName: 'Juja Hub', screenName: 'Dock wall' });
    expect(minted[0]).toMatchObject({ role: 'mdp', did: JUJA, revocationKey: `${WALL_SCREEN_KEY_PREFIX}${paired.screenId}` });
    expect(service.list(JUJA).items[0].lastSeenAt).toBe(new Date(3_000).toISOString());
  });

  it('a code is good once, for ten minutes, and only the one given', () => {
    const { service } = standIns();
    const asked = service.pair(JUJA, 'Dock wall', 'the owner', 0);
    service.claim(asked.code, 1_000);
    expect(codeOf(() => service.claim(asked.code, 2_000))).toBe('FORBIDDEN'); // used twice
    const late = service.pair(JUJA, 'Gate wall', 'the owner', 0);
    expect(codeOf(() => service.claim(late.code, WALL_CODE_MS))).toBe('FORBIDDEN'); // run out
    expect(codeOf(() => service.claim('ABCDEFGH', 1_000))).toBe('FORBIDDEN'); // never given
    expect(codeOf(() => service.claim('', 1_000))).toBe('FORBIDDEN');
    expect(codeOf(() => service.pair(JUJA, ' x ', 'the owner'))).toBe('FIELD_REQUIRED');
  });

  it('at most five at once, said with the number; one taken off makes room', () => {
    const { service } = standIns();
    const keys = Array.from({ length: MOST_WALL_SCREENS }, (_, i) => service.claim(service.pair(JUJA, `Wall ${i + 1}`, 'the owner').code));
    expect(codeOf(() => service.pair(JUJA, 'Wall 6', 'the owner'))).toBe('INVALID_STATE');
    // A code asked for before the fifth was paired is refused when typed, not a sixth screen.
    const { service: s2 } = standIns();
    const early = s2.pair(JUJA, 'Early', 'the owner');
    for (let i = 0; i < MOST_WALL_SCREENS; i++) s2.claim(s2.pair(JUJA, `W${i}`, 'the owner').code);
    expect(codeOf(() => s2.claim(early.code))).toBe('INVALID_STATE');
    // Another hub has its own five.
    expect(service.pair(THIKA, 'Thika wall', 'the owner').code).toHaveLength(8);
    service.remove(JUJA, keys[0].screenId, 'Achieng');
    expect(service.pair(JUJA, 'Wall 6', 'the owner').code).toHaveLength(8);
  });

  /*
   * 2026-12-09 — THE MOST BY THE HUB'S LEVEL (the owner, on a sort centre having more than five: "They may have"). One number per
   * level, in hub-level.ts; the list, the refusal at "Get a code" and the refusal when the code is typed all read the level's.
   */
  it('the most is the level’s: five for a small or a standard hub, twenty for a sort centre — one number per level, in one place', () => {
    expect(HUB_MOST_WALL_SCREENS).toEqual({ thin: 5, standard: 5, sort_centre: 20 });
    for (const [level, most] of [['thin', 5], ['standard', 5], ['sort_centre', 20]] as Array<[HubLevel, number]>) {
      const { service } = standIns({ level });
      expect([level, service.list(JUJA).most]).toEqual([level, most]);
      for (let i = 0; i < most; i++) service.claim(service.pair(JUJA, `Wall ${i + 1}`, 'the owner').code);
      expect([level, service.countOf(JUJA)]).toEqual([level, most]);
      // One more is refused, said with the level's number — at "Get a code", and for a code asked for earlier when it is typed.
      const said = messageOf(() => service.pair(JUJA, 'One more', 'the owner'));
      expect([level, said]).toEqual([level, `This hub has ${most} wall screens paired, the most it can have. Take one off first.`]);
      expect(service.list(JUJA)).toMatchObject({ paired: most, most });
    }
    // A code asked for at a sort centre with nineteen paired: the twentieth is paired, a code asked beside it is refused.
    const { service } = standIns({ level: 'sort_centre' });
    for (let i = 0; i < 19; i++) service.claim(service.pair(JUJA, `W${i}`, 'the owner').code);
    const a = service.pair(JUJA, 'Twentieth', 'the owner');
    const b = service.pair(JUJA, 'Twenty-first', 'the owner');
    service.claim(a.code);
    expect(codeOf(() => service.claim(b.code))).toBe('INVALID_STATE');
    expect(service.countOf(JUJA)).toBe(20);
  });

  it('a level lowered below the screens a hub has: every screen kept and working, none paired more until fewer than the new most', () => {
    const { service, levels } = standIns({ level: 'sort_centre' });
    const screens = Array.from({ length: 7 }, (_, i) => service.claim(service.pair(JUJA, `Wall ${i + 1}`, 'the owner').code));
    const early = service.pair(JUJA, 'Asked before', 'the owner');
    levels.mdp_juja = 'standard';
    // Kept: all seven listed as paired, each still opening its board; the list says seven of five.
    expect(service.list(JUJA)).toMatchObject({ paired: 7, most: 5 });
    expect(service.countOf(JUJA)).toBe(7);
    for (const s of screens) expect(service.board(wallActor(s.screenId)).closed).toBe(false);
    // None more: at "Get a code" and when a code asked for before is typed, said with both numbers.
    expect(messageOf(() => service.pair(JUJA, 'Eighth', 'the owner'))).toBe('This hub has 7 wall screens paired, more than the 5 its level allows now. They keep working, but another is paired only once fewer than 5 are left.');
    expect(codeOf(() => service.claim(early.code))).toBe('INVALID_STATE');
    // Two taken off: five left, the most — still none. A third: four, and one may be paired.
    service.remove(JUJA, screens[0].screenId, 'the owner');
    service.remove(JUJA, screens[1].screenId, 'the owner');
    expect(messageOf(() => service.pair(JUJA, 'Eighth', 'the owner'))).toBe('This hub has 5 wall screens paired, the most it can have. Take one off first.');
    service.remove(JUJA, screens[2].screenId, 'the owner');
    expect(service.pair(JUJA, 'Eighth', 'the owner').code).toHaveLength(8);
  });

  it('staff are given the number only: how many are paired now, nothing of a screen', () => {
    const { service } = standIns();
    expect(service.countOf(JUJA)).toBe(0);
    const dock = service.claim(service.pair(JUJA, 'Dock wall', 'Achieng').code);
    service.claim(service.pair(JUJA, 'Gate wall', 'the owner').code);
    service.remove(JUJA, dock.screenId, 'the owner');
    // One paired now; the one taken off is not counted; another hub has its own.
    expect(service.countOf(JUJA)).toBe(1);
    expect(service.countOf(THIKA)).toBe(0);
    expect(typeof service.countOf(JUJA)).toBe('number');
  });

  it('taken off: its key, its sign-in and its live view end at once, and it stays in the history with who took it off', () => {
    const { service, revoked, dropped, told } = standIns();
    const paired = service.claim(service.pair(JUJA, 'Dock wall', 'Achieng').code);
    // The hub's phones are told a screen came, and again when it goes: the owner's list re-reads.
    expect(told).toEqual([[JUJA, ['people']]]);
    const off = service.remove(JUJA, paired.screenId, 'the owner', 5_000);
    expect(off).toMatchObject({ removedAt: new Date(5_000).toISOString(), removedBy: 'the owner', pairedBy: 'Achieng' });
    expect(revoked).toEqual([`${WALL_SCREEN_KEY_PREFIX}${paired.screenId}`]);
    expect(dropped).toEqual([[JUJA, paired.screenId]]);
    expect(told).toEqual([[JUJA, ['people']], [JUJA, ['people']]]);
    expect(codeOf(() => service.session(paired.key))).toBe('UNAUTHORIZED');
    expect(codeOf(() => service.board(wallActor(paired.screenId)))).toBe('FORBIDDEN');
    expect(service.list(JUJA)).toMatchObject({ paired: 0, items: [{ screenId: paired.screenId, removedBy: 'the owner' }] });
    // Another hub cannot take it off; twice is once.
    const other = service.claim(service.pair(JUJA, 'Gate', 'the owner').code);
    expect(codeOf(() => service.remove(THIKA, other.screenId, 'the owner'))).toBe('NOT_FOUND');
    service.remove(JUJA, paired.screenId, 'Baraka');
    expect(service.list(JUJA).items.find((s) => s.screenId === paired.screenId)?.removedBy).toBe('the owner');
    expect(revoked).toHaveLength(1);
  });

  it('a wrong key, or another screen’s secret, opens nothing', () => {
    const { service } = standIns();
    const a = service.claim(service.pair(JUJA, 'Dock', 'the owner').code);
    const b = service.claim(service.pair(JUJA, 'Gate', 'the owner').code);
    expect(codeOf(() => service.session(`${a.screenId}.${b.key.split('.')[1]}`))).toBe('UNAUTHORIZED');
    expect(codeOf(() => service.session(a.screenId))).toBe('UNAUTHORIZED');
    expect(codeOf(() => service.session('nothing'))).toBe('UNAUTHORIZED');
  });

  it('the board: bags going out, waiting to sort, late bags, coming — never a parcel, never a person; a closed hub says only that', () => {
    const { service } = standIns();
    const paired = service.claim(service.pair(JUJA, 'Dock wall', 'Achieng').code);
    const board = service.board(wallActor(paired.screenId));
    expect(board).toEqual({
      mdpId: 'mdp_juja',
      hubName: 'Juja Hub',
      screenName: 'Dock wall',
      clock: 'Africa/Nairobi',
      closed: false,
      bags: [{ code: 'BAG-1', status: 'filling', destinationNodeId: 'mdp_nakuru', destinationLabel: 'Nakuru', bay: 'Bay 3', unitsUsed: 4, capacityUnits: 20 }],
      toSort: 1,
      cutOffs: { mdpId: 'mdp_juja', required: false, missing: false, stops: [] },
      late: [{ kind: 'driver', bag: 'BAG-9', since: '2026-12-09T08:00:00.000Z', to: 'Nakuru' }],
      coming: 2,
    });
    expect(JSON.stringify(board)).not.toMatch(/P-SECRET|P-HELD|Achieng/);
    // Another hub's screen, or a sign-in that is not a wall screen, reads no hub's board.
    expect(codeOf(() => service.board(wallActor(paired.screenId, THIKA)))).toBe('FORBIDDEN');
    expect(codeOf(() => service.board({ active: true, role: 'mdp', did: JUJA }))).toBe('FORBIDDEN');

    const shut = standIns({ closed: true });
    const p2 = shut.service.claim(shut.service.pair(JUJA, 'Dock wall', 'the owner').code);
    expect(shut.service.board(wallActor(p2.screenId))).toEqual({ mdpId: 'mdp_juja', hubName: 'Juja Hub', screenName: 'Dock wall', clock: 'Africa/Nairobi', closed: true });
  });

  it('carries the hub’s clock, open or closed, for the screen’s quiet hour at night; none said where the country keeps several', () => {
    const { service } = standIns();
    const paired = service.claim(service.pair(JUJA, 'Dock wall', 'the owner').code);
    expect(service.board(wallActor(paired.screenId)).clock).toBe('Africa/Nairobi');
    const several = standIns({ noClock: true });
    const p2 = several.service.claim(several.service.pair(JUJA, 'Dock wall', 'the owner').code);
    const board = several.service.board(wallActor(p2.screenId));
    expect(board.clock).toBeUndefined();
    expect('clock' in board).toBe(false);
  });
});

/*
 * 2026-12-10 — THE HOUR A HUB'S WALL SCREENS TAKE A NEW VERSION (the coordinator: the quiet hour found by itself stays the default; a
 * 24-hour hub's owner may fix one). Set by its owner alone; said in its wall screens' list and on every screen's board; taken back.
 */
describe('the hour a hub’s wall screens take a new version', () => {
  afterEach(() => {
    for (const h of hubs) delete h.wallReloadHour;
  });
  const peopleOf = (hand: string | undefined) => ({ hubHandOf: () => hand });
  const ownerActor: IntrospectionResult = { active: true, role: 'mdp', did: JUJA };

  it('none by default; its owner sets one: in the list and on the board; left out, back to the quiet hour', () => {
    const { service } = standIns();
    const paired = service.claim(service.pair(JUJA, 'Dock wall', 'the owner').code);
    expect('reloadHour' in service.list(JUJA)).toBe(false);
    expect('reloadHour' in service.board(wallActor(paired.screenId))).toBe(false);
    const controller = new WallScreenController(service, peopleOf('owner') as never);
    expect(controller.setReloadHour({ hour: 3 }, ownerActor).reloadHour).toBe(3);
    expect(service.board(wallActor(paired.screenId)).reloadHour).toBe(3);
    // Midnight is an hour too.
    expect(controller.setReloadHour({ hour: 0 }, ownerActor).reloadHour).toBe(0);
    expect(service.board(wallActor(paired.screenId)).reloadHour).toBe(0);
    // Another hub’s screens are not touched.
    expect('reloadHour' in service.list(THIKA)).toBe(false);
    const back = controller.setReloadHour({}, ownerActor);
    expect('reloadHour' in back).toBe(false);
    expect('reloadHour' in service.board(wallActor(paired.screenId))).toBe(false);
  });

  it('a supervisor, a clerk, staff and a wall screen are refused, and nothing changes', () => {
    const { service } = standIns();
    const paired = service.claim(service.pair(JUJA, 'Dock wall', 'the owner').code);
    const boss: IntrospectionResult = { ...ownerActor, revocationKey: 'shopstaff:ssm_boss' };
    expect(messageOf(() => new WallScreenController(service, peopleOf('supervisor') as never).setReloadHour({ hour: 3 }, boss))).toBe('Only the hub’s owner sets the hour its wall screens take a new version.');
    expect(messageOf(() => new WallScreenController(service, peopleOf('clerk') as never).setReloadHour({ hour: 3 }, { ...ownerActor, revocationKey: 'shopstaff:ssm_clerk' }))).toBe('The hub’s owner or a supervisor pairs and takes off its wall screens.');
    expect(codeOf(() => new WallScreenController(service, peopleOf(undefined) as never).setReloadHour({ hour: 3 }, { active: true, role: 'operator', did: 'did:glos:ops1' }))).toBe('FORBIDDEN');
    expect(codeOf(() => new WallScreenController(service, peopleOf('owner') as never).setReloadHour({ hour: 3 }, wallActor(paired.screenId)))).toBe('FORBIDDEN');
    expect('reloadHour' in service.list(JUJA)).toBe(false);
    // No counter mark, and not the wall’s: the hub’s people and its screens are refused at the guard before it is reached.
    const h = (WallScreenController.prototype as unknown as Record<string, object>).setReloadHour;
    expect([Reflect.getMetadata(AT_THE_COUNTER_KEY, h), Reflect.getMetadata(FOR_THE_WALL_KEY, h)]).toEqual([undefined, undefined]);
  });

  it('MdpService keeps an hour of 0 to 23 only, whole', () => {
    const hub: { mdpId: string; wallReloadHour?: number } = { mdpId: 'mdp_juja' };
    const inner = { require: () => hub, mdps: { set: () => undefined } };
    const set = (hour: number | null) => (MdpService.prototype.setWallReloadHour as (this: unknown, id: string, hour: number | null) => unknown).call(inner, 'mdp_juja', hour);
    for (const bad of [24, -1, 2.5, Number.NaN]) expect([bad, codeOf(() => set(bad))]).toEqual([bad, 'VALIDATION_FAILED']);
    expect(hub.wallReloadHour).toBeUndefined();
    set(23);
    expect(hub.wallReloadHour).toBe(23);
    set(null);
    expect('wallReloadHour' in hub).toBe(false);
  });
});

/** A request at one route, as the guard sees it. */
function ctxOf(handler: object, cls: object): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => cls,
    getType: () => 'http',
    switchToHttp: () => ({ getRequest: () => ({ header: (n: string) => (n.toLowerCase() === 'authorization' ? 'Bearer t' : undefined), ip: '127.0.0.1' }) }),
  } as unknown as ExecutionContext;
}

describe('the guard: a wall screen through the wall board’s doors and no other', () => {
  const wall = wallActor('wsc_1');
  const guard = new AuthGuard(new Reflector(), { introspect: () => wall } as never);

  it('tells a wall screen from the hub’s own sign-in and its people', () => {
    expect(isWallScreen(wall)).toBe(true);
    expect(wallScreenIdOf(wall)).toBe('wsc_1');
    expect(isWallScreen({ active: true, role: 'mdp', did: JUJA })).toBe(false);
    expect(isWallScreen({ active: true, role: 'mdp', did: JUJA, revocationKey: 'shopstaff:ssm_1' })).toBe(false);
    expect(isWallScreen({ active: true, role: 'agent', did: JUJA, revocationKey: `${WALL_SCREEN_KEY_PREFIX}wsc_1` })).toBe(false);
    // Its live view is its hub's, named as the screen it is.
    expect(listenerOf(wall)).toEqual({ kind: 'hub', hubDid: JUJA, wallId: 'wsc_1' });
  });

  it('walks every door of the controllers a hub’s sign-in reaches: refused at each but the two marked', () => {
    const opened: string[] = [];
    let walked = 0;
    for (const cls of [SbgController, HubSpaceController, ShopStaffController, LiveController, WallScreenController, StoreDeveloperController]) {
      const proto = cls.prototype as unknown as Record<string, object>;
      for (const name of Object.getOwnPropertyNames(proto)) {
        const h = proto[name];
        if (typeof h !== 'function' || Reflect.getMetadata(METHOD_METADATA, h) === undefined) continue;
        if (Reflect.getMetadata(IS_PUBLIC_KEY, h) === true) continue; // open to anybody: no sign-in is read
        walked += 1;
        try {
          guard.canActivate(ctxOf(h, cls));
          opened.push(`${cls.name}.${name}`);
        } catch (e) {
          // Refused by the wall's own rule, before any role or check of the door's own is read.
          expect([name, e instanceof ForbiddenException, (e as Error).message, Reflect.getMetadata(FOR_THE_WALL_KEY, h) === true]).toEqual([name, true, WALL_ONLY, false]);
        }
      }
    }
    expect(walked).toBeGreaterThan(400);
    expect(opened.sort()).toEqual(['LiveController.stream', 'WallScreenController.board']);
  });
});

describe('the live view closed by the server', () => {
  const collect = (live: LiveService, who: Parameters<LiveService['open']>[0]) => {
    const got: Array<[LiveTopic[], LiveSaid | undefined]> = [];
    let ended = 0;
    live.open(who, (t, s) => got.push([t, s]), () => (ended += 1));
    return { got, ended: () => ended };
  };

  it('somebody taken out: their phone is told they were named, then closed; the rest of the hub stays open', () => {
    const live = new LiveService();
    const achieng = collect(live, { kind: 'hub', hubDid: JUJA, memberId: 'ssm_a' });
    const baraka = collect(live, { kind: 'hub', hubDid: JUJA, memberId: 'ssm_b' });
    const elsewhere = collect(live, { kind: 'hub', hubDid: THIKA, memberId: 'ssm_a' });
    expect(live.dropMember(JUJA, 'ssm_a')).toBe(1);
    expect([achieng.got, achieng.ended()]).toEqual([[[['people'], { hub: JUJA, members: ['ssm_a'] }]], 1]);
    expect([baraka.ended(), elsewhere.ended()]).toEqual([0, 0]);
    expect(live.count().hubs).toBe(2);
    // Closed: told nothing more.
    live.toHub(JUJA, ['floor']);
    expect(achieng.got).toHaveLength(1);
  });

  it('a wall screen taken off: its live view closed, no other screen of the hub', () => {
    const live = new LiveService();
    const dock = collect(live, { kind: 'hub', hubDid: JUJA, wallId: 'wsc_1' });
    const gate = collect(live, { kind: 'hub', hubDid: JUJA, wallId: 'wsc_2' });
    const owner = collect(live, { kind: 'hub', hubDid: JUJA });
    expect(live.dropWall(JUJA, 'wsc_1')).toBe(1);
    expect(live.dropWall(THIKA, 'wsc_2')).toBe(0);
    expect([dock.ended(), gate.ended(), owner.ended()]).toEqual([1, 0, 0]);
    expect([...live.hubsHeard()]).toEqual([JUJA]);
  });
});

describe('what changes at a hub by the clock, told to its screens once a sweep', () => {
  function world() {
    const live = new LiveService();
    const told: Array<[string, string[]]> = [];
    const realToHub = live.toHub.bind(live);
    live.toHub = (hub, kinds, members, now) => {
      told.push([hub!, [...kinds]]);
      realToHub(hub, kinds, members, now);
    };
    const state = { bags: [{ code: 'BAG-1', status: 'filling', unitsUsed: 2 }] as Array<Record<string, unknown>>, rows: [] as Array<Record<string, unknown>>, next: '2026-12-09T15:00:00.000Z', down: false };
    const mdps = {
      list: () => hubs,
      isApproved: () => true,
      notOpenYet: () => false,
      isDown: () => state.down,
      cutOffsOf: (mdpId: string) => ({ mdpId, stops: mdpId === 'mdp_juja' ? [{ nextStopId: 'mdp_nakuru', next: { at: state.next } }] : [] }),
    };
    const totes = { atLocation: (id: string) => (id === 'mdp_juja' ? state.bags : []) };
    const attention = { of: () => ({ items: state.rows }) };
    const watch = new HubLiveWatch(live, mdps as never, totes as never, attention as never);
    return { live, watch, told, state };
  }

  it('reads only hubs with a screen listening; tells once a hub a sweep, with the kinds that changed', () => {
    const w = world();
    expect(w.watch.watch()).toEqual([]); // nobody listening: nothing read
    w.live.open({ kind: 'hub', hubDid: JUJA }, () => undefined);
    expect(w.watch.watch()).toEqual([]); // first sight: nothing to compare
    expect(w.watch.watch()).toEqual([]); // nothing changed
    // A bag sent at a cut-off, a closed bag no driver came for going late, the next cut-off moving on: one message.
    w.state.bags = [{ code: 'BAG-1', status: 'available', unitsUsed: 2 }];
    w.state.rows = [{ kind: 'driver', bag: 'BAG-1' }];
    w.state.next = '2026-12-10T15:00:00.000Z';
    expect(w.watch.watch()).toEqual([JUJA]);
    expect(w.told).toEqual([[JUJA, ['floor', 'attention', 'cutoffs']]]);
    // The hub going down is the floor changing (its wall says it is closed).
    w.state.down = true;
    w.watch.watch();
    expect(w.told[1]).toEqual([JUJA, ['floor']]);
    // Thika has nobody listening: never read, never told.
    expect(w.told.every(([hub]) => hub === JUJA)).toBe(true);
  });

  it('kinds in the order a hub’s screens name them', () => {
    expect(changedKinds({ floor: 'a', attention: 'b', cutoffs: 'c' }, { floor: 'a', attention: 'x', cutoffs: 'y' })).toEqual(['attention', 'cutoffs']);
    expect(changedKinds({ floor: 'a', attention: 'b', cutoffs: 'c' }, { floor: 'a', attention: 'b', cutoffs: 'c' })).toEqual([]);
  });
});
