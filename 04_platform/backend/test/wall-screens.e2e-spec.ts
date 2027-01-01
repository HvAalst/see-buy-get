import { Test } from '@nestjs/testing';
import { ExecutionContext, ForbiddenException, INestApplication, RequestMethod, ValidationPipe } from '@nestjs/common';
import { ModulesContainer, Reflector } from '@nestjs/core';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AuthGuard } from '../src/foundation/auth/auth.guard';
import { AuthService } from '../src/foundation/auth/auth.service';
import { FOR_THE_WALL_KEY, WALL_ONLY } from '../src/foundation/auth/for-the-wall';
import { IS_PUBLIC_KEY } from '../src/foundation/auth/public.decorator';
import { LiveService } from '../src/modules/pudo/live.service';
import { MdpService } from '../src/modules/pudo/mdp.service';
import { TvService } from '../src/modules/pudo/tv.service';
import { declared } from './declared';
import { AGREED } from './agreed';

/**
 * 2026-12-09 — A HUB'S WALL SCREEN, PAIRED ONCE, over the wire (weakness A2; the owner: "go ahead"). 2026-12-24 — the screen shows a
 * code at seebuyget.com/tv, and the hub's owner or a supervisor scans it on their phone; the screen's own secret becomes its key,
 * which opens a session as the hub that reads the wall board and the hub's live view and nothing else; taken off, its key, its
 * session and its live view end at once.
 * And somebody taken out of a hub: their live view is closed by the server. And a hub's bags' tags, in one read, its own only.
 */
