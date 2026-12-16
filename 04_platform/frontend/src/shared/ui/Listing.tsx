import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useT } from '../i18n';
import { Pager } from './Pager';
import { SearchInput } from './SearchInput';

/** How many rows a list shows at a time. */
export const LISTING_PAGE = 20;
/** A search box over a handful of rows is only in the way: it shows once a list is longer than this. */
export const LISTING_SEARCH_FROM = 6;

/** Whether a row is found by these words: every word typed must be in one of the row's own, in any order, any case. */
export function listingMatch(words: ReadonlyArray<string | number | null | undefined>, typed: string): boolean {
  const asked = typed.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!asked.length) return true;
  const own = words.filter((w) => w != null).map((w) => String(w).toLowerCase());
  return asked.every((a) => own.some((w) => w.includes(a)));
}

export interface ListingState<T> {
  /** The rows to draw: those found, of the page shown. */
  shown: T[];
  /** How many are found — all of them when nothing is searched for. */
  found: number;
  typed: string;
  setTyped: (typed: string) => void;
  offset: number;
  setOffset: (offset: number) => void;
  pageSize: number;
  /** Whether the list is long enough for a search box. */
  searchable: boolean;
}

/**
 * 2026-11-29 — ANY LIST, SEARCHED AND BY PAGE (the owner: "apply pagination for every list. Every listing should also
 * have a search functionality"). For a list the screen already holds: nothing is asked of the server. The page goes
 * back to the first when the words change, and to the last there is when the list gets shorter under it.
 */
export function useListing<T>(rows: readonly T[], words: (row: T) => ReadonlyArray<string | number | null | undefined>, pageSize: number = LISTING_PAGE, searchFrom: number = LISTING_SEARCH_FROM, searchAsked?: string | null): ListingState<T> {
  const [typed, setTypedRaw] = useState(() => searchAsked?.trim() ?? '');
  const [offset, setOffset] = useState(0);
  // 2026-12-16 — words asked from outside (a link naming one row): put in the search box as if typed, the first page shown. Each time
  // they change to words; nothing asked leaves what the person typed as it is.
  useEffect(() => {
    const next = searchAsked?.trim();
    if (!next) return;
    setTypedRaw(next);
    setOffset(0);
  }, [searchAsked]);
  const searchable = rows.length >= searchFrom;
  const asked = searchable ? typed : '';
  // `words` is left out of what this depends on: a function written in the screen, new at each draw, the same question.
  const found = useMemo(() => (asked.trim() ? rows.filter((r) => listingMatch(words(r), asked)) : [...rows]), [rows, asked]);
  const last = Math.max(0, Math.floor((found.length - 1) / pageSize) * pageSize);
  useEffect(() => {
    if (offset > last) setOffset(last);
  }, [offset, last]);
  const from = Math.min(offset, last);
  return {
    shown: found.slice(from, from + pageSize),
    found: found.length,
    typed: asked,
    setTyped: (next) => {
      setTypedRaw(next);
      setOffset(0);
    },
    offset: from,
    setOffset,
    pageSize,
    searchable,
  };
}

export interface ListingProps<T> {
  rows: readonly T[];
  /** What a row is found by: its code, its name, its place, its state — whatever the row shows in words. */
  words: (row: T) => ReadonlyArray<string | number | null | undefined>;
  /** Draws the rows of the page shown. */
  children: (shown: T[]) => ComponentChildren;
  pageSize?: number;
  searchFrom?: number;
  /** What the search box says it searches; "Search the list…" in the reader's language when left out. */
  placeholder?: string;
  /**
   * 2026-12-16 — words to search for, asked by something outside the list (a notice's link to one row on a later page): put in the
   * search box as if typed, whenever they change to words. Left out, or null, the search is the person's alone.
   */
  asked?: string | null;
}

/**
 * A list with its search box above and its pages below. The search box shows once the list is longer than a handful,
 * the pages once it is longer than one page — a short list reads exactly as it did.
 *
 *   <Listing rows={vehicles} words={(v) => [v.plate, v.vehicleClass]}>{(shown) => shown.map((v) => <Row … />)}</Listing>
 */
export function Listing<T>({ rows, words, children, pageSize, searchFrom, placeholder, asked }: ListingProps<T>) {
  const t = useT();
  const list = useListing(rows, words, pageSize, searchFrom, asked);
  return (
    <>
      {list.searchable ? <SearchInput value={list.typed} onInput={list.setTyped} placeholder={placeholder ?? t('common.searchOptions')} label={placeholder ?? t('common.searchOptions')} /> : null}
      {list.typed.trim() && !list.found ? (
        <p class="hint" role="status">
          {t('common.noMatches')}
        </p>
      ) : (
        children(list.shown)
      )}
      <Pager offset={list.offset} limit={list.pageSize} total={list.found} onOffset={list.setOffset} />
    </>
  );
}

/* ------------------------------------------------------------ what a row holds typed -- */

/** What the rows of a list hold typed — a reason being written, a date — kept by the list while a row is off the page. */
export type Kept = Map<string, unknown>;

/** One per list, for as long as its screen is open: leaving the screen forgets it, as it always did. */
export function useKeptStore(): Kept {
  return useRef<Kept>(new Map()).current;
}

