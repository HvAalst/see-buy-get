// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { pastLink, tap, withText } from '../../shared/taps';
import { TOPIC_WORDS } from '../../shared/tv/notices';
import { tellScreens } from '../../shared/useLiveTick';
import type { Result, SbgError } from '../../lib/sbg';
import './english';
import { PairedWall } from './screens/PairedWall';
import { WallScreensCard } from './screens/WallScreensCard';
import { PrintScreen } from './screens/PrintScreen';
import { PeopleSheet } from '../agent/screens/PeopleSheet';
import type { PeopleApi, StaffRow } from '../agent/people';
import { tagsOfBatch, TAGS_AT_ONCE } from './print';
import { boardReadOfWall, byWhom, keepWallScreen, wallPageOf, wallScreenKept, type WallBoardView, type WallScreenApi, type WallScreensView, type WallScreenView } from './wallScreen';

/*
 * 2026-12-09 — A WALL SCREEN PAIRED ONCE, TAPPED THROUGH (weakness A2). The screen on the wall shows the board with the key it
 * keeps, nobody signed in on it; taken off, it forgets its key and goes back to seebuyget.com/tv; a closed hub says only that.
 * 2026-12-24 — the owner's "Wall screens": the code the television shows is typed or scanned, held beside the screen's, named and
 * connected; five at most, one taken off asked first, the list read again when another phone changes them. The People sheet reads again when told. The print batch reads its tags in one call.
 */

const ok = <T,>(data: T) => Promise.resolve({ data, error: null, status: 200 } as Result<T>);
const refusal = (status: number, detail = ''): SbgError => ({ code: status === 401 ? 'UNAUTHORIZED' : status === 403 ? 'FORBIDDEN' : 'INVALID_STATE', status, title: '', detail, retryable: false });
const no = <T,>(status: number, detail = '') => Promise.resolve({ data: null, error: refusal(status, detail), status } as unknown as Result<T>);

const settle = async (rounds = 6) => {
  for (let i = 0; i < rounds; i += 1) await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
};

async function typeInto(id: string, value: string) {
  const input = document.getElementById(id) as HTMLInputElement;
  await act(async () => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

const BOARD: WallBoardView = {
  mdpId: 'mdp_juja',
  hubName: 'Juja Hub',
  screenName: 'Loading dock',
  closed: false,
  bags: [{ code: 'BAG-1', status: 'filling', destinationNodeId: 'mdp_nakuru', destinationLabel: 'Nakuru', bay: 'B-4', unitsUsed: 8, capacityUnits: 10 }],
  toSort: 3,
  late: [{ kind: 'driver', bag: 'BAG-9', since: '2026-12-09T08:00:00.000Z', to: 'Nakuru' }],
  coming: 2,
};
const CODE = 'K7M2P9QX';
const KEY = 'wsc_1.the-secret';

/** A stand-in server for the wall screen's two calls: one key, and a hub that can take the screen off. */
function wallServer(view: WallBoardView = BOARD) {
  const calls: string[] = [];
  let off = false;
  let sessions = 0;
  const api: WallScreenApi = {
    session: (key) => {
      calls.push('session');
      if (off || key !== KEY) return no(401);
      sessions += 1;
      return ok({ screenId: 'wsc_1', hubName: 'Juja Hub', screenName: 'Loading dock', token: { access_token: `tok-wall-${sessions}` } });
    },
    board: (bearer) => {
      calls.push(`board ${bearer}`);
      if (off) return no(401);
      return ok(view);
    },
  };
  return { api, calls, takeOff: () => void (off = true) };
}

/** The hub's live view as the server holds it open for the screen: written to by the test, ended when the hub takes it off. */
function liveServer() {
  const opened: string[] = [];
  const streams: Array<{ say: (s: string) => void; end: () => void }> = [];
  let refuse = false;
  const fetchFn = (async (_url: string, init?: RequestInit) => {
    opened.push(String((init?.headers as Record<string, string>)?.authorization ?? ''));
    if (refuse) return new Response(null, { status: 401 });
    let ctl!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        ctl = c;
      },
    });
    const enc = new TextEncoder();
    const s = {
      say: (text: string) => ctl.enqueue(enc.encode(text)),
      end: () => {
        try {
          ctl.close();
        } catch {
          /* gone */
        }
      },
    };
    init?.signal?.addEventListener('abort', () => s.end());
    streams.push(s);
    s.say('event: live\ndata: {}\n\n');
    return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }) as unknown as typeof fetch;
  return {
    fetchFn,
    opened,
    tell: (topics: string[]) => streams[streams.length - 1].say(`event: changed\ndata: ${JSON.stringify({ topics, hub: 'did:sbg:mdp:juja' })}\n\n`),
    /** The hub took the screen off: its stream ends, and asked again it is refused. */
    cut: () => {
      refuse = true;
      for (const s of streams) s.end();
    },
  };
}

