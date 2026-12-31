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
import { POLL_MS } from '../../../shared/account/ComputerSignIn';
import { leaveStoreSignIn } from '../../../shared/account/storeSignIn';

/*
 * 2026-12-30 — THE TWO DOORS OF THE STORE APP, and a seller's own: a phone that somebody sells from opens on their number and PIN, one tap
 * from the sign-in of a web shop and back; the PIN opens their store and nothing else; a number with no store is told where to start one; a
 * notice about an order opens that order.
 */
vi.mock('virtual:pwa-register/preact', () => ({ useRegisterSW: () => ({ needRefresh: [false, () => undefined], offlineReady: [false, () => undefined], updateServiceWorker: async () => undefined }) }));

const ORDER = { orderId: 'SO-1', linkId: 'l1', state: 'said_paid', what: 'Red dress', photoRef: 'm1', size: 'M', price: 1500, delivery: 260, deliveryBy: 'buyer', total: 1760, currency: 'ETB', lookFirst: true, buyer: 'Hana', tail: '118', at: '2026-12-30T10:00:00Z', dropOffDid: 'a', collectDid: 'b', parcelId: 'SBG-1' };
const ME = { vendorId: 'ven_1', name: 'Hana’s dresses', country: 'ET', currency: 'ETB', on: true, check: { state: 'ok' }, payWay: { ends: '0911', asksPin: true }, open: 1, wentWell: 4 };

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
    'GET /v1/sbg/network/points/mine': { body: [] },
  };
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : null;
    const url = new URL(req ? req.url : String(input), 'https://x.test');
    const method = (init?.method ?? req?.method ?? 'GET').toUpperCase();
    const raw = typeof init?.body === 'string' ? init.body : req ? await req.clone().text() : '';
    const headers = new Headers(init?.headers ?? req?.headers);
    calls.push({ method, path: url.pathname, body: raw ? JSON.parse(raw) : undefined, auth: headers.get('authorization') });
    // A web shop's own pages read lists: empty ones.
    const a = says[`${method} ${url.pathname}`] ?? (url.pathname.startsWith('/v1/sbg/vendors/ven_web') ? { body: { items: [] } } : undefined);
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

const LINK = { linkId: 'l1', code: 'ABCDEFGHJK', url: 'https://seebuyget.com/@hanas-dresses/ABCDE-FGHJK', what: 'Red dress', photoRef: 'm1', price: 1500, currency: 'ETB', size: 'M', pieces: 3, left: 2, deliveryBy: 'buyer', lookFirst: true, dropOffDid: 'a', at: '2026-12-30T10:00:00Z', until: '2027-01-06T10:00:00Z', open: true, onPage: true };
const inside = async (me: object = {}) => {
  localStorage.setItem('glos-seller-did', 'did:seller');
  sessionStorage.setItem('sbg:seller:did:seller', 'store-token');
  says['GET /v1/sbg/seller/me'] = { body: { ...ME, ...me } };
  await open();
};
const store = async (go: string) => {
  await act(async () => void followLink('/?go=store'));
  await settle();
  await tap([...document.querySelectorAll('button.row')].find((b) => b.textContent?.includes(go)));
  await settle();
};

