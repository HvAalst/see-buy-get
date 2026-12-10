// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { renderToString } from 'preact-render-to-string';
import { formatDate, t } from '../i18n';
import { tap, withText } from '../taps';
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

/*
 * 2026-12-09 (w4-console round 3) — CONFIRMED BY PHONE: its own kind of proof beside a badge read, with who of the office said so
 * and when; offered only to the fleet's own office, only on a hand-over that still waits for its read.
 */
describe('an office hand-over confirmed by phone', () => {
  const PHONED = '2026-12-09T09:15:00.000Z';
  it('says who of the office confirmed it by phone, and when — never that it waits, never that a badge was read', () => {
    const phoned = draw([handover({ phonedAt: PHONED, phonedBy: 'Amina' })]);
    expect(phoned).toContain(t('fleet.brk.phoned', { by: 'Amina', when: when(PHONED) }));
    expect(phoned).not.toContain(t('fleet.brk.badgeNotRead', { who: 'Baraka O.' }));
    expect(phoned).not.toContain(t('fleet.brk.byPhone'));
  });

  // 2026-12-09 (w4-console round 4) — told, never confirmed, and closed: said in words, with when; nothing waits, nothing offered.
  it('a hand-over closed unconfirmed says so, with when — never that it waits, and offers nothing', () => {
    const CLOSED = '2027-01-08T08:00:00.000Z';
    const closed = draw([handover({ closedUnconfirmedAt: CLOSED })]);
    expect(closed).toContain(t('fleet.brk.closedUnconfirmed', { when: when(CLOSED) }));
    expect(closed).not.toContain(t('fleet.brk.badgeNotRead', { who: 'Baraka O.' }));
    expect(closed).not.toContain(t('fleet.brk.byPhone'));
  });

  it('offered on a hand-over that waits for its read, to the office only; a read one offers nothing', () => {
    expect(draw([handover({ badgeAwaited: true })])).toContain(t('fleet.brk.byPhone'));
    expect(draw([handover({ badgeReadAt: READ })])).not.toContain(t('fleet.brk.byPhone'));
    const staffView = renderToString(<OpenBreakdown care={care([handover({ badgeAwaited: true })])} api={{} as CareApi} act={async () => undefined} busy={false} office={false} />);
    expect(staffView).toContain(t('fleet.brk.badgeNotRead', { who: 'Baraka O.' }));
    expect(staffView).not.toContain(t('fleet.brk.byPhone'));
  });

  it('tapped: asked once more, then "Yes" says it for that hand-over’s own moment; cancel says nothing', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const handOverByPhone = vi.fn(async () => ({ data: {}, error: null }));
    const api = { handOverByPhone } as unknown as CareApi;
    const act2 = async (fn: () => Promise<unknown>) => void (await fn());
    const LATER = '2026-12-09T09:00:00.000Z';
    try {
      await act(async () => render(<OpenBreakdown care={care([handover({ badgeAwaited: true }), handover({ at: LATER, toDriverName: 'Chebet W.', badgeAwaited: true })])} api={api} act={act2 as never} busy={false} />, host));
      // Two waiting: each offered with its driver's name.
      await tap(withText(host, 'button', `${t('fleet.brk.byPhone')} · Chebet W.`));
      expect(host.textContent).toContain(t('fleet.brk.byPhoneHint'));
      await tap(withText(host, 'button', t('fleet.care.cancel')));
      expect(handOverByPhone).not.toHaveBeenCalled();
      expect(host.textContent).not.toContain(t('fleet.brk.byPhoneHint'));
      await tap(withText(host, 'button', `${t('fleet.brk.byPhone')} · Chebet W.`));
      await tap(withText(host, 'button', t('fleet.brk.byPhoneYes')));
      expect(handOverByPhone).toHaveBeenCalledWith('veh_1', 'brk_1', LATER);
    } finally {
      await act(async () => render(null, host));
      host.remove();
    }
  });
});
