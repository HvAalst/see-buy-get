import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AuthService } from '../src/foundation/auth/auth.service';
import { CompanyReadinessService } from '../src/foundation/entity/company-readiness.service';
import { EntityService } from '../src/foundation/entity/entity.service';
import { PresenceService } from '../src/foundation/presence/presence.service';
import { CarrierPermitService } from '../src/modules/pudo/carrier-permit.service';
import { CarrierSettleService } from '../src/modules/pudo/carrier-settle.service';
import { CarrierFeeService } from '../src/modules/pudo/carrier-fee.service';
import { NotificationService } from '../src/modules/pudo/notification.service';
import { ParcelService } from '../src/modules/pudo/parcel.service';
import { PartnerMemberService } from '../src/modules/pudo/partner-member.service';
import { PersonService } from '../src/modules/pudo/person.service';
import { MailService } from '../src/foundation/mail/mail.service';
import { shopPhotoOver } from './content-photo';
import { declared } from './declared';
import { staffOnboardsShop } from './staff-onboards-a-shop';

/**
 * 2026-12-26 — CARRIERS THAT SELL TRIPS IN A COUNTRY WHERE WE ONLY MATCH, over the wire (carrier.types.ts; the owner: "the partner app
 * should handle this while the permission runs via staff console"). Uganda is matched: no walk-up is taken in until a carrier has the
 * permission, which two members of staff give and one takes back; the carrier sets its prices and pays everybody who handled its
 * parcels; the shop keeps the cash it took until the week is settled, and says whether a payment came.
 */
