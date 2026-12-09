import { Fragment, type ComponentChildren } from 'preact';

/**
 * 2026-12-09 — EVERY SCREEN READS AGAIN WHEN A COUNTRY IS PICKED (C1; the owner, settled by common practice: "settle them the
 * same way"). About 38 of the console's screens read their own lists when they open (their own `useEffect`), with the country
 * picked then sent along. Picking another country re-read the console's own lists only, so those screens went on showing the
 * old country's lines until somebody opened them again — a member of staff reading Kenya's queue under "Netherlands".
 *
 * One key the reads depend on, not 38 patches: the screen on view is drawn under the country picked, and a pick draws it
 * anew, so whatever it reads when it opens it reads again, for the country now picked. What the screen held for the old
 * country (a row open, a filter typed) goes with it, as it does in any directory when the region is changed.
 *
 * The console's shell (app.tsx) draws every screen inside this; readAgainOnPick.test.tsx holds it to that.
 */
export function ReadAgainOnPick({ picked, children }: { picked: string | null | undefined; children: ComponentChildren }) {
  return <Fragment key={picked || '*'}>{children}</Fragment>;
}
