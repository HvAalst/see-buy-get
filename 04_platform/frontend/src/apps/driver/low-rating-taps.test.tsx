// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgError } from '../../lib/sbg';
import { formatDate, t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { RatingNote, RatingSheet, type MyRating } from './screens/RatingSheet';

/*
 * 2026-12-27 — A LOW RATING, LOOKED AT BY A PERSON, in the Driver app (the owner: "build the rating repair next"). The number stops nothing
 * by itself, and the driver is told so; they say something once before staff decide, read staff's reason, and object once to a pause. Who
 * gave a rating and who decided are never said.
 */
const day = (iso: string) => formatDate(iso, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const SOON = new Date(Date.now() + 2 * 86_400_000).toISOString();
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));

const VIEW: MyRating = {
  average: 2.46,
  count: 5,
  isNew: false,
  limit: 2.5,
  on: true,
  objectionDays: 5,
  ratings: [
    { stars: 1, issues: ['LATE_ARRIVAL'], month: '2026-12', about: 'counter' },
    { stars: 4, issues: [], month: '2026-11', about: 'load' },
  ],
};
const OPEN: MyRating = { ...VIEW, review: { reviewId: 'rrv_1', state: 'open', openedAt: '2026-12-26T09:00:00.000Z', answerBy: SOON, mayAnswer: true, mayObject: false } };
const PAUSED: MyRating = {
  ...VIEW,
  review: { reviewId: 'rrv_1', state: 'paused', openedAt: '2026-12-20T09:00:00.000Z', answerBy: '2026-12-23T23:59:59.999Z', mayAnswer: false, mayObject: true, decision: { act: 'paused', reason: 'Three shops waited past closing time', at: '2026-12-24T09:00:00.000Z', until: '2027-01-07T00:00:00.000Z' } },
};

