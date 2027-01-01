// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { formatDate, t } from '../../shared/i18n';
import { followLink, onLaunch, resetLaunchForTests } from '../../shared/launch';
import { driverOnBreakUntil, EMPTY_DRIVER } from './logic';
import { DriversScreen } from './screens/DriversScreen';
import { RunsScreen } from './screens/RunsScreen';
import type { DriverRow } from './types';
import type { FleetActions, FleetState } from './useFleetApp';

/*
 * 2026-12-18 — A DRIVER ON A BREAK, WHERE THE OFFICE PICKS DRIVERS, AND A SHIFT SEEBUYGET ENDED (the owner, through the coordinator):
 * the run's driver and a stand-in when a run is called off say "On a break until 14:45" beside the name — the office may still choose
 * them, nothing is held back; and the office's bell for a shift ended for its driver opens that driver's line, marked, in one tap.
 */
const now = Date.now();
const until = new Date(now + 20 * 60_000).toISOString();
const onBreak = { assignmentId: 'asg_1', driverDid: 'did:amos', vehicleId: 'veh_1', startedAt: new Date(now - 5 * 3_600_000).toISOString(), breaks: [{ from: new Date(now - 10 * 60_000).toISOString(), until }] };
const driver = (did: string, name: string, over: Partial<DriverRow> = {}): DriverRow => ({ did, displayName: name, registry: 'light', status: 'ACTIVE', ...over }) as DriverRow;
const said = t('fleet.drivers.onBreak', { time: formatDate(until, { timeStyle: 'short' }) });

describe('until when a driver of the fleet is on a break', () => {
  it('read off the fleet’s shifts: theirs, still running, and nobody else’s', () => {
    const other = { ...onBreak, driverDid: 'did:kilima', breaks: [] };
    expect(driverOnBreakUntil([other, onBreak], 'did:amos', now)).toBe(until);
    expect(driverOnBreakUntil([other, onBreak], 'did:kilima', now)).toBeUndefined();
    expect(driverOnBreakUntil([onBreak], 'did:amos', Date.parse(until) + 1)).toBeUndefined();
    expect(driverOnBreakUntil([{ ...onBreak, breaks: [{ ...onBreak.breaks[0], endedAt: new Date(now).toISOString() }] }], 'did:amos', now)).toBeUndefined();
    expect(driverOnBreakUntil([onBreak], undefined, now)).toBeUndefined();
  });
});

describe('the run’s driver, picked by the bus office', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const run = (driverDid?: string) => ({
    departureId: 'dep_1', corridorId: 'cor_1', lineName: 'Nairobi – Mombasa', vehicleId: 'veh_1', plate: 'KDA 123X', vehicleClass: 'bus', originZone: 'Nairobi', destZone: 'Mombasa',
    leavesAt: new Date(now + 86_400_000).toISOString(), capacityKg: 500, rate: { basis: 'per_kg', amount: 10, currency: 'KES' }, status: 'open', bookings: [], createdAt: new Date(now).toISOString(),
    ...(driverDid ? { driverDid } : {}),
  });
  const mount = async (driverDid?: string) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    const state = { corridors: [], manager: { did: 'did:glos:kilima' }, departures: [run(driverDid)], notOffered: [], trips: [], vehicles: [], busy: null, error: null, drivers: [driver('did:amos', 'Amos'), driver('did:kilima', 'Kilima')], assignments: [onBreak] } as unknown as FleetState;
    await act(async () => render(<RunsScreen state={state} actions={{ refresh: () => undefined, assignRunDriver: async () => undefined } as unknown as FleetActions} />, host));
  };

  it('a driver on a break says so beside the name, and may still be chosen; one who is not, only the name', async () => {
    await mount();
    const options = [...host.querySelectorAll('option')];
    const amos = options.find((o) => o.value === 'did:amos')!;
    expect(amos.textContent).toBe(`Amos — ${said}`);
    expect(amos.disabled).toBe(false);
    expect(options.find((o) => o.value === 'did:kilima')!.textContent).toBe('Kilima');
    expect(host.querySelector('[data-on-break]')).toBeNull();
  });

  it('the run’s own driver on a break: said under the choice', async () => {
    await mount('did:amos');
    expect(host.querySelector('[data-on-break]')?.textContent).toBe(`Amos · ${said}`);
  });

  it('the stand-in chips when a run is called off say it too (read from the screen’s source)', () => {
    const src = readFileSync(join(__dirname, 'screens', 'RunsScreen.tsx'), 'utf8');
    const sheet = src.slice(src.indexOf('function CallOffSheet('));
    expect(sheet).toContain('const until = driverOnBreakUntil(state.assignments, d.did);');
    expect(sheet).toContain("t('fleet.drivers.onBreak', { time: formatDate(until, { timeStyle: 'short' }) })");
  });
});

