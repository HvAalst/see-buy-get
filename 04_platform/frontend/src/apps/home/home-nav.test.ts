// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { act } from 'preact/test-utils';
import { useState } from 'preact/hooks';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackStack, setBackStackForTests, useBackLayer, type HistoryPort } from '../../shared/nav';
import { resetLaunchForTests } from '../../shared/launch';
import { runHook, settle } from '../../shared/hookHarness';
import { standInFetch } from './hookHarness';
import { ORDER_PAGE, PAGE_LOCALES, WAIT_PAGE } from './sitePaths';
import { ADDRESS_PAGES, addressInLanguage, frontAddress, isHandlePath, languageHome, screenAddress, useHomeNav, type Shown } from './homeNav';
import { MARKET_REACH_KM, pointIn, readDeepLink } from './logic';
import { MARKET_REACHES, useHomeApp, type Screen } from './useHomeApp';

/*
 * 2026-12-10 — BACK, ON THE FRONT PAGE, AS AN APP MEANS IT (the owner: the front page's native feel, part 2). The front door's
 * hook and its navigation, run together on a phone whose Back the test presses: a screen opened is a step Back returns from,
 * with the front page put back where it was scrolled to; a shared address opens its screen with the front page under it, so
 * Back lands there and not off the site; a sheet open over a screen is closed by the first Back, the screen by the next.
 */

/** A phone's history, as much as Back needs: entries with how deep each is, and traversals that land a moment later. */
class Phone {
  entries: Array<number | null> = [null];
  at = 0;
  left = false;
  private onPop: ((d: number | null) => void) | null = null;
  port: HistoryPort = {
    start: () => {
      const d = this.entries[this.at];
      if (d !== null) return d;
      this.entries[this.at] = 0;
      return 0;
    },
    depth: () => this.entries[this.at],
    push: (d) => {
      this.entries = this.entries.slice(0, this.at + 1);
      this.entries.push(d);
      this.at += 1;
    },
    go: (delta) => void setTimeout(() => this.travel(delta), 0),
    listen: (cb) => {
      this.onPop = cb;
    },
  };
  private travel(delta: number) {
    const to = this.at + delta;
    if (to < 0) {
      this.left = true;
      return;
    }
    if (to >= this.entries.length) return;
    this.at = to;
    this.onPop?.(this.entries[to]);
  }
  /** The back gesture: on the first entry, the site is left. */
  async back() {
    await act(async () => {
      if (this.at === 0) this.left = true;
      else this.travel(-1);
    });
    await settle();
  }
}

/** Where the page is scrolled: the page's own `scrollY` and `scrollTo`, as the browser keeps them. */
let scrolled = 0;
const scrollTo = (y: number) => {
  scrolled = y;
  window.dispatchEvent(new Event('scroll'));
};

let phone: Phone;
type Run = Awaited<ReturnType<typeof openFrontPage>>;
let page: Run | null = null;

async function openFrontPage(address = '/') {
  history.replaceState(null, '', address);
  return runHook(() => {
    const home = useHomeApp();
    const nav = useHomeNav(home);
    // A sheet over the screen, as the app's sheets hold themselves on the history (shared/ui/Sheet.tsx).
    const [sheet, setSheet] = useState(false);
    useBackLayer(sheet, () => setSheet(false));
    return { ...home, nav, sheet, setSheet };
  });
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetLaunchForTests();
  phone = new Phone();
  setBackStackForTests(new BackStack(phone.port));
  vi.stubGlobal('fetch', standInFetch().fetch);
  scrolled = 0;
  Object.defineProperty(window, 'scrollY', { configurable: true, get: () => scrolled });
  window.scrollTo = ((x: number | ScrollToOptions, y?: number) => {
    scrolled = typeof x === 'number' ? (y ?? 0) : (x.top ?? 0);
  }) as typeof window.scrollTo;
});
afterEach(async () => {
  await page?.stop();
  page = null;
  setBackStackForTests(null);
  resetLaunchForTests();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  history.replaceState(null, '', '/');
});

