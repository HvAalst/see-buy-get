// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { readerLocale, t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { FleetsPanel } from './screens/FleetsPanel';
import { NetworkFleets } from './screens/NetworkScreen';
import { LoginsTakenAway, TAKEN_AWAY_FOLD } from './screens/RatesScreen';
import { FleetVehiclesStaff, VehicleOrder, type StaffVehicleRow } from './screens/VehicleOrderStaff';
import type { FleetSetupRow, FleetStaffStep } from './fleets';
import { adminGoneLine } from './folds';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-09 — WHAT STAFF DO TO ONE FLEET, TAPPED THROUGH (w2-fleet 1, 2 and 4). One vehicle taken out of service only with
 * why, put back only with why and the order it lifts; a fleet's code replaced only with why, the new code never shown to
 * staff; a company's logins taken away read ten at a time, then all of them by page.
 */
const AT = '2026-12-09T08:00:00.000Z';
const shownAt = (iso: string) => new Date(iso).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' });
type Key = Parameters<typeof t>[0];

let host: HTMLElement;
beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  vi.unstubAllGlobals();
});
const text = () => host.textContent ?? '';
const button = (key: Key, vars?: Record<string, string | number>) => withText(host, 'button', t(key, vars)) as HTMLButtonElement | undefined;
const fieldOf = (key: Key) => withText(host, '.cfield__label', t(key))?.closest('label')?.querySelector('textarea') as HTMLTextAreaElement | null | undefined;
const typeInto = async (el: HTMLTextAreaElement | null | undefined, value: string) => {
  if (!el) throw new Error('no field to type into');
  await act(async () => {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 10))));

