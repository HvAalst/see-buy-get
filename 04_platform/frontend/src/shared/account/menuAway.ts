/**
 * IS THIS TAP A TAP AWAY FROM AN OPEN MENU? (2026-12-01 — the owner: "the help page closes immediately after I try to
 * open a btn".)
 *
 * A drop-down closes when the rest of the screen is tapped. A SHEET is not the rest of the screen: it is drawn into the
 * page's body so nothing can stack over it (HelpLink, the signed-out bar), which puts it outside the menu's own element
 * — and a tap on an article in the Help was read as a tap away, closed the menu, and unmounted the Help that the menu
 * was holding. So a tap inside any sheet, or on a sheet's backdrop, is never "away": the sheet answers it itself.
 *
 * Kept apart from the menu so it can be held to that by a test that needs no browser.
 */
export interface TapTarget {
  closest?: (selector: string) => unknown;
}

export const SHEET_PARTS = '.sheet, .sheet__backdrop';

export function tapIsAway(menu: { contains: (node: never) => boolean } | null | undefined, target: unknown): boolean {
  if (!target) return true;
  if (menu?.contains(target as never)) return false;
  const node = target as TapTarget;
  if (typeof node.closest === 'function' && node.closest(SHEET_PARTS)) return false;
  return true;
}
