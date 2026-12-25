import type { ImportRow } from '../tower/imports';
import type { ExportRow } from './exports';

/**
 * 2026-12-25 — IMPORT AND EXPORT, ONE LIST (the owner: "About business export, how about imports? I believe that the page should
 * have pills on top, a search and a plus+ small button that opens a slide up for registration of import/export of sea or air
 * load").
 *
 * The two were two pages, and Imports was shown only to a business that had said it imports or clears: one that only said it
 * sends never saw it. Goods crossing a border are one subject to whoever trades, so they are one page: what goes out and what
 * comes in, in one list, what needs somebody first. The pills choose what is looked through; the search finds one record.
 *
 * Everything here is pure: the page draws it, and the tests read it.
 */
export type TradeWay = 'export' | 'import';
export type TradeMode = 'sea' | 'air' | 'road' | 'rail';

export const TRADE_WAYS: readonly TradeWay[] = ['export', 'import'];
export const TRADE_MODES: readonly TradeMode[] = ['sea', 'air', 'road', 'rail'];

export interface TradeRow {
  /** Its own among both kinds: `export:exp_…`, `import:imp_…`. */
  key: string;
  way: TradeWay;
  /** How the goods cross the border. A train or a truck inland is a leg of a sea import, never its mode. */
  mode: TradeMode;
  id: string;
  code: string;
  goods: string;
  from?: string;
  to?: string;
  /** The next date that matters: the gate or the latest acceptance on the way out, the expected arrival on the way in. */
  at?: string;
  /** How many things wait on the reader: papers to give before the gate, or what an import still asks of them. */
  waiting: number;
  /** Something is wrong or about to be: at risk, missed, a box running over its free days, an import waiting on the reader. */
  urgent: boolean;
  /** Nothing more is expected of anybody: inside the gate, its box's clock not running over. */
  done: boolean;
  out?: ExportRow;
  in?: ImportRow;
}

const exportRow = (r: ExportRow): TradeRow => {
  const boxLate = (r.box?.kind === 'detention' || r.box?.kind === 'demurrage') && Boolean(r.box.overdue || r.box.dueSoon);
  const inside = r.timing.state === 'gated_in';
  return {
    key: `export:${r.exportId}`,
    way: 'export',
    mode: r.mode === 'air' ? 'air' : 'sea',
    id: r.exportId,
    code: r.code,
    goods: r.goodsDescription,
    ...(r.originCountry ? { from: r.originCountry } : {}),
    ...(r.destCountry ? { to: r.destCountry } : {}),
    ...(r.gateCutoffAt ? { at: r.gateCutoffAt } : {}),
    waiting: r.you === 'exporter' && !inside ? r.missing : 0,
    urgent: boxLate || r.timing.state === 'at_risk' || r.timing.state === 'missed',
    done: inside && !boxLate,
    out: r,
  };
};

const importRow = (r: ImportRow): TradeRow => ({
  key: `import:${r.importId}`,
  way: 'import',
  mode: (r.modes?.[0] ?? 'sea') as TradeMode,
  id: r.importId,
  code: r.code,
  goods: r.goodsDescription,
  from: r.originCountry,
  to: r.destCountry,
  ...(r.etaAt ? { at: r.etaAt } : {}),
  waiting: r.waitingOnYou,
  urgent: r.waitingOnYou > 0,
  done: false,
  in: r,
});

const DAY = 24 * 60 * 60 * 1000;
/** A date this long past is history: a gate missed in spring does not head the list in autumn. */
export const TRADE_OLD_DAYS = 30;

/**
 * WHAT NEEDS SOMEBODY FIRST: what is at risk or waits on the reader, by the nearest date; then what is on its way, by its
 * next date; then what is finished or long past, the newest first. A date long past makes no record urgent by itself — one
 * that still waits on the reader, or whose box still costs money, stays at the top whatever its date.
 */
export function tradeRows(exports: readonly ExportRow[], imports: readonly ImportRow[], now: number): TradeRow[] {
  const at = (r: TradeRow) => (r.at ? Date.parse(r.at) : NaN);
  const rank = (r: TradeRow): number => {
    if (r.done) return 2;
    const old = at(r) < now - TRADE_OLD_DAYS * DAY;
    const holds = r.way === 'import' ? r.waiting > 0 : r.out?.box?.kind === 'detention' || r.out?.box?.kind === 'demurrage' ? Boolean(r.out.box.overdue) : false;
    if (old && !holds) return 2;
    return r.urgent ? 0 : 1;
  };
  return [...exports.map(exportRow), ...imports.map(importRow)]
    .map((row, i) => ({ row, i, rank: rank(row), at: at(row) }))
    .sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      const [x, y] = [a.at, b.at];
      // No date said: after those that have one, in the order the server gave.
      if (Number.isNaN(x) || Number.isNaN(y)) return Number.isNaN(x) === Number.isNaN(y) ? a.i - b.i : Number.isNaN(x) ? 1 : -1;
      return (a.rank === 2 ? y - x : x - y) || a.i - b.i;
    })
    .map((s) => s.row);
}

/* ------------------------------------------------------------------- the pills -- */

