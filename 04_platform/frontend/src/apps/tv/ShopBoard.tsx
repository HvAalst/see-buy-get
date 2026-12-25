import { useT, readerLocale, type MessageKey } from '../../shared/i18n';
import { colourName, columnLetter, slotAt, SHELF_COLORS } from '../../shared/shelfSlot';
import { FullScreen } from '../../shared/tv/FullScreen';
import { NoticeBand } from '../../shared/tv/NoticeBand';
import { Icon } from '../../shared/ui';
import type { IconName } from '../../shared/ui/Icon';
import { useWakeLock } from '../../shared/wakeLock';
import type { ShopBoardInRow, ShopBoardNow, ShopBoardOutRow, ShopBoardView, TvApi } from './api';
import { restShift, timeIn } from './board';
import { Tile, useBoardRead, useMoment, useNightReload, usePages } from './boardParts';

/**
 * How often a shop's board is read again. Often: the place of the parcel in the counter's hands is on it, and that is of use only
 * while they still hold it.
 */
export const SHOP_READ_MS = 5000;
/** How many of the things the counter is doing now are shown large: two fill the width of a television; the rest are counted. */
export const NOW_LARGE = 2;

/** The sign beside how a parcel comes and whom it waits for: a shape each, so nothing here is said by a colour. */
const WAY_ICON: Record<ShopBoardInRow['way'], IconName> = { driver: 'truck', hub: 'grid', booked: 'clock' };
const FOR_ICON: Record<ShopBoardOutRow['for'], IconName> = { driver: 'truck', receiver: 'person' };

/**
 * 2026-12-24 — A SHOP'S BOARD, on the television at its counter (the owner: "What I am expecting to see also for a shop is parcels
 * expected to come in, to go out and shelves where to take from to handover and at take in the selected shelve row and column
 * number/color"). Large, the moment it happens: where the parcel just taken in goes, and where the one being handed out is taken
 * from — the column's letter and row on the column's own colour, the colour said in words, and the place marked on a drawing of the
 * shelf. Under it what is coming in and what waits to leave. A customer stands before it, so it says no name, no telephone, no code
 * and no price (the server leaves them out), and of a parcel's number only its end.
 */
export function ShopBoard({ api, boardKey, onOff }: { api: TvApi; boardKey: string; onOff: () => void }) {
  const t = useT();
  const { read, stale } = useBoardRead(api.shopBoard, boardKey, SHOP_READ_MS, onOff);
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
  // Two at once, large enough to read across the shop (a shelf of ten columns needs half the screen); the rest are counted.
  const doing = board.doing.slice(0, NOW_LARGE);
  const doingMore = board.doingMore + board.doing.length - doing.length;
  return (
    <main class="tv tv--board" style={{ transform: `translate(${shift.x}px, ${shift.y}px)` }}>
      <header class="tvb__head">
        <h1 class="tvb__name">{board.shopName}</h1>
        <p class="tvb__clock mono">{timeIn(now, locale, board.clock)}</p>
      </header>
      {doing.length ? (
        <section class="tvnow" aria-label={t('tv.shop.now')} aria-live="polite">
          {doing.map((d) => (
            <NowCard key={`${d.kind}-${d.ref}-${d.at}`} doing={d} shelf={board.shelf} />
          ))}
          {doingMore > 0 ? <p class="tvnow__more">{t('tv.shop.nowMore', { count: doingMore })}</p> : null}
        </section>
      ) : null}
      <div class="tvb__sides tvb__sides--two">
        <ComingIn board={board} />
        <GoingOut board={board} />
      </div>
      {/* 2026-12-25 — what the shop ticked for this screen, said the moment it happens; nothing where nothing is new. */}
      <NoticeBand notices={board.notices} sound={board.sound} ahead={read?.ahead ?? 0} timeOf={(iso) => timeIn(iso, locale, board.clock)} />
      <footer class="tvb__foot">
        <p class={stale ? 'tvb__read tvb__read--stale' : 'tvb__read'} role="status">
          {stale ? <Icon name="offline" size={24} /> : null}
          <span>{t(stale ? 'tv.stale' : 'tv.read', { time: timeIn(board.now, locale, board.clock) })}</span>
        </p>
        <p class="tvb__read">{t('tv.named', { name: board.screenName })}</p>
        <FullScreen />
      </footer>
    </main>
  );
}

