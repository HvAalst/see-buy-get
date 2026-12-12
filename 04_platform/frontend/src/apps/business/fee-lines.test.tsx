import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { QUOTE_LINE_KINDS, type QuoteView } from '../../shared/quote';
import { QuotePanel } from '../tower/screens/QuotePanel';
import { FeeLinesForm } from '../tower/screens/FeeLines';
import { ClearanceLines } from './screens/ClearanceParts';

/*
 * 2026-12-11 — THE AGENT'S QUOTATION, LINE BY LINE (the clearing-agent plan, part 5, D5): the agent's own fee apart from what
 * it pays out, each cost paid out with its receipt or "No receipt" beside it — never refused. And beside "Duty paid", whether
 * the duty's receipt is given (W1); by air, the exporter's last line is "On board its flight" (W2).
 */
const quote = (o: Partial<QuoteView> = {}): QuoteView => ({
  quoteId: 'quo_1',
  subject: { kind: 'import', id: 'imp_1@ent_agent@2026-12-01', code: 'IMP-001' },
  issuer: { name: 'Wanjiru Clearing', entityId: 'ent_agent' },
  payer: { name: 'Yukel Trading', entityId: 'ent_importer' },
  amount: 1385,
  currency: 'KES',
  status: 'open',
  history: [{ at: '2026-12-11T08:00:00.000Z', by: 'Wanjiru', what: 'quoted' }],
  createdAt: '2026-12-11T08:00:00.000Z',
  lines: [
    { lineId: 'lin_a', kind: 'agent_fee', amount: 150 },
    { lineId: 'lin_b', kind: 'duty_tax', amount: 1200, receipt: { reference: 'KRA-55', fileName: 'KRA-55.pdf', addedBy: 'Wanjiru Clearing', addedAt: '2026-12-11T09:00:00.000Z' } },
    { lineId: 'lin_c', kind: 'levy', label: 'IDF', amount: 35 },
  ],
  ...o,
});

