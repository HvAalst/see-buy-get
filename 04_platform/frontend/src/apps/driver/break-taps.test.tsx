// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { HomeScreen } from './screens/HomeScreen';
import { onBreakUntil } from '../fleet/logic';
import { onShift as hookShift, runDriverApp, standInServer } from './hookHarness';

/*
 * 2026-12-18 — A BREAK WITHIN A SHIFT (the owner: "shouldn't drivers also be able to not end their shift but to 'rest'?" — "build 1 to
 * 5"): one tap on Home, then 15, 30 or 45 minutes, which count as a break, or offers held while the driver goes on, which does not. While
 * it runs Home says until when, and ends it in one tap. A break due is a reminder with the button, never a block.
 */
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const base = { error: null, busy: null, fleetOffers: [], vehicles: [], legs: [], form: { vehicleQr: '', radiusKm: 5, minEarn: '' }, rates: null, claims: [], telemetry: null, roadLoad: null, route: null, trips: [] };
const onShift = (session: Record<string, unknown> = {}) => ({
  ...base,
  driver: { did: 'did:driver:amos', status: 'ACTIVE', badgeId: 'B-1', managerDid: 'did:fleet:kilima' },
  vehicle: { vehicleId: 'veh_1', plate: 'KDA 123X', vehicleClass: 'van', capacityKg: 1200, verified: true, volumeM3: 6, equipment: [], managerDid: 'did:fleet:kilima' },
  session: { active: true, assignment: { assignmentId: 'as_1', vehicleId: 'veh_1' }, ...session },
  remaining: 900,
  remainingTotes: null,
});
function actionsOf() {
  const bell: Record<string, unknown> = {};
  const made: Record<string, unknown> = { notifications: new Proxy(bell, { get: (o, k: string) => (o[k] ??= vi.fn(async () => ({ data: null, error: null }))) }) };
  // Never a thenable: an async function returning it would wait on its `then`.
  return new Proxy(made, { get: (o, k: string) => (k === 'then' ? undefined : (o[k] ??= vi.fn(async () => []))) }) as Record<string, ReturnType<typeof vi.fn>>;
}

describe('a break on the Driver app’s Home', () => {
  let host: HTMLElement;
  const mount = async (state: Record<string, unknown>, actions = actionsOf()) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<HomeScreen state={state as never} actions={actions as never} sbg={null} onEndShift={vi.fn()} />, host);
    });
    await settle();
    return actions;
  };
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });

  it('one tap opens the sheet; 15, 30 and 45 minutes are breaks, and "no new offers" is not', async () => {
    const actions = await mount(onShift());
    await tap(withText(host, 'button', t('driver.home.snoozeNew')));
    const rows = [...document.querySelectorAll('.row__t')].map((r) => r.textContent);
    expect(rows).toEqual(expect.arrayContaining([t('driver.home.breakFor', { count: 15 }), t('driver.home.breakFor', { count: 30 }), t('driver.home.breakFor', { count: 45 }), t('driver.home.snoozeOpen')]));
    // The hour is gone: a break is 15, 30 or 45 minutes; anything longer is the end of the shift.
    expect(rows.some((r) => r === 'For an hour')).toBe(false);
    await tap(withText(document, 'button', t('driver.home.breakFor', { count: 15 })));
    expect(actions.snoozeWork).toHaveBeenCalledWith(15, true);

    await tap(withText(host, 'button', t('driver.home.snoozeNew')));
    await tap(withText(document, 'button', t('driver.home.snoozeOpen')));
    expect(actions.snoozeWork).toHaveBeenLastCalledWith(undefined, false);
  });

  it('on a break: until when, what a break is, and its end in one tap', async () => {
    const until = new Date(Date.now() + 20 * 60_000).toISOString();
    const actions = await mount(onShift({ break: { from: new Date().toISOString(), until }, assignment: { assignmentId: 'as_1', vehicleId: 'veh_1', snoozedUntil: until } }));
    expect(host.textContent).toContain(t('driver.home.breakLabel'));
    expect(host.textContent).toContain(t('driver.home.breakNote'));
    // Not the old "snoozed" card: a break is said as a break.
    expect(host.textContent).not.toContain(t('driver.home.snoozeLabel'));
    await tap(withText(host, 'button', t('driver.home.breakEnd')));
    expect(actions.resumeWork).toHaveBeenCalledTimes(1);
  });

  it('a break due: said with how long since the last, and the button — a reminder, nothing refused', async () => {
    const actions = await mount(onShift({ break: { due: { workedMin: 275, since: new Date().toISOString(), afterBreak: true } } }));
    expect(host.textContent).toContain(t('driver.home.breakDueTitle'));
    expect(host.textContent).toContain(t('driver.home.breakDueSince', { h: 4, m: 35 }));
    const buttons = [...host.querySelectorAll('button')].filter((b) => (b.textContent ?? '').trim() === t('driver.home.snoozeNew'));
    expect(buttons.length).toBe(2);
    await tap(buttons[0]);
    await tap(withText(document, 'button', t('driver.home.breakFor', { count: 45 })));
    expect(actions.snoozeWork).toHaveBeenCalledWith(45, true);
  });

  it('none due and none running: nothing said about breaks but the one button', async () => {
    await mount(onShift());
    expect(host.textContent).not.toContain(t('driver.home.breakDueTitle'));
    expect(host.textContent).not.toContain(t('driver.home.breakLabel'));
  });
});

