import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { contentPhotoOver, photoOver, shopPhotoOver, CONTENTS_PNG } from './content-photo';
import { declared } from './declared';
import { AGREED } from './agreed';
import { staffOnboardsShop } from './staff-onboards-a-shop';
import { ParcelService } from '../src/modules/pudo/parcel.service';
import { VendorService } from '../src/modules/pudo/vendor.service';
import { OtpService } from '../src/modules/pudo/otp.service';

/**
 * 2026-12-15 — A RETURN A BUYER ASKS FOR, END TO END, over the wire (exceptional-cases E7). The buyer of a store's parcel asks in the
 * Send app; the store answers in the Store app; the counter the buyer collected at takes it in from its code; it is billed to whoever
 * pays as it is made, and goes back to the store's shop as any parcel, custody unbroken. No refund passes through any of it.
 */
describe('a return a buyer asks for, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let operator: { authorization: string };
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const tag = digits();
  const DAY = 86_400_000;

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
    await app?.close();
  });

  async function aShop(shopName: string, zone: string): Promise<{ did: string; token: { authorization: string } }> {
    const u = digits();
    const hours = { open: '00:00', close: '23:59' };
    const reg = await staffOnboardsShop(() => http(), operator, {
      shopName, zone, country: 'KE', location: { lat: -1.286, lng: 36.817 }, landmark: 'by the market', shelf: { rows: 3, cols: 3 },
      openingHours: { mon: hours, tue: hours, wed: hours, thu: hours, fri: hours, sat: hours, sun: hours },
      fullName: `${shopName} owner`, nationalId: `ID-BRT-${u}`, mobile: `+2547${u}8`, deviceImei: `IMEI-BRT-${u}`,
      requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true },
    });
    const did = reg.body.did as string;
    const token = bearer((await http().post('/v1/auth/token').send({ role: 'agent', did }).expect(201)).body.access_token);
    const shopPhoto = async (kind: string) => (await http().post('/v1/sbg/media').set(token).send({ kind, dataUrl: CONTENTS_PNG }).expect(201)).body.mediaId as string;
    await http().post(`/v1/sbg/agents/${did}/submit-kyc`).set(token).send({ idCopyRef: await shopPhoto('kyc_id'), tradingLicenceRef: await shopPhoto('kyc_licence'), shopPhotoRefs: [await shopPhoto('shop')] }).expect(201);
    await http().post(`/v1/sbg/agents/${did}/kyc-decision`).set(operator).send({ approve: true, licenceExpiresAt: '2099-12-31' }).expect(201);
    declared(app, 'shop', did);
    const asked = await http().post(`/v1/sbg/agents/${did}/top-up`).set(operator).send({ amount: 5000 }).expect(201);
    await http().post(`/v1/rails/funding/${asked.body.fundingId}/simulate`).set(operator).send({ providerRef: `MPX${digits()}`, amount: 5000 }).expect(201);
    return { did, token };
  }

  async function aStore(name: string, fund = 5000): Promise<{ vendorId: string; token: { authorization: string } }> {
    const made = (await http().post('/v1/sbg/vendors').set(operator).send({ ...AGREED, name, ownerPhone: `+2547${digits()}2`, callbackUrl: 'https://store.example/hook' }).expect(201)).body;
    const token = bearer((await http().post('/v1/sbg/vendors/login').send({ vendorId: made.vendorId, secret: made.secret }).expect(201)).body.token.access_token);
    if (fund > 0) {
      const funded = await http().post(`/v1/sbg/vendors/${made.vendorId}/top-up`).set(token).send({ amount: fund }).expect(201);
      await http().post(`/v1/rails/funding/${funded.body.fundingId}/simulate`).set(operator).send({ providerRef: `MPX${digits()}`, amount: fund }).expect(201);
    }
    return { vendorId: made.vendorId, token };
  }

  let seq = 0;
  /** Somebody with the Send app: a number confirmed by its code, a PIN, an email. */
  async function aBuyer(): Promise<{ phone: string; token: { authorization: string } }> {
    seq += 1;
    const phone = `+2547${digits()}${seq}`.slice(0, 13);
    (app.get(OtpService) as unknown as { rates: Map<string, unknown> }).rates.clear();
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `brt-${tag}-${seq}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email });
    const enrolled = await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: '48261', email, emailCode: mailed.body.code }).expect(201);
    return { phone, token: bearer(enrolled.body.token.access_token) };
  }

  /** A store's order to the buyer, handed in at the store's shop and collected at the buyer's — collected `daysAgo` days ago. */
  async function collected(store: { vendorId: string; token: { authorization: string } }, from: string, to: string, buyerPhone: string, daysAgo = 2): Promise<string> {
    const parcelId = (
      await http()
        .post('/v1/sbg/inbound/orders')
        .set(store.token)
        .send({ vendorId: store.vendorId, originPudoDid: from, destPudoDid: to, buyerMobile: buyerPhone, size: 'S', weightKg: 1, declaredValue: 40, contentPhotoRef: await contentPhotoOver(app.getHttpServer(), store.token) })
        .expect(201)
    ).body.parcel.parcelId as string;
    // Its journey is not what this proves: it is collected, as the shop's hand-over would leave it.
    Object.assign(app.get(ParcelService).get(parcelId), { status: 'Delivered', deliveredAt: new Date(Date.now() - daysAgo * DAY).toISOString() });
    return parcelId;
  }

  it('asked, accepted by a store that pays, taken in at the buyer’s shop, billed to the store and on its way back — once', async () => {
    const storeShop = await aShop(`BRT Store Shop ${tag}`, `BrtNorth${tag}`);
    const buyerShop = await aShop(`BRT Buyer Shop ${tag}`, `BrtSouth${tag}`);
    const elsewhere = await aShop(`BRT Other Shop ${tag}`, `BrtSouth${tag}`);
    await http().post('/v1/sbg/mdps').set(operator).send({ name: `BRT Hub ${tag}`, zones: [`BrtSouth${tag}`], location: { lat: -1.25, lng: 36.9 } }).expect(201);
    const store = await aStore(`BRT Store ${tag}`);
    const buyer = await aBuyer();
    const stranger = await aBuyer();
    const parcelId = await collected(store, storeShop.did, buyerShop.did, buyer.phone);
    const mine = `/v1/sbg/identity/parcels/${parcelId}/return`;

    // The buyer reads the terms: the store's 14 days, the store pays. Nobody else is told the parcel exists.
    expect((await http().get(mine).set(buyer.token).expect(200)).body).toMatchObject({ can: 'yes', windowDays: 14, paidBy: 'vendor', shop: { did: buyerShop.did } });
    await http().get(mine).set(stranger.token).expect(404);
    await http().post(mine).set(stranger.token).send({ reason: 'Not mine' }).expect(404);

    // Asked, with a photo of their own.
    const photo = await photoOver(app.getHttpServer(), buyer.token, 'pod');
    const asked = (await http().post(mine).set(buyer.token).send({ reason: 'The zip is broken', photoRefs: [photo] }).expect(201)).body;
    expect(asked).toMatchObject({ state: 'asked', photoCount: 1, storeName: `BRT Store ${tag}` });
    expect((await http().post(mine).set(buyer.token).send({ reason: 'Again' })).body.code).toBe('INVALID_STATE');

    // The store reads it — and the photo, through its own door; staff are not let through a store's door.
    const list = `/v1/sbg/vendors/${store.vendorId}/return-requests`;
    const [row] = (await http().get(list).set(store.token).expect(200)).body.items;
    expect(row).toMatchObject({ returnId: asked.returnId, state: 'asked', reason: 'The zip is broken', photoRefs: [photo], backTo: { did: storeShop.did } });
    await http().get(`${list}/${asked.returnId}/photos/${photo}`).set(store.token).expect(200);
    await http().get(list).set(operator).expect(403);
    const other = await aStore(`BRT Other Store ${tag}`, 0);
    await http().get(list).set(other.token).expect(403);
    await http().post(`/v1/sbg/vendors/${other.vendorId}/return-requests/${asked.returnId}/accept`).set(other.token).send({}).expect(404);

    // Accepted: the way back priced and held; the buyer reads the code, never the store's price.
    const accepted = (await http().post(`${list}/${asked.returnId}/accept`).set(store.token).send({}).expect(201)).body;
    expect(accepted).toMatchObject({ state: 'accepted', toShop: `BRT Store Shop ${tag}`, price: { amount: expect.any(Number) } });
    const terms = (await http().get(mine).set(buyer.token).expect(200)).body;
    expect(terms.current).toMatchObject({ state: 'accepted', code: expect.stringMatching(/^RET-[0-9A-F]{10}$/) });
    expect(terms.current.price).toBeUndefined();
    const code = terms.current.code as string;

    // Support sees it and where it stands, in its country; 2026-12-16 — and the buyer's photos, through that return's own door only.
    const staffRow = (await http().get('/v1/sbg/buyer-returns').set(operator).expect(200)).body.items.find((r: { returnId: string }) => r.returnId === asked.returnId);
    expect(staffRow).toMatchObject({ country: 'KE', state: 'accepted', photoCount: 1, photoRefs: [photo] });
    const staffDoor = (returnId: string, ref: string) => http().get(`/v1/sbg/buyer-returns/${returnId}/photos/${ref}`).set(operator);
    const shown = await staffDoor(asked.returnId, photo).expect(200);
    expect(shown.headers['cache-control']).toBe('private, no-store');
    const notOnIt = await photoOver(app.getHttpServer(), buyer.token, 'pod');
    await staffDoor(asked.returnId, notOnIt).expect(404);
    await staffDoor(`brt_none_${tag}`, photo).expect(404);
    // The store's own door is not staff's, nor staff's the store's.
    await http().get(`${list}/${asked.returnId}/photos/${photo}`).set(operator).expect(403);
    await http().get(`/v1/sbg/buyer-returns/${asked.returnId}/photos/${photo}`).set(store.token).expect(403);
    // 2026-12-16 — a page at a time and searched, as every list; by its state; a state that is none refused before anything is read.
    const paged = (await http().get('/v1/sbg/buyer-returns').query({ q: asked.returnId, limit: '1', offset: '0' }).set(operator).expect(200)).body;
    expect(paged.items.map((r: { returnId: string }) => r.returnId)).toEqual([asked.returnId]);
    expect(paged.total).toBe(1);
    const acceptedOnes = (await http().get('/v1/sbg/buyer-returns').query({ state: 'accepted' }).set(operator).expect(200)).body.items as Array<{ state: string; returnId: string }>;
    expect(acceptedOnes.every((r) => r.state === 'accepted')).toBe(true);
    expect(acceptedOnes.map((r) => r.returnId)).toContain(asked.returnId);
    expect((await http().get('/v1/sbg/buyer-returns').query({ state: 'asked' }).set(operator).expect(200)).body.items.map((r: { returnId: string }) => r.returnId)).not.toContain(asked.returnId);
    await http().get('/v1/sbg/buyer-returns').query({ state: 'lost' }).set(operator).expect(400);

    // Only at the buyer's own shop, and only that shop's own counter.
    await http().get(`/v1/sbg/agents/${buyerShop.did}/buyer-returns/${code}`).set(elsewhere.token).expect(403);
    expect((await http().get(`/v1/sbg/agents/${elsewhere.did}/buyer-returns/${code}`).set(elsewhere.token).expect(403)).body.code).toBe('WRONG_PUDO');
    expect((await http().get(`/v1/sbg/agents/${buyerShop.did}/buyer-returns/${code}`).set(buyerShop.token).expect(200)).body).toMatchObject({ paidBy: 'vendor', toShop: `BRT Store Shop ${tag}` });

    // Taken in: made from the held price, billed to the store at that moment, on the shelf at this counter.
    const before = app.get(VendorService).balanceOf(store.vendorId);
    const done = (await http().post(`/v1/sbg/agents/${buyerShop.did}/buyer-returns/${code}/take-in`).set(buyerShop.token).send({ photoRef: await shopPhotoOver(app.getHttpServer(), buyerShop.did) }).expect(201)).body;
    expect(done.cashTaken).toBeUndefined();
    expect(app.get(VendorService).balanceOf(store.vendorId)).toBeCloseTo(before - accepted.price.amount, 2);
    const back = app.get(ParcelService).get(done.parcelId);
    expect(back).toMatchObject({ vendorId: store.vendorId, originAgentDid: buyerShop.did, destAgentDid: storeShop.did, status: 'At_PUDO', buyerReturnOf: { parcelId, returnId: asked.returnId } });
    // Custody unbroken: from the buyer's hands to the counter's.
    expect(back.custody?.map((c) => c.holderKind).slice(0, 2)).toEqual(['sender', 'shop']);
    expect((await http().get(mine).set(buyer.token).expect(200)).body.current).toMatchObject({ state: 'handed_in', returnParcelId: done.parcelId });

    // The code is spent: a second take-in is refused, and nothing more is billed.
    const after = app.get(VendorService).balanceOf(store.vendorId);
    expect((await http().post(`/v1/sbg/agents/${buyerShop.did}/buyer-returns/${code}/take-in`).set(buyerShop.token).send({ photoRef: await shopPhotoOver(app.getHttpServer(), buyerShop.did) })).body).toMatchObject({ code: 'INVALID_STATE' });
    expect(app.get(VendorService).balanceOf(store.vendorId)).toBe(after);
  });

  it('where the buyer pays: the store’s policy says so, the buyer reads the price and pays it at the counter', async () => {
    const storeShop = await aShop(`BRT2 Store Shop ${tag}`, `Brt2North${tag}`);
    const buyerShop = await aShop(`BRT2 Buyer Shop ${tag}`, `Brt2South${tag}`);
    await http().post('/v1/sbg/mdps').set(operator).send({ name: `BRT2 Hub ${tag}`, zones: [`Brt2South${tag}`], location: { lat: -1.25, lng: 36.9 } }).expect(201);
    const store = await aStore(`BRT2 Store ${tag}`);
    const policy = (await http().patch(`/v1/sbg/vendors/${store.vendorId}`).set(store.token).send({ shippingPolicy: { returnsPaidBy: 'buyer', returnWindowDays: 30 } }).expect(200)).body.shippingPolicy;
    expect(policy).toMatchObject({ returnsPaidBy: 'buyer', returnWindowDays: 30 });
    const buyer = await aBuyer();
    const parcelId = await collected(store, storeShop.did, buyerShop.did, buyer.phone, 20);
    const mine = `/v1/sbg/identity/parcels/${parcelId}/return`;

    expect((await http().get(mine).set(buyer.token).expect(200)).body).toMatchObject({ can: 'yes', windowDays: 30, paidBy: 'buyer' });
    const asked = (await http().post(mine).set(buyer.token).send({ reason: 'Too small' }).expect(201)).body;
    const before = app.get(VendorService).balanceOf(store.vendorId);
    await http().post(`/v1/sbg/vendors/${store.vendorId}/return-requests/${asked.returnId}/accept`).set(store.token).send({}).expect(201);
    const current = (await http().get(mine).set(buyer.token).expect(200)).body.current;
    expect(current).toMatchObject({ paidBy: 'buyer', price: { amount: expect.any(Number) } });
    expect((await http().get(`/v1/sbg/agents/${buyerShop.did}/buyer-returns/${current.code}`).set(buyerShop.token).expect(200)).body).toMatchObject({ paidBy: 'buyer', cashDue: current.price.amount });
    const done = (await http().post(`/v1/sbg/agents/${buyerShop.did}/buyer-returns/${current.code}/take-in`).set(buyerShop.token).send({ photoRef: await shopPhotoOver(app.getHttpServer(), buyerShop.did) }).expect(201)).body;
    expect(done.cashTaken).toBeCloseTo(current.price.amount, 2);
    // Nothing billed to the store: the buyer paid at the counter, as any person's booking is paid.
    expect(app.get(VendorService).balanceOf(store.vendorId)).toBe(before);
    expect(app.get(ParcelService).get(done.parcelId)).toMatchObject({ originAgentDid: buyerShop.did, destAgentDid: storeShop.did, buyerReturnOf: { parcelId } });
  });

  it('declined with a reason the buyer reads; outside the store’s days refused; a store that takes none says so', async () => {
    const storeShop = await aShop(`BRT3 Store Shop ${tag}`, `Brt3North${tag}`);
    const buyerShop = await aShop(`BRT3 Buyer Shop ${tag}`, `Brt3South${tag}`);
    await http().post('/v1/sbg/mdps').set(operator).send({ name: `BRT3 Hub ${tag}`, zones: [`Brt3South${tag}`], location: { lat: -1.25, lng: 36.9 } }).expect(201);
    const store = await aStore(`BRT3 Store ${tag}`);
    const buyer = await aBuyer();

    // Declined: the reason is the buyer's to read, and no code comes with it.
    const first = await collected(store, storeShop.did, buyerShop.did, buyer.phone);
    const asked = (await http().post(`/v1/sbg/identity/parcels/${first}/return`).set(buyer.token).send({ reason: 'Changed my mind' }).expect(201)).body;
    const list = `/v1/sbg/vendors/${store.vendorId}/return-requests`;
    expect((await http().post(`${list}/${asked.returnId}/decline`).set(store.token).send({ reason: 'x' })).status).toBe(400);
    await http().post(`${list}/${asked.returnId}/decline`).set(store.token).send({ reason: 'Worn and washed' }).expect(201);
    const read = (await http().get(`/v1/sbg/identity/parcels/${first}/return`).set(buyer.token).expect(200)).body.current;
    expect(read).toMatchObject({ state: 'declined', declineReason: 'Worn and washed' });
    expect(read.code).toBeUndefined();
    expect((await http().post(`${list}/${asked.returnId}/accept`).set(store.token).send({})).body.code).toBe('INVALID_STATE');

    // Collected 20 days ago, past the store's 14: refused, and the store hears nothing of it.
    const late = await collected(store, storeShop.did, buyerShop.did, buyer.phone, 20);
    expect((await http().get(`/v1/sbg/identity/parcels/${late}/return`).set(buyer.token).expect(200)).body.can).toBe('closed');
    expect((await http().post(`/v1/sbg/identity/parcels/${late}/return`).set(buyer.token).send({ reason: 'Too late?' })).body).toMatchObject({ code: 'WINDOW_EXPIRED', message: expect.stringContaining('up to 14 days after collection') });
    expect((await http().get(list).set(store.token).expect(200)).body.items.map((r: { parcelId: string }) => r.parcelId)).toEqual([first]);

    // A store that takes no returns this way: said, with the store's name.
    await http().patch(`/v1/sbg/vendors/${store.vendorId}`).set(store.token).send({ shippingPolicy: { returnWindowDays: 0 } }).expect(200);
    const none = await collected(store, storeShop.did, buyerShop.did, buyer.phone);
    expect((await http().post(`/v1/sbg/identity/parcels/${none}/return`).set(buyer.token).send({ reason: 'Too big' })).body.message).toMatch(/takes no returns through SeeBuyGet/);
  });
});
