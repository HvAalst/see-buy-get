// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../../shared/i18n';
import { tap, withText } from '../../../shared/taps';
import type { StaffReturnRow } from '../../../lib/sbg/personas/buyer-returns';

/*
 * 2026-12-15 — RETURNS BUYERS ASKED FOR, FOR SUPPORT (BuyerReturnsPanel.tsx): where each stands, in its parcel's country; the
 * photos counted, never shown; a parcel opened in the lookup with one tap.
 */
let rows: StaffReturnRow[] = [];
const asks: Array<{ q?: string; limit: number; offset: number; state?: string }> = [];
// The server as ListPageInterceptor answers: a page of the rows (in one state where asked), and how many there are in all.
vi.mock('../../../lib/sbg/personas/buyer-returns', () => ({
  createBuyerReturnsApi: () => ({
    forStaff: async (ask: { q?: string; limit: number; offset: number; state?: string }) => {
      asks.push(ask);
      const found = rows.filter((r) => !ask.state || r.state === ask.state);
      return { data: { items: found.slice(ask.offset, ask.offset + ask.limit), total: found.length } };
    },
  }),
}));

const { BuyerReturnsPanel } = await import('./BuyerReturnsPanel');
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
let root: HTMLDivElement;
const opened: string[] = [];
const draw = async () => {
  root = document.createElement('div');
  document.body.appendChild(root);
  await act(async () => render(<BuyerReturnsPanel client={{ client: { sbg: {} } } as never} onOpen={(id) => opened.push(id)} />, root));
  await settle();
};
afterEach(() => {
  render(null, root);
  root.remove();
  opened.length = 0;
  asks.length = 0;
});

const row = (over: Partial<StaffReturnRow> = {}): StaffReturnRow => ({
  returnId: 'brt_1',
  parcelId: 'PUD-1',
  country: 'KE',
  storeName: 'Duka',
  state: 'asked',
  paidBy: 'vendor',
  askedAt: '2026-12-10T10:00:00.000Z',
  reason: 'Too small',
  photoCount: 2,
  ...over,
});

describe('returns buyers asked for, for support', () => {
  it('lists each with where it stands, the photos counted and never shown', async () => {
    rows = [row()];
    await draw();
    expect(root.textContent).toContain(t('tower.buyerReturns.title'));
    expect(root.textContent).toContain(t('tower.buyerReturns.state.asked'));
    expect(root.textContent).toContain(t('tower.buyerReturns.photos', { n: 2 }));
    expect(root.textContent).toContain('Too small');
    expect(root.querySelector('img')).toBeNull();
  });

  it('opens the parcel, and the one carrying it back, with one tap each', async () => {
    rows = [row({ state: 'handed_in', returnParcelId: 'PUD-BACK', handedInAt: '2026-12-12T10:00:00.000Z' })];
    await draw();
    await tap(withText(root, 'button', t('tower.buyerReturns.open', { parcel: 'PUD-1' })));
    await tap(withText(root, 'button', t('tower.buyerReturns.open', { parcel: 'PUD-BACK' })));
    expect(opened).toEqual(['PUD-1', 'PUD-BACK']);
  });

  it('asks the server a page at a time, and counts those waiting for their store by the server’s own count', async () => {
    rows = [...Array.from({ length: 23 }, (_, i) => row({ returnId: `brt_${i}`, parcelId: `PUD-${i}`, state: i < 3 ? 'asked' : 'declined' }))];
    await draw();
    // A page of twenty, never the whole list; and the count of those asked, read with one row.
    expect(asks).toContainEqual(expect.objectContaining({ limit: 20, offset: 0 }));
    expect(asks).toContainEqual(expect.objectContaining({ state: 'asked', limit: 1 }));
    expect(root.querySelectorAll('li').length).toBe(20);
    expect(root.textContent).toContain(t('tower.buyerReturns.waiting', { n: 3 }));
  });

  it('says so when no buyer has asked', async () => {
    rows = [];
    await draw();
    expect(root.textContent).toContain(t('tower.buyerReturns.none'));
  });
});
