import { useEffect, useState } from 'preact/hooks';
import type { SbgClient } from '../../../lib/sbg';
import type { LiveState } from '../../../shared/live';
import { readerLocale, useT } from '../../../shared/i18n';
import { Button } from '../../../shared/ui';
import type { MdpView } from '../types';
import { BOARD_TICK_MS, WALL_READ_MS } from '../wall';
import { FloorBoard, readLine, useBoardReads, useNow } from './FloorBoard';

/** Where this tab keeps that it is a wall board, and of which hub: for the tab alone, so a reload keeps it and a closed browser forgets it. */
export const WALL_KEY = 'glos-mdp-wall';

/** The hub this tab is the wall board of, or null. */
export function wallKept(): string | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(WALL_KEY);
  } catch {
    return null;
  }
}

/** This tab becomes the wall board of a hub — or stops being one (null). */
export function keepWall(hubDid: string | null): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (hubDid) sessionStorage.setItem(WALL_KEY, hubDid);
    else sessionStorage.removeItem(WALL_KEY);
  } catch {
    /* a browser that keeps nothing: the wall lasts until the tab reloads */
  }
}

type WakeLockSentinel = { release: () => Promise<void> };
type WakeLockNavigator = Navigator & { wakeLock?: { request: (kind: 'screen') => Promise<WakeLockSentinel> } };

/** A wall board keeps its screen awake where the browser lets it — and asks again when the page is shown again. */
export function useScreenAwake(): void {
  useEffect(() => {
    if (typeof navigator === 'undefined' || typeof document === 'undefined') return;
    const nav = navigator as WakeLockNavigator;
    if (!nav.wakeLock) return;
    let held: WakeLockSentinel | null = null;
    let live = true;
    const ask = () => {
      if (document.visibilityState !== 'visible') return;
      nav.wakeLock!.request('screen').then(
        (s) => (live ? (held = s) : void s.release()),
        () => undefined,
      );
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', ask);
      void held?.release().catch(() => undefined);
    };
  }, []);
}

/**
 * 2026-12-09 — THE WALL BOARD (hub plan part 8): a page for a screen on the floor, read from metres away — the bays, how full each
 * bag is, the next cut-off and the late bags — read again as the floor changes (the hub's live view, 2026-12-09), and by itself every
 * 45 seconds while that is not open. Signed in by the hub's owner or a supervisor
 * on that screen, and it can do nothing: no scanning, no settings, no menu, no name of a person. The one way off it signs the
 * screen out, so it is never a way around a person's PIN.
 */
export function WallBoard({ sbg, hub, onLeave, live = 'off' }: { sbg: SbgClient | null; hub: Pick<MdpView, 'mdpId' | 'name'> | null; onLeave: () => void; live?: LiveState }) {
  const t = useT();
  // A sign-in that ended while the board was up: the screen is signed out, and says so as any sign-in screen does.
  // 2026-12-09 — read again as the hub's live view says its floor changed; slowly by itself while it is open (weakness A).
  const read = useBoardReads(sbg, hub?.mdpId, { floor: true, everyMs: WALL_READ_MS, onSignedOut: onLeave, live });
  const now = useNow(BOARD_TICK_MS);
  const [asking, setAsking] = useState(false);
  useScreenAwake();
  return (
    <div class="wall">
      <header class="wall__head">
        <h1 class="wall__title">{hub ? t('mdp.wall.title', { hub: hub.name }) : t('mdp.wall.nothingYet')}</h1>
        <p class="wall__clock">{new Date(now).toLocaleTimeString(readerLocale(), { hour: '2-digit', minute: '2-digit' })}</p>
      </header>
      <FloorBoard size="wall" read={read} bags={read.bags} toSort={read.toSort} now={now} />
      <footer class="wall__foot">
        <p class="wall__read" role="status">
          {readLine(read, t)}
        </p>
        {asking ? (
          <div class="wall__leaving">
            <p>{t('mdp.wall.leaveAsk')}</p>
            <div class="btnrow">
              <Button full={false} chevron={false} onClick={onLeave}>
                {t('mdp.wall.leaveYes')}
              </Button>
              <Button variant="link" icon="check" full={false} onClick={() => setAsking(false)}>
                {t('mdp.wall.leaveNo')}
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="link" icon="power" full={false} onClick={() => setAsking(true)}>
            {t('mdp.wall.leave')}
          </Button>
        )}
      </footer>
    </div>
  );
}