describe('one vehicle out of service, by staff (w2-fleet 1)', () => {
  const truck: StaffVehicleRow = { vehicleId: 'veh_1', plate: 'KDA 123A', vehicleClass: 'truck', status: 'ACTIVE', onShiftWith: 'Amos K.' };

  it('taken out only with why, trimmed, by the member of staff; the note says who reads it first; a refusal is said with the words kept', async () => {
    const out = vi.fn(async () => ({ data: { vehicleId: 'veh_1' }, error: null as unknown }));
    const done = vi.fn();
    const actions = { client: () => ({ api: { vehicleOutOfService: out, vehicleStaffHistory: vi.fn(async () => ({ data: { items: [] }, error: null })) } }) } as unknown as TowerActions;
    await act(async () => render(<VehicleOrder vehicleId="veh_1" plate="KDA 123A" actions={actions} by="Amina Otieno" onDone={done} />, host));
    expect(button('tower.vehicleOrder.backAsk')).toBeUndefined();
    await tap(button('tower.vehicleOrder.ask'));
    expect(text()).toContain(t('tower.vehicleOrder.note'));
    expect(button('tower.vehicleOrder.do')?.disabled).toBe(true);
    await typeInto(fieldOf('tower.vehicleOrder.why'), '   ');
    expect(button('tower.vehicleOrder.do')?.disabled).toBe(true);
    out.mockResolvedValueOnce({ data: undefined as never, error: { code: 'INVALID_STATE', status: 409, title: 'INVALID_STATE', detail: 'KDA 123A is out of service already', retryable: false } });
    await typeInto(fieldOf('tower.vehicleOrder.why'), '  Brakes failed the roadside check  ');
    await tap(button('tower.vehicleOrder.do'));
    await settle();
    expect(host.querySelector('[role="alert"]')?.textContent).toBe('KDA 123A is out of service already');
    expect(fieldOf('tower.vehicleOrder.why')?.value).toBe('  Brakes failed the roadside check  ');
    expect(done).not.toHaveBeenCalled();
    await tap(button('tower.vehicleOrder.do'));
    await settle();
    expect(out).toHaveBeenLastCalledWith('veh_1', { reason: 'Brakes failed the roadside check', by: 'Amina Otieno' });
    expect(done).toHaveBeenCalledWith(t('tower.vehicleOrder.done', { plate: 'KDA 123A' }));
  });

  it('put back only with why, telling the server which order it lifts; the order said with since when, by whom and why', async () => {
    const back = vi.fn(async () => ({ data: { vehicleId: 'veh_1' }, error: null }));
    const done = vi.fn();
    const actions = { client: () => ({ api: { vehicleBackInService: back, vehicleStaffHistory: vi.fn(async () => ({ data: { items: [] }, error: null })) } }) } as unknown as TowerActions;
    const order = { reason: 'Brakes failed the roadside check', at: AT, by: 'Juma Mwangi' };
    await act(async () => render(<VehicleOrder vehicleId="veh_1" plate="KDA 123A" order={order} actions={actions} onDone={done} />, host));
    expect(text()).toContain(t('tower.vehicleOrder.line', { when: shownAt(AT), name: 'Juma Mwangi', reason: 'Brakes failed the roadside check' }));
    expect(button('tower.vehicleOrder.ask')).toBeUndefined();
    await tap(button('tower.vehicleOrder.backAsk'));
    expect(text()).toContain(t('tower.vehicleOrder.backNote'));
    expect(button('tower.vehicleOrder.backDo')?.disabled).toBe(true);
    await typeInto(fieldOf('tower.vehicleOrder.backWhy'), 'Brakes repaired and checked again');
    await tap(button('tower.vehicleOrder.backDo'));
    await settle();
    expect(back).toHaveBeenCalledWith('veh_1', { reason: 'Brakes repaired and checked again', since: AT });
    expect(done).toHaveBeenCalledWith(t('tower.vehicleOrder.backDone', { plate: 'KDA 123A' }));
  });

  it('its history is read when opened: each step said in words, with who and why; none said as none', async () => {
    const history = vi.fn(async () => ({
      data: { items: [{ act: 'backInService', at: AT, by: 'Amina Otieno', reason: 'Repaired' }, { act: 'outOfService', at: AT, by: 'Juma Mwangi', reason: 'Brakes' }] },
      error: null,
    }));
    const actions = { client: () => ({ api: { vehicleStaffHistory: history } }) } as unknown as TowerActions;
    await act(async () => render(<VehicleOrder vehicleId="veh_1" plate="KDA 123A" actions={actions} onDone={() => undefined} />, host));
    expect(history).not.toHaveBeenCalled();
    await tap(button('tower.fleets.history'));
    await settle();
    expect(history).toHaveBeenCalledWith('veh_1');
    expect(text()).toContain(t('tower.vehicleOrder.step.back'));
    expect(text()).toContain(t('tower.vehicleOrder.step.out'));
    expect(text()).toContain(t('tower.badgePhotos.historyBy', { by: 'Juma Mwangi' }));
    expect(text()).toContain(t('tower.badgePhotos.historyWhy', { reason: 'Brakes' }));
    await tap(button('tower.fleets.history'));
    history.mockResolvedValueOnce({ data: { items: [] }, error: null });
    await tap(button('tower.fleets.history'));
    await settle();
    expect(text()).toContain(t('tower.vehicleOrder.historyNone'));
  });

  it('a fleet’s vehicles are read from the server a page at a time; one out of service says so in words beside its plate, and opens to the order', async () => {
    const page = vi.fn(async () => ({ data: { items: [{ ...truck, outOfService: { reason: 'Brakes', at: AT, by: 'Juma Mwangi' } }, { ...truck, vehicleId: 'veh_2', plate: 'KDB 456B', onShiftWith: undefined }], total: 2 }, error: null }));
    const actions = { client: () => ({ api: { fleetVehicles: page, vehicleStaffHistory: vi.fn() } }) } as unknown as TowerActions;
    await act(async () => render(<FleetVehiclesStaff did="did:glos:kilima" actions={actions} by="Amina Otieno" />, host));
    await settle();
    expect(page).toHaveBeenCalledWith('did:glos:kilima', { q: '', limit: 20, offset: 0 });
    const rows = [...host.querySelectorAll('button.crow')].map((b) => b.textContent ?? '');
    expect(rows[0]).toContain('KDA 123A');
    expect(rows[0]).toContain(t('tower.vehicleOrder.tag'));
    expect(rows[0]).toContain(t('tower.papers.onShiftWith', { name: 'Amos K.' }));
    expect(rows[1]).not.toContain(t('tower.vehicleOrder.tag'));
    expect(rows[1]).toContain(t('tower.papers.offShiftShort'));
    await tap(host.querySelector('button.crow'));
    expect(text()).toContain(t('tower.vehicleOrder.line', { when: shownAt(AT), name: 'Juma Mwangi', reason: 'Brakes' }));
    expect(button('tower.vehicleOrder.backAsk')).toBeDefined();
  });
});

