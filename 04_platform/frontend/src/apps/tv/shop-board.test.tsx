// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { Result, SbgError } from '../../lib/sbg';
import { t } from '../../shared/i18n';
import { BUSINESS_SCREEN_KEY, HUB_SCREEN_KEY, SHOP_SCREEN_KEY } from '../../shared/tv/screenKeys';
import './english';
import type { ShopBoardView, TvApi, TvCollectedView } from './api';
import { App } from './app';
import { POLL_MS } from './connect';
import { SHOP_READ_MS } from './ShopBoard';

/*
 * 2026-12-24 — A SHOP'S BOARD ON THE TELEVISION AT ITS COUNTER (the owner: "parcels expected to come in, to go out and shelves where
 * to take from to handover and at take in the selected shelve row and column number/color"): the place of the parcel in the counter's
 * hands, large, said by its column's letter and row, its colour in words and a mark on a drawing of the shelf — never by colour
 * alone; what comes in and what waits to leave; read again every few seconds; taken off, the key gone and a new code.
 */

const refusal = (status: number): SbgError => ({ code: 'X', status, title: '', detail: '', retryable: false }) as unknown as SbgError;
const ok = <T,>(data: T) => Promise.resolve({ data, error: null, status: 200 } as Result<T>);
const no = <T,>(status: number) => Promise.resolve({ data: null, error: refusal(status), status } as unknown as Result<T>);

const view = (over: Partial<ShopBoardView> = {}): ShopBoardView =>
  ({
    shopName: 'Mama Njeri Shop',
    screenName: 'Counter',
    now: '2026-12-24T12:00:00.000Z',
    clock: 'Africa/Nairobi',
    shelf: { rows: 4, cols: 5, places: 20, free: 13 },
    doing: [],
    doingMore: 0,
    in: { rows: [], more: 0, onTheWay: 0, booked: 0, late: 0 },
    out: { rows: [], more: 0, drivers: 0, receivers: 0, long: 0 },
    ...over,
  }) as ShopBoardView;

/** A stand-in server: the board one key opens, and what a waiting screen is answered. */
function server(board: ShopBoardView = view()) {
  const calls: string[] = [];
  const state = { board, key: 'ssc_1.secret', off: false, up: true, answers: [] as TvCollectedView[] };
  const api: TvApi = {
    ask: () => {
      calls.push('ask');
      return ok({ code: 'K7M2P9QA', secret: 'secret-1', seconds: 600 });
    },
    collect: () => ok(state.answers.shift() ?? { state: 'waiting' }),
    board: () => no(401),
    shopBoard: (key) => {
      calls.push(`shop ${key}`);
      if (!state.up) return no(503);
      return state.off || key !== state.key ? no(401) : ok(state.board);
    },
  };
  return { api, calls, state };
}

let host: HTMLElement;
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const open = async (api: TvApi) => {
  await act(async () => render(<App api={api} go={() => undefined} />, host));
  await pass(0);
};
const show = async (board: ShopBoardView) => {
  const s = server(board);
  localStorage.setItem(SHOP_SCREEN_KEY, s.state.key);
  await open(s.api);
  return s;
};
const text = () => host.textContent ?? '';
const said = (selector: string) => [...host.querySelectorAll(selector)].map((el) => el.textContent ?? '');

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse('2026-12-24T12:00:00.000Z') });
  localStorage.clear();
  window.history.replaceState(null, '', '/tv/');
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  vi.useRealTimers();
});

describe('a screen connected by a shop', () => {
  it('keeps the shop’s key and no other, and shows its board — at once, and each time the page opens', async () => {
    const s = server();
    s.state.answers.push({ state: 'connected', kind: 'shop', key: s.state.key } as TvCollectedView);
    await open(s.api);
    await pass(POLL_MS);
    await pass(0);
    expect([localStorage.getItem(SHOP_SCREEN_KEY), localStorage.getItem(HUB_SCREEN_KEY), localStorage.getItem(BUSINESS_SCREEN_KEY)]).toEqual([s.state.key, null, null]);
    expect(host.querySelector('.tvb__name')?.textContent).toBe('Mama Njeri Shop');
    // The page opened again tomorrow: straight to the board, no code asked for.
    await act(async () => render(null, host));
    s.calls.length = 0;
    await open(s.api);
    expect(s.calls).toEqual([`shop ${s.state.key}`]);
    expect(host.querySelector('.tvb__clock')?.textContent).toBe('15:00');
  });
});

