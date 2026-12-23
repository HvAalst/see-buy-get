// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { HomeScreen } from './screens/HomeScreen';
import { PIN_LENGTH } from '../../shared/account/pin';

/*
 * 2026-12-21 — STARTING A SHIFT, STEP BY STEP (the owner: testers did not find the button under the fold, nor what to do to
 * open a shift). The button is at the top of the home; it opens one sheet that asks the vehicle, where today (only for a
 * driver with usual roads), the daily check, then the PIN; the shift starts only from the last step's button.
 */
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const VAN = { vehicleId: 'veh_1', plate: 'KDA 123A', vehicleClass: 'van', capacityKg: 800 };

function offShift(over: Record<string, unknown> = {}) {
  return {
    error: null,
    busy: null,
    driver: { did: 'did:driver:amos', status: 'ACTIVE', badgeId: 'B-1', managerDid: 'did:fleet:kilima' },
    fleetOffers: [],
    vehicle: null,
    vehicles: [VAN],
    legs: [],
    session: { active: false },
    form: { vehicleQr: '', vehicleCheck: '', radiusKm: 5, minEarn: '' },
    rates: null,
    claims: [],
    telemetry: null,
    roadLoad: null,
    route: null,
    trips: [],
    ...over,
  };
}
function actionsOf(startShift = vi.fn(async () => null)) {
  const bell: Record<string, unknown> = {};
  const made: Record<string, unknown> = { startShift, notifications: new Proxy(bell, { get: (o, k: string) => (o[k] ??= vi.fn(async () => ({ data: null, error: null }))) }) };
  return new Proxy(made, { get: (o, k: string) => (o[k] ??= vi.fn(async () => [])) });
}

