import { describe, expect, it } from 'vitest';
import { asksFor, receivingAsks, startingListFigure, type HubFeeAsk } from './screens/HubFeesFold';

const ask = (mdpId: string, country: string, at: string): HubFeeAsk => ({ mdpId, name: mdpId, country, currency: 'KES', pricePerParcel: 30, passOnFee: 30, asked: { pricePerParcel: 60, at }, ceiling: { sort: 45, passOn: 45, multiple: 1.5 } });

describe('hub fees waiting for approval, on the console (the owner’s D3, 2026-11-12)', () => {
  it('lists the company’s own country’s asks, the oldest first', () => {
    const rows = [ask('b', 'KE', '2026-11-12T10:00:00Z'), ask('x', 'ET', '2026-11-12T07:00:00Z'), ask('a', 'KE', '2026-11-12T08:00:00Z')];
    expect(asksFor(rows, 'KE').map((r) => r.mdpId)).toEqual(['a', 'b']);
    expect(asksFor(rows, undefined).map((r) => r.mdpId)).toEqual(['x', 'a', 'b']);
    expect(asksFor([], 'KE')).toEqual([]);
  });
});

describe('a hub list figure still the network’s starting number (the owner’s weakness 1, 2026-11-12)', () => {
  const row = (key: string, amount: number, own: boolean) => ({ key, amount, own });
  it('warns while either hub figure is the network’s, saying the sort fee’s; nothing once both are the company’s own', () => {
    expect(startingListFigure([row('mdpSortFee', 0.3, false), row('mdpPassOnFee', 0.3, false), row('wholesale', 1.6, false)])).toEqual({ amount: 0.3 });
    expect(startingListFigure([row('mdpSortFee', 30, true), row('mdpPassOnFee', 0.3, false)])).toEqual({ amount: 30 });
    expect(startingListFigure([row('mdpSortFee', 30, true), row('mdpPassOnFee', 25, true), row('wholesale', 1.6, false)])).toBeNull();
    expect(startingListFigure(undefined)).toBeNull();
    // 2026-12-15 — and while a figure for a kind of unit received is still the network's (E3).
    expect(startingListFigure([row('mdpSortFee', 30, true), row('mdpPassOnFee', 25, true), row('mdpReceivePallet', 3, false)])).toEqual({ amount: 30 });
    expect(startingListFigure([row('mdpSortFee', 30, true), row('mdpPassOnFee', 25, true), row('mdpReceivePallet', 300, true)])).toBeNull();
  });
});

describe('receiving fees asked above the ceiling, per kind of unit (E3, 2026-12-15)', () => {
  it('lists each kind asked, in a store’s order, with what it charges now (none where it is free) and its ceiling', () => {
    const a: HubFeeAsk = {
      ...ask('h', 'KE', '2026-12-15T08:00:00Z'),
      receiving: { pallet: 200 },
      asked: { receiving: { sack: 90, pallet: 400 }, at: '2026-12-15T08:00:00Z' },
      ceiling: { sort: 45, passOn: 45, multiple: 1.5, receiving: { pallet: 300, carton: 30, cage: 200, sack: 60 } },
    };
    expect(receivingAsks(a)).toEqual([
      { kind: 'pallet', now: 200, asked: 400, ceiling: 300 },
      { kind: 'sack', now: undefined, asked: 90, ceiling: 60 },
    ]);
    expect(receivingAsks(ask('h', 'KE', '2026-12-15T08:00:00Z'))).toEqual([]);
  });
});
