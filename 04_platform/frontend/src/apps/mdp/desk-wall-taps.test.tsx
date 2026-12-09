// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { tap, withText } from '../../shared/taps';
import './english';

const { downloaded } = vi.hoisted(() => ({ downloaded: [] as Array<[string, string]> }));
vi.mock('../../shared/download', () => ({ downloadZpl: (name: string, zpl: string) => downloaded.push([name, zpl]) }));

import { WallBoard, WALL_KEY, keepWall, wallKept } from './screens/WallBoard';
import { DeskFloor } from './screens/DeskFloor';
import { PrintScreen } from './screens/PrintScreen';
import { DESK_READ_MS, WALL_READ_MS } from './wall';
import { HUB_LIVE_SLOW_MS } from './hubLive';
import { tellScreens } from '../../shared/useLiveTick';
import type { MdpState } from './useMdpApp';
import type { ToteView } from './types';

/*
 * 2026-12-09 — THE DESK, THE WALL BOARD AND PRINTING IN A BATCH, TAPPED THROUGH (hub plan part 8; the owner, D10: "a"). The wall board
 * reads the floor by itself, says each bay's fill as a number and a word, its cut-off and its late bags as words, shows no person's
 * name, and has nothing to tap but the way off — which signs the screen out, and is asked first. The desk beside the scanning shows
 * the floor and tells the scanning when the hub is a sort centre. Printing picks from three lists and prints each choice at once.
 */

const HUB = { mdpId: 'MDP-1', name: 'Juja Hub' };
const SOON = new Date(Date.now() + 20 * 60_000).toISOString();
const bag = (code: string, over: Partial<ToteView> = {}): ToteView => ({ toteId: `t-${code}`, code, status: 'filling', locationId: 'MDP-1', destinationNodeId: 'SHOP-A', destinationLabel: 'Duka A', parcels: ['P1'], unitsUsed: 8, weightKg: 1, bay: 'Bay 4', ...over });

type Answer = { data?: unknown; error?: unknown };
function standIn(answers: Record<string, Answer | ((init: unknown) => Answer)>) {
  const asked: string[] = [];
  const client = {
    GET: async (path: string, init: unknown) => {
      asked.push(path);
      const a = answers[path];
      if (!a) throw new Error(`not answered: ${path}`);
      const got = typeof a === 'function' ? a(init) : a;
      return { ...got, response: new Response(null, { status: got.error ? 400 : 200 }) };
    },
  };
  return { sbg: { request: (fn: (c: typeof client) => Promise<unknown>) => fn(client) } as never, asked };
}

const FLOOR: Record<string, Answer> = {
  '/v1/sbg/mdps/{id}/floor': { data: { mdpId: 'MDP-1', queue: ['P7', 'P8', 'P9'], total: 3, parcels: [], bags: [bag('BAG-1'), bag('BAG-3', { status: 'available', destinationNodeId: 'MDP-2', destinationLabel: 'Nakuru Hub', bay: undefined })] } },
  '/v1/sbg/mdps/{id}/cut-offs': {
    data: { mdpId: 'MDP-1', required: true, missing: false, stops: [{ nextStopId: 'SHOP-A', label: 'Duka A', kind: 'pudo', bay: 'Bay 4', days: {}, next: { day: '', weekday: 'wed', clock: '10:25', at: SOON, soon: true }, bags: 1, parcels: 1 }] },
  },
  '/v1/sbg/mdps/{id}/attention': { data: { mdpId: 'MDP-1', level: 'sort_centre', on: true, count: 1, items: [{ kind: 'driver', act: 'load', bag: 'BAG-3', to: 'Nakuru Hub', since: '2026-12-09T08:00:00.000Z' }] } },
  // A driver's name is on what is coming in: it never reaches the wall.
  '/v1/sbg/mdps/{id}/coming': { data: { mdpId: 'MDP-1', items: [{ code: 'BAG-C', status: 'in_transit', parcels: 4, driver: 'Wanjiku Kamau', plate: 'KDA 1' }] } },
};

