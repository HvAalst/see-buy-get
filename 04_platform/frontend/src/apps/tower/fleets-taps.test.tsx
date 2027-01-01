// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { FleetsPanel } from './screens/FleetsPanel';
import { NetworkFleets } from './screens/NetworkScreen';
import type { FleetSetupRow, FleetStaffStep } from './fleets';
import type { TowerActions, TowerState } from './useTowerApp';
import { stamp } from './stamp';
import { takeStopAsk } from './stopSteps';

/*
 * 2026-12-07 — A FLEET STOPPED BY ONE OF US, TAPPED THROUGH (the owner: "Still many weaknesses, fix them as well", W5). It
 * replaced a bare "suspend" that asked no reason, named nobody, told nobody, had no way back, and marked the fleet as a closed
 * account. A stopped fleet says when, by whom and why, with the way to its stop; one that works has the way into the steps that stop it
 * (2027-01-01); its History is
 * read for that fleet when opened, a failed read said, never "none".
 */
const AT = '2026-12-07T08:00:00.000Z';
const shownAt = (iso: string) => stamp(iso);
const fleet = (over: Partial<FleetSetupRow> = {}): FleetSetupRow => ({
  did: 'did:glos:kilima',
  companyName: 'Kilima Logistics',
  status: 'ACTIVE',
  jurisdiction: 'KE',
  contactPhone: '+254700000001',
  requirements: { businessRegistrationNo: 'BRN-1', transportOperatorLicence: 'NTSA-1', taxId: 'KRA-1' },
  createdAt: AT,
  loginCode: 'FM-KIL123',
  ...over,
});

