// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import './english';
import { runHomeApp, standInFetch } from './hookHarness';
import { EMPTY_JOIN } from './logic';
import { laterSnapshot, writeJoinLater } from './joinMemory';
import { forgetSteps, sendSteps, startSteps } from '../../shared/steps';
import { forgetVisit, startVisit } from '../../shared/visits';

/*
 * 2026-12-28 — HOW FAR A VISIT TO THE SITE COMES (shared/visits.ts), as the front page's own sign-up says it: begun once a number or an address was
 * given and never by looking at the form; finished once, when the account is made; and one kept on this phone and gone on with is not begun twice.
 */
type App = Awaited<ReturnType<typeof runHomeApp>>;
let app: App | null = null;
let sent: string[] = [];

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal('fetch', standInFetch().fetch);
  forgetSteps();
  startSteps({ baseUrl: 'https://x', clientId: 'home/v1', headers: () => ({}), fetch: (async (_: string, init: RequestInit) => {
    const { visits = [] } = JSON.parse(init.body as string) as { visits?: Array<{ at: string; as?: string; n: number }> };
    sent.push(...visits.map((v) => [v.at, v.as, v.n].filter(Boolean).join(' ')));
    return new Response('{"counting":true}', { status: 200 });
  }) as unknown as typeof fetch });
  forgetVisit();
  startVisit({ path: '/', known: false, installed: false });
});
afterEach(async () => {
  await app?.stop();
  app = null;
  forgetVisit();
  forgetSteps();
  vi.unstubAllGlobals();
});
const counted = async () => {
  sent = [];
  await sendSteps();
  return sent;
};

describe('a visit to the site that becomes a sign-up', () => {
  it('is begun once the first step is behind them, and finished once', async () => {
    app = await runHomeApp();
    await app.act((a) => a.startJoin('vendor'));
    expect(await counted()).toEqual(['open 1']);
    await app.act((a) => a.revisit('about'));
    await app.act((a) => a.revisit('login'));
    expect(await counted()).toEqual(['tap 1', 'begin vendor 1']);
    await app.act((a) => a.revisit('done'));
    expect(await counted()).toEqual(['finish vendor 1']);
    await app.act((a) => a.revisit('done'));
    expect(await counted()).toEqual([]);
  });

  it('kept with “Finish later” and gone on with: begun before, so only its end is counted', async () => {
    writeJoinLater(laterSnapshot({ roleId: 'vendor', step: 'about', form: { ...EMPTY_JOIN, country: 'KE', displayName: 'Duka', phone: '+254711000111' } }, Date.now()));
    app = await runHomeApp();
    await app.act((a) => a.goOnLater());
    await app.act((a) => a.revisit('login'));
    expect(await counted()).toEqual(['open 1', 'tap 1']);
    await app.act((a) => a.revisit('done'));
    expect(await counted()).toEqual(['finish vendor 1']);
  });
});
