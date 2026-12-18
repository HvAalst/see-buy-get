// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../i18n';
import { tap } from '../taps';
import { ShiftsDownload } from './ShiftsDownload';

/*
 * 2026-12-18 — "DOWNLOAD MY SHIFTS" IN THE DRIVER APP'S SETTINGS (the owner: "1 to 4 it is"): one tap saves the driver's own shifts as a
 * spreadsheet file, and the row says where it went; a refusal is said under it. Only the Driver app passes it to Settings.
 */
describe('the row in Settings', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const mount = async (download: () => Promise<never | null>) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => render(<ShiftsDownload download={download} />, host));
  };
  const row = () => host.querySelector('[data-shifts-download]') as HTMLElement;

  it('one tap downloads, and the row then says the file was saved', async () => {
    const download = vi.fn(async () => null);
    await mount(download);
    expect(row().textContent).toContain(t('account.shifts.title'));
    expect(row().textContent).toContain(t('account.shifts.sub'));
    await tap(row());
    expect(download).toHaveBeenCalledTimes(1);
    expect(row().textContent).toContain(t('account.shifts.saved'));
    expect(row().textContent).not.toContain(t('account.shifts.sub'));
  });

  it('a refusal is said under the row, and nothing claims a file was saved', async () => {
    const download = vi.fn(async () => ({ code: 'FORBIDDEN', status: 403, title: 'These jobs are not yours to see', detail: 'These jobs are not yours to see', retryable: false }) as never);
    await mount(download);
    await tap(row());
    expect(host.textContent).toContain('These jobs are not yours to see');
    expect(row().textContent).not.toContain(t('account.shifts.saved'));
  });

  it('is the Driver app’s alone: Settings shows it where it is passed, the menu passes it for the Driver app, the Driver app passes its download', () => {
    const sheet = readFileSync(join(__dirname, 'SettingsSheet.tsx'), 'utf8');
    expect(sheet).toContain('{shifts ? <ShiftsDownload download={shifts} /> : null}');
    const menu = readFileSync(join(__dirname, 'AccountMenu.tsx'), 'utf8');
    expect(menu).toContain("shifts={app === 'driver' ? shifts : undefined}");
    const driver = readFileSync(join(__dirname, '..', '..', 'apps', 'driver', 'app.tsx'), 'utf8');
    expect(driver).toContain('shifts={actions.downloadShifts}');
    const hook = readFileSync(join(__dirname, '..', '..', 'apps', 'driver', 'useDriverApp.ts'), 'utf8');
    expect(hook).toContain("triggerDownload('shifts.csv', narrow<string>(r.data));");
  });
});
