// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgError } from '../../lib/sbg';
import { t } from '../../shared/i18n';
import { SharedInView } from '../../shared/conversation/SharedIn';
import { tap, withText } from '../../shared/taps';
import './english';
import { onShift, runDriverApp, standInPhone, standInServer } from './hookHarness';
import { TripForOffice } from './screens/TripForOffice';
import type { DriverActions, DriverState } from './useDriverApp';

/*
 * 2026-12-26 — THE TRIP, FOLLOWED BY THE OFFICE IN GOOGLE MAPS (the owner: "Maybe we can derive it from Google maps with the driver permission"):
 * the driver is told their office sees where they are, hands over the link of a trip with one tap, and takes it back with one.
 */
const LINK = 'https://maps.app.goo.gl/kqXyZ123';
let host: HTMLElement;
beforeEach(() => {
  localStorage.clear();
  host = document.createElement('div');
  document.body.append(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
  delete (navigator as unknown as { clipboard?: unknown }).clipboard;
});
const copied = (text: string | null) =>
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText: async () => (text === null ? Promise.reject(new Error('refused')) : text) } });
const draw = async (over: { officeSees?: boolean; trip?: { url: string; at: string } } = {}, share: (url?: string) => Promise<SbgError | null> = async () => null) => {
  const shareTrip = vi.fn(share);
  const state = { busy: null, driver: { fleetName: 'Tumaini Haulage' }, session: { officeSees: over.officeSees ?? true, assignment: { tripLink: over.trip } } } as unknown as DriverState;
  await act(async () => render(<TripForOffice state={state} actions={{ shareTrip } as unknown as DriverActions} />, host));
  return shareTrip;
};
const words = () => document.body.textContent ?? '';
const sheet = () => document.body.querySelector('[data-trip-sheet]');
const button = (key: Parameters<typeof t>[0]) => withText(document.body, 'button', t(key));

describe('what the driver is told, and gives', () => {
  it('says the office sees where they are — and nothing at all where it does not', async () => {
    await draw();
    expect(words()).toContain(t('driver.trip.sees', { office: 'Tumaini Haulage' }));
    await draw({ officeSees: false });
    expect(words()).toBe('');
  });

  it('one tap pastes the link copied in Google Maps, words around it and all, and gives it', async () => {
    copied(`I'm on my way to Jinja. See my trip: ${LINK}`);
    const share = await draw();
    await tap(button('driver.trip.open'));
    expect(sheet()!.textContent).toContain(t('driver.trip.why', { office: 'Tumaini Haulage' }));
    await tap(button('driver.trip.paste'));
    expect(share).toHaveBeenCalledWith(LINK);
    expect(sheet()).toBeNull();
  });

  it('what was copied is something else: said, nothing sent, and the sheet stays', async () => {
    copied('0712 000 000');
    const share = await draw();
    await tap(button('driver.trip.open'));
    await tap(button('driver.trip.paste'));
    expect(share).not.toHaveBeenCalled();
    expect(sheet()!.textContent).toContain(t('driver.trip.notALink'));
  });

  it('a phone that lets nothing be pasted: typed into the box; and what our server refuses is said there', async () => {
    copied(null);
    const refused = { code: 'NOT_COUPLED', status: 409, title: 'Not now', detail: 'Start your shift first.', retryable: false } as SbgError;
    const share = await draw({}, async () => refused);
    await tap(button('driver.trip.open'));
    await tap(button('driver.trip.paste'));
    expect(share).not.toHaveBeenCalled();
    const box = document.getElementById('trip-link') as HTMLInputElement;
    await act(async () => {
      box.value = LINK;
      box.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await tap(button('driver.trip.send'));
    expect(share).toHaveBeenCalledWith(LINK);
    expect(sheet()!.textContent).toContain('Start your shift first.');
  });

  it('given: said since when, and taken back with one tap', async () => {
    const share = await draw({ trip: { url: LINK, at: '2026-12-26T09:00:00.000Z' } });
    expect(words()).toContain(t('driver.trip.follows', { office: 'Tumaini Haulage', time: '' }).replace(/\.$/, '').trim().slice(0, 30));
    expect(button('driver.trip.open')).toBeFalsy();
    await tap(button('driver.trip.stop'));
    expect(share).toHaveBeenCalledWith();
  });

  it('not taken back, for want of a signal: said, since the office still has it', async () => {
    await draw({ trip: { url: LINK, at: '2026-12-26T09:00:00.000Z' } }, async () => ({ code: 'NETWORK', status: 0, title: 'x', detail: 'x', retryable: true }) as SbgError);
    await tap(button('driver.trip.stop'));
    expect(host.querySelector('[role="alert"]')).not.toBeNull();
    expect(button('common.retry')).toBeTruthy();
  });
});

describe('the app’s own hook', () => {
  it('the link goes to our server and is on the shift at once; taken back, it is gone', async () => {
    standInPhone();
    const trip = { url: LINK, at: '2026-12-26T09:00:00.000Z' };
    const server = standInServer(onShift({ shareTrip: ((_did: string, url?: string) => ({ data: url ? { trip } : {} })) as never }));
    const app = await runDriverApp(server);
    await app.act((a) => a.shareTrip(LINK));
    expect(server.called('shareTrip')).toEqual([[app.did, LINK]]);
    expect(app.state.session.assignment?.tripLink).toEqual(trip);
    await app.act((a) => a.shareTrip());
    expect(app.state.session.assignment?.tripLink).toBeUndefined();
    await app.stop();
  });
});

describe('shared to the app from Google Maps', () => {
  const none = () => undefined;
  const view = (onTrip?: () => void) =>
    act(async () => render(<SharedInView {...({ app: 'driver', link: LINK, message: LINK, editing: false, threads: [], loadError: null, busy: null, results: {}, last: null, copied: null, onPlace: none, onTrip, onEdit: none, onStartEditing: none, onPick: none, onCopy: none, onRetry: none, onOpenChat: none, onClose: none } as Parameters<typeof SharedInView>[0])} />, host));

  it('a place for a road, or their trip for the office — the second only where an office sees it', async () => {
    const onTrip = vi.fn();
    await view(onTrip);
    await tap(button('sharedIn.place.trip'));
    expect(onTrip).toHaveBeenCalledTimes(1);
    await view();
    expect(button('sharedIn.place.trip')).toBeFalsy();
  });
});
