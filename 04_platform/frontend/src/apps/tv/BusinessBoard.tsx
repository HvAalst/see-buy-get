import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { countryNameIn } from '../../shared/documents/documents';
import { getLocale, readerLocale, useT } from '../../shared/i18n';
import { FullScreen } from '../../shared/tv/FullScreen';
import { Icon } from '../../shared/ui';
import { reloadWithSignal, useVersionFile } from '../../shared/versionFile';
import { useWakeLock } from '../../shared/wakeLock';
import { dayOnClock, markWallReloaded, wallMayReload, wallReloadedOn, WALL_RELOAD_LOOK_MS } from '../mdp/wallUpdate';
import type { BusinessBoardRow, BusinessBoardSide, BusinessBoardView, TvApi } from './api';
import { PAGE_MS, pageAt, READ_MS, restShift, rowsThatFit, sideEmpty, STATE_ICON, timeIn, whenOf } from './board';

/** This build's version, as the build wrote it (vite.config.ts); empty where none was (a test's run). */
declare const __SBG_BUILD__: string | undefined;
const OWN_BUILD = typeof __SBG_BUILD__ === 'string' ? __SBG_BUILD__ : '';

/** What the last read brought, and by how much the server's clock is ahead of this screen's. */
interface Read {
  board: BusinessBoardView;
  ahead: number;
}

/**
 * The board, read now, every half minute, and as soon as the line is back. A key the business took off is refused: `onOff`. Anything
 * else that goes wrong keeps what was read, said with its hour — never a board that looks current and is not.
 */
export function useBusinessBoard(api: TvApi, key: string, onOff: () => void): { read: Read | null; stale: boolean } {
  const [read, setRead] = useState<Read | null>(null);
  const [stale, setStale] = useState(false);
  const off = useRef(onOff);
  off.current = onOff;
  useEffect(() => {
    let on = true;
    const load = async () => {
      const r = await api.board(key);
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
    void load();
    const timer = window.setInterval(() => void load(), READ_MS);
    const back = () => void load();
    window.addEventListener('online', back);
    return () => {
      on = false;
      window.clearInterval(timer);
      window.removeEventListener('online', back);
    };
  }, [api, key]);
  return { read, stale };
}

/** The moment, by the server's clock: a television's own is often wrong. Moves every ten seconds. */
function useMoment(ahead: number): number {
  const [, look] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => look((n) => n + 1), 10_000);
    return () => window.clearInterval(timer);
  }, []);
  return Date.now() + ahead;
}

