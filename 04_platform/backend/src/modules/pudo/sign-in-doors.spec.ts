import 'reflect-metadata';
import { Controller, ExecutionContext, Post, RequestMethod, UseGuards } from '@nestjs/common';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../../foundation/auth/public.decorator';
import { RATE_LIMIT_KEY, RateLimit, RateLimitGuard, RateLimitSpec } from '../../foundation/http/rate-limit.guard';
import { AuthController } from '../../foundation/auth/auth.controller';
import { AuthGuard } from '../../foundation/auth/auth.guard';
import { AuthService } from '../../foundation/auth/auth.service';
import { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { SbgController } from './pudo.controller';
import { IdentityController } from './identity.controller';
import { AccountMoveController } from './account-move.controller';
import { IdDisputeController } from './id-dispute.controller';
import { DocumentLinkController } from './document-link.controller';
import { CarController } from './car.controller';
import { BusinessDoorController } from './business-door.controller';
import { CallOffController } from './call-off.controller';
import { HubCarrierController } from './hub-carrier.controller';
import { VehicleCareController } from './vehicle-care.controller';
import { ComputerLinkController } from './computer-link.controller';
import { TvController } from './tv.controller';
import { WallScreenController } from './wall-screen.controller';

/**
 * EVERY DOOR ANYBODY CAN KNOCK ON, AND WHETHER IT COUNTS THE KNOCKS.
 *
 * The Shop and Hub sign-in went without a limit for as long as it did because nothing said it should have one: each
 * door got its limit when somebody thought of it. This reads the doors themselves — every route that needs no
 * sign-in and changes something — so that a new one is either limited or put on the short list below WITH ITS REASON,
 * and is never just forgotten.
 *
 * A limit is two decorators, and one without the other does nothing: `@RateLimit` only writes a number down, and
 * `@UseGuards(RateLimitGuard)` is what reads it. Both are asked for.
 */
interface Door {
  path: string;
  open: boolean;
  limit?: RateLimitSpec;
  guarded: boolean;
}

function doorsOf(controller: { prototype: object; name: string }, prefix: string): Door[] {
  const proto = controller.prototype as Record<string, unknown>;
  const doors: Door[] = [];
  for (const name of Object.getOwnPropertyNames(proto)) {
    const handler = proto[name];
    if (typeof handler !== 'function' || name === 'constructor') continue;
    if (Reflect.getMetadata(METHOD_METADATA, handler) !== RequestMethod.POST) continue;
    const path = String(Reflect.getMetadata(PATH_METADATA, handler) ?? '');
    const guards = (Reflect.getMetadata(GUARDS_METADATA, handler) ?? []) as unknown[];
    doors.push({ path: `${prefix}${path}`.replace(/\/$/, ''), open: Reflect.getMetadata(IS_PUBLIC_KEY, handler) === true, limit: Reflect.getMetadata(RATE_LIMIT_KEY, handler), guarded: guards.includes(RateLimitGuard) });
  }
  return doors;
}

const DOORS = [
  ...doorsOf(SbgController, 'sbg/'),
  ...doorsOf(IdentityController, 'sbg/identity/'),
  ...doorsOf(AccountMoveController, 'sbg/'),
  ...doorsOf(IdDisputeController, 'sbg/'),
  ...doorsOf(DocumentLinkController, 'sbg/'),
  ...doorsOf(AuthController, 'auth/'),
  // 2026-11-02 — messages in the car: the doors the Play app's native part knocks on with its car key.
  ...doorsOf(CarController, 'sbg/car/'),
];
const door = (path: string) => DOORS.find((d) => d.path === path);
const QUARTER_HOUR = 15 * 60;

describe('every door anybody can knock on', () => {
  it('read the doors: hundreds of routes, and the ones this is about among them', () => {
    expect(DOORS.length).toBeGreaterThan(200);
    expect(DOORS.filter((d) => d.open).length).toBeGreaterThan(30);
    for (const path of ['sbg/auth/login', 'sbg/vendors/session', 'sbg/operators/login', 'sbg/identity/login', 'auth/token']) expect([path, door(path)?.open]).toEqual([path, true]);
  });

  /**
   * THE DOORS THAT TAKE A SECRET — a password, a PIN, a code, a store's secret — and how many tries one caller gets
   * in a quarter of an hour. Sixty where a street of shops or a depot of drivers may stand behind one address of a
   * mobile network; twenty where an office does; ten where the act is rare. (The count nobody can spread over many
   * addresses is the one against the ACCOUNT: `PasswordTries`, a PIN's five tries, a code's five.)
   */
  const SECRET_DOORS: Record<string, number> = {
    'sbg/auth/login': 60, // a shop, a hub, a courier by email
    'sbg/auth/device': 20, // a shop's new phone: the code texted to the shop's number (2026-10-18)
    'sbg/auth/password': 20,
    'sbg/auth/forgot': 20,
    'sbg/auth/reset': 20,
    'sbg/auth/phone/verify': 60,
    'sbg/operators/login': 20,
    'sbg/operators/password': 20,
    'sbg/operators/welcome': 20, // the link a new member of staff was emailed: they choose their password
    'sbg/operators/welcome/check': 20, // …and whose link it is, asked before the password is typed
    'sbg/operators/forgot': 20, // 2026-12-25 — a member of staff forgot theirs: a link to their own address
    'sbg/entities/admins/login': 20,
    'sbg/entities/admins/password': 20,
    // 2026-12-25 — a company's administrator chooses their own password by a link in their email: asking for one, and using it.
    'sbg/entities/admins/forgot': 20,
    'sbg/entities/admins/password-link': 20,
    'sbg/entities/admins/password-link/check': 20,
    'sbg/vendors/session': 20,
    'sbg/vendors/login': 20,
    'sbg/fleet/managers/login': 20,
    'sbg/fleet/managers/session': 20,
    'sbg/fleet/managers/mine': 20,
    'sbg/drivers/session': 60,
    'sbg/identity/login': 60,
    'sbg/identity/device': 20, // the code was typed: this device is handed its key
    'sbg/identity/pin/change': 20,
    'sbg/identity/recover': 10,
    'sbg/identity/account-code': 10,
    'sbg/identity/phone/undo': 10,
    'sbg/identity/email/request': 20,
    // 2026-12-23 — an email address and a password, as the number and the PIN above: sixty where an office of people signs in, twenty where a
    // code to the inbox is typed.
    'sbg/identity/email/login': 60,
    'sbg/identity/email/verify': 20,
    'sbg/identity/email/device': 20,
    'sbg/identity/email/reset': 20,
  };

  it.each(Object.entries(SECRET_DOORS))('%s counts one caller’s tries: %i in a quarter of an hour, and the count is read', (path, limit) => {
    const d = door(path);
    expect(d).toBeDefined();
    expect(d!.limit).toEqual({ limit, windowSec: QUARTER_HOUR });
    // The number alone is a note to nobody: the guard is what reads it.
    expect(d!.guarded).toBe(true);
  });

  it('…and so does the one that asks for a password from INSIDE: replacing a store’s secret', () => {
    const d = door('sbg/vendors/:id/secret/rotate')!;
    expect(d.open).toBe(false);
    expect(d.limit).toEqual({ limit: 20, windowSec: QUARTER_HOUR });
    expect(d.guarded).toBe(true);
  });

  it('the doors that make us WRITE TO somebody who has confirmed nothing are counted too: a new store’s welcome, and "tell me when you reach my country"', () => {
    for (const path of ['sbg/vendors', 'sbg/countries/:code/interest']) {
      expect([path, door(path)?.open, door(path)?.limit, door(path)?.guarded]).toEqual([path, true, { limit: 20, windowSec: QUARTER_HOUR }, true]);
    }
  });

  it('the doors that MAKE an account, or send a code to a phone, are counted as well — widely, because a market’s worth of people can stand behind one address', () => {
    for (const path of ['sbg/auth/phone/request', 'sbg/auth/signup', 'sbg/identity/enroll', 'sbg/identity/email/enroll']) {
      expect([path, door(path)?.open, door(path)?.limit, door(path)?.guarded]).toEqual([path, true, { limit: 120, windowSec: QUARTER_HOUR }, true]);
    }
  });

  /**
   * 2026-11-02 — THE CAR'S DOORS (the owner: "we start with 2"): open to the sign-in guard, taken by the car key's own, and
   * each counting the calls of each key — a phone's token now and then, a reply a few times a minute at most, "mark as
   * read" as often as the car reads.
   */
  it('the car’s doors count each car key’s calls, and the count is read', () => {
    const limits: Record<string, { limit: number; windowSec: number }> = {
      'sbg/car/token': { limit: 20, windowSec: QUARTER_HOUR },
      'sbg/car/chats/:conversationId/reply': { limit: 20, windowSec: 60 },
      'sbg/car/chats/:conversationId/read': { limit: 60, windowSec: 60 },
    };
    for (const [path, limit] of Object.entries(limits)) expect([path, door(path)?.open, door(path)?.limit, door(path)?.guarded]).toEqual([path, true, limit, true]);
  });

  /**
   * 2026-12-09 — A HUB'S WALL SCREEN (weakness A2) trades its key for a session with no sign-in, counted per caller, the count read.
   * 2026-12-24 — and a screen at seebuyget.com/tv asks for a code to show, asks after it, and reads a business's board with its key:
   * counted for a whole building of screens behind one address (twenty at a sort centre), each asking every three seconds.
   */
  it.each([
    ['sbg/wall-screens/session', 30, WallScreenController, 'sbg/'],
    ['sbg/tv/ask', 60, TvController, 'sbg/tv/'],
    ['sbg/tv/collect', 1200, TvController, 'sbg/tv/'],
    // 2026-12-25 — a business's board is read every ten seconds (what comes through on it is of use the moment it happens): ten
    // screens behind one address read it 900 times in a quarter of an hour, and are left as much room again.
    ['sbg/tv/board', 1800, TvController, 'sbg/tv/'],
    // a shop's board is read every few seconds: the place of the parcel in the counter's hands is on it
    ['sbg/tv/shop-board', 3600, TvController, 'sbg/tv/'],
    // 2026-12-26 — a computer beside a sign-in: a code every five minutes at most, asked after every few seconds; a whole office behind one address
    ['sbg/computers/ask', 120, ComputerLinkController, 'sbg/computers/'],
    ['sbg/computers/collect', 3600, ComputerLinkController, 'sbg/computers/'],
  ] as const)('%s, a screen with no sign-in, counts one caller’s tries: %i in a quarter of an hour', (path, limit, controller, base) => {
    const d = doorsOf(controller, base).find((x) => x.path === path);
    expect(d).toMatchObject({ open: true, limit: { limit, windowSec: QUARTER_HOUR }, guarded: true });
  });

  it('no limit is written down without the guard that reads it, on any route', () => {
    expect(DOORS.filter((d) => d.limit && !d.guarded).map((d) => d.path)).toEqual([]);
  });

  /**
   * 2026-12-04 — THE DOORS THAT TRY A DRIVER'S PASS (the review of 12-04). A counter types a badge's six digits there, or a
   * driver taking over a broken-down vehicle's loads does, so each counts one signed-in caller's knocks. Three of them had
   * no limit, and nothing said so. Signed in, the caller is the account (below), not the address a street of shops on one
   * mobile network shares.
   */
  const PASS_DOORS: Record<string, number> = {
    'sbg/parcels/handover/manifest': 60,
    'sbg/parcels/handover': 60,
    'sbg/agents/:did/receive-bag': 240,
    'sbg/totes/:code/load': 240,
    'sbg/mdps/:id/drop-bag': 240,
    'sbg/agents/:did/door-handovers/:parcelId': 60, // a shop hands a business's parcel to the driver taking it to its door
    'sbg/mdps/:id/handovers/:parcelId': 60, // a hub hands a called-off box to the driver bringing it back
    'sbg/mdps/:id/carrier-moves': 60, // a hub hands goods to a hub carrier
    'sbg/fleet/drivers/:did/take-over': 20, // a driver takes over a broken-down vehicle's loads by the other driver's pass
    'sbg/fleet/drivers/:did/hand-over/read': 60, // 2026-12-09 — the driver handing loads over reads the other driver's badge first (F7)
    'sbg/fleet/badges/read': 240, // 2026-12-04 — a counter reads who a badge is (name, plate, picture) before handing over
    'sbg/fleet/badges/check-id': 60, // 2026-12-06 — a counter with no badge photo checks the number on the driver's card
  };
  const SIGNED_IN_DOORS = [
    ...DOORS,
    ...doorsOf(BusinessDoorController, 'sbg/'),
    ...doorsOf(CallOffController, 'sbg/'),
    ...doorsOf(HubCarrierController, 'sbg/'),
    ...doorsOf(VehicleCareController, 'sbg/'),
  ];

  it.each(Object.entries(PASS_DOORS))('%s, where a driver’s pass is tried, counts one caller’s knocks: %i in a quarter of an hour, and the count is read', (path, limit) => {
    const d = SIGNED_IN_DOORS.find((x) => x.path === path);
    expect(d).toBeDefined();
    expect(d!.open).toBe(false);
    expect(d!.limit).toEqual({ limit, windowSec: QUARTER_HOUR });
    expect(d!.guarded).toBe(true);
  });

  describe('a signed-in caller is counted as the account, not the address', () => {
    @Controller('knock')
    class Knock {
      @Roles('agent')
      @UseGuards(RateLimitGuard)
      @RateLimit(2, 60)
      @Post('pass')
      pass() {}
    }
    type Req = { header: () => string | undefined; ip: string; route: { path: string }; sbgRateKey?: string };
    const aRequest = (ip: string, signedIn = true): Req => ({ header: () => (signedIn ? 'Bearer a-token' : undefined), ip, route: { path: '/knock/pass' } });
    const contextOf = (req: Req) => ({ getHandler: () => Knock.prototype.pass, getClass: () => Knock, switchToHttp: () => ({ getRequest: () => req }) }) as unknown as ExecutionContext;
    const signIn = (auth: IntrospectionResult, req: Req) => new AuthGuard(new Reflector(), { introspect: () => auth } as unknown as AuthService).canActivate(contextOf(req));
    const codeOf = (act: () => unknown) => {
      try {
        act();
        return 'let in';
      } catch (e) {
        return (e as { code?: string }).code;
      }
    };

    it('the sign-in guard names the account for the count; a token with no account behind it names nothing', () => {
      const shop = aRequest('41.90.0.7');
      expect(signIn({ active: true, role: 'agent', did: 'did:glos:shop-a', scopes: [] } as unknown as IntrospectionResult, shop)).toBe(true);
      expect(shop.sbgRateKey).toBe('did:did:glos:shop-a');
      // The setup key on a laptop: no account, so the address counts it.
      const key = aRequest('41.90.0.7');
      expect(signIn({ active: true, role: 'operator', sub: 'glos-operator', scopes: ['*'] } as IntrospectionResult, key)).toBe(true);
      expect(key.sbgRateKey).toBeUndefined();
    });

    it('two shops behind one mobile network’s address are counted apart; callers with no account share the address', () => {
      const limiter = new RateLimitGuard(new Reflector());
      const knock = (req: Req) => limiter.canActivate(contextOf(req));
      const shopA = { ...aRequest('41.90.0.7'), sbgRateKey: 'did:did:glos:shop-a' };
      const shopB = { ...aRequest('41.90.0.7'), sbgRateKey: 'did:did:glos:shop-b' };
      expect([codeOf(() => knock(shopA)), codeOf(() => knock(shopA)), codeOf(() => knock(shopA))]).toEqual(['let in', 'let in', 'RATE_LIMITED']);
      // The shop next door, on the same address, still knocks.
      expect(codeOf(() => knock(shopB))).toBe('let in');
      // With no account, the address is the caller: two of them on it share its count.
      expect([codeOf(() => knock(aRequest('41.90.0.9', false))), codeOf(() => knock(aRequest('41.90.0.9', false))), codeOf(() => knock(aRequest('41.90.0.9', false)))]).toEqual(['let in', 'let in', 'RATE_LIMITED']);
    });
  });

  /**
   * WHAT IS OPEN AND NOT COUNTED PER CALLER — every one of them, each with why. A new open door that changes something
   * fails this until it is given a limit or a line here.
   */
  const NOT_COUNTED: Record<string, string> = {
    'sbg/size/classify': 'a sum over the open size thresholds: it reads nothing about anybody and keeps nothing',
    'sbg/consignment-notes/verify': 'answers about a SHA-256 fingerprint and nothing else: whoever asks already holds the document, and a fingerprint cannot be guessed',
    'sbg/dispatch/offers/decline': 'takes the single-use token that rode in one driver’s notification: it can only say "not now" to that one offer, and dies with it',
    'auth/token': 'the trusted-caller grant: closed outside a sandbox unless GLOS_CLIENT_SECRET is set, and that is a secret a generator made, not one to be guessed',
    'auth/introspect': 'says whether a token somebody already holds is good; it gives nothing away about one they do not hold',
  };

  it('what is open and not counted per caller is exactly the list that says why', () => {
    const open = DOORS.filter((d) => d.open && !d.limit).map((d) => d.path).sort();
    expect(open).toEqual(Object.keys(NOT_COUNTED).sort());
    for (const why of Object.values(NOT_COUNTED)) expect(why.length).toBeGreaterThan(40);
  });
});
