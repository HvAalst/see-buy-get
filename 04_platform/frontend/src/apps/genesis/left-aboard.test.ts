import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { formatDate, t } from '../../shared/i18n';
import { leftAboardLine } from './logic';

/* 2026-12-17 — E13: a parcel whose bag stayed aboard its vehicle when the driver's shift ended says so on its page in Send, with why
   and when — never the driver's own words, which the server does not send here. */
describe('a parcel kept aboard at a shift’s end, in Send', () => {
  const at = '2026-12-17T16:30:00.000Z';
  it('says when the shift ended and why, in words', () => {
    const when = formatDate(at, { dateStyle: 'medium', timeStyle: 'short' });
    expect(leftAboardLine({ why: 'breakdown', at }, t)).toBe(t('send.leftAboard.line', { when, reason: t('send.leftAboard.why.breakdown') }));
    expect(leftAboardLine({ why: 'staff', at }, t)).toContain(t('send.leftAboard.why.staff'));
    // A why this app does not know yet reads as another reason, never as a code.
    expect(leftAboardLine({ why: 'snowed_in', at }, t)).toContain(t('send.leftAboard.why.other'));
    expect(leftAboardLine({ why: 'snowed_in', at }, t)).not.toContain('snowed_in');
  });

  it('shows a note on the parcel’s page while it is aboard', () => {
    const screen = readFileSync('src/apps/genesis/screens/MyParcelsScreen.tsx', 'utf8');
    expect(screen).toContain(`{parcel.leftAboard ? <Note tone="info" icon="bag" title={t('send.leftAboard.title')} detail={leftAboardLine(parcel.leftAboard, t)} /> : null}`);
  });
});
