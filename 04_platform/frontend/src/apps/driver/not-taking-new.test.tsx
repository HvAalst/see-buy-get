// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { onLaunch } from '../../shared/launch';
import { HomeScreen } from './screens/HomeScreen';
import { notTakingNew } from './logic';

/*
 * 2026-12-07 — A DRIVER HELD FOR AN ID, OR WITH A PAPER LAPSED, TAKES ON NOTHING NEW (the owner: "Still many weaknesses, fix
 * them as well"): the server refuses every new load in its own words; the home screen says so before the driver tries — off a
 * shift, why none starts; on one, that nothing new is taken while what they carry is still theirs to deliver — and the one thing
 * that ends a hold, the number of their own ID card on record, is one tap away: Settings, on the ID case.
 */
const HOLD = { reference: 'ID-TEST-HELD', at: '2026-12-07T08:00:00.000Z' };
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));

const base = {
  error: null,
  busy: null,
  fleetOffers: [],
  vehicles: [],
  legs: [],
  form: { vehicleQr: '', radiusKm: 5, minEarn: '' },
  rates: null,
  claims: [],
  telemetry: null,
  roadLoad: null,
  route: null,
  trips: [],
};
const offShift = (driver: Record<string, unknown> = {}) => ({ ...base, driver: { did: 'did:driver:amos', status: 'ACTIVE', badgeId: 'B-1', managerDid: 'did:fleet:kilima', ...driver }, vehicle: null, session: { active: false } });
const onShift = (driver: Record<string, unknown> = {}) => ({
  ...base,
  driver: { did: 'did:driver:amos', status: 'ACTIVE', badgeId: 'B-1', managerDid: 'did:fleet:kilima', ...driver },
  vehicle: { vehicleId: 'veh_1', plate: 'KDA 123X', vehicleClass: 'van', capacityKg: 1200, verified: true, volumeM3: 6, equipment: [], managerDid: 'did:fleet:kilima' },
  session: { active: true, assignment: { assignmentId: 'as_1', vehicleId: 'veh_1' } },
  remaining: 900,
  remainingTotes: null,
});
/** Every act the screen may ask for, answered with nothing; the bell's too (the start screen asks to turn notices on). */
function actionsOf() {
  const bell: Record<string, unknown> = {};
  const made: Record<string, unknown> = { notifications: new Proxy(bell, { get: (o, k: string) => (o[k] ??= vi.fn(async () => ({ data: null, error: null }))) }) };
  return new Proxy(made, { get: (o, k: string) => (o[k] ??= vi.fn(async () => [])) });
}

describe('why nothing new reaches this driver', () => {
  it('held for an ID first, then a lapsed paper; nothing while they may take on new work', () => {
    expect(notTakingNew({ idHold: HOLD })).toBe('held');
    expect(notTakingNew({ idHold: HOLD, offRoad: ['Driving licence lapsed 3 Sep 2026'] })).toBe('held');
    expect(notTakingNew({ offRoad: ['Driving licence lapsed 3 Sep 2026'] })).toBe('papers');
    expect(notTakingNew({ offRoad: [] })).toBeNull();
    expect(notTakingNew({})).toBeNull();
    expect(notTakingNew(null)).toBeNull();
  });
});

describe('a driver held for an ID, on the home screen', () => {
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
  const held = t('account.id.held', { what: t('account.id.reg.driver') });

  it('off a shift: why none starts, and one tap opens Settings on the ID case', async () => {
    await mount(offShift({ idHold: HOLD }));
    expect(text()).toContain(t('driver.home.offRoadTitle'));
    expect(text()).toContain(held);
    const opened: string[] = [];
    const stop = onLaunch('settings', (page) => opened.push(page));
    await tap(withText(host, 'button', t('account.id.own.openHeld'))!);
    stop();
    expect(opened).toEqual(['id']);
  });

  it('on a shift: nothing new is taken, what is in hand is theirs to finish — and the same one tap', async () => {
    await mount(onShift({ idHold: HOLD }));
    expect(text()).toContain(t('driver.home.notTakingTitle'));
    expect(text()).toContain(held);
    expect(withText(host, 'button', t('account.id.own.openHeld'))).toBeTruthy();
  });

  it('on a shift with a paper lapsed since it began: the paper, and that what they carry is still theirs to deliver', async () => {
    await mount(onShift({ offRoad: ['Driving licence lapsed 3 Sep 2026'] }));
    expect(text()).toContain(t('driver.home.notTakingTitle'));
    expect(text()).toContain(`Driving licence lapsed 3 Sep 2026. ${t('driver.home.notTakingDeliver')}`);
    expect(withText(host, 'button', t('account.id.own.openHeld'))).toBeFalsy();
  });

  it('says nothing of it while they may take on new work', async () => {
    await mount(onShift());
    expect(text()).not.toContain(t('driver.home.notTakingTitle'));
    await act(async () => {
      render(null, host);
    });
    await mount(offShift());
    expect(text()).not.toContain(held);
  });
});
