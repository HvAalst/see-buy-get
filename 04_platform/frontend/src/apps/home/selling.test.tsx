// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { Result } from '../../lib/sbg';
import { takeStoreSignIn } from '../../shared/account/storeSignIn';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import type { TownPrices } from './api';
import './english';
import { ORDER_PAGE } from './sitePaths';
import { exampleOf } from './orderExample';
import { SellingScreen, type SellingProps } from './screens/SellingScreen';
import { fetchForSale, keepSeen, leastDelivery, pickGoods, seenGoods, sellersOf, wantsMore, type ForSale, type ForSaleView } from './selling';
import { townPrice } from './townPrice';

/*
 * 2026-12-31 — OUR PAGE ABOUT SELLING, at /store/: one sale told step by step with figures that add up, the way in with the phone on a computer,
 * and things for sale by chance, never the same again while there are others; an example, said to be one, where nobody sells yet.
 */
const good = (n: number, more: Partial<ForSale> = {}): ForSale => ({ code: `ABCDEFGH${String(n).padStart(2, '0')}`, what: `Thing ${n}`, price: 100 * n, currency: 'KES', size: 'S', deliveryBy: 'buyer', seller: `Seller ${n}`, page: `seller-${n}`, ...more });
const codes = (g: readonly ForSale[]) => g.map((x) => x.code);
const ok = <T,>(data: T): Result<T> => ({ data, error: null, status: 200 }) as Result<T>;
const PRICES = [{ slug: 'nairobi', town: 'Nairobi', country: 'KE', currency: 'KES', to: [{ slug: 'nairobi', town: 'Nairobi', from: { S: 150, M: 220 } }, { slug: 'thika', town: 'Thika', from: { S: 180 } }] }] as unknown as TownPrices[];

let host: HTMLElement;
const plain = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ');
const text = () => plain(host.textContent);
const later = (ms = 0) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const link = (say: string) => withText(host, 'a', say)!.getAttribute('href');
const things = () => [...host.querySelectorAll('.sell__good b')].map((b) => b.textContent);
const asked: Array<[string, unknown]> = [];
async function open(address: string, goods: ForSale[] | null, more: Partial<SellingProps> & { near?: boolean } = {}) {
  history.replaceState(null, '', address);
  asked.length = 0;
  const { near = false, ...doors } = more;
  await act(async () =>
    render(
      <SellingScreen
        guess={async () => 'KE'}
        locate={async () => null}
        prices={async () => ok({ items: PRICES })}
        forSale={async (country, at) => (asked.push([country, at]), ok<ForSaleView>({ items: goods ?? [], near: Boolean(at) && near }))}
        {...doors}
      />,
      host,
    ),
  );
  await later();
}
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('what stands there', () => {
  it('is one of each seller first, and never what was shown before while there is something else', () => {
    const pool = [good(1), good(2, { page: 'seller-1', seller: 'Seller 1' }), good(3), good(4), good(5), good(6), good(7)];
    const first = pickGoods(pool, []);
    expect(codes(first)).toEqual(codes([good(1), good(3), good(4), good(5)]));
    const second = pickGoods(pool, codes(first));
    // Three are left; the fourth is what was shown longest ago.
    expect(codes(second)).toEqual(codes([good(2), good(6), good(7), good(1)]));
    expect(codes(pickGoods([good(1), good(2)], codes([good(1), good(2)])))).toEqual(codes([good(1), good(2)]));
    expect(pickGoods([], ['x'])).toEqual([]);
  });

  it('is remembered in this browser, the longest ago first and no more than it needs', () => {
    keepSeen([good(1), good(2)]);
    expect(keepSeen([good(1)])).toEqual(codes([good(2), good(1)]));
    for (let n = 3; n < 99; n += 1) keepSeen([good(n), good(n + 100, { code: `ZZZZZZZZ${n}` }), good(n + 200, { code: `YYYYYYYY${n}` })]);
    expect(seenGoods()).toHaveLength(200);
    localStorage.setItem('sbg.store-seen', '{broken');
    expect(seenGoods()).toEqual([]);
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } });
    expect(keepSeen([good(1)])).toEqual(codes([good(1)]));
  });

  it('asks the server again only when nearly all of a full answer were shown', () => {
    const full = Array.from({ length: 40 }, (_, i) => good(i));
    expect([wantsMore(full, codes(full.slice(0, 36))), wantsMore(full, codes(full.slice(0, 37))), wantsMore(full.slice(0, 39), codes(full))]).toEqual([false, true, false]);
  });

  it('names each seller once, and the least a delivery of that size costs in that country and money', () => {
    expect(sellersOf([good(1), good(2, { page: 'seller-1', seller: 'Seller 1' }), good(3, { page: undefined })])).toEqual([{ page: 'seller-1', name: 'Seller 1' }]);
    expect([leastDelivery(PRICES, 'KE', 'KES', 'S'), leastDelivery(PRICES, 'KE', 'KES', 'L'), leastDelivery(PRICES, 'KE', 'EUR', 'S'), leastDelivery(PRICES, 'NL', 'EUR', 'S'), leastDelivery(PRICES, 'KE', 'KES', 'XXL')]).toEqual([150, undefined, undefined, undefined, undefined]);
  });

  it('says no more of where somebody is than one decimal', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (url: string | URL | Request) => (calls.push(String(url instanceof Request ? url.url : url)), new Response(JSON.stringify({ items: [], near: false }), { status: 200, headers: { 'content-type': 'application/json' } })));
    await fetchForSale('KE', { lat: -1.28641, lng: 36.81724 });
    await fetchForSale('NL');
    expect(calls.map((c) => c.replace(/^.*\/v1/, '/v1'))).toEqual(['/v1/sbg/order-links/for-sale?country=KE&lat=-1.3&lng=36.8', '/v1/sbg/order-links/for-sale?country=NL']);
  });
});

