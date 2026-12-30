// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import './english';
import { cargoKey, cargoWords, carriesWords, doingNow, doingWords, untilWords } from './driverNow';
import { EMPTY_DRIVER, hoursLabel } from './logic';
import { DashboardScreen } from './screens/DashboardScreen';
import { DriversScreen } from './screens/DriversScreen';
import { SessionsScreen } from './screens/SessionsScreen';
import type { AssignmentRow, DriverNow, DriverRow } from './types';
import type { FleetActions, FleetState } from './useFleetApp';

/*
 * 2026-12-30 — WHAT EACH DRIVER IS DOING NOW, SAID THE SAME ON EVERY SCREEN (the owner: "make sure loads/onduty/ resting/ etc are displayed
 * properly in the fleet app since some of this data comes from the driver app"): it read "active" for a driver at work, on a break and
 * asleep. A break and a rest end by themselves: a screen left open must stop saying them.
 */
const NOW = new Date('2026-12-30T12:00:00').getTime();
const at = (h: number) => new Date(NOW + h * 3_600_000).toISOString();
const room = { capacityKg: 10_000, aboardKg: 2_424, toCollectKg: 1_200, freeKg: 6_376 };
const working: DriverNow = { state: 'working', vehicleId: 'veh_1', startedAt: at(-4.5), dayFrom: at(-4.5), limit: 13, carrying: { aboard: 2, toCollect: 1, room } };
const driver = (did: string, displayName: string, now?: DriverNow, over: Partial<DriverRow> = {}): DriverRow => ({ did, displayName, badgeId: `DRV-${displayName}`, registry: 'heavy', status: 'ACTIVE', licence: { classes: ['truck'] }, ...(now ? { now } : {}), ...over }) as DriverRow;
const shift = (driverDid: string, over: Partial<AssignmentRow> = {}): AssignmentRow => ({ assignmentId: `asg_${driverDid}`, driverDid, vehicleId: 'veh_1', startedAt: at(-4.5), ...over });

describe('what a driver is doing, against the clock', () => {
  it('a break that ended is work again, a rest that ended is off duty, new work comes again', () => {
    const pause = { ...working, state: 'break', until: at(0.5) } as DriverNow;
    expect(doingNow({ now: pause }, undefined, NOW)).toMatchObject({ state: 'break', until: at(0.5) });
    expect(doingNow({ now: pause }, undefined, NOW + 3_600_000)).toMatchObject({ state: 'working' });
    expect(doingNow({ now: pause }, undefined, NOW + 3_600_000)).not.toHaveProperty('until');
    const rest: DriverNow = { state: 'resting', until: at(6) };
    expect(doingNow({ now: rest }, undefined, NOW)?.state).toBe('resting');
    expect(doingNow({ now: rest }, undefined, NOW + 7 * 3_600_000)?.state).toBe('off');
    expect(doingNow({ now: { ...working, state: 'nothing_new', until: at(1) } }, undefined, NOW + 2 * 3_600_000)?.state).toBe('working');
  });

  it('the hours are counted since the last rest taken on the shift, and pass the limit while the screen is open', () => {
    const rested = { ...working, startedAt: at(-20), dayFrom: at(-2) };
    expect(doingNow({ now: rested }, shift('a', { startedAt: at(-20) }), NOW)?.over).toBe(false);
    expect(doingNow({ now: working }, undefined, NOW + 9 * 3_600_000)?.over).toBe(true);
    // The week's hours are the server's to know.
    expect(doingNow({ now: { ...working, over: true } }, undefined, NOW)?.over).toBe(true);
    expect(doingNow({ now: { state: 'off' } }, undefined, NOW)?.over).toBe(false);
  });

  it('a server that does not say it yet: read off the shift; nothing known, nothing said', () => {
    expect(doingNow({}, shift('a'), NOW, 13)).toMatchObject({ state: 'working', vehicleId: 'veh_1' });
    expect(doingNow({}, shift('a', { breaks: [{ from: at(-0.1), until: at(0.4) }] }), NOW)).toMatchObject({ state: 'break', until: at(0.4) });
    expect(doingNow({}, undefined, NOW)).toBeNull();
  });

  it('in words: until when, with its day where that is not today; asked for the rest of the shift, no hour in the night', () => {
    expect(doingWords({ state: 'break', until: at(0.5) }, t, NOW)).toBe(t('fleet.drivers.onBreak', { time: untilWords(at(0.5), NOW) }));
    expect(untilWords(at(0.5), NOW)).toMatch(/^12:30/);
    expect(untilWords(at(20), NOW)).toMatch(/Thu/);
    expect(doingWords({ state: 'nothing_new', until: at(1) }, t, NOW)).toBe(t('fleet.now.nothingNew', { time: untilWords(at(1), NOW) }));
    expect(doingWords({ state: 'nothing_new', until: at(11) }, t, NOW)).toBe(t('fleet.now.nothingNewShift'));
  });

  it('what they carry and the room left, in one line', () => {
    expect(carriesWords(working, t)).toBe('2 aboard · 1 to collect · room for 6,376 kg');
    expect(carriesWords({ ...working, carrying: { aboard: 0, toCollect: 0, room: { ...room, freeKg: 10_000 } } }, t)).toBe('Nothing aboard · room for 10,000 kg');
    expect(carriesWords({ ...working, carrying: { aboard: 3, toCollect: 0, room: { ...room, freeKg: 0, overKg: 332.3 } } }, t)).toBe(`3 aboard · ${t('common.aboard.over', { kg: '332.3' })}`);
    expect(carriesWords({ state: 'off' }, t)).toBeNull();
  });

  it('what is moving: aboard or still to collect, parcels handed over loose, and a run’s booking', () => {
    const c = { ref: 'LD-1', kind: 'freight', status: 'claimed', destLabel: 'Yard' };
    expect(cargoWords({ ...c, nextStop: { what: 'pickup', label: 'Depot', location: { lat: 0, lng: 0 } } }, t)).toEqual({ what: 'LD-1', where: t('fleet.map.loadPickup', { place: 'Depot' }) });
    expect(cargoWords(c, t).where).toBe(t('common.aboard.toCollect'));
    expect(cargoWords({ ...c, status: 'in_transit' }, t).where).toBe(t('fleet.map.loadDrop', { place: 'Yard' }));
    expect(cargoWords({ ref: '', kind: 'parcels', status: 'in_transit', destLabel: '', parcels: 20 }, t)).toEqual({ what: '20 parcels', where: t('fleet.dash.cargoAboard') });
    expect(cargoWords({ ref: 'Tiles', kind: 'booking', status: 'in_transit', destLabel: 'Venlo – Sofia' }, t)).toEqual({ what: 'Tiles', where: t('fleet.dash.cargoOnRun', { run: 'Venlo – Sofia' }) });
    expect(cargoKey({ ref: '', kind: 'parcels', driverDid: 'a' }, 0)).not.toBe(cargoKey({ ref: '', kind: 'parcels', driverDid: 'b' }, 1));
  });

  it('hours as a working day is said', () => {
    expect(hoursLabel(4.53)).toBe('4 h 32');
    expect(hoursLabel(undefined)).toBe('0 min');
  });
});