describe('a wall screen’s address, key and board, as plain parts', () => {
  beforeEach(() => localStorage.clear());

  it('the wall only where the address asks for it and a key is kept: without either it is the way to connect one, or the Hub app itself', () => {
    expect(wallPageOf('?wall', 'wsc_1.x')).toBe('board');
    expect(wallPageOf('?go=x&wall=1', 'wsc_1.x')).toBe('board');
    expect(wallPageOf('?wall', null)).toBe('connect');
    // A computer connected as a screen once still opens the Hub app: nobody is shut out of it.
    expect(wallPageOf('', 'wsc_1.x')).toBe('app');
    expect(wallPageOf('?go=people', null)).toBe('app');
    keepWallScreen('wsc_1.x');
    expect(wallScreenKept()).toBe('wsc_1.x');
    keepWallScreen(null);
    expect(wallScreenKept()).toBeNull();
    expect(byWhom('the owner', 'de eigenaar')).toBe('de eigenaar');
    expect(byWhom('Achieng', 'the owner')).toBe('Achieng');
  });

  it('the board as the wall reads it: its late bags as the rows the board reads, never a parcel', () => {
    const read = boardReadOfWall(BOARD, 1_000);
    expect(read).toMatchObject({ toSort: 3, coming: 2, readAt: 1_000, stale: false });
    expect(read.bags?.map((b) => b.code)).toEqual(['BAG-1']);
    expect(read.attention?.items).toEqual([{ kind: 'driver', bag: 'BAG-9', since: '2026-12-09T08:00:00.000Z', to: 'Nakuru' }]);
  });

  it('a print batch: the tags drawn in the order chosen; the bags not standing here named', () => {
    expect(TAGS_AT_ONCE).toBe(200);
    const { got, left } = tagsOfBatch(['BAG-2', 'bag-1', 'BAG-3'], { items: [{ code: 'BAG-1', svg: '<svg/>', zpl: '^XA^XZ' }, { code: 'BAG-3', svg: '' }], notHere: ['BAG-2'] });
    expect(got).toEqual([{ code: 'BAG-1', svg: '<svg/>', zpl: '^XA^XZ' }]);
    expect(left).toEqual(['BAG-2', 'BAG-3']);
    expect(tagsOfBatch(['BAG-1'], null)).toEqual({ got: [], left: ['BAG-1'] });
  });
});

