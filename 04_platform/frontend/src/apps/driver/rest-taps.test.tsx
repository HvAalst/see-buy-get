// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { HomeScreen } from './screens/HomeScreen';
import { onShift as hookShift, runDriverApp, settle, standInPhone, standInServer } from './hookHarness';

/*
 * 2026-12-23 — A NIGHT'S REST ON A SHIFT THAT STAYED OPEN (the owner: "the warning message didn't disappear while the shift is open again").
 * Home asks "Did you rest?" in place of the warning; and the answer to the first position the phone sends takes the warning away.
 */
const HOURS = { onDuty: 16.18, limit: 13, over: true, restHours: 9 };
const ASK = { from: '2026-12-22T21:14:00.000Z', to: '2026-12-23T13:20:00.000Z' };
const onShift = (hours: Record<string, unknown>) => ({
  error: null, busy: null, fleetOffers: [], vehicles: [], legs: [], form: { vehicleQr: '', radiusKm: 5, minEarn: '' }, rates: null, claims: [], telemetry: null, roadLoad: null, route: null, trips: [],
  driver: { did: 'did:driver:amos', status: 'ACTIVE', badgeId: 'B-1', managerDid: 'did:fleet:kilima' },
  vehicle: { vehicleId: 'veh_1', plate: 'KDA 123X', vehicleClass: 'van', capacityKg: 1200, verified: true, volumeM3: 6, equipment: [], managerDid: 'did:fleet:kilima' },
  session: { active: true, assignment: { assignmentId: 'as_1', vehicleId: 'veh_1' }, hours },
  remaining: 900,
  remainingTotes: null,
});
function actionsOf() {
  const bell: Record<string, unknown> = {};
  const made: Record<string, unknown> = { notifications: new Proxy(bell, { get: (o, k: string) => (o[k] ??= vi.fn(async () => ({ data: null, error: null }))) }) };
  // Never a thenable: an async function returning it would wait on its `then`.
  return new Proxy(made, { get: (o, k: string) => (k === 'then' ? undefined : (o[k] ??= vi.fn(async () => []))) }) as Record<string, ReturnType<typeof vi.fn>>;
}

describe('“Did you rest?” on the Driver app’s Home', () => {
  let host: HTMLElement;
  const mount = async (hours: Record<string, unknown>) => {
    const actions = actionsOf();
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<HomeScreen state={onShift(hours) as never} actions={actions as never} sbg={null} onEndShift={vi.fn()} />, host);
    });
    await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
    return actions;
  };
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });

  it('is asked in place of the warning, and each answer is one tap', async () => {
    const actions = await mount({ ...HOURS, restAsk: ASK });
    expect(host.textContent).toContain(t('driver.home.restAskTitle'));
    expect(host.textContent).not.toContain(t('driver.home.hoursOverTitle'));
    const said = host.querySelector('[data-rest-ask]')!.textContent!;
    expect(said).not.toContain('{');
    expect(said).toMatch(/\d\d.\d\d.*\d\d.\d\d/);
    await tap(withText(host, 'button', t('driver.home.restAskYes')));
    expect(actions.answerRest).toHaveBeenLastCalledWith(true);
    await tap(withText(host, 'button', t('driver.home.restAskNo')));
    expect(actions.answerRest).toHaveBeenLastCalledWith(false);
  });

  it('nothing to ask: the warning over the limit, and nothing within it', async () => {
    await mount(HOURS);
    expect(host.textContent).toContain(t('driver.home.hoursOverTitle'));
    expect(host.textContent).not.toContain(t('driver.home.restAskTitle'));
    await act(async () => render(null, host));
    await mount({ ...HOURS, onDuty: 0.02, over: false });
    expect(host.textContent).not.toContain(t('driver.home.hoursOverTitle'));
  });
});

describe('the hours, as the app hears them', () => {
  const shiftWith = (hours: Record<string, unknown>, over: Record<string, unknown> = {}) => {
    const shift = hookShift();
    return standInServer({ ...shift, session: { data: { ...(shift.session as { data: Record<string, unknown> }).data, hours } }, ...over } as never);
  };

  it('the answer to a position takes the warning away at once', async () => {
    const phone = standInPhone();
    const server = shiftWith(HOURS, { locate: { data: { located: true, hours: { ...HOURS, onDuty: 0, over: false } } } });
    const app = await runDriverApp(server);
    try {
      expect(app.state.session.hours?.over).toBe(true);
      await phone.moved({ lat: 52.1, lng: 4.5 });
      await settle();
      expect(server.called('locate').length).toBeGreaterThan(0);
      expect(app.state.session.hours?.over).toBe(false);
    } finally {
      await app.stop();
    }
  });

  it('“Yes, I rested” is sent, said, and the shift read again; “No” says nothing', async () => {
    const server = shiftWith({ ...HOURS, restAsk: ASK }, { answerRest: { data: {} } });
    const app = await runDriverApp(server);
    try {
      const read = server.called('session').length;
      await app.act((a) => a.answerRest(true));
      expect(server.called('answerRest')).toEqual([[app.did, true]]);
      expect(app.state.toasts.map((x) => x.title)).toContain(t('driver.toast.restTaken'));
      expect(server.called('session').length).toBeGreaterThan(read);
      const said = app.state.toasts.length;
      await app.act((a) => a.answerRest(false));
      expect(server.called('answerRest')[1]).toEqual([app.did, false]);
      expect(app.state.toasts.length).toBeLessThanOrEqual(said);
    } finally {
      await app.stop();
    }
  });
});
