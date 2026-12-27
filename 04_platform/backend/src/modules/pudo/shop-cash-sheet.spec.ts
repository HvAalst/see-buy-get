import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import type { PudoLedgerEntry } from './pudo.types';
import { cashSheetCsv, cashSheetHtml, cashSheetOf } from './shop-cash-sheet';
import { cashUpOf } from './shop-cash-up';
import { ShopCashUpService } from './shop-cash-up.service';

/**
 * 2026-12-27 — A MONTH OF A SHOP'S COUNTER, FOR ITS BOOKKEEPER ("Build these 4", the second): whose the cash was. What it guards is a shop
 * paying tax on money that is not its own, and a bookkeeper reading two figures for one day.
 */
const SHOP = 'did:sbg:shop-1';
const row = (over: Partial<PudoLedgerEntry>): PudoLedgerEntry =>
  ({ id: `l_${Math.random()}`, type: 'FEE', sign: '-', amount: 5, did: SHOP, reference: 'p1', refType: 'parcel', at: '2026-12-22T10:00:00.000Z', ...over }) as PudoLedgerEntry;

const LEDGER = [
  // A walk-up at the shop's own 5.00, 3.48 of it ours.
  row({ reference: 'w1', amount: 3.48 }),
  // A route's price, all of it ours; and one undone the next day.
  row({ reference: 'p2', amount: 7.5 }),
  row({ reference: 'p3', amount: 4, at: '2026-12-23T09:00:00.000Z' }),
  row({ type: 'REFUND', sign: '+', reference: 'p3', amount: 4, at: '2026-12-23T09:02:00.000Z' }),
  // Paid by QR code: 6.00 onto the balance, 4.20 off it.
  row({ type: 'COUNTER_PAID', sign: '+', reference: 'q1', amount: 6, at: '2026-12-23T12:00:00.000Z' }),
  row({ reference: 'q1', amount: 4.2, at: '2026-12-23T12:00:00.010Z' }),
  // Its work paid, its cash brought in: neither is the counter's.
  row({ type: 'LABOR_PAYOUT', sign: '+', reference: 'p2', amount: 1 }),
  row({ type: 'TOP_UP', sign: '+', refType: 'bank', reference: 'b1', amount: 11, at: '2026-12-23T18:00:00.000Z' }),
  // 23:30 UTC on the 31st is the new year on the shop's clock.
  row({ reference: 'n1', amount: 9, at: '2026-12-31T23:30:00.000Z' }),
  row({ did: 'did:sbg:other', reference: 'o1', amount: 99 }),
];
const PARCELS = [
  { parcelId: 'w1', counterAsked: 5 },
  { parcelId: 'e1', destAgentDid: SHOP, deliveredAt: '2026-12-22T15:00:00.000Z', holdingCash: 2 },
  // A trip a carrier sold, its cash held for it.
  { parcelId: 'c1', originAgentDid: SHOP, acceptedAt: '2026-12-24T10:00:00.000Z', carrier: { paid: 'cash', price: 20 } },
];
const sheet = (month = '2026-12') =>
  cashSheetOf({ shopDid: SHOP, shopName: 'Winkel & Zn', country: 'NL', month, clock: 'Europe/Amsterdam', currency: 'EUR', ledger: LEDGER, parcels: PARCELS as never });

