// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { turnedOffHere } from '../../shared/push';
import { tap, withText } from '../../shared/taps';
import { forgetPushState } from '../../shared/usePush';
import { staffNoticesApi, thisComputersZone, type StaffNoticeSettings, type TowerClient } from './api';
import { settle, standInServer, type Answer } from './hookHarness';
import { NoticesPanel } from './screens/StaffSettings';
import type { TowerActions } from './useTowerApp';

/*
 * 2026-12-05 — A MEMBER OF STAFF'S NOTICES, TAPPED THROUGH (the owner: "We need notification of staff when they do not have
 * their console open. One way to do it is to install it on desktop and send push notices"): turned on for this computer,
 * with its clock; a test; turned off here and on the server; off duty; quiet hours, both times or neither; their clock put
 * to this computer's; a refusal said in the server's words; and the console installed where the browser offers it.
 */
const SETTINGS = 'GET /v1/sbg/operators/me/notices/settings';
const SAVE = 'PUT /v1/sbg/operators/me/notices/settings';
const SUBSCRIBE = 'POST /v1/sbg/operators/me/notices/subscribe';
const UNSUBSCRIBE = 'DELETE /v1/sbg/operators/me/notices/subscribe';
const TEST = 'POST /v1/sbg/operators/me/notices/test';
const VAPID = 'BGdKs8o8SwKFtZWmRYPEy5j8tccJ2bbBzExTX0xJW2qzb6ft9Rot26iGI9p4u5_5e0jXTskaRLJrNW7p3oIP37U';
const HERE = thisComputersZone();
// A clock that is not this computer's, whichever this computer's is.
const ELSEWHERE = HERE === 'Pacific/Chatham' ? 'Atlantic/Azores' : 'Pacific/Chatham';

/** The server's record of their say, kept as the server keeps it: what is left out stays, an empty time clears. */
function theServer(start: Partial<StaffNoticeSettings> = {}) {
  const kept: StaffNoticeSettings = { offDuty: false, zone: ELSEWHERE, devices: 0, ...start };
  const answers: Record<string, Answer> = {
    'GET /v1/sbg/notifications/vapid-public-key': { data: { key: VAPID } },
    [SETTINGS]: () => ({ data: { ...kept } }),
    [SAVE]: (body: Partial<StaffNoticeSettings>) => {
      if (body.offDuty !== undefined) kept.offDuty = body.offDuty;
      if (body.zone) kept.zone = body.zone;
      for (const k of ['quietFrom', 'quietTo'] as const) {
        if (body[k] === undefined) continue;
        if (body[k]) kept[k] = body[k];
        else delete kept[k];
      }
      return { data: { ...kept } };
    },
    [SUBSCRIBE]: () => ((kept.devices = 1), {}),
    [UNSUBSCRIBE]: () => ((kept.devices = 0), {}),
    [TEST]: () => ({ data: { sent: kept.devices } }),
  };
  return { kept, answers };
}

/** A computer with the console's worker up: notifications not yet asked, allowed, or blocked in the browser. */
function aComputer(permission: NotificationPermission = 'default') {
  const now = { permission, subscribed: false };
  const sub = {
    endpoint: 'https://push.example/desk',
    toJSON: () => ({ endpoint: 'https://push.example/desk', keys: { p256dh: 'p256', auth: 'authsecret' } }),
    unsubscribe: vi.fn(async () => ((now.subscribed = false), true)),
  };
  const reg = {
    scope: 'http://localhost/',
    active: {},
    pushManager: {
      getSubscription: async () => (now.subscribed ? sub : null),
      subscribe: async () => ((now.subscribed = true), sub),
    },
  };
  const Notif = {
    get permission() {
      return now.permission;
    },
    // The browser asks the person; here, they say yes — unless they blocked it before.
    requestPermission: vi.fn(async () => (now.permission === 'default' ? (now.permission = 'granted') : now.permission)),
  };
  vi.stubGlobal('Notification', Notif);
  (window as unknown as Record<string, unknown>).Notification = Notif;
  (window as unknown as Record<string, unknown>).PushManager = function PushManager() {};
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { getRegistration: async () => reg } });
  return { now, sub, Notif };
}

async function until(pred: () => boolean): Promise<void> {
  for (let i = 0; i < 60 && !pred(); i += 1) await settle();
  expect(pred()).toBe(true);
}

