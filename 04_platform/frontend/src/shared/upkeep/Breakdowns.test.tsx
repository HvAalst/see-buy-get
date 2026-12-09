import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { formatDate, t } from '../i18n';
import { OpenBreakdown } from './Breakdowns';
import type { CareApi, VehicleCare } from './care';

/*
 * 2026-12-09 — LOADS THE OFFICE MOVED, AND THE HAND AT THE MEETING (F7, w4-console 1). On the broken-down vehicle's upkeep sheet —
 * where the office's bell opens when nobody confirmed it two hours on — the office hand-over says, in words, whether the driver
 * handing over read the named driver's badge when they met, and when. A hand-over the drivers made with the code says neither.
 * (Gaps 2, 3) Each office hand-over keeps its own meeting: the server says which still waits (`badgeAwaited`), and a breakdown
 * that has ended stays on the sheet while one does, with a pill that says so in words.
 */
const AT = '2026-12-09T08:00:00.000Z';
const READ = '2026-12-09T08:40:00.000Z';
const when = (iso: string) => formatDate(iso, { dateStyle: 'medium', timeStyle: 'short' });
const handover = (over: Record<string, unknown>) => ({ at: AT, toDriverName: 'Baraka O.', toPlate: 'KVC 961T', loads: ['ORD-1'], proof: 'office', by: 'Amina', ...over });
const care = (handovers: Array<Record<string, unknown>>, over: Record<string, unknown> = {}) =>
  ({
    vehicleId: 'veh_1',
    plate: 'KVC 960T',
    today: '2026-12-09',
    breakdowns: [{ breakdownId: 'brk_1', vehicleId: 'veh_1', plate: 'KVC 960T', cause: 'engine', note: 'Head gasket', reportedBy: 'Amos K.', driverName: 'Amos K.', reportedAt: AT, aboard: [], held: [], stillAboard: [], handovers, status: 'open', ...over }],
  }) as unknown as VehicleCare;
const draw = (handovers: Array<Record<string, unknown>>, over: Record<string, unknown> = {}) =>
  renderToString(<OpenBreakdown care={care(handovers, over)} api={{} as CareApi} act={async () => undefined} busy={false} />);

describe('an office hand-over on the upkeep sheet: the badge read at the meeting, in words', () => {
  it('says when the badge was read; still waiting, says it is not confirmed and who is to be read', () => {
    expect(draw([handover({ badgeReadAt: READ })])).toContain(t('fleet.brk.badgeRead', { when: when(READ) }));
    const waiting = draw([handover({ badgeAwaited: true })]);
    expect(waiting).toContain(t('fleet.brk.badgeNotRead', { who: 'Baraka O.' }));
    expect(waiting).not.toContain(t('fleet.brk.badgeRead', { when: when(READ) }).split(',')[0]);
  });

  it('a hand-over with the code says neither; one no longer waiting (its loads moved on) says nothing of a meeting', () => {
    const byCode = draw([handover({ proof: 'pass', by: 'Baraka O.' })]);
    expect(byCode).not.toContain(t('fleet.brk.badgeNotRead', { who: 'Baraka O.' }));
    expect(byCode).not.toContain(t('fleet.brk.badgeRead', { when: when(READ) }).split(',')[0]);
    expect(draw([handover({})])).not.toContain(t('fleet.brk.badgeNotRead', { who: 'Baraka O.' }));
  });

  it('two office hand-overs each say their own: an earlier one still waiting is not hidden by a later one', () => {
    const twice = draw([handover({ badgeAwaited: true }), handover({ at: '2026-12-09T09:00:00.000Z', toDriverName: 'Chebet W.', badgeReadAt: READ })]);
    expect(twice).toContain(t('fleet.brk.badgeNotRead', { who: 'Baraka O.' }));
    expect(twice).toContain(t('fleet.brk.badgeRead', { when: when(READ) }));
    expect(twice).not.toContain(t('fleet.brk.badgeNotRead', { who: 'Chebet W.' }));
  });

  it('a breakdown that has ended stays on the sheet while a hand-over waits, with a pill that says so; read, it goes', () => {
    const ended = { status: 'resolved', outcome: 'back_on_road', resolvedAt: READ, resolutionNote: 'Fixed' };
    const waiting = draw([handover({ badgeAwaited: true })], ended);
    expect(waiting).toContain(t('fleet.brk.pillUnconfirmed'));
    expect(waiting).toContain(t('fleet.brk.badgeNotRead', { who: 'Baraka O.' }));
    expect(waiting).not.toContain(t('fleet.brk.pillWaiting'));
    expect(draw([handover({ badgeReadAt: READ })], ended)).toBe('');
    // Loads still with the driver it broke down under: the pill says that first.
    expect(draw([handover({ badgeAwaited: true })], { ...ended, stillAboard: ['ORD-2'] })).toContain(t('fleet.brk.pillWaiting'));
  });
});