describe('the office’s bell for a shift SeeBuyGet ended opens that driver’s line', () => {
  let host: HTMLElement;
  const scrolled: Element[] = [];
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    resetLaunchForTests();
    scrolled.length = 0;
    vi.unstubAllGlobals();
  });

  it('put first, marked “This one” in words and by its edge, brought into sight', async () => {
    (Element.prototype as unknown as { scrollIntoView: (this: Element) => void }).scrollIntoView = function (this: Element) {
      scrolled.push(this);
    };
    // What the country's law asks is read from the server; no server here.
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) })));
    const stop = onLaunch('go', () => undefined);
    host = document.createElement('div');
    document.body.appendChild(host);
    const state = {
      drivers: [driver('did:kilima', 'Kilima'), driver('did:amos', 'Amos')], assignments: [], fleetOffers: [], busy: null, error: null, dashboard: null, driverDuplicate: null,
      dForm: { ...EMPTY_DRIVER }, kyc: { for: null, idCopyRef: '', licenceCopyRef: '' },
    } as unknown as FleetState;
    const draw = () => <DriversScreen state={state} actions={new Proxy({}, { get: (_o, k) => (k === 'then' ? undefined : k === 'chatApi' ? null : () => undefined) }) as unknown as FleetActions} />;
    await act(async () => render(draw(), host));
    const rows = () => [...host.querySelectorAll('[role="listitem"]')] as HTMLElement[];
    expect(host.textContent).not.toContain(t('common.thisOne'));
    await act(async () => void followLink(`/?go=drivers&record=${encodeURIComponent('did:amos')}`));
    await act(async () => undefined);
    const marked = rows().filter((r) => r.getAttribute('aria-current') === 'true');
    expect(marked).toHaveLength(1);
    expect(marked[0].textContent).toContain('Amos');
    expect(marked[0].textContent).toContain(t('common.thisOne'));
    expect(marked[0].classList.contains('row--sought')).toBe(true);
    expect(rows()[0]).toBe(marked[0]);
    expect(scrolled).toContain(marked[0]);

    // 2027-01-01 — and where the notice was opened on another screen, so that this one was drawn after the link came.
    await act(async () => render(null, host));
    scrolled.length = 0;
    followLink(`/?go=drivers&record=${encodeURIComponent('did:kilima')}`);
    await act(async () => render(draw(), host));
    await act(async () => undefined);
    expect(rows().filter((r) => r.getAttribute('aria-current') === 'true').map((r) => r.textContent)).toEqual([expect.stringContaining('Kilima')]);
    expect(scrolled).toHaveLength(1);
    stop();
  });

  it('the server writes that link, quietly, to the driver’s office', () => {
    const src = readFileSync(join(__dirname, '..', '..', '..', '..', 'backend', 'src', 'modules', 'pudo', 'vehicle-standstill.service.ts'), 'utf8');
    expect(src).toContain('link: `/?go=drivers&record=${encodeURIComponent(driverDid)}`');
  });
});
