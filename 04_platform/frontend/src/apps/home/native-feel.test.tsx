// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t, translatedLocales } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { agentsSaid, loadsSaid } from './screens/SendSearch';
import { isHidden } from '../../shared/tips';
import { HomeInstall, INSTALL_TIP, InstallAgain } from './HomeInstall';
import { AgentsScreen } from './screens/AgentsScreen';
import { MarketScreen } from './screens/MarketScreen';
import type { HomeState } from './useHomeApp';

/*
 * 2026-12-10 — THE FRONT PAGE'S NATIVE FEEL, PART 2 (the owner). Nothing looks frozen: while a list is on its way its shape
 * stands where it will be, and the wait is said in words. And "Add to home screen": the apps' call, on the front page, put
 * away with one tap and remembered on this phone, with its way back in the foot.
 */
let host: HTMLElement;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  localStorage.clear();
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  vi.unstubAllGlobals();
});

const draw = async (el: preact.JSX.Element) => {
  await act(async () => render(el, host));
  await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
};

const waiting = (over: Partial<HomeState>) =>
  ({ agentQuery: { specialism: '', place: '', country: 'KE' }, agents: null, agentsBasis: null, agentsState: 'loading', agentsError: null, agentCountries: null, ...over }) as unknown as HomeState;
const quiet = { findAgentsBy: async () => undefined, loadAgentCountries: async () => undefined, go: () => undefined, openProfile: async () => undefined } as never;

describe('nothing looks frozen', () => {
  it('the finder, while its answer comes: placeholder cards, and the wait said in words to a screen reader', async () => {
    await draw(<AgentsScreen state={waiting({})} actions={quiet} />);
    const wait = host.querySelector('.skel[role="status"]');
    expect(wait).not.toBeNull();
    expect(wait!.querySelectorAll('.skel__card[aria-hidden="true"]').length).toBe(3);
    expect(wait!.querySelector('.sr-only')!.textContent).toBe(t('home.agents.loading'));
    expect(t('home.agents.loading')).toBe('Looking for clearing agents…');
    // The search button turns until the answer.
    expect(withText(host, 'button', t('home.agents.search'))!.getAttribute('aria-busy')).toBe('true');
  });

  it('the answer in, the placeholders go — and a new question shows them again, never the last answer’s list as this one’s', async () => {
    const card = { entityId: 'a1', name: 'Amani Clearing', country: 'KE', appointed: 0, cleared: 0, thin: true };
    await draw(<AgentsScreen state={waiting({ agentsState: 'ready', agents: [card] as never })} actions={quiet} />);
    expect(host.querySelector('.skel')).toBeNull();
    expect(host.textContent).toContain('Amani Clearing');
    await draw(<AgentsScreen state={waiting({ agentsState: 'loading', agents: [card] as never })} actions={quiet} />);
    expect(host.querySelector('.skel')).not.toBeNull();
    expect(host.textContent).not.toContain('Amani Clearing');
  });

  it('the freight market, while it looks a place up', async () => {
    const state = { marketState: 'loading', marketView: 'loads', marketQuery: 'Nakuru', market: [], marketReach: null, marketAt: null, error: null } as unknown as HomeState;
    const actions = { lookUpMarket: async () => undefined, setMarketQuery: () => undefined, setMarketReach: () => undefined, setMarketView: () => undefined } as never;
    await draw(<MarketScreen state={state} actions={actions} />);
    expect(host.querySelector('.skel .sr-only')!.textContent).toBe(t('home.market.loading'));
  });
});

/*
 * 2026-12-10 — THE SEARCH, SENT ON IN ONE TAP (the coordinator's rounds 9 and 10). The finder and the market keep what they
 * were asked in the page's address. A button sends it: the phone's share sheet where it has one, else the address copied and
 * said so. Under the finder's answer, and in the market's foot once a place has been found. Only where the page can do neither
 * does the line that says how to do it by hand stand instead.
 */
