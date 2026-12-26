import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AGREED } from './agreed';

/**
 * 2026-12-26 — A FORM BEGUN IN THE BUSINESS APP, over the wire (the owner: "Fix the weaknesses, also for the business app"). What
 * somebody typed is kept for them while they type, read back on the phone that closed the app or at the office's computer, and is
 * nobody else's: not a colleague's, not another business's, not our staff's.
 */
describe('a form begun in a business', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const tag = Math.random().toString(36).slice(2, 8);
  let seq = 0;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

  async function aPerson(): Promise<{ phone: string; token: string }> {
    seq += 1;
    const phone = `+2547${String(Math.floor(Math.random() * 9_000_000) + 1_000_000)}${seq}`.slice(0, 13);
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone });
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `begun-${tag}-${seq}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email });
    const enrolled = await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: '48261', email, emailCode: mailed.body.code }).expect(201);
    return { phone, token: enrolled.body.token.access_token };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
  });

  it('is kept while it is typed and read back by that person alone, a viewer’s too — never a colleague’s, another business’s or ours', async () => {
    const owner = await aPerson();
    const made = (await http().post('/v1/sbg/business').set(bearer(owner.token)).send({ name: `Mlima ${tag}`, country: 'KE', registrationNo: `BG-${tag}`, activities: ['shipper'], yourName: 'Mlima Owner' }).expect(201)).body;
    const mine = bearer(made.token.access_token);
    const { entityId } = made.business;
    const form = { way: 'export', mode: 'sea', at: 1, basics: { goods: 'Coffee', from: 'KE', to: 'NL' }, sea: { reference: 'BK-1' } };

    expect((await http().get('/v1/sbg/business/me/begun/trade').set(mine).expect(200)).body).toEqual({});
    expect((await http().put('/v1/sbg/business/me/begun/trade').set(mine).send({ form }).expect(200)).body).toEqual({ kept: true });
    // The whole of it, whatever is in it: the server asks nothing of a form that is not sent yet.
    expect((await http().get('/v1/sbg/business/me/begun/trade').set(mine).expect(200)).body).toEqual({ begun: { form, savedAt: expect.any(String) } });
    await http().put('/v1/sbg/business/me/begun/trade').set(mine).send({ form: 'text' }).expect(400);

    // A colleague who may only look on reads none of it, and keeps their own.
    const viewer = await aPerson();
    await http().post('/v1/sbg/business/me/members').set(mine).send({ phone: viewer.phone, name: 'Mlima Viewer', role: 'viewer' }).expect(201);
    const invite = (await http().get('/v1/sbg/business/mine').set(bearer(viewer.token)).expect(200)).body.items.find((i: { entityId: string }) => i.entityId === entityId);
    await http().post(`/v1/sbg/business/invitations/${invite.memberId}/accept`).set(bearer(viewer.token)).expect(201);
    const theirs = bearer((await http().post(`/v1/sbg/business/${entityId}/session`).set(bearer(viewer.token)).expect(201)).body.token.access_token);
    expect((await http().get('/v1/sbg/business/me/begun/trade').set(theirs).expect(200)).body).toEqual({});
    await http().put('/v1/sbg/business/me/begun/trade').set(theirs).send({ form: { at: 0 } }).expect(200);
    await http().delete('/v1/sbg/business/me/begun/trade').set(theirs).expect(200);
    expect((await http().get('/v1/sbg/business/me/begun/trade').set(mine).expect(200)).body.begun.form).toEqual(form);

    // Our staff, somebody signed in but in no business, and nobody at all.
    const staff = (await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token;
    await http().get('/v1/sbg/business/me/begun/trade').set(bearer(staff)).expect(403);
    await http().get('/v1/sbg/business/me/begun/trade').set(bearer(owner.token)).expect(403);
    await http().get('/v1/sbg/business/me/begun/trade').expect(401);

    // Sent, or started again: gone.
    expect((await http().delete('/v1/sbg/business/me/begun/trade').set(mine).expect(200)).body).toEqual({ kept: false });
    expect((await http().get('/v1/sbg/business/me/begun/trade').set(mine).expect(200)).body).toEqual({});
  });
});