describe('a fleet stopped by one of us, on the fleets panel', () => {
  let host: HTMLElement;
  let go: ReturnType<typeof vi.fn>;
  let history: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    host = document.createElement('div');
    document.body.appendChild(host);
    go = vi.fn();
    history = vi.fn(async (): Promise<FleetStaffStep[]> => []);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.unstubAllGlobals();
  });
  const show = async (rows: FleetSetupRow[], busyId: string | null = null) => {
    const state = { fleets: rows, busyId, fleetNote: null, catalogue: null, who: { name: 'Amina Otieno' } } as unknown as TowerState;
    const actions = { client: () => null, go, fleetStaffHistory: history, registerFleet: vi.fn(async () => true) } as unknown as TowerActions;
    await act(async () => render(<FleetsPanel state={state} actions={actions} />, host));
  };
  const text = () => host.textContent ?? '';
  const button = (key: Parameters<typeof t>[0]) => withText(host, 'button', t(key)) as HTMLButtonElement | undefined;
  const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 10))));

  // 2026-12-29 — a business invited it and waits for our check: said in a word by its name, with who, and it stands first.
  it('says who invited a fleet that is being set up, and puts it before the others that wait', async () => {
    const papers = { businessRegCertRef: 'a', operatorLicenceRef: 'b', ownerIdRef: 'c', proofOfAddressRef: 'd', submittedAt: AT, enteredByMe: false };
    await show([
      fleet({ did: 'did:glos:eland', companyName: 'Eland Transport', status: 'KYC_PENDING', loginCode: undefined, papers }),
      fleet({ status: 'KYC_PENDING', loginCode: undefined, papers, invitedBy: ['Kilimani Tiles'] }),
    ]);
    const names = [...host.querySelectorAll('.ctbl__strong')].map((n) => n.textContent ?? '');
    expect(names[0]).toContain('Kilima Logistics');
    expect(names[0]).toContain(t('tower.fleets.invited'));
    expect(names[1]).toBe('Eland Transport');
    expect(text()).toContain(t('tower.fleets.invitedBy', { names: 'Kilimani Tiles' }));
  });

  // 2027-01-01 — one text box stood here. Stopping goes in steps now, and a stop is lifted where it is read (stop-steps-taps.test.tsx).
  it('an active fleet has the way into the steps, a stopped one the way to its stop; each comes back to this page', async () => {
    await show([fleet()]);
    expect(text()).toContain(t('tower.fleets.step.active'));
    await tap(button('tower.st.do.fleet'));
    expect(go).toHaveBeenLastCalledWith('stopped');
    expect(takeStopAsk()).toEqual({ steps: { who: 'fleet~did:glos:kilima' }, back: 'approvals' });
    await show([fleet({ stopped: { reason: 'Two parcels went missing', at: AT, by: 'Juma Mwangi' } })]);
    expect(button('tower.st.do.fleet')).toBeUndefined();
    await tap(button('tower.st.see'));
    expect(takeStopAsk()).toEqual({ show: 'fleet~did:glos:kilima', back: 'approvals' });
    expect(host.querySelector('textarea')).toBeNull();
  });

  it('a stopped fleet: its own step in words, when, by whom and why, or with no name kept; and its code still shown', async () => {
    await show([fleet({ stopped: { reason: 'Two parcels went missing', at: AT, by: 'Juma Mwangi' } })]);
    expect(text()).toContain(t('tower.fleets.step.stopped'));
    expect(text()).not.toContain(t('tower.fleets.step.suspended'));
    expect(text()).toContain(t('tower.fleets.stop.stoppedBy', { when: shownAt(AT), name: 'Juma Mwangi', reason: 'Two parcels went missing' }));
    // Still active: its office signs in with its code.
    expect(text()).toContain('FM-KIL123');
    await show([fleet({ stopped: { reason: 'Two parcels went missing', at: AT } })]);
    expect(text()).toContain(t('tower.fleets.stop.stoppedNoName', { when: shownAt(AT), reason: 'Two parcels went missing' }));
    expect(text()).not.toContain('Juma Mwangi');
  });

  it('a closed account, or one not active yet, offers neither', async () => {
    await show([fleet({ status: 'SUSPENDED' }), fleet({ did: 'did:glos:draft', companyName: 'Draft Movers', status: 'DRAFT', loginCode: undefined })]);
    expect(text()).toContain(t('tower.fleets.step.suspended'));
    expect(host.querySelector('[data-stop]')).toBeNull();
  });

  it('its History: read for this fleet when opened — newest first as the server says, with who and why — none said as none, a failed read said, never none', async () => {
    const STEPS: FleetStaffStep[] = [
      { act: 'workAgain', at: '2026-12-07T10:00:00.000Z', by: 'Amina Otieno', reason: 'Both found at its depot' },
      { act: 'stopped', at: AT, by: 'Juma Mwangi', reason: 'Two parcels went missing' },
    ];
    history.mockResolvedValueOnce(STEPS);
    await show([fleet()]);
    expect(history).not.toHaveBeenCalled();
    await tap(button('tower.fleets.history'));
    await settle();
    expect(history).toHaveBeenCalledWith('did:glos:kilima');
    expect(text()).toContain(t('tower.fleets.historyNote'));
    const rows = [...host.querySelectorAll('.ctbl__editor tbody tr')].map((r) => r.textContent ?? '');
    expect(rows[0]).toContain(t('tower.fleets.historyStep.workAgain'));
    expect(rows[0]).toContain(t('tower.badgePhotos.historyBy', { by: 'Amina Otieno' }));
    expect(rows[0]).toContain(t('tower.badgePhotos.historyWhy', { reason: 'Both found at its depot' }));
    expect(rows[1]).toContain(t('tower.fleets.historyStep.stopped'));
    expect(rows[1]).toContain(t('tower.badgePhotos.historyBy', { by: 'Juma Mwangi' }));
    // Closed and opened again: read again, so it says what happened since.
    await tap(button('tower.fleets.history'));
    history.mockResolvedValueOnce([]);
    await tap(button('tower.fleets.history'));
    await settle();
    expect(history).toHaveBeenCalledTimes(2);
    expect(text()).toContain(t('tower.fleets.historyNone'));
    // A failed read: said, never "none".
    await tap(button('tower.fleets.history'));
    history.mockResolvedValueOnce({ code: 'FORBIDDEN', status: 403, title: 'FORBIDDEN', detail: 'Only vetting staff read a fleet’s staff history', retryable: false });
    await tap(button('tower.fleets.history'));
    await settle();
    expect(host.querySelector('[role="alert"]')?.textContent).toBe('Only vetting staff read a fleet’s staff history');
    expect(text()).not.toContain(t('tower.fleets.historyNone'));
  });

  it('an open History closes when a stop is made or lifted, and is read again when next opened — never “none” under the stop just made (the review of W5)', async () => {
    const stopStep: FleetStaffStep = { act: 'stopped', at: AT, by: 'Amina Otieno', reason: 'Two parcels went missing' };
    await show([fleet()]);
    await tap(button('tower.fleets.history'));
    await settle();
    expect(text()).toContain(t('tower.fleets.historyNone'));
    // The stop made (the row read again after it, as the console does): the old answer is gone, and History is closed.
    await show([fleet({ stopped: { reason: 'Two parcels went missing', at: AT, by: 'Amina Otieno' } })]);
    expect(text()).not.toContain(t('tower.fleets.historyNone'));
    expect(button('tower.fleets.history')?.getAttribute('aria-expanded')).toBe('false');
    history.mockResolvedValueOnce([stopStep]);
    await tap(button('tower.fleets.history'));
    await settle();
    expect(history).toHaveBeenCalledTimes(2);
    expect(text()).toContain(t('tower.fleets.historyStep.stopped'));
    // Lifted: closed again, so the list read before the lift is not shown as all there is.
    await show([fleet()]);
    expect(button('tower.fleets.history')?.getAttribute('aria-expanded')).toBe('false');
    expect(text()).not.toContain(t('tower.fleets.historyStep.stopped'));
  });

  it('a closed account keeps its History: who stopped it and why, before its owner closed it, is read on its row — and nothing to stop or lift (the review of W5)', async () => {
    history.mockResolvedValueOnce([{ act: 'stopped', at: AT, by: 'Juma Mwangi', reason: 'Two parcels went missing' }]);
    await show([fleet({ status: 'SUSPENDED' })]);
    expect(text()).toContain(t('tower.fleets.step.suspended'));
    expect(host.querySelector('[data-stop]')).toBeNull();
    await tap(button('tower.fleets.history'));
    await settle();
    expect(history).toHaveBeenCalledWith('did:glos:kilima');
    expect(text()).toContain(t('tower.fleets.historyStep.stopped'));
    expect(text()).toContain(t('tower.badgePhotos.historyBy', { by: 'Juma Mwangi' }));
    // One not active yet has no staff history to read.
    await show([fleet({ did: 'did:glos:draft', companyName: 'Draft Movers', status: 'DRAFT', loginCode: undefined })]);
    expect(button('tower.fleets.history')).toBeUndefined();
  });
});

