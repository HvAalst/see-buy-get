import type { MessageKey } from '../../shared/i18n';
import type { FigureView } from './figures';
import type { Screen } from './useTowerApp';

/**
 * 2026-12-21 — THE CONSOLE'S ONE BAR (the owner: one box at the top, Search and Ask; "it should have the AI and general modus").
 *
 * SEARCH finds a record by its code or number, a shop, hub or company by its name, a person by their full phone number (the
 * server: console-search.service.ts, which also keeps each to the reader's roles and countries), and a page by its name (here).
 * ASK answers from the figures: until an AI is switched on, the words typed are matched against the figures' names, and the one
 * chosen opens with its answer on the Figures screen. The AI, when it comes, picks through the same list (plan 2026-12-20).
 */
export type BarMode = 'search' | 'ask';

/** The kinds the server finds, in the order they are shown. */
/** 2026-12-21 — a customer first: found by their number, with their parcels just under them. */
export const HIT_KINDS = ['customers', 'parcels', 'loads', 'bags', 'vehicles', 'drivers', 'shops', 'hubs', 'cases', 'companies'] as const;
export type HitKind = (typeof HIT_KINDS)[number];

export interface BarHit {
  id: string;
  label: string;
  line?: string;
  screen: string;
  open: string;
  /** A customer: parcels they sent, and parcels sent to them. */
  sent?: number;
  received?: number;
}

export type BarFound = Record<HitKind, BarHit[]> & { q: string; byPhone: boolean };

/** Each kind's heading. */
export const HIT_HEADING: Record<HitKind, MessageKey> = {
  customers: 'tower.bar.kind.customers',
  parcels: 'tower.bar.kind.parcels',
  loads: 'tower.bar.kind.loads',
  bags: 'tower.bar.kind.bags',
  vehicles: 'tower.bar.kind.vehicles',
  drivers: 'tower.bar.kind.drivers',
  shops: 'tower.bar.kind.shops',
  hubs: 'tower.bar.kind.hubs',
  cases: 'tower.bar.kind.cases',
  companies: 'tower.bar.kind.companies',
};

/** What to ask the server: from three characters, or two for a code that has a digit in it. */
export function searchable(q: string): boolean {
  const s = q.trim();
  return s.length >= 3 || (s.length === 2 && /\d/.test(s));
}

/** Reads as a question: it ends with a question mark, or starts as one does. Then Ask is suggested. */
export function readsAsQuestion(q: string): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return false;
  if (s.endsWith('?')) return true;
  return /^(what|how|which|who|when|where|why|share|show|count|number of|percentage|wat|hoeveel|welke|nini|ngapi|asilimia|колко|кои|какво)\b/.test(s);
}

/** The pages whose name holds what was typed, among those offered. */
export function pagesMatching(q: string, offered: readonly Screen[], nameOf: (s: Screen) => string): Screen[] {
  const s = q.trim().toLowerCase();
  if (s.length < 2) return [];
  return offered.filter((screen) => nameOf(screen).toLowerCase().includes(s)).slice(0, 5);
}

/** Words that say nothing about which figure: they never decide a match. */
const QUIET = new Set(['the', 'and', 'for', 'per', 'what', 'how', 'many', 'much', 'which', 'share', 'show', 'last', 'this', 'that', 'with', 'from', 'are', 'was', 'were', 'our', 'all', 'of', 'in', 'by', 'is']);

/**
 * The figures the typed words point to, best first: every word of three letters or more (bar the quiet ones) is looked for in
 * a figure's name; a figure is offered when at least one is found, ranked by how many. Only figures in use: built in or approved.
 */
export function figuresMatching(q: string, items: readonly FigureView[]): FigureView[] {
  const words = q
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3 && !QUIET.has(w));
  if (!words.length) return [];
  return items
    .filter((v) => v.state === 'built_in' || v.state === 'approved')
    .map((v) => {
      const name = v.figure.name.toLowerCase();
      return { v, hits: words.filter((w) => name.includes(w) || name.includes(w.replace(/s$/, ''))).length };
    })
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits || a.v.figure.name.localeCompare(b.v.figure.name))
    .slice(0, 6)
    .map((x) => x.v);
}

/** Every hit in one list, in the order shown: Enter opens the first, the arrows walk them. */
export function hitsInOrder(found: BarFound | null): Array<{ kind: HitKind; hit: BarHit }> {
  if (!found) return [];
  return HIT_KINDS.flatMap((kind) => (found[kind] ?? []).map((hit) => ({ kind, hit })));
}
