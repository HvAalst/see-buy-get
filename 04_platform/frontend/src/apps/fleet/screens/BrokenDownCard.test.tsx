// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../../shared/i18n';
import type { SbgClient } from '../../../lib/sbg';
import { BrokenDownCard } from './BrokenDownCard';

/*
 * 2026-12-09 — A HAND-OVER NOT CONFIRMED KEEPS THE VEHICLE IN SIGHT (w4-console gap 2). At the top of the office's Vehicles, a
 * breakdown the server still lists only because a hand-over the office made waits for the badge read at the meeting says so, in
 * words, with the driver named; a hand-over read, or made with the code, says nothing of it.
 */
const AT = '2026-12-09T08:00:00.000Z';
const breakdown = (handovers: Array<Record<string, unknown>>) => ({
  breakdownId: 'brk_1',
  vehicleId: 'veh_1',
  plate: 'KVC 960T',
  cause: 'engine',
  note: 'Head gasket',
  reportedBy: 'Amos K.',
  driverName: 'Amos K.',
  reportedAt: AT,
  aboard: [],
  held: [],
  stillAboard: [],
  handovers,
  status: 'resolved',
});
const handover = (over: Record<string, unknown>) => ({ at: AT, toDriverName: 'Baraka O.', toPlate: 'KVC 961T', loads: ['ORD-1'], proof: 'office', by: 'Amina', ...over });
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));

describe('the broken-down card: a hand-over not confirmed yet', () => {
  let host: HTMLElement;
  const mount = async (list: unknown[]) => {
    const sbg = { request: async () => ({ data: list }) } as unknown as SbgClient;
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<BrokenDownCard sbg={sbg} fleetDid="did:fleet" reload={0} onOpen={() => undefined} />, host);
    });
    await settle();
  };
  afterEach(async () => {
    if (!host) return;
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });

  it('says the hand-over to the named driver is not confirmed yet', async () => {
    await mount([breakdown([handover({ badgeAwaited: true })])]);
    expect(host.textContent).toContain('KVC 960T');
    expect(host.textContent).toContain(t('fleet.brk.cardUnconfirmed', { who: 'Baraka O.' }));
  });

  it('says nothing of it once read, or for a hand-over made with the code', async () => {
    await mount([breakdown([handover({ badgeReadAt: AT }), handover({ at: '2026-12-09T09:00:00.000Z', proof: 'pass', toDriverName: 'Chebet W.' })])]);
    expect(host.textContent).toContain('KVC 960T');
    expect(host.textContent).not.toContain(t('fleet.brk.cardUnconfirmed', { who: 'Baraka O.' }));
    expect(host.textContent).not.toContain(t('fleet.brk.cardUnconfirmed', { who: 'Chebet W.' }));
  });

  // 2026-12-09 (w4-console round 3) — "Broken down or waiting", and a row that has ended says "Ended" in words, never by colour alone.
  it('is titled broken down or waiting; an ended row says "Ended", one still broken down does not', async () => {
    await mount([breakdown([handover({ badgeAwaited: true })]), { ...breakdown([]), breakdownId: 'brk_2', vehicleId: 'veh_2', plate: 'KVC 962T', status: 'open' }]);
    expect(host.textContent).toContain(t('fleet.brk.cardTitle', { n: 2 }));
    const rows = [...host.querySelectorAll('.row')].map((r) => r.textContent ?? '');
    const ended = rows.find((r) => r.includes('KVC 960T'));
    const open = rows.find((r) => r.includes('KVC 962T'));
    expect(ended).toContain(t('fleet.brk.ended'));
    expect(open).toBeDefined();
    expect(open).not.toContain(t('fleet.brk.ended'));
  });
});
