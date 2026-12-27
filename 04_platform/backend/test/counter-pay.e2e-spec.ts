import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AuthService } from '../src/foundation/auth/auth.service';
import { PresenceService } from '../src/foundation/presence/presence.service';
import { AgentService } from '../src/modules/pudo/agent.service';
import { WalletGateService } from '../src/modules/pudo/wallet-gate.service';
import { shopPhotoOver } from './content-photo';
import { declared } from './declared';
import { staffOnboardsShop } from './staff-onboards-a-shop';

/**
 * 2026-12-27 — MONEY AT A SHOP'S COUNTER WITHOUT CASH, over the wire ("Build these 4"): a parcel paid by phone at the counter of a shop with
 * nothing on its balance (the sandbox's stand-in is confirmed by staff, as the provider would), given back, undone; cash turned off for a
 * country by two of its staff; the day's cash-up with what the shop tops up; and the month's sheet for its bookkeeper. The money itself
 * is tested in counter-pay.service.spec.ts, the sheet in shop-cash-sheet.spec.ts.
 */
describe('paid at a shop’s counter without cash, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let first: Record<string, string>;
  let second: Record<string, string>;
  let shop = '';
  let other = '';
  let atShop: Record<string, string>;
  let atOther: Record<string, string>;
  let asked: { paymentId: string; payRef?: string; amount: number };
  const tag = Math.random().toString(36).slice(2, 8).toUpperCase();
  const V = '/v1/sbg';
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const hours = { open: '00:00', close: '23:59' };
  const PNG = (n: number) => `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`${tag}${n}`)]).toString('base64')}`;
  let shots = 0;

  const onboard = async (shopName: string): Promise<[string, Record<string, string>]> => {
    const u = Math.random().toString().slice(2, 9);
    const reg = await staffOnboardsShop(() => http(), first, {
      shopName, country: 'KE', location: { lat: -1.286, lng: 36.817 }, landmark: 'by the market', shelf: { rows: 3, cols: 3 }, zone: 'Nairobi',
      openingHours: { mon: hours, tue: hours, wed: hours, thu: hours, fri: hours, sat: hours, sun: hours },
      fullName: 'Test Owner', nationalId: `CP-${u}`, mobile: `+2547${u}0`.slice(0, 13), deviceImei: `IMEI-${u}`,
      requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true },
    } as never);
    const did = reg.body.did as string;
    const who = bearer((await http().post('/v1/auth/token').send({ role: 'agent', did }).expect(201)).body.access_token);
    const photo = async (kind: string) => (await http().post(`${V}/media`).set(who).send({ kind, dataUrl: PNG((shots += 1)) }).expect(201)).body.mediaId as string;
    await http().post(`${V}/agents/${did}/submit-kyc`).set(who).send({ idCopyRef: await photo('kyc_id'), tradingLicenceRef: await photo('kyc_licence'), shopPhotoRefs: [await photo('shop')] }).expect(201);
    await http().post(`${V}/agents/${did}/kyc-decision`).set(first).send({ approve: true, licenceExpiresAt: '2099-12-31' }).expect(201);
    declared(app, 'shop', did);
    app.get(AgentService).setPrice(did, 300);
    return [did, who];
  };
  const takeIn = async (parcelId: string, more: Record<string, unknown> = {}) =>
    http().post(`${V}/parcels/accept`).set(atShop).send({ agentDid: shop, parcelId, size: 'S', destZone: 'Nairobi', nothingForbidden: true, senderMobile: '+254711222333', receiverMobile: '+254711222444', dropoffPhotoRef: await shopPhotoOver(app.getHttpServer(), shop), ...more });
  const ask = (parcelId: string, more: Record<string, unknown> = {}) => http().post(`${V}/parcels/phone-payment`).set(atShop).send({ parcelId, phone: '+254711222333', size: 'S', ...more });
  /** Our staff stand in for the provider on the sandbox: its confirmation comes through the provider's own door. */
  const paid = async (reference: string, amount: number) => {
    const list = (await http().get('/v1/rails/funding?limit=200').set(first).expect(200)).body;
    const f = (list.items as Array<{ fundingId: string; reference: string; payerKind: string; purpose: string; label?: string }>).find((x) => x.reference === reference)!;
    expect(f).toMatchObject({ payerKind: 'counter', purpose: 'counter' });
    await http().post(`/v1/rails/funding/${f.fundingId}/simulate`).set(first).send({ providerRef: `MPX${Math.random().toString().slice(2, 11)}`, amount }).expect(201);
  };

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
    app.get(PresenceService).set({ jurisdiction: 'KE', level: 'established', by: 'a test', approvedBy: 'another' });
    [shop, atShop] = await onboard(`Duka ${tag}`);
    [other, atOther] = await onboard(`Kiosk ${tag}`);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('the counter reads that a payment by phone works before it asks anything, and that a paid parcel is open to it with an empty balance', async () => {
    expect((await http().get(`${V}/agents/${shop}/take-in-terms`).set(atShop).expect(200)).body).toMatchObject({ promise: 'ours', cashAccepted: true, counterPay: { by: 'phone', currency: 'KES', test: true } });
    expect((await http().get(`${V}/agents/${shop}/can-transact`).set(atShop).expect(200)).body).toMatchObject({ ok: false, paidOk: true });
    expect((await takeIn(`PUD-${tag}0`)).status).toBeGreaterThanOrEqual(400);
  });

  it('asked at the price the take-in charges, never the counter’s own; read by that counter alone; nothing taken in until it is paid', async () => {
    const wrong = await ask(`PUD-${tag}1`, { expectedTotal: 12 });
    expect(wrong.status).toBe(409);
    expect(wrong.body.type ?? wrong.body.code).toMatch(/PRICE_CHANGED/i);
    const r = await ask(`PUD-${tag}1`, { expectedTotal: 300 });
    expect(r.status).toBe(201);
    asked = r.body;
    expect(asked).toMatchObject({ paymentId: expect.stringMatching(/^cp_/), state: 'asked', amount: 300, currency: 'KES', reference: `PUD-${tag}1`, phoneEnds: '333', payRef: expect.any(String), test: true });
    expect(JSON.stringify(asked)).not.toContain('711222');
    await http().get(`${V}/parcels/phone-payment/${asked.paymentId}`).set(atOther).expect(404);
    await http().get(`${V}/parcels/phone-payment/${asked.paymentId}`).set(first).expect(403);
    await http().post(`${V}/parcels/phone-payment/${asked.paymentId}/give-back`).set(atOther).expect(404);
    await http().post(`${V}/parcels/phone-payment/${asked.paymentId}/give-back`).set(first).expect(403);
    await http().post(`${V}/parcels/phone-payment/${asked.paymentId}/give-back`).expect(401);
    expect((await takeIn(`PUD-${tag}1`, { paymentId: asked.paymentId })).status).toBeGreaterThanOrEqual(400);
    // Nobody pays for a parcel this counter would turn away.
    expect((await ask(`PUD-${tag}9`, { weightKg: 900, dimensionsCm: { l: 200, w: 150, h: 150 } })).status).toBeGreaterThanOrEqual(400);
  });

  it('paid: the payer’s own page says so, the parcel is taken in, and the shop’s register has both lines', async () => {
    await paid(asked.payRef!, 300);
    expect((await http().get(`${V}/parcels/phone-payment/${asked.paymentId}`).set(atShop).expect(200)).body).toMatchObject({ state: 'paid' });
    const page = await http().get(`${V}/payment-hub/paid/${asked.paymentId}`).expect(200);
    expect(page.text).toContain(`PUD-${tag}1`);
    expect(page.text).not.toContain('711222');
    const taken = await takeIn(`PUD-${tag}1`, { paymentId: asked.paymentId });
    expect(taken.body).toMatchObject({ status: 'At_PUDO' });
    expect(taken.status).toBe(201);
    const rows = (await http().get(`${V}/agents/${shop}/ledger?type=COUNTER_PAID`).set(atShop).expect(200)).body;
    expect((rows.items ?? rows)[0]).toMatchObject({ type: 'COUNTER_PAID', sign: '+', amount: 300, reference: `PUD-${tag}1` });
    // Used: it goes back only as the parcel is undone.
    const late = await http().post(`${V}/parcels/phone-payment/${asked.paymentId}/give-back`).set(atShop);
    expect(late.status).toBe(400);
    expect(late.body.detail).toContain(`PUD-${tag}1`);
  });

  it('paid and then not sent: the counter gives it back with one tap', async () => {
    const r = (await ask(`PUD-${tag}2`)).body;
    expect((await http().post(`${V}/parcels/phone-payment/${r.paymentId}/give-back`).set(atShop)).status).toBe(400);
    await paid(r.payRef, 300);
    expect((await http().post(`${V}/parcels/phone-payment/${r.paymentId}/give-back`).set(atShop).expect(201)).body).toEqual({ paymentId: r.paymentId, givenBack: 300, currency: 'KES' });
    expect((await http().get(`${V}/parcels/phone-payment/${r.paymentId}`).set(atShop).expect(200)).body).toMatchObject({ state: 'failed', givenBack: 300, backState: 'owed' });
    expect((await takeIn(`PUD-${tag}2`, { paymentId: r.paymentId })).body.detail).toMatch(/given back/);
  });

  it('the day’s cash-up: cash in the till, what the shop tops up for it, and what was paid by phone beside it', async () => {
    app.get(WalletGateService).topUp(shop, 1000);
    expect((await takeIn(`PUD-${tag}3`)).status).toBe(201);
    const view = (await http().get(`${V}/shop/cash-up`).set(atShop).expect(200)).body;
    expect(view).toMatchObject({ taken: 300, inTill: 300, count: 1, paidOtherwise: { count: 1, amount: 300 } });
    // The shop keeps what it asks above our price: it tops up less than is in its till.
    expect(view.topUp.amount).toBeGreaterThan(0);
    expect(view.topUp.amount).toBeLessThan(300);
    expect(view.topUp).toEqual({ left: view.topUp.amount, toppedUp: 0, amount: view.topUp.amount });
    app.get(WalletGateService).topUp(shop, view.topUp.amount);
    expect((await http().get(`${V}/shop/cash-up`).set(atShop).expect(200)).body.topUp).toMatchObject({ amount: 0 });
  });

  it('the month’s sheet, as a page and as a file: the shop’s own sign-in alone', async () => {
    const page = await http().get(`${V}/shop/cash-sheet.html`).set(atShop).expect(200);
    expect(page.headers['content-type']).toMatch(/text\/html/);
    expect(page.headers['cache-control']).toContain('no-store');
    expect(page.text).toContain(`Duka ${tag}`);
    const file = await http().get(`${V}/shop/cash-sheet.csv`).set(atShop).expect(200);
    expect(file.headers['content-type']).toMatch(/text\/csv/);
    expect(file.text.trim().split(/\r?\n/)).toHaveLength(2);
    await http().get(`${V}/shop/cash-sheet.html?month=2099-01`).set(atShop).expect(400);
    await http().get(`${V}/shop/cash-sheet.html`).set(first).expect(403);
    await http().get(`${V}/shop/cash-sheet.csv`).expect(401);
    expect((await http().get(`${V}/shop/cash-sheet.csv`).set(atOther).expect(200)).text.trim().split(/\r?\n/)).toHaveLength(1);
    expect(other).not.toBe(shop);
  });

  it('cash turned off for the country by two of its staff: the counter is told, refuses cash by name, and takes a paid parcel in', async () => {
    const item = `${V}/country-checklists/KE/counter_cash`;
    await http().post(`${item}/tick`).set(first).send({ value: { on: false }, source: 'All money enters digitally here' }).expect(201);
    expect((await http().get(`${V}/agents/${shop}/take-in-terms`).set(atShop).expect(200)).body.cashAccepted).toBe(true);
    await http().post(`${item}/confirm`).set(second).send({}).expect(201);
    expect((await http().get(`${V}/agents/${shop}/take-in-terms`).set(atShop).expect(200)).body).toMatchObject({ cashAccepted: false, counterPay: { by: 'phone' } });
    const refusal = await takeIn(`PUD-${tag}4`);
    expect(refusal.status).toBeGreaterThanOrEqual(400);
    expect(refusal.body.detail).toMatch(/takes no cash/);
    const r = (await ask(`PUD-${tag}4`)).body;
    await paid(r.payRef, 300);
    expect((await takeIn(`PUD-${tag}4`, { paymentId: r.paymentId })).status).toBe(201);
  });
});
