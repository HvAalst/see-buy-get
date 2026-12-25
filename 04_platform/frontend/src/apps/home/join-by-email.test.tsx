// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { readDeviceKey, saveDeviceKey } from '../../shared/account/pin';
import { EMPTY_JOIN, emailKnownHere, fleetSignupBody, joinSpoken, readyLine, roleById, stepBlocker, stepName } from './logic';
import { joinRestored } from './joinMemory';
import { JoinScreen } from './screens/JoinScreen';
import { useHomeApp } from './useHomeApp';

/*
 * 2026-12-23 — A FLEET SIGNS UP WITH AN EMAIL ADDRESS AND A PASSWORD (the owner: "Yes, we give both Sign up and Sign In options"), tapped
 * through on the front page with a stand-in server: the number stays first, the email address is one tap away and back, the code goes to the
 * inbox and comes again with the password, and an address that has its account is asked for what that account opens with.
 */
const EMAIL = 'office@example.com';
const PASSWORD = 'maple lantern 47';
const AGREEMENT = { versions: { terms: 1, privacy: 1, cookies: 1 } } as never;
type Reply = { body?: unknown; status?: number };
type Call = { path: string; body: Record<string, unknown> };

let host: HTMLElement;
let calls: Call[];
let answers: Record<string, (body: Record<string, unknown>) => Reply>;
let page: ReturnType<typeof useHomeApp>;

function Page() {
  page = useHomeApp();
  return page.state.screen === 'join' ? <JoinScreen state={page.state} actions={page.actions} /> : <p>front</p>;
}
const settle = (ms = 10) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const asked = (path: string) => calls.filter((c) => c.path.endsWith(path)).map((c) => c.body);
const title = () => host.querySelector('h1')?.textContent;
const button = (words: string) => withText(host, 'button', words) as HTMLButtonElement | undefined;
const set = (p: Parameters<typeof page.actions.setForm>[0]) => act(async () => page.actions.setForm(p));
const press = async (words: string) => {
  await tap(button(words));
  await settle();
};
/** To the password step, by the code to the inbox. */
const throughTheCode = async () => {
  await press(t('home.join.phone.byEmail'));
  await set({ country: 'KE', email: EMAIL });
  await press(t('home.join.phone.cta'));
  await set({ code: '482913' });
  await press(t('home.join.code.cta'));
};

beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  calls = [];
  answers = {
    '/identity/email/request': () => ({ body: { sent: true } }),
    '/identity/email/verify': () => ({ body: { verified: true } }),
    '/identity/email/enroll': () => ({ body: { token: { access_token: 'tok' }, device: 'dvc_here' } }),
    '/identity/email/login': (b) => (b.device !== 'dvc_here' ? { status: 403, body: { code: 'DEVICE_NOT_KNOWN' } } : b.password === PASSWORD ? { body: { token: { access_token: 'tok' } } } : { status: 401, body: { code: 'AUTH_FAILED' } }),
    '/fleet/signups/mine': () => ({ body: { items: [] } }),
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
  await act(async () => page.actions.startJoin('fleet'));
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('signing up a fleet with an email address', () => {
  it('the number is asked first; the email address is one tap away, with a sign, and one tap back', async () => {
    expect(host.querySelector('#phone')).toBeTruthy();
    const other = button(t('home.join.phone.byEmail'))!;
    expect(other.querySelector('svg')).toBeTruthy();
    await set({ phone: '+254712000123' });
    await tap(other);
    expect([host.querySelector('#phone'), Boolean(host.querySelector('#join-email'))]).toEqual([null, true]);
    expect(host.textContent).toContain(t('home.join.ready.fleetEmail'));
    // Every step by its name, for this way.
    for (const words of ['account.safety.emailLabel', 'home.join.steps.emailCode', 'account.byEmail.password'] as const) expect(host.textContent).toContain(t(words));
    await tap(button(t('home.join.email.byPhone')));
    expect((host.querySelector('#phone') as HTMLInputElement | null) ?? null).not.toBeNull();
    // The number typed before is still there.
    expect(page.state.form.phone).toBe('+254712000123');
  });

  it('only a fleet has it: a driver, a shop, a hub and a store are not offered a way their app does not open by', async () => {
    for (const id of ['driver', 'pudo', 'mdp', 'vendor']) {
      await act(async () => page.actions.startJoin(id));
      expect([id, button(t('home.join.phone.byEmail'))]).toEqual([id, undefined]);
    }
  });

  it('the code to the inbox, a password, the terms — and on to the company, the code sent along and this browser known', async () => {
    await throughTheCode();
    expect(asked('/identity/email/request')).toEqual([{ email: EMAIL }]);
    expect(asked('/identity/email/verify')).toEqual([{ email: EMAIL, code: '482913' }]);
    expect(asked('/auth/phone/request')).toEqual([]);
    expect(title()).toBe(t('home.join.password.title'));
    await set({ password: 'short' });
    expect(button(t('home.join.pin.cta'))!.disabled).toBe(true);
    expect(host.textContent).toContain(t('home.block.password'));
    await set({ password: PASSWORD });
    expect(host.textContent).toContain(t('agreement.needed'));
    await set({ agreement: AGREEMENT });
    await press(t('home.join.pin.cta'));
    // The country is said: there is no number to read it off.
    expect(asked('/identity/email/enroll')).toEqual([{ email: EMAIL, emailCode: '482913', password: PASSWORD, agreement: { versions: { terms: 1, privacy: 1, cookies: 1 }, country: 'KE' } }]);
    expect([page.state.step, page.state.person]).toEqual(['about', { token: 'tok' }]);
    expect(readDeviceKey(EMAIL)).toBe('dvc_here');
    // The company is written to at that address until they type another; the number we call is asked, for none was given.
    expect(page.state.form.contactEmail).toBe(EMAIL);
    expect(host.querySelector('#fleet-phone')).toBeTruthy();
    expect(host.textContent).toContain(t('home.fleet.about.phone'));
  });

  it('the code sent again from its own step is sent, and a wrong one is said there', async () => {
    await press(t('home.join.phone.byEmail'));
    await set({ country: 'KE', email: EMAIL });
    await press(t('home.join.phone.cta'));
    expect(host.textContent).toContain(t('home.join.code.lede', { phone: EMAIL }));
    await press(t('account.device.again'));
    expect(asked('/identity/email/request')).toHaveLength(2);
    answers['/identity/email/verify'] = () => ({ status: 401, body: { code: 'OTP_INVALID' } });
    await set({ code: '000001' });
    await press(t('home.join.code.cta'));
    expect([page.state.step, page.state.error?.code]).toEqual(['code', 'OTP_INVALID']);
  });

  it('a code that ran out while the password was typed is asked for again, not left as a button that can only say no', async () => {
    await throughTheCode();
    answers['/identity/email/enroll'] = () => ({ status: 401, body: { code: 'OTP_INVALID' } });
    await set({ password: PASSWORD, agreement: AGREEMENT });
    await press(t('home.join.pin.cta'));
    expect([page.state.step, page.state.form.code, page.state.error?.code]).toEqual(['code', '', 'OTP_INVALID']);
  });
});

describe('an address that has its account', () => {
  it('one with a password: that password is asked, and nothing is chosen or agreed to again', async () => {
    answers['/identity/email/verify'] = () => ({ body: { verified: true, account: 'password' } });
    await throughTheCode();
    expect(title()).toBe(t('home.join.password.titleSame'));
    expect(host.textContent).toContain(t('account.byEmail.same'));
    expect(host.querySelector('input[type="checkbox"]')).toBeNull();
    // Of any length: it is the one they have.
    await set({ password: 'older' });
    expect(button(t('home.join.pin.cta'))!.disabled).toBe(false);
    answers['/identity/email/enroll'] = () => ({ status: 401, body: { code: 'AUTH_FAILED' } });
    await press(t('home.join.pin.cta'));
    expect([page.state.step, page.state.error?.code]).toEqual(['pin', 'AUTH_FAILED']);
    // Its way round, with a sign of its own.
    const forgot = button(t('account.byEmail.forgot'))!;
    expect(forgot.querySelector('svg')).toBeTruthy();
    await tap(forgot);
    expect(document.body.textContent).toContain(t('account.byEmail.resetTitle'));
  });

  it('one that opens with a phone number: that number is asked for, and why is said', async () => {
    answers['/identity/email/verify'] = () => ({ body: { verified: true, account: 'phone' } });
    await throughTheCode();
    expect([page.state.step, page.state.form.byEmail]).toEqual(['phone', false]);
    expect(host.querySelector('#phone')).toBeTruthy();
    expect(host.textContent).toContain(t('home.join.email.held'));
    expect(asked('/identity/email/enroll')).toEqual([]);
  });

  it('on a browser that signs in with it: no code, the password they use, and on to the company', async () => {
    saveDeviceKey(EMAIL, 'dvc_here');
    await press(t('home.join.phone.byEmail'));
    await set({ country: 'KE', email: EMAIL });
    expect(host.querySelector('[data-email-known]')?.textContent).toBe(t('home.join.email.known'));
    expect(button(t('home.join.phone.cta'))).toBeUndefined();
    await press(t('home.join.pin.cta'));
    expect(asked('/identity/email/request')).toEqual([]);
    await set({ password: PASSWORD });
    await press(t('home.join.pin.cta'));
    expect(asked('/identity/email/login')).toEqual([{ email: EMAIL, password: PASSWORD, device: 'dvc_here' }]);
    expect(page.state.step).toBe('about');
    // Back from there is out of the sign-up, never into a password already taken.
    await act(async () => page.actions.back());
    expect(page.state.screen).not.toBe('join');
  });

  it('…and one the server has forgotten since: the code is sent and asked for, then the password goes with it', async () => {
    saveDeviceKey(EMAIL, 'dvc_forgotten');
    await press(t('home.join.phone.byEmail'));
    await set({ country: 'KE', email: EMAIL });
    await press(t('home.join.pin.cta'));
    await set({ password: PASSWORD });
    await press(t('home.join.pin.cta'));
    expect(asked('/identity/email/request')).toHaveLength(1);
    expect([page.state.step, page.state.error]).toEqual(['code', null]);
    // Asked for again there, it is sent again: not taken back to the password it was just refused with.
    await press(t('account.device.again'));
    expect([page.state.step, asked('/identity/email/request').length]).toEqual(['code', 2]);
    answers['/identity/email/verify'] = () => ({ body: { verified: true, account: 'password' } });
    await set({ code: '482913' });
    await press(t('home.join.code.cta'));
    await press(t('home.join.pin.cta'));
    expect(asked('/identity/email/enroll')).toEqual([{ email: EMAIL, emailCode: '482913', password: PASSWORD, device: 'dvc_forgotten' }]);
    expect(page.state.step).toBe('about');
  });
});

describe('the rules of it', () => {
  const fleet = roleById('fleet')!;
  const form = { ...EMPTY_JOIN, country: 'KE', byEmail: true, email: EMAIL };

  it('what still blocks each step', () => {
    expect(stepBlocker(fleet, 'phone', { ...form, country: '' }, t)).toBe(t('home.block.country'));
    expect(stepBlocker(fleet, 'phone', { ...form, email: 'office' }, t)).toBe(t('home.block.email'));
    expect(stepBlocker(fleet, 'phone', form, t)).toBeNull();
    expect(stepBlocker(fleet, 'pin', form, t, undefined, true)).toBe(t('home.block.passwordYours'));
    const company = { ...form, displayName: 'Baobab', fullName: 'W', nationalId: '27781234', businessRegistrationNo: '1', operatorLicence: '1', taxId: '1', contactEmail: EMAIL };
    expect(stepBlocker(fleet, 'about', company, t)).toBe(t('home.block.officePhone'));
    expect(stepBlocker(fleet, 'about', { ...company, phone: '+254712000123' }, t)).toBeNull();
    // Signed up with a number: it was asked first, and is not asked for twice.
    expect(stepBlocker(fleet, 'about', { ...company, byEmail: false }, t)).toBeNull();
    expect(fleetSignupBody({ ...company, phone: '+254 712 000123' })).toMatchObject({ phone: '+254712000123', contactEmail: EMAIL });
  });

  it('is said aloud and listed in its own words, and in the phone’s where it is the phone', () => {
    expect(joinSpoken(fleet, 'phone', t, true)).toContain(t('home.join.spoken.email', { role: t('home.role.fleet.label') }).slice(-30));
    expect(joinSpoken(fleet, 'pin', t, true)).not.toBe(joinSpoken(fleet, 'pin', t));
    expect(stepName(fleet, 'code', t, true)).not.toBe(stepName(fleet, 'code', t));
    expect(readyLine(fleet, t, true)).not.toBe(readyLine(fleet, t));
  });

  it('known here: a fleet’s only, and a whole address only', () => {
    localStorage.clear();
    saveDeviceKey(EMAIL, 'dvc_here');
    expect(emailKnownHere(fleet, ' Office@Example.com ')).toBe(true);
    expect(emailKnownHere(fleet, 'other@example.com')).toBe(false);
    expect(emailKnownHere(fleet, 'office@')).toBe(false);
    expect(emailKnownHere(roleById('driver')!, EMAIL)).toBe(false);
  });

  it('a page loaded again: the code first, for neither it nor the password is kept — or the password they have', () => {
    const saved = (over: object) => ({ roleId: 'fleet', step: 'pin' as const, form: { byEmail: true, email: EMAIL }, pinEmail: null, at: 1000, ...over });
    const back = (over: object) => joinRestored(saved(over), () => 'fleet', 2000)?.step;
    expect(back({})).toBe('code');
    expect(back({ step: 'papers' })).toBe('code');
    expect(back({ samePin: true })).toBe('pin');
    expect(back({ step: 'phone' })).toBe('phone');
    expect(back({ form: { byEmail: false } })).toBe('pin');
  });
});
