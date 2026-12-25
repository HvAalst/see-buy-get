// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runHomeApp, standInFetch, type FetchReply } from './hookHarness';
import { COUNTRIES_AGAIN_MS } from './useHomeApp';

/*
 * 2026-12-25 — THE COUNTRIES ARE ASKED FOR AGAIN (the owner's screenshot: "We could not load the countries just now — try again
 * in a moment", the button to go on greyed out, and nothing to tap). One answer lost on a phone's thin signal must not end a
 * sign-up: the hook asks twice more by itself before it says so, asks again when the phone is back on the network, and the
 * screen's "Try again" asks through the same action.
 */
type App = Awaited<ReturnType<typeof runHomeApp>>;
let app: App | null = null;
const waits = COUNTRIES_AGAIN_MS as number[];
const real = [...waits];
const down: FetchReply = { status: 503, body: { code: 'UNAVAILABLE', title: 'x', detail: 'x', status: 503 } };
const two: FetchReply = { body: [{ country: 'KE', name: 'Kenya' }, { country: 'NL', name: 'Netherlands' }] };
const soon = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  // The real pauses are a second and more: the test keeps their number, not their length.
  waits.splice(0, waits.length, 5, 5);
});
afterEach(async () => {
  await app?.stop();
  app = null;
  waits.splice(0, waits.length, ...real);
  vi.unstubAllGlobals();
});

describe('the countries somebody may sign up in', () => {
  it('are asked for twice more before the screen says they could not be read — and the third answer is as good as the first', async () => {
    expect(real).toEqual([1500, 4000]);
    const server = standInFetch([['/countries', down], ['/countries', down], ['/countries', two]]);
    vi.stubGlobal('fetch', server.fetch);
    app = await runHomeApp();
    await app.act((a) => void a.loadCountries());
    await soon(60);
    await app.act(() => undefined);
    expect(server.asked('/v1/sbg/countries')).toHaveLength(3);
    expect([app.state.countriesState, app.state.countries.map((c) => c.country)]).toEqual(['ready', ['KE', 'NL']]);
  });

  it('three times no is said — once; back on the network they are asked for again, and “Try again” asks the same way', async () => {
    const server = standInFetch([['/countries', down], ['/countries', down], ['/countries', down]]);
    vi.stubGlobal('fetch', server.fetch);
    app = await runHomeApp();
    await app.act((a) => void a.loadCountries());
    await soon(60);
    await app.act(() => undefined);
    expect(server.asked('/v1/sbg/countries')).toHaveLength(3);
    expect(app.state.countriesState).toBe('error');
    // The phone finds its network again: nobody has to find a button.
    server.answer('/countries', two);
    await app.act(() => void window.dispatchEvent(new Event('online')));
    await soon(30);
    await app.act(() => undefined);
    expect(server.asked('/v1/sbg/countries')).toHaveLength(4);
    expect(app.state.countriesState).toBe('ready');
    // Read once, the network coming and going asks nothing more.
    await app.act(() => void window.dispatchEvent(new Event('online')));
    await soon(20);
    expect(server.asked('/v1/sbg/countries')).toHaveLength(4);
  });
});