describe('the screen on the wall, tapped through', () => {
  let host: HTMLElement;
  beforeEach(() => {
    localStorage.clear();
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  it('with its key: the board shown — the hub’s bays and late bags, never a person — nobody signed in, and nothing to tap', async () => {
    keepWallScreen(KEY);
    const server = wallServer();
    const live = liveServer();
    let off = 0;
    await act(async () => render(<PairedWall api={server.api} liveUrl="https://hub.test/v1/sbg/live" liveFetch={live.fetchFn} onOff={() => (off += 1)} />, host));
    await settle();
    expect(server.calls).toEqual(['session', 'board tok-wall-1']);
    const text = host.textContent ?? '';
    expect(text).toContain(t('mdp.wall.title', { hub: 'Juja Hub' }));
    expect(text).toContain('B-4');
    expect(text).toContain(t('mdp.wall.lateDriver', { bag: 'BAG-9', to: 'Nakuru' }));
    expect(text).toContain(t('mdp.wallScreen.named', { name: 'Loading dock' }));
    expect(host.querySelectorAll('button')).toHaveLength(0);
    expect(off).toBe(0);
    // Its live view opened with the screen's own sign-in.
    expect(live.opened).toEqual(['Bearer tok-wall-1']);
  });

  it('where the browser can give it the whole screen, one button does, and goes once it has', async () => {
    keepWallScreen(KEY);
    let asked = 0;
    let whole: Element | null = null;
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true });
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => whole });
    document.documentElement.requestFullscreen = async () => {
      asked += 1;
      whole = document.documentElement;
      document.dispatchEvent(new Event('fullscreenchange'));
    };
    try {
      await act(async () => render(<PairedWall api={wallServer().api} liveUrl="https://hub.test/v1/sbg/live" liveFetch={liveServer().fetchFn} onOff={() => undefined} />, host));
      await settle();
      await tap(withText(host, 'button', t('screens.fullScreen')));
      await settle();
      expect(asked).toBe(1);
      expect(withText(host, 'button', t('screens.fullScreen'))).toBeUndefined();
    } finally {
      Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: false });
      whole = null;
    }
  });

  it('told the floor changed, the board reads again', async () => {
    keepWallScreen(KEY);
    const server = wallServer();
    const live = liveServer();
    await act(async () => render(<PairedWall api={server.api} liveUrl="https://hub.test/v1/sbg/live" liveFetch={live.fetchFn} onOff={() => undefined} />, host));
    await settle();
    expect(host.textContent).toContain(t('mdp.wall.title', { hub: 'Juja Hub' }));
    const reads = server.calls.filter((c) => c.startsWith('board')).length;
    await act(async () => live.tell(['floor']));
    // The telling settles first (one read for a burst of messages).
    await act(async () => void (await new Promise((done) => setTimeout(done, 1_200))));
    await settle();
    expect(server.calls.filter((c) => c.startsWith('board')).length).toBe(reads + 1);
  });

  it('says what the hub ticked for it the moment it happens, under the board — and reads again when the hub’s bell moves (2026-12-25)', async () => {
    keepWallScreen(KEY);
    const now = Date.now();
    const server = wallServer({ ...BOARD, now: new Date(now).toISOString(), sound: false, notices: [{ id: 'n1', topic: 'cut_off', at: new Date(now - 3_000).toISOString(), count: 1 }] });
    const live = liveServer();
    await act(async () => render(<PairedWall api={server.api} liveUrl="https://hub.test/v1/sbg/live" liveFetch={live.fetchFn} onOff={() => undefined} />, host));
    await settle();
    const band = host.querySelector('[data-screen-notices]');
    expect(band?.querySelector('[data-notice-large] .tvnote__words')?.textContent).toBe(t('screens.topic.cut_off'));
    expect(band?.querySelector('[data-notice-large] .tvnote__sub')?.textContent).toBe(t('screens.notice.seeApp'));
    expect(band?.nextElementSibling?.className).toBe('wall__foot');
    // Still nothing to tap on the wall.
    expect(host.querySelectorAll('button')).toHaveLength(0);
    // A notice arriving, or one read in the app: the hub's bell says so, and the wall reads again.
    const reads = server.calls.filter((c) => c.startsWith('board')).length;
    await act(async () => live.tell(['bell']));
    await act(async () => void (await new Promise((done) => setTimeout(done, 1_200))));
    await settle();
    expect(server.calls.filter((c) => c.startsWith('board')).length).toBe(reads + 1);
  });

  it('a board with nothing to say has no band', async () => {
    keepWallScreen(KEY);
    const server = wallServer({ ...BOARD, sound: true, notices: [] });
    await act(async () => render(<PairedWall api={server.api} liveUrl="https://hub.test/v1/sbg/live" liveFetch={liveServer().fetchFn} onOff={() => undefined} />, host));
    await settle();
    expect(host.textContent).toContain(t('mdp.wall.title', { hub: 'Juja Hub' }));
    expect(host.querySelector('[data-screen-notices]')).toBeNull();
  });

  it('taken off by the hub: its live view ends, its key is refused and forgotten, and it goes back to where a screen is connected', async () => {
    keepWallScreen(KEY);
    const server = wallServer();
    const live = liveServer();
    let off = 0;
    await act(async () => render(<PairedWall api={server.api} liveUrl="https://hub.test/v1/sbg/live" liveFetch={live.fetchFn} onOff={() => (off += 1)} />, host));
    await settle();
    expect(host.textContent).toContain(t('mdp.wall.title', { hub: 'Juja Hub' }));
    server.takeOff();
    await act(async () => live.cut());
    // The stream is asked again after its pause, refused: the board is read at once, which asks the key again — refused.
    await act(async () => void (await new Promise((done) => setTimeout(done, 2_300))));
    await settle();
    expect(wallScreenKept()).toBeNull();
    expect(off).toBe(1);
    expect(host.textContent).toBe('');
  });

  it('a closed hub: that it is closed, and nothing else', async () => {
    keepWallScreen(KEY);
    const server = wallServer({ mdpId: 'mdp_juja', hubName: 'Juja Hub', screenName: 'Loading dock', closed: true });
    const live = liveServer();
    await act(async () => render(<PairedWall api={server.api} liveUrl="https://hub.test/v1/sbg/live" liveFetch={live.fetchFn} onOff={() => undefined} />, host));
    await settle();
    expect(host.textContent).toBe(`${t('mdp.wallScreen.closed', { hub: 'Juja Hub' })}${t('mdp.wallScreen.closedLede')}`);
  });

});

