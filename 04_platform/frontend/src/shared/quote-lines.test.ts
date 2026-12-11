import { describe, expect, it } from 'vitest';
import { draftLinesOf, isDisbursement, lineSplit, linesBlocker, linesBody, linesTotal } from './quote';

/*
 * 2026-12-11 — THE QUOTATION LINE BY LINE (the clearing-agent plan, part 5, D5): the agent's own fee apart from what it pays
 * out; the figure is the lines' sum; a line kept by its id keeps its receipt, and the form offers no "Remove" for it.
 */
describe('a quotation, line by line', () => {
  it('splits the agent\'s own fee from what it pays out, and sums them as the server does', () => {
    const lines = [
      { kind: 'agent_fee' as const, amount: 150.1 },
      { kind: 'duty_tax' as const, amount: 1200.2 },
      { kind: 'levy' as const, amount: 35 },
    ];
    expect(lineSplit(lines)).toEqual({ fee: 150.1, out: 1235.2 });
    expect(isDisbursement('agent_fee')).toBe(false);
    expect(isDisbursement('port_storage')).toBe(true);
    expect(linesTotal([{ kind: 'agent_fee', label: '', amount: '0.1' }, { kind: 'duty_tax', label: '', amount: '0.2' }])).toBe(0.3);
  });

  it('starts from the quotation as it stands, and keeps a receipted line by its id', () => {
    expect(draftLinesOf(null)).toEqual([{ kind: 'agent_fee', label: '', amount: '' }]);
    // Not itemised: the whole figure as the agent's own fee, to split if the agent wants.
    expect(draftLinesOf({ amount: 900 })).toEqual([{ kind: 'agent_fee', label: '', amount: '900' }]);
    const drafts = draftLinesOf({
      amount: 1300,
      lines: [
        { lineId: 'lin_a', kind: 'agent_fee', amount: 100 },
        { lineId: 'lin_b', kind: 'duty_tax', label: 'Import duty', amount: 1200, receipt: { reference: 'KRA-55', addedAt: '2026-12-11T09:00:00Z' } },
      ],
    });
    expect(drafts[1]).toEqual({ lineId: 'lin_b', kind: 'duty_tax', label: 'Import duty', amount: '1200', receipted: true });
    expect(drafts[0].receipted).toBeUndefined();
    // What the server is sent keeps the ids, never the "receipted" mark.
    expect(linesBody(drafts)).toEqual([
      { lineId: 'lin_a', kind: 'agent_fee', amount: 100 },
      { lineId: 'lin_b', kind: 'duty_tax', label: 'Import duty', amount: 1200 },
    ]);
  });

  it('refuses what the server would refuse, never a missing receipt', () => {
    expect(linesBlocker([])).toBe('quote.lines.needAmount');
    expect(linesBlocker([{ kind: 'duty_tax', label: '', amount: '-3' }])).toBe('quote.lines.needAmount');
    expect(linesBlocker([{ kind: 'other', label: '', amount: '3' }])).toBe('quote.lines.needLabel');
    expect(linesBlocker([{ kind: 'duty_tax', label: '', amount: '3' }])).toBeNull();
  });
});