describe('on the screens of the office', () => {
  let host: HTMLElement;
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) })));
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const base = {
    manager: { did: 'did:glos:kilima' }, corridors: [], fleetOffers: [], busy: null, error: null, dashboard: null, driverDuplicate: null, papersAsk: null, ownPapers: null,
    vehicles: [{ vehicleId: 'veh_1', plate: 'KDA 123X', vehicleClass: 'truck', capacityKg: 10_000, status: 'ACTIVE' }],
    cForm: { driverDid: '', vehicleId: '', corridorId: '' }, dForm: { ...EMPTY_DRIVER }, kyc: { for: null, idCopyRef: '', licenceCopyRef: '' },
  };
  const actions = (over: Record<string, unknown> = {}) => new Proxy(over, { get: (o, k) => (k === 'then' ? undefined : k in o ? o[k as string] : k === 'chatApi' ? null : k === 'loadFleetCode' ? async () => null : () => undefined) }) as unknown as FleetActions;
  const show = async (Screen: typeof DriversScreen | typeof SessionsScreen | typeof DashboardScreen, state: object, acts = actions()) => {
    const Any = Screen as unknown as (p: { state: FleetState; actions: FleetActions }) => never;
    await act(async () => render(<Any state={{ ...base, ...state } as unknown as FleetState} actions={acts} />, host));
  };
  const row = (name: string) => [...host.querySelectorAll<HTMLElement>('[role="listitem"]')].find((r) => r.textContent?.includes(name))!;
  const four = [driver('a', 'Amos', working), driver('b', 'Baraka', { ...working, state: 'break', until: at(0.5) }), driver('c', 'Chebet', { state: 'resting', until: at(6) }), driver('d', 'Duma', { state: 'off' })];
  const shifts = [shift('a'), shift('b')];

  it('Drivers: at work, on a break, resting and off duty, never "active" for them all; the vehicle, what is aboard and the room left', async () => {
    await show(DriversScreen, { drivers: four, assignments: shifts });
    expect(row('Amos').textContent).toContain(t('fleet.now.working'));
    expect(row('Amos').textContent).toContain('KDA 123X');
    expect(row('Amos').querySelector('[data-carries]')?.textContent).toBe('2 aboard · 1 to collect · room for 6,376 kg');
    expect(row('Baraka').textContent).toContain(t('fleet.drivers.onBreak', { time: untilWords(at(0.5), NOW) }));
    expect(row('Chebet').textContent).toContain(t('fleet.now.resting', { time: untilWords(at(6), NOW) }));
    expect(row('Chebet').querySelector('[data-carries]')).toBeNull();
    expect(row('Duma').textContent).toContain(t('fleet.now.off'));
    expect(host.textContent).not.toMatch(/\bactive\b|\bheavy\b/);
    // Left open, it stops saying what has ended.
    await act(async () => void vi.advanceTimersByTime(40 * 60_000));
    expect(row('Baraka').textContent).toContain(t('fleet.now.working'));
    expect(row('Baraka').textContent).not.toContain('On a break');
  });

  it('Drivers: “What is aboard” opens the vehicle of whoever is on a shift, and stands with nobody else', async () => {
    const vehicleManifest = vi.fn(async () => ({ data: { manifestId: 'm', vehicleId: 'veh_1', truckPlate: 'KDA 123X', driverDid: 'a', driverName: 'Amos', shiftStartedAt: at(-4), items: [], totalWeightKg: 0, room: { ...room, freeKg: 10_000, aboardKg: 0, toCollectKg: 0 }, totalValue: [], flagged: 0, crossings: [], at: at(0) } }));
    await show(DriversScreen, { drivers: four, assignments: shifts }, actions({ vehicleManifest }));
    expect(withText(row('Duma'), 'button', t('common.aboard.open'))).toBeUndefined();
    await tap(withText(row('Amos'), 'button', t('common.aboard.open')));
    expect(vehicleManifest).toHaveBeenCalledWith('veh_1');
    expect(document.body.querySelector('[data-room]')?.textContent).toContain(t('common.aboard.free', { kg: '10,000' }));
  });

  it('Drivers: what keeps somebody off the road comes before what they do, which is still said while they are on a shift', async () => {
    await show(DriversScreen, { drivers: [driver('a', 'Amos', working, { offRoad: ['licence'] }), driver('e', 'Esi', { state: 'off' }, { status: 'DRAFT' })], assignments: [shift('a')] });
    expect(row('Amos').querySelector('.pill')?.textContent).toBe(t('fleet.papers.offRoad'));
    expect(row('Amos').textContent).toContain(t('fleet.now.working'));
    expect(row('Esi').querySelector('.pill')?.textContent).toBe(t('fleet.drivers.standing.draft'));
  });

  it('Shifts: since when, the hours since the last rest, what is aboard; and whoever is not on duty, with a rest said in the list to pick from', async () => {
    const rested = { ...working, startedAt: at(-20), dayFrom: at(-2) };
    await show(SessionsScreen, { drivers: [driver('a', 'Amos', rested), four[2], four[3]], assignments: [shift('a', { startedAt: at(-20) })], cForm: { ...base.cForm, driverDid: 'c' } });
    expect(row('Amos').textContent).toContain(t('fleet.now.since', { time: untilWords(at(-20), NOW), hours: '2 h' }));
    expect(row('Amos').textContent).not.toContain(t('fleet.sessions.overLimit'));
    expect(row('Amos').querySelector('[data-carries]')).not.toBeNull();
    expect(host.textContent).toContain(t('fleet.now.offTitle', { count: 2 }));
    expect(row('Chebet').textContent).toContain(t('fleet.now.resting', { time: untilWords(at(6), NOW) }));
    const options = [...host.querySelectorAll('option')].map((o) => o.textContent);
    expect(options).toContain(`Chebet (truck) — ${t('fleet.now.resting', { time: untilWords(at(6), NOW) })}`);
    expect(options).toContain('Duma (truck)');
    // Chosen while resting: said, never refused.
    expect(host.textContent).toContain(t('fleet.now.restHint', { name: 'Chebet', time: untilWords(at(6), NOW) }));
  });

  it('Fleet: the hours card says a break, and what is moving says aboard or to collect', async () => {
    const dashboard = {
      vehicles: { total: 1, active: 1 }, drivers: { total: 2, onShift: 2 }, hours: { limit: 13, rest: 9 },
      sessions: { active: 2, todayHours: 9, list: [{ driverDid: 'a', driverName: 'Amos', plate: 'KDA 123X', vehicleClass: 'truck', hoursOnDuty: 4.5 }, { driverDid: 'b', driverName: 'Baraka', plate: 'KDB 1', vehicleClass: 'van', hoursOnDuty: 4.5 }] },
      cargo: { count: 2, totalKg: 1_240, items: [{ ref: 'LD-1', kind: 'freight', weightKg: 1_200, destLabel: 'Yard', driver: 'Amos', driverDid: 'a', status: 'claimed' }, { ref: '', kind: 'parcels', parcels: 20, weightKg: 40, destLabel: '', driver: 'Baraka', driverDid: 'b', status: 'in_transit' }] },
    };
    await show(DashboardScreen, { drivers: four, assignments: shifts, dashboard });
    expect(row('Amos').textContent).toContain('4 h 30');
    expect(row('Baraka').textContent).toContain(t('fleet.drivers.onBreak', { time: untilWords(at(0.5), NOW) }));
    expect(host.textContent).toContain(`LD-1 · 1,200 kg, ${t('common.aboard.toCollect')}`);
    expect(host.textContent).toContain(`20 parcels · 40 kg, ${t('fleet.dash.cargoAboard')}`);
  });
});