describe('a member of staff’s notices, in their Settings', () => {
  let host: HTMLElement;
  beforeEach(() => {
    // Nothing else is ever reached from here.
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    forgetPushState();
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.unstubAllGlobals();
    localStorage.clear();
    forgetPushState();
    delete (navigator as unknown as Record<string, unknown>).serviceWorker;
    delete (window as unknown as Record<string, unknown>).PushManager;
    delete (window as unknown as Record<string, unknown>).Notification;
  });

  const open = async (answers: Record<string, Answer>) => {
    const server = standInServer(answers);
    const client = server.make() as unknown as TowerClient;
    const notices = staffNoticesApi(client);
    const actions = { client: () => client, notices: () => notices } as unknown as TowerActions;
    await act(async () => render(<NoticesPanel actions={actions} />, host));
    await settle();
    return server;
  };
  const text = () => host.textContent ?? '';
  const button = (key: Parameters<typeof t>[0], vars?: Record<string, string | number>) => withText(host, 'button', t(key, vars)) as HTMLButtonElement | undefined;
  const field = (key: Parameters<typeof t>[0]) => withText(host, '.cfield__label', t(key))?.closest('label')?.querySelector('input') as HTMLInputElement | null | undefined;
  const offDuty = () => withText(host, 'label.cfield--check span', t('tower.notices.offDuty'))?.closest('label')?.querySelector('input') as HTMLInputElement | null | undefined;
  const typeInto = async (el: HTMLInputElement | null | undefined, value: string) => {
    if (!el) throw new Error('no field to type into');
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  it('turned on for this computer, with its clock; a test sent; turned off here and on the server, and it stays off', async () => {
    const pc = aComputer('default');
    const { answers } = theServer();
    const server = await open(answers);
    expect(text()).toContain(t('tower.notices.off'));
    expect(text()).toContain(t('tower.notices.noDevices'));
    expect(button('tower.notices.test')).toBeUndefined();

    await tap(button('tower.notices.turnOn'));
    await until(() => text().includes(t('tower.notices.devices', { n: 1 })));
    expect(pc.Notif.requestPermission).toHaveBeenCalledTimes(1);
    // With this computer's clock, every time it is given: quiet hours and the morning go by the clock they work by.
    const given = server.called(SUBSCRIBE);
    expect(given.length).toBeGreaterThanOrEqual(1);
    for (const [body] of given) expect(body).toEqual({ endpoint: pc.sub.endpoint, keys: { p256dh: 'p256', auth: 'authsecret' }, zone: HERE });
    expect(text()).toContain(t('tower.notices.on'));
    expect(text()).toContain(t('notify.flash.on'));
    expect(button('tower.notices.turnOn')).toBeUndefined();

    await tap(button('tower.notices.test'));
    await until(() => text().includes(t('notify.flash.sent')));
    expect(server.called(TEST)).toHaveLength(1);

    const subscribedBefore = server.called(SUBSCRIBE).length;
    await tap(button('tower.notices.turnOff'));
    await until(() => text().includes(t('notify.flash.off')));
    expect(pc.sub.unsubscribe).toHaveBeenCalledTimes(1);
    expect(server.called(UNSUBSCRIBE)).toEqual([[{ endpoint: pc.sub.endpoint }]]);
    await until(() => text().includes(t('tower.notices.noDevices')));
    expect(text()).toContain(t('tower.notices.off'));
    expect(button('tower.notices.turnOn')).toBeDefined();
    // Turned off by them: remembered here, and nothing turns it back on by itself although the browser still allows it.
    expect(turnedOffHere()).toBe(true);
    await settle();
    expect(server.called(SUBSCRIBE)).toHaveLength(subscribedBefore);
  });

  it('a browser that cannot show notices says so, and blocked in the browser it says where to allow them — no button that cannot work', async () => {
    const { answers } = theServer();
    await open(answers);
    // What is told and when, the half hour and the email, and that notices need the browser running: said whatever the browser.
    expect(text()).toContain(t('tower.notices.lede'));
    expect(text()).toContain(t('tower.notices.escalate'));
    expect(text()).toContain(t('tower.notices.browser'));
    expect(text()).toContain(t('notify.push.unsupported'));
    expect(button('tower.notices.turnOn')).toBeUndefined();
    // Off duty and quiet hours are theirs all the same: they decide what the morning and the escalation mail do.
    expect(offDuty()).toBeTruthy();
    await act(async () => render(null, host));
    forgetPushState();

    aComputer('denied');
    await open(theServer().answers);
    expect(text()).toContain(t('notify.push.blocked.detail'));
    expect(button('tower.notices.turnOn')).toBeUndefined();
  });

  it('off duty: kept at once, and said', async () => {
    const { answers, kept } = theServer();
    const server = await open(answers);
    expect(offDuty()?.checked).toBe(false);
    await act(async () => {
      offDuty()!.click();
    });
    await until(() => text().includes(t('tower.notices.saved')));
    expect(server.called(SAVE)).toEqual([[{ offDuty: true }]]);
    expect(kept.offDuty).toBe(true);
    expect(offDuty()?.checked).toBe(true);
  });

  it('quiet hours: both times or neither, and cleared in one tap', async () => {
    const { answers } = theServer();
    const server = await open(answers);
    // Nothing typed, nothing to keep.
    expect(button('tower.notices.quietSave')?.disabled).toBe(true);
    await typeInto(field('tower.notices.quietFrom'), '22:00');
    expect(button('tower.notices.quietSave')?.disabled).toBe(true);
    expect(text()).toContain(t('tower.notices.quietBoth'));
    await tap(button('tower.notices.quietSave'));
    expect(server.called(SAVE)).toEqual([]);

    await typeInto(field('tower.notices.quietTo'), '06:30');
    expect(text()).not.toContain(t('tower.notices.quietBoth'));
    await tap(button('tower.notices.quietSave'));
    await until(() => text().includes(t('tower.notices.saved')));
    expect(server.called(SAVE)).toEqual([[{ quietFrom: '22:00', quietTo: '06:30' }]]);
    // Kept as typed: nothing left to keep until they change it.
    expect(button('tower.notices.quietSave')?.disabled).toBe(true);

    await tap(button('tower.notices.quietClear'));
    await until(() => button('tower.notices.quietClear') === undefined);
    expect(server.called(SAVE)).toEqual([[{ quietFrom: '22:00', quietTo: '06:30' }], [{ quietFrom: '', quietTo: '' }]]);
    expect(field('tower.notices.quietFrom')?.value).toBe('');
    expect(field('tower.notices.quietTo')?.value).toBe('');
  });

  it('their clock: said, and put to this computer’s in one tap', async () => {
    // This computer's clock is the browser's own time zone, never a stand-in.
    expect(HERE).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
    const { answers } = theServer();
    const server = await open(answers);
    expect(text()).toContain(t('tower.notices.zone', { zone: ELSEWHERE }));
    await tap(button('tower.notices.useHere', { zone: HERE }));
    await until(() => text().includes(t('tower.notices.zone', { zone: HERE })));
    expect(server.called(SAVE)).toEqual([[{ zone: HERE }]]);
    // On this computer's clock already: nothing to put it to.
    expect(button('tower.notices.useHere', { zone: HERE })).toBeUndefined();
  });

  it('a refusal is said in the server’s own words, and nothing is said as kept', async () => {
    const { answers } = theServer();
    answers[SAVE] = { error: { status: 400, title: 'Not kept', detail: 'Those hours could not be kept.' } as never };
    await open(answers);
    await act(async () => {
      offDuty()!.click();
    });
    await until(() => text().includes('Those hours could not be kept.'));
    expect(text()).not.toContain(t('tower.notices.saved'));
  });

  it('the console installed where the browser offers it, and said once it is', async () => {
    await open(theServer().answers);
    // A browser that has not offered it: how to, by hand.
    expect(text()).toContain(t('tower.notices.installHow'));
    expect(button('tower.notices.install')).toBeUndefined();

    const prompt = vi.fn(async () => undefined);
    const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt, userChoice: Promise.resolve({ outcome: 'accepted' as const }) });
    await act(async () => void window.dispatchEvent(offer));
    await tap(button('tower.notices.install'));
    await until(() => text().includes(t('tower.notices.installed')));
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(button('tower.notices.install')).toBeUndefined();
    expect(text()).not.toContain(t('tower.notices.installHow'));
  });

  it('opened as the installed console, it says so', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(display-mode: standalone)' }));
    await open(theServer().answers);
    expect(text()).toContain(t('tower.notices.installed'));
    expect(text()).not.toContain(t('tower.notices.installHow'));
  });

  it('stands first in a member of staff’s Settings, above how they sign in', () => {
    const src = readFileSync(join(__dirname, 'screens', 'StaffSettings.tsx'), 'utf8').replace(/\r\n/g, '\n');
    expect(src).toMatch(/<NoticesPanel actions=\{actions\} \/>\s*<TwoStepPanel state=\{state\} actions=\{actions\} \/>/);
  });
});
