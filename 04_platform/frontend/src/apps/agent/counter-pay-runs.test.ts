// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'preact/test-utils';
import { bookedDue, counterMoney, orderDue, releaseDue, walkUpDue, type CounterDue, type CounterMoney } from './counterPay';
import { SHOP, openShop, runShopApp, settle, standInServer } from './hookHarness';
import type { AgentState } from './useAgentApp';
import type { PhonePay } from './types';

/*
 * 2026-12-27 — PAID AT THE COUNTER WITHOUT CASH, AS THE APP RUNS IT (counterPay.ts; the owner: "We have to avoid cash payments, all
 * money should enter our system digital"). The app's own hook runs whole against a stand-in server: the parcel is not taken in before
 * it is paid, unless cash was chosen for it; the payment goes with the act; the server's own price is said where it moved; and a
 * payment nobody used is given back.
 */
const OTHER = 'did:sbg:pudo:mama';
const NOT_FOUND = { error: { code: 'NOT_FOUND', status: 404, title: 'Not found', retryable: false } as never };
const TERMS = { promise: 'ours', jurisdiction: 'NL', level: 'full', coverLimit: 500, coverBasis: 'declared', currency: 'EUR', cashAccepted: true, paidOut: true, counterPay: { by: 'qr', currency: 'EUR' } };
const pay = (over: Partial<PhonePay> = {}) => ({ paymentId: 'cp_1', state: 'asked', for: 'take_in', phoneEnds: '', byQr: true, amount: 6, currency: 'EUR', test: false, askedAt: new Date().toISOString(), ...over });
async function wait(ms: number) {
  await act(async () => void vi.advanceTimersByTime(ms));
  await settle();
}
afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
  sessionStorage.clear();
});
const moneyNow = (s: AgentState, due: CounterDue | null): CounterMoney => {
  const m = counterMoney({ terms: s.preMint?.terms ?? s.takeInTerms, due, pay: s.phonePay, cashFor: s.payCashFor, moved: s.payMoved, gate: s.gate, online: true });
  expect(m).not.toBeNull();
  return m!;
};
const shop = (over: Parameters<typeof openShop>[0] = {}) =>
  openShop({
    me: { data: { did: SHOP, displayName: 'Hoek Winkel', status: 'active', country: 'NL', zone: 'NL-AMS' } },
    networkPoints: { data: [{ did: OTHER, shopName: 'Mama', zone: 'NL-AMS', country: 'NL', openState: 'open', pricePerParcel: 0 }] },
    takeInTerms: { data: TERMS },
    classify: { data: { size: 'S', dedicated: false } },
    walkUpQuote: { data: { zone: 'NL-AMS', locked: { gross: 6 }, currency: 'EUR' } },
    intakePreview: NOT_FOUND,
    accept: { data: { parcelId: 'PUD-AB12CD', shipmentCost: 6, currency: 'EUR' } },
    askCounterPay: { data: pay() },
    ...over,
  });
const walkUp = (s: AgentState) => walkUpDue(s.accept.parcelId, s.acceptPrice, s.agent?.pricePerParcel, s.agent?.currency);

async function filled(server: ReturnType<typeof standInServer>) {
  const app = await runShopApp(server);
  await app.act((a) => a.go('accept'));
  await app.act((a) => a.setDims({ l: '30', w: '20', h: '10', kg: '2' }));
  await app.act((a) => a.deriveSize());
  await app.act((a) => a.setAccept({ parcelId: 'PUD-AB12CD', destPudoDid: OTHER, nothingForbidden: true, senderMobile: '+31600000001' }));
  await app.act((a) => a.setTermsTold(true));
  await wait(1_000);
  expect(app.state.acceptPrice?.gross).toBe(6);
  return app;
}

