// @vitest-environment happy-dom
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgError } from '../../lib/sbg';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { lineOf, ratingsWaiting, stepLabel, stepOf, waitsOnUs, type LowRating } from './lowRatings';
import { LowRatingsScreen } from './screens/LowRatingsScreen';
import { standardStamps } from './stamp';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-27 — LOW RATINGS, on the console (the owner: "build the rating repair next"): a person decides, with a reason the driver reads.
 * Leaving the loads open can be decided at any moment; a pause waits for the driver's answer or for the days they have; an objection is
 * for somebody else than whoever paused.
 */
const BASE: LowRating = {
  did: 'did:driver:amos',
  name: 'Amos Kiprono',
  country: 'KE',
  fleet: 'Kilima Haulage',
  reviewId: 'rrv_1',
  state: 'open',
  openedAt: '2026-12-20T09:00:00.000Z',
  average: 2.33,
  count: 3,
  averageNow: 2.46,
  countNow: 5,
  answerBy: '2026-12-23T23:59:59.999Z',
  mayPause: true,
  ratings: [
    { stars: 1, issues: ['LATE_ARRIVAL'], at: '2026-12-19T09:00:00.000Z', by: 'Duka la Amina' },
    { stars: 2, issues: [], at: '2026-12-18T09:00:00.000Z', by: 'Safi Stores', load: 'LD-7' },
  ],
  before: [],
};
const DECISION = { act: 'paused' as const, reason: 'Three shops waited past closing time', by: 'Grace Wanjiru', at: '2026-12-24T09:00:00.000Z', days: 14, until: '2027-01-07T00:00:00.000Z' };
const PAUSED: LowRating = { ...BASE, state: 'paused', mayPause: false, decision: DECISION };
const OBJECTED: LowRating = { ...PAUSED, objection: { words: 'I was there at five', at: '2026-12-25T09:00:00.000Z', answerBy: '2026-12-30T23:59:59.999Z' } };

beforeAll(() => standardStamps());
afterAll(() => standardStamps(false));

describe('where a low rating stands for the reader', () => {
  it('to decide once the driver answered or had the days; an objection never for whoever paused; over says how it ended', () => {
    expect([stepOf(BASE), stepOf({ ...BASE, mayPause: false }), stepOf(PAUSED), stepOf(OBJECTED, 'Peter'), stepOf(OBJECTED, 'Grace Wanjiru'), stepOf({ ...OBJECTED, yours: true })]).toEqual(['decide', 'answering', 'paused', 'objection', 'objectionYours', 'objectionYours']);
    expect(stepOf({ ...OBJECTED, second: { reason: 'It stands', by: 'Peter', at: DECISION.at } }, 'Peter')).toBe('paused');
    expect(stepLabel({ ...PAUSED, state: 'over', ended: { at: DECISION.at, why: 'unanswered' } })).toBe('tower.lowrate.end.unanswered');
    expect([ratingsWaiting(null), ratingsWaiting([BASE, PAUSED, OBJECTED], 'Peter'), ratingsWaiting([BASE, PAUSED, OBJECTED], 'Grace Wanjiru')]).toEqual([null, 2, 1]);
    expect(waitsOnUs({ ...BASE, mayPause: false })).toBe(false);
  });

  it('the line says what it waits on, and the day that counts', () => {
    expect(lineOf(BASE, t)).toBe(t('tower.lowrate.line.silent'));
    expect(lineOf({ ...BASE, answer: { words: 'The road was closed', at: DECISION.at } }, t)).toBe(t('tower.lowrate.line.answered'));
    expect(lineOf({ ...BASE, mayPause: false }, t)).toBe(t('tower.lowrate.line.answering', { date: '2026-12-23' }));
    expect(lineOf(OBJECTED, t)).toBe(t('tower.lowrate.line.objection', { date: '2026-12-30' }));
    expect(lineOf(PAUSED, t)).toBe(t('tower.lowrate.line.paused', { date: '2027-01-07' }));
  });
});

