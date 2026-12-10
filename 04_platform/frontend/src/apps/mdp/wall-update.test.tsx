// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import type { Result, SbgError } from '../../lib/sbg';
import './english';
import { PairedWall, useVersionFile } from './screens/PairedWall';
import { keepWallScreen, type WallBoardView, type WallScreenApi } from './wallScreen';
import {
  boardMoved,
  dayOnClock,
  inFixedHour,
  inQuietHour,
  isWallHour,
  keepWallBoard,
  lullAfterNight,
  markWallReloaded,
  minutesOnClock,
  nightAfterLook,
  NO_NIGHT,
  reloadWithSignal,
  versionFileWaits,
  wallBoardKept,
  wallMayReload,
  wallReloadedOn,
  WALL_LULL_LEAST_MS,
  WALL_RELOADED_KEY,
  WALL_WORK_QUIET_MS,
  type WallUpdate,
} from './wallUpdate';

/*
 * 2026-12-09 — A WALL SCREEN TAKES A NEW VERSION BY ITSELF, AT NIGHT (hub plan; common practice for kiosks and signage). It reloads
 * on a waiting version only in the hub's quiet hour on the hub's own clock, never while the floor has shown work of late, and only
 * with signal; a reload that does not go through leaves the board as it was, with when it was read, and is tried again. The screen
 * still opens nothing but its board and its live view.
 */

const ok = <T,>(data: T) => Promise.resolve({ data, error: null, status: 200 } as Result<T>);
const refusal = (status: number): SbgError => ({ code: status === 401 ? 'UNAUTHORIZED' : 'UNAVAILABLE', status, title: '', detail: '', retryable: status >= 500 });
const no = <T,>(status: number) => Promise.resolve({ data: null, error: refusal(status), status } as unknown as Result<T>);
const wait = (ms: number) => act(async () => void (await new Promise((done) => setTimeout(done, ms))));
const settle = async (rounds = 6) => {
  for (let i = 0; i < rounds; i += 1) await wait(0);
};

const KEY = 'wsc_1.the-secret';
const BOARD: WallBoardView = {
  mdpId: 'mdp_juja',
  hubName: 'Juja Hub',
  screenName: 'Loading dock',
  clock: 'Africa/Nairobi',
  closed: false,
  bags: [{ code: 'BAG-1', status: 'filling', destinationNodeId: 'mdp_nakuru', destinationLabel: 'Nakuru', bay: 'B-4', unitsUsed: 8, capacityUnits: 10 }],
  toSort: 3,
  late: [],
  coming: 2,
};
/** 03:30 in Nairobi (UTC+3): inside the hub's quiet hour. 15:00 there: the working day. */
const QUIET = Date.parse('2026-12-10T00:30:00.000Z');
const DAY = Date.parse('2026-12-10T12:00:00.000Z');

/** The screen's two doors and nothing else; the board refused (no signal) when asked. */
function wallServer(view: WallBoardView = BOARD) {
  const calls: string[] = [];
  let down = false;
  let board = view;
  const api: WallScreenApi = {
    claim: () => (calls.push('claim'), no(403)),
    session: (key) => (calls.push('session'), key === KEY ? ok({ screenId: 'wsc_1', hubName: 'Juja Hub', screenName: 'Loading dock', token: { access_token: 'tok-wall' } }) : no(401)),
    board: () => (calls.push('board'), down ? no(503) : ok(board)),
  };
  return { api, calls, signal: (on: boolean) => void (down = !on), move: (next: WallBoardView) => void (board = next) };
}

/** The hub's live view held open for the screen, written to by the test. */
function liveServer() {
  const streams: Array<(s: string) => void> = [];
  const fetchFn = (async (_url: string, init?: RequestInit) => {
    let ctl!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({ start: (c) => void (ctl = c) });
    const enc = new TextEncoder();
    init?.signal?.addEventListener('abort', () => {
      try {
        ctl.close();
      } catch {
        /* gone */
      }
    });
    streams.push((s) => ctl.enqueue(enc.encode(s)));
    ctl.enqueue(enc.encode('event: live\ndata: {}\n\n'));
    return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }) as unknown as typeof fetch;
  return { fetchFn, tell: (topics: string[]) => streams[streams.length - 1](`event: changed\ndata: ${JSON.stringify({ topics, hub: 'did:sbg:mdp:juja' })}\n\n`) };
}

