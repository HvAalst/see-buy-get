import { countryNameIn } from '../../shared/documents/documents';
import { getLocale, readerLocale, useT } from '../../shared/i18n';
import { FullScreen } from '../../shared/tv/FullScreen';
import { NoticeBand } from '../../shared/tv/NoticeBand';
import { Icon } from '../../shared/ui';
import { useWakeLock } from '../../shared/wakeLock';
import type { BusinessBoardRow, BusinessBoardSide, BusinessBoardView, TvApi } from './api';
import { READ_MS, restShift, sideEmpty, STATE_ICON, timeIn, whenOf } from './board';
import { Tile, useBoardRead, useMoment, useNightReload, usePages, type Read } from './boardParts';

/** A business's board, read every ten seconds (boardParts.tsx). */
export function useBusinessBoard(api: TvApi, key: string, onOff: () => void): { read: Read<BusinessBoardView> | null; stale: boolean } {
  return useBoardRead(api.board, key, READ_MS, onOff);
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
      {/* 2026-12-25 — what the business ticked for this screen, said the moment it happens; nothing where nothing is new. */}
      <NoticeBand notices={board.notices} sound={board.sound} ahead={read?.ahead ?? 0} timeOf={(iso) => timeIn(iso, locale, board.clock)} />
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
  const { box, from, fit, at, of } = usePages(side.rows.length);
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
