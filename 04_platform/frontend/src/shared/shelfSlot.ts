import type { MessageKey, Translate } from './i18n';

/**
 * A PLACE ON A SHOP'S SHELF, AS A PERSON READS IT (2026-12-01 — the owner: "They can set rows and columns but in their
 * screen they are not named").
 *
 * The server keeps a place as "Green-3": a column's colour and a row. Shown as it was kept, the colour was English in
 * every language, and a clerk who cannot tell teal from green had nothing else to go by. So a place is shown with its
 * colour in the reader's language and, beside it, the column's letter with the row: "Green-3 · D3". Either half finds it.
 * The server says it the same way in its own sentences (backend shelf-slot.ts).
 */

/** Mirror of the backend SHELF_COLORS (pudo.config.ts): the colour each column has, first to tenth. */
export const SHELF_COLORS = ['Red', 'Orange', 'Amber', 'Green', 'Teal', 'Blue', 'Indigo', 'Violet', 'Pink', 'Brown'];

/** A column's letter: A for the first colour, J for the tenth. */
export function columnLetter(column: number): string {
  return String.fromCharCode(65 + column);
}

/** A colour's name in the reader's language. */
export function colourName(colour: string, t: Translate): string {
  return SHELF_COLORS.includes(colour) ? t(`common.shelf.colour.${colour.toLowerCase()}` as MessageKey) : colour;
}

/** "Green-3" → "Green-3 · D3" in the reader's language; a label that is no place of a shelf is shown as it is. */
export function slotName(label: string | undefined, t: Translate): string {
  const m = /^([A-Za-z]+)-(\d+)$/.exec(label ?? '');
  const column = m ? SHELF_COLORS.indexOf(m[1]) : -1;
  if (!m || column < 0) return label ?? '';
  return t('common.shelf.slot', { colour: colourName(m[1], t), row: m[2], place: `${columnLetter(column)}${m[2]}` });
}
