// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../../shared/i18n';
import { runHook } from '../../../shared/hookHarness';
import { practiceFetch, type PracticeRun } from '../../../shared/learn/practice-boot';
import { stepAfter } from '../../../shared/learn/PracticeCoach';
import '../english';
import { createMdpClient, purgeMdpTokens, readDid, tabSignIn } from '../api';
import { useMdpApp } from '../useMdpApp';
import { HUB_LESSONS, HUB_TOKEN_PREFIX, PRACTICE_HUB, PRACTICE_HUB_ID, seedHub } from './boot';
import { feesSteps, floorSteps } from './coach';
import { ARRIVAL, ARRIVAL_UNITS, BADGE, BAG_IN, BAG_IN_CHECK, BAG_IN_MISREAD, BAG_IN_SEAL, BAG_OUT, FOUND_KG, PARCEL_ABROAD, PARCEL_SORT, PARCEL_WEIGH, hubFees, hubLesson } from './world';

/*
 * 2026-12-15 — THE HUB APP ITSELF, RUN ON THE EXAMPLE HUB (the owner: "build the practice round for hub and fleet"). The app's
 * own hook and its own client run whole, as in a practice round: the example sign-in under the names the app reads, every call
 * answered by the lesson's world, none sent on. A change to the app that the example hub no longer answers fails here, not in
 * front of somebody learning.
 */