/** A stand-in server for the owner's "Wall screens", as the Hub app's client calls it. */
function screensServer(start: Omit<WallScreensView, 'offered'>) {
  const calls: string[] = [];
  // 2026-12-25 — what a wall screen can be told to say the moment it happens: the hub's own list, as the server gives it.
  let view: WallScreensView = { ...start, offered: [...HUB_TOPICS] };
  const client = {
    GET: async (path: string) => {
      calls.push(`GET ${path}`);
      return { data: view, error: undefined, response: new Response(null, { status: 200 }) };
    },
    POST: async (path: string, init: { body?: { code?: string; name?: string }; params?: { path?: { screenId?: string } } }) => {
      if (path === '/v1/sbg/hub/wall-screens') {
        calls.push(`connect ${init.body?.code} ${init.body?.name}`);
        if (init.body?.code !== CODE) return { data: undefined, error: { code: 'NOT_FOUND', title: '', status: 404, detail: 'That code is no longer on a screen.' }, response: new Response(null, { status: 404 }) };
        const made = { screenId: 'wsc_new', name: init.body?.name ?? '', pairedAt: '2026-12-09T10:00:00.000Z', pairedBy: 'the owner', topics: [...HUB_FIRST], sound: true };
        view = { ...view, paired: view.paired + 1, items: [...view.items, made] };
        return { data: made, error: undefined, response: new Response(null, { status: 201 }) };
      }
      const id = init.params?.path?.screenId;
      calls.push(`remove ${id}`);
      view = { ...view, paired: view.paired - 1, items: view.items.map((s) => (s.screenId === id ? { ...s, removedAt: '2026-12-09T11:00:00.000Z', removedBy: 'Otieno' } : s)) };
      return { data: view.items.find((s) => s.screenId === id), error: undefined, response: new Response(null, { status: 201 }) };
    },
    // 2026-12-10 — the hour its wall screens take a new version: an hour kept, or none.
    PUT: async (path: string, init: { body?: { hour?: number; topics?: WallScreenView['topics']; sound?: boolean }; params?: { path?: { screenId?: string } } }) => {
      calls.push(`PUT ${path} ${JSON.stringify(init.body ?? {})}`);
      // 2026-12-25 — what one screen says the moment it happens: its ticks and its sound, kept on that screen alone.
      if (path.endsWith('/through')) {
        const id = init.params?.path?.screenId;
        if (id === 'wsc_refused') return { data: undefined, error: { code: 'INVALID_STATE', title: '', status: 409, detail: 'That screen was taken off.' }, response: new Response(null, { status: 409 }) };
        view = { ...view, items: view.items.map((s) => (s.screenId === id ? { ...s, topics: init.body?.topics ?? s.topics, sound: init.body?.sound ?? s.sound } : s)) };
        return { data: view.items.find((s) => s.screenId === id), error: undefined, response: new Response(null, { status: 200 }) };
      }
      const { reloadHour: _gone, ...rest } = view;
      view = init.body?.hour === undefined ? rest : { ...rest, reloadHour: init.body.hour };
      return { data: view, error: undefined, response: new Response(null, { status: 200 }) };
    },
  };
  return { sbg: { request: (fn: (c: typeof client) => Promise<unknown>) => fn(client) } as never, calls };
}

const HUB_TOPICS = ['cut_off', 'sort_first', 'box_coming', 'arrivals', 'bags', 'message'] as const;
const HUB_FIRST = ['cut_off', 'sort_first', 'box_coming', 'arrivals'] as const;
const screen = (n: number, over: Partial<WallScreenView> = {}): WallScreenView => ({ screenId: `wsc_${n}`, name: `Wall ${n}`, pairedAt: '2026-12-09T08:00:00.000Z', pairedBy: 'the owner', topics: [...HUB_FIRST], sound: true, ...over });

