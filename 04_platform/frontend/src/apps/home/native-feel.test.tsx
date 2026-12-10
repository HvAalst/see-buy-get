// @vitest-environment happy-dom
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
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
 * 2026-12-10 — THE SEARCH CAN BE SENT ON (the coordinator's round 9). The finder and the market keep what they were asked in the
 * page's address; one line, where each screen's own notes already sit, says so: under the finder's answer, and in the market's
 * foot once a place has been found.
 */
describe('a search in the address, said once where the screen already explains itself', () => {
  const said = () => [...host.querySelectorAll('.card__note')].filter((p) => p.textContent === t('home.shareSearch')).length;

  it('the finder: under its answer, once; not while there is no answer yet', async () => {
    expect(t('home.shareSearch')).toBe('To send this search to someone, copy this page’s address: it opens the same search.');
    await draw(<AgentsScreen state={waiting({})} actions={quiet} />);
    expect(said()).toBe(0);
    await draw(<AgentsScreen state={waiting({ agentsState: 'ready', agents: [] })} actions={quiet} />);
    expect(said()).toBe(1);
  });

  it('the market: in its foot once a place is found; not before', async () => {
    const actions = { lookUpMarket: async () => undefined, setMarketQuery: () => undefined, setMarketReach: () => undefined, setMarketView: () => undefined } as never;
    const market = (over: Partial<HomeState>) => ({ marketState: 'idle', marketView: 'loads', marketQuery: '', market: [], marketReach: null, marketAt: null, marketPlace: null, error: null, ...over }) as unknown as HomeState;
    await draw(<MarketScreen state={market({})} actions={actions} />);
    expect(said()).toBe(0);
    await draw(<MarketScreen state={market({ marketState: 'ready', marketQuery: 'Mombasa', marketAt: { lat: -4.04, lng: 39.67 } })} actions={actions} />);
    expect(said()).toBe(1);
    expect(host.querySelector('.scr__foot .card__note')!.textContent).toBe(t('home.shareSearch'));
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
