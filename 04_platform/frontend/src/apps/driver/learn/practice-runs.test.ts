// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runHook } from '../../../shared/hookHarness';
import { t } from '../../../shared/i18n';
import { practiceFetch, type PracticeRun } from '../../../shared/learn/practice-boot';
import { stepAfter } from '../../../shared/learn/PracticeCoach';
import '../english';
import { purgeDriverTokens } from '../api';
import { useDriverApp } from '../useDriverApp';
import { DRIVER_KEPT_AS, DRIVER_LESSONS, DRIVER_TOKEN_PREFIX, PRACTICE_DRIVER, seedDriver } from './boot';
import { firstDaySteps } from './coach';
import { LOAD, LOAD_CODE, VEHICLE, driverLesson } from './world';

/*
 * 2026-12-30 — THE DRIVER APP ITSELF, RUN ON THE EXAMPLE DAY (the owner: "to actualy start using the app"). The app's own hook and its own
 * client run whole, as in a practice round: the example sign-in under the names the app reads, every call answered by the lesson's world,
 * none sent on. A change to the app that the example day no longer answers fails here, not in front of a new driver.
 */
function round() {
  seedDriver(localStorage, sessionStorage);
  const reached: string[] = [];
  const server = vi.fn(async (input: RequestInfo | URL) => {
    reached.push(input instanceof Request ? input.url : String(input));
    return new Response('null', { status: 200, headers: { 'content-type': 'application/json' } });
  });
  const told = new Set<() => void>();
  const run: PracticeRun = {
    lesson: 'first-day',
    asked: new URLSearchParams('country=ET&currency=ETB'),
    calls: [],
    listen: (fn) => {
      told.add(fn);
      return () => void told.delete(fn);
    },
    safe: true,
  };
  vi.stubGlobal('fetch', practiceFetch(run, Promise.resolve(driverLesson('first-day', run.asked)), server as unknown as typeof fetch, told));
  return { run, reached };
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

describe('the example sign-in', () => {
  it('is kept under the names the Driver app itself reads and keeps', () => {
    seedDriver(localStorage, sessionStorage);
    expect(localStorage.getItem(DRIVER_KEPT_AS)).toBe(PRACTICE_DRIVER);
    const key = DRIVER_TOKEN_PREFIX + PRACTICE_DRIVER;
    sessionStorage.setItem(`${DRIVER_TOKEN_PREFIX}did:sbg:driver:other`, 'another driver');
    purgeDriverTokens(PRACTICE_DRIVER);
    expect(sessionStorage.getItem(key)).toBe('practice');
    expect(sessionStorage.getItem(`${DRIVER_TOKEN_PREFIX}did:sbg:driver:other`)).toBeNull();
    expect(DRIVER_LESSONS).toEqual(['first-day']);
  });
});

describe('a first day, as the app runs it', () => {
  it('starts the shift with any five digits, collects the load, hands it over and ends the shift; each step passes by doing it, and nothing leaves the phone', async () => {
    const { run, reached } = round();
    const steps = firstDaySteps();
    const app = await runHook(() => useDriverApp());
    expect(app.current.state.phase).toBe('ready');
    expect(app.current.state.error).toBeNull();
    expect(app.current.state.driver).toMatchObject({ did: PRACTICE_DRIVER, displayName: t('driver.practice.world.driver'), workCountry: 'ET' });
    expect(app.current.state.session.active).toBe(false);
    expect(app.current.state.vehicles.map((v) => v.vehicleId)).toEqual([VEHICLE]);
    expect(stepAfter(steps, 0, run.calls)).toBe(0);

    await app.act(async (now) => void (await now.actions.startShift('73152', VEHICLE)));
    expect(app.current.state.session.active).toBe(true);
    expect(stepAfter(steps, 0, run.calls)).toBe(1);
    expect(app.current.state.claims.map((c) => [c.code, c.status])).toEqual([[LOAD_CODE, 'claimed']]);

    // Ended before the work is done: refused in words, and the day goes on.
    await app.act(async (now) => void (await now.actions.endShift()));
    expect(app.current.state.session.active).toBe(true);
    expect(app.current.state.error).toMatchObject({ detail: t('driver.practice.world.loadFirst', { code: LOAD_CODE }) });

    await app.act((now) => now.actions.pickupFreight(LOAD, { confirmed: ['secured', 'doors'], securementPhotoId: 'practice-photo' }));
    expect(app.current.state.claims.map((c) => c.status)).toEqual(['in_transit']);
    expect(stepAfter(steps, 1, run.calls)).toBe(2);

    await app.act((now) => now.actions.deliverFreight(LOAD, { confirmed: ['place', 'whole'], receiverName: 'Hana', podPhotoId: 'practice-photo' }));
    expect(app.current.state.claims).toEqual([]);
    expect(stepAfter(steps, 2, run.calls)).toBe(3);

    await app.act(async (now) => void (await now.actions.endShift()));
    expect(app.current.state.session.active).toBe(false);
    expect(stepAfter(steps, 3, run.calls)).toBe(4);
    expect(reached).toEqual([]);
    await app.stop();
  });
});
