// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import './english';
import { JoinScreen } from './screens/JoinScreen';
import { EMPTY_JOIN, roleById, type RoleSpec } from './logic';

/*
 * 2026-12-30 — THE APP ITSELF, AT THE END OF THE SIGN-UP (the owner: "I missed the download option for the app when I was signing up"), and
 * for a fleet something to do in it while its papers are checked. What is given is what works on what is in somebody's hand: a button on
 * a phone, a square code on a computer, the address in words inside an installed front page, and nothing where the app is there already.
 */
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
let host: HTMLElement;

function on(what: { ua?: string; computer?: boolean; installed?: boolean }) {
  vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(what.ua ?? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/120.0');
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('standalone') ? Boolean(what.installed) : q.includes('hover: hover') ? Boolean(what.computer) : false, addEventListener: () => undefined, removeEventListener: () => undefined }));
}
const state = (role: RoleSpec['id'], over: Record<string, unknown> = {}) =>
  ({ role: roleById(role), step: 'done', form: { ...EMPTY_JOIN, displayName: 'Baadaye', country: 'KE' }, account: null, store: null, countries: [], ...over }) as never;
const fleet = (over: Record<string, unknown> = {}) => state('fleet', { fleetSignup: { did: 'did:sbg:fleet:b', companyName: 'Baadaye', status: 'KYC_PENDING', createdAt: '', country: 'UG', currency: 'UGX', ...over } });
const draw = (s: never) => act(async () => render(<JoinScreen state={s} actions={new Proxy({}, { get: () => () => undefined }) as never} />, host));
const way = () => host.querySelector('[data-get-app]')?.getAttribute('data-get-app') ?? null;
const links = () => [...host.querySelectorAll('a.btn')].map((a) => [a.getAttribute('href'), a.classList.contains('btn--primary')]);

beforeEach(() => {
  localStorage.clear();
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the app, at the end of a sign-up', () => {
  it('on a phone: one main button, to the app’s own address with its steps open; the fleet’s app on examples beside it, in its own money', async () => {
    on({ ua: ANDROID });
    await draw(fleet());
    expect(way()).toBe('here');
    expect(links()).toEqual([
      ['/fleet/?guide=1', true],
      ['/fleet/?practice=manager&country=UG&currency=UGX', false],
    ]);
    expect(host.textContent).toContain(t('home.getApp.title', { app: 'Fleet' }));
    expect(host.textContent).toContain(t('waiting.fleet.says'));
  });

  it('on a phone, for a shop: putting it on the phone comes first, opening it in the browser second', async () => {
    on({ ua: ANDROID });
    await draw(state('pudo', { account: { entityStatus: 'KYC_PENDING' } }));
    expect(links()).toEqual([
      ['/agent/?guide=1', true],
      ['/agent/', false],
    ]);
    expect(host.querySelector('[data-while-waiting]')).toBeNull();
  });

  it('on a computer: a square code for the phone, and opening the app here stays the main button', async () => {
    on({ computer: true });
    await draw(state('mdp', { account: { entityStatus: 'KYC_PENDING' } }));
    expect(way()).toBe('code');
    expect(host.querySelector('svg.qr__svg')?.getAttribute('aria-label')).toBe(t('home.getApp.qr', { app: 'Hub' }));
    expect(links()).toEqual([['/mdp/', true]]);
  });

  it('inside a front page that is on the home screen itself: the address in words, for a page there cannot install another app', async () => {
    on({ ua: ANDROID, installed: true });
    await draw(fleet());
    expect(way()).toBe('address');
    expect(host.textContent).toContain(`${window.location.host}/fleet/`);
    expect(links().map(([href]) => href)).toEqual(['/fleet/?practice=manager&country=UG&currency=UGX']);
  });

  it('nothing where that app is on this phone already, another app’s mark aside; and nothing where a browser cannot install', async () => {
    on({ ua: ANDROID });
    localStorage.setItem('sbg.installed:/agent/', '1');
    await draw(fleet());
    expect(way()).toBe('here');
    await act(async () => render(null, host));
    localStorage.setItem('sbg.installed:/fleet/', '1');
    await draw(fleet());
    expect(way()).toBeNull();
    await act(async () => render(null, host));
    on({});
    await draw(state('driver', { account: { entityStatus: 'ACTIVE' } }));
    expect([way(), links()]).toEqual([null, [['/driver/', true]]]);
  });

  it('somebody coming back to a fleet that waits has its examples too, once under the list; a fleet that is open has none', async () => {
    on({ ua: ANDROID });
    const list = (items: unknown[]) => state('fleet', { step: 'about', fleetSignups: items });
    const row = (status: string) => ({ did: `did:${status}`, companyName: status, status, createdAt: '', country: 'ET', currency: 'ETB' });
    await draw(list([row('ACTIVE'), row('KYC_PENDING'), row('DRAFT')]));
    expect([...host.querySelectorAll('[data-while-waiting]')].map((a) => a.getAttribute('href'))).toEqual(['/fleet/?practice=manager&country=ET&currency=ETB']);
    await act(async () => render(null, host));
    await draw(list([row('ACTIVE')]));
    expect(host.querySelector('[data-while-waiting]')).toBeNull();
  });
});
