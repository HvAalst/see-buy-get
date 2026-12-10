import type { WallBoardView } from './wallScreen';

/*
 * 2026-12-09 — A WALL SCREEN TAKES A NEW VERSION BY ITSELF, AT NIGHT (hub plan, recommended; settled by common practice: a kiosk or a
 * signage screen updates in a quiet hour, never mid-shift, and comes back on its own). Nobody taps a wall screen, so the Hub app's
 * "new version" button is never pressed there. The screen asks now and then whether a new version waits, and takes it only:
 *   - in the hub's quiet hour, 03:00 to 04:00 on the hub's own clock (the board says it; the screen's own where the hub has none);
 *   - when the hub's live view has shown no work on the floor for the last 15 minutes, and the board has not moved;
 *   - with signal: its last read of the board went through and the browser says it is online.
 * A reload that does not go through leaves the board as it was, with the time it was read, and is tried again a few minutes later.
 * 2026-12-10 — a hub that works round the clock may never be still 15 minutes in its quiet hour. Then, as a deferred update is taken
 * at the next maintenance lull (common practice for signage on 24-hour floors), the screen takes it at its first later lull as long
 * as the stillest stretch it saw that night — never shorter than 5 minutes, never asked longer than 15. And at most once a day on the
 * hub's clock: a version that is still "waiting" after a reload (a browser that kept the old page) is not taken again in a loop.
 * A browser with no service worker (a television's) learns of a new version from the app's version.json instead, read every hour.
 * The last board is kept on the screen, so a screen that opens again with no signal shows it, saying when it was read.
 * 2026-12-10 — the hub's owner may fix the hour instead (the coordinator: the quiet hour found by itself stays the default). Then the
 * screen takes a waiting version within that hour of the hub's clock, once a day, with signal — whatever the floor is doing, as
 * the owner chose that hour knowing their floor — and no quiet hour or later lull is looked for.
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
/** After a night never still for 15 minutes: the shortest lull the screen takes a new version in, later that day. */
export const WALL_LULL_LEAST_MS = 5 * 60_000;
/** Where the screen keeps the hub's day it last reloaded on, so it reloads at most once a day. */
export const WALL_RELOADED_KEY = 'glos-mdp-wall-reloaded';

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

/** The day on the hub's clock, YYYY-MM-DD: the screen's own where none is said (or the zone is not one). */
export function dayOnClock(now: number, zone?: string): string {
  if (zone) {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
    } catch {
      /* a zone the browser does not know: the screen's own clock */
    }
  }
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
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
  /** 2026-12-10 — the quiet hour passed tonight with the version waiting and the floor never still enough: its stillest stretch. */
  missedNight?: { stillestMs: number } | null;
  /** The hub's day the screen last reloaded on (dayOnClock), or null. */
  reloadedOn?: string | null;
  /** 2026-12-10 — the hour of the hub's clock (0–23) its owner fixed for new versions (the board's `reloadHour`), or none. */
  fixedHour?: number | null;
}

/** Is it within the hour the hub's owner fixed, on the hub's clock? */
export function inFixedHour(now: number, hour: number, zone?: string): boolean {
  const m = minutesOnClock(now, zone);
  return m >= hour * 60 && m < (hour + 1) * 60;
}

/** An hour the owner may fix: a whole hour of the day, 0 to 23. */
export const isWallHour = (h: unknown): h is number => typeof h === 'number' && Number.isInteger(h) && h >= 0 && h <= 23;

/** The lull a version waits for after a night that was never still: as long as that night's stillest stretch, 5 to 15 minutes. */
export function lullAfterNight(stillestMs: number): number {
  return Math.min(WALL_WORK_QUIET_MS, Math.max(WALL_LULL_LEAST_MS, stillestMs));
}

/**
 * May the screen take the new version now? Only waiting, with signal, not already once today; in the quiet hour with the floor still
 * for 15 minutes — or, after a night never that still, in a later lull as long as its stillest stretch. With an hour its owner fixed:
 * within that hour, and only then.
 */
export function wallMayReload(ask: WallReloadAsk): boolean {
  if (!ask.waiting || ask.stale || !ask.online) return false;
  if (ask.reloadedOn && ask.reloadedOn === dayOnClock(ask.now, ask.zone)) return false;
  if (isWallHour(ask.fixedHour)) return inFixedHour(ask.now, ask.fixedHour, ask.zone);
  const still = ask.lastWorkAt === null ? Number.POSITIVE_INFINITY : ask.now - ask.lastWorkAt;
  if (inQuietHour(ask.now, ask.zone)) return still >= WALL_WORK_QUIET_MS;
  return Boolean(ask.missedNight) && still >= lullAfterNight(ask.missedNight!.stillestMs);
}

/** What the screen has seen of tonight's quiet hour: whether it passed with the version waiting, and its stillest stretch. */
export interface WallNight {
  /** The hub's day of the quiet hour seen, or null. */
  day: string | null;
  stillestMs: number;
  /** The quiet hour is over and no reload came of it. */
  missed: boolean;
}
export const NO_NIGHT: WallNight = { day: null, stillestMs: 0, missed: false };

/** One look at the clock and the floor, while a version waits: tonight's quiet hour measured, and marked missed once it is over. */
export function nightAfterLook(night: WallNight, look: { now: number; zone?: string; lastWorkAt: number | null }): WallNight {
  const day = dayOnClock(look.now, look.zone);
  if (inQuietHour(look.now, look.zone)) {
    const still = look.lastWorkAt === null ? WALL_WORK_QUIET_MS : Math.max(0, look.now - look.lastWorkAt);
    const begun = night.day === day && !night.missed ? night : { day, stillestMs: 0, missed: false };
    return { ...begun, stillestMs: Math.max(begun.stillestMs, still) };
  }
  // Past the quiet hour of the night it watched (later that day): missed. A new day's look before its quiet hour keeps it so.
  if (night.day && !night.missed && minutesOnClock(look.now, look.zone) >= WALL_QUIET_TO_MIN && night.day === day) return { ...night, missed: true };
  return night;
}

/** The hub's day this screen last reloaded on, kept on it — or null. */
export function wallReloadedOn(): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(WALL_RELOADED_KEY);
  } catch {
    return null;
  }
}

/** Mark a reload for the hub's day — or forget the mark (null), when the reload did not go through. */
export function markWallReloaded(day: string | null): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (day) localStorage.setItem(WALL_RELOADED_KEY, day);
    else localStorage.removeItem(WALL_RELOADED_KEY);
  } catch {
    /* a browser that keeps nothing: once a day is then kept by the quiet hour alone */
  }
}

/** The app's version.json, as a build writes it: { "version": "…" }. */
export interface AppVersionFile {
  version?: string;
}

/** Is a version newer than the page's own waiting, by the version file? Only a file read whole that names another. */
export function versionFileWaits(own: string, file: AppVersionFile | null): boolean {
  return Boolean(own && file && typeof file.version === 'string' && file.version && file.version !== own);
}

/**
 * Reload on the new version, for a browser with no service worker: only once the app's own page answers (with no signal the browser
 * would show its own error page on the wall, so the reload is not tried: the board stays and it is tried again later).
 */
export async function reloadWithSignal(pageUrl: string, fetchFn: typeof fetch, reload: () => void): Promise<void> {
  const r = await fetchFn(pageUrl, { cache: 'no-store' });
  if (!r.ok) throw new Error(`the page answered ${r.status}`);
  reload();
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
