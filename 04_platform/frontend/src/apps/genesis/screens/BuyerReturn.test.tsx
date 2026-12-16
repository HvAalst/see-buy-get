// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../../shared/i18n';
import { tap, withText } from '../../../shared/taps';
import type { BuyerReturnTerms } from '../../../lib/sbg/personas/buyer-returns';

/*
 * 2026-12-15 — SENDING A STORE'S PARCEL BACK, TAPPED THROUGH (BuyerReturn.tsx). The buyer reads the store's terms, asks with
 * why; reads the store's no with its reason, or its yes with the code to show and — only where they pay — the price.
 */
const calls: Array<[string, unknown[]]> = [];
let terms: BuyerReturnTerms = { can: 'no' };
vi.mock('../../../lib/sbg/personas/buyer-returns', () => ({
  createBuyerReturnsApi: () => ({
    terms: async (...a: unknown[]) => (calls.push(['terms', a]), { data: terms }),
    ask: async (...a: unknown[]) => (calls.push(['ask', a]), { data: {} }),
  }),
}));

const { BuyerReturn } = await import('./BuyerReturn');
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
let root: HTMLDivElement;
const draw = async () => {
  root = document.createElement('div');
  document.body.appendChild(root);
  await act(async () => render(<BuyerReturn parcelId="PUD-1" client={{} as never} upload={async () => 'm1'} />, root));
  await settle();
};
afterEach(() => {
  render(null, root);
  root.remove();
  calls.length = 0;
});

const base = { storeName: 'Duka', windowDays: 14, windowEndsAt: '2026-12-20T10:00:00.000Z', shop: { did: 'did:shop', name: 'Corner Shop' } };
const view = { returnId: 'brt_1', parcelId: 'PUD-1', storeName: 'Duka', reason: 'Too small', photoCount: 0, askedAt: '2026-12-10T10:00:00.000Z', fromShop: 'Corner Shop' };

describe('sending a store’s parcel back, in the Send app', () => {
  it('shows nothing on a parcel that cannot be sent back', async () => {
    terms = { can: 'no' };
    await draw();
    expect(root.textContent).toBe('');
  });

  it('asks the store with the buyer’s words, and needs them', async () => {
    terms = { can: 'yes', paidBy: 'buyer', ...base };
    await draw();
    expect(root.textContent).toContain(t('returns.buyer.title', { store: 'Duka' }));
    expect(root.textContent).toContain(t('returns.buyer.youPay'));
    await tap(withText(root, 'button', t('returns.buyer.ask')));
    const send = withText(root, 'button', t('returns.buyer.send')) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    await act(async () => {
      const box = root.querySelector('textarea')!;
      box.value = 'The wrong size';
      box.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await tap(withText(root, 'button', t('returns.buyer.send')));
    await settle();
    expect(calls.find(([n]) => n === 'ask')?.[1]).toEqual(['PUD-1', { reason: 'The wrong size' }]);
  });

  it('a store’s no is read with its reason, and no code', async () => {
    terms = { can: 'asked', storeName: 'Duka', paidBy: 'vendor', current: { ...view, state: 'declined', paidBy: 'vendor', declineReason: 'Worn' } };
    await draw();
    expect(root.textContent).toContain(t('returns.buyer.declined', { store: 'Duka' }));
    expect(root.textContent).toContain('Worn');
    expect(root.querySelector('.codecard')).toBeNull();
  });

  it('a store’s yes shows the code, and the price only where the buyer pays it', async () => {
    terms = { can: 'asked', storeName: 'Duka', paidBy: 'buyer', current: { ...view, state: 'accepted', paidBy: 'buyer', code: 'RET-ABCDEF1234', codeUntil: '2026-12-24T10:00:00.000Z', price: { amount: 250, currency: 'KES' } } };
    await draw();
    expect(root.querySelector('.codecard__code')?.textContent).toBe('RET-ABCDEF1234');
    expect(root.textContent).toContain('250');
    render(null, root);
    terms = { can: 'asked', storeName: 'Duka', paidBy: 'vendor', current: { ...view, state: 'accepted', paidBy: 'vendor', code: 'RET-ABCDEF1234', codeUntil: '2026-12-24T10:00:00.000Z' } };
    await draw();
    expect(root.textContent).toContain(t('returns.buyer.storePaysNow'));
  });
});
