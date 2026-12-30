import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AuthService } from '../src/foundation/auth/auth.service';
import { FleetManagerService } from '../src/modules/pudo/fleet-manager.service';
import { VehicleService } from '../src/modules/pudo/vehicle.service';
import { ruleBookOf, useCountryRuleBook } from '../src/modules/pudo/country-checklist';
import { CountryChecklistService } from '../src/modules/pudo/country-checklist.service';
import { AGREED } from './agreed';
import { declared } from './declared';

/**
 * 2026-12-26 — A FLEET'S LIVE MAP AND ITS BEGUN FORMS, over the wire (the owner: "build the same for fleet … a screen where the
 * vehicle/driver is at realtime when they have connections"). A driver's phone reports; their office reads where they are, why one is
 * quiet and the trip they share; another fleet's office, a driver and our staff read none of it.
 */
describe('a fleet’s live map', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let operator = '';
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const PIN = '48261';
  const THIKA = { lat: -1.0333, lng: 37.0693 };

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

  /** An active fleet, its office signed in, and one of its drivers out on a shift in one of its trucks. */
  // 2026-12-21 — each fleet its own plate: three random digits gave two fleets the same one about once in a thousand runs.
  let plateNo = 0;
  async function aFleetWithADriver(): Promise<{ did: string; name: string; office: string; driverDid: string; driverToken: string; plate: string; vehicleId: string }> {
    const managers = app.get(FleetManagerService);
    const n = digits();
    const m = managers.register({
      companyName: `Live Fleet ${n}`, contactPhone: `+2548${n}6`, ownerFullName: 'O O', ownerNationalId: `MGR-LIV-${n}`, location: { lat: -1.2, lng: 36.8 },
      requirements: { businessRegistrationNo: `BRN-LIV-${n}`, transportOperatorLicence: `TOL-LIV-${n}`, taxId: `TAX-LIV-${n}` },
    });
    managers.submitKyc(m.did, { businessRegCertRef: 'reg.pdf', operatorLicenceRef: 'lic.pdf', ownerIdRef: 'id.pdf', proofOfAddressRef: 'addr.pdf' });
    managers.decideKyc(m.did, true);
    managers.recordBond(m.did);
    declared(app, 'fleet', m.did);
    const office = (await http().post('/v1/auth/token').send({ role: 'fleet_manager', did: m.did, tenant: m.did, type: 'client_credentials' }).expect(201)).body.access_token as string;
    const phone = `+2547${digits()}7`;
    const onboarded = await http().post('/v1/sbg/drivers/onboard').set(bearer(operator)).send({ displayName: 'Achieng', fullName: 'Achieng Driver', nationalId: `ID-LIV-${n}`, mobile: phone, licenceClasses: ['truck'], licenceNumber: `L-LIV-${n}`, licenceExpiresAt: new Date(Date.now() + 400 * 86_400_000).toISOString(), criminalRecordClear: true, managerDid: m.did }).expect(201);
    const driverDid = onboarded.body.did as string;
    await http().post(`/v1/sbg/fleet/drivers/${driverDid}/submit-kyc`).set(bearer(operator)).send({ idCopyRef: 'id.jpg', licenceCopyRef: 'licence.jpg' }).expect(201);
    await http().post(`/v1/sbg/fleet/drivers/${driverDid}/kyc-decision`).set(bearer(operator)).send({ approve: true, by: 'Test' }).expect(201);
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `livdrv${digits()}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email }).expect(201);
    const enrolled = await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: PIN, email, emailCode: mailed.body.code }).expect(201);
    const session = await http().post('/v1/sbg/drivers/session').send({ phone, pin: PIN, device: enrolled.body.device }).expect(201);
    const driverToken = session.body.token.access_token as string;
    const truck = app.get(VehicleService).register({ plate: `LIV ${String(++plateNo).padStart(3, '0')}T`, vehicleClass: 'truck', truckSubtype: 'flatbed', capacityKg: 8000, ownerName: m.companyName, equipment: ['TLT', 'FLT'], baseFee: 10, pricePerKm: 0.5, minMultiplier: 0.8, maxMultiplier: 1.5, managerDid: m.did } as never);
    await http().post(`/v1/sbg/fleet/drivers/${driverDid}/start-session`).set(bearer(driverToken)).send({ vehicleQr: app.get(VehicleService).sticker(truck).qr, pin: PIN }).expect(201);
    return { did: m.did, name: m.companyName, office, driverDid, driverToken, plate: truck.plate, vehicleId: truck.vehicleId };
  }

  it('shows its own office each vehicle on a shift, fresh while it looks, and says why one is quiet', async () => {
    const [mine, theirs] = [await aFleetWithADriver(), await aFleetWithADriver()];
    const map = async (f = mine) => (await http().get(`/v1/sbg/fleet/managers/${encodeURIComponent(f.did)}/live-map`).set(bearer(f.office)).expect(200)).body;
    const locate = async (at: Record<string, number>) => (await http().post(`/v1/sbg/fleet/drivers/${encodeURIComponent(mine.driverDid)}/locate`).set(bearer(mine.driverToken)).send(at).expect(201)).body;
    const ping = (body?: object) => http().post(`/v1/sbg/fleet/drivers/${encodeURIComponent(mine.driverDid)}/ping`).set(bearer(mine.driverToken)).send(body);

    // Nobody is looking: the phone is told nothing of it.
    expect((await locate({ ...THIKA, speedKmh: 48, heading: 90, accuracyM: 6, ageS: 3 })).looking).toBeUndefined();
    const first = await map();
    expect(first.off).toBeUndefined();
    expect(first.vehicles).toEqual([expect.objectContaining({ driverDid: mine.driverDid, driverName: 'Achieng', plate: mine.plate, location: THIKA, from: 'app', speedKmh: 48, heading: 90, accuracyM: 6 })]);
    const age = (Date.parse(first.now) - Date.parse(first.vehicles[0].at)) / 1000;
    expect(age).toBeGreaterThanOrEqual(3);
    expect(age).toBeLessThan(30);
    // The office looks: the next answer says so.
    expect((await locate(THIKA)).looking).toBe(true);
    // And the heartbeat of a phone standing still, which has no place to send.
    expect((await ping({ app: 'open' }).expect(201)).body.looking).toBe(true);

    await ping({ app: 'away' }).expect(201);
    expect((await map()).vehicles[0].app).toMatchObject({ state: 'away' });
    await ping({ app: 'asleep' }).expect(400);
    // The heartbeat as an app from before this sends it: still taken, and it says nothing of the app.
    await ping().expect(201);
    expect((await map()).vehicles[0].app).toMatchObject({ state: 'away' });

    // Nobody else's to read.
    const door = `/v1/sbg/fleet/managers/${encodeURIComponent(mine.did)}/live-map`;
    for (const token of [theirs.office, operator, mine.driverToken]) await http().get(door).set(bearer(token)).expect(403);
    await http().get(door).expect(401);
    expect((await map(theirs)).vehicles.map((v: { driverDid: string }) => v.driverDid)).toEqual([theirs.driverDid]);
  });

  it('takes the trip a driver shares from Google Maps, and nothing that is not one; theirs to take back', async () => {
    const mine = await aFleetWithADriver();
    const door = `/v1/sbg/fleet/drivers/${encodeURIComponent(mine.driverDid)}/trip-link`;
    const trip = async () => (await http().get(`/v1/sbg/fleet/managers/${encodeURIComponent(mine.did)}/live-map`).set(bearer(mine.office)).expect(200)).body.vehicles[0].trip;
    expect((await http().put(door).set(bearer(mine.driverToken)).send({ url: 'https://example.com/trip' }).expect(400)).body.detail).toMatch(/not a link from Google Maps/);
    expect((await http().put(door).set(bearer(mine.driverToken)).send({ url: 'https://maps.app.goo.gl/AbC123' }).expect(200)).body.trip.url).toBe('https://maps.app.goo.gl/AbC123');
    expect((await trip()).url).toBe('https://maps.app.goo.gl/AbC123');
    for (const token of [mine.office, operator]) await http().put(door).set(bearer(token)).send({}).expect(403);
    await http().put(door).set(bearer(mine.driverToken)).send({}).expect(200);
    expect(await trip()).toBeUndefined();
  });

  it('is told to the driver, kept from our staff, and shown nowhere to an office whose country says so', async () => {
    const mine = await aFleetWithADriver();
    const driver = encodeURIComponent(mine.driverDid);
    await http().post(`/v1/sbg/fleet/drivers/${driver}/locate`).set(bearer(mine.driverToken)).send(THIKA).expect(201);
    await http().put(`/v1/sbg/fleet/drivers/${driver}/trip-link`).set(bearer(mine.driverToken)).send({ url: 'https://maps.app.goo.gl/AbC123' }).expect(200);
    const session = async (token: string) => (await http().get(`/v1/sbg/fleet/drivers/${driver}/session`).set(bearer(token)).expect(200)).body;
    const shift = async (token: string) => (await http().get('/v1/sbg/fleet/assignments?status=active').set(bearer(token)).expect(200)).body.find((a: { driverDid: string }) => a.driverDid === mine.driverDid);
    const desk = async () => (await http().get(`/v1/sbg/fleet/managers/${encodeURIComponent(mine.did)}/dispatch?driver=${driver}`).set(bearer(mine.office)).expect(200)).body;
    const dashboard = async () => (await http().get('/v1/sbg/fleet/dashboard').set(bearer(mine.office)).expect(200)).body.sessions.list[0];

    expect(await session(mine.driverToken)).toMatchObject({ officeSees: true, assignment: { location: THIKA, tripLink: { url: 'https://maps.app.goo.gl/AbC123' } } });
    expect((await session(mine.office)).officeSees).toBeUndefined();
    expect(await shift(mine.office)).toMatchObject({ location: THIKA, tripLink: { url: 'https://maps.app.goo.gl/AbC123' } });
    // Our staff read where the vehicle is, as they always did; the trip is between the driver and their office.
    for (const read of [await shift(operator), (await session(operator)).assignment]) {
      expect(read.location).toEqual(THIKA);
      expect(read).not.toHaveProperty('tripLink');
      expect(read).not.toHaveProperty('app');
    }
    expect([(await desk()).from.source, (await desk()).drivers[0].location, (await dashboard()).location]).toEqual(['driver', THIKA, THIKA]);

    useCountryRuleBook(ruleBookOf({ KE: { live_map: { on: false } } }));
    try {
      expect((await session(mine.driverToken)).officeSees).toBeUndefined();
      expect((await session(mine.driverToken)).assignment.location).toEqual(THIKA);
      for (const read of [await shift(mine.office), (await session(mine.office)).assignment, await dashboard(), (await desk()).drivers[0]]) {
        expect(read).toBeTruthy();
        for (const field of ['location', 'lastLocatedAt', 'tripLink']) expect(read).not.toHaveProperty(field);
      }
      expect((await desk()).from.source).toBe('depot');
      expect((await http().get(`/v1/sbg/fleet/managers/${encodeURIComponent(mine.did)}/live-map`).set(bearer(mine.office)).expect(200)).body).toMatchObject({ off: true, vehicles: [] });
    } finally {
      useCountryRuleBook(app.get(CountryChecklistService));
    }
  });

  /* 2026-12-30 — the owner: "make sure loads/onduty/ resting/ etc are displayed properly in the fleet app since some of this data comes from the driver app". */
  it('says to a driver’s own office what they are doing now, as their own app told it, with what is aboard and the room left; never to staff', async () => {
    const mine = await aFleetWithADriver();
    const door = `/v1/sbg/fleet/drivers/${encodeURIComponent(mine.driverDid)}`;
    const now = async (who = mine.office) => ((await http().get('/v1/sbg/fleet/drivers').set(bearer(who)).expect(200)).body as Array<{ did: string; now?: Record<string, unknown> }>).find((d) => d.did === mine.driverDid)?.now;
    const said = (path: string, body: object = {}) => http().post(`${door}/${path}`).set(bearer(mine.driverToken)).send(body).expect(201);

    expect(await now()).toMatchObject({ state: 'working', vehicleId: mine.vehicleId, limit: 13, carrying: { aboard: 0, toCollect: 0, room: { capacityKg: 8000, aboardKg: 0, freeKg: 8000 } } });
    expect(await now(operator)).toBeUndefined();
    // The list and the sheet behind it say one figure.
    const sheet = (await http().get(`/v1/sbg/fleet/managers/${encodeURIComponent(mine.did)}/vehicles/${mine.vehicleId}/manifest`).set(bearer(mine.office)).expect(200)).body;
    expect(sheet.room).toEqual(((await now()) as { carrying: { room: unknown } }).carrying.room);

    await said('snooze', { minutes: 30, break: true });
    expect(await now()).toMatchObject({ state: 'break', until: expect.any(String) });
    await said('resume');
    await said('snooze', { minutes: 60 });
    expect(await now()).toMatchObject({ state: 'nothing_new', until: expect.any(String) });
    await said('resume');
    expect((await now())?.state).toBe('working');
    // A shift of minutes owes no rest: free to start again.
    await said('end-session', { pin: PIN });
    expect(await now()).toEqual({ state: 'off' });
  });

  it('keeps what one of its people began typing for them alone: no colleague’s, no other fleet’s, not ours', async () => {
    const [mine, other] = [await aFleetWithADriver(), await aFleetWithADriver()];
    const as = (person: string, did = mine.did) => bearer(app.get(AuthService).mintActorToken({ role: 'fleet_manager', did, tenant: did, personDid: person }).access_token);
    const [me, colleague] = [`did:p:${digits()}`, `did:p:${digits()}`];
    const door = '/v1/sbg/fleet/me/begun/driver';
    const form = { displayName: 'Amos', classes: ['truck'], licenceExpiresAt: '2027-05-01' };
    expect((await http().get(door).set(as(me)).expect(200)).body).toEqual({});
    expect((await http().put(door).set(as(me)).send({ form }).expect(200)).body).toEqual({ kept: true });
    expect((await http().get(door).set(as(me)).expect(200)).body).toEqual({ begun: { form, savedAt: expect.any(String) } });
    expect((await http().get(door).set(as(colleague)).expect(200)).body).toEqual({});
    expect((await http().get(door).set(as(me, other.did)).expect(200)).body).toEqual({});
    await http().get(door).set(bearer(operator)).expect(403);
    await http().get(door).set(bearer(mine.driverToken)).expect(403);
    await http().get(door).expect(401);
    expect((await http().delete(door).set(as(me)).expect(200)).body).toEqual({ kept: false });
    expect((await http().get(door).set(as(me)).expect(200)).body).toEqual({});
  });
});
