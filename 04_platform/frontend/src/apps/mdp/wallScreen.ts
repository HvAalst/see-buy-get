import { publicRequest, type components, type Result, type SbgConfig } from '../../lib/sbg';
import type { BoardRead } from './screens/FloorBoard';
import type { HubCutOffsView } from './outOnTime';
import type { HubAttentionView } from './wall';
import { HUB_SCREEN_KEY, keepScreenKey, screenKeyKept } from '../../shared/tv/screenKeys';

/*
 * 2026-12-09 — A WALL SCREEN PAIRED ONCE (weakness A2). A screen on the floor — a television's browser, a computer — shows the hub's
 * wall board by itself, with nobody signed in on it. 2026-12-24 — the way round the owner asked for: the screen opens seebuyget.com/tv
 * and shows a square code, good for ten minutes; the hub's owner or a supervisor scans it in the Hub app (Hub settings, "Wall
 * screens"), and the screen is given its own key, this once. The key is kept on the screen; with it the screen asks for a sign-in
 * that opens the wall board and the hub's live view and nothing else (every other door refuses it). Taken off by the owner or a
 * supervisor, its key stops working at once: the screen goes back to seebuyget.com/tv, says so, and shows a new code.
 */

export type WallSessionView = components['schemas']['WallSessionView'];
export type WallBoardView = components['schemas']['WallBoardView'];
export type WallScreensView = components['schemas']['WallScreensView'];
export type WallScreenView = components['schemas']['WallScreenView'];

/** The address's part that asks for the wall board (`/mdp/?wall`, shared/tv/tvCode.ts HUB_WALL): the Hub app itself opens without it. */
export const WALL_PARAM = 'wall';
/** The name the hub's own sign-in pairs under, as the server says it; said in the reader's language. */
export const PAIRED_BY_OWNER = 'the owner';

/** The key this screen was given, or null. */
export const wallScreenKept = (): string | null => screenKeyKept(HUB_SCREEN_KEY);

/** Keep this screen's key — or forget it (null). */
export const keepWallScreen = (key: string | null): void => keepScreenKey(HUB_SCREEN_KEY, key);

/**
 * What this page is: the hub's wall board, where the address asks for it and the screen holds a key; the way to connect one, where
 * it asks and holds none; else the Hub app — also on a computer that was connected as a screen, so nobody is shut out of the app by it.
 */
export function wallPageOf(search: string, kept: string | null): 'board' | 'connect' | 'app' {
  if (!new URLSearchParams(search).has(WALL_PARAM)) return 'app';
  return kept ? 'board' : 'connect';
}

/** The two calls a wall screen makes, neither with a person's sign-in: its key for a sign-in, and the board. */
export function createWallScreenApi(config: SbgConfig, doFetch?: typeof fetch) {
  return {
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
