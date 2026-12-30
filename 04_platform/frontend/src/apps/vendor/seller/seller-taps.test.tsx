// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../../shared/i18n';
import { followLink, resetLaunchForTests } from '../../../shared/launch';
import { tap } from '../../../shared/taps';
import '../english';
import { App } from '../app';
import { readSeller, readSellerPhone } from './api';

/*
 * 2026-12-30 — THE TWO DOORS OF THE STORE APP, and a seller's own: a phone that somebody sells from opens on their number and PIN, one tap
 * from the sign-in of a web shop and back; the PIN opens their store and nothing else; a number with no store is told where to start one; a
 * notice about an order opens that order.
 */
vi.mock('virtual:pwa-register/preact', () => ({ useRegisterSW: () => ({ needRefresh: [false, () => undefined], offlineReady: [false, () => undefined], updateServiceWorker: async () => undefined }) }));

const ORDER = { orderId: 'SO-1', linkId: 'l1', state: 'said_paid', what: 'Red dress', photoRef: 'm1', size: 'M', price: 1500, delivery: 260, deliveryBy: 'buyer', total: 1760, currency: 'ETB', lookFirst: true, buyer: 'Hana', tail: '118', at: '2026-12-30T10:00:00Z', dropOffDid: 'a', collectDid: 'b', parcelId: 'SBG-1' };
const ME = { vendorId: 'ven_1', name: 'Hana’s dresses', country: 'ET', currency: 'ETB', on: true, check: { state: 'ok' }, payWay: { payTo: '0911' }, open: 1, wentWell: 4 };

