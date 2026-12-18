import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { CONTENTS_PNG } from './content-photo';
import { declared } from './declared';
import { staffOnboardsShop } from './staff-onboards-a-shop';
import { FleetService } from '../src/modules/pudo/fleet.service';
import { ParcelService } from '../src/modules/pudo/parcel.service';
import { RoutingService } from '../src/modules/pudo/routing.service';
import { ToteService } from '../src/modules/pudo/tote.service';
import { TrailService } from '../src/modules/pudo/trail.service';
import { VendorService } from '../src/modules/pudo/vendor.service';
import { MediaService } from '../src/modules/pudo/media.service';
import type { Tote } from '../src/modules/pudo/pudo.types';
import { ruleBookOf, useCountryRuleBook } from '../src/modules/pudo/country-checklist';
import { CountryChecklistService } from '../src/modules/pudo/country-checklist.service';
import { DriverService } from '../src/modules/pudo/driver.service';
import { LeftAboardService } from '../src/modules/pudo/left-aboard.service';

/**
 * 2026-12-17 — A SHIFT ENDED WITH BAGS STILL ABOARD, over the wire (E13, the owner's answer b: "allowed with a reason";
 * left-aboard.service.ts). A driver with a bag of parcels aboard is refused the end of their shift, in words, until they say why
 * in one tap; "another reason" takes a few words. With a reason the shift ends, each parcel's step says why (the few words never),
 * the bag's next hub is told once on its bell, opening its start screen, and its Coming in says so. Staff standing in end it with no
 * reason asked, recorded as ended by staff. The practice of carriers' exception codes at day's end (a load kept on the vehicle
 * overnight is scanned with its reason, and the consignee is told).
 */
