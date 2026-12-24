// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../i18n';
import { tap, withText } from '../taps';
import { AskBox } from './AskBox';
import { answerParts, contactHash, questionFromHash, type AskDoors, type AskView } from './ask';
import { articleById } from './articles';
import { HelpLink } from './HelpLink';

/*
 * 2026-12-24 — A QUESTION IN THE HELP, TAPPED THROUGH (the owner: "It doesn't make up things but it records the questions that it didn't have
 * an answer for"): the answer with the pages it is from and that AI wrote it; the closest pages alone where nothing was written; and, where
 * our pages do not answer, that said plainly with the way to a person. The question leaves the phone without who asks it.
 */
const page = (id: string, over: Partial<AskView['pages'][number]> = {}): AskView['pages'][number] => ({ id, kind: 'help', title: articleById(id, t)?.title ?? id, apps: ['send'], ...over });
const ok = (data: AskView) => ({ data, error: null, status: 200 }) as unknown as Awaited<ReturnType<AskDoors['ask']>>;

describe('asking the help a question', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.unstubAllGlobals();
  });
  const type = async (words: string) => {
    const field = document.querySelector<HTMLTextAreaElement>('.ask__field')!;
    await act(async () => {
      field.value = words;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const submit = async () => {
    await act(async () => void document.querySelector('.ask__form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
  };
  const doorsOf = (view: AskView) => ({ ask: vi.fn(async () => ok(view)), helped: vi.fn(async () => undefined) });
  const box = async (doors: AskDoors, props: Partial<Parameters<typeof AskBox>[0]> = {}) => act(async () => render(<AskBox app="send" doors={doors} {...props} />, host));

  it('shows an answer as steps, says AI wrote it, and opens a page it is from in its place', async () => {
    const doors = doorsOf({ askId: 'a1', outcome: 'answer', answer: 'You can.\n1. Open Account.\n2. Press Change PIN.', pages: [page('change-pin')], kept: false });
    await box(doors);
    await type('  how do I change my PIN? ');
    await submit();
    expect(doors.ask).toHaveBeenCalledWith('how do I change my PIN?');
    const answer = host.querySelector('.ask__answer')!;
    expect([...answer.querySelectorAll('ol li')].map((li) => li.textContent)).toEqual(['Open Account.', 'Press Change PIN.']);
    expect(answer.textContent).toContain(t('help.ui.ask.byAi'));
    expect(host.textContent).toContain(t('help.ui.ask.from'));
    expect(host.textContent).not.toContain(t('help.ui.ask.noneTitle'));
    const row = host.querySelector('.ask__pages button, .ask__pages summary');
    await tap(row);
    expect(host.querySelector('.ask__pages')!.textContent).toContain(articleById('change-pin', t)!.steps![0].replace(/[“”]/g, '').slice(0, 12));
  });

  it('shows the closest pages alone where nothing was written, and never calls them an answer', async () => {
    await box(doorsOf({ askId: 'a2', outcome: 'pages', pages: [page('change-pin')], kept: false }));
    await type('pin');
    await submit();
    expect(host.querySelector('.ask__answer')).toBeNull();
    expect(host.textContent).toContain(t('help.ui.ask.closest'));
    expect(host.textContent).not.toContain(t('help.ui.ask.byAi'));
  });

  it('says our pages do not answer it, that it is kept, and gives the way to a person with the question already in it', async () => {
    await box(doorsOf({ askId: 'a3', outcome: 'none', pages: [], kept: true }));
    await type('do you carry horses?');
    await submit();
    expect(host.textContent).toContain(t('help.ui.ask.noneTitle'));
    expect(host.textContent).toContain(t('help.ui.ask.noneBody'));
    const way = host.querySelector<HTMLAnchorElement>('.ask__contact')!;
    expect(way.getAttribute('href')).toMatch(/help\/contact\/\?from=send#ask=do%20you%20carry%20horses%3F$/);
    // Asked already and not answered: it is not asked whether that helped.
    expect(host.textContent).not.toContain(t('help.ui.ask.helped'));
  });

  it('tells the server whether it helped: Yes is thanked, No is kept and offers a person', async () => {
    const doors = doorsOf({ askId: 'a4', outcome: 'pages', pages: [page('change-pin')], kept: false });
    await box(doors);
    await type('pin');
    await submit();
    expect(host.querySelector('.ask__contact')).toBeNull();
    await tap(withText(host, 'button', t('common.no')));
    expect(doors.helped).toHaveBeenCalledWith('a4', false);
    expect(host.textContent).toContain(t('help.ui.ask.kept'));
    expect(host.querySelector('.ask__contact')).not.toBeNull();
    await submit();
    await tap(withText(host, 'button', t('common.yes')));
    expect(doors.helped).toHaveBeenLastCalledWith('a4', true);
    expect(host.textContent).toContain(t('help.ui.ask.thanks'));
    expect(host.querySelector('.ask__contact')).toBeNull();
  });

  it('asks nothing while the field is empty, and says what went wrong when the server cannot be reached', async () => {
    const doors: AskDoors = { ask: vi.fn(async () => ({ data: null, error: { status: 0, code: 'NETWORK', detail: 'offline', retryable: true }, status: 0 }) as unknown as Awaited<ReturnType<AskDoors['ask']>>), helped: vi.fn() };
    await box(doors);
    await submit();
    expect(doors.ask).not.toHaveBeenCalled();
    await type('pin');
    await submit();
    expect(host.querySelector('[role="alert"], .note')).not.toBeNull();
    expect(host.querySelector('.ask__found')).toBeNull();
  });

  it('says whose help another app’s page is in; a lesson and the directory are links that say what they are', async () => {
    await box(
      doorsOf({
        askId: 'a5',
        outcome: 'pages',
        kept: false,
        pages: [page('driver-sign-in', { apps: ['driver'] }), page('lesson-1', { kind: 'lesson', title: 'Your first day', lesson: 'lesson-1' }), page('firms-nl', { kind: 'firms', title: 'Firms in the Netherlands', href: '/logistics/nl/' })],
      }),
    );
    await type('sign in');
    await submit();
    const said = host.querySelector('.ask__pages')!;
    expect(said.textContent).toContain(t('help.ui.ask.inHelpOf', { apps: t('help.app.driver') }));
    expect(said.textContent).toContain(t('help.ui.ask.isLesson'));
    const firms = [...said.querySelectorAll('a')].find((a) => a.textContent!.includes(t('help.ui.ask.isDirectory')))!;
    expect(firms.getAttribute('href')).toMatch(/\/logistics\/nl\/$/);
    expect(firms.getAttribute('target')).toBe('_blank');
  });

  it('goes out from every app’s Help with the app and the phone’s country, and never with who is signed in', async () => {
    const asked: Array<{ url: string; init: RequestInit }> = [];
    vi.stubGlobal('fetch', async (url: string | Request, init: RequestInit = {}) => {
      const req = url instanceof Request ? url : null;
      asked.push({ url: req?.url ?? String(url), init: req ? { headers: req.headers, body: await req.clone().text() } : init });
      return new Response(JSON.stringify({ askId: 'a6', outcome: 'none', pages: [], kept: true }), { status: 200, headers: { 'content-type': 'application/json' } });
    });
    await act(async () => render(<HelpLink app="driver" open onOpenChange={() => undefined} />, host));
    await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
    await type('what is a CMR?');
    await submit();
    await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
    const one = asked.find((a) => a.url.includes('/v1/sbg/ask'))!;
    const body = JSON.parse(String(one.init.body)) as Record<string, unknown>;
    expect(body).toMatchObject({ question: 'what is a CMR?', app: 'driver' });
    expect(Object.keys(body).every((k) => ['question', 'app', 'country'].includes(k))).toBe(true);
    expect(new Headers(one.init.headers).get('authorization')).toBeNull();
    expect(document.body.textContent).toContain(t('help.ui.ask.noneTitle'));
  });

  it('is not in the console for a company: only our staff ask the staff’s help', async () => {
    await act(async () => render(<AskBox app="console" />, host));
    expect(host.querySelector('.ask')).toBeNull();
  });
});

describe('an answer and a question, as words', () => {
  it('reads numbered lines as steps and the rest as sentences', () => {
    expect(answerParts('First this.\n\n1. Open it.\n2) Press it.\nThen wait.\n3. Done.')).toEqual([
      { kind: 'words', text: 'First this.' },
      { kind: 'steps', steps: ['Open it.', 'Press it.'] },
      { kind: 'words', text: 'Then wait.' },
      { kind: 'steps', steps: ['Done.'] },
    ]);
    // A year or a sum at the start of a line is not a step.
    expect(answerParts('2026 was busy.')).toEqual([{ kind: 'words', text: '2026 was busy.' }]);
  });
  it('carries a question behind the #, whole, and reads nothing else as one', () => {
    expect(questionFromHash(contactHash(' Où est mon colis ? 100% & more '))).toBe('Où est mon colis ? 100% & more');
    expect(contactHash('  ')).toBe('');
    expect(questionFromHash('#ask=%E0%A4%A')).toBe('');
    expect(questionFromHash('#steps')).toBe('');
  });
});
