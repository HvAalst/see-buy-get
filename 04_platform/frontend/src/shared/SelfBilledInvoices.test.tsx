// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from './i18n';
import { pastLink, tap, withText } from './taps';
import { monthSaid } from './MonthlyInvoices';
import { SelfBilledCard, SelfBilledInvoices, type SelfBillingView, type SoughtInvoices } from './SelfBilledInvoices';
import { followLink, linkLeadsTo, onLaunch, resetLaunchForTests } from './launch';

/*
 * 2026-12-22 — THE INVOICES WE MAKE FOR A PARTY (self-billing). Held to here: each invoice is listed by its month, number, sum
 * and how VAT stands on it, a test one said so, and opens as its page on a tap; what the invoices carry is shown and changed in
 * place, the server's answer kept and its refusal said; a partner's company record is not changed here; nothing at all for
 * whoever the server refuses, nor where the country makes none and none was made; a list that could not be read says so, with
 * a way to try again; the Partner app's console dress makes the same calls.
 *
 * 2026-12-23 — THE REMINDER IN A MONTH'S LAST DAYS, and what it opens: what is still missing said above the details; its link opens
 * them to fill in, in one tap; saved with no VAT number, nothing is missing any more; a new invoice's link opens that invoice.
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
  const mount = async (first: () => Answer, opts: { look?: 'app' | 'console'; save?: (p: unknown) => Answer; sought?: SoughtInvoices } = {}) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    const api = {
      view: vi.fn(first),
      page: vi.fn(async () => ({ data: '<p>invoice</p>' })),
      save: vi.fn(opts.save ?? (async () => ({ data: {} }))),
    };
    await act(async () => render(<SelfBilledCard api={api as never} look={opts.look} sought={opts.sought} />, host));
    return api;
  };

  it('lists each invoice by its month, number, sum and VAT, a test one said so, and opens it on a tap', async () => {
    const api = await mount(async () => ({ data: view() }));
    const text = host.textContent ?? '';
    expect(text).toContain(t('selfBilled.title'));
    expect(text).toContain(t('selfBilled.lede'));
    expect(text).toContain(monthSaid('2026-10'));
    expect(text).toContain('NL-2026-SB00002');
    // 2026-12-27 — the newest on the page, the ones before it behind a link.
    expect(text).not.toContain('TEST-NL-2026-SB00001');
    expect(text).toContain(t('selfBilled.vat.included'));
    const row = [...host.querySelectorAll('button.row')].find((b) => (b.textContent ?? '').includes('NL-2026-SB00002'));
    await tap(row);
    expect(api.page).toHaveBeenCalledWith('sb_oct');
    expect(document.body.textContent).toContain(t('invoices.titleOf', { number: 'NL-2026-SB00002' }));
    await tap(pastLink(host, t('invoices.earlierOnes')));
    expect(host.textContent).toContain(`${t('invoices.test')} · TEST-NL-2026-SB00001`);
    expect(host.textContent).toContain(t('selfBilled.vat.none'));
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

  const lacking = (missing: Array<'address' | 'vat_number'>) => view({ details: { name: 'Hub Utrecht', editable: true, missing } });
  const noteOf = (missing: Array<'address' | 'vat_number'>) =>
    t('selfBilled.details.missing', { what: missing.map((m) => t(m === 'address' ? 'selfBilled.details.address' : 'selfBilled.details.vatNumber')).join(', ') });
  const submit = () => act(async () => void host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));

  it('says what is still missing; saved with no VAT number, the server’s answer takes the note away', async () => {
    await mount(async () => ({ data: lacking(['address', 'vat_number']) }), { save: async () => ({ data: { name: 'Hub Utrecht', address: 'Kanaalweg 1', editable: true, missing: [] } }) });
    expect(host.textContent).toContain(noteOf(['address', 'vat_number']));
    // The form is not opened by itself: only the reminder's link does.
    expect(host.querySelector('form')).toBeNull();
    await tap(withText(host, 'button', t('selfBilled.details.change')));
    // How somebody with no VAT number says so.
    expect(host.querySelector('form')!.textContent).toContain(t('selfBilled.details.noVat'));
    await submit();
    expect(host.querySelector('form')).toBeNull();
    expect(host.textContent).not.toContain(noteOf(['address', 'vat_number']));
    expect(host.querySelector('.note--warn')).toBeNull();
  });

  it('only the address missing: the VAT number is not asked about; nothing said by an older server, or where the country makes none', async () => {
    await mount(async () => ({ data: lacking(['address']) }), { sought: { what: 'details', seq: 1 } });
    await act(async () => new Promise((r) => setTimeout(r, 0)));
    expect(host.textContent).toContain(noteOf(['address']));
    expect(host.querySelector('form')!.textContent).not.toContain(t('selfBilled.details.noVat'));
    await act(async () => render(null, host));
    host.remove();
    await mount(async () => ({ data: view() }));
    expect(host.querySelector('.note--warn')).toBeNull();
    await act(async () => render(null, host));
    host.remove();
    await mount(async () => ({ data: { ...lacking(['address']), on: false } }));
    expect(host.querySelector('.note--warn')).toBeNull();
  });

  it('the reminder’s link opens the details to fill in, brought into sight; the same link again opens them again', async () => {
    const scrolled: Element[] = [];
    (Element.prototype as unknown as { scrollIntoView: () => void }).scrollIntoView = function (this: Element) {
      scrolled.push(this);
    };
    resetLaunchForTests();
    window.history.replaceState(null, '', '/');
    const asked: string[] = [];
    const client = {
      GET: async (path: string) => (asked.push(path), { data: lacking(['address', 'vat_number']), error: undefined, response: new Response(null, { status: 200 }) }),
    };
    const sbg = { request: (fn: (c: typeof client) => Promise<unknown>) => fn(client) } as never;
    host = document.createElement('div');
    document.body.appendChild(host);
    // The app's own way to its screen, and the card on it.
    const go = vi.fn();
    const stop = onLaunch('go', go);
    await act(async () => render(<SelfBilledInvoices sbg={sbg} kind="hub" id="mdp_1" />, host));
    expect(asked).toHaveLength(1);
    expect(host.querySelector('form')).toBeNull();
    expect(linkLeadsTo('/?go=settings&invoices=details')).toBe('go');
    await act(async () => void followLink('/?go=settings&invoices=details'));
    expect(go).toHaveBeenCalledWith('settings');
    expect(host.querySelector('form')).not.toBeNull();
    expect(scrolled).toContain(host.querySelector('#self-billed-details'));
    await tap(withText(host, 'button', t('common.cancel')));
    expect(host.querySelector('form')).toBeNull();
    await act(async () => void followLink('/?go=settings&invoices=details'));
    expect(host.querySelector('form')).not.toBeNull();
    stop();
    resetLaunchForTests();
  });

  it('a new invoice’s link opens that invoice; one made since the card was read is looked for once more; one that is not there opens nothing', async () => {
    let made = false;
    const late = { ...view().invoices[0], invoiceId: 'sb_nov', number: 'NL-2026-SB00003', month: '2026-11' };
    const api = await mount(async () => {
      const now = view();
      return { data: made ? { ...now, invoices: [late, ...now.invoices] } : ((made = true), now) };
    }, { sought: { what: 'sb_nov', seq: 1 } });
    await act(async () => new Promise((r) => setTimeout(r, 0)));
    expect(api.view).toHaveBeenCalledTimes(2);
    expect(api.page).toHaveBeenCalledTimes(1);
    expect(api.page).toHaveBeenCalledWith('sb_nov');
    expect(host.querySelector('form')).toBeNull();
    await act(async () => render(null, host));
    host.remove();
    const gone = await mount(async () => ({ data: view() }), { sought: { what: 'sb_other', seq: 1 } });
    await act(async () => new Promise((r) => setTimeout(r, 0)));
    expect(gone.view).toHaveBeenCalledTimes(2);
    expect(gone.page).not.toHaveBeenCalled();
    expect(host.textContent).toContain('NL-2026-SB00002');
  });

  it('a partner’s reminder: what its company record lacks is said, with no form to fill in', async () => {
    await mount(async () => ({ data: view({ details: { name: 'Partner BG ООД', editable: false, missing: ['vat_number'] } }) }), { look: 'console', sought: { what: 'details', seq: 1 } });
    expect(host.textContent).toContain(t('selfBilled.details.missingPartner', { what: t('selfBilled.details.vatNumber') }));
    expect(host.querySelector('form')).toBeNull();
  });
});
