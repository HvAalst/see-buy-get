import type { Payout } from '../../foundation/payouts/payout.types';
import { payeePayoutsPage, payoutAt, payoutsPageOf } from './payee-payouts';

/** 2026-12-22 — every payment to a payee, as their own app lists it (money slice 2). */
describe('payments to a payee', () => {
  const base = { entityId: 'ent-ke', payeeDid: 'did:hub:1', currency: 'KES', day: '2026-12-20' };
  const p = (id: string, over: Partial<Payout>): Payout => ({ ...base, payoutId: id, amount: 100, status: 'requested', requestedAt: `2026-12-${id.padStart(2, '0')}T06:00:00.000Z`, ...over }) as Payout;
  const stored: Payout[] = [
    p('21', { status: 'settled', settledAt: '2026-12-21T09:00:00.000Z', providerRef: 'QJK12ABC', destination: { numberId: 'n1', masked: '254712***678' }, owed: 'payable.provider' }),
    p('20', { status: 'cancelled', cancelledAt: '2026-12-20T07:00:00.000Z' }),
    p('19', { status: 'failed', failedAt: '2026-12-19T10:00:00.000Z' }),
    p('18', { owed: 'payable.person' }),
    p('17', { owed: 'payable.agent' }),
    p('16', { status: 'submitted', submittedAt: '2026-12-16T08:00:00.000Z', entityId: 'ent-other' }),
    p('15', { status: 'reversed', reversedAt: '2026-12-15T11:00:00.000Z' }),
  ];
  const reader = { list: (f: { entityId?: string; payeeDid?: string }) => stored.filter((x) => (!f.entityId || x.entityId === f.entityId) && (!f.payeeDid || x.payeeDid === f.payeeDid)) };

  it('lists the payments of earnings, newest first, never one stopped before it was sent, nor a refund or a take-out', () => {
    const view = payeePayoutsPage(reader, { payeeDid: 'did:hub:1' }, 0, 20);
    expect(view.items.map((r) => r.payoutId)).toEqual(['21', '19', '16', '15']);
    expect(view.total).toBe(4);
  });

  it('says each one as it stands: when it reached that state, the number it went to, its reference', () => {
    const [paid, failed] = payeePayoutsPage(reader, { payeeDid: 'did:hub:1' }, 0, 2).items;
    expect(paid).toEqual({ payoutId: '21', amount: 100, currency: 'KES', status: 'settled', at: '2026-12-21T09:00:00.000Z', day: '2026-12-20', to: '254712***678', reference: 'QJK12ABC' });
    expect(failed).toEqual({ payoutId: '19', amount: 100, currency: 'KES', status: 'failed', at: '2026-12-19T10:00:00.000Z', day: '2026-12-20' });
  });

  it('narrows to one company of ours where asked, and pages', () => {
    expect(payeePayoutsPage(reader, { payeeDid: 'did:hub:1', entityId: 'ent-ke' }, 0, 20).items.map((r) => r.payoutId)).toEqual(['21', '19', '15']);
    const second = payeePayoutsPage(reader, { payeeDid: 'did:hub:1' }, 2, 2);
    expect(second.items.map((r) => r.payoutId)).toEqual(['16', '15']);
    expect(second.total).toBe(4);
  });

  it('is empty for another payee, and where nothing pays out here', () => {
    expect(payeePayoutsPage(reader, { payeeDid: 'did:hub:2' }, 0, 20)).toEqual({ items: [], total: 0 });
    expect(payeePayoutsPage(undefined, { payeeDid: 'did:hub:1' }, 0, 20)).toEqual({ items: [], total: 0 });
  });

  it('reads the page asked within 1–50, 20 where absent', () => {
    expect(payoutsPageOf(undefined, undefined)).toEqual({ from: 0, size: 20 });
    expect(payoutsPageOf('-5', '500')).toEqual({ from: 0, size: 50 });
    expect(payoutsPageOf('40', '0')).toEqual({ from: 40, size: 20 });
    expect(payoutsPageOf('x', '7')).toEqual({ from: 0, size: 7 });
  });

  it('dates a raised one by when it was raised', () => {
    expect(payoutAt(p('9', {}))).toBe('2026-12-09T06:00:00.000Z');
  });
});
