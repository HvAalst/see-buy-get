import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { FleetManagerService } from '../src/modules/pudo/fleet-manager.service';
import { staffOnboardsShop } from './staff-onboards-a-shop';

/**
 * THE ENDS OF A LINE FROM THE MAP, over the wire (the owner, 2026-12-30: "From zone - To zone should rather be pinned in place of
 * written"): a fleet's office reads the zones there are shops in, asks what a pin is, proposes a line with both pins, and puts an end
 * right while the line waits; staff put one right on a published line where nobody of ours is; a shop and a driver may do neither.
 */
describe('the ends of a line from the map, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let staff: Record<string, string>;
  const tag = Math.random().toString(36).slice(2, 7);
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const NAKURU = { lat: -0.3031, lng: 36.08 };
  const KISUMU = { lat: -0.1022, lng: 34.7617 };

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
    await app?.close();
  });

  async function aShop(zone: string, location: { lat: number; lng: number }): Promise<Record<string, string>> {
    const u = digits();
    const hours = { open: '08:00', close: '18:00' };
    const did = (
      await staffOnboardsShop(() => http(), staff, {
        shopName: `Duka ${zone}`, zone, country: 'KE', location, landmark: 'by the market', shelf: { rows: 3, cols: 3 },
        openingHours: { mon: hours, tue: hours, wed: hours, thu: hours, fri: hours, sat: hours, sun: null },
        fullName: 'Line Shop', nationalId: `ID-LINE-${u}`, mobile: `+2547${u}3`, deviceImei: `IMEI-LINE-${u}`,
        requirements: { androidVersion: 13, reliablePower: true, tradingLicence: `TL-${u}`, criminalRecordClear: true },
      })
    ).body.did as string;
    const shop = bearer((await http().post('/v1/auth/token').send({ role: 'agent', did }).expect(201)).body.access_token);
    const photo = async (kind: string) => (await http().post('/v1/sbg/media').set(shop).send({ kind, dataUrl: `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`${kind}:${did}`)]).toString('base64')}` }).expect(201)).body.mediaId as string;
    await http().post(`/v1/sbg/agents/${did}/submit-kyc`).set(shop).send({ idCopyRef: await photo('kyc_id'), tradingLicenceRef: await photo('kyc_licence'), shopPhotoRefs: [await photo('shop')] }).expect(201);
    await http().post(`/v1/sbg/agents/${did}/kyc-decision`).set(staff).send({ approve: true, licenceExpiresAt: '2099-12-31' }).expect(201);
    return shop;
  }
  async function anOffice(): Promise<Record<string, string>> {
    const managers = app.get(FleetManagerService);
    const n = digits();
    const m = managers.register({
      companyName: `Line Haulage ${n}`, contactPhone: `+2548${n}6`, contactEmail: `line-${tag}-${n}@example.com`, ownerFullName: 'O O', ownerNationalId: `MGR-LNE-${n}`, location: NAKURU,
      requirements: { businessRegistrationNo: `BRN-LNE-${n}`, transportOperatorLicence: `TOL-LNE-${n}`, taxId: `TAX-LNE-${n}` },
    });
    managers.submitKyc(m.did, { businessRegCertRef: 'reg.pdf', operatorLicenceRef: 'lic.pdf', ownerIdRef: 'id.pdf', proofOfAddressRef: 'addr.pdf' });
    managers.decideKyc(m.did, true);
    managers.recordBond(m.did);
    return bearer((await http().post('/v1/auth/token').send({ role: 'fleet_manager', did: m.did, tenant: m.did, type: 'client_credentials' }).expect(201)).body.access_token);
  }

  it('gives a pin the word its shops use, and a line drawn with it reaches them', async () => {
    const [from, to] = [`Nakuru Town ${tag}`, `Kisumu Lakeside ${tag}`];
    const shop = await aShop(from, NAKURU);
    await aShop(to, KISUMU);
    const office = await anOffice();
    const rival = await anOffice();

    const all = (await http().get('/v1/sbg/line-zones').set(office).expect(200)).body;
    expect(all.zones.map((z: { zone: string }) => z.zone)).toEqual(expect.arrayContaining([from, to]));
    expect(all.places).toEqual(expect.arrayContaining([{ kind: 'shop', name: `Duka ${from}`, zone: from, location: NAKURU }]));
    const at = (await http().get('/v1/sbg/line-zones/at').query({ lat: KISUMU.lat + 0.02, lng: KISUMU.lng }).set(office).expect(200)).body;
    expect(at).toMatchObject({ zone: to, country: 'KE', shops: 1 });
    await http().get('/v1/sbg/line-zones/at').query({ lat: 'x' }).set(office).expect(400);
    for (const path of ['line-zones', 'line-zones/at?lat=1&lng=1']) {
      await http().get(`/v1/sbg/${path}`).set(shop).expect(403);
      await http().get(`/v1/sbg/${path}`).expect(401);
    }

    // Typed as somebody might: published, it would carry nothing.
    const line = (await http().post('/v1/sbg/fleet/lines').set(office).send({ originZone: from, originPin: NAKURU, destZone: 'kisumu' }).expect(201)).body;
    await http().post('/v1/sbg/fleet/lines').set(office).send({ originZone: from, destZone: to, originPin: { lat: 200, lng: 0 } }).expect(400);
    const mine = async (who: Record<string, string>) => (await http().get('/v1/sbg/corridors').set(who).expect(200)).body.find((c: { corridorId: string }) => c.corridorId === line.corridorId);
    expect((await mine(office)).reach).toMatchObject({ origin: { shops: 1, mayChange: true }, dest: { shops: 0, hubs: 0, mayChange: true } });
    expect(await mine(rival)).toBeUndefined();

    // Its own office puts it right while it waits; another's may not, and it does not reach staff's door.
    await http().post(`/v1/sbg/fleet/lines/${line.corridorId}/zones`).set(rival).send({ destZone: to }).expect(403);
    await http().post(`/v1/sbg/corridors/${line.corridorId}/zones`).set(office).send({ destZone: to }).expect(403);
    const right = (await http().post(`/v1/sbg/fleet/lines/${line.corridorId}/zones`).set(office).send({ destZone: 'Nowhere', destPin: { lat: -2, lng: 38 } }).expect(201)).body;
    expect(right).toMatchObject({ destZone: 'Nowhere', name: `${from} → Nowhere` });

    // Published with an end nobody is in: staff see it and put it right, and only then the pair has a line.
    await http().post(`/v1/sbg/corridors/${line.corridorId}/publish`).set(staff).expect(201);
    await http().post(`/v1/sbg/fleet/lines/${line.corridorId}/zones`).set(office).send({ destZone: to }).expect(400);
    const fixed = (await http().post(`/v1/sbg/corridors/${line.corridorId}/zones`).set(staff).send({ destZone: to, destPin: KISUMU }).expect(201)).body;
    expect(fixed).toMatchObject({ destZone: to, destPin: KISUMU, reach: { dest: { shops: 1, mayChange: false } } });
    expect(fixed.reach.km).toBeGreaterThan(100);
    await http().post(`/v1/sbg/corridors/${line.corridorId}/zones`).set(staff).send({ destZone: 'Elsewhere' }).expect(400);
    const read = await mine(office);
    expect(read).toMatchObject({ destZone: to, reach: { dest: { shops: 1 } } });
    expect(read).not.toHaveProperty('endsChangedBy');
    expect((await mine(rival)).reach).toBeUndefined();
  });
});
