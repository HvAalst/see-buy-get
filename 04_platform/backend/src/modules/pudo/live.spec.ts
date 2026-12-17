import 'reflect-metadata';
import { CallHandler, Controller, ExecutionContext, Get, Post } from '@nestjs/common';
import { lastValueFrom, of, throwError } from 'rxjs';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { STAFF_AREAS } from '../../foundation/auth/staff-areas.table';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { HUB_KINDS, LIVE_GAP_MS, LIVE_TOPICS, LiveListener, LiveSaid, LiveService, LiveTopic } from './live.service';
import { HUB_LIVE_WRITES, LiveInterceptor, QUIET_WRITES } from './live.interceptor';
import type { MdpService } from './mdp.service';
import type { ToteService } from './tote.service';
import { listenerOf } from './live.controller';
import { FleetHookService } from './fleet-hooks.service';
import { NotificationService } from './notification.service';
import { OutboxPushSender } from './push-sender';
import type { DepartureService } from './departure.service';
import type { DispatchService } from './dispatch.service';
import type { DriverService } from './driver.service';
import type { FleetManagerService } from './fleet-manager.service';
import type { FleetPlanService } from './fleet-plan.service';
import type { FleetService } from './fleet.service';
import type { VehicleBreakdownService } from './vehicle-breakdown.service';
import type { VehicleService } from './vehicle.service';

/**
 * ONE LIVE VIEW (the user, 2026-10-25: "Console and fleet offices"). The console and a fleet office are told the moment
 * something they show may have changed — by name only, each fleet only of its own, at most once every LIVE_GAP_MS.
 */

function heard(live: LiveService, who: LiveListener): { got: LiveTopic[][]; close: () => void } {
  const got: LiveTopic[][] = [];
  const close = live.open(who, (topics) => got.push(topics));
  return { got, close };
}

const CONSOLE: LiveListener = { kind: 'console' };
const fleet = (fleetDid: string): LiveListener => ({ kind: 'fleet', fleetDid });

