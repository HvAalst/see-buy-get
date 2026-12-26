import 'reflect-metadata';
import { RequestMethod } from '@nestjs/common';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { IS_PUBLIC_KEY } from '../../foundation/auth/public.decorator';
import { STAFF_AREAS } from '../../foundation/auth/staff-areas.table';
import { MIN_TIER_KEY, ROLES_KEY, SCOPES_KEY, SIGNED_IN_KEY } from '../../foundation/auth/scopes.decorator';
import { AccountMoveController } from './account-move.controller';
import { AccountController } from './account.controller';
import { ConversationController } from './conversation.controller';
import { DocumentLinkController } from './document-link.controller';
import { IdDisputeController } from './id-dispute.controller';
import { MediaController } from './media.controller';
import { SbgController } from './pudo.controller';
import { QuoteController } from './quote.controller';
import { CarController } from './car.controller';
import { CarKeyGuard } from './car-key.guard';
import { HubContactController } from './hub-contact.controller';
import { HubSpaceController } from './hub-space.controller';
import { ShopStaffController } from './shop-staff.controller';
import { WallScreenController } from './wall-screen.controller';
import { BegunFormController, FleetBegunFormController } from './begun-form.controller';
import { FleetLiveController } from './fleet-live.controller';
import { ComputerLinkController } from './computer-link.controller';
import { TvController } from './tv.controller';
import { BusinessScreenController } from './business-screen.controller';
import { ShopScreenController } from './shop-screen.controller';
import { RATE_LIMIT_KEY, RateLimitGuard } from '../../foundation/http/rate-limit.guard';

/**
 * WHO THE DOOR LETS IN.
 *
 * A route with no role written on it is open to ANY valid sign-in — a shop's, a driver's, a store's. Twenty-four of
 * those changed something and never asked who was calling, and twenty-two more read something the same way. Each now
 * has its readers or its trades written on the door; what a route does about WHICH shop, hub, fleet, store or driver
 * is calling is tested where the handlers are (pudo.service.spec.ts, "the routes that changed something without
 * asking who was calling" and "the reads that asked nobody who was calling").
 *
 * Then the routes that DO ask whose it is, inside: a shop's own, a fleet's own, a driver's own. The trade that check
 * admits is written on the door as well, so that the check is the second thing in the way and not the only one.
 *
 * This reads the door itself — of every controller the product has — so that a role taken off one of these fails
 * here rather than in production.
 */
const CONTROLLERS = [SbgController, BegunFormController, FleetBegunFormController, FleetLiveController, QuoteController, DocumentLinkController, ConversationController, AccountController, MediaController, AccountMoveController, IdDisputeController, CarController, HubSpaceController, ShopStaffController, WallScreenController, TvController, ComputerLinkController, BusinessScreenController, ShopScreenController, HubContactController];
const VERB: Record<number, string> = { [RequestMethod.GET]: 'GET', [RequestMethod.POST]: 'POST', [RequestMethod.PATCH]: 'PATCH', [RequestMethod.PUT]: 'PUT', [RequestMethod.DELETE]: 'DELETE' };

interface Door {
  route: string;
  open: boolean;
  roles?: string[];
  scopes?: string[];
  signedIn: boolean;
  labelled: boolean;
}

function doorsOf(controller: (typeof CONTROLLERS)[number]): Door[] {
  const proto = controller.prototype as unknown as Record<string, unknown>;
  const base = String(Reflect.getMetadata(PATH_METADATA, controller));
  const out: Door[] = [];
  for (const name of Object.getOwnPropertyNames(proto)) {
    const h = proto[name];
    if (typeof h !== 'function' || Reflect.getMetadata(METHOD_METADATA, h) === undefined) continue;
    const roles = Reflect.getMetadata(ROLES_KEY, h) as string[] | undefined;
    const scopes = Reflect.getMetadata(SCOPES_KEY, h) as string[] | undefined;
    const signedIn = Reflect.getMetadata(SIGNED_IN_KEY, h) === true;
    // A route with no path of its own (`@Get()`) is the controller's path, with nothing after it.
    const path = [base, String(Reflect.getMetadata(PATH_METADATA, h))].filter((part) => part && part !== '/').join('/');
    out.push({
      route: `${VERB[Reflect.getMetadata(METHOD_METADATA, h) as number]} ${path}`,
      open: Reflect.getMetadata(IS_PUBLIC_KEY, h) === true,
      roles,
      scopes,
      signedIn,
      labelled: Boolean(roles?.length || scopes?.length || Reflect.getMetadata(MIN_TIER_KEY, h) || signedIn),
    });
  }
  return out;
}

const doors = (): Door[] => CONTROLLERS.flatMap(doorsOf);