/** The end of the number on a parcel's sticker, written left to right in every language, with the sign of a parcel before it. */
function Ref({ value }: { value: string }) {
  return (
    <span class="tvref">
      <Icon name="parcel" size={24} />
      <bdi class="mono" dir="ltr">
        …{value}
      </bdi>
    </span>
  );
}

/**
 * A PLACE ON THE SHELF, as a wall says it: the column's letter with the row, on the column's own colour, and the colour's name with
 * the row in words — either half finds it, for somebody who cannot tell two colours apart. A label that is no place of a shelf is
 * shown as it is.
 */
function Place({ slot, large = false }: { slot: string; large?: boolean }) {
  const t = useT();
  const at = slotAt(slot);
  if (!at) return <span class="tvplace">{slot}</span>;
  // In a list's row the letter and the row are on the colour already: beside them the colour's name alone, so the row keeps one line.
  const words = large ? t('tv.shop.place', { colour: colourName(at.colour, t), row: at.row }) : colourName(at.colour, t);
  return (
    <span class={large ? 'tvplace tvplace--large' : 'tvplace'}>
      <span class={`tvplace__chip mono tvcol--${at.colour.toLowerCase()}`}>
        {columnLetter(at.column)}
        {at.row}
      </span>
      <span class="tvplace__words">{words}</span>
    </span>
  );
}

/** Where a parcel stands that has no shelf place: the bag it is in, or by the counter. */
function Elsewhere({ bag }: { bag?: string }) {
  const t = useT();
  return bag ? (
    <span class="tvplace">
      <Icon name="bag" size={26} />
      <bdi class="mono" dir="ltr">
        {bag}
      </bdi>
    </span>
  ) : (
    <span class="tvplace tvplace--none">{t('tv.shop.byCounter')}</span>
  );
}

/**
 * THE SHELF, DRAWN: its columns under their letters, each in its colour, its rows numbered from the top as the shop set them up — and
 * the one place marked with a heavy edge and a dot. Nothing where the place is not on the shelf as it is now (a shelf made smaller).
 */
function ShelfPicture({ rows, cols, slot }: { rows: number; cols: number; slot: string }) {
  const t = useT();
  const at = slotAt(slot);
  if (!at || at.column >= cols || at.row < 1 || at.row > rows) return null;
  const colours = Array.from({ length: cols }, (_, c) => SHELF_COLORS[c % SHELF_COLORS.length].toLowerCase());
  return (
    <div class="tvshelf" role="img" aria-label={t('tv.shop.shelfAria', { letter: columnLetter(at.column), row: at.row })} style={{ '--cols': String(cols), '--rows': String(rows) }}>
      <span class="tvshelf__corner" />
      {colours.map((colour, c) => (
        <span key={`h${c}`} class={`tvshelf__head tvcol--${colour}`}>
          {columnLetter(c)}
        </span>
      ))}
      {Array.from({ length: rows }, (_, r) => [
        <span key={`n${r}`} class="tvshelf__row">
          {r + 1}
        </span>,
        ...colours.map((colour, c) => {
          const here = c === at.column && r + 1 === at.row;
          return (
            <span key={`${r}-${c}`} class={here ? `tvshelf__cell tvshelf__cell--at tvcol--${colour}` : `tvshelf__cell tvcol--${colour}`}>
              {here ? <span class="tvshelf__dot" /> : null}
            </span>
          );
        }),
      ])}
    </div>
  );
}

/** One thing the counter is doing now: what to do in words and a sign, where, and which parcel. */
function NowCard({ doing, shelf }: { doing: ShopBoardNow; shelf: ShopBoardView['shelf'] }) {
  const t = useT();
  const take = doing.kind === 'take';
  const words: MessageKey = take ? 'tv.shop.take' : doing.bag && !doing.slot ? 'tv.shop.putBag' : 'tv.shop.put';
  return (
    <article class={take ? 'tvnow__card tvnow__card--take' : 'tvnow__card'}>
      <div class="tvnow__top">
        <p class="tvnow__act">
          <Icon name={take ? 'arrowUp' : 'download'} size={30} />
          <span>{t(words)}</span>
        </p>
        <Ref value={doing.ref} />
      </div>
      <div class="tvnow__where">
        {doing.slot ? <ShelfPicture rows={shelf.rows} cols={shelf.cols} slot={doing.slot} /> : null}
        {doing.slot ? <Place slot={doing.slot} large /> : <Elsewhere bag={doing.bag} />}
      </div>
    </article>
  );
}