describe('a quotation, line by line', () => {
  it('has words for every kind of line', () => {
    for (const k of QUOTE_LINE_KINDS) expect(t(`quote.kind.${k}` as never)).not.toMatch(/^quote\./);
    expect(t('quote.event.receipt' as never, { who: 'A' })).not.toMatch(/^quote\./);
  });

  it('shows the split, each line, its receipt — and "No receipt" beside a cost paid out without one, never beside the agent’s own fee', () => {
    const html = renderToString(<QuotePanel quote={quote({ status: 'paid' })} api={null} canChange={false} onChanged={() => undefined} />);
    expect(html).toContain('Line by line');
    expect(html).toMatch(/The agent’s own fee 150 KES · paid out for you 1,235 KES/);
    expect(html).toContain('Duty and taxes');
    expect(html).toContain('A levy of the state: IDF');
    expect(html).toContain('receipt KRA-55');
    expect(html).toContain('KRA-55.pdf');
    expect(html).toContain('Receipt given');
    // Only the levy has none: one "No receipt", and no receipt asked of the agent's own fee.
    expect(html.match(/>No receipt</g)).toHaveLength(1);
    // A reader who is not a party is offered nothing.
    expect(html).not.toContain('Add its receipt');
  });

  // 2026-12-11 (R3) — before the quotation is paid there is nothing to have a receipt for: "No receipt" would read as a reproach.
  it('says "No receipt" only once the quotation is paid', () => {
    const open = renderToString(<QuotePanel quote={quote()} api={null} canChange={false} onChanged={() => undefined} />);
    expect(open).not.toContain('No receipt');
    expect(open).toContain('Receipt given');
  });

  // 2026-12-11 (R2) — the amount printed on a receipt, said beside the line only where it is not the line's own.
  it('says what the receipt says only where it differs from the line', () => {
    const differs = quote();
    differs.lines![1] = { ...differs.lines![1], receipt: { ...differs.lines![1].receipt!, amount: 1180 } };
    expect(renderToString(<QuotePanel quote={differs} api={null} canChange={false} onChanged={() => undefined} />)).toMatch(/Receipt says 1,180 KES/);
    const same = quote();
    same.lines![1] = { ...same.lines![1], receipt: { ...same.lines![1].receipt!, amount: 1200 } };
    expect(renderToString(<QuotePanel quote={same} api={null} canChange={false} onChanged={() => undefined} />)).not.toContain('Receipt says');
  });

  it('offers a party a receipt on each cost paid out, never on the agent’s own fee', () => {
    const html = renderToString(<QuotePanel quote={quote()} api={null} canChange onChanged={() => undefined} />);
    expect(html.match(/Add its receipt/g)).toHaveLength(1);
    expect(html.match(/Add to the receipt/g)).toHaveLength(1);
  });

  it('shows no lines on a quotation of one figure', () => {
    const html = renderToString(<QuotePanel quote={quote({ lines: undefined, amount: 900 })} api={null} canChange onChanged={() => undefined} />);
    expect(html).not.toContain('Line by line');
    expect(html).not.toContain('No receipt');
  });

  it('asks line by line, sums them, and offers no "Remove" for a line with its receipt', () => {
    const lines = [
      { lineId: 'lin_a', kind: 'agent_fee' as const, label: '', amount: '150' },
      { lineId: 'lin_b', kind: 'duty_tax' as const, label: '', amount: '1200', receipted: true },
      { kind: 'other' as const, label: '', amount: '' },
    ];
    const html = renderToString(<FeeLinesForm lines={lines} onChange={() => undefined} currency="KES" />);
    expect(html).toContain('What you ask for, line by line');
    expect(html).toContain('Together: 1,350 KES');
    // Three lines, one receipted: two "Remove".
    expect(html.match(/>Remove</g)).toHaveLength(2);
    expect(html).toContain('Its name<');
    expect(html).toContain('Add a line');
    // One line alone has nothing to remove.
    expect(renderToString(<FeeLinesForm lines={[lines[0]]} onChange={() => undefined} />)).not.toContain('>Remove<');
  });

  // 2026-12-11 (R4) — a quotation sent as one figure opens as the agent's own fee: said, so duty in it is put on a line of its own.
  it('says so when a quotation of one figure opens line by line', () => {
    const one = [{ kind: 'agent_fee' as const, label: '', amount: '900' }];
    expect(renderToString(<FeeLinesForm lines={one} onChange={() => undefined} oneFigure />)).toContain('was sent as one figure');
    expect(renderToString(<FeeLinesForm lines={one} onChange={() => undefined} />)).not.toContain('was sent as one figure');
  });
});

describe('the clearance beside the quotation', () => {
  const paid = { kind: 'duty_paid' as const, who: 'agent' as const, at: '2026-12-10T09:00:00.000Z', by: 'Wanjiru' };
  it('says beside "Duty paid" whether the duty’s receipt is given (W1)', () => {
    expect(renderToString(<ClearanceLines clearance={{ entries: [{ ...paid, receipt: 'none' }] }} />)).toContain('No receipt');
    expect(renderToString(<ClearanceLines clearance={{ entries: [{ ...paid, receipt: 'given' }] }} />)).toContain('Receipt given');
    const plain = renderToString(<ClearanceLines clearance={{ entries: [paid] }} />);
    expect(plain).not.toContain('No receipt');
    expect(plain).not.toContain('Receipt given');
  });

  it('by air, says the exporter’s last line as on board its flight, not on a ship (W2)', () => {
    const loaded = { kind: 'loaded' as const, who: 'trader' as const, at: '2026-12-11T06:00:00.000Z', by: 'Amina' };
    expect(renderToString(<ClearanceLines clearance={{ entries: [loaded] }} byAir />)).toContain('On board its flight');
    expect(renderToString(<ClearanceLines clearance={{ entries: [loaded] }} />)).toContain('Loaded on board');
  });
});
