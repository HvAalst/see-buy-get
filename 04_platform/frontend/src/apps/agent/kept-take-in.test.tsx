// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import './english';
import { openShop, runShopApp, standInServer } from './hookHarness';
import { ConsignmentsScreen } from './screens/ConsignmentsScreen';
import type { AgentActions, AgentState } from './useAgentApp';

/*
 * 2026-12-26 — IN THE SHOP APP, a take-in half done is back when the phone closed the app within the hour (shared/keptForm.ts), its size worked
 * out again; and a lot the server refuses keeps what was filled in (it was emptied before the answer came).
 */
/** A session the server ended, as the session's own client tells it. */
const ENDED = { code: 'UNAUTHORIZED', status: 401, title: 'Signed out', detail: 'Your session has ended.', retryable: false, params: { source: 'mint' } } as never;
const DIMS = { l: '30', w: '20', h: '10', kg: '2.5' };
const pause = () => new Promise((done) => setTimeout(done, 350));
const kept = () => Object.keys(localStorage).filter((k) => k.startsWith('sbg-form:'));
let app: Awaited<ReturnType<typeof runShopApp>> | null = null;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('coarse'), addEventListener: () => undefined, removeEventListener: () => undefined }));
});
afterEach(async () => {
  await app?.stop();
  app = null;
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a take-in', () => {
  it('is back, its size asked again, the sender’s word on what is in it given again', async () => {
    const answers = openShop({ classify: { data: { size: 'M', cargoClass: 'P1', dedicated: false } } });
    app = await runShopApp(standInServer(answers));
    await app.act((a) => a.setDims(DIMS));
    await app.act((a) => a.setAccept({ receiverMobile: '0712000000', destShopName: 'Kona Shop', nothingForbidden: true }));
    await pause();
    await app.stop();

    const server = standInServer(answers);
    app = await runShopApp(server);
    expect(app.state.accept).toMatchObject({ dims: DIMS, receiverMobile: '0712000000', destShopName: 'Kona Shop', nothingForbidden: false });
    expect(app.takeInBack).toBe(true);
    expect(server.called('classify')).toHaveLength(1);
    expect(app.state.acceptDerived).toMatchObject({ size: 'M' });
    await app.act((a) => a.clearAccept());
    expect([app.takeInBack, app.state.accept.dims.l, app.state.acceptDerived, kept()]).toEqual([false, '', null, []]);
  });

  it('not after an hour: another customer is at the counter by then', async () => {
    app = await runShopApp(standInServer(openShop()));
    await app.act((a) => a.setDims(DIMS));
    await pause();
    await app.stop();
    const later = Date.now() + 61 * 60 * 1000;
    vi.spyOn(Date, 'now').mockReturnValue(later);
    app = await runShopApp(standInServer(openShop()));
    vi.mocked(Date.now).mockRestore();
    expect([app.takeInBack, app.state.accept.dims.l]).toEqual([false, '']);
  });

  it('is still there when the sign-in ran out, once the shop is signed in again', async () => {
    app = await runShopApp(standInServer(openShop()));
    await app.act((a) => a.setDims(DIMS));
    await pause();
    await app.stop();
    app = await runShopApp(standInServer(openShop({ me: { error: ENDED } })));
    expect([app.state.phase, app.state.accept.dims.l, kept().length]).toEqual(['signin', '', 1]);
    await app.stop();
    app = await runShopApp(standInServer(openShop()));
    expect(app.state.accept.dims).toEqual(DIMS);
  });

  it('is gone at sign-out', async () => {
    app = await runShopApp(standInServer(openShop()));
    await app.act((a) => a.setDims(DIMS));
    await pause();
    expect(kept()).toHaveLength(1);
    await app.act((a) => a.signOut());
    await pause();
    expect(kept()).toEqual([]);
  });
});

describe('a lot started', () => {
  const draw = async (answer: boolean) => {
    const host = document.createElement('div');
    document.body.append(host);
    const openConsignment = vi.fn(async () => answer);
    const geocodePlace = async () => ({ location: { lat: 0.52, lng: 35.27 }, confidence: 'exact' });
    const actions = new Proxy({ openConsignment, geocodePlace } as Record<string, unknown>, { get: (o, k: string) => o[k] ?? vi.fn(async () => undefined) }) as unknown as AgentActions;
    const state = { agent: { did: 'did:shop', shopName: 'Kilima Coop', location: { lat: 0.5, lng: 35.3 } }, consignments: [], consignmentsState: 'ready', error: null, busy: null } as unknown as AgentState;
    await act(async () => render(<ConsignmentsScreen state={state} actions={actions} />, host));
    const type = (id: string, value: string) =>
      act(async () => {
        const el = host.querySelector<HTMLInputElement>(`#${id}`)!;
        el.value = value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });
    return { host, type, openConsignment };
  };

  it('refused, or with no signal: what was filled in stays; started: the form is empty for the next', async () => {
    for (const [answer, left] of [
      [false, '9000'],
      [true, ''],
    ] as const) {
      const { host, type, openConsignment } = await draw(answer);
      await type('lot-target', '9000');
      await type('lot-dest', 'Eldoret Grain Store');
      const find = [...host.querySelectorAll('button')].filter((b) => (b.textContent ?? '').trim() === t('agent.consignments.findOnMap'));
      await tap(find[find.length - 1]);
      await tap(withText(host, 'button', t('agent.consignments.startLot')));
      expect(openConsignment, String(answer)).toHaveBeenCalledTimes(1);
      expect(host.querySelector<HTMLInputElement>('#lot-target')!.value, String(answer)).toBe(left);
      await act(async () => render(null, host));
    }
  });
});
