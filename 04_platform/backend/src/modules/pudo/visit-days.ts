import { USE_LEAST } from './use-days.types';
import { VISIT_AT, VISIT_CUTS, VISIT_STAGES, type VisitAt, type VisitCut, type VisitNumbers, type VisitPart, type VisitStage } from './visit-days.types';

/*
 * 2026-12-28 — THE ARITHMETIC OF THE VISITS TO OUR SITE (visit-days.types.ts says what is counted, and what is not). Pure: one more added to a day's
 * row, and rows of many days read as one.
 */

/** So many visits came this far on one day: in all, and per part of each cut. */
export interface VisitDay {
  n: number;
  by: Partial<Record<VisitCut, Record<string, number>>>;
}

/** The parts one message is counted under. One that is not known is left out, never guessed. */
export type VisitOf = Partial<Record<VisitCut, string>>;

export const visitKey = (day: string, country: string, at: VisitAt): string => `${day}|${country}|${at}`;

/**
 * Not a visitor: what reads pages for a search engine, a chat's preview of a link, a test of our own. They say so themselves in the line every browser
 * sends, and one that does not say it is counted: nothing here is worth finding out more about somebody.
 * (A Cubot is a phone.)
 */
export const isRobot = (userAgent: string | undefined): boolean => !userAgent || /(?<!cu)bot\b|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|externalhit|whatsapp\/|curl\/|python|node-fetch/i.test(userAgent);

/** So many more, added to the row in place. */
export function addVisits(row: VisitDay, of: VisitOf, n: number): void {
  row.n += n;
  for (const cut of VISIT_CUTS) {
    const part = of[cut];
    if (part) (row.by[cut] ??= {})[part] = (row.by[cut]![part] ?? 0) + n;
  }
}

export type VisitSums = Record<VisitAt, VisitDay>;
export const noVisits = (): VisitSums => Object.fromEntries(VISIT_AT.map((at) => [at, { n: 0, by: {} }])) as unknown as VisitSums;

/** One day's row, put with the others of its stage. */
export function sumVisits(into: VisitDay, row: VisitDay): void {
  into.n += row.n;
  for (const cut of VISIT_CUTS) for (const [part, n] of Object.entries(row.by[cut] ?? {})) (into.by[cut] ??= {})[part] = (into.by[cut]![part] ?? 0) + n;
}

const NAME: Record<VisitStage, keyof VisitNumbers> = { open: 'opened', tap: 'tapped', begin: 'began', finish: 'finished', book: 'booked' };

/**
 * The numbers of ten or more, by name. In all, no more came to a step than to the one before it: a visit that goes on past midnight, or after the
 * page was opened again, is counted in two places.
 */
export function numbersOf(count: (at: VisitStage) => number, settle = false): VisitNumbers {
  const out: VisitNumbers = {};
  let most = Infinity;
  for (const at of VISIT_STAGES) {
    const n = settle ? Math.min(most, count(at)) : count(at);
    most = n;
    if (n >= USE_LEAST) out[NAME[at]] = n;
  }
  return out;
}

/** One cut of the visits, the part most of them have first. A part under ten everywhere keeps its name, as in use-days.ts: none of these names is a person's. */
export function visitParts(sums: VisitSums, cut: VisitCut): VisitPart[] {
  const names = new Set(VISIT_STAGES.flatMap((at) => Object.keys(sums[at].by[cut] ?? {})));
  const count = (name: string) => (at: VisitStage) => sums[at].by[cut]?.[name] ?? 0;
  const weight = (name: string) => VISIT_STAGES.map(count(name)).find((n) => n > 0) ?? 0;
  // What is not known any more comes last, whatever its size: it answers nothing.
  return [...names]
    .sort((a, b) => Number(a === 'again') - Number(b === 'again') || weight(b) - weight(a) || a.localeCompare(b))
    .map((name) => ({ name, ...numbersOf(count(name)) }));
}
