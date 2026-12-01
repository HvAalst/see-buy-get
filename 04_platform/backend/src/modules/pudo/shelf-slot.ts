import { SHELF_COLORS } from './pudo.config';
import type { NoticeKey } from './notice-words/catalog';
import { said } from './notice-words/say';
import type { SayValue } from './notice-words/say';

/**
 * A PLACE ON A SHOP'S SHELF, SAID TO A PERSON (2026-12-01 — the owner: "They can set rows and columns but in their screen
 * they are not named").
 *
 * The record keeps a place as "Green-3": the fourth column's colour and the row. That stays what is stored and what the
 * API carries. Said to somebody it had two faults: the colour was English in every language, and a clerk who cannot tell
 * teal from green had nothing else to go by. So a place is said with its colour in the reader's language AND the column's
 * letter with the row — "Green-3 · D3" — and either half finds it.
 */

/** A column's letter: A for the first colour, J for the tenth. */
export function columnLetter(column: number): string {
  return String.fromCharCode(65 + column);
}

/** "Green-3" → its column (0-based) and row; nothing for a label that is not a place of a shelf. */
export function slotParts(label: string | undefined): { colour: string; column: number; row: number } | undefined {
  const m = /^([A-Za-z]+)-(\d+)$/.exec(label ?? '');
  if (!m) return undefined;
  const column = SHELF_COLORS.indexOf(m[1]);
  return column < 0 ? undefined : { colour: m[1], column, row: Number(m[2]) };
}

/** The place as a phrase, for a notice or a refusal; a label that is no place of a shelf is said as it is. */
export function slotSaid(label: string): SayValue {
  const at = slotParts(label);
  if (!at) return label;
  return said('shelf.slot', { colour: said(`shelf.colour.${at.colour.toLowerCase()}` as NoticeKey), row: at.row, place: `${columnLetter(at.column)}${at.row}` });
}
