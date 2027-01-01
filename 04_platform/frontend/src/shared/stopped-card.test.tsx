// @vitest-environment happy-dom
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatDate, t } from './i18n';
import { StoppedCard, type MyStop, type StoppedCardProps } from './StoppedCard';
import { tellScreens } from './useLiveTick';

// A canvas is the browser's own: what a photo becomes on it is media.test.ts's.
vi.mock('./media', async (real) => ({ ...(await real<typeof import('./media')>()), downscaleImage: async () => ({ dataUrl: 'data:image/jpeg;base64,AAAA', thumbDataUrl: 'data:image/jpeg;base64,BB', contentType: 'image/jpeg' }) }));

/*
 * 2027-01-01 — STOPPED BY SEEBUYGET, AND THE ANSWER TO IT (the owner: "then continue with stopping a shop, hub or driver"). One card for the
 * Shop, the Hub, the Driver and the Fleet app: since when and why from the app's own record, so it is there without signal; what the server
 * adds; and one button, Answer, with what it is about beside what is typed.
 */
const AT = '2027-01-02T08:00:00.000Z';
const STOP = { reason: 'A bag left with 12 parcels and arrived with 9.', at: AT };
const long = (iso: string) => formatDate(iso, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const mine = (over: Partial<MyStop> = {}): MyStop => ({ stopId: 'stp_1', kind: 'shop', at: AT, reason: STOP.reason, lookAgainBy: '2099-01-09T00:00:00.000Z', mayAnswer: true, aboard: [], ...over });

let host: HTMLElement;
let calls: unknown[][];
let answers: { get: unknown; post: unknown; media?: () => unknown };
const sbg = () =>
  ({
    request: (op: (c: unknown) => unknown) =>
      op({
        GET: async (path: string) => (calls.push(['GET', path]), answers.get),
        POST: async (path: string, init: { body: unknown }) => (calls.push(['POST', path, init.body]), path === '/v1/sbg/media' && answers.media ? await answers.media() : answers.post),
      }),
  }) as never;
const settle = async () => {
  for (let i = 0; i < 4; i++) await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
};
const mount = async (over: Partial<StoppedCardProps> = {}) => {
  await act(async () => render(<StoppedCard sbg={sbg()} app="agent" owner="did:shop" stop={STOP} title="Stopped here" goesOn="What goes on." {...over} />, host));
  await settle();
};
const text = () => document.body.textContent ?? '';
const button = (said: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === said);
const tap = async (said: string) => {
  const b = button(said);
  if (!b) throw new Error(`no button “${said}” in: ${text()}`);
  await act(async () => b.click());
  await settle();
};
const type = async (words: string) => {
  const box = document.querySelector<HTMLTextAreaElement>('#stopped-words')!;
  await act(async () => {
    box.value = words;
    box.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await settle();
};

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  calls = [];
  answers = { get: { data: { stop: mine() }, error: null }, post: { data: {}, error: null } };
  sessionStorage.clear();
  localStorage.clear();
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('the card of a stop', () => {
  it('nothing where nobody is stopped, and nothing is asked', async () => {
    await mount({ stop: undefined });
    expect(text()).toBe('');
    expect(calls).toEqual([]);
  });

  it('since when, why, what goes on, and the day we look again; never who of us', async () => {
    await mount();
    expect(text()).toContain('Stopped here');
    expect(text()).toContain(t('common.stopped.wrote', { reason: STOP.reason }));
    expect(text()).toContain('What goes on.');
    expect(text()).toContain(t('common.stopped.lookAgain', { day: long('2099-01-09T00:00:00.000Z') }));
    expect(calls).toEqual([['GET', '/v1/sbg/stopped/mine']]);
  });

  it('without signal the reason stands all the same, and the rest can be asked again', async () => {
    answers.get = { data: null, error: { code: 'NETWORK', message: 'x' } };
    await mount();
    expect(text()).toContain(STOP.reason);
    expect(text()).toContain(t('common.stopped.notRead'));
    answers.get = { data: { stop: mine() }, error: null };
    await tap(t('common.retry'));
    expect(text()).not.toContain(t('common.stopped.notRead'));
    expect(text()).toContain(long('2099-01-09T00:00:00.000Z'));
  });

  it('a day that is here is said as that, not as a day to come', async () => {
    answers.get = { data: { stop: mine({ lookAgainBy: '2020-01-09T00:00:00.000Z' }) }, error: null };
    await mount();
    expect(text()).toContain(t('common.stopped.lookNow'));
    expect(text()).not.toContain(long('2020-01-09T00:00:00.000Z'));
  });

  it('kept: what they said, our words to it, and the answer is about those', async () => {
    answers.get = { data: { stop: mine({ keptAt: '2027-01-05T08:00:00.000Z', keptReason: 'Two are still missing.', keptAnswered: 'They fell behind the seat.' }) }, error: null };
    await mount();
    expect(text()).toContain(t('common.stopped.youSaid', { words: 'They fell behind the seat.' }));
    expect(text()).toContain(t('common.stopped.wrote', { reason: 'Two are still missing.' }));
    await tap(t('common.stopped.answer'));
    const sheet = document.querySelector('[role="dialog"]')?.textContent ?? '';
    expect(sheet).toContain('Two are still missing.');
    expect(sheet).not.toContain(STOP.reason);
  });

  it('read again when the bell says something, as when the stop is kept while the app is open', async () => {
    await mount();
    answers.get = { data: { stop: mine({ keptAt: '2027-01-05T08:00:00.000Z', keptReason: 'Not yet.' }) }, error: null };
    await act(async () => tellScreens(['bell']));
    await settle();
    expect(text()).toContain('Not yet.');
  });
});

describe('photos with the answer', () => {
  // The place for the next one: the camera, and the pictures already on the phone.
  const fields = () => [...document.querySelectorAll<HTMLInputElement>('input[type="file"]')].slice(-2);
  const shoot = async (from: 0 | 1 = 1) => {
    const input = fields()[from];
    Object.defineProperty(input, 'files', { value: [new File(['x'], 'goods.jpg', { type: 'image/jpeg' })], configurable: true });
    await act(async () => void input.dispatchEvent(new Event('change', { bubbles: true })));
    await settle();
  };
  let n = 0;
  beforeEach(() => {
    n = 0;
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    answers.media = () => ({ data: { mediaId: `med_${(n += 1)}` }, error: null });
  });
  const sent = () => calls.find((c) => c[1] === '/v1/sbg/stopped/mine/answer')?.[2];

  it('up to three, each sent as it is taken; one is left out again; and the answer names the rest', async () => {
    await mount();
    await tap(t('common.stopped.answer'));
    expect(text()).toContain(t('common.stopped.photoHint'));
    expect(button(t('common.stopped.photo'))).toBeTruthy();
    expect(button(t('photo.chooseEarlier'))).toBeTruthy();
    expect(fields().map((x) => x.getAttribute('capture'))).toEqual(['environment', null]);
    for (const from of [0, 1, 0] as const) await shoot(from);
    expect(calls.filter((c) => c[1] === '/v1/sbg/media').map((c) => (c[2] as { kind: string }).kind)).toEqual(['stop_answer', 'stop_answer', 'stop_answer']);
    // Three taken: no place for a fourth.
    expect(button(t('common.stopped.photoMore'))).toBeUndefined();
    expect(button(t('photo.chooseEarlier'))).toBeUndefined();
    await tap(t('common.stopped.photoOut')); // the first
    expect(button(t('common.stopped.photoMore'))).toBeTruthy();
    await type('They stood behind the seat.');
    answers.post = { data: { stop: mine({ mayAnswer: false, answer: { words: 'They stood behind the seat.', at: AT, answerBy: '2099-01-16T23:59:59.999Z', photoRefs: ['med_2', 'med_3'] } }) }, error: null };
    await tap(t('common.stopped.send'));
    expect(sent()).toEqual({ stopId: 'stp_1', words: 'They stood behind the seat.', photoRefs: ['med_2', 'med_3'] });
    // Under its words, small; asked through the stop, never at the general door.
    expect(calls.filter((c) => String(c[1]).includes('/photos/'))).toHaveLength(2);
    expect(document.querySelectorAll('.sentphotos__one')).toHaveLength(2);
    await act(async () => document.querySelector<HTMLButtonElement>('.sentphotos__one')!.click());
    await settle();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(t('common.stopped.photoShown', { n: 1 }));
  });

  it('while one is on its way the answer waits for it', async () => {
    let arrive: (v: unknown) => void = () => undefined;
    answers.media = () => new Promise((r) => (arrive = r));
    await mount();
    await tap(t('common.stopped.answer'));
    await type('See the photo.');
    expect(button(t('common.stopped.send'))!.disabled).toBe(false);
    await shoot();
    expect(button(t('common.stopped.send'))!.disabled).toBe(true);
    await act(async () => arrive({ data: { mediaId: 'med_9' }, error: null }));
    await settle();
    expect(button(t('common.stopped.send'))!.disabled).toBe(false);
  });

  it('one that did not go says so, and the words can be sent without it', async () => {
    answers.media = () => ({ data: null, error: { code: 'NETWORK', message: 'x' } });
    await mount();
    await tap(t('common.stopped.answer'));
    await type('See the photo.');
    await shoot();
    expect(text()).toContain(t('photo.failed'));
    answers.post = { data: { stop: mine({ mayAnswer: false }) }, error: null };
    await tap(t('common.stopped.send'));
    expect(sent()).toEqual({ stopId: 'stp_1', words: 'See the photo.' });
  });
});

describe('the answer', () => {
  it('what it is about stands beside what is typed; sent once, and read back with the day they hear from us', async () => {
    await mount();
    await tap(t('common.stopped.answer'));
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(STOP.reason);
    expect(button(t('common.stopped.send'))!.disabled).toBe(true);
    await type('  Three parcels were put in the next bag. ');
    answers.post = { data: { stop: mine({ mayAnswer: false, answer: { words: 'Three parcels were put in the next bag.', at: AT, answerBy: '2099-01-16T23:59:59.999Z' } }) }, error: null };
    await tap(t('common.stopped.send'));
    expect(calls[calls.length - 1]).toEqual(['POST', '/v1/sbg/stopped/mine/answer', { stopId: 'stp_1', words: 'Three parcels were put in the next bag.' }]);
    expect(text()).toContain(t('common.stopped.sentDetail', { day: long('2099-01-16T23:59:59.999Z') }));
    expect(text()).toContain(t('common.stopped.youSaid', { words: 'Three parcels were put in the next bag.' }));
    expect(button(t('common.stopped.answer'))).toBeUndefined();
  });

  it('refused, or the sheet closed: the words stay', async () => {
    await mount();
    await tap(t('common.stopped.answer'));
    await type('It was the next bag.');
    answers.post = { data: null, error: { code: 'INVALID_STATE', status: 409, retryable: false, detail: 'This stop is over.' } };
    await tap(t('common.stopped.send'));
    expect(text()).toContain('This stop is over.');
    expect(document.querySelector<HTMLTextAreaElement>('#stopped-words')!.value).toBe('It was the next bag.');
    await tap(t('common.close'));
    await tap(t('common.stopped.answer'));
    expect(document.querySelector<HTMLTextAreaElement>('#stopped-words')!.value).toBe('It was the next bag.');
  });

  it('half an answer is there again when the app was closed in between', async () => {
    await mount();
    await tap(t('common.stopped.answer'));
    await type('I was on my way when');
    await act(async () => render(null, host));
    await mount();
    await tap(t('common.stopped.answer'));
    expect(document.querySelector<HTMLTextAreaElement>('#stopped-words')!.value).toBe('I was on my way when');
  });

  it('somebody at the counter reads the stop and is told who can answer; the door they may not use is not asked', async () => {
    await mount({ staff: true });
    expect(text()).toContain(STOP.reason);
    expect(text()).toContain(t('common.stopped.owner'));
    expect(button(t('common.stopped.answer'))).toBeUndefined();
    expect(calls).toEqual([]);
  });
});
