import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { publicRequest } from '../../../lib/sbg';
import { countryNameIn } from '../../../shared/documents/documents';
import { readerLocale, useT, type MessageKey } from '../../../shared/i18n';
import { openLinked } from '../../../shared/linkedLoad';
import { Icon } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { BackStep } from '../../../shared/ui/BackStep';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import type { IconName } from '../../../shared/ui/Icon';
import { Pager } from '../../../shared/ui/Pager';
import { ctag } from '../../../shared/ui/ctag';
import type { ImportRow } from '../../tower/imports';
import { useCountryAtlas } from '../../tower/screens/CountrySelect';
import { ImportsScreen } from '../../tower/screens/ImportsScreen';
import { MODE_ICON } from '../../tower/screens/JourneyStrip';
import { businessConfig, type BusinessClient, type BusinessView } from '../api';
import { boxTag, dayWords, timingTag, utcWords, type ExportRow } from '../exports';
import { mayAct } from '../logic';
import { isFiltered, NO_FILTER, recordsTrade, startTrade, tradeCounts, tradeModes, tradeRows, visibleTrade, type TradeFilter, type TradeMode, type TradeRow, type TradeWay } from '../trade';
import { ExportPanel } from './ExportPanel';
import { TradeRegister } from './TradeRegister';

/** The country atlas for the pickers, read as the business's sign-up reads it (2026-11-02). */
const atlasApi = { countryCatalogue: () => publicRequest(businessConfig(), '/v1/sbg/country-catalogue') };

/** How many rows a page of the list holds. */
export const TRADE_PAGE = 20;

/** What a notice or an old link asks for: one record, or one way's list. */
export interface TradeAsked {
  way: TradeWay;
  /** The record to open; left out, the list is shown with that way's pill on (`?go=imports`, from before the two were one page). */
  id?: string;
  seq: number;
}

/**
 * 2026-12-25 — IMPORT & EXPORT, ONE PAGE (the owner: "About business export, how about imports? I believe that the page should have
 * pills on top, a search and a plus+ small button that opens a slide up for registration of import/export of sea or air load").
 *
 * The page is its list. The pills choose what is looked through, the search finds one record, the plus records a new one in a
 * slide-up; there is no paragraph to scroll past and no form in the way. A record opens as a page of its own with the way back above
 * it — it used to be drawn under the list, where on a phone nothing seemed to happen — and the list is where it was left on return.
 *
 * What came in was a page of its own before, shown only to a business that had said it imports or clears. Whoever trades sees both.
 */
