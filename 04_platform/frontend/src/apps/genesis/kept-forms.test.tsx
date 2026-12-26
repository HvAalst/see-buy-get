// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgClient } from '../../lib/sbg';
import { t } from '../../shared/i18n';
import { formsHere } from '../../shared/keptForm';
import { tap, withText } from '../../shared/taps';
import './english';
import { SHOP_A, SHOP_B, personView, runSendApp, settle, standInDoors, standInServer, wizardDoors } from './hookHarness';
import { LoadPostScreen } from './screens/PersonLoad';
import type { SendActions, SendState } from './useSendApp';

/*
 * 2026-12-26 — IN THE SEND APP, a parcel half described and a load half filled in are back when the phone closed the app
 * (shared/keptForm.ts), gone once they are sent, and gone at sign-out.
 */
/** A session the server ended, as the session's own client tells it. */
const ENDED = { code: 'UNAUTHORIZED', status: 401, title: 'Signed out', detail: 'Your session has ended.', retryable: false, params: { source: 'mint' } } as never;
const DIMS = { l: '30', w: '20', h: '10', kg: '2.5' };
const pause = () => new Promise((done) => setTimeout(done, 350));
let app: Awaited<ReturnType<typeof runSendApp>> | null = null;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('coarse'), addEventListener: () => undefined, removeEventListener: () => undefined }));
});
afterEach(async () => {
  await app?.stop();
  app = null;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('a parcel', () => {
  it('its measures, its shops and the receiver are back on the first step; its size is asked again', async () => {
    app = await runSendApp(standInServer(), standInDoors(wizardDoors()));
    await app.act((a) => a.setDims(DIMS));
    await app.act((a) => a.submitParcel());
    await app.act((a) => a.pickFrom(SHOP_A.did));
    await app.act((a) => a.pickTo(SHOP_B.did));
    await app.act((a) => a.setReceiver('0712 000 000'));
    await pause();
    await app.stop();

    app = await runSendApp(standInServer(), standInDoors(wizardDoors()));
    expect(app.state).toMatchObject({ step: 'parcel', dims: DIMS, fromDid: SHOP_A.did, toDid: SHOP_B.did, receiverMobile: '0712 000 000', derived: null });
    expect(app.parcelBack).toBe(true);
    await app.act((a) => a.startAgain());
    expect(app.state.dims.l).toBe('');
    expect(app.parcelBack).toBe(false);
    expect(localStorage.length).toBe(0);
  });

  it('is still there when their sign-in ran out while the app was closed, once they are signed in again — and for nobody else', async () => {
    const mine = { me: { data: personView() } };
    app = await runSendApp(standInServer(mine), standInDoors(wizardDoors()), { signedIn: true });
    await app.act((a) => a.setDims(DIMS));
    await pause();
    await app.stop();
    // The app is opened again, and the server no longer knows the session: signed out, and the screen is a guest's.
    app = await runSendApp(standInServer({ me: { error: ENDED } }), standInDoors(wizardDoors()), { signedIn: true });
    await settle();
    expect([app.state.identity, app.state.dims.l, app.parcelBack]).toEqual([null, '', false]);
    await pause();
    await app.stop();
    app = await runSendApp(standInServer(mine), standInDoors(wizardDoors()), { signedIn: true });
    expect([app.state.dims, app.parcelBack]).toEqual([DIMS, true]);
  });

  it('begun as a guest, it is theirs once they sign in: not left for the next guest', async () => {
    app = await runSendApp(standInServer(), standInDoors(wizardDoors()));
    await app.act((a) => a.setDims(DIMS));
    await pause();
    await app.stop();
    app = await runSendApp(standInServer({ me: { data: personView() } }), standInDoors(wizardDoors()), { signedIn: true });
    await pause();
    expect(app.state.dims).toEqual(DIMS);
    const keys = Object.keys(localStorage).filter((k) => k.startsWith('sbg-form:'));
    expect(keys).toHaveLength(1);
    expect(keys[0]).not.toContain(':guest:');
  });

  it('is gone at sign-out: the next person on this phone finds nothing of it', async () => {
    app = await runSendApp(standInServer(), standInDoors(wizardDoors()), {});
    await app.act((a) => a.setDims(DIMS));
    await pause();
    // And a load they began earlier, whose screen is not open now.
    formsHere('send', 'did:sbg:person:w')!.keep('load', { goods: 'maize' });
    expect(Object.keys(localStorage).filter((k) => k.startsWith('sbg-form:'))).toHaveLength(2);
    await app.act((a) => a.signOut());
    await pause();
    expect(Object.keys(localStorage).some((k) => k.startsWith('sbg-form:'))).toBe(false);
  });
});

describe('a load', () => {
  const draw = async (over: Record<string, unknown> = {}) => {
    const host = document.createElement('div');
    document.body.append(host);
    const client = { request: vi.fn(async () => ({ data: { displayName: 'Wanjiru Kamau', address: 'Moi Avenue 4, Nairobi' } })) } as unknown as SbgClient;
    const state = { authPhone: '+254712000000', dims: { kg: '' }, identity: { personId: 'did:sbg:person:w' }, ...over } as unknown as SendState;
    await act(async () => render(<LoadPostScreen state={state} actions={{ go: vi.fn() } as unknown as SendActions} client={client} />, host));
    await settle();
    return { host, close: () => act(async () => render(null, host)) };
  };
  const what = (host: HTMLElement) => host.querySelector<HTMLInputElement>('#load-what')!;

  it('what was filled in is back, said so, and "Start again" empties it', async () => {
    const page = await draw();
    expect(page.host.textContent).not.toContain(t('common.kept.title'));
    await act(async () => {
      what(page.host).value = 'A steel water tank';
      what(page.host).dispatchEvent(new Event('input', { bubbles: true }));
    });
    await pause();
    await page.close();

    const again = await draw();
    expect(what(again.host).value).toBe('A steel water tank');
    expect(again.host.textContent).toContain(t('common.kept.title'));
    await tap(withText(again.host, 'button', t('common.kept.again')));
    expect(what(again.host).value).toBe('');
    expect(again.host.textContent).not.toContain(t('common.kept.title'));
    // The name and address in the Settings are theirs whatever they typed: they stay offered.
    expect(again.host.textContent).toContain('Moi Avenue 4, Nairobi');
    await again.close();
  });

  it('opened and only looked at, nothing is kept: the name from the Settings is not something they filled in', async () => {
    const page = await draw();
    await pause();
    expect(Object.keys(localStorage).some((k) => k.startsWith('sbg-form:'))).toBe(false);
    await page.close();
  });
});