describe('the fleet office’s line: on a break until when', () => {
  const now = Date.parse('2026-12-18T12:00:00.000Z');
  it('the last break of the shift, running: its planned end', () => {
    expect(onBreakUntil({ breaks: [{ from: '2026-12-18T11:50:00.000Z', until: '2026-12-18T12:20:00.000Z' }] }, now)).toBe('2026-12-18T12:20:00.000Z');
  });
  it('ended early, over, not begun, or no shift: nothing', () => {
    expect(onBreakUntil({ breaks: [{ from: '2026-12-18T11:50:00.000Z', until: '2026-12-18T12:20:00.000Z', endedAt: '2026-12-18T11:55:00.000Z' }] }, now)).toBeUndefined();
    expect(onBreakUntil({ breaks: [{ from: '2026-12-18T11:00:00.000Z', until: '2026-12-18T11:30:00.000Z' }] }, now)).toBeUndefined();
    expect(onBreakUntil({ breaks: [] }, now)).toBeUndefined();
    expect(onBreakUntil(undefined, now)).toBeUndefined();
  });
});

/*
 * 2026-12-18 — "END BREAK" WITHOUT SIGNAL: offers cannot reach a phone without signal anyway, so the tap is not queued — it says the usual
 * no-signal error, and nothing says the break ended: Home still shows it, and no "break ended" toast.
 */
describe('“End break” without signal', () => {
  it('says the usual no-signal error and never that the break ended', async () => {
    const until = new Date(Date.now() + 20 * 60_000).toISOString();
    const shift = hookShift();
    const session = (shift.session as { data: Record<string, unknown> }).data;
    const server = standInServer({ ...shift, session: { data: { ...session, break: { from: new Date().toISOString(), until } } } });
    server.answers.resumeWork = { error: { code: 'NETWORK', status: 0, title: 'No signal', detail: 'offline', retryable: true } as never };
    const app = await runDriverApp(server);
    try {
      expect(app.state.session.break?.until).toBe(until);
      const before = app.state.toasts.length;
      await app.act((a) => a.resumeWork());
      expect(server.called('resumeWork')).toEqual([[app.did]]);
      expect(app.state.error).toMatchObject({ code: 'NETWORK' });
      expect(app.state.toasts.slice(before).map((x) => x.title)).not.toContain(t('driver.toast.breakEnded'));
      expect(app.state.session.break?.until).toBe(until);
    } finally {
      await app.stop();
    }
  });
});