describe('the front page’s screens, as a phone moves through them', () => {
  it('a screen opened is a step: Back returns to the front page, scrolled to where it was left; Back again leaves the site', async () => {
    page = await openFrontPage();
    expect(page.current.state.screen).toBe('welcome');
    expect(phone.at).toBe(0);
    // Read down to the clearing-agent tile, then opened it.
    scrollTo(1240);
    await page.act((p) => p.actions.go('agents'));
    expect(page.current.state.screen).toBe('agents');
    expect(phone.at).toBe(1);
    // A screen arrived at fresh starts at its top.
    expect(scrolled).toBe(0);
    scrollTo(300);
    await phone.back();
    expect(page.current.state.screen).toBe('welcome');
    expect(phone.at).toBe(0);
    expect(scrolled).toBe(1240);
    await phone.back();
    expect(phone.left).toBe(true);
  });

  it('two screens deep — the finder, then an agent’s page — Back walks back one at a time', async () => {
    page = await openFrontPage();
    await page.act((p) => p.actions.go('agents'));
    scrollTo(520);
    await page.act((p) => void p.actions.openProfile('mombasa-clearing'));
    expect([page.current.state.screen, phone.at]).toEqual(['profile', 2]);
    await phone.back();
    expect([page.current.state.screen, phone.at, scrolled]).toEqual(['agents', 1, 520]);
    // The top bar's arrow does what Back does.
    await page.act((p) => p.nav.back());
    expect([page.current.state.screen, phone.at]).toEqual(['welcome', 0]);
  });

  it('one Back closes an open sheet first, and only the next one goes back a screen', async () => {
    page = await openFrontPage();
    await page.act((p) => p.actions.go('agents'));
    await page.act((p) => p.setSheet(true));
    expect(phone.at).toBe(2);
    await phone.back();
    expect([page.current.sheet, page.current.state.screen, phone.at]).toEqual([false, 'agents', 1]);
    await phone.back();
    expect([page.current.state.screen, phone.at]).toEqual(['welcome', 0]);
  });

  it('a shared address opens its screen with the front page under it: Back lands on the front page, not off the site', async () => {
    // Every step on this phone is the navigation's (the Phone above): a step the page added to the real history itself — the
    // address kept for the finder written as a new entry rather than over its own — would be a second Back to the same screen.
    const ownSteps = vi.spyOn(history, 'pushState');
    page = await openFrontPage('/?go=agents&country=KE');
    expect([page.current.state.screen, page.current.state.agentQuery.country]).toEqual(['agents', 'KE']);
    // The address says the finder while it is shown (round 7), so a reload opens it again.
    expect(location.search).toBe('?go=agents&country=KE');
    expect(phone.at).toBe(1);
    expect(ownSteps).not.toHaveBeenCalled();
    await phone.back();
    expect([page.current.state.screen, phone.at, phone.left]).toEqual(['welcome', 0, false]);
    await phone.back();
    expect(phone.left).toBe(true);
  });

  it('a sign-up opened from an address goes back to the front page; one started from the list of roles, to that list', async () => {
    page = await openFrontPage('/?join=driver');
    expect([page.current.state.screen, phone.at]).toEqual(['join', 1]);
    // Back from its first step leaves the sign-up for where it was started.
    await page.act((p) => p.actions.back());
    expect([page.current.state.screen, phone.at]).toEqual(['welcome', 0]);
    await page.act((p) => p.actions.go('roles'));
    await page.act((p) => p.actions.startJoin('driver'));
    expect([page.current.state.screen, phone.at]).toEqual(['join', 2]);
    await page.act((p) => p.actions.back());
    expect([page.current.state.screen, phone.at]).toEqual(['roles', 1]);
  });

  it('a page at an address of its own (a town) stacks nothing: its Back is the browser’s', async () => {
    expect(ADDRESS_PAGES).toEqual(['town', 'help', 'info', 'directory', 'invitation', 'advice', 'order', 'selling']);
    page = await openFrontPage('/towns/nairobi/');
    expect(page.current.state.screen).toBe('town');
    expect([phone.at, page.current.nav.backTo]).toEqual([0, null]);
  });

  it('back on the front page, the address is the front page’s again', async () => {
    expect(frontAddress('/@mombasa-clearing', '', '')).toBe('/');
    expect(frontAddress('/', '?note=ab12&lang=sw', '#track')).toBe('/?lang=sw#track');
    expect(frontAddress('/sw/', '', '')).toBeNull();
    page = await openFrontPage('/?note=ab12cd');
    expect(page.current.state.screen).toBe('verify');
    // Kept while its screen shows: worth sharing and worth reloading.
    expect(location.search).toBe('?note=ab12cd');
    await phone.back();
    expect(page.current.state.screen).toBe('welcome');
    expect(location.search).toBe('');
  });

  it('the code on a printed note opens the check with the whole fingerprint; a shared document checks its own copy, a step Back undoes', async () => {
    // 2026-12-10 — the owner: typing 64 characters "is 64 rooms for error". The check runs from what arrives (NoteCheck).
    const sha = '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08';
    page = await openFrontPage(`/?note=${sha}`);
    expect([page.current.state.screen, page.current.state.verifyInitial]).toEqual(['verify', sha]);
    await phone.back();
    await page.act((p) => p.actions.checkCopy(sha));
    expect([page.current.state.screen, page.current.state.verifyInitial, phone.at]).toEqual(['verify', sha, 1]);
    await phone.back();
    expect(page.current.state.screen).toBe('welcome');
    // A page that knows no fingerprint opens the check empty, as before.
    await page.act((p) => p.actions.checkCopy(undefined));
    expect([page.current.state.screen, page.current.state.verifyInitial]).toEqual(['verify', undefined]);
  });
});

