import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { saidError, type SbgError } from '../../../lib/sbg';
import { readerLocale, useT } from '../../../shared/i18n';
import { openLive, type LiveState } from '../../../shared/live';
import { Button, Card, Note, refusalSentence, TopBar } from '../../../shared/ui';
import { mdpConfig } from '../api';
import { FLOOR_LIVE, gatherLive, readEvery } from '../hubLive';
import { BOARD_TICK_MS, WALL_READ_MS } from '../wall';
import { boardReadOfWall, createWallScreenApi, keepWallScreen, wallScreenKept, type WallBoardView, type WallScreenApi } from '../wallScreen';
import { boardMoved, dayOnClock, keepWallBoard, markWallReloaded, nightAfterLook, NO_NIGHT, versionFileWaits, wallBoardKept, wallMayReload, wallReloadedOn, WALL_RELOAD_LOOK_MS, WALL_VERSION_ASK_MS, WORK_LIVE, type AppVersionFile, type WallUpdate } from '../wallUpdate';
import { FloorBoard, readLine, useNow, type BoardRead } from './FloorBoard';
import { useScreenAwake } from './WallBoard';

/** A refusal that says the screen's key, or its sign-in, no longer opens the board: asked again, or forgotten. */
const shutOut = (e: SbgError) => e.status === 401 || e.status === 403;

export interface PairedWallRun {
  /** The key this screen holds, or null: not paired (yet, or any more). */
  key: string | null;
  board: WallBoardView | null;
  read: BoardRead | null;
  stale: boolean;
  live: LiveState;
  /** Why the code typed paired nothing, in the reader's language. */
  problem: string | null;
  /** This screen was taken off the hub's wall screens: its key forgotten. */
  takenOff: boolean;
  busy: boolean;
  pair: (code: string) => Promise<void>;
  /** 2026-12-09 — when the floor last showed work: the live view's "floor", or the board moving between two reads. */
  lastWorkAt: number | null;
}

/**
 * 2026-12-09 — A PAIRED WALL SCREEN, RUN (weakness A2): the code typed or carried by the address is given for the screen's key, kept
 * on the screen; the key gives a sign-in that opens the board and the hub's live view only; the board is read at once, again when the
 * live view says the floor changed, and slowly by itself. A sign-in that ended is asked for again with the key; a key the hub took
 * off is forgotten, and the screen says so. With no signal it keeps what it showed, says when it read it, and asks again.
 */
