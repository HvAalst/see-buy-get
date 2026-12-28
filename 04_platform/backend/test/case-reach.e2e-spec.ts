import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { IdentityVault } from '../src/foundation/data-firewall/identity-vault.service';
import { AgentService } from '../src/modules/pudo/agent.service';
import { DispatchService } from '../src/modules/pudo/dispatch.service';
import { DriverService } from '../src/modules/pudo/driver.service';
import { FlagCaseService } from '../src/modules/pudo/flag-case.service';
import { FleetService } from '../src/modules/pudo/fleet.service';
import { VehicleService } from '../src/modules/pudo/vehicle.service';
import { AGREED } from './agreed';
import { declared } from './declared';

/**
 * WHO TO CALL ABOUT A CASE, AND WHAT TO DO, over the wire (the owner, 2026-12-28, on a load that had not arrived: "we need a shortcut to
 * the driver information here and a way to take action. otherwise we observe only and we are powerless"): the people on the case without
 * their numbers, one number when it is asked for and kept that it was, the driver asked again in their app, and what they said by
 * telephone — never as if the driver had said it in their own app.
 */
describe('who to call about a case, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const HOUR = 3_600_000;
  const mobile = `+2567${digits()}1`;
  const contact = `+2567${digits()}3`;

  type Store = { get(id: string): Record<string, unknown>; set(id: string, f: Record<string, unknown>): void };
  let store: Store;
  let staff = '';
  let sender = '';
  let driver = '';
  let driverDid = '';
  let loadId = '';
  let code = '';
  let url = '';

  const bell = async (token: string) => (await http().get('/v1/sbg/notifications/inbox').set(bearer(token)).expect(200)).body.items as Array<{ kind: string; title: string; body: string; link?: string }>;
  const reach = async () => (await http().get(`${url}/reach`).set(bearer(staff)).expect(200)).body;
  const history = () => app.get(FlagCaseService).get(url.split('/').pop()!).history.map((e) => [e.act, e.by, e.party, e.who, e.said].filter(Boolean).join(':'));
  const lateCase = async () => {
    const items = (await http().get('/v1/sbg/flag-cases').query({ kind: 'Load_Not_Arrived' }).set(bearer(staff)).expect(200)).body.items as Array<{ subject: string; caseId: string }>;
    return items.find((c) => c.subject === code);
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    staff = (await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token;
    store = (app.get(DispatchService) as unknown as { freights: Store }).freights;

    const phone = `+2567${digits()}5`;
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone });
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `reach-${digits()}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email });
    sender = (await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: '48261', email, emailCode: mailed.body.code }).expect(201)).body.token.access_token;

    const drivers = app.get(DriverService);
    const d = drivers.register({ displayName: 'Okello', fullName: 'Okello Driver', nationalId: `ID-CR-${digits()}`, mobile, licenceClasses: ['van'], licenceNumber: `L-${digits()}`, licenceExpiresAt: new Date(Date.now() + 365 * 86_400_000).toISOString() } as never);
    drivers.submitKyc(d.did, { idCopyRef: 'i', licenceCopyRef: 'l' });
    drivers.decideKyc(d.did, true);
    const van = app.get(VehicleService).register({ plate: `UBB ${digits().slice(0, 3)}Q`, vehicleClass: 'van', capacityKg: 1_000, ownerName: 'Okello', ownerDriverDid: d.did, baseFee: 0.5, pricePerKm: 0.1, registeredIn: 'UG' } as never);
    app.get(FleetService).couple(d.did, van.vehicleId);
    declared(app, 'driver', d.did);
    driverDid = d.did;
    driver = (await http().post('/v1/auth/token').send({ role: 'driver', did: driverDid, type: 'client_credentials' }).expect(201)).body.access_token;

    const posted = await http()
      .post('/v1/sbg/dispatch/freight')
      .set(bearer(sender))
      .send({ description: 'A box of tools', pickupLocation: { lat: 0.3476, lng: 32.5825 }, pickupLabel: 'Ntinda, Kampala', destLabel: 'Entebbe', destLocation: { lat: 0.0512, lng: 32.4637 }, weightKg: 20, contactName: 'Grace', contactPhone: contact })
      .expect(201);
    loadId = posted.body.freightId ?? posted.body.freight?.freightId;
    code = store.get(loadId).code as string;
    const at = new Date(Date.now() - 28 * HOUR).toISOString();
    store.set(loadId, { ...store.get(loadId), status: 'in_transit', claimedBy: driverDid, claimedAt: at, pickedUpAt: at, carriage: { vehicleId: van.vehicleId, plate: 'UBB 1Q', vehicleClass: 'van', driverDid, at } });
    url = `/v1/sbg/flag-cases/${(await lateCase())!.caseId}`;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('1 · names the driver, who sent it and the contact at the door, and what staff need before they call — and no number', async () => {
    const r = await reach();
    expect(r.parties.map((p: { party: string }) => p.party)).toEqual(['driver', 'sender', 'receiver']);
    expect(r.parties[0]).toMatchObject({ name: 'Okello', held: true, opens: { kind: 'drivers', ref: driverDid } });
    expect(r.parties[0].line).toContain('UBB 1Q');
    expect(r.parties[0]).toMatchObject({ atWork: { state: 'on', since: expect.any(String) }, takesNotices: false });
    // A person who sends for themselves: there is no name to show and no number kept, and staff are told that rather than nothing.
    expect(r.parties[1]).toEqual({ party: 'sender', name: '', held: false });
    expect(r.parties[2]).toMatchObject({ name: 'Grace', line: 'Entebbe', held: true });
    expect(r.load).toMatchObject({ code, status: 'in_transit', from: 'Ntinda, Kampala', to: 'Entebbe', plate: 'UBB 1Q' });
    expect(r.opens).toEqual({ kind: 'loads', ref: code });
    expect(r).toMatchObject({ canAsk: true, canSay: true });
    expect(JSON.stringify(r)).not.toContain(mobile);
    expect(JSON.stringify(r)).not.toContain(contact);
    // Reading who is on it is not doing something on it: the case is still nobody's.
    expect(history()).toEqual(['opened']);
  });

  it('2 · nobody but staff reads any of it, or does anything from it', async () => {
    for (const token of [sender, driver]) {
      await http().get(`${url}/reach`).set(bearer(token)).expect(403);
      await http().get(`${url}/reach/driver`).set(bearer(token)).expect(403);
      await http().post(`${url}/ask-driver`).set(bearer(token)).send({}).expect(403);
      await http().post(`${url}/driver-said`).set(bearer(token)).send({ said: 'today' }).expect(403);
      await http().post(`${url}/no-answer`).set(bearer(token)).send({ party: 'driver' }).expect(403);
    }
    await http().get(`${url}/reach/driver`).expect(401);
  });

  it('3 · one number when it is asked for: a receipt in the vault, a line in the case without the number, and the case is theirs', async () => {
    const got = await http().get(`${url}/reach/driver`).set(bearer(staff)).expect(200);
    expect(got.body).toMatchObject({ party: 'driver', name: 'Okello', held: true, phone: mobile, case: { state: 'taken' } });
    expect(JSON.stringify(got.body.case)).not.toContain(mobile);
    expect(got.headers['cache-control']).toMatch(/no-store/);
    const receipts = (app.get(IdentityVault) as unknown as { accessLog: Array<{ purpose: string }> }).accessLog;
    expect(receipts[receipts.length - 1]).toMatchObject({ purpose: 'flag-case-call' });
    const c = app.get(FlagCaseService).get(url.split('/').pop()!);
    expect(c.state).toBe('taken');
    expect(c.history.map((e) => e.act)).toEqual(['opened', 'taken', 'number']);
    expect(c.history[2]).toMatchObject({ party: 'driver', who: 'Okello' });
    expect(JSON.stringify(c)).not.toContain(mobile);
    expect((await http().get(`${url}/reach/receiver`).set(bearer(staff)).expect(200)).body.phone).toBe(contact);
    // No number kept is an answer, and nothing is written down for it.
    const lines = history().length;
    expect((await http().get(`${url}/reach/sender`).set(bearer(staff)).expect(200)).body).toEqual({ party: 'sender', name: '', held: false });
    expect(history()).toHaveLength(lines);
    // Nobody of that kind on this case; and no such kind at all.
    await http().get(`${url}/reach/hub`).set(bearer(staff)).expect(404);
    await http().get(`${url}/reach/everybody`).set(bearer(staff)).expect(404);
  });

  it('4 · nobody answered: kept, for whoever takes it over', async () => {
    await http().post(`${url}/no-answer`).set(bearer(staff)).send({ party: 'nobody' }).expect(400);
    await http().post(`${url}/no-answer`).set(bearer(staff)).send({ party: 'driver', by: 'Amina' }).expect(201);
    expect(history().pop()).toBe('no_answer:Amina:driver:Okello');
  });

  it('5 · the driver asked again in their app: a notice that opens the load, and not twice in half an hour', async () => {
    const before = (await bell(driver)).length;
    await http().post(`${url}/ask-driver`).set(bearer(staff)).send({ by: 'Amina' }).expect(201);
    const inbox = await bell(driver);
    expect(inbox).toHaveLength(before + 1);
    expect(inbox.find((n) => n.title === `When does ${code} come?`)).toMatchObject({ kind: 'order_late', link: `/?go=loads&load=${encodeURIComponent(loadId)}` });
    const r = await reach();
    expect(r.canAsk).toBe(false);
    expect(Date.parse(r.askAgainAt)).toBeGreaterThan(Date.now());
    await http().post(`${url}/ask-driver`).set(bearer(staff)).send({ by: 'Amina' }).expect(429);
    expect(await bell(driver)).toHaveLength(before + 1);
  });

  it('6 · “delivered already” is not for staff to record: the load stays on the road, and the driver is asked to do it', async () => {
    await http().post(`${url}/driver-said`).set(bearer(staff)).send({ said: 'next year' }).expect(400);
    await http().post(`${url}/driver-said`).set(bearer(staff)).send({ said: 'delivered', by: 'Amina' }).expect(201);
    expect(store.get(loadId).status).toBe('in_transit');
    expect((await bell(driver)).some((n) => n.title === `Record the delivery of ${code}`)).toBe(true);
    expect(history().pop()).toBe('driver_said:Amina:driver:Okello:delivered');
    expect(await lateCase()).toBeDefined();
  });

  it('7 · a time the driver gave: kept as told to staff, the sender hears it, and the case is over', async () => {
    const c = (await http().post(`${url}/driver-said`).set(bearer(staff)).send({ said: 'tomorrow', by: 'Amina' }).expect(201)).body;
    expect(c.state).toBe('cleared');
    expect(history().slice(-2)[0]).toBe('driver_said:Amina:driver:Okello:tomorrow');
    expect((store.get(loadId).overdue as { said: object }).said).toMatchObject({ when: 'tomorrow', toldStaff: true });
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 5));
    const heard = (await bell(sender)).filter((n) => n.title === `${code} comes later`);
    expect(heard).toHaveLength(1);
    expect(heard[0].body).toMatch(/tomorrow/);
    expect(await lateCase()).toBeUndefined();
  });

  it('8 · a closed case gives no number and takes nothing more; who was on it is still there to read', async () => {
    await http().get(`${url}/reach/driver`).set(bearer(staff)).expect(400);
    await http().post(`${url}/no-answer`).set(bearer(staff)).send({ party: 'driver' }).expect(400);
    await http().post(`${url}/ask-driver`).set(bearer(staff)).send({}).expect(400);
    expect(await reach()).toMatchObject({ canAsk: false, canSay: false });
  });

  it('9 · a case about a shop names the shop; one about a corridor names nobody', async () => {
    const service = app.get(FlagCaseService);
    const h = { open: '08:00', close: '18:00' };
    const till = `+2567${digits()}2`;
    const shop = app.get(AgentService).register({
      shopName: `Reach Kiosk ${digits()}`, zone: 'UG-REACH', country: 'UG', location: { lat: 0.35, lng: 32.6 }, landmark: 'by the market', openingHours: { mon: h, tue: h, wed: h, thu: h, fri: h, sat: h, sun: null }, shelf: { rows: 3, cols: 3 },
      fullName: 'Reach Owner', nationalId: `NP${digits()}`, mobile: till, deviceImei: `IMEI-${digits()}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: `L-${digits()}`, criminalRecordClear: true },
    } as never);
    service.sync(Date.now(), [
      { type: 'Connectivity_Loss', subject: shop.shopName, detail: 'silent' },
      { type: 'Blocked_Corridor', subject: 'Nowhere to nowhere', detail: 'blocked' },
    ] as never);
    const at = (subject: string) => `/v1/sbg/flag-cases/${service.openNow().find((c) => c.subject === subject)!.caseId}`;
    const ofShop = (await http().get(`${at(shop.shopName)}/reach`).set(bearer(staff)).expect(200)).body;
    expect(ofShop.parties).toMatchObject([{ party: 'shop', name: shop.shopName, opens: { kind: 'shops', ref: shop.shopName } }]);
    expect(ofShop.canAsk).toBe(false);
    expect((await http().get(`${at(shop.shopName)}/reach/shop`).set(bearer(staff)).expect(200)).body.phone).toBe(till);
    expect((await http().get(`${at('Nowhere to nowhere')}/reach`).set(bearer(staff)).expect(200)).body.parties).toEqual([]);
  });
});