/*
 * The same stop on the network's list of fleets (At a glance, The fleets): a stopped fleet is still active, so its status alone
 * would say all is well. Beside it, in words, that staff stopped it — on that fleet only, never by its look alone.
 */
describe('a fleet stopped by one of us, on the network’s list of fleets', () => {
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

  it('says “stopped by SeeBuyGet staff” beside the status, which stays active, on the stopped fleet only — and never staff’s words', async () => {
    const rows = [
      { did: 'did:glos:pwani', companyName: 'Pwani Haulage', status: 'ACTIVE', loginCode: 'FM-PWA456', createdAt: AT },
      { did: 'did:glos:kilima', companyName: 'Kilima Logistics', status: 'ACTIVE', loginCode: 'FM-KIL123', createdAt: AT, stoppedByStaff: { reason: 'Two parcels went missing on its runs this week.', at: AT } },
    ];
    const fleets = vi.fn(async () => ({ data: rows, error: null }));
    // One client for every render, as the console's own is.
    const client = { api: { fleets } };
    const actions = { client: () => client } as unknown as TowerActions;
    await act(async () => render(<NetworkFleets actions={actions} rotates={false} />, host));
    await act(async () => void (await new Promise((r) => setTimeout(r, 10))));
    expect(fleets).toHaveBeenCalledTimes(1);
    await tap(withText(host, '.cons__panelt', t('tower.network.fleetsTitle')));
    const rowOf = (name: string) => [...host.querySelectorAll('tbody tr')].find((tr) => (tr.textContent ?? '').includes(name));
    const kilima = rowOf('Kilima Logistics');
    const pwani = rowOf('Pwani Haulage');
    // The status in words, as Joining the network says it — never the raw code (the second review of W5).
    expect(kilima?.textContent).toContain(t('tower.fleets.step.active'));
    expect(kilima?.textContent).toContain(t('tower.fleets.step.stopped'));
    expect(pwani?.textContent).toContain(t('tower.fleets.step.active'));
    expect(pwani?.textContent).not.toContain(t('tower.fleets.step.stopped'));
    expect(host.textContent).not.toContain('ACTIVE');
    // The list says that it is stopped; why, and who, are on the fleet’s own row under Joining the network.
    expect(host.textContent).not.toContain('Two parcels went missing');
  });

  it('a closed account, and one still joining, in words too; the status word, not the code, finds them (the second review of W5)', async () => {
    const others = ['Pwani Haulage', 'Rift Carriers', 'Delta Freight', 'Mara Movers', 'Tana Trucks'].map((companyName, i) => ({ did: `did:glos:f${i}`, companyName, status: 'ACTIVE', loginCode: `FM-X${i}`, createdAt: AT }));
    const rows = [
      ...others,
      { did: 'did:glos:closed', companyName: 'Closed Carriers', status: 'SUSPENDED', createdAt: AT },
      { did: 'did:glos:draft', companyName: 'New Movers', status: 'KYC_PENDING', createdAt: AT },
    ];
    const client = { api: { fleets: vi.fn(async () => ({ data: rows, error: null })) } };
    const actions = { client: () => client } as unknown as TowerActions;
    await act(async () => render(<NetworkFleets actions={actions} rotates={false} />, host));
    await act(async () => void (await new Promise((r) => setTimeout(r, 10))));
    await tap(withText(host, '.cons__panelt', t('tower.network.fleetsTitle')));
    const rowOf = (name: string) => [...host.querySelectorAll('tbody tr')].find((tr) => (tr.textContent ?? '').includes(name));
    expect(rowOf('Closed Carriers')?.textContent).toContain(t('tower.fleets.step.suspended'));
    expect(rowOf('New Movers')?.textContent).toContain(t('tower.approvals.title'));
    expect(host.textContent).not.toMatch(/SUSPENDED|KYC_PENDING/);
    const search = host.querySelector('input[type="search"]') as HTMLInputElement | null;
    await act(async () => {
      search!.value = t('tower.fleets.step.suspended').toLowerCase();
      search!.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect([...host.querySelectorAll('tbody tr')].map((tr) => tr.textContent ?? '')).toEqual([expect.stringContaining('Closed Carriers')]);
    await act(async () => {
      search!.value = 'suspended';
      search!.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(host.querySelectorAll('tbody tr')).toHaveLength(0);
  });

  it('a long list is searched by the words a row shows: “stopped” finds the stopped fleet, whose status stays active (the review of W5)', async () => {
    const others = ['Pwani Haulage', 'Rift Carriers', 'Delta Freight', 'Mara Movers', 'Tana Trucks', 'Lamu Lines'].map((companyName, i) => ({ did: `did:glos:f${i}`, companyName, status: 'ACTIVE', loginCode: `FM-X${i}`, createdAt: AT }));
    const rows = [...others, { did: 'did:glos:kilima', companyName: 'Kilima Logistics', status: 'ACTIVE', loginCode: 'FM-KIL123', createdAt: AT, stoppedByStaff: { reason: 'Two parcels went missing on its runs this week.', at: AT } }];
    const client = { api: { fleets: vi.fn(async () => ({ data: rows, error: null })) } };
    const actions = { client: () => client } as unknown as TowerActions;
    await act(async () => render(<NetworkFleets actions={actions} rotates={false} />, host));
    await act(async () => void (await new Promise((r) => setTimeout(r, 10))));
    await tap(withText(host, '.cons__panelt', t('tower.network.fleetsTitle')));
    const search = host.querySelector('input[type="search"]') as HTMLInputElement | null;
    expect(search).not.toBeNull();
    await act(async () => {
      search!.value = t('tower.fleets.step.stopped').split(' ')[0].toLowerCase();
      search!.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const names = [...host.querySelectorAll('tbody tr')].map((tr) => tr.textContent ?? '');
    expect(names).toHaveLength(1);
    expect(names[0]).toContain('Kilima Logistics');
  });
});
