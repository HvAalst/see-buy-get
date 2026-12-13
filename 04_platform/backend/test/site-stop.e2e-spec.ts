import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { contentPhotoOver, CONTENTS_PNG, shopPhotoOver } from './content-photo';
import { declared } from './declared';
import { AGREED } from './agreed';
import { ToteService } from '../src/modules/pudo/tote.service';
import { AgentService } from '../src/modules/pudo/agent.service';
import { MdpService } from '../src/modules/pudo/mdp.service';
import { StaffNoticeService } from '../src/modules/pudo/staff-notice.service';
import { aBus } from './a-bus';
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

/**
 * 2026-12-09 — A SHOP OR A HUB STOPPED BY SEEBUYGET STAFF, OVER THE WIRE (the owner's S3: "build as recommended" — the same stop
 * for shops and hubs as for a fleet: only new work refused, work already taken in goes on). Staff alone stop it, with why and
 * their own name; it stays as it was (a shop ACTIVE, a hub approved) and reads why — never who; drivers and the public read
 * nothing of why; who did it is kept where only staff read it; and the way back takes why as well.
 */
describe('a shop or a hub stopped by SeeBuyGet staff — over the wire', () => {
  let app: INestApplication;
  const qrOf = (code: string) => {
    const totes = app.get(ToteService);
    return totes.sticker(totes.requireByCode(code)).qr;
  };
  let http: () => ReturnType<typeof request>;
  let staff: Auth;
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
    staff = bearer((await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token);
    const made = (await http().post('/v1/sbg/vendors').set(staff).send({ ...AGREED, name: `Stop Store ${tag}`, callbackUrl: 'https://store.example/hook' }).expect(201)).body;
    const token = bearer((await http().post('/v1/sbg/vendors/login').send({ vendorId: made.vendorId, secret: made.secret }).expect(201)).body.token.access_token);
    const funded = await http().post(`/v1/sbg/vendors/${made.vendorId}/top-up`).set(token).send({ amount: 20000 }).expect(201);
    await http().post(`/v1/rails/funding/${funded.body.fundingId}/simulate`).set(staff).send({ providerRef: `MPX${digits()}`, amount: 20000 }).expect(201);
    store = { vendorId: made.vendorId, token };
    bus = await aBus(app, staff, 'Stop bus');
  });

  afterAll(async () => {
    await app?.close();
  });

  const photo = async (who: Auth, kind: string) => {
    seq += 1;
    const dataUrl = `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`${kind}:${tag}:${seq}`)]).toString('base64')}`;
    return (await http().post('/v1/sbg/media').set(who).send({ kind, dataUrl }).expect(201)).body.mediaId as string;
  };

  /** A shop, approved and funded unless said. */
  async function aShop(shopName: string, zone: string, approved = true): Promise<Shop> {
    const u = digits();
    const hours = { open: '00:00', close: '23:59' };
    const reg = await staffOnboardsShop(() => http(), staff, {
        shopName, zone, country: 'KE', location: { lat: -1.286, lng: 36.817 }, landmark: 'by the market', shelf: { rows: 3, cols: 3 },
        openingHours: { mon: hours, tue: hours, wed: hours, thu: hours, fri: hours, sat: hours, sun: hours },
        fullName: `${shopName} owner`, nationalId: `ID-STP-${u}`, mobile: `+2547${u}4`, deviceImei: `IMEI-STP-${u}`,
        requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true },
      });
    const did = reg.body.did as string;
    const token = bearer((await http().post('/v1/auth/token').send({ role: 'agent', did }).expect(201)).body.access_token);
    if (!approved) return { did, token };
    const shopPhoto = async (kind: string) => (await http().post('/v1/sbg/media').set(token).send({ kind, dataUrl: CONTENTS_PNG }).expect(201)).body.mediaId as string;
    await http().post(`/v1/sbg/agents/${did}/submit-kyc`).set(token).send({ idCopyRef: await shopPhoto('kyc_id'), tradingLicenceRef: await shopPhoto('kyc_licence'), shopPhotoRefs: [await shopPhoto('shop')] }).expect(201);
    await http().post(`/v1/sbg/agents/${did}/kyc-decision`).set(staff).send({ approve: true, licenceExpiresAt: '2099-12-31' }).expect(201);
    declared(app, 'shop', did);
    const asked = await http().post(`/v1/sbg/agents/${did}/top-up`).set(staff).send({ amount: 50 }).expect(201);
    await http().post(`/v1/rails/funding/${asked.body.fundingId}/simulate`).set(staff).send({ providerRef: `MPX${digits()}`, amount: 50 }).expect(201);
    await http().post(`/v1/sbg/agents/${did}/bag-bays`).set(token).send({ bays: 10 }).expect(201);
    return { did, token };
  }

  async function aHub(name: string, zones: string[]): Promise<Hub> {
    const hub = (await http().post('/v1/sbg/mdps').set(staff).send({ name, zones, location: { lat: -1.25, lng: 36.9 } }).expect(201)).body;
    declared(app, 'hub', hub.did);
    return { mdpId: hub.mdpId, did: hub.did, name: hub.name, token: bearer((await http().post('/v1/auth/token').send({ role: 'mdp', did: hub.did }).expect(201)).body.access_token) };
  }

  /** A store's order from `from` to `to`: the answer, whatever it is. */
  const anOrder = async (from: Shop, to: Shop) =>
    http().post('/v1/sbg/inbound/orders').set(store.token).send({ vendorId: store.vendorId, originPudoDid: from.did, destPudoDid: to.did, buyerMobile: `+2547${digits()}1`, size: 'M', weightKg: 2, contentPhotoRef: await contentPhotoOver(app.getHttpServer(), store.token) });

  /** A bag at `from` for `zone`, with one parcel for `to` in it, closed — and so offered. */
  async function aClosedBag(from: Shop, to: Shop, zone: string): Promise<string> {
    const asked = await anOrder(from, to);
    expect(asked.status).toBe(201);
    const order = asked.body;
    await http().post(`/v1/sbg/parcels/${order.parcel.parcelId}/intake`).set(from.token).send({ agentDid: from.did }).expect(201);
    const code = (await http().post(`/v1/sbg/agents/${from.did}/totes`).set(from.token).send({ destZone: zone }).expect(201)).body.code as string;
    await http().post(`/v1/sbg/agents/${from.did}/totes/${code}/fill`).set(from.token).send({ parcelId: order.parcel.parcelId }).expect(201);
    await http().post(`/v1/sbg/agents/${from.did}/totes/${code}/seal`).set(from.token).send({ acknowledgeShortShip: true, shortShipReason: 'in a bag of its own', closure: { photoRef: await photo(from.token, 'seal') } }).expect(201);
    return code;
  }

  /** 2026-12-09 — a bag at `from` for `zone` with one parcel for each of `to` (S11: a bag for several shops), closed — and so offered. */
  async function aClosedBagFor(from: Shop, to: Shop[], zone: string): Promise<string> {
    const ids: string[] = [];
    for (const shop of to) {
      const asked = await anOrder(from, shop);
      expect(asked.status).toBe(201);
      await http().post(`/v1/sbg/parcels/${asked.body.parcel.parcelId}/intake`).set(from.token).send({ agentDid: from.did }).expect(201);
      ids.push(asked.body.parcel.parcelId as string);
    }
    const code = (await http().post(`/v1/sbg/agents/${from.did}/totes`).set(from.token).send({ destZone: zone }).expect(201)).body.code as string;
    for (const parcelId of ids) await http().post(`/v1/sbg/agents/${from.did}/totes/${code}/fill`).set(from.token).send({ parcelId }).expect(201);
    await http().post(`/v1/sbg/agents/${from.did}/totes/${code}/seal`).set(from.token).send({ acknowledgeShortShip: true, shortShipReason: 'in a bag of its own', closure: { photoRef: await photo(from.token, 'seal') } }).expect(201);
    return code;
  }

  const bag = async (code: string) => (await http().get(`/v1/sbg/totes/${code}`).set(staff).expect(200)).body;
  // 2026-12-09 — put on the driver by the shop it stands at (S9: staff do not stand in at a counter).
  const load = (code: string, at: Shop) => http().post(`/v1/sbg/totes/${code}/load`).set(at.token).send({ driverBadgeId: bus });
  const drop = async (hub: Hub, code: string) => http().post(`/v1/sbg/mdps/${hub.mdpId}/drop-bag`).set(hub.token).send({ code, bagQr: qrOf(code), receipt: { photoRef: await photo(hub.token, 'seal'), asClosed: true } });
  const inbox = async (who: Auth) => JSON.stringify((await http().get('/v1/sbg/notifications/inbox').set(who).expect(200)).body);
  const walkUp = async (shop: Shop) =>
    http()
      .post('/v1/sbg/parcels/accept')
      .set(shop.token)
      .send({ agentDid: shop.did, parcelId: `STP-${digits()}`, size: 'S', destZone: 'Elsewhere', nothingForbidden: true, senderMobile: '+254700000601', receiverMobile: '+254700000602', dropoffPhotoRef: await shopPhotoOver(app.getHttpServer(), shop.did) });

  it('staff alone stop a shop, with why and their name: still ACTIVE, it reads why — never who; no walk-up and no new booking names it; the way back the same', async () => {
    const shop = await aShop(`Stop Duka ${tag}`, `StopShopZ${tag}`);
    const other = await aShop(`Other Duka ${tag}`, `OtherShopZ${tag}`);
    const stop = (who: Auth, did: string, body: Record<string, unknown>) => http().post(`/v1/sbg/agents/${did}/stop`).set(who).send(body);
    const again = (who: Auth, did: string, body: Record<string, unknown>) => http().post(`/v1/sbg/agents/${did}/work-again`).set(who).send(body);
    const history = (who: Auth, did: string) => http().get(`/v1/sbg/agents/${did}/staff-history`).set(who);

    // Staff's alone; with no reason, a shop nobody holds, or a shop not working yet: nothing.
    await stop(shop.token, shop.did, { reason: 'Mine.' }).expect(403);
    expect((await stop(staff, shop.did, { reason: '   ', by: 'Amina' }).expect(400)).body).toMatchObject({ code: 'REASON_REQUIRED' });
    await stop(staff, 'did:glos:nobody-here', { reason: 'Who?', by: 'Amina' }).expect(404);
    const draft = await aShop(`Draft Duka ${tag}`, `DraftZ${tag}`, false);
    expect((await stop(staff, draft.did, { reason: 'Early.', by: 'Amina' }).expect(400)).body).toMatchObject({ code: 'INVALID_STATE' });
    expect((await history(staff, shop.did).expect(200)).body).toEqual({ did: shop.did, items: [] });

    // Stopped: when and why in the answer, never who.
    const why = 'Parcels were handed out without a code three times this week.';
    const stopped = (await stop(staff, shop.did, { reason: why, by: 'Amina' }).expect(201)).body;
    expect(stopped).toEqual({ did: shop.did, stoppedByStaff: { reason: why, at: expect.any(String) } });
    expect((await stop(staff, shop.did, { reason: 'Again.', by: 'Amina' }).expect(400)).body).toMatchObject({ code: 'INVALID_STATE' });

    // The shop: still ACTIVE, reads why on its record, at its gate and in the bell — never who.
    const own = (await http().get(`/v1/sbg/agents/${shop.did}`).set(shop.token).expect(200)).body;
    expect(own).toMatchObject({ status: 'ACTIVE', stoppedByStaff: { reason: why } });
    expect(JSON.stringify(own)).not.toContain('Amina');
    expect((await http().get(`/v1/sbg/agents/${shop.did}/can-transact`).set(shop.token).expect(200)).body).toMatchObject({ ok: false, code: 'SHOP_STOPPED' });
    const bell = await inbox(shop.token);
    expect(bell).toContain('SeeBuyGet staff stopped your shop from taking new parcels');
    expect(bell).toContain(`Staff wrote: “${why}”`);
    expect(bell).not.toContain('Amina');

    // No walk-up: refused with why, in the shop's words.
    const refused = await walkUp(shop);
    expect(refused.status).toBe(403);
    expect(refused.body.detail).toContain('SeeBuyGet staff stopped this shop from taking new parcels in');
    expect(refused.body.detail).toContain(why);
    // No new booking names it, at either end — and the store is not told why.
    const named = await anOrder(other, shop);
    expect(named.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(named.body)).not.toContain(why);
    // The one door every booking passes (a store's order, a business parcel, a call-off, a switch of shop): refused by itself,
    // in the words every held shop is refused in — why is the shop's own.
    expect(() => app.get(AgentService).assertNamedAtMint(shop.did)).toThrow(/Stop Duka/);
    expect(() => app.get(AgentService).assertNamedAtMint(shop.did)).not.toThrow(why);
    // The public map: not taking new, and nothing of why.
    const points = (await http().get('/v1/sbg/network/points').expect(200)).body as Array<{ did: string; takesNew: boolean }>;
    expect(points.find((p) => p.did === shop.did)).toMatchObject({ takesNew: false });
    expect(JSON.stringify(points)).not.toContain(why);

    // Staff read who on their list and in its history; the shop does not.
    const rows = (await http().get('/v1/sbg/agents').query({ q: `Stop Duka ${tag}`, limit: '20', offset: '0' }).set(staff).expect(200)).body as Array<{ did: string; stoppedByStaff?: unknown }>;
    expect(rows.find((r) => r.did === shop.did)?.stoppedByStaff).toEqual({ reason: why, at: stopped.stoppedByStaff.at, by: 'Amina' });
    await history(shop.token, shop.did).expect(403);
    const read = await history(staff, shop.did).expect(200);
    expect(read.headers['cache-control']).toMatch(/no-store/);
    expect(read.body.items).toEqual([{ act: 'stopped', at: stopped.stoppedByStaff.at, by: 'Amina', reason: why }]);

    // The way back: staff's alone, with why, and only for the stop they read.
    await again(shop.token, shop.did, { reason: 'Ours.' }).expect(403);
    expect((await again(staff, shop.did, { reason: '  ', by: 'Amina' }).expect(400)).body).toMatchObject({ code: 'REASON_REQUIRED' });
    expect((await again(staff, shop.did, { reason: 'Spoken to.', by: 'Baraka', stoppedAt: '2020-01-01T00:00:00.000Z' }).expect(400)).body).toMatchObject({ code: 'INVALID_STATE' });
    expect((await again(staff, shop.did, { reason: 'Spoken to; codes checked again.', by: 'Baraka', stoppedAt: stopped.stoppedByStaff.at }).expect(201)).body).toEqual({ did: shop.did, stopped: false });
    expect((await again(staff, shop.did, { reason: 'Twice.', by: 'Baraka' }).expect(400)).body).toMatchObject({ code: 'INVALID_STATE' });
    expect((await walkUp(shop)).status).toBe(201);
    expect((await http().get(`/v1/sbg/agents/${shop.did}`).set(shop.token).expect(200)).body).not.toHaveProperty('stoppedByStaff');
    const after = await inbox(shop.token);
    expect(after).toContain('Your shop can take new parcels again');
    expect(after).not.toContain('Baraka');
    expect((await history(staff, shop.did).expect(200)).body.items.map((s: { act: string; by: string }) => [s.act, s.by])).toEqual([['workAgain', 'Baraka'], ['stopped', 'Amina']]);
  });

  it('staff stop a hub: no new bag sent to it — bags offered and not yet taken go to another hub — while a bag already on its way is still received; it reads why, never who', async () => {
    const zone = `StopHubZ${tag}`;
    const first = await aHub(`Stop Hub ${tag}`, [zone]);
    const from = await aShop(`Hub From ${tag}`, `HubFrom${tag}`);
    const to = await aShop(`Hub To ${tag}`, zone);

    // One bag already on a vehicle for it; one offered for it, not yet taken.
    const onTheRoad = await aClosedBag(from, to, zone);
    expect(await bag(onTheRoad)).toMatchObject({ toHubId: first.mdpId });
    await load(onTheRoad, from).expect(201);
    const offered = await aClosedBag(from, to, zone);
    expect(await bag(offered)).toMatchObject({ status: 'available', toHubId: first.mdpId });
    const second = await aHub(`Second Stop Hub ${tag}`, [zone]);

    const stop = (who: Auth, body: Record<string, unknown>) => http().post(`/v1/sbg/mdps/${first.mdpId}/stop`).set(who).send(body);
    await stop(first.token, { reason: 'Ours.' }).expect(403);
    expect((await stop(staff, { reason: ' ', by: 'Amina' }).expect(400)).body).toMatchObject({ code: 'REASON_REQUIRED' });
    const why = 'The floor flooded; the landlord is fixing the roof.';
    const stopped = (await stop(staff, { reason: why, by: 'Amina' }).expect(201)).body;
    expect(stopped).toMatchObject({ mdpId: first.mdpId, stoppedByStaff: { reason: why, at: expect.any(String) }, redirected: [offered] });
    expect(JSON.stringify(stopped)).not.toContain('Amina');

    // The bag offered for it goes to the other hub; the one on the road still goes to it; a new bag goes to the other.
    expect(await bag(offered)).toMatchObject({ toHubId: second.mdpId });
    expect(await bag(onTheRoad)).toMatchObject({ toHubId: first.mdpId });
    const next = await aClosedBag(from, to, zone);
    expect(await bag(next)).toMatchObject({ toHubId: second.mdpId });

    // The bag already on its way is received; a bag that was not coming here is refused, with why, to the hub.
    expect((await drop(first, onTheRoad)).status).toBe(201);
    await load(offered, from).expect(201);
    const notHere = await drop(first, offered);
    expect(notHere.status).toBe(400);
    expect(notHere.body).toMatchObject({ code: 'INVALID_STATE' });
    expect(notHere.body.detail).toContain(why);

    // The hub reads why on its own row and in the bell — never who; staff read who.
    const ownRow = ((await http().get('/v1/sbg/mdps').set(first.token).expect(200)).body as Array<{ mdpId: string }>).find((m) => m.mdpId === first.mdpId);
    expect(ownRow).toMatchObject({ stoppedByStaff: { reason: why } });
    expect(JSON.stringify(ownRow)).not.toContain('Amina');
    const bell = await inbox(first.token);
    expect(bell).toContain('SeeBuyGet staff stopped your hub from taking new bags');
    expect(bell).toContain(why);
    expect(bell).not.toContain('Amina');
    const staffRow = ((await http().get('/v1/sbg/mdps').query({ q: `Stop Hub ${tag}`, limit: '20', offset: '0' }).set(staff).expect(200)).body as Array<{ mdpId: string; stoppedByStaff?: unknown }>).find((m) => m.mdpId === first.mdpId);
    // 2026-12-09 — and how many bags wait because of it: none here, the other hub takes them (w-stop 1).
    expect(staffRow?.stoppedByStaff).toEqual({ reason: why, at: stopped.stoppedByStaff.at, by: 'Amina', bagsWaiting: 0 });
    // Anybody else's list of hubs says nothing of why.
    expect(JSON.stringify((await http().get('/v1/sbg/mdps').set(from.token).expect(200)).body)).not.toContain(why);
    await http().get(`/v1/sbg/mdps/${first.mdpId}/staff-history`).set(first.token).expect(403);
    expect((await http().get(`/v1/sbg/mdps/${first.mdpId}/staff-history`).set(staff).expect(200)).body.items).toEqual([{ act: 'stopped', at: stopped.stoppedByStaff.at, by: 'Amina', reason: why }]);

    // The way back: with why; the hub is told.
    await http().post(`/v1/sbg/mdps/${first.mdpId}/work-again`).set(first.token).send({ reason: 'Ours.' }).expect(403);
    expect((await http().post(`/v1/sbg/mdps/${first.mdpId}/work-again`).set(staff).send({ reason: 'Roof fixed.', by: 'Baraka', stoppedAt: stopped.stoppedByStaff.at }).expect(201)).body).toEqual({ mdpId: first.mdpId, stopped: false });
    expect(await inbox(first.token)).toContain('Your hub can take new bags again');
  });

  /*
   * 2026-12-09 — S11 (the owner's rule: freight is routed around a place that cannot take it rather than held for it): a zone whose
   * only hub is stopped is treated as one whose hub is down — one path. A bag whose parcels are all for one shop goes straight to
   * that shop and is received there; a bag for several shops cannot be split on the road, and waits for the zone's hub.
   */
  it('a zone’s only hub stopped, as when it is down: a bag for one shop goes straight there and is received; a bag for several shops waits, its holder told — never why — and goes on once it may work again', async () => {
    const zone = `AloneZ${tag}`;
    const hub = await aHub(`Alone Hub ${tag}`, [zone]);
    const from = await aShop(`Alone From ${tag}`, `AloneFrom${tag}`);
    const to = await aShop(`Alone To ${tag}`, zone);
    const other = await aShop(`Alone Other ${tag}`, zone);
    const straight = await aClosedBag(from, to, zone);
    const code = await aClosedBagFor(from, [to, other], zone);
    expect(await bag(straight)).toMatchObject({ status: 'available', toHubId: hub.mdpId });
    expect(await bag(code)).toMatchObject({ status: 'available', toHubId: hub.mdpId });
    const why = 'Its papers are being checked again.';
    const stopped = (await http().post(`/v1/sbg/mdps/${hub.mdpId}/stop`).set(staff).send({ reason: why, by: 'Amina' }).expect(201)).body;
    expect(stopped).toMatchObject({ redirected: [straight], waiting: [code] });
    // Straight to its shop: addressed to it, the stopped hub let go, offered to drivers — and received at the shop.
    const sent = await bag(straight);
    expect(sent).toMatchObject({ status: 'available', destinationNodeId: to.did });
    expect(sent.toHubId).toBeUndefined();
    expect(sent.waitsForRoom).toBeFalsy();
    await load(straight, from).expect(201);
    await http().post(`/v1/sbg/agents/${to.did}/receive-bag`).set(to.token).send({ code: straight, bagQr: qrOf(straight), receipt: { photoRef: await photo(to.token, 'seal'), asClosed: true } }).expect(201);
    // The bag for two shops waits for the zone's hub.
    expect(await bag(code)).toMatchObject({ waitsForRoom: { hubId: hub.mdpId } });
    const told = await inbox(from.token);
    expect(told).toContain(`Bag ${code} waits: no hub can take it now`);
    // 2026-12-09 — the holder of the bag sent straight is told where it goes now (w2-hub finding 2).
    expect(told).toContain(`Bag ${straight} goes straight to Alone To ${tag}`);
    expect(told).not.toContain(why);
    expect(told).not.toContain('Amina');
    // 2026-12-09 — a store's NEW order for the zone while its hub is stopped: booked straight to its shop, bagged and sent there —
    // the common practice of delivering wherever the shop can still be reached (w2-hub finding 3).
    const later = await aClosedBag(from, to, zone);
    expect(await bag(later)).toMatchObject({ status: 'available', destinationNodeId: to.did });
    expect((await bag(later)).toHubId).toBeUndefined();

    // 2026-12-09 — staff read how many bags wait because of the stop: on the hub's card, and on their list of stops — a count only
    // (w-stop 1). The hub, and anybody else, reads no list of stops.
    // (Asked by its exact id, as a notice opens it — w2-hub 3.)
    const cards = (await http().get('/v1/sbg/mdps').query({ mdpId: hub.mdpId, limit: '20', offset: '0' }).set(staff).expect(200)).body as Array<{ mdpId: string; stoppedByStaff?: { bagsWaiting?: number } }>;
    expect(cards.map((m) => m.mdpId)).toEqual([hub.mdpId]);
    expect(cards[0].stoppedByStaff).toMatchObject({ reason: why, by: 'Amina', bagsWaiting: 1 });
    await http().get('/v1/sbg/hub-stops').set(hub.token).expect(403);
    await http().get('/v1/sbg/hub-stops').set(from.token).expect(403);
    const listed = async () => ((await http().get('/v1/sbg/hub-stops').set(staff).expect(200)).body.items as Array<{ mdpId: string; country: string; stoppedByStaff: { bagsWaiting?: number }; heldLongSince?: string }>).find((s) => s.mdpId === hub.mdpId);
    const row = await listed();
    expect(row).toMatchObject({ country: 'KE', stoppedByStaff: { reason: why, by: 'Amina', bagsWaiting: 1 } });
    expect(row).not.toHaveProperty('heldLongSince');
    expect(JSON.stringify(row)).not.toContain(code);
    // Nobody is told before a bag has waited a day; once one has, staff who vet places in its country are told once for the stop.
    const notices = app.get(StaffNoticeService);
    expect(notices.waiting(Date.now()).filter((i) => i.hub === hub.mdpId)).toEqual([]);
    const dayOn = Date.now() + 25 * 3_600_000;
    const item = notices.waiting(dayOn).find((i) => i.hub === hub.mdpId);
    // 2026-12-09 — with since when the oldest bag has waited, what each notice says (w2-hub 1).
    expect(item).toMatchObject({ id: `hubstop:${hub.mdpId}:${stopped.stoppedByStaff.at}`, group: 'hubstops', screen: 'network', area: 'vetting', countries: ['KE'], count: 1, since: (await bag(code)).waitsForRoom.since });
    expect((await listed())?.heldLongSince).toEqual(expect.any(String));
    // Kept for the stop: asked again later, the moment first seen stands — the stop is told of once, until it is lifted.
    expect(app.get(MdpService).hubStops(dayOn).find((s) => s.mdpId === hub.mdpId)?.heldLongSince).toEqual((await listed())?.heldLongSince);
    // 2026-12-09 — and that moment is a dated line in its staff history, with how many bags waited then — once (w2-hub 2).
    const history = async () => (await http().get(`/v1/sbg/mdps/${hub.mdpId}/staff-history`).set(staff).expect(200)).body.items as Array<{ act: string; at: string; by?: string; bagsWaiting?: number }>;
    const held = (await history()).filter((s) => s.act === 'heldLong');
    expect(held).toEqual([{ act: 'heldLong', at: new Date(dayOn).toISOString(), bagsWaiting: 1 }]);

    await http().post(`/v1/sbg/mdps/${hub.mdpId}/work-again`).set(staff).send({ reason: 'Papers in order.', by: 'Baraka' }).expect(201);
    expect((await bag(code)).waitsForRoom).toBeUndefined();
    // Lifted: off the list of stops, and nothing more to tell — and the line stays in its history.
    expect(await listed()).toBeUndefined();
    expect(notices.waiting(dayOn).filter((i) => i.hub === hub.mdpId)).toEqual([]);
    expect((await history()).map((s) => s.act)).toEqual(['workAgain', 'heldLong', 'stopped']);
  });

  it('a zone’s only hub down: the same path — a bag for one shop goes straight there, a bag for several shops waits for the hub (S11)', async () => {
    const zone = `DownAloneZ${tag}`;
    const hub = await aHub(`Down Alone Hub ${tag}`, [zone]);
    const from = await aShop(`Down Alone From ${tag}`, `DownAloneFrom${tag}`);
    const to = await aShop(`Down Alone To ${tag}`, zone);
    const other = await aShop(`Down Alone Other ${tag}`, zone);
    const straight = await aClosedBag(from, to, zone);
    const code = await aClosedBagFor(from, [to, other], zone);
    const down = (await http().post(`/v1/sbg/mdps/${hub.mdpId}/down`).set(staff).send({ reason: 'power', until: new Date(Date.now() + 6 * 3_600_000).toISOString(), by: 'Amina' }).expect(201)).body;
    expect(down).toMatchObject({ redirected: [straight], waiting: [code] });
    const sent = await bag(straight);
    expect(sent).toMatchObject({ status: 'available', destinationNodeId: to.did });
    expect(sent.toHubId).toBeUndefined();
    expect(await bag(code)).toMatchObject({ waitsForRoom: { hubId: hub.mdpId } });
    expect(await inbox(from.token)).toContain(`Bag ${straight} goes straight to Down Alone To ${tag}`);
    // A store's new order for the zone while its hub is down: booked straight to its shop, as when it is stopped (w2-hub finding 3).
    const later = await aClosedBag(from, to, zone);
    expect(await bag(later)).toMatchObject({ status: 'available', destinationNodeId: to.did });
    // Open again: the bag held for it goes on to it.
    await http().post(`/v1/sbg/mdps/${hub.mdpId}/up`).set(staff).send({ by: 'Amina' }).expect(201);
    expect(await bag(code)).toMatchObject({ toHubId: hub.mdpId });
    expect((await bag(code)).waitsForRoom).toBeUndefined();
  });

  it('a store’s order to a zone no hub and no route reaches: a 400 with a sentence the store can act on, never a bare 404 (w4-hub 2)', async () => {
    const from = await aShop(`Reach From ${tag}`, `ReachFrom${tag}`);
    const to = await aShop(`Reach To ${tag}`, `ReachTo${tag}`);
    const asked = await anOrder(from, to);
    expect(asked.status).toBe(400);
    expect(asked.body).toMatchObject({ code: 'INVALID_STATE' });
    expect(asked.body.detail).toBe(`We do not carry parcels from ReachFrom${tag} to ReachTo${tag} yet: no hub takes parcels for ReachTo${tag}, and no direct route runs there. Choose a shop in an area we reach, or try again later.`);
  });

  it('a hub’s card asked by its exact id is that hub alone — never another whose id begins the same (w2-hub 3)', async () => {
    const a = await aHub(`Prefix Hub ${tag}`, [`PrefixZ${tag}`]);
    const b = await aHub(`Prefix Hub Two ${tag}`, [`PrefixZ2${tag}`]);
    // Two hubs whose ids share a prefix, as mdp_ke and mdp_ke2 would.
    const store = (app.get(MdpService) as unknown as { mdps: { get(id: string): { mdpId: string } | undefined; set(id: string, v: unknown): void; delete(id: string): void } }).mdps;
    const short = `mdp_ke${tag}`;
    const long = `mdp_ke${tag}2`;
    for (const [from, id] of [[a.mdpId, short], [b.mdpId, long]] as const) {
      store.set(id, { ...store.get(from)!, mdpId: id });
      store.delete(from);
    }
    const ask = async (query: Record<string, string>) => ((await http().get('/v1/sbg/mdps').query({ ...query, limit: '20', offset: '0' }).set(staff).expect(200)).body as Array<{ mdpId: string }>).map((m) => m.mdpId);
    // A search by words finds both — which is why a notice asks by id.
    expect((await ask({ q: short })).sort()).toEqual([short, long].sort());
    expect(await ask({ mdpId: short })).toEqual([short]);
    expect(await ask({ mdpId: long })).toEqual([long]);
    expect(await ask({ mdpId: `${short}9` })).toEqual([]);
  });

  it('a hub’s counter follows its hub: stopped with it, at its gate and on the map — and the counter’s own record holds no stop', async () => {
    const u = digits();
    const email = `ghala.stop.${u}@depot.example`;
    const phone = `+2547${u}8`;
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const signed = (await http().post('/v1/sbg/auth/signup').send({ ...AGREED, role: 'mdp', email, password: 'mabati-na-misumari-4', phone, profile: { mdp: { name: `Ghala Stop ${u}`, zones: [`GS${u}`], country: 'KE', location: { lat: -1.3, lng: 36.9 }, address: 'Mombasa Road, gate 5' } } }).expect(201)).body;
    const owner = bearer(signed.token.access_token as string);
    const own = ((await http().get('/v1/sbg/mdps').set(owner).expect(200)).body as Array<{ did: string; mdpId: string }>).find((m) => m.did === signed.did)!;
    const papers = { idCopyRef: await photo(owner, 'kyc_id'), licenceRef: await photo(owner, 'kyc_licence'), photoRefs: [await photo(owner, 'shop')] };
    await http().post(`/v1/sbg/mdps/${own.mdpId}/papers`).set(owner).send(papers).expect(201);
    await http().post(`/v1/sbg/mdps/${own.mdpId}/papers-decision`).set(staff).send({ approve: true }).expect(201);
    const day = { open: '00:00', close: '23:59' };
    await http().put(`/v1/sbg/mdps/${own.mdpId}/contact`).set(owner).send({ openingHours: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day } }).expect(200);
    const counterDid = (await http().post(`/v1/sbg/mdps/${own.mdpId}/counter`).set(owner).send({ mode: 'sort_and_hand_out', rows: 3, cols: 4, pricePerParcel: 40 }).expect(201)).body.counter.did as string;
    const counter = bearer((await http().post('/v1/auth/token').send({ role: 'agent', did: counterDid }).expect(201)).body.access_token);
    const card = async () => ((await http().get('/v1/sbg/agents').set(owner).expect(200)).body as Array<{ did: string; takesNew: boolean }>).find((a) => a.did === counterDid);
    expect(await card()).toMatchObject({ takesNew: true });

    await http().post(`/v1/sbg/mdps/${own.mdpId}/stop`).set(staff).send({ reason: 'Checked again.', by: 'Amina' }).expect(201);
    expect(await card()).toMatchObject({ takesNew: false });
    const gate = (await http().get(`/v1/sbg/agents/${counterDid}/can-transact`).set(counter).expect(200)).body;
    expect(gate).toMatchObject({ ok: false, code: 'SHOP_STOPPED', stoppedHub: `Ghala Stop ${u}` });
    expect((await http().get(`/v1/sbg/agents/${counterDid}`).set(counter).expect(200)).body).not.toHaveProperty('stoppedByStaff');
    // 2026-12-09 — S12: the counter's home says why before anybody walks up, in the very words a walk-up there is refused with —
    // the hub's name and the reason staff wrote for the hub; in the reader's language where the call asks in one.
    let walkUpSaid = '';
    try {
      app.get(AgentService).assertMayTakeIn(counterDid);
    } catch (e) {
      walkUpSaid = (e as Error).message;
    }
    expect(walkUpSaid).toContain('Checked again.');
    expect(gate.stopSaid).toBe(walkUpSaid);
    const inSwahili = (await http().get(`/v1/sbg/agents/${counterDid}/can-transact`).set(counter).set('x-sbg-lang', 'sw').expect(200)).body;
    expect(inSwahili.stopSaid).toContain('Checked again.');
    expect(inSwahili.stopSaid).not.toBe(walkUpSaid);

    await http().post(`/v1/sbg/mdps/${own.mdpId}/work-again`).set(staff).send({ reason: 'Fine.', by: 'Baraka' }).expect(201);
    expect(await card()).toMatchObject({ takesNew: true });

    // 2026-12-09 — HUBS AS SHOPS: the hub's owner renames it, its counter with it; staff may not; once every 30 days. Staff who vet
    // places refuse its name with why: back to the one before, the counter too; the hub told why — never who — in one tap to its name.
    const name = (who: Auth, body: Record<string, unknown>) => http().post(`/v1/sbg/mdps/${own.mdpId}/name`).set(who).send(body);
    const first = `Ghala Stop ${u}`;
    expect((await name(staff, { name: 'Named By Staff' }).expect(403)).body.message).toBe('A hub chooses its own name, signed in as the hub. Staff change nothing in its name');
    await name(counter, { name: 'Named By Counter' }).expect(403);
    const renamed = (await name(owner, { name: `Ghala Post ${u}` }).expect(201)).body;
    expect(renamed).toMatchObject({ name: `Ghala Post ${u}`, formerly: first, renameFrom: expect.any(String) });
    expect((await http().get(`/v1/sbg/agents/${counterDid}`).set(counter).expect(200)).body).toMatchObject({ shopName: `Ghala Post ${u}`, formerly: first });
    const found = (await http().get('/v1/sbg/fleet/counters/find').query({ q: first }).set(staff).expect(200)).body.items as Array<{ did: string; name: string; formerly?: string }>;
    expect(found.find((r) => r.did === own.did)).toMatchObject({ name: `Ghala Post ${u}`, formerly: first });
    expect((await name(owner, { name: `Ghala Third ${u}` }).expect(400)).body.params).toMatchObject({ reason: 'rename_too_soon' });
    await http().post(`/v1/sbg/mdps/${own.mdpId}/name/refuse`).set(owner).send({ reason: 'Mine.' }).expect(403);
    const why = 'It is not a post office: the name misleads senders.';
    expect((await http().post(`/v1/sbg/mdps/${own.mdpId}/name/refuse`).set(staff).send({ reason: why, by: 'Amina' }).expect(201)).body).toMatchObject({ mdpId: own.mdpId, name: first, nameRefused: { name: `Ghala Post ${u}`, reason: why } });
    expect((await http().get(`/v1/sbg/agents/${counterDid}`).set(counter).expect(200)).body.shopName).toBe(first);
    await new Promise((r) => setTimeout(r, 50));
    const told = ((await http().get('/v1/sbg/notifications/inbox').set(owner).expect(200)).body as { items?: unknown[] });
    const notice = ((told.items ?? told) as Array<{ kind: string; title: string; body: string; link?: string }>).find((n) => n.kind === 'site_name');
    expect(notice).toMatchObject({ title: `SeeBuyGet refused the name “Ghala Post ${u}”`, link: '/?go=name' });
    expect(notice!.body).toBe(`They wrote: “${why}” Your hub is shown as ${first} again. Choose another name under “Hub name” in Hub settings: this change does not wait 30 days.`);
    expect(JSON.stringify(told)).not.toContain('Amina');
    expect((await http().get(`/v1/sbg/mdps/${own.mdpId}/staff-history`).set(staff).expect(200)).body.items[0]).toMatchObject({ act: 'nameRefused', by: 'Amina', reason: why, name: `Ghala Post ${u}`, previous: first });
    expect((await name(owner, { name: `Ghala Depot ${u}` }).expect(201)).body).toMatchObject({ name: `Ghala Depot ${u}` });
  });

  it('staff refuse a shop’s name: the shop is told why, never who, in one tap to its name; its staff history keeps who and why', async () => {
    const shop = await aShop(`Name Duka ${tag}`, `NameZ${tag}`);
    await http().post(`/v1/sbg/agents/${shop.did}/name`).set(shop.token).send({ shopName: `Fake Bank ${tag}` }).expect(201);
    const why = 'The name says it is a bank: it misleads customers.';
    expect((await http().post(`/v1/sbg/agents/${shop.did}/name/refuse`).set(staff).send({ reason: '  ', by: 'Amina' }).expect(400)).body).toMatchObject({ code: 'REASON_REQUIRED' });
    await http().post(`/v1/sbg/agents/${shop.did}/name/refuse`).set(staff).send({ reason: why, by: 'Amina' }).expect(201);
    const own = (await http().get(`/v1/sbg/agents/${shop.did}`).set(shop.token).expect(200)).body;
    expect(own).toMatchObject({ shopName: `Name Duka ${tag}`, nameRefused: { name: `Fake Bank ${tag}`, reason: why } });
    expect(own).not.toHaveProperty('renameFrom');
    expect(JSON.stringify(own)).not.toContain('Amina');
    await new Promise((r) => setTimeout(r, 50));
    const bell = await inbox(shop.token);
    expect(bell).toContain(`SeeBuyGet refused the name “Fake Bank ${tag}”`);
    expect(bell).toContain(`They wrote: “${why}” Your shop is shown as Name Duka ${tag} again.`);
    expect(bell).toContain('/?go=name');
    expect(bell).not.toContain('Amina');
    expect((await http().get(`/v1/sbg/agents/${shop.did}/staff-history`).set(staff).expect(200)).body.items).toEqual([{ act: 'nameRefused', at: expect.any(String), by: 'Amina', reason: why, name: `Fake Bank ${tag}`, previous: `Name Duka ${tag}` }]);
    // The staff row says the last name refused, until it takes another.
    const rows = (await http().get('/v1/sbg/agents').query({ q: `Name Duka ${tag}`, limit: '20', offset: '0' }).set(staff).expect(200)).body as Array<{ did: string; nameRefused?: unknown }>;
    expect(rows.find((r) => r.did === shop.did)?.nameRefused).toMatchObject({ name: `Fake Bank ${tag}` });
  });
});
