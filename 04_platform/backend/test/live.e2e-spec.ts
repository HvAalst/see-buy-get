import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { FleetManagerService } from '../src/modules/pudo/fleet-manager.service';
import { DriverService } from '../src/modules/pudo/driver.service';
import { NotificationService } from '../src/modules/pudo/notification.service';
import { LiveService } from '../src/modules/pudo/live.service';
import { AgentService } from '../src/modules/pudo/agent.service';
import { declared } from './declared';
import { AGREED } from './agreed';

/**
 * ONE LIVE VIEW, over a real connection (the user, 2026-10-25: "Console and fleet offices"). The unit spec proves who is
 * told what; this proves what it cannot: that the stream is mounted and speaks server-sent events through the booted
 * application's guards and interceptors, that it opens only for the console and fleet offices, that a write reaches the
 * console and its own fleet's office and no other, and that a closed page is forgotten.
 */
describe('the live view, over the wire', () => {
  let app: INestApplication;
  let base = '';
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  let operator = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.listen(0, '127.0.0.1');
    const address = app.getHttpServer().address() as { port: number };
    base = `http://127.0.0.1:${address.port}`;
    http = () => request(app.getHttpServer());
    operator = (await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token;
  });

  afterAll(async () => {
    await app?.close();
  });

  async function aFleet(name: string): Promise<{ did: string; token: string }> {
    const managers = app.get(FleetManagerService);
    const n = digits();
    const m = managers.register({
      companyName: name, contactPhone: `+2548${n}0`, ownerFullName: 'O O', ownerNationalId: `MGR-LIV-${n}`, location: { lat: -1.2, lng: 36.8 },
      requirements: { businessRegistrationNo: `BRN-LIV-${n}`, transportOperatorLicence: `TOL-LIV-${n}`, taxId: `TAX-LIV-${n}` },
    });
    managers.submitKyc(m.did, { businessRegCertRef: 'reg.pdf', operatorLicenceRef: 'lic.pdf', ownerIdRef: 'id.pdf', proofOfAddressRef: 'addr.pdf' });
    managers.decideKyc(m.did, true);
    managers.recordBond(m.did);
    const token = (await http().post('/v1/auth/token').send({ role: 'fleet_manager', did: m.did, tenant: m.did, type: 'client_credentials' }).expect(201)).body.access_token as string;
    return { did: m.did, token };
  }

  async function aDriver(fleetDid: string): Promise<{ did: string; token: string }> {
    const drivers = app.get(DriverService);
    const n = digits();
    const d = drivers.register({ displayName: `Live ${n}`, fullName: `L ${n}`, nationalId: `ID-LIV-${n}`, mobile: `+2547${n}2`, licenceClasses: ['truck'], licenceNumber: `L-LIV-${n}`, licenceExpiresAt: new Date(Date.now() + 365 * 86_400_000).toISOString(), criminalRecordClear: true, managerDid: fleetDid });
    drivers.submitKyc(d.did, { idCopyRef: 'i', licenceCopyRef: 'l' });
    drivers.decideKyc(d.did, true);
    const token = (await http().post('/v1/auth/token').send({ role: 'driver', did: d.did, tenant: fleetDid, type: 'client_credentials' }).expect(201)).body.access_token as string;
    return { did: d.did, token };
  }

  /** Open the stream as a browser would (fetch, with the sign-in in a header), and keep what it says. */
  async function listen(token?: string): Promise<{ status: number; type: string; events: Array<{ type: string; data: { topics?: string[] } }>; heard: (pred: (e: { type: string; data: { topics?: string[] } }) => boolean, ms?: number) => Promise<boolean>; close: () => void }> {
    const ctrl = new AbortController();
    const res = await fetch(`${base}/v1/sbg/live`, { headers: { accept: 'text/event-stream', ...(token ? bearer(token) : {}) }, signal: ctrl.signal });
    const events: Array<{ type: string; data: { topics?: string[] } }> = [];
    if (res.ok && res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let carry = '';
      void (async () => {
        try {
          for (;;) {
            const { value, done } = await reader.read();
            if (done) return;
            carry += decoder.decode(value, { stream: true });
            const frames = carry.split('\n\n');
            carry = frames.pop() ?? '';
            for (const frame of frames) {
              const type = /^event: (.*)$/m.exec(frame)?.[1];
              const data = /^data: (.*)$/m.exec(frame)?.[1];
              if (type) events.push({ type, data: data ? JSON.parse(data) : {} });
            }
          }
        } catch {
          /* closed */
        }
      })();
    } else {
      await res.body?.cancel();
    }
    const heard = async (pred: (e: { type: string; data: { topics?: string[] } }) => boolean, ms = 3000): Promise<boolean> => {
      const until = Date.now() + ms;
      while (Date.now() < until) {
        if (events.some(pred)) return true;
        await new Promise((r) => setTimeout(r, 20));
      }
      return events.some(pred);
    };
    return { status: res.status, type: res.headers.get('content-type') ?? '', events, heard, close: () => ctrl.abort() };
  }

  it('opens for the console and a fleet office only, as server-sent events', async () => {
    const kilima = await aFleet('Kilima Live');
    const amos = await aDriver(kilima.did);

    const desk = await listen(operator);
    expect(desk.status).toBe(200);
    expect(desk.type).toMatch(/^text\/event-stream/);
    expect(await desk.heard((e) => e.type === 'live')).toBe(true);
    const office = await listen(kilima.token);
    expect(office.status).toBe(200);
    expect(await office.heard((e) => e.type === 'live')).toBe(true);

    // A driver's phone is on push (as a shop's or a business's is: live.spec.ts); somebody not signed in gets nothing.
    expect((await listen(amos.token)).status).toBe(403);
    expect((await listen()).status).toBe(401);
    desk.close();
    office.close();
  });

  it('tells the console and the fleet a driver acts for of the driver’s write, and no other fleet', async () => {
    const kilima = await aFleet('Kilima Writes');
    const pwani = await aFleet('Pwani Writes');
    const amos = await aDriver(kilima.did);
    const day = new Date(Date.parse(`${app.get(FleetManagerService).todayOf(kilima.did)}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

    const desk = await listen(operator);
    const kilimaOffice = await listen(kilima.token);
    const pwaniOffice = await listen(pwani.token);
    for (const s of [desk, kilimaOffice, pwaniOffice]) expect(await s.heard((e) => e.type === 'live')).toBe(true);

    // The Kilima office sets tomorrow's roster: a write in Kilima's name.
    await http().post(`/v1/sbg/fleet/managers/${kilima.did}/roster`).set(bearer(kilima.token)).send({ day, driverDids: [amos.did] }).expect(201);
    expect(await desk.heard((e) => e.type === 'changed' && Boolean(e.data.topics?.includes('changed')))).toBe(true);
    expect(await kilimaOffice.heard((e) => e.type === 'changed' && Boolean(e.data.topics?.includes('changed')))).toBe(true);

    // A notice into Kilima's bell: its office hears "bell".
    await app.get(NotificationService).notify(kilima.did, { kind: 'order_late', title: 'An order running late', body: 'Jenga Ltd, bricks' });
    expect(await kilimaOffice.heard((e) => e.type === 'changed' && Boolean(e.data.topics?.includes('bell')))).toBe(true);

    // Pwani heard none of it.
    expect(pwaniOffice.events.filter((e) => e.type === 'changed')).toEqual([]);

    // A closed page is forgotten.
    const before = app.get(LiveService).count();
    desk.close();
    kilimaOffice.close();
    pwaniOffice.close();
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline && app.get(LiveService).count().fleets > before.fleets - 2) await new Promise((r) => setTimeout(r, 20));
    expect(app.get(LiveService).count()).toEqual({ console: before.console - 1, fleets: before.fleets - 2, partners: before.partners, hubs: before.hubs });
  });

  /**
   * 2026-12-09 — WEAKNESS A: a hub's own phones listen too — its own sign-in and its people's — and hear only of their own hub:
   * what kind of thing changed and, where a person's role changed, that person by their place there. Never another hub's; the
   * console hears what it always did.
   */
  it('a hub hears its own acts and its people’s role, another hub nothing, and the console as before', async () => {
    const aHub = async (name: string) => {
      const hub = (await http().post('/v1/sbg/mdps').set(bearer(operator)).send({ name: `${name} ${digits()}`, zones: [`ZL${digits()}`], location: { lat: -1.25, lng: 36.9 } }).expect(201)).body as { did: string; mdpId: string };
      declared(app, 'hub', hub.did);
      const token = (await http().post('/v1/auth/token').send({ role: 'mdp', did: hub.did }).expect(201)).body.access_token as string;
      return { ...hub, token };
    };
    const juja = await aHub('Juja Live');
    const thika = await aHub('Thika Live');

    // One of Juja's people, added as a supervisor, in on Juja's phone by their PIN.
    const phone = `+2547${digits()}5`;
    const added = (await http().post('/v1/sbg/hub/staff').set(bearer(juja.token)).send({ phone, name: 'Achieng', role: 'supervisor' }).expect(201)).body as { memberId: string };
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `hubhand${digits()}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email }).expect(201);
    const person = (await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: '48261', email, emailCode: mailed.body.code }).expect(201)).body.token.access_token as string;
    await http().post(`/v1/sbg/shop-invitations/${added.memberId}/accept`).set(bearer(person)).expect(201);
    const session = (await http().post(`/v1/sbg/hubs/${juja.did}/staff-session`).set(bearer(person)).expect(201)).body as { token: { access_token: string } };

    const desk = await listen(operator);
    const jujaOwner = await listen(juja.token);
    const achieng = await listen(session.token.access_token);
    const thikaOwner = await listen(thika.token);
    for (const s of [desk, jujaOwner, achieng, thikaOwner]) expect([s.status, await s.heard((e) => e.type === 'live')]).toEqual([200, true]);

    // The owner makes Achieng a clerk: Juja's phones hear "people", naming her place there — hers among them.
    await http().post(`/v1/sbg/hub/staff/${added.memberId}/role`).set(bearer(juja.token)).send({ role: 'clerk' }).expect(201);
    type Said = { type: string; data: { topics?: string[]; hub?: string; members?: string[] } };
    const named = (e: Said) => e.type === 'changed' && Boolean(e.data.topics?.includes('people')) && e.data.hub === juja.did && Boolean(e.data.members?.includes(added.memberId));
    expect(await achieng.heard(named)).toBe(true);
    expect(await jujaOwner.heard(named)).toBe(true);
    expect(await desk.heard((e) => e.type === 'changed' && Boolean(e.data.topics?.includes('changed')))).toBe(true);

    // Achieng opens a new bag on Juja's floor: Juja's phones hear "floor".
    await http().post(`/v1/sbg/mdps/${juja.mdpId}/totes`).set(bearer(session.token.access_token)).expect(201);
    expect(await jujaOwner.heard((e) => e.type === 'changed' && Boolean(e.data.topics?.includes('floor')))).toBe(true);

    // A notice in Juja's bell reaches Juja's phones; Thika's heard none of it.
    await app.get(NotificationService).notify(juja.did, { kind: 'hub_space', title: 'The floor is nearly full', body: 'Bay 3' });
    expect(await jujaOwner.heard((e) => e.type === 'changed' && Boolean(e.data.topics?.includes('bell')))).toBe(true);
    expect(thikaOwner.events.filter((e) => e.type === 'changed')).toEqual([]);
    // No message to a hub carries a name or a parcel: the kinds, the hub, the people by their place.
    for (const e of [...jujaOwner.events, ...achieng.events] as Said[]) if (e.type === 'changed') expect(Object.keys(e.data).every((k) => ['topics', 'hub', 'members'].includes(k))).toBe(true);
    for (const s of [desk, jujaOwner, achieng, thikaOwner]) s.close();
  });

  /**
   * 2026-12-09 (w5-hub) — A SHOP DROPS ITS OWN PIN WHILE STAFF HAVE "JOINING THE NETWORK" OPEN. Approval waits for that pin
   * (AgentService.decideKyc), so the shop's write tells the console at once, and the queue the console reads again says the pin
   * is down: "Let them in" goes through without a reload.
   */
  it('tells the console when a shop drops its own pin, and the queue it reads again lets the shop in', async () => {
    const agents = app.get(AgentService);
    const n = digits();
    const hours = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, { open: '08:00', close: '19:00' }]));
    // Placed from its address (no pin of its own yet), with its papers sent: waiting on staff.
    const shop = agents.register({
      shopName: `Pin Live ${n}`, zone: 'Nairobi', physicalAddress: 'Moi Avenue, Nairobi', landmark: 'by the road', openingHours: hours, shelf: { rows: 3, cols: 3 },
      fullName: 'Shopkeeper', nationalId: `ID-PIN-${n}`, mobile: `+2547${n}3`, deviceImei: `IMEI-PIN-${n}`,
      requirements: { androidVersion: 13, reliablePower: true, tradingLicence: `TL-PIN-${n}`, criminalRecordClear: true },
    });
    agents.submitKyc(shop.did, { idCopyRef: 'id.jpg', tradingLicenceRef: 'tl.jpg', shopPhotoRefs: ['shop.jpg'] });
    const own = `/v1/sbg/agents/${encodeURIComponent(shop.did)}`;
    const queued = async () => ((await http().get('/v1/sbg/agents/kyc-queue').set(bearer(operator)).expect(200)).body as Array<{ did: string; locatedBy?: string }>).find((a) => a.did === shop.did);
    expect((await queued())?.locatedBy).toBe('address');
    const held = await http().post(`${own}/kyc-decision`).set(bearer(operator)).send({ approve: true, licenceExpiresAt: '2099-12-31' });
    expect([held.status, held.body.code]).toEqual([400, 'APPROVAL_BLOCKED']);

    // The shop's sign-in is made before the console listens: making it is a write, and would tell the console by itself.
    const shopToken = (await http().post('/v1/auth/token').send({ role: 'agent', did: shop.did }).expect(201)).body.access_token as string;
    const desk = await listen(operator);
    expect(await desk.heard((e) => e.type === 'live')).toBe(true);
    // Quiet first: nothing else on the server is telling the console anything.
    await new Promise((r) => setTimeout(r, 300));
    expect(desk.events.filter((e) => e.type === 'changed')).toEqual([]);
    const told = desk.events.length;

    // The shop drops its own pin in its Shop app: the console is told, at once.
    await http().post(`${own}/location`).set(bearer(shopToken)).send({ lat: -1.2841, lng: 36.8233 }).expect(201);
    expect(await desk.heard((e) => desk.events.indexOf(e) >= told && e.type === 'changed' && Boolean(e.data.topics?.includes('changed')))).toBe(true);

    // What the console reads again says the pin is down, and the approval goes through.
    expect((await queued())?.locatedBy).toBe('pin');
    await http().post(`${own}/kyc-decision`).set(bearer(operator)).send({ approve: true, licenceExpiresAt: '2099-12-31' }).expect(201);
    desk.close();
  });
});
