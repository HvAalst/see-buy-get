import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { OutboxMailSender } from '../src/foundation/mail/outbox-mail.sender';
import { RateLimitGuard } from '../src/foundation/http/rate-limit.guard';
import { AccountClosingService } from '../src/modules/pudo/account-closing.service';
import { AgentService } from '../src/modules/pudo/agent.service';
import { CountryChecklistService } from '../src/modules/pudo/country-checklist.service';
import { DropOffMoveService } from '../src/modules/pudo/drop-off-move.service';
import { MonitorService } from '../src/modules/pudo/monitor.service';
import { NotificationService } from '../src/modules/pudo/notification.service';
import { OtpService } from '../src/modules/pudo/otp.service';
import { ParcelService, operationalParcelView } from '../src/modules/pudo/parcel.service';
import { PersonService } from '../src/modules/pudo/person.service';
import { SaleService } from '../src/modules/pudo/sale.service';
import { SellerService } from '../src/modules/pudo/seller.service';
import { TrainingService } from '../src/modules/pudo/training.service';
import { BUYER_OPEN_MOST, BUYER_PAUSE_DAYS, FOR_SALE_EACH, SALE_HAND_IN_DAYS, SALE_KEPT_DAYS, SALE_OPEN_AT_FIRST, SALE_REMIND_MIN, SALE_STAFF_MIN } from '../src/modules/pudo/sale.types';
import { WalletGateService } from '../src/modules/pudo/wallet-gate.service';
import { AGREED } from './agreed';

/**
 * 2026-12-30 — SELLING IN A CHAT, over the wire (sale.service.ts). A person signs up as a seller with their phone and PIN, shows their ID
 * once, says where their buyers pay them, and makes an order link. A buyer without an app or an account orders on it, looks at the goods at
 * the counter, pays the seller themselves — and the counter hands nothing over before the seller says the money is there.
 */
