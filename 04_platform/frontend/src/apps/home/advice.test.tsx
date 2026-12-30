// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t, type MessageKey } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { ADDRESS_KEPT_DAYS, SESSION_DAYS, adviceAt, adviceCode, adviceHash, heldDraft, heldSession, keepDraft, keepSession, nationsFirst, showOf, shutOut, tickOne, type Advice, type AdviceLink, type AdviceQuestion } from './advice';
import './english';
import { AdviceScreen } from './screens/AdviceScreen';

/*
 * 2026-12-30 — A LEGAL ADVISER'S OWN PAGE (the owner: "access is by sharing an invitation link with legal advisors for specific questions").
 * The link alone says for whom it is and how many questions; a code to the address staff wrote down opens them. Then: read, a remark, or an
 * answer with its countries, as far as the link allows; what was typed is not lost; and a link that ended or was withdrawn says so.
 */
const CODE = 'ABCDEFGHJK';
const LINK: AdviceLink = { state: 'open', name: 'Wanjiru Kamau', firm: 'Kamau Advocates', level: 'collaborate', questions: 2, until: '2027-01-29T10:00:00.000Z', email: 'w•••@kamau.example', inside: false };
const L01: AdviceQuestion = { id: 'L01', area: 'carriage', when: 'before-country', state: 'open', nations: ['KE', 'TZ'], q: 'Is it allowed? (1) To carry it. (2) To keep it.', moment: 'When a van is loaded.', choices: ['KE', 'TZ'], answers: [], entries: [], read: false, fresh: false } as unknown as AdviceQuestion;
const L02: AdviceQuestion = { ...L01, id: 'L02', state: 'answered', q: 'Whose is it?', answers: [{ nations: ['KE'], words: 'The buyer’s.', at: '2026-12-30T10:00:00.000Z' }], read: true } as unknown as AdviceQuestion;
const VIEW: Advice = { name: 'Wanjiru Kamau', firm: 'Kamau Advocates', level: 'collaborate', until: LINK.until, nations: ['KE'], areas: [{ key: 'carriage', title: 'Carriage', lede: '' }], questions: [L01, L02] } as unknown as Advice;

let host: HTMLElement;
const asked: Array<{ what: string; body: Record<string, unknown> }> = [];
type Answers = Partial<Record<'look' | 'code' | 'enter' | 'read' | 'opened' | 'say', { status?: number; body?: unknown }>>;
/** The server's part; what it was sent is kept in `asked`. */
const server = (answers: Answers) =>
  vi.stubGlobal('fetch', async (url: string, init?: { body?: string }) => {
    const what = /legal-advice\/(\w+)/.exec(String(url))?.[1] ?? '';
    asked.push({ what, body: JSON.parse(init?.body ?? '{}') as Record<string, unknown> });
    const a = answers[what as keyof Answers] ?? {};
    return new Response(JSON.stringify(a.body ?? {}), { status: a.status ?? 200, headers: { 'content-type': 'application/json' } });
  });
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));
const open = async (hash = '#ABCDE-FGHJK') => {
  history.replaceState(null, '', `/legal-advice/${hash}`);
  await act(async () => render(<AdviceScreen />, host));
  await settle();
  await settle();
};
const text = () => (host.textContent ?? '').replace(/\s+/g, ' ');
const button = (key: MessageKey) => withText(host, 'button', t(key)) as HTMLButtonElement | undefined;
const write = async (el: Element | null, words: string) =>
  act(async () => {
    (el as HTMLInputElement).value = words;
    el!.dispatchEvent(new Event('input', { bubbles: true }));
  });