describe('its owner’s wall screens, tapped through', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  it('connects one: the code on the screen typed, held beside the screen’s own, named — and it is in the list', async () => {
    const { sbg, calls } = screensServer({ items: [screen(1, { name: 'Loading dock', pairedBy: 'Otieno' })], paired: 1, most: 5 });
    await act(async () => render(<WallScreensCard sbg={sbg} />, host));
    await settle();
    expect(host.textContent).toContain('Loading dock');
    expect(host.textContent).toContain(t('screens.count', { count: 1, most: 5 }));
    await tap(withText(host, 'button', t('screens.connect')));
    // The address to open on the screen; the camera, or the code typed as it is written there: small letters and a dash.
    expect(document.body.textContent).toContain(t('screens.connect.step', { address: 'localhost:3000/tv' }));
    expect(withText(document.body, 'button', t('screens.connect.scan'))).toBeDefined();
    await typeInto('screen-code', 'k7m2-p9qx');
    expect(document.body.textContent).toContain(t('screens.connect.compare'));
    expect(document.body.querySelector('.tvconnect__code')?.textContent).toBe('K7M2-P9QX');
    // Nothing is connected before its name is given and the button tapped.
    const go = withText(document.body, 'button', t('screens.connect.go')) as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    expect(calls.filter((c) => c.startsWith('connect'))).toEqual([]);
    await typeInto('screen-name', 'Gate');
    await tap(withText(document.body, 'button', t('screens.connect.go')));
    await settle();
    expect(calls).toContain(`connect ${CODE} Gate`);
    expect(document.body.textContent).toContain(t('screens.connect.done', { name: 'Gate' }));
    expect(host.textContent).toContain(t('screens.count', { count: 2, most: 5 }));
    await tap(withText(document.body, 'button', t('screens.connect.close')));
    expect(document.getElementById('screen-name')).toBeNull();
  });

  it('a code no screen shows any more: said in the server’s words, nothing connected, and another may be read', async () => {
    const { sbg, calls } = screensServer({ items: [], paired: 0, most: 5 });
    await act(async () => render(<WallScreensCard sbg={sbg} />, host));
    await settle();
    await tap(withText(host, 'button', t('screens.connect')));
    await typeInto('screen-code', 'ABCDEFGH');
    await typeInto('screen-name', 'Gate');
    await tap(withText(document.body, 'button', t('screens.connect.go')));
    await settle();
    expect(calls).toContain('connect ABCDEFGH Gate');
    expect(document.body.textContent).toContain('That code is no longer on a screen.');
    await tap(withText(document.body, 'button', t('screens.connect.other')));
    expect(document.getElementById('screen-code')).not.toBeNull();
    expect((document.getElementById('screen-code') as HTMLInputElement).value).toBe('');
  });

  it('a code met by the phone’s own camera: the sheet opens with it, once', async () => {
    const { sbg } = screensServer({ items: [], paired: 0, most: 5 });
    let told = 0;
    const asked = { code: CODE, at: 1 };
    await act(async () => render(<WallScreensCard sbg={sbg} asked={asked} onAsked={() => (told += 1)} />, host));
    await settle();
    expect(document.body.querySelector('.tvconnect__code')?.textContent).toBe('K7M2-P9QX');
    expect(told).toBe(1);
    await tap(withText(document.body, 'button', t('screens.connect.notNow')));
    expect(document.body.querySelector('.tvconnect__code')).toBeNull();
  });

  it('five paired: says so with the number, and offers no code; the owner is said in the reader’s words', async () => {
    const { sbg } = screensServer({ items: [1, 2, 3, 4, 5].map((n) => screen(n)), paired: 5, most: 5 });
    await act(async () => render(<WallScreensCard sbg={sbg} />, host));
    await settle();
    expect(host.textContent).toContain(t('screens.full', { most: 5 }));
    expect(withText(host, 'button', t('screens.connect'))).toBeUndefined();
    expect(host.textContent).toContain(t('mdp.wallScreens.byOwner'));
    expect(host.textContent).not.toContain('the owner,');
  });

  // 2026-12-09 — the most is the hub's level's (the owner: a sort centre "may have" more than five), as the server says it.
  it('a sort centre: the server’s most, twenty — eight paired, and another may be paired', async () => {
    const { sbg } = screensServer({ items: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => screen(n)), paired: 8, most: 20 });
    await act(async () => render(<WallScreensCard sbg={sbg} />, host));
    await settle();
    expect(host.textContent).toContain(t('screens.count', { count: 8, most: 20 }));
    expect(withText(host, 'button', t('screens.connect'))).toBeDefined();
    expect(host.textContent).not.toContain(t('screens.full', { most: 20 }));
  });

  it('a level lowered below the screens it has: all still listed, said with both numbers, and no code offered', async () => {
    const { sbg } = screensServer({ items: [1, 2, 3, 4, 5, 6, 7].map((n) => screen(n)), paired: 7, most: 5 });
    await act(async () => render(<WallScreensCard sbg={sbg} />, host));
    await settle();
    for (const n of [1, 2, 3, 4, 5, 6, 7]) expect(host.textContent).toContain(`Wall ${n}`);
    expect(host.textContent).toContain(t('screens.count', { count: 7, most: 5 }));
    expect(host.textContent).toContain(t('mdp.wallScreens.over', { paired: 7, most: 5 }));
    expect(host.textContent).not.toContain(t('screens.full', { most: 5 }));
    expect(withText(host, 'button', t('screens.connect'))).toBeUndefined();
    // Each can still be taken off.
    expect([...host.querySelectorAll('button')].filter((b) => b.textContent?.trim() === t('screens.remove')).length).toBe(7);
  });

  it('takes one off, asked first; it stays listed with who took it off; another phone’s change reads the list again', async () => {
    const { sbg, calls } = screensServer({ items: [screen(1, { name: 'Loading dock' })], paired: 1, most: 5 });
    await act(async () => render(<WallScreensCard sbg={sbg} />, host));
    await settle();
    await tap(withText(host, 'button', t('screens.remove')));
    expect(calls.filter((c) => c.startsWith('remove'))).toEqual([]);
    expect(document.body.textContent).toContain(t('screens.removeTitle', { name: 'Loading dock' }));
    await tap(withText(document.body, 'button', t('screens.removeYes')));
    await settle();
    expect(calls.filter((c) => c.startsWith('remove'))).toEqual(['remove wsc_1']);
    // 2026-12-27 — what was taken off is one line on the page, with how many; who did it is a tap further.
    expect(pastLink(host, t('screens.history'))?.textContent).toContain(`${t('screens.history')} (1)`);
    expect(host.textContent).not.toContain('Otieno');
    await tap(pastLink(host, t('screens.history')));
    expect(host.textContent).toContain('Otieno');
    const reads = calls.filter((c) => c.startsWith('GET')).length;
    await act(async () => tellScreens(['people']));
    await settle();
    expect(calls.filter((c) => c.startsWith('GET')).length).toBe(reads + 1);
  });
});

