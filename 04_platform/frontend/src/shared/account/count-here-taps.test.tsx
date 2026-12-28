// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../i18n';
import { tap, withText } from '../taps';
import { countHeader } from '../counting';
import { InfoScreen } from '../../apps/home/screens/InfoScreen';
import { SettingsSheet } from './SettingsSheet';
import type { AccountApi } from './useAccount';

/*
 * 2026-12-27 — "HELP IMPROVE THE APP" (CountHere.tsx): in Settings of every app, and under "Your data" and "Cookies" for somebody who has no
 * account. It says what is counted and what never is; one tap and every later request says "do not count me".
 */
let host: HTMLElement;
const all = () => document.body.textContent ?? '';
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 10))));
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('whether this phone is counted', () => {
  it('is a row in Settings that says how it stands; opened, what is counted and what never is; one tap turns it off', async () => {
    const api = {
      account: { hasPin: true }, contract: null, payout: null, mollie: null, error: null, busy: false,
      devices: { list: async () => ({ data: null, error: null }) },
      passkey: { here: async () => ({ data: null, error: null }) },
      phoneWays: async () => [],
    } as unknown as AccountApi;
    await act(async () => render(<SettingsSheet open api={api} onClose={() => undefined} onSignOut={() => undefined} />, host));
    await settle();
    const row = () => [...document.querySelectorAll<HTMLElement>('button.row')].find((b) => b.textContent?.startsWith(t('account.count.title')))!;
    expect(row().textContent).toContain(t('account.count.onSub'));
    await tap(row());
    for (const k of ['account.count.lede', 'account.count.what1', 'account.count.what2', 'account.count.site', 'account.count.what3', 'account.count.what4'] as const) expect(all()).toContain(t(k));
    expect(all()).not.toContain(t('account.count.offTitle'));
    await tap(withText(document.body, 'button', t('account.count.turnOff')));
    expect(all()).toContain(t('account.count.offTitle'));
    expect(countHeader()).toEqual({ 'x-sbg-count': 'off' });
    await tap(withText(document.body, 'button', t('common.back')));
    await settle();
    expect(row().textContent).toContain(t('account.count.offSub'));
  });

  it('stands under "Your data" and "Cookies", and not under the terms', async () => {
    for (const which of ['privacy', 'cookies'] as const) {
      await act(async () => render(<InfoScreen key={which} page={{ kind: 'notice', which }} />, host));
      expect(withText(host, 'button', t('account.count.turnOff')), which).toBeTruthy();
    }
    await act(async () => render(<InfoScreen key="terms" page={{ kind: 'notice', which: 'terms' }} />, host));
    expect(withText(host, 'button', t('account.count.turnOff'))).toBeFalsy();
  });
});
