// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { readDeviceKey, saveDeviceKey } from '../../shared/account/pin';
import { EMPTY_JOIN, numberKnownHere, roleById, SELLER, stepBlocker } from './logic';
import { JoinScreen } from './screens/JoinScreen';
import { useHomeApp } from './useHomeApp';

/*
 * 2026-12-23 — SIGNING UP WITH A NUMBER THAT HAS ITS ACCOUNT (the owner: "I wanted to sign up for fleet myself, but with my phone
 * number I can't sign up now"), tapped through on the front page with a stand-in server. On a phone that already signs in with the
 * number no code is asked: the PIN they use, and a wrong one is refused — it was taken as a new PIN in the old one's place. On
 * another phone the code is typed once and the PIN they use follows, never "Choose your PIN".
 */
const PHONE = '+254712000123';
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

beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  calls = [];
  answers = {
    '/identity/login': (b) => (b.device !== 'dvc_here' ? { status: 403, body: { code: 'DEVICE_NOT_KNOWN' } } : b.pin === '48261' ? { body: { token: { access_token: 'tok' } } } : { status: 401, body: { code: 'AUTH_FAILED' } }),
    '/fleet/signups/mine': () => ({ body: { items: [] } }),
    '/auth/phone/request': () => ({ body: { sent: true } }),
    '/auth/phone/verify': () => ({ body: { verified: true, hasPin: true } }),
    '/identity/device': () => ({ body: { device: 'dvc_here' } }),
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

describe('signing up a fleet with a number that has its account', () => {
  it('on a phone that signs in with it: no code, the PIN they use, and on to the company', async () => {
    saveDeviceKey(PHONE, 'dvc_here');
    await set({ country: 'KE', phone: PHONE });
    expect(host.querySelector('[data-number-known]')?.textContent).toBe(t('home.join.phone.known'));
    // "Send me the code" would not be true: the button goes on.
    expect(button(t('home.join.phone.cta'))).toBeUndefined();
    await tap(button(t('home.join.pin.cta')));
    expect(asked('/auth/phone/request')).toEqual([]);
    expect(title()).toBe(t('home.join.pin.titleSame'));
    expect(host.textContent).toContain(t('account.carry.samePin'));
    // Nothing on it speaks of choosing or replacing a PIN, and nothing is agreed to again.
    expect(host.textContent).not.toContain(t('home.join.pin.note'));
    expect(host.querySelector('input[type="checkbox"]')).toBeNull();
    await set({ pin: '48261' });
    await tap(button(t('home.join.pin.cta')));
    await settle();
    expect(asked('/identity/login')).toEqual([{ phone: PHONE, pin: '48261', device: 'dvc_here' }]);
    expect(asked('/identity/enroll')).toEqual([]);
    expect([page.state.step, page.state.person]).toEqual(['about', { token: 'tok' }]);
  });

  it('a wrong PIN is refused where it is typed, and changes nothing', async () => {
    saveDeviceKey(PHONE, 'dvc_here');
    await set({ country: 'KE', phone: PHONE });
    await tap(button(t('home.join.pin.cta')));
    await set({ pin: '59372' });
    await tap(button(t('home.join.pin.cta')));
    await settle();
    expect([page.state.step, page.state.error?.code]).toEqual(['pin', 'AUTH_FAILED']);
    expect(asked('/identity/enroll')).toEqual([]);
    // Its way round, with a sign of its own.
    const forgot = button(t('account.choosePin.link'))!;
    expect(forgot.querySelector('svg')).toBeTruthy();
    await tap(forgot);
    expect(document.body.textContent).toContain(t('account.choosePin.title'));
  });

  it('back from the PIN is to the number, not to a code never sent; another number asks its own code', async () => {
    saveDeviceKey(PHONE, 'dvc_here');
    await set({ country: 'KE', phone: PHONE });
    await tap(button(t('home.join.pin.cta')));
    await act(async () => page.actions.back());
    expect(page.state.step).toBe('phone');
    await set({ phone: '+254712000999' });
    expect(host.querySelector('[data-number-known]')).toBeNull();
    await tap(button(t('home.join.phone.cta')));
    await settle();
    expect(asked('/auth/phone/request')).toHaveLength(1);
    expect([page.state.step, page.state.samePin]).toEqual(['code', false]);
  });

  it('on another phone: the code once, then the PIN they use — this phone given its key first', async () => {
    await set({ country: 'KE', phone: PHONE });
    await tap(button(t('home.join.phone.cta')));
    await settle();
    await set({ code: '482913' });
    await tap(button(t('home.join.code.cta')));
    await settle();
    expect(title()).toBe(t('home.join.pin.titleSame'));
    await set({ pin: '48261' });
    await tap(button(t('home.join.pin.cta')));
    await settle();
    expect(asked('/identity/login').map((b) => b.device)).toEqual([undefined, 'dvc_here']);
    expect(asked('/identity/device')).toEqual([{ phone: PHONE }]);
    expect(readDeviceKey(PHONE)).toBe('dvc_here');
    expect([page.state.step, page.state.error]).toEqual(['about', null]);
    expect(asked('/identity/enroll')).toEqual([]);
  });

  it('a key too old to count: the code is asked in its own sheet, not as an error, and the PIN typed is used after it', async () => {
    saveDeviceKey(PHONE, 'dvc_old');
    let confirmed = false;
    answers['/identity/device'] = () => (confirmed ? { body: { device: 'dvc_here' } } : { status: 400, body: { code: 'PHONE_NOT_VERIFIED' } });
    answers['/auth/phone/verify'] = () => {
      confirmed = true;
      return { body: { verified: true, hasPin: true } };
    };
    await set({ country: 'KE', phone: PHONE });
    await tap(button(t('home.join.pin.cta')));
    await set({ pin: '48261' });
    await tap(button(t('home.join.pin.cta')));
    await settle();
    expect(document.body.textContent).toContain(t('account.device.title'));
    expect(host.querySelector('.errnote, [role="alert"]')).toBeNull();
    expect(asked('/auth/phone/request')).toHaveLength(1);
    const code = document.getElementById('device-code') as HTMLInputElement;
    await act(async () => {
      code.value = '482913';
      code.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await tap(withText(document.body, 'button', t('account.device.confirm')));
    await settle();
    expect([page.state.step, page.state.person]).toEqual(['about', { token: 'tok' }]);
  });

  it('a new number chooses its PIN as before, and agrees', async () => {
    answers['/auth/phone/verify'] = () => ({ body: { verified: true } });
    await set({ country: 'KE', phone: PHONE });
    await tap(button(t('home.join.phone.cta')));
    await settle();
    await set({ code: '482913' });
    await tap(button(t('home.join.code.cta')));
    await settle();
    expect(title()).toBe(t('home.join.pin.title'));
    expect(host.textContent).toContain(t('home.join.pin.note'));
    expect(button(t('account.choosePin.link'))).toBeUndefined();
    expect(page.state.samePin).toBe(false);
  });
});

describe('who a number is known for, and what the PIN step still asks', () => {
  it('a driver, a fleet and a seller in chats, on a phone that holds the number’s key; never a shop, a hub or a web shop', () => {
    const role = (id: string) => roleById(id)!;
    expect(numberKnownHere(role('fleet'), PHONE)).toBe(false);
    saveDeviceKey(PHONE, 'dvc_here');
    expect(['fleet', 'driver', 'pudo', 'mdp', 'vendor'].map((id) => numberKnownHere(role(id), PHONE))).toEqual([true, true, false, false, false]);
    expect(numberKnownHere(SELLER, PHONE)).toBe(true);
    expect(numberKnownHere(role('fleet'), '+254712')).toBe(false);
  });
  it('the PIN they have is not judged as one being chosen; a driver still agrees, a fleet does so with its papers', () => {
    const f = { ...EMPTY_JOIN, phone: PHONE, country: 'KE', pin: '12345', agreement: null };
    const ask = (id: string, same: boolean) => stepBlocker(roleById(id)!, 'pin', f, t, undefined, same);
    expect(ask('fleet', false)).toBe(t('account.pin.guessable'));
    expect(ask('fleet', true)).toBeNull();
    expect(ask('driver', true)).toBe(t('agreement.needed'));
    expect(stepBlocker(roleById('fleet')!, 'pin', { ...f, pin: '123' }, t, undefined, true)).toBe(t('home.block.pin'));
  });
});
