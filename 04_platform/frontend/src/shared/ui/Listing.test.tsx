import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t } from '../i18n';
import { Listing, listingMatch, LISTING_PAGE, LISTING_SEARCH_FROM } from './Listing';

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
