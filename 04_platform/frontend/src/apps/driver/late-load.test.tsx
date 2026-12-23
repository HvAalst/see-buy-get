// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { loadMoment, type LoadLateView } from '../../shared/LoadContact';
import { tap, withText } from '../../shared/taps';
import { LateStrip } from './screens/LateStrip';
import { onShift, runDriverApp, standInServer } from './hookHarness';
import type { Claimable } from './types';
import type { DriverActions, DriverState } from './useDriverApp';

/*
 * 2026-12-23 — A LOAD THAT SHOULD HAVE ARRIVED, in the Driver app (the owner: "the delivery is running 24 hours for a trip of 25 minutes"): the
 * hand-over first, else when it comes, in one tap; said once, the question is not put again until that time has gone.
 */
const AT = '2026-12-22T09:00:00.000Z';
const LATER = '2026-12-22T10:00:00.000Z';

describe('a load that should have arrived, on its driver’s card', () => {
  let host: HTMLElement;
  const show = async (late: LoadLateView | undefined, coming: DriverState['coming'] = {}) => {
    const sayStillComing = vi.fn(async () => true);
    const onDeliver = vi.fn();
    await act(async () => render(<LateStrip claim={{ ref: 'frt_1', code: 'FRT-007', late } as Claimable} state={{ coming, busy: null } as unknown as DriverState} actions={{ sayStillComing } as unknown as DriverActions} onDeliver={onDeliver} />, host));
    return { sayStillComing, onDeliver };
  };
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    document.body.innerHTML = '';
  });

  it('on time: nothing. Late: the hand-over, and three answers, one tap each', async () => {
    await show(undefined);
    expect(host.textContent).toBe('');
    const { sayStillComing, onDeliver } = await show({ expectedAt: AT, late: true, asked: true });
    expect(host.textContent).toContain(t('driver.late.title', { code: 'FRT-007' }));
    expect(host.textContent).toContain(t('driver.late.detail', { when: loadMoment(AT) }));
    await tap(withText(host, 'button', t('driver.late.deliver')));
    expect(onDeliver).toHaveBeenCalledTimes(1);
    for (const [word, when] of [['driver.late.hour', 'hour'], ['driver.late.today', 'today'], ['driver.late.tomorrow', 'tomorrow']] as const) {
      await tap(withText(host, 'button', t(word)));
      expect(sayStillComing).toHaveBeenLastCalledWith('frt_1', when);
    }
    // No filled button: the load's own next step is the tap on the load.
    expect(host.querySelector('.btn--primary')).toBeNull();
  });

  it('answered: what was said, and a way to say another time — not the question again', async () => {
    await show({ expectedAt: LATER, late: false, said: { when: 'hour', at: AT } });
    expect(host.textContent).toContain(t('driver.late.you.hour'));
    expect(host.textContent).not.toContain(t('driver.late.title', { code: 'FRT-007' }));
    await tap(withText(host, 'button', t('driver.late.another')));
    expect(withText(host, 'button', t('driver.late.tomorrow'))).toBeTruthy();
  });

  it('that time gone too: asked again', async () => {
    await show({ expectedAt: LATER, late: true, said: { when: 'hour', at: AT } });
    expect(host.textContent).toContain(t('driver.late.title', { code: 'FRT-007' }));
  });

  it('said with no signal: this phone’s word stands, until the server has it or a newer one', async () => {
    await show({ expectedAt: AT, late: true }, { frt_1: { when: 'today', at: LATER } });
    expect(host.textContent).toContain(t('driver.late.you.today'));
    // The server read it, and its time has gone: asked again, whatever this phone still remembers.
    await show({ expectedAt: LATER, late: true, said: { when: 'today', at: LATER } }, { frt_1: { when: 'today', at: LATER } });
    expect(host.textContent).toContain(t('driver.late.title', { code: 'FRT-007' }));
  });
});

describe('saying when it comes, run', () => {
  let app: Awaited<ReturnType<typeof runDriverApp>> | null = null;
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(async () => {
    await app?.stop();
    app = null;
  });

  it('sends the answer dated when it was tapped, and says the sender was told', async () => {
    const server = standInServer(onShift({ stillComing: { data: { late: { expectedAt: LATER, late: false } } } }));
    app = await runDriverApp(server);
    await app.act((a) => a.sayStillComing('frt_1', 'hour'));
    const [[ref, body]] = server.called('stillComing') as [[string, { when: string; observedAt: string }]];
    expect([ref, body.when]).toEqual(['frt_1', 'hour']);
    expect(Math.abs(Date.now() - Date.parse(body.observedAt))).toBeLessThan(60_000);
    expect(app.state.toasts.map((x) => x.title)).toContain(t('driver.toast.stillComing'));
    expect(app.state.coming).toEqual({});
  });

  it('kept on the phone with no signal: said so, and the card remembers the answer', async () => {
    const server = standInServer(onShift({ stillComing: { data: null, status: 202 } }));
    app = await runDriverApp(server);
    await app.act((a) => a.sayStillComing('frt_1', 'tomorrow'));
    expect(app.state.toasts.map((x) => x.title)).toContain(t('driver.toast.heldQueued'));
    expect(app.state.coming.frt_1?.when).toBe('tomorrow');
  });
});