/*
 * 2026-12-10 — THE ADDRESS SAYS WHAT IS SHOWN (the coordinator's round 7). The finder keeps `?go=agents` and its choices in the
 * address while it is shown, and the market `?go=market`: a reload, or the link passed on, opens them again — still with the
 * front page under them, so Back lands there. The address is rewritten, never added to: a choice is no step for Back.
 */
describe('the finder and the market, in the address while they are shown', () => {
  const none = { specialism: '', place: '', country: '' };

  const at = (path: string, search = '', home?: string) => ({ path, search, hash: '', ...(home ? { home } : {}) });
  const shows = (screen: Screen, more: Partial<Shown> = {}): Shown => ({ screen, agentQuery: none, ...more });

  it('written as the screen shows, the finder with what it was asked; let go on the front page; any other screen left alone', () => {
    expect(screenAddress(shows('agents'), at('/'))).toBe('/?go=agents');
    expect(screenAddress(shows('agents', { agentQuery: { specialism: 'vehicles', place: ' Mombasa port ', country: 'KE' } }), at('/sw/', '?invite=AB12'))).toBe('/sw/?go=agents&country=KE&what=vehicles&where=Mombasa+port&invite=AB12');
    // 2026-12-28 — a place picked on the map goes along by its number; one said in words has none.
    expect(screenAddress(shows('agents', { agentQuery: { ...none, place: 'Mombasa', placeId: 'port-ke-mombasa' } }), at('/'))).toBe('/?go=agents&where=Mombasa&spot=port-ke-mombasa');
    expect(screenAddress(shows('agents', { agentQuery: { ...none, place: 'Gate 18' } }), at('/', '?go=agents&where=Mombasa&spot=port-ke-mombasa'))).toBe('/?go=agents&where=Gate+18');
    expect(screenAddress(shows('market', { agentQuery: { ...none, country: 'KE' } }), at('/', '?go=agents&country=KE'))).toBe('/?go=market');
    expect(screenAddress(shows('agents', { agentQuery: { ...none, country: 'KE' } }), at('/', '?go=agents&country=KE'))).toBeNull();
    expect(screenAddress(shows('welcome'), at('/', '?go=agents&country=KE&what=vehicles&where=Mombasa&invite=AB12'))).toBe('/?invite=AB12');
    expect(screenAddress(shows('verify'), at('/', '?note=ab12'))).toBeNull();
  });

  it('read back as it was written: only what the finder could have said, as a link anybody could change', () => {
    expect(readDeepLink('?go=agents&country=KE&what=vehicles&where=Mombasa+port')).toEqual({ go: 'agents', country: 'KE', specialism: 'vehicles', where: 'Mombasa port' });
    expect(readDeepLink('?go=agents&what=anything&where=%20%20')).toEqual({ go: 'agents' });
    // The number of a place on the map, beside its name; nothing that does not read as one, and none without a name.
    expect(readDeepLink('?go=agents&where=Malaba&spot=border-ke-ug-malaba')).toEqual({ go: 'agents', where: 'Malaba', spot: 'border-ke-ug-malaba' });
    expect(readDeepLink('?go=agents&where=Malaba&spot=%3Cscript%3E')).toEqual({ go: 'agents', where: 'Malaba' });
    expect(readDeepLink('?go=agents&spot=border-ke-ug-malaba')).toEqual({ go: 'agents' });
    expect(readDeepLink(`?go=agents&where=${'x'.repeat(200)}`)).toEqual({ go: 'agents', where: 'x'.repeat(80) });
  });

  it('the finder’s choices follow it in the address, as replacements: Back is still one step, to the front page', async () => {
    const ownSteps = vi.spyOn(history, 'pushState');
    page = await openFrontPage();
    await page.act((p) => p.actions.go('agents'));
    expect(location.search).toBe('?go=agents');
    await page.act((p) => void p.actions.findAgentsBy({ country: 'UG', specialism: 'vehicles', place: 'Malaba' }));
    expect(location.search).toBe('?go=agents&country=UG&what=vehicles&where=Malaba');
    await page.act((p) => void p.actions.findAgentsBy({ country: 'KE' }));
    expect(location.search).toBe('?go=agents&country=KE');
    expect(phone.at).toBe(1);
    expect(ownSteps).not.toHaveBeenCalled();
    await phone.back();
    expect([page.current.state.screen, location.search, phone.at]).toEqual(['welcome', '', 0]);
  });

  it('reloaded, the finder opens again with what it was asked, the front page under it', async () => {
    page = await openFrontPage('/?go=agents&country=UG&what=vehicles&where=Malaba');
    expect([page.current.state.screen, page.current.state.agentQuery]).toEqual(['agents', { specialism: 'vehicles', place: 'Malaba', country: 'UG' }]);
    expect(location.search).toBe('?go=agents&country=UG&what=vehicles&where=Malaba');
    await phone.back();
    expect([page.current.state.screen, location.search, phone.left]).toEqual(['welcome', '', false]);
  });

  it('the market too; each screen walked back to says itself again', async () => {
    page = await openFrontPage('/?go=market');
    expect([page.current.state.screen, location.search, phone.at]).toEqual(['market', '?go=market', 1]);
    await page.act((p) => p.actions.go('agents'));
    await page.act((p) => void p.actions.openProfile('amani-clearing'));
    expect([page.current.state.screen, location.pathname, location.search]).toEqual(['profile', '/@amani-clearing', '']);
    await phone.back();
    expect([page.current.state.screen, location.pathname, location.search]).toEqual(['agents', '/', '?go=agents']);
    await phone.back();
    expect([page.current.state.screen, location.search]).toEqual(['market', '?go=market']);
    await phone.back();
    expect([page.current.state.screen, location.search, phone.at]).toEqual(['welcome', '', 0]);
  });
});

