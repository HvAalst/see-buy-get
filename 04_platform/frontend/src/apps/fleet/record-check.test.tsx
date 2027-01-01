// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { formatDate, t } from '../../shared/i18n';
import { followLink, onLaunch, resetLaunchForTests } from '../../shared/launch';
import { useSoughtRecord } from '../../shared/soughtBox';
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
    await act(async () => render(<RecordCheckCard drivers={drivers} sought={null} busy={null} check={check} />, host));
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
    expect(src).toContain('<RecordCheckCard drivers={state.drivers} sought={sought} busy={state.busy} check={actions.checkRecord} />');
    expect(src).toContain("{d.recordMissing ? <span class=\"row__s row__s--warn\">{t('fleet.record.row')}</span> : null}");
  });
});

/*
 * 2026-12-17 (round 5, V1) — ESCALATED: once a driver's check is past the country's limit, SeeBuyGet staff are told and so is the office,
 * on its bell, naming the driver. One tap on the notice opens Drivers at that driver's line — marked "This one" in words and by its edge,
 * brought into sight — and the line says from when staff know.
 */
describe('a record check escalated to staff', () => {
  let host: HTMLElement;
  const scrolled: Element[] = [];
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    resetLaunchForTests();
    scrolled.length = 0;
  });
  const mount = async (drivers: DriverRow[]) => {
    (Element.prototype as unknown as { scrollIntoView: (this: Element) => void }).scrollIntoView = function (this: Element) {
      scrolled.push(this);
    };
    host = document.createElement('div');
    document.body.appendChild(host);
    const Card = () => <RecordCheckCard drivers={drivers} sought={useSoughtRecord()} busy={null} check={vi.fn(async () => null)} />;
    await act(async () => render(<Card />, host));
  };

  it('the notice opens the driver’s line, marked in words and brought into sight; the line says from when staff know', async () => {
    // The app's navigation listens for the screen: the notice's link leads somewhere here.
    const stop = onLaunch('go', () => undefined);
    await mount([driver('a', { recordMissing: true }), driver('c', { recordMissing: true, recordEscalatedAt: '2026-12-17T08:00:00.000Z' })]);
    const rows = () => [...host.querySelectorAll('[role="listitem"]')] as HTMLElement[];
    expect(rows()[1].textContent).toContain(t('fleet.record.escalated', { date: formatDate('2026-12-17T08:00:00.000Z') }));
    expect(rows()[0].textContent).not.toContain(t('fleet.record.escalated', { date: formatDate('2026-12-17T08:00:00.000Z') }));
    expect(host.textContent).not.toContain(t('common.thisOne'));
    await act(async () => void followLink('/?go=drivers&record=c'));
    await act(async () => undefined);
    const marked = rows().filter((r) => r.getAttribute('aria-current') === 'true');
    expect(marked).toHaveLength(1);
    expect(marked[0].textContent).toContain('Driver c');
    expect(marked[0].textContent).toContain(t('common.thisOne'));
    expect(marked[0].classList.contains('row--sought')).toBe(true);
    expect(scrolled).toContain(marked[0]);
    stop();
  });

  it('the server writes that link, once a driver, when staff are told', () => {
    const src = readFileSync(join(__dirname, '..', '..', '..', '..', 'backend', 'src', 'modules', 'pudo', 'record-declaration.service.ts'), 'utf8');
    expect(src).toContain('link: `/?go=drivers&record=${encodeURIComponent(d.did)}`');
    expect(src).toContain('if (!this.drivers.officeTicks(d) || !d.managerDid || !d.recordAskedAt || d.recordEscalatedAt || !this.drivers.recordMissing(d, now)) continue;');
  });
});
