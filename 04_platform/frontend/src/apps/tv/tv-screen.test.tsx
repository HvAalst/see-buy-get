// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { Result, SbgError } from '../../lib/sbg';
import { t } from '../../shared/i18n';
import { withText } from '../../shared/taps';
import { BUSINESS_SCREEN_KEY, HUB_SCREEN_KEY } from '../../shared/tv/screenKeys';
import './english';
import type { BusinessBoardRow, BusinessBoardView, TvApi, TvCollectedView } from './api';
import { App } from './app';
import { PAGE_MS, pageAt, READ_MS, restShift, rowsThatFit, timeIn, whenOf } from './board';
import { CODES_MOST, pageOf, POLL_MS, RETRY_MOST_MS, RETRY_MS } from './connect';

/*
 * 2026-12-24 — A TELEVISION AT seebuyget.com/tv, from its first opening to its board: a code shown and replaced by itself; the phone's
 * answer taken; a hub's screen sent on to the Hub app, a business's board shown here and each time after; taken off, the key gone and
 * a new code; no signal said, never a board that looks current and is not; and the page a phone's own camera opens.
 */

const refusal = (status: number): SbgError => ({ code: 'X', status, title: '', detail: '', retryable: false }) as unknown as SbgError;
const ok = <T,>(data: T) => Promise.resolve({ data, error: null, status: 200 } as Result<T>);
const no = <T,>(status: number) => Promise.resolve({ data: null, error: refusal(status), status } as unknown as Result<T>);

const row = (n: number, over: Partial<BusinessBoardRow> = {}): BusinessBoardRow => ({ ref: `PO-${n}`, state: 'on_the_way', today: true, day: '2026-12-24', at: '2026-12-24T13:30:00.000Z', place: 'Warehouse 2', packages: 4, plate: 'KDA 123A', ...over }) as BusinessBoardRow;
const side = (rows: BusinessBoardRow[], over: Record<string, unknown> = {}) => ({ rows, more: 0, today: 3, late: 0, onTheWay: 2, done: 1, ...over });
const board = (over: Partial<BusinessBoardView> = {}): BusinessBoardView => ({ businessName: 'Kilimo Foods', screenName: 'Loading dock', now: '2026-12-24T12:00:00.000Z', clock: 'Africa/Nairobi', in: side([row(1)]), ...over }) as BusinessBoardView;

/** A stand-in server: codes given out in turn, what collecting each says, and the board one key opens. */
function server() {
  const calls: string[] = [];
  const state = { asks: 0, up: true, answers: [] as TvCollectedView[], board: board(), key: 'bsc_1.secret', off: false };
  const api: TvApi = {
    ask: () => {
      calls.push('ask');
      if (!state.up) return no(503);
      state.asks += 1;
      return ok({ code: `K7M2P9Q${String.fromCharCode(64 + state.asks)}`, secret: `secret-${state.asks}`, seconds: 600 });
    },
    collect: (secret) => {
      calls.push(`collect ${secret}`);
      if (!state.up) return no(503);
      return ok(state.answers.shift() ?? { state: 'waiting' });
    },
    board: (key) => {
      calls.push(`board ${key}`);
      if (!state.up) return no(503);
      return state.off || key !== state.key ? no(401) : ok(state.board);
    },
    // A shop's board has tests of its own (shop-board.test.tsx): no key opens one here.
    shopBoard: (key) => {
      calls.push(`shop ${key}`);
      return no(401);
    },
  };
  return { api, calls, state };
}

let host: HTMLElement;
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
/** The remote's middle button. Not shared/taps: that waits on the clock, which stands still here. */
const press = (el: Element | undefined) => act(async () => (el as HTMLElement).click());
const at = (search: string) => window.history.replaceState(null, '', `/tv/${search}`);
const open = async (api: TvApi, go: (a: string) => void = () => undefined) => {
  await act(async () => render(<App api={api} go={go} />, host));
  await pass(0);
};
const text = () => host.textContent ?? '';

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse('2026-12-24T12:00:00.000Z') });
  localStorage.clear();
  at('');
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  vi.useRealTimers();
});

