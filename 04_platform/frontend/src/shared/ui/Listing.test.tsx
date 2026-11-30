import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t } from '../i18n';
import { Listing, listingMatch, LISTING_PAGE, LISTING_SEARCH_FROM, ServerListing, useKept, type Kept, type ServerListingState } from './Listing';

/*
 * 2026-11-29 — ANY LIST, SEARCHED AND BY PAGE (the owner: "apply pagination for every list. Every listing should also have
 * a search functionality"). One component for every list of records the screens hold: a short list reads as it did, a
 * longer one gets a search box, one longer than a page gets its pages.
 */
const loads = (n: number) => Array.from({ length: n }, (_, i) => ({ code: `FRT-${String(i + 1).padStart(3, '0')}`, to: i % 2 ? 'Nairobi' : 'Mombasa' }));
const draw = (n: number) =>
  renderToString(
    <Listing rows={loads(n)} words={(l) => [l.code, l.to]}>
      {(shown) => (
        <ul>
          {shown.map((l) => (
            <li key={l.code}>{l.code}</li>
          ))}
        </ul>
      )}
    </Listing>,
  );
const rowsIn = (html: string) => (html.match(/<li>/g) ?? []).length;

describe('a list, searched and by page', () => {
  it('a short list reads exactly as it did: no search box, no pages', () => {
    const html = draw(LISTING_SEARCH_FROM - 1);
    expect(rowsIn(html)).toBe(LISTING_SEARCH_FROM - 1);
    expect(html).not.toContain('type="search"');
    expect(html).not.toContain('class="pager"');
  });

  it('a list longer than a handful gets a search box, in the reader’s words', () => {
    const html = draw(LISTING_SEARCH_FROM);
    expect(html).toContain('type="search"');
    expect(html).toContain(t('common.searchOptions'));
    expect(html).not.toContain('class="pager"');
    expect(rowsIn(html)).toBe(LISTING_SEARCH_FROM);
  });

  it('a list longer than a page shows the first page and says how many there are', () => {
    const html = draw(LISTING_PAGE + 25);
    expect(rowsIn(html)).toBe(LISTING_PAGE);
    expect(html).toContain('class="pager"');
    expect(html).toContain(`1–${LISTING_PAGE} of ${LISTING_PAGE + 25}`);
    expect(html).toContain('FRT-001');
    expect(html).not.toContain(`FRT-0${LISTING_PAGE + 1}`);
  });

  it('a row is found by every word typed, in any order and any case — and by nothing it does not say', () => {
    const row = ['FRT-012', 'Nairobi', undefined, 40, null];
    expect(listingMatch(row, '')).toBe(true);
    expect(listingMatch(row, '  ')).toBe(true);
    expect(listingMatch(row, 'nairobi')).toBe(true);
    expect(listingMatch(row, 'NAIROBI frt-012')).toBe(true);
    expect(listingMatch(row, '40 frt')).toBe(true);
    expect(listingMatch(row, 'nairobi mombasa')).toBe(false);
    expect(listingMatch(row, 'undefined')).toBe(false);
    expect(listingMatch(row, 'null')).toBe(false);
  });
});

/*
 * 2026-11-30 — A LIST THE SERVER PAGES, and a row's typed text kept while the row is off the page (the owner: "fix it" —
 * the long console lists and a business's parcels read a page at a time; the approval queues searched and paged).
 */
const served = (over: Partial<ServerListingState<{ code: string }>>): ServerListingState<{ code: string }> => ({
  rows: null,
  total: 0,
  whole: null,
  typed: '',
  setTyped: () => undefined,
  offset: 0,
  setOffset: () => undefined,
  pageSize: LISTING_PAGE,
  busy: false,
  failed: false,
  reload: () => undefined,
  ...over,
});
const drawServed = (list: ServerListingState<{ code: string }>) =>
  renderToString(
    <ServerListing list={list} loading={<p>reading</p>} empty={<p>none yet</p>} failed={<p>could not read</p>}>
      {(shown) => (
        <ul>
          {shown.map((l) => (
            <li key={l.code}>{l.code}</li>
          ))}
        </ul>
      )}
    </ServerListing>,
  );

describe('a list the server pages', () => {
  it('says it is reading until the first answer, and that it could not when the read failed — never an empty list', () => {
    expect(drawServed(served({}))).toBe('<p>reading</p>');
    expect(drawServed(served({ failed: true }))).toBe('<p>could not read</p>');
  });

  it('with nothing at all it says so; a search that found nothing keeps its search box and says no matches', () => {
    expect(drawServed(served({ rows: [], total: 0, whole: 0 }))).toBe('<p>none yet</p>');
    const html = drawServed(served({ rows: [], total: 0, whole: 143, typed: 'zzz' }));
    expect(html).toContain('type="search"');
    expect(html).toContain(t('common.noMatches'));
    expect(html).not.toContain('none yet');
  });

  it('shows the rows of the page it was given and the pages of the total the server said', () => {
    const html = drawServed(served({ rows: loads(LISTING_PAGE), total: 143, whole: 143, offset: 20 }));
    expect(rowsIn(html)).toBe(LISTING_PAGE);
    expect(html).toContain('type="search"');
    expect(html).toContain('21–40');
    expect(html).toContain('143');
  });

  it('a short list has no search box — unless it is short because of what was typed', () => {
    expect(drawServed(served({ rows: loads(3), total: 3, whole: 3 }))).not.toContain('type="search"');
    expect(drawServed(served({ rows: loads(1), total: 1, whole: 143, typed: 'FRT-001' }))).toContain('type="search"');
  });

  it('a failed read after a good one keeps what was read', () => {
    expect(rowsIn(drawServed(served({ rows: loads(4), total: 4, whole: 4, failed: true })))).toBe(4);
  });
});

describe('what a row holds typed is kept while the row is off the page', () => {
  it('a row drawn again reads what was typed in it; another row reads nothing of it', () => {
    const store: Kept = new Map();
    const Row = ({ id, type }: { id: string; type?: string }) => {
      const [why, setWhy] = useKept<string | null>(store, `why:${id}`, null);
      if (type !== undefined && why !== type) setWhy(type);
      return <i>{why ?? 'nothing'}</i>;
    };
    renderToString(<Row id="a" type="The licence is not readable" />);
    expect(renderToString(<Row id="a" />)).toBe('<i>The licence is not readable</i>');
    expect(renderToString(<Row id="b" />)).toBe('<i>nothing</i>');
  });
});

describe('a list that could not be read', () => {
  it('says so in the reader’s words when the screen gives none of its own — never nothing, never “none yet”', () => {
    const html = renderToString(
      <ServerListing list={served({ failed: true })} empty={<p>none yet</p>}>
        {() => <ul />}
      </ServerListing>,
    );
    expect(html).toContain(t('common.listFailed'));
    expect(html).toContain('role="alert"');
    expect(html).not.toContain('none yet');
  });
});