/** A waiting version, taken (or not) by the test's apply; the clock starts at `at` and runs on with the real one. */
function waitingVersion(at: number, apply: () => Promise<void>): { update: WallUpdate; tries: () => number } {
  let tries = 0;
  const start = Date.now();
  return {
    update: {
      waiting: true,
      apply: async () => {
        tries += 1;
        await apply();
      },
      now: () => at + (Date.now() - start),
      lookEveryMs: 40,
    },
    tries: () => tries,
  };
}

describe('the quiet hour and the floor, as plain rules', () => {
  it('the quiet hour is 03:00 to before 04:00 on the hub’s clock; a zone the browser does not know falls back to the screen’s own', () => {
    expect(minutesOnClock(QUIET, 'Africa/Nairobi')).toBe(3 * 60 + 30);
    expect(inQuietHour(QUIET, 'Africa/Nairobi')).toBe(true);
    expect(inQuietHour(Date.parse('2026-12-10T00:00:00.000Z'), 'Africa/Nairobi')).toBe(true);
    expect(inQuietHour(Date.parse('2026-12-10T01:00:00.000Z'), 'Africa/Nairobi')).toBe(false);
    expect(inQuietHour(Date.parse('2026-12-09T23:59:00.000Z'), 'Africa/Nairobi')).toBe(false);
    expect(inQuietHour(DAY, 'Africa/Nairobi')).toBe(false);
    // The same moment is 01:30 in Amsterdam: not its quiet hour.
    expect(inQuietHour(QUIET, 'Europe/Amsterdam')).toBe(false);
    expect(() => minutesOnClock(QUIET, 'Not/AZone')).not.toThrow();
  });

  it('reloads only waiting, in the quiet hour, the floor still for 15 minutes, with signal', () => {
    const base = { waiting: true, now: QUIET, zone: 'Africa/Nairobi', lastWorkAt: null, stale: false, online: true };
    expect(wallMayReload(base)).toBe(true);
    expect(wallMayReload({ ...base, waiting: false })).toBe(false);
    expect(wallMayReload({ ...base, now: DAY })).toBe(false);
    expect(wallMayReload({ ...base, lastWorkAt: QUIET - 60_000 })).toBe(false);
    expect(wallMayReload({ ...base, lastWorkAt: QUIET - WALL_WORK_QUIET_MS + 1 })).toBe(false);
    expect(wallMayReload({ ...base, lastWorkAt: QUIET - WALL_WORK_QUIET_MS })).toBe(true);
    expect(wallMayReload({ ...base, stale: true })).toBe(false);
    expect(wallMayReload({ ...base, online: false })).toBe(false);
  });

  it('a night never still enough (a hub working through it): the first later lull as long as its stillest stretch, 5 to 15 minutes', () => {
    expect(lullAfterNight(0)).toBe(WALL_LULL_LEAST_MS);
    expect(lullAfterNight(9 * 60_000)).toBe(9 * 60_000);
    expect(lullAfterNight(60 * 60_000)).toBe(WALL_WORK_QUIET_MS);
    expect(WALL_LULL_LEAST_MS).toBe(5 * 60_000);
    const day = { waiting: true, now: DAY, zone: 'Africa/Nairobi', stale: false, online: true };
    // No night missed: never in the working day.
    expect(wallMayReload({ ...day, lastWorkAt: DAY - 60 * 60_000 })).toBe(false);
    // The night missed, its stillest stretch 9 minutes: a lull of 9 minutes will do — 8 will not.
    const missed = { stillestMs: 9 * 60_000 };
    expect(wallMayReload({ ...day, missedNight: missed, lastWorkAt: DAY - 9 * 60_000 })).toBe(true);
    expect(wallMayReload({ ...day, missedNight: missed, lastWorkAt: DAY - 8 * 60_000 })).toBe(false);
    // Never shorter than 5 minutes, however busy the night.
    expect(wallMayReload({ ...day, missedNight: { stillestMs: 0 }, lastWorkAt: DAY - 4 * 60_000 })).toBe(false);
    expect(wallMayReload({ ...day, missedNight: { stillestMs: 0 }, lastWorkAt: DAY - 5 * 60_000 })).toBe(true);
    // Still: no signal, a stale board, or no version waiting.
    expect(wallMayReload({ ...day, missedNight: missed, lastWorkAt: null, online: false })).toBe(false);
    expect(wallMayReload({ ...day, missedNight: missed, lastWorkAt: null, stale: true })).toBe(false);
    expect(wallMayReload({ ...day, missedNight: missed, lastWorkAt: null, waiting: false })).toBe(false);
  });

  it('at most once a day, on the hub’s clock: a day already reloaded on waits for the next', () => {
    const base = { waiting: true, now: QUIET, zone: 'Africa/Nairobi', lastWorkAt: null, stale: false, online: true };
    expect(dayOnClock(QUIET, 'Africa/Nairobi')).toBe('2026-12-10');
    // 23:30 UTC on the 9th is already the 10th in Nairobi.
    expect(dayOnClock(Date.parse('2026-12-09T23:30:00.000Z'), 'Africa/Nairobi')).toBe('2026-12-10');
    expect(wallMayReload({ ...base, reloadedOn: '2026-12-10' })).toBe(false);
    expect(wallMayReload({ ...base, reloadedOn: '2026-12-09' })).toBe(true);
    expect(wallMayReload({ ...base, waiting: true, now: DAY, missedNight: { stillestMs: 0 }, reloadedOn: '2026-12-10' })).toBe(false);
    localStorage.clear();
    expect(wallReloadedOn()).toBeNull();
    markWallReloaded('2026-12-10');
    expect(localStorage.getItem(WALL_RELOADED_KEY)).toBe('2026-12-10');
    expect(wallReloadedOn()).toBe('2026-12-10');
    markWallReloaded(null);
    expect(wallReloadedOn()).toBeNull();
  });

  it('2026-12-10 — an hour its owner fixed: within that hour of the hub’s clock only, whatever the floor, once a day, with signal', () => {
    const at = (hhmm: string) => Date.parse(`2026-12-10T${hhmm}:00.000+03:00`);
    const base = { waiting: true, zone: 'Africa/Nairobi', stale: false, online: true, fixedHour: 14 };
    expect(inFixedHour(at('14:00'), 14, 'Africa/Nairobi')).toBe(true);
    expect(inFixedHour(at('14:59'), 14, 'Africa/Nairobi')).toBe(true);
    expect(inFixedHour(at('15:00'), 14, 'Africa/Nairobi')).toBe(false);
    expect(inFixedHour(at('13:59'), 14, 'Africa/Nairobi')).toBe(false);
    // In the hour: taken, even with work on the floor a minute ago — the owner chose it knowing their floor.
    expect(wallMayReload({ ...base, now: at('14:20'), lastWorkAt: at('14:19') })).toBe(true);
    // Outside it: never — not in the quiet hour with the floor still, nor in a lull after a missed night.
    expect(wallMayReload({ ...base, now: at('03:30'), lastWorkAt: null })).toBe(false);
    expect(wallMayReload({ ...base, now: at('16:00'), lastWorkAt: null, missedNight: { stillestMs: 0 } })).toBe(false);
    // Midnight is an hour too: 00:00 to before 01:00.
    expect(wallMayReload({ ...base, fixedHour: 0, now: at('00:10'), lastWorkAt: null })).toBe(true);
    expect(wallMayReload({ ...base, fixedHour: 0, now: at('01:00'), lastWorkAt: null })).toBe(false);
    // Still once a day, with signal, a fresh board and a version waiting.
    expect(wallMayReload({ ...base, now: at('14:20'), lastWorkAt: null, reloadedOn: '2026-12-10' })).toBe(false);
    expect(wallMayReload({ ...base, now: at('14:20'), lastWorkAt: null, online: false })).toBe(false);
    expect(wallMayReload({ ...base, now: at('14:20'), lastWorkAt: null, stale: true })).toBe(false);
    expect(wallMayReload({ ...base, now: at('14:20'), lastWorkAt: null, waiting: false })).toBe(false);
    // None fixed (absent or null), or not an hour: the quiet hour, as before.
    for (const fixedHour of [null, undefined, 24, -1, 2.5]) {
      expect([fixedHour, wallMayReload({ ...base, fixedHour, now: at('03:30'), lastWorkAt: null })]).toEqual([fixedHour, true]);
      expect([fixedHour, wallMayReload({ ...base, fixedHour, now: at('14:20'), lastWorkAt: null })]).toEqual([fixedHour, false]);
    }
    expect([0, 23].map(isWallHour)).toEqual([true, true]);
    expect([24, -1, 1.5, '3', null].map(isWallHour)).toEqual([false, false, false, false, false]);
  });

  it('the night watched: its stillest stretch in the quiet hour, missed once 04:00 has passed that day, begun again the next night', () => {
    const at = (hhmm: string, day = '10') => Date.parse(`2026-12-${day}T${hhmm}:00.000+03:00`);
    const zone = 'Africa/Nairobi';
    let night = nightAfterLook(NO_NIGHT, { now: at('02:50'), zone, lastWorkAt: at('02:49') });
    expect(night).toEqual(NO_NIGHT);
    night = nightAfterLook(night, { now: at('03:10'), zone, lastWorkAt: at('03:08') });
    expect(night).toEqual({ day: '2026-12-10', stillestMs: 2 * 60_000, missed: false });
    night = nightAfterLook(night, { now: at('03:30'), zone, lastWorkAt: at('03:21') });
    expect(night.stillestMs).toBe(9 * 60_000);
    night = nightAfterLook(night, { now: at('03:40'), zone, lastWorkAt: at('03:39') });
    expect(night.stillestMs).toBe(9 * 60_000);
    night = nightAfterLook(night, { now: at('04:00'), zone, lastWorkAt: at('03:59') });
    expect(night).toEqual({ day: '2026-12-10', stillestMs: 9 * 60_000, missed: true });
    // Still missed later that day, and into the next day until its own quiet hour.
    expect(nightAfterLook(night, { now: at('14:00'), zone, lastWorkAt: at('13:00') }).missed).toBe(true);
    expect(nightAfterLook(night, { now: at('01:00', '11'), zone, lastWorkAt: at('00:59', '11') }).missed).toBe(true);
    expect(nightAfterLook(night, { now: at('03:05', '11'), zone, lastWorkAt: at('03:04', '11') })).toEqual({ day: '2026-12-11', stillestMs: 60_000, missed: false });
    // No work seen at all in the hour counts as still as the hour asks.
    expect(nightAfterLook(NO_NIGHT, { now: at('03:05'), zone, lastWorkAt: null }).stillestMs).toBe(WALL_WORK_QUIET_MS);
  });

  it('a browser with no service worker: the version file says whether another version waits; the reload only with the page answering', async () => {
    expect(versionFileWaits('2026-12-10T01:00:00.000Z', { version: '2026-12-11T01:00:00.000Z' })).toBe(true);
    expect(versionFileWaits('2026-12-10T01:00:00.000Z', { version: '2026-12-10T01:00:00.000Z' })).toBe(false);
    expect(versionFileWaits('2026-12-10T01:00:00.000Z', {})).toBe(false);
    expect(versionFileWaits('2026-12-10T01:00:00.000Z', null)).toBe(false);
    expect(versionFileWaits('', { version: 'b' })).toBe(false);
    let reloads = 0;
    const asked: Array<RequestInit | undefined> = [];
    const answering = (status: number) => (async (_u: string, init?: RequestInit) => (asked.push(init), new Response('', { status }))) as unknown as typeof fetch;
    await reloadWithSignal('/hub/', answering(200), () => void (reloads += 1));
    expect(reloads).toBe(1);
    expect(asked[0]?.cache).toBe('no-store');
    await expect(reloadWithSignal('/hub/', answering(503), () => void (reloads += 1))).rejects.toThrow();
    const offline = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    await expect(reloadWithSignal('/hub/', offline, () => void (reloads += 1))).rejects.toThrow();
    expect(reloads).toBe(1);
  });

  it('the board moving is work; the same board read again is not', () => {
    expect(boardMoved(null, BOARD)).toBe(false);
    expect(boardMoved(BOARD, { ...BOARD })).toBe(false);
    expect(boardMoved(BOARD, { ...BOARD, toSort: 4 })).toBe(true);
    expect(boardMoved(BOARD, { ...BOARD, bags: [{ ...BOARD.bags![0], unitsUsed: 9 }] })).toBe(true);
  });
});