describe('send this search', () => {
  const send = () => withText(host, 'button', t('home.send.button'));
  const line = () => [...host.querySelectorAll('.card__note')].filter((p) => p.textContent === t('home.shareSearch')).length;
  const market = (over: Partial<HomeState>) => ({ marketState: 'idle', marketView: 'loads', marketQuery: '', market: [], marketReach: null, marketAt: null, marketPlace: null, error: null, ...over }) as unknown as HomeState;
  const marketActions = { lookUpMarket: async () => undefined, setMarketQuery: () => undefined, setMarketReach: () => undefined, setMarketView: () => undefined } as never;
  const phoneWith = (over: Record<string, unknown>) => vi.stubGlobal('navigator', { ...navigator, share: undefined, clipboard: undefined, ...over });

  it('the finder: under its answer, one tap to the phone’s share sheet with this page’s address; nothing before the answer', async () => {
    const shared: unknown[] = [];
    phoneWith({ share: async (d: unknown) => void shared.push(d) });
    history.replaceState(null, '', '/?go=agents&country=KE');
    await draw(<AgentsScreen state={waiting({})} actions={quiet} />);
    expect(send()).toBeFalsy();
    await draw(<AgentsScreen state={waiting({ agentsState: 'ready', agents: [] })} actions={quiet} />);
    expect(line()).toBe(0);
    await tap(send()!);
    // 2026-12-10 (round 11) — with one line saying what it is, in the reader's language, from what the screen was asked.
    expect(shared).toEqual([{ title: t('home.agents.title'), text: 'Clearing agents in Kenya on SeeBuyGet', url: `${location.origin}/?go=agents&country=KE` }]);
    // Shared: nothing more to say.
    expect(host.querySelector('.sendsearch__said')!.textContent).toBe('');
    history.replaceState(null, '', '/');
  });

  it('a phone with no share sheet: the line and the address copied on one line, and said so', async () => {
    const copied: string[] = [];
    phoneWith({ clipboard: { writeText: async (s: string) => void copied.push(s) } });
    await draw(<MarketScreen state={market({ marketState: 'ready', marketQuery: 'Mombasa', marketAt: { lat: -4.04, lng: 39.67 } })} actions={marketActions} />);
    await tap(send()!);
    expect(copied).toEqual([`Loads near Mombasa on SeeBuyGet ${location.href}`]);
    expect(host.querySelector('.scr__foot .sendsearch__said')!.textContent).toBe(t('home.send.copied'));
  });

  it('a share the person cancels copies nothing behind their back; a page that can do neither shows the line instead', async () => {
    const copied: string[] = [];
    phoneWith({ share: async () => Promise.reject(Object.assign(new Error('no'), { name: 'AbortError' })), clipboard: { writeText: async (s: string) => void copied.push(s) } });
    await draw(<MarketScreen state={market({ marketState: 'ready', marketAt: { lat: -4.04, lng: 39.67 } })} actions={marketActions} />);
    await tap(send()!);
    expect([copied, host.querySelector('.sendsearch__said')!.textContent]).toEqual([[], '']);
    await act(async () => render(null, host));
    phoneWith({});
    await draw(<MarketScreen state={market({ marketState: 'ready', marketAt: { lat: -4.04, lng: 39.67 } })} actions={marketActions} />);
    expect([Boolean(send()), line()]).toEqual([false, 1]);
    // And none in the market before a place is found.
    await draw(<MarketScreen state={market({})} actions={marketActions} />);
    expect(line()).toBe(0);
  });

  it('the line sent with it: the place and the country asked, or the place the market found; the plain line with neither', () => {
    const named = (code: string) => ({ KE: 'Kenya', ET: 'Ethiopia' })[code] ?? code;
    expect([
      agentsSaid(t, { place: '', country: 'KE' }, named),
      agentsSaid(t, { place: ' Mombasa ', country: 'KE' }, named),
      agentsSaid(t, { place: 'Moyale', country: '' }, named),
      agentsSaid(t, { place: '  ', country: '' }, named),
      loadsSaid(t, 'Nakuru'),
      loadsSaid(t, ''),
      loadsSaid(t, null),
    ]).toEqual([
      'Clearing agents in Kenya on SeeBuyGet',
      'Clearing agents in Mombasa, Kenya on SeeBuyGet',
      'Clearing agents in Moyale on SeeBuyGet',
      'Clearing agents on SeeBuyGet',
      'Loads near Nakuru on SeeBuyGet',
      'Loads on SeeBuyGet',
      'Loads on SeeBuyGet',
    ]);
    // The market names the place it found before what was typed.
    expect(readFileSync('src/apps/home/screens/MarketScreen.tsx', 'utf8')).toContain('text={loadsSaid(t, state.marketPlace ?? state.marketQuery)}');
    expect(readFileSync('src/apps/home/screens/AgentsScreen.tsx', 'utf8')).toContain('text={agentsSaid(t, q, countryName)}');
  });

  it('said in every language, none its English', async () => {
    expect([t('home.send.button'), t('home.send.copied')]).toEqual(['Send this search', 'Address copied: paste it in a message to send this search.']);
    const keys = ['home.send.button', 'home.send.copied', 'home.send.agentsIn', 'home.send.agents', 'home.send.loadsNear', 'home.send.loads'] as const;
    for (const l of translatedLocales()) {
      const words = (await import(`../../shared/i18n/words/${l}/home.ts`)).words as Record<string, string>;
      for (const k of keys) expect({ l, k, said: Boolean(words[k]), english: words[k] === t(k) }).toEqual({ l, k, said: true, english: false });
      // The place goes where each language puts it, and the name stays SeeBuyGet.
      expect([words['home.send.agentsIn'], words['home.send.loadsNear']].map((s) => [/\{where\}|\{place\}/.test(s), s.includes('SeeBuyGet')])).toEqual([
        [true, true],
        [true, true],
      ]);
    }
  });
});

