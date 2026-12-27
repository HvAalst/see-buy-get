// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from './i18n';
import { pastLink, tap, withText } from './taps';
import { MonthlyInvoices, monthSaid, monthsBack, type MonthlyInvoiceList } from './MonthlyInvoices';

/*
 * 2026-12-22 — A STORE'S AND A BUSINESS'S INVOICES AND STATEMENTS (the money audit, slice 4). Held to here: each monthly invoice
 * is listed by its month with its number, its seller and its sum, a test one said so, and opens as its page on a tap; the
 * statement of this month (so far) stands on the page, and the eleven before it behind a link, like every invoice but the newest (2026-12-27); where each sale has its
 * own tax invoice (Kenya) that is said and the statements stay; a list that could not be read says so, with a way to try again;
 * the Business app's console dress makes the same calls.
 */
const NOW = new Date('2026-11-15T09:00:00Z');
const list = (over: Partial<MonthlyInvoiceList> = {}): MonthlyInvoiceList => ({
  items: [
    { invoiceId: 'si_oct', number: 'NL-2026-S00002', test: false, month: '2026-10', issuedAt: '2026-11-01T00:00:00Z', currency: 'EUR', gross: 14.52, tax: 2.52, lines: 4, seller: 'SeeBuyGet Nederland B.V.' },
    { invoiceId: 'si_sep', number: 'TEST-NL-2026-S00001', test: true, month: '2026-09', issuedAt: '2026-10-01T00:00:00Z', currency: 'EUR', gross: 3.63, tax: 0.63, lines: 1, seller: 'SeeBuyGet Nederland B.V.' },
  ],
  ...over,
});

describe('the months', () => {
  it('this month first, then the ones before it, across a new year', () => {
    expect(monthsBack(new Date('2026-01-15T00:00:00Z'), 3)).toEqual(['2026-01', '2025-12', '2025-11']);
    expect(monthsBack(NOW, 12)).toHaveLength(12);
    expect(monthSaid('2026-10')).toMatch(/2026/);
  });
});

describe('the invoices and statements', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const mount = async (load: () => Promise<{ data?: unknown; error?: unknown }>, look: 'app' | 'console' = 'app') => {
    host = document.createElement('div');
    document.body.appendChild(host);
    const page = vi.fn(async () => ({ data: '<p>invoice</p>' }));
    const statement = vi.fn(async () => ({ data: '<p>statement</p>' }));
    await act(async () => render(<MonthlyInvoices load={load} page={page} statement={statement} look={look} now={NOW} />, host));
    return { page, statement };
  };

  it('lists each invoice by its month, number and sum, a test one said so, and opens it on a tap', async () => {
    const { page } = await mount(async () => ({ data: list() }));
    const text = host.textContent ?? '';
    expect(text).toContain(t('invoices.lede'));
    expect(text).toContain(monthSaid('2026-10'));
    expect(text).toContain('NL-2026-S00002');
    expect(text).toContain('SeeBuyGet Nederland B.V.');
    // 2026-12-27 — the newest on the page, the ones before it behind a link with how many.
    expect(text).not.toContain('TEST-NL-2026-S00001');
    expect(pastLink(host, t('invoices.earlierOnes'))?.textContent).toContain('(1)');
    const row = [...host.querySelectorAll('button.row')].find((b) => (b.textContent ?? '').includes('NL-2026-S00002'));
    await tap(row);
    expect(page).toHaveBeenCalledWith('si_oct');
    expect(document.body.textContent).toContain(t('invoices.titleOf', { number: 'NL-2026-S00002' }));
    await tap(pastLink(host, t('invoices.earlierOnes')));
    expect(host.textContent).toContain(`${t('invoices.test')} · TEST-NL-2026-S00001`);
    await tap([...host.querySelectorAll('button.row')].find((b) => (b.textContent ?? '').includes('TEST-NL-2026-S00001')));
    expect(page).toHaveBeenLastCalledWith('si_sep');
  });

  it('the statement of this month so far on the page; the eleven months before it behind a link', async () => {
    const { statement } = await mount(async () => ({ data: list({ items: [] }) }));
    expect(host.textContent).toContain(t('invoices.noneYet'));
    expect(host.textContent).toContain(t('invoices.soFar'));
    await tap(withText(host, 'span', t('invoices.statementOf', { month: monthSaid('2026-11') }))?.closest('button'));
    expect(statement).toHaveBeenLastCalledWith(undefined);
    expect(withText(host, 'span', t('invoices.statementOf', { month: monthSaid('2026-10') }))).toBeUndefined();
    await tap(pastLink(host, t('invoices.earlier')));
    await tap(withText(host, 'span', t('invoices.statementOf', { month: monthSaid('2026-10') }))?.closest('button'));
    expect(statement).toHaveBeenLastCalledWith('2026-10');
    expect(withText(host, 'span', t('invoices.statementOf', { month: monthSaid('2025-12') }))).toBeDefined();
  });

  it('where each sale has its own tax invoice, says so, and the statements stay', async () => {
    await mount(async () => ({ data: { items: [], perSale: true } }));
    expect(host.textContent).toContain(t('invoices.perSale'));
    expect(host.textContent).toContain(t('invoices.soFar'));
  });

  it('a list that could not be read says so, and reads again on its button', async () => {
    const load = vi.fn(async () => ({ error: { code: 'INTERNAL' } }));
    await mount(load);
    expect(host.textContent).toContain(t('common.listFailed'));
    load.mockResolvedValueOnce({ data: list() } as never);
    await tap(withText(host, 'button', t('common.retry')));
    expect(load).toHaveBeenCalledTimes(2);
    expect(host.textContent).toContain('NL-2026-S00002');
  });

  it('the console dress makes the same calls', async () => {
    const { page, statement } = await mount(async () => ({ data: list() }), 'console');
    const row = [...host.querySelectorAll('button.crow')].find((b) => (b.textContent ?? '').includes('NL-2026-S00002'));
    await tap(row);
    expect(page).toHaveBeenCalledWith('si_oct');
    await tap(pastLink(host, t('invoices.earlier')));
    await tap(withText(host, 'button.crow', monthSaid('2026-09')));
    expect(statement).toHaveBeenLastCalledWith('2026-09');
    expect(host.textContent).toContain(t('invoices.statements'));
  });
});
