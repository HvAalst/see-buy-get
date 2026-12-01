import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { articles } from '../../shared/guide/articles';
import { GuideArticles } from '../../shared/guide/GuideArticles';
import { ShelfScreen, openInHandOut, slotContents, slotParcelLine } from './screens/ShelfScreen';
import type { ShelfSlotView } from './types';

/*
 * 2026-12-01 — THE SHELF SCREEN NAMES ITS COLUMNS, AND A TAKEN PLACE OPENS (the owner: "They can set rows and columns but
 * in their screen they are not named. Also i wonder if they could click the grid and see which parcels are in their
 * storage shelf").
 */
const grid: ShelfSlotView[] = [
  { label: 'Red-1', color: 'Red', row: 1, col: 1, occupiedBy: 'P-1' },
  { label: 'Red-2', color: 'Red', row: 2, col: 1 },
  { label: 'Red-3', color: 'Red', row: 3, col: 1 },
  { label: 'Orange-1', color: 'Orange', row: 1, col: 2, consolidation: true, items: ['L-1', 'L-2'], maxItems: 12 },
  { label: 'Orange-2', color: 'Orange', row: 2, col: 2 },
  { label: 'Orange-3', color: 'Orange', row: 3, col: 2 },
];
const parcels = [
  { parcelId: 'P-1', readyAt: '2026-11-28T09:00:00Z', status: 'Unclaimed' },
  { parcelId: 'L-1', readyAt: '2026-11-30T09:00:00Z', status: 'Ready_For_Pickup' },
];
const screen = () =>
  renderToString(
    <ShelfScreen
      state={{ shelf: { grid, capacity: 6, free: 4 }, shelfState: 'ready', shopParcels: parcels, error: null, busy: null, agent: null } as never}
      actions={{ loadShelf: () => undefined, saveShelf: () => undefined, saveBagBays: () => undefined, go: () => undefined } as never}
    />,
  );

describe('the shelf screen', () => {
  it('heads every column with its letter and names its colour under the grid', () => {
    const html = screen();
    const head = /shelfgrid__row--head[^>]*>(.*?)<\/div>/.exec(html)?.[1] ?? '';
    expect(head).toMatch(/shelfhead shelfcell--red[^>]*>A</);
    expect(head).toMatch(/shelfhead shelfcell--orange[^>]*>B</);
    expect(head.split('shelfhead').length - 1).toBe(2);
    expect(html).toContain(t('common.shelf.colour.red'));
    expect(html).toContain(t('common.shelf.colour.orange'));
    expect(html).not.toContain(`</span> ${t('common.shelf.colour.amber')}`);
    expect(html).toContain(t('agent.shelf.markHint', { example: 'Green-3 · D3' }));
  });

  it('a cell reads as its place, and is said in full to a screen reader', () => {
    const html = screen();
    expect(html).toContain('>A1</button>');
    expect(html).toContain('>B3</button>');
    expect(html).toContain(t('agent.shelf.slotTakenAria', { label: 'Red-1 · A1' }));
    expect(html).toContain(t('agent.shelf.slotFreeAria', { label: 'Orange-2 · B2' }));
  });

  it('a taken place can be tapped: it opens, where it was switched off before', () => {
    const html = screen();
    const cells = [...html.matchAll(/<button[^>]*class="shelfcell[^>]*>/g)].map((m) => m[0]);
    expect(cells).toHaveLength(6);
    expect(cells.some((c) => /\sdisabled/.test(c))).toBe(false);
    expect(cells.filter((c) => c.includes('aria-haspopup="dialog"'))).toHaveLength(2);
    expect(html).toContain(t('agent.shelf.seeHint'));
    // And the labels for the shelf on the wall: to print here, or to save and print elsewhere.
    const buttons = [...html.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').trim());
    expect(buttons).toContain(t('agent.shelf.labelsPrint'));
    expect(buttons).toContain(t('agent.shelf.labelsSave'));
  });

  it('what stands in a place: one parcel in a slot, every small one in a bundle slot, each with what the shop knows of it', () => {
    expect(slotContents(grid, 'Red-1', parcels)).toEqual([{ id: 'P-1', parcel: parcels[0] }]);
    expect(slotContents(grid, 'Orange-1', parcels)).toEqual([{ id: 'L-1', parcel: parcels[1] }, { id: 'L-2', parcel: undefined }]);
    expect(slotContents(grid, 'Red-2', parcels)).toEqual([]);
    expect(slotContents(grid, 'Blue-9', parcels)).toEqual([]);
    expect(slotContents(grid, null, parcels)).toEqual([]);
  });

  it('a parcel tapped in its place opens in Hand out, found by its code: the screen first, then the parcel', () => {
    const did: string[] = [];
    openInHandOut({ go: (s) => void did.push(`go:${s}`), findRelease: async (id) => void did.push(`find:${id}`) }, 'P-1');
    expect(did).toEqual(['go:release', 'find:P-1']);
  });

  it('says since when a parcel waits, and when its free days are over; a parcel not on the list has only its code', () => {
    const line = slotParcelLine(parcels[0], t);
    expect(line).toContain(t('agent.shelf.inSlotSince', { when: new Date(parcels[0].readyAt).toLocaleDateString() }));
    expect(line).toContain(t('agent.counter.unclaimed'));
    expect(slotParcelLine(parcels[1], t)).not.toContain(t('agent.counter.unclaimed'));
    expect(slotParcelLine(undefined, t)).toBe('');
  });
});

describe('the help on shelves', () => {
  it('has a drawing with no words of its own, and says under it what it shows', () => {
    const article = articles(t).find((a) => a.id === 'shop-shelves')!;
    expect(article.picture).toEqual({ kind: 'shelf', caption: t('help.shop-shelves.picture') });
    const html = renderToString(<GuideArticles articles={[article]} />);
    expect(html).toContain('<figure');
    expect(html).toContain(t('help.shop-shelves.picture'));
    // In the drawing: the row numbers, the letters and the ringed place only.
    const texts = [...html.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
    expect(texts).toEqual(['1', '2', '3', 'A', 'B', 'C', 'D', 'D3']);
    expect(article.summary).toContain('Green-3 · D3');
  });
});