describe('a parcel with no booking', () => {
  it('is not taken in before it is paid; asked with what its price is worked out from; then taken in with its payment, and no cash is said', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const server = standInServer(shop({ phonePayment: () => ({ data: pay({ state: 'paid' }) }) }));
    const app = await filled(server);
    await app.act((a) => a.submitAccept());
    expect(server.called('accept')).toEqual([]);

    await app.act((a) => a.askCounterPay(moneyNow(app.state, walkUp(app.state)), ''));
    expect(server.called('askCounterPay')).toEqual([[{ agentDid: SHOP, parcelId: 'PUD-AB12CD', for: 'take_in', destPudoDid: OTHER, dimensionsCm: { l: 30, w: 20, h: 10 }, weightKg: 2, expectedTotal: 6 }]]);
    expect(app.state.phonePay).toMatchObject({ paymentId: 'cp_1', for: 'take_in', parcelId: 'PUD-AB12CD', state: 'asked' });
    await app.act((a) => a.submitAccept());
    expect(server.called('accept')).toEqual([]);

    await wait(3_000);
    expect(app.state.phonePay).toMatchObject({ state: 'paid', for: 'take_in', parcelId: 'PUD-AB12CD' });
    await app.act((a) => a.submitAccept());
    expect(server.called('accept')).toHaveLength(1);
    expect(server.called('accept')[0][0]).toMatchObject({ parcelId: 'PUD-AB12CD', paymentId: 'cp_1', expectedTotal: 6 });
    expect(app.state.acceptedLabel?.paidHere).toEqual({ amount: 6, currency: 'EUR' });
    expect(app.state.acceptedLabel?.cash).toBeUndefined();
    expect(app.state.phonePay).toBeNull();
    await app.stop();
  });

  it('in cash where that was chosen for it, and only for it: the next one is asked for its payment again', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const server = standInServer(shop());
    const app = await filled(server);
    await app.act((a) => a.payInCash(walkUp(app.state), true));
    await app.act((a) => a.submitAccept());
    expect(server.called('accept')).toHaveLength(1);
    expect(server.called('accept')[0][0]).not.toHaveProperty('paymentId');
    expect(server.called('accept')[0][0]).not.toHaveProperty('paymentMode');
    expect(app.state.acceptedLabel?.cash).toEqual({ amount: 6, currency: 'EUR' });
    expect(app.state.acceptedLabel?.paidHere).toBeUndefined();
    expect(app.state.payCashFor).toBe('');
    await app.stop();
  });

  it('where the country takes no cash, it is still priced as ours: never sent as one a carrier was paid for', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const server = standInServer(shop({ takeInTerms: { data: { ...TERMS, cashAccepted: false } }, askCounterPay: { data: pay({ state: 'paid' }) } }));
    const app = await filled(server);
    await app.act((a) => a.payInCash(walkUp(app.state), true));
    await app.act((a) => a.submitAccept());
    expect(server.called('accept')).toEqual([]);
    await app.act((a) => a.askCounterPay(moneyNow(app.state, walkUp(app.state)), ''));
    await app.act((a) => a.submitAccept());
    expect(server.called('accept')[0][0]).toMatchObject({ paymentId: 'cp_1' });
    expect(server.called('accept')[0][0]).not.toHaveProperty('paymentMode');
    await app.stop();
  });

  it('the price moved: the new one is said and asked next; nothing is taken in meanwhile', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const server = standInServer(shop({ askCounterPay: { error: { code: 'PRICE_CHANGED', status: 409, title: 'The price changed', retryable: false, params: { expected: 6, now: 7 } } as never } }));
    const app = await filled(server);
    await app.act((a) => a.askCounterPay(moneyNow(app.state, walkUp(app.state)), ''));
    expect(app.state.phonePay).toBeNull();
    expect(app.state.acceptPrice?.gross).toBe(7);
    server.answers.askCounterPay = { data: pay({ state: 'paid', amount: 7 }) };
    await app.act((a) => a.askCounterPay(moneyNow(app.state, walkUp(app.state)), ''));
    expect(server.called('askCounterPay')[1][0]).toMatchObject({ expectedTotal: 7 });
    await app.act((a) => a.submitAccept());
    expect(server.called('accept')[0][0]).toMatchObject({ paymentId: 'cp_1', expectedTotal: 7 });
    await app.stop();
  });

  it('a prompt needs a phone; nothing is asked before the parcel is measured and has a shop to go to', async () => {
    const terms = { ...TERMS, counterPay: { by: 'phone', currency: 'EUR' } };
    const server = standInServer(shop({ takeInTerms: { data: terms } }));
    const app = await runShopApp(server);
    await app.act((a) => a.go('accept'));
    await app.act((a) => a.setAccept({ parcelId: 'PUD-AB12CD' }));
    await app.act((a) => a.askCounterPay(moneyNow(app.state, walkUp(app.state)), '+31600000001'));
    expect(server.called('askCounterPay')).toEqual([]);
    await app.act((a) => a.setDims({ l: '30', w: '20', h: '10', kg: '2' }));
    await app.act((a) => a.setAccept({ destPudoDid: OTHER }));
    await app.act((a) => a.askCounterPay(moneyNow(app.state, walkUp(app.state)), '  '));
    expect(server.called('askCounterPay')).toEqual([]);
    await app.act((a) => a.askCounterPay(moneyNow(app.state, walkUp(app.state)), ' +31600000001 '));
    expect(server.called('askCounterPay')[0][0]).toMatchObject({ phone: '+31600000001' });
    await app.stop();
  });
});

