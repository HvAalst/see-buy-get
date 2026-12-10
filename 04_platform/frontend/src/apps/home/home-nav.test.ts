// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { act } from 'preact/test-utils';
import { useState } from 'preact/hooks';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackStack, setBackStackForTests, useBackLayer, type HistoryPort } from '../../shared/nav';
import { resetLaunchForTests } from '../../shared/launch';
import { runHook, settle } from '../../shared/hookHarness';
import { standInFetch } from './hookHarness';
import { ADDRESS_PAGES, frontAddress, screenAddress, useHomeNav } from './homeNav';
import { readDeepLink } from './logic';
import { useHomeApp } from './useHomeApp';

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
    page = await openFrontPage('/?go=agents&country=KE');
    expect([page.current.state.screen, page.current.state.agentQuery.country]).toEqual(['agents', 'KE']);
    // The address says the finder while it is shown (round 7), so a reload opens it again.
    expect(location.search).toBe('?go=agents&country=KE');
    expect(phone.at).toBe(1);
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
    expect(ADDRESS_PAGES).toEqual(['town', 'help', 'info', 'directory']);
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
});

/*
 * 2026-12-10 — THE ADDRESS SAYS WHAT IS SHOWN (the coordinator's round 7). The finder keeps `?go=agents` and its choices in the
 * address while it is shown, and the market `?go=market`: a reload, or the link passed on, opens them again — still with the
 * front page under them, so Back lands there. The address is rewritten, never added to: a choice is no step for Back.
 */
describe('the finder and the market, in the address while they are shown', () => {
  const none = { specialism: '', place: '', country: '' };

  it('written as the screen shows, the finder with what it was asked; let go on the front page; any other screen left alone', () => {
    expect(screenAddress('agents', none, '/', '', '')).toBe('/?go=agents');
    expect(screenAddress('agents', { specialism: 'vehicles', place: ' Mombasa port ', country: 'KE' }, '/sw/', '?invite=AB12', '')).toBe('/sw/?go=agents&country=KE&what=vehicles&where=Mombasa+port&invite=AB12');
    expect(screenAddress('market', { ...none, country: 'KE' }, '/', '?go=agents&country=KE', '')).toBe('/?go=market');
    expect(screenAddress('agents', { ...none, country: 'KE' }, '/', '?go=agents&country=KE', '')).toBeNull();
    expect(screenAddress('welcome', none, '/', '?go=agents&country=KE&what=vehicles&where=Mombasa&invite=AB12', '')).toBe('/?invite=AB12');
    expect(screenAddress('profile', none, '/@amani', '', '')).toBeNull();
    expect(screenAddress('verify', none, '/', '?note=ab12', '')).toBeNull();
  });

  it('read back as it was written: only what the finder could have said, as a link anybody could change', () => {
    expect(readDeepLink('?go=agents&country=KE&what=vehicles&where=Mombasa+port')).toEqual({ go: 'agents', country: 'KE', specialism: 'vehicles', where: 'Mombasa port' });
    expect(readDeepLink('?go=agents&what=anything&where=%20%20')).toEqual({ go: 'agents' });
    expect(readDeepLink(`?go=agents&where=${'x'.repeat(200)}`)).toEqual({ go: 'agents', where: 'x'.repeat(80) });
  });

  it('the finder’s choices follow it in the address, as replacements: Back is still one step, to the front page', async () => {
    page = await openFrontPage();
    await page.act((p) => p.actions.go('agents'));
    expect(location.search).toBe('?go=agents');
    await page.act((p) => void p.actions.findAgentsBy({ country: 'UG', specialism: 'vehicles', place: 'Malaba' }));
    expect(location.search).toBe('?go=agents&country=UG&what=vehicles&where=Malaba');
    await page.act((p) => void p.actions.findAgentsBy({ country: 'KE' }));
    expect(location.search).toBe('?go=agents&country=KE');
    expect(phone.at).toBe(1);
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

  it('the market too; and a screen opened from the finder leaves the address alone', async () => {
    page = await openFrontPage('/?go=market');
    expect([page.current.state.screen, location.search, phone.at]).toEqual(['market', '?go=market', 1]);
    await page.act((p) => p.actions.go('agents'));
    await page.act((p) => void p.actions.openProfile('amani-clearing'));
    expect([page.current.state.screen, location.search]).toEqual(['profile', '?go=agents']);
    await phone.back();
    await phone.back();
    expect([page.current.state.screen, location.search]).toEqual(['market', '?go=market']);
    await phone.back();
    expect([page.current.state.screen, location.search, phone.at]).toEqual(['welcome', '', 0]);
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
