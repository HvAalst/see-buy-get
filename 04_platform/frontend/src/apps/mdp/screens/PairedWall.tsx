import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { SbgError } from '../../../lib/sbg';
import { readerLocale, useT } from '../../../shared/i18n';
import { openLive, type LiveState } from '../../../shared/live';
import { FullScreen } from '../../../shared/tv/FullScreen';
import { NoticeBand } from '../../../shared/tv/NoticeBand';
import { mdpConfig } from '../api';
import { gatherLive, readEvery, WALL_LIVE } from '../hubLive';
import { BOARD_TICK_MS, WALL_READ_MS } from '../wall';
import { boardReadOfWall, createWallScreenApi, keepWallScreen, wallScreenKept, type WallBoardView, type WallScreenApi } from '../wallScreen';
import { boardMoved, dayOnClock, keepWallBoard, markWallReloaded, nightAfterLook, NO_NIGHT, wallBoardKept, wallMayReload, wallReloadedOn, WALL_RELOAD_LOOK_MS, WORK_LIVE, type WallUpdate } from '../wallUpdate';
import { FloorBoard, readLine, useNow, type BoardRead } from './FloorBoard';
import { useScreenAwake } from './WallBoard';

/** A refusal that says the screen's key, or its sign-in, no longer opens the board: asked again, or forgotten. */
const shutOut = (e: SbgError) => e.status === 401 || e.status === 403;

export interface PairedWallRun {
  /** The key this screen holds, or null: taken off the hub's screens. */
  key: string | null;
  board: WallBoardView | null;
  read: BoardRead | null;
  stale: boolean;
  live: LiveState;
  /** This screen was taken off the hub's wall screens: its key forgotten. */
  takenOff: boolean;
  /** 2026-12-09 — when the floor last showed work: the live view's "floor", or the board moving between two reads. */
  lastWorkAt: number | null;
}

/**
 * 2026-12-09 — A PAIRED WALL SCREEN, RUN (weakness A2): the key it was given at seebuyget.com/tv gives a sign-in that opens the board and the hub's live view only; the board is read at once, again when the
 * live view says the floor changed, and slowly by itself. A sign-in that ended is asked for again with the key; a key the hub took
 * off is forgotten, and the screen says so. With no signal it keeps what it showed, says when it read it, and asks again.
 */
