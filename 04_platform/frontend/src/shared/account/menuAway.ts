/**
 * IS THIS TAP A TAP AWAY FROM AN OPEN MENU? (2026-12-01 — the owner: "the help page closes immediately after I try to
 * open a btn".)
 *
 * A drop-down closes when the rest of the screen is tapped. A SHEET opened over it is not the rest of the screen: it is
 * drawn into the page's body so nothing can stack over it (HelpLink, the signed-out bar), which puts it outside the
 * menu's own element — and a tap on an article in the Help was read as a tap away, closed the menu, and unmounted the
 * Help that the menu was holding. So a tap inside a sheet, or on a sheet's backdrop, is not "away": the sheet answers
 * it itself.
 *
 * ONE CASE IS STILL AWAY: a menu that itself stands INSIDE that sheet (a select in a form in a sheet). The rest of its
 * own sheet is the rest of its screen, and a tap there closes it as anywhere else.
 *
 * Kept apart from the menus so it can be held to that by a test that needs no browser.
 */
export interface TapTarget {
  closest?: (selector: string) => unknown;
}

export const SHEET_PARTS = '.sheet, .sheet__backdrop';

export function tapIsAway(menu: ({ contains: (node: never) => boolean } & TapTarget) | null | undefined, target: unknown): boolean {
  if (!target) return true;
  if (menu?.contains(target as never)) return false;
  const node = target as TapTarget;
  const sheet = typeof node.closest === 'function' ? node.closest(SHEET_PARTS) : null;
  if (!sheet) return true;
  // The sheet the menu itself stands in, where it stands in one: a tap elsewhere in it is a tap away.
  const own = typeof menu?.closest === 'function' ? menu.closest('.sheet') : null;
  return Boolean(own) && own === sheet;
}
