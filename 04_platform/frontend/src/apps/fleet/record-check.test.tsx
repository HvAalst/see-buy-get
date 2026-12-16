// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import './english';
import { RecordCheckCard } from './screens/RecordCheckCard';
import type { DriverRow } from './types';

/*
 * 2026-12-16 — A DRIVER'S RECORD CHECK, TICKED BY THEIR OWN OFFICE (E12; the owner: "as per recommendation"). Where the country's law
 * came to ask it after the drivers joined, the Fleet app lists this fleet's drivers whose check is missing, and the office ticks each —
 * asked once more first — as it did at registration.
 */
const driver = (did: string, more: Partial<DriverRow> = {}) => ({ did, displayName: `Driver ${did}`, registry: 'light', status: 'ACTIVE', ...more }) as DriverRow;

describe('a record check missing, in Drivers', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const mount = async (drivers: DriverRow[], check = vi.fn(async () => null)) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => render(<RecordCheckCard drivers={drivers} busy={null} check={check} />, host));
    return check;
  };
  const text = () => host.textContent ?? '';

  it('nothing at all when nobody’s check is missing', async () => {
    await mount([driver('a'), driver('b')]);
    expect(text()).toBe('');
  });

  it('lists those missing, said in words; ticked only after asking once more, with the driver’s name', async () => {
    const check = await mount([driver('a', { recordMissing: true }), driver('b'), driver('c', { recordMissing: true })]);
    expect(text()).toContain(t('fleet.record.title', { count: 2 }));
    expect(text()).toContain('Driver a');
    expect(text()).not.toContain('Driver b');
    expect(host.querySelectorAll('[role="listitem"]')).toHaveLength(2);
    const first = host.querySelectorAll('[role="listitem"]')[0] as HTMLElement;
    await tap(withText(first, 'button', t('fleet.record.check')));
    expect(check).not.toHaveBeenCalled();
    expect(text()).toContain(t('fleet.record.confirm', { name: 'Driver a' }));
    // Not yet: nothing sent.
    await tap(withText(first, 'button', t('fleet.record.notYet')));
    expect(check).not.toHaveBeenCalled();
    await tap(withText(first, 'button', t('fleet.record.check')));
    await tap(withText(first, 'button', t('fleet.record.yes')));
    expect(check).toHaveBeenCalledWith('a', 'Driver a');
  });

  it('a refusal is said under the driver, and the ask stays open', async () => {
    const check = vi.fn(async () => ({ code: 'FORBIDDEN', message: 'This driver is not in your fleet', status: 403 }) as never);
    await mount([driver('a', { recordMissing: true })], check);
    await tap(withText(host, 'button', t('fleet.record.check')));
    await tap(withText(host, 'button', t('fleet.record.yes')));
    expect(text()).toContain(t('fleet.record.confirm', { name: 'Driver a' }));
    expect(withText(host, 'button', t('fleet.record.yes'))).toBeDefined();
  });

  it('the Drivers screen shows the card, and marks the driver in the pool, in words', () => {
    const src = readFileSync(join(__dirname, 'screens', 'DriversScreen.tsx'), 'utf8').replace(/\r\n/g, '\n');
    expect(src).toContain('<RecordCheckCard drivers={state.drivers} busy={state.busy} check={actions.checkRecord} />');
    expect(src).toContain("{d.recordMissing ? <span class=\"row__s row__s--warn\">{t('fleet.record.row')}</span> : null}");
  });
});