describe('what the page is', () => {
  it('by its address and what the screen keeps', () => {
    const none = { hub: null, business: null };
    expect(pageOf('', none)).toEqual({ at: 'connect', off: false });
    expect(pageOf('?off=1', none)).toEqual({ at: 'connect', off: true });
    expect(pageOf('', { hub: 'h', business: null })).toEqual({ at: 'hub' });
    expect(pageOf('', { hub: null, business: 'b' })).toEqual({ at: 'board', key: 'b' });
    expect(pageOf('', { hub: null, business: null, shop: 's' })).toEqual({ at: 'shop', key: 's' });
    // The square code scanned with a phone's own camera — also a phone that keeps a key.
    expect(pageOf('?c=k7m2p9qx', { hub: null, business: 'b' })).toEqual({ at: 'phone', code: 'K7M2P9QX' });
    expect(pageOf('?c=nonsense', none)).toEqual({ at: 'connect', off: false });
  });
});

describe('not connected yet', () => {
  it('shows a code as a square and as two fours, says what to do with it, and asks whether a phone came', async () => {
    const s = server();
    await open(s.api);
    expect(text()).toContain('K7M2-P9QA');
    expect(host.querySelector(`svg[aria-label="${t('tv.qrAria')}"]`)).not.toBeNull();
    expect(text()).toContain(t('tv.step2', { connect: t('screens.connect'), screens: t('screens.name') }));
    expect(text()).toContain(t('tv.bookmark'));
    expect(s.calls).toEqual(['ask']);
    await pass(POLL_MS * 2);
    expect(s.calls).toEqual(['ask', 'collect secret-1', 'collect secret-1']);
    expect(localStorage.length).toBe(0);
  });

  it('a code that ran out is replaced by itself; after an hour with nobody there it stops, until the button is pressed', async () => {
    const s = server();
    await open(s.api);
    s.state.answers.push({ state: 'gone' } as TvCollectedView);
    await pass(POLL_MS);
    expect(text()).toContain('K7M2-P9QB');
    for (let i = 2; i <= CODES_MOST; i += 1) {
      s.state.answers.push({ state: 'gone' } as TvCollectedView);
      await pass(POLL_MS);
    }
    expect(s.state.asks).toBe(CODES_MOST);
    expect(text()).toContain(t('tv.paused'));
    const before = s.calls.length;
    await pass(POLL_MS * 20);
    expect(s.calls.length).toBe(before);
    // The one button is chosen already: the remote's middle key is enough.
    const again = withText(host, 'button', t('tv.again'));
    expect(document.activeElement).toBe(again);
    await press(again);
    await pass(0);
    expect(s.state.asks).toBe(CODES_MOST + 1);
    expect(text()).not.toContain(t('tv.paused'));
  });

  it('with no signal it says so, asks again ever more slowly, and goes on by itself when the line is back', async () => {
    const s = server();
    s.state.up = false;
    await open(s.api);
    expect(text()).toContain(t('tv.noSignal'));
    await pass(RETRY_MS);
    expect(s.calls.length).toBe(2);
    await pass(RETRY_MS);
    expect(s.calls.length).toBe(2);
    await pass(RETRY_MS);
    expect(s.calls.length).toBe(3);
    s.state.up = true;
    await pass(RETRY_MOST_MS);
    expect(text()).toContain('K7M2-P9QA');
    expect(text()).not.toContain(t('tv.noSignal'));
    // The line drops while the code is up: the same code stays, for the phone may be scanning it.
    s.state.up = false;
    await pass(POLL_MS);
    expect(text()).toContain('K7M2-P9QA');
    expect(text()).toContain(t('tv.noSignal'));
  });

  it('connected to a business: its key kept, its board shown, and shown again each time the page opens', async () => {
    const s = server();
    await open(s.api);
    s.state.answers.push({ state: 'connected', kind: 'business', key: s.state.key } as TvCollectedView);
    await pass(POLL_MS);
    expect(localStorage.getItem(BUSINESS_SCREEN_KEY)).toBe(s.state.key);
    await pass(0);
    expect(text()).toContain('Kilimo Foods');
    expect(s.calls.filter((c) => c.startsWith('collect'))).toHaveLength(1);
    await act(async () => render(null, host));
    s.calls.length = 0;
    await open(s.api);
    expect(s.calls).toEqual([`board ${s.state.key}`]);
    expect(text()).toContain('Kilimo Foods');
  });

  it('connected to a hub: its key kept where the Hub app looks for it, the business’s forgotten, and on to the hub’s wall', async () => {
    localStorage.setItem(BUSINESS_SCREEN_KEY, 'old');
    const s = server();
    s.state.off = true;
    const went: string[] = [];
    await open(s.api, (a) => went.push(a));
    // The business took this screen off: its key is gone, and a new code waits.
    expect(localStorage.getItem(BUSINESS_SCREEN_KEY)).toBeNull();
    expect(text()).toContain(t('tv.takenOff'));
    s.state.answers.push({ state: 'connected', kind: 'hub', key: 'wsc_1.x' } as TvCollectedView);
    await pass(POLL_MS);
    expect(localStorage.getItem(HUB_SCREEN_KEY)).toBe('wsc_1.x');
    expect(went).toEqual(['/mdp/?wall']);
    // Opened again from the bookmark: straight on, asking nothing.
    await act(async () => render(null, host));
    s.calls.length = 0;
    await open(s.api, (a) => went.push(a));
    expect(went).toEqual(['/mdp/?wall', '/mdp/?wall']);
    expect(s.calls).toEqual([]);
  });

  it('a hub’s screen just taken off: said beside the new code, and not again from a bookmark made now', async () => {
    at('?off=1');
    await open(server().api);
    expect(text()).toContain(t('tv.takenOff'));
    expect(window.location.search).toBe('');
  });
});