/** What the list is looked through: one way, one mode, only what waits — or everything. */
export interface TradeFilter {
  way: TradeWay | '';
  mode: TradeMode | '';
  waiting: boolean;
}
export const NO_FILTER: TradeFilter = { way: '', mode: '', waiting: false };
export const isFiltered = (f: TradeFilter): boolean => f.way !== '' || f.mode !== '' || f.waiting;

const passes = (r: TradeRow, f: TradeFilter): boolean => (!f.way || r.way === f.way) && (!f.mode || r.mode === f.mode) && (!f.waiting || r.waiting > 0);

export interface TradeCounts {
  all: number;
  way: Record<TradeWay, number>;
  mode: Record<TradeMode, number>;
  waiting: number;
}

/** The number each pill says: how many are left when it is pressed, with the other pills as they are. */
export function tradeCounts(rows: readonly TradeRow[], f: TradeFilter): TradeCounts {
  const count = (patch: Partial<TradeFilter>) => rows.filter((r) => passes(r, { ...f, ...patch })).length;
  return {
    all: rows.length,
    way: { export: count({ way: 'export' }), import: count({ way: 'import' }) },
    mode: { sea: count({ mode: 'sea' }), air: count({ mode: 'air' }), road: count({ mode: 'road' }), rail: count({ mode: 'rail' }) },
    waiting: count({ waiting: true }),
  };
}

/** The modes that have a pill: by sea and by air always, by road and by rail once something came that way. */
export function tradeModes(rows: readonly TradeRow[], f: TradeFilter): TradeMode[] {
  return TRADE_MODES.filter((m) => m === 'sea' || m === 'air' || f.mode === m || rows.some((r) => r.mode === m));
}

/* ------------------------------------------------------------------ the search -- */

const fold = (s: string): string => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
const compact = (s: string): string => fold(s).replace(/[\s\-./]/g, '');

/** The words a record is found by, folded once. `countryName` turns a code into its name in the reader's language. */
export function tradeHaystack(row: TradeRow, countryName: (code: string) => string | undefined = () => undefined): { words: string; compact: string } {
  const e = row.out;
  const i = row.in;
  const parts = [
    row.code,
    row.goods,
    row.from,
    row.from ? countryName(row.from) : undefined,
    row.to,
    row.to ? countryName(row.to) : undefined,
    row.way,
    row.mode,
    ...(e ? [e.loadingPort, e.bookingReference, e.containerNo, e.vessel, e.voyage, ...(e.flights ?? []), e.airline, e.houseNumber, e.bookedWithName, e.exporterName, e.agentName] : []),
    ...(i ? [i.containerNo, i.destPort, i.dischargePort, i.importerName, i.agentName, i.roadFreightCode] : []),
    ((e?.modes ?? i?.modes) ?? []).includes('rail') ? 'rail train' : undefined,
  ].filter((p): p is string => typeof p === 'string' && p.trim() !== '');
  return { words: fold(parts.join(' ')), compact: compact(parts.join('')) };
}

/**
 * Whether every word of the search is found in the record. Each word is looked for as typed, and without its spaces, dashes,
 * dots and slashes — so the pieces of a reference typed apart ("MSCU 1234567", "176-12345675") are found in it.
 */
export function matchesTrade(row: TradeRow, query: string, countryName?: (code: string) => string | undefined): boolean {
  const terms = fold(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const hay = tradeHaystack(row, countryName);
  return terms.every((term) => hay.words.includes(term) || (compact(term) !== '' && hay.compact.includes(compact(term))));
}

/**
 * The list for these pills and this search: both hold, as in any list somebody narrows. `elsewhere` is how many more the
 * search finds outside the pills — somebody who types a container number wants that container, so an empty list says it is
 * there and shows it in one tap, and never only "nothing found" because a pill was still on.
 */
export function visibleTrade(rows: readonly TradeRow[], f: TradeFilter, query: string, countryName?: (code: string) => string | undefined): { shown: TradeRow[]; elsewhere: number } {
  const found = rows.filter((r) => matchesTrade(r, query, countryName));
  const shown = found.filter((r) => passes(r, f));
  return { shown, elsewhere: query.trim() ? found.length - shown.length : 0 };
}

/* ------------------------------------------------------------- who records what -- */

/**
 * WHO MAY RECORD ONE HERE: a business that sends, imports or arranges for others — each may record both, because a business
 * that sends today buys from abroad tomorrow. A clearing agent, or whoever was only appointed on a record, reads and gives
 * its word: the record belongs to the trader who appoints it.
 */
export function recordsTrade(activities: readonly string[]): boolean {
  return activities.some((a) => a === 'shipper' || a === 'importer' || a === 'expeditor');
}

/** What the slide-up starts on: what the pills show, else what the business does. */
export function startTrade(f: TradeFilter, activities: readonly string[]): { way: TradeWay; mode: TradeMode } {
  const sends = activities.some((a) => a === 'shipper' || a === 'expeditor');
  const way = f.way || (sends ? 'export' : 'import');
  // An export goes by sea or by air here; by road it is a load, posted under Domestic.
  const mode = f.mode && (way === 'import' || f.mode === 'sea' || f.mode === 'air') ? f.mode : 'sea';
  return { way, mode };
}

/** The modes each way is recorded by. */
export const modesOf = (way: TradeWay): readonly TradeMode[] => (way === 'export' ? ['sea', 'air'] : TRADE_MODES);