export function TradeScreen({ business, client, asked, onAsked }: { business: BusinessView; client: BusinessClient | null; asked?: TradeAsked | null; onAsked?: () => void }) {
  const t = useT();
  const works = mayAct(business.you.role);
  const records = works && recordsTrade(business.activities);
  const [exports, setExports] = useState<ExportRow[] | null>(null);
  const [imports, setImports] = useState<ImportRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<TradeFilter>(NO_FILTER);
  const [query, setQuery] = useState('');
  const [offset, setOffset] = useState(0);
  const [forming, setForming] = useState(false);
  const [openRow, setOpenRow] = useState<{ way: TradeWay; id: string } | null>(null);
  const atlas = useCountryAtlas(atlasApi);
  const nameOf = (code: string) => countryNameIn(code, readerLocale() ?? 'en');
  // Found by its name in the reader's language, or by the one the atlas gives it.
  const foundBy = (code: string) => [nameOf(code), atlas.find((c) => c.code === code)?.name].filter(Boolean).join(' ');

  /** Both lists, each kept when it was read: one that failed says so and takes nothing from the other. */
  const read = useCallback(async (): Promise<{ exports: ExportRow[] | null; imports: ImportRow[] | null } | null> => {
    if (!client) return null;
    const [e, i] = await Promise.all([client.exports.list(), client.api.imports()]);
    const out = e.error ? null : (e.data?.items ?? []);
    const into = i.error ? null : (((i.data as unknown as { items?: ImportRow[] } | undefined)?.items ?? []) as ImportRow[]);
    if (out) setExports(out);
    if (into) setImports(into);
    const failed = e.error ?? i.error;
    setError(failed ? refusalSentence(failed) : null);
    return { exports: out, imports: into };
  }, [client]);
  useEffect(() => void read(), [read]);

  // A page of the list, back where it was left when a record is closed; a record opens at its top.
  const leftAt = useRef(0);
  const show = (row: { way: TradeWay; id: string }) => {
    leftAt.current = typeof window === 'undefined' ? 0 : window.scrollY;
    setOpenRow(row);
  };
  const back = () => setOpenRow(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (openRow) window.scrollTo?.(0, 0);
    else if (wasOpen.current) window.scrollTo?.(0, leftAt.current);
    wasOpen.current = Boolean(openRow);
  }, [openRow?.id]);

  // 2026-11-02 — A RECORD A NOTICE NAMES (`?export=<id>`, `?import=<id>`; the owner: "that's why it should open"): the lists read afresh,
  // then that record opened — or, not among this business's own, said so in words.
  useEffect(() => {
    if (!asked || !client) return;
    const want = asked;
    onAsked?.();
    setForming(false);
    setQuery('');
    setOffset(0);
    if (!want.id) {
      setOpenRow(null);
      setFilter({ ...NO_FILTER, way: want.way });
      return;
    }
    void openLinked<{ way: TradeWay; id: string }>((r) => r.id === want.id, {
      mayRead: true,
      fetch: async () => {
        const r = await read();
        if (want.way === 'export') return r?.exports?.map((x) => ({ way: 'export' as const, id: x.exportId })) ?? null;
        return r?.imports?.map((x) => ({ way: 'import' as const, id: x.importId })) ?? null;
      },
      // Nothing a notice opens may be hidden by a pill when somebody goes back to the list.
      keep: () => setFilter(NO_FILTER),
      open: (row) => show(row),
      say: () => setError(t(want.way === 'export' ? 'business.exports.notYours' : 'tower.imports.notYours')),
    });
  }, [asked?.seq, client]);

  const loaded = exports !== null || imports !== null;
  const rows = useMemo(() => tradeRows(exports ?? [], imports ?? [], Date.now()), [exports, imports]);
  const counts = tradeCounts(rows, filter);
  const { shown, elsewhere } = visibleTrade(rows, filter, query, foundBy);
  const at = Math.min(offset, Math.max(0, Math.floor((shown.length - 1) / TRADE_PAGE) * TRADE_PAGE));
  const narrow = (next: Partial<TradeFilter>) => {
    setFilter({ ...filter, ...next });
    setOffset(0);
  };
  const plain = () => {
    setFilter(NO_FILTER);
    setOffset(0);
  };

  if (openRow && client) {
    const row = rows.find((r) => r.way === openRow.way && r.id === openRow.id);
    return (
      <div>
        <BackStep key={openRow.id} back={back} />
        <button type="button" class="cbtn cbtn--ghost cbtn--sm biz-record__back" onClick={back}>
          <Icon name="arrowLeft" size={16} />
          {t('business.trade.back')}
        </button>
        {openRow.way === 'export' ? (
          <ExportPanel key={openRow.id} exportId={openRow.id} business={business} client={client} works={works} onChanged={async () => void (await read())} />
        ) : (
          <>
            {row ? (
              <header class="cons__head">
                <h1 class="cons__title">
                  {row.code} — {row.goods}
                </h1>
                <p class="cons__lede">{rowRoute(row, nameOf, t)}</p>
              </header>
            ) : null}
            {/* The console's own screen of an import, drawn for this one alone. */}
            <ImportsScreen
              key={openRow.id}
              state={{ who: { mode: 'company', name: business.you.name, entityId: business.entityId } } as never}
              actions={{ client: () => client } as never}
              only={{ id: openRow.id, onChanged: async () => void (await read()) }}
            />
            <p class="cons__caveat">
              <Icon name="info" size={16} />
              <span>
                <b>{t('tower.imports.caveatT')}</b> {t('tower.imports.caveat')} {t('tower.imports.seam')}
              </span>
            </p>
          </>
        )}
      </div>
    );
  }

  const pill = (key: string, on: boolean, word: string, n: number, icon: IconName | null, press: () => void) => (
    <button key={key} type="button" class={`cbtn cbtn--sm biz-pill ${on ? 'cbtn--on' : 'cbtn--ghost'}`} aria-pressed={on} onClick={press}>
      {/* On, the shared look draws a tick (ui.css .cbtn--on): it takes the picture's place, so the pill hardly changes its width. */}
      {icon && !on ? <Icon name={icon} size={16} /> : null}
      <span>{word}</span>
      {n > 0 ? <span class="biz-pill__n">{n}</span> : null}
    </button>
  );

  return (
    <div>
      <header class="cons__head">
        <h1 class="cons__title">{t('business.trade.title')}</h1>
        <p class="cons__lede">{t(records || !business.activities.includes('clearing_agent') ? 'business.trade.lede' : 'business.trade.ledeAgent')}</p>
      </header>

      <div class="biz-pills" role="group" aria-label={t('business.trade.pills')}>
        {pill('all', !isFiltered(filter), t('business.trade.all'), counts.all, null, plain)}
        {pill('export', filter.way === 'export', t('business.trade.exports'), counts.way.export, 'send', () => narrow({ way: filter.way === 'export' ? '' : 'export' }))}
        {pill('import', filter.way === 'import', t('business.trade.imports'), counts.way.import, 'box', () => narrow({ way: filter.way === 'import' ? '' : 'import' }))}
        {tradeModes(rows, filter).map((m) => pill(m, filter.mode === m, t(MODE_PILL[m]), counts.mode[m], MODE_ICON[m], () => narrow({ mode: filter.mode === m ? '' : m })))}
        {counts.waiting > 0 || filter.waiting ? pill('waiting', filter.waiting, t('business.trade.waiting'), counts.waiting, 'bell', () => narrow({ waiting: !filter.waiting })) : null}
      </div>

      <div class="biz-find">
        <div class="biz-find__box">
          <Icon name="search" size={18} class="biz-find__ic" />
          <input
            class="cinput biz-find__q"
            type="search"
            value={query}
            onInput={(e) => {
              setQuery((e.target as HTMLInputElement).value);
              setOffset(0);
            }}
            placeholder={t('business.trade.search')}
            aria-label={t('business.trade.searchLabel')}
            enterkeyhint="search"
            autocomplete="off"
          />
        </div>
        {records && client ? (
          <button type="button" class="cbtn cbtn--primary biz-plus" aria-haspopup="dialog" aria-label={t('business.trade.newTitle')} title={t('business.trade.newTitle')} onClick={() => setForming(true)}>
            <Icon name="plus" size={20} />
            <span class="biz-plus__t">{t('business.trade.new')}</span>
          </button>
        ) : null}
      </div>

      {error ? (
        <p class="cerr">
          <Abbreviated text={error} />
        </p>
      ) : null}

      {!loaded ? (
        error ? null : <p class="cons__empty">{t('business.loading')}</p>
      ) : rows.length === 0 ? (
        <div class="cons__empty">
          <p>{t(records ? 'business.trade.none' : 'business.trade.noneAgent')}</p>
        </div>
      ) : shown.length === 0 ? (
        <div class="cons__empty">
          <p>{elsewhere ? t('business.trade.elsewhere', { n: elsewhere, q: query.trim() }) : query.trim() ? t('business.trade.noMatch', { q: query.trim() }) : t('business.trade.noneHere')}</p>
          <button
            type="button"
            class="cbtn cbtn--ghost cbtn--sm biz-tradego"
            onClick={() => {
              // Found outside the pills: they go and the words stay. Nothing found at all: the words go too.
              if (!elsewhere) setQuery('');
              plain();
            }}
          >
            {t(elsewhere ? 'business.trade.showFound' : 'business.trade.showAll')}
          </button>
        </div>
      ) : (
        <section class="cons__panel biz-tradelist">
          <div class="crows">
            {shown.slice(at, at + TRADE_PAGE).map((row) => (
              <TradeLine key={row.key} row={row} nameOf={nameOf} onOpen={() => show(row)} />
            ))}
          </div>
          <Pager offset={at} limit={TRADE_PAGE} total={shown.length} onOffset={setOffset} />
        </section>
      )}

      {records && client ? (
        <TradeRegister
          open={forming}
          start={startTrade(filter, business.activities)}
          business={business}
          client={client}
          countries={atlas}
          onClose={() => setForming(false)}
          onDone={async (way, id) => {
            setForming(false);
            await read();
            // What was just recorded is what somebody works on next.
            if (id) show({ way, id });
          }}
        />
      ) : null}
    </div>
  );
}