describe('what one wall screen says the moment it happens (2026-12-25)', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const ticks = () => [...document.body.querySelectorAll<HTMLInputElement>('.through input[type="checkbox"]')];
  const turn = async (box: HTMLInputElement) => {
    await act(async () => {
      box.checked = !box.checked;
      box.dispatchEvent(new Event('input', { bubbles: true }));
      box.dispatchEvent(new Event('change', { bubbles: true }));
    });
  };
  const linkOf = (name: string) => host.querySelector(`button[aria-label="${t('screens.through.aria', { name })}"]`);

  it('opens that screen’s own ticks from the hub’s list, in the words the wall then says, and sends what was chosen', async () => {
    const { sbg, calls } = screensServer({ items: [screen(1, { name: 'Loading dock' }), screen(2, { name: 'Gate', topics: ['message'], sound: false })], paired: 2, most: 5 });
    await act(async () => render(<WallScreensCard sbg={sbg} />, host));
    await settle();
    expect(linkOf('Loading dock')?.textContent).toBe(t('notify.title'));
    expect(linkOf('Loading dock')?.querySelectorAll('svg')).toHaveLength(1);
    await tap(linkOf('Loading dock'));
    expect(document.body.textContent).toContain(t('screens.through.title', { name: 'Loading dock' }));
    expect([...document.body.querySelectorAll('.through .checkline')].map((l) => l.textContent)).toEqual([...HUB_TOPICS.map((id) => t(TOPIC_WORDS[id])), t('screens.through.sound')]);
    expect(ticks().map((b) => b.checked)).toEqual([true, true, true, true, false, false, true]);
    await turn(ticks()[0]);
    await turn(ticks()[4]);
    expect(calls.filter((c) => c.startsWith('PUT'))).toEqual([]);
    await tap(withText(document.body, 'button', t('common.save')));
    await settle();
    expect(calls.filter((c) => c.startsWith('PUT'))).toEqual(['PUT /v1/sbg/hub/wall-screens/{screenId}/through {"topics":["sort_first","box_coming","arrivals","bags"],"sound":true}']);
    expect(host.textContent).toContain(t('screens.through.saved', { name: 'Loading dock' }));
    expect(document.body.querySelector('.through')).toBeNull();
    // The other screen keeps its own.
    await tap(linkOf('Gate'));
    expect(ticks().map((b) => b.checked)).toEqual([false, false, false, false, false, true, false]);
  });

  it('a refusal is said in the server’s words and the sheet stays; a screen taken off offers no ticks', async () => {
    const { sbg } = screensServer({ items: [{ ...screen(1), screenId: 'wsc_refused', name: 'Dock' }, screen(2, { name: 'Old', removedAt: '2026-12-09T11:00:00.000Z', removedBy: 'Otieno' })], paired: 1, most: 5 });
    await act(async () => render(<WallScreensCard sbg={sbg} />, host));
    await settle();
    expect(linkOf('Old')).toBeNull();
    await tap(linkOf('Dock'));
    await turn(ticks()[5]);
    await tap(withText(document.body, 'button', t('common.save')));
    await settle();
    expect(document.body.textContent).toContain('That screen was taken off.');
    expect(document.body.textContent).toContain(t('screens.through.title', { name: 'Dock' }));
    expect(host.textContent).not.toContain(t('screens.through.saved', { name: 'Dock' }));
  });
});

