import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { CONTENTS_PNG } from './content-photo';
import { declared } from './declared';
import { staffOnboardsShop } from './staff-onboards-a-shop';
import { FleetService } from '../src/modules/pudo/fleet.service';
import { ParcelService, custodianOf } from '../src/modules/pudo/parcel.service';
import { RoutingService } from '../src/modules/pudo/routing.service';
import { ToteService } from '../src/modules/pudo/tote.service';
import { TrailService } from '../src/modules/pudo/trail.service';
import { UnclaimedService } from '../src/modules/pudo/unclaimed.service';
import { VendorService } from '../src/modules/pudo/vendor.service';
import { MediaService } from '../src/modules/pudo/media.service';
import { UNCOLLECTED_H } from '../src/modules/pudo/pudo.config';
import { ruleBookOf, useCountryRuleBook } from '../src/modules/pudo/country-checklist';
import type { Tote } from '../src/modules/pudo/pudo.types';

/**
 * 2026-12-16 — A BOX STAFF CLOSED GOES TO THE HUB, over the wire (E8, `shopDoes: 'to_hub'`; closed-box.service.ts). Kenya's rule
 * says the shop hands a closed box to the next driver for the hub. Staff close a parcel its receiver gave up; the shop's notice
 * opens its hand-over; the shop scans the box out to the driver taking a bag to that hub, by the pass on their phone; the hub
 * scans it in and keeps it; staff record what was done with it under the rule. Every step a hand-over in its custody chain and a
 * step on its trail — the practice of parcel-shop networks, whose returns ride the courier's depot pickup under a hand-over scan.
 */
