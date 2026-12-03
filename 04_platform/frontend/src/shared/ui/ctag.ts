/**
 * THE CONSOLE'S TAG TONES — every one drawn by console.css (`.ctag--ok` …).
 *
 * 2026-12-03 — a tone was worked out in some forty places, each with a list of its own: a map of states, a function, a
 * choice written in the class. One of them said `muted`, which no sheet draws, and six tags in the console were bare
 * words for a month. A tag's class is made here, so a tone that is not one of these fails the type check wherever it
 * came from.
 */
export type CtagTone = 'ok' | 'warn' | 'danger' | 'info' | 'quiet';

/** The class of a console tag in this tone. */
export function ctag(tone: CtagTone): string {
  return `ctag ctag--${tone}`;
}
