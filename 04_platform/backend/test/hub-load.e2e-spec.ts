import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { contentPhotoOver, CONTENTS_PNG } from './content-photo';
import { declared } from './declared';
import { AGREED } from './agreed';
import { aBus } from './a-bus';
import { ToteService } from '../src/modules/pudo/tote.service';
import { MdpService } from '../src/modules/pudo/mdp.service';
import { HubCutOffSweeper } from '../src/modules/pudo/hub-cut-off.sweeper';
import { FleetService } from '../src/modules/pudo/fleet.service';
import { DriverService } from '../src/modules/pudo/driver.service';
import { VehicleService } from '../src/modules/pudo/vehicle.service';
import { WEEKDAYS } from '../src/modules/pudo/fleet-site.types';
import { staffOnboardsShop } from './staff-onboards-a-shop';

type Auth = Record<string, string>;
interface Hub {
  mdpId: string;
  did: string;
  name: string;
  token: Auth;
}
interface Shop {
  did: string;
  token: Auth;
}
interface Rider {
  did: string;
  token: Auth;
  pass: string;
}
interface Notice {
  kind: string;
  title: string;
  body: string;
  link?: string;
}

/**
 * 2026-12-08 — OUT ON TIME, over the wire (hub plan part 5; the owner, D9: "a"). A hub's owner sets cut-off times per next stop and
 * weekday on the hub's own clock — staff, another hub and the hub's people are refused; a sort centre with none is told so. Half an
 * hour before a cut-off the hub is told once; at it, the bags filling for that stop go to drivers. A bag for a hub that will be
 * closed when the driver gets there waits, and goes on by itself once it would be open. A clerk loads a vehicle by the driver's pass
 * and bag after bag, and finishes with a load-out list the driver confirms on their phone. A bag checked in short tells the driver
 * who carried it, without blaming them.
 */
