// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { InvoicingFold, invoicingHint, type InvoicingView } from './screens/InvoicingFold';

/*
 * 2026-12-22 — WHO SENDS A COUNTRY'S INVOICES, ON THE COMPANY'S PAGE (the owner: "the VAT (BTW) number should be an input field
 * per country. Same for the trade name that sends the invoice"). The box says what a real invoice waits for, and how many wait;
 * the VAT number and the trade name are typed and saved here, each by whoever keeps it.
 */
const view = (over: Partial<InvoicingView> = {}): InvoicingView => ({
  applies: true,
  sentAs: 'SeeBuyGet',
  tradingName: 'SeeBuyGet',
  legalName: 'SeeBuyGet Nederland B.V.',
  vatNumber: 'NL123456789B01',
  address: 'Kade 1, Utrecht',
  chargesTax: true,
  missing: [],
  waiting: 0,
  ...over,
});

let host: HTMLElement;
afterEach(() => {
  render(null, host);
  host.remove();
  document.body.innerHTML = '';
});

async function show(v: InvoicingView | null, opts: { mayVat?: boolean; mayName?: boolean; then?: InvoicingView } = {}) {
  host = document.createElement('div');
  document.body.appendChild(host);
  let reads = 0;
  const load = vi.fn(async () => {
    reads += 1;
    const now = reads > 1 && opts.then ? opts.then : v;
    return now ? { data: now } : { error: { code: 'NOT_FOUND' } };
  });
  const saveVat = vi.fn(async () => true);
  const saveName = vi.fn(async () => true);
  await act(async () => {
    render(<InvoicingFold entityId="sbg-nl" load={load as never} saveVat={saveVat} saveName={saveName} mayVat={opts.mayVat ?? true} mayName={opts.mayName ?? true} busy={null} />, host);
  });
  await act(async () => {
    await new Promise((done) => setTimeout(done, 0));
  });
  return { load, saveVat, saveName };
}
const text = () => host.textContent ?? '';
const fieldOf = (key: Parameters<typeof t>[0]) => withText(host, '.cfield__label', t(key))?.closest('label')?.querySelector('input') as HTMLInputElement | null | undefined;
const button = (key: Parameters<typeof t>[0]) => withText(host, 'button', t(key)) as HTMLButtonElement | undefined;
async function typeInto(el: HTMLInputElement | null | undefined, value: string) {
  if (!el) throw new Error('no field to type into');
  await act(async () => {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
async function settle() {
  await act(async () => {
    await new Promise((done) => setTimeout(done, 0));
  });
}

describe('the Invoices box on a country company', () => {
  it('says what a real invoice waits for, and how many wait, open without a tap', async () => {
    await show(view({ vatNumber: undefined, missing: ['vat_number', 'address'], waiting: 2 }));
    expect(host.querySelector('.cerr')?.textContent).toContain(t('tower.invoicing.missing.vat_number'));
    expect(host.querySelector('.cerr')?.textContent).toContain(t('tower.invoicing.missing.address'));
    expect(text()).toContain(t('tower.invoicing.waiting', { n: 2 }));
    expect(fieldOf('tower.invoicing.vat')?.value).toBe('');
    expect(fieldOf('tower.invoicing.tradeName')?.value).toBe('SeeBuyGet');
  });

  it('when nothing is missing, says the name invoices go out under and stays shut until tapped', async () => {
    await show(view());
    expect(host.querySelector('.cfold')?.getAttribute('aria-expanded')).toBe('false');
    expect(text()).toContain(t('tower.invoicing.goesOutAs', { name: 'SeeBuyGet' }));
    expect(fieldOf('tower.invoicing.vat')).toBeUndefined();
    await tap(host.querySelector('.cfold'));
    expect(text()).toContain('SeeBuyGet Nederland B.V.');
    expect(fieldOf('tower.invoicing.vat')?.value).toBe('NL123456789B01');
    expect(host.querySelector('.cerr')).toBeNull();
  });

  it('saves the typed VAT number, trimmed, and reads the box again', async () => {
    const fixed = view();
    const { saveVat, load } = await show(view({ vatNumber: undefined, missing: ['vat_number'], waiting: 1 }), { then: fixed });
    expect(button('tower.invoicing.saveVat')?.disabled).toBe(true);
    await typeInto(fieldOf('tower.invoicing.vat'), '  NL123456789B01 ');
    await tap(button('tower.invoicing.saveVat'));
    await settle();
    expect(saveVat).toHaveBeenCalledWith('NL123456789B01');
    expect(load).toHaveBeenCalledTimes(2);
    expect(host.querySelector('.cerr')).toBeNull();
    expect(text()).toContain(t('tower.invoicing.goesOutAs', { name: 'SeeBuyGet' }));
  });

  it('saves the trade name, and an emptied one clears it', async () => {
    const { saveName } = await show(view({ missing: ['address'] }));
    await typeInto(fieldOf('tower.invoicing.tradeName'), ' ');
    await tap(button('tower.invoicing.saveName'));
    await settle();
    expect(saveName).toHaveBeenCalledWith('');
  });

  it('with no tax charged, says no VAT number is needed', async () => {
    await show(view({ chargesTax: false, vatNumber: undefined, missing: ['address'] }));
    expect(text()).toContain(t('tower.invoicing.vatHintNoTax'));
    expect(text()).not.toContain(t('tower.invoicing.vatHint'));
  });

  it('a reader who does not keep a field sees it, cannot change it, and is told who keeps it', async () => {
    await show(view({ missing: ['address'] }), { mayVat: true, mayName: false });
    expect(fieldOf('tower.invoicing.tradeName')?.disabled).toBe(true);
    expect(button('tower.invoicing.saveName')).toBeUndefined();
    expect(button('tower.invoicing.saveVat')).toBeDefined();
    expect(text()).toContain(t('tower.invoicing.notYours'));
  });

  it('draws nothing for a company that sends no invoices, or when the server could not say', async () => {
    await show(view({ applies: false }));
    expect(host.innerHTML).toBe('');
    render(null, host);
    host.remove();
    await show(null);
    expect(host.innerHTML).toBe('');
  });

  it('the one-line state names what is missing in the reader’s words', () => {
    expect(invoicingHint(view({ missing: ['vat_number'] }), t)).toBe(t('tower.invoicing.waitFor', { what: t('tower.invoicing.missing.vat_number') }));
    expect(invoicingHint(view({ sentAs: 'SBG' }), t)).toBe(t('tower.invoicing.goesOutAs', { name: 'SBG' }));
  });
});
