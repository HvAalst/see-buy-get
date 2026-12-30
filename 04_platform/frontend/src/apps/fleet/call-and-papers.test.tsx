// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, type ComponentChildren } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { runHook } from '../../shared/hookHarness';
import { practiceFetch, type PracticeRun } from '../../shared/learn/practice-boot';
import type { SbgClient } from '../../lib/sbg';
import './english';
import { seedFleet } from './learn/boot';
import { DRIVER_CARD, PLATE_DUE, VEHICLE_DUE, driverName, fleetLesson } from './learn/world';
import { CallDriver } from './screens/CallDriver';
import { DashboardScreen } from './screens/DashboardScreen';
import { DriversScreen } from './screens/DriversScreen';
import { StandstillCard } from './screens/StandstillCard';
import { VehiclesScreen } from './screens/VehiclesScreen';
import type { StandstillCase } from './standstill';
import { useFleetApp } from './useFleetApp';

/*
 * 2026-12-30 — WHAT THE OWNER FOUND IN THE PRACTICE ROUND: "call the driver could be a tap away, but it is not now" and "practice test 2
 * doesn't open on clicking the EX 202B". The driver's number comes on the tap, to call on a phone and to read on a computer; a plate and a
 * driver's name open their papers, from the dashboard and from their own list.
 */

const practising = vi.hoisted(() => ({ on: false }));
vi.mock('../../shared/learn/practice-boot', async (real) => ({ ...(await real<typeof import('../../shared/learn/practice-boot')>()), practiceRun: () => (practising.on ? { safe: true } : null) }));

let host: HTMLElement;
let computer = false;
const draw = async (what: ComponentChildren) => {
  await act(async () => render(what, host));
  await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
};
const button = (words: string) => [...host.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes(words));
const press = async (el: HTMLElement | undefined) => {
  await act(async () => el!.click());
  await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
};

beforeEach(() => {
  practising.on = false;
  computer = false;
  host = document.createElement('div');
  document.body.appendChild(host);
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('hover: hover') && computer, addEventListener: () => undefined, removeEventListener: () => undefined }));
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

describe('calling a driver', () => {
  const NUMBER = '+254 700 000 009';
  const asked: string[] = [];
  const server = (answer: unknown) =>
    ({
      request: async (send: (c: unknown) => unknown) => {
        send({ POST: (path: string, o: { params: { path: { did: string } } }) => asked.push(path.replace('{did}', o.params.path.did)) });
        return answer;
      },
    }) as unknown as SbgClient;
  const opened = () => vi.spyOn(globalThis.location, 'assign').mockImplementation(() => undefined);
  const call = t('common.hub.call', { name: 'Amos' });
  beforeEach(() => void asked.splice(0));

  it('on a phone: one tap asks for the number and opens the phone app; the number itself is never printed', async () => {
    const went = opened();
    await draw(<CallDriver sbg={server({ data: { name: 'Amos', held: true, phone: NUMBER } })} did="did:amos" name="Amos" />);
    expect(asked).toEqual([]);
    await press(button(call));
    expect(asked).toEqual(['/v1/sbg/fleet/drivers/did:amos/number']);
    expect(went.mock.calls).toEqual([['tel:+254700000009']]);
    expect(host.querySelector('a')?.getAttribute('href')).toBe('tel:+254700000009');
    expect(host.textContent).toBe(call);
  });

  it('on a computer: the number is shown, to dial on the telephone beside it, and nothing opens by itself', async () => {
    computer = true;
    const went = opened();
    await draw(<CallDriver sbg={server({ data: { name: 'Amos', held: true, phone: NUMBER } })} did="did:amos" name="Amos" />);
    await press(button(call));
    expect(host.textContent).toContain(NUMBER);
    expect(went).not.toHaveBeenCalled();
  });

  it('no number kept, or refused: said under the button, which stays', async () => {
    const went = opened();
    await draw(<CallDriver sbg={server({ data: { name: 'Amos', held: false } })} did="did:amos" name="Amos" />);
    await press(button(call));
    expect(host.querySelector('[role=status]')?.textContent).toBe(t('fleet.call.none'));
    await draw(<CallDriver key="2" sbg={server({ error: { status: 403, code: 'FORBIDDEN', title: '', detail: 'That driver is not in your fleet' } })} did="did:amos" name="Amos" />);
    await press(button(call));
    expect(host.querySelector('[role=status]')?.textContent).toContain('not in your fleet');
    expect(button(call)).toBeDefined();
    expect(went).not.toHaveBeenCalled();
  });

  it('in a practice round nobody is asked for and nobody is called', async () => {
    practising.on = true;
    const went = opened();
    await draw(<CallDriver sbg={server({ data: { phone: NUMBER } })} did="did:amos" name="Amos" />);
    await press(button(call));
    expect(host.querySelector('[role=status]')?.textContent).toBe(t('fleet.call.practice'));
    expect(asked).toEqual([]);
    expect(went).not.toHaveBeenCalled();
  });

  it('a vehicle standing still carries the call it asks for: before it is answered, and again when nobody answered', async () => {
    const one: StandstillCase = { caseId: 'c1', kind: 'standing', plate: 'KDA 1', driverDid: 'did:amos', driverName: 'Amos', location: { lat: 0, lng: 36 }, since: new Date().toISOString(), openedAt: new Date().toISOString(), minutes: 50, afterMin: 45, state: 'open' };
    const settings = { on: true, afterMin: 45, asStarted: true, silent: { on: true, afterMin: 60, asStarted: true } };
    const calls = async (c: StandstillCase) => {
      await draw(<StandstillCard key={c.state + c.answer?.outcome} sbg={{ request: async () => ({ data: { settings, cases: [c] } }) } as unknown as SbgClient} did="did:fleet" />);
      return host.querySelectorAll('[data-call-driver="did:amos"]').length;
    };
    expect(await calls(one)).toBe(1);
    expect(await calls({ ...one, state: 'answered', answer: { outcome: 'no_answer', by: 'Office', at: one.since } })).toBe(1);
    expect(await calls({ ...one, state: 'answered', answer: { outcome: 'all_well', by: 'Office', at: one.since } })).toBe(0);
  });
});

