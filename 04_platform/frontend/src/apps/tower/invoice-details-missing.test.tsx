// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { DETAILS_PANEL_ID, InvoiceDetailsMissing, remindedWords, type DetailsMissingRow } from './screens/InvoiceDetailsMissing';

/*
 * 2026-12-23 — THE INVOICE DETAILS OF THOSE WE PAY, NOT COMPLETE, on the console's Money screen: who the company shown owes whose
 * invoice would lack something, what, and when it was reminded; another company's are never shown, not even while its own list is
 * read again; nothing missing said so; a list not read says so and is read again; a staff notice's link brings it into sight.
 */
const row = (over: Partial<DetailsMissingRow> = {}): DetailsMissingRow => ({ entityId: 'sbg-nl', country: 'NL', kind: 'hub', payeeId: 'mdp_1', name: 'Hub Utrecht', missing: ['address', 'vat_number'], ...over });
const answer = (data: unknown, error: unknown = null) => async () => ({ data, error, status: error ? 500 : 200 }) as never;

describe('those we pay whose invoice details are not complete', () => {
  let host: HTMLElement;
  let scrolled: Element[];
  beforeEach(() => {
    scrolled = [];
    (Element.prototype as unknown as { scrollIntoView: () => void }).scrollIntoView = function (this: Element) {
      scrolled.push(this);
    };
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const draw = async (el: preact.ComponentChild) => {
    await act(async () => render(el, host));
    await act(async () => new Promise((r) => setTimeout(r, 0)));
  };

  it('says who, what is missing and when it was reminded — of the company shown only', async () => {
    const load = answer([
      row(),
      row({ kind: 'courier', payeeId: 'did:amos', name: 'Amos K.', missing: ['vat_number'], askedAt: '2026-12-27T08:00:00Z', times: 1 }),
      row({ kind: 'partner', payeeId: 'p_1', name: 'Partner NL', missing: ['address'], askedAt: '2026-12-27T08:00:00Z', times: 3 }),
      row({ entityId: 'sbg-bg', country: 'BG', payeeId: 'mdp_9', name: 'Hub Sofia' }),
    ]);
    await draw(<InvoiceDetailsMissing entityId="sbg-nl" load={load} />);
    const rows = [...host.querySelectorAll('tbody tr')].map((r) => r.textContent ?? '');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toContain('Hub Utrecht');
    expect(rows[0]).toContain(`${t('selfBilled.details.address')}, ${t('selfBilled.details.vatNumber')}`);
    expect(rows[0]).toContain(t('tower.money.details.notYet'));
    expect(rows[1]).toContain('Amos K.');
    expect(rows[1]).not.toContain(t('selfBilled.details.address'));
    expect(rows[2]).toContain(t('tower.money.details.kindPartner'));
    expect(rows[2]).toContain('3 months running');
    expect(host.textContent).not.toContain('Hub Sofia');
    // Another company chosen: its own list, and not for a moment the one before.
    await act(async () => render(<InvoiceDetailsMissing entityId="sbg-bg" load={load} />, host));
    expect(host.textContent).not.toContain('Hub Utrecht');
    expect(host.textContent).toContain('Hub Sofia');
  });

  it('a first reminder says its day alone', () => {
    const said = remindedWords(row({ askedAt: '2026-12-27T08:00:00Z', times: 1 }), t);
    expect(said).toContain('27');
    expect(said).not.toContain('running');
  });

  it('nothing missing says so; a list not read says so, and is read again', async () => {
    await draw(<InvoiceDetailsMissing entityId="sbg-nl" load={answer([row({ entityId: 'sbg-bg' })])} />);
    expect(host.textContent).toContain(t('tower.money.details.empty'));
    await act(async () => render(null, host));
    const load = vi.fn().mockImplementationOnce(answer(undefined, { code: 'NETWORK', status: 0 })).mockImplementation(answer([row()]));
    await draw(<InvoiceDetailsMissing entityId="sbg-nl" load={load} />);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(t('common.listFailed'));
    expect(host.textContent).not.toContain(t('tower.money.details.empty'));
    await tap(withText(host, 'button', t('common.retry')));
    await act(async () => new Promise((r) => setTimeout(r, 0)));
    expect(load).toHaveBeenCalledTimes(2);
    expect(host.textContent).toContain('Hub Utrecht');
  });

  it('a notice’s link brings it into sight, read again; one about another company does not', async () => {
    const load = vi.fn(answer([row()]));
    await draw(<InvoiceDetailsMissing entityId="sbg-nl" load={load} sought={{ entityId: 'sbg-bg', seq: 1 }} />);
    expect(scrolled).toEqual([]);
    await draw(<InvoiceDetailsMissing entityId="sbg-nl" load={load} sought={{ entityId: 'sbg-nl', seq: 2 }} />);
    expect(scrolled).toEqual([host.querySelector(`#${DETAILS_PANEL_ID}`)]);
    expect(load).toHaveBeenCalledTimes(2);
  });
});
