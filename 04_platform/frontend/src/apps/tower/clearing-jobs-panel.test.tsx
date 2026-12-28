// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { ClearingJobsPanel, nobodyThere } from './screens/ClearingJobsPanel';

/*
 * 2026-12-28 — CLEARING WORK TRADERS PUT OUT, AS STAFF READ IT: what is out, what was offered, and where nobody works yet to take it —
 * said in words. Nothing on it is done for the trader.
 */
let host: HTMLElement;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
});

const ROW = { jobId: 'cjob_1', code: 'CLR-001', fileCode: 'IMP-001', traderEntityId: 'kudu', traderName: 'Kudu Imports', country: 'KE', way: 'import', place: 'Mombasa', kinds: [], putAt: '2026-12-28T08:00:00Z', until: '2027-01-26', goods: 'Ceramic tiles', state: 'open', told: 0, offers: [] };
const OFFER = { entityId: 'bandari', name: 'Bandari Clearing', amount: 30000, currency: 'KES', at: '2026-12-28T10:00:00Z' };
const draw = async (items: unknown[]) => {
  const client = { api: { clearingJobs: vi.fn(async () => ({ data: { items }, error: null })) } };
  await act(async () => render(<ClearingJobsPanel client={client as never} onOpen={() => undefined} />, host));
  await act(async () => void (await new Promise((r) => setTimeout(r, 10))));
};

describe('clearing work put out, in the console', () => {
  it('says where nobody works yet to take it, and how many such there are', async () => {
    await draw([ROW, { ...ROW, jobId: 'cjob_2', code: 'CLR-002', told: 2, offers: [OFFER] }, { ...ROW, jobId: 'cjob_3', code: 'CLR-003', state: 'taken', takenBy: 'Bandari Clearing', offers: [OFFER] }]);
    expect(host.textContent).toContain(t('tower.clearjobs.alone', { n: 1 }));
    expect(host.textContent).toContain(t('tower.clearjobs.nobody'));
    expect(host.textContent).toContain(t('tower.clearjobs.count', { n: 2 }));
    expect(host.textContent).toContain('Bandari Clearing: ');
    expect(host.textContent).toContain(t('tower.clearjobs.takenBy', { name: 'Bandari Clearing' }));
    expect(host.textContent).toContain('Mombasa, Kenya');
  });

  it('with none it says so', async () => {
    await draw([]);
    expect(host.textContent).toContain(t('tower.clearjobs.none'));
  });

  it('an offer taken back is none; one that stands means somebody is there', () => {
    expect(nobodyThere({ state: 'open', told: 0, offers: [{ ...OFFER, withdrawnAt: '2026-12-28T11:00:00Z' }] })).toBe(true);
    expect(nobodyThere({ state: 'open', told: 0, offers: [OFFER] })).toBe(false);
    expect(nobodyThere({ state: 'ended', told: 0, offers: [] })).toBe(false);
  });
});
