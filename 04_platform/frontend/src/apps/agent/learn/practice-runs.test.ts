// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'preact/test-utils';
import { t } from '../../../shared/i18n';
import { runHook, settle } from '../../../shared/hookHarness';
import { practiceFetch, type PracticeRun } from '../../../shared/learn/practice-boot';
import { stepAfter } from '../../../shared/learn/PracticeCoach';
import '../english';
import { purgeAgentTokens, readDid } from '../api';
import { useAgentApp } from '../useAgentApp';
import { PRACTICE_SHOP, SHOP_LESSONS, SHOP_TOKEN_PREFIX, seedShop } from './boot';
import { takeInSteps } from './coach';
import { BOOKED_ELSEWHERE, BOOKED_HERE, shopLesson } from './world';

/*
 * 2026-12-14 — THE SHOP APP ITSELF, RUN ON THE EXAMPLE SHOP (the owner: "we initiate on guided learning on real screens").
 * The app's own hook and its own client run whole, as in a practice round: the example sign-in under the names the app
 * reads, every call answered by the lesson's world, none sent on. A change to the app that the example shop no longer
 * answers fails here, not in front of somebody learning.
 */

/** As long as the take-in screen waits before it looks a typed number up, and a little more. */
const pause = (ms: number) => act(async () => void (await new Promise((done) => setTimeout(done, ms))));

function round() {
  seedShop(localStorage, sessionStorage);
  const reached: string[] = [];
  const server = vi.fn(async (input: RequestInfo | URL) => {
    reached.push(input instanceof Request ? input.url : String(input));
    return new Response('null', { status: 200, headers: { 'content-type': 'application/json' } });
  });
  const told = new Set<() => void>();
  const run: PracticeRun = {
    lesson: 'take-in',
    asked: new URLSearchParams('country=KE&currency=KES'),
    calls: [],
    listen: (fn) => {
      told.add(fn);
      return () => void told.delete(fn);
    },
    safe: true,
  };
  vi.stubGlobal('fetch', practiceFetch(run, Promise.resolve(shopLesson('take-in', run.asked)), server as unknown as typeof fetch, told));
  return { run, reached };
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

describe('the example sign-in', () => {
  it('is kept under the names the Shop app itself reads and keeps', () => {
    seedShop(localStorage, sessionStorage);
    expect(readDid()).toBe(PRACTICE_SHOP);
    const key = SHOP_TOKEN_PREFIX + PRACTICE_SHOP;
    // The app keeps the token of the shop that is signed in and drops every other: the example's is one of its own.
    sessionStorage.setItem(`${SHOP_TOKEN_PREFIX}did:sbg:pudo:other`, 'another shop');
    purgeAgentTokens(PRACTICE_SHOP);
    expect(sessionStorage.getItem(key)).toBe('practice');
    expect(sessionStorage.getItem(`${SHOP_TOKEN_PREFIX}did:sbg:pudo:other`)).toBeNull();
    purgeAgentTokens(null);
    expect(sessionStorage.getItem(key)).toBeNull();
    expect(SHOP_LESSONS).toContain('take-in');
  });
});

describe('“Taking in a booked parcel”, as the app runs it', () => {
  it('opens as the example shop, takes the booked parcel in with its example label, and is refused the one booked elsewhere', async () => {
    const { run, reached } = round();
    const steps = takeInSteps();
    const app = await runHook(() => useAgentApp());
    expect(app.current.state.phase).toBe('ready');
    expect(app.current.state.agent).toMatchObject({ did: PRACTICE_SHOP, shopName: t('agent.learn.world.shop'), currency: 'KES', status: 'ACTIVE' });
    expect(app.current.state.error).toBeNull();
    // The parcel booked for this shop holds a place on its shelf, as a real booking does (the home screen asks for the shelf).
    await app.act((now) => now.actions.loadShelf());
    expect(app.current.state.shelf).toMatchObject({ capacity: 12, held: 1 });
    expect(app.current.state.shelf?.expected).toMatchObject([{ parcelId: BOOKED_HERE }]);

    await app.act((now) => now.actions.go('accept'));
    await app.act((now) => now.actions.setAccept({ parcelId: BOOKED_HERE }));
    await pause(450);
    await settle();
    expect(app.current.state.preMintState).toBe('ready');
    expect(app.current.state.preMint).toMatchObject({ parcelId: BOOKED_HERE, kind: 'peer_send', intakeReady: true, cashDue: 350, currency: 'KES' });
    expect(stepAfter(steps, 1, run.calls)).toBe(2);

    // Without its photograph the app itself does not take it in.
    await app.act((now) => now.actions.submitIntake());
    expect(app.current.state.intakeDone).toBeNull();
    expect(run.calls.some((c) => c.method === 'POST' && c.path.endsWith('/intake'))).toBe(false);

    await app.act((now) => now.actions.setIntakePhoto('practice-photo'));
    await app.act((now) => now.actions.submitIntake());
    expect(app.current.state.error).toBeNull();
    expect(app.current.state.intakeDone).toMatchObject({ parcelId: BOOKED_HERE, kind: 'peer_send', cashDue: 350, currency: 'KES' });
    expect(app.current.state.intakeDone?.label?.svg).toContain(t('agent.learn.world.label'));
    expect(app.current.state.intakeDone?.label?.trackingKey).toBeUndefined();
    expect(stepAfter(steps, 4, run.calls)).toBe(5);

    await app.act((now) => now.actions.dismissIntakeDone());
    await app.act((now) => now.actions.setAccept({ parcelId: BOOKED_ELSEWHERE }));
    await pause(450);
    await settle();
    expect(app.current.state.preMintState).toBe('error');
    expect(app.current.state.preMintError).toMatchObject({ status: 403, code: 'WRONG_PUDO', detail: t('agent.learn.world.otherShop') });
    expect(stepAfter(steps, 6, run.calls)).toBe(7);

    // Something the lesson is not about (closing the shop): refused in words, and the shop is as it was.
    await app.act((now) => now.actions.setOpen(false));
    expect(app.current.state.error).toMatchObject({ status: 409, detail: t('learn.practice.notPart') });
    expect(app.current.state.agent?.openState).toBe('open');

    // Not one call went to a server.
    expect(reached).toEqual([]);
    await app.stop();
  });
});
