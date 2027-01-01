// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { onLaunch } from '../../shared/launch';
import { HomeScreen } from './screens/HomeScreen';
import { fleetBlockLine, notTakingNew } from './logic';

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

  // 2026-12-07 — W5: the only one of the three that leaves the shift open, so the other two are read first.
  it('their fleet stopped by SeeBuyGet staff: after a hold and a lapsed paper, which stop the shift itself', () => {
    const FLEET = { company: 'Kilima Logistics' };
    expect(notTakingNew({ fleetStopped: FLEET })).toBe('fleet');
    expect(notTakingNew({ idHold: HOLD, fleetStopped: FLEET })).toBe('held');
    expect(notTakingNew({ offRoad: ['Driving licence lapsed 3 Sep 2026'], fleetStopped: FLEET })).toBe('papers');
  });
});

/*
 * 2026-12-07 — THEIR FLEET STOPPED BY SEEBUYGET STAFF (the owner: "Still many weaknesses, fix them as well", W5): a shift still
 * starts and what they carry, and a load or bag they claimed, is still theirs; nothing new is taken. Only the company is said
 * here — staff's words went to their office, which knows why.
 */
describe('a driver whose fleet SeeBuyGet staff stopped, on the home screen', () => {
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
  const FLEET = { company: 'Kilima Logistics' };
  const said = `${t('driver.home.fleetStopped', FLEET)} ${t('driver.home.notTakingDeliver')}`;

  it('on a shift: nothing new is taken, what they carry and claimed is theirs — the company named, and nothing to open in Settings', async () => {
    await mount(onShift({ fleetStopped: FLEET }));
    expect(text()).toContain(t('driver.home.notTakingTitle'));
    expect(text()).toContain(said);
    expect(withText(host, 'button', t('account.id.own.openHeld'))).toBeFalsy();
  });

  it('off a shift: said before the shift starts — not as a stop of their own, nor as off the road', async () => {
    await mount(offShift({ fleetStopped: FLEET }));
    expect(text()).toContain(said);
    expect(text()).not.toContain(t('driver.home.stoppedTitle'));
    expect(text()).not.toContain(t('driver.home.offRoadTitle'));
  });

  it('stopped themselves as well: their own stop is said, which no shift passes — not the fleet’s too', async () => {
    await mount(offShift({ fleetStopped: FLEET, stoppedByStaff: { reason: 'Numbers not theirs', at: HOLD.at } }));
    expect(text()).toContain(t('driver.home.stoppedTitle'));
    expect(text()).not.toContain(said);
  });

  it('held for an ID as well: the hold is said, with its one tap — the fleet’s stop waits behind it', async () => {
    await mount(onShift({ fleetStopped: FLEET, idHold: HOLD }));
    expect(withText(host, 'button', t('account.id.own.openHeld'))).toBeTruthy();
    expect(text()).not.toContain(said);
  });

  // 2026-12-09 — F3: a fleet closed, not approved, paused, or out of a paper it must hold — the same note, each in its own words.
  it.each([
    ['closed', 'driver.home.fleetClosed'],
    ['notApproved', 'driver.home.fleetNotApproved'],
    ['paused', 'driver.home.fleetPaused'],
    ['lapsed', 'driver.home.fleetLapsed'],
  ] as const)('their fleet %s: the note names it, in its own words, on a shift and off one', async (why, key) => {
    const blocked = { company: 'Kilima Logistics', why };
    const line = `${t(key, FLEET)} ${t('driver.home.notTakingDeliver')}`;
    expect(notTakingNew({ fleetBlocked: blocked })).toBe('fleet');
    expect(fleetBlockLine({ fleetBlocked: blocked }, t)).toBe(t(key, FLEET));
    expect(t(key, FLEET)).toContain('Kilima Logistics');
    await mount(onShift({ fleetBlocked: blocked }));
    expect(text()).toContain(t('driver.home.notTakingTitle'));
    expect(text()).toContain(line);
    expect(text()).not.toContain(said);
    await act(async () => {
      render(null, host);
    });
    await mount(offShift({ fleetBlocked: blocked }));
    expect(text()).toContain(line);
  });

  it('a stop said first where the server sends both; nothing where it sends neither, or a reason the app does not know', () => {
    expect(fleetBlockLine({ fleetStopped: FLEET, fleetBlocked: { company: 'Kilima Logistics', why: 'paused' } }, t)).toBe(t('driver.home.fleetStopped', FLEET));
    expect(fleetBlockLine({}, t)).toBeNull();
    expect(fleetBlockLine(null, t)).toBeNull();
    expect(fleetBlockLine({ fleetBlocked: { company: 'Kilima Logistics', why: 'unknown' as never } }, t)).toBeNull();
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

  // 2027-01-01 — the line said "nothing new", and under it the same screen asked where they were going and offered "Find work".
  it('on a shift with nothing new to come: no way to new work is offered, and a break and the shift itself still are', async () => {
    for (const why of [{ idHold: HOLD }, { fleetStopped: { company: 'Kilima Logistics' } }, { stoppedByStaff: { reason: 'A bag did not arrive.', at: HOLD.at, bringsFirst: true } }]) {
      await mount(onShift(why));
      expect(withText(host, 'button', t('driver.home.findWork'))).toBeFalsy();
      expect(withText(host, 'button', t('driver.home.minEarnSetCta'))).toBeFalsy();
      expect(text()).not.toContain(t('driver.home.headingUnsetNote'));
      expect(text()).not.toContain(t('driver.home.minEarnUnset'));
      expect(withText(host, 'button', t('driver.home.snoozeNew'))).toBeTruthy();
      expect(text()).toContain(t('driver.home.myLoadsSub'));
      await act(async () => {
        render(null, host);
      });
    }
  });

  it('says nothing of it while they may take on new work', async () => {
    await mount(onShift());
    expect(text()).not.toContain(t('driver.home.notTakingTitle'));
    expect(withText(host, 'button', t('driver.home.findWork'))).toBeTruthy();
    expect(text()).toContain(t('driver.home.headingUnsetNote'));
    await act(async () => {
      render(null, host);
    });
    await mount(offShift());
    expect(text()).not.toContain(held);
  });
});
