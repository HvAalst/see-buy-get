// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { renderToString } from 'preact-render-to-string';
import { clientError } from '../lib/sbg/errors';
import { t } from './i18n';
import { PaymentsToYouButton, PayoutRows, type PayoutRow, type ReadPayouts } from './PaymentsToYou';
import { tap, withText } from './taps';

/*
 * 2026-12-22 — PAYMENTS TO YOU (money slice 2): every payment SeeBuyGet sent a courier, a fleet or a hub, read in their own app.
 * Held to here: each row says its state with its day, the day of work it pays for, the number it went to and its reference; the
 * list is read as the sheet opens and "Show more" reads on from where it stopped; none is said as none; a refusal is said with a
 * way to try again; and no button where the app has nothing to read it with.
 */
const tt = t as never;
const row = (over: Partial<PayoutRow> = {}): PayoutRow => ({ payoutId: 'po_1', amount: 950, currency: 'KES', status: 'settled', at: '2026-12-21T09:00:00Z', day: '2026-12-20', ...over });

describe('the rows', () => {
  it('say each payment as it stands: its state and day, the work it pays for, the number and the reference', () => {
    const html = renderToString(<PayoutRows rows={[row({ to: '254712***678', reference: 'QJK12ABC' }), row({ payoutId: 'po_2', status: 'failed', at: '2026-12-19T10:00:00Z' })]} t={tt} />);
    expect(html).toContain('Paid on ');
    expect(html).toContain('For the work of ');
    expect(html).toContain('To 254712***678');
    expect(html).toContain('Reference: QJK12ABC');
    expect(html).toContain('Did not go through on ');
    expect(html).toContain('It is still owed to you');
    // The failed one has no reference and no number: nothing is said for them.
    expect(html.match(/Reference:/g)).toHaveLength(1);
  });

  it('have words for every state', () => {
    for (const status of ['requested', 'submitted', 'settled', 'failed', 'reversed'] as const) {
      expect(renderToString(<PayoutRows rows={[row({ status })]} t={tt} />)).not.toContain('payouts.state');
    }
  });
});

describe('the sheet', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const mount = async (read: ReadPayouts | null) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => render(<PaymentsToYouButton read={read} />, host));
  };
  const opener = () => withText(host, 'button', t('payouts.open')) as HTMLElement | undefined;
  const page = (items: PayoutRow[], total: number) => ({ data: { items, total }, error: null, status: 200 });

  it('reads the first page as it opens, and "Show more" reads on from where it stopped', async () => {
    const read = vi.fn(async (offset: number) => (offset === 0 ? page([row(), row({ payoutId: 'po_2' })], 3) : page([row({ payoutId: 'po_3', reference: 'LAST-ONE' })], 3)));
    await mount(read);
    await tap(opener());
    expect(read).toHaveBeenCalledWith(0);
    expect(document.body.textContent).toContain(t('payouts.title'));
    expect(document.body.textContent).toContain(t('payouts.shown', { shown: 2, total: 3 }));
    await tap(withText(document.body, 'button', t('payouts.more')));
    expect(read).toHaveBeenLastCalledWith(2);
    expect(document.body.textContent).toContain('Reference: LAST-ONE');
    expect(document.body.textContent).toContain(t('payouts.shown', { shown: 3, total: 3 }));
    expect(withText(document.body, 'button', t('payouts.more'))).toBeUndefined();
  });

  it('says none where none was made, and where the app could not ask', async () => {
    await mount(async () => page([], 0));
    await tap(opener());
    expect(document.body.textContent).toContain(t('payouts.none'));
    await act(async () => render(null, host));
    await mount(async () => ({ data: null, error: null }));
    await tap(opener());
    expect(document.body.textContent).toContain(t('payouts.none'));
  });

  it('says a failure with a way to try again, and reads again on it', async () => {
    let fail = true;
    const read = vi.fn(async () => (fail ? { data: null, error: clientError('NETWORK', 'down'), status: 0 } : page([row({ reference: 'BACK-AGAIN' })], 1)));
    await mount(read);
    await tap(opener());
    expect(document.body.textContent).not.toContain(t('payouts.none'));
    fail = false;
    await tap(withText(document.body, 'button', t('common.retry')));
    expect(read).toHaveBeenCalledTimes(2);
    expect(document.body.textContent).toContain('Reference: BACK-AGAIN');
  });

  it('is not offered where the app has nothing to read it with', async () => {
    await mount(null);
    expect(opener()).toBeUndefined();
  });
});
