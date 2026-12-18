// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import './english';
import { OFFICE, oneDriver, runFleetApp, standInServer, type Reply } from './hookHarness';
import { lastMonthDays } from './logic';
import { EarningsScreen } from './screens/EarningsScreen';
import type { FleetActions, FleetState } from './useFleetApp';

/*
 * 2026-12-18 — "DOWNLOAD SHIFTS" IN THE FLEET APP, BESIDE THE EARNINGS DOWNLOAD (the owner: "1 to 4 it is"): the office's drivers'
 * shifts for days it picks, the last month to begin with; one plain line says whose duty keeping working-time records is; the sheet
 * closes once the file is saved and stays open where it was not. There even before the fleet has earned anything: shifts come first.
 */
describe('the last month', () => {
  it('the same day a month ago through today, by the calendar, in UTC', () => {
    expect(lastMonthDays(Date.parse('2026-12-18T10:00:00Z'))).toEqual({ from: '2026-11-18', to: '2026-12-18' });
    expect(lastMonthDays(Date.parse('2026-01-05T23:59:00Z'))).toEqual({ from: '2025-12-05', to: '2026-01-05' });
  });
});

describe('the download on the Earnings screen', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const mount = async (exportShifts: (from: string, to: string) => Promise<boolean>, clearError: () => void = () => undefined) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    const state = {
      manager: { did: 'did:glos:kilima' }, drivers: [], busy: null, error: null, dashboard: null,
      earnQuery: { q: '', status: '', paid: '', driver: '', from: '', to: '', sort: 'newest', offset: 0 }, earnSummary: null, earnRows: [], earnTotal: 0, earnState: 'ready',
    } as unknown as FleetState;
    const actions = {
      go: () => undefined, queryEarnings: () => undefined, exportEarnings: async () => undefined, partnerOwed: async () => ({ data: null, error: null }), exportShifts, clearError,
    } as unknown as FleetActions;
    await act(async () => render(<EarningsScreen state={state} actions={actions} />, host));
  };
  const opener = () => withText(host, 'button', t('fleet.shifts.open')) as HTMLElement | undefined;
  const download = () => withText(document.body, 'button', t('fleet.shifts.download')) as HTMLButtonElement | undefined;
  const dateOf = (id: string) => document.body.querySelector(`#${id}`) as HTMLInputElement;

  it('is there with nothing earned yet, and opens on the last month with the line on whose duty the records are', async () => {
    await mount(vi.fn(async () => true));
    expect(withText(host, 'button', t('fleet.earn.exportAll', { count: 0 }))).toBeUndefined();
    expect(opener()).toBeDefined();
    expect(download()).toBeUndefined();
    await tap(opener());
    expect(document.body.querySelector('[data-shifts-duty]')?.textContent).toBe(t('fleet.shifts.duty'));
    const month = lastMonthDays();
    expect(dateOf('s-from').value).toBe(month.from);
    expect(dateOf('s-to').value).toBe(month.to);
  });

  it('downloads the days shown and closes once the file is saved', async () => {
    const exportShifts = vi.fn(async () => true);
    await mount(exportShifts);
    await tap(opener());
    await tap(download());
    const month = lastMonthDays();
    expect(exportShifts).toHaveBeenCalledWith(month.from, month.to);
    expect(document.body.querySelector('[data-shifts-duty]')).toBeNull();
  });

  it('stays open where the file was not saved', async () => {
    const exportShifts = vi.fn(async () => false);
    await mount(exportShifts);
    await tap(opener());
    await tap(download());
    expect(exportShifts).toHaveBeenCalledTimes(1);
    expect(document.body.querySelector('[data-shifts-duty]')).not.toBeNull();
  });

  it('a last day before the first is said, and nothing is asked', async () => {
    const exportShifts = vi.fn(async () => true);
    await mount(exportShifts);
    await tap(opener());
    const to = dateOf('s-to');
    await act(async () => {
      to.value = '2000-01-01';
      to.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(withText(document.body, 'p', t('fleet.shifts.toBeforeFrom'))).toBeDefined();
    expect(download()!.disabled).toBe(true);
    await tap(download());
    expect(exportShifts).not.toHaveBeenCalled();
  });

  it('opening the sheet clears an earlier refusal, so the sheet never says one that is not its own', async () => {
    const clearError = vi.fn();
    await mount(vi.fn(async () => true), clearError);
    await tap(opener());
    expect(clearError).toHaveBeenCalledTimes(1);
  });
});

describe('the download, run in the Fleet app’s own hook', () => {
  let app: Awaited<ReturnType<typeof runFleetApp>> | null = null;
  afterEach(async () => {
    await app?.stop();
    app = null;
    localStorage.clear();
  });

  it('a refused download is said; the sheet opened again starts with no refusal', async () => {
    const refusedDays: Reply = { error: { code: 'INVALID_INPUT', status: 400, title: 'Refused', detail: 'The last day comes on or after the first', retryable: false } as unknown as Reply['error'] };
    const server = standInServer(oneDriver({ shiftsExport: refusedDays }));
    app = await runFleetApp(server);
    let saved: unknown = 'not answered';
    await app.act(async (a) => void (saved = await a.exportShifts('2026-12-10', '2026-12-01')));
    expect(saved).toBe(false);
    expect(server.called('shiftsExport')).toEqual([[OFFICE, { from: '2026-12-10', to: '2026-12-01' }]]);
    expect(app.state.error).toMatchObject({ code: 'INVALID_INPUT' });
    expect(app.state.busy).toBeNull();
    await app.act((a) => a.clearError());
    expect(app.state.error).toBeNull();
  });
});
