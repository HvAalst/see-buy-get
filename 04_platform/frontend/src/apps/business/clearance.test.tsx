import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { ClearanceLines, EXPORT_STEP_KEYS, STEP_KEYS, StepActs, entryKey, openSteps, standingSteps, stepBody, type ClearanceView } from './screens/ClearanceParts';
import { CustomsHolds } from '../tower/screens/CustomsHolds';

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
    for (const kind of ['papers_complete', ...STEP_KEYS, 'loaded', 'held', 'hold_ended'] as const) expect(t(entryKey({ kind }))).not.toMatch(/^business\./);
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

  it('on an export: the agent is offered assessed, paid and released — never the entry, which it gives on the papers list', () => {
    const exportView = view({ entries: [{ kind: 'declared', who: 'agent', at: '2026-12-10T08:30:00.000Z', reference: 'EX1', by: 'Wanjiru' }, { kind: 'loaded', who: 'trader', at: '2026-12-12T06:00:00.000Z', by: 'Amina' }] });
    expect(standingSteps(exportView)).toEqual(['declared']);
    expect(openSteps(exportView, EXPORT_STEP_KEYS)).toEqual(['assessed', 'duty_paid', 'released']);
    expect(openSteps(exportView)).toEqual(['assessed', 'duty_paid', 'released', 'out_of_port']);
    const acts = renderToString(<StepActs clearance={exportView} busy={false} keys={EXPORT_STEP_KEYS} onRecord={async () => true} onWithdraw={async () => true} />);
    expect(acts).toContain('Record a step');
    expect(acts).not.toContain('Take back “Declared to customs”');
    // The loading is the exporter's word, read with its name and no tag of customs' doing.
    const lines = renderToString(<ClearanceLines clearance={exportView} />);
    expect(lines).toContain('Loaded on board');
    expect(lines).toContain('Amina');
    expect(lines).not.toContain('Customs’ doing');
  });

  it('what customs did reads alike on both files: both accounts kept, the form for a party only', () => {
    const holds = [{ holdId: 'hld_1', kind: 'physical_exam' as const, at: '2026-12-10T14:00:00.000Z', recordedBy: 'ent_x', recordedAt: '2026-12-10T14:01:00.000Z', accounts: [{ by: 'Amina', at: '2026-12-10T14:01:00.000Z', stance: 'happened' as const }, { by: 'Wanjiru', at: '2026-12-10T15:00:00.000Z', stance: 'disputed' as const, note: 'Selected, never opened' }] }];
    const calls = { act: () => undefined, record: async () => ({}), answer: async () => ({}), release: async () => ({}) };
    const party = renderToString(<CustomsHolds holds={holds} canAct busy={null} {...calls} />);
    expect(party).toContain('Physically examined');
    expect(party).toContain('Disputed');
    expect(party).toContain('Selected, never opened');
    expect(party).toContain('Record it');
    const reader = renderToString(<CustomsHolds holds={holds} canAct={false} busy={null} {...calls} />);
    expect(reader).toContain('Selected, never opened');
    expect(reader).not.toContain('Record it');
    expect(reader).not.toContain('It has been released');
  });

  it('stands on the export for both sides and staff; the agent records with an export’s steps, either side records a hold', () => {
    const screen = readFileSync(new URL('./screens/ExportsScreen.tsx', import.meta.url), 'utf8');
    expect(screen).toMatch(/\{d\.agent \|\| d\.clearance\.entries\.length \|\| c\.customsHolds\?\.length \? \(/);
    expect(screen).toMatch(/\n\s*<ClearanceLines clearance=\{d\.clearance\} byAir=\{byAir\} \/>\r?\n/);
    expect(screen).toMatch(/\{asAgent \? \(\s*<StepActs[^>]*keys=\{EXPORT_STEP_KEYS\}/);
    expect(screen).toMatch(/canAct=\{mine \|\| asAgent\}/);
    expect(screen).toMatch(/client\.exports\.recordStep\(c\.exportId, body\)/);
    expect(screen).toMatch(/client\.exports\.withdrawStep\(c\.exportId, key, reason\)/);
    // The import's holds are the same component.
    expect(readFileSync(new URL('../tower/screens/ImportsScreen.tsx', import.meta.url), 'utf8')).toMatch(/<CustomsHolds\s+holds=\{detail\.customsHolds\}\s+canAct=\{isCompany\}/);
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
