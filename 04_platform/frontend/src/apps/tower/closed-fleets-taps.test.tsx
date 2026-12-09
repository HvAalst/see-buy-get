// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { readerLocale, t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { ClosedFleetsHeld, settlementStep, type ClosedFleetHeldRow, type ClosedFleetsApi, type FinalSettlementRow } from './screens/ClosedFleetsHeld';
import { amount } from './queues';

/*
 * 2026-12-09 — THE CLOSED FLEETS STILL OWED, AND THEIR FINAL SETTLEMENT BY HAND, TAPPED THROUGH (w4-fleet). A line counts them and
 * opens the list, read from the server a page at a time; nothing shows where none is owed or the list cannot be read. Proposed only
 * with why, trimmed, under the reader's name; the one who proposed it is never offered Approve; approving says the amount first;
 * a refusal is said with the words kept.
 */
const settlement = (over: Partial<FinalSettlementRow> = {}): FinalSettlementRow => ({
  settlementId: 'fset_1',
  status: 'proposed',
  amount: 12500,
  currency: 'KES',
  reason: 'Closed on 1 December',
  proposedBy: 'Wanjiru Kamau',
  proposedAt: '2026-12-09T08:00:00.000Z',
  mine: false,
  ...over,
});
const row = (over: Partial<ClosedFleetHeldRow> = {}): ClosedFleetHeldRow => ({
  fleetDid: 'did:glos:fleet-kilima',
  company: 'Kilima Logistics',
  country: 'KE',
  amount: 12500,
  currency: 'KES',
  closedSince: '2026-12-01T08:00:00.000Z',
  ...over,
});

describe('which step a closed fleet’s final settlement is at', () => {
  it('is proposed where none is, or the last was declined, refused by the rail, or came back', () => {
    expect(settlementStep(undefined)).toBe('propose');
    expect(settlementStep(settlement({ status: 'declined' }))).toBe('propose');
    expect(settlementStep(settlement({ status: 'approved', payoutStatus: 'failed' }))).toBe('propose');
    expect(settlementStep(settlement({ status: 'approved', payoutStatus: 'reversed' }))).toBe('propose');
  });
  it('is approved by another, never by the one who proposed it; on its way, nothing is offered', () => {
    expect(settlementStep(settlement())).toBe('approve');
    expect(settlementStep(settlement({ mine: true }))).toBe('colleague');
    expect(settlementStep(settlement({ status: 'approved', payoutStatus: 'submitted' }))).toBe('onItsWay');
    expect(settlementStep(settlement({ status: 'approved' }))).toBe('onItsWay');
  });
});