function round(lesson: 'floor' | 'fees') {
  seedHub(localStorage, sessionStorage);
  const reached: string[] = [];
  const server = vi.fn(async (input: RequestInfo | URL) => {
    reached.push(input instanceof Request ? input.url : String(input));
    return new Response('null', { status: 200, headers: { 'content-type': 'application/json' } });
  });
  const told = new Set<() => void>();
  const run: PracticeRun = {
    lesson,
    asked: new URLSearchParams('country=KE&currency=KES'),
    calls: [],
    listen: (fn) => {
      told.add(fn);
      return () => void told.delete(fn);
    },
    safe: true,
  };
  vi.stubGlobal('fetch', practiceFetch(run, Promise.resolve(hubLesson(lesson, run.asked)), server as unknown as typeof fetch, told));
  return { run, reached };
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

describe('the example sign-in', () => {
  it('is kept under the names the Hub app itself reads and keeps', () => {
    seedHub(localStorage, sessionStorage);
    expect(readDid()).toBe(PRACTICE_HUB);
    expect(tabSignIn(PRACTICE_HUB)).toBe('practice');
    // The app keeps the token of the hub that is signed in and drops every other: the example's is one of its own.
    sessionStorage.setItem(`${HUB_TOKEN_PREFIX}did:sbg:mdp:other`, 'another hub');
    purgeMdpTokens(PRACTICE_HUB);
    expect(tabSignIn(PRACTICE_HUB)).toBe('practice');
    expect(sessionStorage.getItem(`${HUB_TOKEN_PREFIX}did:sbg:mdp:other`)).toBeNull();
    expect(HUB_LESSONS).toEqual(['floor', 'fees']);
  });
});

describe('“Receiving and sending bags on the floor”, as the app runs it', () => {
  it('receives the example bag on its seal after a misread, sorts and weighs, takes a parcel from abroad, and loads a bag out', async () => {
    const { run, reached } = round('floor');
    const steps = floorSteps();
    const app = await runHook(() => useMdpApp());
    expect(app.current.state.phase).toBe('ready');
    expect(app.current.state.hub).toMatchObject({ mdpId: PRACTICE_HUB_ID, name: t('mdp.practice.world.hub'), country: 'KE', currency: 'KES' });
    expect(app.current.state.error).toBeNull();
    // The app is signed in as the example hub's owner: no person on its floor is asked for.
    expect(app.current.state.staff ?? null).toBeNull();

    await app.act((now) => now.actions.setForm({ dropCode: BAG_IN, dropCheck: BAG_IN_CHECK.replace(/\s/g, '') }));
    await app.act((now) => now.actions.lookDropBag());
    expect(app.current.state.drop.bag).toMatchObject({ closedWith: 'seal' });
    expect(stepAfter(steps, 1, run.calls)).toBe(2);

    // The seal misread: refused, counted as the server counts, never held.
    let refused: string | null = null;
    await app.act(async (now) => void (refused = await now.actions.submitDrop({ sealNumber: BAG_IN_MISREAD, photoRef: 'practice-photo', asClosed: true })));
    expect(refused).toBe('SEAL_MISMATCH');
    expect(app.current.state.drop).toMatchObject({ mismatch: BAG_IN_MISREAD, tries: { wrong: 1, holdsAt: 3 } });
    expect(stepAfter(steps, 2, run.calls)).toBe(3);
    expect(stepAfter(steps, 4, run.calls)).toBe(4);

    await app.act(async (now) => void (refused = await now.actions.submitDrop({ sealNumber: BAG_IN_SEAL, photoRef: 'practice-photo', asClosed: true })));
    expect(refused).toBeNull();
    expect(app.current.state.error).toBeNull();
    expect(app.current.state.queue).toEqual(expect.arrayContaining([PARCEL_SORT, PARCEL_WEIGH]));
    expect(stepAfter(steps, 4, run.calls)).toBe(5);

    await app.act((now) => now.actions.submitSort(PARCEL_SORT));
    expect(app.current.state.error).toBeNull();
    expect(stepAfter(steps, 5, run.calls)).toBe(6);

    // Weighing, the parcel from abroad and reading a badge are the screens' own calls, made through the app's own client.
    const api = createMdpClient(PRACTICE_HUB).api;
    const weighed = await api.weigh(PRACTICE_HUB_ID, PARCEL_WEIGH, FOUND_KG);
    expect(weighed.error).toBeFalsy();
    expect(weighed.data).toMatchObject({ parcelId: PARCEL_WEIGH, differs: true });
    expect(stepAfter(steps, 6, run.calls)).toBe(7);
    expect((await api.abroad(PRACTICE_HUB_ID)).error).toBeFalsy();
    expect((await api.receiveAbroad(PRACTICE_HUB_ID, PARCEL_ABROAD)).error).toBeFalsy();
    expect((await api.customsAbroad(PRACTICE_HUB_ID, PARCEL_ABROAD, { outcome: 'released' })).error).toBeFalsy();
    expect(stepAfter(steps, 7, run.calls)).toBe(8);
    const badge = await api.readBadge(BADGE);
    expect(badge.data).toMatchObject({ name: t('mdp.practice.world.driver') });
    expect(String((badge.data as { photo?: string }).photo)).toMatch(/^data:image\/svg\+xml/);

    await app.act((now) => now.actions.setForm({ badge: BADGE, loadCode: BAG_OUT }));
    await app.act((now) => now.actions.submitLoad());
    expect(app.current.state.error).toBeNull();
    expect(app.current.state.loaded.map((b) => b.code)).toEqual([BAG_OUT]);
    expect(stepAfter(steps, 8, run.calls)).toBe(9);

    // Not one call went to a server.
    expect(reached).toEqual([]);
    await app.stop();
  });
});

describe('“The hub’s fees”, as the app runs it', () => {
  it('sets a fee up to the ceiling at once, one above it waits, takes the bulk arrival in, and reads what was earned', async () => {
    const { run, reached } = round('fees');
    const steps = feesSteps(run.asked);
    const fees = hubFees('KES');
    const app = await runHook(() => useMdpApp());
    expect(app.current.state.phase).toBe('ready');
    const api = createMdpClient(PRACTICE_HUB).api;
    expect((await api.earnings(PRACTICE_HUB_ID)).error).toBeFalsy();
    expect(stepAfter(steps, 0, run.calls)).toBe(1);
    expect((await api.ratesNear()).error).toBeFalsy();
    expect(stepAfter(steps, 2, run.calls)).toBe(3);

    await app.act((now) => now.actions.setPrice(fees.lower));
    expect(app.current.state.error).toBeNull();
    expect(app.current.state.hub).toMatchObject({ pricePerParcel: fees.lower });
    expect(stepAfter(steps, 3, run.calls)).toBe(4);

    await app.act((now) => now.actions.setPrice(fees.above));
    expect(app.current.state.error).toBeNull();
    // The fee as it was stands; the one asked waits for SeeBuyGet staff.
    expect(app.current.state.hub).toMatchObject({ pricePerParcel: fees.lower, feeAsked: { pricePerParcel: fees.above } });
    expect(stepAfter(steps, 4, run.calls)).toBe(5);

    await app.act((now) => now.actions.openArrival(ARRIVAL));
    await app.act((now) => now.actions.receiveArrival(ARRIVAL_UNITS + 1, ''));
    expect(app.current.state.error).toMatchObject({ status: 409, detail: t('mdp.practice.world.moreUnits', { units: ARRIVAL_UNITS }) });
    await app.act((now) => now.actions.receiveArrival(ARRIVAL_UNITS, ''));
    expect(app.current.state.arrivals?.arrivals.find((a) => a.arrivalId === ARRIVAL)).toMatchObject({ state: 'receiving' });
    expect(stepAfter(steps, 6, run.calls)).toBe(7);

    expect((await api.earningsLines(PRACTICE_HUB_ID, 'this', 'sort')).error).toBeFalsy();
    expect(stepAfter(steps, 7, run.calls)).toBe(8);

    // Something the lessons are not about (renaming the hub): refused in words, and the hub is as it was.
    expect((await api.renameHub(PRACTICE_HUB_ID, 'Another name')).error).toMatchObject({ status: 409, detail: t('learn.practice.notPart') });
    expect(reached).toEqual([]);
    await app.stop();
  });
});
