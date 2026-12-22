// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { ArrivalCard } from './screens/ArrivalCard';
import { arrivalOf, atLegEnd, headingOf } from './arrival';
import { roadOf } from '../fleet/logic';
import { onShift, runDriverApp, standInPhone, standInServer } from './hookHarness';
import type { DeclaredLegView } from './types';

/*
 * 2026-12-22 — AT THE END OF THE ROAD (the owner, driving: "when I reached the destination of my route, the app didn't give any
 * response as if it was not aware of its environment at all"; and "see how it affects the fleet as well").
 */
const src = (rel: string) => readFileSync(resolve(__dirname, rel), 'utf8').replace(/\r\n/g, '\n');
const END = { lat: -1.2921, lng: 36.8219 };
const leg = (over: Partial<DeclaredLegView> = {}): DeclaredLegView => ({ kind: 'leg', fromLabel: 'Thika', from: { lat: -1.03, lng: 37.07 }, toLabel: 'Westlands', to: END, declaredAt: '2026-12-22T07:00:00Z', ...over });

describe('the end of the road, said by the Driver app', () => {
  it('is within 300 m of the end; then the top bar heads nowhere, and the card waits until it is put away for this road', () => {
    expect(atLegEnd(leg(), { lat: END.lat + 0.002, lng: END.lng })).toBe(true); // ~220 m
    expect(atLegEnd(leg(), { lat: END.lat + 0.005, lng: END.lng })).toBe(false); // ~560 m
    expect(headingOf(leg())).toEqual(expect.objectContaining({ toLabel: 'Westlands' }));
    const there = leg({ arrivedAt: '2026-12-22T09:10:00Z' });
    expect(headingOf(there)).toBeNull();
    expect(arrivalOf(leg(), null)).toBeNull();
    expect(arrivalOf(there, null)).toBe(there);
    expect(arrivalOf(there, there.declaredAt)).toBeNull();
    // Put away for a road said before, not for this one.
    expect(arrivalOf(there, '2026-12-21T07:00:00Z')).toBe(there);
    expect(arrivalOf({ kind: 'area', radiusKm: 5, declaredAt: 'x' }, null)).toBeNull();
  });

  it('the app notices it from the phone, and “Route done” tells the server and takes the road off the shift', async () => {
    const phone = standInPhone();
    const vibrate = vi.fn();
    Object.defineProperty(globalThis.navigator, 'vibrate', { value: vibrate, configurable: true });
    const server = standInServer(
      onShift({
        session: { data: { active: true, currency: 'KES', vehicle: { vehicleId: 'veh_1', qr: 'Q1', plate: 'KDA 100A', vehicleClass: 'van', capacityKg: 800, pricePerKm: 40, maxParcelKg: 30, allowsFragile: true, coldChain: false, carriesBulk: false, verified: true }, assignment: { assignmentId: 'as_1', vehicleId: 'veh_1', work: leg() } } },
      }),
    );
    const app = await runDriverApp(server);
    try {
      await phone.moved({ lat: END.lat + 0.02, lng: END.lng }); // 2 km out
      expect(app.state.session.assignment?.work).not.toHaveProperty('arrivedAt');
      await phone.moved({ lat: END.lat + 0.001, lng: END.lng });
      expect((app.state.session.assignment?.work as DeclaredLegView).arrivedAt).toEqual(expect.any(String));
      expect(vibrate).toHaveBeenCalledTimes(1);
      // A second position there says nothing new.
      await phone.moved({ lat: END.lat, lng: END.lng });
      expect(vibrate).toHaveBeenCalledTimes(1);
      await app.act((a) => a.legDone());
      expect(server.called('legDone')).toEqual([[app.did]]);
      expect(app.state.session.assignment?.work).toBeUndefined();
    } finally {
      app.stop();
    }
  });

  it('“Not now” puts the card away for this road', async () => {
    standInPhone();
    const server = standInServer(
      onShift({
        session: { data: { active: true, currency: 'KES', vehicle: { vehicleId: 'veh_1', qr: 'Q1', plate: 'KDA 100A', vehicleClass: 'van', capacityKg: 800, pricePerKm: 40, maxParcelKg: 30, allowsFragile: true, coldChain: false, carriesBulk: false, verified: true }, assignment: { assignmentId: 'as_1', vehicleId: 'veh_1', work: leg({ arrivedAt: '2026-12-22T09:10:00Z' }) } } },
      }),
    );
    const app = await runDriverApp(server);
    try {
      expect(arrivalOf(app.state.session.assignment?.work, app.state.arrivalPutAway)).not.toBeNull();
      await app.act((a) => a.putArrivalAway());
      expect(arrivalOf(app.state.session.assignment?.work, app.state.arrivalPutAway)).toBeNull();
    } finally {
      app.stop();
    }
  });
});

describe('the arrival card', () => {
  let host: HTMLElement;
  afterEach(() => {
    render(null, host);
    host.remove();
  });

  it('says where they are and offers each next step in one tap', async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    const on = { done: vi.fn(), back: vi.fn(), end: vi.fn(), later: vi.fn() };
    await act(async () => {
      render(<ArrivalCard leg={leg({ arrivedAt: 'x' })} busy={null} onDone={on.done} onWayBack={on.back} onEndShift={on.end} onLater={on.later} />, host);
    });
    expect(host.textContent).toContain(t('driver.arrived.title', { place: 'Westlands' }));
    await tap(withText(host, 'button', t('driver.arrived.done')));
    await tap(withText(host, 'button', t('driver.arrived.wayBack', { place: 'Thika' })));
    await tap(withText(host, 'button', t('driver.arrived.endShift')));
    await tap(withText(host, 'button', t('driver.arrived.later')));
    expect([on.done, on.back, on.end, on.later].map((f) => f.mock.calls.length)).toEqual([1, 1, 1, 1]);
  });

  it('is shown over every screen on a shift, and the top bar follows the shift’s road', () => {
    const app = src('./app.tsx');
    expect(app).toContain('driverWorkLine(state.session, headingOf(state.session.assignment?.work)');
    expect(app).toMatch(/\{onShift && arrival \? \(\n\s+<ArrivalCard /);
  });
});

describe('the fleet office’s list of drivers on duty', () => {
  it('says the road a driver is on, where they arrived and when, or nothing', () => {
    expect(roadOf({ work: { kind: 'leg', toLabel: 'Westlands' } })).toEqual({ heading: 'Westlands' });
    expect(roadOf({ work: { kind: 'leg', toLabel: 'Westlands', arrivedAt: '2026-12-22T09:10:00Z' } })).toEqual({ arrived: 'Westlands', at: '2026-12-22T09:10:00Z' });
    expect(roadOf({ lastArrival: { label: 'Westlands', at: '2026-12-22T09:10:00Z' } })).toEqual({ arrived: 'Westlands', at: '2026-12-22T09:10:00Z' });
    expect(roadOf({ work: { kind: 'area', radiusKm: 5 } })).toBeNull();
    expect(roadOf({})).toBeNull();
    expect(src('../fleet/screens/SessionsScreen.tsx')).toContain('<RoadPill road={roadOf(a)} />');
  });
});
