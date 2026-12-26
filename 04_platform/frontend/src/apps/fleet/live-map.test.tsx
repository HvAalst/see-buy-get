// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgClient } from '../../lib/sbg';
import { t } from '../../shared/i18n';
import type { LiveState } from '../../shared/live';
import { tellScreens } from '../../shared/useLiveTick';
import { settle } from '../../shared/hookHarness';
import { tap, withText } from '../../shared/taps';
import type { PlaceMapProps } from '../../shared/ui/PlaceMap';
import './english';
import { AWAY_S, LIVE_ICON, LIVE_S, liveNow, livePins, liveRows, liveWords, READ_ALONE_MS, READ_LIVE_MS, speedWords, type FleetLiveMap, type LiveVehicle } from './liveMap';
import { LiveMapScreen } from './screens/LiveMapScreen';
import type { CargoRow, DashboardView, HazardRow } from './types';

/*
 * 2026-12-26 — THE LIVE MAP (the owner: "a screen where the vehicle/driver is at realtime when they have connections"). What each vehicle is said
 * to be, and the screen tapped through with a stand-in server and a stand-in map: followed, let go of, read again when something moved,
 * and honest when a phone — or this computer — has no connection.
 */
const drawn: { current: PlaceMapProps | null } = { current: null };
vi.mock('../../shared/ui/PlaceMapLeaflet', () => ({
  PlaceMapLeaflet: (p: PlaceMapProps) => {
    drawn.current = p;
    return (
      <div role="img" aria-label={p.label}>
        {(p.pins ?? []).map((x) => (
          <button key={x.id} type="button" data-pin={x.id} data-tone={x.tone ?? ''} onClick={() => p.onPick?.(x.id)}>
            {x.label}
          </button>
        ))}
      </div>
    );
  },
}));

const NOW = Date.parse('2026-12-26T09:00:00.000Z');
const ago = (s: number) => new Date(NOW - s * 1000).toISOString();
const KLA = { lat: 0.31, lng: 32.58 };
const vehicle = (over: Partial<LiveVehicle> = {}): LiveVehicle => ({ driverDid: 'd1', driverName: 'Amos', vehicleId: 'v1', plate: 'UBA 101A', vehicleClass: 'truck', startedAt: ago(3 * 3600), location: KLA, at: ago(5), from: 'app', app: { state: 'open', at: ago(5) }, ...over });

