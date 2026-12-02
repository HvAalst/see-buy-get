// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { NotificationsApi } from '../lib/sbg';
import { t } from './i18n';
import { tap, withText } from './taps';
import { PushPrompt } from './ui/PushPrompt';
import { forgetPushState, usePush } from './usePush';
import { disablePush, finishQuietly, getPushState, leaveDevice, turnedOffHere } from './push';
import { NotificationBell } from './ui';

/*
 * 2026-12-01 — "TURN ON NOTIFICATIONS" KEPT COMING BACK (the owner: "check why the 'turn on notifications' btn keeps
 * returning after the notifications are turned on … it seems like that turning it on hasn't happened yet").
 *
 * Three ways it came back, each held here on a page: the permission was given in ANOTHER of the apps (it is the site's;
 * the subscription is each app's own); the bell and the card each kept their own answer; and the state was read once,
 * before this app's worker was up.
 */
const ok = <T,>(data: T) => ({ data, error: null, status: 200 });
const VAPID = 'BGdKs8o8SwKFtZWmRYPEy5j8tccJ2bbBzExTX0xJW2qzb6ft9Rot26iGI9p4u5_5e0jXTskaRLJrNW7p3oIP37U';

function phone(opts: { permission: NotificationPermission; subscribed?: boolean; workerAfterMs?: number }) {
  let sub: unknown = opts.subscribed ? subscription() : null;
  function subscription() {
    return {
      endpoint: 'https://push.example/abc',
      toJSON: () => ({ endpoint: 'https://push.example/abc', keys: { p256dh: 'p256', auth: 'authsecret' } }),
      unsubscribe: () => ((sub = null), Promise.resolve(true)),
    };
  }
  const reg = {
    scope: 'http://localhost/',
    active: {},
    pushManager: { getSubscription: () => Promise.resolve(sub), subscribe: () => ((sub = subscription()), Promise.resolve(sub)) },
  };
  const started = Date.now();
  const Notif = { permission: opts.permission, requestPermission: () => ((Notif.permission = 'granted'), Promise.resolve('granted' as NotificationPermission)) };
  vi.stubGlobal('Notification', Notif);
  (window as unknown as Record<string, unknown>).PushManager = function PushManager() {};
  (window as unknown as Record<string, unknown>).Notification = Notif;
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { getRegistration: () => Promise.resolve(Date.now() - started >= (opts.workerAfterMs ?? 0) ? reg : undefined) },
  });
}

function api() {
  const calls = { subscribe: 0, unsubscribe: 0 };
  const notifications = {
    vapidPublicKey: () => Promise.resolve(ok({ key: VAPID })),
    subscribe: () => ((calls.subscribe += 1), Promise.resolve(ok({ subscribed: true }))),
    unsubscribe: () => ((calls.unsubscribe += 1), Promise.resolve(ok({ unsubscribed: true }))),
    test: () => Promise.resolve(ok({ sent: 1 })),
    inbox: () => Promise.resolve(ok({ items: [], unread: 0 })),
    markRead: () => Promise.resolve(ok({ ok: true })),
    markAllRead: () => Promise.resolve(ok({ ok: true })),
  } as unknown as NotificationsApi;
  return { notifications, calls };
}

/** A second place that shows the answer, as the bell does. */
function Bell({ notifications }: { notifications: NotificationsApi }) {
  const push = usePush(notifications);
  return (
    <p id="bell" data-state={push.state}>
      <button type="button" id="off" onClick={() => void push.disable()}>off</button>
    </p>
  );
}

const settle = async (ms = 30) => {
  await act(async () => {
    await new Promise((done) => setTimeout(done, ms));
  });
};

describe('the card that asks for notifications', () => {
  let host: HTMLElement;
  const mount = async (notifications: NotificationsApi) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(
        <>
          <PushPrompt api={notifications} title="Be told" reason="A parcel is waiting" turnOn={t('notify.push.turnOn')} notNow="Not now" storageKey="test-push-asked" />
          <Bell notifications={notifications} />
        </>,
        host,
      );
    });
    await settle();
  };
  const card = () => document.querySelector('.pushask');
  const bell = () => document.querySelector('#bell')?.getAttribute('data-state');

  beforeEach(() => {
    forgetPushState();
    localStorage.clear();
  });
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  it('asks a phone that has never been asked; turned on there, it is gone — and the bell knows at once', async () => {
    phone({ permission: 'default' });
    const { notifications, calls } = api();
    await mount(notifications);
    expect(card()).not.toBeNull();
    expect(bell()).toBe('prompt');
    await tap(withText(document, '.pushask button', t('notify.push.turnOn')));
    await settle();
    // The server is told (and told this phone's language again by each place that shows the state: the same call).
    expect(calls.subscribe).toBeGreaterThanOrEqual(1);
    expect(card()).toBeNull();
    expect(bell()).toBe('on');
  });

  it('on already: nothing asks', async () => {
    phone({ permission: 'granted', subscribed: true });
    const { notifications } = api();
    await mount(notifications);
    expect(bell()).toBe('on');
    expect(card()).toBeNull();
  });

  it('a phone that said yes in another of the apps is not asked again: this app’s part is finished without a question', async () => {
    phone({ permission: 'granted', subscribed: false });
    const { notifications, calls } = api();
    await mount(notifications);
    expect(card(), 'the card asked a phone that had already said yes').toBeNull();
    // Finished a moment later, with no question — and the card never showed in between.
    await settle(400);
    expect(card()).toBeNull();
    expect(calls.subscribe).toBeGreaterThanOrEqual(1);
    expect(bell()).toBe('on');
  });

  it('turned off on this phone by the person: it stays off, and the card does not come back to ask', async () => {
    phone({ permission: 'granted', subscribed: true });
    const { notifications, calls } = api();
    await mount(notifications);
    await tap(document.querySelector('#off'));
    await settle();
    expect(calls.unsubscribe).toBe(1);
    expect(turnedOffHere()).toBe(true);
    expect(bell()).toBe('prompt');
    expect(card()).toBeNull();
    // Opened again: nothing is finished behind their back.
    forgetPushState();
    expect(await finishQuietly(notifications)).toBeNull();
    expect(calls.subscribe).toBe(0);
  });

  it('a phone that blocked them is never shown the card', async () => {
    phone({ permission: 'denied' });
    const { notifications } = api();
    await mount(notifications);
    expect(card()).toBeNull();
    expect(bell()).toBe('denied');
  });
});

