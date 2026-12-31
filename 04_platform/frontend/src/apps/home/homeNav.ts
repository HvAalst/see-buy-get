import { useEffect, useRef } from 'preact/hooks';
import { useScreenNav, type ScreenNav } from '../../shared/nav';
import { hasLanguages, isPageLocale, pathIn, splitLocale } from './sitePaths';
import type { HomeActions, HomeState, MarketReach, Screen } from './useHomeApp';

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
 * Seven screens are pages with addresses of their own — a town, the help, an about page, the directory, an invitation, a legal adviser's,
 * an order link's — reached by a link like any page of a website: the browser's own Back is theirs, and nothing is stacked on them.
 */

/** The screens that are pages at their own address: opened on one, the history is the browser's. */
export const ADDRESS_PAGES: readonly Screen[] = ['town', 'help', 'info', 'directory', 'invitation', 'advice', 'order', 'selling'];

/** The screens a shortcut on the installed front page's icon opens (vite.config.ts, the home app's shortcuts). */
export const LAUNCH: readonly Screen[] = ['signin', 'market', 'agents', 'roles'];

/** What a screen's address says about it: a page's handle, a note's fingerprint, a screen, the finder's and the market's choices. */
const HANDLE_AT = /^\/@[A-Za-z0-9][A-Za-z0-9-]*\/?$/;
const HANDLE_NAME = /^[A-Za-z0-9][A-Za-z0-9-]*$/;
/** The words in an address that belong to the screen it opens (`?go=`, and the finder's and the market's choices). */
export const SCREEN_WORDS = ['go', 'country', 'what', 'where', 'spot', 'at', 'reach', 'view'] as const;

/**
 * A participant's page at its own address: `/@name`, or in one of the site's languages, `/sw/@name` (2026-12-10, the
 * coordinator's round 9). Only the languages the site is built in (sitePaths.ts): `/xx/@name` is no page's address.
 */
export const isHandlePath = (path: string): boolean => HANDLE_AT.test(splitLocale(path).rest);
const HANDLE = { test: isHandlePath };

/** The front page's path in the language a path is in: `/sw/@name` → `/sw/`, `/@name` → `/`. */
export const languageHome = (path: string): string => pathIn(splitLocale(path).locale, '/');

/**
 * 2026-11-18 — a page built in every language keeps its address in the language it is read in (/sw/about/ in Kiswahili), so a
 * reload, a bookmark or a shared link opens it in that language; 2026-12-10 — a participant's page too (/sw/@name). The path
 * for the language now read, or null when the bar already says it or the page has no address per language. (App, app.tsx.)
 */
export function addressInLanguage(path: string, locale: string): string | null {
  const { rest } = splitLocale(path);
  if (!hasLanguages(rest) && !isHandlePath(rest)) return null;
  const want = pathIn(isPageLocale(locale) ? locale : 'en', rest);
  return want === path ? null : want;
}

/**
 * The front page's own address, from the one in the bar — or null when it is already that. A page's handle (`/@name`), a
 * note's fingerprint (`?note=`) and a screen with its choices (`?go=agents&country=KE`) belong to the screens they open, and
 * are let go when the front page is come back to. `home` is the path the page had before a participant's page took the bar
 * (a language's, `/sw/`).
 */
export function frontAddress(path: string, search: string, hash: string, home = languageHome(path)): string | null {
  const handle = HANDLE.test(path);
  const query = new URLSearchParams(search);
  const screen = query.has('go');
  if (!handle && !query.has('note') && !screen) return null;
  query.delete('note');
  if (screen) SCREEN_WORDS.forEach((k) => query.delete(k));
  const rest = query.toString();
  return `${handle ? home : path}${rest ? `?${rest}` : ''}${hash}`;
}

/** What is on screen, as far as its address says it. */
export interface Shown {
  screen: Screen;
  agentQuery: { specialism: string; place: string; placeId?: string; country: string };
  /** The participant whose page is open (its handle, without the '@'). */
  profileHandle?: string | null;
  /** The market: the place looked up once it placed (null before) and the point it placed at, how far, and which half. */
  market?: { where: string | null; at?: { lat: number; lng: number } | null; reach: MarketReach; view: 'loads' | 'series' };
}

/**
 * 2026-12-10 — THE ADDRESS SAYS WHAT IS SHOWN (the coordinator's rounds 7 and 8). The clearing-agent finder keeps `?go=agents`
 * and its choices (`country`, `what`, `where`) in the address while it is shown; the freight market `?go=market` with the
 * place it was asked about (`where`), how far it looks (`reach`, in km; none is the whole market) and the series
 * (`view=series`); a participant's page its own address, `/@handle`. A reload or a link passed on opens them again
 * (logic.ts readDeepLink, the handle effect in useHomeApp.ts) — with the front page under them, so Back still lands there.
 * The front page lets them go (frontAddress), and any other screen opened over a participant's page puts the page's own
 * path back. The address is rewritten, never added to: the steps Back walks are the screens', not every choice made on one.
 * Null when the bar already says it.
 */
export function screenAddress(shown: Shown, at: { path: string; search: string; hash: string; home?: string }): string | null {
  const { screen } = shown;
  const { path, search, hash } = at;
  const home = at.home ?? languageHome(path);
  const base = HANDLE.test(path) ? home : path;
  const was = `${path}${search}${hash}`;
  const unless = (want: string) => (want === was ? null : want);
  if (screen === 'welcome') return frontAddress(path, search, hash, home);
  const kept = new URLSearchParams(search);
  ['note', ...SCREEN_WORDS].forEach((k) => kept.delete(k));
  const rest = kept.toString();
  if (screen === 'profile') {
    const handle = shown.profileHandle ?? '';
    if (!HANDLE_NAME.test(handle)) return null;
    // In the language the page was opened from (round 9): /sw/@name from the Kiswahili front page; English at the root.
    const language = splitLocale(HANDLE.test(path) ? path : base).locale;
    return unless(`${pathIn(language, `/@${handle}`)}${rest ? `?${rest}` : ''}${hash}`);
  }
  if (screen !== 'agents' && screen !== 'market') {
    // Another screen opened over a participant's page (a sign-up from its button): the page's handle is not this screen's.
    if (!HANDLE.test(path)) return null;
    const left = new URLSearchParams(search);
    SCREEN_WORDS.forEach((k) => left.delete(k));
    const others = left.toString();
    return unless(`${home}${others ? `?${others}` : ''}${hash}`);
  }
  const said = new URLSearchParams({ go: screen });
  if (screen === 'agents') {
    const ask = shown.agentQuery;
    if (ask.country) said.set('country', ask.country);
    if (ask.specialism) said.set('what', ask.specialism);
    if (ask.place.trim()) said.set('where', ask.place.trim());
    if (ask.place.trim() && ask.placeId) said.set('spot', ask.placeId);
  } else if (shown.market) {
    const m = shown.market;
    if (m.where?.trim()) {
      said.set('where', m.where.trim());
      // The point the place was found at (round 9), beside its name: a reload reads the market there without looking the
      // name up again. Only with a found place — never on its own, never for a place typed and not yet looked up.
      if (m.at) said.set('at', `${m.at.lat.toFixed(2)},${m.at.lng.toFixed(2)}`);
    }
    if (m.reach != null) said.set('reach', String(m.reach));
    if (m.view === 'series') said.set('view', 'series');
  }
  kept.forEach((v, k) => said.append(k, v));
  // A comma needs no escaping in an address; `at=-4.04,39.67` reads as written.
  return unless(`${base}?${said.toString().replace(/%2C/g, ',')}${hash}`);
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
