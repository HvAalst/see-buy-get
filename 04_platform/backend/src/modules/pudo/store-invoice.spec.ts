import type { BooksService } from '../../foundation/books/books.service';
import { ACCOUNT_CODES } from '../../foundation/books/books.types';
import type { EntityService } from '../../foundation/entity/entity.service';
import type { PaymentHubService } from '../../foundation/payment-hub/payment-hub.service';
import { ruleBookOf, useCountryRuleBook } from './country-checklist';
import type { NotificationService } from './notification.service';
import { senderOf } from './invoice-sender';
import type { ParcelService } from './parcel.service';
import { rateOf, statementOf, totalsOf, whatOf, type StoreInvoiceLine } from './store-invoice';
import { StoreInvoiceService } from './store-invoice.service';
import type { VendorService, VendorSettlement } from './vendor.service';

/*
 * 2026-12-22 — A STORE'S AND A BUSINESS'S MONTHLY INVOICE (the money audit, slice 4). What is held to here: a month that has
 * ended is invoiced once per store and company of ours, never the month still running; its lines are the month's carriage,
 * holding, hub receiving and top-up fees, and money given back as credit lines, each with the tax the books hold for it; a
 * top-up itself and a damage payout are no sale; Kenya is left out (eTIMS invoices each sale); numbers run unbroken per company
 * and year in a series of their own, and test money has its own series again; only the store it is made out to reads it; a
 * business is named by its company record and told in its own app; the statement carries the balance from month to month.
 */
const NL = { entityId: 'ent_nl', name: 'SeeBuyGet Nederland', jurisdiction: 'NL', tax: { ratePct: 0.21, label: 'BTW' }, record: { legalName: 'SeeBuyGet Nederland B.V.', registrationNumber: '90000001', registeredAddress: { line1: 'Herengracht 1', postalCode: '1015 BA', city: 'Amsterdam', country: 'NL' }, taxRegistrations: [{ kind: 'vat', number: 'NL000000001B01' }] } };
const BE = { entityId: 'ent_be', name: 'SeeBuyGet België', jurisdiction: 'BE', tax: { ratePct: 0.21, label: 'BTW' }, taxRegistration: 'BE0123456789', record: { legalName: 'SeeBuyGet België BV', registeredAddress: { line1: 'Meir 1', postalCode: '2000', city: 'Antwerpen', country: 'BE' }, taxRegistrations: [] } };
const BG = { entityId: 'ent_bg', name: 'SeeBuyGet България', jurisdiction: 'BG', tax: { ratePct: 0.2, label: 'ДДС' }, taxRegistration: 'BG200000001', record: { legalName: 'СийБайГет ЕООД', registrationNumber: '200000001', registeredAddress: { line1: 'бул. Витоша 1', postalCode: '1000', city: 'София', country: 'BG' }, taxRegistrations: [] } };
const KE = { entityId: 'ent_ke', name: 'SeeBuyGet Kenya', jurisdiction: 'KE', tax: { ratePct: 0.16, label: 'VAT' } };
const BIZ = { entityId: 'ent_biz', name: 'Bakkerij De Korst', jurisdiction: 'NL', record: { legalName: 'Bakkerij De Korst B.V.', registrationNumber: '81234567', registeredAddress: { line1: 'Markt 4', postalCode: '3511 AA', city: 'Utrecht', country: 'NL' }, taxRegistrations: [{ kind: 'vat', number: 'NL812345678B01' }] } };

const STORE = { vendorId: 'v_store', did: 'did:glos:store', name: 'Fietsen <Utrecht>', address: 'Oudegracht 10, Utrecht', country: 'NL', entityId: 'ent_nl' };
const OTHER = { vendorId: 'v_other', did: 'did:glos:other', name: 'Ander', country: 'NL', entityId: 'ent_nl' };
const GSTORE = { vendorId: 'v_bg', did: 'did:glos:bg', name: 'Магазин Роза', country: 'BG', entityId: 'ent_bg' };
const KSTORE = { vendorId: 'v_ke', did: 'did:glos:ke', name: 'Duka', country: 'KE', entityId: 'ent_ke' };
const BSTORE = { vendorId: 'v_biz', did: 'did:glos:biz-account', name: 'Bakkerij De Korst', country: 'NL', entityId: 'ent_nl', business: { entityId: 'ent_biz', did: 'did:glos:biz' } };

