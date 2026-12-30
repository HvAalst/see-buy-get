// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { useState } from 'preact/hooks';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { readDeviceKey, saveDeviceKey } from '../../shared/account/pin';
import type { SbgError } from '../../lib/sbg';
import { managerChoices, managerSessionByFleet } from './api';
import { SignInScreen } from './screens/SignInScreen';

/*
 * 2026-12-23 — THE FLEET APP OPENS WITH AN EMAIL ADDRESS AND A PASSWORD TOO (the owner: "Yes, we give both Sign up and Sign In options"),
 * tapped through with a stand-in server: the number and the PIN stay first, a browser it was never used on is confirmed by a code to the
 * inbox, a wrong password is typed again on the same code, and a forgotten one is chosen anew.
 */
const EMAIL = 'office@example.com';
const PASSWORD = ' maple lantern 47 ';
type Reply = { body?: unknown; status?: number };

let host: HTMLElement;
let calls: Array<{ path: string; body: Record<string, unknown> }>;
let answers: Record<string, (body: Record<string, unknown>) => Reply>;
let opened: string[];

/** The sign-in as the app holds it: the refusal beside it, the fleets asked of the (stand-in) server. */
function Page() {
  const [error, setError] = useState<SbgError | null>(null);
  const actions = {
    clearCompany: () => setError(null),
    findCompany: async () => undefined,
    signIn: async () => undefined,
    findMyFleets: async (who: string, secret: string) => {
      const r = await managerChoices(who, secret);
      setError(r.error ?? null);
      return r.data?.fleets ?? null;
    },
    signInToFleet: async (did: string, who: string, secret: string) => {
      const r = await managerSessionByFleet(did, who, secret);
      setError(r.error ?? null);
      if (r.data) opened.push(r.data.did);
    },
  } as never;
  return <SignInScreen actions={actions} error={error} busy={false} company={null} />;
}
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const asked = (path: string) => calls.filter((c) => c.path.endsWith(path)).map((c) => c.body);
const all = () => document.body.textContent ?? '';
const press = async (words: string) => {
  await tap(withText(document.body, 'button', words) as HTMLElement);
  await settle();
};
const type = (id: string, value: string) =>
  act(async () => {
    const el = document.getElementById(id) as HTMLInputElement;
    if (!el) throw new Error(`no field ${id}`);
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
const send = async () => {
  await act(async () => void host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  await settle();
  // A step that opens sends its code by itself: its answer has come before anybody types.
  await settle();
};

beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  calls = [];
  opened = [];
  const door = (b: Record<string, unknown>, ok: unknown): Reply => (b.device !== 'dvc_here' ? { status: 403, body: { code: 'DEVICE_NOT_KNOWN' } } : b.password === PASSWORD ? { body: ok } : { status: 401, body: { code: 'AUTH_FAILED' } });
  answers = {
    '/fleet/managers/mine': (b) => door(b, { fleets: [{ did: 'did:glos:one', companyName: 'Baobab', status: 'ACTIVE' }] }),
    '/fleet/managers/session': (b) => door(b, { did: b.did, companyName: 'Baobab', status: 'ACTIVE', token: { access_token: 'tok' } }),
    '/identity/account-code': () => ({ body: { sent: true } }),
    '/identity/email/device': (b) => (b.password === PASSWORD ? { body: { device: 'dvc_here' } } : { status: 401, body: { code: 'AUTH_FAILED' } }),
    '/identity/email/reset': () => ({ body: { reset: true, device: 'dvc_here' } }),
  };
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input), 'http://stand-in.test');
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    calls.push({ path: url.pathname, body });
    const key = Object.keys(answers).find((k) => url.pathname.endsWith(k));
    if (!key) return new Promise<Response>(() => undefined);
    const r = answers[key](body);
    return new Response(JSON.stringify(r.body ?? null), { status: r.status ?? 200, headers: { 'content-type': 'application/json' } });
  });
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => render(<Page />, host));
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('a fleet that waits, on the list of fleets (2026-12-30)', () => {
  const listed = async (fleets: unknown[]) => {
    answers['/fleet/managers/mine'] = () => ({ body: { fleets } });
    await press(t('account.byEmail.link'));
    await type('mgr-email', EMAIL);
    await type('mgr-password', PASSWORD);
    await send();
  };
  const rows = () => [...host.querySelectorAll<HTMLButtonElement>('.rows .row')].map((r) => [r.querySelector('.row__s')?.textContent, r.disabled]);
  const examples = () => host.querySelector('[data-while-waiting]')?.getAttribute('href') ?? null;

  it('papers with SeeBuyGet: closed, and the app on examples in its own country’s money meanwhile', async () => {
    await listed([{ did: 'did:glos:w', companyName: 'Baobab', status: 'KYC_PENDING', country: 'UG', currency: 'UGX' }]);
    expect(rows()).toEqual([[t('fleet.signin.stands.pending'), true]]);
    expect(examples()).toBe('/fleet/?practice=manager&country=UG&currency=UGX');
    expect(host.querySelector('[data-send-papers]')).toBeNull();
    expect(opened).toEqual([]);
  });

  it('papers that came back and papers still to come are not the same, and both have the way to send them', async () => {
    await listed([
      { did: 'did:glos:a', companyName: 'A', status: 'DRAFT', papers: 'sent_back', country: 'KE', currency: 'KES' },
      { did: 'did:glos:b', companyName: 'B', status: 'DRAFT', papers: 'to_come' },
      { did: 'did:glos:c', companyName: 'C', status: 'DRAFT' },
    ]);
    // The third was set up by staff: its papers are not its own to send from the sign-up.
    expect(rows().map(([said]) => said)).toEqual([t('fleet.signin.stands.draft'), t('fleet.signin.stands.papers'), t('fleet.signin.stands.other')]);
    expect(host.querySelector('[data-send-papers]')?.getAttribute('href')).toMatch(/\?join=fleet&country=KE&by=email$/);
  });

  it('several that are open, or one SeeBuyGet stopped: nobody waits, and no examples are offered', async () => {
    await listed([
      { did: 'did:glos:a', companyName: 'A', status: 'ACTIVE' },
      { did: 'did:glos:b', companyName: 'B', status: 'SUSPENDED' },
    ]);
    expect(rows()).toEqual([
      [t('fleet.signin.stands.active'), false],
      [t('fleet.signin.stands.suspended'), true],
    ]);
    expect(examples()).toBeNull();
  });
});