describe('opened with a phone’s own camera', () => {
  it('asks which app, and hands each the code; asks the server nothing', async () => {
    at('?c=K7M2P9QX');
    const s = server();
    await open(s.api);
    expect(text()).toContain('K7M2-P9QX');
    expect([...host.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['/mdp/?screen=K7M2P9QX', '/business/?screen=K7M2P9QX', '/agent/?screen=K7M2P9QX']);
    expect(s.calls).toEqual([]);
  });
});

describe('a business’s board', () => {
  const show = async (view: BusinessBoardView) => {
    const s = server();
    s.state.board = view;
    localStorage.setItem(BUSINESS_SCREEN_KEY, s.state.key);
    await open(s.api);
    return s;
  };

  it('says each load in words: about when, whose number, where, how many packages, how far, the plate, and late', async () => {
    await show(
      board({
        placeName: 'Mombasa Road',
        in: side([row(1), row(2, { late: true, day: '2026-12-23', today: false, at: undefined }), row(3, { state: 'done', at: '2026-12-24T06:05:00.000Z', plate: undefined })], { late: 1 }) as never,
        out: side([row(4, { place: undefined, country: 'UG', state: 'at_border', day: undefined, today: false, at: undefined, packages: undefined })]) as never,
      }),
    );
    const rows = [...host.querySelectorAll('.tvrow')].map((r) => r.textContent ?? '');
    expect(rows).toHaveLength(4);
    // 13:30 UTC is 16:30 in Nairobi: the board's own clock, never the television's.
    expect(rows[0]).toContain('16:30');
    expect(rows[0]).toContain('PO-1');
    expect(rows[0]).toContain(`${t('tv.packages', { count: 4 })} · Warehouse 2`);
    expect(rows[0]).toContain(t('tv.state.on_the_way'));
    expect(rows[0]).toContain('KDA 123A');
    expect(rows[0]).not.toContain(t('tv.late'));
    expect(rows[1]).toContain(t('tv.late'));
    expect(rows[1]).toContain('23');
    expect(rows[2]).toContain('09:05');
    expect(rows[2]).toContain(t('tv.state.done'));
    expect(rows[3]).toContain('Uganda');
    expect(rows[3]).toContain(t('tv.noTime'));
    expect(text()).toContain('Mombasa Road');
    expect(text()).toContain(t('tv.named', { name: 'Loading dock' }));
    expect(text()).toContain(t('tv.in'));
    expect(text()).toContain(t('tv.out'));
    expect(host.querySelector('.tvb__clock')?.textContent).toBe('15:00');
  });

  it('of one place: named at the top, and not again on every row', async () => {
    await show(board({ placeName: 'Warehouse 2', in: side([row(1), row(2, { place: 'Cold store' })]) as never }));
    expect(text().split('Warehouse 2')).toHaveLength(2);
    expect(text()).toContain('Cold store');
  });

  it('only the side it was told to show, and an empty one says so', async () => {
    await show(board({ in: undefined, out: side([]) as never }));
    expect(text()).not.toContain(t('tv.in'));
    expect(text()).toContain(t('tv.emptyOut'));
  });

  it('says what the business ticked for it the moment it happens, between the loads and the foot — and nothing where nothing is new (2026-12-25)', async () => {
    const s = await show(
      board({
        notices: [
          { id: 'n1', topic: 'late', at: '2026-12-24T11:59:56.000Z', count: 2 },
          { id: 'n0', topic: 'delivered', at: '2026-12-24T11:40:00.000Z', count: 1 },
        ],
        sound: false,
      }),
    );
    const band = host.querySelector('[data-screen-notices]');
    // New a few seconds ago by the server's clock: large, with how many. Twenty minutes old: a small line with its hour there.
    expect(band?.querySelector('[data-notice-large] .tvnote__words')?.textContent).toBe(t('screens.topic.late'));
    expect(band?.querySelector('[data-notice-large] .tvnote__count')?.textContent).toBe('× 2');
    expect(band?.querySelector('[data-notice-large] .tvnote__sub')?.textContent).toBe(t('screens.notice.seeApp'));
    expect(band?.querySelector('[data-notice] .tvnote__time')?.textContent).toBe('14:40');
    expect(band?.querySelector('[data-notice] .tvnote__words')?.textContent).toBe(t('screens.topic.delivered'));
    expect(band?.previousElementSibling?.className).toContain('tvb__sides');
    expect(band?.nextElementSibling?.className).toBe('tvb__foot');
    // Read in the app, the server sends it no more: gone at the next read, ten seconds on.
    expect(READ_MS).toBe(10_000);
    s.state.board = board({ now: '2026-12-24T12:00:10.000Z', notices: [], sound: false });
    await pass(READ_MS);
    expect(host.querySelector('[data-screen-notices]')).toBeNull();
    expect(text()).toContain('PO-1');
  });

  it('reads again by itself; with no signal it keeps the loads and says from when they are; back, it is current again', async () => {
    const s = await show(board());
    expect(text()).toContain(t('tv.read', { time: '15:00' }));
    s.state.board = board({ now: '2026-12-24T12:00:30.000Z', in: side([row(9)]) as never });
    await pass(READ_MS);
    expect(text()).toContain('PO-9');
    s.state.up = false;
    await pass(READ_MS);
    expect(text()).toContain('PO-9');
    expect(text()).toContain(t('tv.stale', { time: '15:00' }));
    s.state.up = true;
    await act(async () => void window.dispatchEvent(new Event('online')));
    await pass(0);
    expect(text()).not.toContain(t('tv.stale', { time: '15:00' }));
  });

  it('taken off from the phone: the board gone, the key forgotten, and a code to connect it again', async () => {
    const s = await show(board());
    s.state.off = true;
    await pass(READ_MS);
    await pass(0);
    expect(text()).not.toContain('Kilimo Foods');
    expect(localStorage.getItem(BUSINESS_SCREEN_KEY)).toBeNull();
    expect(text()).toContain(t('tv.takenOff'));
    expect(text()).toContain('K7M2-P9QA');
    // The old board is never asked for again.
    const boards = s.calls.filter((c) => c.startsWith('board')).length;
    await pass(READ_MS * 3);
    expect(s.calls.filter((c) => c.startsWith('board'))).toHaveLength(boards);
  });

  it('a list too long for the screen shows page by page, and the last page says how many more there are', async () => {
    const heights = { box: 210, row: 100 };
    const box = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');
    const one = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => heights.box });
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => heights.row });
    try {
      await show(board({ in: side([1, 2, 3, 4, 5].map((n) => row(n)), { more: 7 }) as never }));
      const refs = () => [...host.querySelectorAll('.tvrow__ref')].map((r) => r.textContent);
      expect(refs()).toEqual(['PO-1', 'PO-2']);
      expect(text()).toContain(t('tv.page', { at: 1, total: 3 }));
      expect(text()).not.toContain(t('tv.more', { count: 7 }));
      await pass(PAGE_MS);
      expect(refs()).toEqual(['PO-3', 'PO-4']);
      await pass(PAGE_MS);
      expect(refs()).toEqual(['PO-5']);
      expect(text()).toContain(t('tv.more', { count: 7 }));
      await pass(PAGE_MS);
      expect(refs()).toEqual(['PO-1', 'PO-2']);
    } finally {
      if (box) Object.defineProperty(HTMLElement.prototype, 'clientHeight', box);
      if (one) Object.defineProperty(HTMLElement.prototype, 'offsetHeight', one);
    }
  });
});