interface Entry { entityId: string; kind: string; taxMinor: number }

function aWorld(rows: VendorSettlement[], entries: Record<string, Entry>, opts: { live?: boolean; nl?: Record<string, unknown> } = {}) {
  const told: Array<{ did: string; title: string; body: string; kind: string }> = [];
  const vendorsById: Record<string, unknown> = { v_store: STORE, v_other: OTHER, v_ke: KSTORE, v_biz: BSTORE, v_bg: GSTORE };
  const companies: Record<string, unknown> = { ent_nl: opts.nl ?? NL, ent_be: BE, ent_ke: KE, ent_biz: BIZ, ent_bg: BG };
  const vendors = {
    everySettlement: () => rows,
    has: (id: string) => id in vendorsById,
    get: (id: string) => {
      if (!(id in vendorsById)) throw new Error('no such store');
      return vendorsById[id];
    },
    settlementsFor: (id: string) => rows.filter((r) => r.vendorId === id).reverse(),
    entityIdOrNone: (v: { entityId?: string }) => v.entityId,
    currencyOf: (v: { entityId?: string }) => (v.entityId === 'ent_ke' ? 'KES' : 'EUR'),
  } as unknown as VendorService;
  const books = {
    entry: (id: string) => {
      const e = entries[id];
      if (!e) return undefined;
      return { entryId: id, entityId: e.entityId, currency: e.entityId === 'ent_ke' ? 'KES' : 'EUR', kind: e.kind, ref: 'r', at: '', lines: [{ accountId: 'rev', amount: -1000 }, { accountId: 'tax', amount: e.taxMinor }] };
    },
    accountById: (id: string) => ({ code: id === 'tax' ? ACCOUNT_CODES.PAYABLE_TAX : ACCOUNT_CODES.REVENUE }),
  } as unknown as BooksService;
  const entities = { find: (id?: string) => (id ? companies[id] : undefined) } as unknown as EntityService;
  const parcels = {
    get: (id: string) => {
      if (id === 'p_gone') throw new Error('gone');
      return { parcelId: id, taxPct: 0.21 };
    },
  } as unknown as ParcelService;
  const hub = { account: () => ({ live: opts.live ?? true }) } as unknown as PaymentHubService;
  const notifications = { notify: async (did: string, n: { title: string; body: string; kind: string }) => void told.push({ did, title: n.title, body: n.body, kind: n.kind }) } as unknown as NotificationService;
  return { svc: new StoreInvoiceService(vendors, books, entities, parcels, hub, notifications), told };
}

let n = 0;
const row = (over: Partial<VendorSettlement>): VendorSettlement => ({ id: `s${++n}`, vendorId: 'v_store', country: 'NL', type: 'BILLING', sign: '-', amount: 12.1, currency: 'EUR', at: '2026-10-05T10:00:00Z', ...over });

const OCTOBER_ROWS = [
  row({ type: 'TOP_UP', sign: '+', amount: 100, entryId: 'e_top', at: '2026-10-01T08:00:00Z' }),
  row({ type: 'TOP_UP_FEE', sign: '-', amount: 1.21, entryId: 'e_top', at: '2026-10-01T08:00:00Z' }),
  row({ type: 'BILLING', sign: '-', amount: 12.1, entryId: 'e_ship', parcelId: 'p_1', at: '2026-10-05T10:00:00Z' }),
  row({ type: 'BILLING', sign: '-', amount: 3.63, entryId: 'e_hold', parcelId: 'p_1', at: '2026-10-09T10:00:00Z' }),
  row({ type: 'REBATE', sign: '+', amount: 2.42, entryId: 'e_reb', parcelId: 'p_1', at: '2026-10-12T10:00:00Z' }),
  row({ type: 'CLAIM', sign: '+', amount: 5, entryId: 'e_claim', parcelId: 'p_1', at: '2026-10-20T10:00:00Z' }),
  row({ type: 'BILLING', sign: '-', amount: 12.1, entryId: 'e_nov', parcelId: 'p_2', at: '2026-11-03T10:00:00Z' }),
];
const OCTOBER_ENTRIES: Record<string, Entry> = {
  e_top: { entityId: 'ent_nl', kind: 'top-up', taxMinor: -21 },
  e_ship: { entityId: 'ent_nl', kind: 'shipping', taxMinor: -210 },
  e_hold: { entityId: 'ent_nl', kind: 'holding', taxMinor: -63 },
  e_reb: { entityId: 'ent_nl', kind: 'rebate', taxMinor: 42 },
  e_claim: { entityId: 'ent_nl', kind: 'claim', taxMinor: 0 },
  e_nov: { entityId: 'ent_nl', kind: 'shipping', taxMinor: -210 },
};