let host: HTMLElement;
let calls: Array<{ method: string; path: string; body: unknown; auth: string | null }>;
/** What the server says to each door, by "METHOD path"; anything else is answered with nothing. */
let says: Record<string, { status?: number; body: unknown }>;
const settle = async (times = 12) => {
  for (let i = 0; i < times; i++) await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
};
const text = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
const button = (word: string) => [...document.querySelectorAll('button')].find((b) => (b.textContent ?? '').trim() === word);
const type = async (selector: string, value: string) => {
  const el = document.querySelector(selector) as HTMLInputElement;
  await act(async () => {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const open = async () => {
  await act(async () => render(<App />, host));
  await settle();
};

beforeEach(() => {
  history.replaceState(null, '', '/vendor/');
  resetLaunchForTests();
  calls = [];
  says = {
    'GET /v1/sbg/seller/me': { body: ME },
    'GET /v1/sbg/seller/me/sales': { body: { links: [], orders: [ORDER] } },
    'GET /v1/sbg/network/points': { body: [] },
  };
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : null;
    const url = new URL(req ? req.url : String(input), 'https://x.test');
    const method = (init?.method ?? req?.method ?? 'GET').toUpperCase();
    const raw = typeof init?.body === 'string' ? init.body : req ? await req.clone().text() : '';
    const headers = new Headers(init?.headers ?? req?.headers);
    calls.push({ method, path: url.pathname, body: raw ? JSON.parse(raw) : undefined, auth: headers.get('authorization') });
    const a = says[`${method} ${url.pathname}`];
    const status = a?.status ?? 200;
    return new Response(JSON.stringify(a?.body ?? null), { status, headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json' } });
  });
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

describe('two doors, one app', () => {
  it('opens on a web shop’s sign-in, with the seller’s one tap away, and goes back', async () => {
    await open();
    expect(document.querySelector('#vemail')).not.toBeNull();
    await tap(button(t('seller.signin.fromStore')));
    await settle();
    expect(document.querySelector('#seller-phone')).not.toBeNull();
    expect(text()).toContain(t('seller.signin.title'));
    await tap(button(t('seller.signin.webStore')));
    await settle();
    expect(document.querySelector('#vemail')).not.toBeNull();
  });

  it('opens on the PIN alone where this phone knows the number', async () => {
    localStorage.setItem('glos-seller-phone', '+251911000118');
    await open();
    expect(document.querySelector('#seller-phone')).toBeNull();
    expect(document.querySelector('.signedas')?.textContent).toContain('+251911000118');
  });
});

describe('a seller signs in', () => {
  const signIn = async () => {
    localStorage.setItem('glos-seller-phone', '+251911000118');
    await open();
    await type('#seller-pin', '86420');
    await tap(button(t('seller.signin.signIn')));
    await settle();
  };

  it('with their PIN: their own sign-in opens their store, and neither the PIN nor their sign-in stays on the phone', async () => {
    says['POST /v1/sbg/identity/login'] = { body: { personId: 'p1', hasPin: true, token: { access_token: 'person-token', expires_in: 900 } } };
    says['POST /v1/sbg/identity/switch'] = { body: { role: 'vendor', entityDid: 'did:seller', token: { access_token: 'store-token', expires_in: 3600 } } };
    await signIn();
    const opened = calls.find((c) => c.path === '/v1/sbg/identity/switch');
    expect(opened).toMatchObject({ body: { role: 'vendor' }, auth: 'Bearer person-token' });
    expect(calls.filter((c) => c.path === '/v1/sbg/seller/me').every((c) => c.auth === 'Bearer store-token')).toBe(true);
    expect(text()).toContain(t('seller.orders.title'));
    expect(readSeller()).toBe('did:seller');
    expect(readSellerPhone()).toBe('+251911000118');
    const kept = [...Object.entries({ ...localStorage }), ...Object.entries({ ...sessionStorage })].join(' ');
    expect(kept).not.toContain('86420');
    expect(kept).not.toContain('person-token');
  });

  it('with a number that has no store: told so, and where to start one', async () => {
    says['POST /v1/sbg/identity/login'] = { body: { personId: 'p1', hasPin: true, token: { access_token: 'person-token' } } };
    says['POST /v1/sbg/identity/switch'] = { status: 403, body: { type: 'about:blank', title: 'x', status: 403, code: 'ROLE_NOT_HELD', detail: 'x', retryable: false } };
    await signIn();
    expect(text()).toContain(t('seller.signin.noStore'));
    expect(text()).toContain(t('seller.signin.noStoreSub'));
    expect(t('seller.signin.noStoreSub')).toContain(t('common.signUp'));
    expect(readSeller()).toBeNull();
  });
});

describe('a new seller with as many open orders as they may have', () => {
  it('reads beside their links that these take no orders for now, and not once there is room', async () => {
    localStorage.setItem('glos-seller-did', 'did:seller');
    sessionStorage.setItem('sbg:seller:did:seller', 'store-token');
    says['GET /v1/sbg/seller/me'] = { body: { ...ME, open: 5, openMost: 5, wentWell: 0 } };
    await open();
    expect(text()).toContain(t('seller.busy.title'));
    expect(text()).toContain(t('seller.busy.body', { n: 5 }));
    await act(async () => render(null, host));
    says['GET /v1/sbg/seller/me'] = { body: { ...ME, open: 4, openMost: 5, wentWell: 0 } };
    await open();
    expect(text()).not.toContain(t('seller.busy.title'));
  });
});

describe('a notice about an order', () => {
  it('opens that order in one tap, with what it asks', async () => {
    localStorage.setItem('glos-seller-did', 'did:seller');
    sessionStorage.setItem('sbg:seller:did:seller', 'store-token');
    await open();
    await act(async () => void followLink('/?go=orders&order=SO-1'));
    await settle();
    expect(document.querySelector('.saleask')?.textContent).toContain(t('seller.money.here'));
    says['POST /v1/sbg/seller/me/orders/SO-1/money'] = { status: 201, body: { ...ORDER, state: 'paid', paidBy: 'seller' } };
    await tap(button(t('seller.money.here')));
    await settle();
    expect(calls.find((c) => c.path.endsWith('/money'))?.body).toEqual({ here: true });
    expect(text()).toContain(t('seller.state.paid'));
  });

  it('refused because it changed meanwhile: the reason is said, and the orders are read again', async () => {
    localStorage.setItem('glos-seller-did', 'did:seller');
    sessionStorage.setItem('sbg:seller:did:seller', 'store-token');
    await open();
    await act(async () => void followLink('/?go=orders&order=SO-1'));
    await settle();
    says['POST /v1/sbg/seller/me/orders/SO-1/money'] = { status: 409, body: { type: 'about:blank', title: 'x', status: 409, code: 'INVALID_STATE', detail: 'This order is over.', retryable: false } };
    const before = calls.filter((c) => c.path.endsWith('/me/sales')).length;
    await tap(button(t('seller.money.here')));
    await settle();
    expect(text()).toContain('This order is over.');
    expect(calls.filter((c) => c.path.endsWith('/me/sales')).length).toBeGreaterThan(before);
  });
});
