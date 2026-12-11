import { customsNoteLine, dutyReceiptOf, EXPORT_STEPS, recordStep, standing, timelineOf, withdrawStep, type ClearanceStep } from './clearance-steps';

/**
 * 2026-12-11 — THE CLEARANCE STEP BY STEP (the clearing-agent plan, part 4): the agent's steps, recorded once while they
 * stand, taken back with a reason and kept, and customs' holds shown apart; the furthest step is what the note prints.
 */
describe('the steps of a clearance', () => {
  const NOW = Date.parse('2026-12-11T10:00:00Z');
  const day = (iso: string) => iso.slice(0, 10);

  it('records the declaration only with its entry number, at the day the agent gives, never later than now', () => {
    expect(() => recordStep([], { key: 'declared' }, 'Wanjiru', NOW)).toThrow(/entry number/);
    expect(() => recordStep([], { key: 'cleared' }, 'Wanjiru', NOW)).toThrow(/not one of the steps/);
    expect(() => recordStep([], { key: 'released', at: '2026-12-11T09:00:00Z' }, 'Wanjiru', NOW)).toThrow(/not one of the steps/);
    expect(() => recordStep([], { key: 'assessed', at: '2026-12-12T09:00:00Z' }, 'Wanjiru', NOW)).toThrow(/no later than now/);
    expect(() => recordStep([], { key: 'assessed', at: 'yesterday' }, 'Wanjiru', NOW)).toThrow(/no later than now/);
    const { steps, step } = recordStep([], { key: 'declared', at: '2026-12-10T08:30:00Z', reference: ' 26MBAIM400123 ', note: 'lodged at Mombasa' }, 'Wanjiru', NOW);
    expect(step).toEqual({ key: 'declared', at: '2026-12-10T08:30:00.000Z', reference: '26MBAIM400123', note: 'lodged at Mombasa', by: 'Wanjiru', recordedAt: '2026-12-11T10:00:00.000Z' });
    expect(steps).toHaveLength(1);
    // Now where no day is given.
    expect(recordStep(steps, { key: 'assessed' }, 'Wanjiru', NOW).step.at).toBe('2026-12-11T10:00:00.000Z');
  });

  it('records a step once while it stands; the same again changes nothing, a different one asks to take it back first', () => {
    const first = recordStep([], { key: 'declared', at: '2026-12-10T08:30:00Z', reference: 'E1' }, 'Wanjiru', NOW).steps;
    expect(recordStep(first, { key: 'declared', at: '2026-12-10T08:30:00Z', reference: 'E1' }, 'Wanjiru', NOW).steps).toHaveLength(1);
    expect(() => recordStep(first, { key: 'declared', at: '2026-12-10T08:30:00Z', reference: 'E2' }, 'Wanjiru', NOW)).toThrow(/take it back first/);
  });

  it('takes a step back with why and keeps it marked; then it can be recorded again; a release stands', () => {
    const first = recordStep([], { key: 'declared', at: '2026-12-10T08:30:00Z', reference: 'E1' }, 'Wanjiru', NOW).steps;
    expect(() => withdrawStep(first, 'declared', '  ', 'Wanjiru', NOW)).toThrow(/Say why/);
    expect(() => withdrawStep(first, 'assessed', 'wrong file', 'Wanjiru', NOW)).toThrow(/not recorded/);
    expect(() => withdrawStep(first, 'released', 'customs took it back', 'Wanjiru', NOW)).toThrow(/record a hold/);
    const back = withdrawStep(first, 'declared', 'Typed the wrong entry number', 'Wanjiru', NOW);
    expect(back.step.withdrawn).toEqual({ at: '2026-12-11T10:00:00.000Z', by: 'Wanjiru', reason: 'Typed the wrong entry number' });
    expect(standing(back.steps, 'declared')).toBeUndefined();
    const again = recordStep(back.steps, { key: 'declared', at: '2026-12-10T08:30:00Z', reference: 'E2' }, 'Wanjiru', NOW).steps;
    expect(again).toHaveLength(2);
    expect(standing(again, 'declared')?.reference).toBe('E2');
  });

  it('reads oldest first, the agent’s acts and customs’ doing apart; the furthest standing step, or a hold still open, is the latest', () => {
    const steps: ClearanceStep[] = [
      { key: 'declared', at: '2026-12-10T08:30:00.000Z', reference: 'E1', by: 'Wanjiru', recordedAt: '2026-12-10T09:00:00.000Z' },
      { key: 'duty_paid', at: '2026-12-10T15:00:00.000Z', by: 'Wanjiru', recordedAt: '2026-12-10T15:05:00.000Z', withdrawn: { at: '2026-12-10T16:00:00.000Z', by: 'Wanjiru', reason: 'Not yet' } },
      { key: 'assessed', at: '2026-12-10T12:00:00.000Z', by: 'Wanjiru', recordedAt: '2026-12-10T12:05:00.000Z' },
    ];
    const holds = [{ kind: 'physical_exam', at: '2026-12-10T13:00:00.000Z', disputed: true }];
    const t = timelineOf({ steps, papersCompleteAt: '2026-12-09T17:00:00.000Z', holds });
    expect(t.entries.map((e) => [e.kind, e.who])).toEqual([
      ['papers_complete', 'agent'],
      ['declared', 'agent'],
      ['assessed', 'agent'],
      ['held', 'customs'],
      ['duty_paid', 'agent'],
    ]);
    expect(t.entries[3]).toMatchObject({ holdKind: 'physical_exam', disputed: true });
    expect(t.entries[4].withdrawn?.reason).toBe('Not yet');
    // Held: the hold is what the note says, the agent's steps beside it.
    expect(t.latest).toMatchObject({ kind: 'held', who: 'customs' });
    expect(customsNoteLine(t, 'Mombasa', day)).toBe('Customs at Mombasa: held by customs on 2026-12-10, as recorded on the file');
    // The hold ended and released: the release is furthest, whatever its time; a taken-back step is never the latest.
    const done = timelineOf({ steps, holds: [{ ...holds[0], releasedAt: '2026-12-11T08:00:00.000Z' }], release: { at: '2026-12-11T09:00:00.000Z', by: 'Wanjiru' } });
    expect(done.entries.map((e) => e.kind)).toEqual(['declared', 'assessed', 'held', 'duty_paid', 'hold_ended', 'released']);
    expect(done.latest).toMatchObject({ kind: 'released', who: 'agent', by: 'Wanjiru' });
    expect(customsNoteLine(done, 'Mombasa', day)).toBe('Customs at Mombasa: released on 2026-12-11, as the clearing agent recorded it');
    // With no hold and no release: the furthest standing step, never the one taken back.
    expect(timelineOf({ steps }).latest).toMatchObject({ kind: 'assessed' });
    const declaredOnly = timelineOf({ steps: steps.slice(0, 1) });
    expect(customsNoteLine(declaredOnly, 'Mombasa', day)).toBe('Customs at Mombasa: declared on 2026-12-10, entry E1, as the clearing agent recorded it');
    expect(customsNoteLine(timelineOf({}), 'Mombasa', day)).toBeUndefined();
  });

  it('on an export: the agent records assessed, paid and released; the release stands; the loading is the exporter’s word', () => {
    expect(() => recordStep([], { key: 'out_of_port' }, 'Wanjiru', NOW, EXPORT_STEPS)).toThrow(/not one of the steps/i);
    expect(() => recordStep([], { key: 'declared', reference: 'E1' }, 'Wanjiru', NOW, EXPORT_STEPS)).toThrow(/not one of the steps/i);
    const released = recordStep([], { key: 'released', at: '2026-12-10T09:00:00Z' }, 'Wanjiru', NOW, EXPORT_STEPS).steps;
    expect(standing(released, 'released')).toMatchObject({ key: 'released', by: 'Wanjiru' });
    expect(() => withdrawStep(released, 'released', 'Wrong file', 'Wanjiru', NOW, EXPORT_STEPS)).toThrow(/stands/);
    const declared: ClearanceStep = { key: 'declared', at: '2026-12-09T08:00:00.000Z', reference: 'EX1', by: 'Wanjiru', recordedAt: '2026-12-09T08:00:00.000Z' };
    const t = timelineOf({ steps: [declared, ...released], loaded: { at: '2026-12-11T06:00:00.000Z', by: 'Amina' } });
    expect(t.entries.map((e) => [e.kind, e.who])).toEqual([
      ['declared', 'agent'],
      ['released', 'agent'],
      ['loaded', 'trader'],
    ]);
    // Loaded is furthest, and the note does not say the agent recorded it.
    expect(t.latest).toMatchObject({ kind: 'loaded', who: 'trader', by: 'Amina' });
    expect(customsNoteLine(t, 'Mombasa', day)).toBe('Customs at Mombasa: loaded on board on 2026-12-11, as recorded on the file');
    expect(customsNoteLine(timelineOf({ steps: [declared, ...released] }), 'Mombasa', day)).toBe('Customs at Mombasa: released on 2026-12-10, as the clearing agent recorded it');
  });

  it('says beside "duty paid" whether the quotation’s duty lines carry their receipts — never on another step, never without a duty line (W1)', () => {
    expect(dutyReceiptOf(undefined)).toBeUndefined();
    expect(dutyReceiptOf({ lines: [{ kind: 'agent_fee' }] })).toBeUndefined();
    expect(dutyReceiptOf({ lines: [{ kind: 'duty_tax', receipt: {} }, { kind: 'duty_tax' }] })).toBe('none');
    expect(dutyReceiptOf({ lines: [{ kind: 'duty_tax', receipt: {} }, { kind: 'levy' }] })).toBe('given');
    const paid: ClearanceStep = { key: 'duty_paid', at: '2026-12-10T09:00:00.000Z', by: 'Wanjiru', recordedAt: '2026-12-10T09:00:00.000Z' };
    const assessed: ClearanceStep = { key: 'assessed', at: '2026-12-09T09:00:00.000Z', by: 'Wanjiru', recordedAt: '2026-12-09T09:00:00.000Z' };
    const t = timelineOf({ steps: [assessed, paid], dutyReceipt: 'none' });
    expect(t.entries.find((e) => e.kind === 'duty_paid')!.receipt).toBe('none');
    expect(t.entries.find((e) => e.kind === 'assessed')!.receipt).toBeUndefined();
    expect(timelineOf({ steps: [paid] }).entries[0].receipt).toBeUndefined();
  });
});
