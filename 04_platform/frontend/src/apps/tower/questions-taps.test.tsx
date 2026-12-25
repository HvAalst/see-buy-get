// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { runTowerApp, standInServer } from './hookHarness';
import { aiLine, listAsText, questionsWaiting, staffAsk, type Question, type QuestionList } from './questions';
import { QuestionsScreen } from './screens/QuestionsScreen';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-24 — QUESTIONS IN THE HELP, the staff's side (the owner: "it records the questions that it didn't have an answer for. Staff see
 * them."): each with how often, where and why it is here; copied as one list for whoever writes the pages; put away once a page answers it.
 */
const q = (over: Partial<Question> = {}): Question => ({ id: 'q1', words: 'Mag een paard mee?', gist: 'Can a horse come along?', apps: ['driver', 'send'], lang: 'nl', country: 'NL', times: 3, firstAt: '2026-12-20T09:00:00Z', lastAt: '2026-12-24T09:00:00Z', why: 'not_in_pages', near: [{ id: 'what-not-to-send', title: 'What may not be sent' }], state: 'open', ...over }) as Question;
const list = (items: Question[], over: Partial<QuestionList> = {}): QuestionList => ({ status: 'open', items, ai: { state: 'off', today: 0, most: 500 }, keptDays: 180, ...over }) as QuestionList;

describe('the questions nobody’s page answered', () => {
  let host: HTMLElement;
  let settle: ReturnType<typeof vi.fn>;
  let read: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    settle = vi.fn(async () => true);
    read = vi.fn(async () => undefined);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const show = (questions: QuestionList | null) =>
    act(async () => render(<QuestionsScreen state={{ questions, questionStatus: questions?.status ?? 'open', queueError: null } as unknown as TowerState} actions={{ settleQuestion: settle, readQuestions: read } as unknown as TowerActions} />, host));
  const press = async (key: Parameters<typeof t>[0]) => tap(withText(document.body, 'button', t(key)));

  it('says the question, how often, where and why, and its English; and whether an AI writes answers', async () => {
    await show(list([q()]));
    const row = host.querySelector('tbody tr')!.textContent!;
    for (const part of ['Mag een paard mee?', t('tower.questions.times', { n: 3 }), 'Can a horse come along?', t('help.app.driver'), t('tower.questions.why.not_in_pages')]) expect(row).toContain(part);
    expect(host.querySelector('[data-ai-line="off"]')!.textContent).toBe(t('tower.questions.ai.off'));
    expect(host.textContent).toContain(t('tower.questions.kept', { days: 180 }));
  });

  it('opens one with the closest pages, and puts it away as answered with a note, or as not ours', async () => {
    await show(list([q()]));
    await tap(host.querySelector('button.ctbl__pick'));
    expect(document.body.textContent).toContain('What may not be sent');
    const note = [...document.querySelectorAll('input')].find((i) => i.closest('label')?.textContent?.includes(t('tower.questions.note')))!;
    await act(async () => {
      note.value = 'Added to the page';
      note.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await press('tower.questions.covered');
    expect(settle).toHaveBeenLastCalledWith('q1', { state: 'done', settled: 'covered', note: 'Added to the page' });
    await tap(host.querySelector('button.ctbl__pick'));
    await press('tower.questions.notOurs');
    expect(settle).toHaveBeenLastCalledWith('q1', { state: 'done', settled: 'not_ours' });
  });

  it('stays open when it could not be saved', async () => {
    settle = vi.fn(async () => false);
    await show(list([q()]));
    await tap(host.querySelector('button.ctbl__pick'));
    await press('tower.questions.covered');
    expect(withText(document.body, 'button', t('tower.questions.covered'))).toBeTruthy();
  });

  it('says who dealt with it, and opens it again', async () => {
    await show(list([q({ state: 'done', settled: 'covered', by: 'Amina Otieno', doneAt: '2026-12-24T10:00:00Z', note: 'On the horses page' })], { status: 'done' }));
    await tap(host.querySelector('button.ctbl__pick'));
    expect(document.body.textContent).toContain('Amina Otieno');
    expect(document.body.textContent).toContain('On the horses page');
    await press('tower.questions.reopen');
    expect(settle).toHaveBeenLastCalledWith('q1', { state: 'open' });
    await tap(withText(host, '[role="tab"]', t('tower.questions.status.open')));
    expect(read).toHaveBeenLastCalledWith('open');
  });

  it('is empty in words, and says it is reading before it has read', async () => {
    await show(null);
    expect(host.textContent).toContain(t('tower.queues.loading'));
    await show(list([]));
    expect(host.textContent).toContain(t('tower.questions.noneOpen'));
    expect(questionsWaiting(null)).toBeNull();
    expect(questionsWaiting(list([q()]))).toBe(1);
  });

  it('copies the list a line a question, and says the AI’s day', () => {
    expect(listAsText([q(), q({ id: 'q2', words: 'Hi', gist: undefined, apps: ['console'], lang: 'en', country: undefined, times: 1 })])).toBe('3 × Mag een paard mee? (Can a horse come along?) [driver, send, nl, NL]\n1 × Hi [console, en]');
    expect(aiLine({ state: 'on', today: 12, most: 500 })).toBe(t('tower.questions.ai.on', { today: 12, most: 500 }));
    expect(aiLine({ state: 'no_key', today: 0, most: 500 })).toBe(t('tower.questions.ai.noKey'));
  });
});

describe('the console reads and settles them', () => {
  afterEach(() => vi.unstubAllGlobals());
  beforeEach(() => vi.stubGlobal('fetch', () => new Promise(() => undefined)));

  it('for staff who hold support, on opening; settled under their name, and read again', async () => {
    const server = standInServer({ helpQuestions: { data: list([q()]) }, settleQuestion: { data: q({ state: 'done' }) } });
    const app = await runTowerApp(server, { roles: ['support'] });
    const calls = (name: string) => server.calls.filter((c) => c.name === name);
    expect(app.state.questions?.items).toHaveLength(1);
    const before = calls('helpQuestions').length;
    let kept: boolean | undefined;
    kept = await app.act((a) => a.settleQuestion('q1', { state: 'done', settled: 'covered' }));
    expect(kept).toBe(true);
    expect(calls('settleQuestion')[0].args).toEqual(['q1', { state: 'done', settled: 'covered', by: 'Amina Otieno' }]);
    expect(calls('helpQuestions').length).toBe(before + 1);
    await app.stop();
  });

  it('and never for staff who do not', async () => {
    const server = standInServer({ helpQuestions: { data: list([q()]) } });
    const app = await runTowerApp(server, { roles: ['money'] });
    expect(server.calls.filter((c) => c.name === 'helpQuestions')).toEqual([]);
    await app.stop();
  });

  it('asks the staff’s help as staff', async () => {
    const askHelp = vi.fn(async () => ({ data: null, error: null }));
    const helpHelped = vi.fn(async () => ({ data: null, error: null }));
    const doors = staffAsk(() => ({ api: { askHelp, helpHelped } }) as never);
    await doors.ask('who approves a payout?');
    await doors.helped('a1', false);
    expect(askHelp).toHaveBeenCalledWith('who approves a payout?');
    expect(helpHelped).toHaveBeenCalledWith('a1', false);
  });
});