const NOV_15 = Date.parse('2026-11-15T09:00:00Z');

describe('a store’s monthly invoice: the pure parts', () => {
  it('names each line from its row and the books entry: carriage, holding, a hub’s receiving, the top-up fee, money given back', () => {
    expect(whatOf({ type: 'BILLING' }, 'shipping')).toBe('shipment');
    expect(whatOf({ type: 'BILLING' }, 'holding')).toBe('holding');
    expect(whatOf({ type: 'BILLING' }, 'hub-receiving')).toBe('hub_receiving');
    expect(whatOf({ type: 'TOP_UP_FEE' }, 'top-up')).toBe('top_up_fee');
    expect(whatOf({ type: 'REBATE' }, 'rebate')).toBe('rebate');
    expect(whatOf({ type: 'TOP_UP' }, 'top-up')).toBeUndefined();
    expect(whatOf({ type: 'CLAIM' }, 'claim')).toBeUndefined();
  });

  it('a rate that gives back the tax to the cent: the parcel’s own or the company’s, else the figures’ own', () => {
    expect(rateOf(10, 2.1, [0.21])).toBe(0.21);
    expect(rateOf(10, 0.9, [0.21, 0.09])).toBe(0.09);
    expect(rateOf(10, 1.6, [0.21])).toBe(0.16);
    expect(rateOf(-2, -0.42, [0.21])).toBe(0.21);
    expect(rateOf(10, 0, [0.21])).toBe(0);
    // 0.95 × 21% is 0.1995, booked as 0.20: the figures alone would say 21.05%.
    expect(rateOf(0.95, 0.2, [0.21])).toBe(0.21);
    expect(rateOf(0.95, 0.2, [])).toBe(0.2105);
  });

  it('totals: the sums of the lines, and per rate the amount before tax and the tax', () => {
    const lines: StoreInvoiceLine[] = [
      { at: 'a', what: 'shipment', gross: 12.1, tax: 2.1, net: 10, rate: 0.21 },
      { at: 'b', what: 'holding', gross: 1.09, tax: 0.09, net: 1, rate: 0.09 },
      { at: 'c', what: 'rebate', gross: -2.42, tax: -0.42, net: -2, rate: 0.21 },
    ];
    expect(totalsOf(lines)).toEqual({ gross: 10.77, tax: 1.77, net: 9, rates: [{ rate: 0.21, net: 8, tax: 1.68 }, { rate: 0.09, net: 1, tax: 0.09 }] });
  });

  it('the statement: the balance it began with, every movement with the balance after it, and the balance it ended with', () => {
    const st = statementOf(OCTOBER_ROWS.filter((r) => r.vendorId === 'v_store'), '2026-11', 'EUR');
    expect(st.opening).toBe(90.48);
    expect(st.lines).toEqual([{ at: '2026-11-03T10:00:00Z', type: 'BILLING', sign: '-', amount: 12.1, parcelId: 'p_2', balance: 78.38 }]);
    expect(st).toMatchObject({ moneyIn: 0, moneyOut: 12.1, closing: 78.38 });
    const oct = statementOf(OCTOBER_ROWS, '2026-10', 'EUR');
    expect(oct).toMatchObject({ opening: 0, moneyIn: 107.42, moneyOut: 16.94, closing: 90.48 });
    expect(oct.lines).toHaveLength(6);
  });
});

