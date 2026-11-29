import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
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
export function useListing<T>(rows: readonly T[], words: (row: T) => ReadonlyArray<string | number | null | undefined>, pageSize: number = LISTING_PAGE, searchFrom: number = LISTING_SEARCH_FROM): ListingState<T> {
  const [typed, setTypedRaw] = useState('');
  const [offset, setOffset] = useState(0);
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
}

/**
 * A list with its search box above and its pages below. The search box shows once the list is longer than a handful,
 * the pages once it is longer than one page — a short list reads exactly as it did.
 *
 *   <Listing rows={vehicles} words={(v) => [v.plate, v.vehicleClass]}>{(shown) => shown.map((v) => <Row … />)}</Listing>
 */
export function Listing<T>({ rows, words, children, pageSize, searchFrom, placeholder }: ListingProps<T>) {
  const t = useT();
  const list = useListing(rows, words, pageSize, searchFrom);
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