describe('starting a shift, one step at a time', () => {
  let host: HTMLElement;
  const mount = async (state: Record<string, unknown>, actions = actionsOf()) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<HomeScreen state={state as never} actions={actions as never} sbg={null} onEndShift={vi.fn()} />, host);
    });
    await settle();
  };
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });
  const buttons = (root: ParentNode, words: string) => [...root.querySelectorAll('button')].filter((b) => b.textContent?.trim() === words);
  const tap = async (b: Element | undefined) => {
    expect(b).toBeTruthy();
    await act(async () => {
      (b as HTMLButtonElement).click();
    });
    await settle();
  };
  const sheet = () => document.querySelector('[data-start-steps]') as HTMLElement | null;
  const step = () => sheet()?.querySelector('[data-step]')?.getAttribute('data-step');

  it('the button is the first thing under the title, and nothing to choose lies down the home any more', async () => {
    await mount(offShift());
    // The title and the small speaker beside it stand on one line (ScreenTitle.tsx); the button is the next thing under it.
    const first = host.querySelector('.scr__head')?.nextElementSibling;
    expect(first?.tagName).toBe('BUTTON');
    expect(first?.textContent?.trim()).toBe(t('driver.home.startShift'));
    expect((first as HTMLButtonElement).disabled).toBe(false);
    expect(host.querySelector('#shift-pin')).toBeNull();
    expect(host.textContent).not.toContain(t('driver.home.whichVehicle'));
  });

  it('vehicle, daily check, PIN — Next waits for a vehicle; Back steps back; the shift starts only from the last step', async () => {
    const startShift = vi.fn(async () => null);
    await mount(offShift(), actionsOf(startShift));
    await tap(buttons(host, t('driver.home.startShift'))[0]);
    expect(step()).toBe('vehicle');
    expect(sheet()!.textContent).toContain(t('common.stepOf', { at: 1, total: 3 }));
    const next = () => buttons(sheet()!, t('common.next'))[0] as HTMLButtonElement;
    expect(next().disabled).toBe(true);
    expect(sheet()!.textContent).toContain(t('driver.shiftSheet.vehicleNeeded'));
    await tap(sheet()!.querySelector('button[aria-pressed]') ?? undefined);
    expect(next().disabled).toBe(false);
    await tap(next());
    expect(step()).toBe('check');
    expect(sheet()!.textContent).toContain(t('driver.shiftSheet.checkBody'));
    await tap(buttons(sheet()!, t('common.back'))[0]);
    expect(step()).toBe('vehicle');
    await tap(next());
    await tap(next());
    expect(step()).toBe('start');
    expect(startShift).not.toHaveBeenCalled();
    const go = buttons(sheet()!, t('driver.home.startShift'))[0] as HTMLButtonElement;
    expect(go.disabled).toBe(true); // no PIN yet
    const box = sheet()!.querySelector('#shift-pin') as HTMLInputElement;
    await act(async () => {
      box.value = '1'.repeat(PIN_LENGTH);
      box.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await settle();
    const ready = buttons(sheet()!, t('driver.home.startShift'))[0] as HTMLButtonElement;
    expect(ready.disabled).toBe(false);
    await tap(ready);
    expect(startShift).toHaveBeenCalledTimes(1);
    expect((startShift.mock.calls[0] as unknown[])[1]).toBe('veh_1');
    expect(sheet()).toBeNull();
  });

  it('where today is a step only for a driver with usual roads', async () => {
    await mount(offShift({ legs: [{ fromLabel: 'Nairobi', toLabel: 'Nakuru', from: { lat: -1.29, lng: 36.82 }, to: { lat: -0.3, lng: 36.08 } }] }));
    await tap(buttons(host, t('driver.home.startShift'))[0]);
    expect(sheet()!.textContent).toContain(t('common.stepOf', { at: 1, total: 4 }));
    await tap(sheet()!.querySelector('button[aria-pressed]') ?? undefined);
    await tap(buttons(sheet()!, t('common.next'))[0]);
    expect(step()).toBe('where');
    expect(sheet()!.textContent).toContain(t('driver.home.whereToday'));
  });

  it('off, with the reason pointed to, while a note says no shift can start', async () => {
    await mount(offShift({ driver: { did: 'did:driver:amos', status: 'ACTIVE', managerDid: 'did:fleet:kilima', stoppedByStaff: { reason: 'x', at: '2026-12-06T09:30:00.000Z' } } }));
    const first = host.querySelector('.scr__head')?.nextElementSibling as HTMLButtonElement;
    expect(first.disabled).toBe(true);
    expect(host.querySelector('[data-start-blocked]')?.textContent).toBe(t('driver.shiftSheet.blocked'));
  });

  it('where today: "Decide later" is chosen until a road is; a saved route is offered and goes with the shift (2026-12-21)', async () => {
    const startShift = vi.fn(async () => null);
    const trip = { tripId: 'trip_1', setBy: 'driver', from: { label: 'Athi River', lat: -1.45, lng: 36.98 }, to: { label: 'Machakos', lat: -1.52, lng: 37.26 }, days: [], zone: 'z', paused: false, skips: [], mine: true };
    await mount(offShift({ trips: [trip], legs: [{ fromLabel: 'Nairobi', toLabel: 'Nakuru', from: { lat: -1.29, lng: 36.82 }, to: { lat: -0.3, lng: 36.08 } }] }), actionsOf(startShift));
    await tap(buttons(host, t('driver.home.startShift'))[0]);
    await tap(sheet()!.querySelector('button[aria-pressed]') ?? undefined);
    await tap(buttons(sheet()!, t('common.next'))[0]);
    expect(step()).toBe('where');
    const later = sheet()!.querySelector('[data-road-later]')!;
    expect(later.getAttribute('aria-pressed')).toBe('true');
    expect(sheet()!.textContent).toContain(t('driver.shiftSheet.another'));
    const route = [...sheet()!.querySelectorAll('[data-step="where"] button[aria-pressed]')].find((b) => b.textContent?.includes('Machakos'))!;
    await tap(route);
    expect(route.getAttribute('aria-pressed')).toBe('true');
    expect(later.getAttribute('aria-pressed')).toBe('false');
    await tap(buttons(sheet()!, t('common.next'))[0]);
    await tap(buttons(sheet()!, t('common.next'))[0]);
    const box = sheet()!.querySelector('#shift-pin') as HTMLInputElement;
    await act(async () => {
      box.value = '1'.repeat(PIN_LENGTH);
      box.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await settle();
    await tap(buttons(sheet()!, t('driver.home.startShift'))[0]);
    expect((startShift.mock.calls[0] as unknown[])[2]).toEqual({ fromLabel: 'Athi River', from: { lat: -1.45, lng: 36.98 }, toLabel: 'Machakos', to: { lat: -1.52, lng: 37.26 } });
  });
});
