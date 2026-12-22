import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import type { PudoLedgerEntry } from './pudo.types';
import { cashUpOf, type CashUpAct, type CashUpInput } from './shop-cash-up';
import { ShopCashUpService } from './shop-cash-up.service';

/** 2026-12-22 — the shop's cash-up (shop-cash-up.ts): what the till should hold from a day, per person at the counter. */

const SHOP = 'did:sbg:shop-1';
const row = (over: Partial<PudoLedgerEntry>): PudoLedgerEntry =>
  ({ id: `l_${Math.random()}`, type: 'FEE', sign: '-', amount: 5, did: SHOP, reference: 'p1', refType: 'parcel', at: '2026-12-22T10:00:00.000Z', ...over }) as PudoLedgerEntry;
const act = (over: Partial<CashUpAct>): CashUpAct => ({ at: '2026-12-22T10:00:01.000Z', ref: 'p1', by: 'the owner', staff: false, actKey: 'counterAct.tookIn', ...over });
const base = (over: Partial<CashUpInput>): CashUpInput => ({
  shopDid: SHOP,
  day: '2026-12-22',
  today: '2026-12-22',
  clock: 'Europe/Amsterdam',
  currency: 'EUR',
  ledger: [],
  parcels: [],
  acts: [],
  reader: { owner: true },
  ...over,
});

describe('cashUpOf — the day’s cash at a shop’s counter', () => {
  it('adds cash parcels taken, takes off cash given back, adds extra days paid: what the till should hold', () => {
    const view = cashUpOf(
      base({
        ledger: [
          row({ reference: 'p1', amount: 7.5 }),
          row({ reference: 'p2', amount: 4.25, at: '2026-12-22T11:00:00.000Z' }),
          row({ type: 'REFUND', sign: '+', reference: 'p2', amount: 4.25, at: '2026-12-22T11:03:00.000Z' }),
          // not cash: pay for the work, a top-up — and a row of another shop's
          row({ type: 'LABOR_PAYOUT', sign: '+', reference: 'p1', amount: 1 }),
          row({ type: 'TOP_UP', sign: '+', refType: 'bank', reference: 'b1', amount: 50 }),
          row({ did: 'did:sbg:other', amount: 99 }),
        ],
        parcels: [
          { parcelId: 'p3', destAgentDid: SHOP, deliveredAt: '2026-12-22T15:00:00.000Z', holdingCash: 2 },
          // handed over elsewhere, or with nothing paid in cash: not this till's
          { parcelId: 'p4', destAgentDid: 'did:sbg:other', deliveredAt: '2026-12-22T15:00:00.000Z', holdingCash: 3 },
          { parcelId: 'p5', destAgentDid: SHOP, deliveredAt: '2026-12-22T15:00:00.000Z' },
        ],
      }),
    );
    expect(view).toMatchObject({ taken: 11.75, givenBack: 4.25, extraDays: 2, inTill: 9.5, count: 4, currency: 'EUR', onlyYours: false });
    expect(view.lines.map((l) => [l.kind, l.parcelId])).toEqual([
      ['extra_days', 'p3'],
      ['given_back', 'p2'],
      ['taken', 'p2'],
      ['taken', 'p1'],
    ]);
  });

  it('counts a walk-up the shop priced itself at what the sender was asked, in and back, not at the network’s price', () => {
    const view = cashUpOf(
      base({
        ledger: [row({ reference: 'w1', amount: 3.48 }), row({ type: 'REFUND', sign: '+', reference: 'w1', amount: 3.48, at: '2026-12-22T10:02:00.000Z' }), row({ reference: 'w2', amount: 3.48 })],
        parcels: [
          { parcelId: 'w1', counterAsked: 5 },
          { parcelId: 'w2', counterAsked: 5 },
        ],
      }),
    );
    expect(view).toMatchObject({ taken: 10, givenBack: 5, inTill: 5 });
  });

  it('reads the day on the shop’s clock, not in UTC', () => {
    // 23:30 UTC on the 21st is half past midnight on the 22nd in Amsterdam; 23:30 UTC on the 22nd is the 23rd there.
    const view = cashUpOf(base({ ledger: [row({ reference: 'a', at: '2026-12-21T23:30:00.000Z' }), row({ reference: 'b', at: '2026-12-22T23:30:00.000Z' })] }));
    expect(view.lines.map((l) => l.parcelId)).toEqual(['a']);
  });

  it('puts each line under who did it at the counter: the nearest act of its parcel that moves that money; none, no name', () => {
    const view = cashUpOf(
      base({
        ledger: [
          row({ reference: 'p1', at: '2026-12-22T10:00:00.000Z' }),
          row({ type: 'REFUND', sign: '+', reference: 'p1', at: '2026-12-22T10:03:00.000Z' }),
          row({ reference: 'p2', at: '2026-12-22T12:00:00.000Z' }),
          row({ reference: 'p9', at: '2026-12-22T13:00:00.000Z' }),
          row({ reference: 'p7', at: '2026-12-22T14:00:00.000Z' }),
        ],
        acts: [
          act({ ref: 'p1', at: '2026-12-22T10:00:01.000Z', by: 'Amina', staff: true, memberId: 'm1' }),
          // the undo, by the owner: nearer the refund, and the only act that gives cash back
          act({ ref: 'p1', at: '2026-12-22T10:03:01.000Z', actKey: 'counterAct.voidParcel' }),
          // too far from the money to be the act it came from
          act({ ref: 'p9', at: '2026-12-22T13:30:00.000Z', by: 'Juma', staff: true, memberId: 'm2' }),
          act({ ref: 'p2', at: '2026-12-22T12:00:01.000Z', by: 'Juma', staff: true, memberId: 'm2' }),
          // an undo takes no cash in: never the act a parcel's price came from, however near
          act({ ref: 'p7', at: '2026-12-22T14:00:01.000Z', by: 'Juma', staff: true, memberId: 'm2', actKey: 'counterAct.voidParcel' }),
        ],
      }),
    );
    const by = Object.fromEntries(view.lines.map((l) => [`${l.kind}:${l.parcelId}`, l.owner ? 'owner' : l.name ?? 'nobody']));
    expect(by).toEqual({ 'taken:p1': 'Amina', 'given_back:p1': 'owner', 'taken:p2': 'Juma', 'taken:p9': 'nobody', 'taken:p7': 'nobody' });
    // The owner first, then by name, and lines with no act on record last.
    expect(view.people.map((p) => (p.owner ? 'owner' : p.unknown ? 'nobody' : p.name))).toEqual(['owner', 'Amina', 'Juma', 'nobody']);
    expect(view.people.find((p) => p.owner)).toMatchObject({ givenBack: 5, inTill: -5, you: true });
  });

  it('a person at the counter reads their own lines only, and their own totals', () => {
    const view = cashUpOf(
      base({
        reader: { memberId: 'm1' },
        ledger: [row({ reference: 'p1', amount: 6 }), row({ reference: 'p2', amount: 9 }), row({ reference: 'p3', amount: 4 })],
        acts: [act({ ref: 'p1', by: 'Amina', staff: true, memberId: 'm1' }), act({ ref: 'p2', by: 'Juma', staff: true, memberId: 'm2' }), act({ ref: 'p3' })],
      }),
    );
    expect(view).toMatchObject({ onlyYours: true, taken: 6, inTill: 6, count: 1 });
    expect(view.lines).toEqual([expect.objectContaining({ parcelId: 'p1', name: 'Amina', you: true })]);
    expect(view.people).toEqual([expect.objectContaining({ name: 'Amina', you: true, taken: 6 })]);
  });
});

