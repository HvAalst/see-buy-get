// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../shared/i18n';
import { tap, withText } from '../shared/taps';
import { AddressSheet } from './agent/screens/HomeScreen';
import { HubPinSheet } from './mdp/screens/SettingsScreen';

/*
 * 2026-12-09 (w6-hub round 2) — A PLACE'S ADDRESS AND ITS OWN PIN, from its own app.
 *  - The shop changes its address from "Shop settings": placed again by the same search as at sign-up; an address no search finds
 *    is refused, said where it was typed, and the sheet stays open to type it fuller.
 *  - The hub drops its own pin from its settings — the notice sent with its papers from its address opens it in one tap.
 */
describe('the shop changes its address', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  const field = () => host.ownerDocument.querySelector('#shop-address') as HTMLInputElement;
  const save = () => withText(host.ownerDocument.body, 'button', t('agent.address.save')) as HTMLButtonElement;
  const type = async (value: string) =>
    act(async () => {
      field().value = value;
      field().dispatchEvent(new Event('input', { bubbles: true }));
    });

  it('starts from the address it has, offers nothing until it is changed, and saves it tidied', async () => {
    const setShopAddress = vi.fn(async () => true);
    const onClose = vi.fn();
    const state = { agent: { did: 'did:shop:1', physicalAddress: 'Moi Avenue, Nairobi', locatedBy: 'address' }, busy: null, error: null } as never;
    await act(async () => render(<AddressSheet open onClose={onClose} state={state} actions={{ setShopAddress }} />, host));
    expect(field().value).toBe('Moi Avenue, Nairobi');
    expect(save().disabled).toBe(true);
    expect(host.ownerDocument.body.textContent).toContain(t('agent.address.hintFromAddress'));
    await type('  ');
    expect(save().disabled).toBe(true);
    await type('  Kenyatta Avenue 22, Nakuru ');
    await tap(save());
    expect(setShopAddress).toHaveBeenCalledWith('Kenyatta Avenue 22, Nakuru');
    expect(onClose).toHaveBeenCalled();
  });

  it('refused, says why where it was typed and stays open to type it fuller; a shop with its own pin is told the pin stays', async () => {
    const setShopAddress = vi.fn(async () => false);
    const onClose = vi.fn();
    const error = { code: 'NOT_FOUND', status: 404, detail: 'No place on the map was found for “Behind the blue kiosk”.', params: { field: 'physicalAddress' } };
    const state = { agent: { did: 'did:shop:1', physicalAddress: 'Moi Avenue, Nairobi', locatedBy: 'pin' }, busy: null, error } as never;
    await act(async () => render(<AddressSheet open onClose={onClose} state={state} actions={{ setShopAddress }} />, host));
    expect(host.ownerDocument.body.textContent).toContain(t('agent.address.hintPinned'));
    await type('Behind the blue kiosk');
    await tap(save());
    expect(onClose).not.toHaveBeenCalled();
    // The server's sentence — never the shared "Check the code" line, which has nothing to do with an address.
    expect(host.ownerDocument.body.textContent).toContain('No place on the map was found');
    expect(host.ownerDocument.body.textContent).not.toContain(t('error.not_found'));
  });
});

describe('the hub drops its own pin', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  it('says why where it was placed from its address, and saves nothing until a pin is dropped by hand — never set for it', async () => {
    const setHubLocation = vi.fn(async () => true);
    const state = { hub: { mdpId: 'mdp_1', name: 'Ghala', locatedBy: 'address', location: { lat: -1.2833, lng: 36.8233 } }, busy: null, staff: null } as never;
    await act(async () => render(<HubPinSheet open onClose={() => undefined} state={state} actions={{ setHubLocation }} />, host));
    const body = host.ownerDocument.body.textContent ?? '';
    expect(body).toContain(t('mdp.pin.title'));
    expect(body).toContain(t('mdp.pin.bodyFromAddress'));
    const save = withText(host.ownerDocument.body, 'button', t('mdp.pin.save')) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    await tap(save);
    expect(setHubLocation).not.toHaveBeenCalled();
  });

  it('a hub with its own pin is asked only to move it', async () => {
    const state = { hub: { mdpId: 'mdp_1', name: 'Ghala', locatedBy: 'pin', location: { lat: -1.2676, lng: 36.8108 } }, busy: null, staff: null } as never;
    await act(async () => render(<HubPinSheet open onClose={() => undefined} state={state} actions={{ setHubLocation: vi.fn(async () => true) }} />, host));
    expect(host.ownerDocument.body.textContent).toContain(t('mdp.pin.body'));
    expect(host.ownerDocument.body.textContent).not.toContain(t('mdp.pin.bodyFromAddress'));
  });
});