describe('a store’s monthly invoice: made once a month', () => {
  it('a month that has ended, once: its sales and money given back, with the books’ tax; not a top-up, a payout, or the month still running', async () => {
    const w = aWorld(OCTOBER_ROWS, OCTOBER_ENTRIES);
    const [inv, ...more] = await w.svc.issueDue(NOV_15);
    expect(more).toEqual([]);
    expect(inv).toMatchObject({ number: 'NL-2026-S00001', test: false, vendorId: 'v_store', entityId: 'ent_nl', month: '2026-10', currency: 'EUR', taxLabel: 'BTW', gross: 14.52, tax: 2.52, net: 12 });
    expect(inv.lines.map((l) => [l.what, l.gross, l.tax, l.rate])).toEqual([
      ['top_up_fee', 1.21, 0.21, 0.21],
      ['shipment', 12.1, 2.1, 0.21],
      ['holding', 3.63, 0.63, 0.21],
      ['rebate', -2.42, -0.42, 0.21],
    ]);
    expect(inv.rates).toEqual([{ rate: 0.21, net: 12, tax: 2.52 }]);
    expect(inv.seller).toEqual({ name: 'SeeBuyGet Nederland B.V.', registrationNumber: '90000001', vatNumber: 'NL000000001B01', address: 'Herengracht 1, 1015 BA Amsterdam, NL' });
    expect(inv.buyer).toEqual({ name: 'Fietsen <Utrecht>', address: 'Oudegracht 10, Utrecht' });
    expect(w.told).toEqual([expect.objectContaining({ did: 'did:glos:store', kind: 'store_invoice', title: 'Invoice NL-2026-S00001: what you bought in October 2026' })]);
    expect(w.told[0].body).toContain('It is in Books, under Invoices.');
    expect(await w.svc.issueDue(NOV_15 + 3_600_000)).toEqual([]);
    expect(w.svc.listFor('v_store').items).toEqual([expect.objectContaining({ number: 'NL-2026-S00001', month: '2026-10', gross: 14.52, tax: 2.52, lines: 4, seller: 'SeeBuyGet Nederland B.V.' })]);
  });

  it('the page: Dutch and English for a Dutch seller, every figure from the record, paid from the balance; only to its own store', async () => {
    const w = aWorld(OCTOBER_ROWS, OCTOBER_ENTRIES);
    const [inv] = await w.svc.issueDue(NOV_15);
    const page = w.svc.html(inv.invoiceId, 'v_store');
    expect(page).toContain('Factuur / Invoice NL-2026-S00001');
    expect(page).toContain('oktober 2026 / October 2026');
    expect(page).toContain('BTW 21%');
    expect(page).toContain('EUR 14,52');
    expect(page).toContain('Btw-nummer / VAT number: NL000000001B01');
    expect(page).toContain('Voldaan: betaald uit je tegoed bij ons.');
    expect(page).toContain('Fietsen &lt;Utrecht&gt;');
    expect(page).not.toContain('TESTFACTUUR');
    expect(() => w.svc.html(inv.invoiceId, 'v_other')).toThrow(expect.objectContaining({ code: 'NOT_FOUND' }));
    expect(() => w.svc.html('si_nothing', 'v_store')).toThrow();
  });

  it('test money: a test invoice in a series of its own, said so on the page', async () => {
    const w = aWorld(OCTOBER_ROWS, OCTOBER_ENTRIES, { live: false });
    const [inv] = await w.svc.issueDue(NOV_15);
    expect(inv).toMatchObject({ number: 'TEST-NL-2026-S00001', test: true });
    expect(w.svc.html(inv.invoiceId, 'v_store')).toContain('TESTFACTUUR');
    expect(w.told[0].title).toBe('Test invoice TEST-NL-2026-S00001: what you bought in October 2026');
  });

  it('numbers run on per company and year, and each company of ours that sold invoices its own', async () => {
    const rows = [
      row({ entryId: 'a1', at: '2026-09-02T10:00:00Z', parcelId: 'p_a' }),
      row({ entryId: 'a2', at: '2026-10-02T10:00:00Z', parcelId: 'p_b' }),
      row({ entryId: 'b1', at: '2026-10-03T10:00:00Z', parcelId: 'p_c' }),
      row({ entryId: 'o1', vendorId: 'v_other', at: '2026-10-04T10:00:00Z', parcelId: 'p_d' }),
    ];
    const w = aWorld(rows, { a1: { entityId: 'ent_nl', kind: 'shipping', taxMinor: -210 }, a2: { entityId: 'ent_nl', kind: 'shipping', taxMinor: -210 }, b1: { entityId: 'ent_be', kind: 'shipping', taxMinor: -210 }, o1: { entityId: 'ent_nl', kind: 'shipping', taxMinor: -210 } });
    const made = await w.svc.issueDue(NOV_15);
    expect(made.map((i) => [i.vendorId, i.month, i.number])).toEqual([
      ['v_other', '2026-10', 'NL-2026-S00001'],
      ['v_store', '2026-09', 'NL-2026-S00002'],
      ['v_store', '2026-10', 'BE-2026-S00001'],
      ['v_store', '2026-10', 'NL-2026-S00003'],
    ]);
    expect(made.find((i) => i.entityId === 'ent_be')?.buyer.name).toBe('Fietsen <Utrecht>');
    expect(w.svc.html(made[2].invoiceId, 'v_store')).toContain('<h1>Factuur / Invoice BE-2026-S00001</h1>');
  });

  it('Kenya is left out: eTIMS gives every sale there its own tax invoice, and the list says so', async () => {
    const rows = [row({ vendorId: 'v_ke', country: 'KE', currency: 'KES', amount: 116, entryId: 'k1', at: '2026-10-02T10:00:00Z', parcelId: 'p_k' })];
    const w = aWorld(rows, { k1: { entityId: 'ent_ke', kind: 'shipping', taxMinor: -1600 } });
    expect(await w.svc.issueDue(NOV_15)).toEqual([]);
    expect(w.svc.listFor('v_ke')).toEqual({ items: [], perSale: true });
    expect(w.svc.listFor('v_store')).toEqual({ items: [] });
  });

  it('money given back alone is a credit invoice: below zero, put back on the balance', async () => {
    const w = aWorld([row({ type: 'REBATE', sign: '+', amount: 2.42, entryId: 'r1', parcelId: 'p_gone', at: '2026-10-12T10:00:00Z' })], { r1: { entityId: 'ent_nl', kind: 'rebate', taxMinor: 42 } });
    const [inv] = await w.svc.issueDue(NOV_15);
    expect(inv).toMatchObject({ gross: -2.42, tax: -0.42, net: -2 });
    expect(inv.lines[0].rate).toBe(0.21);
    const page = w.svc.html(inv.invoiceId, 'v_store');
    expect(page).toContain('Creditfactuur / Credit invoice');
    expect(page).toContain('Teruggezet op je tegoed.');
  });

  it('a business: named by its company record, and told in its own app', async () => {
    const w = aWorld([row({ vendorId: 'v_biz', entryId: 'z1', parcelId: 'p_z', at: '2026-10-02T10:00:00Z' })], { z1: { entityId: 'ent_nl', kind: 'shipping', taxMinor: -210 } });
    const [inv] = await w.svc.issueDue(NOV_15);
    expect(inv.buyer).toEqual({ name: 'Bakkerij De Korst B.V.', registrationNumber: '81234567', vatNumber: 'NL812345678B01', address: 'Markt 4, 3511 AA Utrecht, NL' });
    expect(w.told).toEqual([expect.objectContaining({ did: 'did:glos:biz', kind: 'store_invoice' })]);
    expect(w.told[0].body).toContain('It is in Parcels, under Invoices.');
  });

  it('2026-12-23 — a business with no company record of ours: by what it says about itself; a tax number that is no VAT number is left out', async () => {
    const was = { ...BIZ } as Record<string, unknown>;
    const biz = BIZ as unknown as Record<string, unknown>;
    const make = async () => {
      const w = aWorld([row({ vendorId: 'v_biz', entryId: 'z1', parcelId: 'p_z', at: '2026-10-02T10:00:00Z' })], { z1: { entityId: 'ent_nl', kind: 'shipping', taxMinor: -210 } });
      return (await w.svc.issueDue(NOV_15))[0].buyer;
    };
    try {
      delete biz.record;
      biz.business = { registrationNo: '81234567', taxNo: 'nl 8123.45678 b01', address: 'Markt 4, 3511 AA Utrecht' };
      expect(await make()).toEqual({ name: was.name ?? 'Bakkerij De Korst', registrationNumber: '81234567', vatNumber: 'NL812345678B01', address: 'Markt 4, 3511 AA Utrecht' });
      biz.business = { registrationNo: '81234567', taxNo: '12345' };
      expect(await make()).not.toHaveProperty('vatNumber');
    } finally {
      delete biz.business;
      Object.assign(biz, was);
    }
  });

  it('2026-12-23 — no money in before the address its invoice carries; not in Kenya, not where the country turned it off, not with one', () => {
    const w = aWorld([], {});
    const store = STORE as unknown as { address?: string };
    const had = store.address;
    try {
      delete store.address;
      expect(w.svc.addressNeeded('v_store')).toBe(true);
      expect(() => w.svc.assertAddress('v_store')).toThrow(expect.objectContaining({ code: 'INVOICE_DETAILS_NEEDED', params: { field: 'address' } }));
      useCountryRuleBook(ruleBookOf({ NL: { self_billing: { on: true, detailsFirst: false } } }));
      expect(w.svc.addressNeeded('v_store')).toBe(false);
      // Not making the invoices of those we pay changes nothing for a store that pays us.
      useCountryRuleBook(ruleBookOf({ NL: { self_billing: { on: false } } }));
      expect(w.svc.addressNeeded('v_store')).toBe(true);
      useCountryRuleBook(undefined);
      store.address = 'Hoek 2, Utrecht';
      expect(w.svc.addressNeeded('v_store')).toBe(false);
      expect(() => w.svc.assertAddress('v_store')).not.toThrow();
      expect(w.svc.addressNeeded('v_ke')).toBe(false);
    } finally {
      useCountryRuleBook(undefined);
      if (had === undefined) delete store.address;
      else store.address = had;
    }
  });
});