describe('where buyers pay', () => {
  it('an IBAN is said to be typed right or wrong at once, and kept with the name on the account', async () => {
    await inside({ country: 'NL', currency: 'EUR', payWay: {} });
    await store(t('seller.pay.title'));
    expect(text()).toContain(t('seller.pay.numberHintIban'));
    expect(document.querySelector('#seller-payname')).toBeNull();
    await type('#seller-payto', 'NL92 ABNA 0417 1643 00');
    expect(text()).toContain(t('seller.pay.ibanWrong'));
    expect(button(t('seller.pay.save'))!.disabled).toBe(true);
    await type('#seller-payto', 'nl91abna0417164300');
    expect(text()).toContain(t('seller.pay.ibanOk'));
    await type('#seller-payname', 'Hana Tesfaye');
    says['PUT /v1/sbg/seller/me/pay-way'] = { body: { ...ME, payWay: { ends: '4300', asksPin: true } } };
    await tap(button(t('seller.pay.save')));
    await settle();
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ payTo: 'NL91 ABNA 0417 1643 00, Hana Tesfaye' });
    // Kept: from now on they read its end, and neither the number nor the name.
    expect(text()).toContain(t('seller.pay.ends', { ends: '4300' }));
    expect(text()).not.toMatch(/0417|Tesfaye/);
  });

  it('one that is kept is known by its end; another one, or none, is saved with their PIN, asked again after a wrong one', async () => {
    await inside({ payWay: { ends: '4567', byCode: true, asksPin: true } });
    await store(t('seller.pay.title'));
    expect(document.querySelector('#seller-payto')).toBeNull();
    expect(document.querySelector('[data-code]')!.textContent).toBe(t('seller.pay.codeKept'));
    expect(document.querySelector('#seller-pay-pin')).toBeNull();
    expect(button(t('seller.pay.save'))!.disabled).toBe(true);
    // Taken off, and kept after all: nothing is left to save.
    await tap(button(t('seller.pay.numberOff')));
    expect(document.querySelector('#seller-pay-pin')).not.toBeNull();
    await tap(button(t('seller.pay.keep')));
    expect(document.querySelector('#seller-pay-pin')).toBeNull();

    await tap(button(t('seller.pay.another')));
    await type('#seller-payto', 'Telebirr 0922 000 111');
    expect(text()).toContain(t('seller.pay.dayLater'));
    expect(button(t('seller.pay.save'))!.disabled).toBe(true);
    await type('#seller-pay-pin', '11111');
    says['PUT /v1/sbg/seller/me/pay-way'] = { status: 403, body: { type: 'about:blank', title: 'x', status: 403, code: 'PIN_WRONG', detail: 'That is not your PIN', retryable: false } };
    await tap(button(t('seller.pay.save')));
    await settle();
    expect((document.querySelector('#seller-pay-pin') as HTMLInputElement).value).toBe('');
    expect((document.querySelector('#seller-payto') as HTMLInputElement).value).toBe('Telebirr 0922 000 111');
    await type('#seller-pay-pin', '86420');
    says['PUT /v1/sbg/seller/me/pay-way'] = { body: { ...ME, payWay: { ends: '0111', byCode: true, asksPin: true } } };
    await tap(button(t('seller.pay.save')));
    await settle();
    expect(calls.filter((c) => c.method === 'PUT').map((c) => c.body)).toEqual([{ payTo: 'Telebirr 0922 000 111', pin: '11111' }, { payTo: 'Telebirr 0922 000 111', pin: '86420' }]);
    expect(text()).toContain(t('seller.pay.ends', { ends: '0111' }));
  });

  it('deleted because nothing was sold for a while: said on the row and where it is added again', async () => {
    await inside({ payWay: { asksPin: true, deletedAt: '2026-12-30T10:00:00Z' } });
    await store(t('seller.pay.title'));
    const gone = t('seller.pay.gone', { days: 90 });
    expect([...document.querySelectorAll('button.row')].some((b) => b.textContent?.includes(gone))).toBe(true);
    expect(document.querySelector('.sheet')!.textContent).toContain(gone);
    expect(document.querySelector('#seller-payto')).not.toBeNull();
  });

  it('outside those countries the box says that an IBAN works too, and a wallet’s number is sent as it was typed', async () => {
    await inside({ payWay: {} });
    await store(t('seller.pay.title'));
    expect(text()).toContain(t('seller.pay.numberHint'));
    await type('#seller-payto', 'Telebirr 0911 234 567');
    expect(document.querySelector('#seller-payname')).toBeNull();
    says['PUT /v1/sbg/seller/me/pay-way'] = { body: ME };
    await tap(button(t('seller.pay.save')));
    await settle();
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ payTo: 'Telebirr 0911 234 567' });
  });

  it('how a QR code works is four steps with one to try, ends on the real buttons, and loses nothing that was typed', async () => {
    await inside({ payWay: {} });
    await store(t('seller.pay.title'));
    await type('#seller-payto', '0911 234 567');
    await tap(button(t('seller.qr.more')));
    await settle();
    expect(text()).toContain(t('seller.qr.what.t'));
    await tap(button(t('common.next')));
    expect(text()).toContain(t('seller.qr.find.try', { receive: t('seller.qr.draw.receive') }));
    expect(document.querySelector('.payphone__code')).toBeNull();
    await tap([...document.querySelectorAll('button.payphone__row')].find((b) => b.textContent?.includes(t('seller.qr.draw.receive'))));
    expect(document.querySelector('.payphone__code')).not.toBeNull();
    await tap(button(t('common.next')));
    await tap(button(t('common.next')));
    expect(text()).toContain(t('seller.qr.check.t'));
    expect(document.querySelector('#seller-guide-picture')).not.toBeNull();
    await tap(button(t('seller.pay.scan')));
    await settle();
    expect(text()).not.toContain(t('seller.qr.check.t'));
    expect((document.querySelector('#seller-payto') as HTMLInputElement).value).toBe('0911 234 567');
  });
});