describe('the board’s plain rules', () => {
  it('an hour today; another day by its name; both where both are known; nothing where neither is', () => {
    expect(whenOf({ today: true, day: '2026-12-24', at: '2026-12-24T13:30:00.000Z' } as never, 'en-GB', 'Africa/Nairobi')).toEqual({ time: '16:30' });
    expect(whenOf({ today: false, day: '2026-12-28' } as never, 'en-GB', 'Africa/Nairobi')).toEqual({ day: 'Mon 28' });
    expect(whenOf({ today: false, day: '2026-12-28', at: '2026-12-28T05:00:00.000Z' } as never, 'en-GB', 'Africa/Nairobi')).toEqual({ day: 'Mon 28', time: '08:00' });
    expect(whenOf({ today: false } as never, 'en-GB')).toEqual({});
    expect(() => timeIn('2026-12-24T13:30:00.000Z', 'en-GB', 'Not/AZone')).not.toThrow();
  });

  it('as many rows as fit, one at least, every one where nothing could be measured; pages turn round', () => {
    expect(rowsThatFit(210, 100, 0, 9)).toBe(2);
    expect(rowsThatFit(210, 100, 10, 9)).toBe(2);
    expect(rowsThatFit(209, 100, 10, 9)).toBe(1);
    expect(rowsThatFit(50, 100, 0, 9)).toBe(1);
    expect(rowsThatFit(0, 0, 0, 9)).toBe(9);
    expect([0, 1, 2, 3].map((n) => pageAt(5, 2, n))).toEqual([
      { from: 0, at: 0, of: 3 },
      { from: 2, at: 1, of: 3 },
      { from: 4, at: 2, of: 3 },
      { from: 0, at: 0, of: 3 },
    ]);
    expect(pageAt(0, 4, 3)).toEqual({ from: 0, at: 0, of: 1 });
  });

  it('the whole board moves a few points a minute, and comes back to where it was', () => {
    const at0 = Date.parse('2026-12-24T12:00:00.000Z');
    const places = Array.from({ length: 9 }, (_, i) => restShift(at0 + i * 60_000));
    expect(new Set(places.map((p) => `${p.x},${p.y}`)).size).toBe(8);
    expect(places[8]).toEqual(places[0]);
    for (const p of places) expect(Math.max(p.x, p.y)).toBeLessThanOrEqual(6);
  });
});
