import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Result } from '../../lib/sbg';
import { Icon } from '../../shared/ui';
import { takeVersion } from '../../shared/takeVersion';
import { reloadWithSignal, useVersionFile } from '../../shared/versionFile';
import { dayOnClock, markWallReloaded, wallMayReload, wallReloadedOn, WALL_RELOAD_LOOK_MS } from '../mdp/wallUpdate';
import { PAGE_MS, pageAt, rowsThatFit } from './board';

/*
 * 2026-12-24 — WHAT EVERY BOARD ON A TELEVISION DOES, a business's and a shop's alike: it reads itself again and again and says so
 * when it could not; it goes by the server's clock; it takes a new version by itself at night; and a list too long for the screen
 * turns its pages, since nobody scrolls a television.
 */

/** This build's version, as the build wrote it (vite.config.ts); empty where none was (a test's run). */
declare const __SBG_BUILD__: string | undefined;
const OWN_BUILD = typeof __SBG_BUILD__ === 'string' ? __SBG_BUILD__ : '';

/** What the last read brought, and by how much the server's clock is ahead of this screen's. */
export interface Read<B> {
  board: B;
  ahead: number;
}

/**
 * The board, read now, every `every` milliseconds, and as soon as the line is back. A key that was taken off is refused: `onOff`.
 * Anything else that goes wrong keeps what was read, said with its hour — never a board that looks current and is not.
 */
export function useBoardRead<B extends { now: string }>(load: (key: string) => Promise<Result<B>>, key: string, every: number, onOff: () => void): { read: Read<B> | null; stale: boolean } {
  const [read, setRead] = useState<Read<B> | null>(null);
  const [stale, setStale] = useState(false);
  const off = useRef(onOff);
  off.current = onOff;
  useEffect(() => {
    let on = true;
    const look = async () => {
      const r = await load(key);
      if (!on) return;
      if (r.error || !r.data) {
        if (r.error?.status === 401) {
          on = false;
          return off.current();
        }
        return setStale(true);
      }
      setRead({ board: r.data, ahead: Date.parse(r.data.now) - Date.now() });
      setStale(false);
    };
    void look();
    const timer = window.setInterval(() => void look(), every);
    const back = () => void look();
    window.addEventListener('online', back);
    return () => {
      on = false;
      window.clearInterval(timer);
      window.removeEventListener('online', back);
    };
  }, [load, key, every]);
  return { read, stale };
}

/** The moment, by the server's clock: a television's own is often wrong. Moves every ten seconds. */
export function useMoment(ahead: number): number {
  const [, look] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => look((n) => n + 1), 10_000);
    return () => window.clearInterval(timer);
  }, []);
  return Date.now() + ahead;
}

/**
 * A new version of this page, taken by itself between three and four at night on the board's clock, as a hub's wall screen does.
 * A board that fills the screen takes it in place and goes on filling it (shared/takeVersion.ts).
 */
export function useNightReload(facts: { now: number; zone?: string; stale: boolean }): void {
  const base = import.meta.env.BASE_URL;
  const waiting = useVersionFile(Boolean(OWN_BUILD), OWN_BUILD, `${base}version.json`);
  const f = useRef(facts);
  f.current = facts;
  useEffect(() => {
    if (!waiting) return;
    const look = async () => {
      const { now, zone, stale } = f.current;
      const online = typeof navigator === 'undefined' || navigator.onLine !== false;
      if (!wallMayReload({ waiting, now, zone, lastWorkAt: null, stale, online, reloadedOn: wallReloadedOn() })) return;
      markWallReloaded(dayOnClock(now, zone));
      try {
        await takeVersion(base, { reload: () => reloadWithSignal(base, (u, i) => fetch(u, i), () => window.location.reload()) });
      } catch {
        markWallReloaded(null); // no signal: the board stays, and the next look tries again
      }
    };
    void look();
    const timer = window.setInterval(() => void look(), WALL_RELOAD_LOOK_MS);
    return () => window.clearInterval(timer);
  }, [waiting, base]);
}

/**
 * A LIST THAT TURNS ITS PAGES: how many rows fit in `box` is measured from one of them (`.tvrow`), and where they do not all fit the
 * page changes by itself. `from` and `fit` say which rows are on show; `at` of `of` which page.
 */
export function usePages(rows: number): { box: RefObject<HTMLDivElement>; from: number; fit: number; at: number; of: number } {
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(() => Math.max(1, rows));
  const [turn, setTurn] = useState(0);
  useLayoutEffect(() => {
    const measure = () => {
      const row = box.current?.querySelector<HTMLElement>('.tvrow');
      if (!box.current || !row) return setFit(Math.max(1, rows));
      const gap = Number.parseFloat(getComputedStyle(box.current).rowGap) || 0;
      setFit(rowsThatFit(box.current.clientHeight, row.offsetHeight, gap, rows));
    };
    measure();
    window.addEventListener('resize', measure);
    // What stands above the list may come and go (a shop's "now" band): its box is watched, not the window alone.
    const watch = typeof ResizeObserver === 'undefined' || !box.current ? null : new ResizeObserver(measure);
    if (watch && box.current) watch.observe(box.current);
    return () => {
      window.removeEventListener('resize', measure);
      watch?.disconnect();
    };
  }, [rows]);
  const { from, at, of } = pageAt(rows, fit, turn);
  useEffect(() => {
    if (of < 2) return;
    const timer = window.setInterval(() => setTurn((n) => n + 1), PAGE_MS);
    return () => window.clearInterval(timer);
  }, [of]);
  return { box, from, fit, at, of };
}

/** A number and its word; `mark` gives it a sign and a heavy edge — late, where there is one. */
export function Tile({ label, value, mark = false }: { label: string; value: number | string; mark?: boolean }) {
  return (
    <div class={mark ? 'tvtile tvtile--mark' : 'tvtile'}>
      <dt class="tvtile__l">
        {mark ? <Icon name="warning" size={22} /> : null}
        {label}
      </dt>
      <dd class="tvtile__v">{value}</dd>
    </div>
  );
}