describe('the page', () => {
  it('tells one sale in five steps, with money of the visitor’s country that adds up', async () => {
    await open('/store/', null);
    expect(host.querySelector('h1')!.textContent).toBe(t('selling.title'));
    expect(host.querySelectorAll('.sell__step')).toHaveLength(5);
    const kes = (n: number) => townPrice(n, 'KES');
    // What Sara pays is the dress and the delivery together; what Hana pays at the counter is the delivery.
    expect(text()).toContain(plain(t('selling.pays', { price: kes(1650) })));
    expect(text()).toContain(plain(t('selling.chat.handInMoney', { price: kes(150) })));
    expect([...host.querySelectorAll('.sell__sum b')].map((b) => b.textContent)).toEqual([kes(1500), kes(150)]);
    expect(text()).toContain(t('selling.chat.lookSub', { way: 'M-Pesa' }));
    expect(text()).toContain(t('selling.how.example'));
    // Who has the dress is said by the line's shape: with us from the counter on.
    expect([...host.querySelectorAll('.sell__node')].map((n) => n.classList.contains('sell__node--ours'))).toEqual([false, false, true, true, true]);
    expect([link(t('selling.try.buyer')), link(t('selling.try.practice'))]).toEqual(['/order/?example=KE', '/vendor/?practice=first-sale&country=KE&currency=KES']);
    expect(text()).not.toMatch(/selling\.|order\.|computer\./);
  });

  it('tells it with a web shop as well, and what that needs', async () => {
    await open('/nl/store/?example=NL', null);
    const pick = () => [...host.querySelectorAll<HTMLButtonElement>('.sell__pick button')];
    expect(pick().map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    await tap(pick()[1]!);
    expect(pick().map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect(text()).toContain(plain(t('selling.web.handInMoney', { price: townPrice(4.95, 'EUR') })));
    expect(text()).not.toContain(t('selling.chat.agree'));
    expect(link(t('selling.try.web'))).toBe('/nl/for/stores/');
  });

  it('where nobody sells yet, or the address asks for it, shows our example and says that it is one', async () => {
    await open('/store/', null);
    expect(asked).toEqual([['KE', undefined]]);
    expect(host.querySelector('#selling-goods')!.textContent).toBe(t('selling.goods.exampleTitle'));
    expect(text()).toContain(t('selling.goods.exampleNote'));
    expect(text()).not.toContain(t('selling.goods.note'));
    const hrefs = [...host.querySelectorAll('a.sell__good')].map((a) => a.getAttribute('href')!);
    expect(hrefs).toEqual(['/@hana-fashion/EXAMP-LEKE1', '/@hana-fashion/EXAMP-LEKE2', '/@hana-fashion/EXAMP-LEKE3']);
    expect(hrefs.every((h) => ORDER_PAGE.test(h) && exampleOf(h.split('/').pop()!.replace('-', '')))).toBe(true);
    await act(async () => render(null, host));
    await open('/store/?example=ET', [good(1)]);
    expect(asked).toEqual([]);
    expect(text()).toContain(plain(townPrice(1800, 'ETB')));
  });

  it('shows four by chance, others on a tap, and others again when the page is opened again', async () => {
    const pool = Array.from({ length: 9 }, (_, i) => good(i + 1, i === 1 ? { deliveryBy: 'seller' } : i === 2 ? { size: 'L' } : {}));
    await open('/store/', pool);
    expect(host.querySelector('#selling-goods')!.textContent).toBe(t('selling.goods.in', { country: 'Kenya' }));
    expect(things()).toEqual(['Thing 1', 'Thing 2', 'Thing 3', 'Thing 4']);
    const said = [...host.querySelectorAll('a.sell__good')].map((a) => plain(a.textContent));
    expect(said[0]).toContain(plain(t('selling.goods.from', { price: townPrice(150, 'KES') })));
    expect(said[1]).toContain(t('selling.goods.included'));
    // No price for that size: said as it is, and no figure made up.
    expect(said[2]).toContain(t('selling.goods.onTop'));
    expect(host.querySelector('a.sell__good')!.getAttribute('href')).toBe('/@seller-1/ABCDE-FGH01');
    expect(host.querySelectorAll('.sell__sellers a')).toHaveLength(9);
    expect(withText(host, 'button', t('selling.goods.tell'))).toBeTruthy();
    await tap(withText(host, 'button', t('selling.goods.more')));
    expect(things()).toEqual(['Thing 5', 'Thing 6', 'Thing 7', 'Thing 8']);
    await act(async () => render(null, host));
    await open('/store/', pool);
    expect(things()).toEqual(['Thing 9', 'Thing 1', 'Thing 2', 'Thing 3']);
  });

  it('something here is not right: which of the things that stand there, why, and it is sent to us', async () => {
    const told: unknown[] = [];
    await open('/store/', [good(1), good(2)], { report: async (body) => (told.push(body), ok({ got: true })) });
    await tap(withText(host, 'button', t('selling.goods.tell')));
    const sheet = document.querySelector('[role="dialog"]')!;
    const chips = () => [...sheet.querySelectorAll('[role="radio"]')];
    expect(chips().slice(0, 2).map((c) => c.textContent)).toEqual(['Thing 1', 'Thing 2']);
    const send = () => withText(sheet, 'button', t('order.report.send')) as HTMLButtonElement;
    await tap(chips().find((c) => c.textContent === t('order.report.forbidden')));
    expect(send().disabled).toBe(true);
    await tap(chips()[1]);
    await act(async () => void sheet.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    await later();
    expect(told).toEqual([{ code: 'ABCDEFGH02', why: 'forbidden' }]);
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain(t('order.report.doneNote'));
  });

  it('with no more than fit, offers no others', async () => {
    await open('/store/', [good(1), good(2)]);
    expect(things()).toHaveLength(2);
    expect(text()).not.toContain(t('selling.goods.more'));
  });

  it('asks where the visitor is only when they tap for it, and says what came of it', async () => {
    const pool = [good(1), good(2)];
    const nearMe = () => withText(host, 'button', t('selling.goods.mine'));
    await open('/store/', pool);
    await tap(nearMe());
    await later();
    expect(text()).toContain(t('selling.goods.noPlace'));
    expect(asked).toHaveLength(1);

    await act(async () => render(null, host));
    await open('/store/', pool, { locate: async () => ({ lat: -1.3, lng: 36.8 }) });
    await tap(nearMe());
    await later();
    expect(asked.map(([, at]) => at)).toEqual([undefined, { lat: -1.3, lng: 36.8 }]);
    expect(text()).toContain(t('selling.goods.noneNear'));

    await act(async () => render(null, host));
    await open('/store/', pool, { locate: async () => ({ lat: -1.3, lng: 36.8 }), near: true });
    await tap(nearMe());
    await later();
    expect(host.querySelector('#selling-goods')!.textContent).toBe(t('selling.goods.near'));
    expect(text()).toContain(t('selling.goods.sellersNear'));
    expect(text()).not.toContain(t('selling.goods.mine'));
  });

  it('a photo that does not come leaves the thing standing', async () => {
    await open('/store/', [good(1)]);
    await act(async () => void host.querySelector('img.sell__goodpic')!.dispatchEvent(new Event('error')));
    expect(host.querySelector('span.sell__goodpic')).not.toBeNull();
    expect(things()).toEqual(['Thing 1']);
  });
});

describe('the way in', () => {
  const computer = (is: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: is, addEventListener: () => {}, removeEventListener: () => {} }));

  it('on a phone asks for no code, and leads to the Store app', async () => {
    computer(false);
    const fetched = vi.fn();
    vi.stubGlobal('fetch', fetched);
    await open('/store/', null);
    expect(fetched).not.toHaveBeenCalled();
    expect([link(t('selling.start')), link(t('selling.signIn')), link(t('selling.door.phone')), link(t('selling.door.email'))]).toEqual(['/?join=vendor', '/vendor/', '/vendor/?signin=phone', '/vendor/?signin=email']);
  });

  it('on a computer shows a code for the Store app, and what the phone’s yes brings is left for it', async () => {
    computer(true);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const signIn = { vendorId: 'ven_x', did: 'did:sbg:vendor:x', seller: true, token: { access_token: 'tok', expires_in: 60 } };
      const bodies: Array<[string, unknown]> = [];
      vi.stubGlobal('fetch', async (url: string | URL | Request, init?: RequestInit) => {
        const path = String(url instanceof Request ? url.url : url).replace(/^.*\/v1/, '/v1');
        bodies.push([path, JSON.parse(String(init?.body ?? '{}'))]);
        return new Response(JSON.stringify(path.endsWith('/ask') ? { code: 'K7M2P9QX', secret: 'hush', seconds: 300 } : { state: 'connected', signIn }), { status: 200, headers: { 'content-type': 'application/json' } });
      });
      const went = vi.spyOn(location, 'assign').mockImplementation(() => {});
      history.replaceState(null, '', '/store/');
      await act(async () => render(<SellingScreen guess={async () => undefined} />, host));
      await act(async () => void (await vi.advanceTimersByTimeAsync(10)));
      expect(bodies[0]).toEqual(['/v1/sbg/computers/ask', { app: 'vendor' }]);
      expect(text()).toContain('K7M2-P9QX');
      await act(async () => void (await vi.advanceTimersByTimeAsync(3100)));
      expect(went).toHaveBeenCalledWith('/vendor/');
      expect(takeStoreSignIn('seller')?.signIn).toEqual(signIn);
    } finally {
      vi.useRealTimers();
    }
  });
});