describe('the closed fleets still owed, on the payouts screen', () => {
  let host: HTMLElement;
  let rows: ClosedFleetHeldRow[];
  let api: { [K in keyof ClosedFleetsApi]: ReturnType<typeof vi.fn> };
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    host = document.createElement('div');
    document.body.appendChild(host);
    rows = [row()];
    const ok = (data: unknown) => ({ data, error: null, status: 200 });
    api = {
      closedFleetsHeld: vi.fn(async (ask: { limit: number; offset: number }) => ok({ items: rows.slice(ask.offset, ask.offset + ask.limit), total: rows.length })),
      proposeFinalSettlement: vi.fn(async () => ok({})),
      approveFinalSettlement: vi.fn(async () => ok({})),
      declineFinalSettlement: vi.fn(async () => ok({})),
    };
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.unstubAllGlobals();
  });
  const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 10))));
  const show = async (by = 'Otieno Achieng') => {
    await act(async () => render(<ClosedFleetsHeld api={api as unknown as ClosedFleetsApi} by={by} />, host));
    await settle();
  };
  const page = () => document.body;
  const text = () => page().textContent ?? '';
  const button = (label: string) => withText(page(), 'button', label) as HTMLButtonElement | undefined;
  const typeWhy = async (value: string) => {
    const field = page().querySelector('textarea');
    if (!field) throw new Error('no field to type into');
    await act(async () => {
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const open = async () => {
    await tap(button(t('tower.closedFleets.show')));
    await settle();
  };

  it('shows nothing where no closed fleet is owed, or the list cannot be read', async () => {
    rows = [];
    await show();
    expect(text()).not.toContain(t('tower.closedFleets.show'));
    api.closedFleetsHeld.mockResolvedValue({ data: null, error: { code: 'FORBIDDEN', status: 403, title: 'FORBIDDEN', detail: 'no', retryable: false }, status: 403 });
    rows = [row()];
    await show('Someone');
    expect(text()).not.toContain(t('tower.closedFleets.show'));
  });

  it('counts them on a line, which opens the list a page at a time: the fleet, its country, what it is owed, since when it closed', async () => {
    rows = Array.from({ length: 23 }, (_, i) => row({ fleetDid: `did:glos:fleet-${i}`, company: `Fleet ${String(i).padStart(2, '0')}` }));
    await show();
    expect(text()).toContain(t('tower.closedFleets.count', { n: 23 }));
    expect(api.closedFleetsHeld).toHaveBeenCalledWith({ q: '', limit: 1, offset: 0 });
    await open();
    expect(api.closedFleetsHeld).toHaveBeenCalledWith(expect.objectContaining({ limit: 20, offset: 0 }));
    expect(text()).toContain('Fleet 00');
    expect(text()).not.toContain('Fleet 21'); // on the next page
    expect(text()).toContain(t('tower.closedFleets.owed', { amount: amount(12500, 'KES') }));
    expect(text()).toContain('Kenya'); // the country said in full, never its code
    expect(text()).toContain(t('tower.closedFleets.closedSince', { when: new Date('2026-12-01T08:00:00.000Z').toLocaleString(readerLocale(), { dateStyle: 'medium' }) }));
  });

  it('proposes only with why, trimmed, under the reader’s name; a refusal is said with the words kept', async () => {
    await show();
    await open();
    await tap(button(t('tower.closedFleets.propose')));
    expect(button(t('tower.closedFleets.proposeDo'))?.disabled).toBe(true);
    await typeWhy('   ');
    expect(button(t('tower.closedFleets.proposeDo'))?.disabled).toBe(true);
    api.proposeFinalSettlement.mockResolvedValueOnce({ data: null, error: { code: 'INVALID_STATE', status: 409, title: 'INVALID_STATE', detail: 'No payout destination is on record for Kilima Logistics', retryable: false }, status: 409 });
    await typeWhy('  Closed; last trips  ');
    await tap(button(t('tower.closedFleets.proposeDo')));
    await settle();
    expect(api.proposeFinalSettlement).toHaveBeenCalledWith('did:glos:fleet-kilima', { reason: 'Closed; last trips', by: 'Otieno Achieng' });
    expect(text()).toContain('No payout destination is on record for Kilima Logistics');
    expect((page().querySelector('textarea') as HTMLTextAreaElement).value).toBe('  Closed; last trips  ');
    await tap(button(t('tower.closedFleets.proposeDo')));
    await settle();
    expect(text()).toContain(t('tower.closedFleets.done.proposed', { company: 'Kilima Logistics' }));
  });

  it('never offers Approve to the one who proposed it: they may only take it back, with why', async () => {
    rows = [row({ settlement: settlement({ mine: true }) })];
    await show('Wanjiru Kamau');
    await open();
    expect(button(t('tower.closedFleets.approve'))).toBeUndefined();
    expect(button(t('tower.closedFleets.propose'))).toBeUndefined();
    await tap(button(t('tower.closedFleets.decline')));
    await typeWhy('Wrong week');
    await tap(button(t('tower.closedFleets.declineDo')));
    await settle();
    expect(api.declineFinalSettlement).toHaveBeenCalledWith('did:glos:fleet-kilima', { settlementId: 'fset_1', reason: 'Wrong week', by: 'Wanjiru Kamau' });
  });

  it('is approved by another, saying the amount before it pays', async () => {
    rows = [row({ settlement: settlement() })];
    await show();
    await open();
    expect(text()).toContain('Wanjiru Kamau');
    await tap(button(t('tower.closedFleets.approve')));
    expect(api.approveFinalSettlement).not.toHaveBeenCalled();
    expect(text()).toContain(t('tower.closedFleets.approveNote', { amount: amount(12500, 'KES'), company: 'Kilima Logistics' }));
    await tap(button(t('tower.closedFleets.approveDo', { amount: amount(12500, 'KES') })));
    await settle();
    expect(api.approveFinalSettlement).toHaveBeenCalledWith('did:glos:fleet-kilima', { settlementId: 'fset_1', by: 'Otieno Achieng' });
    expect(text()).toContain(t('tower.closedFleets.done.approved', { company: 'Kilima Logistics' }));
  });

  it('offers nothing while its payment is on its way', async () => {
    rows = [row({ settlement: settlement({ status: 'approved', approvedBy: 'Otieno Achieng', approvedAt: '2026-12-09T09:00:00.000Z', payoutStatus: 'submitted' }) })];
    await show();
    await open();
    for (const key of ['tower.closedFleets.propose', 'tower.closedFleets.approve', 'tower.closedFleets.decline'] as const) expect(button(t(key))).toBeUndefined();
    expect(text()).toContain(t('tower.money.state.submitted'));
  });
});
