import { afterEach, describe, expect, it, vi } from 'vitest';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { formatMoney, t } from '../../shared/i18n';
import { paidWay, printReceipt, receiptHtml, refundLine, taxLine } from './payments';
import { PaymentsSheet } from './screens/PaymentsSheet';
import type { PaymentRow } from './types';

/*
 * 2026-12-22 — WHAT A SENDER PAID, AND ITS RECEIPT (the money audit): a payment says how it was paid, the tax inside it and the
 * money going back; the receipt names who it was paid to, with address and tax number, the date, what for and the total; and a
 * blocked pop-up is said, never a dead button.
 */
const ROW: PaymentRow = {
  parcelId: 'PUD-77',
  trackingKey: 'SBG-7Q2K',
  amount: 7.95,
  currency: 'EUR',
  way: 'counter',
  at: '2026-12-22T10:00:00.000Z',
  status: 'On_Bus',
  tax: 1.38,
  taxLabel: 'BTW',
  taxPct: 21,
  from: 'Bloemenwinkel Utrecht',
  to: 'Tabak Amersfoort',
  seller: { name: 'SeeBuyGet Nederland B.V.', address: 'Stationsplein 1, Utrecht', taxNumber: 'NL001234567B01', country: 'NL' },
};

describe('a payment, in words', () => {
  it('says how it was paid, each way its own words', () => {
    expect(paidWay({ way: 'online' }, t)).toBe(t('send.payments.way.online'));
    expect(paidWay({ way: 'phone' }, t)).toBe(t('send.payments.way.phone'));
    expect(paidWay({ way: 'counter' }, t)).toBe(t('send.payments.way.counter'));
    // 2026-12-26 — where we only match, a sender may have paid the carrier that sold the trip straight.
    expect(paidWay({ way: 'carrier' }, t)).toBe(t('send.payments.way.carrier'));
    expect(new Set((['online', 'phone', 'counter', 'carrier'] as const).map((way) => paidWay({ way }, t))).size).toBe(4);
  });

  it('says the tax inside the total with its name and rate, and nothing with no tax or no name for it', () => {
    expect(taxLine(ROW, t)).toBe(t('send.receipt.taxIncluded', { tax: 'BTW 21%', amount: formatMoney(1.38, 'EUR') }));
    expect(taxLine({ ...ROW, taxPct: undefined }, t)).toContain('BTW:');
    expect(taxLine({ ...ROW, tax: undefined }, t)).toBe('');
    expect(taxLine({ ...ROW, taxLabel: undefined }, t)).toBe('');
  });

  it('tells a refund on its way from one still to follow', () => {
    const at = '2026-12-22T11:00:00.000Z';
    expect(refundLine({ state: 'asked', amount: 7.95, currency: 'EUR', at }, t)).toBe(t('send.payments.refundAsked', { amount: formatMoney(7.95, 'EUR') }));
    expect(refundLine({ state: 'waiting', amount: 7.95, currency: 'EUR', at }, t)).toBe(t('send.payments.refundWaiting', { amount: formatMoney(7.95, 'EUR') }));
  });
});

describe('the receipt', () => {
  it('names who it was paid to, the number, what for, the way between the shops, the total and the tax', () => {
    const html = receiptHtml(ROW, t);
    for (const s of ['SeeBuyGet Nederland B.V.', 'Stationsplein 1, Utrecht', t('send.receipt.taxNumber', { number: 'NL001234567B01' }), 'PUD-77', t('send.receipt.for', { parcel: 'SBG-7Q2K' }), t('send.receipt.route', { from: 'Bloemenwinkel Utrecht', to: 'Tabak Amersfoort' }), formatMoney(7.95, 'EUR'), taxLine(ROW, t), t('send.payments.way.counter')]) {
      expect(html).toContain(s);
    }
    expect(html).not.toContain(t('send.receipt.test'));
  });

  it('says a test payment took no money, and a refund', () => {
    const html = receiptHtml({ ...ROW, way: 'online', test: true, refund: { state: 'asked', amount: 7.95, currency: 'EUR', at: ROW.at } }, t);
    expect(html).toContain(t('send.receipt.test'));
    expect(html).toContain(refundLine({ state: 'asked', amount: 7.95, currency: 'EUR', at: ROW.at }, t));
  });

  it('writes a name as text, never as markup', () => {
    const html = receiptHtml({ ...ROW, from: '<b>x</b>' }, t);
    expect(html).not.toContain('<b>x</b>');
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
  });

  afterEach(() => vi.unstubAllGlobals());

  it('opens on a page of its own and prints; a blocked pop-up answers false', () => {
    const write = vi.fn();
    const print = vi.fn();
    const win = { document: { write, close: vi.fn() }, focus: vi.fn(), print, setTimeout: (fn: () => void) => fn() };
    vi.stubGlobal('open', vi.fn(() => win));
    expect(printReceipt(ROW, t)).toBe(true);
    expect(write.mock.calls[0][0]).toContain('SeeBuyGet Nederland B.V.');
    expect(print).toHaveBeenCalledOnce();
    vi.stubGlobal('open', vi.fn(() => null));
    expect(printReceipt(ROW, t)).toBe(false);
  });
});

describe('Account › Payments', () => {
  it('opens on its loading line, before the list is read', () => {
    const html = renderToString(h(PaymentsSheet, { open: true, onClose: () => undefined, load: () => new Promise<PaymentRow[] | null>(() => undefined) }));
    expect(html).toContain(t('send.payments.title'));
    expect(html).toContain(t('common.loading'));
  });
});
