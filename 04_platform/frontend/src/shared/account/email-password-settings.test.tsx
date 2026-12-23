// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../i18n';
import { tap, withText } from '../taps';
import { SettingsSheet } from './SettingsSheet';
import type { AccountApi } from './useAccount';

/*
 * 2026-12-23 — SETTINGS OF AN ACCOUNT THAT OPENS WITH AN EMAIL ADDRESS AND A PASSWORD (the owner: both ways, for a fleet's office): the
 * password is asked wherever the PIN would be, its first phone number is added and not "moved", and somebody who opens the Fleet app with a
 * number and a PIN can choose a password to open it with the address too.
 */
let host: HTMLElement;
let api: Record<string, ReturnType<typeof vi.fn>>;
let signedOut: ReturnType<typeof vi.fn>;
const EMAIL_ONLY = { hasPin: false, hasPassword: true, noPhone: true, email: 'office@example.com', passwordChangedAt: '2026-12-01T09:00:00Z' };
const PHONE_AND_PIN = { hasPin: true, email: 'office@example.com' };

async function open(account: Record<string, unknown>, more: { emailPassword?: boolean } = { emailPassword: true }) {
  signedOut = vi.fn();
  const own = {
    account, contract: null, payout: null, mollie: null, error: null, busy: false,
    devices: { list: async () => ({ data: null, error: null }), forgetOthers: vi.fn(async () => ({ data: { forgotten: 1 }, error: null })), forgetThis: vi.fn() },
    passkey: { here: async () => ({ data: null, error: null }) },
    reload: vi.fn(async () => undefined),
    phoneWays: async () => [],
    choosePassword: vi.fn(async () => ({ data: { signedOutEverywhere: false }, error: null })),
    sendPhoneCode: vi.fn(async () => ({ data: { sent: true }, error: null })),
    confirmPhoneCode: vi.fn(async () => ({ data: {}, error: null })),
    changeNumber: vi.fn(async (_pin: string, _phone: string) => ({ data: {}, error: null })),
  };
  api = own as never;
  await act(async () => render(<SettingsSheet open api={api as unknown as AccountApi} onClose={() => undefined} onSignOut={signedOut} {...more} />, host));
}
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 10))));
const all = () => document.body.textContent ?? '';
/** A row of the list says its name and, under it, what it holds: found by its name. A button on a sheet says only its words. */
const press = async (words: string) => {
  const row = [...document.querySelectorAll('button.row')].find((b) => (b.textContent ?? '').startsWith(words));
  await tap(withText(document.body, 'button', words) ?? row);
  await settle();
};
const type = (id: string, value: string) =>
  act(async () => {
    const el = document.getElementById(id) as HTMLInputElement;
    if (!el) throw new Error(`no field ${id}`);
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });

beforeEach(() => {
  localStorage.clear();
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
});

describe('an account made with an email address', () => {
  it('has its password, its address, a number to add and its devices — and no PIN to change', async () => {
    await open(EMAIL_ONLY);
    for (const words of ['account.menu.password', 'account.password.email', 'account.settings.phoneAdd', 'account.devices.title'] as const) expect(all()).toContain(t(words));
    expect(all()).not.toContain(t('account.menu.pin'));
    expect(all()).not.toContain(t('account.settings.passwordAdd'));
  });

  it('adds its first number: the code, and the password where a PIN would be — said on the list, and nobody signed out', async () => {
    await open(EMAIL_ONLY);
    await press(t('account.settings.phoneAdd'));
    expect(all()).toContain(t('account.settings.phoneAddBody'));
    // Nothing is said of parcels that go on reaching an old number: there is none.
    expect(all()).not.toContain(t('account.settings.phoneParcels'));
    expect(document.getElementById('acct-phone-pin')!.getAttribute('type')).toBe('password');
    await type('acct-new-phone', '712000123');
    await press(t('account.safety.sendPhoneCode'));
    await type('acct-phone-code', '482913');
    await type('acct-phone-pin', 'maple lantern 47');
    await press(t('account.settings.phoneAddSave'));
    expect(api.changeNumber.mock.calls.map((c) => c[0])).toEqual(['maple lantern 47']);
    expect(all()).toContain(t('account.settings.phoneAdded'));
    expect([signedOut.mock.calls.length, api.reload.mock.calls.length]).toEqual([0, 1]);
  });

  it('changes its password with the one it replaces, and is signed out to sign back in with it', async () => {
    await open(EMAIL_ONLY);
    api.choosePassword.mockResolvedValue({ data: { signedOutEverywhere: true }, error: null });
    await press(t('account.menu.password'));
    expect(all()).toContain(t('account.settings.passwordChangeBody'));
    await type('acct-password-secret', 'maple lantern 47');
    await type('acct-password-new', 'short');
    expect(all()).toContain(t('account.password.tooShort'));
    await type('acct-password-new', 'river stone 83');
    await type('acct-password-again', 'river stone 84');
    expect(all()).toContain(t('account.password.mismatch'));
    expect((withText(document.body, 'button', t('account.password.save')) as HTMLButtonElement).disabled).toBe(true);
    await type('acct-password-again', 'river stone 83');
    await press(t('account.password.save'));
    expect(api.choosePassword.mock.calls).toEqual([['maple lantern 47', 'river stone 83']]);
    expect(signedOut).toHaveBeenCalledTimes(1);
  });
});

describe('an account that opens with a number and a PIN', () => {
  it('in the Fleet app: may choose a password for its address, with the PIN — and stays signed in', async () => {
    await open(PHONE_AND_PIN);
    expect(all()).toContain(t('account.menu.pin'));
    await press(t('account.settings.passwordAdd'));
    expect(all()).toContain(t('account.settings.passwordAddBody', { email: 'office@example.com' }));
    await type('acct-password-secret', '48261');
    await type('acct-password-new', 'maple lantern 47');
    await type('acct-password-again', 'maple lantern 47');
    await press(t('account.settings.passwordFirstSave'));
    expect(api.choosePassword.mock.calls).toEqual([['48261', 'maple lantern 47']]);
    expect(all()).toContain(t('account.settings.passwordSaved'));
    expect(signedOut).not.toHaveBeenCalled();
  });

  it('with no address yet: it is added first, for it is what they would sign in with', async () => {
    await open({ hasPin: true });
    await press(t('account.settings.passwordAdd'));
    expect(all()).toContain(t('account.settings.passwordNeedsEmail'));
    expect(document.getElementById('acct-password-new')).toBeNull();
  });

  it('in an app that opens by number only: not offered', async () => {
    await open(PHONE_AND_PIN, {});
    expect(all()).toContain(t('account.settings.phone'));
    expect(all()).not.toContain(t('account.settings.passwordAdd'));
  });
});
