import { useEffect, useRef } from 'preact/hooks';
import { useScreenNav, type ScreenNav } from '../../shared/nav';
import type { HomeActions, HomeState, Screen } from './useHomeApp';

/**
 * 2026-12-10 — BACK, ON THE FRONT PAGE, AS AN APP MEANS IT (the owner: the front page's native feel, part 2).
 *
 * The front page moved between its screens by state alone, so the phone's Back (or an edge swipe) on the clearing-agent
 * finder left the site. Now it walks them as every other app here does (shared/nav.ts): each screen opened from the front
 * page is one step in the history, Back returns to the screen before, and the front page comes back scrolled to where it was
 * left. A sheet open over a screen holds a step of its own above it, so one Back closes the sheet first; a sign-up steps back
 * one step at a time (shared/ui/BackStep.tsx) before it is left. A shared address (`/?go=agents&country=KE`, `/?join=driver`,
 * `/?store=…`) opens its screen with the front page under it: Back from there is the front page, not off the site.
 *
 * Four screens are pages with addresses of their own — a town, the help, an about page, the directory — reached by a link
 * like any page of a website: the browser's own Back is theirs, and nothing is stacked on them.
 */

/** The screens that are pages at their own address: opened on one, the history is the browser's. */
export const ADDRESS_PAGES: readonly Screen[] = ['town', 'help', 'info', 'directory'];

/** The screens a shortcut on the installed front page's icon opens (vite.config.ts, the home app's shortcuts). */
export const LAUNCH: readonly Screen[] = ['signin', 'market', 'agents', 'roles'];

/** What a screen's address says about it: a page's handle, a note's fingerprint, a screen, the finder's choices. */
const HANDLE = /^\/@[A-Za-z0-9][A-Za-z0-9-]*\/?$/;
const FINDER = ['country', 'what', 'where'] as const;

/**
 * The front page's own address, from the one in the bar — or null when it is already that. A page's handle (`/@name`), a
 * note's fingerprint (`?note=`) and a screen with its choices (`?go=agents&country=KE`) belong to the screens they open, and
 * are let go when the front page is come back to.
 */
export function frontAddress(path: string, search: string, hash: string): string | null {
  const handle = HANDLE.test(path);
  const query = new URLSearchParams(search);
  const screen = query.has('go');
  if (!handle && !query.has('note') && !screen) return null;
  query.delete('note');
  if (screen) ['go', ...FINDER].forEach((k) => query.delete(k));
  const rest = query.toString();
  return `${handle ? '/' : path}${rest ? `?${rest}` : ''}${hash}`;
}

/**
 * 2026-12-10 — THE ADDRESS SAYS WHAT IS SHOWN (the coordinator's round 7). The clearing-agent finder keeps `?go=agents` and its
 * choices (`country`, `what`, `where`) in the address while it is shown, and the freight market `?go=market`, so a reload or a
 * link passed on opens them again (logic.ts readDeepLink) — with the front page under them, so Back still lands there. The front
 * page lets them go (frontAddress). Any other screen's address is left as it is. The address is rewritten, never added to: the
 * steps Back walks are the screens', not every choice made on one. Null when the bar already says it.
 */
export function screenAddress(screen: Screen, ask: { specialism: string; place: string; country: string }, path: string, search: string, hash: string): string | null {
  if (screen === 'welcome') return frontAddress(path, search, hash);
  if (screen !== 'agents' && screen !== 'market') return null;
  const kept = new URLSearchParams(search);
  ['note', 'go', ...FINDER].forEach((k) => kept.delete(k));
  const said = new URLSearchParams({ go: screen });
  if (screen === 'agents') {
    if (ask.country) said.set('country', ask.country);
    if (ask.specialism) said.set('what', ask.specialism);
    if (ask.place.trim()) said.set('where', ask.place.trim());
  }
  kept.forEach((v, k) => said.append(k, v));
  const want = `${HANDLE.test(path) ? '/' : path}?${said.toString()}${hash}`;
  return want === `${path}${search}${hash}` ? null : want;
}

/** The front page's screens, handed to the shared navigation. Called once in the app's shell, before anything is drawn. */
export function useHomeNav(home: { state: HomeState; actions: HomeActions; opened: boolean }): ScreenNav<Screen> {
  const { state, actions, opened } = home;
  const onPage = useRef(ADDRESS_PAGES.includes(state.screen)).current;
  const nav = useScreenNav<Screen>({
    screen: state.screen,
    home: 'welcome',
    ready: opened && !onPage,
    go: actions.go,
    back: (to) => actions.goBack(to),
    launch: LAUNCH,
  });
  // The page keeps each screen's place itself (shared/nav.ts). Left for another page of the site — the help, an about page —
  // the browser keeps the front page's place as it does on any site, so Back from that page finds it where it was.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mode = (m: 'auto' | 'manual') => () => {
      try {
        window.history.scrollRestoration = m;
      } catch {
        /* the browser keeps its own */
      }
    };
    const leave = mode('auto');
    const come = mode('manual');
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', come);
    return () => {
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', come);
    };
  }, []);
  return nav;
}
