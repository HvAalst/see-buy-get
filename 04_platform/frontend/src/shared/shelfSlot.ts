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

/**
 * The parts of a place as it is stored ("Green-3"): its colour, its column counted from the first (0), and its row — or null where
 * the label is no place of a shelf. For a picture of the shelf with the place marked on it (a shop's screen, apps/tv/ShopBoard.tsx).
 */
export function slotAt(label: string | undefined): { colour: string; column: number; row: number } | null {
  const m = /^([A-Za-z]+)-(\d+)$/.exec(label ?? '');
  const column = m ? SHELF_COLORS.indexOf(m[1]) : -1;
  return m && column >= 0 ? { colour: m[1], column, row: Number(m[2]) } : null;
}

/** A colour's name in the reader's language. */
export function colourName(colour: string, t: Translate): string {
  return SHELF_COLORS.includes(colour) ? t(`common.shelf.colour.${colour.toLowerCase()}` as MessageKey) : colour;
}

/**
 * The place as it is SPOKEN: "Green 3, D 3". A voice reads "Green-3 · D3" as "green minus three" in some languages and
 * skips the dot in others; said with a pause and the letter apart from its number, every voice gets it right.
 */
export function slotAloud(label: string | undefined, t: Translate): string {
  const m = /^([A-Za-z]+)-(\d+)$/.exec(label ?? '');
  const column = m ? SHELF_COLORS.indexOf(m[1]) : -1;
  if (!m || column < 0) return (label ?? '').replace('-', ' ');
  return t('common.shelf.slotAloud', { colour: colourName(m[1], t), row: m[2], letter: columnLetter(column) });
}

/** "Green-3" → "Green-3 · D3" in the reader's language; a label that is no place of a shelf is shown as it is. */
export function slotName(label: string | undefined, t: Translate): string {
  const m = /^([A-Za-z]+)-(\d+)$/.exec(label ?? '');
  const column = m ? SHELF_COLORS.indexOf(m[1]) : -1;
  if (!m || column < 0) return label ?? '';
  return t('common.shelf.slot', { colour: colourName(m[1], t), row: m[2], place: `${columnLetter(column)}${m[2]}` });
}
