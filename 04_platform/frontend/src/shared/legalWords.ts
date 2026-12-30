import { t as said, type MessageKey } from './i18n';

/*
 * 2026-12-30 — how a legal question is drawn, for our staff in the console (apps/tower) and for an adviser on their own page (apps/home).
 */

/** What a question can be about: the book's own subjects (backend/assets/legal/questions.json; legal-words.test.ts holds the two together). */
export const LEGAL_AREAS = ['carriage', 'papers', 'licences', 'title', 'data', 'terms', 'money', 'emissions'] as const;

/** A subject in the reader's language; one we have no word for yet as the book writes it. */
export function areaWord(key: string, asWritten?: string, t: (key: MessageKey) => string = said): string {
  return (LEGAL_AREAS as readonly string[]).includes(key) ? t(`advice.area.${key}` as MessageKey) : (asWritten ?? key);
}

/**
 * A question with numbered points, "(1) … (2) …", taken apart: what stands before them, and each point with its number. One long paragraph
 * of five points is read by nobody. A number that only refers to a point ("does it change (1) to (3)?") starts none: they are read in order.
 */
export function pointsOf(text: string): { lead: string; points: string[] } {
  const starts: number[] = [];
  for (let n = 1, from = 0; ; n += 1) {
    const at = from + text.slice(from).search(new RegExp(`(^|\\s)\\(${n}\\)\\s`));
    if (at < from) break;
    const start = text.indexOf('(', at);
    starts.push(start);
    from = start + 1;
  }
  if (starts.length < 2) return { lead: text, points: [] };
  return { lead: text.slice(0, starts[0]).trim(), points: starts.map((s, i) => text.slice(s, starts[i + 1]).trim()) };
}