describe('a fleet’s code replaced by staff (w2-fleet 2)', () => {
  const rows = [
    { did: 'did:glos:kilima', companyName: 'Kilima Logistics', status: 'ACTIVE', codeRotatedAt: AT, createdAt: AT },
    { did: 'did:glos:pwani', companyName: 'Pwani Haulage', status: 'ACTIVE', loginCode: 'FM-PWA456', createdAt: AT },
  ];

  it('asks why first and sends it with the member of staff; the new code is never shown — “only the fleet reads it” where the code was', async () => {
    const fleets = vi.fn(async () => ({ data: rows, error: null }));
    const rotate = vi.fn(async () => ({ data: { codeRotatedAt: AT }, error: null }));
    const client = { api: { fleets, rotateFleetCode: rotate } };
    const actions = { client: () => client } as unknown as TowerActions;
    await act(async () => render(<NetworkFleets actions={actions} rotates by="Amina Otieno" />, host));
    await settle();
    await tap(withText(host, '.cons__panelt', t('tower.network.fleetsTitle')));
    const rowOf = (name: string) => [...host.querySelectorAll('tbody tr')].find((tr) => (tr.textContent ?? '').includes(name));
    expect(rowOf('Kilima Logistics')?.textContent).toContain(t('tower.network.fleets.codeTheirs'));
    expect(rowOf('Pwani Haulage')?.textContent).toContain('FM-PWA456');
    expect(rowOf('Pwani Haulage')?.textContent).not.toContain(t('tower.network.fleets.codeTheirs'));
    await tap(rowOf('Kilima Logistics')?.querySelector('button') as HTMLButtonElement);
    expect(text()).toContain(t('tower.network.fleets.rotateNote'));
    expect(button('tower.network.fleets.rotateConfirm')?.disabled).toBe(true);
    await typeInto(fieldOf('tower.network.fleets.rotateWhy'), '   ');
    expect(button('tower.network.fleets.rotateConfirm')?.disabled).toBe(true);
    await typeInto(fieldOf('tower.network.fleets.rotateWhy'), ' The code was posted in a public group ');
    await tap(button('tower.network.fleets.rotateConfirm'));
    await settle();
    expect(rotate).toHaveBeenCalledWith('did:glos:kilima', { reason: 'The code was posted in a public group', by: 'Amina Otieno' });
    expect(text()).toContain(t('tower.network.fleets.rotateDone', { name: 'Kilima Logistics' }));
    expect(fleets).toHaveBeenCalledTimes(2);
  });

  /* 2026-12-09 — gap 1: nobody of the fleet signed in yet, so the server handed the code to its first manager — and says which way. */
  it('a fleet nobody of which signed in yet: told the code was texted to its first manager, or emailed — and the note says so first', async () => {
    for (const [sentBy, key] of [['text', 'tower.network.fleets.rotateDoneTexted'], ['email', 'tower.network.fleets.rotateDoneEmailed'], ['none', 'tower.network.fleets.rotateDoneNone']] as const) {
      await act(async () => render(null, host));
      const fleets = vi.fn(async () => ({ data: rows, error: null }));
      const rotate = vi.fn(async () => ({ data: { codeRotatedAt: AT, codeSentBy: sentBy }, error: null }));
      const actions = { client: () => ({ api: { fleets, rotateFleetCode: rotate } }) } as unknown as TowerActions;
      await act(async () => render(<NetworkFleets actions={actions} rotates by="Amina Otieno" />, host));
      await settle();
      await tap(withText(host, '.cons__panelt', t('tower.network.fleetsTitle')));
      const row = [...host.querySelectorAll('tbody tr')].find((tr) => (tr.textContent ?? '').includes('Kilima Logistics'));
      await tap(row?.querySelector('button') as HTMLButtonElement);
      expect(text()).toContain(t('tower.network.fleets.rotateNoteFirst'));
      await typeInto(fieldOf('tower.network.fleets.rotateWhy'), 'The first code went to the wrong person');
      await tap(button('tower.network.fleets.rotateConfirm'));
      await settle();
      expect(text()).toContain(t(key, { name: 'Kilima Logistics' }));
      expect(text()).not.toContain(t('tower.network.fleets.rotateDone', { name: 'Kilima Logistics' }));
    }
  });

  it('the fleets panel says a replaced code is the fleet’s, and its History names the step — never as “let work again”', async () => {
    const steps: FleetStaffStep[] = [{ act: 'codeRotated', at: AT, by: 'Amina Otieno', reason: 'Posted in a public group' }];
    const history = vi.fn(async () => steps);
    const row: FleetSetupRow = {
      did: 'did:glos:kilima',
      companyName: 'Kilima Logistics',
      status: 'ACTIVE',
      jurisdiction: 'KE',
      contactPhone: '+254700000001',
      requirements: { businessRegistrationNo: 'BRN-1', transportOperatorLicence: 'NTSA-1', taxId: 'KRA-1' },
      createdAt: AT,
      codeRotatedAt: AT,
    };
    const state = { fleets: [row], busyId: null, fleetNote: null, catalogue: null, who: { name: 'Amina Otieno' } } as unknown as TowerState;
    const actions = { client: () => null, stopFleet: vi.fn(), letFleetWorkAgain: vi.fn(), fleetStaffHistory: history, registerFleet: vi.fn(async () => true) } as unknown as TowerActions;
    await act(async () => render(<FleetsPanel state={state} actions={actions} />, host));
    expect(text()).toContain(t('tower.fleets.codeTheirs', { when: shownAt(AT) }));
    expect(text()).not.toContain(t('tower.fleets.codeIs'));
    await tap(button('tower.fleets.history'));
    await settle();
    expect(text()).toContain(t('tower.fleets.historyStep.codeRotated'));
    expect(text()).not.toContain(t('tower.fleets.historyStep.workAgain'));
  });
});

