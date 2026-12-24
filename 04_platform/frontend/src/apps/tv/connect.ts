import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { BUSINESS_SCREEN_KEY, HUB_SCREEN_KEY, keepScreenKey, screenKeyKept, SHOP_SCREEN_KEY } from '../../shared/tv/screenKeys';
import { tvCodeOf } from '../../shared/tv/tvCode';
import type { TvApi } from './api';

/** How often a screen asks whether the phone has scanned its code. */
export const POLL_MS = 3000;
/** With no answer, it asks again after this long — twice as long each time, up to the most. */
export const RETRY_MS = 5000;
export const RETRY_MOST_MS = 60_000;
/** A code lives ten minutes. After this many with nobody there, the screen stops asking and offers a new one: an hour. */
export const CODES_MOST = 6;

/**
 * WHAT THIS PAGE IS, by its address and by what the screen keeps. `phone`: the square code was scanned with a phone's own camera, and
 * the phone is asked which app it works with. `hub`: a hub's screen, whose board the Hub app shows. `board`: a business's. `shop`: a
 * shop's. Else the code to connect it — `off` where its key was just refused.
 */
export type TvPage = { at: 'phone'; code: string } | { at: 'hub' } | { at: 'board'; key: string } | { at: 'shop'; key: string } | { at: 'connect'; off: boolean };

/** Whose board a screen shows. */
export type TvKind = 'hub' | 'business' | 'shop';

export function pageOf(search: string, kept: { hub: string | null; business: string | null; shop?: string | null }): TvPage {
  const p = new URLSearchParams(search);
  const code = tvCodeOf(p.get('c'));
  if (code) return { at: 'phone', code };
  if (kept.hub) return { at: 'hub' };
  if (kept.business) return { at: 'board', key: kept.business };
  if (kept.shop) return { at: 'shop', key: kept.shop };
  return { at: 'connect', off: p.get('off') === '1' };
}

export const keysKept = () => ({ hub: screenKeyKept(HUB_SCREEN_KEY), business: screenKeyKept(BUSINESS_SCREEN_KEY), shop: screenKeyKept(SHOP_SCREEN_KEY) });

/** One board a screen: connected to a hub it forgets the business or the shop it was of, and so for each. */
export function keepConnected(kind: TvKind, key: string): void {
  keepScreenKey(HUB_SCREEN_KEY, kind === 'hub' ? key : null);
  keepScreenKey(BUSINESS_SCREEN_KEY, kind === 'business' ? key : null);
  keepScreenKey(SHOP_SCREEN_KEY, kind === 'shop' ? key : null);
}

export interface Connecting {
  /** The code to show, or null: being asked for. */
  code: string | null;
  noSignal: boolean;
  /** Nobody came for an hour: it stopped, until somebody presses "Show a new code". */
  paused: boolean;
  again: () => void;
}

/**
 * A SCREEN NOT CONNECTED YET: it asks for a code, shows it, and asks every few seconds whether a phone scanned it. A code that ran
 * out is replaced by itself. The server says when one is gone — also when it was connected in the last second — so a screen never
 * goes by its own clock, which a television often has wrong.
 */
export function useConnect(api: TvApi, onConnected: (kind: TvKind, key: string) => void): Connecting {
  const [code, setCode] = useState<string | null>(null);
  const [noSignal, setNoSignal] = useState(false);
  const [paused, setPaused] = useState(false);
  const [round, setRound] = useState(0);
  const told = useRef(onConnected);
  told.current = onConnected;

  useEffect(() => {
    let on = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wait = (ms: number) => new Promise<void>((done) => (timer = setTimeout(done, ms)));
    /** Said and waited out: longer each time it fails, so a screen left on all night does not hammer a server that is away. */
    let failed = 0;
    const noAnswer = async () => {
      setNoSignal(true);
      await wait(Math.min(RETRY_MOST_MS, RETRY_MS * 2 ** failed));
      failed += 1;
    };
    const answered = () => {
      failed = 0;
      setNoSignal(false);
    };
    const run = async () => {
      for (let shown = 0; shown < CODES_MOST; ) {
        const asked = await api.ask();
        if (!on) return;
        if (asked.error || !asked.data) {
          await noAnswer();
          if (!on) return;
          continue;
        }
        answered();
        shown += 1;
        setCode(asked.data.code);
        for (;;) {
          await wait(POLL_MS);
          if (!on) return;
          const r = await api.collect(asked.data.secret);
          if (!on) return;
          if (r.error || !r.data) {
            await noAnswer();
            if (!on) return;
            continue;
          }
          answered();
          if (r.data.state === 'connected' && r.data.key && r.data.kind) return told.current(r.data.kind, r.data.key);
          if (r.data.state !== 'waiting') break;
        }
        setCode(null);
      }
      setPaused(true);
    };
    void run();
    return () => {
      on = false;
      if (timer) clearTimeout(timer);
    };
  }, [api, round]);

  const again = useCallback(() => {
    setPaused(false);
    setCode(null);
    setRound((n) => n + 1);
  }, []);
  return { code, noSignal, paused, again };
}
