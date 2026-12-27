// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../../shared/i18n';
import { pastLink, tap, withText } from '../../../shared/taps';
import type { StoreReturnRow } from '../../../lib/sbg/personas/buyer-returns';

/*
 * 2026-12-15 — RETURNS BUYERS ASKED FOR, IN THE STORE APP, TAPPED THROUGH (BuyerReturns.tsx). A waiting return is accepted —
 * naming the shop it comes back to where the order was not handed in at one — or declined with a reason the buyer reads.
 */
const calls: Array<[string, unknown[]]> = [];
let rows: StoreReturnRow[] = [];
vi.mock('../../../lib/sbg/personas/buyer-returns', () => ({
  createBuyerReturnsApi: () => ({
    forStore: async () => ({ data: { items: rows } }),
    accept: async (...a: unknown[]) => (calls.push(['accept', a]), { data: {} }),
    decline: async (...a: unknown[]) => (calls.push(['decline', a]), { data: {} }),
    photo: async () => ({ data: null, error: { title: 'gone' } }),
  }),
}));

const { BuyerReturns } = await import('./BuyerReturns');
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
let root: HTMLDivElement;
// The store's shops, as its shop picker reads them (no place on a map: the list is what is tapped here).
const point = (did: string, shopName: string, over: Record<string, unknown> = {}) => ({ did, shopName, zone: 'Nairobi', openState: 'open', pricePerParcel: 50, currency: 'KES', ...over });
const shops = { points: [point('did:shop:near', 'Near Corner'), point('did:shop:shut', 'Shut Corner', { openState: 'closed' })] as never[], ready: true, load: vi.fn(), findPlace: vi.fn(async () => null) };
const draw = async () => {
  root = document.createElement('div');
  document.body.appendChild(root);
  await act(async () => render(<BuyerReturns client={{} as never} vendorId="ven_1" shops={shops} />, root));
  await settle();
};
const type = async (el: Element | null, value: string) => {
  await act(async () => {
    (el as HTMLInputElement).value = value;
    el!.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
afterEach(() => {
  render(null, root);
  root.remove();
  calls.length = 0;
});

const asked = (over: Partial<StoreReturnRow> = {}): StoreReturnRow => ({
  returnId: 'brt_1',
  parcelId: 'PUD-1',
  state: 'asked',
  reason: 'Too small',
  photoRefs: [],
  paidBy: 'vendor',
  askedAt: '2026-12-10T10:00:00.000Z',
  fromShop: 'Buyer Corner',
  backTo: { did: 'did:shop:store', name: 'Store Corner' },
  ...over,
});

describe('returns buyers asked for, in the Store app', () => {
  it('shows nothing while no buyer has asked', async () => {
    rows = [];
    await draw();
    expect(root.textContent).toBe('');
  });

  it('accepts a waiting return, back to the shop the order was handed in at', async () => {
    rows = [asked()];
    await draw();
    expect(root.textContent).toContain(t('returns.store.waiting', { count: 1 }));
    expect(root.textContent).toContain('Too small');
    expect(root.textContent).toContain(t('returns.store.backTo', { shop: 'Store Corner' }));
    await tap(withText(root, 'button', t('returns.store.accept')));
    expect(calls).toEqual([['accept', ['ven_1', 'brt_1', undefined]]]);
  });

  it('chooses the shop it comes back to with the store’s shop picker, never by typing its number', async () => {
    rows = [asked({ backTo: undefined })];
    await draw();
    expect((withText(root, 'button', t('returns.store.accept')) as HTMLButtonElement).disabled).toBe(true);
    // Nothing to type a shop's number into.
    expect(root.querySelector('#back-brt_1')).toBeNull();
    await tap(withText(root, 'button', t('returns.store.backToChoose')));
    // Only open shops are offered: the closed one is not in the list.
    expect(root.textContent).toContain('Near Corner');
    expect(root.textContent).not.toContain('Shut Corner');
    await tap([...root.querySelectorAll('button.row')].find((b) => b.textContent?.includes('Near Corner')));
    expect(root.textContent).toContain(t('returns.store.backTo', { shop: 'Near Corner' }));
    await tap(withText(root, 'button', t('returns.store.accept')));
    expect(calls).toEqual([['accept', ['ven_1', 'brt_1', 'did:shop:near']]]);
  });

  it('declines with a reason, and not without one', async () => {
    rows = [asked()];
    await draw();
    await tap(withText(root, 'button', t('returns.store.decline')));
    expect((withText(root, 'button', t('returns.store.declineSend')) as HTMLButtonElement).disabled).toBe(true);
    await type(root.querySelector('#decline-brt_1'), 'Worn and washed');
    await tap(withText(root, 'button', t('returns.store.declineSend')));
    expect(calls).toEqual([['decline', ['ven_1', 'brt_1', 'Worn and washed']]]);
  });

  it('an answered return offers no buttons', async () => {
    rows = [asked({ state: 'declined', declineReason: 'Worn' })];
    await draw();
    expect(withText(root, 'button', t('returns.store.accept'))).toBeUndefined();
    // 2026-12-27 — answered, so it is over: behind the link, with how many.
    expect(root.textContent).not.toContain(t('returns.store.declined', { reason: 'Worn' }));
    await tap(pastLink(root, t('returns.store.over')));
    expect(root.textContent).toContain(t('returns.store.declined', { reason: 'Worn' }));
    expect(withText(root, 'button', t('returns.store.accept'))).toBeUndefined();
  });
});
