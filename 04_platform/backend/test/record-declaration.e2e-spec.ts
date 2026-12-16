import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { ruleBookOf, useCountryRuleBook } from '../src/modules/pudo/country-checklist';
import { CountryChecklistService } from '../src/modules/pudo/country-checklist.service';
import { RecordDeclarationService } from '../src/modules/pudo/record-declaration.service';
import { declared } from './declared';
import { staffOnboardsShop } from './staff-onboards-a-shop';

/**
 * 2026-12-16 — A DECLARATION MISSING, over the wire (E5). A shop let in where its country's law asked no criminal record; the country's
 * tick list turns it on. The shop keeps working; vetting staff read it on their queue; its owner is asked once, reads it from their own
 * sign-in and declares it there; nobody else declares for it — not its counter, not another shop, not staff.
 */
describe('a declaration missing, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  let operator: Record<string, string> = {};

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    operator = bearer((await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token);
  });

  afterAll(async () => {
    // The server's own book again, for whatever runs after.
    useCountryRuleBook(app?.get(CountryChecklistService));
    await app?.close();
  });

  async function aShop(): Promise<{ did: string; owner: Record<string, string> }> {
    const u = digits();
    const name = `Duka Rekodi ${u}`;
    const day = { open: '08:00', close: '18:00' };
    const reg = await staffOnboardsShop(() => http(), operator, { shopName: name, zone: `ZR${u}`, location: { lat: -1.2, lng: 36.8 }, landmark: 'by the market', shelf: { rows: 3, cols: 3 }, openingHours: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: null }, fullName: `${name} owner`, nationalId: `ID-${u}`, mobile: `+2547${u}3`, deviceImei: `IMEI-${u}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1' } });
    const did = reg.body.did as string;
    const owner = bearer((await http().post('/v1/auth/token').send({ role: 'agent', did }).expect(201)).body.access_token);
    const photo = async (kind: string) => (await http().post('/v1/sbg/media').set(owner).send({ kind, dataUrl: `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`${kind}:${did}`)]).toString('base64')}` }).expect(201)).body.mediaId as string;
    await http().post(`/v1/sbg/agents/${did}/submit-kyc`).set(owner).send({ idCopyRef: await photo('kyc_id'), tradingLicenceRef: await photo('kyc_licence'), shopPhotoRefs: [await photo('shop')] }).expect(201);
    await http().post(`/v1/sbg/agents/${did}/kyc-decision`).set(operator).send({ approve: true, licenceExpiresAt: '2099-12-31' }).expect(201);
    declared(app, 'shop', did);
    return { did, owner };
  }

  it('let in where nothing was asked; asked now: listed for vetting, asked once, declared by its owner alone — and never stopped', async () => {
    useCountryRuleBook(ruleBookOf({}));
    const { did, owner } = await aShop();
    const other = await aShop();
    const door = `/v1/sbg/agents/${did}/record-declaration`;
    expect((await http().get(door).set(owner).expect(200)).body).toEqual({ missing: false });
    // Nothing asked: nothing to declare, and nothing kept.
    expect((await http().post(door).set(owner).send({ declare: true }).expect(400)).body).toMatchObject({ code: 'INVALID_STATE', detail: expect.stringMatching(/asks no criminal record/) });

    const before = (await http().get(`/v1/sbg/agents/${did}`).set(owner).expect(200)).body.status as string;
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['shop'] } } as never }));
    expect((await http().get(door).set(owner).expect(200)).body).toEqual({ missing: true });
    const rows = (await http().get('/v1/sbg/record-declarations/missing').query({ q: did }).set(operator).expect(200)).body;
    expect(rows.items).toEqual([expect.objectContaining({ kind: 'shop', id: did, country: 'KE' })]);
    app.get(RecordDeclarationService).ask();
    const asked = (await http().get('/v1/sbg/record-declarations/missing').query({ q: did }).set(operator).expect(200)).body.items[0];
    expect(asked.askedAt).toEqual(expect.any(String));
    // Still taking parcels in: the shop is not stopped by it.
    expect((await http().get(`/v1/sbg/agents/${did}`).set(owner).expect(200)).body.status).toBe(before);

    // Another shop, and staff: never for it. Only a tick, never anything else.
    await http().get(door).set(other.owner).expect(403);
    await http().post(door).set(other.owner).send({ declare: true }).expect(403);
    await http().post(door).set(operator).send({ declare: true }).expect(403);
    await http().post(door).set(owner).send({ declare: false }).expect(400);

    expect((await http().post(door).set(owner).send({ declare: true }).expect(201)).body).toEqual({ missing: false });
    expect((await http().get('/v1/sbg/record-declarations/missing').query({ q: did }).set(operator).expect(200)).body.items).toEqual([]);
    useCountryRuleBook(ruleBookOf({}));
  });
});