describe('who the door lets in', () => {
  const all = doors();
  const door = (route: string) => all.find((d) => d.route === route);

  it('read the doors: hundreds of them, and some from every controller', () => {
    expect(all.length).toBeGreaterThan(440);
    for (const controller of CONTROLLERS) expect(doorsOf(controller).length).toBeGreaterThan(0);
    // No route is named twice: a second controller answering the same line would hide behind the first here.
    expect(new Set(all.map((d) => d.route)).size).toBe(all.length);
  });

  /** Made by network staff (and, on a laptop, the seeder) — never by whoever happens to be signed in. */
  it.each(['POST sbg/agents', 'POST sbg/mdps', 'POST sbg/fleet/managers', 'POST sbg/routing/assign-node', 'POST sbg/routing/plan-journey', 'POST sbg/dispatch/publish-ready'])('%s is for network staff', (route) => {
    expect(door(route)).toMatchObject({ open: false, roles: ['operator'] });
  });

  /** The hub's own: its bags and its name — 2026-12-09 (S9) staff pass the role check and are refused by name inside (pudo.controller.ts). */
  it.each(['POST sbg/mdps/:id/totes', 'POST sbg/mdps/:id/name', 'POST sbg/mdps/:id/location', 'POST sbg/mdps/:id/address'])('%s is for a hub', (route) => {
    expect(door(route)).toMatchObject({ open: false, roles: ['mdp', 'operator'] });
  });

  /**
   * What is received and sorted at it: the hub's own people (2026-12-09, the owner: "the SeeBuyGet office doesn't receive bags") —
   * staff pass the role check and are refused by name inside (pudo.controller.ts). 2026-12-24 — the same for today's closing time
   * moved later: its owner or a supervisor (hub-contact.controller.ts).
   */
  it.each(['POST sbg/mdps/:id/drop-bag', 'POST sbg/mdps/:id/sort', 'POST sbg/mdps/:id/open-longer'])('%s is for a hub', (route) => {
    expect(door(route)).toMatchObject({ open: false, roles: ['mdp', 'operator'] });
  });

  /** Its fee is what it is paid: staff pass the role check and are then refused by name (pudo.controller.ts). */
  it('PATCH sbg/mdps/:id/pricing is for a hub', () => {
    expect(door('PATCH sbg/mdps/:id/pricing')).toMatchObject({ open: false, roles: ['mdp', 'operator'] });
  });

  /**
   * 2026-11-02 — its space, read by the hub (its people too) and staff; said by its owner alone — staff pass the role check
   * and are refused by name inside, its people at the guard (hub-space.controller.ts).
   */
  it.each(['GET sbg/mdps/:id/space', 'PUT sbg/mdps/:id/space', 'GET sbg/mdps/:id/level', 'PUT sbg/mdps/:id/level', 'GET sbg/mdps/:id/check-ins', 'POST sbg/mdps/:id/check-ins/:code/scan', 'POST sbg/mdps/:id/check-ins/:code/close', 'GET sbg/mdps/:id/coming', 'GET sbg/mdps/:id/cut-offs', 'PUT sbg/mdps/:id/cut-offs', 'PUT sbg/mdps/:id/clock', 'GET sbg/mdps/:id/load-outs', 'POST sbg/mdps/:id/load-outs', 'GET sbg/mdps/:id/attention', 'POST sbg/mdps/:id/attention/seen', 'GET sbg/mdps/:id/people-counts'])('%s is for a hub', (route) => {
    expect(door(route)).toMatchObject({ open: false, roles: ['mdp', 'operator'] });
  });

  /**
   * 2026-12-08 — a hub's people (hub plan part 7): added, taken out and given a role by the hub's own sign-in — its owner, and for
   * clerks its supervisors — never by staff, who pass the role check and are refused by name inside (shop-staff.controller.ts).
   */
  it.each(['GET sbg/hub/staff', 'POST sbg/hub/staff', 'POST sbg/hub/staff/:memberId/remove', 'POST sbg/hub/staff/:memberId/role', 'POST sbg/hub/staff/:memberId/earnings', 'GET sbg/hub/floor-log', 'GET sbg/hub/me'])('%s is for a hub', (route) => {
    expect(door(route)).toMatchObject({ open: false, roles: ['mdp'] });
  });

  /** 2026-12-14 — what a hub was paid: its owner's alone; staff and its people are refused by name inside (hub-space.controller.ts). */
  it.each(['GET sbg/mdps/:id/earnings', 'GET sbg/mdps/:id/earnings/lines'])('%s is for a hub', (route) => {
    expect(door(route)).toMatchObject({ open: false, roles: ['mdp'] });
  });

  /**
   * 2026-12-09 — a hub's wall screens (weakness A2): paired, listed and taken off by its owner and supervisors — staff pass the role
   * check and are refused by name inside (wall-screen.controller.ts); the board read by a paired screen, the guard letting that
   * screen through no other door (for-the-wall.ts). A screen opens its session with no sign-in, counted; and, 2026-12-24, shows its
   * code, asks after it and reads a business's board with its key the same way (tv.controller.ts).
   */
  it.each(['GET sbg/hub/wall-screens', 'POST sbg/hub/wall-screens', 'POST sbg/hub/wall-screens/:screenId/remove', 'PUT sbg/hub/wall-screens/reload-hour', 'PUT sbg/hub/wall-screens/:screenId/through', 'GET sbg/wall-screens/board', 'GET sbg/mdps/:id/bag-tags'])('%s is for a hub', (route) => {
    expect(door(route)).toMatchObject({ open: false, roles: ['mdp'] });
  });
  it.each(['POST sbg/wall-screens/session', 'POST sbg/tv/ask', 'POST sbg/tv/collect', 'POST sbg/tv/board', 'POST sbg/tv/shop-board'])('%s needs no sign-in', (route) => {
    expect(door(route)).toMatchObject({ open: true });
  });

  /**
   * 2026-12-26 — a computer connected from the phone: it asks for its code and after it with no sign-in, counted. What a phone says
   * about it is for whoever is signed in there; whose computer it may be is the service's own question (computer-link.service.ts).
   */
  it.each(['POST sbg/computers/ask', 'POST sbg/computers/collect'])('%s needs no sign-in', (route) => {
    expect(door(route)).toMatchObject({ open: true });
  });
  it.each(['POST sbg/computers/look', 'POST sbg/computers/connect', 'POST sbg/computers/disconnect'])('%s asks for a sign-in', (route) => {
    expect(door(route)).toMatchObject({ open: false });
  });

  /** 2026-12-26 — a form begun in a business and not sent yet: its person's; staff pass the role check and are refused by name inside (requireMember). */
  it.each(['GET sbg/business/me/begun/:kind', 'PUT sbg/business/me/begun/:kind', 'DELETE sbg/business/me/begun/:kind'])('%s is for a business', (route) => {
    expect(door(route)).toMatchObject({ open: false, roles: ['business'] });
  });

  /** 2026-12-26 — the same in a fleet's office, and where its drivers are now: its own people's, and staff refused by the table and by name inside. */
  it.each(['GET sbg/fleet/me/begun/:kind', 'PUT sbg/fleet/me/begun/:kind', 'DELETE sbg/fleet/me/begun/:kind', 'GET sbg/fleet/managers/:did/live-map'])('%s is for a fleet’s office', (route) => {
    expect(door(route)).toMatchObject({ open: false, roles: ['fleet_manager'] });
  });
  it('the trip a driver shares with their office is the driver’s own to share', () => {
    expect(door('PUT sbg/fleet/drivers/:did/trip-link')).toMatchObject({ open: false, roles: ['driver'] });
  });

  /** 2026-12-24 — a shop's screens: its owner's; staff pass the role check and are refused by name inside (ownerShopOf), the shop's people at work by the guard. */
  it.each(['GET sbg/shop/screens', 'POST sbg/shop/screens', 'POST sbg/shop/screens/:screenId/remove', 'PUT sbg/shop/screens/:screenId/through'])('%s is for a shop', (route) => {
    expect(door(route)).toMatchObject({ open: false, roles: ['agent'] });
  });

  /** 2026-12-24 — a business's screens: its own people's; staff pass the role check and are refused by name inside (requireMember). */
  it.each(['GET sbg/business/me/screens', 'POST sbg/business/me/screens', 'PUT sbg/business/me/screens/:screenId', 'POST sbg/business/me/screens/:screenId/remove'])('%s is for a business', (route) => {
    expect(door(route)).toMatchObject({ open: false, roles: ['business'] });
  });

  /** 2026-12-08 — a load-out list (hub plan part 5): read and confirmed by the driver it is for, and by nobody else's sign-in. */
  it.each(['GET sbg/load-outs/mine', 'POST sbg/load-outs/:loadOutId/confirm'])('%s is for a driver', (route) => {
    expect(door(route)).toMatchObject({ open: false, roles: ['driver'] });
  });

  /** A shop's fee is the least it is paid: the same — staff refused by name inside. */
  it('PATCH sbg/agents/:did/pricing is for a shop', () => {
    expect(door('PATCH sbg/agents/:did/pricing')).toMatchObject({ open: false, roles: ['agent', 'operator'] });
  });

  /**
   * A bag in somebody's hands: the trades that handle bags. A store, a business, a fleet's office never hold one. 2026-12-09 (S9) —
   * nor staff, who pass the role check and are refused by name inside: a counter's bags are its own people's work.
   */
  it.each(['POST sbg/totes/:code/assign', 'POST sbg/totes/:code/fill', 'POST sbg/totes/:code/release'])('%s is for a shop or a hub', (route) => {
    expect(door(route)).toMatchObject({ open: false, roles: ['agent', 'mdp', 'operator'] });
  });

  it('a bag is loaded by a shop, a hub or the driver taking it', () => {
    expect(door('POST sbg/totes/:code/load')).toMatchObject({ open: false, roles: ['agent', 'mdp', 'driver', 'operator'] });
  });

  /** A load on a van, and an offer made to one driver. */
  it.each(['POST sbg/dispatch/freight/:id/pickup', 'POST sbg/dispatch/freight/:id/deliver', 'POST sbg/dispatch/freight/:id/delivery-failed', 'POST sbg/dispatch/freight/:id/temperature', 'POST sbg/dispatch/offers/:id/claim', 'POST sbg/dispatch/offers/:id/ignore'])(
    '%s is for a driver, and staff standing in',
    (route) => {
      expect(door(route)).toMatchObject({ open: false, roles: ['driver', 'operator'] });
    },
  );

  it('a vehicle is registered by a fleet’s office or by staff; a parcel is rated at a shop’s counter; a store’s checkout by a store', () => {
    expect(door('POST sbg/vehicles')).toMatchObject({ open: false, roles: ['fleet_manager', 'operator'] });
    expect(door('POST sbg/parcels/:id/rate')).toMatchObject({ open: false, roles: ['agent', 'operator'] });
    expect(door('POST sbg/vendors/:id/checkout')).toMatchObject({ open: false, scopes: ['vendor:manage:self'] });
  });

  it('a sum that names nobody is for anybody signed in — and says so, where it used to say nothing', () => {
    expect(door('POST sbg/departures/:departureId/quote')).toMatchObject({ open: false, signedIn: true, labelled: true });
  });

  /** READS. Facts about the network that belong to no one party: for anybody signed in — written down, not left blank. */
  it.each(['GET sbg/module-info', 'GET sbg/presence', 'GET sbg/presence/:jurisdiction', 'GET sbg/border-rules', 'GET sbg/pricing/near', 'GET sbg/agents/:did/rating', 'GET sbg/departures', 'GET sbg/route-constraints', 'GET sbg/route-constraints/route'])(
    '%s is for anybody signed in, and says so',
    (route) => {
      expect(door(route)).toMatchObject({ open: false, signedIn: true, labelled: true });
      expect(door(route)?.roles).toBeUndefined();
    },
  );

  /** Every shop and every hub: anybody signed in is answered — with a card. The rest is kept for staff inside. */
  it.each(['GET sbg/agents', 'GET sbg/mdps'])('%s answers anybody signed in (what each is handed is decided inside)', (route) => {
    expect(door(route)).toMatchObject({ open: false, signedIn: true, labelled: true });
  });

  /** The network's own working lists. */
  // The corridor drivers' badges among them: a badge on that list is what a counter hands parcels to (corridor-authority.spec.ts).
  it.each(['GET sbg/vendors', 'GET sbg/vendors/:id/desk', 'GET sbg/pricing', 'GET sbg/heatmap', 'GET sbg/dispatch/freight', 'GET sbg/drivers'])('%s is read by network staff', (route) => {
    expect(door(route)).toMatchObject({ open: false, roles: ['operator'] });
  });

  /** 2026-12-09 — a shop or a hub stopped by staff, let work again, and who did it: staff alone (the owner's S3). */
  it.each(['POST sbg/agents/:did/stop', 'POST sbg/agents/:did/work-again', 'GET sbg/agents/:did/staff-history', 'POST sbg/mdps/:id/stop', 'POST sbg/mdps/:id/work-again', 'GET sbg/mdps/:id/staff-history', 'GET sbg/hub-stops', 'POST sbg/agents/:did/name/refuse', 'POST sbg/mdps/:id/name/refuse', 'GET sbg/address-changes', 'POST sbg/agents/:did/address-seen', 'POST sbg/mdps/:id/address-seen', 'POST sbg/agents/:did/ask-pin', 'POST sbg/mdps/:id/ask-pin'])('%s is for network staff alone — those who vet places', (route) => {
    expect(door(route)).toMatchObject({ open: false, roles: ['operator'] });
    expect(STAFF_AREAS[route]).toBe('vetting');
  });

  /** 2026-12-09 — one vehicle out of service by staff's order, back in service, and who did it: staff alone, those who vet (w2-fleet 1). */
  it.each(['POST sbg/vehicles/:id/out-of-service', 'POST sbg/vehicles/:id/back-in-service', 'GET sbg/vehicles/:id/staff-history'])('%s is for network staff alone — those who vet', (route) => {
    expect(door(route)).toMatchObject({ open: false, roles: ['operator'] });
    expect(STAFF_AREAS[route]).toBe('vetting');
  });

  /** 2026-12-09 — a closed fleet's money held, and its final settlement by hand (proposed, approved, declined): staff who keep the money alone. */
  it.each(['GET sbg/closed-fleets/held', 'POST sbg/closed-fleets/:did/final-settlement', 'POST sbg/closed-fleets/:did/final-settlement/approve', 'POST sbg/closed-fleets/:did/final-settlement/decline'])('%s is for network staff alone — those who keep the money', (route) => {
    expect(door(route)).toMatchObject({ open: false, roles: ['operator'] });
    expect(STAFF_AREAS[route]).toBe('money');
  });

  /** 2026-12-09 — a fleet's vehicles as staff read them (w2-fleet 1), and a company's logins taken away by page (w2-fleet 4): staff alone. */
  it.each(['GET sbg/fleet/managers/:did/vehicles', 'GET sbg/entities/:entityId/admins/taken-away'])('%s is read by network staff alone', (route) => {
    expect(door(route)).toMatchObject({ open: false, roles: ['operator'] });
  });

  it('a parcel is looked up at a shop’s counter or by the support desk; a bag by the trades that handle bags; the bags at a hub by a hub', () => {
    expect(door('GET sbg/parcels/:id')).toMatchObject({ open: false, roles: ['agent', 'operator'] });
    expect(door('GET sbg/totes/:code')).toMatchObject({ open: false, roles: ['agent', 'mdp', 'driver', 'operator'] });
    expect(door('GET sbg/totes')).toMatchObject({ open: false, roles: ['mdp', 'operator'] });
  });

  it('a store’s record and the journey of its parcel are for a store; the shifts for a fleet’s office or staff', () => {
    expect(door('GET sbg/vendors/:id')).toMatchObject({ open: false, scopes: ['vendor:manage:self'] });
    expect(door('GET sbg/parcels/:id/route')).toMatchObject({ open: false, scopes: ['vendor:manage:self'] });
    expect(door('GET sbg/fleet/assignments')).toMatchObject({ open: false, roles: ['fleet_manager', 'operator'] });
  });

  /**
   * 2026-11-02 — MESSAGES IN THE CAR (the owner: "we start with 2"). Turned on and off in the Driver app's Settings, by a
   * driver (staff pass the role check and are refused by name inside). The car's own doors are open to the sign-in guard
   * and taken instead by the guard that reads a car key — and nothing else — each counting the calls of each key.
   */
  it('messages in the car: turned on and off by a driver; the car’s own doors open only to a car key, each one counted', () => {
    for (const route of ['POST sbg/account/car', 'POST sbg/account/car/on', 'POST sbg/account/car/off']) expect(door(route)).toMatchObject({ open: false, roles: ['driver'] });
    const carDoors = doorsOf(CarController);
    expect(carDoors.map((d) => d.route).sort()).toEqual(['GET sbg/car/chats/:conversationId', 'POST sbg/car/chats/:conversationId/read', 'POST sbg/car/chats/:conversationId/reply', 'POST sbg/car/token']);
    for (const d of carDoors) expect(d).toMatchObject({ open: true, labelled: false });
    const proto = CarController.prototype as unknown as Record<string, object>;
    for (const name of ['token', 'chat', 'reply', 'read']) {
      // The car key first, then its limit: the limit spends the key the first guard found.
      expect([name, Reflect.getMetadata(GUARDS_METADATA, proto[name])]).toEqual([name, [CarKeyGuard, RateLimitGuard]]);
      expect(Reflect.getMetadata(RATE_LIMIT_KEY, proto[name])).toEqual(expect.objectContaining({ limit: expect.any(Number), windowSec: expect.any(Number) }));
    }
  });

  it('riding for yourself is asked about, and chosen, by the driver alone', () => {
    expect(door('GET sbg/drivers/:did/ride-alone')).toMatchObject({ open: false, roles: ['driver'] });
    expect(door('POST sbg/drivers/:did/ride-alone')).toMatchObject({ open: false, roles: ['driver'] });
  });

  it('a card a driver sent is opened by a fleet’s office (staff open it by the media door they already have); it is refused by an office or by staff', () => {
    expect(door('GET sbg/fleet/drivers/:did/licence-card/:mediaId')).toMatchObject({ open: false, roles: ['fleet_manager'] });
    expect(door('POST sbg/fleet/drivers/:did/licence-renewal/refuse')).toMatchObject({ open: false, roles: ['fleet_manager', 'operator'] });
  });

  /**
   * THE ROUTES THAT ASK WHOSE IT IS, INSIDE. Each already refuses everybody but the owner (and staff standing in). The
   * trade written here is the one that check admits: a mistake in the check is then a shop reaching another shop's
   * route, never a store or a shopper reaching it.
   */
  const OWN: Array<[string, Partial<Door>, string[]]> = [
    [
      'a shop’s own: the shop, or staff standing in',
      { roles: ['agent', 'operator'] },
      [
        'POST sbg/agents/:did/submit-kyc',
        'POST sbg/agents/:did/ping',
        'POST sbg/agents/:did/availability',
        'POST sbg/agents/:did/hours',
        'POST sbg/agents/:did/open-longer',
        'POST sbg/agents/:did/shelf',
        'POST sbg/agents/:did/location',
        'POST sbg/agents/:did/address',
        'POST sbg/agents/:did/shopfront',
        'POST sbg/agents/:did/name',
        'GET sbg/agents/:did/shelf',
        'GET sbg/agents/:did',
        'GET sbg/agents/:did/can-transact',
        'POST sbg/agents/:did/top-up',
        'GET sbg/agents/:did/funding',
        'POST sbg/agents/:did/receive-bag',
        'POST sbg/agents/:did/totes',
        'POST sbg/consignments/:code/deposit',
        'GET sbg/consignments',
      ],
    ],
    [
      'a store’s own: the store',
      { scopes: ['vendor:manage:self'] },
      [
        'POST sbg/vendors/:id/secret/rotate',
      ],
    ],
    [
      'a fleet’s own: its office, or staff standing in',
      { roles: ['fleet_manager', 'operator'] },
      [
        'GET sbg/fleet/managers/:did/dispatch',
        'POST sbg/fleet/managers/:did/dispatch',
        'POST sbg/fleet/managers/:did/submit-kyc',
        'POST sbg/vehicles/:id/documents',
        'POST sbg/vehicles/:id/retire',
        'POST sbg/fleet/managers/:did/offers',
        'GET sbg/fleet/managers/:did/offers',
        'POST sbg/fleet/managers/:did/offers/:offerId/withdraw',
        'POST sbg/fleet/managers/:did/drivers/:driverDid/remove',
        'GET sbg/fleet/managers/:did/papers',
        'POST sbg/fleet/managers/:did/departures',
        'GET sbg/fleet/managers/:did/departures',
        'POST sbg/fleet/managers/:did/departures/:departureId/own-loads',
        'POST sbg/fleet/managers/:did/departures/:departureId/vehicle',
        'POST sbg/fleet/managers/:did/departures/:departureId/status',
        'POST sbg/fleet/managers/:did/departures/:departureId/driver',
        'POST sbg/fleet/managers/:did/departures/:departureId/bookings/:bookingId/claim/answer',
        'POST sbg/fleet/managers/:did/departures/:departureId/bookings/:bookingId/waive-waiting',
      ],
    ],
    [
      'a driver’s own: the driver, or staff standing in',
      { roles: ['driver', 'operator'] },
      [
        'GET sbg/drivers/:did/fleet-offers',
        'POST sbg/fleet/drivers/:did/rest/tell-me',
        'POST sbg/fleet/drivers/:did/ping',
        'POST sbg/fleet/drivers/:did/start-session',
        'POST sbg/fleet/drivers/:did/leg',
        'POST sbg/fleet/drivers/:did/leg/done',
        'POST sbg/fleet/drivers/:did/derived-leg',
        'POST sbg/fleet/drivers/:did/area',
        'POST sbg/fleet/drivers/:did/snooze',
        'POST sbg/fleet/drivers/:did/resume',
        'POST sbg/fleet/drivers/:did/suggest-nearby',
        'POST sbg/fleet/drivers/:did/end-session',
        'POST sbg/fleet/drivers/:did/min-earn',
        'POST sbg/fleet/drivers/:did/suggest-work',
        'POST sbg/fleet/drivers/:did/locate',
        // 2026-11-05 — parcels taken on ahead, and let go (pre-drop-off).
        'POST sbg/fleet/drivers/:did/ahead',
        'POST sbg/fleet/drivers/:did/ahead/:promiseId/let-go',
      ],
    ],
    [
      'a driver’s own answer: the driver',
      { roles: ['driver'] },
      [
        'POST sbg/drivers/:did/fleet-offers/:offerId/accept',
        'POST sbg/drivers/:did/fleet-offers/:offerId/decline',
      ],
    ],
    [
      'a driver’s record and shift: the driver, their fleet’s office, or staff',
      { roles: ['driver', 'fleet_manager', 'operator'] },
      [
        'GET sbg/fleet/drivers/:did',
        'GET sbg/fleet/drivers/:did/hours',
        'GET sbg/fleet/drivers/:did/departures',
        'POST sbg/fleet/drivers/:did/submit-kyc',
        'POST sbg/fleet/drivers/:did/uncouple',
        'GET sbg/fleet/drivers/:did/vehicles',
        'GET sbg/fleet/drivers/:did/legs',
        'GET sbg/fleet/drivers/:did/session',
        'POST sbg/fleet/drivers/:did/assign-corridor',
        'GET sbg/fleet/drivers/:did/offers',
        'GET sbg/fleet/drivers/:did/claims',
      ],
    ],
    [
      'a party’s own, and parties are of several trades: anybody signed in, and the route asks whose it is',
      { signedIn: true, labelled: true },
      [
        'POST sbg/account/move-requests/stop',
        'GET sbg/account/me',
        'PATCH sbg/account/profile',
        'POST sbg/account/pin/change',
        'POST sbg/account/pin-devices',
        'POST sbg/account/pin-devices/forget-others',
        'POST sbg/account/pin-devices/forget-this',
        'POST sbg/account/email',
        'POST sbg/account/password',
        'POST sbg/account/phone/change',
        'POST sbg/account/phone/old/block',
        'GET sbg/conversations',
        'POST sbg/conversations',
        'POST sbg/conversations/:id/voice',
        'GET sbg/conversations/:id/voice/:voiceId',
        'POST sbg/conversations/:id/share',
        'POST sbg/conversations/:id/dispute-reports',
        'GET sbg/conversations/:id/messages',
        'POST sbg/conversations/:id/messages',
        'POST sbg/conversations/:id/proposals',
        'POST sbg/conversations/:id/proposals/:proposalId/accept',
        'POST sbg/conversations/:id/proposals/:proposalId/decline',
        'POST sbg/conversations/:id/settlements',
        'POST sbg/conversations/:id/messages/:seq/agree',
        'POST sbg/conversations/:id/read',
        'POST sbg/conversations/:id/block',
        'POST sbg/conversations/:id/unblock',
        'POST sbg/conversations/:id/messages/:seq/report',
        'GET sbg/consignment-notes/:docId/links',
        'POST sbg/consignment-notes/:docId/links',
        'POST sbg/consignment-notes/:docId/links/:linkId/cancel',
        'POST sbg/account/id-disputes/own-id',
        'POST sbg/media',
        'GET sbg/media',
        'GET sbg/media/:id',
        'DELETE sbg/media/:id',
        'PATCH sbg/dispatch/freight/:id/instructions',
        'POST sbg/dispatch/freight/:id/rate',
        'GET sbg/departures/:departureId/bookings/:bookingId/consignment-note',
        'GET sbg/departures/:departureId/bookings/:bookingId/consignment-note.html',
        'GET sbg/dispatch/freight/:id/proposals',
        'POST sbg/dispatch/proposals/:id/accept',
        'POST sbg/dispatch/proposals/:id/decline',
        'POST sbg/dispatch/freight/:id/cancel',
        'POST sbg/dispatch/freight/:id/claim',
        'GET sbg/dispatch/freight/:id/consignment-note',
        'GET sbg/dispatch/freight/:id/consignment-note.html',
        'GET sbg/dispatch/freight/:id/photos/:mediaId',
        'GET sbg/consignment-notes/:docId/bundle.zip',
        'GET sbg/consignment-notes/:docId',
        'GET sbg/consignment-notes/:docId/copies/:seq',
        'GET sbg/consignment-notes/:docId/copies/:seq/print.html',
        'GET sbg/quotes/:quoteId',
        'POST sbg/quotes/:quoteId/status',
        'POST sbg/quotes/:quoteId/agree',
        'POST sbg/quotes/:quoteId/proforma',
        'GET sbg/quotes/:quoteId/proforma',
        'GET sbg/dispatch/freight/:id/quote',
        'POST sbg/dispatch/freight/:id/quote',
        'GET sbg/departures/:departureId/bookings/:bookingId/quote',
        'POST sbg/departures/:departureId/bookings/:bookingId/quote',
      ],
    ],
  ];
  it.each(OWN.flatMap(([whose, label, routes]) => routes.map((route) => [route, whose, label] as const)))('%s — %s', (route, _whose, label) => {
    expect(door(route)).toMatchObject({ open: false, ...label });
  });

  // 2026-12-09 — one fewer: `vehicles/:id/ground` gave way to staff's out-of-service order, staff's alone (w2-fleet 1, above);
  // and the shop's and the hub's own rename (P3) — 124; and the shop's own address, placed again when it changes (w6-hub round 2) — 125; and a driver’s road said done, at its end (2026-12-22) — 126.
  it('…and that is 129 of them, none listed twice', () => {
    const listed = OWN.flatMap(([, , routes]) => routes);
    expect(listed).toHaveLength(129);
    expect(new Set(listed).size).toBe(listed.length);
  });

  /**
   * THE LAST ONES: no shared check to read once, so each was read on its own. Five of them answered more than the
   * caller's (pudo.service.spec.ts, "the last routes with nothing written on the door").
   */
  const LAST: Array<[string, Partial<Door>, string[]]> = [
    [
      'a shop acting at its own counter: the shop, or staff standing in',
      { roles: ['agent', 'operator'] },
      [
        'POST sbg/agents/:did/bag-bays',
        'GET sbg/agents/:did/bag-plan',
        'POST sbg/agents/:did/totes/:code/fill',
        'POST sbg/agents/:did/totes/:code/seal',
        'POST sbg/parcels/accept',
        'POST sbg/parcels/book-freight',
        'POST sbg/parcels/handover',
        'POST sbg/parcels/:id/arrive',
        'POST sbg/parcels/:id/pickup',
        'POST sbg/parcels/:id/void',
        'POST sbg/parcels/:id/intake',
        'POST sbg/parcels/:id/shelve',
        'POST sbg/parcels/collect',
        'POST sbg/parcels/:id/collect-confirm',
        'POST sbg/parcels/:id/dispute',
        'POST sbg/drivers/:did/rate',
        'POST sbg/consignments',
      ],
    ],
    [
      'an open list with an outside view, or the caller’s own whatever their trade: anybody signed in',
      { signedIn: true, labelled: true },
      [
        'GET sbg/corridors',
        'GET sbg/fleet/managers',
        'GET sbg/fleet/managers/:did',
        'GET sbg/vehicles',
        'GET sbg/vehicles/:id',
        'GET sbg/departures/mine',
        'POST sbg/departures/:departureId/book',
        'POST sbg/departures/:departureId/bookings/:bookingId/cancel',
        'POST sbg/departures/:departureId/bookings/:bookingId/delivered',
        'POST sbg/departures/:departureId/bookings/:bookingId/secured',
        'POST sbg/departures/:departureId/bookings/:bookingId/claim',
        'POST sbg/departures/:departureId/bookings/:bookingId/arrived',
        'POST sbg/departures/:departureId/bookings/:bookingId/free-to-go',
        'POST sbg/dispatch/freight',
        'GET sbg/dispatch/board',
        'GET sbg/dispatch/posted',
        'GET sbg/consignment-notes',
        'GET sbg/consignment-notes/export',
        'GET sbg/consignment-notes/bundle.zip',
        'GET sbg/consignment-notes/destination',
        'POST sbg/consignment-notes/destination',
        'DELETE sbg/consignment-notes/destination',
        'GET sbg/consignment-notes/destination/secret',
        'POST sbg/consignment-notes/destination/test',
        'GET sbg/consignment-notes/deliveries',
      ],
    ],
    [
      // The user, 2026-10-15: "only drivers can do what drivers can do". Staff pass the door and are refused inside.
      'what is on the road — reported, confirmed, refuted: a driver, from their own sign-in',
      { roles: ['driver'] },
      [
        'POST sbg/route-constraints',
        'POST sbg/route-constraints/:id/confirm',
        'POST sbg/route-constraints/:id/refute',
      ],
    ],
    [
      'a store setting up its own account: the store',
      { scopes: ['vendor:manage:self'] },
      [
        'POST sbg/vendors/:id/account',
      ],
    ],
    [
      'a vehicle’s rate: its fleet’s office, the driver on shift with it, or staff',
      { roles: ['fleet_manager', 'driver', 'operator'] },
      [
        'PATCH sbg/vehicles/:id/pricing',
      ],
    ],
    [
      'a fleet office’s working tools: the office, or staff',
      { roles: ['fleet_manager', 'operator'] },
      [
        'GET sbg/fleet/drivers',
        'POST sbg/fleet/drivers/:did/licence',
        'POST sbg/fleet/drivers/:did/vehicle-for-today',
        'GET sbg/fleet/dashboard',
      ],
    ],
    [
      'a fleet sending its own papers: its office, never staff for it',
      { roles: ['fleet_manager'] },
      [
        'POST sbg/fleet/managers/:did/papers/send',
      ],
    ],
    [
      'a driver sending their own licence: the driver, never staff or their fleet’s office for them',
      { roles: ['driver'] },
      [
        'POST sbg/fleet/drivers/:did/licence-renewal',
      ],
    ],
    [
      'from the cab — a load handed back, a price named for one: a driver, or staff standing in',
      { roles: ['driver', 'operator'] },
      [
        'POST sbg/dispatch/freight/:id/hand-back',
        'POST sbg/dispatch/freight/:id/proposals',
        'POST sbg/dispatch/proposals/:id/withdraw',
      ],
    ],
    [
      'the parcel list: a shop, a hub, or staff',
      { roles: ['agent', 'mdp', 'operator'] },
      [
        'GET sbg/parcels',
      ],
    ],
  ];
  it.each(LAST.flatMap(([whose, label, routes]) => routes.map((route) => [route, whose, label] as const)))('%s — %s', (route, _whose, label) => {
    expect(door(route)).toMatchObject({ open: false, ...label });
  });

  it('…and that is the last 57, none listed twice', () => {
    const listed = LAST.flatMap(([, , routes]) => routes);
    expect(listed).toHaveLength(57);
    expect(new Set(listed).size).toBe(listed.length);
  });

  /**
   * THE COUNT THAT IS LEFT, over every controller above. Every route that changes something and still has no policy
   * written on it — held exactly, not as a ceiling: a count of "no more than" passes on the day this stops reading
   * the doors and finds none. So writing a label on one more means lowering the number below, in the same change. The number may only go DOWN: a new route with nothing written on it
   * fails this, and so does taking a label off.
   */
  it('the reading can tell a door with nothing written on it from one that has', () => {
    // Every route is public, or has something written: so the two kinds below are all of them, and both exist.
    const written = all.filter((d) => d.labelled);
    const open = all.filter((d) => d.open);
    expect(written.length).toBeGreaterThan(400);
    expect(open.length).toBeGreaterThan(40);
    expect(open.some((d) => !d.labelled)).toBe(true); // a public route with no role: "labelled" is not always true
    expect(written.length + open.filter((d) => !d.labelled).length).toBe(all.length);
  });

  it('no route that changes something has nothing written on its door', () => {
    const unwritten = all.filter((d) => !d.open && !d.labelled && !d.route.startsWith('GET ')).map((d) => d.route);
    expect(unwritten).toEqual([]);
    expect(unwritten.length).toBe(UNWRITTEN_CHANGES);
  });
  it('…and no route that reads something', () => {
    const unwritten = all.filter((d) => !d.open && !d.labelled && d.route.startsWith('GET ')).map((d) => d.route);
    expect(unwritten).toEqual([]);
    expect(unwritten.length).toBe(UNWRITTEN_READS);
  });
});

/**
 * Counted 2026-10-11, over all eight controllers: after the twenty-four, the twenty-two reads, the 123 that ask
 * whose it is, and the last 57. None is left, and none may be added: a new route says who it is for.
 */
const UNWRITTEN_CHANGES = 0;
const UNWRITTEN_READS = 0;
