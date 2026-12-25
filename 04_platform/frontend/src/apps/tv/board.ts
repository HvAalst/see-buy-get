import type { IconName } from '../../shared/ui/Icon';
import type { BusinessBoardRow, BusinessBoardSide } from './api';

/**
 * How often a business's board is read again. 2026-12-25 — every ten seconds (it was half a minute): a line that says something
 * just happened is of use while it is still just.
 */
export const READ_MS = 10_000;
/** How long one page of a list too long for the screen stays. */
export const PAGE_MS = 12_000;

/** The sign beside each state's word: a shape of its own, so nothing here is said by a colour. */
export const STATE_ICON: Record<BusinessBoardRow['state'], IconName> = {
  waiting: 'clock',
  ordered: 'badge',
  collecting: 'route',
  on_the_way: 'truck',
  at_border: 'globe',
  done: 'check',
  see_app: 'info',
};

/** An hour of the board's clock ("14:30"), or the day of another one ("Mon 28"), or neither. */
export type RowWhen = { time?: string; day?: string };

/** About when, as the board says it: the hour alone today; another day by its name and number, with the hour where one is known. */
export function whenOf(row: Pick<BusinessBoardRow, 'today' | 'day' | 'at'>, locale: string | undefined, clock?: string): RowWhen {
  const time = row.at ? timeIn(row.at, locale, clock) : undefined;
  if (row.today || !row.day) return { ...(time ? { time } : {}) };
  // The day is one on the board's own clock already: read at noon, and never moved to another by the screen's.
  const day = new Date(`${row.day}T12:00:00Z`);
  const said = Number.isNaN(day.getTime()) ? row.day : day.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
  return { day: said, ...(time ? { time } : {}) };
}

/**
 * An hour on the board's clock; the screen's own where none is said, or the browser does not know it. Counted to 24, as every departure
 * board does: a television sold with English (US) would write "04:30 PM", too wide to read from across a yard.
 */
export function timeIn(iso: string | number, locale: string | undefined, clock?: string): string {
  const at = new Date(iso);
  const hour: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
  try {
    return at.toLocaleTimeString(locale, { ...hour, ...(clock ? { timeZone: clock } : {}) });
  } catch {
    return at.toLocaleTimeString(locale, hour);
  }
}

/** How many rows fit on the screen, by their measured height; every one where nothing could be measured. */
export function rowsThatFit(box: number, row: number, gap: number, rows: number): number {
  if (box <= 0 || row <= 0) return Math.max(1, rows);
  return Math.max(1, Math.floor((box + gap) / (row + gap)));
}

/** The page of a list on show now, and how many there are. */
export function pageAt(rows: number, fit: number, turn: number): { from: number; at: number; of: number } {
  const of = Math.max(1, Math.ceil(rows / fit));
  const at = turn % of;
  return { from: at * fit, at, of };
}

/**
 * A board stands still all day, and some televisions keep a shadow of what stands still. It is moved a few points every minute,
 * round a small square: nobody sees it, and no line burns in.
 */
export function restShift(now: number): { x: number; y: number } {
  const step = Math.floor(now / 60_000) % 8;
  return [
    { x: 0, y: 0 },
    { x: 3, y: 0 },
    { x: 6, y: 0 },
    { x: 6, y: 3 },
    { x: 6, y: 6 },
    { x: 3, y: 6 },
    { x: 0, y: 6 },
    { x: 0, y: 3 },
  ][step];
}

/** Is there anything on this side at all? */
export const sideEmpty = (side: BusinessBoardSide): boolean => side.rows.length === 0;