describe('out on time: cut-offs, opening hours, a load-out list, a short check-in told to the driver — over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let operator: Auth;
  const bearer = (token: string): Auth => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const tag = digits();
  let seq = 0;
  let store: { vendorId: string; token: Auth };
  let bus = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    operator = bearer((await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token);
    const made = (await http().post('/v1/sbg/vendors').set(operator).send({ ...AGREED, name: `Load Store ${tag}`, callbackUrl: 'https://store.example/hook' }).expect(201)).body;
    const token = bearer((await http().post('/v1/sbg/vendors/login').send({ vendorId: made.vendorId, secret: made.secret }).expect(201)).body.token.access_token);
    const funded = await http().post(`/v1/sbg/vendors/${made.vendorId}/top-up`).set(token).send({ amount: 20000 }).expect(201);
    await http().post(`/v1/rails/funding/${funded.body.fundingId}/simulate`).set(operator).send({ providerRef: `MPX${digits()}`, amount: 20000 }).expect(201);
    store = { vendorId: made.vendorId, token };
    bus = await aBus(app, operator, 'Load bus');
  });

  afterAll(async () => {
    await app?.close();
  });

  const qrOf = (code: string) => {
    const totes = app.get(ToteService);
    return totes.sticker(totes.requireByCode(code)).qr;
  };
  const photo = async (who: Auth, kind: string) => {
    seq += 1;
    const dataUrl = `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`${kind}:${tag}:${seq}`)]).toString('base64')}`;
    return (await http().post('/v1/sbg/media').set(who).send({ kind, dataUrl }).expect(201)).body.mediaId as string;
  };

  async function aShop(shopName: string, zone: string): Promise<Shop> {
    const u = digits();
    const hours = { open: '00:00', close: '23:59' };
    const reg = await staffOnboardsShop(() => http(), operator, {
        shopName, zone, country: 'KE', location: { lat: -1.286, lng: 36.817 }, landmark: 'by the market', shelf: { rows: 3, cols: 3 },
        openingHours: { mon: hours, tue: hours, wed: hours, thu: hours, fri: hours, sat: hours, sun: hours },
        fullName: `${shopName} owner`, nationalId: `ID-LOD-${u}`, mobile: `+2547${u}9`, deviceImei: `IMEI-LOD-${u}`,
        requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true },
      });
    const did = reg.body.did as string;
    const token = bearer((await http().post('/v1/auth/token').send({ role: 'agent', did }).expect(201)).body.access_token);
    const shopPhoto = async (kind: string) => (await http().post('/v1/sbg/media').set(token).send({ kind, dataUrl: CONTENTS_PNG }).expect(201)).body.mediaId as string;
    await http().post(`/v1/sbg/agents/${did}/submit-kyc`).set(token).send({ idCopyRef: await shopPhoto('kyc_id'), tradingLicenceRef: await shopPhoto('kyc_licence'), shopPhotoRefs: [await shopPhoto('shop')] }).expect(201);
    await http().post(`/v1/sbg/agents/${did}/kyc-decision`).set(operator).send({ approve: true, licenceExpiresAt: '2099-12-31' }).expect(201);
    declared(app, 'shop', did);
    const asked = await http().post(`/v1/sbg/agents/${did}/top-up`).set(operator).send({ amount: 50 }).expect(201);
    await http().post(`/v1/rails/funding/${asked.body.fundingId}/simulate`).set(operator).send({ providerRef: `MPX${digits()}`, amount: 50 }).expect(201);
    await http().post(`/v1/sbg/agents/${did}/bag-bays`).set(token).send({ bays: 10 }).expect(201);
    return { did, token };
  }

  async function aHub(name: string, zones: string[]): Promise<Hub> {
    const hub = (await http().post('/v1/sbg/mdps').set(operator).send({ name, zones, location: { lat: -1.25, lng: 36.9 }, bagPlaces: 20, sortPerDay: 500 }).expect(201)).body;
    declared(app, 'hub', hub.did);
    return { mdpId: hub.mdpId, did: hub.did, name: hub.name, token: bearer((await http().post('/v1/auth/token').send({ role: 'mdp', did: hub.did }).expect(201)).body.access_token) };
  }

  /** One of the hub's own people, signed in on its floor. */
  async function aPerson(hub: Hub, name: string, role?: 'supervisor' | 'clerk'): Promise<Auth> {
    const phone = `+2547${digits()}3`;
    const added = (await http().post('/v1/sbg/hub/staff').set(hub.token).send({ phone, name, ...(role ? { role } : {}) }).expect(201)).body;
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `ghala${digits()}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email }).expect(201);
    const person = bearer((await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: '48261', email, emailCode: mailed.body.code }).expect(201)).body.token.access_token as string);
    await http().post(`/v1/sbg/shop-invitations/${added.memberId}/accept`).set(person).expect(201);
    return bearer((await http().post(`/v1/sbg/hubs/${hub.did}/staff-session`).set(person).expect(201)).body.token.access_token as string);
  }

  /** A motorcycle courier of ours on a shift, with the pass a counter scans. */
  async function aRider(name: string): Promise<Rider> {
    seq += 1;
    const u = `${tag}${seq}`;
    const d = (await http().post('/v1/sbg/drivers/onboard').set(operator).send({ displayName: name, fullName: `${name} Rider`, nationalId: `DRV-LOD-${u}`, mobile: `+2547${digits().slice(-6)}${seq % 10}`, licenceClasses: ['bike'] }).expect(201)).body;
    declared(app, 'driver', d.did);
    const moto = (await http().post('/v1/sbg/vehicles').set(operator).send({ plate: `LD-${u}`, vehicleClass: 'bike', energy: 'pedal', ownerName: name }).expect(201)).body;
    await http().post(`/v1/sbg/fleet/drivers/${d.did}/start-session`).set(operator).send({ vehicleId: moto.vehicleId }).expect(201);
    const token = bearer((await http().post('/v1/auth/token').send({ role: 'driver', did: d.did, type: 'client_credentials' }).expect(201)).body.access_token);
    return { did: d.did, token, pass: app.get(FleetService).handoverQrFor(d.did)! };
  }

  /** A van driver of ours on a shift: a van takes more than one bag. */
  async function aVanDriver(name: string): Promise<Rider> {
    const drivers = app.get(DriverService);
    const d = drivers.register({ displayName: name, fullName: `${name} Driver`, nationalId: `ID-VAN-${digits()}`, mobile: `+2547${digits()}2`, licenceClasses: ['van'], licenceNumber: `L-${digits()}`, licenceExpiresAt: new Date(Date.now() + 365 * 86_400_000).toISOString(), criminalRecordClear: true } as never);
    drivers.submitKyc(d.did, { idCopyRef: 'i', licenceCopyRef: 'l' });
    drivers.decideKyc(d.did, true);
    const van = app.get(VehicleService).register({ plate: `KDL ${digits().slice(0, 3)}V`, vehicleClass: 'van', capacityKg: 1_000, ownerName: name, ownerDriverDid: d.did, baseFee: 0.5, pricePerKm: 0.1 } as never);
    app.get(FleetService).couple(d.did, van.vehicleId);
    declared(app, 'driver', d.did);
    const token = bearer((await http().post('/v1/auth/token').send({ role: 'driver', did: d.did, type: 'client_credentials' }).expect(201)).body.access_token);
    return { did: d.did, token, pass: app.get(FleetService).handoverQrFor(d.did)! };
  }

  async function aParcel(from: Shop, to: Shop): Promise<string> {
    const order = (await http().post('/v1/sbg/inbound/orders').set(store.token).send({ vendorId: store.vendorId, originPudoDid: from.did, destPudoDid: to.did, buyerMobile: `+2547${digits()}1`, size: 'M', weightKg: 2, contentPhotoRef: await contentPhotoOver(app.getHttpServer(), store.token) }).expect(201)).body;
    await http().post(`/v1/sbg/parcels/${order.parcel.parcelId}/intake`).set(from.token).send({ agentDid: from.did }).expect(201);
    return order.parcel.parcelId as string;
  }

  /** A bag at `from` for `zone`, with the parcels given in it, closed on a photograph. */
  async function aClosedBag(from: Shop, zone: string, parcelIds: string[]): Promise<string> {
    const code = (await http().post(`/v1/sbg/agents/${from.did}/totes`).set(from.token).send({ destZone: zone }).expect(201)).body.code as string;
    for (const parcelId of parcelIds) await http().post(`/v1/sbg/agents/${from.did}/totes/${code}/fill`).set(from.token).send({ parcelId }).expect(201);
    await http().post(`/v1/sbg/agents/${from.did}/totes/${code}/seal`).set(from.token).send({ acknowledgeShortShip: true, shortShipReason: 'a few of them', closure: { photoRef: await photo(from.token, 'seal') } }).expect(201);
    return code;
  }

  const bag = async (code: string) => (await http().get(`/v1/sbg/totes/${code}`).set(operator).expect(200)).body;
  const inbox = async (who: Auth, kind: string) => ((await http().get('/v1/sbg/notifications/inbox').set(who).expect(200)).body.items as Notice[]).filter((n) => n.kind === kind);
  const drop = async (hub: Hub, code: string) => (await http().post(`/v1/sbg/mdps/${hub.mdpId}/drop-bag`).set(hub.token).send({ code, bagQr: qrOf(code), receipt: { photoRef: await photo(hub.token, 'seal'), asClosed: true } }).expect(201)).body;
  // 2026-12-09 — a bag is put on the bus by the shop it stands at (S9: staff do not stand in at a counter).
  /** A parcel from `north` brought to `hub` on the corridor bus and sorted there: the bag it went in, filling for its next stop. */
  async function sortedAt(hub: Hub, north: Shop, to: Shop, zone: string): Promise<{ parcelId: string; toteCode: string; nextStopId: string }> {
    const parcelId = await aParcel(north, to);
    const code = await aClosedBag(north, zone, [parcelId]);
    await http().post(`/v1/sbg/totes/${code}/load`).set(north.token).send({ driverBadgeId: bus }).expect(201);
    await drop(hub, code);
    const sorted = (await http().post(`/v1/sbg/mdps/${hub.mdpId}/sort`).set(hub.token).send({ parcelId }).expect(201)).body;
    return { parcelId, toteCode: sorted.toteCode, nextStopId: sorted.nextDestination.id };
  }

  /** Tomorrow in Nairobi (UTC+3 all year): its date, its weekday there, and 16:00 there as a moment. */
  const tomorrowInNairobi = () => {
    const there = new Date(Date.now() + 3 * 3_600_000);
    const midnight = Date.UTC(there.getUTCFullYear(), there.getUTCMonth(), there.getUTCDate() + 1);
    return { weekday: WEEKDAYS[new Date(midnight).getUTCDay()], day: new Date(midnight).toISOString().slice(0, 10), at16: midnight + 13 * 3_600_000 };
  };

  it('cut-offs are set by the hub’s owner alone, per next stop and weekday on its own clock; a sort centre with none is told; the hub is told once before one, and at it the bags for that stop go to drivers', async () => {
    const zone = `CutZ${tag}`;
    const hub = await aHub(`Cut Hub ${tag}`, [zone]);
    const north = await aShop(`Cut North ${tag}`, `CutNorth${tag}`);
    const south = await aShop(`Cut South ${tag}`, zone);
    const elsewhere = await aHub(`Cut Other ${tag}`, [`CutOtherZ${tag}`]);
    const filling = await sortedAt(hub, north, south, zone);
    expect(filling.nextStopId).toBe(south.did);
    const cutOffs = async (who: Auth = hub.token) => (await http().get(`/v1/sbg/mdps/${hub.mdpId}/cut-offs`).set(who).expect(200)).body;

    // READ: the stop it fills a bag for, with none set; optional below a sort centre, so nothing is missing.
    expect(await cutOffs()).toMatchObject({ mdpId: hub.mdpId, zone: 'Africa/Nairobi', required: false, missing: false, stops: [{ nextStopId: south.did, days: {}, bags: 1, parcels: 1 }] });
    expect((await cutOffs()).stops[0].next).toBeUndefined();
    await cutOffs(operator);
    await http().get(`/v1/sbg/mdps/${hub.mdpId}/cut-offs`).set(elsewhere.token).expect(403);

    // SET: by its owner and its supervisors — staff refused by name, another hub refused, a clerk refused by name.
    const { weekday, day, at16 } = tomorrowInNairobi();
    const put = (body: Record<string, unknown>, who: Auth = hub.token) => http().put(`/v1/sbg/mdps/${hub.mdpId}/cut-offs`).set(who).send(body);
    expect((await put({ nextStopId: south.did, days: { [weekday]: '16:00' } }, operator).expect(403)).body.detail).toMatch(/owner or a supervisor sets its cut-off times: SeeBuyGet staff read them/);
    await put({ nextStopId: south.did, days: { [weekday]: '16:00' } }, elsewhere.token).expect(403);
    const person = await aPerson(hub, 'Otieno');
    expect((await cutOffs(person)).stops).toHaveLength(1);
    expect((await put({ nextStopId: south.did, days: { [weekday]: '16:00' } }, person).expect(403)).body.detail).toMatch(/owner or a supervisor sets its cut-off times\. Ask one of them/);
    // 2026-12-08 — a supervisor sets them (hub plan part 7, D6): said, and taken back off, as the owner's own would be.
    const supervisor = await aPerson(hub, 'Wanjiku', 'supervisor');
    expect((await put({ nextStopId: south.did, days: { [weekday]: '15:00' } }, supervisor).expect(200)).body.stops[0].days).toEqual({ [weekday]: '15:00' });
    await put({ nextStopId: south.did, days: {} }, supervisor).expect(200);
    // A time that is not one, a stop that is not one.
    await put({ nextStopId: south.did, days: { [weekday]: '24:00' } }).expect(400);
    await put({ nextStopId: south.did, days: { [weekday]: '4pm' } }).expect(400);
    expect((await put({ nextStopId: `no-such-${tag}`, days: { [weekday]: '16:00' } }).expect(404)).body).toMatchObject({ params: { field: 'nextStopId' } });
    await put({ nextStopId: hub.mdpId, days: { [weekday]: '16:00' } }).expect(404);
    const set = (await put({ nextStopId: south.did, days: { [weekday]: '16:00' } }).expect(200)).body;
    expect(set.stops[0]).toMatchObject({ nextStopId: south.did, days: { [weekday]: '16:00' }, next: { day, weekday, clock: '16:00', at: new Date(at16).toISOString() } });
    expect(set.stops[0].next.soon).toBeUndefined();

    // HALF AN HOUR BEFORE: the hub told once, in its bell, one tap from its bags.
    const mdps = app.get(MdpService);
    expect(mdps.sweepCutOffs(at16 - 31 * 60_000).told).not.toContain(`${hub.mdpId}|${south.did}`);
    expect(mdps.sweepCutOffs(at16 - 20 * 60_000).told).toContain(`${hub.mdpId}|${south.did}`);
    expect(mdps.sweepCutOffs(at16 - 10 * 60_000).told).not.toContain(`${hub.mdpId}|${south.did}`);
    const soon = await inbox(hub.token, 'hub_cut_off');
    expect(soon).toHaveLength(1);
    expect(soon[0]).toMatchObject({ title: expect.stringContaining('16:00'), link: '/?go=load' });
    expect(soon[0].body).toMatch(/1 bags, 1 parcels/);
    expect((await bag(filling.toteCode)).status).toBe('filling');

    // AT IT: the bag filling for that stop goes to drivers, full or not — once.
    expect(mdps.sweepCutOffs(at16).offered).toContain(filling.toteCode);
    expect(await bag(filling.toteCode)).toMatchObject({ status: 'available' });
    expect(mdps.sweepCutOffs(at16 + 60_000).offered).not.toContain(filling.toteCode);
    // A CUT-OFF SET AFTER TODAY'S HAS PASSED is not acted on today: the floor is not closed under the hands of the person setting it.
    const again = await sortedAt(hub, north, south, zone);
    const nextDay = WEEKDAYS[(WEEKDAYS.indexOf(weekday) + 1) % 7];
    const at16Next = at16 + 86_400_000;
    mdps.setCutOffs(hub.mdpId, south.did, { [weekday]: '16:00', [nextDay]: '16:00' }, at16Next + 10 * 60_000);
    expect(mdps.sweepCutOffs(at16Next + 20 * 60_000).offered).not.toContain(again.toteCode);
    expect((await bag(again.toteCode)).status).toBe('filling');

    // Another hub's bags, with no cut-off, are as they were.
    expect((await http().get(`/v1/sbg/mdps/${elsewhere.mdpId}/cut-offs`).set(elsewhere.token).expect(200)).body.stops).toEqual([]);

    // A SORT CENTRE WITH NONE is told so; one set, it is not.
    expect((await http().put(`/v1/sbg/mdps/${elsewhere.mdpId}/level`).set(elsewhere.token).send({ doors: 2, bagUnits: 10 }).expect(200)).body).toMatchObject({ level: 'sort_centre' });
    expect((await http().get(`/v1/sbg/mdps/${elsewhere.mdpId}/cut-offs`).set(elsewhere.token).expect(200)).body).toMatchObject({ required: true, missing: true });
    const named = (await http().put(`/v1/sbg/mdps/${elsewhere.mdpId}/cut-offs`).set(elsewhere.token).send({ nextStopId: hub.mdpId, days: { mon: '09:30', fri: '17:00' } }).expect(200)).body;
    expect(named).toMatchObject({ required: true, missing: false, stops: [{ nextStopId: hub.mdpId, days: { mon: '09:30', fri: '17:00' }, bags: 0 }] });
    // Every day emptied: none again.
    expect((await http().put(`/v1/sbg/mdps/${elsewhere.mdpId}/cut-offs`).set(elsewhere.token).send({ nextStopId: hub.mdpId, days: {} }).expect(200)).body).toMatchObject({ missing: true });
  });

  it('2026-12-10 — a hub’s clock and its wall screens’ hour are its owner’s: Kenya’s one clock is said as the country’s and offers no choice; a supervisor, staff and the hub’s people are refused', async () => {
    const hub = await aHub(`Clock Hub ${tag}`, [`ClockZ${tag}`]);
    const read = async () => (await http().get(`/v1/sbg/mdps/${hub.mdpId}/cut-offs`).set(hub.token).expect(200)).body;
    const view = await read();
    expect(view).toMatchObject({ zone: 'Africa/Nairobi', clockFrom: 'country' });
    expect(view.clocks).toBeUndefined();
    const clock = (body: Record<string, unknown>, who: Auth = hub.token) => http().put(`/v1/sbg/mdps/${hub.mdpId}/clock`).set(who).send(body);
    // One clock: nothing to choose — any zone is refused, Nairobi's own too.
    expect((await clock({ timeZone: 'Africa/Nairobi' }).expect(400)).body.detail).toMatch(/not one kept in the hub’s country/);
    expect((await clock({ timeZone: 'Africa/Kinshasa' }).expect(400)).body.detail).toMatch(/not one kept in the hub’s country/);
    await clock({}).expect(400);
    expect((await clock({ timeZone: 'Africa/Nairobi' }, operator).expect(403)).body.detail).toMatch(/owner chooses its clock: SeeBuyGet staff read it/);
    const supervisor = await aPerson(hub, 'Akinyi', 'supervisor');
    await clock({ timeZone: 'Africa/Nairobi' }, supervisor).expect(403);
    expect((await read()).clockFrom).toBe('country');

    // Its wall screens' hour: none at first; set by its owner, read in the list; left out, back to the quiet hour.
    const hour = (body: Record<string, unknown>, who: Auth = hub.token) => http().put('/v1/sbg/hub/wall-screens/reload-hour').set(who).send(body);
    expect((await http().get('/v1/sbg/hub/wall-screens').set(hub.token).expect(200)).body.reloadHour).toBeUndefined();
    expect((await hour({ hour: 3 }).expect(200)).body.reloadHour).toBe(3);
    expect((await http().get('/v1/sbg/hub/wall-screens').set(supervisor).expect(200)).body.reloadHour).toBe(3);
    await hour({ hour: 24 }).expect(400);
    await hour({ hour: 2.5 }).expect(400);
    await hour({ hour: 4 }, supervisor).expect(403);
    await hour({ hour: 4 }, operator).expect(403);
    expect((await http().get('/v1/sbg/hub/wall-screens').set(hub.token).expect(200)).body.reloadHour).toBe(3);
    expect((await hour({}).expect(200)).body.reloadHour).toBeUndefined();
  });

  it('the half hour before a cut-off, a stop with no bag filling is neither told nor marked told: a bag that starts filling then is told (a part 5 follow-up)', async () => {
    const zone = `TellZ${tag}`;
    const hub = await aHub(`Tell Hub ${tag}`, [zone]);
    const north = await aShop(`Tell North ${tag}`, `TellNorth${tag}`);
    const south = await aShop(`Tell South ${tag}`, zone);
    const { weekday, at16 } = tomorrowInNairobi();
    await http().put(`/v1/sbg/mdps/${hub.mdpId}/cut-offs`).set(hub.token).send({ nextStopId: south.did, days: { [weekday]: '16:00' } }).expect(200);
    const mdps = app.get(MdpService);
    const key = `${hub.mdpId}|${south.did}`;
    expect(mdps.sweepCutOffs(at16 - 25 * 60_000).told).not.toContain(key);
    expect(await inbox(hub.token, 'hub_cut_off')).toEqual([]);
    await sortedAt(hub, north, south, zone);
    expect(mdps.sweepCutOffs(at16 - 15 * 60_000).told).toContain(key);
    expect(mdps.sweepCutOffs(at16 - 5 * 60_000).told).not.toContain(key);
    expect(await inbox(hub.token, 'hub_cut_off')).toHaveLength(1);
  });

  it('a bag for a hub that will be closed when a driver gets there waits where it is, said with when it opens, and goes on by itself once it would be open', async () => {
    const zone = `ShutZ${tag}`;
    const hub = await aHub(`Shut Hub ${tag}`, [zone]);
    const north = await aShop(`Shut North ${tag}`, `ShutNorth${tag}`);
    const south = await aShop(`Shut South ${tag}`, zone);
    // Open one hour a week: 08:00 to 09:00 on the day after tomorrow, in Nairobi.
    const { weekday: tomorrow } = tomorrowInNairobi();
    const openDay = WEEKDAYS[(WEEKDAYS.indexOf(tomorrow) + 1) % 7];
    const week = Object.fromEntries(WEEKDAYS.map((d) => [d, d === openDay ? { open: '08:00', close: '09:00' } : null]));
    await http().put(`/v1/sbg/mdps/${hub.mdpId}/contact`).set(hub.token).send({ openingHours: week }).expect(200);

    const code = await aClosedBag(north, zone, [await aParcel(north, south)]);
    const held = await bag(code);
    expect(held).toMatchObject({ status: 'available', waitsForRoom: { hubId: hub.mdpId, opensAt: expect.any(String) } });
    const opensAt = Date.parse(held.waitsForRoom.opensAt);
    // Opening at 08:00 there, the day after tomorrow: 05:00 UTC.
    expect(new Date(opensAt).getUTCHours()).toBe(5);
    expect(WEEKDAYS[new Date(opensAt + 3 * 3_600_000).getUTCDay()]).toBe(openDay);
    // Its holder told once, with when it opens; no driver offered it, none takes it across the counter.
    const told = await inbox(north.token, 'hub_space');
    expect(told.filter((n) => n.title.includes(code))).toHaveLength(1);
    const refusedLoad = (await http().post(`/v1/sbg/totes/${code}/load`).set(north.token).send({ driverBadgeId: bus }).expect(409)).body;
    expect(refusedLoad).toMatchObject({ code: 'BAG_WAITS_FOR_ROOM', params: { hubId: hub.mdpId } });
    expect(refusedLoad.detail).toContain(hub.name);
    // Said as waiting for its hours, with when — not as waiting for room; nor claimed by a driver offered it some other way.
    expect(refusedLoad.detail).toMatch(/waits until .* opens, at /);
    expect(refusedLoad.params).toMatchObject({ opensAt: held.waitsForRoom.opensAt });
    expect(() => app.get(ToteService).markClaimed(code, 'did:driver:anyone')).toThrow(/opens: it goes on by itself/);

    // Asked again before it would be open on arrival: it waits on. Asked at its opening: it goes on, and nobody is told twice.
    const mdps = app.get(MdpService);
    expect(mdps.letWaitingGo(opensAt - 3 * 3_600_000)).not.toContain(code);
    expect((await bag(code)).waitsForRoom).toMatchObject({ opensAt: held.waitsForRoom.opensAt });
    expect(mdps.letWaitingGo(opensAt)).toContain(code);
    expect((await bag(code)).waitsForRoom).toBeUndefined();
    expect((await inbox(north.token, 'hub_space')).filter((n) => n.title.includes(code))).toHaveLength(1);
    await http().post(`/v1/sbg/totes/${code}/load`).set(north.token).send({ driverBadgeId: bus }).expect(201);
    // A driver at its door is never turned away: dropped there, closed hours or not.
    await drop(hub, code);
  });

  it('2026-12-09 — an act on a hub’s floor lets go the bags held for that hub only; the minute’s sweep lets go the rest (the owner’s answer H1)', async () => {
    const { weekday: tomorrow } = tomorrowInNairobi();
    const openDay = WEEKDAYS[(WEEKDAYS.indexOf(tomorrow) + 1) % 7];
    const week = Object.fromEntries(WEEKDAYS.map((d) => [d, d === openDay ? { open: '08:00', close: '09:00' } : null]));
    const north = await aShop(`Each North ${tag}`, `EachNorth${tag}`);
    const held = async (name: string) => {
      const zone = `${name}Z${tag}`;
      const hub = await aHub(`${name} Hub ${tag}`, [zone]);
      const south = await aShop(`${name} South ${tag}`, zone);
      await http().put(`/v1/sbg/mdps/${hub.mdpId}/contact`).set(hub.token).send({ openingHours: week }).expect(200);
      const code = await aClosedBag(north, zone, [await aParcel(north, south)]);
      expect(await bag(code)).toMatchObject({ waitsForRoom: { hubId: hub.mdpId, opensAt: expect.any(String) } });
      return { hub, code, opensAt: Date.parse((await bag(code)).waitsForRoom.opensAt) };
    };
    const a = await held('EachA');
    const b = await held('EachB');
    expect(a.opensAt).toBe(b.opensAt);
    // Both would be open now. Hub A's owner says its places again, at that moment: A's bag goes on, B's waits on — not asked.
    const mdps = app.get(MdpService);
    mdps.setSpace(a.hub.mdpId, { bagPlaces: 20, sortPerDay: 500 }, a.opensAt);
    expect((await bag(a.code)).waitsForRoom).toBeUndefined();
    expect((await bag(b.code)).waitsForRoom).toMatchObject({ hubId: b.hub.mdpId });
    // The minute's sweep asks every bag held: B's goes on.
    expect(app.get(HubCutOffSweeper).sweep(b.opensAt)).toContain(b.code);
    expect((await bag(b.code)).waitsForRoom).toBeUndefined();
  });

  it('a vehicle is loaded by the driver’s pass and bag after bag, finished as a load-out list the hub reads and prints, and the driver confirms on their phone', async () => {
    const zone = `LoadZ${tag}`;
    const hub = await aHub(`Load Hub ${tag}`, [zone]);
    const north = await aShop(`Load North ${tag}`, `LoadNorth${tag}`);
    const south = await aShop(`Load South ${tag}`, zone);
    const west = await aShop(`Load West ${tag}`, zone);
    const elsewhere = await aHub(`Load Other ${tag}`, [`LoadOtherZ${tag}`]);
    const one = await sortedAt(hub, north, south, zone);
    const two = await sortedAt(hub, north, west, zone);
    expect(one.toteCode).not.toBe(two.toteCode);
    for (const code of [one.toteCode, two.toteCode]) await http().post(`/v1/sbg/totes/${code}/close`).set(hub.token).send({ photoRef: await photo(hub.token, 'seal') }).expect(201);
    const juma = await aVanDriver('Juma');
    const amina = await aRider('Amina');

    // ONE PASS, THEN BAG AFTER BAG, each by the load a counter already makes.
    const person = await aPerson(hub, 'Wanjiru');
    for (const code of [one.toteCode, two.toteCode]) await http().post(`/v1/sbg/totes/${code}/load`).set(person).send({ driverBadgeId: juma.pass }).expect(201);
    expect(await bag(one.toteCode)).toMatchObject({ status: 'in_transit', carriedBy: juma.did, loadedFrom: hub.mdpId });
    // 2026-12-08 — KEPT ON THE SERVER as each bag goes on (a part 5 follow-up): a phone that reloads finds the unfinished list.
    expect((await http().get(`/v1/sbg/mdps/${hub.mdpId}/load-outs`).set(person).expect(200)).body.loading).toEqual([
      expect.objectContaining({ driverDid: juma.did, driverName: 'Juma', bags: [expect.objectContaining({ code: one.toteCode, parcels: 1 }), expect.objectContaining({ code: two.toteCode, parcels: 1 })] }),
    ]);

    // FINISHED: refused for staff, another hub, nothing, a bag not loaded here.
    const finish = (codes: string[], who: Auth = person) => http().post(`/v1/sbg/mdps/${hub.mdpId}/load-outs`).set(who).send({ codes });
    expect((await finish([one.toteCode], operator).expect(403)).body.detail).toMatch(/staff/i);
    await finish([one.toteCode], elsewhere.token).expect(403);
    await finish([]).expect(400);
    expect((await finish([one.toteCode, `NO-${tag}`]).expect(400)).body).toMatchObject({ code: 'INVALID_STATE', detail: expect.stringContaining('not on a vehicle that left this hub') });
    expect((await http().get(`/v1/sbg/mdps/${hub.mdpId}/load-outs`).set(hub.token).expect(200)).body.items).toEqual([]);
    const list = (await finish([one.toteCode, qrOf(two.toteCode)]).expect(201)).body;
    expect(list).toMatchObject({
      mdpId: hub.mdpId,
      hubName: hub.name,
      driverDid: juma.did,
      driverName: 'Juma',
      plate: expect.stringMatching(/^KDL /),
      parcels: 2,
      by: 'Wanjiru',
      at: expect.any(String),
      bags: [
        { code: one.toteCode, closedWith: 'photo', parcels: [one.parcelId] },
        { code: two.toteCode, closedWith: 'photo', parcels: [two.parcelId] },
      ],
    });
    expect(list.confirmedAt).toBeUndefined();
    expect((await http().get(`/v1/sbg/mdps/${hub.mdpId}/load-outs`).set(person).expect(200)).body.loading).toEqual([]);
    // The same trip is listed once.
    expect((await finish([two.toteCode]).expect(409)).body).toMatchObject({ code: 'CONFLICT' });

    // THE HUB READS IT (and staff); another hub does not.
    expect((await http().get(`/v1/sbg/mdps/${hub.mdpId}/load-outs`).set(hub.token).expect(200)).body.items.map((o: { loadOutId: string }) => o.loadOutId)).toEqual([list.loadOutId]);
    await http().get(`/v1/sbg/mdps/${hub.mdpId}/load-outs`).set(operator).expect(200);
    await http().get(`/v1/sbg/mdps/${hub.mdpId}/load-outs`).set(elsewhere.token).expect(403);

    // THE DRIVER: told in their bell, one tap to it; reads their own; another driver neither reads nor confirms it.
    const bell = await inbox(juma.token, 'load_out');
    expect(bell).toEqual([expect.objectContaining({ link: '/?go=load-out', title: expect.stringContaining(hub.name) })]);
    expect((await http().get('/v1/sbg/load-outs/mine').set(juma.token).expect(200)).body.items).toEqual([expect.objectContaining({ loadOutId: list.loadOutId, bags: expect.any(Array) })]);
    expect((await http().get('/v1/sbg/load-outs/mine').set(amina.token).expect(200)).body.items).toEqual([]);
    await http().get('/v1/sbg/load-outs/mine').set(hub.token).expect(403);
    await http().post(`/v1/sbg/load-outs/${list.loadOutId}/confirm`).set(amina.token).expect(404);
    await http().post(`/v1/sbg/load-outs/${list.loadOutId}/confirm`).set(hub.token).expect(403);
    const confirmed = (await http().post(`/v1/sbg/load-outs/${list.loadOutId}/confirm`).set(juma.token).expect(201)).body;
    expect(confirmed.confirmedAt).toEqual(expect.any(String));
    expect((await http().post(`/v1/sbg/load-outs/${list.loadOutId}/confirm`).set(juma.token).expect(201)).body.confirmedAt).toBe(confirmed.confirmedAt);
    expect((await http().get(`/v1/sbg/mdps/${hub.mdpId}/load-outs`).set(hub.token).expect(200)).body.items[0].confirmedAt).toBe(confirmed.confirmedAt);
  });

  it('a bag checked in short tells the driver who carried it what was not found, blaming nobody', async () => {
    const zone = `ShortZ${tag}`;
    const hub = await aHub(`Short Hub ${tag}`, [zone]);
    await http().put(`/v1/sbg/mdps/${hub.mdpId}/level`).set(hub.token).send({ doors: 2, bagUnits: 10 }).expect(200);
    const north = await aShop(`Short North ${tag}`, `ShortNorth${tag}`);
    const south = await aShop(`Short South ${tag}`, zone);
    const a = await aParcel(north, south);
    const b = await aParcel(north, south);
    const code = await aClosedBag(north, zone, [a, b]);
    const baraka = await aRider('Baraka');
    await http().post(`/v1/sbg/totes/${code}/load`).set(north.token).send({ driverBadgeId: baraka.pass }).expect(201);
    await http().post(`/v1/sbg/totes/${code}/take`).set(baraka.token).send({ photoRef: await photo(baraka.token, 'seal'), asClosed: true }).expect(201);
    expect((await drop(hub, code)).checkIn).toEqual({ code, listed: 2 });
    await http().post(`/v1/sbg/mdps/${hub.mdpId}/check-ins/${code}/scan`).set(hub.token).send({ parcelId: a }).expect(201);
    expect(await inbox(baraka.token, 'bag_check_in')).toEqual([]);
    expect((await http().post(`/v1/sbg/mdps/${hub.mdpId}/check-ins/${code}/close`).set(hub.token).expect(201)).body).toMatchObject({ short: [b] });
    const told = await inbox(baraka.token, 'bag_check_in');
    expect(told).toHaveLength(1);
    expect(told[0].title).toContain(code);
    expect(told[0].body).toContain(b);
    expect(told[0].body).toMatch(/not who is at fault/);
    expect(told[0].link).toBeUndefined();
  });

  it('what needs attention at a hub (hub plan part 6): short and extra from check-in with the act that clears each — read by the hub, its people and staff; seen to by its people alone; found once sorted; a small hub has none', async () => {
    const zone = `AttZ${tag}`;
    const hub = await aHub(`Att Hub ${tag}`, [zone]);
    await http().put(`/v1/sbg/mdps/${hub.mdpId}/level`).set(hub.token).send({ doors: 2, bagUnits: 10 }).expect(200);
    const north = await aShop(`Att North ${tag}`, `AttNorth${tag}`);
    const south = await aShop(`Att South ${tag}`, zone);
    const elsewhere = await aHub(`Att Other ${tag}`, [`AttOtherZ${tag}`]);
    const a = await aParcel(north, south);
    const b = await aParcel(north, south);
    const code = await aClosedBag(north, zone, [a, b]);
    await http().post(`/v1/sbg/totes/${code}/load`).set(north.token).send({ driverBadgeId: bus }).expect(201);
    expect((await drop(hub, code)).checkIn).toEqual({ code, listed: 2 });
    const extra = `XTRA${tag}`;
    for (const parcelId of [a, extra]) await http().post(`/v1/sbg/mdps/${hub.mdpId}/check-ins/${code}/scan`).set(hub.token).send({ parcelId }).expect(201);
    expect((await http().post(`/v1/sbg/mdps/${hub.mdpId}/check-ins/${code}/close`).set(hub.token).expect(201)).body).toMatchObject({ short: [b], extra: [extra] });

    // READ: by the hub, its people and staff — each row with what, since when and its act; never another hub.
    const attention = async (who: Auth = hub.token) => (await http().get(`/v1/sbg/mdps/${hub.mdpId}/attention`).set(who).expect(200)).body;
    const first = await attention();
    expect(first).toMatchObject({ mdpId: hub.mdpId, level: 'sort_centre', on: true, count: 2 });
    expect(first.items).toEqual([
      expect.objectContaining({ kind: 'short', act: 'seen', parcelId: b, bag: code, checkInId: expect.any(String), since: expect.any(String) }),
      expect.objectContaining({ kind: 'extra', act: 'seen', parcelId: extra, bag: code }),
    ]);
    const person = await aPerson(hub, 'Wanjiru');
    expect((await attention(person)).count).toBe(2);
    expect((await attention(operator)).count).toBe(2);
    await http().get(`/v1/sbg/mdps/${hub.mdpId}/attention`).set(elsewhere.token).expect(403);

    // SEEN TO: by the hub's own people — staff refused by name, another hub refused, a parcel not short or extra not found.
    const seen = (parcelId: string, who: Auth = person) => http().post(`/v1/sbg/mdps/${hub.mdpId}/attention/seen`).set(who).send({ checkInId: first.items[0].checkInId, parcelId });
    expect((await seen(extra, operator).expect(403)).body.detail).toMatch(/staff read the list/);
    await seen(extra, elsewhere.token).expect(403);
    expect((await seen(a).expect(404)).body.detail).toContain(a);
    const after = (await seen(extra).expect(201)).body;
    expect(after.items.map((r: { parcelId: string }) => r.parcelId)).toEqual([b]);

    // FOUND: the short parcel sorted here after all — confirmed by its bag at a sort centre — is off the list.
    const asked = (await http().post(`/v1/sbg/mdps/${hub.mdpId}/sort`).set(person).send({ parcelId: b }).expect(201)).body;
    expect(asked.confirm).toBe(true);
    await http().post(`/v1/sbg/mdps/${hub.mdpId}/sort`).set(person).send({ parcelId: b, put: asked.toteCode }).expect(201);
    expect(await attention()).toMatchObject({ count: 0, items: [] });

    // A SMALL HUB: nothing new.
    const small = (await http().post('/v1/sbg/mdps').set(operator).send({ name: `Att Small ${tag}`, zones: [`AttSmallZ${tag}`], location: { lat: -1.25, lng: 36.9 }, bagPlaces: 5, sortPerDay: 100 }).expect(201)).body;
    expect((await http().get(`/v1/sbg/mdps/${small.mdpId}/attention`).set(operator).expect(200)).body).toEqual({ mdpId: small.mdpId, level: 'thin', on: false, count: 0, items: [] });
  });
});
