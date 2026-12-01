import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { ARTICLE_SPECS, articles } from '../../shared/guide/articles';
import { GuideArticles } from '../../shared/guide/GuideArticles';
import { consoleArticles } from '../../shared/guide/staff-articles';
import { SHELF_COLORS, slotAloud } from '../../shared/shelfSlot';
import { SHELF_INK, shelfLabelsHtml } from './shelf-labels';

/*
 * 2026-12-01 — LABELS FOR THE SHELF ITSELF, and the standard for a drawing in the help (the owner: "fix as recommended …
 * keep robustness and UX for a global community in mind. If that means setting a new standard, then so it is").
 */
describe('the labels a shop puts on its shelf', () => {
  const html = shelfLabelsHtml(3, 4, t, 'en');

  it('has one label a column and one a row, for the shelf as it is', () => {
    expect(html.split('class="col"').length - 1).toBe(4);
    expect(html.split('class="row"').length - 1).toBe(3);
    expect([...html.matchAll(/class="letter">([^<]+)</g)].map((m) => m[1])).toEqual(['A', 'B', 'C', 'D']);
    expect([...html.matchAll(/class="num">([^<]+)</g)].map((m) => m[1])).toEqual(['1', '2', '3']);
  });

  it('says each column’s colour in words too: a black-and-white print still tells them apart', () => {
    expect([...html.matchAll(/class="name">([^<]+)</g)].map((m) => m[1])).toEqual(['Red', 'Orange', 'Amber', 'Green'].map((c) => t(`common.shelf.colour.${c.toLowerCase()}` as never)));
    for (const colour of SHELF_COLORS) expect(SHELF_INK[colour], colour).toMatch(/^#[0-9a-f]{6}$/);
    expect(new Set(Object.values(SHELF_INK)).size).toBe(SHELF_COLORS.length);
  });

  it('is one file that needs nothing else: no script, nothing fetched, sizes in millimetres, nothing cut by a page edge', () => {
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<meta charset="utf-8">');
    expect(html).not.toMatch(/<script|src=|href=|url\(|@import/);
    expect(html).toContain('break-inside: avoid');
    expect(html).toMatch(/\.col \{ width: \d+mm; height: \d+mm; \}/);
    expect(html).toContain(t('agent.shelf.labelsHow'));
  });

  it('never more columns than there are colours, and what a shop typed cannot break the page', () => {
    expect(shelfLabelsHtml(1, 99, t).split('class="col"').length - 1).toBe(SHELF_COLORS.length);
    const odd = shelfLabelsHtml(1, 1, ((key: string) => (key === 'agent.shelf.labelsTitle' ? '<b>"x"&' : key)) as never);
    expect(odd).toContain('&lt;b&gt;&quot;x&quot;&amp;');
    expect(odd).not.toContain('<b>');
  });
});

describe('a place, read aloud', () => {
  it('is said with a pause and the letter apart from its number, never with a dash a voice reads as "minus"', () => {
    expect(slotAloud('Green-3', t)).toBe('Green 3, D 3');
    expect(slotAloud('Green-3', t)).not.toMatch(/[-·]/);
    expect(slotAloud('Bin-4', t)).toBe('Bin 4');
    expect(slotAloud(undefined, t)).toBe('');
  });
});

describe('a drawing in the help', () => {
  const drawn = ARTICLE_SPECS.filter((s) => s.picture);

  it('is in the articles on the shelf and on the two kinds of seal', () => {
    expect(drawn.map((s) => `${s.id}:${s.picture}`).sort()).toEqual(['bag-seals:bag-seal', 'load-seals:load-seal', 'shop-shelves:shelf']);
  });

  it('is in the staff console’s help too, where the console shows the same article', () => {
    expect(consoleArticles().find((a) => a.id === 'bag-seals')?.picture?.kind).toBe('bag-seal');
  });

  it('carries no words of its own — letters and numbers as they stand on the thing — and says what it shows under it', () => {
    for (const article of articles(t).filter((a) => a.picture)) {
      const html = renderToString(<GuideArticles articles={[article]} />);
      expect(html.split('<svg').length - 1, article.id).toBe(1);
      const texts = [...html.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
      expect(texts.length, article.id).toBeGreaterThan(0);
      for (const text of texts) expect(text, article.id).toMatch(/^[A-Z0-9 ]+$/);
      expect(article.picture!.caption.length, article.id).toBeGreaterThan(40);
      expect(article.picture!.caption.startsWith('help.'), article.id).toBe(false);
      expect(html).toContain('<figcaption');
    }
  });
});
