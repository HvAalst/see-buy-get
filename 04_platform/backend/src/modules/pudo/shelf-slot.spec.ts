import { NOTICE_LANGS, sayEnglish, sayIn, said } from './notice-words/say';
import { SHELF_COLORS } from './pudo.config';
import { columnLetter, slotParts, slotSaid } from './shelf-slot';

/**
 * 2026-12-01 — a place on a shop's shelf is said with its colour in the reader's language and, beside it, the column's
 * letter with the row: the colour was English everywhere, and nothing helped a clerk who cannot tell two tints apart.
 */
describe('a place on a shelf, said to a person', () => {
  const sentence = (label: string) => said('refuse.shelf.holdsParcels', { label: slotSaid(label), n: 2 });

  it('says the colour and row, and the letter of the column with the row', () => {
    expect(sayEnglish(sentence('Green-3'))).toBe('Green-3 · D3 holds 2 parcels');
    expect(sayEnglish(sentence('Red-1'))).toBe('Red-1 · A1 holds 2 parcels');
    expect(sayEnglish(sentence('Brown-30'))).toBe('Brown-30 · J30 holds 2 parcels');
  });

  it('says the colour in the reader’s language; the letter and the row are the same in all of them', () => {
    expect(sayIn('nl', sentence('Green-3'))).toContain('Groen-3 · D3');
    expect(sayIn('sw', sentence('Green-3'))).toContain('Kijani-3 · D3');
    expect(sayIn('bg', sentence('Green-3'))).toContain('Зелено-3 · D3');
    expect(sayIn('am', sentence('Green-3'))).toContain('አረንጓዴ-3 · D3');
  });

  it('every colour a column can have has its word in every language, and no two columns share a word', () => {
    for (const lang of NOTICE_LANGS) {
      const names = SHELF_COLORS.map((c) => (lang === 'en' ? sayEnglish(said('shelf.slot', { colour: said(`shelf.colour.${c.toLowerCase()}` as never), row: 1, place: 'x' })) : sayIn(lang, said('shelf.slot', { colour: said(`shelf.colour.${c.toLowerCase()}` as never), row: 1, place: 'x' }))));
      expect(names.every(Boolean)).toBe(true);
      expect(new Set(names).size).toBe(SHELF_COLORS.length);
    }
  });

  it('a label that is no place of a shelf is said as it is', () => {
    expect(slotSaid('Bin 4')).toBe('Bin 4');
    expect(slotSaid('Grey-2')).toBe('Grey-2');
    expect(slotParts(undefined)).toBeUndefined();
    expect(slotParts('Green-3')).toEqual({ colour: 'Green', column: 3, row: 3 });
    expect(columnLetter(0) + columnLetter(9)).toBe('AJ');
  });
});
