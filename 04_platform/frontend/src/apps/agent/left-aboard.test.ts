import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { t } from '../../shared/i18n';
import { leftAboardWords } from './logic';

/* 2026-12-17 — E13: a parcel kept aboard its vehicle when the driver's shift ended says why on its row in the shop's register. */
describe('a parcel kept aboard at a shift’s end, in the Shop', () => {
  it('says why in words; an unknown why reads as another reason', () => {
    expect(leftAboardWords({ why: 'closed' }, t)).toBe(t('agent.leftAboard.line', { reason: t('agent.leftAboard.why.closed') }));
    expect(leftAboardWords({ why: 'several_days' }, t)).toContain(t('agent.leftAboard.why.several_days'));
    expect(leftAboardWords({ why: 'nope' }, t)).toBe(t('agent.leftAboard.line', { reason: t('agent.leftAboard.why.other') }));
  });

  it('is a line on the row of the register', () => {
    const screen = readFileSync('src/apps/agent/screens/RecordsScreen.tsx', 'utf8');
    expect(screen).toContain('{p.leftAboard ? <span class="row__meta">{leftAboardWords(p.leftAboard, t)}</span> : null}');
  });
});
