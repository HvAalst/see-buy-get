import type { WallBoardView } from './wallScreen';

/*
 * 2026-12-09 — A WALL SCREEN TAKES A NEW VERSION BY ITSELF, AT NIGHT (hub plan, recommended; settled by common practice: a kiosk or a
 * signage screen updates in a quiet hour, never mid-shift, and comes back on its own). Nobody taps a wall screen, so the Hub app's
 * "new version" button is never pressed there. The screen asks now and then whether a new version waits, and takes it only:
 *   - in the hub's quiet hour, 03:00 to 04:00 on the hub's own clock (the board says it; the screen's own where the hub has none);
 *   - when the hub's live view has shown no work on the floor for the last 15 minutes, and the board has not moved;
 *   - with signal: its last read of the board went through and the browser says it is online.
 * A reload that does not go through leaves the board as it was, with the time it was read, and is tried again a few minutes later.
 * The last board is kept on the screen, so a screen that opens again with no signal shows it, saying when it was read.
 * The screen's key and what it may open do not change: the board and the live view, nothing else.
 */

/** The quiet hour on the hub's clock, in minutes of its day: from 03:00 to before 04:00. */
export const WALL_QUIET_FROM_MIN = 3 * 60;
export const WALL_QUIET_TO_MIN = 4 * 60;
/** No reload while the floor showed work this recently. */
export const WALL_WORK_QUIET_MS = 15 * 60_000;
/** How often the screen asks whether a new version of the app waits. */
export const WALL_VERSION_ASK_MS = 60 * 60_000;
/** How often, while a new version waits, the screen looks whether it may take it now (and tries again after one that failed). */
export const WALL_RELOAD_LOOK_MS = 5 * 60_000;

/** The live view's word for work on the floor: a parcel sorted, a bag dropped, filled, closed or loaded. */
export const WORK_LIVE = 'floor';

/** Where the screen keeps its last board, with when it was read. Forgotten with its key. */
export const WALL_BOARD_KEY = 'glos-mdp-wall-board';

/** Minutes into the day on a clock: the hub's zone, or the screen's own where none is said (or the zone is not one). */
export function minutesOnClock(now: number, zone?: string): number {
  if (zone) {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(now));
      const hour = Number(parts.find((p) => p.type === 'hour')?.value) % 24;
      const minute = Number(parts.find((p) => p.type === 'minute')?.value);
      if (Number.isFinite(hour) && Number.isFinite(minute)) return hour * 60 + minute;
    } catch {
      /* a zone the browser does not know: the screen's own clock */
    }
  }
  const d = new Date(now);
  return d.getHours() * 60 + d.getMinutes();
}

/** Is it the hub's quiet hour now? */
export function inQuietHour(now: number, zone?: string): boolean {
  const m = minutesOnClock(now, zone);
  return m >= WALL_QUIET_FROM_MIN && m < WALL_QUIET_TO_MIN;
}

export interface WallReloadAsk {
  /** A new version of the app is waiting. */
  waiting: boolean;
  now: number;
  /** The hub's clock, from the board. */
  zone?: string;
  /** When the floor last showed work (the live view, or the board moving), or null. */
  lastWorkAt: number | null;
  /** The last read of the board did not go through. */
  stale: boolean;
  /** The browser says it is online. */
  online: boolean;
}

/** May the screen take the new version now? Only waiting, in the quiet hour, the floor still, and with signal. */
export function wallMayReload(ask: WallReloadAsk): boolean {
  if (!ask.waiting || ask.stale || !ask.online) return false;
  if (!inQuietHour(ask.now, ask.zone)) return false;
  return ask.lastWorkAt === null || ask.now - ask.lastWorkAt >= WALL_WORK_QUIET_MS;
}

/** Did the board move between two reads: parcels to sort, or a bag on the floor changed? Work, as the live view's "floor" is. */
export function boardMoved(before: WallBoardView | null, after: WallBoardView): boolean {
  if (!before) return false;
  const bags = (v: WallBoardView) => (v.bags ?? []).map((b) => `${b.code}:${b.status}:${b.unitsUsed}`).sort().join('|');
  return (before.toSort ?? 0) !== (after.toSort ?? 0) || bags(before) !== bags(after);
}

/** The board this screen read last, and when: null where none is kept. */
export function wallBoardKept(): { board: WallBoardView; readAt: number } | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(WALL_BOARD_KEY);
    if (!raw) return null;
    const kept = JSON.parse(raw) as { board?: WallBoardView; readAt?: number };
    return kept && kept.board && typeof kept.readAt === 'number' ? { board: kept.board, readAt: kept.readAt } : null;
  } catch {
    return null;
  }
}

/** Keep the board just read — or forget it (null), with the screen's key. */
export function keepWallBoard(board: WallBoardView | null, readAt?: number): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (board) localStorage.setItem(WALL_BOARD_KEY, JSON.stringify({ board, readAt }));
    else localStorage.removeItem(WALL_BOARD_KEY);
  } catch {
    /* a browser that keeps nothing: the board is read again when the screen opens */
  }
}

/** A new version, as the screen is told of it: whether one waits, and how to take it (the page reloads on the new version). */
export interface WallUpdate {
  waiting: boolean;
  apply: () => Promise<void>;
  /** The clock, and how often to look: a test's own. */
  now?: () => number;
  lookEveryMs?: number;
}
