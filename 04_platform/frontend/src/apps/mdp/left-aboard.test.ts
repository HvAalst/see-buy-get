import { describe, expect, it } from 'vitest';
import { formatDate, t } from '../../shared/i18n';
import { comingLines } from './screens/ComingCard';

/* 2026-12-17 — E13: a bag coming to this hub that stayed aboard its vehicle when the driver's shift ended says so on "Coming in",
   with since when and why. */
describe('a bag kept aboard, on the hub’s Coming in', () => {
  const bag = { code: 'BAG-7', status: 'in_transit', parcels: 3, driver: 'Amos', since: '2026-12-17T08:00:00.000Z' };
  it('says since when and why', () => {
    const at = '2026-12-17T16:30:00.000Z';
    const lines = comingLines({ ...bag, leftAboard: { why: 'closed', at } } as never, t);
    expect(lines).toContain(t('mdp.coming.leftAboard', { when: formatDate(at, { dateStyle: 'medium', timeStyle: 'short' }), reason: t('mdp.leftAboard.why.closed') }));
  });
  it('says nothing of it for a bag simply on its way', () => {
    expect(comingLines(bag as never, t).join(' ')).not.toContain(t('mdp.leftAboard.why.closed'));
  });
});