describe('a business’s bell: the inbox is shared, the phone is the person’s own (2026-12-02)', () => {
  let host: HTMLElement;
  beforeEach(() => {
    forgetPushState();
    localStorage.clear();
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });
  const open = async (shared: { canMark: boolean; whose?: 'business' | 'partner' }, notifications: NotificationsApi) => {
    await act(async () => render(<NotificationBell api={notifications} shared={shared} />, host));
    await settle();
    await tap(host.querySelector('.nbell button'));
    await settle();
  };

  it('offers “Turn on notifications” under the business’s inbox, to a viewer too, and turning it on tells the server', async () => {
    phone({ permission: 'default' });
    const { notifications, calls } = api();
    await open({ canMark: false }, notifications);
    expect(document.body.textContent).toContain(t('notify.sharedBusinessViewer'));
    const button = withText(document, 'button', t('notify.push.turnOn'));
    expect(button).toBeTruthy();
    await tap(button);
    await settle();
    expect(calls.subscribe).toBe(1);
    expect(document.body.textContent).toContain(t('notify.push.on'));
  });

  it('a partner company’s bell offers it too, under the line that says the inbox is the company’s', async () => {
    phone({ permission: 'default' });
    const { notifications, calls } = api();
    await open({ canMark: true, whose: 'partner' }, notifications);
    expect(document.body.textContent).toContain(t('notify.sharedPartner'));
    await tap(withText(document, 'button', t('notify.push.turnOn')));
    await settle();
    expect(calls.subscribe).toBe(1);
  });

  it('signed out, the phone is taken off the business on the server — and nothing is turned off: the next sign-in finishes quietly', async () => {
    phone({ permission: 'granted', subscribed: true });
    const { notifications, calls } = api();
    await leaveDevice(notifications);
    expect(calls.unsubscribe).toBe(1);
    expect(turnedOffHere()).toBe(false);
    expect(await getPushState()).toBe('on');
    expect((await finishQuietly(notifications))?.ok).toBe(true);
    expect(calls.subscribe).toBe(1);
  });

  it('a phone with nothing enrolled, or a server that cannot be reached, is left quietly', async () => {
    phone({ permission: 'granted' });
    const none = api();
    await leaveDevice(none.notifications);
    expect(none.calls.unsubscribe).toBe(0);
    phone({ permission: 'granted', subscribed: true });
    const down = { ...api().notifications, unsubscribe: () => Promise.reject(new Error('offline')) } as unknown as NotificationsApi;
    await expect(leaveDevice(down)).resolves.toBeUndefined();
  });

  it('the Business app hands the phone back when its person signs out or goes back to their list', () => {
    const app = readFileSync('src/apps/business/useBusinessApp.ts', 'utf8').replace(/\r\n/g, '\n');
    expect(app.split('if (businessOpen) void leaveDevice(biz.current.notifications);').length).toBe(3);
    expect(app.indexOf('void leaveDevice(biz.current.notifications);\n      clearSessions();')).toBeGreaterThan(0);
    expect(app.indexOf('void leaveDevice(biz.current.notifications);\n      clearBusinessSession();')).toBeGreaterThan(0);
  });
});

describe('where this phone stands', () => {
  beforeEach(() => {
    forgetPushState();
    localStorage.clear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('allowed already: this app’s worker is waited for before the answer is "not on"', async () => {
    phone({ permission: 'granted', subscribed: true, workerAfterMs: 400 });
    expect(await getPushState()).toBe('on');
  });

  it('never asked: answered at once, no waiting for a worker', async () => {
    phone({ permission: 'default', workerAfterMs: 60_000 });
    const started = Date.now();
    expect(await getPushState()).toBe('prompt');
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('asked for again after a turn-off, the turn-off no longer stands', async () => {
    phone({ permission: 'granted', subscribed: true });
    const { notifications } = api();
    await disablePush(notifications);
    expect(turnedOffHere()).toBe(true);
    const { enablePush } = await import('./push');
    expect((await enablePush(notifications)).ok).toBe(true);
    expect(turnedOffHere()).toBe(false);
  });
});