describe('a month’s statement of account', () => {
  it('this month where none is asked; a month up to this one; refused past it or written otherwise', () => {
    const w = aWorld(OCTOBER_ROWS, OCTOBER_ENTRIES);
    const now = w.svc.statement('v_store', undefined, NOV_15);
    expect(now).toContain('Rekeningoverzicht / Statement of account');
    expect(now).toContain('november 2026 / November 2026');
    expect(now).toContain('EUR 90,48');
    expect(now).toContain('EUR 78,38');
    const oct = w.svc.statement('v_store', '2026-10', NOV_15);
    expect(oct).toContain('Schadevergoeding / Damage payout');
    expect(oct).toContain('Opwaardering / Top-up');
    expect(oct).toContain('geen factuur');
    const empty = w.svc.statement('v_store', '2026-08', NOV_15);
    expect(empty).toContain('Geen bewegingen in deze maand.');
    for (const bad of ['2026-12', '2026-13', '26-10', 'oktober']) expect(() => w.svc.statement('v_store', bad, NOV_15)).toThrow(expect.objectContaining({ code: 'VALIDATION_FAILED' }));
  });
});

describe('who sends the invoice, per country (the owner: "the VAT (BTW) number should be an input field per country")', () => {
  const NO_VAT = { ...NL, record: { ...NL.record, taxRegistrations: [] } };

  it('a real invoice waits for our VAT number: not made, not numbered, counted as waiting; made on the next look once it is in', async () => {
    const nl: Record<string, unknown> = { ...NO_VAT };
    const w = aWorld(OCTOBER_ROWS, OCTOBER_ENTRIES, { nl });
    expect(await w.svc.issueDue(NOV_15)).toEqual([]);
    expect(w.svc.waitingFor('ent_nl')).toBe(1);
    expect(w.told).toEqual([]);
    nl.taxRegistration = 'NL000000001B01';
    const [inv] = await w.svc.issueDue(NOV_15 + 3_600_000);
    expect(inv).toMatchObject({ number: 'NL-2026-S00001', test: false });
    expect(inv.seller.vatNumber).toBe('NL000000001B01');
    expect(w.svc.waitingFor('ent_nl')).toBe(0);
  });

  it('a real invoice waits for our registered address too; a test invoice is made regardless, and says so', async () => {
    const noAddress = { ...NL, record: { ...NL.record, registeredAddress: undefined } };
    const real = aWorld(OCTOBER_ROWS, OCTOBER_ENTRIES, { nl: noAddress });
    expect(await real.svc.issueDue(NOV_15)).toEqual([]);
    expect(real.svc.waitingFor('ent_nl')).toBe(1);
    const test = aWorld(OCTOBER_ROWS, OCTOBER_ENTRIES, { nl: NO_VAT, live: false });
    const [inv] = await test.svc.issueDue(NOV_15);
    expect(inv).toMatchObject({ number: 'TEST-NL-2026-S00001', test: true });
    expect(test.svc.waitingFor('ent_nl')).toBe(0);
  });

  it('with no tax on any line, no VAT number is needed', async () => {
    const w = aWorld([row({ entryId: 'z0', parcelId: 'p_z', at: '2026-10-02T10:00:00Z' })], { z0: { entityId: 'ent_nl', kind: 'shipping', taxMinor: 0 } }, { nl: NO_VAT });
    const [inv] = await w.svc.issueDue(NOV_15);
    expect(inv).toMatchObject({ tax: 0, gross: 12.1 });
    expect(inv.seller.vatNumber).toBeUndefined();
  });

  it('the VAT number the tax is charged under comes first; the trade name heads the invoice, the legal name under it', async () => {
    const nl = { ...NL, taxRegistration: 'NL999999999B01', record: { ...NL.record, tradingName: 'SeeBuyGet' } };
    const w = aWorld(OCTOBER_ROWS, OCTOBER_ENTRIES, { nl });
    const [inv] = await w.svc.issueDue(NOV_15);
    expect(inv.seller).toEqual({ name: 'SeeBuyGet', legalName: 'SeeBuyGet Nederland B.V.', registrationNumber: '90000001', vatNumber: 'NL999999999B01', address: 'Herengracht 1, 1015 BA Amsterdam, NL' });
    const page = w.svc.html(inv.invoiceId, 'v_store');
    expect(page).toContain('<b>SeeBuyGet</b><br>SeeBuyGet Nederland B.V.<br>Herengracht 1');
    expect(page).toContain('NL999999999B01');
    expect(w.svc.statement('v_store', '2026-10', NOV_15)).toContain('<b>SeeBuyGet</b>');
  });

  it('an address with no street or no town is no address: the invoice still waits for it', () => {
    const half = (registeredAddress: Record<string, string>) => senderOf({ ...NL, record: { ...NL.record, registeredAddress } } as never);
    expect(half({ country: 'NL' }).missing).toEqual(['address']);
    expect(half({ line1: 'Herengracht 1', country: 'NL' }).missing).toEqual(['address']);
    expect(half({ city: 'Amsterdam', country: 'NL' }).missing).toEqual(['address']);
    expect(half({ line1: 'Herengracht 1', city: 'Amsterdam', country: 'NL' })).toEqual({ party: expect.objectContaining({ address: 'Herengracht 1, Amsterdam, NL' }), missing: [] });
  });
});

