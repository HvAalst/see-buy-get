import { describe, expect, it } from 'vitest';
import { t } from './i18n';
import { DRIVER_LOCALES } from './i18n/locales';
import { SHELF_COLORS, colourName, columnLetter, slotName } from './shelfSlot';

/*
 * 2026-12-01 — a place on a shop's shelf is shown with its colour in the reader's language and, beside it, the column's
 * letter with the row (the owner: "in their screen they are not named").
 */
describe('a place on a shelf, as a person reads it', () => {
  it('says the colour and row, and the column’s letter with the row', () => {
    expect(slotName('Green-3', t)).toBe('Green-3 · D3');
    expect(slotName('Red-1', t)).toBe('Red-1 · A1');
    expect(slotName('Brown-30', t)).toBe('Brown-30 · J30');
  });

  it('a label that is no place of a shelf is shown as it is, and nothing as nothing', () => {
    expect(slotName('Bin 4', t)).toBe('Bin 4');
    expect(slotName('Grey-2', t)).toBe('Grey-2');
    expect(slotName(undefined, t)).toBe('');
  });

  it('every column has a letter of its own and a colour with a name', () => {
    const letters = SHELF_COLORS.map((_, i) => columnLetter(i));
    expect(letters.join('')).toBe('ABCDEFGHIJ');
    const names = SHELF_COLORS.map((c) => colourName(c, t));
    expect(new Set(names).size).toBe(SHELF_COLORS.length);
    expect(names.every((n) => !n.startsWith('common.'))).toBe(true);
  });

  it('every language names all ten colours, each with a word of its own, and says the place the same way', () => {
    const files = import.meta.glob<{ words: Record<string, string> }>('./i18n/words/*/base.ts', { eager: true });
    expect(Object.keys(files).length).toBeGreaterThanOrEqual(4);
    for (const [path, file] of Object.entries(files)) {
      // Polish and Russian hold what a driver reads, and no driver is shown a place on a shop's shelf.
      if (DRIVER_LOCALES.some((l) => path.includes(`/words/${l}/`))) continue;
      const names = SHELF_COLORS.map((c) => file.words[`common.shelf.colour.${c.toLowerCase()}`]);
      expect(names.every(Boolean), path).toBe(true);
      expect(new Set(names).size, path).toBe(SHELF_COLORS.length);
      expect(file.words['common.shelf.slot'], path).toBe('{colour}-{row} · {place}');
    }
  });
});
