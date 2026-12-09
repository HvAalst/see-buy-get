import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createMdpApi, isSignInRequired, narrow, type components, type SbgClient, type SbgError } from '../../../lib/sbg';
import { readerLocale, useT } from '../../../shared/i18n';
import type { LiveState } from '../../../shared/live';
import { useLiveTick } from '../../../shared/useLiveTick';
import { FLOOR_LIVE, readEvery } from '../hubLive';
import type { HubCutOffsView } from '../outOnTime';
import type { HubFloorView } from '../types';
import { boardStops, cutOffWords, fillWords, lateBags, lateWords, outboundCount, soonestCutOff, WALL_LATE_SHOWN, type BoardBag, type BoardStop, type HubAttentionView } from '../wall';

type HubComingView = components['schemas']['HubComingView'];

/** What the board has read: each part as last read, and whether the last read reached nothing. */
export interface BoardRead {
  /** The floor's bags and how many wait to be sorted — read only where the board reads the floor itself (the wall). */
  bags: BoardBag[] | null;
  toSort: number | null;
  cutOffs: HubCutOffsView | null;
  attention: HubAttentionView | null;
  /** Bags on their way here: a count, never who carries them. */
  coming: number | null;
  readAt: number | null;
  stale: boolean;
}

const NOTHING_READ: BoardRead = { bags: null, toSort: null, cutOffs: null, attention: null, coming: null, readAt: null, stale: false };

const noSignal = (e: SbgError | null | undefined) => Boolean(e && (e.code === 'NETWORK' || e.code === 'OFFLINE' || e.code === 'TIMEOUT'));

/**
 * THE BOARD'S READS (hub plan part 8): its cut-offs, what needs attention and what is coming — and, on the wall, the floor's bags
 * too. Each part keeps what it last read where a read fails; with no signal it says so. A sign-in that has ended is handed to
 * `onSignedOut`.
 * 2026-12-09 — read again the moment the hub's live view says its floor, its list or its cut-offs changed (weakness A); by itself
 * every five minutes while the live view is open, every `everyMs` while it is not — and not at all while the phone has no signal,
 * which it says, reading again the moment the signal is back.
 */
export function useBoardReads(
  sbg: SbgClient | null,
  mdpId: string | undefined,
  { floor, everyMs, onSignedOut, live = 'off' }: { floor: boolean; everyMs: number; onSignedOut?: () => void; live?: LiveState },
): BoardRead {
  const api = useMemo(() => (sbg ? createMdpApi(sbg) : null), [sbg]);
  const [read, setRead] = useState<BoardRead>(NOTHING_READ);
  const signedOut = useRef(onSignedOut);
  signedOut.current = onSignedOut;
  const told = useLiveTick(FLOOR_LIVE);
  const every = readEvery(live, everyMs);

  const load = useCallback(async () => {
    if (!api || !mdpId) return;
    // One parcel's page is enough: the bags and the numbers waiting to be sorted come whole with it.
    const [f, c, a, k] = await Promise.all([floor ? api.floor(mdpId, { limit: 1 }) : Promise.resolve(null), api.cutOffs(mdpId), api.attention(mdpId), api.coming(mdpId)]);
    const errors = [f?.error, c.error, a.error, k.error].filter((e): e is SbgError => Boolean(e));
    if (errors.some((e) => isSignInRequired(e))) {
      signedOut.current?.();
      return;
    }
    const floorView = f && !f.error ? narrow<HubFloorView>(f.data) : null;
    setRead((was) => ({
      bags: floorView ? (floorView.bags ?? []) : was.bags,
      toSort: floorView ? (floorView.queue ?? []).length : was.toSort,
      cutOffs: c.error ? was.cutOffs : narrow<HubCutOffsView>(c.data),
      attention: a.error ? was.attention : narrow<HubAttentionView>(a.data),
      coming: k.error ? was.coming : (narrow<HubComingView>(k.data)?.items ?? []).length,
      readAt: errors.some(noSignal) ? was.readAt : Date.now(),
      stale: errors.some(noSignal),
    }));
  }, [api, mdpId, floor]);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      // No signal: nothing is asked of the network; the board says it is as read then.
      if (noSignalNow()) return setRead((was) => (was.stale ? was : { ...was, stale: true }));
      void load();
    }, every);
    const back = () => void load();
    window.addEventListener('online', back);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', back);
    };
  }, [load, every]);
  // Told by the hub's live view: read again (the telling has settled already, useMdpApp).
  useEffect(() => {
    if (told) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [told]);

  return read;
}

/** Whether the phone says it has no signal at all. */
export function noSignalNow(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/** The time now, moved on every `everyMs`: the countdown to a cut-off between two reads. */
export function useNow(everyMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), everyMs);
    return () => window.clearInterval(timer);
  }, [everyMs]);
  return now;
}

/** "Read at 14:32" — or, with no signal, as read then; nothing read yet, that it is being read. */
export function readLine(read: Pick<BoardRead, 'readAt' | 'stale'>, t: ReturnType<typeof useT>): string {
  if (!read.readAt) return t('mdp.wall.nothingYet');
  const time = new Date(read.readAt).toLocaleTimeString(readerLocale(), { hour: '2-digit', minute: '2-digit' });
  return t(read.stale ? 'mdp.wall.stale' : 'mdp.wall.readAt', { time });
}