const settle = () =>
  act(async () => {
    await new Promise((done) => setTimeout(done, 0));
  });

describe('the wall board', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    sessionStorage.clear();
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.restoreAllMocks();
  });

  it('reads the floor by itself and says each bay, its fill, its cut-off and its late bags in words — no person’s name', async () => {
    const every = vi.spyOn(window, 'setInterval');
    const { sbg, asked } = standIn(FLOOR);
    await act(async () => render(<WallBoard sbg={sbg} hub={HUB} onLeave={() => undefined} />, host));
    await settle();
    expect(asked).toEqual(expect.arrayContaining(['/v1/sbg/mdps/{id}/floor', '/v1/sbg/mdps/{id}/cut-offs', '/v1/sbg/mdps/{id}/attention', '/v1/sbg/mdps/{id}/coming']));
    // Read again by itself, calmly.
    expect(every.mock.calls.some(([, ms]) => ms === WALL_READ_MS)).toBe(true);
    const text = host.textContent ?? '';
    expect(text).toContain('Wall board — Juja Hub');
    // To sort, going out, coming in, late: four numbers with their words.
    expect([...host.querySelectorAll('.board__tile')].map((el) => el.textContent)).toEqual(['3To sort', '2Bags going out', '1Bags coming in', '1Late bags']);
    // The bay large, its fill a number and a word beside its bar, its cut-off counted down and "close now" said.
    expect(withText(host, '.board__bay', 'Bay 4')).toBeTruthy();
    expect(withText(host, '.board__fill', '80% full')).toBeTruthy();
    expect(host.querySelector('.board__bar')?.getAttribute('aria-valuenow')).toBe('80');
    expect(text).toMatch(/Cut-off 10:25: in 2\d minutes/);
    expect(text).toContain('Close the bags now');
    // A stop with no bay named: its name large, and that no bay is named; its late bag said as a word.
    expect(withText(host, '.board__bay', 'Nakuru Hub')).toBeTruthy();
    expect(text).toContain('No bay named');
    expect(withText(host, '.board__late', 'Late: 1 bag')).toBeTruthy();
    expect(text).toContain('Bag BAG-3 to Nakuru Hub: closed, and no driver has come for it');
    expect(text).not.toContain('Wanjiku');
    expect(text).toMatch(/Read at \d\d:\d\d/);
    // Nothing to tap but the way off.
    expect([...host.querySelectorAll('button, input, a, select, textarea')].map((el) => el.textContent)).toEqual(['Leave the wall board']);
  });

  it('its way off is asked first, and then signs the screen out; kept off, it stays', async () => {
    const onLeave = vi.fn();
    const { sbg } = standIn(FLOOR);
    await act(async () => render(<WallBoard sbg={sbg} hub={HUB} onLeave={onLeave} />, host));
    await settle();
    await tap(withText(host, 'button', 'Leave the wall board'));
    expect(onLeave).not.toHaveBeenCalled();
    expect(host.textContent).toContain('Leaving signs this screen out.');
    await tap(withText(host, 'button', 'Keep the wall board on'));
    expect(withText(host, 'button', 'Leave the wall board')).toBeTruthy();
    await tap(withText(host, 'button', 'Leave the wall board'));
    await tap(withText(host, 'button', 'Sign this screen out'));
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it('a sign-in that ended signs the screen out; with no signal it keeps what it read and says so', async () => {
    const onLeave = vi.fn();
    const gone = { error: { code: 'UNAUTHORIZED', status: 401, title: '', detail: '', params: { source: 'mint' } } };
    const { sbg } = standIn({ ...FLOOR, '/v1/sbg/mdps/{id}/floor': gone });
    await act(async () => render(<WallBoard sbg={sbg} hub={HUB} onLeave={onLeave} />, host));
    await settle();
    expect(onLeave).toHaveBeenCalled();

    await act(async () => render(null, host));
    const offline = { error: { code: 'NETWORK', status: 0, title: '', detail: '' } };
    const quiet = standIn({ '/v1/sbg/mdps/{id}/floor': offline, '/v1/sbg/mdps/{id}/cut-offs': offline, '/v1/sbg/mdps/{id}/attention': offline, '/v1/sbg/mdps/{id}/coming': offline });
    await act(async () => render(<WallBoard sbg={quiet.sbg} hub={HUB} onLeave={() => undefined} />, host));
    await settle();
    expect(host.textContent).toContain('Reading the floor…');
    expect([...host.querySelectorAll('.board__v')].map((el) => el.textContent)).toEqual(['—', '—', '—', '—']);
  });

  it('kept for the tab: a reload finds it, leaving forgets it', () => {
    expect(wallKept()).toBeNull();
    keepWall('did:sbg:mdp:juja');
    expect(sessionStorage.getItem(WALL_KEY)).toBe('did:sbg:mdp:juja');
    expect(wallKept()).toBe('did:sbg:mdp:juja');
    keepWall(null);
    expect(wallKept()).toBeNull();
  });
});

