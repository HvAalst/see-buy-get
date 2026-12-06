// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { formatDate, t } from '../../shared/i18n';
import { HomeScreen } from './screens/HomeScreen';
import { stoppedDetail } from './logic';

/*
 * 2026-12-06 — A DRIVER STOPPED BY SEEBUYGET STAFF (the owner: "fix all as recommended", the first): where they start a shift,
 * the app says so before they walk to the yard — when, staff's own words, and who to ask: a fleet's driver their office, which
 * was told; a courier SeeBuyGet, from the help. No shift can be started from there; the server refuses one too.
 */
const AT = '2026-12-06T09:30:00.000Z';
const STOP = { reason: 'Three numbers at two shops were not yours', at: AT };
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));

function offShift(driver: Record<string, unknown> = {}) {
  return {
    error: null,
    busy: null,
    driver: { did: 'did:driver:amos', status: 'ACTIVE', badgeId: 'B-1', ...driver },
    fleetOffers: [],
    vehicle: null,
    vehicles: [],
    legs: [],
    session: { active: false },
    form: { vehicleQr: '', radiusKm: 5, minEarn: '' },
    rates: null,
    claims: [],
    telemetry: null,
    roadLoad: null,
    route: null,
    trips: [],
  };
}
/** Every act the screen may ask for, answered with nothing; the bell's too (the start screen asks to turn notices on). */
function actionsOf() {
  const bell: Record<string, unknown> = {};
  const made: Record<string, unknown> = { notifications: new Proxy(bell, { get: (o, k: string) => (o[k] ??= vi.fn(async () => ({ data: null, error: null }))) }) };
  return new Proxy(made, { get: (o, k: string) => (o[k] ??= vi.fn(async () => [])) });
}

describe('what a stop says to the driver', () => {
  it('when, and staff’s own words; a fleet’s driver asks their office, a courier writes to SeeBuyGet', () => {
    const day = formatDate(AT, { day: 'numeric', month: 'short' });
    const fleet = stoppedDetail(STOP, true, t);
    expect(fleet).toBe(`${t('driver.home.stoppedWhy', { date: day, reason: STOP.reason })} ${t('driver.home.stoppedNext')}`);
    expect(fleet).toContain(STOP.reason);
    const own = stoppedDetail(STOP, false, t);
    expect(own).toBe(`${t('driver.home.stoppedWhy', { date: day, reason: STOP.reason })} ${t('driver.home.stoppedNextOwn')}`);
    expect(own).not.toContain(t('driver.home.stoppedNext'));
  });
});

describe('a stopped driver, where they start a shift', () => {
  let host: HTMLElement;
  const mount = async (state: Record<string, unknown>) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<HomeScreen state={state as never} actions={actionsOf() as never} sbg={null} onEndShift={vi.fn()} />, host);
    });
    await settle();
  };
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });
  const text = () => host.textContent ?? '';

  it('says they are stopped, when and why, and who to ask — a fleet’s driver, then a courier', async () => {
    await mount(offShift({ managerDid: 'did:fleet:kilima', stoppedByStaff: STOP }));
    expect(text()).toContain(t('driver.home.stoppedTitle'));
    expect(text()).toContain(stoppedDetail(STOP, true, t));
    await act(async () => {
      render(null, host);
    });
    await mount(offShift({ stoppedByStaff: STOP }));
    expect(text()).toContain(stoppedDetail(STOP, false, t));
  });

  it('says nothing of a stop when there is none', async () => {
    await mount(offShift({ managerDid: 'did:fleet:kilima' }));
    expect(text()).not.toContain(t('driver.home.stoppedTitle'));
  });

  it('no shift starts from there while stopped', () => {
    const home = readFileSync('src/apps/driver/screens/HomeScreen.tsx', 'utf8');
    expect(home).toContain('const stopped = state.driver?.stoppedByStaff;');
    expect(home).toMatch(/const ready = canStartShift\(state\.driver\?\.status\)[^;]*&& !stopped;/);
  });
});
