// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { TrainingApi } from '../../lib/sbg';
import { t } from '../i18n';
import { tap } from '../taps';
import '../../apps/agent/english';
import { LearnPlayer, timeSaid, type LessonAsk } from './LearnPlayer';
import { progressOf, type LessonResult, type LessonRow, type LessonTest, type LessonView } from './learn';

/*
 * 2026-12-14 — LEARN, TAPPED THROUGH: a lesson from the list to its result. The practice round first where this app has
 * it, then the situations (a wrong choice says what would happen and asks again; only the best one goes on), then the test,
 * put and marked by the server; for staff against a clock that sends the answers by itself when it runs out.
 */

const ROW: LessonRow = {
  id: 'shop.take-in',
  audience: 'shop',
  lang: 'en',
  title: 'Taking in a booked parcel',
  summary: 'From the number to the label.',
  minutes: 8,
  version: 2,
  pages: 0,
  scenes: 2,
  questions: 2,
  passPercent: 80,
  state: 'new',
  open: true,
  practice: { app: 'agent', lesson: 'take-in' },
};

const VIEW: LessonView = {
  module: ROW,
  pages: [],
  scenes: [
    {
      id: 'heavier',
      situation: 'The parcel is heavier than it was booked.',
      best: 'weigh',
      rule: 'The price follows the weight on your scale.',
      help: 'shop-learn',
      options: [
        { id: 'booked', say: 'Take the booked price.', then: 'The bus is paid for less than it carries.' },
        { id: 'weigh', say: 'Weigh it and say the new price.', then: 'The sender pays what it weighs.' },
      ],
    },
    {
      id: 'photo',
      situation: 'The customer is in a hurry and wants no photo.',
      best: 'take',
      rule: 'No photo, no take-in.',
      options: [
        { id: 'skip', say: 'Skip the photo.', then: 'Nothing shows how it was handed in.' },
        { id: 'take', say: 'Take the photo all the same.', then: 'You are covered.' },
      ],
    },
  ],
};

const TEST: LessonTest = {
  attemptId: 'att_1',
  questions: [
    { id: 'q1', ask: 'Who sets the price of a booked parcel?', options: [{ id: 'a', say: 'The shop' }, { id: 'b', say: 'It was fixed when booked' }] },
    { id: 'q2', ask: 'When is the photo taken?', options: [{ id: 'a', say: 'Before the take-in' }, { id: 'b', say: 'Never' }] },
  ],
} as LessonTest;

const NOT_PASSED: LessonResult = {
  module: { ...ROW, state: 'new' },
  passed: false,
  right: 1,
  of: 2,
  percent: 50,
  wrong: [{ id: 'q1', ask: 'Who sets the price of a booked parcel?', chosen: 'The shop', right: 'It was fixed when booked', why: 'A booked price is never changed at the counter.' }],
} as LessonResult;

const PASSED: LessonResult = { module: { ...ROW, state: 'passed', pass: { at: '2026-12-14T09:00:00Z', version: 2, right: 2, of: 2 } }, passed: true, right: 2, of: 2, percent: 100, wrong: [] } as unknown as LessonResult;

/** The calls of whoever is signed in, answered as the test says and written down. */
function standIn(over: { rows?: LessonRow[]; view?: LessonView; test?: LessonTest; results?: LessonResult[]; fail?: boolean } = {}) {
  const sent: string[] = [];
  const results = [...(over.results ?? [NOT_PASSED, PASSED])];
  const ok = <T,>(data: T) => ({ data, error: null }) as never;
  const api: TrainingApi = {
    modules: async () => {
      sent.push('modules');
      return over.fail ? ({ error: { status: 409, code: 'INVALID_STATE', title: 'Conflict', detail: 'The lessons are being checked.', retryable: false } } as never) : ok({ items: over.rows ?? [ROW] });
    },
    module: async (id: string) => {
      sent.push(`module ${id}`);
      return ok(over.view ?? VIEW);
    },
    startTest: async (id: string) => {
      sent.push(`start ${id}`);
      return ok(over.test ?? TEST);
    },
    answerTest: async (id: string, attemptId: string, answers: Record<string, string>) => {
      sent.push(`answer ${id} ${attemptId} ${JSON.stringify(answers)}`);
      return ok(results.shift() ?? PASSED);
    },
  } as TrainingApi;
  return { api, sent };
}

