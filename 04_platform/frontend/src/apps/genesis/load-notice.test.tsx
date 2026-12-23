// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { followLink, resetLaunchForTests } from '../../shared/launch';
import { takeOfferPin } from '../../shared/account/PasskeyOffer';
import { withText } from '../../shared/taps';
import type { SbgClient } from '../../lib/sbg';
import { PersonLoadsGroup } from './screens/PersonLoad';
import './english';
import { PERSON, personView, runSendApp, signedIn, standInDoors, standInServer } from './hookHarness';

/*
 * 2026-12-23 — THE LOAD A NOTICE NAMES, in the Send app (`?load=`: later than expected, or when its driver says it comes): My parcels opens
 * with that load first and marked, its driver one tap away — held until they are signed in, as a parcel's link is.
 */
const NOTHING = { sent: [], received: [], freights: [] };

describe('a load’s notice in the Send app', () => {
  let app: Awaited<ReturnType<typeof runSendApp>> | null = null;
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    resetLaunchForTests();
    takeOfferPin();
  });
  afterEach(async () => {
    await app?.stop();
    app = null;
    document.body.innerHTML = '';
  });

  it('opens My parcels at that load, and again when it is tapped again', async () => {
    app = await runSendApp(standInServer({ me: { data: personView() }, myParcels: { data: NOTHING } }), standInDoors(), { signedIn: true });
    await app.act(() => followLink('/send/?load=frt_2&about=road'));
    expect(app.state.screen).toBe('parcels');
    expect(app.state.soughtLoad).toEqual({ id: 'frt_2', seq: 1 });
    await app.act((a) => a.go('send'));
    await app.act(() => followLink('/send/?load=frt_2&about=road'));
    expect(app.state.screen).toBe('parcels');
    expect(app.state.soughtLoad).toEqual({ id: 'frt_2', seq: 2 });
  });

  it('a parcel open over the list is closed for it', async () => {
    app = await runSendApp(standInServer({ me: { data: personView() }, myParcels: { data: NOTHING }, parcel: { data: { parcelId: 'PUD-9', status: 'On_Bus' } } }), standInDoors(), { signedIn: true });
    await app.act(() => followLink('/send/?parcel=PUD-9'));
    expect(app.state.openParcelId).toBe('PUD-9');
    await app.act(() => followLink('/send/?load=frt_2'));
    expect(app.state.openParcelId).toBeNull();
    expect(app.state.soughtLoad?.id).toBe('frt_2');
  });

  it('signed out, it waits, and opens once they are in', async () => {
    app = await runSendApp(standInServer({ me: { data: personView() }, myParcels: { data: NOTHING } }), standInDoors({ 'POST /v1/sbg/identity/login': { data: signedIn() } }));
    await app.act(() => followLink('/send/?load=frt_2'));
    expect(app.state.soughtLoad).toBeNull();
    await app.act((a) => a.setAuthPhone(PERSON.phone));
    await app.act((a) => a.setAuthPin('13570'));
    await app.act((a) => a.submitLogin());
    expect(app.state.screen).toBe('parcels');
    expect(app.state.soughtLoad?.id).toBe('frt_2');
  });

  it('that load stands first, marked in words, its driver one tap away; each load says where it stands', async () => {
    const row = (id: string, over: Record<string, unknown>) => ({ freightId: id, code: `FRT-${id}`, description: 'Tools', destLabel: 'Entebbe', ...over });
    const items = [
      row('1', { status: 'delivered' }),
      row('2', { status: 'in_transit', canMessage: true, late: { expectedAt: '2026-12-22T09:00:00.000Z', late: true, asked: true } }),
      row('3', { status: 'cancelled' }),
      row('4', { status: 'in_transit', arrival: { expectedAt: '2026-12-22T09:00:00.000Z' } }),
    ];
    const sbg = { request: (fn: (c: unknown) => unknown) => fn({ GET: async (path: string) => ({ data: path === '/v1/sbg/dispatch/posted' ? { items } : {}, error: null }), POST: async () => ({ data: {}, error: null }) }) } as unknown as SbgClient;
    const host = document.createElement('div');
    document.body.appendChild(host);
    const seen = vi.fn();
    Element.prototype.scrollIntoView = seen;
    await act(async () => render(<PersonLoadsGroup client={sbg} upload={async () => 'm'} sought={{ id: '2', seq: 1 }} />, host));
    await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
    const cards = [...host.querySelectorAll('.card')];
    expect(cards.map((c) => c.getAttribute('aria-label'))).toEqual(['FRT-2 · Tools', 'FRT-1 · Tools', 'FRT-3 · Tools', 'FRT-4 · Tools']);
    expect(cards.map((c) => c.textContent!.includes(t('common.thisOne')))).toEqual([true, false, false, false]);
    expect(seen).toHaveBeenCalledTimes(1);
    expect(withText(cards[0], 'button', t('common.load.message.driver'))).toBeTruthy();
    // A load delivered or called off no longer says a driver has it.
    expect(cards.map((c) => c.querySelector('.pill:not(:has(.pill__dot))')?.textContent ?? c.querySelectorAll('.pill')[1]?.textContent)).toEqual([t('send.load.taken'), t('send.load.delivered'), t('send.load.calledOff'), t('send.load.taken')]);
    // On its way and not late: when it is expected.
    expect(cards[3].textContent).toMatch(/Expected about/);
    await act(async () => render(null, host));
  });
});