describe('the desk beside the scanning', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  const state = (over: Partial<MdpState> = {}) => ({ hub: { mdpId: 'MDP-1', did: 'did:hub', name: 'Juja Hub' }, totes: [bag('BAG-1')], inbound: [{ parcelId: 'P7', atMdpId: 'MDP-1', size: 'S', status: 'At_MDP', destZone: 'Z' }], stale: false, ...over }) as unknown as MdpState;

  it('shows the floor from the scanning’s own bags, what is coming with its driver, and tells the scanning a sort centre waits for signal', async () => {
    const levels: Array<string | null> = [];
    const { sbg, asked } = standIn({ ...FLOOR, '/v1/sbg/mdps/{id}/level': { data: { mdpId: 'MDP-1', level: 'sort_centre' } } });
    await act(async () => render(<DeskFloor sbg={sbg} state={state()} onLevel={(l) => levels.push(l)} />, host));
    await settle();
    // Its bags are the scanning's: the floor is not read again here.
    expect(asked).not.toContain('/v1/sbg/mdps/{id}/floor');
    expect([...host.querySelectorAll('.board__tile')].map((el) => el.textContent)).toEqual(['1To sort', '1Bags going out', '1Bags coming in', '1Late bags']);
    expect(withText(host, '.board__fill', '80% full')).toBeTruthy();
    expect(host.textContent).toContain('Coming in');
    expect(levels).toEqual(['sort_centre']);
    // No signal at a sort centre's desk: said plainly.
    await act(async () => render(<DeskFloor sbg={sbg} state={state({ stale: true })} onLevel={(l) => levels.push(l)} />, host));
    expect(host.textContent).toContain('At a sort centre this desk sorts with signal only.');
    await act(async () => render(null, host));
    expect(levels[levels.length - 1]).toBeNull();
  });

  it('below a sort centre no such word: its scanning keeps sorting with no signal', async () => {
    const levels: Array<string | null> = [];
    const { sbg } = standIn({ ...FLOOR, '/v1/sbg/mdps/{id}/level': { data: { mdpId: 'MDP-1', level: 'standard' } } });
    await act(async () => render(<DeskFloor sbg={sbg} state={state({ stale: true })} onLevel={(l) => levels.push(l)} />, host));
    await settle();
    expect(levels).toEqual(['standard']);
    expect(host.textContent).not.toContain('sorts with signal only');
  });

  /*
   * 2026-12-09 — WEAKNESS A: the desk reads again when the hub's live view says so — its cut-offs, its list and what is coming when
   * the floor, the list or the cut-offs changed; its level when its level changed, which it read once before — and slowly by itself
   * while the live view is open, as before while it is not.
   */
  it('reads again when the hub’s live view says what changed, and slowly by itself while it is open', async () => {
    const every = vi.spyOn(window, 'setInterval');
    const levels: Array<string | null> = [];
    let level = 'standard';
    const { sbg, asked } = standIn({ ...FLOOR, '/v1/sbg/mdps/{id}/level': () => ({ data: { mdpId: 'MDP-1', level } }) });
    await act(async () => render(<DeskFloor sbg={sbg} state={state({ live: 'live' })} onLevel={(l) => levels.push(l)} />, host));
    await settle();
    const times = (path: string) => asked.filter((p) => p === path).length;
    expect([times('/v1/sbg/mdps/{id}/level'), times('/v1/sbg/mdps/{id}/cut-offs'), times('/v1/sbg/mdps/{id}/attention')]).toEqual([1, 1, 1]);
    // Open: five minutes by itself, never the minute it read every while the hub could not listen.
    expect(every.mock.calls.some(([, ms]) => ms === HUB_LIVE_SLOW_MS)).toBe(true);
    expect(every.mock.calls.some(([, ms]) => ms === DESK_READ_MS)).toBe(false);

    // A bag closed: the list and the cut-offs read again; not the level.
    await act(async () => tellScreens(['floor', 'attention']));
    await settle();
    expect([times('/v1/sbg/mdps/{id}/level'), times('/v1/sbg/mdps/{id}/cut-offs'), times('/v1/sbg/mdps/{id}/attention')]).toEqual([1, 2, 2]);
    // Its level changed (its owner said a second door): read again, and the scanning told it is a sort centre now.
    level = 'sort_centre';
    await act(async () => tellScreens(['level']));
    await settle();
    expect(times('/v1/sbg/mdps/{id}/level')).toBe(2);
    expect(levels).toEqual(['standard', 'sort_centre']);
    // Something no desk shows: nothing read.
    await act(async () => tellScreens(['people', 'bell']));
    await settle();
    expect([times('/v1/sbg/mdps/{id}/level'), times('/v1/sbg/mdps/{id}/cut-offs')]).toEqual([2, 2]);
    vi.restoreAllMocks();
  });

  it('with the live view closed, it reads every minute as before', async () => {
    const every = vi.spyOn(window, 'setInterval');
    const { sbg } = standIn({ ...FLOOR, '/v1/sbg/mdps/{id}/level': { data: { mdpId: 'MDP-1', level: 'standard' } } });
    await act(async () => render(<DeskFloor sbg={sbg} state={state({ live: 'off' })} onLevel={() => undefined} />, host));
    await settle();
    expect(every.mock.calls.some(([, ms]) => ms === DESK_READ_MS)).toBe(true);
    vi.restoreAllMocks();
  });
});

