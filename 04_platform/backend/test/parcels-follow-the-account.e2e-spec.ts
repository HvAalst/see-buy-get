import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { contentPhotoOver, shopPhotoOver, photoOver } from './content-photo';
import { declared } from './declared';
import { AccountRecoveryService } from '../src/modules/pudo/account-recovery.service';
import { OtpService } from '../src/modules/pudo/otp.service';
import { ParcelService } from '../src/modules/pudo/parcel.service';
import { PersonService } from '../src/modules/pudo/person.service';
import { RoutingService } from '../src/modules/pudo/routing.service';
import { DispatchService } from '../src/modules/pudo/dispatch.service';
import { NUMBER_UNDO_MS } from '../src/modules/pudo/person.service';
import { AGREED } from './agreed';
import { staffOnboardsShop } from './staff-onboards-a-shop';

/**
 * A PARCEL IS KEPT BY THE ACCOUNT, NOT BY THE NUMBER — through the booted application, over HTTP.
 *
 * The unit spec proves the rule on the real services. This proves what a unit spec cannot: that the application as it
 * is wired gives the parcel service the accounts to ask (it is an optional dependency, and one left out fails nothing
 * — parcels would simply go on following the number), and that the routes a phone calls hand over the ACCOUNT that is
 * signed in, not the number it signs in with.
 */
