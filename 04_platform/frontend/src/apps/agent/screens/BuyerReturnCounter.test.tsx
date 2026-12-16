// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../../shared/i18n';
import { tap, withText } from '../../../shared/taps';
import type { BuyerReturnsApi } from '../../../lib/sbg/personas/buyer-returns';
import { BuyerReturnCounter } from './BuyerReturnCounter';

/*
 * 2026-12-15 — A RETURN A BUYER BRINGS, AT THE COUNTER, TAPPED THROUGH (BuyerReturnCounter.tsx). The code is looked up first: the
 * cash to take where the buyer pays, or that the store pays; a code refused says why; nothing is taken in without a photo.
 */
const calls: Array<[string, unknown[]]> = [];
const api = (look: () => unknown): BuyerReturnsApi =>
  ({
    atCounter: async (...a: unknown[]) => (calls.push(['atCounter', a]), look()),
    takeIn: async (...a: unknown[]) => (calls.push(['takeIn', a]), { data: { returnId: 'brt_1', parcelId: 'PUD-BACK', currency: 'KES' } }),
  }) as unknown as BuyerReturnsApi;
let root: HTMLDivElement;
const draw = async (a: BuyerReturnsApi) => {
  root = document.createElement('div');
  document.body.appendChild(root);
  await act(async () => render(<BuyerReturnCounter did="did:shop:1" api={a} upload={async () => 'm1'} />, root));
};
const typeCode = async (value: string) => {
  await act(async () => {
    const el = root.querySelector('#buyer-return-code') as HTMLInputElement;
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
afterEach(() => {
  render(null, root);
  root.remove();
  calls.length = 0;
});

const found = { returnId: 'brt_1', storeName: 'Duka', toShop: 'Store Corner', size: 'S', weightKg: 1, fragile: false, paidBy: 'buyer', cashDue: 250, currency: 'KES', codeUntil: '2026-12-24T10:00:00.000Z' };

describe('a return a buyer brings, at the counter', () => {
  it('looks the code up, says the cash to take, and takes nothing in without a photo', async () => {
    await draw(api(() => ({ data: found })));
    await typeCode('ret-abcdef1234');
    await tap(withText(root, 'button', t('returns.counter.find')));
    expect(calls).toEqual([['atCounter', ['did:shop:1', 'RET-ABCDEF1234']]]);
    expect(root.textContent).toContain(t('returns.counter.goesTo', { store: 'Duka', shop: 'Store Corner' }));
    expect(root.textContent).toContain('250');
    expect((withText(root, 'button', t('returns.counter.takeIn')) as HTMLButtonElement).disabled).toBe(true);
    await tap(withText(root, 'button', t('returns.counter.takeIn')));
    expect(calls.map(([n]) => n)).toEqual(['atCounter']);
  });

  it('a store that pays: no money taken', async () => {
    await draw(api(() => ({ data: { ...found, paidBy: 'vendor', cashDue: undefined } })));
    await typeCode('RET-ABCDEF1234');
    await tap(withText(root, 'button', t('returns.counter.find')));
    expect(root.textContent).toContain(t('returns.counter.storePays'));
  });

  it('a code refused says why, and stays to be corrected', async () => {
    await draw(api(() => ({ error: { status: 403, code: 'WRONG_PUDO', title: 'This must happen at a different pick-up point', detail: 'This return is handed in at Buyer Corner, not here' } })));
    await typeCode('RET-ABCDEF1234');
    await tap(withText(root, 'button', t('returns.counter.find')));
    expect(root.textContent).toContain('Buyer Corner');
    expect(root.querySelector('#buyer-return-code')).not.toBeNull();
  });
});
