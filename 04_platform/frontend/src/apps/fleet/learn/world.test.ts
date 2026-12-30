import { describe, expect, it } from 'vitest';
import { t } from '../../../shared/i18n';
import type { PracticeAnswer, PracticeCall } from '../../../shared/learn/practice-boot';
import { stepAfter } from '../../../shared/learn/PracticeCoach';
import '../english';
import { PRACTICE_FLEET } from './boot';
import { managerSteps } from './coach';
import { doingNow } from '../driverNow';
import type { DashboardView, DispatchView, DriverRow } from '../types';
import type { ManifestView } from '../../../shared/ui/ManifestSheet';
import { CARD, DRIVER_CARD, DRIVER_ON, DRIVER_RESTING, DRIVER_TIRED, LOAD, LOAD_CODE, STILL_CASE, VEHICLE_DUE, VEHICLE_ON, VEHICLE_TIRED, fleetDates, fleetWorld } from './world';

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

  /* 2026-12-30 — the owner: "What is aboard, it returns empty in the practice fleet. It should carry atleast what is aboard and the remaining empty space". */
  it('says what is aboard each vehicle on a shift and the room left, the same on every screen, and a load put on the driver takes its room', () => {
    const world = fleetWorld(new URLSearchParams('country=KE&currency=KES'));
    const aboard = (vehicleId: string) => data<ManifestView>(world(call('GET', `${OFFICE}/vehicles/${vehicleId}/manifest`)));
    const driver = (did: string) => data<DriverRow[]>(world(call('GET', '/v1/sbg/fleet/drivers'))).find((d) => d.did === did)!;
    const office = () => data<DispatchView>(world(call('GET', `${OFFICE}/dispatch`))).drivers[0].remainingKg;
    const moving = () => data<DashboardView>(world(call('GET', '/v1/sbg/fleet/dashboard'))).cargo;

    const before = aboard(VEHICLE_ON);
    expect(before.items.map((i) => [i.kind, i.state])).toEqual([['freight', 'aboard'], ['bag', 'aboard']]);
    expect(before.room).toMatchObject({ capacityKg: 10_000, aboardKg: 2_424, toCollectKg: 0, freeKg: 7_576, bagPlaces: 12, freeBagPlaces: 11 });
    expect(aboard(VEHICLE_TIRED).room).toMatchObject({ freeKg: 5_600, spaceM3: 45, freeM3: 23 });
    // No shift, nothing aboard: only a vehicle on a shift has a list.
    expect(world(call('GET', `${OFFICE}/vehicles/${VEHICLE_DUE}/manifest`))?.refuse?.status).toBe(404);

    world(call('POST', `${OFFICE}/dispatch`, { freightId: LOAD, driverDid: DRIVER_ON }));
    const after = aboard(VEHICLE_ON);
    expect(after.items[after.items.length - 1]).toMatchObject({ ref: LOAD_CODE, state: 'to_collect' });
    expect(after.room).toMatchObject({ toCollectKg: 1_200, freeKg: 6_376 });
    expect(driver(DRIVER_ON).now?.carrying).toMatchObject({ aboard: 2, toCollect: 1, room: after.room });
    expect(office()).toBe(6_376);
    expect(moving()).toMatchObject({ count: 4, totalKg: 2_424 + 1_200 + 6_400 });

    const csv = world(call('GET', `${OFFICE}/vehicles/${VEHICLE_ON}/manifest/export`))?.raw;
    expect(csv?.type).toBe('text/csv');
    expect(csv?.body.split('\r\n')).toHaveLength(4);
  });

  it('shows a driver at work, one past the hours, one off duty and one resting', () => {
    const list = data<DriverRow[]>(fleetWorld(new URLSearchParams(''))(call('GET', '/v1/sbg/fleet/drivers')));
    const doing = (did: string) => doingNow(list.find((d) => d.did === did), undefined);
    expect(doing(DRIVER_ON)).toMatchObject({ state: 'working', over: false });
    expect(doing(DRIVER_TIRED)).toMatchObject({ state: 'working', over: true });
    expect(doing(DRIVER_CARD)).toMatchObject({ state: 'off' });
    expect(doing(DRIVER_RESTING)).toMatchObject({ state: 'resting' });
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
    expect(steps.map((s) => s.id)).toEqual(['still', 'papers', 'card', 'cardWhy', 'invite', 'shift', 'tired', 'dispatch', 'money', 'moneyRead']);
    expect(steps.filter((s) => !s.done).map((s) => s.id)).toEqual(['cardWhy', 'tired', 'moneyRead']);
    expect(stepAfter(steps, 0, [])).toBe(0);
    expect(stepAfter(steps, 0, [call('POST', `${OFFICE}/standstill/${STILL_CASE}/answer`, { outcome: 'all_well' })])).toBe(1);
    expect(stepAfter(steps, 7, [call('POST', `${OFFICE}/dispatch`, { freightId: LOAD, driverDid: DRIVER_ON })])).toBe(8);
    for (const s of steps) expect(s.say(t)).not.toMatch(/^fleet\.practice\./);
  });
});