describe('a low rating in the Driver app', () => {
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

  /** The sheet over a server that answers the reading with `views[0]`, and each act with the next one. */
  const sheet = async (views: Array<MyRating | { error: SbgError }>, office?: string) => {
    const sent: Array<[string, unknown]> = [];
    let next = 0;
    const answer = () => {
      const v = views[Math.min(next++, views.length - 1)];
      return 'error' in v ? { data: null, error: v.error } : { data: v, error: null };
    };
    const c = { GET: async () => answer(), POST: async (path: string, o: { body: unknown }) => (sent.push([path, o.body]), answer()) };
    const sbg = { request: (fn: (x: typeof c) => Promise<unknown>) => fn(c) };
    const onChanged = vi.fn();
    await act(async () => render(<RatingSheet sbg={sbg as never} office={office} onChanged={onChanged} onClose={vi.fn()} />, host));
    await settle();
    return { sent, onChanged };
  };
  const write = async (words: string) =>
    act(async () => {
      const field = document.querySelector('#rating-words') as HTMLTextAreaElement;
      field.value = words;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });

  it('Home says that nothing is stopped and until when something can be said; the offers and the board say nothing of it', async () => {
    const driver = { ratingReview: { state: 'open' as const, answerBy: SOON, mayAnswer: true, mayObject: false } };
    await act(async () => render(<RatingNote driver={driver} open />, host));
    expect(text()).toContain(t('driver.rating.lowDetail', { date: day(SOON) }));
    expect(withText(host, 'button', t('driver.rating.see'))).toBeTruthy();
    await act(async () => render(<RatingNote driver={driver} />, host));
    expect(text()).toBe('');
    // Said already, nothing left to do: no note.
    await act(async () => render(<RatingNote driver={{ ratingReview: { ...driver.ratingReview, mayAnswer: false } }} open />, host));
    expect(text()).toBe('');
  });

  it('paused by staff: until when, that bags and parcels go on, and the one tap to why', async () => {
    await act(async () => render(<RatingNote driver={{ freightPaused: true, ratingReview: { state: 'paused', until: '2027-01-07T00:00:00.000Z', mayAnswer: false, mayObject: true } }} />, host));
    expect(text()).toContain(t('driver.rating.paused', { date: day('2027-01-07T00:00:00.000Z') }));
    expect(text()).toContain(t('driver.rating.pausedDetail'));
    expect(withText(host, 'button', t('driver.rating.why'))).toBeTruthy();
  });

  it('the number to two places, what it is made of by month, and never who; something is said once, before anybody decides', async () => {
    const { sent, onChanged } = await sheet([OPEN, { ...OPEN, review: { ...OPEN.review!, mayAnswer: false, answer: { words: 'The road to Thika was closed', at: '2026-12-27T09:00:00.000Z' } } }]);
    expect(text()).toContain(t('driver.rating.outOf', { average: '2.46' }));
    expect(text()).toContain(t('driver.rating.issue.LATE_ARRIVAL'));
    expect(text()).toContain(t('driver.rating.noNames'));
    expect(text()).toContain(t('driver.rating.willLook', { limit: '2.5' }));
    const send = () => withText(document.body, 'button', t('driver.rating.saySend')) as HTMLButtonElement;
    expect(send().disabled).toBe(true);
    await write('  The road to Thika was closed ');
    await tap(send());
    await settle();
    expect(sent).toEqual([['/v1/sbg/rating-review/me/answer', { reviewId: 'rrv_1', words: 'The road to Thika was closed' }]]);
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(text()).toContain(t('driver.rating.youSaid', { words: 'The road to Thika was closed' }));
    expect(document.querySelector('#rating-words')).toBeNull();
  });

  it('a pause: staff’s reason, that the office reads it too, and one objection, answered by somebody else in five days', async () => {
    const { sent } = await sheet([PAUSED, { ...PAUSED, review: { ...PAUSED.review!, mayObject: false, objection: { words: 'I was there at five', at: '2026-12-27T09:00:00.000Z', answerBy: '2027-01-01T23:59:59.999Z' } } }], 'Kilima Haulage');
    expect(text()).toContain(t('driver.rating.reason', { reason: 'Three shops waited past closing time' }));
    expect(text()).toContain(t('driver.rating.office', { company: 'Kilima Haulage' }));
    expect(text()).toContain(t('driver.rating.disagreeHint', { days: 5 }));
    await write('I was there at five');
    await tap(withText(document.body, 'button', t('driver.rating.disagreeSend')));
    await settle();
    expect(sent).toEqual([['/v1/sbg/rating-review/me/object', { reviewId: 'rrv_1', words: 'I was there at five' }]]);
    expect(text()).toContain(t('driver.rating.objectedDetail', { date: day('2027-01-01T23:59:59.999Z') }));
  });

  it('staff decided while the driver was typing: the refusal is said, what is so now is read, and the words are kept', async () => {
    const { onChanged } = await sheet([OPEN, { error: { code: 'INVALID_STATE', status: 409, title: 'Not now', detail: 'This is decided already.', retryable: false } }, PAUSED]);
    await write('The road was closed');
    await tap(withText(document.body, 'button', t('driver.rating.saySend')));
    await settle();
    expect(text()).toContain('This is decided already.');
    expect(text()).toContain(t('driver.rating.reason', { reason: 'Three shops waited past closing time' }));
    expect((document.querySelector('#rating-words') as HTMLTextAreaElement).value).toBe('The road was closed');
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('over: how it ended last time, and the last reason given', async () => {
    await sheet([{ ...VIEW, review: { ...PAUSED.review!, state: 'over', mayObject: false, lifted: { reason: 'You were there in time', at: '2026-12-26T09:00:00.000Z' }, ended: { at: '2026-12-26T09:00:00.000Z', why: 'lifted' } } }]);
    expect(text()).toContain(t('driver.rating.lastPaused', { date: day('2026-12-24T09:00:00.000Z') }));
    expect(text()).toContain(t('driver.rating.reason', { reason: 'You were there in time' }));
    expect(document.querySelector('#rating-words')).toBeNull();
  });
});