describe('a hub’s wall screen, paired once, over the wire', () => {
  let app: INestApplication;
  let base = '';
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  let operator: Record<string, string> = {};

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.listen(0, '127.0.0.1');
    const address = app.getHttpServer().address() as { port: number };
    base = `http://127.0.0.1:${address.port}`;
    http = () => request(app.getHttpServer());
    operator = bearer((await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token);
  });

  afterAll(async () => {
    await app?.close();
  });

  async function aHub(name: string, where: { country?: string; location?: { lat: number; lng: number } } = {}): Promise<{ did: string; mdpId: string; name: string; owner: Record<string, string> }> {
    const hub = (await http().post('/v1/sbg/mdps').set(operator).send({ name: `${name} ${digits()}`, zones: [`ZW${digits()}`], location: where.location ?? { lat: -1.25, lng: 36.9 }, ...(where.country ? { country: where.country } : {}) }).expect(201)).body;
    declared(app, 'hub', hub.did);
    const owner = bearer((await http().post('/v1/auth/token').send({ role: 'mdp', did: hub.did }).expect(201)).body.access_token);
    return { did: hub.did, mdpId: hub.mdpId, name: hub.name, owner };
  }

  /** One of the hub's people, in on its phone by their own phone and PIN. */
  async function aHand(hub: { did: string; owner: Record<string, string> }, name: string, role: 'supervisor' | 'clerk'): Promise<{ memberId: string; token: string }> {
    const phone = `+2547${digits()}6`;
    const added = (await http().post('/v1/sbg/hub/staff').set(hub.owner).send({ phone, name, role }).expect(201)).body;
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `wall${digits()}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email }).expect(201);
    const person = (await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: '48261', email, emailCode: mailed.body.code }).expect(201)).body.token.access_token as string;
    await http().post(`/v1/sbg/shop-invitations/${added.memberId}/accept`).set(bearer(person)).expect(201);
    const session = (await http().post(`/v1/sbg/hubs/${hub.did}/staff-session`).set(bearer(person)).expect(201)).body;
    return { memberId: added.memberId, token: session.token.access_token as string };
  }

  /** A screen asks for a code, a phone of the hub scans it, the screen asks after itself: its key, as it keeps it. */
  async function scan(who: Record<string, string>, name: string): Promise<{ key: string; screenId: string }> {
    const shown = (await http().post('/v1/sbg/tv/ask').expect(201)).body;
    const screen = (await http().post('/v1/sbg/hub/wall-screens').set(who).send({ code: shown.code, name }).expect(201)).body;
    const told = (await http().post('/v1/sbg/tv/collect').send({ secret: shown.secret }).expect(200)).body;
    expect(told).toMatchObject({ state: 'connected', kind: 'hub', screenName: name });
    return { key: told.key, screenId: screen.screenId };
  }

  /** The live view as a browser opens it; what it says, and whether the server ended it. */
  async function listen(token: string) {
    const ctrl = new AbortController();
    const res = await fetch(`${base}/v1/sbg/live`, { headers: { accept: 'text/event-stream', ...bearer(token) }, signal: ctrl.signal });
    const events: Array<{ type: string; data: { topics?: string[]; members?: string[] } }> = [];
    let ended = false;
    if (res.ok && res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let carry = '';
      void (async () => {
        try {
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            carry += decoder.decode(value, { stream: true });
            const frames = carry.split('\n\n');
            carry = frames.pop() ?? '';
            for (const frame of frames) {
              const type = /^event: (.*)$/m.exec(frame)?.[1];
              const data = /^data: (.*)$/m.exec(frame)?.[1];
              if (type) events.push({ type, data: data ? JSON.parse(data) : {} });
            }
          }
          ended = true;
        } catch {
          /* aborted by us */
        }
      })();
    }
    const until = async (pred: () => boolean, ms = 3000) => {
      const stop = Date.now() + ms;
      while (Date.now() < stop && !pred()) await new Promise((r) => setTimeout(r, 20));
      return pred();
    };
    return { status: res.status, events, ended: () => ended, until, close: () => ctrl.abort() };
  }

  it('is paired by the owner or a supervisor, once, and reads the wall board and the live view — and nothing else', async () => {
    const hub = await aHub('Wall Hub');
    const supervisor = await aHand(hub, 'Achieng', 'supervisor');
    const clerk = await aHand(hub, 'Baraka', 'clerk');

    // The screen shows a code, and asks after it: nobody has scanned it yet.
    const shown = (await http().post('/v1/sbg/tv/ask').expect(201)).body;
    expect(shown).toEqual({ code: expect.stringMatching(/^[A-Z2-9]{8}$/), secret: expect.any(String), seconds: 600 });
    expect((await http().post('/v1/sbg/tv/collect').send({ secret: shown.secret }).expect(200)).body).toEqual({ state: 'waiting' });

    // A clerk and SeeBuyGet staff are refused by name, and the code stays good; the supervisor scans it.
    expect((await http().post('/v1/sbg/hub/wall-screens').set(bearer(clerk.token)).send({ code: shown.code, name: 'Dock wall' }).expect(403)).body.detail).toMatch(/owner or a supervisor/);
    expect((await http().post('/v1/sbg/hub/wall-screens').set(operator).send({ code: shown.code, name: 'Dock wall' }).expect(403)).body.detail).toMatch(/SeeBuyGet staff do not connect/);
    expect((await http().get('/v1/sbg/hub/wall-screens').set(operator).expect(403)).body.detail).toMatch(/SeeBuyGet staff do not connect/);
    const screen = (await http().post('/v1/sbg/hub/wall-screens').set(bearer(supervisor.token)).send({ code: shown.code.toLowerCase(), name: 'Dock wall' }).expect(201)).body;
    expect(screen).toMatchObject({ name: 'Dock wall', pairedBy: 'Achieng' });
    expect(JSON.stringify(screen)).not.toContain(shown.secret);

    // The screen asks again: whose it is, and its key — its own secret. The same code again connects nothing.
    const paired = (await http().post('/v1/sbg/tv/collect').send({ secret: shown.secret }).expect(200)).body;
    expect(paired).toEqual({ state: 'connected', kind: 'hub', key: `${screen.screenId}.${shown.secret}`, place: hub.name, screenName: 'Dock wall' });
    expect((await http().post('/v1/sbg/hub/wall-screens').set(hub.owner).send({ code: shown.code, name: 'Another' }).expect(404)).body.detail).toMatch(/No screen shows that code now/);
    // A hub's key opens no business's board.
    await http().post('/v1/sbg/tv/board').send({ key: paired.key }).expect(401);
    const session = (await http().post('/v1/sbg/wall-screens/session').send({ key: paired.key }).expect(201)).body;
    const wall = bearer(session.token.access_token);

    // It reads the wall board — the floor at a glance, never a parcel's number — and nothing the hub's sign-in opens.
    const board = (await http().get('/v1/sbg/wall-screens/board').set(wall).expect(200)).body;
    expect(board).toMatchObject({ mdpId: hub.mdpId, hubName: hub.name, screenName: 'Dock wall', closed: false, bags: [], toSort: 0, late: [], coming: 0 });
    for (const [method, path] of [
      ['get', `/v1/sbg/mdps/${hub.mdpId}/floor`],
      ['get', `/v1/sbg/mdps/${hub.mdpId}/attention`],
      ['get', '/v1/sbg/hub/staff'],
      ['get', '/v1/sbg/hub/wall-screens'],
      ['post', '/v1/sbg/hub/wall-screens'],
      ['get', '/v1/sbg/hub/me'],
      ['post', `/v1/sbg/mdps/${hub.mdpId}/totes`],
      ['get', '/v1/sbg/notifications/inbox'],
      ['get', '/v1/sbg/account/me'],
    ] as Array<['get' | 'post', string]>) {
      const r = await http()[method](path).set(wall).send({ name: 'Another wall' });
      expect([path, r.status, r.body.detail]).toEqual([path, 403, WALL_ONLY]);
    }
    // The hub's own sign-in does not read the wall's board: it reads its own floor.
    expect((await http().get('/v1/sbg/wall-screens/board').set(hub.owner).expect(403)).body.detail).toMatch(/connected wall screen/);

    // The owner and the supervisor see it, by its name and who paired it; never its key.
    const listed = (await http().get('/v1/sbg/hub/wall-screens').set(hub.owner).expect(200)).body;
    expect(listed).toMatchObject({ paired: 1, most: 5, items: [{ screenId: screen.screenId, name: 'Dock wall', pairedBy: 'Achieng', lastSeenAt: expect.any(String) }] });
    expect(JSON.stringify(listed)).not.toContain(shown.secret);

    // Its live view opens; taken off by the owner, the server ends it at once, and its key and session open nothing more.
    const heard = await listen(session.token.access_token);
    expect(heard.status).toBe(200);
    expect(await heard.until(() => heard.events.some((e) => e.type === 'live'))).toBe(true);
    const off = (await http().post(`/v1/sbg/hub/wall-screens/${screen.screenId}/remove`).set(hub.owner).expect(201)).body;
    expect(off).toMatchObject({ removedBy: 'the owner', removedAt: expect.any(String) });
    expect(await heard.until(() => heard.ended())).toBe(true);
    heard.close();
    await http().get('/v1/sbg/wall-screens/board').set(wall).expect(401);
    expect((await http().post('/v1/sbg/wall-screens/session').send({ key: paired.key }).expect(401)).body.detail).toMatch(/taken off/);
    expect((await http().post('/v1/sbg/tv/collect').send({ secret: shown.secret }).expect(200)).body).toEqual({ state: 'gone' });
    // Kept, with who paired and who took it off.
    expect((await http().get('/v1/sbg/hub/wall-screens').set(bearer(supervisor.token)).expect(200)).body).toMatchObject({ paired: 0, items: [{ screenId: screen.screenId, pairedBy: 'Achieng', removedBy: 'the owner' }] });
  });

  it('five at once at most, said in words; a closed hub’s screen says only that it is closed', async () => {
    const hub = await aHub('Full Wall Hub');
    const keys: string[] = [];
    for (let i = 1; i <= 5; i++) keys.push((await scan(hub.owner, `Wall ${i}`)).key);
    const sixth = app.get(TvService).ask();
    expect((await http().post('/v1/sbg/hub/wall-screens').set(hub.owner).send({ code: sixth.code, name: 'Wall 6' }).expect(400)).body.detail).toMatch(/5 wall screens connected, the most it can have/);

    app.get(MdpService).markDown(hub.mdpId, { reason: 'power', until: new Date(Date.now() + 86_400_000).toISOString() }, { name: 'the owner', role: 'hub' });
    const wall = bearer((await http().post('/v1/sbg/wall-screens/session').send({ key: keys[0] }).expect(201)).body.token.access_token);
    expect((await http().get('/v1/sbg/wall-screens/board').set(wall).expect(200)).body).toEqual({ mdpId: hub.mdpId, hubName: hub.name, screenName: 'Wall 1', closed: true, clock: 'Africa/Nairobi' });
    // The hub's own clock rides along even closed: the screen still takes a new version in the hub's quiet night hour.
  });

  /** 2026-12-09 — the most by the hub's level (the owner: a sort centre "may have" more): twenty there; lowered, it keeps them all. */
  it('a sort centre pairs more than five; lowered again, it keeps every screen and pairs no more', async () => {
    const hub = await aHub('Centre Wall Hub');
    const pair = (name: string, code: string) => http().post('/v1/sbg/hub/wall-screens').set(hub.owner).send({ code, name });
    await http().put(`/v1/sbg/mdps/${hub.mdpId}/level`).set(hub.owner).send({ doors: 2, bagUnits: 10 }).expect(200);
    const keys: string[] = [];
    // The codes from the service (that door is counted per address: the first test walks it).
    for (let i = 1; i <= 7; i++) {
      const shown = app.get(TvService).ask();
      keys.push(`${(await pair(`Wall ${i}`, shown.code).expect(201)).body.screenId}.${shown.secret}`);
    }
    expect((await http().get('/v1/sbg/hub/wall-screens').set(hub.owner).expect(200)).body).toMatchObject({ paired: 7, most: 20 });
    // One door again: no longer a sort centre. Seven kept and still opening the board; seven of five, and none more.
    await http().put(`/v1/sbg/mdps/${hub.mdpId}/level`).set(hub.owner).send({ doors: 1, bagUnits: 10 }).expect(200);
    expect((await http().get('/v1/sbg/hub/wall-screens').set(hub.owner).expect(200)).body).toMatchObject({ paired: 7, most: 5 });
    expect((await pair('Wall 8', app.get(TvService).ask().code).expect(400)).body.detail).toMatch(/7 wall screens connected, more than the 5 its level allows now/);
    for (const key of keys) await http().post('/v1/sbg/wall-screens/session').send({ key }).expect(201);
  });

  /**
   * 2026-12-09 — SEEBUYGET STAFF SEE HOW MANY WALL SCREENS A HUB HAS (the owner: "just the number"): on the hub's row of their list
   * of hubs, the number paired now — never a screen's name, who paired it, its history or its code — and only of the hubs in the
   * countries they work in. They still neither pair nor read the hub's own list (the first test).
   */
  it('staff see how many wall screens a hub has paired — the number only, of hubs in their own countries', async () => {
    const tag = digits();
    const ke = await aHub('Count Hub', { country: 'KE', location: { lat: -1.25, lng: 36.9 } });
    const ug = await aHub('Busia Count Hub', { country: 'UG', location: { lat: 0.4608, lng: 34.0922 } });
    const pairAt = async (hub: { owner: Record<string, string> }, name: string) => {
      const screen = (await http().post('/v1/sbg/hub/wall-screens').set(hub.owner).send({ code: app.get(TvService).ask().code, name }).expect(201)).body;
      return screen as { screenId: string };
    };
    const dock = await pairAt(ke, `Dock wall ${tag}`);
    await pairAt(ke, `Gate wall ${tag}`);
    await pairAt(ug, `Busia wall ${tag}`);
    await http().post(`/v1/sbg/hub/wall-screens/${dock.screenId}/remove`).set(ke.owner).expect(201);
    type Row = { mdpId: string; country?: string; wallScreens?: unknown };
    const rowOf = (rows: Row[], mdpId: string) => rows.find((r) => r.mdpId === mdpId);

    // Staff of every country: each hub's number paired now — the one taken off is not counted.
    const all = (await http().get('/v1/sbg/mdps').set(operator).expect(200)).body as Row[];
    expect([rowOf(all, ke.mdpId)?.wallScreens, rowOf(all, ug.mdpId)?.wallScreens]).toEqual([1, 1]);
    // The number only: nothing of a screen on the row.
    expect(JSON.stringify([rowOf(all, ke.mdpId), rowOf(all, ug.mdpId)])).not.toMatch(new RegExp(`wall ${tag}|wsc_|Achieng|the owner`));
    // The hub's own row carries no count: its people read their own list in Hub settings.
    expect(rowOf((await http().get('/v1/sbg/mdps').set(ke.owner).expect(200)).body as Row[], ke.mdpId)).not.toHaveProperty('wallScreens');

    // One who works in Uganda only: Uganda's hub with its number, Kenya's hub not at all.
    const ALL = ['support', 'vetting', 'money', 'admin', 'languages'];
    const person = (name: string, countries: string[]) => ({ email: `${name}-${tag}@sbg.test`, name: `${name} ${tag}`, roles: ALL, countries });
    const signIn = async (email: string, password: string) => (await http().post('/v1/sbg/operators/login').send({ email, password }).expect(201)).body.token.access_token as string;
    const first = person('wallfirst', ['*']);
    const made = (await http().post('/v1/sbg/operators').set(operator).send(first).expect(201)).body;
    const firstToken = await signIn(first.email, made.temporaryPassword);
    const join = async (who: ReturnType<typeof person>, approver: Record<string, string>) => {
      const asked = (await http().post('/v1/sbg/operators/proposals').set(bearer(firstToken)).send(who).expect(201)).body;
      const invited = (await http().post(`/v1/sbg/operators/proposals/${asked.proposalId}/approve`).set(approver).expect(201)).body;
      await http().post('/v1/sbg/operators/welcome').send({ token: String(invited.link).split('#welcome=')[1], code: invited.joinCode, signedAs: 'Typed by themselves', password: `${who.email}-pw-9` }).expect(201);
      return signIn(who.email, `${who.email}-pw-9`);
    };
    const second = await join(person('wallsecond', ['*']), operator);
    const zara = await join(person('wallzara', ['UG']), bearer(second));
    const hers = (await http().get('/v1/sbg/mdps').set(bearer(zara)).expect(200)).body as Row[];
    expect(rowOf(hers, ug.mdpId)?.wallScreens).toBe(1);
    expect(rowOf(hers, ke.mdpId)).toBeUndefined();
    expect(hers.every((r) => r.country === 'UG')).toBe(true);
  });

  it('somebody taken out of a hub: their live view is closed by the server, the hub’s others stay open', async () => {
    const hub = await aHub('Out Hub');
    const clerk = await aHand(hub, 'Chebet', 'clerk');
    const theirs = await listen(clerk.token);
    const owners = await listen((hub.owner.authorization as string).slice(7));
    expect(await theirs.until(() => theirs.events.some((e) => e.type === 'live'))).toBe(true);
    await http().post(`/v1/sbg/hub/staff/${clerk.memberId}/remove`).set(hub.owner).expect(201);
    // Told they were named, then closed.
    expect(await theirs.until(() => theirs.ended())).toBe(true);
    expect(theirs.events.some((e) => e.type === 'changed' && Boolean(e.data.members?.includes(clerk.memberId)))).toBe(true);
    expect(owners.ended()).toBe(false);
    theirs.close();
    owners.close();
    expect(app.get(LiveService).count().hubs).toBeGreaterThanOrEqual(0);
  });

  it('a hub’s bags’ tags in one read: its own bags only, at most 200, never staff', async () => {
    const juja = await aHub('Tag Hub');
    const thika = await aHub('Other Tag Hub');
    const ours = [(await http().post(`/v1/sbg/mdps/${juja.mdpId}/totes`).set(juja.owner).expect(201)).body.code, (await http().post(`/v1/sbg/mdps/${juja.mdpId}/totes`).set(juja.owner).expect(201)).body.code];
    const theirs = (await http().post(`/v1/sbg/mdps/${thika.mdpId}/totes`).set(thika.owner).expect(201)).body.code;
    const read = (who: Record<string, string>, mdpId: string, codes: string[]) => http().get(`/v1/sbg/mdps/${mdpId}/bag-tags`).query({ codes: codes.join(',') }).set(who);

    const got = (await read(juja.owner, juja.mdpId, [...ours, theirs, 'NO-SUCH-BAG']).expect(200)).body;
    expect(got.items.map((t: { code: string }) => t.code)).toEqual(ours);
    expect(got.items[0]).toMatchObject({ svg: expect.stringContaining('<svg'), zpl: expect.stringContaining('^XA'), check: expect.any(String) });
    expect(got.notHere).toEqual([theirs, 'NO-SUCH-BAG']);
    // Another hub's address, staff, too many, none.
    await read(thika.owner, juja.mdpId, ours).expect(403);
    await read(operator, juja.mdpId, ours).expect(403);
    expect((await read(juja.owner, juja.mdpId, Array.from({ length: 201 }, (_, i) => `BAG-${i}`)).expect(400)).body.detail).toMatch(/at most 200 tags/);
    expect((await read(juja.owner, juja.mdpId, []).expect(400)).body.detail).toMatch(/Choose the bags/);
  });

  /**
   * THE DOORS A WALL SCREEN MAY USE, read off the running application, and the guard asked at every one with a real wall screen's
   * sign-in: let through the two marked `@ForTheWall()` — the board and the live view — and refused at every other. A door added
   * to this list is a decision about what a screen nobody signs in on may read.
   */
  it('walks every route: a wall screen is let through the board and the live view, and refused at every other', async () => {
    const hub = await aHub('Walk Hub');
    const { key } = await scan(hub.owner, 'Walk wall');
    const token = (await http().post('/v1/sbg/wall-screens/session').send({ key }).expect(201)).body.token.access_token as string;
    const guard = new AuthGuard(app.get(Reflector), app.get(AuthService));
    const VERB: Record<number, string> = { [RequestMethod.GET]: 'GET', [RequestMethod.POST]: 'POST', [RequestMethod.PUT]: 'PUT', [RequestMethod.PATCH]: 'PATCH', [RequestMethod.DELETE]: 'DELETE' };
    const marked: string[] = [];
    const opened: string[] = [];
    let routes = 0;
    for (const mod of app.get(ModulesContainer).values()) {
      for (const controller of mod.controllers.values()) {
        const type = controller.metatype as { name: string; prototype: Record<string, unknown> };
        expect([type.name, Reflect.getMetadata(FOR_THE_WALL_KEY, type)]).toEqual([type.name, undefined]);
        const basePath = String(Reflect.getMetadata(PATH_METADATA, type) ?? '');
        for (const name of Object.getOwnPropertyNames(type.prototype)) {
          const h = type.prototype[name] as object;
          if (typeof h !== 'function' || Reflect.getMetadata(METHOD_METADATA, h) === undefined) continue;
          routes += 1;
          const route = `${VERB[Reflect.getMetadata(METHOD_METADATA, h) as number]} ${basePath}/${String(Reflect.getMetadata(PATH_METADATA, h))}`;
          if (Reflect.getMetadata(FOR_THE_WALL_KEY, h) === true) marked.push(route);
          if (Reflect.getMetadata(IS_PUBLIC_KEY, h) === true || Reflect.getMetadata(IS_PUBLIC_KEY, type) === true) continue;
          const ctx = {
            getHandler: () => h,
            getClass: () => type,
            getType: () => 'http',
            switchToHttp: () => ({ getRequest: () => ({ header: (n: string) => (n.toLowerCase() === 'authorization' ? `Bearer ${token}` : undefined), ip: '127.0.0.1' }) }),
          } as unknown as ExecutionContext;
          try {
            if (guard.canActivate(ctx)) opened.push(route);
          } catch (e) {
            if (!(e instanceof ForbiddenException) || e.message !== WALL_ONLY) opened.push(`${route} (${(e as Error).message})`);
          }
        }
      }
    }
    expect(routes).toBeGreaterThan(600);
    expect(marked.sort()).toEqual(['GET sbg/live', 'GET sbg/wall-screens/board']);
    expect(opened.sort()).toEqual(['GET sbg/live', 'GET sbg/wall-screens/board']);
  });
});