describe('the live view: who is told what', () => {
  it('tells the console of a change, and each fleet office only of its own', () => {
    const live = new LiveService();
    const desk = heard(live, CONSOLE);
    const kilima = heard(live, fleet('did:glos:kilima'));
    const pwani = heard(live, fleet('did:glos:pwani'));

    live.toConsole('changed');
    expect(desk.got).toEqual([['changed']]);
    expect(kilima.got).toEqual([]);
    expect(pwani.got).toEqual([]);

    live.toFleet('did:glos:kilima', 'orders');
    expect(kilima.got).toEqual([['orders']]);
    expect(pwani.got).toEqual([]);
    expect(desk.got).toHaveLength(1);

    // A notice in a fleet's bell is kept under the fleet's own did: that office hears it.
    live.toOwner('did:glos:pwani');
    expect(pwani.got).toEqual([['bell']]);
    expect(kilima.got).toHaveLength(1);

    // Nobody named, nobody told.
    live.toFleet(undefined, 'orders');
    live.toOwner(undefined);
    expect([desk.got.length, kilima.got.length, pwani.got.length]).toEqual([1, 1, 1]);
    expect(live.count()).toEqual({ console: 1, fleets: 2, partners: 0, hubs: 0 });
  });

  it('says at once what changes after a quiet while, and gathers what changes in between into one message', () => {
    jest.useFakeTimers();
    try {
      jest.setSystemTime(1_000_000);
      const live = new LiveService();
      const office = heard(live, fleet('did:glos:kilima'));

      live.toFleet('did:glos:kilima', 'orders');
      expect(office.got).toEqual([['orders']]); // the first goes at once

      live.toFleet('did:glos:kilima', 'map');
      live.toFleet('did:glos:kilima', 'plan');
      live.toFleet('did:glos:kilima', 'map');
      expect(office.got).toHaveLength(1); // inside the gap: waiting
      jest.advanceTimersByTime(LIVE_GAP_MS - 1);
      expect(office.got).toHaveLength(1);
      jest.advanceTimersByTime(1);
      expect(office.got).toEqual([['orders'], ['map', 'plan']]); // one message, each name once

      // After a quiet while the next goes at once again.
      jest.advanceTimersByTime(5 * LIVE_GAP_MS);
      live.toOwner('did:glos:kilima');
      expect(office.got).toEqual([['orders'], ['map', 'plan'], ['bell']]);
    } finally {
      jest.useRealTimers();
    }
  });

  it('stops telling a screen that closed — even one with a message due — and one that fails holds up nobody', () => {
    jest.useFakeTimers();
    try {
      jest.setSystemTime(2_000_000);
      const live = new LiveService();
      const gone = heard(live, CONSOLE);
      live.toConsole('changed');
      live.toConsole('changed'); // due after the gap
      gone.close();
      jest.advanceTimersByTime(LIVE_GAP_MS * 2);
      expect(gone.got).toEqual([['changed']]);

      live.open(CONSOLE, () => {
        throw new Error('the connection went away mid-message');
      });
      const still = heard(live, CONSOLE);
      live.toConsole('changed');
      expect(still.got).toEqual([['changed']]);
      expect(live.count()).toEqual({ console: 2, fleets: 0, partners: 0, hubs: 0 });
    } finally {
      jest.useRealTimers();
    }
  });

  it('hears every event the network publishes — except a phone saying where it is — until it stops', async () => {
    const bus = new EventBus();
    const live = new LiveService(bus);
    live.onModuleInit();
    const desk = heard(live, CONSOLE);
    await bus.publish(GlosEvent.Pudo.DriverMoved, { driverDid: 'did:glos:amos', location: { lat: -1.28, lng: 36.82 } });
    expect(desk.got).toEqual([]);
    await bus.publish(GlosEvent.Pudo.OrderPlaced, { freightId: 'frt_1' });
    expect(desk.got).toEqual([['changed']]);
    live.onModuleDestroy();
    const after = heard(live, CONSOLE);
    await bus.publish(GlosEvent.Pudo.OrderPlaced, { freightId: 'frt_2' });
    expect(after.got).toEqual([]);
  });

  it('2026-12-07: a fleet stopped by SeeBuyGet staff, or let work again, has its own office read everything again — no other fleet’s (the review of W5)', async () => {
    jest.useFakeTimers();
    try {
      jest.setSystemTime(4_000_000);
      const bus = new EventBus();
      const live = new LiveService(bus);
      live.onModuleInit();
      const kilima = heard(live, fleet('did:glos:kilima'));
      const pwani = heard(live, fleet('did:glos:pwani'));
      await bus.publish(GlosEvent.Pudo.FleetStopped, { did: 'did:glos:kilima', company: 'Kilima Logistics', reason: 'Two parcels went missing' });
      expect(kilima.got).toEqual([['changed']]);
      jest.advanceTimersByTime(LIVE_GAP_MS);
      await bus.publish(GlosEvent.Pudo.FleetWorksAgain, { did: 'did:glos:kilima', company: 'Kilima Logistics', reason: 'Both found' });
      expect(kilima.got).toEqual([['changed'], ['changed']]);
      expect(pwani.got).toEqual([]);
      live.onModuleDestroy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('2026-12-07: a fleet’s papers recorded by staff — with a document it sent or without — or one it sent turned down: its own office reads everything again, no other fleet’s (the third review of W5)', async () => {
    jest.useFakeTimers();
    try {
      jest.setSystemTime(5_000_000);
      const bus = new EventBus();
      const live = new LiveService(bus);
      live.onModuleInit();
      const kilima = heard(live, fleet('did:glos:kilima'));
      const pwani = heard(live, fleet('did:glos:pwani'));
      await bus.publish(GlosEvent.Pudo.FleetPapersRecorded, { did: 'did:glos:kilima' });
      expect(kilima.got).toEqual([['changed']]);
      jest.advanceTimersByTime(LIVE_GAP_MS);
      await bus.publish(GlosEvent.Pudo.FleetPaperChecked, { did: 'did:glos:kilima', kind: 'operator_licence', accepted: false, reason: 'The date cannot be read' });
      expect(kilima.got).toEqual([['changed'], ['changed']]);
      expect(pwani.got).toEqual([]);
      live.onModuleDestroy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('listens as the console for staff and our companies’ administrators, as its own fleet for a fleet office, and for nobody else', () => {
    expect(listenerOf({ active: true, role: 'operator' })).toEqual({ kind: 'console' });
    expect(listenerOf({ active: true, role: 'entity_admin', tenant: 'ent_ke' })).toEqual({ kind: 'console', adminOf: 'ent_ke' });
    expect(listenerOf({ active: true, role: 'fleet_manager', did: 'did:glos:kilima', tenant: 'did:glos:kilima' })).toEqual({ kind: 'fleet', fleetDid: 'did:glos:kilima' });
    for (const actor of [
      { active: true, role: 'fleet_manager' }, // no fleet on the sign-in
      { active: true, role: 'driver', tenant: 'did:glos:kilima' }, // its driver: a phone, on push
      { active: true, role: 'business', tenant: 'ent_biz' },
      { active: true, role: 'agent' },
      { active: true, role: 'mdp' }, // a hub's sign-in with no hub on it
      undefined,
    ] as Array<IntrospectionResult | undefined>) {
      expect(() => listenerOf(actor)).toThrow(/console, fleet offices, partners and hubs/);
    }
    // 2026-12-09 — a hub's own sign-in listens as its hub; one of its people too, known by their place there (weakness A).
    expect(listenerOf({ active: true, role: 'mdp', did: 'did:sbg:mdp:juja' })).toEqual({ kind: 'hub', hubDid: 'did:sbg:mdp:juja' });
    expect(listenerOf({ active: true, role: 'mdp', did: 'did:sbg:mdp:juja', revocationKey: 'shopstaff:ssm_otieno' })).toEqual({ kind: 'hub', hubDid: 'did:sbg:mdp:juja', memberId: 'ssm_otieno' });
  });

  it('2026-12-09: a hub’s screens hear only their own hub — the kinds, the hub, the people named by their place — and never the console’s (weakness A)', () => {
    jest.useFakeTimers();
    try {
      jest.setSystemTime(6_000_000);
      const live = new LiveService();
      const got: Array<[LiveTopic[], LiveSaid | undefined]> = [];
      live.open({ kind: 'hub', hubDid: 'did:sbg:mdp:juja', memberId: 'ssm_otieno' }, (topics, said) => got.push([topics, said]));
      const other = heard(live, { kind: 'hub', hubDid: 'did:sbg:mdp:thika' });
      const desk = heard(live, CONSOLE);
      const kilima = heard(live, fleet('did:glos:kilima'));

      live.toHub('did:sbg:mdp:juja', ['floor', 'attention']);
      expect(got).toEqual([[['floor', 'attention'], { hub: 'did:sbg:mdp:juja' }]]);
      // What changes inside the gap goes together, each kind and each person once.
      live.toHub('did:sbg:mdp:juja', ['people'], ['ssm_achieng']);
      live.toHub('did:sbg:mdp:juja', ['people', 'level'], ['ssm_achieng', 'ssm_otieno']);
      live.toOwner('did:sbg:mdp:juja'); // a notice in the hub's bell
      jest.advanceTimersByTime(LIVE_GAP_MS);
      expect(got[1]).toEqual([['people', 'level', 'bell'], { hub: 'did:sbg:mdp:juja', members: ['ssm_achieng', 'ssm_otieno'] }]);
      expect(got).toHaveLength(2);

      // Never another hub's, never the console's, never a fleet's; and the console's "changed" never reaches a hub.
      expect(other.got).toEqual([]);
      expect(desk.got).toEqual([]);
      expect(kilima.got).toEqual([]);
      live.toConsole('changed');
      live.toHub(undefined, ['floor']);
      live.toHub('did:sbg:mdp:juja', []);
      jest.advanceTimersByTime(LIVE_GAP_MS * 2);
      expect(got).toHaveLength(2);
      expect(live.count()).toEqual({ console: 1, fleets: 1, partners: 0, hubs: 2 });
    } finally {
      jest.useRealTimers();
    }
  });

  it('a member of staff’s console hears their own bell and nobody else’s; whose console is open is known by their sign-in (2026-12-05)', () => {
    const live = new LiveService();
    const amina = heard(live, { kind: 'console', staffKey: 'operator:op-amina' });
    const brian = heard(live, { kind: 'console', staffKey: 'operator:op-brian' });
    const setupKey = heard(live, CONSOLE);
    live.toOwner('operator:op-amina');
    expect(amina.got).toEqual([['bell']]);
    expect(brian.got).toEqual([]);
    expect(setupKey.got).toEqual([]);
    expect(live.consoleOpenFor('operator:op-amina')).toBe(true);
    expect(live.consoleOpenFor('operator:op-chloe')).toBe(false);
    amina.close();
    expect(live.consoleOpenFor('operator:op-amina')).toBe(false);
    // Their own sign-in says whose console it is; the setup key's is nobody's.
    expect(listenerOf({ active: true, role: 'operator', revocationKey: 'operator:op-amina' })).toEqual({ kind: 'console', staffKey: 'operator:op-amina' });
    expect(listenerOf({ active: true, role: 'operator', revocationKey: 'setup' })).toEqual({ kind: 'console' });
  });

  it('2026-12-17 (w5): a company’s money changed is told as `payouts` to staff of its country and its own administrators — nobody else', () => {
    const live = new LiveService();
    const kenyan = heard(live, { kind: 'console', staffKey: 'operator:op-amina', countries: ['KE'], roles: ['money'] });
    const dutch = heard(live, { kind: 'console', staffKey: 'operator:op-daan', countries: ['NL'], roles: ['money'] });
    const everywhere = heard(live, { kind: 'console', staffKey: 'operator:op-owner', countries: ['*'], roles: ['support', 'money'] });
    const beforeCountries = heard(live, { kind: 'console', staffKey: 'operator:op-old', roles: ['money'] });
    const keAdmin = heard(live, { kind: 'console', adminOf: 'sbg-ke' });
    const nlAdmin = heard(live, { kind: 'console', adminOf: 'sbg-nl' });
    const noCompany = heard(live, { kind: 'console', adminOf: '' });
    const kilima = heard(live, fleet('did:glos:kilima'));
    const administers = (adminOf: string, entityId: string) => adminOf !== '' && adminOf === entityId;

    live.toMoneyOf({ entityId: 'sbg-ke', country: 'KE' }, administers);
    expect([kenyan.got, everywhere.got, beforeCountries.got, keAdmin.got]).toEqual([[['payouts']], [['payouts']], [['payouts']], [['payouts']]]);
    expect([dutch.got, nlAdmin.got, noCompany.got, kilima.got]).toEqual([[], [], [], []]);
    // A company with no country of its own: only staff of every country.
    const fresh = new LiveService();
    const ke = heard(fresh, { kind: 'console', staffKey: 'operator:op-amina', countries: ['KE'], roles: ['money'] });
    const all = heard(fresh, CONSOLE);
    fresh.toMoneyOf({ entityId: 'sbg-x' }, administers);
    expect([ke.got, all.got]).toEqual([[], [['payouts']]]);
    // Staff of a country sign in saying it.
    expect(listenerOf({ active: true, role: 'operator', revocationKey: 'operator:op-amina', staffCountries: ['KE'] })).toEqual({ kind: 'console', staffKey: 'operator:op-amina', countries: ['KE'] });
  });

  it('2026-12-17 (y6): `payouts` reaches only staff whose roles open the Money screen; the setup key is held to no role', () => {
    const live = new LiveService();
    const money = heard(live, { kind: 'console', staffKey: 'operator:op-amina', countries: ['KE'], roles: ['money'] });
    const support = heard(live, { kind: 'console', staffKey: 'operator:op-sam', countries: ['KE'], roles: ['support', 'vetting', 'admin'] });
    const noRoles = heard(live, { kind: 'console', staffKey: 'operator:op-new', countries: ['KE'] });
    const proofreader = heard(live, { kind: 'console', staffKey: 'operator:op-lang', countries: ['*'], roles: ['languages'] });
    const setupKey = heard(live, CONSOLE);
    live.toMoneyOf({ entityId: 'sbg-ke', country: 'KE' }, () => false);
    expect([money.got, setupKey.got]).toEqual([[['payouts']], [['payouts']]]);
    expect([support.got, noRoles.got, proofreader.got]).toEqual([[], [], []]);
    // Everything else the console hears still reaches them all: a name only, read again through doors that decide.
    live.toConsole('changed');
    expect(support.got).toEqual([['changed']]);
    // A member of staff signs in saying their roles.
    expect(listenerOf({ active: true, role: 'operator', revocationKey: 'operator:op-amina', staffCountries: ['KE'], staffRoles: ['money'] })).toEqual({ kind: 'console', staffKey: 'operator:op-amina', countries: ['KE'], roles: ['money'] });
  });
});

/* A few doors as the application has them, for the interceptor to read the route of. */
@Controller('sbg')
class Doors {
  @Post('fleet/managers/:did/roster')
  roster(): void {}

  @Post('fleet/drivers/:did/locate')
  locate(): void {}

  @Get('fleet/managers/:did/roster')
  read(): void {}
}

function contextOf(method: string, handler: (...args: never[]) => unknown, auth?: Partial<IntrospectionResult>): ExecutionContext {
  return {
    getType: () => 'http',
    switchToHttp: () => ({ getRequest: () => ({ method, auth: auth ? { active: true, ...auth } : undefined }) }),
    getHandler: () => handler,
    getClass: () => Doors,
  } as unknown as ExecutionContext;
}

describe('the live view: a write anybody makes', () => {
  const answered: CallHandler = { handle: () => of({ ok: true }) };
  const refused: CallHandler = { handle: () => throwError(() => new Error('refused')) };

  function setUp() {
    const live = new LiveService();
    return { live, interceptor: new LiveInterceptor(live), desk: heard(live, CONSOLE), kilima: heard(live, fleet('did:glos:kilima')), pwani: heard(live, fleet('did:glos:pwani')) };
  }

  it('once answered, tells the console — and the fleet office of whoever acts for that fleet', async () => {
    const byDriver = setUp();
    await lastValueFrom(byDriver.interceptor.intercept(contextOf('POST', Doors.prototype.roster, { role: 'driver', did: 'did:glos:amos', tenant: 'did:glos:kilima' }), answered));
    expect(byDriver.desk.got).toEqual([['changed']]);
    expect(byDriver.kilima.got).toEqual([['changed']]);
    expect(byDriver.pwani.got).toEqual([]);

    const byOffice = setUp();
    await lastValueFrom(byOffice.interceptor.intercept(contextOf('POST', Doors.prototype.roster, { role: 'fleet_manager', did: 'did:glos:pwani', tenant: 'did:glos:pwani' }), answered));
    expect(byOffice.pwani.got).toEqual([['changed']]);
    expect(byOffice.kilima.got).toEqual([]);

    // Staff, a business, a company's administrator, a courier in no fleet: the console hears; no fleet office does —
    // not even one whose did their sign-in's tenant happens to read: only a fleet's own people act for a fleet.
    for (const auth of [{ role: 'operator' as const }, { role: 'business' as const, tenant: 'did:glos:kilima' }, { role: 'entity_admin' as const, tenant: 'did:glos:pwani' }, { role: 'driver' as const, did: 'did:glos:courier' }, undefined]) {
      const other = setUp();
      await lastValueFrom(other.interceptor.intercept(contextOf('POST', Doors.prototype.roster, auth), answered));
      expect(other.desk.got).toEqual([['changed']]);
      expect([other.kilima.got, other.pwani.got]).toEqual([[], []]);
    }
  });

  it('says nothing for a read, a refused write, or a phone saying where it is', async () => {
    const s = setUp();
    const driver = { role: 'driver' as const, did: 'did:glos:amos', tenant: 'did:glos:kilima' };
    await lastValueFrom(s.interceptor.intercept(contextOf('GET', Doors.prototype.read, driver), answered));
    await lastValueFrom(s.interceptor.intercept(contextOf('POST', Doors.prototype.locate, driver), answered));
    await expect(lastValueFrom(s.interceptor.intercept(contextOf('POST', Doors.prototype.roster, driver), refused))).rejects.toThrow('refused');
    expect([s.desk.got, s.kilima.got]).toEqual([[], []]);
  });

  it('names its quiet writes as routes the application has', () => {
    expect(QUIET_WRITES.length).toBeGreaterThan(0);
    for (const key of QUIET_WRITES) expect(STAFF_AREAS[key]).toBeDefined();
  });
});

/* 2026-12-09 — a few of a hub's doors as the application has them (weakness A). */
@Controller('sbg')
class HubDoors {
  @Post('mdps/:id/sort')
  sortParcel(): void {}

  @Post('totes/:code/take')
  take(): void {}

  @Post('hub/staff/:memberId/role')
  hubRole(): void {}

  @Post('shop-invitations/:memberId/accept')
  accept(): void {}

  @Post('mdps/:id/papers')
  papers(): void {}
}

function hubContextOf(handler: (...args: never[]) => unknown, params: Record<string, string>, auth?: Partial<IntrospectionResult>): ExecutionContext {
  return {
    getType: () => 'http',
    switchToHttp: () => ({ getRequest: () => ({ method: 'POST', params, auth: auth ? { active: true, ...auth } : undefined }) }),
    getHandler: () => handler,
    getClass: () => HubDoors,
  } as unknown as ExecutionContext;
}

describe('the live view: a hub told of its own acts (weakness A)', () => {
  const JUJA = 'did:sbg:mdp:juja';
  const THIKA = 'did:sbg:mdp:thika';
  const mdps = { require: (id: string) => ({ mdp_juja: { did: JUJA }, mdp_thika: { did: THIKA } } as Record<string, { did: string }>)[id] ?? (() => { throw new Error('no such hub'); })() } as unknown as MdpService;
  const totes = { byCodeMaybe: (code: string) => (code === 'BAG-7' ? { locationId: 'mdp_juja' } : code === 'BAG-SHOP' ? { locationId: 'did:sbg:agent:mama' } : undefined) } as unknown as ToteService;
  const answered = (answer: unknown = { ok: true }): CallHandler => ({ handle: () => of(answer) });

  function setUp() {
    const live = new LiveService();
    const said = (who: LiveListener) => {
      const got: Array<[LiveTopic[], LiveSaid | undefined]> = [];
      live.open(who, (topics, s) => got.push([topics, s]));
      return got;
    };
    return { live, interceptor: new LiveInterceptor(live, mdps, totes), juja: said({ kind: 'hub', hubDid: JUJA }), thika: said({ kind: 'hub', hubDid: THIKA }), desk: heard(live, CONSOLE) };
  }

  it('a sort at a hub tells that hub its floor and its list changed, and the console as before — never another hub', async () => {
    const s = setUp();
    await lastValueFrom(s.interceptor.intercept(hubContextOf(HubDoors.prototype.sortParcel, { id: 'mdp_juja' }, { role: 'mdp', did: JUJA, revocationKey: 'shopstaff:ssm_otieno' }), answered()));
    expect(s.juja).toEqual([[['floor', 'attention'], { hub: JUJA }]]);
    expect(s.thika).toEqual([]);
    expect(s.desk.got).toEqual([['changed']]);
    // Staff acting on the hub's floor: the hub in the address is told all the same.
    const t = setUp();
    await lastValueFrom(t.interceptor.intercept(hubContextOf(HubDoors.prototype.sortParcel, { id: 'mdp_thika' }, { role: 'operator' }), answered()));
    expect([t.juja, t.thika.map(([k]) => k)]).toEqual([[], [['floor', 'attention']]]);
    // A hub nobody knows: nobody's to tell.
    const u = setUp();
    await lastValueFrom(u.interceptor.intercept(hubContextOf(HubDoors.prototype.sortParcel, { id: 'mdp_nowhere' }, { role: 'operator' }), answered()));
    expect([u.juja, u.thika]).toEqual([[], []]);
  });

  it('a bag a driver takes tells the hub it stands at; a bag at a shop tells no hub', async () => {
    const s = setUp();
    await lastValueFrom(s.interceptor.intercept(hubContextOf(HubDoors.prototype.take, { code: 'BAG-7' }, { role: 'driver', did: 'did:glos:amos' }), answered()));
    expect(s.juja.map(([k]) => k)).toEqual([['floor', 'attention']]);
    const t = setUp();
    await lastValueFrom(t.interceptor.intercept(hubContextOf(HubDoors.prototype.take, { code: 'BAG-SHOP' }, { role: 'driver', did: 'did:glos:amos' }), answered()));
    expect([t.juja, t.thika]).toEqual([[], []]);
  });

  it('a role changed names the person by their place, to their own hub; an invitation taken up tells the hub it is for', async () => {
    const s = setUp();
    await lastValueFrom(s.interceptor.intercept(hubContextOf(HubDoors.prototype.hubRole, { memberId: 'ssm_achieng' }, { role: 'mdp', did: JUJA }), answered({ memberId: 'ssm_achieng', name: 'Achieng', role: 'clerk' })));
    expect(s.juja).toEqual([[['people'], { hub: JUJA, members: ['ssm_achieng'] }]]);
    expect(s.thika).toEqual([]);
    const t = setUp();
    await lastValueFrom(t.interceptor.intercept(hubContextOf(HubDoors.prototype.accept, { memberId: 'ssm_chebet' }, { role: 'consumer', did: 'did:person:chebet' }), answered({ memberId: 'ssm_chebet', shopDid: THIKA, kind: 'hub' })));
    expect(t.thika).toEqual([[['people', 'level'], { hub: THIKA }]]);
    // A shop's invitation taken up tells no hub.
    const u = setUp();
    await lastValueFrom(u.interceptor.intercept(hubContextOf(HubDoors.prototype.accept, { memberId: 'ssm_x' }, { role: 'consumer' }), answered({ memberId: 'ssm_x', shopDid: JUJA })));
    expect([u.juja, u.thika]).toEqual([[], []]);
  });

  it('a refused act, and an act no screen of the hub shows, tell the hub nothing', async () => {
    const s = setUp();
    const refusedAct: CallHandler = { handle: () => throwError(() => new Error('refused')) };
    await expect(lastValueFrom(s.interceptor.intercept(hubContextOf(HubDoors.prototype.sortParcel, { id: 'mdp_juja' }, { role: 'mdp', did: JUJA }), refusedAct))).rejects.toThrow('refused');
    await lastValueFrom(s.interceptor.intercept(hubContextOf(HubDoors.prototype.papers, { id: 'mdp_juja' }, { role: 'mdp', did: JUJA }), answered()));
    expect(s.juja).toEqual([]);
  });

  it('names its acts as routes the application has, and kinds a hub’s screens read', () => {
    expect(Object.keys(HUB_LIVE_WRITES).length).toBeGreaterThan(10);
    for (const [key, write] of Object.entries(HUB_LIVE_WRITES)) {
      expect([key, STAFF_AREAS[key] !== undefined]).toEqual([key, true]);
      expect(write.kinds.length).toBeGreaterThan(0);
      for (const k of write.kinds) expect([key, HUB_KINDS.includes(k) && (LIVE_TOPICS as readonly string[]).includes(k)]).toEqual([key, true]);
      // A person is named only where the address names one.
      if (write.member) expect(key).toContain(':memberId');
    }
    // The acts the brief names: sort, bag closed, drop, check-in, load-out, arrival, level, people and role.
    for (const key of ['POST sbg/mdps/:id/sort', 'POST sbg/totes/:code/close', 'POST sbg/mdps/:id/drop-bag', 'POST sbg/mdps/:id/check-ins/:code/scan', 'POST sbg/mdps/:id/load-outs', 'POST sbg/mdps/:id/arrivals/:arrivalId/receive', 'PUT sbg/mdps/:id/level', 'PUT sbg/mdps/:id/cut-offs', 'PUT sbg/mdps/:id/clock', 'POST sbg/hub/staff/:memberId/role', 'POST sbg/hub/staff/:memberId/remove']) {
      expect(HUB_LIVE_WRITES[key]).toBeDefined();
    }
    expect(HUB_LIVE_WRITES['POST sbg/hub/staff/:memberId/role'].member).toBe(true);
    expect(HUB_LIVE_WRITES['POST sbg/hub/staff/:memberId/remove'].member).toBe(true);
    // 2026-12-09 — the two lines added to "Needs attention" (the owner's answer H5): a return load's parcel handed over and a parcel
    // handed to its carrier abroad each take a line off the list, and the hub's screens are told so.
    for (const key of ['POST sbg/mdps/:id/handovers/:parcelId', 'POST sbg/mdps/:id/abroad/hand']) {
      expect([key, HUB_LIVE_WRITES[key]?.kinds.includes('attention')]).toEqual([key, true]);
    }
  });
});

describe('the live view: a fleet office’s bell', () => {
  it('moves when a notice arrives and when one is read, and not when there was nothing to read', async () => {
    jest.useFakeTimers();
    try {
      jest.setSystemTime(3_000_000);
      const live = new LiveService();
      const bells = new NotificationService(new OutboxPushSender(), undefined, live);
      const kilima = heard(live, fleet('did:glos:kilima-bell'));
      const pwani = heard(live, fleet('did:glos:pwani-bell'));

      const notice = await bells.notify('did:glos:kilima-bell', { kind: 'order_late', title: 'An order running late', body: 'Jenga Ltd, bricks' });
      expect(kilima.got).toEqual([['bell']]);
      jest.advanceTimersByTime(LIVE_GAP_MS);
      bells.markRead('did:glos:kilima-bell', notice.id, 'Amina');
      jest.advanceTimersByTime(LIVE_GAP_MS);
      expect(kilima.got).toEqual([['bell'], ['bell']]);
      bells.markAllRead('did:glos:kilima-bell', 'Amina'); // nothing left unread
      bells.markRead('did:glos:pwani-bell', notice.id, 'Pwani'); // not theirs: nothing happens
      jest.advanceTimersByTime(LIVE_GAP_MS);
      expect(kilima.got).toHaveLength(2);
      expect(pwani.got).toEqual([]);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('the live view: what a fleet’s own screens show', () => {
  const KILIMA = 'did:glos:kilima-hooks';
  const PWANI = 'did:glos:pwani-hooks';

  /** A fleet hook service with NO address set for anybody: its screens hear it all the same. */
  function setUp(stubs: { onShift?: boolean } = {}) {
    const live = new LiveService();
    const events = { subscribe: jest.fn() } as unknown as EventBus;
    const load = { freightId: 'frt_7', code: 'FRT-7', contract: { fleetDid: KILIMA }, status: 'in_transit' };
    const dispatch = { requireFreightPublic: () => load, carrierOf: () => KILIMA, ordersForFleet: () => [] } as unknown as DispatchService;
    const drivers = { get: () => ({ displayName: 'Amos', managerDid: KILIMA }) } as unknown as DriverService;
    const managers = { get: () => ({ companyName: 'Kilima' }) } as unknown as FleetManagerService;
    const fleetService = { activeForDriver: () => (stubs.onShift ? { vehicleId: 'veh_1' } : undefined) } as unknown as FleetService;
    const vehicles = { get: () => ({ plate: 'KDA 1', managerDid: KILIMA }) } as unknown as VehicleService;
    const breakdowns = { viewOf: () => ({ breakdownId: 'bd_1', vehicleId: 'veh_1' }) } as unknown as VehicleBreakdownService;
    const departures = { forFleet: (did: string) => (did === KILIMA ? [{ departureId: 'dep_1', bookings: [] }] : []) } as unknown as DepartureService;
    // A plan is read only to be SENT: with no address, nothing may ask for it.
    const plans = { state: () => { throw new Error('no address: the plan is not read'); } } as unknown as FleetPlanService;
    const hooks = new FleetHookService(events, dispatch, drivers, managers, fleetService, vehicles, breakdowns, departures, plans, undefined, undefined, undefined, live);
    return { hooks, kilima: heard(live, fleet(KILIMA)), pwani: heard(live, fleet(PWANI)) };
  }

  it('tells its office of each step its own screens show, with no address set, and sends nothing anywhere', () => {
    const steps: Array<[(h: FleetHookService) => void, LiveTopic]> = [
      [(h) => h.relayPlan(KILIMA, '2026-10-26'), 'plan'],
      [(h) => h.relayRun('run.booked', KILIMA, 'dep_1'), 'runs'],
      [(h) => h.relayBreakdown('vehicle.broke_down', KILIMA, 'bd_1'), 'vehicles'],
      [(h) => h.relayLoad('load.picked_up', 'frt_7'), 'loads'],
      [(h) => h.syncOrders(['frt_7']), 'orders'],
    ];
    for (const [step, topic] of steps) {
      const s = setUp();
      step(s.hooks);
      expect(s.kilima.got).toEqual([[topic]]);
      expect(s.pwani.got).toEqual([]);
      expect(s.hooks.view(KILIMA).messages).toEqual([]);
    }
  });

  it('never tells an office of another fleet’s run or vehicle', () => {
    const s = setUp();
    s.hooks.relayRun('run.booked', PWANI, 'dep_1'); // not a run of Pwani's
    s.hooks.relayBreakdown('vehicle.broke_down', PWANI, 'bd_1'); // the vehicle is Kilima's
    expect([s.kilima.got, s.pwani.got]).toEqual([[], []]);
  });

  it('moves its map with a vehicle on a shift, and not with a phone off one', () => {
    const on = setUp({ onShift: true });
    on.hooks.queuePosition('did:glos:amos', { lat: -1.28, lng: 36.82 });
    expect(on.kilima.got).toEqual([['map']]);
    const off = setUp({ onShift: false });
    off.hooks.queuePosition('did:glos:amos', { lat: -1.28, lng: 36.82 });
    expect(off.kilima.got).toEqual([]);
  });
});