describe('Low ratings, tapped through', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    document.body.innerHTML = '';
  });
  const text = () => document.body.textContent ?? '';
  const button = (key: Parameters<typeof t>[0], params?: Record<string, number>) => withText(document.body, 'button', t(key, params)) as HTMLButtonElement | undefined;
  const write = async (words: string) =>
    act(async () => {
      const field = document.querySelector('textarea') as HTMLTextAreaElement;
      field.value = words;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });

  const show = async (rows: LowRating[] | null, me = 'Peter Otieno', error: SbgError | null = null) => {
    const calls: unknown[][] = [];
    const api = new Proxy({}, { get: (_, name: string) => async (...args: unknown[]) => (calls.push([name, ...args]), { data: error ? null : {}, error }) });
    const refresh = vi.fn(async () => undefined);
    const state = { lowRatings: rows, who: { name: me } } as unknown as TowerState;
    await act(async () => render(<LowRatingsScreen state={state} actions={{ client: () => ({ api }), refresh } as unknown as TowerActions} />, host));
    return { calls, refresh };
  };
  const open = async () => tap(withText(host, 'tbody button', 'Amos Kiprono'));

  it('unread is never shown as nothing waiting', async () => {
    await show(null);
    expect(text()).not.toContain(t('tower.lowrate.waitingNone'));
    await show([]);
    expect(text()).toContain(t('tower.lowrate.waitingNone'));
  });

  it('who gave each rating and about which load, for staff; a pause needs a reason and how long', async () => {
    const { calls, refresh } = await show([{ ...BASE, answer: { words: 'The road was closed', at: '2026-12-21T09:00:00.000Z' } }]);
    await open();
    for (const said of ['Duka la Amina', 'LD-7', 'The road was closed', t('tower.lowrate.issue.LATE_ARRIVAL'), t('tower.lowrate.fleetHint')]) expect(text()).toContain(said);
    expect([button('tower.lowrate.keep')!.disabled, button('tower.lowrate.pause')!.disabled]).toEqual([true, true]);
    await write(' Three shops waited past closing time ');
    expect([button('tower.lowrate.keep')!.disabled, button('tower.lowrate.pause')!.disabled]).toEqual([false, true]);
    await tap(button('tower.lowrate.weeks', { n: 2 }));
    expect(button('tower.lowrate.weeks', { n: 2 })!.getAttribute('aria-pressed')).toBe('true');
    await tap(button('tower.lowrate.pause'));
    expect(calls).toEqual([['pauseLoads', 'did:driver:amos', 'rrv_1', 'Three shops waited past closing time', 14, 'Peter Otieno']]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('while the driver may still answer, only leaving the loads open can be decided', async () => {
    const { calls } = await show([{ ...BASE, mayPause: false }]);
    await open();
    expect(text()).toContain(t('tower.lowrate.how.answering', { date: '2026-12-23' }));
    expect(button('tower.lowrate.pause')).toBeUndefined();
    await write('Two of the three were not about the driver');
    await tap(button('tower.lowrate.keep'));
    expect(calls).toEqual([['keepLoadsOpen', 'did:driver:amos', 'rrv_1', 'Two of the three were not about the driver', 'Peter Otieno']]);
  });

  it('an objection: somebody else keeps the pause or ends it; whoever paused can only end it', async () => {
    const other = await show([OBJECTED]);
    await open();
    expect(text()).toContain('I was there at five');
    await write('The shop’s record says half past six');
    await tap(button('tower.lowrate.uphold'));
    expect(other.calls).toEqual([['keepPause', 'did:driver:amos', 'rrv_1', 'The shop’s record says half past six', 'Peter Otieno']]);
    await act(async () => render(null, host));
    const own = await show([OBJECTED], 'Grace Wanjiru');
    await open();
    expect(text()).toContain(t('tower.lowrate.how.objectionYours', { date: '2026-12-30' }));
    expect(button('tower.lowrate.uphold')).toBeUndefined();
    await write('The driver was there in time');
    await tap(button('tower.lowrate.lift'));
    expect(own.calls).toEqual([['endPause', 'did:driver:amos', 'rrv_1', 'The driver was there in time', 'Grace Wanjiru']]);
  });

  it('refused, as when somebody decided meanwhile: said, read again, and the reason stays', async () => {
    const { refresh } = await show([BASE], 'Peter Otieno', { code: 'INVALID_STATE', status: 409, title: 'Not now', detail: 'This is decided already.', retryable: false });
    await open();
    await write('Three shops waited');
    await tap(button('tower.lowrate.keep'));
    expect(text()).toContain('This is decided already.');
    expect(refresh).toHaveBeenCalledTimes(1);
    expect((document.querySelector('textarea') as HTMLTextAreaElement).value).toBe('Three shops waited');
  });

  it('over: nothing to decide, and what was decided can still be read', async () => {
    await show([{ ...PAUSED, state: 'over', ended: { at: '2027-01-07T00:00:00.000Z', why: 'time' } }]);
    await open();
    expect(text()).toContain(t('tower.lowrate.nothingToDo'));
    expect(text()).toContain(DECISION.reason);
    expect(document.querySelector('textarea')).toBeNull();
  });
});
