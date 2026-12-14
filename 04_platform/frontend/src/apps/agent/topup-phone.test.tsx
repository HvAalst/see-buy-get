// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import '../agent/english';
import '../vendor/english';
import { TopUpSheet as ShopTopUp } from './screens/HomeScreen';
import { TopUpSheet as StoreTopUp } from '../vendor/screens/OrdersScreen';
import type { AgentActions, AgentState } from './useAgentApp';
import type { VendorActions, VendorState } from '../vendor/useVendorApp';

/*
 * 2026-12-14 — THE PHONE BOX ON A TOP-UP, ONLY WHERE A PHONE PAYS. The server says on the funding read whether the money this
 * shop or store is paid in goes through a request to a phone (`needsPhone`). Where it goes through a payment page instead, the
 * sheet asks no number the person would type for nothing, and the top-up is asked with none. Until the read says so, it asks.
 */
describe('the top-up sheet asks for a phone only where a phone pays', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    document.body.innerHTML = '';
  });

  const shop = (needsPhone: boolean) =>
    ({ agent: { currency: needsPhone ? 'KES' : 'EUR' }, funding: null, topUpTerms: null, topUpNeedsPhone: needsPhone, busy: null, refreshing: false }) as unknown as AgentState;
  const store = (needsPhone: boolean) =>
    ({ vendor: { currency: needsPhone ? 'KES' : 'EUR' }, funding: null, topUpTerms: null, topUpNeedsPhone: needsPhone, busy: null }) as unknown as VendorState;

  it('the Shop app: a phone box where a phone pays, none where a payment page does — and the top-up then carries no number', async () => {
    const topUp = vi.fn(async () => undefined);
    await act(async () => render(<ShopTopUp open onClose={() => undefined} state={shop(true)} actions={{ topUp, refresh: vi.fn() } as unknown as AgentActions} />, host));
    expect(document.getElementById('topup-phone')).not.toBeNull();

    await act(async () => render(<ShopTopUp open onClose={() => undefined} state={shop(false)} actions={{ topUp, refresh: vi.fn() } as unknown as AgentActions} />, host));
    expect(document.getElementById('topup-phone')).toBeNull();
    const ask = [...document.querySelectorAll('button')].find((b) => /EUR|€/.test(b.textContent ?? ''));
    expect(ask).toBeTruthy();
    await act(async () => ask!.click());
    expect(topUp).toHaveBeenCalledWith(50, undefined);
  });

  it('the Store app: the same, on its own sheet', async () => {
    const topUp = vi.fn(async () => undefined);
    await act(async () => render(<StoreTopUp open onClose={() => undefined} state={store(true)} actions={{ topUp } as unknown as VendorActions} />, host));
    expect(document.getElementById('vtopup-phone')).not.toBeNull();

    await act(async () => render(<StoreTopUp open onClose={() => undefined} state={store(false)} actions={{ topUp } as unknown as VendorActions} />, host));
    expect(document.getElementById('vtopup-phone')).toBeNull();
  });
});
