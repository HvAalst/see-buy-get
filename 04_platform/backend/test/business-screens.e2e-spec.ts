import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { DispatchService } from '../src/modules/pudo/dispatch.service';
import { AGREED } from './agreed';

/**
 * 2026-12-24 — A BUSINESS'S SCREEN, over the wire (the owner: "open the sbg app and connect the screen in a smart way", "yes pls,
 * build it"). A television opens seebuyget.com/tv and shows a code; one of the business's people scans it in the Business app; it
 * shows what is coming in and going out, by itself, with nobody signed in on it — and no price, name or address, for a visitor may
 * stand before it. What it shows is changed, and it is taken off, from the phone.
 */
describe('a business’s screen, connected from its phone', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let staff = '';
  const tag = Math.random().toString(36).slice(2, 8);
  let seq = 0;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

  async function aPerson(): Promise<{ phone: string; token: string }> {
    seq += 1;
    const phone = `+2547${String(Math.floor(Math.random() * 9_000_000) + 1_000_000)}${seq}`.slice(0, 13);
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone });
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `scr-${tag}-${seq}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email });
    const enrolled = await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: '48261', email, emailCode: mailed.body.code }).expect(201);
    return { phone, token: enrolled.body.token.access_token };
  }

  async function aBusiness(name: string, activities: string[]): Promise<{ token: string; entityId: string; join: (role: 'booker' | 'viewer') => Promise<string> }> {
    const owner = await aPerson();
    const created = await http().post('/v1/sbg/business').set(bearer(owner.token)).send({ name: `${name} ${tag}`, country: 'KE', registrationNo: `SCR-${tag}-${seq}`, activities, yourName: `${name} Owner` }).expect(201);
    const token = created.body.token.access_token as string;
    const entityId = created.body.business.entityId as string;
    const join = async (role: 'booker' | 'viewer') => {
      const who = await aPerson();
      await http().post('/v1/sbg/business/me/members').set(bearer(token)).send({ phone: who.phone, name: `${name} ${role}`, role }).expect(201);
      const invite = (await http().get('/v1/sbg/business/mine').set(bearer(who.token)).expect(200)).body.items.find((i: { entityId: string }) => i.entityId === entityId);
      await http().post(`/v1/sbg/business/invitations/${invite.memberId}/accept`).set(bearer(who.token)).expect(201);
      return (await http().post(`/v1/sbg/business/${entityId}/session`).set(bearer(who.token)).expect(201)).body.token.access_token as string;
    };
    return { token, entityId, join };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    staff = (await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('shows what is coming in to it and, on its supplier’s screen, going out — never a price, a name or an address', async () => {
    const yard = await aBusiness('Jenga Builders', ['receiver']);
    const booker = await yard.join('booker');
    const viewer = await yard.join('viewer');
    const supplier = await aBusiness('Mlima Cement', ['shipper']);
    const site = (await http().post(`/v1/sbg/entities/${yard.entityId}/sites`).set(bearer(yard.token)).send({ kind: 'delivery', name: 'Mombasa Road yard', location: { lat: -1.33, lng: 36.88 } }).expect(201)).body;
    const point = (await http().post(`/v1/sbg/business/me/receiving/${site.siteId}`).set(bearer(yard.token)).expect(201)).body;
    const posted = (
      await http()
        .post('/v1/sbg/dispatch/freight')
        .set(bearer(supplier.token))
        .send({ description: 'Cement, 40 bags', pickupLocation: { lat: -1.42, lng: 36.95 }, pickupLabel: 'Athi River works', destLabel: 'x', weightKg: 2000, packaging: 'bagged', packages: 40, pickupCountry: 'KE', destCountry: 'KE', receivingPoint: point.code, receiverRef: 'PO-7781', maxSpend: 45000 })
        .expect(201)
    ).body;

    // The television shows a code. A viewer connects nothing; staff are refused by name; nobody without a sign-in.
    const shown = (await http().post('/v1/sbg/tv/ask').expect(201)).body;
    const connect = (who: string, body: Record<string, unknown> = {}) => http().post('/v1/sbg/business/me/screens').set(bearer(who)).send({ code: shown.code, name: 'Loading dock', ...body });
    await connect(viewer).expect(403);
    await connect(staff).expect(403);
    await http().post('/v1/sbg/business/me/screens').send({ code: shown.code, name: 'Loading dock' }).expect(401);
    await connect(booker, { shows: 'prices' }).expect(400);
    const screen = (await connect(booker).expect(201)).body;
    expect(screen).toMatchObject({ name: 'Loading dock', shows: 'both', connectedBy: 'Jenga Builders booker', on: false });

    // The television asks after itself, keeps its key, and reads its board.
    const mine = (await http().post('/v1/sbg/tv/collect').send({ secret: shown.secret }).expect(200)).body;
    expect(mine).toEqual({ state: 'connected', kind: 'business', key: `${screen.screenId}.${shown.secret}`, place: `Jenga Builders ${tag}`, screenName: 'Loading dock' });
    const board = async () => (await http().post('/v1/sbg/tv/board').send({ key: mine.key }).expect(200)).body;
    const first = await board();
    expect(first).toMatchObject({ businessName: `Jenga Builders ${tag}`, screenName: 'Loading dock', clock: 'Africa/Nairobi', in: { rows: [{ ref: 'PO-7781', place: 'Mombasa Road yard', packages: 40, state: 'waiting' }], more: 0 }, out: { rows: [] } });

    // A driver has it and is on the way: the plate to look out for, and no more of who.
    const store = (app.get(DispatchService) as unknown as { freights: { get(id: string): Record<string, unknown>; set(id: string, f: Record<string, unknown>): void } }).freights;
    const at = new Date().toISOString();
    store.set(posted.freightId, { ...store.get(posted.freightId), status: 'in_transit', claimedBy: 'did:glos:somebody', claimedAt: at, pickedUpAt: at, lockedPrice: 41000, carriage: { vehicleId: 'v1', plate: 'KDA 123X', vehicleClass: 'V4_TRUCK', driverDid: 'did:glos:somebody', at } });
    const second = await board();
    expect(second.in.rows[0]).toMatchObject({ ref: 'PO-7781', state: 'on_the_way', plate: 'KDA 123X' });
    expect(second.in.onTheWay).toBe(1);
    expect(JSON.stringify(second)).not.toMatch(/45000|41000|Mlima|Athi River|Cement|booker|did:/);

    // The supplier's own screen: the same load going out, to a town; the receiver is not named.
    const theirs = (await http().post('/v1/sbg/tv/ask').expect(201)).body;
    const out = (await http().post('/v1/sbg/business/me/screens').set(bearer(supplier.token)).send({ code: theirs.code, name: 'Office', shows: 'out' }).expect(201)).body;
    const outBoard = (await http().post('/v1/sbg/tv/board').send({ key: `${out.screenId}.${theirs.secret}` }).expect(200)).body;
    expect(outBoard.in).toBeUndefined();
    expect(outBoard.out.rows).toEqual([expect.objectContaining({ ref: posted.code, state: 'on_the_way', packages: 40, place: expect.any(String) })]);
    expect(JSON.stringify(outBoard)).not.toMatch(/Jenga|Mombasa Road|PO-7781|45000|41000/);

    // From the phone: only what goes out; read by a viewer, changed by none; and the board follows.
    await http().put(`/v1/sbg/business/me/screens/${screen.screenId}`).set(bearer(viewer)).send({ shows: 'out' }).expect(403);
    await http().put(`/v1/sbg/business/me/screens/${screen.screenId}`).set(bearer(supplier.token)).send({ shows: 'out' }).expect(404);
    await http().put(`/v1/sbg/business/me/screens/${screen.screenId}`).set(bearer(yard.token)).send({ shows: 'out', name: 'Gate' }).expect(200);
    expect(await board()).toMatchObject({ screenName: 'Gate', out: { rows: [] } });
    expect((await board()).in).toBeUndefined();
    const listed = (await http().get('/v1/sbg/business/me/screens').set(bearer(viewer)).expect(200)).body;
    expect(listed).toMatchObject({ connected: 1, most: 10, places: [{ siteId: site.siteId, name: 'Mombasa Road yard' }], items: [{ name: 'Gate', shows: 'out', on: true }] });
    expect(JSON.stringify(listed)).not.toContain(shown.secret);
    await http().get('/v1/sbg/business/me/screens').set(bearer(staff)).expect(403);

    // Taken off: its board is gone at the next reading, and it is told to show a new code. Kept, with who did it.
    await http().post(`/v1/sbg/business/me/screens/${screen.screenId}/remove`).set(bearer(viewer)).expect(403);
    await http().post(`/v1/sbg/business/me/screens/${screen.screenId}/remove`).set(bearer(yard.token)).expect(201);
    expect((await http().post('/v1/sbg/tv/board').send({ key: mine.key }).expect(401)).body.detail).toMatch(/taken off/);
    expect((await http().post('/v1/sbg/tv/collect').send({ secret: shown.secret }).expect(200)).body).toEqual({ state: 'gone' });
    expect((await http().get('/v1/sbg/business/me/screens').set(bearer(yard.token)).expect(200)).body).toMatchObject({ connected: 0, items: [{ removedBy: 'Jenga Builders Owner' }] });
  });
});