/**
 * 2026-11-30 — A ROW'S OWN TYPED TEXT, KEPT WHILE THE ROW IS OFF THE PAGE. A list whose rows hold something being typed
 * could not be searched or paged: the row leaves the screen and what was typed in it went with it. Read as `useState`,
 * with the list's store and a name for the row's field.
 */
export function useKept<T>(store: Kept, key: string, initial: T): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => (store.has(key) ? (store.get(key) as T) : initial));
  return [
    value,
    (next) => {
      store.set(key, next);
      setValue(next);
    },
  ];
}

/* ---------------------------------------------------------------- a list the server pages -- */

export interface ServerPage<T> {
  items: T[];
  total: number;
}
export interface ServerAsk {
  q: string;
  limit: number;
  offset: number;
}

export interface ServerListingState<T> {
  /** The rows of the page shown; null until the first answer. */
  rows: T[] | null;
  /** How many are found by the words typed — all of them when nothing is searched for. */
  total: number;
  /** How many there are with nothing searched for: whether the list is long enough for a search box. */
  whole: number | null;
  typed: string;
  setTyped: (typed: string) => void;
  offset: number;
  setOffset: (offset: number) => void;
  pageSize: number;
  busy: boolean;
  /** The last read failed: what is shown is what was read before, or nothing. */
  failed: boolean;
  reload: () => void;
}

/** How long after the last letter a search is asked of the server. */
export const LISTING_SEARCH_WAIT_MS = 300;

/**
 * 2026-11-30 — A LIST READ FROM THE SERVER A PAGE AT A TIME, searched there. For a list that can run into thousands for
 * one reader (every shop of a country, a business's parcels over the years): the screen holds the twenty it shows.
 * `read` answers null when the read failed. `again` is what the list is read again on — whatever says its rows changed.
 */
export function useServerListing<T>(read: (ask: ServerAsk) => Promise<ServerPage<T> | null>, again: readonly unknown[] = [], pageSize: number = LISTING_PAGE): ServerListingState<T> {
  const [typed, setTypedRaw] = useState('');
  const [asked, setAsked] = useState('');
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState<ServerPage<T> | null>(null);
  const [whole, setWhole] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    const next = typed.trim();
    if (next === asked) return;
    const id = setTimeout(() => {
      setAsked(next);
      setOffset(0);
    }, LISTING_SEARCH_WAIT_MS);
    return () => clearTimeout(id);
  }, [typed, asked]);
  useEffect(() => {
    let live = true;
    setBusy(true);
    void read({ q: asked, limit: pageSize, offset }).then((answer) => {
      if (!live) return;
      setBusy(false);
      if (!answer) return setFailed(true);
      setFailed(false);
      // Past the end — rows went while a later page was open: back to the last page there is.
      if (!answer.items.length && answer.total > 0 && offset > 0) return setOffset(Math.max(0, Math.floor((answer.total - 1) / pageSize) * pageSize));
      setPage(answer);
      if (!asked) setWhole(answer.total);
    });
    return () => {
      live = false;
    };
    // `read` is left out: a function written in the screen, new at each draw, the same question.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, offset, turn, pageSize, ...again]);
  return {
    rows: page?.items ?? null,
    total: page?.total ?? 0,
    whole,
    typed,
    setTyped: setTypedRaw,
    offset,
    setOffset,
    pageSize,
    busy,
    failed,
    reload: () => setTurn((n) => n + 1),
  };
}

export interface ServerListingProps<T> {
  list: ServerListingState<T>;
  /** Draws the rows of the page shown. */
  children: (shown: T[]) => ComponentChildren;
  /** Shown until the first answer. */
  loading?: ComponentChildren;
  /** Shown when there is nothing at all — never when a search found nothing. */
  empty?: ComponentChildren;
  /** Shown when the list could not be read and nothing was read before. */
  failed?: ComponentChildren;
  placeholder?: string;
}

/** The search box above, the rows of the page, the pages below — as `Listing`, for a list the server pages. */
export function ServerListing<T>({ list, children, loading, empty, failed, placeholder }: ServerListingProps<T>) {
  const t = useT();
  // Could not be read: said so, never as an empty list. A screen gives its own words with its way to ask again.
  if (list.rows === null)
    return (
      <>
        {list.failed
          ? (failed ?? (
              <p class="hint" role="alert">
                {t('common.listFailed')}
              </p>
            ))
          : (loading ?? null)}
      </>
    );
  const searching = Boolean(list.typed.trim());
  if (!searching && list.total === 0 && list.whole === 0) return <>{empty ?? null}</>;
  const searchable = searching || (list.whole ?? list.total) >= LISTING_SEARCH_FROM;
  return (
    <>
      {searchable ? <SearchInput value={list.typed} onInput={list.setTyped} placeholder={placeholder ?? t('common.searchOptions')} label={placeholder ?? t('common.searchOptions')} /> : null}
      {searching && !list.total && !list.busy ? (
        <p class="hint" role="status">
          {t('common.noMatches')}
        </p>
      ) : (
        children(list.rows)
      )}
      <Pager offset={list.offset} limit={list.pageSize} total={list.total} onOffset={list.setOffset} busy={list.busy} />
    </>
  );
}