describe('waiting for it, and giving it back', () => {
  it('a code is read for half an hour, then the counter can ask again: how it stands is the server’s to say', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    // Asked 30 min 55 s ago: read twice more, and then not by itself.
    const askedAt = new Date(Date.now() - 1_855_000).toISOString();
    const server = standInServer(shop({ askCounterPay: { data: pay({ askedAt }) }, phonePayment: () => ({ data: pay({ askedAt }) }) }));
    const app = await filled(server);
    await app.act((a) => a.askCounterPay(moneyNow(app.state, walkUp(app.state)), ''));
    for (let i = 0; i < 5; i++) await wait(3_000);
    const reads = server.called('phonePayment').length;
    expect(reads).toBeGreaterThan(0);
    expect(app.state.phonePay?.quiet).toBe(true);
    await wait(60_000);
    expect(server.called('phonePayment')).toHaveLength(reads);
    await app.stop();
  });

  it('given back: said as it stands with the server, and the parcel is not taken in on it', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const server = standInServer(shop({ askCounterPay: { data: pay({ state: 'paid' }) }, giveCounterPayBack: { data: { paymentId: 'cp_1', givenBack: 6, currency: 'EUR' } }, phonePayment: { data: pay({ state: 'failed', givenBack: 6, backState: 'sent' }) } }));
    const app = await filled(server);
    await app.act((a) => a.askCounterPay(moneyNow(app.state, walkUp(app.state)), ''));
    await app.act((a) => a.giveCounterPayBack('cp_1'));
    expect(server.called('giveCounterPayBack')).toEqual([['cp_1']]);
    expect(app.state.phonePay).toMatchObject({ state: 'failed', givenBack: 6, backState: 'sent', parcelId: 'PUD-AB12CD', for: 'take_in' });
    await app.act((a) => a.submitAccept());
    expect(server.called('accept')).toEqual([]);
    await app.stop();
  });
});

describe('booked in the Send app', () => {
  const preview = { parcelId: 'PUD-AB12CD', kind: 'peer_send', status: 'Created', intakeReady: true, cashDue: 6, currency: 'EUR', size: 'S', weightKg: 1, fragile: false, destZone: 'Z', destShopName: 'Mama', weighs: false, terms: TERMS };
  async function booked(server: ReturnType<typeof standInServer>) {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const app = await runShopApp(server);
    await app.act((a) => a.go('accept'));
    await app.act((a) => a.setAccept({ parcelId: 'PUD-AB12CD' }));
    await wait(350);
    expect(app.state.preMintState).toBe('ready');
    await app.act((a) => a.setIntakePhoto('photo_1'));
    return app;
  }

  it('paid first, then taken in with its payment; said as paid, not as cash', async () => {
    const server = standInServer(shop({ intakePreview: { data: preview }, intake: { data: { parcelId: 'PUD-AB12CD' } }, askCounterPay: { data: pay({ state: 'paid', for: 'booked' }) } }));
    const app = await booked(server);
    await app.act((a) => a.submitIntake());
    expect(server.called('intake')).toEqual([]);
    await app.act((a) => a.askCounterPay(moneyNow(app.state, bookedDue(app.state.preMint)), ''));
    expect(server.called('askCounterPay')[0][0]).toEqual({ agentDid: SHOP, parcelId: 'PUD-AB12CD', for: 'booked', expectedTotal: 6 });
    await app.act((a) => a.submitIntake());
    expect(server.called('intake')[0][6]).toEqual({ paymentId: 'cp_1' });
    expect(app.state.intakeDone).toMatchObject({ paidHere: true, cashDue: 6 });
    expect(app.state.phonePay).toBeNull();
    await app.stop();
  });

  it('paid at a price that moved: what was paid is said, not the old price', async () => {
    const server = standInServer(shop({ intakePreview: { data: preview }, intake: { data: { parcelId: 'PUD-AB12CD' } }, askCounterPay: { error: { code: 'PRICE_CHANGED', status: 409, title: 'The price changed', retryable: false, params: { expected: 6, now: 8 } } as never } }));
    const app = await booked(server);
    await app.act((a) => a.askCounterPay(moneyNow(app.state, bookedDue(app.state.preMint)), ''));
    server.answers.askCounterPay = { data: pay({ state: 'paid', for: 'booked', amount: 8 }) };
    await app.act((a) => a.askCounterPay(moneyNow(app.state, bookedDue(app.state.preMint)), ''));
    expect(server.called('askCounterPay')[1][0]).toMatchObject({ expectedTotal: 8 });
    await app.act((a) => a.submitIntake());
    expect(app.state.intakeDone).toMatchObject({ paidHere: true, cashDue: 8 });
    await app.stop();
  });

  it('cash chosen for it: taken in as before', async () => {
    const server = standInServer(shop({ intakePreview: { data: preview }, intake: { data: { parcelId: 'PUD-AB12CD' } } }));
    const app = await booked(server);
    await app.act((a) => a.payInCash(bookedDue(app.state.preMint)!, true));
    await app.act((a) => a.submitIntake());
    expect(server.called('intake')[0][6]).toEqual({});
    expect(app.state.intakeDone?.paidHere).toBeUndefined();
    await app.stop();
  });
});