/** A new version of this page, taken by itself between three and four at night on the board's clock, as a hub's wall screen does. */
function useNightReload(facts: { now: number; zone?: string; stale: boolean }): void {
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
        await reloadWithSignal(base, (u, i) => fetch(u, i), () => window.location.reload());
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
 * 2026-12-24 — A BUSINESS'S BOARD, on the television at its dock or in its office: what comes in and what goes out, about when, how
 * many packages, the plate to look out for, what is late. Read from metres away, by itself, with nothing to press but "Full screen".
 * Whoever walks past may read it, so it carries no price and no name of a person, a supplier or a customer (the server leaves them out).
 */
export function BusinessBoard({ api, boardKey, onOff }: { api: TvApi; boardKey: string; onOff: () => void }) {
  const t = useT();
  const { read, stale } = useBusinessBoard(api, boardKey, onOff);
  const now = useMoment(read?.ahead ?? 0);
  const board = read?.board;
  useWakeLock();
  useNightReload({ now, zone: board?.clock, stale: stale || !board });

  if (!board) {
    return (
      <main class="tv tv--wait">
        <p class="tvc__wait" role="status">
          {t(stale ? 'tv.noSignal' : 'tv.opening')}
        </p>
      </main>
    );
  }
  const locale = readerLocale();
  const shift = restShift(now);
  const readAt = timeIn(board.now, locale, board.clock);
  const sides = [board.in ? { key: 'in', title: t('tv.in'), empty: t('tv.emptyIn'), side: board.in } : null, board.out ? { key: 'out', title: t('tv.out'), empty: t('tv.emptyOut'), side: board.out } : null].filter((s) => s !== null);
  return (
    <main class="tv tv--board" style={{ transform: `translate(${shift.x}px, ${shift.y}px)` }}>
      <header class="tvb__head">
        <h1 class="tvb__name">
          {board.businessName}
          {board.placeName ? <span class="tvb__place"> · {board.placeName}</span> : null}
        </h1>
        <p class="tvb__clock mono">{timeIn(now, locale, board.clock)}</p>
      </header>
      <div class={sides.length > 1 ? 'tvb__sides tvb__sides--two' : 'tvb__sides'}>
        {sides.map((s) => (
          <Side key={s.key} title={s.title} empty={s.empty} side={s.side} clock={board.clock} here={board.placeName} />
        ))}
      </div>
      <footer class="tvb__foot">
        <p class={stale ? 'tvb__read tvb__read--stale' : 'tvb__read'} role="status">
          {stale ? <Icon name="offline" size={24} /> : null}
          <span>{t(stale ? 'tv.stale' : 'tv.read', { time: readAt })}</span>
        </p>
        <p class="tvb__read">{t('tv.named', { name: board.screenName })}</p>
        <FullScreen />
      </footer>
    </main>
  );
}

/** One side: its four numbers, then its loads — page by page where they do not all fit, since nobody scrolls a television. */
function Side({ title, empty, side, clock, here }: { title: string; empty: string; side: BusinessBoardSide; clock?: string; here?: string }) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(() => Math.max(1, side.rows.length));
  const [turn, setTurn] = useState(0);
  useLayoutEffect(() => {
    const measure = () => {
      const row = box.current?.querySelector<HTMLElement>('.tvrow');
      if (!box.current || !row) return setFit(Math.max(1, side.rows.length));
      const gap = Number.parseFloat(getComputedStyle(box.current).rowGap) || 0;
      setFit(rowsThatFit(box.current.clientHeight, row.offsetHeight, gap, side.rows.length));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [side.rows.length]);
  const { from, at, of } = pageAt(side.rows.length, fit, turn);
  useEffect(() => {
    if (of < 2) return;
    const timer = window.setInterval(() => setTurn((n) => n + 1), PAGE_MS);
    return () => window.clearInterval(timer);
  }, [of]);
  const last = at === of - 1;
  return (
    <section class="tvside" aria-label={title}>
      <h2 class="tvside__h">{title}</h2>
      <dl class="tvside__tiles">
        <Tile label={t('tv.still')} value={side.today} />
        <Tile label={t('tv.road')} value={side.onTheWay} />
        <Tile label={t('tv.late')} value={side.late} mark={side.late > 0} />
        <Tile label={t('tv.doneToday')} value={side.done} />
      </dl>
      {sideEmpty(side) ? (
        <p class="tvside__none">{empty}</p>
      ) : (
        <div class="tvside__rows" ref={box} role="list">
          {side.rows.slice(from, from + fit).map((row, i) => (
            <Row key={`${row.ref}-${from + i}`} row={row} clock={clock} here={here} />
          ))}
        </div>
      )}
      {of > 1 || side.more > 0 ? (
        <p class="tvside__page">
          {of > 1 ? <span>{t('tv.page', { at: at + 1, total: of })}</span> : null}
          {side.more > 0 && last ? <span>{t('tv.more', { count: side.more })}</span> : null}
        </p>
      ) : null}
    </section>
  );
}

/** A number and its word; `mark` gives it a sign and a heavy edge — late, where there is one. */
function Tile({ label, value, mark = false }: { label: string; value: number; mark?: boolean }) {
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

/** `here`: the one place this board is of, named at its top already. */
function Row({ row, clock, here }: { row: BusinessBoardRow; clock?: string; here?: string }) {
  const t = useT();
  const when = whenOf(row, readerLocale(), clock);
  const place = row.place ? (row.place === here ? '' : row.place) : row.country ? countryNameIn(row.country, getLocale()) : '';
  return (
    <div class={row.state === 'done' ? 'tvrow tvrow--done' : 'tvrow'} role="listitem">
      <div class="tvrow__when">
        <span class={when.time ? 'tvrow__time mono' : 'tvrow__said'}>{when.time ?? when.day ?? t(row.today ? 'tv.today' : 'tv.noTime')}</span>
        {when.time && when.day ? <span class="tvrow__day">{when.day}</span> : null}
        {row.late ? (
          <span class="tvrow__late">
            <Icon name="warning" size={20} />
            {t('tv.late')}
          </span>
        ) : null}
      </div>
      <div class="tvrow__what">
        <span class="tvrow__ref">{row.ref}</span>
        <span class="tvrow__sub">{[row.packages ? t('tv.packages', { count: row.packages }) : '', place].filter(Boolean).join(' · ')}</span>
      </div>
      <div class="tvrow__how">
        <span class={row.plate ? 'tvrow__state tvrow__state--one' : 'tvrow__state'}>
          <Icon name={STATE_ICON[row.state]} size={26} />
          <span class="tvrow__word">{t(`tv.state.${row.state}`)}</span>
        </span>
        {row.plate ? <span class="tvrow__plate mono">{row.plate}</span> : null}
      </div>
    </div>
  );
}