describe('how a vehicle’s place is known', () => {
  const said = (v: LiveVehicle) => liveWords(liveNow(v, NOW), t);

  it('heard seconds ago is here now; a minute ago is said in seconds', () => {
    expect(said(vehicle())).toBe(t('fleet.live.now'));
    expect(said(vehicle({ at: ago(70) }))).toBe(t('fleet.dash.seenAgo', { age: '70 s' }));
    expect(liveNow(vehicle({ at: ago(LIVE_S) }), NOW).kind).toBe('live');
  });

  it('standing still with the app open is connected, and the place says its age', () => {
    const v = vehicle({ at: ago(600), app: { state: 'open', at: ago(30) } });
    expect(liveNow(v, NOW)).toEqual({ kind: 'live', placeS: 600 });
    expect(said(v)).toBe(t('fleet.live.connected', { age: '10 min' }));
  });

  it('the app put away, location refused, no signal, a break and nothing yet are five different things', () => {
    const cases: Array<[LiveVehicle, string, string]> = [
      [vehicle({ at: ago(600), app: { state: 'away', at: ago(590) } }), 'away', ago(590)],
      [vehicle({ at: ago(600), app: { state: 'no_location', at: ago(40) } }), 'no_location', ago(40)],
      [vehicle({ at: ago(600), app: { state: 'open', at: ago(400) } }), 'lost', ago(400)],
      [vehicle({ at: ago(600), app: undefined }), 'lost', ago(600)],
      [vehicle({ onBreakUntil: ago(-900) }), 'break', ago(-900)],
    ];
    for (const [v, kind, at] of cases) expect(liveNow(v, NOW), kind).toMatchObject({ kind, time: at });
    expect(liveNow(vehicle({ location: undefined, at: undefined, app: { state: 'open', at: ago(5) } }), NOW)).toEqual({ kind: 'never' });
    // A break that is over says nothing.
    expect(liveNow(vehicle({ onBreakUntil: ago(10) }), NOW).kind).toBe('live');
    // A place just heard — the vehicle’s own tracker — counts, whatever the app is doing.
    expect(liveNow(vehicle({ from: 'tracker', app: { state: 'away', at: ago(3000) } }), NOW).kind).toBe('live');
    expect(new Set(Object.values(LIVE_ICON)).size).toBe(6);
  });

  it('an app put away is said so while its last place is still fresh, and a glance at another app is not', () => {
    const put = (s: number, over: Partial<LiveVehicle> = {}) => vehicle({ at: ago(s + 1), app: { state: 'away', at: ago(s) }, speedKmh: 60, ...over });
    expect(liveNow(put(AWAY_S - 5), NOW).kind).toBe('live');
    expect(liveNow(put(AWAY_S), NOW)).toMatchObject({ kind: 'away', time: ago(AWAY_S) });
    expect(speedWords(put(AWAY_S), liveNow(put(AWAY_S), NOW), t)).toBeNull();
    // Heard again since, or the vehicle’s own tracker going on without the phone: here now.
    expect(liveNow(put(60, { at: ago(5) }), NOW).kind).toBe('live');
    expect(liveNow(put(60, { from: 'tracker' }), NOW).kind).toBe('live');
  });

  it('how fast, only where it is heard now and only what was said', () => {
    const speed = (v: LiveVehicle) => speedWords(v, liveNow(v, NOW), t);
    expect(speed(vehicle({ speedKmh: 62 }))).toBe(t('fleet.live.speed', { kmh: 62 }));
    expect(speed(vehicle({ speedKmh: 0 }))).toBe(t('fleet.live.still'));
    expect(speed(vehicle())).toBeNull();
    expect(speed(vehicle({ speedKmh: 62, at: ago(600), app: { state: 'open', at: ago(5) } }))).toBeNull();
    expect(speed(vehicle({ speedKmh: 62, at: ago(600), app: undefined }))).toBeNull();
  });

  it('those not heard stand first in the list', () => {
    const list = liveRows([vehicle({ plate: 'B' }), vehicle({ plate: 'C', at: ago(900), app: undefined }), vehicle({ plate: 'A' }), vehicle({ plate: 'D', app: { state: 'no_location', at: ago(5) }, at: ago(900) })], NOW);
    expect(list.map((r) => r.v.plate)).toEqual(['D', 'C', 'A', 'B']);
  });
});

describe('the pins', () => {
  const pins = (v: LiveVehicle, broken: Parameters<typeof livePins>[6] = []) => livePins(liveRows([v], NOW), [], [], [], t, NOW, broken).pins[0];

  it('one driving points the way it goes; standing, or heard long ago, it points nowhere', () => {
    expect(pins(vehicle({ speedKmh: 62, heading: 90 }))).toMatchObject({ id: 'v:d1', label: 'UBA 101A · Amos', heading: 90 });
    expect(pins(vehicle({ speedKmh: 2, heading: 90 }))).not.toHaveProperty('heading');
    expect(pins(vehicle({ speedKmh: 62, heading: 90, at: ago(900), app: { state: 'open', at: ago(5) } }))).not.toHaveProperty('heading');
  });

  it('one not heard is an open ring that says why, never the dot of one that is there', () => {
    expect(pins(vehicle())).not.toHaveProperty('tone');
    expect(pins(vehicle({ at: ago(900), app: { state: 'away', at: ago(890) } }))).toMatchObject({ tone: 'quiet', label: expect.stringContaining(t('fleet.live.pinAway')) });
    expect(pins(vehicle({ at: ago(900), app: { state: 'no_location', at: ago(9) } }))).toMatchObject({ tone: 'quiet', label: expect.stringContaining(t('fleet.live.pinNoLocation')) });
    expect(pins(vehicle({ at: ago(900), app: undefined }))).toMatchObject({ tone: 'quiet', label: expect.stringContaining('15 min') });
  });

  it('one broken down stays the square it is, heard or not', () => {
    const down = { vehicleId: 'v1', plate: 'UBA 101A', status: 'open' } as never;
    expect(pins(vehicle({ at: ago(900), app: undefined }), [down])).toMatchObject({ tone: 'down' });
  });
});