describe('a company’s logins taken away, read from the server (w2-fleet 4)', () => {
  const gone = (i: number) => ({ adminId: `adm_${i}`, entityId: 'sbg-ke', email: `p${i}@example.com`, name: `Person ${i}`, createdAt: AT, revokedAt: AT, revokedBy: { name: 'Amina Otieno', byStaff: true } });

  it('the newest ten first, then “Show all N”: the whole list, twenty a page, searched there; folded again on request', async () => {
    const page = vi.fn(async (_entityId: string, ask: { q: string; limit: number; offset: number }) => ({ data: { items: Array.from({ length: Math.min(ask.limit, 25 - ask.offset) }, (_, i) => gone(ask.offset + i)), total: 25 }, error: null }));
    const actions = { client: () => ({ api: { takenAwayAdmins: page } }) } as unknown as TowerActions;
    await act(async () => render(<LoginsTakenAway entityId="sbg-ke" actions={actions} again={null} />, host));
    await settle();
    expect(page).toHaveBeenLastCalledWith('sbg-ke', { q: '', limit: TAKEN_AWAY_FOLD, offset: 0 });
    expect(TAKEN_AWAY_FOLD).toBe(10);
    expect(host.querySelectorAll('.crow')).toHaveLength(10);
    expect(host.querySelector('input[type="search"]')).toBeNull();
    // Who took each away, and when: staff read the name.
    expect(text()).toContain(adminGoneLine(gone(0), shownAt(AT), t));
    await tap(button('tower.admins.gone.showAll', { n: 25 }));
    await settle();
    expect(page).toHaveBeenLastCalledWith('sbg-ke', { q: '', limit: 20, offset: 0 });
    expect(host.querySelectorAll('.crow')).toHaveLength(20);
    expect(host.querySelector('input[type="search"]')).not.toBeNull();
    await tap(button('tower.admins.gone.showFewer'));
    await settle();
    expect(page).toHaveBeenLastCalledWith('sbg-ke', { q: '', limit: TAKEN_AWAY_FOLD, offset: 0 });
    expect(host.querySelectorAll('.crow')).toHaveLength(10);
  });

  it('nothing taken away: nothing shown — no heading over an empty list; a list of ten or fewer has no “Show all”', async () => {
    const none = vi.fn(async () => ({ data: { items: [], total: 0 }, error: null }));
    await act(async () => render(<LoginsTakenAway entityId="sbg-ke" actions={{ client: () => ({ api: { takenAwayAdmins: none } }) } as unknown as TowerActions} again={null} />, host));
    await settle();
    expect(text()).toBe('');
    const few = vi.fn(async () => ({ data: { items: [gone(1), gone(2)], total: 2 }, error: null }));
    await act(async () => render(<LoginsTakenAway entityId="sbg-ke" actions={{ client: () => ({ api: { takenAwayAdmins: few } }) } as unknown as TowerActions} again={1} />, host));
    await settle();
    expect(text()).toContain(t('tower.admins.gone.title'));
    expect(host.querySelectorAll('.crow')).toHaveLength(2);
    expect([...host.querySelectorAll('button')].some((b) => (b.textContent ?? '').includes(t('tower.admins.gone.showAll', { n: 2 })))).toBe(false);
  });
});
