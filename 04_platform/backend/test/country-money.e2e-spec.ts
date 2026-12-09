import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { declared } from './declared';
import { PresenceService } from '../src/foundation/presence/presence.service';
import { staffOnboardsShop } from './staff-onboards-a-shop';
import { AddressSearchService } from '../src/modules/pudo/geocoder';

/**
 * A COUNTRY'S OWN MONEY WHERE NO COMPANY OF OURS STANDS YET (the owner, 2026-10-30, signing up a hub in the
 * Netherlands: "it says that my hub sort fee is KES 0.40 — we must settle for EURO"). A hub's fee and a shop's float
 * and price are said in the money of the company that contracts them; before there is one, in the money of the country
 * they stand in — never the network's. Through the booted application, in Luxembourg: a euro country no other test
 * opens, taking sign-ups as the Netherlands was, and put back as it was found.
 */
describe('a hub and a shop where no company of ours stands are shown their country’s money, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  let staff: Record<string, string> = {};
  let before: string | undefined;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    staff = bearer((await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token);
    const presence = app.get(PresenceService);
    before = presence.resolve('LU').level;
    // Taking sign-ups, as the owner's Netherlands was: no company of ours there, nothing moves yet.
    presence.set({ jurisdiction: 'LU', level: 'coming', by: 'country-money test' });
  }, 60_000);

  afterAll(async () => {
    if (before) app?.get(PresenceService).set({ jurisdiction: 'LU', level: before as never, by: 'country-money test, putting it back' });
    await app?.close();
  });

  const hubIn = async (country: string, location: { lat: number; lng: number }) => {
    const u = digits();
    const hub = (await http().post('/v1/sbg/mdps').set(staff).send({ name: `Sorteer ${u}`, zones: [`S${country}${u}`], country, location }).expect(201)).body as { did: string; mdpId: string };
    declared(app, 'hub', hub.did);
    const token = bearer((await http().post('/v1/auth/token').send({ role: 'mdp', did: hub.did }).expect(201)).body.access_token);
    const own = ((await http().get('/v1/sbg/mdps').set(token).expect(200)).body as Array<{ did: string; currency?: string; pricePerParcel?: number }>).find((m) => m.did === hub.did)!;
    return own;
  };

  it('a hub in a euro country with no company of ours is shown its fee in euros; one in Kenya, where our company is, in shillings', async () => {
    const lux = await hubIn('LU', { lat: 49.61, lng: 6.13 });
    expect(lux.currency).toBe('EUR');
    expect(lux.pricePerParcel).toEqual(expect.any(Number));
    expect((await hubIn('KE', { lat: -1.3, lng: 36.9 })).currency).toBe('KES');
  });

  it('a shop in a euro country with no company of ours keeps its float and its price in euros', async () => {
    const u = digits();
    const hours = { open: '08:00', close: '18:00' };
    // 2026-12-09 (w2-shop) — staff type the shop's address, and an address that finds no place is refused. Luxembourg is in no
    // offline list: its address is found as a deployment finds one, by the outside geocoder — stood in for here, then put back.
    const places = app.get(AddressSearchService);
    const was = { url: process.env.GLOS_GEOCODER_URL, fetcher: places.fetcher };
    process.env.GLOS_GEOCODER_URL = 'http://geocoder.test';
    places.fetcher = async () => ({ ok: true, status: 200, json: async () => [{ lat: '49.6116', lon: '6.1319', display_name: 'Place Guillaume II, Luxembourg' }] });
    let did: string;
    try {
      did = (
        await staffOnboardsShop(() => http(), staff, {
            shopName: `Butték ${u}`, zone: `Lux${u}`, country: 'LU', physicalAddress: 'Place Guillaume II, Luxembourg', location: { lat: 49.61, lng: 6.13 }, landmark: 'bij de markt', shelf: { rows: 3, cols: 3 },
            openingHours: { mon: hours, tue: hours, wed: hours, thu: hours, fri: hours, sat: hours, sun: null },
            fullName: 'Sanne Winkel', nationalId: `ID-LU-${u}`, mobile: `+3526${u}1`, deviceImei: `IMEI-LU-${u}`,
            requirements: { androidVersion: 13, reliablePower: true, tradingLicence: `KVK-${u}`, criminalRecordClear: true },
          })
      ).body.did as string;
    } finally {
      if (was.url === undefined) delete process.env.GLOS_GEOCODER_URL;
      else process.env.GLOS_GEOCODER_URL = was.url;
      places.fetcher = was.fetcher;
    }
    const shop = bearer((await http().post('/v1/auth/token').send({ role: 'agent', did }).expect(201)).body.access_token);
    const own = (await http().get(`/v1/sbg/agents/${did}`).set(shop).expect(200)).body as { currency: string; parcelPrice: number };
    expect(own.currency).toBe('EUR');
    expect(own.parcelPrice).toEqual(expect.any(Number));
    // 2026-11-04 — and its register in euros too, and no balance where no money of it is held (the owner: "The wallet
    // balance is 0,00 in KES, but I am in the euro zone" — the register's line read shillings under a balance in euros).
    const summary = (await http().get(`/v1/sbg/agents/${did}/ledger/summary`).set(shop).expect(200)).body as { currency: string; balance: number | null };
    expect(summary.currency).toBe('EUR');
    expect(summary.balance).toBeNull();
  });
});
