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

/**
 * The front page's own address, from the one in the bar — or null when it is already that. A page's handle (`/@name`) and a
 * note's fingerprint (`?note=`) belong to the screens they open, and are let go when the front page is come back to.
 */
export function frontAddress(path: string, search: string, hash: string): string | null {
  const handle = /^\/@[A-Za-z0-9][A-Za-z0-9-]*\/?$/.test(path);
  const query = new URLSearchParams(search);
  if (!handle && !query.has('note')) return null;
  query.delete('note');
  const rest = query.toString();
  return `${handle ? '/' : path}${rest ? `?${rest}` : ''}${hash}`;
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