describe('a Bulgarian company’s invoices', () => {
  it('in Bulgarian and English, numbered in ten digits that run on into the new year', async () => {
    const rows = [
      row({ vendorId: 'v_bg', country: 'BG', type: 'BILLING', sign: '-', amount: 12, entryId: 'g_dec', parcelId: 'p_bg1', at: '2026-12-10T10:00:00Z' }),
      row({ vendorId: 'v_bg', country: 'BG', type: 'BILLING', sign: '-', amount: 12, entryId: 'g_jan', parcelId: 'p_bg2', at: '2027-01-10T10:00:00Z' }),
    ];
    const entries: Record<string, Entry> = { g_dec: { entityId: 'ent_bg', kind: 'shipping', taxMinor: -200 }, g_jan: { entityId: 'ent_bg', kind: 'shipping', taxMinor: -200 } };
    const w = aWorld(rows, entries);
    const [dec] = await w.svc.issueDue(Date.parse('2027-01-15T09:00:00Z'));
    const [jan] = await w.svc.issueDue(Date.parse('2027-02-15T09:00:00Z'));
    expect([dec.number, jan.number]).toEqual(['1000000001', '1000000002']);
    const page = w.svc.html(dec.invoiceId, 'v_bg');
    expect(page).toContain('<h1>Фактура / Invoice 1000000001</h1>');
    expect(page).toContain('Получател / To<br><b>Магазин Роза</b>');
    expect(w.svc.statement('v_bg', '2026-12', Date.parse('2027-01-15T09:00:00Z'))).toContain('Извлечение по сметка / Statement of account');
  });
});
