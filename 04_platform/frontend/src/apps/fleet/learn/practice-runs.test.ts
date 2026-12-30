// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../../shared/i18n';
import { runHook } from '../../../shared/hookHarness';
import { practiceFetch, type PracticeRun } from '../../../shared/learn/practice-boot';
import { stepAfter } from '../../../shared/learn/PracticeCoach';
import '../english';
import { createFleetClient, purgeFleetTokens, readManager } from '../api';
import { standstillApi } from '../standstill';
import { useFleetApp } from '../useFleetApp';
import { FLEET_LESSONS, FLEET_TOKEN_PREFIX, PRACTICE_FLEET, seedFleet } from './boot';
import { managerSteps } from './coach';
import { DRIVER_CARD, DRIVER_NEW, DRIVER_ON, DRIVER_TIRED, LOAD, STILL_CASE, VEHICLE_DUE, fleetDates, fleetLesson } from './world';

/*
 * 2026-12-15 — THE FLEET APP ITSELF, RUN ON THE EXAMPLE FLEET (the owner: "build the practice round for hub and fleet"). The
 * app's own hook and its own client run whole, as in a practice round: the example sign-in under the names the app reads, every
 * call answered by the lesson's world, none sent on. A change to the app that the example fleet no longer answers fails here,
 * not in front of somebody learning.
 */

function round() {
  seedFleet(localStorage, sessionStorage);
  const reached: string[] = [];
  const server = vi.fn(async (input: RequestInfo | URL) => {
    reached.push(input instanceof Request ? input.url : String(input));
    return new Response('null', { status: 200, headers: { 'content-type': 'application/json' } });
  });
  const told = new Set<() => void>();
  const run: PracticeRun = {
    lesson: 'manager',
    asked: new URLSearchParams('country=KE&currency=KES'),
    calls: [],
    listen: (fn) => {
      told.add(fn);
      return () => void told.delete(fn);
    },
    safe: true,
  };
  vi.stubGlobal('fetch', practiceFetch(run, Promise.resolve(fleetLesson('manager', run.asked)), server as unknown as typeof fetch, told));
  return { run, reached };
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

describe('the example sign-in', () => {
  it('is kept under the names the Fleet app itself reads and keeps, the company said in the reader’s words', () => {
    seedFleet(localStorage, sessionStorage);
    expect(readManager()).toEqual({ did: PRACTICE_FLEET, company: t('fleet.myFleetFallback') });
    const key = FLEET_TOKEN_PREFIX + PRACTICE_FLEET;
    expect(sessionStorage.getItem(key)).toBe('practice');
    sessionStorage.setItem(`${FLEET_TOKEN_PREFIX}did:sbg:fleet:other`, 'another office');
    purgeFleetTokens(PRACTICE_FLEET);
    expect(sessionStorage.getItem(key)).toBe('practice');
    expect(sessionStorage.getItem(`${FLEET_TOKEN_PREFIX}did:sbg:fleet:other`)).toBeNull();
    expect(FLEET_LESSONS).toEqual(['manager']);
  });
});

describe('“Running the fleet office”, as the app runs it', () => {
  it('answers a vehicle standing still, renews a paper and a licence, puts a vehicle on a list and a load on the driver who may take it', async () => {
    const { run, reached } = round();
    const steps = managerSteps();
    const dates = fleetDates();
    const app = await runHook(() => useFleetApp());
    expect(app.current.state.phase).toBe('ready');
    expect(app.current.state.error).toBeNull();
    expect(app.current.state.manager).toMatchObject({ did: PRACTICE_FLEET });
    expect(app.current.state.drivers.map((d) => d.did)).toEqual(expect.arrayContaining([DRIVER_ON, DRIVER_CARD, DRIVER_TIRED]));
    expect(app.current.state.vehicles.length).toBe(3);
    expect(app.current.state.dashboard).toMatchObject({ currency: 'KES' });

    // The standing-still card is the screen's own, through the app's own client.
    const client = createFleetClient(PRACTICE_FLEET);
    const still = standstillApi(client.client.sbg, PRACTICE_FLEET);
    const seen = await still.view();
    expect(seen.error).toBeFalsy();
    expect(JSON.stringify(seen.data)).toContain(STILL_CASE);
    const answered = await still.answer(STILL_CASE, 'all_well');
    expect(answered.error).toBeFalsy();
    expect(stepAfter(steps, 0, run.calls)).toBe(1);

    await app.act((now) => now.actions.setVehiclePapers(VEHICLE_DUE, { insuranceExpiresAt: dates.insurance }));
    expect(app.current.state.error).toBeNull();
    expect(stepAfter(steps, 1, run.calls)).toBe(2);

    // The card's picture is the office's to read: an example, its date on it.
    const card = await client.api.driverCard(DRIVER_CARD, 'practice-card');
    expect(card.error).toBeFalsy();
    expect(card.data).toBeInstanceOf(Blob);
    const svg = await (card.data as unknown as Blob).text();
    expect(svg).toContain(t('fleet.practice.world.cardNot'));
    let refused = await app.current.actions.renewLicence(DRIVER_CARD, { expiresAt: 'soon' });
    expect(refused).toMatchObject({ status: 400 });
    await app.act(async (now) => void (refused = await now.actions.renewLicence(DRIVER_CARD, { expiresAt: dates.card })));
    expect(refused).toBeNull();
    expect(stepAfter(steps, 2, run.calls)).toBe(3);

    // A driver who is not in the app yet: invited, and their line says so.
    const asksIn = await client.client.sbg.request((c) => c.POST('/v1/sbg/fleet/drivers/{did}/invite', { params: { path: { did: DRIVER_NEW } }, body: { lang: 'sw' } }));
    expect(asksIn.data).toMatchObject({ lang: 'sw', phoneEnding: '000', again: false });
    expect(stepAfter(steps, 4, run.calls)).toBe(5);
    await app.act((now) => now.actions.refresh());
    expect(app.current.state.drivers.find((d) => d.did === DRIVER_NEW)?.start).toMatchObject({ state: 'sent' });

    await app.act((now) => now.actions.setCForm({ driverDid: DRIVER_CARD, vehicleId: VEHICLE_DUE }));
    await app.act((now) => now.actions.couple());
    expect(app.current.state.error).toBeNull();
    expect(stepAfter(steps, 5, run.calls)).toBe(6);

    // A load on the driver over the hours limit is refused; on the one on a shift, with hours left, it goes.
    await app.act((now) => now.actions.assignLoad(LOAD, DRIVER_TIRED, 'EX-LD-1', 'C'));
    expect(app.current.state.error).toMatchObject({ status: 409, detail: t('fleet.practice.world.notThisDriver') });
    // Refused is not done: the step waits for the driver who may take it.
    expect(stepAfter(steps, 7, run.calls)).toBe(7);
    await app.act((now) => now.actions.assignLoad(LOAD, DRIVER_ON, 'EX-LD-1', 'A'));
    expect(app.current.state.error).toBeNull();
    expect(stepAfter(steps, 7, run.calls)).toBe(8);

    const money = await client.api.earningsSummary(PRACTICE_FLEET, {});
    expect(money.error).toBeFalsy();
    expect(stepAfter(steps, 8, run.calls)).toBe(9);

    // Something the lesson is not about (ending a driver's shift): refused in words.
    expect((await client.api.uncouple(DRIVER_ON)).error).toMatchObject({ status: 409, detail: t('learn.practice.notPart') });
    expect(reached).toEqual([]);
    await app.stop();
  });
});