describe('collected with something to pay', () => {
  const parcel = { parcelId: 'PUD-1', size: 'M', status: 'Ready_For_Pickup', destZone: 'Z', payAtCollection: { amount: 6, currency: 'EUR' } };
  const paid = pay({ state: 'paid', for: 'collection' });

  it('by its code: not handed over before it is paid, then with the payment', async () => {
    const server = standInServer(shop({ parcel: { data: parcel }, pickup: { data: {} }, askCounterPay: { data: paid } }));
    const app = await runShopApp(server);
    await app.act((a) => a.go('release'));
    expect(server.called('takeInTerms').length).toBeGreaterThan(0);
    await app.act((a) => a.setRelease({ stickerId: 'PUD-1', parcel: parcel as never, otp: '1234' }));
    await app.act((a) => a.submitPickup());
    expect(server.called('pickup')).toEqual([]);
    await app.act((a) => a.askCounterPay(moneyNow(app.state, releaseDue(app.state.release.parcel)), ''));
    expect(server.called('askCounterPay')[0][0]).toEqual({ agentDid: SHOP, parcelId: 'PUD-1', for: 'collection', expectedTotal: 6 });
    await app.act((a) => a.submitPickup());
    expect(server.called('pickup')).toEqual([['PUD-1', SHOP, '1234', undefined, 'cp_1']]);
    expect(app.state.phonePay).toBeNull();
    await app.stop();
  });

  it('by an order’s code: the same', async () => {
    const found = { parcel, binSlot: 'A1', payAtCollection: parcel.payAtCollection };
    const server = standInServer(shop({ collectConfirm: { data: {} }, askCounterPay: { data: paid } }));
    const app = await runShopApp(server);
    await app.act((a) => a.go('release'));
    await app.act((a) => a.setCollect({ code: 'COL-1', found: found as never }));
    await app.act((a) => a.confirmCollect());
    expect(server.called('collectConfirm')).toEqual([]);
    await app.act((a) => a.askCounterPay(moneyNow(app.state, orderDue(app.state.collect.found)), ''));
    await app.act((a) => a.confirmCollect());
    expect(server.called('collectConfirm')).toEqual([['PUD-1', SHOP, 'COL-1', undefined, undefined, 'cp_1']]);
    await app.stop();
  });

  it('nothing to pay: handed over as before, with no payment', async () => {
    const server = standInServer(shop({ pickup: { data: {} }, parcel: { data: parcel } }));
    const app = await runShopApp(server);
    await app.act((a) => a.go('release'));
    await app.act((a) => a.setRelease({ stickerId: 'PUD-1', parcel: { ...parcel, payAtCollection: undefined } as never, otp: '1234' }));
    await app.act((a) => a.submitPickup());
    expect(server.called('pickup')).toEqual([['PUD-1', SHOP, '1234', undefined, undefined]]);
    await app.stop();
  });
});

describe('a month for the bookkeeper', () => {
  it('is asked for the month shown, as a page and as a file', async () => {
    const server = standInServer(shop({ cashSheet: { data: '<html></html>' }, cashSheetFile: { data: 'day;cash' } }));
    const app = await runShopApp(server);
    await app.act((a) => a.cashSheet('2026-11'));
    await app.act((a) => a.cashSheetFile('2026-11'));
    expect(server.called('cashSheet')).toEqual([['2026-11']]);
    expect(server.called('cashSheetFile')).toEqual([['2026-11']]);
    await app.stop();
  });
});