const MODE_PILL: Record<TradeMode, MessageKey> = { sea: 'business.trade.bySea', air: 'business.trade.byAir', road: 'business.trade.byRoad', rail: 'business.trade.byRail' };

/** "Export · Kenya → Netherlands": which way it goes, and between which countries. */
function rowRoute(row: TradeRow, nameOf: (code: string) => string, t: ReturnType<typeof useT>): string {
  const way = t(row.way === 'export' ? 'business.trade.anExport' : 'business.trade.anImport');
  return row.from && row.to ? `${way} · ${t('tower.journey.way', { from: nameOf(row.from), to: nameOf(row.to) })}` : way;
}

/** One record in the list: what the goods are, which way they go, the next date that matters, and what waits. */
export function TradeLine({ row, nameOf, onOpen }: { row: TradeRow; nameOf: (code: string) => string; onOpen: () => void }) {
  const t = useT();
  const e = row.out;
  const i = row.in;
  const tag = e ? timingTag(e.timing, t) : null;
  const clock = e ? boxTag(e.box, t) : null;
  return (
    <button type="button" class="crow" onClick={onOpen}>
      <span class="biz-tradeic" aria-hidden="true">
        <Icon name={MODE_ICON[row.mode]} size={20} />
      </span>
      <span class="crow__body">
        <span class="crow__top">
          <span class="crow__name">{row.goods}</span>
          {tag ? <span class={ctag(tag.tone)}>{tag.word}</span> : null}
          {clock ? <span class={ctag(clock.tone)}>{clock.word}</span> : null}
          {i && i.waitingOnYou > 0 ? <span class={ctag('warn')}>{t('tower.imports.waitingOnYou', { n: i.waitingOnYou })}</span> : null}
        </span>
        <span class="crow__sub">
          {row.code} · {rowRoute(row, nameOf, t)}
        </span>
        {e ? (
          <span class="crow__sub">
            {e.mode === 'air' ? t('business.exports.rowLineAir', { airport: e.loadingPort, awb: e.bookingReference, cutoff: utcWords(e.gateCutoffAt) }) : t('business.exports.rowLine', { port: e.loadingPort, booking: e.bookingReference, cutoff: utcWords(e.gateCutoffAt) })}
          </span>
        ) : null}
        {i ? <span class="crow__sub">{[i.destPort, i.containerNo, i.etaAt ? t('tower.imports.eta', { date: dayWords(i.etaAt) }) : null, i.asked ? t('tower.imports.progress', { accepted: i.accepted, asked: i.asked }) : null].filter(Boolean).join(' · ')}</span> : null}
        {e && e.you === 'agent' ? <span class="crow__sub">{t('business.exports.rowFor', { exporter: e.exporterName })}</span> : null}
        {i && i.youAre === 'agent' && i.importerName ? <span class="crow__sub">{t('business.exports.rowFor', { exporter: i.importerName })}</span> : null}
        {e && e.missing ? <span class="crow__sub">{t(e.mode === 'air' ? 'business.exports.rowMissingAir' : 'business.exports.rowMissing', { n: e.missing })}</span> : null}
      </span>
      <Icon name="chevronRight" size={16} class="cdo__go" />
    </button>
  );
}