describe('papers, opened from what is said of them', () => {
  /** The Fleet app's own hook on the example fleet: a van whose insurance and a driver whose licence run out this week. */
  const running = async () => {
    seedFleet(localStorage, sessionStorage);
    const told = new Set<() => void>();
    const run: PracticeRun = { lesson: 'manager', asked: new URLSearchParams('country=KE&currency=KES'), calls: [], listen: (fn) => (told.add(fn), () => void told.delete(fn)), safe: true };
    vi.stubGlobal('fetch', practiceFetch(run, Promise.resolve(fleetLesson('manager', run.asked)), (async () => new Response('null')) as unknown as typeof fetch, told));
    return runHook(() => useFleetApp());
  };
  const sheet = () => document.querySelector('[role=dialog]')?.textContent ?? '';

  it('EX 202B under “Papers” on the dashboard opens that vehicle’s papers, and lets go of the ask', async () => {
    const app = await running();
    await draw(<DashboardScreen state={app.current.state} actions={app.current.actions} />);
    const row = [...host.querySelectorAll<HTMLButtonElement>('button.row')].find((b) => b.textContent?.includes(PLATE_DUE));
    await app.act(() => void row!.click());
    expect([app.current.state.screen, app.current.state.papersAsk]).toEqual(['vehicles', { subject: 'vehicle', id: VEHICLE_DUE }]);
    await draw(<VehiclesScreen state={app.current.state} actions={app.current.actions} />);
    expect(sheet()).toContain(t('fleet.vehicles.papersSheetTitle', { plate: PLATE_DUE }));
    await app.act(() => undefined);
    expect(app.current.state.papersAsk).toBeNull();
    await app.stop();
  });

  it('EX 202B in the list of vehicles opens them too', async () => {
    const app = await running();
    await draw(<VehiclesScreen state={app.current.state} actions={app.current.actions} />);
    expect(sheet()).toBe('');
    await press([...host.querySelectorAll<HTMLButtonElement>('button.row__open')].find((b) => b.textContent?.includes(PLATE_DUE)));
    expect(sheet()).toContain(t('fleet.vehicles.papersSheetTitle', { plate: PLATE_DUE }));
    await app.stop();
  });

  it('a driver there opens on their licence', async () => {
    const app = await running();
    await draw(<DashboardScreen state={app.current.state} actions={app.current.actions} />);
    const row = [...host.querySelectorAll<HTMLButtonElement>('button.row')].find((b) => b.textContent?.includes(driverName('B')));
    await app.act(() => void row!.click());
    expect([app.current.state.screen, app.current.state.papersAsk]).toEqual(['drivers', { subject: 'driver', id: DRIVER_CARD }]);
    await draw(<DriversScreen state={app.current.state} actions={app.current.actions} />);
    expect(sheet()).toContain(driverName('B'));
    await app.stop();
  });
});