describe('the screen', () => {
  let host: HTMLElement;
  let answer: { data?: FleetLiveMap; error?: unknown };
  let reads: string[];
  const map = (vehicles: LiveVehicle[], over: Partial<FleetLiveMap> = {}): { data: FleetLiveMap } => ({ data: { now: new Date(Date.now()).toISOString(), vehicles, ...over } });
  const sbg = { request: (fn: (c: never) => Promise<unknown>) => fn({ GET: async (path: string) => (path.includes('live-map') ? (reads.push(path), { data: null, error: null, ...answer }) : { data: [], error: null }) } as never) } as unknown as SbgClient;
  const cargo: CargoRow[] = [{ ref: 'FRT-1', kind: 'freight', weightKg: 900, destLabel: 'Jinja', driver: 'Amos', driverDid: 'd1', status: 'in_transit', nextStop: { what: 'drop', label: 'Jinja depot', location: { lat: 0.44, lng: 33.2 } } }];
  const dashboard = { sessions: { list: [{ driverDid: 'd1', driverName: 'Amos', plate: 'UBA 101A', vehicleClass: 'truck', hoursOnDuty: 3 }] }, cargo: { items: cargo }, hours: { limit: 13, rest: 9 }, vehicles: {}, drivers: { onShift: 2 } } as unknown as DashboardView;
  const hazards: HazardRow[] = [];
  const pause = () => settle(4);
  const pass = async (ms: number) => {
    await act(async () => void vi.advanceTimersByTime(ms));
    await pause();
  };
  const draw = async (stream: LiveState = 'live', did = 'fleet1') => {
    await act(async () => render(<LiveMapScreen sbg={sbg} did={did} dashboard={dashboard} hazards={hazards} stream={stream} onVehicles={vi.fn()} />, host));
    await pause();
    await pause();
  };
  const words = () => host.textContent ?? '';
  const rowOf = (plate: string) => [...host.querySelectorAll('[data-live]')].find((b) => b.textContent?.includes(plate)) as HTMLElement;
  const pinOf = (id: string) => host.querySelector(`[data-pin="${id}"]`) as HTMLElement;
  const two = () => map([vehicle(), vehicle({ driverDid: 'd2', driverName: 'Grace', vehicleId: 'v2', plate: 'UBB 202B', location: { lat: 0.4, lng: 32.6 }, app: { state: 'away', at: ago(1200) }, at: ago(1200) })]);

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ now: NOW, toFake: ['setInterval', 'clearInterval', 'Date'] });
    host = document.createElement('div');
    document.body.append(host);
    drawn.current = null;
    reads = [];
    answer = two();
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    document.body.innerHTML = '';
    delete (document as unknown as { visibilityState?: string }).visibilityState;
    vi.useRealTimers();
  });

  it('every vehicle on a shift, on the map and in words, those not heard first', async () => {
    await draw();
    expect(reads).toEqual(['/v1/sbg/fleet/managers/{did}/live-map']);
    expect([...host.querySelectorAll('[data-live]')].map((b) => b.getAttribute('data-live'))).toEqual(['away', 'live']);
    expect(rowOf('UBA 101A').textContent).toContain(t('fleet.live.now'));
    expect(host.querySelector('[role="img"]')!.getAttribute('aria-label')).toBe(t('fleet.live.aria', { count: 2, heard: 1 }));
    expect(pinOf('v:d2').dataset.tone).toBe('quiet');
    expect(words()).toContain(t('fleet.live.keyQuiet'));
    expect(words()).toContain(t('fleet.live.only'));
  });

  it('tapped, a vehicle is followed and said under the map; "Show everyone" lets go and shows them all again', async () => {
    await draw();
    expect(drawn.current).toMatchObject({ follow: null, frame: 0 });
    await tap(rowOf('UBA 101A'));
    expect(drawn.current).toMatchObject({ follow: 'v:d1', selectedId: 'v:d1' });
    expect(words()).toContain(t('fleet.live.following', { plate: 'UBA 101A' }));
    expect(words()).toContain(t('fleet.map.nextDrop', { place: 'Jinja depot' }));
    expect(words()).toContain('FRT-1');
    await tap(withText(host, 'button', t('fleet.live.all')));
    expect(drawn.current).toMatchObject({ follow: null, selectedId: null, frame: 1 });
    expect(words()).not.toContain('FRT-1');
  });

  it('the map moved by hand stops following, keeps the vehicle chosen, and offers to follow it again', async () => {
    await draw();
    await tap(pinOf('v:d1'));
    await act(async () => drawn.current!.onFollowEnd!());
    expect(drawn.current).toMatchObject({ follow: null, selectedId: 'v:d1' });
    expect(words()).not.toContain(t('fleet.live.following', { plate: 'UBA 101A' }));
    await tap(withText(host, 'button', t('fleet.live.follow')));
    expect(drawn.current!.follow).toBe('v:d1');
  });

  it('one whose app is put away says what to ask its driver; with a trip given in Google Maps, the way to follow it', async () => {
    answer = map([vehicle({ at: ago(1200), app: { state: 'away', at: ago(1200) }, trip: { url: 'https://maps.app.goo.gl/abc', at: ago(1300) } })]);
    await draw();
    await tap(rowOf('UBA 101A'));
    expect(words()).toContain(t('fleet.live.awayWhy'));
    const link = host.querySelector('a.openmaps') as HTMLAnchorElement;
    expect([link.getAttribute('href'), link.target, link.rel]).toEqual(['https://maps.app.goo.gl/abc', '_blank', 'noopener noreferrer']);
  });

  it('a place only roughly known, or from the vehicle’s own tracker, says so', async () => {
    answer = map([vehicle({ from: 'tracker', accuracyM: 900 })]);
    await draw();
    await tap(rowOf('UBA 101A'));
    expect(words()).toContain(t('fleet.live.tracker'));
    expect(words()).toContain(t('fleet.live.rough', { m: 900 }));
  });

  it('read again at once when a vehicle moved, by itself in between, and more often with no live connection', async () => {
    await draw();
    answer = map([vehicle({ speedKmh: 50, location: { lat: 0.32, lng: 32.58 } })]);
    await act(async () => tellScreens(['map']));
    await pause();
    expect(reads).toHaveLength(2);
    expect(rowOf('UBA 101A').textContent).toContain(t('fleet.live.speed', { kmh: 50 }));
    // Its bell rang: nothing of the map.
    await act(async () => tellScreens(['notices']));
    await pause();
    expect(reads).toHaveLength(2);
    await pass(READ_LIVE_MS);
    expect(reads).toHaveLength(3);
    await draw('off');
    const before = reads.length;
    await pass(READ_ALONE_MS);
    expect(reads.length).toBe(before + 1);
  });

  it('put in the background it reads nothing — the drivers’ phones slow down again — and reads as it comes back', async () => {
    await draw();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    await pass(3 * READ_LIVE_MS);
    expect(reads).toHaveLength(1);
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    await pause();
    expect(reads).toHaveLength(2);
  });

  it('“seconds ago” counts on between two reads', async () => {
    await draw();
    await pass(20_000);
    expect(rowOf('UBA 101A').textContent).toContain('25 s');
  });

  it('this computer with no connection: the map stands as it was and says so, and no driver is called lost for it', async () => {
    await draw();
    answer = { error: { code: 'NETWORK', status: 0, title: 'No signal', detail: 'offline', retryable: true } };
    await pass(10 * 60_000);
    expect(words()).toContain(t('fleet.live.oldDetail'));
    expect(rowOf('UBA 101A').getAttribute('data-live')).toBe('live');
    expect(words()).not.toContain(t('fleet.live.lost', { time: '' }).trim());
    answer = two();
    await pass(READ_LIVE_MS);
    expect(words()).not.toContain(t('fleet.live.oldDetail'));
  });

  it('a clock an hour wrong on this computer changes nothing', async () => {
    answer = { data: { now: new Date(NOW - 3600_000).toISOString(), vehicles: [vehicle({ at: new Date(NOW - 3600_000 - 5000).toISOString() })] } };
    await draw();
    expect(rowOf('UBA 101A').textContent).toContain(t('fleet.live.now'));
  });

  it('nobody on a shift, and a country that keeps it from an office, are said as what they are', async () => {
    answer = map([]);
    await draw();
    expect(words()).toContain(t('fleet.live.none'));
    // No map of the whole world in the place of an empty one.
    expect(host.querySelector('[role="img"]')).toBeNull();
    await act(async () => render(null, host));
    answer = map([], { off: true });
    await draw();
    expect(words()).toContain(t('fleet.live.off'));
    expect(host.querySelector('[role="img"]')).toBeNull();
  });

  it('a stop: who heads there, and a tap goes on to that vehicle', async () => {
    await draw();
    const stop = [...host.querySelectorAll('[data-pin]')].find((p) => p.getAttribute('data-pin')!.startsWith('s:')) as HTMLElement;
    await tap(stop);
    const sheet = document.body.querySelector('[role="dialog"]')!;
    expect(sheet.textContent).toContain('Jinja depot');
    expect(drawn.current!.follow).toBeNull();
    await tap(sheet.querySelector('button.row'));
    expect(drawn.current!.follow).toBe('v:d1');
  });
});
