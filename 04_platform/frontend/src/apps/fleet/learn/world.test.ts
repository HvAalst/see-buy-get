import { describe, expect, it } from 'vitest';
import { t } from '../../../shared/i18n';
import type { PracticeAnswer, PracticeCall } from '../../../shared/learn/practice-boot';
import { stepAfter } from '../../../shared/learn/PracticeCoach';
import '../english';
import { PRACTICE_FLEET } from './boot';
import { managerSteps } from './coach';
import { CARD, DRIVER_CARD, DRIVER_ON, DRIVER_TIRED, LOAD, STILL_CASE, VEHICLE_DUE, fleetDates, fleetWorld } from './world';

/*
 * 2026-12-15 — THE EXAMPLE FLEET OF THE FLEET APP'S PRACTICE ROUND: what it answers the real app, in the shapes the server's own
 * answers have. (./practice-runs.test.ts runs the app itself against it.)
 */

const call = (method: string, path: string, body?: unknown, query = ''): PracticeCall => ({ method, path, query: new URLSearchParams(query), body });
const OFFICE = `/v1/sbg/fleet/managers/${PRACTICE_FLEET}`;
const data = <T>(a: PracticeAnswer | null | undefined): T => (a as { data: T }).data;

describe('the example fleet', () => {
  it('is in the country and money of whoever practises, Kenya’s where the address says neither, its live view never opened', () => {
    const et = fleetWorld(new URLSearchParams('country=ET&currency=ETB'));
    expect(data(et(call('GET', '/v1/sbg/fleet/dashboard')))).toMatchObject({ country: 'ET', currency: 'ETB', hours: { limit: 13 } });
    expect(data(fleetWorld(new URLSearchParams(''))(call('GET', '/v1/sbg/fleet/dashboard')))).toMatchObject({ country: 'KE', currency: 'KES' });
    expect(et(call('GET', '/v1/sbg/live'))?.refuse?.status).toBe(403);
    // An unknown read is answered with nothing; an unknown act is the round's to refuse (shared/learn/practice-boot.ts).
    expect(et(call('GET', '/v1/sbg/market/series'))).toBeNull();
    expect(et(call('POST', '/v1/sbg/fleet/drivers/x/uncouple'))).toBeNull();
  });

  it('shows one driver over the hours limit, and puts the load only on the driver on a shift with hours left, once', () => {
    const world = fleetWorld(new URLSearchParams('country=KE&currency=KES'));
    const dash = data<{ sessions: { list: Array<{ driverDid?: string; overLimit?: boolean }> } }>(world(call('GET', '/v1/sbg/fleet/dashboard')));
    expect(dash.sessions.list.filter((s) => s.overLimit).map((s) => s.driverDid)).toEqual([DRIVER_TIRED]);
    expect(data<{ rows: unknown[] }>(world(call('GET', `${OFFICE}/dispatch`, undefined, `driver=${DRIVER_ON}`))).rows).toHaveLength(1);
    expect(world(call('POST', `${OFFICE}/dispatch`, { freightId: LOAD, driverDid: DRIVER_TIRED }))?.refuse).toMatchObject({ status: 409, code: 'HOURS_EXCEEDED', detail: t('fleet.practice.world.notThisDriver') });
    expect(world(call('POST', `${OFFICE}/dispatch`, { freightId: LOAD, driverDid: DRIVER_ON }))?.status).toBe(201);
    expect(world(call('POST', `${OFFICE}/dispatch`, { freightId: LOAD, driverDid: DRIVER_ON }))?.refuse).toMatchObject({ status: 409, detail: t('fleet.practice.world.loadGone') });
    expect(data<{ rows: unknown[] }>(world(call('GET', `${OFFICE}/dispatch`, undefined, `driver=${DRIVER_ON}`))).rows).toEqual([]);
  });

  it('draws the renewed card as an example with its date, records a date only as a date, and keeps the answer to a vehicle standing still', () => {
    const world = fleetWorld(new URLSearchParams('country=KE&currency=KES'));
    const dates = fleetDates();
    const card = world(call('GET', `/v1/sbg/fleet/drivers/${DRIVER_CARD}/licence-card/${CARD}`));
    expect(card?.raw?.type).toBe('image/svg+xml');
    expect(card?.raw?.body).toContain(t('fleet.practice.world.cardNot'));
    expect(card?.raw?.body).not.toMatch(/<script|href=|on[a-z]+=|<image|<foreignObject/i);
    expect(world(call('POST', `/v1/sbg/fleet/drivers/${DRIVER_CARD}/licence`, { expiresAt: 'next year' }))?.refuse).toMatchObject({ status: 400, detail: t('fleet.practice.world.dateWanted') });
    expect(world(call('POST', `/v1/sbg/fleet/drivers/${DRIVER_CARD}/licence`, { expiresAt: dates.card }))?.status).toBe(201);
    // The date the driver typed is not the card's: the lesson's point.
    expect(dates.theirs).not.toBe(dates.card);

    expect(world(call('POST', `/v1/sbg/vehicles/${VEHICLE_DUE}/documents`, { insuranceExpiresAt: dates.insurance }))?.status).toBe(201);

    const answered = data<{ caseId: string; state: string; answer: { outcome: string } }>(world(call('POST', `${OFFICE}/standstill/${STILL_CASE}/answer`, { outcome: 'all_well' })));
    expect(answered).toMatchObject({ caseId: STILL_CASE, state: 'answered', answer: { outcome: 'all_well' } });
    expect(data<{ cases: Array<{ state: string }> }>(world(call('GET', `${OFFICE}/standstill`))).cases[0].state).toBe('answered');
  });

  it('says what was earned, what was paid and what is still owed', () => {
    const world = fleetWorld(new URLSearchParams('currency=EUR'));
    const s = data<{ earned: number; paid: number; unpaid: number; settlement: { currency: string; owed: number } }>(world(call('GET', `${OFFICE}/earnings/summary`)));
    expect(s.earned).toBeGreaterThan(s.paid);
    expect(s.unpaid).toBeCloseTo(s.earned - s.paid, 2);
    expect(s.settlement).toMatchObject({ currency: 'EUR' });
  });
});

describe('the steps of the round', () => {
  it('pass by themselves only once the app asked what each is about; reading is the reader’s tap', () => {
    const steps = managerSteps();
    expect(steps.map((s) => s.id)).toEqual(['still', 'papers', 'card', 'cardWhy', 'shift', 'tired', 'dispatch', 'money', 'moneyRead']);
    expect(steps.filter((s) => !s.done).map((s) => s.id)).toEqual(['cardWhy', 'tired', 'moneyRead']);
    expect(stepAfter(steps, 0, [])).toBe(0);
    expect(stepAfter(steps, 0, [call('POST', `${OFFICE}/standstill/${STILL_CASE}/answer`, { outcome: 'all_well' })])).toBe(1);
    expect(stepAfter(steps, 6, [call('POST', `${OFFICE}/dispatch`, { freightId: LOAD, driverDid: DRIVER_ON })])).toBe(7);
    for (const s of steps) expect(s.say(t)).not.toMatch(/^fleet\.practice\./);
  });
});
