// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onShift, runDriverApp, standInPhone, standInServer, type Reply } from './hookHarness';
import { ASK_EVERY_MS, HERE_EVERY_MS, LOOKED_ASK_MS, MOVED_MS } from './placeReport';

/*
 * 2026-12-26 — WHAT THE PHONE SENDS FOR THE OFFICE'S LIVE MAP (placeReport.ts), the app's own hook run with a stand-in phone and server: the
 * place with its speed and direction; faster while the office looks; that the app is there, put away, or refused the phone's location;
 * and where it is again at once when it is back.
 */
const A = { lat: -1.286, lng: 36.817 };
/** About 60 m from A: too little for the usual watch, enough while somebody looks. */
const STEP = { lat: -1.2865, lng: 36.817 };
type App = Awaited<ReturnType<typeof runDriverApp>>;
let app: App | null = null;
let screens: Array<{ release: ReturnType<typeof vi.fn> }> = [];

const see = (visible: boolean) => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: visible ? 'visible' : 'hidden' });
};
const turn = (visible: boolean) =>
  app!.act(() => {
    see(visible);
    document.dispatchEvent(new Event('visibilitychange'));
  });
const pass = (ms: number) => app!.act(() => void vi.advanceTimersByTime(ms));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  screens = [];
  see(true);
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
  Object.defineProperty(navigator, 'wakeLock', {
    configurable: true,
    value: {
      request: async () => {
        const s = { released: false, release: vi.fn(async () => undefined) };
        screens.push(s);
        return s;
      },
    },
  });
});
afterEach(async () => {
  await app?.stop();
  app = null;
  vi.useRealTimers();
  delete (document as unknown as { visibilityState?: string }).visibilityState;
  delete (navigator as unknown as { wakeLock?: unknown }).wakeLock;
});
const start = async (over: Parameters<typeof onShift>[0] = {}) => {
  const phone = standInPhone();
  const server = standInServer(onShift(over));
  app = await runDriverApp(server);
  server.clear();
  return { phone, server };
};
const pings = (server: ReturnType<typeof standInServer>) => server.called('ping').map((a) => a[1]);

describe('a place, as the office’s map needs it', () => {
  it('goes with the speed, the way it is going, how sure the phone was and how long ago it was read', async () => {
    const { phone, server } = await start();
    await phone.moved({ ...A, accuracyM: 12, speedMps: 20, heading: 91.4, ageMs: 4000 });
    expect(server.called('locate')).toEqual([['did:sbg:driver:amos', { ...A, speedKmh: 72, heading: 91, accuracyM: 12, ageS: 4 }]]);
  });

  it('standing still says no direction: a phone on a dashboard turns without the vehicle turning', async () => {
    const { phone, server } = await start();
    await phone.moved({ ...A, accuracyM: 12, speedMps: 0, heading: 91 });
    expect(server.called('locate')[0][1]).toEqual({ ...A, speedKmh: 0, accuracyM: 12 });
  });

  it('while the office looks, a short way is enough and the phone is asked every half minute; when it looks away, as before', async () => {
    let looking = true;
    const { phone, server } = await start({ locate: () => ({ data: { looking } }) as Reply });
    await phone.moved(A);
    expect(server.called('locate')).toHaveLength(1);
    await phone.moved(A);
    server.clear();
    await phone.moved(STEP);
    expect(server.called('locate')).toHaveLength(1);
    const asked = phone.waiting;
    await pass(LOOKED_ASK_MS);
    expect(phone.waiting).toBe(asked + 1);
    looking = false;
    await phone.answer(STEP);
    await phone.moved(STEP);
    server.clear();
    await phone.moved(A);
    expect(server.called('locate')).toEqual([]);
    const before = phone.waiting;
    await pass(LOOKED_ASK_MS);
    expect(phone.waiting).toBe(before);
    await pass(ASK_EVERY_MS);
    expect(phone.waiting).toBeGreaterThan(before);
  });

  it('an office that begins to look is heard with the next “I am here”', async () => {
    const { phone, server } = await start({ ping: { data: { looking: true } } });
    await phone.moved(A);
    server.clear();
    await phone.moved(STEP);
    expect(server.called('locate')).toEqual([]);
    await pass(HERE_EVERY_MS + 20_000);
    expect(pings(server)).toContain('open');
    // The watch begins again, as somebody looks: its first reading always goes.
    await phone.moved(STEP);
    expect(server.called('locate').length).toBeGreaterThan(0);
  });
});

describe('what the app is doing, where no place says it', () => {
  it('in front with nothing to say: “I am here” each minute, and not while places are going', async () => {
    const { phone, server } = await start();
    await phone.moved(A);
    await pass(40_000);
    expect(pings(server)).toEqual([]);
    await pass(40_000);
    expect(pings(server)).toEqual(['open']);
  });

  it('put away says so as it goes, and nothing while it is; back, the phone is asked where it is now', async () => {
    const { phone, server } = await start();
    await phone.moved(A);
    await turn(false);
    expect(pings(server)).toEqual(['away']);
    await pass(3 * HERE_EVERY_MS);
    expect(pings(server)).toEqual(['away']);
    server.clear();
    const asked = phone.waiting;
    await turn(true);
    expect(phone.waiting).toBe(asked + 1);
    while (phone.waiting > 1) await phone.refuse();
    server.clear();
    await phone.answer(STEP);
    expect(server.called('locate')).toHaveLength(1);
  });

  it('signal again: where it is now, at once', async () => {
    const { phone } = await start();
    const asked = phone.waiting;
    await app!.act(() => void window.dispatchEvent(new Event('online')));
    expect(phone.waiting).toBe(asked + 1);
  });

  it('location refused is said, once and then each minute, in place of “I am here”; allowed again, the watch begins anew', async () => {
    const { phone, server } = await start();
    await phone.refuseWatch();
    expect(pings(server)).toEqual(['no_location']);
    await phone.refuseWatch();
    expect(pings(server)).toEqual(['no_location']);
    await pass(HERE_EVERY_MS + 20_000);
    expect(pings(server)).toEqual(['no_location', 'no_location']);
    await turn(true);
    server.clear();
    while (phone.waiting > 1) await phone.refuse();
    await phone.answer(A);
    expect(server.called('locate')).toHaveLength(1);
    expect(phone.watching).toBe(1);
    server.clear();
    await pass(HERE_EVERY_MS + 20_000);
    expect(pings(server)).toEqual(['open']);
  });

  it('no shift: the phone is not followed and nothing is said', async () => {
    const { phone, server } = await start({ session: { data: { active: false, currency: 'KES' } } });
    await pass(3 * HERE_EVERY_MS);
    expect([phone.watching, phone.waiting, server.called('locate').length, pings(server).length]).toEqual([0, 0, 0, 0]);
  });
});

describe('the screen', () => {
  it('stays on while the vehicle drives, since a phone asleep sends nothing — and goes off as ever once it stands', async () => {
    const { phone } = await start();
    await phone.moved({ ...A, speedMps: 0 });
    expect(screens).toHaveLength(0);
    await phone.moved({ lat: -1.3, lng: 36.817, speedMps: 15 });
    expect(screens).toHaveLength(1);
    await pass(MOVED_MS + 20_000);
    expect(screens[0].release).toHaveBeenCalled();
  });
});