describe('a parcel is kept by the account, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let operator: Record<string, string>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const PIN = '48261';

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

  /** A shop that can take a parcel in: registered, checked, and with money in its float the way money gets in. */
  async function aShop(shopName: string, zone: string): Promise<string> {
    const u = digits();
    const hours = { open: '08:00', close: '18:00' };
    const reg = await staffOnboardsShop(() => http(), operator, {
        shopName, zone, location: { lat: -1.2, lng: 36.8 }, landmark: 'by the market', shelf: { rows: 3, cols: 3 },
        openingHours: { mon: hours, tue: hours, wed: hours, thu: hours, fri: hours, sat: hours, sun: null },
        fullName: `${shopName} owner`, nationalId: `ID-PFA-${u}`, mobile: `+2547${u}9`, deviceImei: `IMEI-PFA-${u}`,
        requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true },
      });
    const did = reg.body.did as string;
    // Its papers are photographs the shop itself uploaded: staff cannot send them for it, and a file name is refused.
    const shop = { Authorization: `Bearer ${(await http().post('/v1/auth/token').send({ role: 'agent', did }).expect(201)).body.access_token}` };
    const photograph = async (kind: string) => {
      const dataUrl = `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`${kind}:${did}`)]).toString('base64')}`;
      return (await http().post('/v1/sbg/media').set(shop).send({ kind, dataUrl }).expect(201)).body.mediaId as string;
    };
    await http().post(`/v1/sbg/agents/${did}/submit-kyc`).set(shop).send({ idCopyRef: await photograph('kyc_id'), tradingLicenceRef: await photograph('kyc_licence'), shopPhotoRefs: [await photograph('shop')] }).expect(201);
    await http().post(`/v1/sbg/agents/${did}/kyc-decision`).set(operator).send({ approve: true, licenceExpiresAt: '2099-12-31' }).expect(201);
    declared(app, 'shop', did);
    const asked = await http().post(`/v1/sbg/agents/${did}/top-up`).set(operator).send({ amount: 50 }).expect(201);
    await http().post(`/v1/rails/funding/${asked.body.fundingId}/simulate`).set(operator).send({ providerRef: `MPX${u}`, amount: 50 }).expect(201);
    return did;
  }

  /** A number confirmed by its code, as the app does before anything else. */
  async function confirm(phone: string): Promise<void> {
    // One number asks for a code more than once in this test; the minute between two is not what is being proved.
    (app.get(OtpService) as unknown as { rates: Map<string, unknown> }).rates.clear();
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
  }

  /** The account's own id, as its own sign-in reads it. */
  const idOf = async (token: string) => (await http().get('/v1/sbg/identity/me').set(bearer(token)).expect(200)).body.personId as string;

  /** Somebody signs up on a number: a code to it, a PIN, a confirmed recovery email. Returns their sign-in. */
  async function signUp(phone: string): Promise<string> {
    await confirm(phone);
    const email = `pfa${digits()}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email }).expect(201);
    const enrolled = await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: PIN, email, emailCode: mailed.body.code }).expect(201);
    return enrolled.body.token.access_token as string;
  }

  const myParcels = async (token: string) =>
    (await http().get('/v1/sbg/identity/parcels').set(bearer(token)).expect(200)).body as { sent: Array<{ parcelId: string }>; received: Array<{ parcelId: string }>; freights: Array<{ freightId: string }> };

  it('an account that moves to a new number keeps its parcel and its collection code; whoever signs up with the old number sees neither', async () => {
    const OLD = `+2547${digits()}1`;
    const NEW = `+2541${digits()}2`;
    const origin = await aShop('North PFA', 'NorthTown');
    const dest = await aShop('South PFA', 'SouthTown');
    let token = await signUp(OLD);

    // A parcel taken in at a counter, for the number this person signs in with.
    const parcelId = `PFA-${digits()}`;
    const taken = await http().post('/v1/sbg/parcels/accept').set(operator).send({ agentDid: origin, parcelId, size: 'M', destZone: 'SouthTown', destPudoDid: dest, nothingForbidden: true, senderMobile: `+2547${digits()}3`, receiverMobile: OLD, dropoffPhotoRef: await shopPhotoOver(app.getHttpServer(), origin) }).expect(201);
    expect((await myParcels(token)).received.map((p) => p.parcelId)).toEqual([parcelId]);
    // What the counter is handed back says nothing about whether the receiver's number has an account.
    const personId = await idOf(token);
    expect(personId).toMatch(/^did:/);
    expect(JSON.stringify(taken.body)).not.toContain(personId);
    // And an order of theirs that was too big for a parcel and went as freight: the same home, the same rule.
    const order = app.get(DispatchService).registerFreight({ description: 'A wardrobe', pickupLocation: { lat: -1.2, lng: 36.8 }, pickupLabel: 'The store', destLabel: 'Home', destLocation: { lat: -1.15, lng: 36.8 }, weightKg: 400, packaging: 'palletised', dimensionsCm: [120, 100, 80], buyerMobile: OLD, externalOrderId: `SO-${digits()}` });
    expect((await myParcels(token)).freights.map((x) => x.freightId)).toEqual([order.freightId]);
    const code = (await http().get(`/v1/sbg/identity/parcels/${parcelId}`).set(bearer(token)).expect(200)).body.collectToken.code as string;
    expect(code).toBeTruthy();

    // They move the account to a new number, with their PIN and a code to the new one.
    await confirm(NEW);
    const changed = (await http().post('/v1/sbg/account/phone/change').set(bearer(token)).send({ pin: PIN, newPhone: NEW }).expect(201)).body;
    await http().get('/v1/sbg/identity/parcels').set(bearer(token)).expect(401); // signed out everywhere
    // The device the change was made on typed the code to the new number: it is handed its key, and signs back in with the PIN.
    token = (await http().post('/v1/sbg/identity/login').send({ phone: NEW, pin: PIN, device: changed.device }).expect(201)).body.token.access_token;

    // The parcel is still theirs, and so is the code a shop will ask for. The order too.
    expect((await myParcels(token)).received.map((p) => p.parcelId)).toEqual([parcelId]);
    expect((await myParcels(token)).freights.map((x) => x.freightId)).toEqual([order.freightId]);
    expect((await http().get(`/v1/sbg/identity/parcels/${parcelId}`).set(bearer(token)).expect(200)).body.collectToken.code).toBe(code);

    const mine = (path: string) => http().post(`/v1/sbg/identity/parcels/${parcelId}/${path}`).set(bearer(token));
    const stored = app.get(ParcelService).get(parcelId);
    const was = { status: stored.status, vendorId: stored.vendorId };
    const me = async () => (await http().get('/v1/sbg/account/me').set(bearer(token)).expect(200)).body as { oldNumber?: { until: string; canBlock: boolean } };
    const block = (pin: string) => http().post('/v1/sbg/account/phone/old/block').set(bearer(token)).send({ pin });

    // THE DAY IN WHICH THE MOVE CAN BE UNDONE. The old number is still theirs, and not theirs to block yet; and the two
    // things that could not be put right by an undo — naming somebody else to collect, giving the parcel up — wait.
    expect(await me()).toMatchObject({ oldNumber: { canBlock: false } });
    expect((await block('00000').expect(403)).body.code).toBe('PIN_WRONG');
    expect((await block(PIN)).body).toMatchObject({ code: 'INVALID_STATE', message: expect.stringContaining('can still be undone') });
    stored.status = 'Ready_For_Pickup';
    for (const refused of [await mine('nominate-collector').send({ name: 'A neighbour' }), await mine('collection-response').send({ choice: 'relinquish' })]) {
      expect(refused.body).toMatchObject({ code: 'INVALID_STATE', message: expect.stringContaining('changed less than a day ago') });
    }
    expect(stored.collectProxy).toBeUndefined();
    expect(stored.relinquishedAt).toBeUndefined();
    // Only what cannot be taken back waits. Saying "I am coming" is theirs to say on any day.
    expect((await mine('collection-response').send({ choice: 'coming' }).expect(201)).body.parcel.parcelId).toBe(parcelId);
    Object.assign(stored, was);

    // The day passes. Nothing is let go: the old number is theirs for the rest of its week, and now theirs to block.
    expect(app.get(AccountRecoveryService).settle(Date.now() + NUMBER_UNDO_MS + 1000)).toBe(0);
    expect(await me()).toMatchObject({ oldNumber: { canBlock: true } });

    // And everything a receiver may DO about a parcel is theirs to do — each of these routes has to hand over the
    // account that is signed in. A refusal for the parcel's state is an answer about THEIR parcel; a 404 is not.
    // Still at the first shop: a dispute is refused because nothing was delivered — not because it is not theirs.
    expect((await mine('dispute').send({ reason: 'It is broken', photoRef: 'x.jpg' })).body.code).toBe('INVALID_STATE');
    // On the shelf at the collection shop: they may name somebody to collect it, and answer for it.
    stored.status = 'Ready_For_Pickup';
    expect((await mine('nominate-collector').send({ name: 'A neighbour' }).expect(201)).body.code).toMatch(/^COL-/);
    const answered = await mine('collection-response').send({ choice: 'coming' }).expect(201);
    expect(answered.body.parcel.parcelId).toBe(parcelId);
    // Delivered, and from a store: the two acts that come after the goods are in their hands.
    const store = (await http().post('/v1/sbg/vendors').set(operator).send({ ...AGREED, name: `PFA Store ${digits()}` }).expect(201)).body.vendorId as string;
    Object.assign(stored, { status: 'Delivered', vendorId: store });
    const theirs = await photoOver(app.getHttpServer(), bearer(token), 'pod');
    expect((await mine('pod').send({ photoRef: theirs }).expect(201)).body.podPhotoRef).toBe(theirs);
    expect((await mine('rate-store').send({ stars: 5 }).expect(201)).body.rating.stars).toBe(5);
    Object.assign(stored, was);

    // STILL IN ITS WEEK: a parcel sent to the old number reaches the account and says where it was sent; and nobody
    // else can open an account on that number.
    const late = `PFA-${digits()}`;
    await http().post('/v1/sbg/parcels/accept').set(operator).send({ agentDid: origin, parcelId: late, size: 'M', destZone: 'SouthTown', destPudoDid: dest, nothingForbidden: true, senderMobile: `+2547${digits()}5`, receiverMobile: OLD, dropoffPhotoRef: await shopPhotoOver(app.getHttpServer(), origin) }).expect(201);
    expect((await myParcels(token)).received.map((p) => p.parcelId).sort()).toEqual([parcelId, late].sort());
    expect((await http().get(`/v1/sbg/identity/parcels/${late}`).set(bearer(token)).expect(200)).body.sentToOldNumber).toBe(true);
    await confirm(OLD);
    const tryEmail = `pfa${digits()}@example.com`;
    const tryCode = (await http().post('/v1/sbg/identity/email/request').send({ email: tryEmail }).expect(201)).body.code as string;
    const refusedSignUp = await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone: OLD, pin: PIN, email: tryEmail, emailCode: tryCode });
    expect(refusedSignUp.body).toMatchObject({ code: 'INVALID_STATE', message: expect.stringContaining('less than 7 days ago') });

    // THE HOLDER BLOCKS THEIR OLD NUMBER: it is free at once, and somebody else signs up with it.
    expect((await block(PIN).expect(201)).body.oldNumber).toBeUndefined();
    expect((await me()).oldNumber).toBeUndefined();
    expect((await block(PIN)).body.code).toBe('INVALID_STATE');
    const newcomer = await signUp(OLD);
    expect(await myParcels(newcomer)).toMatchObject({ sent: [], received: [], freights: [] });
    // Not by its id either, and not told that it exists.
    await http().get(`/v1/sbg/identity/parcels/${parcelId}`).set(bearer(newcomer)).expect(404);
    await http().get(`/v1/sbg/identity/parcels/${late}`).set(bearer(newcomer)).expect(404);
    await http().post(`/v1/sbg/identity/parcels/${parcelId}/nominate-collector`).set(bearer(newcomer)).send({ name: 'A friend' }).expect(404);
    await http().post(`/v1/sbg/identity/parcels/${parcelId}/dispute`).set(bearer(newcomer)).send({ reason: 'It is broken', photoRef: 'x.jpg' }).expect(404);

    // What is sent to that number from now on is the newcomer's, and not the account's that left it.
    const next = `PFA-${digits()}`;
    await http().post('/v1/sbg/parcels/accept').set(operator).send({ agentDid: origin, parcelId: next, size: 'M', destZone: 'SouthTown', destPudoDid: dest, nothingForbidden: true, senderMobile: `+2547${digits()}4`, receiverMobile: OLD, dropoffPhotoRef: await shopPhotoOver(app.getHttpServer(), origin) }).expect(201);
    expect((await myParcels(newcomer)).received.map((p) => p.parcelId)).toEqual([next]);
    expect((await myParcels(token)).received.map((p) => p.parcelId).sort()).toEqual([parcelId, late].sort());
  });

  it('an account moved without its PIN reads its parcel with no code on it, and is told from when it shows', async () => {
    const OLD = `+2547${digits()}6`;
    const NEW = `+2541${digits()}7`;
    const origin = await aShop('North PFB', 'NorthTown');
    const dest = await aShop('South PFB', 'SouthTown');
    let token = await signUp(OLD);
    const parcelId = `PFB-${digits()}`;
    await http().post('/v1/sbg/parcels/accept').set(operator).send({ agentDid: origin, parcelId, size: 'M', destZone: 'SouthTown', destPudoDid: dest, nothingForbidden: true, senderMobile: `+2547${digits()}8`, receiverMobile: OLD, dropoffPhotoRef: await shopPhotoOver(app.getHttpServer(), origin) }).expect(201);
    const code = (await http().get(`/v1/sbg/identity/parcels/${parcelId}`).set(bearer(token)).expect(200)).body.collectToken.code as string;

    // Two members of staff move it (their checking is another suite's to prove; the move is the one they end in).
    const moved = app.get(AccountRecoveryService).moveByStaff(await idOf(token), NEW);
    // Staff moved it, so no device typed a code to the new number: the person confirms theirs, then the PIN works.
    await confirm(NEW);
    const device = (await http().post('/v1/sbg/identity/device').send({ phone: NEW }).expect(201)).body.device as string;
    token = (await http().post('/v1/sbg/identity/login').send({ phone: NEW, pin: PIN, device }).expect(201)).body.token.access_token;

    const seen = (await http().get(`/v1/sbg/identity/parcels/${parcelId}`).set(bearer(token)).expect(200)).body as { parcelId: string; collectToken?: unknown; codeHeldUntil?: string };
    expect(seen.parcelId).toBe(parcelId);
    expect(seen.collectToken).toBeUndefined();
    expect(seen.codeHeldUntil).toBe(moved.phoneChange!.undoUntil);
    // Neither the code it had — which opens nothing now — nor the one that replaced it is anywhere in what they are sent.
    const everything = JSON.stringify([seen, await myParcels(token)]);
    // As a number of its own: a random id in what they are sent may hold the same digits by chance.
    expect(everything).not.toMatch(new RegExp(`(^|[^0-9A-Za-z_-])${code}($|[^0-9A-Za-z_-])`));
    const now = app.get(ParcelService).get(parcelId).otp as string;
    expect(now).not.toBe(code);
    expect(everything).not.toContain(`"${now}"`);
  });

  /**
   * WHAT THE STORE'S WIDGET PROMISES A BUYER — "sign up with the phone number you give this shop; once it is sent, your
   * parcel shows in your account".
   *
   * Nobody is texted about a parcel, so this is how a buyer comes to hear of theirs, and the invitation is made BEFORE
   * the order exists: the buyer is still at the checkout. Both orders of events have to hold — the account first and
   * then the parcel, and the parcel first and then the account — for a store's order as for a parcel from a counter.
   */
  it('a store’s order shows in the buyer’s account: signed up at the checkout before anything was sent, or only afterwards', async () => {
    const origin = await aShop('Store-side PFA', 'FollowNorth');
    const dest = await aShop('Buyer-side PFA', 'FollowSouth');
    // A store's order is routed when it is made, so the road between the two shops has to exist first.
    await http().post('/v1/sbg/corridors').set(operator).send({ name: 'FollowNorth → FollowSouth', originZone: 'FollowNorth', destZone: 'FollowSouth' }).expect(201);
    const made = (await http().post('/v1/sbg/vendors').set(operator).send({ ...AGREED, name: `Follow Store ${digits()}`, callbackUrl: 'https://store.example/hook' }).expect(201)).body;
    const store = made.vendorId as string;
    // The store pays in and sends its orders signed in as itself: staff do neither in a store's name.
    const asStore = { authorization: `Bearer ${(await http().post('/v1/sbg/vendors/login').send({ vendorId: store, secret: made.secret }).expect(201)).body.token.access_token}` };
    const asked = await http().post(`/v1/sbg/vendors/${store}/top-up`).set(asStore).send({ amount: 50 }).expect(201);
    await http().post(`/v1/rails/funding/${asked.body.fundingId}/simulate`).set(operator).send({ providerRef: `MPX${digits()}`, amount: 50 }).expect(201);
    const orderFor = async (buyerMobile: string) =>
      (await http().post('/v1/sbg/inbound/orders').set(asStore).send({ vendorId: store, originPudoDid: origin, destPudoDid: dest, buyerMobile, size: 'M', contentPhotoRef: await contentPhotoOver(app.getHttpServer(), asStore) }).expect(201)).body.parcel.parcelId as string;

    // THE ACCOUNT FIRST: the buyer follows the invitation while they are still at the checkout. Nothing is theirs yet.
    const EARLY = `+2547${digits()}4`;
    const early = await signUp(EARLY);
    expect(await myParcels(early)).toMatchObject({ sent: [], received: [] });
    const first = await orderFor(EARLY);
    expect((await myParcels(early)).received.map((p) => p.parcelId)).toEqual([first]);
    const opened = (await http().get(`/v1/sbg/identity/parcels/${first}`).set(bearer(early)).expect(200)).body;
    expect(opened).toMatchObject({ parcelId: first, relation: 'received' });
    // 2026-11-05 — THE STORE IT CAME FROM, on the receiver's parcel and on its public tracking: its name, and its id for the
    // store's public record (reached from a tracking key, not only from a widget the store may choose not to install);
    // and, to its receiver, whether this order was rated already — the app forgot that on a reload and asked again.
    expect(opened.store).toEqual({ vendorId: store, name: expect.stringMatching(/^Follow Store /), rated: false });
    const tracked = (await http().get(`/v1/sbg/track/${encodeURIComponent(opened.trackingKey)}`).expect(200)).body;
    expect(tracked.store).toEqual({ vendorId: store, name: opened.store.name });
    // 2026-12-13 — ITS WAY, STOP BY STOP, the same in the receiver's own app as on its tracking page (parcel-way.ts): not taken in
    // yet, the route as it would be planned now, said as such, its first shop next.
    expect(opened.way).toMatchObject({ kept: false, moving: false });
    expect(opened.way.stops[0]).toMatchObject({ kind: 'shop', state: 'next' });
    expect(tracked.way).toEqual(opened.way);
    expect(JSON.stringify(tracked)).not.toContain(EARLY.slice(-6));
    const held = app.get(ParcelService).get(first);
    const before = held.status;
    held.status = 'Delivered';
    await http().post(`/v1/sbg/identity/parcels/${first}/rate-store`).set(bearer(early)).send({ stars: 4, tags: ['WELL_PACKED'] }).expect(201);
    expect((await http().get(`/v1/sbg/identity/parcels/${first}`).set(bearer(early)).expect(200)).body.store.rated).toBe(true);
    held.status = before;
    // 2026-11-05 — THE STORE ANSWERS, at its own sign-in: one short answer on its public record, beside what was said.
    // Staff do not answer in a store's name; and the store takes it back when it likes.
    await http().put(`/v1/sbg/vendors/${store}/reply`).set(asStore).send({ kind: 'OTHER', text: 'We pack every order twice now.' }).expect(200);
    expect((await http().get(`/v1/sbg/stores/${store}/reputation`).expect(200)).body.reply).toMatchObject({ kind: 'OTHER', text: 'We pack every order twice now.' });
    expect((await http().put(`/v1/sbg/vendors/${store}/reply`).set(operator).send({ kind: 'THANK_YOU' }).expect(403)).body.code).toBe('FORBIDDEN');
    expect((await http().put(`/v1/sbg/vendors/${store}/reply`).set(asStore).send({ kind: 'OTHER', text: 'Call 0712 345 678' }).expect(400)).body.code).toBe('VALIDATION_FAILED');
    await http().delete(`/v1/sbg/vendors/${store}/reply`).set(asStore).expect(200);
    expect((await http().get(`/v1/sbg/stores/${store}/reputation`).expect(200)).body.reply).toBeUndefined();

    // THE PARCEL FIRST: a buyer who signs up only after the store sent it finds it waiting.
    const LATE = `+2547${digits()}5`;
    const second = await orderFor(LATE);
    expect((await myParcels(early)).received.map((p) => p.parcelId)).toEqual([first]);
    const late = await signUp(LATE);
    expect((await myParcels(late)).received.map((p) => p.parcelId)).toEqual([second]);

    // Each sees their own and cannot open the other's: the number given to the shop is the whole of the link.
    await http().get(`/v1/sbg/identity/parcels/${second}`).set(bearer(early)).expect(404);
    await http().get(`/v1/sbg/identity/parcels/${first}`).set(bearer(late)).expect(404);
    // And a buyer who gave the shop ANOTHER number than the one they signed up with sees nothing — which is why the
    // invitation says which number, in its one line.
    await orderFor(`+2547${digits()}6`);
    expect((await myParcels(early)).received.map((p) => p.parcelId)).toEqual([first]);
  });

  /* 2026-11-21 — the payments plan, 5c: a booking called off by its sender before it is handed in, over the wire. */
  it('a booking is called off by its sender over the wire — by nobody else, once only, and not once handed in', async () => {
    const origin = await aShop('North CX', 'NorthTown');
    const token = await signUp(`+2547${digits()}4`);
    const stranger = await signUp(`+2547${digits()}5`);
    const person = app.get(PersonService).requireByDid(await idOf(token));
    const book = () => app.get(ParcelService).createConsumerSend({ senderPersonDid: person.personDid, senderPhoneHash: person.phoneHash, receiverMobile: `+2547${digits()}6`, originAgentDid: origin, destAgentDid: origin, dimensionsCm: { l: 10, w: 10, h: 10 }, weightKg: 1, quote: app.get(RoutingService).quoteShipment(origin, origin) }).parcel;
    const booked = book();
    await http().post(`/v1/sbg/identity/parcels/${booked.parcelId}/cancel`).set(bearer(stranger)).expect(404);
    const done = (await http().post(`/v1/sbg/identity/parcels/${booked.parcelId}/cancel`).set(bearer(token)).expect(201)).body;
    expect(done.parcel).toMatchObject({ parcelId: booked.parcelId, status: 'Voided' });
    expect((await http().post(`/v1/sbg/identity/parcels/${booked.parcelId}/cancel`).set(bearer(token)).expect(400)).body.detail).toBe('It is cancelled already');
    // Handed in: the shop that took it in calls it off.
    const taken = book();
    Object.assign(app.get(ParcelService).get(taken.parcelId), { status: 'At_PUDO' });
    expect((await http().post(`/v1/sbg/identity/parcels/${taken.parcelId}/cancel`).set(bearer(token)).expect(400)).body.detail).toMatch(/handed in already \(At_PUDO\): the shop that took it in can call it off/);
  });
  /* 2026-12-13 — the counter reviewed by common practice: a booking refused at the counter it is booked at, over the wire. */
  it('a booking refused at its counter over the wire: by that shop only, with why and a photo; its sender told by the shop’s name, the booking open', async () => {
    const origin = await aShop('North RF', 'NorthTown');
    const other = await aShop('Other RF', 'NorthTown');
    const token = await signUp(`+2547${digits()}4`);
    const person = app.get(PersonService).requireByDid(await idOf(token));
    const booked = app.get(ParcelService).createConsumerSend({ senderPersonDid: person.personDid, senderPhoneHash: person.phoneHash, receiverMobile: `+2547${digits()}6`, originAgentDid: origin, destAgentDid: origin, dimensionsCm: { l: 10, w: 10, h: 10 }, weightKg: 1, quote: app.get(RoutingService).quoteShipment(origin, origin) }).parcel;
    const signIn = async (did: string) => bearer((await http().post('/v1/auth/token').send({ role: 'agent', did }).expect(201)).body.access_token as string);
    const shop = await signIn(origin);
    const otherShop = await signIn(other);
    const refuse = (who: Record<string, string>, body: Record<string, unknown>) => http().post(`/v1/sbg/parcels/${booked.parcelId}/refuse`).set(who).send(body);
    // Not another shop's to refuse, nor staff's, nor for a reason off the list, nor without a photo.
    const elsewhere = await refuse(otherShop, { reason: 'poorly_packed', photoRef: await photoOver(app.getHttpServer(), otherShop) });
    expect([elsewhere.status >= 400, elsewhere.body.code]).toEqual([true, 'WRONG_PUDO']);
    await refuse(operator, { reason: 'poorly_packed', photoRef: 'x' }).expect(403);
    await refuse(shop, { reason: 'too_cheap', photoRef: await photoOver(app.getHttpServer(), shop) }).expect(400);
    await refuse(shop, { reason: 'poorly_packed' }).expect(400);
    expect(app.get(ParcelService).get(booked.parcelId).counterRefusals).toBeUndefined();
    // Refused by its shop: kept, still a booking, and its sender told why.
    const done = (await refuse(shop, { reason: 'poorly_packed', photoRef: await photoOver(app.getHttpServer(), shop) }).expect(201)).body;
    expect(done).toMatchObject({ parcelId: booked.parcelId, reason: 'poorly_packed', refusedAt: expect.any(String) });
    expect(app.get(ParcelService).get(booked.parcelId)).toMatchObject({ status: 'Created', counterRefusals: [expect.objectContaining({ agentDid: origin, reason: 'poorly_packed' })] });
    await new Promise((r) => setTimeout(r, 50));
    const bell = ((await http().get('/v1/sbg/notifications/inbox').set(bearer(token)).expect(200)).body.items as Array<{ kind: string; title: string; body: string }>).filter((n) => n.kind === 'parcel_refused');
    expect(bell).toHaveLength(1);
    expect(bell[0].title).toBe('North RF could not take your parcel in');
    expect(bell[0].body).toBe('It is not packed well enough to travel. Your booking stays open: put it right and hand it in again, or cancel the booking in the Send app.');
  });
});
