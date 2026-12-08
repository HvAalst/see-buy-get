// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import './english';
import { loadOutsPage, type HubLoadOutView } from './outOnTime';
import { bagTagsPage, bagTagsZpl, chosenOf, tagSizeMm } from './print';

/*
 * 2026-12-09 — PRINTING IN A BATCH (hub plan part 8; the owner, D10: "a"). Held to here: several tags in one page, one a page, each
 * on a page the size its label says — the page itself black on white; the tags in one file for a thermal label printer; several
 * load-out lists in one page, each on its own page with its lines to sign, escaped, black on white; nothing to print where nothing
 * is chosen; and what is chosen kept in the list's own order.
 */

const SVG = (code: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="60mm" viewBox="0 0 100 60"><text>${code}</text></svg>`;

describe('bag tags in a batch', () => {
  it('one tag a page, each the size its label says, in one page titled for the reader', () => {
    const page = bagTagsPage([{ code: 'BAG-1', svg: SVG('BAG-1') }, { code: 'BAG-2', svg: SVG('BAG-2') }], 'Bag tags — Juja <Hub>', 'en')!;
    const doc = new DOMParser().parseFromString(page, 'text/html');
    expect([...doc.querySelectorAll('section.tag')].map((s) => s.getAttribute('data-code'))).toEqual(['BAG-1', 'BAG-2']);
    expect(doc.querySelectorAll('section.tag svg')).toHaveLength(2);
    expect(doc.title).toBe('Bag tags — Juja <Hub>');
    expect(page).not.toContain('<Hub>');
    expect(page).toContain('@page { size: 100mm 60mm; margin: 0; }');
    expect(page).toContain('break-after: page');
  });

  it('a tag that says no size prints on the printer’s own paper; the page adds no colour of its own', () => {
    const page = bagTagsPage([{ code: 'BAG-1', svg: '<svg viewBox="0 0 10 10"></svg>' }], 'Bag tags', 'en')!;
    expect(page).toContain('@page { margin: 12mm; }');
    const colours = page.match(/#[0-9a-f]{3,6}\b/gi) ?? [];
    expect(new Set(colours.map((c) => c.toLowerCase()))).toEqual(new Set(['#fff', '#000']));
    expect(tagSizeMm(SVG('x'))).toEqual({ width: 100, height: 60 });
    expect(tagSizeMm('<svg width="100" height="60"></svg>')).toBeNull();
  });

  it('nothing to print where no tag came; the thermal file is each tag’s label, one after the other', () => {
    expect(bagTagsPage([], 'Bag tags', 'en')).toBeNull();
    expect(bagTagsZpl([{ code: 'A', svg: '', zpl: '^XA^FDA^XZ' }, { code: 'B', svg: '' }, { code: 'C', svg: '', zpl: ' ^XA^FDC^XZ\n' }])).toBe('^XA^FDA^XZ\n^XA^FDC^XZ\n');
    expect(bagTagsZpl([{ code: 'B', svg: '' }])).toBeNull();
  });

  it('what is chosen, in the list’s own order — a choice no longer listed let go', () => {
    const rows = [{ k: 'a' }, { k: 'b' }, { k: 'c' }];
    expect(chosenOf(rows, (r) => r.k, new Set(['c', 'a', 'gone']))).toEqual([{ k: 'a' }, { k: 'c' }]);
    expect(chosenOf(rows, (r) => r.k, new Set())).toEqual([]);
  });
});

describe('load-out lists in a batch', () => {
  const list = (id: string, over: Partial<HubLoadOutView> = {}): HubLoadOutView => ({
    loadOutId: id,
    mdpId: 'MDP-1',
    hubName: 'Central <Sort>',
    driverDid: 'did:driver:1',
    driverName: 'Juma',
    plate: 'KDA 123A',
    bags: [{ code: `BAG-${id}`, to: 'Nakuru', closedWith: 'seal', sealNumber: 'KE 123', parcels: ['P1', 'P2'] }],
    parcels: 2,
    at: '2026-12-08T10:00:00.000Z',
    by: 'Otieno',
    ...over,
  });

  it('each list on a page of its own, with its vehicle, bags and lines to sign — escaped, black on white', () => {
    const page = loadOutsPage([list('1'), list('2', { plate: 'KDB 9', confirmedAt: '2026-12-08T10:05:00.000Z' })], t, 'en', (iso) => `at ${iso.slice(11, 16)}`)!;
    const doc = new DOMParser().parseFromString(page, 'text/html');
    const sections = [...doc.querySelectorAll('section.list')];
    expect(sections).toHaveLength(2);
    expect(sections.map((s) => s.querySelector('h1')?.textContent)).toEqual(['Load-out list — Central <Sort>', 'Load-out list — Central <Sort>']);
    expect(sections[0].textContent).toContain('KDA 123A');
    expect(sections[0].textContent).toContain('BAG-1');
    expect(sections[0].textContent).toContain('at 10:00');
    expect(sections[0].textContent).not.toContain('Confirmed by the driver');
    expect(sections[1].textContent).toContain('KDB 9');
    expect(sections[1].textContent).toContain('Confirmed by the driver');
    expect(sections.every((s) => s.querySelector('.sign')?.textContent?.includes('Driver’s signature'))).toBe(true);
    expect(doc.title).toBe('Load-out lists — Central <Sort>');
    expect(page).not.toContain('<Sort>');
    expect(page).toContain('.list { break-after: page;');
    const colours = page.match(/#[0-9a-f]{3,6}\b/gi) ?? [];
    expect(new Set(colours.map((c) => c.toLowerCase()))).toEqual(new Set(['#fff', '#000']));
  });

  it('nothing to print where no list is chosen', () => {
    expect(loadOutsPage([], t, 'en', (iso) => iso)).toBeNull();
  });
});
