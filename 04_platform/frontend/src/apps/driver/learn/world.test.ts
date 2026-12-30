import { describe, expect, it } from 'vitest';
import { t } from '../../../shared/i18n';
import type { PracticeAnswer, PracticeCall } from '../../../shared/learn/practice-boot';
import '../english';
import { PRACTICE_DRIVER } from './boot';
import { firstDaySteps } from './coach';
import { LOAD, LOAD_CODE, PLATE, VEHICLE, driverWorld } from './world';

/*
 * 2026-12-30 — THE EXAMPLE DAY OF THE DRIVER APP'S PRACTICE ROUND: what it answers the real app. (./practice-runs.test.ts runs the app itself
 * against it.)
 */
const call = (method: string, path: string, body?: unknown): PracticeCall => ({ method, path, query: new URLSearchParams(), body });
const mine = `/v1/sbg/fleet/drivers/${PRACTICE_DRIVER}`;
const data = <T>(a: PracticeAnswer | null | undefined): T => (a as { data: T }).data;

describe('the example day', () => {
  it('is in the country and money of whoever practises, and promises no pay', () => {
    const world = driverWorld(new URLSearchParams('country=NL&currency=EUR'));
    expect(data(world(call('GET', mine)))).toMatchObject({ workCountry: 'NL' });
    expect(data(world(call('GET', `${mine}/session`)))).toEqual({ active: false, currency: 'EUR' });
    world(call('POST', `${mine}/start-session`, { pin: '13524', vehicleId: VEHICLE }));
    expect(JSON.stringify(data(world(call('GET', `${mine}/claims`))))).not.toContain('lockedPrice');
  });

  it('wants five digits and the vehicle it names, and says so', () => {
    const world = driverWorld(new URLSearchParams(''));
    expect(world(call('POST', `${mine}/start-session`, { pin: '12', vehicleId: VEHICLE }))?.refuse).toMatchObject({ detail: t('driver.practice.world.fiveDigits') });
    expect(world(call('POST', `${mine}/start-session`, { pin: '13524', vehicleId: 'other' }))?.refuse).toMatchObject({ detail: t('driver.practice.world.thisVehicle', { plate: PLATE }) });
  });

  it('collects before it delivers, once each, and leaves what it is not about to the round to refuse', () => {
    const world = driverWorld(new URLSearchParams(''));
    const freight = (what: string) => world(call('POST', `/v1/sbg/dispatch/freight/${LOAD}/${what}`, {}));
    expect(freight('deliver')).toBeNull();
    expect(data(freight('pickup'))).toMatchObject({ status: 'in_transit' });
    expect(freight('pickup')).toBeNull();
    expect(data(freight('deliver'))).toMatchObject({ status: 'delivered' });
    expect(world(call('POST', `${mine}/leg`, {}))).toBeNull();
    expect(world(call('GET', '/v1/sbg/market/series'))).toBeNull();
  });
});

describe('the steps of a first day', () => {
  it('are four, each done by doing it, said with the app’s own words', () => {
    const steps = firstDaySteps();
    expect(steps.map((s) => s.id)).toEqual(['start', 'pickup', 'deliver', 'end']);
    for (const s of steps) {
      expect(s.done).toBeTypeOf('function');
      expect(s.say(t)).not.toMatch(/driver\.|\{/);
    }
    expect(steps[1].say(t)).toContain(LOAD_CODE);
  });
});
