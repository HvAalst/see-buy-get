import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AGREED } from './agreed';

/**
 * 2026-12-23 — INVOICE DETAILS FIRST, OVER THE WIRE (the owner: "we can make it mandatory right? like not being able to continue/start the
 * process of using our paid service"). In Ethiopia, where a company of ours makes the invoices: a shop and a hub send no papers, a courier
 * starts no shift and a store pays nothing in before what its invoice must carry is given; given, the same call goes on to what it asked
 * before. In Kenya, whose tax office takes each invoice itself, nothing is asked. Each door is wired to the service that says so: one left
 * out would let everybody through without a word.
 */
describe('invoice details first, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let operator: { authorization: string };
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const as = async (role: string, did: string) => bearer((await http().post('/v1/auth/token').send({ role, did }).expect(201)).body.access_token as string);
  /** The refusal's code, or nothing where the call went through or was refused for something else that is not ours to say here. */
  const codeOf = (r: { status: number; body: { code?: string } }) => (r.status < 300 ? 'went through' : r.body.code);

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
    await app?.close();
  });

  const aShop = async (country: string, town: string) => {
    const u = digits();
    const did = (
      await http().post('/v1/sbg/agents').set(operator).send({
        shopName: `Duka ${u}`, zone: `DF${u}`, country, physicalAddress: town, landmark: 'by the market',
        fullName: 'Owner', nationalId: `ID-DF-${u}`, mobile: `+2547${u}9`, deviceImei: `IMEI-DF-${u}`,
        requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true },
      }).expect(201)
    ).body.did as string;
    return { did, token: await as('agent', did) };
  };
  const papers = { idCopyRef: 'none', tradingLicenceRef: 'none2', shopPhotoRefs: ['none3'] };

  it('a shop: refused with what is missing; its answer that it has no VAT number is enough, and then its papers are looked at', async () => {
    const shop = await aShop('ET', 'Addis Ababa');
    const send = () => http().post(`/v1/sbg/agents/${shop.did}/submit-kyc`).set(shop.token).send(papers);
    const refused = await send();
    expect([refused.status, refused.body.code, refused.body.params]).toEqual([409, 'INVOICE_DETAILS_NEEDED', { field: 'vatNumber' }]);
    const view = (await http().get(`/v1/sbg/self-billing/shop/${shop.did}`).set(shop.token).expect(200)).body;
    expect(view.details).toMatchObject({ needed: true, missing: ['vat_number'] });
    expect((await http().post(`/v1/sbg/self-billing/shop/${shop.did}/details`).set(shop.token).send({ vatNumber: '' }).expect(201)).body).toMatchObject({ needed: false, missing: [] });
    // The next thing asked of its papers: that the pictures are its own.
    expect(codeOf(await send())).toBe('PHOTO_REQUIRED');
  });

  it('a hub the same; in Kenya neither is asked', async () => {
    const u = digits();
    const phone = `+2517${u}1`;
    const code = (await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201)).body.code as string;
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code }).expect(201);
    const signed = (
      await http().post('/v1/sbg/auth/signup').send({ ...AGREED, role: 'mdp', email: `df.${u}@depot.example`, password: 'mabati-na-misumari-4', phone, profile: { mdp: { name: `Sort ${u}`, zones: [`DH${u}`], country: 'ET', location: { lat: 9.03, lng: 38.74 } } } }).expect(201)
    ).body;
    const hub = bearer(signed.token.access_token as string);
    const own = ((await http().get('/v1/sbg/mdps').set(hub).expect(200)).body as Array<{ did: string; mdpId: string }>).find((m) => m.did === signed.did)!;
    const send = () => http().post(`/v1/sbg/mdps/${own.mdpId}/papers`).set(hub).send({ idCopyRef: 'none', licenceRef: 'none2', photoRefs: ['none3'] });
    expect(codeOf(await send())).toBe('INVOICE_DETAILS_NEEDED');
    await http().post(`/v1/sbg/self-billing/hub/${own.mdpId}/details`).set(hub).send({ address: 'Bole Road 12, Addis Ababa', vatNumber: '' }).expect(201);
    expect(codeOf(await send())).toBe('PHOTO_REQUIRED');

    const kenyan = await aShop('KE', 'Nairobi');
    expect(codeOf(await http().post(`/v1/sbg/agents/${kenyan.did}/submit-kyc`).set(kenyan.token).send(papers))).toBe('PHOTO_REQUIRED');
    expect((await http().get(`/v1/sbg/self-billing/shop/${kenyan.did}`).set(kenyan.token).expect(200)).body.details.needed).toBe(false);
  });

  it('a courier starts no shift before them, then does; one in Kenya is not asked', async () => {
    const courier = async (jurisdiction: string, calling: string) => {
      const u = digits();
      const made = (await http().post('/v1/sbg/drivers/onboard').set(operator).send({ displayName: `Rider ${u}`, fullName: `Rider ${u}`, nationalId: `ID-DR-${u}`, mobile: `${calling}7${u}2`, licenceClasses: ['bike'], jurisdiction }).expect(201)).body;
      return { did: made.did as string, token: await as('driver', made.did as string) };
    };
    const start = async (did: string) => codeOf(await http().post(`/v1/sbg/fleet/drivers/${did}/start-session`).set(operator).send({ vehicleQr: 'SBG-V-NONE' }));
    const rider = await courier('ET', '+251');
    expect(await start(rider.did)).toBe('INVOICE_DETAILS_NEEDED');
    const saved = (await http().post(`/v1/sbg/self-billing/courier/${rider.did}/details`).set(rider.token).send({ address: 'Bole Road 14, Addis Ababa', vatNumber: '' }).expect(201)).body;
    expect(saved.needed).toBe(false);
    const after = await start(rider.did);
    expect(after).not.toBe('INVOICE_DETAILS_NEEDED');
    const kenyan = await courier('KE', '+254');
    expect(await start(kenyan.did)).toBe(after);
  });

  it('a store pays nothing in before its address: its money screen says so, and the address given there is enough', async () => {
    const made = (await http().post('/v1/sbg/vendors').set(operator).send({ ...AGREED, name: `Suq ${digits()}`, country: 'ET', callbackUrl: 'https://store.example/hook' }).expect(201)).body;
    const token = bearer((await http().post('/v1/sbg/vendors/login').send({ vendorId: made.vendorId, secret: made.secret }).expect(201)).body.token.access_token);
    const funding = async () => (await http().get(`/v1/sbg/vendors/${made.vendorId}/funding`).set(token).expect(200)).body.needsAddress as boolean;
    const topUp = () => http().post(`/v1/sbg/vendors/${made.vendorId}/top-up`).set(token).send({ amount: 5000 });
    expect(await funding()).toBe(true);
    expect(codeOf(await topUp())).toBe('INVOICE_DETAILS_NEEDED');
    await http().patch(`/v1/sbg/vendors/${made.vendorId}`).set(token).send({ address: 'Churchill Avenue 3, Addis Ababa' }).expect(200);
    expect(await funding()).toBe(false);
    expect(codeOf(await topUp())).not.toBe('INVOICE_DETAILS_NEEDED');
  });
});
