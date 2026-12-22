// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from './i18n';
import { tap, withText } from './taps';
import { monthSaid } from './MonthlyInvoices';
import { SelfBilledCard, type SelfBillingView } from './SelfBilledInvoices';

/*
 * 2026-12-22 — THE INVOICES WE MAKE FOR A PARTY (self-billing). Held to here: each invoice is listed by its month, number, sum
 * and how VAT stands on it, a test one said so, and opens as its page on a tap; what the invoices carry is shown and changed in
 * place, the server's answer kept and its refusal said; a partner's company record is not changed here; nothing at all for
 * whoever the server refuses, nor where the country makes none and none was made; a list that could not be read says so, with
 * a way to try again; the Partner app's console dress makes the same calls.
 */
const view = (over: Partial<SelfBillingView> = {}): SelfBillingView => ({
  on: true,
  details: { name: 'Hub Utrecht', address: 'Kanaalweg 1, Utrecht', editable: true },
  invoices: [
    { invoiceId: 'sb_oct', number: 'NL-2026-SB00002', test: false, month: '2026-10', issuedAt: '2026-11-01T00:00:00Z', currency: 'EUR', gross: 3.63, vat: 'included' },
    { invoiceId: 'sb_sep', number: 'TEST-NL-2026-SB00001', test: true, month: '2026-09', issuedAt: '2026-10-01T00:00:00Z', currency: 'EUR', gross: 1, vat: 'none' },
  ],
  ...over,
});

type Answer = Promise<{ data?: unknown; error?: unknown }>;

describe('the invoices we make for a party', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const mount = async (first: () => Answer, opts: { look?: 'app' | 'console'; save?: (p: unknown) => Answer } = {}) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    const api = {
      view: vi.fn(first),
      page: vi.fn(async () => ({ data: '<p>invoice</p>' })),
      save: vi.fn(opts.save ?? (async () => ({ data: {} }))),
    };
    await act(async () => render(<SelfBilledCard api={api as never} look={opts.look} />, host));
    return api;
  };

  it('lists each invoice by its month, number, sum and VAT, a test one said so, and opens it on a tap', async () => {
    const api = await mount(async () => ({ data: view() }));
    const text = host.textContent ?? '';
    expect(text).toContain(t('selfBilled.title'));
    expect(text).toContain(t('selfBilled.lede'));
    expect(text).toContain(monthSaid('2026-10'));
    expect(text).toContain('NL-2026-SB00002');
    expect(text).toContain(`${t('invoices.test')} · TEST-NL-2026-SB00001`);
    expect(text).toContain(t('selfBilled.vat.included'));
    expect(text).toContain(t('selfBilled.vat.none'));
    const row = [...host.querySelectorAll('button.row')].find((b) => (b.textContent ?? '').includes('NL-2026-SB00002'));
    await tap(row);
    expect(api.page).toHaveBeenCalledWith('sb_oct');
    expect(document.body.textContent).toContain(t('invoices.titleOf', { number: 'NL-2026-SB00002' }));
  });

  it('what the invoices carry: shown, changed in place with the server’s answer kept, and a refusal said', async () => {
    let refuse = true;
    const api = await mount(async () => ({ data: view({ invoices: [] }) }), {
      save: async () => (refuse ? { error: { code: 'VALIDATION_FAILED', status: 400, title: 'x', detail: 'A VAT number is 4 to 20 letters and digits, such as NL123456789B01', retryable: false } } : { data: { name: 'Hub Utrecht B.V.', vatNumber: 'NL001234567B01', editable: true } }),
    });
    expect(host.textContent).toContain(t('selfBilled.noneYet'));
    expect(host.textContent).toContain('Kanaalweg 1, Utrecht');
    expect(host.textContent).toContain(t('selfBilled.details.none'));
    await tap(withText(host, 'button', t('selfBilled.details.change')));
    const input = host.querySelector<HTMLInputElement>('#self-billed-vatNumber')!;
    await act(async () => {
      input.value = 'nl 0012.34567 b01';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(api.save).toHaveBeenLastCalledWith({ name: 'Hub Utrecht', address: 'Kanaalweg 1, Utrecht', vatNumber: 'nl 0012.34567 b01', registrationNumber: '' });
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('4 to 20 letters');
    refuse = false;
    await act(async () => {
      host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(host.querySelector('form')).toBeNull();
    expect(host.textContent).toContain('NL001234567B01');
    expect(host.textContent).toContain('Hub Utrecht B.V.');
  });

  it('nothing for whoever the server refuses, nor where none is made and none was; a list not read says so and reads again', async () => {
    await mount(async () => ({ error: { code: 'FORBIDDEN', status: 403 } }));
    expect(host.innerHTML).toBe('');
    await act(async () => render(null, host));
    host.remove();
    await mount(async () => ({ data: view({ on: false, invoices: [] }) }));
    expect(host.innerHTML).toBe('');
    await act(async () => render(null, host));
    host.remove();
    let fail = true;
    const api = await mount(async () => (fail ? { error: { code: 'NETWORK', status: 0 } } : { data: view() }));
    expect(host.textContent).toContain(t('common.listFailed'));
    fail = false;
    await tap(withText(host, 'button', t('common.retry')));
    expect(api.view).toHaveBeenCalledTimes(2);
    expect(host.textContent).toContain('NL-2026-SB00002');
  });

  it('where the country stopped making them, the ones made before stay, said so', async () => {
    await mount(async () => ({ data: view({ on: false }) }));
    expect(host.textContent).toContain(t('selfBilled.off'));
    expect(host.textContent).toContain('NL-2026-SB00002');
  });

  it('a partner, at its desk: the same list, its company record read only', async () => {
    const api = await mount(async () => ({ data: view({ details: { name: 'Partner BG ООД', vatNumber: 'BG300000001', editable: false } }) }), { look: 'console' });
    expect(host.querySelector('.cons__panel')).not.toBeNull();
    expect(host.textContent).toContain('BG300000001');
    expect(host.textContent).toContain(t('selfBilled.details.partner'));
    expect(withText(host, 'button', t('selfBilled.details.change'))).toBeUndefined();
    await tap([...host.querySelectorAll('button.crow')].find((b) => (b.textContent ?? '').includes('NL-2026-SB00002')));
    expect(api.page).toHaveBeenCalledWith('sb_oct');
  });
});