export function usePairedWall(
  api: WallScreenApi,
  { liveUrl, clientId, liveFetch, clock }: { liveUrl: string; clientId?: string; liveFetch?: typeof fetch; clock?: () => number },
): PairedWallRun {
  // The clock work on the floor is timed by: the one the quiet hour is read on (a test's own, or the browser's).
  const clockRef = useRef(clock ?? Date.now);
  clockRef.current = clock ?? Date.now;
  const [key, setKey] = useState<string | null>(() => wallScreenKept());
  const [token, setToken] = useState<string | null>(null);
  // 2026-12-09 — the board this screen read last, kept on it: shown at once on opening again, as of when it was read, until read anew.
  const [kept] = useState(() => (wallScreenKept() ? wallBoardKept() : null));
  const [board, setBoard] = useState<WallBoardView | null>(() => kept?.board ?? null);
  const [read, setRead] = useState<BoardRead | null>(() => (kept ? boardReadOfWall(kept.board, kept.readAt) : null));
  const [stale, setStale] = useState(() => Boolean(kept));
  const [lastWorkAt, setLastWorkAt] = useState<number | null>(null);
  const boardRef = useRef<WallBoardView | null>(board);
  const [live, setLive] = useState<LiveState>('off');
  const [takenOff, setTakenOff] = useState(false);
  const [again, setAgain] = useState(0);

  const forget = useCallback(() => {
    keepWallScreen(null);
    keepWallBoard(null);
    boardRef.current = null;
    setKey(null);
    setToken(null);
    setBoard(null);
    setRead(null);
    setTakenOff(true);
  }, []);

  // The key, for a sign-in that opens the board alone. Taken off: forgotten. No signal: asked again a while later.
  useEffect(() => {
    if (!key || token) return;
    let on = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void api.session(key).then((r) => {
      if (!on) return;
      if (r.error) {
        if (shutOut(r.error)) return forget();
        setStale(true);
        timer = setTimeout(() => setAgain((n) => n + 1), WALL_READ_MS);
        return;
      }
      setToken(r.data?.token?.access_token ?? null);
    });
    return () => {
      on = false;
      if (timer) clearTimeout(timer);
    };
  }, [api, key, token, again, forget]);

  const load = useCallback(async () => {
    if (!token) return;
    const r = await api.board(token);
    if (r.error) {
      // Its sign-in ended, or the screen was taken off: the key is asked again, and forgotten if the hub took it off.
      if (shutOut(r.error)) return setToken(null);
      return setStale(true);
    }
    if (!r.data) return;
    const at = Date.now();
    // The board moved since the last read: work on the floor, as the live view's "floor" says it.
    if (boardMoved(boardRef.current, r.data)) setLastWorkAt(clockRef.current());
    boardRef.current = r.data;
    keepWallBoard(r.data, at);
    setBoard(r.data);
    setRead(boardReadOfWall(r.data, at));
    setStale(false);
  }, [api, token]);
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (!token) return;
    const timer = window.setInterval(() => void loadRef.current(), readEvery(live, WALL_READ_MS));
    const back = () => void loadRef.current();
    window.addEventListener('online', back);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', back);
    };
  }, [token, live]);

  // The hub's live view, with the screen's own sign-in: told the floor changed, the board reads again; shut out, it reads at once,
  // which asks the key again.
  useEffect(() => {
    if (!token) return;
    const gathered = gatherLive((topics) => {
      // 2026-12-09 — work on the floor (a parcel sorted, a bag dropped, filled, closed or loaded): no new version for a while.
      if (topics.includes(WORK_LIVE)) setLastWorkAt(clockRef.current());
      if (topics.some((t) => WALL_LIVE.includes(t))) void loadRef.current();
    });
    const stream = openLive({
      url: liveUrl,
      clientId,
      token: async () => token,
      onTopics: (topics, said) => gathered.tell(topics, said),
      onState: (now) => {
        setLive(now);
        if (now === 'off') void loadRef.current();
      },
      ...(liveFetch ? { fetch: liveFetch } : {}),
    });
    return () => {
      stream.close();
      gathered.stop();
      setLive('off');
    };
  }, [token, liveUrl, clientId, liveFetch]);

  return { key, board, read, stale, live, takenOff, lastWorkAt };
}

/**
 * 2026-12-09 — A NEW VERSION TAKEN AT NIGHT, BY ITSELF (wallUpdate.ts): while one waits, the screen looks every few minutes whether
 * it may take it — the hub's quiet hour, no work on the floor of late, the board read with signal — and then reloads on it. A reload
 * that does not go through changes nothing on the screen: the board stays, with when it was read, and it is tried again.
 * 2026-12-10 — each look also measures tonight's quiet hour; a night never still enough is followed by the first lull as long as its
 * stillest stretch. A reload is marked with the hub's day before it is tried, and the mark forgotten if it fails: once a day at most.
 */
export function useWallReload(run: Pick<PairedWallRun, 'board' | 'stale' | 'lastWorkAt'>, update: WallUpdate | undefined): void {
  const facts = useRef(run);
  facts.current = run;
  const updateRef = useRef(update);
  updateRef.current = update;
  const trying = useRef(false);
  const night = useRef(NO_NIGHT);
  const waiting = Boolean(update?.waiting);
  const every = update?.lookEveryMs ?? WALL_RELOAD_LOOK_MS;
  useEffect(() => {
    if (!waiting) return;
    const look = async () => {
      const u = updateRef.current;
      const f = facts.current;
      if (!u || trying.current) return;
      const online = typeof navigator === 'undefined' || navigator.onLine !== false;
      const now = (u.now ?? Date.now)();
      const zone = f.board?.clock;
      night.current = nightAfterLook(night.current, { now, zone, lastWorkAt: f.lastWorkAt });
      const missedNight = night.current.missed ? { stillestMs: night.current.stillestMs } : null;
      // 2026-12-10 — the hour its owner fixed, where one is: the board says it.
      const fixedHour = f.board?.reloadHour ?? null;
      if (!wallMayReload({ waiting: u.waiting, now, zone, lastWorkAt: f.lastWorkAt, stale: f.stale || !f.board, online, missedNight, reloadedOn: wallReloadedOn(), fixedHour })) return;
      trying.current = true;
      markWallReloaded(dayOnClock(now, zone));
      try {
        await u.apply();
      } catch {
        /* no signal, or the browser would not: the board stays as it is, the day's mark is forgotten, and the next look tries again */
        markWallReloaded(null);
      } finally {
        trying.current = false;
      }
    };
    void look();
    const timer = window.setInterval(() => void look(), every);
    return () => window.clearInterval(timer);
  }, [waiting, every]);
}