describe('a closed box handed to the next driver for the hub (E8)', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let operator: { authorization: string };
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const tag = digits();
  const RULE = { keptDays: 1, notice: 'app', after: 'charity', shopDoes: 'to_hub' } as const;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    operator = bearer((await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token);
    useCountryRuleBook(ruleBookOf({ KE: { unclaimed_goods: RULE } }));
  });

  afterAll(async () => {
    useCountryRuleBook(undefined);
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
      fullName: `${shopName} owner`, nationalId: `ID-CBX-${u}`, mobile: `+2547${u}6`, deviceImei: `IMEI-CBX-${u}`,
      requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true },
    });
    const did = reg.body.did as string;
    const token = bearer((await http().post('/v1/auth/token').send({ role: 'agent', did }).expect(201)).body.access_token);
    const photograph = async (kind: string) => (await http().post('/v1/sbg/media').set(token).send({ kind, dataUrl: CONTENTS_PNG }).expect(201)).body.mediaId as string;
    await http().post(`/v1/sbg/agents/${did}/submit-kyc`).set(token).send({ idCopyRef: await photograph('kyc_id'), tradingLicenceRef: await photograph('kyc_licence'), shopPhotoRefs: [await photograph('shop')] }).expect(201);
    await http().post(`/v1/sbg/agents/${did}/kyc-decision`).set(operator).send({ approve: true, licenceExpiresAt: '2099-12-31' }).expect(201);
    return { did, token };
  }

  it('closed under Kenya’s rule: shop → the driver taking a bag to the hub → the hub keeps it → staff record the end', async () => {
    const parcels = app.get(ParcelService);
    const unclaimed = app.get(UnclaimedService);
    const origin = await aShop(`Nairobi CBX ${tag}`, `CbxNairobi${tag}`, { lat: -1.286, lng: 36.817 });
    const shop = await aShop(`Kisumu CBX ${tag}`, `CbxKisumu${tag}`, { lat: -0.0917, lng: 34.768 });
    await http().post('/v1/sbg/corridors').set(operator).send({ name: `CbxNairobi → CbxKisumu ${tag}`, originZone: `CbxNairobi${tag}`, destZone: `CbxKisumu${tag}` }).expect(201);

    // A parcel at the Kisumu shop, given up by its receiver, its day after notice over.
    const vendors = app.get(VendorService);
    const store = vendors.register({ name: `CBX Store ${tag}`, country: 'KE', ownerPhone: `+2547${digits()}`.slice(0, 13) } as never);
    vendors.topUp(store.vendorId, 500);
    const photo = app.get(MediaService).upload({ ownerDid: vendors.get(store.vendorId).did, kind: 'content', dataUrl: CONTENTS_PNG }).mediaId;
    const { parcel } = parcels.createInbound({
      vendorId: store.vendorId, originAgentDid: origin.did, destAgentDid: shop.did, buyerMobile: `+2547${digits()}`.slice(0, 13),
      contentPhotoRef: photo, size: 'M', dimensionsCm: { l: 30, w: 20, h: 10 }, weightKg: 2, declaredValue: 500, routeMode: 'locked',
      shippingPolicy: store.shippingPolicy, quote: app.get(RoutingService).quoteShipment(origin.did, shop.did, 'M'),
    } as never);
    const id = parcel.parcelId;
    parcels.get(id).status = 'On_Bus';
    parcels.arrive(id, shop.did);
    parcels.get(id).readyAt = new Date(Date.now() - (UNCOLLECTED_H + 2) * 3_600_000).toISOString();
    unclaimed.sweep();
    parcels.get(id).unclaimedAt = new Date(Date.now() - 4 * 86_400_000).toISOString();
    unclaimed.respond(id, 'relinquish');

    // The hub serving the shop's area (opened after the parcel was sold, so its journey is the one it was sold on).
    const hub = (await http().post('/v1/sbg/mdps').set(operator).send({ name: `CBX Sort ${tag}`, zones: [`CbxKisumu${tag}`], location: { lat: -0.09, lng: 34.76 } }).expect(201)).body;
    const hubToken = bearer((await http().post('/v1/auth/token').send({ role: 'mdp', did: hub.did }).expect(201)).body.access_token);

    // Staff close it: the hub is named, and the shop's notice opens its hand-over.
    const closed = (await http().post(`/v1/sbg/parcels/${id}/write-off`).set(operator).send({ reason: 'Under the rule of Kenya' }).expect(201)).body;
    expect(closed).toMatchObject({ toHub: `CBX Sort ${tag}` });
    const shopInbox = async () => JSON.stringify((await http().get('/v1/sbg/notifications/inbox').set(shop.token).expect(200)).body);
    expect(await eventually(async () => (await shopInbox()).includes(`to the next driver who takes a bag to CBX Sort ${tag}`))).toBe(true);
    expect(await shopInbox()).toContain('/?go=handover');
    expect((await http().get(`/v1/sbg/agents/${shop.did}/closed-boxes`).set(shop.token).expect(200)).body.items).toEqual([expect.objectContaining({ parcelId: id, hubName: `CBX Sort ${tag}` })]);
    let queue = (await http().get('/v1/sbg/ops/disposal-queue').set(operator).expect(200)).body.rows as Array<{ parcelId: string; box?: { where: string } }>;
    expect(queue.find((r) => r.parcelId === id)?.box?.where).toBe('shop');

    // A driver of ours on shift, signed in, who has claimed a bag at this shop for that hub.
    const d = (await http().post('/v1/sbg/drivers/onboard').set(operator).send({ displayName: `Okoth ${tag}`, fullName: 'Okoth Rider', nationalId: `DRV-CBX-${tag}`, mobile: `+2547${digits().slice(-6)}9`, licenceClasses: ['bike'] }).expect(201)).body;
    declared(app, 'driver', d.did);
    const moto = (await http().post('/v1/sbg/vehicles').set(operator).send({ plate: `CBX-${tag}`, vehicleClass: 'bike', energy: 'pedal', ownerName: 'Okoth' }).expect(201)).body;
    await http().post(`/v1/sbg/fleet/drivers/${d.did}/start-session`).set(operator).send({ vehicleId: moto.vehicleId }).expect(201);
    const driverToken = bearer((await http().post('/v1/auth/token').send({ role: 'driver', did: d.did, type: 'client_credentials' }).expect(201)).body.access_token);
    const bag = { code: `BAG-CBX-${tag}`, status: 'claimed', claimedBy: d.did, destinationNodeId: hub.mdpId, toHubId: hub.mdpId, locationId: shop.did, parcels: [] } as unknown as Tote;
    jest.spyOn(app.get(ToteService), 'heldBy').mockImplementation((did: string) => (did === d.did ? [bag] : []));
    expect((await http().get('/v1/sbg/closed-boxes/mine').set(driverToken).expect(200)).body.toCollect).toEqual([expect.objectContaining({ parcelId: id, hubName: `CBX Sort ${tag}` })]);

    // Handed only by the shop, and only to a driver of ours by their pass; nothing written on a refusal.
    const pass = app.get(FleetService).handoverQrFor(d.did)!;
    const scans = parcels.get(id).scans.length;
    await http().post(`/v1/sbg/agents/${shop.did}/closed-boxes/hand`).set(operator).send({ driverBadgeId: pass, parcelIds: [id] }).expect(403);
    expect((await http().post(`/v1/sbg/agents/${shop.did}/closed-boxes/hand`).set(shop.token).send({ driverBadgeId: 'NOBODY', parcelIds: [id] })).status).toBeGreaterThanOrEqual(400);
    expect(parcels.get(id).scans).toHaveLength(scans);
    // The hub cannot take in a box no driver has.
    expect((await http().post(`/v1/sbg/mdps/${hub.mdpId}/closed-boxes/take-in`).set(hubToken).send({ code: id })).status).toBeGreaterThanOrEqual(400);

    const handed = (await http().post(`/v1/sbg/agents/${shop.did}/closed-boxes/hand`).set(shop.token).send({ driverBadgeId: pass, parcelIds: [id] }).expect(201)).body;
    expect(handed).toMatchObject({ handed: [id], hubName: `CBX Sort ${tag}` });
    expect(custodianOf(parcels.get(id))).toMatchObject({ holderKind: 'driver', holderId: d.did });
    expect((await http().get('/v1/sbg/closed-boxes/mine').set(driverToken).expect(200)).body.withMe.map((b: { parcelId: string }) => b.parcelId)).toEqual([id]);
    expect((await http().get(`/v1/sbg/mdps/${hub.mdpId}/closed-boxes`).set(hubToken).expect(200)).body.coming.map((b: { parcelId: string }) => b.parcelId)).toEqual([id]);

    // Staff cannot record an end before the hub has it.
    expect((await http().post(`/v1/sbg/parcels/${id}/disposed`).set(operator).send({})).status).toBeGreaterThanOrEqual(400);

    // 2026-12-16 — the driver cannot end their shift with the box aboard: refused in words, the shift still on.
    const stillAboard = await http().post(`/v1/sbg/fleet/drivers/${d.did}/end-session`).set(driverToken).send({});
    expect(stillAboard.status).toBe(400);
    expect(JSON.stringify(stillAboard.body)).toContain(`You still carry closed box ${id} for CBX Sort ${tag}`);

    // The hub scans it in and keeps it, apart from the sort.
    const atHub = (await http().post(`/v1/sbg/mdps/${hub.mdpId}/closed-boxes/take-in`).set(hubToken).send({ code: id }).expect(201)).body;
    expect(atHub.kept.map((b: { parcelId: string }) => b.parcelId)).toEqual([id]);
    expect(custodianOf(parcels.get(id))).toMatchObject({ holderKind: 'hub' });
    queue = (await http().get('/v1/sbg/ops/disposal-queue').set(operator).expect(200)).body.rows;
    expect(queue.find((r) => r.parcelId === id)?.box?.where).toBe('hub');

    // Staff record what was done under the rule: who and when; once.
    const done = (await http().post(`/v1/sbg/parcels/${id}/disposed`).set(operator).send({ note: 'Receipt 7' }).expect(201)).body;
    expect(done).toMatchObject({ parcelId: id, after: 'charity' });
    expect((await http().post(`/v1/sbg/parcels/${id}/disposed`).set(operator).send({})).status).toBeGreaterThanOrEqual(400);
    expect(custodianOf(parcels.get(id))).toBeUndefined();
    expect(parcels.get(id).status).toBe('Voided');
    queue = (await http().get('/v1/sbg/ops/disposal-queue').set(operator).expect(200)).body.rows;
    expect(queue.map((r) => r.parcelId)).not.toContain(id);
    expect((await http().get(`/v1/sbg/mdps/${hub.mdpId}/closed-boxes`).set(hubToken).expect(200)).body.kept).toEqual([]);

    // Every step a scan in its record, in words, and on its trail anchored as it was made, untouched since.
    const notes = parcels.get(id).scans.map((s) => s.note ?? '').join(' | ');
    for (const step of [`the box goes to CBX Sort ${tag}`, `closed box handed by Kisumu CBX ${tag}`, `closed box taken in at CBX Sort ${tag}`, 'given to charity']) expect(notes).toContain(step);
    const trail = app.get(TrailService).of(id).steps.filter((s) => s.kind === 'scan');
    expect(trail).toHaveLength(parcels.get(id).scans.filter((s) => s.status !== 'CREATED').length);
    expect(trail.slice(-4).every((s) => s.state === 'intact')).toBe(true);
    // 2026-12-16 — its last step says what was done, so no screen reads the end as "Voided".
    expect(trail[trail.length - 1]).toMatchObject({ dealtWith: 'charity' });
    // The hub has it: the driver ends their shift.
    await http().post(`/v1/sbg/fleet/drivers/${d.did}/end-session`).set(driverToken).send({}).expect(201);
    // The chain: the shop, the driver, the hub.
    expect((parcels.get(id).custody ?? []).slice(-3).map((l) => l.holderKind)).toEqual(['shop', 'driver', 'hub']);
  });
});
