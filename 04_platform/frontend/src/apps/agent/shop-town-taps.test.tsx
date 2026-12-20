// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { LocationSheet } from './screens/HomeScreen';

/*
 * 2026-12-20 — THE SHOP'S OWN TOWN (the weaknesses of 12-20): the console's figures count a shop in the town it says. "Where your shop
 * is" offers the town its pin is in; the shop confirms it as it stands or corrects it, with or without moving its pin. A shop that
 * said its town is not offered the hint again, and an unchanged town is never sent.
 */
describe('the shop says its town under its pin', () => {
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
  const PIN = { lat: -1.2864, lng: 36.8172 };
  const field = () => host.ownerDocument.querySelector('#loc-city') as HTMLInputElement;
  const button = (key: 'agent.loc.save' | 'agent.loc.saveCity') => withText(host.ownerDocument.body, 'button', t(key)) as HTMLButtonElement | undefined;
  const type = async (value: string) =>
    act(async () => {
      field().value = value;
      field().dispatchEvent(new Event('input', { bubbles: true }));
    });
  const open = async (agent: Record<string, unknown>, setLocationPin = vi.fn(async () => undefined)) => {
    const state = { agent: { did: 'did:shop:1', location: PIN, ...agent }, busy: null } as never;
    await act(async () => render(<LocationSheet open onClose={() => undefined} state={state} actions={{ setLocationPin } as never} />, host));
    return setLocationPin;
  };

  it('offers the town its pin is in, with why; saved as it stands, it is confirmed with the pin unmoved', async () => {
    const save = await open({ cityFound: 'Nairobi' });
    expect(field().value).toBe('Nairobi');
    expect(host.ownerDocument.body.textContent).toContain(t('agent.loc.cityHint'));
    const confirm = button('agent.loc.saveCity')!;
    expect(confirm.disabled).toBe(false);
    await tap(confirm);
    expect(save).toHaveBeenCalledWith(PIN.lat, PIN.lng, 'Nairobi');
  });

  it('corrected, the town typed is sent tidied', async () => {
    const save = await open({ cityFound: 'Nairobi' });
    await type('  Thika ');
    await tap(button('agent.loc.saveCity')!);
    expect(save).toHaveBeenCalledWith(PIN.lat, PIN.lng, 'Thika');
  });

  it('a town already said: no hint, nothing to save until it changes, and an unchanged town is never sent', async () => {
    const save = await open({ city: 'Thika', cityFound: 'Nairobi' });
    expect(field().value).toBe('Thika');
    expect(host.ownerDocument.body.textContent).not.toContain(t('agent.loc.cityHint'));
    expect(button('agent.loc.saveCity')).toBeUndefined();
    const pinSave = button('agent.loc.save')!;
    expect(pinSave.disabled).toBe(true);
    await tap(pinSave);
    expect(save).not.toHaveBeenCalled();
  });

  it('no town found near the pin and none typed: nothing to save', async () => {
    await open({});
    expect(field().value).toBe('');
    expect(button('agent.loc.save')!.disabled).toBe(true);
  });
});
