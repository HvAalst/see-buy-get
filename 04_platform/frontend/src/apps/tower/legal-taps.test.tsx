// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgError } from '../../lib/sbg';
import { t, type MessageKey } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import {
  LEGAL_DAYS,
  LEGAL_LEVELS,
  LEGAL_MARKS,
  LEGAL_WHENS,
  adviserSaid,
  advisersOf,
  changeSaid,
  firstWords,
  linkLine,
  nationsShort,
  reachable,
  showsOf,
  tickNation,
  type LegalAdviser,
  type LegalBoard,
  type LegalEntry,
  type LegalQuestion,
  type LegalRow,
} from './legal';
import { LegalScreen } from './screens/LegalScreen';
import { standardStamps } from './stamp';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-30 — LEGAL, in the console (the owner: "Legal should be run from within the console and staff grants access to the information, to
 * view / to give comments / to collaborate. Access is by sharing an invitation link with legal advisors for specific questions"). Every
 * working role reads; administration ticks questions, makes the link, takes over or declines what an adviser proposed, and records the answer.
 */
const row = (id: string, more: Partial<LegalRow> = {}): LegalRow => ({ id, area: 'carriage', when: 'before-country', state: 'open', nations: ['KE', 'TZ'], countries: ['Kenya', 'Tanzania'], answeredFor: [], q: `May we do what ${id} asks?`, advisers: [], waiting: 0, ...more }) as LegalRow;
const L01 = row('L01');
const L02 = row('L02', { waiting: 1, advisers: ['adv_1'], nations: ['KE'] });
const L03 = row('L03', { state: 'answered', answeredFor: ['KE', 'TZ'], area: 'data' });
const WANJIRU: LegalAdviser = {
  adviserId: 'adv_1',
  name: 'Wanjiru Kamau',
  firm: 'Kamau Advocates',
  email: 'wanjiru@kamau.example',
  level: 'collaborate',
  state: 'open',
  questionIds: ['L02'],
  nations: ['KE'],
  countries: ['Kenya'],
  link: 'https://seebuyget.example/legal-advice/#ABCDE-FGHJK',
  until: '2027-01-29T10:00:00.000Z',
  createdAt: '2026-12-30T10:00:00.000Z',
  createdBy: 'Grace Otieno',
  read: ['L02'],
  waiting: 1,
  changes: [{ at: '2026-12-30T10:00:00.000Z', by: 'Grace Otieno', act: 'made' }],
} as unknown as LegalAdviser;
const BOARD: LegalBoard = {
  areas: [
    { key: 'carriage', title: 'Carriage', lede: '' },
    { key: 'data', title: 'Data', lede: '' },
  ],
  questions: [L01, L02, L03],
  advisers: [WANJIRU],
  mails: true,
} as unknown as LegalBoard;
const PROPOSAL: LegalEntry = { entryId: 'le_1', questionId: 'L02', kind: 'proposal', side: 'adviser', by: 'Wanjiru Kamau, Kamau Advocates', adviserId: 'adv_1', at: '2026-12-30T12:00:00.000Z', words: 'Yes, with a licence.', nations: ['KE'] } as unknown as LegalEntry;
const REMARK: LegalEntry = { ...PROPOSAL, entryId: 'le_2', kind: 'message', words: 'Which counties?', nations: undefined } as unknown as LegalEntry;
const question = (of: LegalRow, entries: LegalEntry[] = []): LegalQuestion => ({ ...of, mark: 'asked', moment: 'When a van is loaded.', choices: of.nations, entries }) as unknown as LegalQuestion;

beforeAll(() => standardStamps());
afterAll(() => standardStamps(false));

describe('what the screen lists and says', () => {
  it('what an adviser wrote comes first; what needs an answer is a list also when it is empty', () => {
    expect(showsOf([L01, L02, L03])).toEqual([
      { show: 'waiting', n: 1 },
      { show: 'todo', n: 2 },
      { show: 'answered', n: 1 },
    ]);
    expect(showsOf([L03])).toEqual([
      { show: 'todo', n: 0 },
      { show: 'answered', n: 1 },
    ]);
  });
  it('every country is ticked alone, and a long row of countries is cut short with how many more', () => {
    expect([tickNation(['KE'], 'all', true), tickNation(['all'], 'KE', true), tickNation(['KE', 'TZ'], 'KE', false)]).toEqual([['all'], ['KE'], ['TZ']]);
    expect(nationsShort(['KE', 'TZ', 'UG', 'ET', 'NL'], 'en', t)).toBe(t('tower.legal.andMore', { countries: 'Kenya, Tanzania, Uganda', n: 2 }));
    expect(nationsShort(['all'], 'en', t)).toBe(t('tower.legal.everyCountry'));
  });
  it('an adviser with their firm, what their link does today, and what happened with it', () => {
    expect([adviserSaid(WANJIRU), adviserSaid({ name: 'A. Bekele' } as LegalAdviser)]).toEqual(['Wanjiru Kamau, Kamau Advocates', 'A. Bekele']);
    expect(linkLine(WANJIRU, t)).toBe(t('tower.legal.v.open', { day: '2027-01-29' }));
    expect(linkLine({ ...WANJIRU, state: 'withdrawn' }, t)).toBe(t('tower.legal.v.withdrawn'));
    for (const act of ['made', 'opened', 'level', 'questions', 'until', 'withdrawn', 'mailed'] as const) expect(changeSaid({ at: '', by: 'Grace', act, now: act === 'level' ? 'view' : act === 'until' ? WANJIRU.until : 'L01' } as never, t), act).not.toMatch(/tower\.|\{/);
  });
  it('whoever wrote about a question stays beside it, but is written to only while they have it and the link works', () => {
    const gone = { ...WANJIRU, questionIds: ['L01'] };
    expect(advisersOf(question(L02, [PROPOSAL]), [gone])).toEqual([gone]);
    expect([reachable(WANJIRU, L02), reachable(gone, L02), reachable({ ...WANJIRU, state: 'ended' }, L02)]).toEqual([true, false, false]);
  });
  it('the first words of a question are whole words', () => {
    expect(firstWords('one two three', 100)).toBe('one two three');
    expect(firstWords('word '.repeat(80), 60)).toMatch(/^(word )+word…$/);
  });
  it('the choices are the server’s own', () => {
    const server = readFileSync('../backend/src/modules/pudo/legal.types.ts', 'utf8');
    const list = (name: string) => server.match(new RegExp(`export const ${name} = \\[([^\\]]*)\\]`))![1]!.replace(/['\s]/g, '').split(',');
    expect([list('LEGAL_LEVELS'), list('LEGAL_DAYS'), list('LEGAL_WHENS'), list('LEGAL_MARKS')]).toEqual([[...LEGAL_LEVELS], LEGAL_DAYS.map(String), [...LEGAL_WHENS], [...LEGAL_MARKS]]);
  });
});

describe('Legal, tapped through', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    document.body.innerHTML = '';
  });
  const text = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
  const button = (key: MessageKey, params?: Record<string, string | number>) => withText(document.body, 'button', t(key, params)) as HTMLButtonElement | undefined;
  const field = (key: MessageKey, params?: Record<string, string | number>) => [...document.querySelectorAll('label.cfield')].find((l) => l.querySelector('.cfield__label')?.textContent === t(key, params))?.querySelector('input, textarea') as HTMLInputElement;
  const write = async (el: HTMLInputElement, words: string) =>
    act(async () => {
      el.value = words;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  const tick = async (el: Element | null | undefined, on = true) =>
    act(async () => {
      (el as HTMLInputElement).checked = on;
      el!.dispatchEvent(new Event('change', { bubbles: true }));
    });

  /** The server's part: the board, the questions as they stand, and what was asked of it. */
  const show = async ({ roles = ['admin'], board = BOARD, entries = {}, error = null }: { roles?: string[]; board?: LegalBoard; entries?: Record<string, LegalEntry[]>; error?: SbgError | null } = {}) => {
    const calls: unknown[][] = [];
    const api = new Proxy(
      {},
      {
        get: (_, name: string) => async (...args: unknown[]) => {
          if (name === 'legalBoard') return { data: board, error: null };
          const of = board.questions.find((q) => q.id === args[0]);
          if (name === 'legalQuestion') return { data: question(of!, entries[of!.id]), error: null };
          calls.push([name, ...args]);
          if (error) return { data: null, error };
          return { data: name === 'shareLegal' ? { ...WANJIRU, adviserId: 'adv_2' } : of ? question(of, entries[of.id]) : WANJIRU, error: null };
        },
      },
    );
    const went: string[] = [];
    const client = { api };
    const state = { picked: 'KE', who: { name: 'Grace Otieno', mode: 'operator', roles } } as unknown as TowerState;
    await act(async () => render(<LegalScreen state={state} actions={{ client: () => client, go: (s: string) => went.push(s) } as unknown as TowerActions} />, host));
    await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
    return { calls, went };
  };
  const open = async (id: string) => tap(withText(host, 'tbody button', id));

  it('opens on what an adviser wrote; ticked questions become one link, for an adviser with an address, and the link is there to copy', async () => {
    const { calls } = await show();
    expect(withText(host, 'tbody button', 'L02')).toBeTruthy();
    expect(withText(host, 'tbody button', 'L01')).toBeFalsy();
    await tap(button('tower.legal.show.todo', { n: 2 }));
    expect(button('tower.legal.shareNone')!.disabled).toBe(true);
    await tick(document.querySelector(`[aria-label="${t('tower.legal.tickOne', { id: 'L01' })}"]`));
    await tick(document.querySelector(`[aria-label="${t('tower.legal.tickOne', { id: 'L02' })}"]`));
    await tap(button('tower.legal.shareChosen', { n: 2 }));
    expect(button('tower.legal.s.do')!.disabled).toBe(true);
    await write(field('tower.legal.s.name'), ' Wanjiru Kamau ');
    await write(field('tower.legal.s.email'), 'wanjiru@kamau.example');
    await tap(button('tower.legal.s.do'));
    expect(calls).toEqual([['shareLegal', { name: 'Wanjiru Kamau', email: 'wanjiru@kamau.example', level: 'collaborate', days: 30, questionIds: ['L01', 'L02'], nations: [], by: 'Grace Otieno' }]]);
    expect(text()).toContain(WANJIRU.link!);
    expect(text()).toContain(t('tower.legal.s.done', { name: WANJIRU.name, email: WANJIRU.email! }));
    expect(button('tower.legal.s.copy')).toBeTruthy();
  });

  it('refused, the reason is read and what was typed stays', async () => {
    await show({ error: { code: 'VALIDATION', status: 400, title: 'No', detail: 'This is no email address.', retryable: false } });
    await open('L02');
    await tap(button('tower.legal.q.share'));
    await write(field('tower.legal.s.name'), 'Wanjiru');
    await write(field('tower.legal.s.email'), 'nowhere');
    await tap(button('tower.legal.s.do'));
    expect(text()).toContain('This is no email address.');
    expect(field('tower.legal.s.name').value).toBe('Wanjiru');
  });

  it('a proposed answer is taken over, with our own changes in it and on the word of whoever wrote it', async () => {
    const { calls } = await show({ entries: { L02: [PROPOSAL] } });
    await open('L02');
    expect(text()).toContain('Yes, with a licence.');
    await tap(button('tower.legal.w.takeOver'));
    expect(field('tower.legal.a.words').value).toBe('Yes, with a licence.');
    expect(field('tower.legal.a.onWord').value).toBe(PROPOSAL.by);
    await write(field('tower.legal.a.words'), 'Yes, with a county licence.');
    await tap(button('tower.legal.a.save'));
    expect(calls).toEqual([['answerLegal', 'L02', { words: 'Yes, with a county licence.', nations: ['KE'], from: PROPOSAL.by, proposalId: 'le_1', by: 'Grace Otieno' }]]);
  });

  it('or declined, which needs a reason the adviser reads', async () => {
    const { calls } = await show({ entries: { L02: [PROPOSAL] } });
    await open('L02');
    await tap(button('tower.legal.w.decline'));
    expect(button('tower.legal.w.declineDo')!.disabled).toBe(true);
    await write(field('tower.legal.w.declineWhy', { name: 'Wanjiru Kamau' }), 'It leaves out the counties');
    await tap(button('tower.legal.w.declineDo'));
    expect(calls).toEqual([['declineLegalProposal', 'L02', 'le_1', { why: 'It leaves out the counties', by: 'Grace Otieno' }]]);
  });

  it('a remark is marked as read and answered; a note of ours goes to nobody outside', async () => {
    const { calls } = await show({ entries: { L02: [REMARK] } });
    await open('L02');
    await tap(button('tower.legal.w.read'));
    await write(field('tower.legal.w.reply', { name: 'Wanjiru Kamau' }), 'All of them');
    await tap(button('tower.legal.w.send'));
    await write(field('tower.legal.n.new'), 'Ask the county too');
    await tap(button('tower.legal.n.save'));
    expect(calls).toEqual([
      ['readLegal', 'L02', 'adv_1', { by: 'Grace Otieno' }],
      ['sayLegal', 'L02', { words: 'All of them', adviserId: 'adv_1', by: 'Grace Otieno' }],
      ['sayLegal', 'L02', { words: 'Ask the county too', by: 'Grace Otieno' }],
    ]);
  });

  it('an answer needs its words, its countries and on whose word; it leads to the rules, which it does not turn', async () => {
    const { calls, went } = await show();
    await tap(button('tower.legal.show.todo', { n: 2 }));
    await open('L01');
    await tap(button('tower.legal.a.record'));
    await write(field('tower.legal.a.words'), 'Yes.');
    await write(field('tower.legal.a.onWord'), 'Ministry of Transport');
    expect(button('tower.legal.a.save')!.disabled).toBe(true);
    await tick([...document.querySelectorAll(`[aria-label="${t('tower.legal.a.for')}"] input`)][0]);
    await tap(button('tower.legal.a.save'));
    expect(calls).toEqual([['answerLegal', 'L01', { words: 'Yes.', nations: ['KE'], from: 'Ministry of Transport', by: 'Grace Otieno' }]]);
    expect(text()).toContain(t('tower.legal.a.changesNothing'));
    await tap(button('tower.rules.open'));
    expect(went).toEqual(['rules']);
  });

  it('a link is withdrawn after one question back, and what they were given can be read from their row', async () => {
    const { calls } = await show();
    await tap(withText(host, '[role="tab"]', t('tower.legal.tab.advisers')));
    await tap(withText(host, 'tbody button', 'Wanjiru Kamau, Kamau Advocates'));
    expect(text()).toContain('wanjiru@kamau.example');
    await tap(button('tower.legal.v.withdraw'));
    expect(calls).toEqual([]);
    expect(text()).toContain(t('tower.legal.v.withdrawSure'));
    await tap(button('tower.legal.v.withdrawDo'));
    expect(calls).toEqual([['withdrawLegalShare', 'adv_1', { by: 'Grace Otieno' }]]);
  });

  it('another role reads all of it and changes nothing, and is told who does', async () => {
    await show({ roles: ['support'], entries: { L02: [PROPOSAL, REMARK] } });
    expect(text()).toContain(t('tower.legal.readOnly'));
    for (const key of ['tower.legal.add', 'tower.legal.shareNone'] as const) expect(button(key)).toBeUndefined();
    await open('L02');
    expect(text()).toContain('Yes, with a licence.');
    for (const key of ['tower.legal.q.share', 'tower.legal.q.edit', 'tower.legal.w.takeOver', 'tower.legal.w.decline', 'tower.legal.w.read', 'tower.legal.w.send', 'tower.legal.a.record', 'tower.legal.n.save'] as const) expect(button(key), key).toBeUndefined();
    await tap(withText(host, '[role="tab"]', t('tower.legal.tab.advisers')));
    await tap(withText(host, 'tbody button', 'Wanjiru Kamau, Kamau Advocates'));
    for (const key of ['tower.legal.v.withdraw', 'tower.legal.v.questions', 'tower.legal.v.mailIt'] as const) expect(button(key), key).toBeUndefined();
  });

  it('a link that ended and lost its address, or was withdrawn, is not changed any more', async () => {
    await show({ board: { ...BOARD, advisers: [{ ...WANJIRU, state: 'withdrawn', link: undefined, email: undefined } as unknown as LegalAdviser] } });
    await tap(withText(host, '[role="tab"]', t('tower.legal.tab.advisers')));
    await tap(withText(host, 'tbody button', 'Wanjiru Kamau, Kamau Advocates'));
    expect(text()).toContain(t('tower.legal.v.emailGone'));
    expect(button('tower.legal.v.withdraw')).toBeUndefined();
  });
});