/** The hour of a line on the wall, by the hub's own clock where the server said which it keeps. */
function hourOnWall(iso: string, clock: string | undefined): string {
  const hour: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };
  try {
    return new Date(iso).toLocaleTimeString(readerLocale(), { ...hour, ...(clock ? { timeZone: clock } : {}) });
  } catch {
    return new Date(iso).toLocaleTimeString(readerLocale(), hour);
  }
}

/**
 * 2026-12-09 — THE PAIRED WALL SCREEN (weakness A2): the page a screen on the floor shows, with nobody signed in on it: the hub's
 * wall board, read from metres away, with nothing to tap but "Full screen"; a closed hub says only that it is closed. 2026-12-24 —
 * taken off, it hands over to `onOff`: seebuyget.com/tv, which says so and shows a new code.
 */
export function PairedWall({ onOff, api, liveUrl, liveFetch, update }: { onOff: () => void; api?: WallScreenApi; liveUrl?: string; liveFetch?: typeof fetch; update?: WallUpdate }) {
  const t = useT();
  const config = useMemo(() => mdpConfig(), []);
  const wallApi = useMemo(() => api ?? createWallScreenApi(config), [api, config]);
  const run = usePairedWall(wallApi, { liveUrl: liveUrl ?? `${config.baseUrl.replace(/\/$/, '')}/v1/sbg/live`, clientId: config.clientId, liveFetch, clock: update?.now });
  useWallReload(run, run.key ? update : undefined);
  const now = useNow(BOARD_TICK_MS);
  useScreenAwake();
  const off = useRef(onOff);
  off.current = onOff;
  useEffect(() => {
    if (run.takenOff) off.current();
  }, [run.takenOff]);
  // 2026-12-25 — how far the server's clock is ahead of this screen's, measured as each board arrives: a line is new by the
  // server's clock, since a television's own is often wrong.
  const said = run.board?.now;
  const ahead = useMemo(() => (said ? Date.parse(said) - Date.now() : 0), [said]);

  if (!run.key) return null;

  if (!run.board || !run.read) {
    return (
      <div class="wall">
        <p class="wall__read" role="status">
          {run.stale ? t('mdp.wallScreen.noSignal') : t('mdp.wallScreen.opening')}
        </p>
      </div>
    );
  }

  // A hub not open: that it is closed, and nothing else.
  if (run.board.closed) {
    return (
      <div class="wall wall--closed">
        <h1 class="wall__title">{t('mdp.wallScreen.closed', { hub: run.board.hubName })}</h1>
        <p class="wall__read">{t('mdp.wallScreen.closedLede')}</p>
      </div>
    );
  }

  const read: BoardRead = { ...run.read, stale: run.stale };
  return (
    <div class="wall">
      <header class="wall__head">
        <h1 class="wall__title">{t('mdp.wall.title', { hub: run.board.hubName })}</h1>
        <p class="wall__clock">{new Date(now).toLocaleTimeString(readerLocale(), { hour: '2-digit', minute: '2-digit' })}</p>
      </header>
      <FloorBoard size="wall" read={read} bags={read.bags} toSort={read.toSort} now={now} />
      {/* 2026-12-25 — what the hub ticked for this screen, said the moment it happens; nothing where nothing is new. */}
      <NoticeBand notices={run.board.notices} sound={run.board.sound !== false} ahead={ahead} timeOf={(iso) => hourOnWall(iso, run.board?.clock)} />
      <footer class="wall__foot">
        <p class="wall__read" role="status">
          {readLine(read, t)}
        </p>
        <p class="wall__screen">{t('mdp.wallScreen.named', { name: run.board.screenName })}</p>
        <FullScreen />
      </footer>
    </div>
  );
}
