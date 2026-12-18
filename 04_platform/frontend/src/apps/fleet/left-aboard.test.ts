import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import { leftAboardPatternLine } from './logic';

/*
 * 2026-12-17 (round 5, E13) — A FLEET OFFICE READS ITS DRIVER'S PATTERN: how many of the driver's shifts in the last 30 days ended with
 * bags aboard, and by which reason, beside the driver in the office's list. A plain count — no score, nothing done by itself (a pattern
 * is shown to a person who decides).
 */
describe('shifts ended with bags aboard, beside the driver in the Fleet app', () => {
  it('says how many and by which reason, in the order a driver taps them', () => {
    const line = leftAboardPatternLine({ leftAboard: { days: 30, shifts: 3, reasons: { closed: 1, breakdown: 2 } } }, t);
    const reasons = [t('fleet.leftAboard.reason', { reason: t('fleet.leftAboard.why.breakdown'), count: 2 }), t('fleet.leftAboard.reason', { reason: t('fleet.leftAboard.why.closed'), count: 1 })].join(' · ');
    expect(line).toBe(t('fleet.leftAboard.pattern', { count: 3, days: 30, reasons }));
    // No score, no grade: words and counts only.
    expect(line).not.toMatch(/%|score/i);
  });

  it('says nothing where no shift ended so', () => {
    expect(leftAboardPatternLine({}, t)).toBeNull();
    expect(leftAboardPatternLine({ leftAboard: { days: 30, shifts: 0, reasons: {} } }, t)).toBeNull();
  });

  it('is a line on the driver’s row', () => {
    const screen = readFileSync('src/apps/fleet/screens/DriversScreen.tsx', 'utf8').replace(/\r\n/g, '\n');
    expect(screen).toContain('const aboard = leftAboardPatternLine(d, t);');
    expect(screen).toContain('<span class="row__s" data-left-aboard-pattern>');
  });
});

/* 2026-12-18 (L97, L95) — where the bags were kept, counted beside the driver where the country asks it; and a driver kept off the road
   until their record is ticked, with whose tick clears it. */
describe('where bags were kept, and a driver held for their record', () => {
  it('adds the places to the pattern; says who clears a held driver; nothing otherwise', async () => {
    const { recordHeldLine } = await import('./logic');
    const line = leftAboardPatternLine({ leftAboard: { days: 30, shifts: 2, reasons: { closed: 2 }, kept: { indoors: 2 } } }, t)!;
    expect(line).toContain(t('fleet.leftAboard.keptCount', { place: t('fleet.leftAboard.where.indoors'), count: 2 }));
    expect(leftAboardPatternLine({ leftAboard: { days: 30, shifts: 2, reasons: { closed: 2 } } }, t)).not.toContain(t('fleet.leftAboard.where.indoors'));
    expect(recordHeldLine({ recordHolds: 'office' }, t)).toBe(t('fleet.record.heldOffice'));
    expect(recordHeldLine({ recordHolds: 'staff' }, t)).toBe(t('fleet.record.heldStaff'));
    expect(recordHeldLine({}, t)).toBeNull();
  });
});
