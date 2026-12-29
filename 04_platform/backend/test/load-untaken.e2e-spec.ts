import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { DispatchService } from '../src/modules/pudo/dispatch.service';
import { FlagCaseService } from '../src/modules/pudo/flag-case.service';
import { FleetManagerService } from '../src/modules/pudo/fleet-manager.service';
import { NotificationDispatcher } from '../src/modules/pudo/notification-dispatcher.service';
import { VehicleService } from '../src/modules/pudo/vehicle.service';
import { AGREED } from './agreed';

/**
 * A LOAD THAT NO DRIVER TAKES, over the wire (2026-12-29, the owner: "Build all three"): a business posts one and nobody comes. It is told
 * while something can still be done, and changes one thing in one tap; our staff see the load in their country and the fleets that could
 * carry it, with a number to call — and change nothing in the sender's name.
 */
describe('a load that no driver takes, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const H = 3_600_000;
  const iso = (ms: number) => new Date(ms).toISOString();

  type Store = { get(id: string): Record<string, unknown>; set(id: string, f: Record<string, unknown>): void };
  let store: Store;
  let staff = '';
  let biz = '';
  let other = '';
  let near = { did: '', phone: '' };
  let far = { did: '', phone: '' };

  type Row = { freightId: string; status: string; commitMode: string; maxSpend?: number; scheduledPickupAt?: string; canCancel?: boolean; untaken?: { since: string; overdue: boolean; raiseTo?: number[]; canOpen?: boolean } };
  const mine = async (id: string) => ((await http().get('/v1/sbg/dispatch/posted').set(bearer(biz)).expect(200)).body.items as Row[]).find((r) => r.freightId === id)!;
  const bell = async (token: string) => (await http().get('/v1/sbg/notifications/inbox').set(bearer(token)).expect(200)).body.items as Array<{ kind: string; title: string; body: string; link?: string }>;
  const again = (id: string, body: object, token = biz) => http().post(`/v1/sbg/dispatch/freight/${id}/offer-again`).set(bearer(token)).send(body);
  const cases = async () => (await http().get('/v1/sbg/flag-cases').query({ kind: 'Load_Not_Taken' }).set(bearer(staff)).expect(200)).body.items as Array<{ subject: string; caseId: string; severity: string; detail: string }>;

  async function aBusiness(): Promise<string> {
    const phone = `+2547${digits()}5`;
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone });
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `untaken-${digits()}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email });
    const person = (await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: '48261', email, emailCode: mailed.body.code }).expect(201)).body.token.access_token;
    return (await http().post('/v1/sbg/business').set(bearer(person)).send({ name: `Untaken Goods ${digits()}`, country: 'KE', registrationNo: `UNT-${digits()}`, activities: ['shipper'], yourName: 'Owner' }).expect(201)).body.token.access_token as string;
  }

  /** An active fleet with one truck, its office where we say. */
  function aFleet(name: string, location: { lat: number; lng: number }, vehicleClass: 'van' | 'bike' = 'van', jurisdiction = 'KE'): { did: string; phone: string } {
    const managers = app.get(FleetManagerService);
    const n = digits();
    const phone = `${jurisdiction === 'KE' ? '+2547' : '+2567'}${n}4`;
    const m = managers.register({
      companyName: `${name} ${n}`, contactPhone: phone, contactEmail: `f-${n}@example.com`, ownerFullName: 'O O', ownerNationalId: `MGR-UN-${n}`, location, jurisdiction,
      requirements: { businessRegistrationNo: `BRN-UN-${n}`, transportOperatorLicence: `TOL-UN-${n}`, taxId: `TAX-UN-${n}` },
    });
    managers.submitKyc(m.did, { businessRegCertRef: 'reg.pdf', operatorLicenceRef: 'lic.pdf', ownerIdRef: 'id.pdf', proofOfAddressRef: 'addr.pdf' });
    managers.decideKyc(m.did, true);
    managers.recordBond(m.did);
    app.get(VehicleService).register({ plate: `KDA ${n.slice(0, 3)}${n.slice(3, 4)}U`, vehicleClass, ...(vehicleClass === 'bike' ? { energy: 'pedal' } : { equipment: ['TLT', 'PLT'] }), ownerName: name, managerDid: m.did, baseFee: 500, pricePerKm: 60, registeredIn: jurisdiction } as never);
    return { did: m.did, phone };
  }

  const post = async (over: object = {}) =>
    (
      await http()
        .post('/v1/sbg/dispatch/freight')
        .set(bearer(biz))
        .send({ description: 'Tea chests', pickupLocation: { lat: -1.2864, lng: 36.8172 }, pickupLabel: 'Nairobi yard', pickupCountry: 'KE', destLabel: 'Nakuru store', destLocation: { lat: -0.3031, lng: 36.08 }, destCountry: 'KE', weightKg: 300, packaging: 'palletised', ...over })
        .expect(201)
    ).body as { freightId: string; code: string };
  const stood = (id: string, hours: number) => store.set(id, { ...store.get(id), createdAt: iso(Date.now() - hours * H) });
  /** One that names the most it pays, as a shop's counter posts a customer's and a store its orders. */
  const upTo = (id: string, maxSpend: number) => store.set(id, { ...store.get(id), maxSpend });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    staff = (await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token;
    store = (app.get(DispatchService) as unknown as { freights: Store }).freights;
    biz = await aBusiness();
    other = await aBusiness();
    near = aFleet('Karibu Haulage', { lat: -1.3, lng: 36.85 });
    far = aFleet('Mbali Haulage', { lat: -4.04, lng: 39.67 });
    aFleet('Small Bikes', { lat: -1.29, lng: 36.82 }, 'bike');
    aFleet('Kampala Haulage', { lat: 0.35, lng: 32.58 }, 'van', 'UG');
  });

  afterAll(async () => {
    await app?.close();
  });

  let load: { freightId: string; code: string };

  it('1 · says nothing of it on the first day; after a day its sender is told once, with the load behind the tap', async () => {
    load = await post();
    upTo(load.freightId, 4_500);
    const told = async () => (await bell(biz)).filter((n) => n.title.includes(load.code) && n.kind === 'freight_problem');
    await app.get(NotificationDispatcher).sweepUntaken();
    expect((await mine(load.freightId)).untaken).toBeUndefined();
    expect(await told()).toHaveLength(0);
    stood(load.freightId, 25);
    await app.get(NotificationDispatcher).sweepUntaken();
    await app.get(NotificationDispatcher).sweepUntaken();
    expect(await told()).toEqual([expect.objectContaining({ title: `No driver has taken ${load.code} yet`, link: `/?load=${encodeURIComponent(load.freightId)}` })]);
    expect((await mine(load.freightId)).untaken).toEqual({ since: store.get(load.freightId).createdAt, overdue: false, raiseTo: [5_000, 5_700] });
  });

  it('2 · our staff see it, with who sent it and the fleets of that country that could carry it, the nearest first — and no number', async () => {
    const c = (await cases()).find((x) => x.subject === load.code)!;
    expect(c).toMatchObject({ severity: 'medium' });
    expect(c.detail).toContain('no driver took it');
    const url = `/v1/sbg/flag-cases/${c.caseId}`;
    const r = (await http().get(`${url}/reach`).set(bearer(staff)).expect(200)).body;
    expect(r.parties.map((p: { party: string }) => p.party)).toEqual(['sender']);
    const names = (r.fleets as Array<{ did: string; name: string; vehicles: number; km?: number }>).filter((f) => /Karibu|Mbali|Small|Kampala/.test(f.name));
    expect(names.map((f) => [f.did, f.vehicles])).toEqual([[near.did, 1], [far.did, 1]]);
    expect(names[0].km).toBeLessThan(10);
    expect(names[1].km).toBeGreaterThan(300);
    expect(r.load).toMatchObject({ code: load.code, what: 'Tea chests', weightKg: 300, most: 4_500, currency: 'KES', toldAt: expect.any(String) });
    expect(r).toMatchObject({ canAsk: false, canSay: false });
    expect(JSON.stringify(r)).not.toContain(near.phone);

    // One fleet's number, when it is asked for: which one has to be said.
    await http().get(`${url}/reach/fleet`).set(bearer(staff)).expect(404);
    const got = await http().get(`${url}/reach/fleet`).query({ of: near.did }).set(bearer(staff)).expect(200);
    expect(got.body).toMatchObject({ party: 'fleet', of: near.did, held: true, phone: near.phone, case: { state: 'taken' } });
    expect(JSON.stringify(got.body.case)).not.toContain(near.phone);
    await http().post(`${url}/no-answer`).set(bearer(staff)).send({ party: 'fleet', of: near.did, by: 'Amina' }).expect(201);
    const last = app.get(FlagCaseService).get(c.caseId).history.pop();
    expect(last).toMatchObject({ act: 'no_answer', party: 'fleet' });
    expect(last!.who).toMatch(/^Karibu/);
    await http().get(`${url}/reach/fleet`).query({ of: near.did }).set(bearer(biz)).expect(403);
  });

  it('3 · what it is offered for is its sender’s to say: not staff’s, not another business’s, one thing at a time, and only up', async () => {
    await again(load.freightId, { maxSpend: 5_000 }, staff).expect(403);
    await again(load.freightId, { maxSpend: 5_000 }, other).expect(404);
    await again(load.freightId, {}).expect(400);
    await again(load.freightId, { maxSpend: 5_000, openToPrices: true }).expect(400);
    await again(load.freightId, { maxSpend: 4_500 }).expect(400);
    await again(load.freightId, { openToPrices: true }).expect(400); // it names the most it pays: that is raised instead
    expect(store.get(load.freightId).maxSpend).toBe(4_500);
  });

  it('4 · raised in one tap: it stands before the drivers again, its case is over, and its clock starts anew', async () => {
    expect((await again(load.freightId, { maxSpend: 5_000 }).expect(201)).body).toMatchObject({ code: load.code, status: 'available', maxSpend: 5_000 });
    const row = await mine(load.freightId);
    expect(row.maxSpend).toBe(5_000);
    expect(row.untaken).toBeUndefined();
    expect((await cases()).some((x) => x.subject === load.code)).toBe(false);
  });

  it('5 · at each driver’s own rate: drivers are let name their price, once', async () => {
    const l = await post();
    stood(l.freightId, 30);
    expect((await mine(l.freightId)).untaken).toMatchObject({ canOpen: true });
    expect((await again(l.freightId, { openToPrices: true }).expect(201)).body.commitMode).toBe('negotiate');
    await again(l.freightId, { openToPrices: true }).expect(400);
    stood(l.freightId, 60);
    store.set(l.freightId, { ...store.get(l.freightId), untaken: { offeredAt: iso(Date.now() - 26 * H) } });
    const u = (await mine(l.freightId)).untaken!;
    expect(u).not.toHaveProperty('canOpen');
    expect(u).not.toHaveProperty('raiseTo');
    // A driver's price waits for an answer: then nobody is silent, and it is answered before anything is changed.
    const proposals = (app.get(DispatchService) as unknown as { proposals: { set(id: string, p: object): void; delete(id: string): void } }).proposals;
    proposals.set('prop_test', { proposalId: 'prop_test', freightId: l.freightId, driverDid: 'did:x', price: 100, status: 'open', createdAt: iso(Date.now()) });
    expect((await mine(l.freightId)).untaken).toBeUndefined();
    await again(l.freightId, { scheduledPickupAt: iso(Date.now() + 48 * H) }).expect(400);
    proposals.delete('prop_test');
  });

  it('6 · put off to another day: scheduled for it, and told of again only as that day comes near', async () => {
    const l = await post({ scheduledPickupAt: iso(Date.now() + 5 * H) });
    store.set(l.freightId, { ...store.get(l.freightId), createdAt: iso(Date.now() - 40 * H), scheduledPickupAt: iso(Date.now() - H) });
    expect((await mine(l.freightId)).untaken).toMatchObject({ overdue: true });
    await app.get(NotificationDispatcher).sweepUntaken();
    expect((await bell(biz)).find((n) => n.title.includes(l.code))).toMatchObject({ title: `${l.code} still has no driver` });
    await again(l.freightId, { scheduledPickupAt: iso(Date.now() - H) }).expect(400);
    await again(l.freightId, { scheduledPickupAt: iso(Date.now() + 200 * 24 * H) }).expect(400);
    await again(l.freightId, { scheduledPickupAt: 'next week' }).expect(400);
    const when = iso(Date.now() + 72 * H);
    expect((await again(l.freightId, { scheduledPickupAt: when }).expect(201)).body).toMatchObject({ status: 'scheduled', scheduledPickupAt: when });
    expect((await mine(l.freightId)).untaken).toBeUndefined();
    // And taken back, as before: one tap with the reason the button gives.
    await http().post(`/v1/sbg/dispatch/freight/${l.freightId}/cancel`).set(bearer(biz)).send({ reason: 'No driver took it' }).expect(201);
    await again(l.freightId, { scheduledPickupAt: when }).expect(400);
  });

  it('7 · taken by a driver: its price is fixed, and nothing of it is changed here', async () => {
    const l = await post();
    upTo(l.freightId, 4_500);
    stood(l.freightId, 30);
    store.set(l.freightId, { ...store.get(l.freightId), status: 'claimed', claimedBy: 'did:somebody' });
    await again(l.freightId, { maxSpend: 6_000 }).expect(400);
    expect((await mine(l.freightId)).untaken).toBeUndefined();
  });
});
