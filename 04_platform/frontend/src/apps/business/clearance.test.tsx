import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { ClearanceLines, STEP_KEYS, StepActs, entryKey, standingSteps, stepBody, type ClearanceView } from './screens/ClearanceParts';

/*
 * 2026-12-11 — THE CLEARANCE, STEP BY STEP (the clearing-agent plan, part 4). The agent records each step with the day it
 * happened; the trader and staff read the same lines, customs' doing tagged apart; a step taken back stays, tagged.
 */
const view = (o: Partial<ClearanceView> = {}): ClearanceView => ({
  entries: [
    { kind: 'papers_complete', who: 'agent', at: '2026-12-09T17:00:00.000Z' },
    { kind: 'declared', who: 'agent', at: '2026-12-10T08:30:00.000Z', reference: '26MBAIM400123', by: 'Wanjiru' },
    { kind: 'assessed', who: 'agent', at: '2026-12-10T12:00:00.000Z', by: 'Wanjiru', withdrawn: { at: '2026-12-10T13:00:00.000Z', by: 'Wanjiru', reason: 'Recorded on the wrong file' } },
    { kind: 'held', who: 'customs', at: '2026-12-10T14:00:00.000Z', holdKind: 'physical_exam', disputed: true },
  ],
  latest: { kind: 'held', who: 'customs', at: '2026-12-10T14:00:00.000Z', holdKind: 'physical_exam' },
  ...o,
});

describe('the clearance, step by step', () => {
  it('has words for every line the server can send', () => {
    for (const kind of ['papers_complete', ...STEP_KEYS, 'held', 'hold_ended'] as const) expect(t(entryKey({ kind }))).not.toMatch(/^business\./);
    expect(t('business.desk.step.declare' as never)).not.toMatch(/^business\./);
  });

  it('sends a step only when complete: the declaration with its entry number, a day given as a moment', () => {
    expect(stepBody({ key: '', at: '', reference: '', note: '' })).toBeUndefined();
    expect(stepBody({ key: 'declared', at: '', reference: '  ', note: '' })).toBeUndefined();
    expect(stepBody({ key: 'declared', at: '', reference: ' E1 ', note: '' })).toEqual({ key: 'declared', reference: 'E1' });
    expect(stepBody({ key: 'assessed', at: '2026-12-10T12:00', reference: '', note: ' paid at KCB ' })).toEqual({ key: 'assessed', at: new Date('2026-12-10T12:00').toISOString(), note: 'paid at KCB' });
    expect(stepBody({ key: 'assessed', at: 'not a day', reference: '', note: '' })).toBeUndefined();
  });

  it('reads the agent’s steps and customs’ doing apart, a step taken back tagged and kept, with its reason', () => {
    const html = renderToString(<ClearanceLines clearance={view()} />);
    expect(html).toContain('Declared to customs');
    expect(html).toContain('Entry 26MBAIM400123');
    expect(html).toContain('Wanjiru');
    expect(html).toContain('Customs’ doing');
    expect(html).toContain('Held by customs: Physically examined');
    // The tag on its own, not the reason line ("Taken back on …"), which says it too.
    expect(html).toMatch(/>Taken back<\/span>/);
    expect(html).toContain('Recorded on the wrong file');
    expect(renderToString(<ClearanceLines clearance={{ entries: [] }} />)).toContain('No step recorded yet');
  });

  it('offers the agent only the steps not standing, and takes back any but the release', () => {
    expect(standingSteps(view())).toEqual(['declared']);
    const done = view({ entries: [...view().entries, { kind: 'released', who: 'agent', at: '2026-12-11T09:00:00.000Z', by: 'Wanjiru' }] });
    expect(standingSteps(done)).toEqual(['declared', 'released']);
    const acts = renderToString(<StepActs clearance={done} busy={false} onRecord={async () => true} onWithdraw={async () => true} />);
    expect(acts).toContain('Record a step');
    expect(acts).toContain('Take back “Declared to customs”');
    expect(acts).not.toContain('Take back “Released by customs”');
  });

  it('stands on the import for both parties and staff; only the agent records', () => {
    const screen = readFileSync(new URL('../tower/screens/ImportsScreen.tsx', import.meta.url), 'utf8');
    expect(screen).toMatch(/\{detail\.agentEntityId \|\| detail\.clearance\.entries\.length \? \(/);
    // Read by everybody who opens the import: on a line of its own, not inside the agent's acts.
    expect(screen).toMatch(/\n\s*<ClearanceLines clearance=\{detail\.clearance\} \/>\r?\n/);
    expect(screen).toMatch(/\{detail\.youAre === 'agent' \? \(\s*<StepActs/);
    expect(screen).toMatch(/client!\.api\.recordImportStep\(detail\.importId, \{ \.\.\.body/);
    expect(screen).toMatch(/client!\.api\.withdrawImportStep\(detail\.importId, key, \{ reason/);
  });
});