export function usePairedWall(
  api: WallScreenApi,
  { asked, liveUrl, clientId, liveFetch, clock }: { asked: string | null; liveUrl: string; clientId?: string; liveFetch?: typeof fetch; clock?: () => number },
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
  const [problem, setProblem] = useState<string | null>(null);
  const [takenOff, setTakenOff] = useState(false);
  const [busy, setBusy] = useState(false);
  const [again, setAgain] = useState(0);

  const pair = useCallback(
    async (code: string) => {
      if (!code.trim()) return;
      setBusy(true);
      setProblem(null);
      const r = await api.claim(code);
      setBusy(false);
      if (r.error || !r.data?.key) return setProblem(refusalSentence(r.error ?? saidError('')));
      keepWallScreen(r.data.key);
      setTakenOff(false);
      setToken(null);
      setKey(r.data.key);
    },
    [api],
  );

  // The code the address carried: given at once, once.
  useEffect(() => {
    if (asked) void pair(asked);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      if (topics.some((t) => FLOOR_LIVE.includes(t))) void loadRef.current();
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

  return { key, board, read, stale, live, problem, takenOff, busy, pair, lastWorkAt };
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

/** The browser's own fetch, one function for every render (an effect's dependency). */
const pageFetch: typeof fetch = (u, i) => fetch(u, i);

/**
 * 2026-12-10 — A NEW VERSION, LEARNED OF WITHOUT A SERVICE WORKER: the app's version.json read now and every hour (`on` only where the
 * browser keeps no worker); another version than the page's own is one waiting. With no signal it is asked again the next hour.
 */
export function useVersionFile(on: boolean, own: string, url: string, fetchFn: typeof fetch = pageFetch, everyMs = WALL_VERSION_ASK_MS): boolean {
  const [waits, setWaits] = useState(false);
  useEffect(() => {
    if (!on || !own) return;
    let live = true;
    const ask = async () => {
      try {
        const r = await fetchFn(url, { cache: 'no-store' });
        if (!r.ok) return;
        const file = (await r.json()) as AppVersionFile;
        if (live && versionFileWaits(own, file)) setWaits(true);
      } catch {
        /* no signal, or not the file: asked again within the hour */
      }
    };
    void ask();
    const timer = window.setInterval(() => void ask(), everyMs);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [on, own, url, fetchFn, everyMs]);
  return waits;
}

/**
 * 2026-12-09 — THE PAIRED WALL SCREEN (weakness A2): the page a screen on the floor shows, with nobody signed in on it. Not paired:
 * it asks for the code from the Hub app. Paired: the hub's wall board, read from metres away, with nothing to tap; a closed hub
 * says only that it is closed.
 */
export function PairedWall({ onLeave, asked, api, liveUrl, liveFetch, update }: { onLeave: () => void; asked: string | null; api?: WallScreenApi; liveUrl?: string; liveFetch?: typeof fetch; update?: WallUpdate }) {
  const t = useT();
  const config = useMemo(() => mdpConfig(), []);
  const wallApi = useMemo(() => api ?? createWallScreenApi(config), [api, config]);
  const run = usePairedWall(wallApi, { asked, liveUrl: liveUrl ?? `${config.baseUrl.replace(/\/$/, '')}/v1/sbg/live`, clientId: config.clientId, liveFetch, clock: update?.now });
  useWallReload(run, run.key ? update : undefined);
  const now = useNow(BOARD_TICK_MS);
  const [code, setCode] = useState('');
  useScreenAwake();

  if (!run.key) {
    return (
      <div class="app app--sections">
        <TopBar title={t('mdp.appTitle')} subtitle={t('mdp.wallScreen.subtitle')} />
        <main class="app__scroll app__scroll--nonav">
          <form
            class="scr"
            onSubmit={(e) => {
              e.preventDefault();
              void run.pair(code);
            }}
          >
            <h1 class="scr__title">{t('mdp.wallScreen.title')}</h1>
            <p class="scr__lede">{t('mdp.wallScreen.lede')}</p>
            {run.takenOff ? <Note tone="warn" icon="warning" title={t('mdp.wallScreen.takenOff')} /> : null}
            {run.problem ? <Note tone="danger" icon="warning" title={run.problem} /> : null}
            <Card>
              <div class="field">
                <label class="field__label" for="wall-code">
                  {t('mdp.wallScreen.codeLabel')}
                </label>
                <input
                  id="wall-code"
                  class="input mono"
                  value={code}
                  onInput={(e) => setCode(e.currentTarget.value)}
                  autocomplete="off"
                  autocapitalize="characters"
                  spellcheck={false}
                  enterkeyhint="go"
                  maxLength={20}
                />
              </div>
            </Card>
            <div class="scr__cta">
              <Button type="submit" disabled={!code.trim()} busy={run.busy}>
                {t('mdp.wallScreen.pair')}
              </Button>
            </div>
            <Button variant="link" icon="power" onClick={onLeave}>
              {t('mdp.wallScreen.back')}
            </Button>
          </form>
        </main>
      </div>
    );
  }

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
      <footer class="wall__foot">
        <p class="wall__read" role="status">
          {readLine(read, t)}
        </p>
        <p class="wall__screen">{t('mdp.wallScreen.named', { name: run.board.screenName })}</p>
      </footer>
    </div>
  );
}