describe('the screen on the wall, with a new version waiting', () => {
  let host: HTMLElement;
  beforeEach(() => {
    localStorage.clear();
    keepWallScreen(KEY);
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  const show = async (server: ReturnType<typeof wallServer>, update: WallUpdate, live = liveServer()) => {
    await act(async () => render(<PairedWall asked={null} api={server.api} liveUrl="https://hub.test/v1/sbg/live" liveFetch={live.fetchFn} onLeave={() => undefined} update={update} />, host));
    await settle();
    return live;
  };

  it('in the quiet hour, the floor still: takes it — and the screen opened only its own two doors', async () => {
    const server = wallServer();
    const v = waitingVersion(QUIET, async () => undefined);
    await show(server, v.update);
    await wait(120);
    expect(v.tries()).toBeGreaterThanOrEqual(1);
    expect([...new Set(server.calls)].sort()).toEqual(['board', 'session']);
  });

  it('2026-12-10 — the hour its owner fixed, from the board: taken in that hour with work on the floor; not in the quiet hour', async () => {
    const fixed = { ...BOARD, reloadHour: 15 };
    // 15:00 in Nairobi, a parcel sorted this minute: taken.
    const busy = wallServer(fixed);
    const v = waitingVersion(DAY, async () => undefined);
    const live = await show(busy, v.update);
    await act(async () => live.tell(['floor']));
    await wait(120);
    expect(v.tries()).toBeGreaterThanOrEqual(1);
    await act(async () => render(null, host));
    localStorage.clear();
    keepWallScreen(KEY);
    // 03:30, the floor still: not taken — the owner fixed another hour.
    const night = waitingVersion(QUIET, async () => undefined);
    await show(wallServer(fixed), night.update);
    await wait(200);
    expect(night.tries()).toBe(0);
  });

  it('in the working day: never, however long it waits', async () => {
    const server = wallServer();
    const v = waitingVersion(DAY, async () => undefined);
    await show(server, v.update);
    await wait(200);
    expect(v.tries()).toBe(0);
    expect(host.textContent).toContain(t('mdp.wall.title', { hub: 'Juja Hub' }));
  });

  it('not while the live view shows work on the floor, nor when the board moved', async () => {
    const server = wallServer();
    let take = false;
    const v = waitingVersion(QUIET, async () => undefined);
    const update: WallUpdate = { ...v.update, waiting: true, apply: async () => (take = true) as unknown as void };
    const live = await show(server, { ...update, waiting: false });
    // Work on the floor, told by the live view, before the version is ready to take.
    await act(async () => live.tell(['floor']));
    await wait(1_300);
    await settle();
    await act(async () => render(<PairedWall asked={null} api={server.api} liveUrl="https://hub.test/v1/sbg/live" liveFetch={live.fetchFn} onLeave={() => undefined} update={update} />, host));
    await wait(200);
    expect(take).toBe(false);

    // A fresh screen whose board moved between two reads: work too.
    await act(async () => render(null, host));
    const moving = wallServer();
    const v2 = waitingVersion(QUIET, async () => undefined);
    const live2 = await show(moving, { ...v2.update, waiting: false });
    moving.move({ ...BOARD, toSort: 7 });
    await act(async () => live2.tell(['cutoffs']));
    await wait(1_300);
    await settle();
    await act(async () => render(<PairedWall asked={null} api={moving.api} liveUrl="https://hub.test/v1/sbg/live" liveFetch={live2.fetchFn} onLeave={() => undefined} update={v2.update} />, host));
    await wait(200);
    expect(v2.tries()).toBe(0);
  });

  it('a reload that does not go through: the board stays, with when it was read, and it is tried again', async () => {
    const server = wallServer();
    const v = waitingVersion(QUIET, async () => {
      throw new Error('no signal');
    });
    await show(server, v.update);
    await wait(200);
    expect(v.tries()).toBeGreaterThanOrEqual(2);
    expect(host.textContent).toContain(t('mdp.wall.title', { hub: 'Juja Hub' }));
    expect(host.textContent).toContain('B-4');
  });

  it('no signal for the board: no reload; and opened again, the last board is shown as of when it was read', async () => {
    const server = wallServer();
    server.signal(false);
    const readAt = Date.parse('2026-12-10T00:10:00.000Z');
    keepWallBoard(BOARD, readAt);
    expect(wallBoardKept()?.readAt).toBe(readAt);
    const v = waitingVersion(QUIET, async () => undefined);
    await show(server, v.update);
    await wait(200);
    expect(v.tries()).toBe(0);
    const text = host.textContent ?? '';
    expect(text).toContain(t('mdp.wall.title', { hub: 'Juja Hub' }));
    expect(text).toContain('B-4');
    const time = new Date(readAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    expect(text).toContain(t('mdp.wall.stale', { time }).split(time)[0]);
  });

  it('a hub working through the night: no reload in its quiet hour, then one in the first lull as long as its stillest stretch — once that day', async () => {
    const at = (hhmm: string) => Date.parse(`2026-12-10T${hhmm}:00.000+03:00`);
    let clock = at('03:30');
    let tries = 0;
    const server = wallServer();
    const update: WallUpdate = { waiting: true, apply: async () => void (tries += 1), now: () => clock, lookEveryMs: 30 };
    // Work on the floor at 03:30, before the version waits.
    const live = await show(server, { ...update, waiting: false });
    const workAt = async (hhmm: string) => {
      clock = at(hhmm);
      await act(async () => live.tell(['floor']));
      await wait(1_300);
    };
    const lookAt = async (hhmm: string) => {
      clock = at(hhmm);
      await wait(120);
    };
    await workAt('03:30');
    await act(async () => render(<PairedWall asked={null} api={server.api} liveUrl="https://hub.test/v1/sbg/live" liveFetch={live.fetchFn} onLeave={() => undefined} update={update} />, host));
    await wait(120);
    expect(tries).toBe(0);
    await lookAt('03:38');
    await workAt('03:38');
    await lookAt('03:50');
    // Twelve minutes still, its stillest: not the quarter hour the night asks.
    expect(tries).toBe(0);
    await workAt('03:50');
    await lookAt('04:01');
    expect(tries).toBe(0);
    // 04:01, eleven minutes still: shorter than the night's stillest twelve.
    await lookAt('04:01');
    expect(tries).toBe(0);
    await lookAt('04:02');
    expect(tries).toBe(1);
    expect(localStorage.getItem(WALL_RELOADED_KEY)).toBe('2026-12-10');
    // Taken once: not again that day, however still the floor.
    await lookAt('09:00');
    expect(tries).toBe(1);
  });

  it('a day already reloaded on: not again, even in the quiet hour with the floor still', async () => {
    markWallReloaded('2026-12-10');
    const v = waitingVersion(QUIET, async () => undefined);
    await show(wallServer(), v.update);
    await wait(200);
    expect(v.tries()).toBe(0);
  });

  it('the version file, asked by a screen with no service worker: another version waits; its own does not; off, nothing is asked', async () => {
    const asked: string[] = [];
    const fileSays = (version: string) => (async (u: string) => (asked.push(u), new Response(JSON.stringify({ version }), { status: 200 }))) as unknown as typeof fetch;
    const seen: boolean[] = [];
    function Probe({ on, own, fetchFn }: { on: boolean; own: string; fetchFn: typeof fetch }) {
      seen.push(useVersionFile(on, own, '/hub/version.json', fetchFn, 50));
      return null;
    }
    const newer = fileSays('b');
    await act(async () => render(<Probe on own="a" fetchFn={newer} />, host));
    await settle();
    expect(seen[seen.length - 1]).toBe(true);
    expect(asked[0]).toBe('/hub/version.json');
    await act(async () => render(null, host));
    const same = fileSays('a');
    await act(async () => render(<Probe on own="a" fetchFn={same} />, host));
    await wait(120);
    expect(seen[seen.length - 1]).toBe(false);
    const before = asked.length;
    expect(before).toBeGreaterThanOrEqual(2);
    await act(async () => render(null, host));
    await act(async () => render(<Probe on={false} own="a" fetchFn={newer} />, host));
    await wait(120);
    expect(asked.length).toBe(before);
    expect(seen[seen.length - 1]).toBe(false);
  });
});
