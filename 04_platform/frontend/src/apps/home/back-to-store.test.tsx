// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { EXAMPLE_PAGE } from '../../shared/exampleSeller';
import { t } from '../../shared/i18n';
import type { ProfileView } from './api';
import './english';
import type { OrderDoors } from './order';
import { examplePage } from './orderExample';
import { OrderScreen } from './screens/OrderScreen';
import { SellerPage } from './screens/SellerPage';

/*
 * 2026-12-31 — THE WAY BACK TO OUR STORE PAGE (the owner: "from the example store of hana, there is no back button to the main sbg/store page").
 * The example has it always. A real seller's page has it for whoever came from our Store page, on every page of that seller they open next; whoever
 * came from the seller's own chat is not led to other sellers.
 */
const REAL: ProfileView = {
  handle: 'zawadi', kind: 'seller', name: 'Zawadi Bags', country: 'KE', since: '2026-12-01T00:00:00Z', does: '', verified: [],
  sale: { idSeenAt: '2026-12-02T09:00:00Z', takes: true, links: [{ code: 'ABCDEFGHJK', what: 'Leather bag', price: 1500, currency: 'KES', left: 1, until: '2027-01-06T00:00:00Z' }] },
};
const LINK = { code: 'ABCDEFGHJK', what: 'Leather bag', price: 1500, currency: 'KES', seller: 'Zawadi Bags', page: 'zawadi', country: 'KE', state: 'full', left: 0 };
const doors = { look: async () => ({ data: LINK, error: null }) } as unknown as OrderDoors;
let host: HTMLElement;
const cameFrom = (referrer: string) => Object.defineProperty(document, 'referrer', { configurable: true, value: referrer });
const at = (address: string) => history.replaceState(null, '', address);
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));
const seller = async (page: ProfileView) => act(async () => render(<SellerPage page={page} />, host));
const order = async (given?: OrderDoors) => {
  await act(async () => render(<OrderScreen doors={given} />, host));
  for (let i = 0; i < 3; i++) await settle();
};
const back = () => [...host.querySelectorAll('a')].find((a) => a.textContent === t('order.page.toStore'))?.getAttribute('href');
const more = () => host.querySelector('.ord__acts a.land__link')?.getAttribute('href');

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  cameFrom('');
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }));
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  at('/');
  cameFrom('');
  vi.unstubAllGlobals();
});

describe('back to our Store page', () => {
  it('stands on the example, however it was opened: the seller’s page and the page of an order, in the reader’s language', async () => {
    at(`/@${EXAMPLE_PAGE}`);
    await seller(await examplePage(''));
    expect(back()).toBe('/store/');
    at(`/nl/@${EXAMPLE_PAGE}`);
    await act(async () => render(null, host));
    await seller(await examplePage(''));
    expect(back()).toBe('/nl/store/');
    await act(async () => render(null, host));
    at('/order/?example=KE');
    await order();
    expect(back()).toBe('/store/');
  });

  it('is not on a real seller’s pages for whoever came from a chat, or from another page', async () => {
    for (const from of ['', 'https://web.whatsapp.com/', `${location.origin}/help/`, 'https://elsewhere.example/store/']) {
      cameFrom(from);
      at('/@zawadi');
      await seller(REAL);
      expect([from, back()]).toEqual([from, undefined]);
      expect(host.querySelector('a.ord__good')!.getAttribute('href')).toBe('/@zawadi/ABCDE-FGHJK');
      await act(async () => render(null, host));
      at('/@zawadi/ABCDE-FGHJK');
      await order(doors);
      expect([from, back(), more()]).toEqual([from, undefined, '/@zawadi']);
      await act(async () => render(null, host));
    }
  });

  it('is there for whoever came from our Store page, and stays on the seller’s next page', async () => {
    cameFrom(`${location.origin}/sw/store/`);
    at('/sw/@zawadi/ABCDE-FGHJK');
    await order(doors);
    expect(back()).toBe('/sw/store/');
    expect(more()).toBe('/sw/@zawadi?from=store');
    await act(async () => render(null, host));
    // Tapped: the page before is the order's now, and the address says where they came from.
    cameFrom(`${location.origin}/sw/@zawadi/ABCDE-FGHJK`);
    at('/sw/@zawadi?from=store');
    await seller(REAL);
    expect(back()).toBe('/sw/store/');
    expect(host.querySelector('a.ord__good')!.getAttribute('href')).toBe('/sw/@zawadi/ABCDE-FGHJK?from=store');
  });
});