/*
 * 2026-12-10 — THE FINDER, AS IT LOOKED AT 360 PX (the coordinator's round 10, from the day's screenshots). The count under the
 * search had its small sign alone on a line above its words (a sign is a block everywhere): it now sits beside the first line,
 * as the record's line on each card does. And the card's search is its one main action, drawn as one — as the market's.
 */
describe('the finder’s card and its count', () => {
  it('the sign beside the words, in a row of its own kind; the search the main button', async () => {
    const card = { entityId: 'a1', name: 'Amani Clearing', country: 'KE', appointed: 0, cleared: 0, thin: true };
    await draw(<AgentsScreen state={waiting({ agentsState: 'ready', agents: [card] as never })} actions={quiet} />);
    const count = host.querySelector('.agents__results > .agents__basis')!;
    expect([...count.children].map((c) => c.tagName.toLowerCase())).toEqual(['svg', 'span']);
    expect(count.querySelector('span')!.textContent).toBe(t('home.agents.basis', { n: 1 }));
    expect(withText(host, 'button', t('home.agents.search'))!.className).toContain('btn--primary');
    const css = readFileSync('src/apps/home/home.css', 'utf8').replace(/\r\n/g, '\n');
    expect(css).toMatch(/\.agents__basis \{\n {2}display: flex;\n {2}align-items: flex-start;/);
    expect(css).toMatch(/\.agents__basis svg \{\n {2}flex: none;/);
  });
});

describe('add to home screen, from the front page', () => {
  const android = () => {
    vi.stubGlobal('navigator', { ...navigator, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0', maxTouchPoints: 5 });
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener: () => undefined, removeEventListener: () => undefined }));
  };

  it('a phone that can install it is asked, at the top; "Not now" puts it away, and it stays away on the next visit', async () => {
    android();
    await draw(<HomeInstall />);
    expect(host.textContent).toContain('Install the SeeBuyGet app');
    expect(host.textContent).toContain(t('install.bar.subSite'));
    await tap(withText(host, 'button', t('install.bar.notNow')));
    expect(host.querySelector('.installbar')).toBeNull();
    expect(isHidden(null, INSTALL_TIP)).toBe(true);
    // The next visit: drawn afresh, still away.
    await act(async () => render(null, host));
    await draw(<HomeInstall />);
    expect(host.querySelector('.installbar')).toBeNull();
  });

  it('put away, its way back is in the foot: the same steps, only the one that puts it on the home screen', async () => {
    android();
    await draw(<InstallAgain />);
    // Not while the call at the top is there.
    expect(host.querySelector('.pub__install')).toBeNull();
    localStorage.setItem('sbg.tips.v1:anon', JSON.stringify([INSTALL_TIP]));
    await draw(<InstallAgain />);
    const again = withText(host, 'button', 'Add SeeBuyGet to your home screen');
    expect(again).toBeDefined();
    await tap(again);
    const sheet = document.body.querySelector('[role="dialog"]');
    expect(sheet?.textContent).toContain(t('install.sheet.ledeSite'));
    expect(sheet?.textContent).toContain(t('install.step.home.title'));
    // The front page sends no notices: no steps to let them through.
    expect(sheet?.textContent).not.toContain(t('install.step.allow.title'));
  });

  it('not on a desk browser, which cannot install it', async () => {
    vi.stubGlobal('navigator', { ...navigator, userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0', maxTouchPoints: 0 });
    await draw(<HomeInstall />);
    expect(host.querySelector('.installbar')).toBeNull();
  });
});
