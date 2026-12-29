import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { DriverService } from '../src/modules/pudo/driver.service';
import { FleetService } from '../src/modules/pudo/fleet.service';
import { VehicleService } from '../src/modules/pudo/vehicle.service';
import { DispatchService } from '../src/modules/pudo/dispatch.service';
import { NotificationDispatcher } from '../src/modules/pudo/notification-dispatcher.service';
import { AGREED } from './agreed';
import { declared } from './declared';

/**
 * A PERSON'S LOAD WITH ITS DRIVER, NO SHOP BETWEEN, over the wire (the owner, 2026-12-23): the photographs its note names are there for
 * whoever sent it; either side writes to the other; and a trip of minutes that has taken a day is noticed by the network itself — its
 * driver asked, its sender told, and staff given the case — until the driver says, in one tap, when it comes.
 */
describe('a person’s load on the road, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const kampala = { lat: 0.3476, lng: 32.5825 };
  const entebbe = { lat: 0.0512, lng: 32.4637 };
  const HOUR = 3_600_000;

  type Store = { get(id: string): Record<string, unknown>; set(id: string, f: Record<string, unknown>): void };
  let store: Store;
  let staff = '';
  let sender = '';
  let driver = '';
  let driverDid = '';
  let loadId = '';
  let code = '';

  async function aPerson(): Promise<string> {
    const phone = `+2567${digits()}5`;
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone });
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `road-${digits()}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email });
    return (await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: '48261', email, emailCode: mailed.body.code }).expect(201)).body.token.access_token as string;
  }
  function aDriver(name: string): string {
    const drivers = app.get(DriverService);
    const d = drivers.register({ displayName: name, fullName: `${name} Driver`, nationalId: `ID-RD-${digits()}`, mobile: `+2567${digits()}1`, licenceClasses: ['van'], licenceNumber: `L-${digits()}`, licenceExpiresAt: new Date(Date.now() + 365 * 86_400_000).toISOString() } as never);
    drivers.submitKyc(d.did, { idCopyRef: 'i', licenceCopyRef: 'l' });
    drivers.decideKyc(d.did, true);
    const van = app.get(VehicleService).register({ plate: `UBB ${digits().slice(0, 3)}Q`, vehicleClass: 'van', capacityKg: 1_000, ownerName: name, ownerDriverDid: d.did, baseFee: 0.5, pricePerKm: 0.1, registeredIn: 'UG' } as never);
    app.get(FleetService).couple(d.did, van.vehicleId);
    declared(app, 'driver', d.did);
    return d.did;
  }
  const driverToken = async (did: string) => (await http().post('/v1/auth/token').send({ role: 'driver', did, type: 'client_credentials' }).expect(201)).body.access_token as string;
  const bell = async (token: string) => (await http().get('/v1/sbg/notifications/inbox').set(bearer(token)).expect(200)).body.items as Array<{ kind: string; title: string; body: string; link?: string }>;
  const mine = async () => (await http().get('/v1/sbg/dispatch/posted').set(bearer(sender)).expect(200)).body.items.find((r: { freightId: string }) => r.freightId === loadId);
  const card = async () => (await http().get(`/v1/sbg/fleet/drivers/${driverDid}/claims`).set(bearer(driver)).expect(200)).body.claims.find((c: { ref: string }) => c.ref === loadId);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    staff = (await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token;
    store = (app.get(DispatchService) as unknown as { freights: Store }).freights;
    sender = await aPerson();
    driverDid = aDriver('Okello');
    driver = await driverToken(driverDid);
    const posted = await http()
      .post('/v1/sbg/dispatch/freight')
      .set(bearer(sender))
      .send({ description: 'A box of tools', pickupLocation: kampala, pickupLabel: 'Ntinda, Kampala', destLabel: 'Entebbe', destLocation: entebbe, weightKg: 20, contactPhone: '+256700123456' })
      .expect(201);
    loadId = posted.body.freightId;
    code = posted.body.code;
  });
  afterAll(async () => {
    await app?.close();
  });

  it('1 · nobody has it yet: nobody to write to', async () => {
    expect((await mine()).canMessage).toBeUndefined();
    await http().post('/v1/sbg/conversations').set(bearer(sender)).send({ freightId: loadId }).expect(400);
  });

  it('2 · taken: the sender writes first, the driver reads it in the same thread and answers', async () => {
    const at = new Date(Date.now() - 28 * HOUR).toISOString();
    store.set(loadId, { ...store.get(loadId), status: 'claimed', claimedBy: driverDid, claimedAt: at });
    expect((await mine()).canMessage).toBe(true);
    expect((await card()).canMessage).toBe(true);
    const thread = (await http().post('/v1/sbg/conversations').set(bearer(sender)).send({ freightId: loadId }).expect(201)).body;
    await http().post(`/v1/sbg/conversations/${thread.conversationId}/messages`).set(bearer(sender)).send({ body: 'Please ring at the gate' }).expect(201);
    expect((await http().post('/v1/sbg/conversations').set(bearer(driver)).send({ freightId: loadId }).expect(201)).body.conversationId).toBe(thread.conversationId);
    expect((await http().post('/v1/sbg/conversations').set(bearer(sender)).send({ freightId: loadId }).expect(201)).body.conversationId).toBe(thread.conversationId);
    expect((await bell(driver)).some((n) => n.kind === 'message' && String(n.link).includes(thread.conversationId))).toBe(true);
    // Somebody who neither sent it nor has it cannot begin one.
    const other = await http().post('/v1/sbg/conversations').set(bearer(await aPerson())).send({ freightId: loadId });
    expect(other.status).toBeGreaterThanOrEqual(400);
  });

  it('3 · the photographs its note names: the sender opens them, nobody else does, and no other picture opens this way', async () => {
    const png = (what: string) => `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(what)]).toString('base64')}`;
    const up = async (what: string, kind: string) => (await http().post('/v1/sbg/media').set(bearer(driver)).send({ kind, dataUrl: png(what) }).expect(201)).body.mediaId as string;
    const secured = await up('secured', 'securement');
    const licence = await up('licence', 'driving_licence');
    const at = new Date(Date.now() - 27 * HOUR).toISOString();
    store.set(loadId, { ...store.get(loadId), status: 'in_transit', pickedUpAt: at, carriage: { vehicleId: 'v', plate: 'UBB 1Q', vehicleClass: 'van', driverDid, at }, loadSafety: { at, securementPhotoRef: secured, confirmed: [] } });
    expect((await mine()).photos).toEqual([{ mediaId: secured, of: 'loaded', at }]);
    const open = (token: string, id: string) => http().get(`/v1/sbg/dispatch/freight/${loadId}/photos/${id}`).set(bearer(token));
    const seen = await open(sender, secured).expect(200);
    expect(seen.headers['content-type']).toMatch(/image\/png/);
    expect(seen.headers['cache-control']).toMatch(/no-store/);
    // The driver's licence is not this load's, whoever asks; the load's own is not for a stranger, nor for staff through this door.
    await open(sender, licence).expect(404);
    await open(await aPerson(), secured).expect(404);
    await open(await driverToken(aDriver('Kato')), secured).expect(404);
    await open(staff, secured).expect(404);
    await http().get(`/v1/sbg/dispatch/freight/${loadId}/photos/${secured}`).expect(401);
  });

  it('4 · a trip of minutes, a day on: its driver is asked, its sender told, staff given the case — each once', async () => {
    const late = (await mine()).late;
    expect(late).toMatchObject({ late: true });
    // Somebody is at it already — held at a border or for its seal, refused at the door: nobody is asked.
    const dispatch = app.get(DispatchService);
    expect(dispatch.overdueForStaff(store.get(loadId) as never)).toMatchObject({ hours: expect.any(Number) });
    for (const at of [{ held: { at: new Date().toISOString() } }, { refusal: { at: new Date().toISOString() } }]) expect(dispatch.overdueForStaff({ ...store.get(loadId), ...at } as never)).toBeUndefined();
    // 2026-12-29 — some hours late is no case before whoever sent it is told, and one from then on: it was a day.
    const five = new Date(Date.now() - 5.5 * HOUR).toISOString();
    const lately = { ...store.get(loadId), pickedUpAt: five, overdue: undefined };
    expect(dispatch.overdueForStaff(lately as never)).toBeUndefined();
    const expectedAt = new Date(dispatch.expectedAtOf(lately as never)!).toISOString();
    expect(dispatch.overdueForStaff({ ...lately, overdue: { expectedAt, askedAt: five } } as never)).toBeUndefined();
    expect(dispatch.overdueForStaff({ ...lately, overdue: { expectedAt, askedAt: five, toldAt: five } } as never)).toMatchObject({ hours: Math.floor((Date.now() - Date.parse(expectedAt)) / HOUR), expectedAt });
    const dispatcher = app.get(NotificationDispatcher);
    // Its own sweep may have run at start-up: whoever ran it, everybody hears it once.
    await dispatcher.sweepOverdue();
    await dispatcher.sweepOverdue();
    const asked = (await bell(driver)).filter((n) => n.kind === 'order_late');
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ title: `Is ${code} delivered?`, link: `/?go=loads&load=${encodeURIComponent(loadId)}` });
    expect((await bell(sender)).filter((n) => n.kind === 'order_late')).toHaveLength(0);
    // Two hours on, and the driver has not said.
    const f = store.get(loadId);
    store.set(loadId, { ...f, overdue: { ...(f.overdue as object), askedAt: new Date(Date.now() - 2 * HOUR).toISOString() } });
    await dispatcher.sweepOverdue();
    await dispatcher.sweepOverdue();
    expect((await bell(driver)).filter((n) => n.kind === 'order_late')).toHaveLength(1);
    const told = (await bell(sender)).filter((n) => n.kind === 'order_late');
    expect(told).toHaveLength(1);
    expect(told[0].title).toBe(`${code} is later than expected`);
    expect(told[0].link).toBe(`/?load=${loadId}&about=road`);
    expect(JSON.stringify(told)).not.toContain('Okello');
    expect((await mine()).late).toMatchObject({ late: true, asked: true });
    const cases = (await http().get('/v1/sbg/flag-cases').query({ kind: 'Load_Not_Arrived' }).set(bearer(staff)).expect(200)).body.items as Array<{ subject: string; severity: string }>;
    expect(cases.filter((c) => c.subject === code)).toMatchObject([{ severity: 'high' }]);
  });

  it('5 · the driver says when it comes, in one tap: the sender hears it, and the case is over', async () => {
    const say = (token: string, body: object) => http().post(`/v1/sbg/dispatch/freight/${loadId}/still-coming`).set(bearer(token)).send(body);
    await say(driver, { when: 'next year' }).expect(400);
    await say(staff, { when: 'hour' }).expect(403);
    await say(sender, { when: 'hour' }).expect(403);
    await say(await driverToken(aDriver('Mukasa')), { when: 'hour' }).expect(403);
    const observedAt = new Date().toISOString();
    expect((await say(driver, { when: 'hour', observedAt }).expect(201)).body.late).toMatchObject({ late: false, said: { when: 'hour' } });
    // Sent again from the phone's queue: the same tap, and one notice.
    await say(driver, { when: 'hour', observedAt }).expect(201);
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 5));
    const heard = (await bell(sender)).filter((n) => n.title === `${code} comes later`);
    expect(heard).toHaveLength(1);
    expect(heard[0].body).toMatch(/within the hour/);
    expect((await mine()).late).toMatchObject({ late: false, said: { when: 'hour' } });
    expect((await card()).late).toMatchObject({ said: { when: 'hour' } });
    await app.get(NotificationDispatcher).sweepOverdue();
    expect((await bell(driver)).filter((n) => n.title === `Is ${code} delivered?`)).toHaveLength(1);
    const cases = (await http().get('/v1/sbg/flag-cases').query({ kind: 'Load_Not_Arrived' }).set(bearer(staff)).expect(200)).body.items as Array<{ subject: string }>;
    expect(cases.some((c) => c.subject === code)).toBe(false);
  });

  it('6 · delivered: nothing is late any more, and the two still reach each other', async () => {
    store.set(loadId, { ...store.get(loadId), status: 'delivered', deliveredAt: new Date().toISOString() });
    const row = await mine();
    expect(row.late).toBeUndefined();
    expect(row.canMessage).toBe(true);
    await http().post(`/v1/sbg/dispatch/freight/${loadId}/still-coming`).set(bearer(driver)).send({ when: 'hour' }).expect(400);
  });

  it('7 · a breakdown, and another driver has it: the first one’s word is not theirs, and the sender writes to the one who has it', async () => {
    store.set(loadId, { ...store.get(loadId), status: 'in_transit', deliveredAt: undefined });
    expect((await mine()).late.said).toBeDefined();
    const first = (await http().post('/v1/sbg/conversations').set(bearer(sender)).send({ freightId: loadId }).expect(201)).body.conversationId;
    app.get(DispatchService).moveLoads([loadId], aDriver('Nansubuga'), { fromPlate: 'UBB 1Q', toDriverName: 'Nansubuga', breakdownId: 'bd_1', proof: 'office', by: 'did:office' });
    const row = await mine();
    expect(row.late).toMatchObject({ late: true });
    expect(row.late.said).toBeUndefined();
    expect((await http().post('/v1/sbg/conversations').set(bearer(sender)).send({ freightId: loadId }).expect(201)).body.conversationId).not.toBe(first);
  });
});