describe('signing in to the Fleet app with an email address', () => {
  it('the number and the PIN first; the email address one tap away, each way with its own sign', async () => {
    expect([Boolean(document.getElementById('mgr-phone')), document.getElementById('mgr-email')]).toEqual([true, null]);
    const link = withText(host, 'button', t('account.byEmail.link')) as HTMLElement;
    expect(link.querySelector('svg')).toBeTruthy();
    await tap(link);
    expect([document.getElementById('mgr-phone'), Boolean(document.getElementById('mgr-email')), document.getElementById('mgr-password')!.getAttribute('type')]).toEqual([null, true, 'password']);
    expect(all()).toContain(t('fleet.signin.emailNote'));
    await press(t('fleet.signin.forgot'));
    expect(Boolean(document.getElementById('mgr-phone'))).toBe(true);
  });

  it('where this browser knows the address: one active fleet opens at once, the password sent exactly as typed', async () => {
    saveDeviceKey(EMAIL, 'dvc_here');
    await press(t('account.byEmail.link'));
    await type('mgr-email', ` ${EMAIL} `);
    await type('mgr-password', PASSWORD);
    await send();
    expect(asked('/fleet/managers/mine')).toEqual([{ email: EMAIL, password: PASSWORD, device: 'dvc_here' }]);
    expect(asked('/fleet/managers/session')).toEqual([{ did: 'did:glos:one', email: EMAIL, password: PASSWORD, device: 'dvc_here' }]);
    expect(opened).toEqual(['did:glos:one']);
  });

  it('on another browser: a code to the inbox, once — and a wrong password is typed again on the same code', async () => {
    await press(t('account.byEmail.link'));
    await type('mgr-email', EMAIL);
    await type('mgr-password', 'not it');
    await send();
    expect(asked('/identity/account-code')).toEqual([{ email: EMAIL, why: 'device' }]);
    expect(all()).toContain(t('account.byEmail.deviceLede', { email: EMAIL }));
    // The step for a number and a PIN is not opened over it.
    expect(asked('/auth/phone/request')).toEqual([]);
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    await type('email-device-code', '482913');
    await press(t('account.device.confirm'));
    expect(document.getElementById('email-device-password')).toBeTruthy();
    await type('email-device-password', PASSWORD);
    await press(t('account.device.confirm'));
    expect(asked('/identity/email/device').map((b) => [b.emailCode, b.password])).toEqual([['482913', 'not it'], ['482913', PASSWORD]]);
    // One code was sent, the key is kept for the address, and the fleet opened with the password that proved right.
    expect(asked('/identity/account-code')).toHaveLength(1);
    expect(readDeviceKey(EMAIL)).toBe('dvc_here');
    expect(opened).toEqual(['did:glos:one']);
  });

  it('forgotten: the code and a new password on one sheet, and signed in with it', async () => {
    await press(t('account.byEmail.link'));
    await type('mgr-email', EMAIL);
    await press(t('account.byEmail.forgot'));
    expect(all()).toContain(t('account.byEmail.resetTitle'));
    await press(t('account.safety.sendCode'));
    expect(asked('/identity/account-code')).toEqual([{ email: EMAIL, why: 'password' }]);
    await type('email-reset-code', '482913');
    await type('email-reset-password', PASSWORD);
    await press(t('account.byEmail.resetSave'));
    expect(asked('/identity/email/reset')).toEqual([{ email: EMAIL, emailCode: '482913', password: PASSWORD }]);
    expect(opened).toEqual(['did:glos:one']);
  });

  it('an account with no fleet is told how one is added, in this way’s own words', async () => {
    saveDeviceKey(EMAIL, 'dvc_here');
    answers['/fleet/managers/mine'] = () => ({ body: { fleets: [] } });
    await press(t('account.byEmail.link'));
    await type('mgr-email', EMAIL);
    await type('mgr-password', PASSWORD);
    await send();
    expect(all()).toContain(t('fleet.signin.noFleetsEmail'));
  });
});