/*
 * 2026-12-10 — A PARTICIPANT'S PAGE AT ITS OWN ADDRESS, AND THE MARKET WITH WHAT IT WAS ASKED (the coordinator's round 8). An
 * agent's page opened from the finder says `/@handle` while it is open — the address worth copying — and Back returns to the
 * finder with the finder's address, on the page's own path (a language's, /sw/). The market keeps its place, how far it looks
 * and which half is shown, checked as the finder's are, and a reload looks the place up again over that reach.
 */
describe('a participant’s page, and the market, at the address that opens them again', () => {
  const none = { specialism: '', place: '', country: '' };
  const at = (path: string, search = '', home?: string) => ({ path, search, hash: '', ...(home ? { home } : {}) });
  const shows = (screen: Screen, more: Partial<Shown> = {}): Shown => ({ screen, agentQuery: none, ...more });

  it('a page says its handle; the screens around it put the page’s own path back; a handle that is no handle is not written', () => {
    expect(screenAddress(shows('profile', { profileHandle: 'amani-clearing' }), at('/', '?go=agents&country=KE&invite=AB12'))).toBe('/@amani-clearing?invite=AB12');
    expect(screenAddress(shows('profile', { profileHandle: 'amani-clearing' }), at('/@amani-clearing'))).toBeNull();
    expect(screenAddress(shows('profile', { profileHandle: '../x' }), at('/'))).toBeNull();
    expect(screenAddress(shows('agents', { agentQuery: { ...none, country: 'KE' } }), at('/@amani-clearing', '?invite=AB12', '/sw/'))).toBe('/sw/?go=agents&country=KE&invite=AB12');
    expect(screenAddress(shows('welcome'), at('/@amani-clearing', '', '/sw/'))).toBe('/sw/');
    expect(screenAddress(shows('roles'), at('/@amani-clearing', '?invite=AB12', '/sw/'))).toBe('/sw/?invite=AB12');
    expect(screenAddress(shows('roles'), at('/sw/', '?invite=AB12'))).toBeNull();
  });

  it('opened from the finder, a page shows its handle; Back is the finder at its own address, then the front page', async () => {
    const ownSteps = vi.spyOn(history, 'pushState');
    page = await openFrontPage('/sw/?invite=AB12');
    await page.act((p) => p.actions.go('agents'));
    await page.act((p) => void p.actions.findAgentsBy({ country: 'KE' }));
    await page.act((p) => void p.actions.openProfile('@mombasa-clearing'));
    expect([page.current.state.screen, location.pathname, location.search, phone.at]).toEqual(['profile', '/sw/@mombasa-clearing', '?invite=AB12', 2]);
    await phone.back();
    expect([page.current.state.screen, location.pathname, location.search, phone.at]).toEqual(['agents', '/sw/', '?go=agents&country=KE&invite=AB12', 1]);
    await phone.back();
    expect([page.current.state.screen, location.pathname, location.search, phone.at]).toEqual(['welcome', '/sw/', '?invite=AB12', 0]);
    expect(ownSteps).not.toHaveBeenCalled();
  });

  it('opened at its handle, a page keeps it, the front page under it; a screen opened from it lets the handle go', async () => {
    page = await openFrontPage('/@amani-clearing');
    expect([page.current.state.screen, page.current.state.profileHandle, location.pathname, phone.at]).toEqual(['profile', 'amani-clearing', '/@amani-clearing', 1]);
    await page.act((p) => p.actions.go('roles'));
    expect([page.current.state.screen, location.pathname]).toEqual(['roles', '/']);
    await phone.back();
    expect([page.current.state.screen, location.pathname]).toEqual(['profile', '/@amani-clearing']);
    await phone.back();
    expect([page.current.state.screen, location.pathname, phone.left]).toEqual(['welcome', '/', false]);
  });

  it('the market’s address read back as it was written: only a place, one of its reaches, the series', () => {
    expect(MARKET_REACHES).toEqual([...MARKET_REACH_KM, null]);
    expect(readDeepLink('?go=market&where=Mombasa+port&reach=100&view=series')).toEqual({ go: 'market', where: 'Mombasa port', reach: 100, view: 'series' });
    expect(readDeepLink('?go=market&where=%20&reach=50&view=table')).toEqual({ go: 'market' });
    expect(readDeepLink('?go=market&reach=Infinity')).toEqual({ go: 'market' });
    expect(readDeepLink(`?go=market&where=${'y'.repeat(120)}`)).toEqual({ go: 'market', where: 'y'.repeat(80) });
    expect(screenAddress(shows('market', { market: { where: ' Mombasa ', reach: 300, view: 'series' } }), at('/sw/', '?invite=AB12'))).toBe('/sw/?go=market&where=Mombasa&reach=300&view=series&invite=AB12');
    expect(screenAddress(shows('market', { market: { where: null, reach: null, view: 'loads' } }), at('/', '?go=market'))).toBeNull();
    expect(screenAddress(shows('welcome'), at('/', '?go=market&where=Mombasa&reach=300&view=series'))).toBe('/');
    expect(screenAddress(shows('welcome'), at('/', '?go=market&where=Mombasa&reach=300&view=series&lang=sw'))).toBe('/?lang=sw');
  });

  it('the market’s place, reach and half follow it in the address, as replacements; Back is one step, to the front page', async () => {
    const server = standInFetch([
      ['/v1/sbg/geocode', { body: { location: { lat: -4.0437, lng: 39.6682 }, matched: 'Mombasa, Kenya' } }],
      ['/v1/sbg/market', { body: { items: [], basis: 'stand-in' } }],
      ['/v1/sbg/market', { body: { items: [], basis: 'stand-in' } }],
    ]);
    vi.stubGlobal('fetch', server.fetch);
    const ownSteps = vi.spyOn(history, 'pushState');
    page = await openFrontPage();
    await page.act((p) => p.actions.go('market'));
    await page.act((p) => p.actions.setMarketQuery('Mombasa'));
    // Typed and not yet looked up: the address waits for a place that was found.
    expect(location.search).toBe('?go=market');
    await page.act((p) => void p.actions.lookUpMarket());
    // Found: its name, and the point it was found at to two decimals (round 9).
    expect(location.search).toBe('?go=market&where=Mombasa&at=-4.04,39.67');
    // Another place typed and not looked up: the address still says the place the loads on screen are for, and its point.
    await page.act((p) => p.actions.setMarketQuery('Nairobi'));
    await page.act((p) => p.actions.setMarketReach(100));
    expect(location.search).toBe('?go=market&where=Mombasa&at=-4.04,39.67&reach=100');
    await page.act((p) => p.actions.setMarketView('series'));
    expect(location.search).toBe('?go=market&where=Mombasa&at=-4.04,39.67&reach=100&view=series');
    expect(phone.at).toBe(1);
    expect(ownSteps).not.toHaveBeenCalled();
    await phone.back();
    expect([page.current.state.screen, location.search, phone.at]).toEqual(['welcome', '', 0]);
  });

  it('reloaded with no point, the market looks its place up again over its reach, in the half it showed, the front page under it', async () => {
    const server = standInFetch([
      ['/v1/sbg/geocode', { body: { location: { lat: -4.04, lng: 39.67 }, matched: 'Mombasa, Kenya' } }],
      ['/v1/sbg/market', { body: { items: [], basis: 'stand-in' } }],
    ]);
    vi.stubGlobal('fetch', server.fetch);
    page = await openFrontPage('/?go=market&where=Mombasa&reach=100&view=series');
    const s = page.current.state;
    expect([s.screen, s.marketQuery, s.marketReach, s.marketView, s.marketAt]).toEqual(['market', 'Mombasa', 100, 'series', { lat: -4.04, lng: 39.67 }]);
    expect(server.asked('/v1/sbg/geocode')).toEqual([{ q: 'Mombasa' }]);
    expect(server.asked('/v1/sbg/market')).toEqual([{ lat: '-4.04', lng: '39.67', radiusKm: '100' }]);
    // Found again: from here the address carries its point too.
    expect(location.search).toBe('?go=market&where=Mombasa&at=-4.04,39.67&reach=100&view=series');
    expect(phone.at).toBe(1);
    await phone.back();
    expect([page.current.state.screen, location.search, phone.left]).toEqual(['welcome', '', false]);
  });
});