describe('what the counter is doing now', () => {
  it('a parcel taken in: where it goes, by its letter and row, its colour in words and a mark on the drawn shelf', async () => {
    await show(view({ doing: [{ kind: 'put', ref: '234567', slot: 'Green-3', at: '2026-12-24T11:59:00.000Z' }] as never }));
    const card = host.querySelector('.tvnow__card');
    expect(card?.className).toBe('tvnow__card');
    expect(card?.textContent).toContain(t('tv.shop.put'));
    expect(card?.querySelector('.tvplace__chip')?.textContent).toBe('D3');
    expect(card?.querySelector('.tvplace__chip')?.className).toContain('tvcol--green');
    expect(card?.querySelector('.tvplace__words')?.textContent).toBe(t('tv.shop.place', { colour: t('common.shelf.colour.green'), row: 3 }));
    expect(card?.textContent).toContain('…234567');
    // The shelf as the shop set it up — five columns under their letters, four rows — and one place marked, with more than its colour.
    const shelf = card?.querySelector('.tvshelf');
    expect(shelf?.getAttribute('aria-label')).toBe(t('tv.shop.shelfAria', { letter: 'D', row: 3 }));
    expect([...(shelf?.querySelectorAll('.tvshelf__head') ?? [])].map((h) => h.textContent)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect([...(shelf?.querySelectorAll('.tvshelf__row') ?? [])].map((r) => r.textContent)).toEqual(['1', '2', '3', '4']);
    const cells = [...(shelf?.querySelectorAll('.tvshelf__cell') ?? [])];
    expect(cells).toHaveLength(20);
    const marked = cells.map((c, i) => (c.className.includes('tvshelf__cell--at') ? i : -1)).filter((i) => i >= 0);
    // Row 3, column D: the fourth of the third five.
    expect(marked).toEqual([2 * 5 + 3]);
    expect(cells[13].querySelector('.tvshelf__dot')).not.toBeNull();
    // Never the place as the server stores it.
    expect(text()).not.toContain('Green-3');
  });

  it('a parcel being handed out: taken from its place — its own words, its own sign and a heavy edge, never a colour alone', async () => {
    await show(view({ doing: [{ kind: 'take', ref: '881200', slot: 'Red-1', at: '2026-12-24T11:59:30.000Z' }, { kind: 'put', ref: '234567', slot: 'Green-3', at: '2026-12-24T11:59:00.000Z' }] as never }));
    const cards = [...host.querySelectorAll('.tvnow__card')];
    expect(cards.map((c) => c.className)).toEqual(['tvnow__card tvnow__card--take', 'tvnow__card']);
    expect(cards[0].textContent).toContain(t('tv.shop.take'));
    expect(cards[0].textContent).not.toContain(t('tv.shop.put'));
    expect(cards[0].querySelector('.tvplace__chip')?.textContent).toBe('A1');
    // A sign each, of another shape.
    const signs = cards.map((c) => c.querySelector('.tvnow__act svg')?.innerHTML);
    expect(signs[0]).toBeTruthy();
    expect(signs[0]).not.toBe(signs[1]);
  });

  it('a parcel that goes into a bag names the bag; one with nowhere said stands by the counter; more than fit are counted', async () => {
    await show(view({ doing: [{ kind: 'put', ref: '111111', bag: 'BAG-7781', at: '2026-12-24T11:59:00.000Z' }, { kind: 'take', ref: '222222', at: '2026-12-24T11:58:00.000Z' }] as never, doingMore: 3 }));
    const cards = said('.tvnow__card');
    expect(cards[0]).toContain(t('tv.shop.putBag'));
    expect(cards[0]).toContain('BAG-7781');
    expect(cards[1]).toContain(t('tv.shop.byCounter'));
    expect(host.querySelector('.tvshelf')).toBeNull();
    expect(host.querySelector('.tvnow__more')?.textContent).toBe(t('tv.shop.nowMore', { count: 3 }));
  });

  it('shows two large at most, the newest, and counts every other one: a shelf of ten columns needs half the screen', async () => {
    const at = (s: number) => `2026-12-24T11:59:${String(s).padStart(2, '0')}.000Z`;
    const doing = [
      { kind: 'take', ref: '100001', slot: 'Brown-2', at: at(40) },
      { kind: 'put', ref: '100002', slot: 'Red-1', at: at(30) },
      { kind: 'put', ref: '100003', slot: 'Blue-1', at: at(20) },
      { kind: 'take', ref: '100004', slot: 'Green-1', at: at(10) },
    ];
    await show(view({ shelf: { rows: 4, cols: 10, places: 40, free: 9 }, doing: doing as never, doingMore: 1 }));
    const cards = said('.tvnow__card');
    expect(cards).toHaveLength(2);
    expect(cards[0]).toContain('…100001');
    expect(cards[1]).toContain('…100002');
    expect(host.querySelectorAll('.tvshelf__cell--at')).toHaveLength(2);
    expect(host.querySelector('.tvnow__more')?.textContent).toBe(t('tv.shop.nowMore', { count: 3 }));
  });

  it('a place no longer on the shelf (the shelf was made smaller) is still said, and not drawn', async () => {
    await show(view({ shelf: { rows: 2, cols: 3, places: 6, free: 1 }, doing: [{ kind: 'take', ref: '333333', slot: 'Green-3', at: '2026-12-24T11:59:00.000Z' }] as never }));
    expect(host.querySelector('.tvplace__chip')?.textContent).toBe('D3');
    expect(host.querySelector('.tvshelf')).toBeNull();
  });

  it('nothing in hand: no band at all, and the lists have the whole screen', async () => {
    await show(view());
    expect(host.querySelector('.tvnow')).toBeNull();
    expect(text()).toContain(t('tv.emptyIn'));
    expect(text()).toContain(t('tv.emptyOut'));
  });
});

describe('what comes in and what waits to leave', () => {
  const full = () =>
    view({
      shelf: { rows: 4, cols: 5, places: 20, free: 0 },
      in: { rows: [{ ref: '900001', way: 'hub', size: 'M', late: true }, { ref: '900002', way: 'driver', size: 'S' }, { ref: '900003', way: 'booked', size: 'HEAVY' }], more: 0, onTheWay: 2, booked: 1, late: 1 },
      out: {
        rows: [
          { ref: '800001', for: 'driver', size: 'S', slot: 'Red-2', since: '2026-12-24T11:00:00.000Z' },
          { ref: '800002', for: 'driver', size: 'L', bag: 'BAG-7781', since: '2026-12-24T11:10:00.000Z' },
          { ref: '800003', for: 'receiver', size: 'M', slot: 'Blue-1', since: '2026-12-10T09:00:00.000Z', long: true },
          { ref: '800004', for: 'receiver', size: 'M', since: '2026-12-24T10:00:00.000Z' },
        ],
        more: 6,
        drivers: 2,
        receivers: 8,
        long: 1,
      },
    } as never);

  it('coming in: the end of its number, its size, how it comes, and late — with the counts, and a full shelf marked', async () => {
    await show(full());
    const [coming] = [...host.querySelectorAll('.tvside')];
    const rows = [...coming.querySelectorAll('.tvrow')].map((r) => r.textContent ?? '');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toContain('…900001');
    expect(rows[0]).toContain(t('tv.shop.size.M'));
    expect(rows[0]).toContain(t('tv.shop.way.hub'));
    expect(rows[0]).toContain(t('tv.late'));
    expect(rows[1]).toContain(t('tv.shop.way.driver'));
    expect(rows[1]).not.toContain(t('tv.late'));
    expect(rows[2]).toContain(t('tv.shop.way.booked'));
    expect(rows[2]).toContain(t('tv.shop.size.HEAVY'));
    const tiles = [...coming.querySelectorAll('.tvtile')].map((x) => [x.querySelector('.tvtile__l')?.textContent, x.querySelector('.tvtile__v')?.textContent, x.className.includes('tvtile--mark')]);
    expect(tiles).toEqual([
      [t('tv.shop.onTheWay'), '2', false],
      [t('tv.shop.booked'), '1', false],
      [t('tv.late'), '1', true],
      [t('tv.shop.free'), '0', true],
    ]);
  });

  it('going out: the place each is taken from first, then which parcel and whom it waits for — and the rest counted', async () => {
    await show(full());
    const going = [...host.querySelectorAll('.tvside')][1];
    const rows = [...going.querySelectorAll('.tvrow')];
    expect(rows.map((r) => r.querySelector('.tvrow__place')?.textContent)).toEqual([
      // In a row the letter and the row stand on the colour, and the colour's name beside them: found without telling colours apart.
      `A2${t('common.shelf.colour.red')}`,
      'BAG-7781',
      `F1${t('common.shelf.colour.blue')}`,
      t('tv.shop.byCounter'),
    ]);
    const words = rows.map((r) => r.textContent ?? '');
    expect(words[0]).toContain('…800001');
    expect(words[0]).toContain(t('tv.shop.for.driver'));
    // One that has waited long says so in place of “To collect”, with a sign beside the words; the others say whom they wait for.
    expect(words[2]).toContain(t('tv.shop.long'));
    expect(rows[2].querySelector('.tvrow__late svg')).not.toBeNull();
    expect(words[3]).toContain(t('tv.shop.for.receiver'));
    expect(words[3]).not.toContain(t('tv.shop.long'));
    expect([...going.querySelectorAll('.tvtile__v')].map((x) => x.textContent)).toEqual(['2', '8', '1']);
    expect(going.querySelector('.tvside__page')?.textContent).toContain(t('tv.more', { count: 6 }));
    expect(text()).not.toMatch(/Red-2|Blue-1/);
  });
});

describe('what the shop ticked for this screen (2026-12-25)', () => {
  it('a new line is said large between the lists and the foot, in the topic’s words alone; none, and there is no band', async () => {
    const s = await show(view({ notices: [{ id: 'n1', topic: 'bus', at: '2026-12-24T11:59:57.000Z', count: 1 }], sound: false }));
    const band = host.querySelector('[data-screen-notices]');
    expect(band?.querySelector('[data-notice-large] .tvnote__words')?.textContent).toBe(t('screens.topic.bus'));
    expect(band?.querySelector('[data-notice-large] .tvnote__count')).toBeNull();
    expect(band?.previousElementSibling?.className).toContain('tvb__sides');
    expect(band?.nextElementSibling?.className).toBe('tvb__foot');
    // A line somebody chose to show says its own words.
    s.state.board = view({ now: '2026-12-24T12:00:05.000Z', notices: [{ id: 'hand:n7:1', words: 'The shelf is full', at: '2026-12-24T12:00:04.000Z', count: 1 }], sound: false });
    await pass(SHOP_READ_MS);
    expect(said('[data-notice-large] .tvnote__words')).toEqual(['The shelf is full']);
    s.state.board = view({ now: '2026-12-24T12:00:10.000Z', notices: [], sound: false });
    await pass(SHOP_READ_MS);
    expect(host.querySelector('[data-screen-notices]')).toBeNull();
  });
});

describe('by itself', () => {
  it('reads again every few seconds, so the place in hand is there while it is still held', async () => {
    const s = await show(view());
    expect(host.querySelector('.tvnow')).toBeNull();
    s.state.board = view({ doing: [{ kind: 'take', ref: '881200', slot: 'Red-1', at: '2026-12-24T12:00:02.000Z' }] as never });
    await pass(SHOP_READ_MS);
    expect(host.querySelector('.tvnow__card--take')?.textContent).toContain('…881200');
    s.state.board = view();
    await pass(SHOP_READ_MS);
    expect(host.querySelector('.tvnow')).toBeNull();
  });

  it('with no signal it keeps what it read and says from when; taken off, its key is forgotten and it shows a new code', async () => {
    const s = await show(view({ out: { rows: [{ ref: '800001', for: 'driver', size: 'S', slot: 'Red-2', since: '2026-12-24T11:00:00.000Z' }], more: 0, drivers: 1, receivers: 0, long: 0 } as never }));
    expect(text()).toContain(t('tv.read', { time: '15:00' }));
    s.state.up = false;
    await pass(SHOP_READ_MS);
    expect(text()).toContain(t('tv.stale', { time: '15:00' }));
    expect(text()).toContain('…800001');
    s.state.up = true;
    s.state.off = true;
    await pass(SHOP_READ_MS);
    await pass(0);
    expect(localStorage.getItem(SHOP_SCREEN_KEY)).toBeNull();
    expect(text()).toContain(t('tv.takenOff'));
    expect(text()).toContain('K7M2-P9QA');
  });
});