describe('the wall board, told by the hub’s live view (weakness A)', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.restoreAllMocks();
    Object.defineProperty(globalThis.navigator, 'onLine', { value: true, configurable: true });
  });

  it('reads the floor again the moment a bag is closed or sorted, and slowly by itself while the live view is open', async () => {
    const every = vi.spyOn(window, 'setInterval');
    const { sbg, asked } = standIn(FLOOR);
    await act(async () => render(<WallBoard sbg={sbg} hub={HUB} onLeave={() => undefined} live="live" />, host));
    await settle();
    const floors = () => asked.filter((p) => p === '/v1/sbg/mdps/{id}/floor').length;
    expect(floors()).toBe(1);
    expect(every.mock.calls.some(([, ms]) => ms === HUB_LIVE_SLOW_MS)).toBe(true);
    expect(every.mock.calls.some(([, ms]) => ms === WALL_READ_MS)).toBe(false);
    await act(async () => tellScreens(['floor']));
    await settle();
    expect(floors()).toBe(2);
    // Back after a drop: it may have missed anything — read once.
    await act(async () => tellScreens(['changed']));
    await settle();
    expect(floors()).toBe(3);
  });

  it('with no signal it asks nothing by itself and says it is as read then; the signal back, it reads at once', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      const { sbg, asked } = standIn(FLOOR);
      await act(async () => render(<WallBoard sbg={sbg} hub={HUB} onLeave={() => undefined} />, host));
      await settle();
      const floors = () => asked.filter((p) => p === '/v1/sbg/mdps/{id}/floor').length;
      expect(floors()).toBe(1);
      Object.defineProperty(globalThis.navigator, 'onLine', { value: false, configurable: true });
      await act(async () => {
        vi.advanceTimersByTime(WALL_READ_MS);
      });
      await settle();
      expect(floors()).toBe(1);
      expect(host.textContent).toContain('No signal: as read at');
      Object.defineProperty(globalThis.navigator, 'onLine', { value: true, configurable: true });
      await act(async () => {
        window.dispatchEvent(new Event('online'));
      });
      await settle();
      expect(floors()).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('printing in a batch', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    downloaded.length = 0;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  const SVG = (code: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="60mm"><text>${code}</text></svg>`;
  const answers = {
    // 2026-12-09 — the chosen tags in one read (weakness A2): a bag no longer standing here is named, and nothing of it given.
    '/v1/sbg/mdps/{id}/bag-tags': (init: unknown) => {
      const codes = (init as { params: { query: { codes: string } } }).params.query.codes.split(',');
      return { data: { items: codes.filter((c) => c !== 'BAG-GONE').map((code) => ({ code, svg: SVG(code), zpl: `^XA^FD${code}^XZ` })), notHere: codes.filter((c) => c === 'BAG-GONE') } };
    },
    '/v1/sbg/mdps/{id}/bays': { data: { mdpId: 'MDP-1', stops: [{ nextStopId: 'SHOP-A', label: 'Duka A', kind: 'pudo', bay: 'Bay 4', bags: 1 }, { nextStopId: 'MDP-2', label: 'Nakuru Hub', kind: 'mdp', bags: 1 }, { nextStopId: 'MDP-3', label: 'Eldoret Hub', kind: 'mdp', bay: 'Door 2', bags: 0 }] } },
    '/v1/sbg/mdps/{id}/load-outs': {
      data: {
        mdpId: 'MDP-1',
        loading: [],
        items: [
          { loadOutId: 'lo1', mdpId: 'MDP-1', hubName: 'Juja Hub', driverDid: 'd1', driverName: 'Juma', plate: 'KDA 1', bags: [{ code: 'BAG-X', parcels: ['P1'] }], parcels: 1, at: '2026-12-09T08:00:00.000Z', by: 'Otieno' },
          { loadOutId: 'lo2', mdpId: 'MDP-1', hubName: 'Juja Hub', driverDid: 'd2', driverName: 'Achieng', plate: 'KDB 2', bags: [{ code: 'BAG-Y', parcels: ['P2'] }], parcels: 1, at: '2026-12-09T09:00:00.000Z', by: 'Otieno' },
        ],
      },
    },
  };
  const bags = [bag('BAG-2'), bag('BAG-1'), bag('BAG-GONE'), bag('BAG-E', { status: 'free', parcels: [], unitsUsed: 0 })];

  async function open() {
    const printed: Array<[string, string]> = [];
    const { sbg, asked } = standIn(answers);
    await act(async () => render(<PrintScreen sbg={sbg} mdpId="MDP-1" hubName="Juja Hub" bags={bags} onPrint={(title, html) => printed.push([title, html])} />, host));
    await settle();
    return { printed, asked };
  }
  const box = (id: string) => host.querySelector(`#${id}`) as HTMLInputElement;
  const tick = (id: string) =>
    act(async () => {
      box(id).click();
    });

  it('the bags here in order, the open ones chosen; printed at once, a tag that could not be read left out and said', async () => {
    const { printed, asked } = await open();
    expect([...host.querySelectorAll('[id^="print-tag-"]')].map((el) => el.id)).toEqual(['print-tag-BAG-1', 'print-tag-BAG-2', 'print-tag-BAG-E', 'print-tag-BAG-GONE']);
    expect(['BAG-1', 'BAG-2', 'BAG-E', 'BAG-GONE'].map((c) => box(`print-tag-${c}`).checked)).toEqual([true, true, false, true]);
    expect(withText(host, 'button', 'Print 3 tags')).toBeTruthy();
    await tick('print-tag-BAG-2');
    await tap(withText(host, 'button', 'Print 2 tags'));
    // One read for the batch, never one a tag.
    expect(asked.filter((p) => p === '/v1/sbg/mdps/{id}/bag-tags')).toHaveLength(1);
    expect(asked).not.toContain('/v1/sbg/totes/{code}/tag');
    expect(printed).toHaveLength(1);
    expect(printed[0][0]).toBe('Bag tags — Juja Hub');
    const doc = new DOMParser().parseFromString(printed[0][1], 'text/html');
    expect([...doc.querySelectorAll('section.tag')].map((s) => s.getAttribute('data-code'))).toEqual(['BAG-1']);
    expect(host.textContent).toContain('Left out, their tags could not be read: BAG-GONE');
  });

  it('all the tags at once for a thermal label printer, in one file', async () => {
    await open();
    await tap(withText(host, 'button', 'Choose all'));
    await tap(withText(host, 'button', 'For a thermal label printer: one file'));
    expect(downloaded).toHaveLength(1);
    expect(downloaded[0][1]).toBe('^XA^FDBAG-1^XZ\n^XA^FDBAG-2^XZ\n^XA^FDBAG-E^XZ\n');
  });

  it('at most two hundred tags at once: more chosen, neither way of printing them is open, and it is said', async () => {
    const many = Array.from({ length: 201 }, (_, i) => bag(`BAG-${String(i + 1).padStart(3, '0')}`));
    const { sbg, asked } = standIn(answers);
    await act(async () => render(<PrintScreen sbg={sbg} mdpId="MDP-1" hubName="Juja Hub" bags={many} onPrint={() => undefined} />, host));
    await settle();
    expect(host.textContent).toContain('At most 200 tags at once: choose fewer, and print the rest after.');
    expect((withText(host, 'button', 'Print 201 tags') as HTMLButtonElement).disabled).toBe(true);
    expect((withText(host, 'button', 'For a thermal label printer: one file') as HTMLButtonElement).disabled).toBe(true);
    await tick('print-tag-BAG-201');
    expect(host.textContent).not.toContain('At most 200 tags');
    expect((withText(host, 'button', 'Print 200 tags') as HTMLButtonElement).disabled).toBe(false);
    expect(asked).not.toContain('/v1/sbg/mdps/{id}/bag-tags');
  });

  it('the named bays’ cards and the day’s lists, all chosen to start with; each choice printed at once', async () => {
    const { printed } = await open();
    // Only the named bays have a card.
    expect([...host.querySelectorAll('[id^="print-bay-"]')].map((el) => el.id)).toEqual(['print-bay-SHOP-A', 'print-bay-MDP-3']);
    await tick('print-bay-MDP-3');
    await tap(withText(host, 'button', 'Print 1 card'));
    expect(printed[0][0]).toBe('Bay cards — Juja Hub');
    const cards = new DOMParser().parseFromString(printed[0][1], 'text/html');
    expect([...cards.querySelectorAll('.bay')].map((b) => b.textContent)).toEqual(['Bay 4']);

    expect(['lo1', 'lo2'].map((id) => box(`print-list-${id}`).checked)).toEqual([true, true]);
    await tap(withText(host, 'button', 'Print 2 lists'));
    expect(printed[1][0]).toBe('Load-out lists — Juja Hub');
    const lists = new DOMParser().parseFromString(printed[1][1], 'text/html');
    expect(lists.querySelectorAll('section.list')).toHaveLength(2);
    // None chosen: nothing to print.
    const lastPick = [...host.querySelectorAll('button')].filter((b) => b.textContent === 'Choose none').pop();
    await tap(lastPick);
    expect((withText(host, 'button', 'Print 0 lists') as HTMLButtonElement).disabled).toBe(true);
  });
});