/*
 * 2026-12-10 — A PAGE IN ITS LANGUAGE, A PLACE AT ITS POINT (the coordinator's round 9). An agent's page carries the language it
 * was opened in (/sw/@handle, and nl, am, bg), read and served as a plain /@handle is; an unknown prefix is never written. The
 * market keeps the point its place was found at beside the name (`at=lat,lng`, two decimals), read as a hub invitation's
 * `near` is: a reload reads the market there without looking the name up again.
 */
describe('an agent’s page in its language, and the market at its point', () => {
  const none = { specialism: '', place: '', country: '' };
  const at = (path: string, search = '', home?: string) => ({ path, search, hash: '', ...(home ? { home } : {}) });
  const shows = (screen: Screen, more: Partial<Shown> = {}): Shown => ({ screen, agentQuery: none, ...more });

  it('a handle in any of the site’s languages is a page’s address; only those languages are ever written', () => {
    for (const p of ['/@amani', '/sw/@amani', '/nl/@amani/', '/am/@amani', '/bg/@amani']) expect({ p, yes: isHandlePath(p) }).toEqual({ p, yes: true });
    for (const p of ['/xx/@amani', '/sw/x/@amani', '/sw/@', '/sw/@-x', '/@amani/more']) expect({ p, yes: isHandlePath(p) }).toEqual({ p, yes: false });
    expect([languageHome('/bg/@amani'), languageHome('/@amani'), languageHome('/xx/')]).toEqual(['/bg/', '/', '/']);
    const amani = shows('profile', { profileHandle: 'amani' });
    expect(screenAddress(amani, at('/sw/', '?go=agents&invite=AB12'))).toBe('/sw/@amani?invite=AB12');
    expect(screenAddress(amani, at('/am/'))).toBe('/am/@amani');
    expect(screenAddress(amani, at('/'))).toBe('/@amani');
    expect(screenAddress(amani, at('/xx/'))).toBe('/@amani');
    expect(screenAddress(amani, at('/nl/@amani'))).toBeNull();
    // Back from a page opened at its handle: the front page, or the finder, in the page's language.
    expect(screenAddress(shows('welcome'), at('/nl/@amani'))).toBe('/nl/');
    expect(screenAddress(shows('agents'), at('/bg/@amani'))).toBe('/bg/?go=agents');
    // The language chosen on the page moves its address; a page with no address per language is left alone.
    expect(addressInLanguage('/sw/@amani', 'en')).toBe('/@amani');
    expect(addressInLanguage('/@amani', 'bg')).toBe('/bg/@amani');
    expect(addressInLanguage('/@amani', 'xx')).toBeNull();
    expect(addressInLanguage('/terms/', 'sw')).toBeNull();
  });

  it('opened at a handle in a language, the page is that participant’s, the front page under it in that language', async () => {
    page = await openFrontPage('/bg/@amani-clearing');
    expect([page.current.state.screen, page.current.state.profileHandle, location.pathname, phone.at]).toEqual(['profile', 'amani-clearing', '/bg/@amani-clearing', 1]);
    await phone.back();
    expect([page.current.state.screen, location.pathname, phone.left]).toEqual(['welcome', '/bg/', false]);
  });

  it('served by the host: somebody’s page is the frame of the site, a link under it the page of an order link, each in its language; the rest the front page', () => {
    const caddy = readFileSync('Caddyfile', 'utf8').replace(/\r\n/g, '\n');
    expect(caddy).toMatch(/# front door's own routes\.[^\n]*\n(\t\t#[^\n]*\n)*\t\thandle \{\n\t\t\ttry_files \{path\} \{path\}\/index\.html \/index\.html\n/);
    // A rule by its name: its pattern, tried here, and what it answers with.
    const rule = (name: string) => {
      const pattern = new RegExp(`@${name} (?:\\{[\\s\\S]*?)?path_regexp \\w+ (\\S+)`).exec(caddy)![1]!;
      const answer = new RegExp(`handle @${name} \\{\\n\\t+(?:rewrite \\*|try_files \\{path\\}/index\\.html) (\\S+)`).exec(caddy)![1]!;
      return (path: string) => {
        const m = new RegExp(pattern).exec(path);
        return m ? answer.replace(/\{re\.\w+\.1\}/, m[1] ?? '') : null;
      };
    };
    const [link, page, previewLink, previewPage] = ['orderLink', 'somebody', 'previewLink', 'previewPage'].map(rule) as Array<(path: string) => string | null>;
    // Every language of the site, held to the one list: a language added there is added to these rules.
    for (const lang of ['', ...PAGE_LOCALES.map((l) => `/${l}`)]) {
      expect([link!(`${lang}/order/ABCDE-FGHJK`), link!(`${lang}/@amani/ABCDEFGHJK/`), link!(`${lang}/@amani`)]).toEqual([`${lang}/order/index.html`, `${lang}/order/index.html`, null]);
      expect([page!(`${lang}/@amani-clearing`), page!(`${lang}/@amani/`), page!(`${lang}/@amani/ABCDE-FGHJK`)]).toEqual([`${lang}/page/index.html`, `${lang}/page/index.html`, null]);
      expect([previewLink!(`${lang}/@amani/ABCDE-FGHJK`), previewPage!(`${lang}/@amani`)]).toEqual(['/v1/sbg/order-links/ABCDE-FGHJK/card', '/v1/sbg/order-links/page/amani/card']);
    }
    for (const other of ['/order/', '/order/?example', '/towns/addis-ababa/', '/xx/@amani', '/@amani/more', '/']) expect([link!(other), page!(other), previewLink!(other), previewPage!(other)], other).toEqual([null, null, null, null]);
    // The page and the frame are two that the build makes, and the page reads what the rule let through.
    for (const p of ['/order/ABCDE-FGHJK', '/@amani/ABCDE-FGHJK']) expect(ORDER_PAGE.test(p), p).toBe(true);
    expect(WAIT_PAGE.test('/page/')).toBe(true);
  });

  it('a chat that fetches a preview is told what is sold; a buyer in the browser of that chat gets the page', () => {
    const caddy = readFileSync('Caddyfile', 'utf8');
    const said = [...caddy.matchAll(/header_regexp chat User-Agent "\(\?i\)([^"]+)"/g)].map((m) => m[1]!);
    expect(said).toHaveLength(2);
    expect(said[0]).toBe(said[1]);
    const chat = new RegExp(said[0]!, 'i');
    const fetches = ['WhatsApp/2.23.20.0 A', 'WhatsApp/2.24.1.1 I', 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)', 'TelegramBot (like TwitterBot)', 'Twitterbot/1.0', 'LinkedInBot/1.0 (compatible; Mozilla/5.0)', 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)', 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)'];
    const people = [
      'Mozilla/5.0 (Linux; Android 13; SM-A135F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
      'Mozilla/5.0 (Linux; Android 13; SM-A135F; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 Instagram 311.0.0.32.118 Android',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21A329 [FBAN/FBIOS;FBAV/440.0.0.38.109]',
      'Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/119.0.0.0 Mobile Safari/537.36 trill_320503 BytedanceWebview/d8a21c6',
    ];
    expect([fetches.filter((u) => !chat.test(u)), people.filter((u) => chat.test(u))]).toEqual([[], []]);
  });

  it('the market’s point read back as a hub invitation’s is: two numbers on the globe, and only beside a place', () => {
    expect(readDeepLink('?go=market&where=Mombasa&at=-4.04,39.67')).toEqual({ go: 'market', where: 'Mombasa', at: { lat: -4.04, lng: 39.67 } });
    expect(readDeepLink('?go=market&at=-4.04,39.67')).toEqual({ go: 'market' });
    for (const bad of ['95,10', '10,181', 'abc', '-4.04', '-4.04,39.67,1', '1e1,2']) expect({ bad, link: readDeepLink(`?go=market&where=Mombasa&at=${bad}`) }).toEqual({ bad, link: { go: 'market', where: 'Mombasa' } });
    expect([pointIn('-4.04,39.67'), pointIn(null)]).toEqual([{ lat: -4.04, lng: 39.67 }, null]);
    expect(readDeepLink('?join=mdp&near=-1.29,36.82')).toEqual({ join: 'mdp', near: { lat: -1.29, lng: 36.82 } });
    const found = { where: 'Mombasa', at: { lat: -4.0437, lng: 39.6682 }, reach: null, view: 'loads' as const };
    expect(screenAddress(shows('market', { market: found }), at('/'))).toBe('/?go=market&where=Mombasa&at=-4.04,39.67');
    expect(screenAddress(shows('market', { market: { ...found, where: null } }), at('/'))).toBe('/?go=market');
    expect(screenAddress(shows('welcome'), at('/', '?go=market&where=Mombasa&at=-4.04,39.67&lang=sw'))).toBe('/?lang=sw');
  });

  it('reloaded with its point, the market is read there at once: the name is not looked up again', async () => {
    const server = standInFetch([['/v1/sbg/market', { body: { items: [], basis: 'stand-in' } }]]);
    vi.stubGlobal('fetch', server.fetch);
    page = await openFrontPage('/?go=market&where=Mombasa&at=-4.04,39.67&reach=100');
    const s = page.current.state;
    expect([s.screen, s.marketQuery, s.marketAsked, s.marketReach, s.marketAt, s.marketState]).toEqual(['market', 'Mombasa', 'Mombasa', 100, { lat: -4.04, lng: 39.67 }, 'ready']);
    expect(server.asked('/v1/sbg/geocode')).toEqual([]);
    expect(server.asked('/v1/sbg/market')).toEqual([{ lat: '-4.04', lng: '39.67', radiusKm: '100' }]);
    expect(location.search).toBe('?go=market&where=Mombasa&at=-4.04,39.67&reach=100');
    expect(phone.at).toBe(1);
    await phone.back();
    expect([page.current.state.screen, location.search, phone.left]).toEqual(['welcome', '', false]);
  });
});

describe('the shell hands its screens to the navigation', () => {
  const src = readFileSync('src/apps/home/app.tsx', 'utf8');
  const body = src.slice(src.indexOf('export function App('));

  it('before anything is drawn, and the top bar’s arrow is the phone’s Back', () => {
    expect(body.length).toBeGreaterThan(1000);
    const call = body.search(/useHomeNav\(home\)/);
    expect(call).toBeGreaterThan(-1);
    expect(call).toBeLessThan(body.search(/\breturn\b/));
    const arrows = [...body.matchAll(/onBack=\{([^\n]*)\}/g)].map((m) => m[1]);
    expect(arrows).toHaveLength(1);
    expect(arrows[0]).toMatch(/\bnav\.back\(\)/);
    // Never a jump of its own to the front page, which would leave a step behind for Back to walk through.
    expect(arrows[0]).not.toMatch(/actions\.go\(/);
  });
});