describe('selling in a chat, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let staff: Record<string, string> = {};
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const tag = digits();
  let seq = 0;
  /** Nobody’s yet: the last two are counted, so no two in this file are the same. */
  const phoneNo = () => `+2547${digits().slice(0, 6)}${String((seq += 1)).padStart(2, '0')}`;
  const MIN = 60_000;
  const DAY = 86_400_000;
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  const shopIn = (name: string, lat: number) => {
    seq += 1;
    const h = { open: '08:00', close: '18:00' };
    const agents = app.get(AgentService);
    const shop = agents.register({
      shopName: `${name} ${tag}`, zone: `KE-${tag}`, country: 'KE', location: { lat, lng: 36.82 }, landmark: 'by the market', openingHours: { mon: h, tue: h, wed: h, thu: h, fri: h, sat: h, sun: h }, shelf: { rows: 3, cols: 3 },
      fullName: `${name} Owner`, nationalId: `NS${tag}${seq}`, mobile: phoneNo(), deviceImei: `IMEI-S-${tag}-${seq}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: `L-${tag}`, criminalRecordClear: true },
    } as never);
    agents.submitKyc(shop.did, { idCopyRef: 'id.jpg', tradingLicenceRef: 'tl.jpg', shopPhotoRefs: ['shop.jpg'] });
    agents.decideKyc(shop.did, true, undefined, undefined, '2099-12-31');
    app.get(WalletGateService).topUp(shop.did, 5000);
    expect(agents.get(shop.did).status).toBe('ACTIVE');
    return shop;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    staff = bearer((await http().post('/v1/auth/token').send({ role: 'operator' }).expect(201)).body.access_token);
  }, 60_000);

  afterAll(async () => {
    await app?.close();
  });

  /** Every test comes from an address of its own, as it were: what one asks is not counted for the next. And a number may ask its next code at once. */
  const freshLimits = () => {
    (app.get(RateLimitGuard) as unknown as { hits: Map<string, unknown> }).hits.clear();
    (app.get(OtpService) as unknown as { rates: Map<string, unknown> }).rates.clear();
  };
  beforeEach(freshLimits);

  async function aSeller(name = `Hana ${digits()}`) {
    const phone = phoneNo();
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `seller-${tag}-${seq}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email });
    const person = (await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: '48261', email, emailCode: mailed.body.code }).expect(201)).body;
    const made = (await http().post('/v1/sbg/vendors/signups').set(bearer(person.token.access_token)).send({ ...AGREED, phone, name, country: 'KE' }).expect(201)).body as { vendorId: string; did: string };
    // The same phone and PIN open the Store app: signed in as themselves, then as the store they are.
    const back = (await http().post('/v1/sbg/identity/login').send({ phone, pin: '48261', device: person.device }).expect(201)).body;
    const store = (await http().post('/v1/sbg/identity/switch').set(bearer(back.token.access_token)).send({ role: 'vendor' }).expect(201)).body;
    return { phone, name, device: person.device as string, personDid: app.get(PersonService).findByPhone(phone)!.personDid, person: bearer(back.token.access_token), auth: bearer((store.token ?? store).access_token), ...made };
  }
  type Seller = Awaited<ReturnType<typeof aSeller>>;
  const photo = async (auth: Record<string, string>, kind: string) => (await http().post('/v1/sbg/media').set(auth).send({ kind, dataUrl: PNG }).expect(201)).body.mediaId as string;

  const checked = async (s: Seller) => {
    const photoRef = await photo(s.auth, 'kyc_id');
    await http().post('/v1/sbg/seller/me/id-photo').set(s.auth).send({ photoRef }).expect(200);
    await http().post(`/v1/sbg/sellers/${s.vendorId}/id-photo-decision`).set(staff).send({ photoRef, ok: true }).expect(200);
  };
  const link = async (s: Seller, from: string, over: Record<string, unknown> = {}) =>
    http()
      .post('/v1/sbg/seller/me/links')
      .set(s.auth)
      .send({ what: 'Blue dress, size M', photoRef: await photo(s.auth, 'goods'), price: 1500, size: 'S', pieces: 3, deliveryBy: 'buyer', lookFirst: true, dropOffDid: from, days: 7, nothingForbidden: true, ...over });
  const links = (path: string, body: Record<string, unknown>) => http().post(`/v1/sbg/order-links/${path}`).send(body);
  /** What waits for one of us to look at, and their word on it. */
  type Thing = { linkId: string; what: string; seller: string; ours?: string; photo: boolean; downBefore: number; reports: Array<Record<string, unknown>>; look?: Record<string, unknown> };
  const toLook = async () => (await http().get('/v1/sbg/sellers/things').set(staff).expect(200)).body.items as Thing[];
  const lookAt = (s: Seller, linkId: string, body: Record<string, unknown>) => http().post(`/v1/sbg/sellers/${s.vendorId}/things/${linkId}/look`).set(staff).send(body);
  /** The buyer orders: a code to their number, then the order. */
  const order = async (code: string, shopDid: string, name = 'Sara', phone = phoneNo()) => {
    freshLimits();
    const total = (await links('price', { code, shopDid }).expect(200)).body.total as number;
    const otp = (await links('code', { code, phone }).expect(200)).body.code as string;
    const placed = (await links('place', { code, phone, otp, name, shopDid, total }).expect(200)).body as { session: string; order: { orderId: string; parcelId: string; total: number } };
    return { phone, session: placed.session, ...placed.order };
  };
  /** On the shelf of the shop it goes to, as a driver and two counters would have brought it. */
  const arrives = (parcelId: string) => {
    const p = app.get(ParcelService).get(parcelId);
    Object.assign(p, { status: 'Ready_For_Pickup', readyAt: new Date().toISOString(), paidStatus: 'ParcelPaid', otp: p.otp ?? '4821' });
    return p.otp!;
  };
  /** The counter hands it over, with a photo of its own. */
  const handsOver = async (counter: Record<string, string>, did: string, parcelId: string, otp: string) => app.get(ParcelService).pickup(parcelId, did, otp, await photo(counter, 'pod')).status;
  const shopToken = async (did: string) => bearer((await http().post('/v1/auth/token').send({ role: 'agent', did }).expect(201)).body.access_token);
  const ready = async () => {
    const s = await aSeller();
    await http().put('/v1/sbg/seller/me/pay-way').set(s.auth).send({ payTo: s.phone }).expect(200);
    await checked(s);
    return s;
  };

  it('a seller signs up with their own phone and PIN, once, and only a seller comes in here', async () => {
    const s = await aSeller('Hana Fashion');
    const me = (await http().get('/v1/sbg/seller/me').set(s.auth).expect(200)).body;
    expect(me).toMatchObject({ vendorId: s.vendorId, name: 'Hana Fashion', country: 'KE', currency: 'KES', on: true, check: { state: 'none' }, payWay: {}, open: 0, openMost: SALE_OPEN_AT_FIRST });
    expect(me.most).toBeGreaterThan(1000);
    // A tap sent again makes no second store.
    expect((await http().post('/v1/sbg/vendors/signups').set(s.person).send({ ...AGREED, phone: s.phone, name: 'Hana again', country: 'KE' }).expect(201)).body.vendorId).toBe(s.vendorId);
    // Nobody signs up with somebody else’s number, nor without signing in.
    await http().post('/v1/sbg/vendors/signups').set(s.person).send({ ...AGREED, phone: '+254700111222', name: 'Hana', country: 'KE' }).expect(403);
    await http().post('/v1/sbg/vendors/signups').send({ ...AGREED, phone: s.phone, name: 'Hana', country: 'KE' }).expect(401);
    // A store of its own is not a seller, and a person signed in as themselves is neither.
    await http().get('/v1/sbg/seller/me').set(s.person).expect(403);
    // Their lesson, once an administrator has released it: read, tested and kept as this store's.
    const lessons = async () => (await http().get('/v1/sbg/training/modules').set(s.auth).expect(200)).body.items as Array<{ id: string; practice?: unknown }>;
    expect(await lessons()).toEqual([]);
    app.get(TrainingService).release('store.selling', 'Amina Otieno');
    expect((await lessons()).map((m) => [m.id, m.practice])).toEqual([['store.selling', { app: 'vendor', lesson: 'first-sale' }]]);
    const lesson = (await http().get('/v1/sbg/training/modules/store.selling').set(s.auth).expect(200)).body;
    expect(lesson.pages).toHaveLength(6);
    const test = (await http().post('/v1/sbg/training/modules/store.selling/tests').set(s.auth).send({}).expect(201)).body as { questions: unknown[] };
    expect(test.questions).toHaveLength(5);
    await http().get('/v1/sbg/training/modules').set(s.person).expect(403);
  });

  it('no order before their ID was looked at; the photo goes with the decision, and what was wrong is said', async () => {
    const from = shopIn('Duka', -1.28);
    const to = shopIn('Kiosk', -1.3);
    const s = await aSeller();
    expect((await link(s, from.did)).body.detail).toMatch(/number or the QR code your buyers pay you on/);
    await http().put('/v1/sbg/seller/me/pay-way').set(s.auth).send({ payTo: s.phone }).expect(200);
    const made = (await link(s, from.did)).body;
    expect(made).toMatchObject({ open: true, left: 3, onPage: true, url: expect.stringMatching(/\/order\/[A-Z0-9]{5}-[A-Z0-9]{5}$/) });
    expect((await links('look', { code: made.code }).expect(200)).body.state).toBe('waiting');
    expect((await links('code', { code: made.code, phone: '+254711222333' })).body.detail).toMatch(/still checking who this seller is/);

    await http().post('/v1/sbg/seller/me/id-photo').set(s.auth).send({ photoRef: await photo(s.auth, 'kyc_id') }).expect(200);
    const waits = async () => ((await http().get('/v1/sbg/sellers/to-check').set(staff).expect(200)).body.items as Array<{ vendorId: string; photoRef: string }>).find((x) => x.vendorId === s.vendorId)!.photoRef;
    const first = await waits();
    await http().get(`/v1/sbg/sellers/${s.vendorId}/id-photo`).set(staff).expect(200).expect('content-type', /image/).expect('cache-control', /no-store/);
    await http().get('/v1/sbg/sellers/to-check').set(s.auth).expect(403);
    // Refused without a reason: no. With one: they read it, and the picture is gone.
    const says = (body: Record<string, unknown>) => http().post(`/v1/sbg/sellers/${s.vendorId}/id-photo-decision`).set(staff).send(body);
    await says({ photoRef: first, ok: false }).expect(400);
    await says({ ok: true }).expect(400);
    // Another photo came while the first one was on screen: a yes to the first is no yes to that one.
    await http().post('/v1/sbg/seller/me/id-photo').set(s.auth).send({ photoRef: await photo(s.auth, 'kyc_id') }).expect(200);
    expect((await says({ photoRef: first, ok: true })).body.detail).toMatch(/sent a new photo while you looked/);
    await says({ photoRef: await waits(), ok: false, reason: 'The name cannot be read' }).expect(200);
    await http().get(`/v1/sbg/sellers/${s.vendorId}/id-photo`).set(staff).expect(404);
    expect((await http().get('/v1/sbg/seller/me').set(s.auth).expect(200)).body.check).toMatchObject({ state: 'refused', reason: 'The name cannot be read' });

    // The name they sell under is looked at with the photo: theirs to change until our yes, and never after it.
    s.name = `Zawadi Bags ${s.vendorId.slice(-6)}`;
    await http().post('/v1/sbg/seller/me/id-photo').set(s.auth).send({ photoRef: await photo(s.auth, 'kyc_id'), name: `  ${s.name} ` }).expect(200);
    expect((await http().get('/v1/sbg/sellers/to-check').set(staff).expect(200)).body.items.find((x: { vendorId: string }) => x.vendorId === s.vendorId).name).toBe(s.name);
    await checked(s);
    await http().post('/v1/sbg/seller/me/id-photo').set(s.auth).send({ photoRef: await photo(s.auth, 'kyc_id'), name: 'Another shop' }).expect(400);
    expect((await http().get('/v1/sbg/seller/me').set(s.auth).expect(200)).body).toMatchObject({ name: s.name, handle: `zawadi-bags-${s.vendorId.slice(-6)}` });
    const look = (await links('look', { code: made.code, photo: true }).expect(200)).body;
    expect(look).toMatchObject({ state: 'open', seller: s.name, what: 'Blue dress, size M', price: 1500, currency: 'KES', lookFirst: true, photo: expect.stringMatching(/^data:image\/png;base64,/) });
    // The link says nothing of the seller’s number, and an order is never on the seller’s own.
    expect(JSON.stringify(look)).not.toContain(s.phone.slice(4));
    jest.spyOn(app.get(OtpService), 'verify').mockImplementationOnce(() => undefined as never);
    expect((await links('place', { code: made.code, phone: s.phone, otp: '123456', name: 'Me', shopDid: to.did })).body.detail).toMatch(/number of the seller/);
  });

  it('2026-12-31 — the buyer is given the shops of the seller’s country by the link, with where they are and when they are open, and nothing else', async () => {
    const { code } = (await link(await ready(), shopIn('Duka', -1.28).did)).body;
    const abroad = shopIn('Dukawalla', 0.31);
    abroad.country = 'UG';
    const shops = (await links('shops', { code }).expect(200)).body as Array<Record<string, unknown>>;
    const everywhere = (await http().get('/v1/sbg/network/points').expect(200)).body as Array<{ did: string; country: string }>;
    expect(shops.map((s) => s.did).sort()).toEqual(everywhere.filter((s) => s.country === 'KE').map((s) => s.did).sort());
    expect(everywhere.find((s) => s.did === abroad.did)).toMatchObject({ country: 'UG' });
    const known = ['did', 'shopName', 'zone', 'country', 'landmark', 'location', 'openState', 'openNow', 'takesNew', 'week', 'clock', 'closures'];
    for (const s of shops) expect(Object.keys(s).filter((k) => !known.includes(k))).toEqual([]);
    await links('shops', { code: 'ZZZZZZZZZZ' }).expect(404);
  });

  it('a chat shows the photo, the name and the price of a link, and the seller has a page of what they sell', async () => {
    const from = shopIn('Duka', -1.28);
    const s = await aSeller(`Hana <b>${digits()}`);
    const me = async () => (await http().get('/v1/sbg/seller/me').set(s.auth).expect(200)).body as { handle?: string; pageUrl?: string };
    await http().put('/v1/sbg/seller/me/pay-way').set(s.auth).send({ payTo: s.phone }).expect(200);
    // Before one of us looked at their ID there is no page, and a link has no name before it.
    expect((await me()).handle).toBeUndefined();
    const early = (await link(s, from.did)).body;
    await checked(s);
    const { handle, pageUrl } = await me();
    expect(handle).toMatch(/^hana-b-\d+$/);
    expect(pageUrl).toMatch(new RegExp(`/@${handle}$`));
    const made = (await http().post('/v1/sbg/seller/me/links').set(s.auth).set('x-sbg-lang', 'nl').send({ what: 'Tas "Zon" & riem', photoRef: await photo(s.auth, 'goods'), price: 900, size: 'S', pieces: 1, deliveryBy: 'buyer', lookFirst: true, dropOffDid: from.did, days: 7, nothingForbidden: true, onPage: false }).expect(201)).body;
    expect(made).toMatchObject({ onPage: false, url: expect.stringMatching(new RegExp(`/@${handle}/[A-Z0-9]{5}-[A-Z0-9]{5}$`)) });
    // The first link's address has the name in it too from now on; the code alone is what opens it.
    expect((await http().get('/v1/sbg/seller/me/sales').set(s.auth).expect(200)).body.links.every((l: { url: string }) => l.url.includes(`/@${handle}/`))).toBe(true);
    expect((await links('look', { code: made.code }).expect(200)).body.page).toBe(handle);

    // The page: what is on it, for everybody, with nothing of the seller's number.
    const page = async () => (await http().get(`/v1/sbg/profiles/${handle}`).expect(200)).body as { sale: { links: Array<{ code: string }>; takes: boolean } };
    const read = await page();
    expect(read).toMatchObject({ kind: 'seller', name: s.name, country: 'KE', sale: { takes: true, links: [{ code: early.code, what: 'Blue dress, size M', price: 1500, currency: 'KES', left: 3 }] } });
    expect(JSON.stringify(read)).not.toContain(s.phone.slice(4));
    // Put on it, and taken off again; only by the seller themselves.
    const putOn = (id: string, onPage: boolean, auth = s.auth) => http().post(`/v1/sbg/seller/me/links/${id}/page`).set(auth).send({ onPage });
    expect((await putOn(made.linkId, true).expect(200)).body.onPage).toBe(true);
    expect((await page()).sale.links.map((l) => l.code).sort()).toEqual([early.code, made.code].sort());
    await putOn(early.linkId, false).expect(200);
    expect((await page()).sale.links.map((l) => l.code)).toEqual([made.code]);
    await putOn(made.linkId, false, (await ready()).auth).expect(404);

    // The preview: in the language the seller made the link in, with nothing of a name or a text read as a page's own code.
    const card = await http().get(`/v1/sbg/order-links/${made.code}/card`).expect(200).expect('content-type', /text\/html/);
    expect(card.text).toContain('Tas &quot;Zon&quot; &amp; riem');
    expect(card.text).toContain('bekijk het eerst');
    expect(card.text).not.toContain('<b>');
    expect(card.text).toContain('content="noindex"');
    expect(card.text).toMatch(new RegExp(`og:image" content="[^"]+/v1/sbg/order-links/${made.code}/photo"`));
    expect(card.text).toMatch(new RegExp(`og:url" content="[^"]+/@${handle}/`));
    await http().get(`/v1/sbg/order-links/${made.code}/photo`).expect(200).expect('content-type', /image\/png/).expect('cache-control', /public/);
    await http().get(`/v1/sbg/order-links/${made.code}/photo?size=small`).expect(200).expect('content-type', /image/);
    expect((await http().get(`/v1/sbg/order-links/page/${handle}/card`).expect(200)).text).toContain('/photo"');
    for (const nobody of ['ZZZZZZZZZZ/card', 'ZZZZZZZZZZ/photo', 'page/nobody-here/card']) await http().get(`/v1/sbg/order-links/${nobody}`).expect(404);

    // Stopped by our staff: the page stays, takes no orders, and does not say why. Closed: gone.
    await http().post(`/v1/sbg/seller/me/links/${made.linkId}/close`).set(s.auth).expect(200);
    expect((await http().get(`/v1/sbg/order-links/${made.code}/card`).expect(200)).text).toContain('Op deze link kan niet meer worden besteld');
    app.get(SellerService).stop(s.vendorId, true, 'Amina Otieno', 'A copy of a brand');
    const stopped = await page();
    expect(stopped.sale).toMatchObject({ takes: false, links: [] });
    expect(JSON.stringify(stopped)).not.toContain('A copy of a brand');
  });

  it('2026-12-31 — our own page for sellers shows what they sell for everybody, near a place or in the whole country, by chance, and never where they hand it in', async () => {
    // By the coast, far from the other shops of this file.
    const coast = shopIn('Pwani', -4.05);
    const [hana, sela] = [await ready(), await ready()];
    const mine: string[] = [];
    for (let i = 0; i < FOR_SALE_EACH + 1; i += 1) {
      const dress = (await link(hana, coast.did, { what: `Dress ${i}` })).body;
      mine.push(dress.code);
      await lookAt(hana, dress.linkId, { say: 'ok' }).expect(200);
    }
    const lamp = (await link(sela, coast.did, { what: 'Lamp', size: 'M', deliveryBy: 'seller' })).body;
    await lookAt(sela, lamp.linkId, { say: 'ok' }).expect(200);
    const quiet = (await link(sela, coast.did, { what: 'Agreed with one buyer', onPage: false })).body;
    const notYet = await aSeller();
    await http().put('/v1/sbg/seller/me/pay-way').set(notYet.auth).send({ payTo: notYet.phone }).expect(200);
    const unseen = (await link(notYet, coast.did, { what: 'Not looked at yet' })).body;
    type Shown = { near: boolean; items: Array<{ code: string; seller: string; page?: string }> };
    const forSale = async (query: Record<string, unknown>) => (await http().get('/v1/sbg/order-links/for-sale').query(query).expect(200).expect('cache-control', 'no-store')).body as Shown;
    const near = await forSale({ country: 'ke', lat: -4.1, lng: 36.8 });
    expect(near.near).toBe(true);
    // Each seller once before anybody comes twice, and no more than a few of one.
    expect(new Set(near.items.slice(0, 2).map((x) => x.seller))).toEqual(new Set([hana.name, sela.name]));
    expect(near.items.filter((x) => mine.includes(x.code))).toHaveLength(FOR_SALE_EACH);
    expect(near.items).toHaveLength(FOR_SALE_EACH + 1);
    expect(near.items.find((x) => x.code === lamp.code)).toEqual({ code: lamp.code, what: 'Lamp', price: 1500, currency: 'KES', size: 'M', deliveryBy: 'seller', seller: sela.name, page: expect.stringMatching(/^hana-/) });
    // What was agreed with one buyer, and a seller whose ID nobody looked at yet, are shown to nobody. Nor where anything is handed in, or a number.
    const said = JSON.stringify(near);
    for (const never of [quiet.code, unseen.code, coast.did, coast.shopName, hana.phone.slice(4), '"lat"']) expect(said).not.toContain(never);
    // Nothing near: the whole country's, and that is said. Another country, or none: nothing.
    const far = await forSale({ country: 'KE', lat: 3.9, lng: 41.8 });
    expect([far.near, far.items.length > 0]).toEqual([false, true]);
    expect((await forSale({ country: 'KE' })).near).toBe(false);
    for (const query of [{ country: 'ZZ' }, {}, { country: 'KE', lat: 'x', lng: 'y' }]) expect((await forSale(query)).near).toBe(false);
    expect((await forSale({ country: 'ZZ' })).items).toEqual([]);
    // Taken off the page, or its seller stopped: gone at once, though the country is read once a minute.
    await http().post(`/v1/sbg/seller/me/links/${lamp.linkId}/page`).set(sela.auth).send({ onPage: false }).expect(200);
    app.get(SellerService).stop(hana.vendorId, true, 'Amina Otieno', 'A copy of a brand');
    expect((await forSale({ country: 'KE', lat: -4.1, lng: 36.8 })).items.map((x) => x.seller)).not.toEqual(expect.arrayContaining([hana.name]));
    app.get(SellerService).stop(hana.vendorId, false, 'Amina Otieno');
    expect((await forSale({ country: 'KE', lat: -4.1, lng: 36.8 })).items.length).toBe(FOR_SALE_EACH);
    // Two of a country's staff keep it off our page: selling with a link goes on there.
    const tick = (shown: boolean) => {
      const list = app.get(CountryChecklistService);
      list.tick('KE', 'chat_sales', { value: { on: true, shown }, source: 'The authority asked for it' }, { name: 'Amina Otieno', key: 'operator:1' });
      list.confirm('KE', 'chat_sales', { name: 'Boris Mwangi', key: 'operator:2' });
    };
    tick(false);
    expect(await forSale({ country: 'KE' })).toEqual({ items: [], near: false });
    expect((await links('look', { code: mine[0] }).expect(200)).body.state).toBe('open');
    tick(true);
    expect((await forSale({ country: 'KE' })).items.length).toBeGreaterThan(0);
  });

  it('2026-12-31 — of a new seller one of us looks at each photo before it stands on our own page; from three good sales it stands there by itself', async () => {
    const shop = shopIn('Ziwa', -0.1);
    const s = await ready();
    const mine: string[] = [];
    const forSale = async () => ((await http().get('/v1/sbg/order-links/for-sale').query({ country: 'KE', lat: -0.1, lng: 36.8 }).expect(200)).body.items as Array<{ code: string }>).map((x) => x.code).filter((c) => mine.includes(c));
    const sales = async () => (await http().get('/v1/sbg/seller/me/sales').set(s.auth).expect(200)).body.links as Array<Record<string, unknown>>;
    const [good, dull] = [(await link(s, shop.did, { what: 'Red shoes' })).body, (await link(s, shop.did, { what: 'Something dark' })).body];
    const quiet = (await link(s, shop.did, { what: 'For one buyer', onPage: false })).body;
    mine.push(good.code, dull.code, quiet.code);
    expect([good.ours, dull.ours, quiet.ours]).toEqual(['waits', 'waits', undefined]);
    // The seller waits for nobody: the link takes orders, and stands on their own page.
    expect((await links('look', { code: good.code }).expect(200)).body.state).toBe('open');
    expect(await forSale()).toEqual([]);
    const waiting = (await toLook()).filter((t) => t.seller === s.name);
    expect(waiting.map((t) => t.what).sort()).toEqual(['Red shoes', 'Something dark']);
    expect(waiting[0]).toMatchObject({ ours: 'waits', photo: true, downBefore: 0, wentWell: 0, reports: [], country: 'KE', currency: 'KES' });
    expect(JSON.stringify(waiting)).not.toContain(s.phone.slice(4));
    await http().get(`/v1/sbg/sellers/${s.vendorId}/things/${good.linkId}/photo`).set(staff).expect(200).expect('content-type', /image/);
    // Yes; and not on our page, with why, which its seller reads. Its link goes on.
    expect(((await lookAt(s, good.linkId, { say: 'ok' }).expect(200)).body.items as Thing[]).some((t) => t.linkId === good.linkId)).toBe(false);
    expect((await lookAt(s, dull.linkId, { say: 'off' })).body.code).toBe('REASON_REQUIRED');
    await lookAt(s, dull.linkId, { say: 'off', reason: 'The photo is too dark to see what it is' }).expect(200);
    // The page reads a country once a minute.
    (app.get(SaleService) as unknown as { forSaleIn: Map<string, unknown> }).forSaleIn.clear();
    expect((await toLook()).filter((t) => t.seller === s.name)).toEqual([]);
    expect(await forSale()).toEqual([good.code]);
    expect((await sales()).find((l) => l.linkId === dull.linkId)).toMatchObject({ open: true, ours: 'no', said: { down: false, why: 'The photo is too dark to see what it is' } });
    expect((await links('look', { code: dull.code }).expect(200)).body.state).toBe('open');
    // Nobody but our staff, and not on a thing of somebody else.
    await http().get('/v1/sbg/sellers/things').set(s.auth).expect(403);
    await http().post(`/v1/sbg/sellers/${(await ready()).vendorId}/things/${good.linkId}/look`).set(staff).send({ say: 'ok' }).expect(404);
    // Three sales that went well: the next one stands there by itself.
    const [to, more] = [shopIn('Kiosk', -1.3), (await link(s, shop.did, { what: 'Hat', pieces: 5, deliveryBy: 'seller' })).body];
    expect(more.ours).toBe('waits');
    for (let i = 0; i < 3; i += 1) {
      const b = await order(more.code, to.did, `Buyer ${i}`);
      const otp = arrives(b.parcelId);
      app.get(SaleService).proveBuyer(to.did, b.parcelId, otp);
      app.get(SaleService).saidPaidAtCounter(to.did, b.parcelId);
      await http().post(`/v1/sbg/seller/me/orders/${b.orderId}/money`).set(s.auth).send({ here: true }).expect(200);
      expect(await handsOver(await shopToken(to.did), to.did, b.parcelId, otp)).toBe('Delivered');
    }
    expect((await sales()).find((l) => l.linkId === more.linkId)).toMatchObject({ ours: 'shown' });
    // …until something of theirs is taken down: from then on we look at each again.
    await http().post(`/v1/sbg/sellers/${s.vendorId}/things/${good.linkId}/down`).set(staff).send({ down: true, reason: 'A copy of a brand' }).expect(200);
    expect((await link(s, shop.did, { what: 'Belt' })).body.ours).toBe('waits');
    expect((await toLook()).find((t) => t.what === 'Belt')).toMatchObject({ downBefore: 1 });
  });

  it('2026-12-31 — whoever sees a thing tells us, one of us takes that one thing down with why, and both sides hear it', async () => {
    const from = shopIn('Duka', -0.4);
    const to = shopIn('Kiosk', -1.3);
    const s = await ready();
    const [bag, scarf] = [(await link(s, from.did, { what: 'Brand bag' })).body, (await link(s, from.did, { what: 'Scarf' })).body];
    await lookAt(s, scarf.linkId, { say: 'ok' }).expect(200);
    const b = await order(bag.code, to.did);
    const tell = (body: Record<string, unknown>, lang = 'nl') => http().post('/v1/sbg/order-links/report').set('x-sbg-lang', lang).send(body);
    await tell({ code: bag.code, why: 'ugly' }).expect(400);
    await tell({ code: 'ZZZZ-ZZZZ-ZZ', why: 'fake' }).expect(404);
    const teller = `teller-${tag}@example.com`;
    expect((await tell({ code: bag.code, why: 'fake', words: 'The logo is wrong', email: teller }).expect(200)).body).toEqual({ got: true });
    await tell({ code: scarf.code, why: 'other' }).expect(200);
    // Reported first, with what was said and never an address; what one of us had seen before stays on our page meanwhile.
    const waiting = (await toLook()).filter((t) => t.seller === s.name);
    expect(waiting.map((t) => [t.what, t.ours, t.reports.length])).toEqual([['Brand bag', 'waits', 1], ['Scarf', 'shown', 1]]);
    expect(waiting[0].reports[0]).toEqual({ at: expect.any(String), why: 'fake', words: 'The logo is wrong', hears: true });
    expect(JSON.stringify(waiting)).not.toContain(teller);
    // Taken down: no order, no photo, not on their page. Whoever ordered goes on, and sees what they ordered.
    const down = { down: true, reason: 'A copy of a brand' };
    const seller = (await http().post(`/v1/sbg/sellers/${s.vendorId}/things/${bag.linkId}/down`).set(staff).send(down).expect(200)).body as { things: Thing[] };
    expect(seller.things.find((t) => t.linkId === bag.linkId)).toMatchObject({ look: { say: 'down', reason: 'A copy of a brand', by: expect.any(String) }, open: false, openOrders: 1, reports: [] });
    expect((await links('look', { code: bag.code, photo: true }).expect(200)).body).toMatchObject({ state: 'off' });
    expect((await links('look', { code: bag.code, photo: true }).expect(200)).body.photo).toBeUndefined();
    expect((await links('look', { code: bag.code, photo: true, session: b.session }).expect(200)).body).toMatchObject({ photo: expect.stringContaining('data:image'), mine: { state: 'placed' } });
    await http().get(`/v1/sbg/order-links/${bag.code}/photo`).expect(404);
    await http().get(`/v1/sbg/sellers/${s.vendorId}/things/${bag.linkId}/photo`).set(staff).expect(200);
    expect((await links('code', { code: bag.code, phone: phoneNo() })).body.params).toEqual({ link: 'off' });
    const read = (await http().get('/v1/sbg/seller/me/sales').set(s.auth).expect(200)).body.links.find((l: { linkId: string }) => l.linkId === bag.linkId);
    expect(read).toMatchObject({ open: false, ours: 'no', said: { down: true, why: 'A copy of a brand' } });
    expect(JSON.stringify(read)).not.toContain('operator');
    const bell = (await http().get('/v1/sbg/notifications/inbox').set(s.auth).expect(200)).body;
    expect(JSON.stringify(bell)).toMatch(/Brand bag was taken down.*Why: A copy of a brand/);
    // Whoever told us hears it in the language they wrote from.
    const mail = app.get(OutboxMailSender).recent(teller)[0];
    expect(mail.text).toMatch(/Bedankt dat je ons over “Brand bag” van .* hebt verteld.*weggehaald/);
    expect(mail.text).toContain('The logo is wrong');
    // Put back, and it takes orders again.
    await http().post(`/v1/sbg/sellers/${s.vendorId}/things/${bag.linkId}/down`).set(staff).send({ down: false }).expect(200);
    expect((await links('look', { code: bag.code }).expect(200)).body.state).toBe('open');
  });

  it('2026-12-31 — a buyer who never comes: three orders open at most, and after two parcels nobody came for, none for ninety days', async () => {
    const from = shopIn('Duka', -1.28);
    const to = shopIn('Kiosk', -1.3);
    const counter = await shopToken(to.did);
    // Of two sellers: the count is the buyer's, whoever they buy from.
    const [s, other] = [await ready(), await ready()];
    const phone = phoneNo();
    const made = [];
    for (let i = 0; i < BUYER_OPEN_MOST + 2; i += 1) made.push((await link(i % 2 ? other : s, from.did, { what: `Dress ${i}` })).body);
    const tries = async (code: string, who = phone) => {
      freshLimits();
      const otp = (await links('code', { code, phone: who }).expect(200)).body.code as string;
      return links('place', { code, phone: who, otp, name: 'Sara', shopDid: to.did });
    };
    expect((await links('look', { code: made[0].code }).expect(200)).body.limit).toEqual({ open: 3, missed: 2, days: 90 });
    const orders = [];
    for (let i = 0; i < BUYER_OPEN_MOST; i += 1) orders.push(await order(made[i].code, to.did, 'Sara', phone));
    const full = await tries(made[3].code);
    expect([full.status, full.body.code, full.body.params]).toEqual([400, 'INVALID_STATE', { open: 3 }]);
    expect(full.body.detail).toMatch(/3 orders open/);
    // Asking for the code says nothing of it: whoever types a number that is not theirs reads nothing about its owner.
    freshLimits();
    await links('code', { code: made[4].code, phone }).expect(200);

    // They come for the first, look, and say no: that is what looking is for, and it counts for nothing.
    const otp = arrives(orders[0].parcelId);
    await http().post(`/v1/sbg/sales/at/${orders[0].parcelId}/code`).set(counter).send({ otp }).expect(200);
    await http().post(`/v1/sbg/sales/at/${orders[0].parcelId}/unwanted`).set(counter).send({ why: 'not_as_shown' }).expect(200);
    // For the second nobody comes.
    const nobodyComes = (parcelId: string) => {
      arrives(parcelId);
      app.get(ParcelService).get(parcelId).status = 'Unclaimed';
      app.get(SaleService).sweep();
    };
    nobodyComes(orders[1].parcelId);
    expect((await links('mine', { code: made[1].code, session: orders[1].session }).expect(200)).body).toMatchObject({ state: 'at_shop', missed: true });
    expect((await links('mine', { code: made[1].code, session: orders[1].session }).expect(200)).body.pausedUntil).toBeUndefined();
    const fourth = (await tries(made[3].code).then((r) => r.body)) as { session: string; order: { parcelId: string } };
    // Of the third they say from home that they do not want it, when it stands at the shop: the second one.
    arrives(orders[2].parcelId);
    const said = (await links('unwanted', { code: made[2].code, session: orders[2].session }).expect(200)).body;
    expect(said).toMatchObject({ state: 'unwanted', missed: true, pausedUntil: expect.any(String) });
    expect(Date.parse(said.pausedUntil) - Date.now()).toBeGreaterThan((BUYER_PAUSE_DAYS - 1) * DAY);
    const no = await tries(made[4].code);
    expect([no.status, no.body.code, no.body.params]).toEqual([403, 'FORBIDDEN', { paused: said.pausedUntil, parcelId: orders[2].parcelId }]);
    expect(no.body.detail).toMatch(/did not come for 2 parcels.*order again from .*with the number/);
    // What they ordered already goes on, and nobody else is held back.
    expect((await links('mine', { code: made[3].code, session: fourth.session }).expect(200)).body.state).toBe('placed');
    expect((await tries(made[4].code, phoneNo())).status).toBe(200);

    // They come for the second after all: one is left, and they may order.
    const late = app.get(ParcelService).get(orders[1].parcelId).otp!;
    await http().post(`/v1/sbg/sales/at/${orders[1].parcelId}/code`).set(counter).send({ otp: late }).expect(200);
    await http().post(`/v1/sbg/sales/at/${orders[1].parcelId}/unwanted`).set(counter).send({ why: 'changed_mind' }).expect(200);
    const again = await order(made[4].code, to.did, 'Sara', phone);
    expect((await links('mine', { code: made[2].code, session: orders[2].session }).expect(200)).body.pausedUntil).toBeUndefined();
    // Again nobody comes, and one of us lets them order: the shop was closed.
    nobodyComes(again.parcelId);
    const next = (await link(s, from.did, { what: 'Coat' })).body;
    expect((await tries(next.code)).body.code).toBe('FORBIDDEN');
    const seen = (await http().get(`/v1/sbg/sales/${again.parcelId}`).set(staff).expect(200)).body;
    expect(seen).toMatchObject({ buyerPausedUntil: expect.any(String), buyerMissed: 2 });
    // Whoever looks the parcel up in the console reads there that it was sold in a chat; a shop is not told so in as many words.
    expect((await http().get(`/v1/sbg/parcels/${again.parcelId}`).set(staff).expect(200)).body.soldInChat).toBe(true);
    expect((await http().get(`/v1/sbg/parcels/${again.parcelId}`).set(counter).expect(200)).body.soldInChat).toBeUndefined();
    await http().post(`/v1/sbg/sales/${again.parcelId}/buyer-orders-again`).set(s.auth).expect(403);
    expect((await http().post(`/v1/sbg/sales/${again.parcelId}/buyer-orders-again`).set(staff).expect(200)).body.buyerPausedUntil).toBeUndefined();
    expect((await tries(next.code)).status).toBe(200);
    expect(SALE_KEPT_DAYS).toBeGreaterThanOrEqual(BUYER_PAUSE_DAYS); // a number is known for as long as it is held back
  });

  it('2026-12-31 — a country turns the limit for buyers off by itself, and selling goes on', async () => {
    const from = shopIn('Duka', -1.28);
    const s = await ready();
    const made = (await link(s, from.did)).body;
    const tick = (limit: boolean) => {
      const list = app.get(CountryChecklistService);
      list.tick('KE', 'chat_sales', { value: { on: true, limit }, source: 'The authority asked for it' }, { name: 'Amina Otieno', key: 'operator:1' });
      list.confirm('KE', 'chat_sales', { name: 'Boris Mwangi', key: 'operator:2' });
    };
    tick(false);
    const seen = (await links('look', { code: made.code }).expect(200)).body;
    expect([seen.state, seen.limit]).toEqual(['open', undefined]);
    tick(true);
    expect((await links('look', { code: made.code }).expect(200)).body.limit).toBeDefined();
  });

  it('where buyers pay is read back as its last four, and a change asks the PIN; a mistyped IBAN is not kept', async () => {
    const s = await aSeller();
    const put = (body: Record<string, unknown>) => http().put('/v1/sbg/seller/me/pay-way').set(s.auth).send(body);
    expect((await put({ payTo: 'NL91 ABNA 0417 1643 01' }).expect(400)).body.detail).toMatch(/IBAN/);
    const first = await put({ payTo: 'NL91 ABNA 0417 1643 00, H. Tadesse' }).expect(200);
    expect(first.body.payWay).toEqual({ ends: '4300', setAt: expect.any(String), asksPin: true });
    expect(JSON.stringify((await http().get('/v1/sbg/seller/me').set(s.auth).expect(200)).body)).not.toMatch(/0417|Tadesse/);
    // Somebody holding the open phone: no PIN, a wrong one, and then the seller themselves.
    expect((await put({ payTo: 'NL02 ABNA 0123 4567 89' }).expect(400)).body).toMatchObject({ code: 'FIELD_REQUIRED', params: { field: 'pin' } });
    expect((await put({ payTo: 'NL02 ABNA 0123 4567 89', pin: '99999' }).expect(403)).body.code).toBe('PIN_WRONG');
    expect((await put({ payTo: 'NL02 ABNA 0123 4567 89', pin: '48261' }).expect(200)).body.payWay).toMatchObject({ ends: '6789', pausedUntil: expect.any(String) });
  });

  it('a seller paid on the account of one we stopped is shown to staff, who decide', async () => {
    const [a, b] = [await ready(), await aSeller()];
    const pay = (auth: Record<string, string>, body: Record<string, unknown>) => http().put('/v1/sbg/seller/me/pay-way').set(auth).send(body).expect(200);
    await http().post(`/v1/sbg/sellers/${a.vendorId}/stop`).set(staff).send({ stop: true, reason: 'Took money, sent nothing' }).expect(200);
    const mine = async () => ((await http().get('/v1/sbg/sellers/to-check').set(staff).expect(200)).body.items as Array<{ vendorId: string; photoRef?: string; twin?: Record<string, string> }>).find((x) => x.vendorId === b.vendorId);
    // The same number, typed another way: beside the ID while that waits, and on its own once it was looked at.
    await pay(b.auth, { payTo: `M-Pesa ${a.phone.replace('+254', '0')}` });
    expect(await mine()).toBeUndefined();
    await http().post('/v1/sbg/seller/me/id-photo').set(b.auth).send({ photoRef: await photo(b.auth, 'kyc_id') }).expect(200);
    const waiting = (await mine())!;
    expect(waiting.twin).toMatchObject({ name: a.name, country: 'KE', reason: 'Took money, sent nothing' });
    await http().post(`/v1/sbg/sellers/${b.vendorId}/id-photo-decision`).set(staff).send({ photoRef: waiting.photoRef, ok: true }).expect(200);
    expect(await mine()).toMatchObject({ twin: { name: a.name } });
    expect((await mine())!.photoRef).toBeUndefined();
    expect(JSON.stringify(await mine())).not.toContain(a.phone.slice(4));
    // The seller is not told, and nobody but staff decides.
    expect(JSON.stringify((await http().get('/v1/sbg/seller/me').set(b.auth).expect(200)).body)).not.toContain('twin');
    const decide = (body: Record<string, unknown>, who = staff) => http().post(`/v1/sbg/sellers/${b.vendorId}/account-decision`).set(who).send(body);
    await decide({ ok: true }, b.auth).expect(403);
    await decide({ ok: true }).expect(200);
    expect(await mine()).toBeUndefined();
    expect((await http().get(`/v1/sbg/sellers/${b.vendorId}`).set(staff).expect(200)).body.twin).toMatchObject({ name: a.name });
    expect((await decide({ ok: false })).body.code).toBe('REASON_REQUIRED');
    await decide({ ok: false, reason: 'The same person again' }).expect(200);
    expect((await http().get('/v1/sbg/seller/me').set(b.auth).expect(200)).body.stoppedWhy).toBe('The same person again');
  });

  it('the buyer looks, pays the seller, the seller says the money is there, and only then it is handed over', async () => {
    const from = shopIn('Duka', -1.28);
    const to = shopIn('Kiosk', -1.3);
    const counter = await shopToken(to.did);
    const s = await ready();
    const made = (await link(s, from.did)).body;
    const b = await order(made.code, to.did);
    expect(b.total).toBeGreaterThan(1500); // the delivery on top

    const at = (path: string) => `/v1/sbg/sales/at/${b.parcelId}${path}`;
    // The seller reads the order, the last digits of the number and the code to hand it in with; never the buyer’s digits.
    const placed = (await http().get('/v1/sbg/seller/me/sales').set(s.auth).expect(200)).body.orders[0];
    expect(placed).toMatchObject({ orderId: b.orderId, state: 'placed', buyer: 'Sara', tail: b.phone.slice(-3), handIn: expect.stringContaining('<svg') });
    expect(JSON.stringify(placed)).not.toContain(b.phone);
    // Not there yet: no number to pay on, and saying so is refused.
    const early = (await links('mine', { code: made.code, session: b.session }).expect(200)).body;
    expect(early.pay).toBeUndefined();
    expect((await links('paid', { code: made.code, session: b.session })).body.detail).toMatch(/not at the shop yet/);

    const otp = arrives(b.parcelId);
    expect((await links('mine', { code: made.code, session: b.session }).expect(200)).body).toMatchObject({ state: 'at_shop', code: otp, pay: { payTo: s.phone } });
    // The seller’s own Send app shows the parcel, and not the digits that open it.
    const sent = (await http().get('/v1/sbg/identity/my-parcels').set(s.person)).body;
    expect(JSON.stringify(sent)).not.toContain(`"${otp}"`);

    // Every door that hands a parcel over says no.
    expect((await http().post(`/v1/sbg/parcels/${b.parcelId}/pickup`).set(counter).send({ agentDid: to.did, otp, deliveredPhotoRef: 'p' })).status).toBeGreaterThanOrEqual(400);
    expect(() => app.get(ParcelService).pickup(b.parcelId, to.did, otp, 'photo')).toThrow(/Not paid yet/);

    // The counter: the digits first, then the look, then the money.
    expect((await http().post(at('/paid')).set(counter)).body.detail).toMatch(/four digits first/);
    await http().post(at('/code')).set(counter).send({ otp: otp === '0000' ? '1111' : '0000' }).expect(400);
    expect((await http().post(at('/code')).set(counter).send({ otp }).expect(200)).body).toMatchObject({ shown: true, state: 'at_shop', lookFirst: true });
    expect((await links('paid', { code: made.code, session: b.session, reference: 'QX12' }).expect(200)).body).toMatchObject({ state: 'said_paid', reference: 'QX12' });
    expect(() => app.get(ParcelService).pickup(b.parcelId, to.did, otp, 'photo')).toThrow(/Not paid yet/);

    // The seller does not see it, looks again, and it is there.
    expect((await http().post(`/v1/sbg/seller/me/orders/${b.orderId}/money`).set(s.auth).send({ here: false }).expect(200)).body.state).toBe('not_seen');
    expect((await http().post(`/v1/sbg/seller/me/orders/${b.orderId}/money`).set(s.auth).send({ here: true }).expect(200)).body).toMatchObject({ state: 'paid', paidBy: 'seller' });
    expect((await http().get(at('')).set(counter).expect(200)).body).toMatchObject({ state: 'paid' });
    expect(await handsOver(counter, to.did, b.parcelId, otp)).toBe('Delivered');
    expect((await links('mine', { code: made.code, session: b.session }).expect(200)).body.state).toBe('done');
    expect((await http().get('/v1/sbg/seller/me').set(s.auth).expect(200)).body).toMatchObject({ open: 0, wentWell: 1 });
  });

  it('too many wrong digits close the code: the page of the order says so, a new one is taken there, and its seller is not told of it', async () => {
    const from = shopIn('Duka', -1.28);
    const to = shopIn('Kiosk', -1.3);
    const counter = await shopToken(to.did);
    const s = await ready();
    const made = (await link(s, from.did)).body;
    const b = await order(made.code, to.did, 'Dawit');
    const otp = arrives(b.parcelId);
    const mine = async () => (await links('mine', { code: made.code, session: b.session }).expect(200)).body;
    // While it works, a new one is not made.
    expect((await links('new-code', { code: made.code, session: b.session }).expect(200)).body.code).toBe(otp);
    for (let i = 0; i < 5; i += 1) await http().post(`/v1/sbg/sales/at/${b.parcelId}/code`).set(counter).send({ otp: otp === '0000' ? '1111' : '0000' });
    expect(await mine()).toMatchObject({ codeClosed: true });
    expect((await mine()).code).toBeUndefined();
    await links('new-code', { code: made.code, session: b.session.split('').reverse().join('') }).expect(403);
    const fresh = (await links('new-code', { code: made.code, session: b.session }).expect(200)).body;
    expect([fresh.code, fresh.codeClosed]).toEqual([expect.stringMatching(/^\d{4}$/), undefined]);
    expect(fresh.code).not.toBe(otp);
    expect((await http().post(`/v1/sbg/sales/at/${b.parcelId}/code`).set(counter).send({ otp: fresh.code }).expect(200)).body.shown).toBe(true);
    // Staff: the order page is where it is read, its buyer is the only one to call, and what was ordered stands beside the question.
    const desk = (await http().get(`/v1/sbg/parcels/${b.parcelId}/release-code`).query({ by: 'Amina' }).set(staff).expect(200)).body;
    expect(desk).toMatchObject({ readers: ['order'], call: ['receiver'], held: { ordered: expect.any(String), seller: s.name } });
    expect(JSON.stringify(desk)).not.toContain(fresh.code);
    await new Promise((r) => setTimeout(r, 50));
    expect(app.get(NotificationService).inboxFor(s.personDid).map((n) => n.title)).not.toContain('The pickup code has changed');
  });

  it('a seller who does not answer: asked again, then a case our staff decide with why, and both read it', async () => {
    const from = shopIn('Duka', -1.28);
    const to = shopIn('Kiosk', -1.3);
    const counter = await shopToken(to.did);
    const s = await ready();
    const made = (await link(s, from.did)).body;
    const b = await order(made.code, to.did, 'Dawit');
    const otp = arrives(b.parcelId);
    await http().post(`/v1/sbg/sales/at/${b.parcelId}/code`).set(counter).send({ otp }).expect(200);
    // No internet at the counter: the shop says it for them.
    await http().post(`/v1/sbg/sales/at/${b.parcelId}/paid`).set(counter).expect(200);
    app.get(SaleService).sweep(Date.now() + (SALE_REMIND_MIN + 1) * MIN);
    const flags = () => app.get(MonitorService).flags().filter((f) => f.type === 'Sale_Unanswered' && f.subject === b.parcelId);
    const saidAgo = (minutes: number) => Object.assign(app.get(ParcelService).get(b.parcelId).sale!, { waitingSince: new Date(Date.now() - minutes * MIN).toISOString() });
    saidAgo(SALE_STAFF_MIN - 5);
    expect(flags()).toEqual([]);
    saidAgo(SALE_STAFF_MIN + 1);
    expect(flags()).toHaveLength(1);

    const decide = (body: Record<string, unknown>) => http().post(`/v1/sbg/sales/${b.parcelId}/decision`).set(staff).send(body);
    expect((await http().get(`/v1/sbg/sales/${b.parcelId}`).set(staff).expect(200)).body).toMatchObject({ seller: s.name, buyer: 'Dawit', state: 'said_paid' });
    await decide({ paid: false, reason: 'x' }).expect(400);
    await decide({ paid: false, reason: 'The bank of the seller shows no payment' }).expect(200);
    expect((await links('mine', { code: made.code, session: b.session }).expect(200)).body).toMatchObject({ state: 'at_shop', staffNo: 'The bank of the seller shows no payment' });
    expect(flags()).toEqual([]);
    await links('paid', { code: made.code, session: b.session }).expect(200);
    await decide({ paid: true, reason: 'The seller sent us the message of the bank' }).expect(200);
    // Both read why.
    const yes = { state: 'paid', staffYes: 'The seller sent us the message of the bank' };
    expect((await links('mine', { code: made.code, session: b.session }).expect(200)).body).toMatchObject(yes);
    expect((await http().get('/v1/sbg/seller/me/sales').set(s.auth).expect(200)).body.orders[0]).toMatchObject(yes);
    expect(await handsOver(counter, to.did, b.parcelId, otp)).toBe('Delivered');
  });

  it('goods the buyer does not take: the digits open nothing, and the seller sends them home or collects them there', async () => {
    const from = shopIn('Duka', -1.28);
    const to = shopIn('Kiosk', -1.3);
    const counter = await shopToken(to.did);
    const s = await ready();
    const made = (await link(s, from.did)).body;
    const [a, b] = [await order(made.code, to.did, 'Sara'), await order(made.code, to.did, 'Liya')];
    for (const o of [a, b]) {
      const otp = arrives(o.parcelId);
      expect((await http().post(`/v1/sbg/seller/me/orders/${o.orderId}/back`).set(s.auth).send({ way: 'here' })).body.detail).toMatch(/can still collect it/);
      await http().post(`/v1/sbg/sales/at/${o.parcelId}/code`).set(counter).send({ otp }).expect(200);
      expect((await http().post(`/v1/sbg/sales/at/${o.parcelId}/unwanted`).set(counter).send({ why: 'not_as_shown' }).expect(200)).body.state).toBe('unwanted');
      expect(() => app.get(ParcelService).pickup(o.parcelId, to.did, otp, 'photo')).toThrow(/did not want this parcel/);
    }
    // Collected where it is: new digits, the seller’s alone, and it ends as returned and not as delivered.
    const here = (await http().post(`/v1/sbg/seller/me/orders/${a.orderId}/back`).set(s.auth).send({ way: 'here' }).expect(200)).body;
    expect(here).toMatchObject({ state: 'back', back: { way: 'here', shopDid: to.did, code: expect.stringMatching(/^\d{4}$/) } });
    expect(await handsOver(counter, to.did, a.parcelId, here.back.code)).toBe('Returned');
    // Sent home: a parcel of its own to the shop it was handed in at.
    const row = ((await http().get('/v1/sbg/seller/me/sales').set(s.auth).expect(200)).body.orders as Array<{ orderId: string; state: string; homePrice?: number }>).find((x) => x.orderId === b.orderId)!;
    expect(row).toMatchObject({ state: 'unwanted', homePrice: expect.any(Number) });
    const home = (await http().post(`/v1/sbg/seller/me/orders/${b.orderId}/back`).set(s.auth).send({ way: 'home' }).expect(200)).body;
    expect(home).toMatchObject({ state: 'back', back: { way: 'home', shopDid: from.did } });
    // Taken back by its seller, it is still found as sold in a chat by whoever helps its buyer.
    expect((await http().get(`/v1/sbg/parcels/${b.parcelId}`).set(staff).expect(200)).body).toMatchObject({ soldInChat: true });
  });

  it('what is done with its parcel in the Send app is what the order says: called off there, or handed in at another shop', async () => {
    const from = shopIn('Duka', -1.28);
    const other = shopIn('Mall', -1.29);
    const to = shopIn('Kiosk', -1.3);
    const s = await ready();
    const made = (await link(s, from.did)).body;
    const [a, b] = [await order(made.code, to.did, 'Sara'), await order(made.code, to.did, 'Liya')];
    const row = async (id: string) => ((await http().get('/v1/sbg/seller/me/sales').set(s.auth).expect(200)).body.orders as Array<{ orderId: string }>).find((x) => x.orderId === id);
    const moves = app.get(DropOffMoveService);
    moves.move(a.parcelId, other.did, moves.preview(a.parcelId, other.did).now, s.personDid);
    expect(await row(a.orderId)).toMatchObject({ state: 'placed', dropOffDid: other.did, total: a.total });
    await http().post(`/v1/sbg/identity/parcels/${b.parcelId}/cancel`).set(s.person).expect(201);
    const over = { state: 'cancelled', cancelledBy: 'seller' };
    expect(await row(b.orderId)).toMatchObject(over);
    expect((await links('mine', { code: made.code, session: b.session }).expect(200)).body).toMatchObject(over);
    app.get(SaleService).sweep();
    expect(await row(b.orderId)).toMatchObject({ ...over, endedAt: expect.any(String) });
    // The shop it goes to: on its list as sold in a chat; and to its buyer as that shop says where it is.
    expect(operationalParcelView(app.get(ParcelService).get(a.parcelId))).toMatchObject({ sale: { orderId: a.orderId, paid: false } });
    expect((await links('mine', { code: made.code, session: a.session }).expect(200)).body.shop).toMatchObject({ shopName: to.shopName, landmark: 'by the market', lat: -1.3 });
  });

  it('2026-12-31 — a seller’s own phone and PIN sign a computer in to their store, and out again', async () => {
    const s = await aSeller();
    const device = (await http().post('/v1/sbg/computers/ask').send({ app: 'vendor' }).expect(201)).body as { code: string; secret: string };
    // Their phone's key is the one they signed up with.
    const keys = { code: device.code, devices: ['dvc_x', s.device] };
    expect((await http().post('/v1/sbg/computers/look').set(s.auth).send(keys).expect(200)).body).toMatchObject({ app: 'vendor', fits: true, which: 1 });
    expect((await http().post('/v1/sbg/computers/connect').set(s.auth).send({ ...keys, secret: '11223' }).expect(403)).body.code).toBe('PIN_WRONG');
    await http().post('/v1/sbg/computers/connect').set(s.auth).send({ ...keys, secret: '48261', keep: true, who: s.phone }).expect(200);
    const got = (await http().post('/v1/sbg/computers/collect').send({ secret: device.secret }).expect(200)).body;
    expect(got).toMatchObject({ state: 'connected', who: s.phone, device: expect.stringMatching(/^dvc_/), signIn: { vendorId: s.vendorId, did: s.did, seller: true } });
    const onComputer = bearer(got.signIn.token.access_token);
    expect((await http().get('/v1/sbg/seller/me').set(onComputer).expect(200)).body.vendorId).toBe(s.vendorId);
    const list = (await http().post('/v1/sbg/account/pin-devices').set(s.auth).send({ devices: [s.device] }).expect(201)).body.devices as Array<{ computer?: { id: string } }>;
    expect((await http().post('/v1/sbg/computers/disconnect').set(s.auth).send({ id: list.find((d) => d.computer)!.computer!.id }).expect(200)).body).toEqual({ disconnected: true });
    await http().get('/v1/sbg/seller/me').set(onComputer).expect(401);
    await http().get('/v1/sbg/seller/me').set(s.auth).expect(200);
  });

  it('a seller who muted their account takes no orders; one who closed it is forgotten, with the number their buyers paid on', async () => {
    const from = shopIn('Duka', -1.28);
    const s = await ready();
    const made = (await link(s, from.did)).body;
    const state = async () => (await links('look', { code: made.code }).expect(200)).body;
    const persons = app.get(PersonService);
    persons.mute(s.personDid);
    expect((await state()).state).toBe('off');
    persons.unmute(s.personDid);
    expect((await state()).state).toBe('open');
    persons.markClosable(s.personDid, Date.now());
    await app.get(AccountClosingService).close(s.personDid, '48261');
    expect(await state()).toMatchObject({ state: 'off', seller: 'Closed account' });
    expect(app.get(SellerService).find(s.vendorId)).toBeUndefined();
  });

  it('a seller who cheats is stopped by one of our staff, with why: no new orders, what is ordered goes on, and they may be let go on', async () => {
    const from = shopIn('Duka', -1.28);
    const to = shopIn('Kiosk', -1.3);
    const s = await ready();
    const made = (await link(s, from.did)).body;
    const o = await order(made.code, to.did);
    expect((await http().get(`/v1/sbg/sellers/${s.vendorId}`).set(staff).expect(200)).body).toMatchObject({ name: s.name, country: 'KE', check: { state: 'ok' }, openLinks: 1, openOrders: 1, wentWell: 0 });
    // Their row in the console's list of stores says what they are: no secret, no float.
    const row = ((await http().get('/v1/sbg/vendors').set(staff).expect(200)).body as Array<{ vendorId: string; inChat?: boolean }>).find((v) => v.vendorId === s.vendorId);
    expect(row).toMatchObject({ inChat: true });
    expect((await http().post(`/v1/sbg/sellers/${s.vendorId}/stop`).set(staff).send({ stop: true })).body.code).toBe('REASON_REQUIRED');
    await http().post(`/v1/sbg/sellers/${s.vendorId}/stop`).set(s.auth).send({ stop: false }).expect(403);
    const stopped = (await http().post(`/v1/sbg/sellers/${s.vendorId}/stop`).set(staff).send({ stop: true, reason: 'Three buyers paid and got nothing' }).expect(200)).body;
    expect(stopped).toMatchObject({ openLinks: 0, stopped: { reason: 'Three buyers paid and got nothing' } });
    expect((await links('look', { code: made.code }).expect(200)).body.state).toBe('off');
    // Their photos are nobody's to see any more, wherever the link was pasted; only the buyer who holds an order still does.
    expect((await links('look', { code: made.code, photo: true }).expect(200)).body.photo).toBeUndefined();
    expect((await links('look', { code: made.code, photo: true, session: o.session }).expect(200)).body.photo).toMatch(/^data:image/);
    await http().get(`/v1/sbg/order-links/${made.code}/photo`).expect(404);
    expect((await http().get(`/v1/sbg/order-links/${made.code}/card`).expect(200)).text).not.toMatch(/og:image|Order it here/);
    expect((await link(s, from.did)).body.detail).toMatch(/Three buyers paid and got nothing/);
    const me = (await http().get('/v1/sbg/seller/me').set(s.auth).expect(200)).body;
    // They read why, never by whom.
    expect(me.stoppedWhy).toBe('Three buyers paid and got nothing');
    expect(JSON.stringify(me)).not.toContain(stopped.stopped.by);
    // The buyer who ordered before is still let in, and their order goes on.
    expect((await links('mine', { code: made.code, session: o.session }).expect(200)).body.state).toBe('placed');
    expect((await http().post(`/v1/sbg/sellers/${s.vendorId}/stop`).set(staff).send({ stop: false }).expect(200)).body.stopped).toBeUndefined();
    expect((await links('look', { code: made.code }).expect(200)).body.state).toBe('open');
    await http().get(`/v1/sbg/order-links/${made.code}/photo`).expect(200);
    await http().get('/v1/sbg/sellers/vnd_nobody').set(staff).expect(404);
  });

  it('called off before it is handed in, by either of them or by time; and a new seller’s open orders are few', async () => {
    const from = shopIn('Duka', -1.28);
    const to = shopIn('Kiosk', -1.3);
    const s = await ready();
    const made = (await link(s, from.did, { pieces: 20 })).body;
    const orders = [];
    for (let i = 0; i < SALE_OPEN_AT_FIRST; i += 1) orders.push(await order(made.code, to.did, `Buyer ${i}`));
    // The next one reads it on the page, and is sent no text for an order that cannot be taken.
    expect((await links('look', { code: made.code }).expect(200)).body.state).toBe('busy');
    const no = await links('code', { code: made.code, phone: phoneNo() });
    expect(no.body.detail).toMatch(/as many open orders as a new seller may have/);
    expect([no.status, no.body.code, no.body.params]).toEqual([400, 'INVALID_STATE', { link: 'busy' }]);
    // Each their own order and nobody else’s.
    expect((await links('mine', { code: made.code, session: orders[1].session }).expect(200)).body.orderId).toBe(orders[1].orderId);
    await links('mine', { code: made.code, session: 'x'.repeat(43) }).expect(403);
    expect((await links('unwanted', { code: made.code, session: orders[0].session }).expect(200)).body).toMatchObject({ state: 'cancelled', cancelledBy: 'buyer' });
    expect((await links('look', { code: made.code }).expect(200)).body.state).toBe('open');
    expect((await http().post(`/v1/sbg/seller/me/orders/${orders[1].orderId}/cancel`).set(s.auth).expect(200)).body).toMatchObject({ state: 'cancelled', cancelledBy: 'seller' });
    app.get(SaleService).sweep(Date.now() + (SALE_HAND_IN_DAYS + 0.1) * DAY);
    const all = (await http().get('/v1/sbg/seller/me/sales').set(s.auth).expect(200)).body.orders as Array<{ cancelledBy?: string }>;
    expect(all.filter((o) => o.cancelledBy === 'time')).toHaveLength(SALE_OPEN_AT_FIRST - 2);
    // Another seller finds none of it.
    const other = await aSeller();
    await http().post(`/v1/sbg/seller/me/orders/${orders[2].orderId}/cancel`).set(other.auth).expect(404);
    await http().post(`/v1/sbg/seller/me/links/${made.linkId}/close`).set(other.auth).expect(404);
    expect((await http().post(`/v1/sbg/seller/me/links/${made.linkId}/close`).set(s.auth).expect(200)).body.open).toBe(false);
    expect((await links('look', { code: made.code }).expect(200)).body.state).toBe('over');
  });
});
