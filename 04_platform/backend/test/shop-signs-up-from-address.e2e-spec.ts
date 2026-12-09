import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AddressSearchService } from '../src/modules/pudo/geocoder';
import { AGREED } from './agreed';

/**
 * 2026-12-09 (w6-hub) — A SHOP SIGNS ITSELF UP FROM ITS TYPED ADDRESS, OVER THE WIRE. Where the map cannot load or the phone gives
 * no position, a shop finishes signing up with its typed address (offline-first: a sign-up is never held on a map tile). The address
 * is placed as at the staff door — the address search (the outside geocoder where one is set, the offline gazetteer where not) —
 * and an address neither finds is refused NOT_FOUND before anything is written. Placed so, it stands where its address places it
 * until it drops its own pin, and staff see how far that pin is from the address.
 */
describe('a shop that signs itself up from its typed address', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let staff: { authorization: string };
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const HOURS = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, { open: '08:00', close: '19:00' }]));

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    staff = bearer((await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token);
  });

  afterAll(async () => {
    delete process.env.GLOS_GEOCODER_URL;
    await app?.close();
  });

  /** A phone proved by its code, and the sign-up the Shop's join page sends with an address and no pin. */
  async function signUp(u: string, physicalAddress: string, extra: Record<string, unknown> = {}, proved = false) {
    const phone = `+2547${u}4`;
    if (!proved) {
      const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
      await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    }
    return http()
      .post('/v1/sbg/auth/signup')
      .send({
        ...AGREED,
        role: 'pudo',
        email: `duka.${u}@shops.example`,
        password: 'chai-na-mandazi-7',
        phone,
        profile: {
          agent: {
            shopName: `Duka Anwani ${u}`, fullName: 'Shopkeeper', nationalId: `ID-ADR-${u}`, mobile: phone, deviceImei: `IMEI-ADR-${u}`, country: 'KE',
            zone: 'Nairobi', landmark: 'by the road', physicalAddress, shelf: { rows: 4, cols: 5 }, openingHours: HOURS,
            requirements: { androidVersion: 13, reliablePower: true, tradingLicence: `TL-ADR-${u}`, criminalRecordClear: true },
            ...extra,
          },
        },
      });
  }

  it('is refused, with nothing written, where no search finds its address — and goes through, placed from its address, where one does', async () => {
    const u = digits();
    const refused = await signUp(u, 'Behind the blue kiosk');
    expect([refused.status, refused.body.code, refused.body.params?.field]).toEqual([404, 'NOT_FOUND', 'physicalAddress']);
    expect(JSON.stringify(refused.body)).toMatch(/No place on the map was found for “Behind the blue kiosk”/);

    // Nothing was written, and the phone's proof was not spent: the same phone, ID and email sign up once the address is typed so it
    // is found, without asking a new code.
    const signed = await signUp(u, 'Moi Avenue, Nairobi', {}, true);
    expect(signed.status).toBe(201);
    const shop = bearer(signed.body.token.access_token as string);
    const own = `/v1/sbg/agents/${encodeURIComponent(signed.body.did)}`;
    const mine = (await http().get(own).set(shop).expect(200)).body;
    expect(mine.locatedBy).toBe('address');
    expect(mine.setUpLeft).toContain('pin');
  });

  it('is placed by the same outside address search as the staff door, where one is set', async () => {
    const places = app.get(AddressSearchService);
    const before = places.fetcher;
    process.env.GLOS_GEOCODER_URL = 'https://geocoder.test';
    // An address the offline list does not know: only the outside search can place it.
    places.fetcher = async (url) => ({ ok: true, status: 200, json: async () => (url.includes('/search?') ? [{ lat: '-1.2921', lon: '36.7853', display_name: 'Ngong Lane 14, Kilimani', address: { house_number: '14' } }] : {}) });
    try {
      const u = digits();
      const signed = await signUp(u, 'Ngong Lane 14, Kilimani');
      expect(signed.status).toBe(201);
      const mine = (await http().get(`/v1/sbg/agents/${encodeURIComponent(signed.body.did)}`).set(bearer(signed.body.token.access_token as string)).expect(200)).body;
      expect([mine.locatedBy, mine.location]).toEqual(['address', { lat: -1.2921, lng: 36.7853 }]);
    } finally {
      places.fetcher = before;
      delete process.env.GLOS_GEOCODER_URL;
    }
  });

  it('staff see how far its own pin, once dropped, is from where its address places it — on the vetting row and the network row', async () => {
    const u = digits();
    const signed = await signUp(u, 'Moi Avenue, Nairobi');
    expect(signed.status).toBe(201);
    const did = signed.body.did as string;
    const shop = bearer(signed.body.token.access_token as string);
    const own = `/v1/sbg/agents/${encodeURIComponent(did)}`;
    const paper = async (kind: string) =>
      (await http().post('/v1/sbg/media').set(shop).send({ kind, dataUrl: `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`${kind}:${did}`)]).toString('base64')}` }).expect(201)).body.mediaId as string;
    await http().post(`${own}/submit-kyc`).set(shop).send({ idCopyRef: await paper('kyc_id'), tradingLicenceRef: await paper('kyc_licence'), shopPhotoRefs: [await paper('shop')] }).expect(201);
    const row = async () => ((await http().get('/v1/sbg/agents/kyc-queue').set(staff).expect(200)).body as Array<{ did: string; pinFromAddressKm?: number }>).find((a) => a.did === did);
    const light = async () => ((await http().get('/v1/sbg/agents?view=light').set(staff).expect(200)).body as Array<{ did: string; pinFromAddressKm?: number }>).find((a) => a.did === did);
    // No pin of its own yet: nothing to measure.
    expect((await row())?.pinFromAddressKm).toBeUndefined();

    // Its pin dropped in Westlands, some kilometres from Moi Avenue: said on both rows.
    await http().post(`${own}/location`).set(shop).send({ lat: -1.2676, lng: 36.8108 }).expect(201);
    const far = (await row())?.pinFromAddressKm;
    expect(far).toBeGreaterThan(1);
    expect((await light())?.pinFromAddressKm).toBe(far);
    // Advice, never a gate: it is let in all the same.
    await http().post(`${own}/kyc-decision`).set(staff).send({ approve: true, licenceExpiresAt: '2099-12-31' }).expect(201);
  });
});