describe('the name they sell under', () => {
  it('is sent with the photo of their ID where they changed it: whoever was refused for it can choose another', async () => {
    await inside({ check: { state: 'refused', reason: 'That is the name of another shop.' } });
    await store(t('seller.id.title'));
    expect(text()).toContain('That is the name of another shop.');
    expect((document.querySelector('#seller-id-name') as HTMLInputElement).value).toBe(ME.name);
    expect(text()).toContain(t('seller.id.nameHint'));
  });
});

describe('their page', () => {
  it('before our yes: what it will be called; after it: its address to copy, and to look at', async () => {
    await inside({ name: 'Hana’s dresses', check: { state: 'waiting' } });
    await act(async () => void followLink('/?go=store'));
    await settle();
    expect(text()).toContain(t('seller.page.willBe'));
    expect(document.querySelector('.salepage')?.textContent).toMatch(/\/@hanas-dresses$/);
    await act(async () => render(null, host));
    await inside({ handle: 'hanas-dresses', pageUrl: 'https://seebuyget.com/@hanas-dresses' });
    await act(async () => void followLink('/?go=store'));
    await settle();
    expect(document.querySelector('.salepage')?.textContent).toBe('seebuyget.com/@hanas-dresses');
    expect(button(t('seller.page.copy'))).toBeTruthy();
    expect([...document.querySelectorAll('a')].find((a) => a.textContent?.includes(t('seller.page.see')))?.href).toBe('https://seebuyget.com/@hanas-dresses');
  });

  it('a thing they sell is taken off it, and put back', async () => {
    says['GET /v1/sbg/seller/me/sales'] = { body: { links: [LINK], orders: [] } };
    await inside({ handle: 'hanas-dresses', pageUrl: 'https://seebuyget.com/@hanas-dresses' });
    await tap([...document.querySelectorAll('button.row')].find((b) => b.textContent?.includes('Red dress')));
    await settle();
    expect(text()).toContain(t('seller.link.card'));
    expect(text()).toContain(t('seller.link.onPage'));
    says['POST /v1/sbg/seller/me/links/l1/page'] = { body: { ...LINK, onPage: false } };
    await tap(button(t('seller.link.takeOff')));
    await settle();
    expect(calls.find((c) => c.path.endsWith('/l1/page'))?.body).toEqual({ onPage: false });
    expect(text()).toContain(t('seller.link.offPage'));
    expect(button(t('seller.link.putOn'))).toBeTruthy();
  });

  it('whether it can stand on our own page is said; not before our yes on their ID', async () => {
    const see = async (link: Record<string, unknown>, me: Record<string, unknown> = {}) => {
      says['GET /v1/sbg/seller/me/sales'] = { body: { links: [{ ...LINK, ...link }], orders: [] } };
      await inside(me);
      await tap([...document.querySelectorAll('button.row')].find((b) => b.textContent?.includes('Red dress')));
      await settle();
    };
    await see({ ours: 'waits' });
    expect(text()).toContain(t('seller.link.oursWaits'));
    await act(async () => render(null, host));
    await see({ ours: 'shown' });
    expect(text()).toContain(t('seller.link.oursShown'));
    await act(async () => render(null, host));
    await see({ ours: 'waits' }, { check: { state: 'waiting' } });
    expect(text()).not.toContain(t('seller.link.oursWaits'));
  });

  it('what one of us said against a thing: off our page while its link goes on, or taken down, each with why and how to answer', async () => {
    const look = async (link: Record<string, unknown>) => {
      says['GET /v1/sbg/seller/me/sales'] = { body: { links: [{ ...LINK, ...link }], orders: [] } };
      await inside();
    };
    await look({ ours: 'no', said: { down: false, at: '2026-12-31T08:00:00Z', why: 'The photo is dark' } });
    await tap([...document.querySelectorAll('button.row')].find((b) => b.textContent?.includes('Red dress')));
    await settle();
    for (const said of [t('seller.link.oursNo'), t('seller.link.saidWhy', { reason: 'The photo is dark' }), t('seller.link.oursNoNote'), t('seller.link.saidAnswer')]) expect(text()).toContain(said);
    expect(button(t('seller.link.copy'))).toBeTruthy();
    await act(async () => render(null, host));

    await look({ open: false, ours: 'no', said: { down: true, at: '2026-12-31T08:00:00Z', why: 'This may not be sold' } });
    await tap([...document.querySelectorAll('button')].find((b) => b.textContent?.includes(t('seller.links.over'))));
    await settle();
    const row = [...document.querySelectorAll('button.row')].find((b) => b.textContent?.includes('Red dress'));
    expect(row!.textContent).toContain(t('seller.links.down'));
    await tap(row);
    await settle();
    for (const said of [t('seller.link.down'), t('seller.link.saidWhy', { reason: 'This may not be sold' }), t('seller.link.downNote'), t('seller.link.saidAnswer')]) expect(text()).toContain(said);
    expect(text()).not.toContain(t('seller.link.over'));
    expect(button(t('seller.link.copy'))).toBeUndefined();
  });

  it('a picture for a status: where this phone cannot draw one, the message with the link is what is left', async () => {
    says['GET /v1/sbg/seller/me/sales'] = { body: { links: [LINK], orders: [] } };
    await inside();
    await tap([...document.querySelectorAll('button.row')].find((b) => b.textContent?.includes('Red dress')));
    await tap(button(t('seller.status.open')));
    await settle(30);
    expect(text()).toContain(t('seller.status.lede'));
    expect(text()).toContain(t('seller.status.cannot'));
    expect(button(t('seller.link.copy'))).toBeTruthy();
    expect(button(t('seller.status.share'))).toBeUndefined();
    await tap(button(t('common.back')));
    expect(text()).toContain(t('seller.link.onPage'));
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

describe('2026-12-31 — a computer connected from the phone', () => {
  const HANA = { state: 'connected', signIn: { vendorId: 'ven_1', did: 'did:hana', name: 'Hana', seller: true, token: { access_token: 'tok_computer', expires_in: 3600 } }, device: 'dvc_computer', who: '+251912345678' };
  /** A mouse and a wide window: the code is shown. */
  const onComputer = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: /hover: hover/.test(q), addEventListener: () => undefined, removeEventListener: () => undefined }));
  const scanned = (answer: Record<string, unknown>) => {
    onComputer();
    says['POST /v1/sbg/computers/ask'] = { body: { code: 'K7M2P9QX', secret: 's'.repeat(30), seconds: 300 } };
    says['POST /v1/sbg/computers/collect'] = { body: answer };
  };
  const afterAPoll = async () => {
    await act(async () => void (await new Promise((done) => setTimeout(done, POLL_MS + 50))));
    await settle();
  };

  it('a seller’s phone opens their store, from the code on either half of the app, and their number is there the next time', async () => {
    for (const half of ['email', 'phone']) {
      history.replaceState(null, '', `/vendor/?signin=${half}`);
      scanned(HANA);
      await open();
      // Said once in the address, and out of it.
      expect(location.search).toBe('');
      expect([half, Boolean(document.querySelector('#seller-phone')), Boolean(document.querySelector('#vemail'))]).toEqual([half, half === 'phone', half === 'email']);
      expect(text()).toContain('K7M2-P9QX');
      await afterAPoll();
      expect(calls.filter((c) => c.path === '/v1/sbg/seller/me').slice(-1)[0]?.auth).toBe('Bearer tok_computer');
      expect([readSeller(), readSellerPhone(), localStorage.getItem('sbg-device:912345678') ?? localStorage.getItem('sbg-device:251912345678')]).toEqual(['did:hana', '+251912345678', 'dvc_computer']);
      expect(text()).toContain('Red dress');
      await act(async () => render(null, host));
      localStorage.clear();
      sessionStorage.clear();
    }
  }, 20_000);

  it('for one time only: they are in, and neither a key nor their number stays on the computer', async () => {
    const { device: _d, who: _w, ...once } = HANA;
    leaveStoreSignIn(once as never);
    await open();
    expect(text()).toContain('Red dress');
    expect(readSellerPhone()).toBeFalsy();
    expect(Object.keys(localStorage).filter((k) => /device/.test(k))).toEqual([]);
  });

  it('a web shop’s phone opens the web shop, though somebody who sells in a chat used this computer last', async () => {
    localStorage.setItem('glos-seller-phone', '+251912345678');
    scanned({ state: 'connected', signIn: { vendorId: 'ven_web', did: 'did:web', role: 'vendor', email: 'orders@shop.example', hasAccount: true, token: { access_token: 'tok_web', expires_in: 3600 } } });
    await open();
    expect(document.querySelector('#seller-phone, .signedas')).not.toBeNull();
    await afterAPoll();
    expect(calls.some((c) => c.auth === 'Bearer tok_web')).toBe(true);
    expect([localStorage.getItem('glos-vendor-id'), readSellerPhone()]).toEqual(['ven_web', null]);
  }, 10_000);
});