describe('a month of a shop’s counter', () => {
  it('says for each day how much cash came in and went back, and whose it was: ours, a carrier’s, the shop’s own', () => {
    const s = sheet();
    expect(s.days).toEqual([
      { day: '2026-12-22', taken: 14.5, givenBack: 0, forUs: 10.98, forCarriers: 0, own: 3.52, otherwise: 0, otherwiseOwn: 0 },
      { day: '2026-12-23', taken: 4, givenBack: 4, forUs: 0, forCarriers: 0, own: 0, otherwise: 6, otherwiseOwn: 1.8 },
      { day: '2026-12-24', taken: 20, givenBack: 0, forUs: 0, forCarriers: 20, own: 0, otherwise: 0, otherwiseOwn: 0 },
    ]);
    expect(s.total).toEqual({ taken: 38.5, givenBack: 4, forUs: 10.98, forCarriers: 20, own: 3.52, otherwise: 6, otherwiseOwn: 1.8 });
    expect(s.toppedUp).toBe(11);
    // Every cent of the till has an owner.
    for (const d of [...s.days, { day: 'all', ...s.total }]) expect(Math.round((d.forUs + d.forCarriers + d.own) * 100)).toBe(Math.round((d.taken - d.givenBack) * 100));
  });

  it('agrees with the cash-up of each of its days', () => {
    for (const d of sheet().days) {
      const up = cashUpOf({ shopDid: SHOP, day: d.day, today: '2026-12-31', clock: 'Europe/Amsterdam', currency: 'EUR', ledger: LEDGER, parcels: PARCELS as never, acts: [], reader: { owner: true } });
      expect([up.taken + up.extraDays, up.givenBack, up.topUp?.left ?? 0]).toEqual([d.taken, d.givenBack, d.forUs]);
    }
  });

  it('a month is read on the shop’s clock, and a month with nothing in it says so', () => {
    expect(sheet('2027-01').days).toEqual([expect.objectContaining({ day: '2027-01-01', taken: 9 })]);
    const empty = sheet('2026-11');
    expect(empty).toMatchObject({ days: [], toppedUp: 0, total: { taken: 0 } });
    expect(cashSheetHtml(empty, '2026-12-27').match(/<tr>/g)).toHaveLength(2);
  });

  it('as a page: the shop’s name made safe, a carrier’s column only where one was, and the total last', () => {
    const page = cashSheetHtml(sheet(), '2026-12-27');
    expect(page).toContain('Winkel &amp; Zn');
    expect(page).toContain('10.98'.replace('.', ','));
    expect((page.match(/<th/g) ?? []).length - 1).toBe(8);
    // Eight headings in two languages fit an A4 only if they break their lines (PAPER_STYLE keeps a number column on one).
    expect(page.indexOf('th.n{white-space:normal}')).toBeGreaterThan(page.indexOf('.n{text-align:end;white-space:nowrap}'));
    const plain = cashSheetHtml(cashSheetOf({ shopDid: SHOP, shopName: 'W', country: 'NL', month: '2026-12', clock: 'Europe/Amsterdam', currency: 'EUR', ledger: [row({})], parcels: [] }), '2026-12-27');
    expect((plain.match(/<th/g) ?? []).length - 1).toBe(5);
  });

  it('as a file: every column always, a line for each day', () => {
    const lines = cashSheetCsv(sheet()).trim().split(/\r?\n/);
    expect(lines).toHaveLength(4);
    expect(lines[1]).toContain('2026-12-22');
    // The day, seven figures and the money; a heading with a comma in it stays one column.
    expect(lines.slice(1).map((l) => l.split(',').length)).toEqual([9, 9, 9]);
    expect(lines[0].match(/"[^"]*"|[^,]+/g)).toHaveLength(9);
    expect(lines[1].endsWith('EUR')).toBe(true);
  });
});

describe('who may read it, and how long it is kept', () => {
  const NOW = Date.parse('2026-12-27T12:00:00.000Z');
  let ledger: PudoLedgerEntry[];
  let parcels: unknown[];
  let svc: ShopCashUpService;
  beforeEach(() => {
    ledger = [...LEDGER];
    parcels = [...PARCELS];
    svc = new ShopCashUpService(
      { get: () => ({ did: SHOP, shopName: 'Winkel' }), list: () => [{ did: SHOP, shopName: 'Winkel' }, { did: 'did:sbg:quiet', shopName: 'Quiet' }], countryOf: () => 'NL', clockOf: () => 'Europe/Amsterdam', amountsOf: () => ({ currency: 'EUR' }) } as never,
      { entries: (f?: { did?: string }) => ledger.filter((e) => !f?.did || e.did === f.did) } as never,
      { list: () => parcels } as never,
      {} as never,
    );
    (svc as unknown as { sheets: { clear(): void } }).sheets.clear();
  });
  afterEach(() => svc.onModuleDestroy());
  const owner = { active: true, role: 'agent', did: SHOP } as IntrospectionResult;

  it('the shop itself alone: not our staff, not a person at its counter, and no month that has not begun', () => {
    expect(svc.sheet(owner, undefined, NOW)).toMatchObject({ month: '2026-12', total: { taken: 38.5 } });
    expect(() => svc.sheet({ active: true, role: 'operator', did: 'did:sbg:staff' } as IntrospectionResult, undefined, NOW)).toThrow(/staff of SeeBuyGet/);
    expect(() => svc.sheet({ ...owner, revocationKey: 'shopstaff:m2' } as IntrospectionResult, undefined, NOW)).toThrow(/Sign in as the shop/);
    expect(() => svc.sheet(undefined, undefined, NOW)).toThrow();
    for (const month of ['2027-01', '2026-13', '2026-1', 'x']) expect(() => svc.sheet(owner, month, NOW)).toThrow();
    expect(svc.sheetPage(owner, '2026-12', NOW)).toContain('<table');
    expect(svc.sheetFile(owner, '2026-12', NOW)).toContain('2026-12-22');
  });

  it('a month that is over is kept as it was: its parcels gone from memory later, it still says what the shop asked', () => {
    // On the first the month may still run on a shop's clock; from the second on it is closed, once.
    expect(svc.closeLastMonth(Date.parse('2027-01-01T12:00:00Z'))).toBe(0);
    expect(svc.closeLastMonth(Date.parse('2027-01-02T01:00:00Z'))).toBe(1);
    expect(svc.closeLastMonth(Date.parse('2027-01-02T02:00:00Z'))).toBe(0);
    parcels = [];
    const later = Date.parse('2027-04-01T12:00:00Z');
    expect(svc.sheet(owner, '2026-12', later).total).toEqual(sheet().total);
    // Only the shops with money at their counter in it are kept.
    expect((svc as unknown as { sheets: Map<string, unknown> }).sheets.size).toBe(1);
  });
});
