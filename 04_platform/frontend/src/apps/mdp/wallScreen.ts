import { publicRequest, type components, type Result, type SbgConfig } from '../../lib/sbg';
import type { BoardRead } from './screens/FloorBoard';
import type { HubCutOffsView } from './outOnTime';
import type { HubAttentionView } from './wall';

/*
 * 2026-12-09 — A WALL SCREEN PAIRED ONCE (weakness A2). A screen on the floor — a television's browser, a computer — shows the hub's
 * wall board by itself, with nobody signed in on it. Its owner or a supervisor gets a one-time code on the Hub app (Settings, then
 * "Wall screens"), good for ten minutes; the screen types it, or opens the link its square code carries, and is given its own key,
 * this once. The key is kept on the screen; with it the screen asks for a sign-in that opens the wall board and the hub's live view
 * and nothing else (every other door refuses it). Taken off by the owner or a supervisor, its key stops working at once, and the
 * screen says so and asks for a new code.
 */

export type WallPairedView = components['schemas']['WallPairedView'];
export type WallSessionView = components['schemas']['WallSessionView'];
export type WallBoardView = components['schemas']['WallBoardView'];
export type WallScreensView = components['schemas']['WallScreensView'];
export type WallScreenView = components['schemas']['WallScreenView'];
export type WallPairCodeView = components['schemas']['WallPairCodeView'];

/** Where the screen keeps its key: on the screen, for good, until it is taken off. A person's sign-in is never kept here. */
export const WALL_SCREEN_KEY = 'glos-mdp-wall-screen';
/** The address's part that carries a code (`?wall=K7M2P9QX`), or with nothing after it, opens the page that asks for one. */
export const WALL_PARAM = 'wall';
/** The name the hub's own sign-in pairs under, as the server says it; said in the reader's language. */
export const PAIRED_BY_OWNER = 'the owner';

/** The key this screen was given, or null. */
export function wallScreenKept(): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(WALL_SCREEN_KEY);
  } catch {
    return null;
  }
}

/** Keep this screen's key — or forget it (null). */
export function keepWallScreen(key: string | null): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (key) localStorage.setItem(WALL_SCREEN_KEY, key);
    else localStorage.removeItem(WALL_SCREEN_KEY);
  } catch {
    /* a browser that keeps nothing: the screen is paired until the page is closed */
  }
}

/** The code the address carries: null with none; '' where it asks for the page that takes one. */
export function wallCodeAsked(search: string): string | null {
  const params = new URLSearchParams(search);
  if (!params.has(WALL_PARAM)) return null;
  return (params.get(WALL_PARAM) ?? '').trim();
}

/**
 * The address with the code taken out — kept out of the browser's history once used — still asking for a wall screen's page, so a
 * reload stays on it (`ask`); or with nothing of a wall screen left in it, back to the Hub app.
 */
export function wallAddress(href: string, ask: boolean): string {
  const url = new URL(href);
  url.searchParams.delete(WALL_PARAM);
  const rest = url.searchParams.toString();
  const search = ask ? `?${rest ? `${rest}&` : ''}${WALL_PARAM}` : rest ? `?${rest}` : '';
  return url.pathname + search + url.hash;
}

/** The link a pairing code's square code carries: the Hub app's own address with the code. */
export function wallLink(origin: string, pathname: string, code: string): string {
  return `${origin}${pathname}?${WALL_PARAM}=${encodeURIComponent(code)}`;
}

/** Whether this page is a wall screen's: it holds a key, or the address asks to pair one. */
export function pairedWallMode(search: string, kept: string | null): boolean {
  return Boolean(kept) || wallCodeAsked(search) !== null;
}

/** The three calls a wall screen makes, none with a person's sign-in: the code for its key, the key for a sign-in, the board. */
export function createWallScreenApi(config: SbgConfig, doFetch?: typeof fetch) {
  return {
    claim: (code: string): Promise<Result<WallPairedView>> => publicRequest<WallPairedView>(config, '/v1/sbg/wall-screens/pair', { body: { code: code.trim() }, ...(doFetch ? { fetch: doFetch } : {}) }),
    session: (key: string): Promise<Result<WallSessionView>> => publicRequest<WallSessionView>(config, '/v1/sbg/wall-screens/session', { body: { key }, ...(doFetch ? { fetch: doFetch } : {}) }),
    board: (bearer: string): Promise<Result<WallBoardView>> => publicRequest<WallBoardView>(config, '/v1/sbg/wall-screens/board', { method: 'GET', bearer, ...(doFetch ? { fetch: doFetch } : {}) }),
  };
}
export type WallScreenApi = ReturnType<typeof createWallScreenApi>;

/** What the board shows, from the wall screen's one read: its late bags as the "Needs attention" rows the board reads them from. */
export function boardReadOfWall(view: WallBoardView, at: number): BoardRead {
  const attention = { items: (view.late ?? []).map((l) => ({ kind: l.kind, bag: l.bag, since: l.since, ...(l.to ? { to: l.to } : {}) })) } as unknown as HubAttentionView;
  return {
    bags: view.bags ?? [],
    toSort: view.toSort ?? 0,
    cutOffs: (view.cutOffs ?? null) as HubCutOffsView | null,
    attention,
    coming: view.coming ?? 0,
    readAt: at,
    stale: false,
  };
}

/** Who paired or took off a screen, in the reader's words: the hub's owner said as such, a supervisor by their name. */
export function byWhom(by: string | undefined, owner: string): string {
  return !by || by === PAIRED_BY_OWNER ? owner : by;
}