describe('when the wall screens take a new version (2026-12-10)', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const choose = async (value: string) => {
    const select = document.getElementById('wall-reload-hour') as HTMLSelectElement;
    await act(async () => {
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
  };

  it('its owner: by themselves at first; an hour chosen is sent and said; back to by themselves, nothing sent but that', async () => {
    const { sbg, calls } = screensServer({ items: [screen(1)], paired: 1, most: 5 });
    await act(async () => render(<WallScreensCard sbg={sbg} owner />, host));
    await settle();
    expect(host.textContent).toContain(t('mdp.wallScreens.reloadAuto'));
    expect(host.textContent).not.toContain(t('mdp.wallReload.ownerSets'));
    await tap(withText(host, 'button', t('mdp.wallScreens.reloadChange')));
    expect(document.body.textContent).toContain(t('mdp.wallReload.body'));
    const select = document.getElementById('wall-reload-hour') as HTMLSelectElement;
    // By themselves, then every whole hour of the day.
    expect([...select.options].map((o) => o.textContent)).toEqual([t('mdp.wallReload.auto'), ...Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`)]);
    expect(select.value).toBe('auto');
    expect(calls.filter((c) => c.startsWith('PUT'))).toEqual([]);
    await choose('2');
    await tap(withText(document.body, 'button', t('mdp.wallReload.save')));
    await settle();
    expect(calls.filter((c) => c.startsWith('PUT'))).toEqual(['PUT /v1/sbg/hub/wall-screens/reload-hour {"hour":2}']);
    expect(host.textContent).toContain(t('mdp.wallScreens.reloadAt', { hour: '02:00' }));
    expect(host.textContent).toContain(t('mdp.wallReload.saved'));
    expect(document.getElementById('wall-reload-hour')).toBeNull();
    // Opened again: the hour kept is the one chosen; back to by themselves.
    await tap(withText(host, 'button', t('mdp.wallScreens.reloadChange')));
    expect((document.getElementById('wall-reload-hour') as HTMLSelectElement).value).toBe('2');
    await choose('auto');
    await tap(withText(document.body, 'button', t('mdp.wallReload.save')));
    await settle();
    expect(calls.filter((c) => c.startsWith('PUT'))[1]).toBe('PUT /v1/sbg/hub/wall-screens/reload-hour {}');
    expect(host.textContent).toContain(t('mdp.wallScreens.reloadAuto'));
  });

  it('midnight is an hour; kept as it was, nothing is sent', async () => {
    const { sbg, calls } = screensServer({ items: [], paired: 0, most: 5, reloadHour: 0 });
    await act(async () => render(<WallScreensCard sbg={sbg} owner />, host));
    await settle();
    expect(host.textContent).toContain(t('mdp.wallScreens.reloadAt', { hour: '00:00' }));
    await tap(withText(host, 'button', t('mdp.wallScreens.reloadChange')));
    expect((document.getElementById('wall-reload-hour') as HTMLSelectElement).value).toBe('0');
    await tap(withText(document.body, 'button', t('mdp.cutOffs.keep')));
    expect(calls.filter((c) => c.startsWith('PUT'))).toEqual([]);
  });

  it('a supervisor reads when, told the owner chooses, with no button', async () => {
    const { sbg } = screensServer({ items: [screen(1)], paired: 1, most: 5, reloadHour: 14 });
    await act(async () => render(<WallScreensCard sbg={sbg} />, host));
    await settle();
    expect(host.textContent).toContain(t('mdp.wallScreens.reloadAt', { hour: '14:00' }));
    expect(host.textContent).toContain(t('mdp.wallReload.ownerSets'));
    expect(withText(host, 'button', t('mdp.wallScreens.reloadChange'))).toBeUndefined();
  });
});

describe('the people sheet, told by the live view (follow-up c)', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  const rows: StaffRow[] = [{ memberId: 'ssm_1', name: 'Wanjiru', phoneEnds: '111', state: 'working', invitedAt: '2026-12-01T08:00:00Z', role: 'clerk' }];
  const standIn = () => {
    let lists = 0;
    const api = { list: () => ((lists += 1), ok(rows)) } as unknown as PeopleApi;
    return { api, lists: () => lists };
  };

  it('open, it reads again when another phone added or took somebody out; a sheet not told keeps what it read', async () => {
    const told = standIn();
    await act(async () => render(<PeopleSheet open onClose={() => undefined} api={told.api} liveNames={['people', 'changed']} />, host));
    await settle();
    expect(told.lists()).toBe(1);
    await act(async () => tellScreens(['people']));
    await settle();
    expect(told.lists()).toBe(2);
    await act(async () => tellScreens(['floor']));
    await settle();
    expect(told.lists()).toBe(2);
    await act(async () => render(null, host));
    const shop = standIn();
    await act(async () => render(<PeopleSheet open onClose={() => undefined} api={shop.api} />, host));
    await settle();
    await act(async () => tellScreens(['people']));
    await settle();
    expect(shop.lists()).toBe(1);
  });
});

describe('printing a batch of tags in one read (item 2)', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  it('reads the chosen tags in one call, prints those standing here, and names the one that is not', async () => {
    const asked: string[] = [];
    const client = {
      GET: async (path: string, init: { params?: { query?: { codes?: string } } }) => {
        asked.push(path);
        if (path === '/v1/sbg/mdps/{id}/bag-tags') {
          asked.push(`codes ${init.params?.query?.codes}`);
          return { data: { items: [{ code: 'BAG-1', svg: '<svg viewBox="0 0 10 10"></svg>' }], notHere: ['BAG-2'] }, error: undefined, response: new Response(null, { status: 200 }) };
        }
        if (path === '/v1/sbg/mdps/{id}/bays') return { data: { stops: [] }, error: undefined, response: new Response(null, { status: 200 }) };
        return { data: { items: [] }, error: undefined, response: new Response(null, { status: 200 }) };
      },
    };
    const sbg = { request: (fn: (c: typeof client) => Promise<unknown>) => fn(client) } as never;
    const bag = (code: string) => ({ toteId: code, code, status: 'filling', locationId: 'mdp_juja', parcels: [], unitsUsed: 2, weightKg: 1 }) as never;
    const printed: string[] = [];
    await act(async () => render(<PrintScreen sbg={sbg} mdpId="mdp_juja" hubName="Juja Hub" bags={[bag('BAG-1'), bag('BAG-2')]} onPrint={(_title, html) => printed.push(html)} />, host));
    await settle();
    await tap(withText(host, 'button', t('mdp.print.printTags', { count: 2 })));
    await settle();
    expect(asked.filter((p) => p === '/v1/sbg/mdps/{id}/bag-tags')).toHaveLength(1);
    expect(asked).toContain('codes BAG-1,BAG-2');
    expect(asked).not.toContain('/v1/sbg/totes/{code}/tag');
    expect(printed).toHaveLength(1);
    expect(printed[0]).toContain('BAG-1');
    expect(host.textContent).toContain(t('mdp.print.tagsLeft', { list: 'BAG-2' }));
  });
});
