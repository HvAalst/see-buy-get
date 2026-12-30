// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { SETTINGS_PAGES } from '../../shared/launch';
import { tap, withText } from '../../shared/taps';
import './english';
import { firstDayWaits, setFirstDay } from './firstDay';
import { FirstDaySheet } from './screens/FirstDaySheet';
import { FirstDays } from './screens/HomeScreen';

/*
 * 2026-12-30 — WHAT COMES AFTER AN OFFICE'S INVITATION: the app on the phone, a first day practised, and — once they drive — an email address,
 * which is no longer asked before they may start.
 */
const phone = vi.hoisted(() => ({ offer: true, platform: 'android' as 'android' | 'ios', canPrompt: true, install: vi.fn(async () => 'accepted' as const) }));
vi.mock('../../shared/install', async (real) => ({ ...(await real<typeof import('../../shared/install')>()), useInstall: () => phone }));

let host: HTMLElement;
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const words = () => document.body.textContent ?? '';
const state = (over: Record<string, unknown> = {}) =>
  ({
    session: { active: false, currency: 'ETB' },
    driver: { did: 'did:d:1', displayName: 'Amina', managerDid: 'did:f:1', badgeId: 'B-1', workCountry: 'ET', appStart: { signedInAt: '2026-12-30T10:00:00.000Z' } },
    ...over,
  }) as never;

beforeEach(() => {
  Object.assign(phone, { offer: true, platform: 'android', canPrompt: true });
  phone.install.mockClear();
  localStorage.clear();
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
});

describe('the first time signed in', () => {
  const sheet = async () => {
    const onClose = vi.fn();
    await act(async () => render(<FirstDaySheet state={state()} onClose={onClose} />, host));
    await settle();
    return onClose;
  };

  it('puts the app on the phone first, in one tap where the phone lets it, then offers a day to practise', async () => {
    await sheet();
    expect(words()).toContain(t('driver.firstDay.installTitle'));
    await tap(withText(document, 'button', t('install.now')));
    await settle();
    expect(phone.install).toHaveBeenCalledTimes(1);
    expect(words()).toContain(t('driver.firstDay.practiseTitle', { name: 'Amina' }));
  });

  it('says on an iPhone that the number and the PIN are asked once more there', async () => {
    Object.assign(phone, { platform: 'ios', canPrompt: false });
    await sheet();
    expect(words()).toContain(t('driver.firstDay.iphone'));
    await tap(withText(document, 'button', t('common.next')));
    expect(words()).toContain(t('driver.firstDay.practise'));
  });

  it('goes straight to the practice where the app is on the phone already, and into the app with one tap', async () => {
    phone.offer = false;
    const onClose = await sheet();
    expect(words()).not.toContain(t('driver.firstDay.installTitle'));
    await tap(withText(document, 'button', t('driver.firstDay.later')));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('waits on the phone until it was seen: the app opened anew from the home screen still shows it', () => {
    expect(firstDayWaits()).toBe(false);
    setFirstDay(true);
    expect(firstDayWaits()).toBe(true);
    setFirstDay(false);
    expect(firstDayWaits()).toBe(false);
  });
});

describe('the start screen of a fleet’s new driver', () => {
  const home = async (over: Record<string, unknown>, noEmail?: boolean) => {
    await act(async () => render(<FirstDays state={state(over)} noEmail={noEmail} />, host));
    await settle();
  };
  const driver = (over: Record<string, unknown>) => ({ driver: { did: 'did:d:1', displayName: 'Amina', managerDid: 'did:f:1', badgeId: 'B-1', workCountry: 'ET', appStart: { signedInAt: 'x' }, ...over } });

  it('offers the practice until the first shift, and after it an email address where there is none; each can be put away', async () => {
    await home(driver({}));
    expect(words()).toContain(t('driver.firstDay.practise'));
    expect(words()).not.toContain(t('driver.firstDay.emailAdd'));

    await home(driver({ appStart: { signedInAt: 'x', shiftAt: 'y' } }), true);
    expect(words()).not.toContain(t('driver.firstDay.practise'));
    expect(words()).toContain(t('driver.firstDay.emailAdd'));
    expect(SETTINGS_PAGES).toContain('email');

    await home(driver({ appStart: { signedInAt: 'x', shiftAt: 'y' } }), false);
    expect(words()).not.toContain(t('driver.firstDay.emailAdd'));
  });

  it('says neither to a driver on their own, nor to one who drove before this was kept', async () => {
    await home(driver({ managerDid: undefined }), true);
    expect(words()).not.toContain(t('driver.firstDay.practise'));
    await home(driver({ appStart: undefined }), true);
    expect(words()).not.toContain(t('driver.firstDay.practise'));
    expect(words()).not.toContain(t('driver.firstDay.emailAdd'));
  });
});