describe('a shift ended with bags still aboard (E13)', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let operator: { authorization: string };
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const tag = digits();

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
    jest.restoreAllMocks();
    await app?.close();
  });

  const eventually = async (check: () => Promise<boolean> | boolean, ms = 2000): Promise<boolean> => {
    for (let t = 0; t < ms; t += 50) {
      if (await check()) return true;
      await new Promise((r) => setTimeout(r, 50));
    }
    return check();
  };

  async function aShop(shopName: string, zone: string, location: { lat: number; lng: number }) {
    const u = digits();
    const hours = { open: '00:00', close: '23:59' };
    const reg = await staffOnboardsShop(() => http(), operator, {
      shopName, zone, country: 'KE', location, landmark: 'by the market', shelf: { rows: 3, cols: 3 },
      openingHours: { mon: hours, tue: hours, wed: hours, thu: hours, fri: hours, sat: hours, sun: hours },
      fullName: `${shopName} owner`, nationalId: `ID-LAB-${u}`, mobile: `+2547${u}6`, deviceImei: `IMEI-LAB-${u}`,
      requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true },
    });
    const did = reg.body.did as string;
    const token = bearer((await http().post('/v1/auth/token').send({ role: 'agent', did }).expect(201)).body.access_token);
    const photograph = async (kind: string) => (await http().post('/v1/sbg/media').set(token).send({ kind, dataUrl: CONTENTS_PNG }).expect(201)).body.mediaId as string;
    await http().post(`/v1/sbg/agents/${did}/submit-kyc`).set(token).send({ idCopyRef: await photograph('kyc_id'), tradingLicenceRef: await photograph('kyc_licence'), shopPhotoRefs: [await photograph('shop')] }).expect(201);
    await http().post(`/v1/sbg/agents/${did}/kyc-decision`).set(operator).send({ approve: true, licenceExpiresAt: '2099-12-31' }).expect(201);
    return { did, token };
  }

  /** A parcel sold from one shop to the other, on its way aboard a vehicle. */
  function aParcelOnTheBus(originDid: string, destDid: string): string {
    const parcels = app.get(ParcelService);
    const vendors = app.get(VendorService);
    const store = vendors.register({ name: `LAB Store ${digits()}`, country: 'KE', ownerPhone: `+2547${digits()}`.slice(0, 13) } as never);
    vendors.topUp(store.vendorId, 500);
    const photo = app.get(MediaService).upload({ ownerDid: vendors.get(store.vendorId).did, kind: 'content', dataUrl: CONTENTS_PNG }).mediaId;
    const { parcel } = parcels.createInbound({
      vendorId: store.vendorId, originAgentDid: originDid, destAgentDid: destDid, buyerMobile: `+2547${digits()}`.slice(0, 13),
      contentPhotoRef: photo, size: 'M', dimensionsCm: { l: 30, w: 20, h: 10 }, weightKg: 2, declaredValue: 500, routeMode: 'locked',
      shippingPolicy: store.shippingPolicy, quote: app.get(RoutingService).quoteShipment(originDid, destDid, 'M'),
    } as never);
    parcels.get(parcel.parcelId).status = 'On_Bus';
    return parcel.parcelId;
  }

  async function aDriverOnShift(name: string) {
    const d = (await http().post('/v1/sbg/drivers/onboard').set(operator).send({ displayName: `${name} ${tag}`, fullName: `${name} Rider`, nationalId: `DRV-LAB-${digits()}`, mobile: `+2547${digits().slice(-6)}9`, licenceClasses: ['bike'] }).expect(201)).body;
    declared(app, 'driver', d.did);
    const moto = (await http().post('/v1/sbg/vehicles').set(operator).send({ plate: `LAB-${digits()}`, vehicleClass: 'bike', energy: 'pedal', ownerName: name }).expect(201)).body;
    await http().post(`/v1/sbg/fleet/drivers/${d.did}/start-session`).set(operator).send({ vehicleId: moto.vehicleId }).expect(201);
    const token = bearer((await http().post('/v1/auth/token').send({ role: 'driver', did: d.did, type: 'client_credentials' }).expect(201)).body.access_token);
    return { did: d.did as string, token };
  }

  it('refused without a reason, in words, nothing ended; ended with one: the steps, the hub’s bell and its Coming in say why', async () => {
    const parcels = app.get(ParcelService);
    const fleet = app.get(FleetService);
    const origin = await aShop(`Nairobi LAB ${tag}`, `LabNairobi${tag}`, { lat: -1.286, lng: 36.817 });
    const shop = await aShop(`Kisumu LAB ${tag}`, `LabKisumu${tag}`, { lat: -0.0917, lng: 34.768 });
    await http().post('/v1/sbg/corridors').set(operator).send({ name: `LabNairobi → LabKisumu ${tag}`, originZone: `LabNairobi${tag}`, destZone: `LabKisumu${tag}` }).expect(201);
    const hub = (await http().post('/v1/sbg/mdps').set(operator).send({ name: `LAB Sort ${tag}`, zones: [`LabKisumu${tag}`], location: { lat: -0.09, lng: 34.76 } }).expect(201)).body;
    const hubToken = bearer((await http().post('/v1/auth/token').send({ role: 'mdp', did: hub.did }).expect(201)).body.access_token);
    const id = aParcelOnTheBus(origin.did, shop.did);

    // A driver of ours on shift with a bag of that parcel aboard, for the hub.
    const d = await aDriverOnShift('Wekesa');
    const bag = { toteId: `tote_lab_${tag}`, code: `BAG-LAB-${tag}`, status: 'in_transit', claimedBy: d.did, carriedBy: d.did, destinationNodeId: hub.mdpId, toHubId: hub.mdpId, locationId: origin.did, parcels: [id] } as unknown as Tote;
    jest.spyOn(app.get(ToteService), 'heldBy').mockImplementation((did: string) => (did === d.did ? [bag] : []));
    const scans = parcels.get(id).scans.length;

    // No reason: refused in words, the shift still on, nothing written.
    const bare = await http().post(`/v1/sbg/fleet/drivers/${d.did}/end-session`).set(d.token).send({});
    expect(bare.status).toBe(400);
    expect(JSON.stringify(bare.body)).toContain(`BAG-LAB-${tag}`);
    expect(JSON.stringify(bare.body)).toMatch(/Say why/);
    // 2026-12-17 (round 5) — with the count the server found, for an app that listed none to ask why in the same sheet.
    expect(bare.body.params).toMatchObject({ field: 'leftAboard', count: 1, bags: [`BAG-LAB-${tag}`] });
    // "Another reason" without its few words: refused the same way.
    const wordless = await http().post(`/v1/sbg/fleet/drivers/${d.did}/end-session`).set(d.token).send({ leftAboard: 'other', leftAboardNote: ' ' });
    expect(wordless.status).toBe(400);
    // A reason that is not one of the four: refused by the door.
    expect((await http().post(`/v1/sbg/fleet/drivers/${d.did}/end-session`).set(d.token).send({ leftAboard: 'tired' })).status).toBe(400);
    expect(fleet.activeForDriver(d.did)).toBeDefined();
    expect(parcels.get(id).scans).toHaveLength(scans);

    // A breakdown: the shift ends, the bag named as kept aboard.
    const ended = (await http().post(`/v1/sbg/fleet/drivers/${d.did}/end-session`).set(d.token).send({ leftAboard: 'breakdown' }).expect(201)).body;
    expect(ended.leftAboard).toEqual([`BAG-LAB-${tag}`]);
    expect(fleet.activeForDriver(d.did)).toBeUndefined();

    // Its parcel's step says why, by the driver; on its trail too.
    const step = parcels.get(id).scans.at(-1)!;
    expect(step).toMatchObject({ status: 'On_Bus', leftAboard: 'breakdown' });
    expect(step.note).toContain('kept aboard its vehicle when the shift ended: a breakdown');
    expect(app.get(TrailService).of(id).steps.filter((s) => s.kind === 'scan').at(-1)).toMatchObject({ leftAboard: 'breakdown' });

    // 2026-12-17 (round 5) — the public tracking page says it too: the reason, since when.
    const tracked = (await http().get(`/v1/sbg/track/${parcels.get(id).trackingKey}`).expect(200)).body;
    expect(tracked.leftAboard).toEqual({ why: 'breakdown', at: step.at });

    // 2026-12-17 (round 5) — the driver's last 30 days, by reason, beside them in the drivers' list: one shift, a breakdown.
    const listed = (await http().get('/v1/sbg/fleet/drivers').set(operator).expect(200)).body as Array<{ did: string; leftAboard?: unknown }>;
    expect(listed.find((x) => x.did === d.did)?.leftAboard).toEqual({ days: 30, shifts: 1, reasons: { breakdown: 1 } });
    // 2026-12-17 (round 6) — the driver reads the same count on their own record; another driver reads none of it.
    expect((await http().get(`/v1/sbg/fleet/drivers/${d.did}`).set(d.token).expect(200)).body.leftAboard).toEqual({ days: 30, shifts: 1, reasons: { breakdown: 1 } });
    const other = await aDriverOnShift('Otieno');
    await http().get(`/v1/sbg/fleet/drivers/${d.did}`).set(other.token).expect(403);
    expect((await http().get(`/v1/sbg/fleet/drivers/${other.did}`).set(other.token).expect(200)).body.leftAboard).toBeUndefined();

    // The hub is told once on its bell, opening its start screen; its Coming in reads the bag as kept aboard.
    const hubInbox = async () => JSON.stringify((await http().get('/v1/sbg/notifications/inbox').set(hubToken).expect(200)).body);
    expect(await eventually(async () => (await hubInbox()).includes('bag_left_aboard'))).toBe(true);
    expect(await hubInbox()).toContain('/?go=home');
    expect((await hubInbox()).split('bag_left_aboard').length - 1).toBe(1);
    // Its Coming in reads the bag as kept aboard, with why and since when.
    const totes = app.get(ToteService);
    const byId = totes.byIdMaybe.bind(totes);
    jest.spyOn(totes, 'boundTo').mockImplementation(((mdpId: string) => (mdpId === hub.mdpId ? [bag] : [])) as never);
    jest.spyOn(totes, 'byIdMaybe').mockImplementation(((toteId: string) => (toteId === bag.toteId ? bag : byId(toteId))) as never);
    const coming = (await http().get(`/v1/sbg/mdps/${hub.mdpId}/coming`).set(hubToken).expect(200)).body.items as Array<{ code: string; leftAboard?: { why: string; at: string } }>;
    expect(coming.find((b) => b.code === `BAG-LAB-${tag}`)?.leftAboard).toMatchObject({ why: 'breakdown', at: expect.any(String) });
  });

  it('“another reason” keeps the driver’s few words off the parcel’s steps', async () => {
    const parcels = app.get(ParcelService);
    const origin = await aShop(`Eldoret LAB ${tag}`, `LabEldoret${tag}`, { lat: 0.514, lng: 35.27 });
    const shop = await aShop(`Kakamega LAB ${tag}`, `LabKakamega${tag}`, { lat: 0.282, lng: 34.75 });
    await http().post('/v1/sbg/corridors').set(operator).send({ name: `LabEldoret → LabKakamega ${tag}`, originZone: `LabEldoret${tag}`, destZone: `LabKakamega${tag}` }).expect(201);
    const id = aParcelOnTheBus(origin.did, shop.did);
    const d = await aDriverOnShift('Chebet');
    const bag = { toteId: `tote_lab2_${tag}`, code: `BAG-LAB2-${tag}`, status: 'in_transit', claimedBy: d.did, carriedBy: d.did, destinationNodeId: shop.did, locationId: origin.did, parcels: [id] } as unknown as Tote;
    jest.spyOn(app.get(ToteService), 'heldBy').mockImplementation((did: string) => (did === d.did ? [bag] : []));
    await http().post(`/v1/sbg/fleet/drivers/${d.did}/end-session`).set(d.token).send({ leftAboard: 'other', leftAboardNote: 'The ferry did not sail' }).expect(201);
    const step = parcels.get(id).scans.at(-1)!;
    expect(step).toMatchObject({ leftAboard: 'other' });
    expect(JSON.stringify(parcels.get(id).scans)).not.toContain('ferry');
    // 2026-12-17 (round 5) — the public tracking page reads "another reason", never the driver's words.
    const tracked = (await http().get(`/v1/sbg/track/${parcels.get(id).trackingKey}`).expect(200)).body;
    expect(tracked.leftAboard).toMatchObject({ why: 'other' });
    expect(JSON.stringify(tracked)).not.toContain('ferry');
    // The next shop is told on its bell, opening "Receive a bag".
    const shopInbox = async () => JSON.stringify((await http().get('/v1/sbg/notifications/inbox').set(shop.token).expect(200)).body);
    expect(await eventually(async () => (await shopInbox()).includes('bag_left_aboard'))).toBe(true);
    expect(await shopInbox()).toContain('/?go=receivebag');
  });

  /*
   * 2026-12-17 (round 6) — A SHIFT ENDED WITH NO SIGNAL, refused when it is sent later: the Driver app's outbox keeps the step, the
   * driver taps why, and the same step goes again with the reason under its first name (Idempotency-Key) and the moment it was made.
   * A refused attempt does not spend its name, so the amended one is done, and the shift ends when the driver ended it.
   */
  it('a queued end refused for bags aboard goes again under the same name with the reason, ended when the driver ended it', async () => {
    const parcels = app.get(ParcelService);
    const fleet = app.get(FleetService);
    const origin = await aShop(`Machakos LAB ${tag}`, `LabMachakos${tag}`, { lat: -1.517, lng: 37.263 });
    const shop = await aShop(`Kitui LAB ${tag}`, `LabKitui${tag}`, { lat: -1.367, lng: 38.01 });
    await http().post('/v1/sbg/corridors').set(operator).send({ name: `LabMachakos → LabKitui ${tag}`, originZone: `LabMachakos${tag}`, destZone: `LabKitui${tag}` }).expect(201);
    const id = aParcelOnTheBus(origin.did, shop.did);
    const d = await aDriverOnShift('Mwende');
    const bag = { toteId: `tote_lab4_${tag}`, code: `BAG-LAB4-${tag}`, status: 'in_transit', claimedBy: d.did, carriedBy: d.did, destinationNodeId: shop.did, locationId: origin.did, parcels: [id] } as unknown as Tote;
    jest.spyOn(app.get(ToteService), 'heldBy').mockImplementation((did: string) => (did === d.did ? [bag] : []));
    const key = `ob-lab-${tag}`;
    // When the driver ended it on the phone: after the shift began, before either send.
    const parked = new Date().toISOString();
    await new Promise((r) => setTimeout(r, 30));
    const queued = { 'idempotency-key': key, 'sbg-queued-at': parked };
    const first = await http().post(`/v1/sbg/fleet/drivers/${d.did}/end-session`).set(d.token).set(queued).send({ odometerKm: 1200, observedAt: parked });
    expect(first.status).toBe(400);
    expect(first.body.params).toMatchObject({ field: 'leftAboard', count: 1 });
    expect(fleet.activeForDriver(d.did)).toBeDefined();
    const again = (await http().post(`/v1/sbg/fleet/drivers/${d.did}/end-session`).set(d.token).set(queued).send({ odometerKm: 1200, observedAt: parked, leftAboard: 'closed' }).expect(201)).body;
    expect(again.leftAboard).toEqual([`BAG-LAB4-${tag}`]);
    expect(again.endedAt).toBe(parked);
    expect(fleet.activeForDriver(d.did)).toBeUndefined();
    expect(parcels.get(id).scans.at(-1)).toMatchObject({ leftAboard: 'closed' });
  });

  /*
   * 2026-12-17 (round 6) — …BUT NOT OVER WORK DONE SINCE: the shift went on at the server, the driver took a bag after the moment the
   * phone dated the end, and then sent the end again with its reason. Refused in words before anything ends (the practice: a deferred
   * write is not applied over later contrary facts); ended now, it ends.
   */
  it('a kept end dated before work the driver did since is refused, nothing ended; ended now, it ends', async () => {
    const parcels = app.get(ParcelService);
    const fleet = app.get(FleetService);
    const origin = await aShop(`Embu LAB ${tag}`, `LabEmbu${tag}`, { lat: -0.531, lng: 37.45 });
    const shop = await aShop(`Meru LAB ${tag}`, `LabMeru${tag}`, { lat: 0.047, lng: 37.649 });
    await http().post('/v1/sbg/corridors').set(operator).send({ name: `LabEmbu → LabMeru ${tag}`, originZone: `LabEmbu${tag}`, destZone: `LabMeru${tag}` }).expect(201);
    const id = aParcelOnTheBus(origin.did, shop.did);
    const d = await aDriverOnShift('Kariuki');
    const HOUR = 3_600_000;
    // On shift since three hours ago; the phone ended it two hours ago; a bag claimed half an hour ago, and a parcel scanned onto them now.
    const shift = fleet.activeForDriver(d.did)!;
    shift.startedAt = new Date(Date.now() - 3 * HOUR).toISOString();
    const parked = new Date(Date.now() - 2 * HOUR).toISOString();
    const claimedAt = new Date(Date.now() - HOUR / 2).toISOString();
    const bag = { toteId: `tote_lab5_${tag}`, code: `BAG-LAB5-${tag}`, status: 'in_transit', claimedBy: d.did, carriedBy: d.did, claimedAt, destinationNodeId: shop.did, locationId: origin.did, parcels: [id] } as unknown as Tote;
    jest.spyOn(app.get(ToteService), 'heldBy').mockImplementation((did: string) => (did === d.did ? [bag] : []));
    // The parcel path alone first: the bag's claim not yet known.
    const claimed = bag.claimedAt;
    delete (bag as { claimedAt?: string }).claimedAt;
    parcels.setTransit(id, 'On_Bus', d.did, 'loaded', bag.toteId);
    const scannedAt = parcels.get(id).scans.at(-1)!.at;
    const byParcel = await http().post(`/v1/sbg/fleet/drivers/${d.did}/end-session`).set(d.token).send({ observedAt: parked, leftAboard: 'closed' });
    expect(byParcel.status).toBe(400);
    expect(byParcel.body.params).toMatchObject({ field: 'observedAt', workedAt: scannedAt });
    (bag as { claimedAt?: string }).claimedAt = claimed;
    const scans = parcels.get(id).scans.length;
    const late = await http().post(`/v1/sbg/fleet/drivers/${d.did}/end-session`).set(d.token).set({ 'sbg-queued-at': parked }).send({ observedAt: parked, leftAboard: 'closed' });
    expect(late.status).toBe(400);
    expect(late.body.params).toMatchObject({ field: 'observedAt', workedAt: claimedAt });
    expect(JSON.stringify(late.body)).toContain('Your shift went on after you ended it');
    expect(fleet.activeForDriver(d.did)).toBeDefined();
    expect(parcels.get(id).scans).toHaveLength(scans);
    // Ended now (the phone's moment is now): it ends, with the reason.
    const now = (await http().post(`/v1/sbg/fleet/drivers/${d.did}/end-session`).set(d.token).send({ observedAt: new Date().toISOString(), leftAboard: 'closed' }).expect(201)).body;
    expect(now.leftAboard).toEqual([`BAG-LAB5-${tag}`]);
    expect(fleet.activeForDriver(d.did)).toBeUndefined();
  });

  it('staff standing in end it with no reason asked, recorded as ended by staff', async () => {
    const parcels = app.get(ParcelService);
    const origin = await aShop(`Nakuru LAB ${tag}`, `LabNakuru${tag}`, { lat: -0.303, lng: 36.08 });
    const shop = await aShop(`Naivasha LAB ${tag}`, `LabNaivasha${tag}`, { lat: -0.717, lng: 36.43 });
    await http().post('/v1/sbg/corridors').set(operator).send({ name: `LabNakuru → LabNaivasha ${tag}`, originZone: `LabNakuru${tag}`, destZone: `LabNaivasha${tag}` }).expect(201);
    const id = aParcelOnTheBus(origin.did, shop.did);
    const d = await aDriverOnShift('Mutua');
    const bag = { toteId: `tote_lab3_${tag}`, code: `BAG-LAB3-${tag}`, status: 'in_transit', claimedBy: d.did, carriedBy: d.did, destinationNodeId: shop.did, locationId: origin.did, parcels: [id] } as unknown as Tote;
    jest.spyOn(app.get(ToteService), 'heldBy').mockImplementation((did: string) => (did === d.did ? [bag] : []));
    const ended = (await http().post(`/v1/sbg/fleet/drivers/${d.did}/end-session`).set(operator).send({}).expect(201)).body;
    expect(ended.leftAboard).toEqual([`BAG-LAB3-${tag}`]);
    expect(parcels.get(id).scans.at(-1)).toMatchObject({ leftAboard: 'staff', by: 'SeeBuyGet staff' });
  });

  /*
   * 2026-12-18 (L97; the owner: "let the rules be turned on or off by country staff") — where the driver's country allows no bags aboard
   * overnight, the end is refused with what to do, a queued end too, and the session says so before anything is sent; where it asks
   * where they are kept, the end is refused without it, and the place is read by staff — never on the parcel's tracking.
   */
  it('2026-12-18 (L97) — not allowed: refused, the session saying so; asked where: refused without it, kept off the tracking', async () => {
    const parcels = app.get(ParcelService);
    const fleet = app.get(FleetService);
    const drivers = app.get(DriverService);
    const origin = await aShop(`Thika LAB ${tag}`, `LabThika${tag}`, { lat: -1.033, lng: 37.069 });
    const shop = await aShop(`Nyeri LAB ${tag}`, `LabNyeri${tag}`, { lat: -0.42, lng: 36.947 });
    await http().post('/v1/sbg/corridors').set(operator).send({ name: `LabThika → LabNyeri ${tag}`, originZone: `LabThika${tag}`, destZone: `LabNyeri${tag}` }).expect(201);
    const id = aParcelOnTheBus(origin.did, shop.did);
    const d = await aDriverOnShift('Wanjiru');
    const country = drivers.countryOfWork(d.did);
    const bag = { toteId: `tote_lab6_${tag}`, code: `BAG-LAB6-${tag}`, status: 'in_transit', claimedBy: d.did, carriedBy: d.did, destinationNodeId: shop.did, locationId: origin.did, parcels: [id] } as unknown as Tote;
    jest.spyOn(app.get(ToteService), 'heldBy').mockImplementation((did: string) => (did === d.did ? [bag] : []));
    try {
      useCountryRuleBook(ruleBookOf({ [country]: { bags_overnight: { allowed: false, askWhereKept: false } } }));
      expect((await http().get(`/v1/sbg/fleet/drivers/${d.did}/session`).set(d.token).expect(200)).body.bagsOvernight).toEqual({ allowed: false, askWhereKept: false });
      const no = await http().post(`/v1/sbg/fleet/drivers/${d.did}/end-session`).set(d.token).set({ 'sbg-queued-at': new Date().toISOString() }).send({ leftAboard: 'closed' });
      expect(no.status).toBe(400);
      expect(no.body.params).toMatchObject({ field: 'bagsOvernight', count: 1 });
      expect(no.body.detail).toMatch(/hand them in at a hub or a shop/);
      expect(fleet.activeForDriver(d.did)).toBeDefined();

      useCountryRuleBook(ruleBookOf({ [country]: { bags_overnight: { allowed: true, askWhereKept: true } } }));
      const where = await http().post(`/v1/sbg/fleet/drivers/${d.did}/end-session`).set(d.token).send({ leftAboard: 'closed' });
      expect(where.status).toBe(400);
      expect(where.body.params).toMatchObject({ field: 'keptWhere' });
      await http().post(`/v1/sbg/fleet/drivers/${d.did}/end-session`).set(d.token).send({ leftAboard: 'closed', keptWhere: 'garage' }).expect(400);
      const ended = (await http().post(`/v1/sbg/fleet/drivers/${d.did}/end-session`).set(d.token).send({ leftAboard: 'closed', keptWhere: 'vehicle_guarded' }).expect(201)).body;
      expect(ended.leftAboard).toEqual([`BAG-LAB6-${tag}`]);
      expect(app.get(LeftAboardService).patternOf(d.did).kept).toEqual({ vehicle_guarded: 1 });
      const tracked = (await http().get(`/v1/sbg/track/${parcels.get(id).trackingKey}`).expect(200)).body;
      expect(JSON.stringify(tracked)).not.toContain('vehicle_guarded');
    } finally {
      useCountryRuleBook(app.get(CountryChecklistService));
    }
  });
});
