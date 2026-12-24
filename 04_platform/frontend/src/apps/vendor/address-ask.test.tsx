// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { withText } from '../../shared/taps';
import { AddressAsk } from './screens/AddressAsk';
import type { VendorActions, VendorState } from './useVendorApp';

/*
 * 2026-12-24 — A STORE THAT NEVER GAVE AN ADDRESS IS ASKED FOR IT (the owner: "the weakness must be fixed"): its invoices and
 * consignment notes went out without one. Asked on whatever screen it is on, with the address its pin stands at filled in, and gone
 * once it is given.
 */
describe('a store with no address', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    document.body.innerHTML = '';
  });
  const state = (over: Record<string, unknown> = {}, vendor: Record<string, unknown> | null = {}) => ({ screen: 'orders', pinAddress: null, busy: null, error: null, vendor: vendor && { vendorId: 'ven_1', name: 'Nairobi Threads', country: 'KE', ...vendor }, ...over }) as unknown as VendorState;
  const mount = async (s: VendorState) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    const saveAddress = vi.fn(async () => true);
    const draw = (now: VendorState) => act(async () => render(<AddressAsk state={now} actions={{ saveAddress } as unknown as VendorActions} />, host));
    await draw(s);
    return { saveAddress, draw };
  };
  const field = () => document.querySelector('#store-own-address') as HTMLInputElement | null;

  it('is asked above every screen but My store, which asks beside its map; one that gave it is not', async () => {
    const { draw } = await mount(state());
    expect(host.textContent).toContain(t('vendor.store.addressGive'));
    expect(host.textContent).toContain(t('vendor.store.addressGiveDetail'));
    await draw(state({ screen: 'store' }));
    expect(host.textContent).toBe('');
    await draw(state({}, { address: 'Biashara Street 12, Nairobi' }));
    expect(host.textContent).toBe('');
    await draw(state({}, { address: '  ' }));
    expect(host.textContent).toContain(t('vendor.store.addressGive'));
    // Nothing is said before the store itself is known.
    await draw(state({}, null));
    expect(host.textContent).toBe('');
  });

  it('opens with the address its pin stands at, to be kept in one more tap', async () => {
    const { saveAddress } = await mount(state({ pinAddress: { street: true, address: 'Kerkstraat 12, 1017 GA Amsterdam' } }));
    await act(async () => (withText(host, 'button', t('vendor.store.addressType')) as HTMLButtonElement).click());
    expect(field()?.value).toBe('Kerkstraat 12, 1017 GA Amsterdam');
    await act(async () => (withText(document.body, 'button', t('vendor.store.addressSave')) as HTMLButtonElement).click());
    expect(saveAddress).toHaveBeenCalledWith('Kerkstraat 12, 1017 GA Amsterdam');
  });

  it('with no pin the field is empty, and nothing is kept until something is typed', async () => {
    const { saveAddress } = await mount(state());
    await act(async () => (withText(host, 'button', t('vendor.store.addressType')) as HTMLButtonElement).click());
    expect(field()?.value).toBe('');
    expect((withText(document.body, 'button', t('vendor.store.addressSave')) as HTMLButtonElement).disabled).toBe(true);
    expect(saveAddress).not.toHaveBeenCalled();
  });
});
