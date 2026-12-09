// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import type { Result, SbgError } from '../../lib/sbg';
import './english';
import { PairedWall } from './screens/PairedWall';
import { keepWallScreen, type WallBoardView, type WallScreenApi } from './wallScreen';
import { boardMoved, inQuietHour, keepWallBoard, minutesOnClock, wallBoardKept, wallMayReload, WALL_WORK_QUIET_MS, type WallUpdate } from './wallUpdate';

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
});