/**
 * 2026-12-09 — THE FLOOR AT A GLANCE (hub plan part 8): on a desk beside the scanning, and on a screen on the wall. Four numbers —
 * to sort, going out, coming in, late — the next cut-off the floor works to, and each next stop with bags here: its bay large, how
 * full its open bag is as a number and a word beside a bar, its bags waiting, its cut-off and how long to go, its late bags said
 * as a word; then the late bags by number. Nothing to tap. Never a colour alone; never a person's name.
 */
export function FloorBoard({ size, read, bags, toSort, now }: { size: 'wall' | 'desk'; read: BoardRead; bags: readonly BoardBag[] | null; toSort: number | null; now: number }) {
  const t = useT();
  const late = lateBags(read.attention);
  const stops = boardStops(bags, read.cutOffs, late);
  const next = soonestCutOff(read.cutOffs);
  const dash = '—';
  return (
    <section class={size === 'wall' ? 'board board--wall' : 'board board--desk'} aria-label={t('mdp.desk.title')}>
      <div class="board__tiles">
        <BoardTile value={toSort ?? dash} label={t('mdp.wall.toSort')} />
        <BoardTile value={bags ? outboundCount(bags) : dash} label={t('mdp.wall.outbound')} />
        <BoardTile value={read.coming ?? dash} label={t('mdp.wall.coming')} />
        <BoardTile value={read.attention ? late.length : dash} label={t('mdp.wall.lateTile')} late={late.length > 0} />
      </div>
      {read.cutOffs ? (
        <p class={`board__next${next?.soon ? ' board__next--soon' : ''}`}>
          {next ? t('mdp.wall.nextCutOff', { stop: next.stop, when: cutOffWords(next, now, t) }) : t('mdp.wall.noCutOff')}
          {next?.soon ? <strong class="board__now">{t('mdp.wall.closeNow')}</strong> : null}
        </p>
      ) : null}
      {bags && !stops.length ? <p class="board__empty">{t('mdp.wall.empty')}</p> : null}
      {stops.length ? (
        <ul class="board__stops">
          {stops.map((s) => (
            <BoardStopCard key={s.id} s={s} now={now} />
          ))}
        </ul>
      ) : null}
      {late.length ? (
        <section class="board__lates" aria-label={t('mdp.wall.lateTitle')}>
          <h2 class="board__h">{t('mdp.wall.lateTitle')}</h2>
          <ul class="board__latelist">
            {late.slice(0, WALL_LATE_SHOWN).map((l) => (
              <li key={l.bag} class="board__lateline">
                <strong>{lateWords(l, t)}</strong>
                <span>{t('mdp.wall.since', { time: new Date(l.since).toLocaleString(readerLocale(), { weekday: 'short', hour: '2-digit', minute: '2-digit' }) })}</span>
              </li>
            ))}
          </ul>
          {late.length > WALL_LATE_SHOWN ? <p class="board__line">{t('mdp.wall.lateMore', { count: late.length - WALL_LATE_SHOWN })}</p> : null}
        </section>
      ) : null}
    </section>
  );
}

function BoardTile({ value, label, late }: { value: number | string; label: string; late?: boolean }) {
  return (
    <div class={`board__tile${late ? ' board__tile--late' : ''}`}>
      <span class="board__v">{value}</span>
      <span class="board__l">{label}</span>
    </div>
  );
}

/** One next stop: the bay large (else the stop's name), how full its open bag is, its bags waiting, its cut-off, its late bags. */
function BoardStopCard({ s, now }: { s: BoardStop; now: number }) {
  const t = useT();
  return (
    <li class={`board__stop${s.late ? ' board__stop--late' : ''}${s.cutOff?.soon ? ' board__stop--soon' : ''}`}>
      <p class="board__bay">{s.bay ?? s.stop}</p>
      <p class="board__to">{s.bay ? s.stop : t('mdp.wall.noBay')}</p>
      {s.open ? (
        <>
          <p class="board__fill">{fillWords(s.open.pct, t)}</p>
          <span class="board__bar" role="progressbar" aria-valuenow={s.open.pct} aria-valuemin={0} aria-valuemax={100} aria-label={t('mdp.bagFillAria', { code: s.open.code })}>
            <span style={`width:${s.open.pct}%`} />
          </span>
          <p class="board__line">{t('mdp.wall.openBag', { code: s.open.code })}</p>
        </>
      ) : (
        <p class="board__line">{t('mdp.wall.noOpenBag')}</p>
      )}
      {s.closed ? <p class="board__line">{t('mdp.wall.closed', { count: s.closed })}</p> : null}
      {s.cutOff ? (
        <p class="board__line board__cut">
          {cutOffWords(s.cutOff, now, t)}
          {s.cutOff.soon ? <strong class="board__now">{t('mdp.wall.closeNow')}</strong> : null}
        </p>
      ) : null}
      {s.late ? <p class="board__late">{t('mdp.wall.late', { count: s.late })}</p> : null}
    </li>
  );
}
