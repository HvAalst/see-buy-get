import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { contentPhotoOver, CONTENTS_PNG, shopPhotoOver } from './content-photo';
import { declared } from './declared';
import { AGREED } from './agreed';
import { ToteService } from '../src/modules/pudo/tote.service';
import { DriverService } from '../src/modules/pudo/driver.service';
import { FleetService } from '../src/modules/pudo/fleet.service';
import { StopDeskService } from '../src/modules/pudo/stop-desk.service';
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
 * 2027-01-01 — THE STOP DESK, OVER THE WIRE (stop-desk.types.ts): a shop, a hub and a driver stopped with a check in it, as staff and as whoever
 * is stopped read it, and who may do what. The rules themselves: src/modules/pudo/stop-desk.spec.ts.
 */
describe('the stop desk — over the wire', () => {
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

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    staff = bearer((await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token);
    const made = (await http().post('/v1/sbg/vendors').set(staff).send({ ...AGREED, name: `Desk Store ${tag}`, callbackUrl: 'https://store.example/hook' }).expect(201)).body;
    const token = bearer((await http().post('/v1/sbg/vendors/login').send({ vendorId: made.vendorId, secret: made.secret }).expect(201)).body.token.access_token);
    const funded = await http().post(`/v1/sbg/vendors/${made.vendorId}/top-up`).set(token).send({ amount: 20000 }).expect(201);
    await http().post(`/v1/rails/funding/${funded.body.fundingId}/simulate`).set(staff).send({ providerRef: `MPX${digits()}`, amount: 20000 }).expect(201);
    store = { vendorId: made.vendorId, token };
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
        fullName: `${shopName} owner`, nationalId: `ID-SDK-${u}`, mobile: `+2547${u}4`, deviceImei: `IMEI-SDK-${u}`,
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

  const drop = async (hub: Hub, code: string) => http().post(`/v1/sbg/mdps/${hub.mdpId}/drop-bag`).set(hub.token).send({ code, bagQr: qrOf(code), receipt: { photoRef: await photo(hub.token, 'seal'), asClosed: true } });
  const inbox = async (who: Auth) => JSON.stringify((await http().get('/v1/sbg/notifications/inbox').set(who).expect(200)).body);
  const walkUp = async (shop: Shop) =>
    http()
      .post('/v1/sbg/parcels/accept')
      .set(shop.token)
      .send({ agentDid: shop.did, parcelId: `SDK-${digits()}`, size: 'S', destZone: 'Elsewhere', nothingForbidden: true, senderMobile: '+254700000601', receiverMobile: '+254700000602', dropoffPhotoRef: await shopPhotoOver(app.getHttpServer(), shop.did) });

  /** A courier for themselves, let in and on shift. */
  async function aCourier(name: string) {
    const mobile = `+2547${digits()}7`.slice(0, 13);
    const d = (await http().post('/v1/sbg/drivers/onboard').set(staff).send({ displayName: name, fullName: `${name} Rider`, nationalId: `DRV-SDK-${digits()}`, mobile, licenceClasses: ['bike'], licenceNumber: `LIC-SDK-${digits()}`, licenceExpiresAt: '2099-01-01T00:00:00.000Z', criminalRecordClear: true }).expect(201)).body;
    declared(app, 'driver', d.did);
    const moto = (await http().post('/v1/sbg/vehicles').set(staff).send({ plate: `SDK-${digits()}`, vehicleClass: 'bike', energy: 'pedal', ownerName: name }).expect(201)).body;
    const start = () => http().post(`/v1/sbg/fleet/drivers/${d.did}/start-session`).set(staff).send({ vehicleId: moto.vehicleId });
    const began = await start();
    if (began.status !== 201) throw new Error(JSON.stringify(began.body));
    const token = bearer((await http().post('/v1/auth/token').send({ role: 'driver', did: d.did, type: 'client_credentials' }).expect(201)).body.access_token);
    return { did: d.did as string, badgeId: app.get(DriverService).get(d.did).badgeId!, token, start, mobile, who: `driver~${d.did}` };
  }

  const WHY = 'Parcels were handed out without a code three times this week.';
  const SAID = { cause: 'goods', source: 'person', sourceWords: 'Its customer Wanjala rang us', heard: 'spoke', heardWords: 'The owner says a cousin stood in', reason: WHY, lookInDays: 7, by: 'Amina' };
  const at = (who: string, act: string, by: Auth, body: Record<string, unknown>) => http().post(`/v1/sbg/stopped/${who}/${act}`).set(by).send(body);
  const mine = async (who: Auth) => (await http().get('/v1/sbg/stopped/mine').set(who).expect(200)).body.stop;

  it('a shop: what stands there is read first; it reads why and until when, never who or where we knew it from; it answers; somebody else keeps the stop; whoever stopped it lifts it', async () => {
    const shop = await aShop(`Desk Duka ${tag}`, `DeskZ${tag}`);
    const from = await aShop(`Desk From ${tag}`, `DeskFrom${tag}`);
    await aHub(`Desk Mid ${tag}`, [`DeskZ${tag}`, `DeskFrom${tag}`]);
    const who = `shop~${shop.did}`;
    expect((await anOrder(from, shop)).status).toBe(201);
    expect((await anOrder(shop, from)).status).toBe(201);
    // Staff alone.
    for (const path of ['stopped', `stopped/${who}`, 'stopped/find?q=Desk', `stopped/${who}/reach`]) await http().get(`/v1/sbg/${path}`).set(shop.token).expect(403);
    await at(who, 'stop', shop.token, SAID).expect(403);
    await http().get('/v1/sbg/stopped/mine').set(staff).expect(403);

    const found = (await http().get('/v1/sbg/stopped/find').query({ q: `Desk Duka ${tag}` }).set(staff).expect(200)).body.items;
    expect(found).toEqual([expect.objectContaining({ who, kind: 'shop', stopped: false, country: 'KE' })]);
    const before = (await http().get(`/v1/sbg/stopped/${who}`).set(staff).expect(200)).body;
    expect(before).toMatchObject({ callWho: 'own', callHeld: true, shop: { shelf: 0, coming: 0, booked: 1 }, before: [], cases: [] });
    const draft = await aShop(`Desk Draft ${tag}`, `DeskDraft${tag}`, false);
    expect((await http().get(`/v1/sbg/stopped/shop~${draft.did}`).set(staff).expect(200)).body).toMatchObject({ cannot: 'notWorking' });
    await http().get('/v1/sbg/stopped/shop~did:glos:nobody-here').set(staff).expect(404);

    // What is missing is named, and nothing is written.
    expect((await at(who, 'stop', staff, { ...SAID, reason: 'Codes.' })).body).toMatchObject({ code: 'FIELD_REQUIRED', params: { field: 'reason' } });
    await at(who, 'stop', staff, { ...SAID, cause: 'weather' }).expect(400);
    await at(who, 'stop', staff, { ...SAID, lookInDays: 90 }).expect(400);
    expect(await mine(shop.token)).toBeUndefined();

    const row = (await at(who, 'stop', staff, SAID).expect(200)).body;
    expect(row).toMatchObject({ who, by: 'Amina', cause: 'goods', sourceWords: 'Its customer Wanjala rang us', kept: [], due: false });
    const read = await mine(shop.token);
    expect(read).toMatchObject({ stopId: row.stopId, kind: 'shop', reason: WHY, mayAnswer: true, lookAgainBy: row.lookAgainBy, aboard: [] });
    for (const text of [JSON.stringify(read), await inbox(shop.token), JSON.stringify((await http().get(`/v1/sbg/agents/${shop.did}`).set(shop.token)).body)]) expect(text).not.toMatch(/Amina|Wanjala|cousin/);
    expect((await walkUp(shop)).status).toBe(403);

    // It answers, once; the other shop has nothing to answer.
    await http().post('/v1/sbg/stopped/mine/answer').set(from.token).send({ stopId: row.stopId, words: 'Me too' }).expect(400);
    // With a picture: its own, never another shop's, and no more than three.
    const shot = await photo(shop.token, 'stop_answer');
    const answered = (photoRefs: string[]) => http().post('/v1/sbg/stopped/mine/answer').set(shop.token).send({ stopId: row.stopId, words: 'We ask every customer for the code now.', photoRefs });
    expect((await answered([await photo(from.token, 'stop_answer')]).expect(400)).body).toMatchObject({ code: 'PHOTO_REQUIRED' });
    await answered([shot, shot, shot, shot]).expect(400);
    const said = (await answered([shot]).expect(200)).body.stop;
    expect(said.answer.photoRefs).toEqual([shot]);
    // It opens for the shop itself and for staff through the stop; never for the other shop, by another name, or at the general door for staff.
    for (const v of ['', '?variant=thumb']) {
      expect((await http().get(`/v1/sbg/stopped/mine/photos/${shot}${v}`).set(shop.token).expect(200)).headers).toMatchObject({ 'content-type': 'image/png', 'cache-control': 'private, no-store' });
      await http().get(`/v1/sbg/stopped/${who}/photos/${shot}${v}`).set(staff).expect(200);
    }
    await http().get(`/v1/sbg/stopped/mine/photos/${shot}`).set(from.token).expect(404);
    await http().get(`/v1/sbg/stopped/${who}/photos/${shot}`).set(shop.token).expect(403);
    await http().get(`/v1/sbg/stopped/shop~${from.did}/photos/${shot}`).set(staff).expect(404);
    await http().get(`/v1/sbg/media/${shot}`).set(staff).expect(404);
    expect(said).toMatchObject({ mayAnswer: false, answer: { words: 'We ask every customer for the code now.', answerBy: expect.any(String) } });
    await http().post('/v1/sbg/stopped/mine/answer').set(shop.token).send({ stopId: row.stopId, words: 'And more.' }).expect(400);
    const listed = (await http().get('/v1/sbg/stopped').set(staff).expect(200)).body.items;
    expect(listed[0]).toMatchObject({ who, answer: { words: 'We ask every customer for the code now.' } });

    // Kept by somebody else than whoever stopped it.
    const keep = { stopId: row.stopId, reason: 'One more parcel went out without a code since.', lookInDays: 3 };
    expect((await at(who, 'keep', staff, { ...keep, by: 'Amina' }).expect(409)).body).toMatchObject({ code: 'CONFLICT' });
    const kept = (await at(who, 'keep', staff, { ...keep, by: 'Brian' }).expect(200)).body;
    expect(kept.kept).toEqual([expect.objectContaining({ by: 'Brian', answered: expect.objectContaining({ words: 'We ask every customer for the code now.' }) })]);
    expect(await mine(shop.token)).toMatchObject({ keptReason: 'One more parcel went out without a code since.', mayAnswer: true });
    expect(await inbox(shop.token)).toContain('One more parcel went out without a code since.');

    await at(who, 'bring', staff, { stopId: row.stopId, by: 'Brian' }).expect(400);
    const over = (await at(who, 'lift', staff, { stopId: row.stopId, reason: 'A week without one.', by: 'Amina' }).expect(200)).body;
    expect(over.ended).toMatchObject({ why: 'lifted', by: 'Amina' });
    expect(await mine(shop.token)).toBeUndefined();
    expect((await walkUp(shop)).status).toBe(201);
    expect((await http().get(`/v1/sbg/stopped/${who}`).set(staff).expect(200)).body.before).toEqual([expect.objectContaining({ reason: WHY, by: 'Amina' })]);
  });

  it('the only hub of an area: that is said before; what goes straight to its shop and what waits is said after; stopped at the older door, it is on the list too', async () => {
    const zone = `DeskHubZ${tag}`;
    const hub = await aHub(`Desk Hub ${tag}`, [zone]);
    const from = await aShop(`DeskHub From ${tag}`, `DeskHubFrom${tag}`);
    const to = await aShop(`DeskHub To ${tag}`, zone);
    const other = await aShop(`DeskHub Other ${tag}`, zone);
    await aClosedBag(from, to, zone);
    await aClosedBagFor(from, [to, other], zone);
    const who = `hub~${hub.mdpId}`;
    expect((await http().get(`/v1/sbg/stopped/${who}`).set(staff).expect(200)).body.hub).toMatchObject({ offered: 2, onlyHubFor: [zone] });
    const row = (await at(who, 'stop', staff, { ...SAID, reason: 'The floor flooded, and bags stood in the water.' }).expect(200)).body;
    expect(row.done).toEqual({ redirected: 1, waiting: 1 });
    expect(row.bagsWaiting).toBe(1);
    expect(await mine(hub.token)).toMatchObject({ kind: 'hub', reason: 'The floor flooded, and bags stood in the water.' });
    await http().post('/v1/sbg/stopped/mine/answer').set(hub.token).send({ stopId: row.stopId, words: 'The roof is fixed on Monday.' }).expect(200);
    await at(who, 'lift', staff, { stopId: row.stopId, reason: 'The roof is fixed.', by: 'Brian' }).expect(200);

    await http().post(`/v1/sbg/mdps/${hub.mdpId}/stop`).set(staff).send({ reason: 'Its papers are being checked again.', by: 'Amina' }).expect(201);
    const old = (await http().get('/v1/sbg/stopped').set(staff).expect(200)).body.items.find((r: { who: string; ended?: unknown }) => r.who === who && !r.ended);
    expect(old).toMatchObject({ reason: 'Its papers are being checked again.', by: 'Amina', kept: [] });
    expect(old.cause).toBeUndefined();
    await http().post(`/v1/sbg/mdps/${hub.mdpId}/work-again`).set(staff).send({ reason: 'They are in order.', by: 'Brian' }).expect(201);
    const mineOf = (await http().get('/v1/sbg/stopped').set(staff).expect(200)).body.items.filter((r: { who: string }) => r.who === who);
    expect(mineOf.every((r: { ended?: unknown }) => Boolean(r.ended))).toBe(true);
  });

  it('a driver with a bag aboard brings it: on shift until it is handed over, then the shift ends; the number is dialled and noted; a pass and a whole number find them', async () => {
    const zone = `DeskDrvZ${tag}`;
    const hub = await aHub(`DeskDrv Hub ${tag}`, [zone]);
    const from = await aShop(`DeskDrv From ${tag}`, `DeskDrvFrom${tag}`);
    const to = await aShop(`DeskDrv To ${tag}`, zone);
    const code = await aClosedBag(from, to, zone);
    const d = await aCourier(`Njoroge${tag}`);
    await http().post(`/v1/sbg/totes/${code}/load`).set(from.token).send({ driverBadgeId: app.get(FleetService).handoverQrFor(d.did)! }).expect(201);
    const byNumber = (await http().get('/v1/sbg/stopped/find').query({ q: d.mobile }).set(staff).expect(200)).body.items;
    expect(byNumber).toEqual([expect.objectContaining({ who: d.who, kind: 'driver' })]);
    expect((await http().get('/v1/sbg/stopped/find').query({ q: d.badgeId }).set(staff).expect(200)).body.items[0]).toMatchObject({ who: d.who });
    const stands = (await http().get(`/v1/sbg/stopped/${d.who}`).set(staff).expect(200)).body;
    expect(stands).toMatchObject({ callWho: 'own', callHeld: true, driver: { onShift: true, aboard: [{ what: 'bag', code, parcels: 1, to: hub.name }] } });
    const reach = await http().get(`/v1/sbg/stopped/${d.who}/reach`).set(staff);
    if (reach.status === 200) expect(reach.body).toMatchObject({ held: true, phone: d.mobile });
    else expect(reach.status).toBe(403); // the setup key is nobody: a number is given to a person

    const row = (await at(d.who, 'stop', staff, SAID).expect(200)).body;
    expect(row).toMatchObject({ bringsFirst: true, done: { aboard: 1, bringsFirst: true, shiftEnded: false }, aboard: [{ code }] });
    expect(await mine(d.token)).toMatchObject({ bringsFirst: true, aboard: [{ what: 'bag', code, to: hub.name }] });
    app.get(StopDeskService).sweep();
    expect(app.get(FleetService).activeForDriver(d.did)).toBeDefined();
    // Another bag is not handed to them.
    const second = await aClosedBag(from, to, zone);
    expect((await http().post(`/v1/sbg/totes/${second}/load`).set(from.token).send({ driverBadgeId: app.get(FleetService).handoverQrFor(d.did) ?? d.badgeId })).status).toBeGreaterThanOrEqual(400);
    // What was aboard goes on as before: they read its seal, and the hub takes it. Nothing is aboard any more.
    await http().post(`/v1/sbg/totes/${code}/take`).set(d.token).send({ photoRef: await photo(d.token, 'seal'), asClosed: true }).expect(201);
    const handed = await drop(hub, code);
    expect([handed.status, handed.body.detail]).toEqual([201, undefined]);
    app.get(StopDeskService).sweep();
    expect(app.get(FleetService).activeForDriver(d.did)).toBeUndefined();
    expect((await d.start()).status).toBeGreaterThanOrEqual(400);
    const now = await mine(d.token);
    expect(now).toMatchObject({ aboard: [], mayAnswer: true });
    expect(now.bringsFirst).toBeUndefined();
    await at(d.who, 'lift', staff, { stopId: row.stopId, reason: 'It was the shop after all.', by: 'Amina' }).expect(200);
    await d.start().expect(201);
  });

  it('named staff: a colleague of another country finds nobody, and reads and stops nobody, here; what waits is a notice for somebody else than whoever stopped them', async () => {
    const shop = await aShop(`DeskStaff Duka ${tag}`, `DeskStaffZ${tag}`);
    const who = `shop~${shop.did}`;
    const person = (name: string, countries: string[]) => ({ email: `${name}-desk-${tag}@sbg.test`, name: `${name} ${tag}`, roles: ['support', 'vetting', 'money', 'admin', 'languages'], countries });
    const signIn = async (email: string, password: string) => bearer((await http().post('/v1/sbg/operators/login').send({ email, password }).expect(201)).body.token.access_token as string);
    const first = person('first', ['*']);
    const made = (await http().post('/v1/sbg/operators').set(staff).send(first).expect(201)).body;
    const amina = await signIn(first.email, made.temporaryPassword);
    const join = async (p: ReturnType<typeof person>, approver: Auth) => {
      const asked = (await http().post('/v1/sbg/operators/proposals').set(amina).send(p).expect(201)).body;
      const invited = (await http().post(`/v1/sbg/operators/proposals/${asked.proposalId}/approve`).set(approver).expect(201)).body;
      await http().post('/v1/sbg/operators/welcome').send({ token: invited.link.split('#welcome=')[1], code: invited.joinCode, signedAs: 'Typed by themselves', password: `${p.email}-pw-9` }).expect(201);
      return signIn(p.email, `${p.email}-pw-9`);
    };
    const brian = await join(person('second', ['*']), staff);
    const zara = await join(person('zara', ['BG']), brian);
    expect((await http().get('/v1/sbg/stopped/find').query({ q: `DeskStaff Duka ${tag}` }).set(zara).expect(200)).body.items).toEqual([]);
    for (const path of [`stopped/${who}`, `stopped/${who}/reach`]) expect((await http().get(`/v1/sbg/${path}`).set(zara)).status).toBeGreaterThanOrEqual(403);
    expect((await at(who, 'stop', zara, { ...SAID, by: undefined })).status).toBeGreaterThanOrEqual(403);
    expect(await mine(shop.token)).toBeUndefined();

    const row = (await at(who, 'stop', amina, { ...SAID, by: undefined }).expect(200)).body;
    expect(row).toMatchObject({ yours: true, by: `first ${tag}` });
    expect((await http().get('/v1/sbg/stopped').set(brian).expect(200)).body.items.find((r: { who: string }) => r.who === who)).toMatchObject({ yours: false });
    expect((await http().get('/v1/sbg/stopped').set(zara).expect(200)).body.items.filter((r: { who: string }) => r.who === who)).toEqual([]);
    const reach = (await http().get(`/v1/sbg/stopped/${who}/reach`).set(amina).expect(200));
    expect(reach.headers['cache-control']).toMatch(/no-store/);
    expect(reach.body).toMatchObject({ who: 'own', held: true, phone: expect.stringMatching(/^\+2547/) });

    await http().post('/v1/sbg/stopped/mine/answer').set(shop.token).send({ stopId: row.stopId, words: 'We ask for the code now.' }).expect(200);
    const waits = app.get(StopDeskService).staffWaiting();
    expect(waits.filter((w) => w.who === who)).toEqual([expect.objectContaining({ what: 'answer', country: 'KE' })]);
    expect((await at(who, 'keep', amina, { stopId: row.stopId, reason: 'One more parcel went out without a code since.', lookInDays: 3 })).status).toBe(409);
    await at(who, 'lift', brian, { stopId: row.stopId, reason: 'They ask for it now.' }).expect(200);
  });
});