describe('a stretch of time in words', () => {
  it('says minutes and seconds, and leaves out what is none', () => {
    expect(timeSaid(750, t)).toBe(`${t('learn.time.minutes', { n: 12 })} ${t('learn.time.seconds', { n: 30 })}`);
    expect(timeSaid(600, t)).toBe(t('learn.time.minutes', { n: 10 }));
    expect(timeSaid(45, t)).toBe(t('learn.time.seconds', { n: 45 }));
    expect(timeSaid(0, t)).toBe(t('learn.time.seconds', { n: 0 }));
  });
});

describe('Learn, tapped through', () => {
  let host: HTMLElement;
  const went: string[] = [];
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    went.length = 0;
    vi.spyOn(window.location, 'assign').mockImplementation((url) => void went.push(String(url)));
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.restoreAllMocks();
    vi.useRealTimers();
    localStorage.clear();
  });
  const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 5))));
  const draw = async (stand: ReturnType<typeof standIn>, props: { app?: string; ask?: LessonAsk | null; onHelp?: (id: string) => void } = {}) => {
    await act(async () => render(<LearnPlayer api={stand.api} who="shop:1" app={props.app ?? 'agent'} facts={{ country: 'KE', currency: 'KES' }} ask={props.ask ?? null} onHelp={props.onHelp} />, host));
    await settle();
  };
  const text = () => host.textContent ?? '';
  const button = (label: string) => [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').trim() === label);
  const choice = (label: string) => [...host.querySelectorAll('button.train__choice')].find((b) => (b.textContent ?? '').trim() === label) as HTMLButtonElement | undefined;

  it('lists the lessons with what each asks and its mark in words; an empty list and a failed read say so', async () => {
    const stand = standIn({ rows: [ROW, { ...ROW, id: 'shop.hand-out', title: 'Handing out', state: 'passed', practice: undefined }, { ...ROW, id: 'shop.bag', title: 'Bags', state: 'again', required: true, dueBy: '2026-12-28T00:00:00Z' }] });
    await draw(stand);
    expect(stand.sent).toEqual(['modules']);
    const rows = [...host.querySelectorAll('button.train__mod')];
    expect(rows.map((r) => r.querySelector('.train__modt')?.textContent)).toEqual(['Taking in a booked parcel', 'Handing out', 'Bags']);
    expect(rows[0].textContent).toContain(t('learn.state.new'));
    expect(rows[1].textContent).toContain(t('learn.state.passed'));
    expect(rows[2].textContent).toContain(t('learn.state.again'));
    expect(rows[0].textContent).toContain(t('learn.minutes', { n: 8 }));

    const none = standIn({ rows: [] });
    await draw(none);
    expect(text()).toContain(t('learn.none'));

    const failed = standIn({ fail: true });
    await act(async () => render(null, host));
    await draw(failed);
    // The server's own sentence, as written.
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('The lessons are being checked.');
    expect(text()).not.toContain(t('learn.none'));
  });

  it('says when a staff lesson keeps the screens of one’s role closed, and when an administrator gave more time, with why (slice 2)', async () => {
    const gated: LessonRow = { ...ROW, id: 'staff.vetting', audience: 'staff', title: 'Vetting', practice: undefined, required: true, dueBy: '2026-12-01T00:00:00Z', overdue: true, gates: true };
    const given: LessonRow = { ...ROW, id: 'staff.money', audience: 'staff', title: 'Money', practice: undefined, required: true, dueBy: '2026-12-30T00:00:00Z', moreTime: { until: '2026-12-30T00:00:00Z', why: 'On leave last week', by: 'Ops One', at: '2026-12-14T00:00:00Z' } };
    const stand = standIn({ rows: [gated, given], view: { ...VIEW, module: gated } });
    await draw(stand, { app: 'tower' });
    const rows = [...host.querySelectorAll('button.train__mod')];
    // The closed screens are said in place of the day it was due: it is what stops the work.
    expect(rows[0].textContent).toContain(t('learn.gates'));
    expect(rows[0].textContent).not.toContain(t('learn.overdue', { date: '' }).trim().slice(0, 8));
    await tap(rows[0]);
    await settle();
    expect(text()).toContain(t('learn.gatesWhy'));

    const more = standIn({ rows: [given], view: { ...VIEW, module: given } });
    await act(async () => render(null, host));
    await draw(more, { app: 'tower' });
    await tap(host.querySelector('button.train__mod'));
    await settle();
    expect(text()).toContain(t('learn.moreTimeWhy', { by: 'Ops One', why: 'On leave last week' }));
    expect(text()).not.toContain(t('learn.gatesWhy'));
  });

  it('opens a lesson at its practice round where this app has it: the app’s own address, as a round, with the country and the money', async () => {
    const stand = standIn();
    await draw(stand);
    await tap(host.querySelector('button.train__mod'));
    await settle();
    expect(stand.sent).toEqual(['modules', 'module shop.take-in']);
    // Three parts, numbered, each with its name.
    expect([...host.querySelectorAll('.train__part .train__modt')].map((p) => p.textContent)).toEqual([t('learn.part.practice'), t('learn.part.scenes'), t('learn.part.test')]);
    expect([...host.querySelectorAll('.train__num')].map((n) => n.textContent)).toEqual(['1', '2', '3']);
    expect(host.querySelector('.train__done')).toBeNull();
    await tap(button(t('learn.start.practice')));
    expect(went).toEqual([`${window.location.pathname}?practice=take-in&of=shop.take-in&country=KE&currency=KES`]);
    expect(stand.sent).toHaveLength(2);
  });

  // 2026-12-14 — the owner: "the actual training material is missing which we need before the test". Learn, try, be tested.
  it('starts with the lesson, page by page: what to know, the steps with the app’s buttons drawn as buttons, and what to remember', async () => {
    const read: LessonRow = { ...ROW, id: 'driver.handover', audience: 'driver', title: 'Handing over', practice: undefined, pages: 2 };
    const view: LessonView = {
      ...VIEW,
      module: read,
      pages: [
        { id: 'badge', icon: 'badge', title: 'The badge is the person', body: 'A bag goes to the person in the badge photo.', steps: ['Tap “Read the card”.', 'Look at the photo.'], remember: 'Not the person, no hand-over.', help: 'road-route-and-badge' },
        { id: 'seal', icon: 'lock', title: 'Read the seal', body: 'Every bag is closed with a numbered seal.', remember: 'Read the number before you open anything.' },
      ],
    };
    const stand = standIn({ rows: [read], view });
    const helped: string[] = [];
    await draw(stand, { app: 'driver', onHelp: (id) => void helped.push(id) });
    await tap(host.querySelector('button.train__mod'));
    await settle();
    expect([...host.querySelectorAll('.train__part .train__modt')].map((p) => p.textContent)).toEqual([t('learn.part.read'), t('learn.part.scenes'), t('learn.part.test')]);
    expect(text()).toContain(t('learn.part.readSub', { n: 2 }));
    // The test waits for the lesson the first time: no way to it but through the pages.
    expect(button(t('learn.start.test'))).toBeUndefined();
    await tap(button(t('learn.start.read')));
    expect(text()).toContain(t('learn.page.of', { at: 1, total: 2 }));
    expect(text()).toContain('The badge is the person');
    expect(text()).toContain('A bag goes to the person in the badge photo.');
    expect([...host.querySelectorAll('.train__btn')].map((b) => b.textContent)).toEqual(['Read the card']);
    expect(text()).toContain(t('learn.page.remember'));
    expect(host.querySelector('.train__rule')?.textContent).toBe('Not the person, no hand-over.');
    await tap(button(t('learn.scene.help')));
    expect(helped).toEqual(['road-route-and-badge']);
    await tap(button(t('learn.page.next')));
    expect(text()).toContain(t('learn.page.of', { at: 2, total: 2 }));
    expect(host.querySelector('.train__btn')).toBeNull();
    await tap(button(t('learn.test.back')));
    expect(text()).toContain('The badge is the person');
    await tap(button(t('learn.page.next')));
    // Read through: on to the situations in one tap, and the lesson is marked read on this phone.
    await tap(button(t('learn.page.toScenes')));
    expect(text()).toContain('The parcel is heavier than it was booked.');
    expect(JSON.parse(localStorage.getItem('sbg-learn:shop:1') ?? '{}')['driver.handover']).toMatchObject({ read: true });
    expect(stand.sent).toEqual(['modules', 'module driver.handover']);
  });

  it('starts at the situations in an app that does not have the round, and names no practice there', async () => {
    const stand = standIn();
    await draw(stand, { app: 'tower' });
    await tap(host.querySelector('button.train__mod'));
    await settle();
    expect([...host.querySelectorAll('.train__part .train__modt')].map((p) => p.textContent)).toEqual([t('learn.part.scenes'), t('learn.part.test')]);
    expect(button(t('learn.start.practice'))).toBeUndefined();
    // The part that comes next is the one big button; a later part can be started from its own line.
    expect(button(t('learn.start.scenes'))?.classList.contains('btn--link')).toBe(false);
  });

  it('comes back from the practice round to the situations: a wrong choice says what happens and asks again, the best one gives the rule and goes on', async () => {
    const stand = standIn();
    const helped: string[] = [];
    await draw(stand, { ask: { module: 'shop.take-in', practised: true, at: 1 }, onHelp: (id) => helped.push(id) });
    expect(stand.sent).toEqual(['modules', 'module shop.take-in']);
    expect(progressOf('shop:1', ROW)).toEqual({ v: 2, practice: true });
    expect(text()).toContain(t('learn.scene.of', { at: 1, total: 2 }));
    expect(text()).toContain('The parcel is heavier than it was booked.');
    // Nothing is said before a choice.
    expect(host.querySelector('.train__then')).toBeNull();
    expect(button(t('learn.scene.next'))).toBeUndefined();

    await tap(choice('Take the booked price.'));
    expect(choice('Take the booked price.')?.getAttribute('aria-pressed')).toBe('true');
    expect(text()).toContain(t('learn.scene.notBest'));
    expect(text()).toContain('The bus is paid for less than it carries.');
    expect(text()).toContain(t('learn.scene.again'));
    // The rule is not given away, and there is no way on.
    expect(text()).not.toContain('The price follows the weight on your scale.');
    expect(button(t('learn.scene.next'))).toBeUndefined();

    await tap(choice('Weigh it and say the new price.'));
    expect(text()).toContain(t('learn.scene.best'));
    expect(text()).toContain('The sender pays what it weighs.');
    expect(text()).toContain('The price follows the weight on your scale.');
    expect(choice('Take the booked price.')?.disabled).toBe(true);
    await tap(button(t('learn.scene.help')));
    expect(helped).toEqual(['shop-learn']);

    await tap(button(t('learn.scene.next')));
    expect(text()).toContain(t('learn.scene.of', { at: 2, total: 2 }));
    expect(host.querySelector('.train__then')).toBeNull();
    // No help article named for this one: no link to one.
    await tap(choice('Take the photo all the same.'));
    expect(button(t('learn.scene.help'))).toBeUndefined();
    await tap(button(t('learn.scene.toTest')));

    // Back at the lesson: both parts marked done in words, and the test is next.
    expect(progressOf('shop:1', ROW)).toEqual({ v: 2, practice: true, scenes: true });
    expect([...host.querySelectorAll('.train__done')].map((d) => d.textContent)).toEqual([t('learn.part.done'), t('learn.part.done')]);
    expect(button(t('learn.start.test'))?.classList.contains('btn--link')).toBe(false);
    // The same link read again (the screen drawn again) does not open the lesson a second time.
    await draw(stand, { ask: { module: 'shop.take-in', practised: true, at: 1 } });
    expect(stand.sent.filter((s) => s.startsWith('module '))).toHaveLength(1);
  });

  it('puts the test one question at a time, sends the answers to the server, and explains every wrong answer; a retake is free', async () => {
    localStorage.setItem('sbg-learn:shop:1', JSON.stringify({ 'shop.take-in': { v: 2, practice: true, scenes: true } }));
    const stand = standIn();
    await draw(stand, { ask: { module: 'shop.take-in', at: 2 } });
    await tap(button(t('learn.start.test')));
    await settle();
    expect(stand.sent[stand.sent.length - 1]).toBe('start shop.take-in');
    expect(text()).toContain(t('learn.test.of', { at: 1, total: 2 }));
    // Not timed: no clock.
    expect(host.querySelector('[role="timer"]')).toBeNull();
    expect(button(t('learn.test.back'))).toBeUndefined();

    await tap(choice('The shop'));
    await tap(button(t('learn.test.next')));
    expect(text()).toContain('When is the photo taken?');
    // The last question, with one still open: said, and it may be sent all the same.
    expect(text()).toContain(t('learn.test.open', { n: 1 }));
    await tap(button(t('learn.test.back')));
    expect(choice('The shop')?.getAttribute('aria-pressed')).toBe('true');
    await tap(button(t('learn.test.next')));
    await tap(choice('Before the take-in'));
    expect(text()).not.toContain(t('learn.test.open', { n: 1 }));
    await tap(button(t('learn.test.send')));
    await settle();
    expect(stand.sent[stand.sent.length - 1]).toBe('answer shop.take-in att_1 {"q1":"a","q2":"a"}');

    expect(text()).toContain(t('learn.result.notPassed'));
    expect(text()).toContain(t('learn.result.score', { right: 1, of: 2, percent: 50, pass: 80 }));
    expect(text()).toContain(t('learn.result.yours', { say: 'The shop' }));
    expect(text()).toContain(t('learn.result.right', { say: 'It was fixed when booked' }));
    expect(text()).toContain('A booked price is never changed at the counter.');

    await tap(button(t('learn.result.again')));
    await settle();
    expect(stand.sent[stand.sent.length - 1]).toBe('start shop.take-in');
    // A new attempt starts with no answer chosen.
    expect(host.querySelector('button.train__choice[aria-pressed="true"]')).toBeNull();
    await tap(choice('It was fixed when booked'));
    await tap(button(t('learn.test.next')));
    await tap(choice('Before the take-in'));
    await tap(button(t('learn.test.send')));
    await settle();
    expect(text()).toContain(t('learn.result.passed'));
    expect(text()).toContain(t('learn.result.allRight'));
    expect(button(t('learn.result.again'))).toBeUndefined();

    await tap(button(t('learn.result.done')));
    await settle();
    expect(stand.sent[stand.sent.length - 1]).toBe('modules');
    expect(host.querySelector('button.train__mod')).not.toBeNull();
  });

  it('runs a staff test against a clock, and sends the answers so far by itself when the time is up', async () => {
    const staff: LessonRow = { ...ROW, id: 'staff.everyone', audience: 'staff', title: 'For everyone', scenes: 0, practice: undefined, seconds: 60, required: true };
    const timedOut = { module: staff, passed: false, right: 0, of: 2, percent: 0, timedOut: true, wrong: [] } as unknown as LessonResult;
    const stand = standIn({ rows: [staff], view: { module: staff, pages: [], scenes: [] }, test: { ...TEST, secondsEach: 30 } as LessonTest, results: [timedOut] });
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
    await draw(stand, { app: 'tower', ask: { module: 'staff.everyone', at: 3 } });
    // Timed: said before it starts, with how long.
    expect(text()).toContain(t('learn.start.timedNote', { time: timeSaid(60, t) }));
    await tap(button(t('learn.start.test')));
    await settle();
    expect(host.querySelector('[role="timer"]')?.textContent).toContain(t('learn.test.left', { time: '1:00' }));
    await tap(choice('It was fixed when booked'));
    await act(async () => void vi.advanceTimersByTime(21_000));
    expect(host.querySelector('[role="timer"]')?.textContent).toContain(t('learn.test.left', { time: '0:39' }));
    expect(stand.sent.some((s) => s.startsWith('answer'))).toBe(false);
    await act(async () => void vi.advanceTimersByTime(40_000));
    await settle();
    // Sent once, with the one answer given.
    expect(stand.sent.filter((s) => s.startsWith('answer'))).toEqual(['answer staff.everyone att_1 {"q1":"b"}']);
    expect(text()).toContain(t('learn.result.timedOut'));
    expect(text()).toContain(t('learn.result.notPassed'));
    expect(host.querySelector('[role="timer"]')).toBeNull();
  });

  it('offers no test while a lesson waits to be checked, and says why', async () => {
    const waiting: LessonRow = { ...ROW, open: false, checking: true, scenes: 0, practice: undefined };
    const stand = standIn({ rows: [waiting], view: { module: waiting, pages: [], scenes: [] } });
    await draw(stand, { ask: { module: 'shop.take-in', at: 4 } });
    expect(text()).toContain(t('learn.state.checking'));
    expect(text()).toContain(t('learn.closed'));
    expect(button(t('learn.start.test'))).toBeUndefined();
  });
});