describe('ShopCashUpService — who may read a shop’s till', () => {
  const NOW = Date.parse('2026-12-22T12:00:00.000Z');
  const make = (seen: { day?: string } = {}) =>
    new ShopCashUpService(
      { get: () => ({ did: SHOP }), clockOf: () => 'Europe/Amsterdam', amountsOf: () => ({ currency: 'EUR' }) } as never,
      { entries: () => [row({ reference: 'p1', amount: 3 })] } as never,
      { list: () => [] } as never,
      { actsAround: (_: string, day: string) => ((seen.day = day), [act({ ref: 'p1', by: 'Amina', staff: true, memberId: 'm1' })]) } as never,
    );
  const owner = { active: true, role: 'agent', did: SHOP } as IntrospectionResult;
  const person = { active: true, role: 'agent', did: SHOP, revocationKey: 'shopstaff:m2', actorName: 'Juma' } as IntrospectionResult;

  it('the owner reads every line of today on the shop’s clock', () => {
    const seen: { day?: string } = {};
    expect(make(seen).cashUp(owner, undefined, NOW)).toMatchObject({ day: '2026-12-22', today: '2026-12-22', onlyYours: false, taken: 3, currency: 'EUR' });
    expect(seen.day).toBe('2026-12-22');
  });

  it('a person at the counter reads their own lines: another’s are not theirs', () => {
    expect(make().cashUp(person, '2026-12-22', NOW)).toMatchObject({ onlyYours: true, count: 0, taken: 0 });
  });

  it('refuses SeeBuyGet’s staff by name, a sign-in not a shop’s, and a day not up to today', () => {
    const svc = make();
    expect(() => svc.cashUp({ active: true, role: 'operator', did: 'did:sbg:staff' } as IntrospectionResult, undefined, NOW)).toThrow(/staff of SeeBuyGet/);
    expect(() => svc.cashUp({ active: true, role: 'consumer', did: 'did:sbg:p' } as IntrospectionResult, undefined, NOW)).toThrow(/Sign in as the shop/);
    expect(() => svc.cashUp(owner, '2026-12-23', NOW)).toThrow();
    expect(() => svc.cashUp(owner, '22-12-2026', NOW)).toThrow();
    expect(() => svc.cashUp(owner, '2026-02-31x', NOW)).toThrow();
  });
});
