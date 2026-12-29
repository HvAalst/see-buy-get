// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { NotificationsApi } from '../../lib/sbg';
import { t } from '../../shared/i18n';
import { onLaunch, resetLaunchForTests } from '../../shared/launch';
import { tap, withText } from '../../shared/taps';
import { forgetPushState } from '../../shared/usePush';
import { NotHeard } from './screens/NotHeard';

/*
 * 2026-12-29 — A LOAD, AND A PHONE THAT STAYS SILENT (the owner: "Build all three"). The app asked for notifications once and never again;
 * a driver who said "Not now" then carried loads with nobody able to ask them anything. On a page: said while a load is theirs, ended
 * in one tap, never while it is still being found out, and nothing where nothing is carried.
 */
const ok = <T,>(data: T) => ({ data, error: null, status: 200 });
const VAPID = 'BGdKs8o8SwKFtZWmRYPEy5j8tccJ2bbBzExTX0xJW2qzb6ft9Rot26iGI9p4u5_5e0jXTskaRLJrNW7p3oIP37U';

function phone(opts: { permission: NotificationPermission; answers?: NotificationPermission; subscribed?: boolean }) {
  const subscription = () => ({ endpoint: 'https://push.example/abc', toJSON: () => ({ endpoint: 'https://push.example/abc', keys: { p256dh: 'p256', auth: 'authsecret' } }), unsubscribe: () => Promise.resolve(true) });
  let sub: unknown = opts.subscribed ? subscription() : null;
  const reg = { scope: 'http://localhost/', active: {}, pushManager: { getSubscription: () => Promise.resolve(sub), subscribe: () => ((sub = subscription()), Promise.resolve(sub)) } };
  const Notif = { permission: opts.permission, requestPermission: () => ((Notif.permission = opts.answers ?? 'granted'), Promise.resolve(Notif.permission)) };
  vi.stubGlobal('Notification', Notif);
  (window as unknown as Record<string, unknown>).PushManager = function PushManager() {};
  (window as unknown as Record<string, unknown>).Notification = Notif;
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { getRegistration: () => Promise.resolve(reg) } });
}

const api = (subscribe: () => unknown = () => ok({ subscribed: true })) =>
  ({ vapidPublicKey: () => Promise.resolve(ok({ key: VAPID })), subscribe: () => Promise.resolve(subscribe()), inbox: () => Promise.resolve(ok({ items: [], unread: 0 })) }) as unknown as NotificationsApi;

const settle = async (ms = 30) => {
  await act(async () => {
    await new Promise((done) => setTimeout(done, ms));
  });
};

describe('a load is theirs and the phone says nothing', () => {
  let host: HTMLElement;
  const mount = async (notifications: NotificationsApi | null, loads = 1) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => render(<NotHeard api={notifications} loads={loads} />, host));
    await settle();
  };
  const line = () => document.querySelector('[data-not-heard]');
  beforeEach(() => {
    forgetPushState();
    resetLaunchForTests();
    localStorage.clear();
    // "Not now" was said to the app's one ask: that is the driver this line is for.
    localStorage.setItem('glos-driver-push-asked', '1');
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    document.body.innerHTML = '';
    delete (window as unknown as Record<string, unknown>).PushManager;
    vi.unstubAllGlobals();
  });

  it('says so, and one tap ends it: the line goes and what came of it is said', async () => {
    phone({ permission: 'default' });
    await mount(api());
    expect(line()?.textContent).toContain(t('driver.notHeard.off'));
    // A fact and not an ask: nothing on it puts it away.
    expect(document.querySelectorAll('[data-not-heard] button')).toHaveLength(1);
    await tap(withText(document, '[data-not-heard] button', t('driver.push.turnOn')));
    await settle();
    expect(line()).toBeNull();
    expect(document.body.textContent).toContain(t('notify.flash.on'));
  });

  it('nothing is carried, or notifications are on: nothing is said', async () => {
    phone({ permission: 'default' });
    await mount(api(), 0);
    expect(document.body.textContent).toBe('');
    await act(async () => render(null, host));
    forgetPushState();
    phone({ permission: 'granted', subscribed: true });
    await mount(api());
    expect(document.body.textContent).toBe('');
  });

  it('asked, and the phone says no: it says that they are blocked, and shows how on this phone', async () => {
    phone({ permission: 'default', answers: 'denied' });
    const opened: string[] = [];
    onLaunch('guide', (v) => opened.push(v));
    await mount(api());
    await tap(withText(document, '[data-not-heard] button', t('driver.push.turnOn')));
    await settle();
    expect(line()?.textContent).toContain(t('driver.notHeard.blocked'));
    await tap(withText(document, '[data-not-heard] button', t('driver.notHeard.how')));
    expect(opened).toEqual(['1']);
  });

  it('a phone that cannot show them is told that, with the guide: an iPhone needs the app on its home screen', async () => {
    delete (window as unknown as Record<string, unknown>).PushManager;
    await mount(api());
    expect(line()?.textContent).toContain(t('driver.notHeard.cannot'));
    expect(withText(document, '[data-not-heard] button', t('driver.notHeard.how'))).toBeTruthy();
  });

  it('allowed already: finished without a word; where that did not work, the line says it', async () => {
    phone({ permission: 'granted' });
    await mount(api());
    await settle(400);
    expect(line()).toBeNull();
    await act(async () => render(null, host));
    forgetPushState();
    phone({ permission: 'granted' });
    let answer: () => void = () => undefined;
    const waits = new Promise<void>((r) => (answer = r));
    await mount({ ...api(), subscribe: () => waits.then(() => ({ data: null, error: { code: 'UNAVAILABLE', message: 'x', status: 503 }, status: 503 })) } as unknown as NotificationsApi);
    await settle(300);
    expect(line(), 'still being finished: not said yet').toBeNull();
    answer();
    await settle();
    expect(line()?.textContent).toContain(t('driver.notHeard.off'));
  });

  it('stands where loads are taken and carried, and not on Home or Earnings', () => {
    const app = readFileSync('src/apps/driver/app.tsx', 'utf8');
    expect(app).toContain("const LOAD_SCREENS: readonly Screen[] = ['route', 'offers', 'board', 'loads'];");
    expect(app).toMatch(/LOAD_SCREENS\.includes\(state\.screen\) \? <NotHeard key=\{state\.screen\} api=\{notifications\} loads=\{state\.claims\.length\} \/>/);
  });
});