/** The foot of a list that turns its pages: which page, and how many more there are than the board lists. */
function PageFoot({ at, of, more }: { at: number; of: number; more: number }) {
  const t = useT();
  if (of < 2 && more < 1) return null;
  return (
    <p class="tvside__page">
      {of > 1 ? <span>{t('tv.page', { at: at + 1, total: of })}</span> : null}
      {more > 0 && at === of - 1 ? <span>{t('tv.more', { count: more })}</span> : null}
    </p>
  );
}

/** COMING IN: what is on its way to the shop and what is booked to be handed in, the late ones first; and how much shelf is free for them. */
function ComingIn({ board }: { board: ShopBoardView }) {
  const t = useT();
  const side = board.in;
  const { box, from, fit, at, of } = usePages(side.rows.length);
  return (
    <section class="tvside" aria-label={t('tv.in')}>
      <h2 class="tvside__h">{t('tv.in')}</h2>
      <dl class="tvside__tiles tvside__tiles--slim">
        <Tile label={t('tv.shop.onTheWay')} value={side.onTheWay} />
        <Tile label={t('tv.shop.booked')} value={side.booked} />
        <Tile label={t('tv.late')} value={side.late} mark={side.late > 0} />
        <Tile label={t('tv.shop.free')} value={board.shelf.free} mark={board.shelf.places > 0 && board.shelf.free === 0} />
      </dl>
      {side.rows.length === 0 ? (
        <p class="tvside__none">{t('tv.emptyIn')}</p>
      ) : (
        <div class="tvside__rows" ref={box} role="list">
          {side.rows.slice(from, from + fit).map((row, i) => (
            <div key={`${row.ref}-${from + i}`} class="tvrow tvrow--in" role="listitem">
              <div class="tvrow__what">
                <Ref value={row.ref} />
                <span class="tvrow__sub">{t(`tv.shop.size.${row.size}`)}</span>
              </div>
              <div class="tvrow__how">
                <span class="tvrow__state">
                  <Icon name={WAY_ICON[row.way]} size={26} />
                  <span class="tvrow__word">{t(`tv.shop.way.${row.way}`)}</span>
                </span>
                {row.late ? (
                  <span class="tvrow__late">
                    <Icon name="warning" size={20} />
                    {t('tv.late')}
                  </span>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
      <PageFoot at={at} of={of} more={side.more} />
    </section>
  );
}

/** GOING OUT: what waits for a driver, then what waits on the shelf for its receiver — each with the place it is taken from. */
function GoingOut({ board }: { board: ShopBoardView }) {
  const t = useT();
  const side = board.out;
  const { box, from, fit, at, of } = usePages(side.rows.length);
  return (
    <section class="tvside" aria-label={t('tv.out')}>
      <h2 class="tvside__h">{t('tv.out')}</h2>
      <dl class="tvside__tiles tvside__tiles--three tvside__tiles--slim">
        <Tile label={t('tv.shop.for.driver')} value={side.drivers} />
        <Tile label={t('tv.shop.for.receiver')} value={side.receivers} />
        <Tile label={t('tv.shop.long')} value={side.long} mark={side.long > 0} />
      </dl>
      {side.rows.length === 0 ? (
        <p class="tvside__none">{t('tv.emptyOut')}</p>
      ) : (
        <div class="tvside__rows" ref={box} role="list">
          {side.rows.slice(from, from + fit).map((row, i) => (
            <div key={`${row.ref}-${from + i}`} class="tvrow tvrow--out" role="listitem">
              <div class="tvrow__place">{row.slot ? <Place slot={row.slot} /> : <Elsewhere bag={row.bag} />}</div>
              {/* No size here: the place says where it stands, and the row keeps one line in every language. */}
              <div class="tvrow__what">
                <Ref value={row.ref} />
              </div>
              <div class="tvrow__how">
                {/* Waiting long is said in place of “To collect”: it is one of those, and the row keeps one line. */}
                {row.long ? (
                  <span class="tvrow__late">
                    <Icon name="warning" size={22} />
                    {t('tv.shop.long')}
                  </span>
                ) : (
                  <span class="tvrow__state">
                    <Icon name={FOR_ICON[row.for]} size={26} />
                    <span class="tvrow__word">{t(`tv.shop.for.${row.for}`)}</span>
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      <PageFoot at={at} of={of} more={side.more} />
    </section>
  );
}
