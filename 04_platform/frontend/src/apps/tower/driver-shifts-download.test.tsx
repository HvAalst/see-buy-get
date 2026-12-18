// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap } from '../../shared/taps';
import { DriverShiftsDownload } from './screens/QueuesScreen';
import type { TowerActions } from './useTowerApp';

/*
 * 2026-12-18 — A DRIVER'S SHIFTS, DOWNLOADED FROM THE CONSOLE. On the driver found by their badge, "Download shifts" asks the same
 * export the driver's own Settings does (GET fleet/drivers/:did/shifts/export, open to staff) and saves it as a spreadsheet file;
 * a refusal is said, nothing saved.
 */
describe('Download shifts, on a driver in the console', () => {
  let host: HTMLElement;
  let asked: string[];
  let answer: { data?: unknown; error?: unknown };
  let saved: Array<{ name: string; type: string }>;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    asked = [];
    saved = [];
    answer = { data: 'started,ended\n2026-12-01T06:00:00.000Z,2026-12-01T15:00:00.000Z\n' };
    URL.createObjectURL = vi.fn((b: Blob) => {
      saved.push({ name: '', type: b.type });
      return 'blob:shifts';
    }) as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      saved[saved.length - 1].name = this.download;
    });
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.restoreAllMocks();
  });
  const actions = () =>
    ({
      client: () => ({
        api: {
          driverShiftsExport: async (did: string) => {
            asked.push(did);
            return answer;
          },
        },
      }),
    }) as unknown as TowerActions;
  const button = () => host.querySelector('[data-shifts-download]') as HTMLButtonElement;

  it('asks the driver’s export and saves it as a spreadsheet file under the last of the driver’s id', async () => {
    await act(async () => render(<DriverShiftsDownload did="did:sbg:driver:amos-0001" actions={actions()} />, host));
    expect(button().textContent).toBe(t('tower.drivers.downloadShifts'));
    expect(host.textContent).toContain(t('tower.drivers.downloadShiftsHint'));
    await tap(button());
    expect(asked).toEqual(['did:sbg:driver:amos-0001']);
    expect(saved).toEqual([{ name: 'shifts-mos0001.csv', type: 'text/csv;charset=utf-8' }]);
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it('a refusal said, nothing saved', async () => {
    answer = { error: { code: 'NOT_FOUND', message: 'No such driver' } };
    await act(async () => render(<DriverShiftsDownload did="did:sbg:driver:gone" actions={actions()} />, host));
    await tap(button());
    expect(saved).toEqual([]);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(t('tower.drivers.downloadShiftsFailed'));
  });
});
