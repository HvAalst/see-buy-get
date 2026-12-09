import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { saidError, type SbgError } from '../../../lib/sbg';
import { readerLocale, useT } from '../../../shared/i18n';
import { openLive, type LiveState } from '../../../shared/live';
import { Button, Card, Note, refusalSentence, TopBar } from '../../../shared/ui';
import { mdpConfig } from '../api';
import { FLOOR_LIVE, gatherLive, readEvery } from '../hubLive';
import { BOARD_TICK_MS, WALL_READ_MS } from '../wall';
import { boardReadOfWall, createWallScreenApi, keepWallScreen, wallScreenKept, type WallBoardView, type WallScreenApi } from '../wallScreen';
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
}

/**
 * 2026-12-09 — A PAIRED WALL SCREEN, RUN (weakness A2): the code typed or carried by the address is given for the screen's key, kept
 * on the screen; the key gives a sign-in that opens the board and the hub's live view only; the board is read at once, again when the
 * live view says the floor changed, and slowly by itself. A sign-in that ended is asked for again with the key; a key the hub took
 * off is forgotten, and the screen says so. With no signal it keeps what it showed, says when it read it, and asks again.
 */
export function usePairedWall(api: WallScreenApi, { asked, liveUrl, clientId, liveFetch }: { asked: string | null; liveUrl: string; clientId?: string; liveFetch?: typeof fetch }): PairedWallRun {
  const [key, setKey] = useState<string | null>(() => wallScreenKept());
  const [token, setToken] = useState<string | null>(null);
  const [board, setBoard] = useState<WallBoardView | null>(null);
  const [read, setRead] = useState<BoardRead | null>(null);
  const [stale, setStale] = useState(false);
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
    setBoard(r.data);
    setRead(boardReadOfWall(r.data, Date.now()));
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

  return { key, board, read, stale, live, problem, takenOff, busy, pair };
}

/**
 * 2026-12-09 — THE PAIRED WALL SCREEN (weakness A2): the page a screen on the floor shows, with nobody signed in on it. Not paired:
 * it asks for the code from the Hub app. Paired: the hub's wall board, read from metres away, with nothing to tap; a closed hub
 * says only that it is closed.
 */
export function PairedWall({ onLeave, asked, api, liveUrl, liveFetch }: { onLeave: () => void; asked: string | null; api?: WallScreenApi; liveUrl?: string; liveFetch?: typeof fetch }) {
  const t = useT();
  const config = useMemo(() => mdpConfig(), []);
  const wallApi = useMemo(() => api ?? createWallScreenApi(config), [api, config]);
  const run = usePairedWall(wallApi, { asked, liveUrl: liveUrl ?? `${config.baseUrl.replace(/\/$/, '')}/v1/sbg/live`, clientId: config.clientId, liveFetch });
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
            <Button variant="link" onClick={onLeave}>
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
