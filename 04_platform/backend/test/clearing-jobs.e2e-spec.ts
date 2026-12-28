import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { EntityService } from '../src/foundation/entity/entity.service';
import { AGREED } from './agreed';
import { keepsConduct, licensed } from './licensed';

/**
 * 2026-12-28 — CLEARING WORK PUT OUT FOR AGENTS TO TAKE, over the wire (the owner: "shouldn't we advertise it for registered clearance
 * agents to take the clearance job?"). A sender with a load over the border asks the agents; two offer; it chooses one, and that agent is
 * appointed on the load with its fee agreed. Anybody reads that there is work, never whose; staff read all of it and act on none.
 */
describe('clearing work put out for agents to take, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let operator = '';
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const authorise = { representation: 'direct', declare: true };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    operator = (await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token;
  });

  afterAll(async () => {
    await app?.close();
  });

  async function aBusiness(name: string, activities: string[]): Promise<{ token: string; entityId: string; name: string }> {
    const n = digits();
    const phone = `+2547${n}4`.slice(0, 13);
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone });
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `jobs-${n}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email });
    const person = (await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: '48261', email, emailCode: mailed.body.code }).expect(201)).body.token.access_token as string;
    const made = (await http().post('/v1/sbg/business').set(bearer(person)).send({ name: `${name} ${n}`, country: 'KE', registrationNo: `REG-JOB-${n}`, activities, yourName: 'Achieng' }).expect(201)).body;
    return { token: made.token.access_token, entityId: made.business.entityId, name: made.business.name };
  }

  /** Checked by our staff: the business test has the path itself. */
  const checked = (entityId: string) => {
    app.get(EntityService).get(entityId).business!.verification.state = 'verified';
  };

  it('goes out on a load, is offered on, and the one chosen is appointed on it with its fee agreed', async () => {
    const sender = await aBusiness('Busia Coffee', ['shipper']);
    const first = await aBusiness('Malaba Clearing', ['clearing_agent']);
    const second = await aBusiness('Border Agents', ['clearing_agent']);
    const other = await aBusiness('Other Goods', ['shipper']);
    const load = (await http().post('/v1/sbg/dispatch/freight').set(bearer(sender.token)).send({ description: 'Maize flour, 200 bags', pickupLocation: { lat: 0.46, lng: 34.11 }, pickupLabel: 'Busia store', destLabel: 'Kampala depot', destLocation: { lat: 0.31, lng: 32.58 }, weightKg: 10000, packaging: 'bagged', pickupCountry: 'KE', destCountry: 'UG' }).expect(201)).body;
    const fileId = `${load.freightId}:export`;
    const file = (who: { token: string }) => http().get('/v1/sbg/business/me/clearing-jobs/file').query({ fileKind: 'freight', fileId }).set(bearer(who.token));
    const work = (who: { token: string }) => http().get('/v1/sbg/business/me/clearing-work').set(bearer(who.token));

    // Its own file alone, read before and after; another business is told there is none, and staff do not put work out.
    expect((await file(sender).expect(200)).body).toMatchObject({ code: load.code, country: 'KE', way: 'export', mode: 'road', mayPut: true, goods: 'Maize flour, 200 bags' });
    expect((await file(other)).status).toBe(404);
    const body = { fileKind: 'freight', fileId, placeId: 'border-ke-ug-malaba', kinds: ['bulk_breakbulk'], goods: 'Maize flour, 200 bags', words: 'Leaves on Friday' };
    expect((await http().post('/v1/sbg/business/me/clearing-jobs').set(bearer(operator)).send(body)).status).toBe(403);
    expect((await http().post('/v1/sbg/business/me/clearing-jobs').set(bearer(sender.token)).send({ ...body, kinds: ['nonsense'] })).status).toBe(400);
    const job = (await http().post('/v1/sbg/business/me/clearing-jobs').set(bearer(sender.token)).send(body).expect(201)).body;
    expect(job).toMatchObject({ state: 'open', place: 'Malaba', country: 'KE', offers: [] });

    // Anybody reads that there is work at Malaba, and nothing of whose or what.
    const open = (await http().get('/v1/sbg/clearing-jobs/open').query({ placeId: 'border-ke-ug-malaba' }).expect(200)).body.items;
    expect(open).toHaveLength(1);
    expect(JSON.stringify(open)).not.toMatch(/flour|Busia|Friday|FRT/);
    expect((await http().get('/v1/sbg/clearance-places/activity').expect(200)).body.items).toContainEqual({ placeId: 'border-ke-ug-malaba', agents: 0, jobs: 1 });

    // An agent reads the goods and why it may not offer yet; the door says the same; then it may.
    expect((await work(first).expect(200)).body.items[0]).toMatchObject({ jobId: job.jobId, goods: 'Maize flour, 200 bags', whyNot: 'company' });
    const at = (p: string) => `/v1/sbg/business/me/clearing-work/${job.jobId}/${p}`;
    expect((await http().post(at('offer')).set(bearer(first.token)).send({ amount: 12000, currency: 'KES' }).expect(400)).body.detail).toMatch(/must check your business/);
    for (const a of [first, second]) {
      checked(a.entityId);
      licensed(app, a.entityId);
      keepsConduct(app, a.entityId);
    }
    expect((await http().post(at('offer')).set(bearer(other.token)).send({ amount: 12000, currency: 'KES' })).status).toBe(403);
    expect((await http().post(at('offer')).set(bearer(first.token)).send({ amount: -1, currency: 'KES' })).status).toBe(400);
    expect((await http().post(at('offer')).set(bearer(first.token)).send({ amount: 12000, currency: 'KES', words: 'Two days' }).expect(201)).body).toMatchObject({ mine: { amount: 12000 } });
    await http().post(at('offer')).set(bearer(second.token)).send({ amount: 9000, currency: 'KES' }).expect(201);
    expect(JSON.stringify((await work(second).expect(200)).body)).not.toMatch(/12000|Malaba Clearing/);
    await http().post(at('offer/withdraw')).set(bearer(second.token)).expect(201);
    await http().post(at('offer')).set(bearer(second.token)).send({ amount: 9500, currency: 'KES' }).expect(201);

    // The sender reads both, in the order they came; choosing asks the signed authorisation, as every appointment does.
    const offers = (await file(sender).expect(200)).body.job.offers;
    expect(offers.map((o: { name: string; amount: number }) => [o.name, o.amount])).toEqual([[first.name, 12000], [second.name, 9500]]);
    expect(offers[0].firm).toMatchObject({ id: first.entityId });
    const choose = (send: object, who = sender) => http().post(`/v1/sbg/business/me/clearing-jobs/${job.jobId}/choose`).set(bearer(who.token)).send(send);
    expect((await choose({ offerId: offers[0].offerId }).expect(400)).body).toMatchObject({ params: { field: 'authorise' } });
    expect((await choose({ offerId: offers[0].offerId, authorise }, other)).status).toBe(404);
    expect((await choose({ offerId: offers[0].offerId, authorise }).expect(201)).body).toMatchObject({ state: 'taken' });

    // The agent is on the load for that side, with its fee agreed; the other no longer reads the work; nobody else may choose again.
    const clearing = (await http().get(`/v1/sbg/dispatch/freight/${load.freightId}/clearing`).set(bearer(sender.token)).expect(200)).body;
    expect(clearing.agents).toEqual([expect.objectContaining({ side: 'export', entityId: first.entityId })]);
    expect(clearing.sides.find((s: { side: string }) => s.side === 'export').fee).toMatchObject({ amount: 12000, currency: 'KES', note: 'Two days', agreedAt: expect.any(String), issuer: { entityId: first.entityId } });
    expect((await work(second).expect(200)).body.items).toEqual([]);
    expect((await choose({ offerId: offers[1].offerId, authorise })).status).toBe(400);
    expect((await http().get('/v1/sbg/clearing-jobs/open').query({ placeId: 'border-ke-ug-malaba' }).expect(200)).body.items).toEqual([]);

    // Staff read the whole of it.
    expect((await http().get('/v1/sbg/clearing/jobs').set(bearer(operator)).expect(200)).body.items[0]).toMatchObject({ jobId: job.jobId, traderName: sender.name, takenBy: first.name, state: 'taken', fileCode: load.code });
    expect((await http().get('/v1/sbg/clearing/jobs').set(bearer(sender.token))).status).toBe(403);
  });

  it('goes out on an import too, and is taken off again', async () => {
    const importer = await aBusiness('Nyali Tiles', ['importer']);
    const agent = await aBusiness('Kilindini Agents', ['clearing_agent']);
    checked(agent.entityId);
    licensed(app, agent.entityId);
    keepsConduct(app, agent.entityId);
    const made = (await http().post('/v1/sbg/imports').set(bearer(importer.token)).send({ goodsDescription: 'Ceramic tiles', originCountry: 'CN', destCountry: 'KE', destPort: 'Mombasa', mode: 'sea' }).expect(201)).body;
    const importId = (made.importId ?? made.consignment?.importId) as string;
    const file = () => http().get('/v1/sbg/business/me/clearing-jobs/file').query({ fileKind: 'import', fileId: importId }).set(bearer(importer.token)).expect(200);
    expect((await file()).body).toMatchObject({ way: 'import', mode: 'sea', at: { placeId: 'port-ke-mombasa' }, mayPut: true });
    const put = () => http().post('/v1/sbg/business/me/clearing-jobs').set(bearer(importer.token)).send({ fileKind: 'import', fileId: importId, placeId: 'port-ke-mombasa', kinds: ['sea_container'], goods: 'Ceramic tiles' });
    const job = (await put().expect(201)).body;
    // The one agent of the country heard of it: the bell says so and opens it.
    expect(job.told).toBeGreaterThanOrEqual(1);
    expect((await put()).status).toBe(409);
    await http().post(`/v1/sbg/business/me/clearing-jobs/${job.jobId}/withdraw`).set(bearer(importer.token)).expect(201);
    const again = (await put().expect(201)).body;
    const mine = (await http().post(`/v1/sbg/business/me/clearing-work/${again.jobId}/offer`).set(bearer(agent.token)).send({ amount: 30000, currency: 'KES' }).expect(201)).body.mine;
    await http().post(`/v1/sbg/business/me/clearing-jobs/${again.jobId}/choose`).set(bearer(importer.token)).send({ offerId: mine.offerId, authorise }).expect(201);
    const detail = (await http().get(`/v1/sbg/imports/${importId}`).set(bearer(importer.token)).expect(200)).body;
    expect(detail).toMatchObject({ agentEntityId: agent.entityId, status: 'appointed' });
    expect(JSON.stringify(detail)).toContain('30000');
  });
});
