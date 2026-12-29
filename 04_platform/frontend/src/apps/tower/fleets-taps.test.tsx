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

/*
 * 2026-12-07 — A FLEET STOPPED BY ONE OF US, TAPPED THROUGH (the owner: "Still many weaknesses, fix them as well", W5). It
 * replaced a bare "suspend" that asked no reason, named nobody, told nobody, had no way back, and marked the fleet as a closed
 * account. Now: stopped only with why, trimmed; a refusal said on the row with the words kept; a stopped fleet says when, by whom
 * and why, and is let work again only with why; words written to stop are never sent as why it may work again; its History is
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
  let stop: ReturnType<typeof vi.fn>;
  let again: ReturnType<typeof vi.fn>;
  let history: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    host = document.createElement('div');
    document.body.appendChild(host);
    stop = vi.fn(async () => null);
    again = vi.fn(async () => null);
    history = vi.fn(async (): Promise<FleetStaffStep[]> => []);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.unstubAllGlobals();
  });
  const show = async (rows: FleetSetupRow[], busyId: string | null = null) => {
    const state = { fleets: rows, busyId, fleetNote: null, catalogue: null, who: { name: 'Amina Otieno' } } as unknown as TowerState;
    const actions = { client: () => null, stopFleet: stop, letFleetWorkAgain: again, fleetStaffHistory: history, registerFleet: vi.fn(async () => true) } as unknown as TowerActions;
    await act(async () => render(<FleetsPanel state={state} actions={actions} />, host));
  };
  const text = () => host.textContent ?? '';
  const button = (key: Parameters<typeof t>[0]) => withText(host, 'button', t(key)) as HTMLButtonElement | undefined;
  const fieldOf = (key: Parameters<typeof t>[0]) => withText(host, '.cfield__label', t(key))?.closest('label')?.querySelector('textarea') as HTMLTextAreaElement | null | undefined;
  const typeInto = async (el: HTMLTextAreaElement | null | undefined, value: string) => {
    if (!el) throw new Error('no field to type into');
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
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

  it('stops an active fleet only with why — trimmed — says what it does first, and folds away once done; a refusal is said on the row', async () => {
    await show([fleet()]);
    expect(text()).toContain(t('tower.fleets.step.active'));
    expect(button('tower.fleets.stop.againAsk')).toBeUndefined();
    expect(fieldOf('tower.fleets.stop.why')).toBeFalsy();
    await tap(button('tower.fleets.stop.ask'));
    expect(button('tower.fleets.stop.ask')?.getAttribute('aria-expanded')).toBe('true');
    // What a stop does, and who reads the words, said before anything is pressed.
    expect(text()).toContain(t('tower.fleets.stop.note'));
    expect(button('tower.fleets.stop.do')?.disabled).toBe(true);
    await typeInto(fieldOf('tower.fleets.stop.why'), '   ');
    expect(button('tower.fleets.stop.do')?.disabled).toBe(true);
    // Refused: said on the row, the words kept.
    const said = 'SeeBuyGet staff have stopped this fleet already';
    stop.mockResolvedValueOnce({ code: 'INVALID_STATE', status: 400, title: 'INVALID_STATE', detail: said, retryable: false });
    await typeInto(fieldOf('tower.fleets.stop.why'), ' Two parcels went missing on its runs this week. ');
    await tap(button('tower.fleets.stop.do'));
    expect(stop).toHaveBeenCalledWith('did:glos:kilima', 'Two parcels went missing on its runs this week.', 'Kilima Logistics');
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(said);
    expect(fieldOf('tower.fleets.stop.why')?.value).toBe(' Two parcels went missing on its runs this week. ');
    // Done: folded away, the words gone; nothing else acted on.
    await tap(button('tower.fleets.stop.do'));
    expect(stop).toHaveBeenCalledTimes(2);
    expect(again).not.toHaveBeenCalled();
    expect(fieldOf('tower.fleets.stop.why')).toBeFalsy();
    expect(host.querySelector('[role="alert"]')).toBeNull();
    await tap(button('tower.fleets.stop.ask'));
    expect(fieldOf('tower.fleets.stop.why')?.value).toBe('');
  });

  it('nothing pressed while the row is being answered', async () => {
    await show([fleet()], 'did:glos:kilima');
    expect(button('tower.fleets.stop.ask')?.disabled).toBe(true);
  });

  it('a stopped fleet: its own step in words, when, by whom and why — or with no name kept — its code still shown, and let work again only with why, trimmed', async () => {
    await show([fleet({ stopped: { reason: 'Two parcels went missing', at: AT, by: 'Juma Mwangi' } })]);
    expect(text()).toContain(t('tower.fleets.step.stopped'));
    expect(text()).not.toContain(t('tower.fleets.step.suspended'));
    expect(text()).toContain(t('tower.fleets.stop.stoppedBy', { when: shownAt(AT), name: 'Juma Mwangi', reason: 'Two parcels went missing' }));
    // Still active: its office signs in with its code.
    expect(text()).toContain('FM-KIL123');
    expect(button('tower.fleets.stop.ask')).toBeUndefined();
    await tap(button('tower.fleets.stop.againAsk'));
    expect(text()).toContain(t('tower.fleets.stop.againNote'));
    expect(button('tower.fleets.stop.againDo')?.disabled).toBe(true);
    await typeInto(fieldOf('tower.fleets.stop.againWhy'), ' Both found at its depot. ');
    await tap(button('tower.fleets.stop.againDo'));
    // With the stop it lifts: a stop made again since is refused, not lifted (the second review of W5).
    expect(again).toHaveBeenCalledWith('did:glos:kilima', 'Both found at its depot.', 'Kilima Logistics', AT);
    expect(stop).not.toHaveBeenCalled();
    expect(fieldOf('tower.fleets.stop.againWhy')).toBeFalsy();
    await show([fleet({ stopped: { reason: 'Two parcels went missing', at: AT } })]);
    expect(text()).toContain(t('tower.fleets.stop.stoppedNoName', { when: shownAt(AT), reason: 'Two parcels went missing' }));
    expect(text()).not.toContain('Juma Mwangi');
  });

  it('stopped by somebody else meanwhile: words written to stop are never sent as why it may work again', async () => {
    await show([fleet()]);
    await tap(button('tower.fleets.stop.ask'));
    await typeInto(fieldOf('tower.fleets.stop.why'), 'Two parcels went missing');
    await show([fleet({ stopped: { reason: 'Somebody else’s words', at: AT, by: 'Juma Mwangi' } })]);
    expect(button('tower.fleets.stop.do')).toBeUndefined();
    await tap(button('tower.fleets.stop.againAsk'));
    expect(fieldOf('tower.fleets.stop.againWhy')?.value).toBe('');
    expect(button('tower.fleets.stop.againDo')?.disabled).toBe(true);
  });

  it('stopped again meanwhile, for another reason: words written about the old stop are emptied, and the new one is lifted by name (the second review of W5)', async () => {
    const LATER = '2026-12-07T11:00:00.000Z';
    await show([fleet({ stopped: { reason: 'Two parcels went missing', at: AT, by: 'Juma Mwangi' } })]);
    await tap(button('tower.fleets.stop.againAsk'));
    await typeInto(fieldOf('tower.fleets.stop.againWhy'), 'Both found at its depot');
    // Lifted by somebody else and stopped again, for a reason not yet read here.
    await show([fleet({ stopped: { reason: 'Its insurance lapsed', at: LATER, by: 'Wanjiru Kamau' } })]);
    expect(fieldOf('tower.fleets.stop.againWhy')).toBeFalsy();
    await tap(button('tower.fleets.stop.againAsk'));
    expect(fieldOf('tower.fleets.stop.againWhy')?.value).toBe('');
    await typeInto(fieldOf('tower.fleets.stop.againWhy'), 'The insurance is renewed');
    await tap(button('tower.fleets.stop.againDo'));
    expect(again).toHaveBeenCalledWith('did:glos:kilima', 'The insurance is renewed', 'Kilima Logistics', LATER);
    // Refused all the same (read before a stop made since): said on the row, the words kept.
    const said = 'This fleet was stopped again since you read its record, for a reason you have not seen: read it again before you lift the stop';
    again.mockResolvedValueOnce({ code: 'INVALID_STATE', status: 400, title: 'INVALID_STATE', detail: said, retryable: false });
    await tap(button('tower.fleets.stop.againAsk'));
    await typeInto(fieldOf('tower.fleets.stop.againWhy'), 'Renewed');
    await tap(button('tower.fleets.stop.againDo'));
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(said);
    expect(fieldOf('tower.fleets.stop.againWhy')?.value).toBe('Renewed');
  });

  it('a closed account, or one not active yet, offers neither', async () => {
    await show([fleet({ status: 'SUSPENDED' }), fleet({ did: 'did:glos:draft', companyName: 'Draft Movers', status: 'DRAFT', loginCode: undefined })]);
    expect(text()).toContain(t('tower.fleets.step.suspended'));
    expect(button('tower.fleets.stop.ask')).toBeUndefined();
    expect(button('tower.fleets.stop.againAsk')).toBeUndefined();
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
    expect(button('tower.fleets.stop.ask')).toBeUndefined();
    expect(button('tower.fleets.stop.againAsk')).toBeUndefined();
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