const submit = async (el: Element | null | undefined) => {
  await act(async () => void el!.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  await settle();
  await settle();
};
const inside = (level: Advice['level'] = 'collaborate', more: Answers = {}) => {
  keepSession(CODE, { session: 'ses_1', until: '2099-01-01T00:00:00.000Z' });
  server({ look: { body: { ...LINK, level, inside: true } }, read: { body: { ...VIEW, level } }, opened: { body: { ...L01, read: true } }, ...more });
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  asked.length = 0;
  window.scrollTo = () => undefined;
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

describe('what the address and this browser hold', () => {
  it('a code is read from the whole link, from the letters alone, and with a question at its end', () => {
    expect([adviceCode('https://seebuyget.com/legal-advice/#ABCDE-FGHJK'), adviceCode(' abcde fghjk '), adviceCode('https://seebuyget.com/legal-advice/#ABCDE-FGHJK/L02'), adviceCode('ABC'), adviceCode(null)]).toEqual([CODE, CODE, CODE, null, null]);
    expect(adviceAt('#ABCDE-FGHJK/L02')).toEqual({ code: CODE, question: 'L02' });
    expect(adviceAt('')).toEqual({ code: null, question: null });
    expect(adviceAt(adviceHash(CODE, 'S01'))).toEqual({ code: CODE, question: 'S01' });
  });
  it('that the code was typed is forgotten when its days are over', () => {
    keepSession(CODE, { session: 's', until: '2027-01-06T00:00:00.000Z' }, Date.parse('2026-12-30'));
    expect([heldSession(CODE, Date.parse('2027-01-05')), heldSession(CODE, Date.parse('2027-01-07')), heldSession('OTHERCODE1', Date.parse('2027-01-01'))]).toEqual(['s', undefined, undefined]);
  });
  it('the days it says are the server’s own', () => {
    const types = readFileSync('../backend/src/modules/pudo/legal.types.ts', 'utf8');
    expect([types.includes(`LEGAL_ADDRESS_KEPT_DAYS = ${ADDRESS_KEPT_DAYS};`), types.includes(`LEGAL_SESSION_DAYS = ${SESSION_DAYS};`)]).toEqual([true, true]);
  });
  it('the countries ticked beforehand, every country alone, the list a question stands in, and what closes the page', () => {
    expect([nationsFirst(L01, ['KE', 'NL']), nationsFirst(L01, []), nationsFirst({ choices: ['TZ'] }, [])]).toEqual([['KE'], [], ['TZ']]);
    expect([tickOne(['KE'], 'all', true), tickOne(['all'], 'KE', true), tickOne(['KE'], 'KE', false)]).toEqual([['all'], ['KE'], []]);
    expect((['open', 'partly', 'answered', 'watch'] as const).map((state) => showOf({ state }))).toEqual(['todo', 'todo', 'done', 'watch']);
    expect([shutOut({ status: 403, code: 'FORBIDDEN' } as never), shutOut({ status: 400, code: 'INVALID_STATE' } as never), shutOut({ status: 400, code: 'VALIDATION' } as never)]).toEqual([true, true, false]);
  });
});

describe('before the code', () => {
  it('says for whom it is and how many questions, and shows none of them', async () => {
    server({ look: { body: LINK } });
    await open();
    expect(text()).toContain(t('advice.for', { name: 'Wanjiru Kamau, Kamau Advocates' }));
    expect(text()).toContain(t('advice.asks', { n: 2 }));
    expect(text()).toContain(t('advice.confidential'));
    expect(text()).toContain(t('advice.keepMany', { days: ADDRESS_KEPT_DAYS, week: SESSION_DAYS }));
    expect(text()).not.toContain('Is it allowed?');
    expect(asked).toEqual([{ what: 'look', body: { code: CODE } }]);
  });
  it('the code goes to the address staff wrote down; typed, it opens the questions, and this browser remembers that it was', async () => {
    server({ look: { body: LINK }, code: { body: { sent: true } }, enter: { body: { session: 'ses_1', until: '2099-01-01T00:00:00.000Z' } } });
    await open();
    await tap(button('advice.sendCode'));
    expect(text()).toContain(t('advice.sent', { email: LINK.email }));
    expect(button('advice.enter')!.disabled).toBe(true);
    await write(host.querySelector('#adv-otp'), '123456');
    server({ look: { body: { ...LINK, inside: true } }, read: { body: VIEW }, enter: { body: { session: 'ses_1', until: '2099-01-01T00:00:00.000Z' } } });
    await submit(host.querySelector('#adv-otp'));
    expect(asked.find((a) => a.what === 'enter')!.body).toEqual({ code: CODE, otp: '123456' });
    expect(heldSession(CODE)).toBe('ses_1');
    expect(text()).toContain('Is it allowed?');
  });
  it('one that ended or was withdrawn says so, with no button into nothing', async () => {
    for (const state of ['ended', 'withdrawn'] as const) {
      server({ look: { body: { ...LINK, state } } });
      await open();
      expect(text()).toContain(t('advice.overNote'));
      expect(button('advice.sendCode')).toBeUndefined();
      await act(async () => render(null, host));
    }
  });
  it('a link that is none of ours: the reason, and the box to paste another in', async () => {
    server({ look: { status: 404, body: { code: 'NOT_FOUND', detail: 'This link is not known.', status: 404 } } });
    await open();
    expect(host.querySelector('[role="alert"]')).toBeTruthy();
    expect((host.querySelector('#adv-link') as HTMLInputElement).value).toBe('ABCDE-FGHJK');
  });
});

describe('inside', () => {
  it('those without an answer first; a question opens with its points apart, and the server is told it was read', async () => {
    inside();
    await open();
    expect(text()).toContain(t('advice.may.collaborate'));
    expect([...host.querySelectorAll('.adv__row')].map((a) => a.getAttribute('href'))).toEqual(['#ABCDE-FGHJK/L01']);
    await open('#ABCDE-FGHJK/L01');
    expect([...host.querySelectorAll('.adv__points li')].map((li) => li.textContent)).toEqual(['(1) To carry it.', '(2) To keep it.']);
    expect(asked.some((a) => a.what === 'opened' && a.body.questionId === 'L01')).toBe(true);
    expect(host.querySelector('.adv__back a')!.getAttribute('href')).toBe('#ABCDE-FGHJK');
  });

  it('an answer goes with its countries, those of the adviser ticked beforehand; what was typed is kept until it arrived', async () => {
    inside('collaborate', { say: { status: 503, body: { code: 'UNAVAILABLE', status: 503 } } });
    await open('#ABCDE-FGHJK/L01');
    await write(host.querySelector('#adv-words'), 'Yes, with a licence.');
    await submit(host.querySelector('#adv-words'));
    expect(asked[asked.length - 1]).toEqual({ what: 'say', body: { code: CODE, session: 'ses_1', questionId: 'L01', words: 'Yes, with a licence.', nations: ['KE'] } });
    expect((host.querySelector('#adv-words') as HTMLTextAreaElement).value).toBe('Yes, with a licence.');
    expect(heldDraft(CODE, 'L01')?.words).toBe('Yes, with a licence.');
    inside('collaborate', { say: { body: { ...L01, read: true, entries: [{ entryId: 'e1', kind: 'proposal', at: '2026-12-30T12:00:00.000Z', mine: true, words: 'Yes, with a licence.', nations: ['KE'] }] } } });
    await submit(host.querySelector('#adv-words'));
    expect(text()).toContain(t('advice.sentProposal'));
    expect(text()).toContain(t('advice.undecided'));
    expect((host.querySelector('#adv-words') as HTMLTextAreaElement).value).toBe('');
    expect(heldDraft(CODE, 'L01')).toBeNull();
  });

  it('who may only comment writes a remark, with no countries; who may only read has no box, and is told so', async () => {
    inside('comment', { say: { body: { ...L01, read: true } } });
    await open('#ABCDE-FGHJK/L01');
    expect(host.querySelector('.adv__for')).toBeNull();
    await write(host.querySelector('#adv-words'), 'Which counties?');
    await submit(host.querySelector('#adv-words'));
    expect(asked[asked.length - 1]!.body).toEqual({ code: CODE, session: 'ses_1', questionId: 'L01', words: 'Which counties?' });
    await act(async () => render(null, host));
    inside('view');
    await open('#ABCDE-FGHJK/L01');
    expect(host.querySelector('#adv-words')).toBeNull();
    expect(text()).toContain(t('advice.viewOnly'));
  });

  it('withdrawn while it was open here: back to the door, which says so, with what was typed still kept', async () => {
    inside('collaborate', { say: { status: 400, body: { code: 'INVALID_STATE', status: 400, detail: 'Withdrawn.' } } });
    await open('#ABCDE-FGHJK/L01');
    await write(host.querySelector('#adv-words'), 'Half an answer');
    server({ look: { body: { ...LINK, state: 'withdrawn' } }, say: { status: 400, body: { code: 'INVALID_STATE', status: 400, detail: 'Withdrawn.' } } });
    await submit(host.querySelector('#adv-words'));
    expect(text()).toContain(t('advice.withdrawn'));
    expect(heldSession(CODE)).toBeUndefined();
    expect(heldDraft(CODE, 'L01')?.words).toBe('Half an answer');
  });

  it('closing it here forgets the code that was typed and what was not sent', async () => {
    inside();
    keepDraft(CODE, 'L01', { kind: 'proposal', words: 'Half', nations: [] });
    await open();
    server({ look: { body: LINK } });
    await tap(button('advice.leave'));
    await settle();
    expect([heldSession(CODE), heldDraft(CODE, 'L01')]).toEqual([undefined, null]);
    expect(button('advice.sendCode')).toBeTruthy();
  });
});