describe('carriers that sell trips where we only match, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let first: Record<string, string>;
  let second: Record<string, string>;
  const tag = Math.random().toString(36).slice(2, 8);
  const DAY = 86_400_000;
  const V = '/v1/sbg';
  let shop = '';
  let near = '';
  let far = '';
  let carrier = '';
  let partner: Record<string, string>;
  let atShop: Record<string, string>;
  let seq = 0;
  let rung: Array<{ did: string; title: string; link?: string }> = [];

  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const as = async (role: string, did: string) => bearer((await http().post('/v1/auth/token').send({ role, did }).expect(201)).body.access_token);
  const hours = { open: '00:00', close: '23:59' };
  const onboard = async (shopName: string, zone: string, location: { lat: number; lng: number }): Promise<string> => {
    const u = Math.random().toString().slice(2, 9);
    const reg = await staffOnboardsShop(() => http(), first, { shopName, country: 'UG', location, landmark: 'by the market', shelf: { rows: 3, cols: 3 }, openingHours: { mon: hours, tue: hours, wed: hours, thu: hours, fri: hours, sat: hours, sun: hours }, zone, fullName: 'Asha Juma', nationalId: `11980${u}0123`, mobile: `+25677${u}`, deviceImei: `IMEI-${u}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true } });
    const did = reg.body.did as string;
    const who = await as('agent', did);
    const photo = async (kind: string) => (await http().post(`${V}/media`).set(who).send({ kind, dataUrl: `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`${kind}:${tag}:${(seq += 1)}`)]).toString('base64')}` }).expect(201)).body.mediaId as string;
    await http().post(`${V}/agents/${did}/submit-kyc`).set(who).send({ idCopyRef: await photo('kyc_id'), tradingLicenceRef: await photo('kyc_licence'), shopPhotoRefs: [await photo('shop')] }).expect(201);
    await http().post(`${V}/agents/${did}/kyc-decision`).set(first).send({ approve: true, licenceExpiresAt: '2099-12-31' }).expect(201);
    declared(app, 'shop', did);
    return did;
  };
  const takeIn = async (parcelId: string, more: Record<string, unknown> = {}) =>
    http().post(`${V}/parcels/accept`).set(atShop).send({ agentDid: shop, parcelId, size: 'S', destZone: 'Kampala', destPudoDid: near, nothingForbidden: true, senderMobile: '+256772000001', receiverMobile: '+256772000002', paymentMode: 'prepaid', dropoffPhotoRef: await shopPhotoOver(app.getHttpServer(), shop), ...more });
  const PRICES = { near: { S: 1500, M: 2000, L: 3000, HEAVY: 6000 }, far: { S: 2500, M: 3500, L: 5000, HEAVY: 9000 }, pays: { takeIn: 200, handover: 100, shelving: 150, release: 150, bagLoad: 100 } };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    const auth = app.get(AuthService);
    const staff = (name: string) => bearer(auth.mintOperatorSession({ name, revocationKey: `staff:${name}`, staffRoles: ['admin'] }).access_token);
    first = staff(`Ada ${tag}`);
    second = staff(`Ben ${tag}`);
    app.get(PresenceService).set({ jurisdiction: 'UG', level: 'matched', by: 'a test', approvedBy: 'another' });
    // Kampala, a second shop eleven kilometres off in Kira, and Jinja, some seventy.
    shop = await onboard(`Nakasero ${tag}`, 'Kampala', { lat: 0.3136, lng: 32.5811 });
    near = await onboard(`Kira ${tag}`, 'Kampala', { lat: 0.3972, lng: 32.6389 });
    far = await onboard(`Jinja ${tag}`, 'Jinja', { lat: 0.4233, lng: 33.2039 });
    atShop = await as('agent', shop);
    const notices = app.get(NotificationService);
    const notify = notices.notify.bind(notices);
    jest.spyOn(notices, 'notify').mockImplementation(async (did: string, n: Parameters<typeof notify>[1]) => {
      rung.push({ did, title: n.title, link: n.link });
      return notify(did, n);
    });
  });

  afterAll(async () => {
    await app?.close();
  });

  it('nobody sells there yet: the counter is told so before anything is filled in, and no walk-up is taken in', async () => {
    const terms = (await http().get(`${V}/agents/${shop}/take-in-terms`).set(atShop).expect(200)).body;
    expect(terms).toMatchObject({ promise: 'theirs', carriers: [] });
    const refusal = await takeIn(`N-${tag}`);
    expect(refusal.status).toBe(403);
    expect(refusal.body.detail).toMatch(/No carrier sells trips in Uganda yet/);
  });

  it('the permission: asked by the company, its people and prices in place, put forward by one of staff and confirmed by another', async () => {
    const entities = app.get(EntityService);
    const company = entities.createCompany({ kind: 'partner', jurisdiction: 'UG', name: `Nile Parcels ${tag}` }, 'Ada');
    carrier = company.entityId;
    const ready = jest.spyOn(app.get(CompanyReadinessService), 'readinessOf').mockReturnValue({ entityId: carrier, ready: true, items: [], warnings: [] });
    const permit = () => `${V}/entities/${carrier}/carrier-permit`;
    const terms = { feePct: 5, arrivals: false };
    const none = (await http().get(permit()).set(first).expect(200)).body;
    expect(none).toMatchObject({ state: 'none', sells: false, possible: true });
    expect(none.missing.map((m: { key: string }) => m.key)).toEqual(['carrier_people', 'carrier_prices', 'carrier_agreed']);
    expect((await http().post(permit()).set(first).send(terms)).body.detail).toMatch(/is not ready yet: 3 things are missing/);

    // Somebody of the company, signed in to the Partner app.
    const members = app.get(PartnerMemberService);
    const phone = `+25675${Math.random().toString().slice(2, 9)}`;
    const owner = app.get(PersonService).ensurePerson(phone);
    const invited = members.invite(carrier, { phone, name: 'Chantal' }, 'Ada');
    members.accept(owner.personDid, invited.memberId);
    partner = bearer(members.session(owner.personDid, carrier).token.access_token);

    // It cannot say yes to nothing, and sets prices that leave something for the road.
    expect((await http().post(`${V}/partner/me/permit/ask`).set(partner).send({ agreed: false })).status).toBe(400);
    expect((await http().post(`${V}/partner/me/permit/ask`).set(partner).send({ agreed: true }).expect(201)).body).toMatchObject({ state: 'asked' });
    const low = await http().put(`${V}/partner/me/prices`).set(partner).send({ ...PRICES, near: { ...PRICES.near, S: 500 } });
    expect(low.status).toBe(400);
    expect(low.body.detail).toMatch(/You would pay out 600 on a parcel and take in 500/);
    const set = (await http().put(`${V}/partner/me/prices`).set(partner).send(PRICES).expect(200)).body;
    expect(set).toMatchObject({ currency: 'UGX', nearKm: 25, near: PRICES.near, far: PRICES.far, pays: PRICES.pays, paysSet: true });

    // On the console's list, waiting for a look; one puts it forward, and cannot confirm it too.
    expect((await http().get(`${V}/carriers`).set(first).expect(200)).body.items).toEqual([expect.objectContaining({ entityId: carrier, country: 'UG', state: 'asked', waits: 'look', sells: false })]);
    expect((await http().post(permit()).set(first).send(terms).expect(201)).body).toMatchObject({ pendingMine: true, pending: { feePct: 5 } });
    expect((await http().post(`${permit()}/decision`).set(first).send({ give: true })).status).toBe(403);
    expect((await http().get(permit()).set(second).expect(200)).body).toMatchObject({ pendingMine: false });
    // The company reads no staff name, nor that something is on its way.
    const own = (await http().get(`${V}/partner/me/permit`).set(partner).expect(200)).body;
    expect(own.pending).toBeUndefined();
    rung = [];
    expect((await http().post(`${permit()}/decision`).set(second).send({ give: true }).expect(201)).body).toMatchObject({ state: 'given', sells: true, pauses: [], terms: { feePct: 5, arrivals: false } });
    expect(rung).toEqual([{ did: company.did, title: 'Your company may sell trips in Uganda', link: '/?go=home' }]);
    expect(JSON.stringify((await http().get(`${V}/partner/me/permit`).set(partner).expect(200)).body)).not.toContain(`Ben ${tag}`);
    // Somebody of another company, and nobody signed in, read none of it.
    await http().get(permit()).expect(401);
    await http().get(`${V}/partner/me/prices`).set(atShop).expect(403);
    ready.mockRestore();
  });

  it('the counter: one carrier needs no choosing, near and far have their own price, and the cash is the carrier’s', async () => {
    const terms = (await http().get(`${V}/agents/${shop}/take-in-terms`).set(atShop).expect(200)).body;
    expect(terms.currency).toBe('UGX');
    expect(terms.carriers).toEqual([expect.objectContaining({ entityId: carrier, near: PRICES.near, far: PRICES.far, nearKm: 25, youEarn: 200, youHold: 0 })]);

    // The price the counter showed is the price asked: moved since, it is refused with the one of now.
    const moved = await takeIn(`A-${tag}`, { expectedTotal: 1400 });
    expect(moved.status).toBe(409);
    const a = await takeIn(`A-${tag}`, { expectedTotal: 1500 });
    expect(a.status).toBe(201);
    const parcels = app.get(ParcelService);
    expect(parcels.get(`A-${tag}`).carrier).toMatchObject({ entityId: carrier, price: 1500, currency: 'UGX', paid: 'cash' });
    const b = await takeIn(`B-${tag}`, { destPudoDid: far, destZone: 'Jinja', expectedTotal: 2500 });
    expect(b.status).toBe(201);
    expect(parcels.get(`B-${tag}`).carrier).toMatchObject({ price: 2500 });

    // Straight to the carrier: only where it gave a number, and with the payment's reference.
    expect((await takeIn(`C-${tag}`, { carrierPaid: 'direct', carrierReference: 'MP1' })).body.detail).toMatch(/gave no number to pay to/);
    await http().put(`${V}/partner/me/prices`).set(partner).send({ ...PRICES, cashLimit: 3000 }).expect(200);
    await http().put(`${V}/partner/me/pay-way`).set(partner).send({ payTo: 'MTN 0772 000 111' }).expect(200);
    expect((await takeIn(`C-${tag}`, { carrierPaid: 'direct' })).body.detail).toMatch(/Give the reference of the payment/);
    expect((await takeIn(`C-${tag}`, { carrierPaid: 'direct', carrierReference: 'MP240001' })).status).toBe(201);
    // It holds 4,000 for the carrier, less what it earned: over what the carrier allows, no more cash.
    const full = await takeIn(`D-${tag}`);
    expect(full.status).toBe(400);
    expect(full.body.detail).toMatch(/You hold .*3,400.* in cash for Nile Parcels/);
  });

  it('called off at the counter: its cash and what the shop earned come off again; one paid straight to the carrier is told to it', async () => {
    rung = [];
    await http().post(`${V}/parcels/C-${tag}/void`).set(atShop).send({ agentDid: shop, voidedPhotoRef: await shopPhotoOver(app.getHttpServer(), shop) }).expect(201);
    expect(rung.map((r) => r.title)).toEqual([expect.stringMatching(/Give .*1,500.* back for parcel C-/)]);
    const mine = (await http().get(`${V}/partner-owed/accounts`).set(atShop).expect(200)).body;
    expect(mine.items).toEqual([expect.objectContaining({ carrierEntityId: carrier, currency: 'UGX', running: expect.objectContaining({ cash: 4000, earned: 400, amount: -3600 }) })]);
  });

  it('the week is over: the shop hands over what it holds beyond what it earned, and each side says whether it came', async () => {
    const weeks = app.get(CarrierSettleService);
    // Asked now, nothing is due: the week still runs — but a shop may hand the cash over any day.
    const said = await http().post(`${V}/partner-owed/accounts/${carrier}/handed-over`).set(atShop).send({ way: 'cash', expected: 3500, all: true });
    expect(said.status).toBe(409);
    rung = [];
    const handed = (await http().post(`${V}/partner-owed/accounts/${carrier}/handed-over`).set(atShop).send({ way: 'cash', expected: 3600, all: true }).expect(201)).body;
    expect(handed).toMatchObject({ from: 'hand', amount: 3600, state: 'said', way: 'cash' });
    expect(rung).toEqual([expect.objectContaining({ title: expect.stringMatching(/Nakasero .* says it handed over .*3,600/), link: '/?go=pay' })]);
    const accounts = (await http().get(`${V}/partner/me/accounts`).set(partner).expect(200)).body;
    expect(accounts.hands).toEqual([expect.objectContaining({ payeeId: shop, open: expect.objectContaining({ settlementId: handed.settlementId }) })]);
    // The one who paid does not say it came.
    expect((await http().post(`${V}/partner-owed/payments/${handed.settlementId}/answer`).set(atShop).send({ received: true })).status).toBe(403);
    await http().post(`${V}/partner/me/payments/${handed.settlementId}/answer`).set(partner).send({ received: true }).expect(201);
    expect((await http().get(`${V}/agents/${shop}/take-in-terms`).set(atShop).expect(200)).body.carriers[0].youHold).toBe(0);

    // A parcel paid straight to the carrier: the shop earned 200, due when the week is over.
    expect((await takeIn(`E-${tag}`, { carrierPaid: 'direct', carrierReference: 'MP240002' })).status).toBe(201);
    // It says where it wants its money first: a shop that never did is asked for it, and that is a notice of its own.
    const sent = (await http().post(`${V}/payout-number/code`).set(atShop).send({ phone: `07${String(Date.now()).slice(-8)}` }).expect(201)).body;
    await http().post(`${V}/payout-number`).set(atShop).send({ code: sent.code }).expect(201);
    const later = Date.now() + 7 * DAY;
    expect(weeks.accounts(carrier, later)).toMatchObject({ toPay: 200, toPayHands: 1, overdue: 0 });
    // Not paid in time, and a week after that: no new parcel for it, until it says it paid.
    const permits = app.get(CarrierPermitService);
    expect(permits.standing(carrier, later).pauses).toEqual([]);
    rung = [];
    const muchLater = Date.now() + 28 * DAY;
    weeks.look(later);
    weeks.look(later);
    weeks.look(muchLater);
    expect(rung.map((r) => r.title)).toEqual([expect.stringMatching(/^Pay .*200/), expect.stringMatching(/^Pay .*200/), expect.stringMatching(/sells no new trips until/)]);
    expect(permits.standing(carrier, muchLater).pauses).toEqual(['unpaid']);
    const paid = weeks.sayPaid('carrier', carrier, shop, { way: 'phone', reference: 'MP999', expected: 200 }, 'Chantal', muchLater);
    expect(permits.standing(carrier, muchLater).pauses).toEqual([]);
    // It did not come: said back, with the shop's own words, and staff read it.
    rung = [];
    await http().post(`${V}/partner-owed/payments/${paid.settlementId}/answer`).set(atShop).send({ received: false, note: 'Not on my phone' }).expect(201);
    expect(rung).toEqual([expect.objectContaining({ title: expect.stringMatching(/Nakasero .* did not get/), link: '/?go=pay' })]);
    const read = (await http().get(`${V}/entities/${carrier}/carrier-accounts`).set(first).expect(200)).body;
    expect(read.history[0]).toMatchObject({ state: 'not_received', note: 'Not on my phone' });
    expect((await http().get(`${V}/carriers`).set(first).expect(200)).body.items[0]).toMatchObject({ notReceived: 1 });
    // Our staff read every hand by its name, as the partner does.
    expect((await http().get(`${V}/entities/${carrier}/partner-owed`).set(first).expect(200)).body.names).toMatchObject({ [shop]: expect.stringMatching(/Nakasero/) });
    // A stranger's payment is nobody's.
    const other = await as('agent', near);
    expect((await http().post(`${V}/partner-owed/payments/${paid.settlementId}/answer`).set(other).send({ received: true })).status).toBe(404);
    await http().post(`${V}/partner/me/payments/${paid.settlementId}/again`).set(partner).send({ way: 'phone', reference: 'MP1000' }).expect(201);
    await http().post(`${V}/partner-owed/payments/${paid.settlementId}/answer`).set(atShop).send({ received: true }).expect(201);
  });

  describe('2026-12-26 — booked in the Send app with a carrier', () => {
    let sender: Record<string, string>;
    let senderDid = '';
    const mint = (more: Record<string, unknown> = {}) =>
      http().post(`${V}/identity/parcels`).set(sender).send({ receiverMobile: '+256772000009', originPudoDid: shop, destPudoDid: near, dimensionsCm: { l: 20, w: 15, h: 10 }, weightKg: 1, nothingForbidden: true, ...more });
    const intake = async (id: string, more: Record<string, unknown> = {}) => http().post(`${V}/parcels/${id}/intake`).set(atShop).send({ dropoffPhotoRef: await shopPhotoOver(app.getHttpServer(), shop), ...more });
    const seen = async (id: string) => (await http().get(`${V}/identity/parcels/${id}`).set(sender).expect(200)).body;

    beforeAll(async () => {
      const person = app.get(PersonService).ensurePerson(`+25675${Math.random().toString().slice(2, 9)}`);
      senderDid = person.personDid;
      sender = await as('consumer', senderDid);
    });

    it('our own quote still answers nothing there; the carriers answer with their prices, near and far, and nothing private', async () => {
      const ask = (dest: string) => http().get(`${V}/quote/carriers`).query({ origin: shop, dest, l: 20, w: 15, h: 10, kg: 1 });
      expect((await http().get(`${V}/quote`).query({ origin: shop, dest: near })).status).toBe(403);
      const q = (await ask(near).expect(200)).body;
      expect(q).toEqual({ country: 'UG', size: 'S', near: true, carriers: [{ entityId: carrier, name: `Nile Parcels ${tag}`, price: 1500, currency: 'UGX', straight: true }] });
      expect((await ask(far).expect(200)).body).toMatchObject({ near: false, carriers: [expect.objectContaining({ price: 2500 })] });
    });

    it('at the price shown, in the carrier’s name: nothing is paid yet, and a price that moved is refused with the one of now', async () => {
      const moved = await mint({ carrierEntityId: carrier, expectedTotal: 1400 });
      expect([moved.status, moved.body.code]).toEqual([409, 'PRICE_CHANGED']);
      expect(moved.body.detail).toMatch(/1,?500/);
      const nobody = await mint({ carrierEntityId: 'nobody', expectedTotal: 1500 });
      expect(nobody.body.detail).toMatch(/That carrier takes no new parcels now/);
      // The Send app brings the sender back to the carriers by this field.
      expect(nobody.body.params?.field).toBe('carrierEntityId');
      const made = (await mint({ carrierEntityId: carrier, expectedTotal: 1500 }).expect(201)).body;
      expect(made.price).toEqual({ routeMode: 'locked', currency: 'UGX', total: 1500 });
      const id = made.parcel.parcelId as string;
      expect(made.parcel).toMatchObject({ carriedBy: `Nile Parcels ${tag}`, dropOff: { price: 1500, currency: 'UGX', carrier: { name: `Nile Parcels ${tag}`, sells: true, straight: true } } });
      // No online payment to us: it is the carrier's money.
      expect((await http().get(`${V}/identity/parcels/${id}/pay`).set(sender).expect(200)).body).toMatchObject({ offered: false });

      // The counter reads who it is for, what to take and what it earns, before it says yes.
      const look = (await http().get(`${V}/parcels/${id}/intake-preview`).set(atShop).expect(200)).body;
      expect(look).toMatchObject({ kind: 'peer_send', intakeReady: true, cashDue: 1500, currency: 'UGX', carrier: { entityId: carrier, price: 1500, sells: true, youEarn: 200, payTo: 'MTN 0772 000 111' } });
      expect((await http().get(`${V}/parcels/${id}/intake-preview`).set(await as('agent', near))).status).toBe(403);

      // Straight to the carrier needs its reference; then it is sold, and the shop is owed its take-in.
      expect((await intake(id, { carrierPaid: 'direct' })).body.detail).toMatch(/Give the reference of the payment/);
      expect(app.get(ParcelService).get(id).carrier).toBeUndefined();
      expect((await intake(id, { carrierPaid: 'direct', carrierReference: 'MP250001' })).status).toBe(201);
      expect(app.get(ParcelService).get(id)).toMatchObject({ status: 'At_PUDO', paidStatus: 'ParcelPaid', carrierPays: true, carrier: { entityId: carrier, price: 1500, paid: 'direct', reference: 'MP250001' } });
      const owed = (await http().get(`${V}/partner-owed/accounts`).set(atShop).expect(200)).body.items[0];
      expect(owed.running).toMatchObject({ steps: 1, earned: 200, cash: 0 });
      expect((await seen(id)).carriedBy).toBe(`Nile Parcels ${tag}`);
    });

    it('moved to another shop at that carrier’s price from there; heavier on a scale that counts, the price of its list', async () => {
      const id = (await mint({ carrierEntityId: carrier, expectedTotal: 1500 }).expect(201)).body.parcel.parcelId as string;
      const path = `${V}/identity/parcels/${id}/move`;
      expect((await http().get(path).query({ to: far }).set(sender).expect(200)).body).toMatchObject({ canMove: true, was: 1500, now: 2500, difference: 1000, currency: 'UGX' });
      expect((await http().post(path).set(sender).send({ to: far, expectedTotal: 2400 })).status).toBe(409);
      expect((await http().post(path).set(sender).send({ to: far, expectedTotal: 2500 }).expect(201)).body).toMatchObject({ moved: true, now: 2500 });
      const atFar = await as('agent', far);
      const look = (await http().get(`${V}/parcels/${id}/intake-preview`).set(atFar).expect(200)).body;
      expect(look).toMatchObject({ cashDue: 2500, carrier: { price: 2500 } });
      const taken = await http().post(`${V}/parcels/${id}/intake`).set(atFar).send({ dropoffPhotoRef: await shopPhotoOver(app.getHttpServer(), far), carrierPaid: 'cash' });
      expect(taken.status).toBe(201);
      expect(app.get(ParcelService).get(id).carrier).toMatchObject({ price: 2500, paid: 'cash' });
    });

    it('on hold by one of staff, with why: told in writing, no new parcel in its name, booked ones not taken in, and its senders told', async () => {
      const booked = (await mint({ carrierEntityId: carrier, expectedTotal: 1500 }).expect(201)).body.parcel.parcelId as string;
      const path = `${V}/entities/${carrier}/hold`;
      await http().post(path).set(first).send({ reason: 'short' }).expect(400);
      await http().post(path).set(partner).send({ reason: 'Three shops wrote to us' }).expect(403);
      rung = [];
      expect((await http().post(path).set(first).send({ reason: 'Three shops wrote to us' }).expect(201)).body).toMatchObject({ held: true, by: `Ada ${tag}`, reason: 'Three shops wrote to us' });
      expect(rung.map((r) => r.title)).toEqual([`Nile Parcels ${tag} is on hold`, `Nile Parcels ${tag} takes no new parcels now`]);
      expect(rung[1].did).toBe(senderDid);
      // Its own people read why, and never who of our staff.
      const me = (await http().get(`${V}/partner/me`).set(partner).expect(200)).body;
      expect(me.hold).toMatchObject({ reason: 'Three shops wrote to us' });
      expect(JSON.stringify([me, (await http().get(`${V}/partner/me/permit`).set(partner).expect(200)).body])).not.toContain(`Ada ${tag}`);
      // The console reads both, on the list and on the company's record, with its line in the history.
      expect((await http().get(`${V}/carriers`).set(first).expect(200)).body.items[0]).toMatchObject({ sells: false, pauses: ['hold'], heldAt: expect.any(String) });
      const record = (await http().get(`${V}/entities/${carrier}/record`).set(first).expect(200)).body;
      expect(record.entity.hold).toMatchObject({ by: `Ada ${tag}` });
      expect(record.changes[0]).toMatchObject({ what: 'hold', to: 'Three shops wrote to us' });
      // Nothing new: not at the counter, not in the Send app, not one booked before.
      expect((await takeIn(`H-${tag}`)).status).toBe(403);
      expect((await http().get(`${V}/quote/carriers`).query({ origin: shop, dest: near, size: 'S' })).body.detail).toMatch(/No carrier sells trips in Uganda yet/);
      const late = await intake(booked);
      expect([late.status, late.body.detail]).toEqual([400, expect.stringMatching(/takes no new parcels now. The sender cancels this booking/)]);
      expect((await seen(booked)).dropOff.carrier).toMatchObject({ sells: false });
      // Its sender cancels it: nothing was paid.
      await http().post(`${V}/identity/parcels/${booked}/cancel`).set(sender).expect(201);
      // Lifted by another: it sells again, at once.
      expect((await http().post(`${path}/lift`).set(second).send({ note: 'Paid, and seen' }).expect(201)).body).toMatchObject({ held: false });
      expect((await http().get(`${V}/partner/me`).set(partner).expect(200)).body.hold).toBeUndefined();
      expect((await http().get(`${V}/quote/carriers`).query({ origin: shop, dest: near, size: 'S' }).expect(200)).body.carriers).toHaveLength(1);
      expect((await http().post(`${path}/lift`).set(second).send({})).status).toBe(400);
    });
  });

  it('2026-12-26 — a company applies at seebuyget.com/partner: thanked by email, read by staff, gone on with, or not now with why', async () => {
    const body = { company: `Lake Couriers ${tag}`, country: 'ug', contact: 'Sarah', email: `office-${tag}@example.com`, phone: '+256 772 123 456', about: 'We bring parcels from Kampala to Jinja with six vans, every day.', locale: 'nl' };
    const apply = (more: Record<string, unknown> = {}) => http().post(`${V}/partner-applications`).send({ ...body, ...more });
    const sent = jest.spyOn(app.get(MailService), 'send');
    // Every field says what is wrong with it, and a number without its country code is not guessed.
    expect((await apply({ phone: '0772 123 456' })).body.detail).toMatch(/with its country code/);
    expect((await apply({ about: 'Parcels' })).status).toBe(400);
    const { reference } = (await apply().expect(201)).body;
    expect(reference).toMatch(/^SBG-[A-Z2-9]{6}$/);
    expect(sent).toHaveBeenLastCalledWith('partner-application', { address: body.email, lang: 'nl' }, expect.objectContaining({ step: 'received', reference }));
    // A machine that fills every field is thanked, and kept by nobody.
    const machine = (await apply({ website: 'http://x.example', email: 'm@example.com' }).expect(201)).body.reference;
    await http().get(`${V}/partner-applications`).expect(401);
    const list = (await http().get(`${V}/partner-applications`).set(first).expect(200)).body;
    expect(list.items.map((a: { reference: string }) => a.reference)).toEqual([reference]);
    expect(list.items[0]).toMatchObject({ country: 'UG', phone: '+256772123456', state: 'open' });
    expect(JSON.stringify(list)).not.toContain(machine);

    const decide = (ref: string, dto: Record<string, unknown>) => http().post(`${V}/partner-applications/${ref}/decision`).set(first).send(dto);
    expect((await decide(reference, { takeOn: false })).status).toBe(400);
    const taken = (await decide(reference, { takeOn: true }).expect(201)).body;
    expect(taken).toMatchObject({ state: 'taken_on', entityId: expect.stringMatching(/^partner-ug-lake-couriers/) });
    expect(app.get(EntityService).get(taken.entityId)).toMatchObject({ kind: 'partner', status: 'draft', jurisdiction: 'UG' });
    expect(app.get(PartnerMemberService).membersOf(taken.entityId)).toEqual([expect.objectContaining({ name: 'Sarah', state: 'invited' })]);
    expect(sent).toHaveBeenLastCalledWith('partner-application', expect.anything(), expect.objectContaining({ step: 'taken_on' }));
    expect((await decide(reference, { takeOn: true })).status).toBe(400);
    // A draft company is not put on hold: it does nothing yet.
    expect((await http().post(`${V}/entities/${taken.entityId}/hold`).set(first).send({ reason: 'Nothing to stop here' })).body.detail).toMatch(/is not switched on yet/);

    const second_ = (await apply({ company: 'Hill Riders' }).expect(201)).body.reference;
    expect((await decide(second_, { takeOn: false, note: 'We have a carrier there now' }).expect(201)).body).toMatchObject({ state: 'not_now' });
    expect(sent).toHaveBeenLastCalledWith('partner-application', expect.anything(), expect.objectContaining({ step: 'not_now', reason: 'We have a carrier there now' }));
    sent.mockRestore();
  });

  it('our fee: a share of each trip sold, invoiced when the month is over, and said paid by staff', async () => {
    const fees = app.get(CarrierFeeService);
    const running = (await http().get(`${V}/partner/me/fee`).set(partner).expect(200)).body;
    // A 1,500, B 2,500, E 1,500 — C was called off — and two booked in the Send app, 1,500 and 2,500: five percent of 9,500.
    expect(running).toMatchObject({ currency: 'UGX', feePct: 5, parcels: 5, counting: 475, invoices: [] });
    // No company of ours was named to invoice it: the month waits, and staff read why.
    const next = Date.now() + 40 * DAY;
    fees.issueDue(next);
    expect(fees.viewFor(carrier, next)).toMatchObject({ invoices: [], waiting: 475, waitsFor: 'no_company' });
    expect((await http().get(`${V}/entities/${carrier}/carrier-fees`).set(first).expect(200)).body).toMatchObject({ counting: 475, invoices: [] });
  });

  it('2026-12-26 — its own payment code: read by the server, shown at the counters a day after a change, and at once when it is put back', async () => {
    const put = (body: Record<string, unknown>, who = partner) => http().put(`${V}/partner/me/pay-way`).set(who).send(body);
    const counter = async () => (await http().get(`${V}/agents/${shop}/take-in-terms`).set(atShop).expect(200)).body.carriers[0];
    const straight = async () => (await http().get(`${V}/quote/carriers`).query({ origin: shop, dest: near, l: 20, w: 15, h: 10, kg: 1 }).expect(200)).body.carriers[0].straight;
    await put({ code: 'WALLET:NILE' }, atShop).expect(403);
    const not = await put({ code: 'sbg:parcel:PUD-1' });
    expect([not.status, not.body.params?.field]).toEqual([400, 'code']);
    expect(not.body.detail).toMatch(/not a way to pay you/);
    expect(await counter()).toMatchObject({ payTo: 'MTN 0772 000 111' });

    rung = [];
    const changed = (await put({ code: 'WALLET:NILE:0772000111' }).expect(200)).body;
    expect(changed.payWay).toMatchObject({ payTo: 'MTN 0772 000 111', code: 'WALLET:NILE:0772000111', setBy: 'Chantal' });
    expect(Date.parse(changed.payWay.pausedUntil)).toBeGreaterThan(Date.now() + DAY - 60_000);
    expect(rung).toEqual([expect.objectContaining({ title: 'Chantal changed where senders pay you', link: '/?go=prices' })]);
    // Every counter, and the Send app: cash only until then. Our staff read it on the company's record.
    const now = await counter();
    expect(now).toMatchObject({ payPausedUntil: changed.payWay.pausedUntil });
    expect([now.payTo, now.payCode]).toEqual([undefined, undefined]);
    expect(await straight()).toBe(false);
    expect((await takeIn(`P-${tag}`, { carrierPaid: 'direct', carrierReference: 'MP260001' })).body.detail).toMatch(/gave no number to pay to/);
    expect((await http().get(`${V}/entities/${carrier}/carrier-permit`).set(first).expect(200)).body.payWay).toMatchObject({ code: 'WALLET:NILE:0772000111' });
    // Paid at a counter with no signal before the change: the money went already.
    expect((await takeIn(`P-${tag}`, { carrierPaid: 'direct', carrierReference: 'MP260001', observedAt: new Date(Date.now() - 10 * 60_000).toISOString() })).status).toBe(201);

    // Put back to what the shops showed: at once.
    expect((await put({ code: '' }).expect(200)).body.payWay.pausedUntil).toBeUndefined();
    expect(await counter()).toMatchObject({ payTo: 'MTN 0772 000 111' });
    expect(await straight()).toBe(true);
  });

  it('2026-12-26 — payments per country: read by every working role, for their own countries; a figure is money’s, a choice an administrator’s, and Russia waits for the lawyer', async () => {
    const auth = app.get(AuthService);
    const member = (role: string, countries?: string[]) => bearer(auth.mintOperatorSession({ name: `${role} ${tag}`, revocationKey: `operator:${role}-${tag}`, staffRoles: [role], ...(countries ? { staffCountries: countries } : {}) }).access_token);
    const [support, money, dutch] = [member('support'), member('money'), member('admin', ['NL'])];
    const C = `${V}/country-payments`;
    const list = (await http().get(C).set(support).expect(200)).body.countries as Array<{ country: string; paid: string; carriersWithOwn: number; lawyerFirst: boolean }>;
    expect(list.find((c) => c.country === 'UG')).toMatchObject({ paid: 'carrier', carriersWithOwn: 1, lawyerFirst: false });
    expect(list.map((c) => c.country)).toEqual(expect.arrayContaining(['ET', 'IN', 'KE', 'NL', 'RU', 'TZ', 'UG', 'ZA']));
    await http().get(C).set(atShop).expect(403);
    expect((await http().get(C).set(dutch).expect(200)).body.countries.map((c: { country: string }) => c.country)).toEqual(['NL']);

    const way = { name: 'MTN MoMo Open API', step: 2, pct: 1.5, link: 'https://momo.example.ug/fees' };
    await http().put(`${C}/UG/ways/mtn-api`).set(support).send(way).expect(403);
    await http().put(`${C}/UG/ways/mtn-api`).set(dutch).send(way).expect(403);
    expect((await http().put(`${C}/UG/ways/mtn-api`).set(money).send({ ...way, link: undefined })).status).toBe(400);
    const card = (await http().put(`${C}/UG/ways/mtn-api`).set(money).send(way).expect(200)).body;
    expect(card.ways.find((w: { id: string }) => w.id === 'mtn-api')).toMatchObject({ pct: 1.5, over: false, editedBy: `money ${tag}` });
    await http().post(`${C}/UG/ways/mtn-api/choice`).set(money).send({ on: true }).expect(403);
    const chosen = (await http().post(`${C}/UG/ways/mtn-api/choice`).set(first).send({ on: true }).expect(201)).body;
    expect(chosen.ways.find((w: { id: string }) => w.id === 'mtn-api').chosen).toMatchObject({ by: `Ada ${tag}` });
    expect((await http().delete(`${C}/UG/ways/mtn-api`).set(money).expect(200)).body.ways.find((w: { id: string }) => w.id === 'mtn-api').editedBy).toBeUndefined();

    // Under sanctions: no way is chosen, and the country is not raised either, by whichever door.
    const refusal = await http().post(`${C}/RU/ways/sbp/choice`).set(first).send({ on: true, reason: 'Everybody pays with it there' });
    expect([refusal.status, refusal.body.detail]).toEqual([400, expect.stringMatching(/A lawyer answers first for this country/)]);
    expect(() => app.get(PresenceService).propose({ jurisdiction: 'RU', level: 'coming', by: 'Ada' })).toThrow(/A lawyer answers first for Russia/);
    await http().put(`${C}/RU`).set(money).send({ licence: 'asked' }).expect(403);
    expect((await http().put(`${C}/RU`).set(first).send({ licence: 'asked' }).expect(200)).body).toMatchObject({ licence: 'asked', lawyerFirst: true });
  });

  it('taken back by one of staff with why: no new parcel at once, those on their way go on, and the shop is still owed', async () => {
    rung = [];
    // Given an hour ago, as in life: a phone out of signal took a parcel in ten minutes ago.
    app.get(CarrierPermitService).known().find((p) => p.entityId === carrier)!.given!.at = new Date(Date.now() - 60 * 60_000).toISOString();
    const before = new Date(Date.now() - 10 * 60_000).toISOString();
    await http().post(`${V}/entities/${carrier}/carrier-permit/end`).set(first).send({ reason: 'x' }).expect(400);
    expect((await http().post(`${V}/entities/${carrier}/carrier-permit/end`).set(first).send({ reason: 'Its insurance was withdrawn' }).expect(201)).body).toMatchObject({ state: 'ended', sells: false });
    expect(rung).toEqual([expect.objectContaining({ title: 'Your company sells no new trips in Uganda' })]);
    expect((await takeIn(`F-${tag}`)).status).toBe(403);
    // Taken in with no signal before it was taken back, and sent now: the goods and the money changed hands already.
    const kept = await takeIn(`G-${tag}`, { observedAt: before });
    expect(kept.status).toBe(201);
    expect((await http().get(`${V}/partner-owed/accounts`).set(atShop).expect(200)).body.items).toHaveLength(1);
  });
});
