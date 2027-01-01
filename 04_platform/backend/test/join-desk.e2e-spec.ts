import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { CONTENTS_PNG } from './content-photo';
import { staffOnboardsShop } from './staff-onboards-a-shop';

type Auth = Record<string, string>;

/**
 * 2027-01-01 — LETTING SOMEBODY IN, OVER THE WIRE (join-desk.types.ts): what staff who check people read and decide, step by step, by two of
 * them where something is not the same, in their own countries only. The rules themselves: src/modules/pudo/join-desk.spec.ts.
 */
describe('letting somebody in — over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string): Auth => ({ authorization: `Bearer ${token}` });
  const tag = String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const signIn = async (email: string, password: string) => (await http().post('/v1/sbg/operators/login').send({ email, password }).expect(201)).body.token.access_token as string;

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

  it('holds the photos against what they told us, and lets a second person decide where something is not the same', async () => {
    const setup = bearer((await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token as string);
    const amina = { email: `amina-${tag}@sbg.test`, name: `Amina ${tag}`, roles: ['support', 'vetting', 'money', 'admin', 'languages'] };
    const first = bearer(await signIn(amina.email, (await http().post('/v1/sbg/operators').set(setup).send(amina).expect(201)).body.temporaryPassword));
    const join = async (name: string, roles: string[], countries: string[], approver: Auth): Promise<Auth> => {
      const who = { email: `${name}-${tag}@sbg.test`, name: `${name} ${tag}`, roles, countries };
      const asked = (await http().post('/v1/sbg/operators/proposals').set(first).send(who).expect(201)).body;
      const invited = (await http().post(`/v1/sbg/operators/proposals/${asked.proposalId}/approve`).set(approver).expect(201)).body;
      await http().post('/v1/sbg/operators/welcome').send({ token: invited.link.split('#welcome=')[1], code: invited.joinCode, signedAs: 'Typed by themselves', password: `${who.email}-pw-9` }).expect(201);
      return bearer(await signIn(who.email, `${who.email}-pw-9`));
    };
    const brian = await join('brian', ['admin', 'vetting'], ['*'], setup);
    const zara = await join('zara', ['vetting'], ['ZM'], brian);
    const sara = await join('sara', ['support'], ['*'], brian);

    const day = { open: '07:00', close: '20:00' };
    const shop = (
      await staffOnboardsShop(() => http(), first, {
        shopName: `Joining ${tag}`, zone: 'Nairobi', country: 'KE', location: { lat: -1.286, lng: 36.817 }, landmark: 'by the market', shelf: { rows: 3, cols: 3 },
        openingHours: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day },
        fullName: 'Sarah Wanjiku', nationalId: `27${tag}`, mobile: `+2547${tag}4`, deviceImei: `IMEI-JD-${tag}`,
        requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true },
      })
    ).body;
    const own = bearer((await http().post('/v1/auth/token').send({ role: 'agent', did: shop.did }).expect(201)).body.access_token);
    const photo = async (kind: string) => (await http().post('/v1/sbg/media').set(own).send({ kind, dataUrl: CONTENTS_PNG }).expect(201)).body.mediaId as string;
    const papers = async () => http().post(`/v1/sbg/agents/${shop.did}/submit-kyc`).set(own).send({ idCopyRef: await photo('kyc_id'), tradingLicenceRef: await photo('kyc_licence'), shopPhotoRefs: [await photo('shop')] }).expect(201);
    await papers();
    const at = `/v1/sbg/joining/${encodeURIComponent(`shop~${shop.did}`)}`;

    // Who may: staff who check people, in that country. Nobody else, the shop itself included.
    const sheet = (await http().get(at).set(first).expect(200)).body;
    expect(sheet).toMatchObject({ kind: 'shop', person: 'Sarah Wanjiku', numberHeld: true, seconds: [`brian ${tag}`] });
    expect(JSON.stringify(sheet)).not.toContain(`27${tag}`);
    await http().get(at).set(sara).expect(403);
    await http().get(at).set(own).expect(403);
    expect([403, 404]).toContain((await http().get(at).set(zara)).status);
    expect([403, 404]).toContain((await http().post(`${at}/back`).set(zara).send({ reason: 'Send a sharper photo of your card, please.' })).status);

    // The number on the card: the same or not.
    expect((await http().post(`${at}/number`).set(first).send({ end: tag.slice(-4) }).expect(200)).body).toEqual({ same: true });
    expect((await http().post(`${at}/number`).set(first).send({ end: 'zzzz' }).expect(200)).body).toEqual({ same: false });

    // Another name on the card: asked with why, and a second person lets them in.
    const answers = { sameName: false, numberEnd: tag.slice(-4), idValid: 'yes', licenceSame: true, licenceUntil: '2099-12-31', placeSame: true };
    await http().post(`${at}/let-in`).set(first).send(answers).expect(400);
    const asked = (await http().post(`${at}/let-in`).set(first).send({ ...answers, why: 'The card carries the name from before they married; seen in a video call.' }).expect(200)).body;
    expect(asked).toMatchObject({ state: 'waits', row: { differs: ['name'], by: `Amina ${tag}`, yours: true } });
    expect((await http().get('/v1/sbg/joining').set(brian).expect(200)).body.items).toEqual([expect.objectContaining({ state: 'waits', yours: false })]);
    expect((await http().get('/v1/sbg/joining').set(zara).expect(200)).body.items).toEqual([]);
    await http().post(`${at}/second`).set(first).send({ at: asked.row.at }).expect(403);
    expect((await http().post(`${at}/second`).set(brian).send({ at: asked.row.at }).expect(200)).body).toMatchObject({ state: 'in', row: { second: `brian ${tag}` } });
    expect((await http().get(`/v1/sbg/agents/${shop.did}`).set(first).expect(200)).body).toMatchObject({ licence: { expiresAt: '2099-12-31' } });
    await http().get(at).set(first).expect(400);
  });
});
