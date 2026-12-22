import { invoiceHtml, type FeeInvoice } from './fee-invoice.service';
import { counterScope, invoiceNumber } from './invoice-number';
import { lastDayOf, PAPER_WORDS, paperFor, paperLangOf } from './paper-words';
import { statementHtml, storeInvoiceHtml, type StoreInvoice } from './store-invoice';

/*
 * 2026-12-23 — EVERY COUNTRY'S PAPERS IN ITS OWN LANGUAGE AND IN ENGLISH (the owner: "standard wired when a country is
 * switched on, local and english language"), and Bulgaria's invoice numbers of ten digits.
 */
const BG_INVOICE: StoreInvoice = {
  invoiceId: 'si_bg',
  number: '1000000001',
  test: false,
  entityId: 'sbg-bg',
  country: 'BG',
  vendorId: 'v_store',
  month: '2026-10',
  issuedAt: '2026-11-01T01:00:00.000Z',
  currency: 'EUR',
  taxLabel: 'ДДС',
  gross: 1234.56,
  net: 1028.8,
  tax: 205.76,
  rates: [{ rate: 0.2, net: 1028.8, tax: 205.76 }],
  lines: [{ at: '2026-10-12T09:00:00.000Z', what: 'shipment', parcelId: 'P-1', gross: 1234.56, tax: 205.76, net: 1028.8, rate: 0.2 }],
  seller: { name: 'SeeBuyGet', legalName: 'СийБайГет ЕООД', address: 'бул. Витоша 1, 1000 София, BG', registrationNumber: '200000001', vatNumber: 'BG200000001' },
  buyer: { name: 'Магазин Роза', address: 'ул. Шипка 2, 1504 София, BG' },
};

describe('a paper in its country’s language, beside the English', () => {
  it('the country’s main language says it; one the apps do not speak is English alone', () => {
    expect(['NL', 'BG', 'fr', 'KE', 'ET', 'EG', 'DE', 'BE', 'RO', undefined].map(paperLangOf)).toEqual(['nl', 'bg', 'fr', 'sw', 'am', 'ar', 'en', 'nl', 'en', 'en']);
  });

  it('each phrase in the country’s language with the English beside it; written once where the two are the same', () => {
    expect(paperFor('BG').w('invoice')).toBe('Фактура / Invoice');
    expect(paperFor('NL').w('invoice')).toBe('Factuur / Invoice');
    expect(paperFor('DE').w('invoice')).toBe('Invoice');
    expect(paperFor('NL').w('beforeTax')).toBe('Excl.');
    expect(paperFor('BG').period('2026-10')).toMatch(/^октомври 2026.* \/ October 2026$/);
    expect(paperFor('NL').period('2026-10')).toBe('oktober 2026 / October 2026');
  });

  it('every phrase has every language', () => {
    for (const [word, said] of Object.entries(PAPER_WORDS)) {
      for (const lang of ['en', 'nl', 'bg', 'fr', 'sw', 'am', 'ar'] as const) expect({ word, lang, ok: Boolean(said[lang]?.trim()) }).toEqual({ word, lang, ok: true });
    }
  });

  it('Arabic: right to left, with the digits 0 to 9; an amount the country’s way', () => {
    const ar = paperFor('EG');
    expect(ar.htmlAttrs).toBe('lang="ar" dir="rtl"');
    expect(ar.amount(1234.5, 'EGP')).not.toMatch(/[\u0660-\u0669]/);
    expect(ar.amount(1234.5, 'EGP')).toMatch(/1.?234.50/);
    expect(paperFor('NL').amount(1234.5, 'EUR')).toBe('EUR 1.234,50');
    expect(paperFor('DE').htmlAttrs).toBe('lang="en"');
  });

  it('a Bulgarian invoice: in Bulgarian and English, supplier and recipient, its VAT number, and the date of the supply', () => {
    const page = storeInvoiceHtml(BG_INVOICE);
    expect(page).toContain('<html lang="bg">');
    expect(page).toContain('<h1>Фактура / Invoice 1000000001</h1>');
    expect(page).toContain('Доставчик / From<br><b>SeeBuyGet</b><br>СийБайГет ЕООД');
    expect(page).toContain('Получател / To<br><b>Магазин Роза</b>');
    expect(page).toContain('ДДС номер / VAT number: BG200000001');
    expect(page).toContain('ЕИК / Company registration: 200000001');
    expect(page).toContain('Дата на данъчното събитие / Date of supply: 2026-10-31');
    expect(page).toContain('Превоз / Shipment');
    expect(page).toContain('Платено: удържано от салдото Ви при нас. / Paid: taken from your balance with us.');
  });

  it('a statement and a fee invoice speak the same way', () => {
    const st = statementHtml({ month: '2026-10', currency: 'KES', opening: 0, moneyIn: 0, moneyOut: 0, closing: 0, lines: [] }, { name: 'Duka la Amina' }, undefined, 'KE', '2026-11-01');
    expect(st).toContain('Taarifa ya akaunti / Statement of account');
    expect(st).toContain('Hakuna kilichosogea mwezi huu. / Nothing moved this month.');
    const fee = invoiceHtml({ ...BG_INVOICE, payeeId: 'did:x', rate: 0.2, lines: [], seller: BG_INVOICE.seller, buyer: BG_INVOICE.buyer } as unknown as FeeInvoice);
    expect(fee).toContain('ДДС / VAT 20%');
    expect(fee).toContain('Платено: удържано от Mollie от плащанията по-горе.');
  });

  it('a month’s supply is complete on its last day', () => {
    expect([lastDayOf('2026-02'), lastDayOf('2028-02'), lastDayOf('2026-12')]).toEqual(['2026-02-28', '2028-02-29', '2026-12-31']);
  });
});

describe('how a country numbers its invoices', () => {
  it('Bulgaria: ten digits that never start again, a first digit per kind; the test series says TEST', () => {
    expect([invoiceNumber('BG', 2026, 'store', 1, false), invoiceNumber('bg', 2027, 'fee', 12, false), invoiceNumber('BG', 2026, 'self', 3, false)]).toEqual(['1000000001', '2000000012', '3000000003']);
    expect(invoiceNumber('BG', 2026, 'store', 1, true)).toBe('TEST-BG-1000000001');
    expect([counterScope('BG', 2026), counterScope('BG', 2027)]).toEqual(['all', 'all']);
  });

  it('elsewhere: the country, the year and a series per kind, counted again each year', () => {
    expect([invoiceNumber('NL', 2026, 'store', 1, false), invoiceNumber('NL', 2026, 'fee', 2, false), invoiceNumber('NL', 2026, 'self', 3, true)]).toEqual(['NL-2026-S00001', 'NL-2026-00002', 'TEST-NL-2026-SB00003']);
    expect(counterScope('NL', 2027)).toBe('2027');
  });
});
