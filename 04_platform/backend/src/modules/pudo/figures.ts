import { catalogueEntry } from '../../foundation/countries/catalogue';
import { cityKey, dayOf, FACT_BORDERS, FACT_HANDOVERS, FACT_OUTCOMES, FACT_PLACE_KINDS, FACT_VEHICLES, type FactDay, type FactRow, type FactTime } from './fact-days';

/**
 * 2026-12-20 — THE LIST OF NAMED FIGURES (the console's figures, step 1; the owner: "AI should generate new lines to the store of facts if
 * it is prompted to do that"). A FIGURE IS DATA, NOT CODE: a definition — what is measured, over which facts, split how, for which period —
 * read over the store of facts (fact-days.ts) and nothing else. Built-in figures are written here and cannot be removed; staff add more
 * through the console (FiguresService: one proposes, a different member of staff approves), and later an assistant proposes through the
 * same door. A definition is checked against the dimensions and measures the facts really carry: anything else is refused with why, and
 * the wish is kept for staff to see (a "wanted fact": something the store would have to start keeping).
 *
 * ANSWERING (answerFigure), on the server: over the days of a period (a week Sunday to Saturday, a month, a quarter, or chosen days),
 * WITHIN THE READER'S COUNTRIES only, never a sum of two currencies (money is split by currency, a converted total beside it marked so),
 * and NO SMALL GROUPS: a cell built from fewer than MIN_CELL deliveries says only that — the common practice of a minimum cell size in
 * published statistics. Every answer carries how it is counted, built from its definition, and its period.
 */

/** What a figure can keep to or split by: the facts' dimensions, and `capital`, derived from each country's capitals when read. */
export const FIGURE_DIMENSIONS = ['country', 'city', 'capital', 'place', 'placeKind', 'vehicle', 'handover', 'border', 'outcome'] as const;
export type FigureDimension = (typeof FIGURE_DIMENSIONS)[number];
/** A split by time, within the period. */
export const TIME_SPLITS = ['day', 'week', 'month'] as const;
export type TimeSplit = (typeof TIME_SPLITS)[number];
export type FigureSplit = FigureDimension | TimeSplit;
/** What a figure measures. Money ones are split by currency, always. */
export const FIGURE_MEASURES = ['count', 'kg', 'paid', 'fee', 'holdingByUs', 'onTime', 'tripHours', 'shelfHours'] as const;
export type FigureMeasure = (typeof FIGURE_MEASURES)[number];
export const MONEY_MEASURES: readonly FigureMeasure[] = ['paid', 'fee', 'holdingByUs'];
/**
 * 2026-12-27 — RATES (analytics.html, slice 2): one sum of the facts over another, so what is counted in a cell — and what the rule of no small
 * groups reads — is the parcels the rate is of (those promised a time, those carried, those collected at a shop), never every parcel. Each
 * is already a share or an average: it takes no share of its own. A day kept before times were counted adds nothing to it.
 */
export const RATE_MEASURES = {
  onTime: { over: 'timed', sum: 'onTime' },
  tripHours: { over: 'trips', sum: 'tripMin' },
  shelfHours: { over: 'shelved', sum: 'shelfMin' },
} as const satisfies Partial<Record<FigureMeasure, { over: FactTime; sum: FactTime }>>;
const rateOf = (m: FigureMeasure): { over: FactTime; sum: FactTime } | undefined => (RATE_MEASURES as Partial<Record<FigureMeasure, { over: FactTime; sum: FactTime }>>)[m];
export const FIGURE_PERIODS = ['week', 'month', 'quarter', 'days'] as const;
export type FigurePeriodKind = (typeof FIGURE_PERIODS)[number];

/** Fewer deliveries than this in a cell, and it says only "fewer than 10". */
export const MIN_CELL = 10;

/**
 * 2026-12-21 — NO SMALL GROUP WORKED OUT BY SUBTRACTION. The total is shown beside the cells, so one small cell — or several whose
 * deliveries together are fewer than MIN_CELL — would be the total less the cells shown. Within each currency, the smallest cells
 * shown are held beside them until at least two are hidden and the hidden ones hold MIN_CELL deliveries or more together (the
 * secondary suppression of statistics offices). A share's held cells count as hidden too.
 */
export function withoutSubtraction<T extends { currency?: string; deliveries: number; partDeliveries: number }>(tallies: T[], shown: (t: T) => FigureCell, share = false): FigureCell[] {
  const made = tallies.map((t) => ({ t, cell: shown(t) }));
  const byMoney = new Map<string, typeof made>();
  for (const m of made) byMoney.set(m.t.currency ?? '', [...(byMoney.get(m.t.currency ?? '') ?? []), m]);
  for (const group of byMoney.values()) {
    const hidden = () => group.filter((m) => m.cell.small || m.cell.held);
    if (!hidden().length) continue;
    const open = group.filter((m) => !m.cell.small && !m.cell.held).sort((a, b) => a.t.deliveries - b.t.deliveries);
    const sum = (f: (t: T) => number) => hidden().reduce((n, m) => n + f(m.t), 0);
    const fine = (n: number) => n === 0 || n >= MIN_CELL;
    // For a share, what is hidden of its part and of the rest is no small group either: the total share would give them.
    const enough = () => hidden().length >= 2 && sum((t) => t.deliveries) >= MIN_CELL && (!share || (fine(sum((t) => t.partDeliveries)) && fine(sum((t) => t.deliveries - t.partDeliveries))));
    while (!enough() && open.length) {
      const next = open.shift()!;
      next.cell = { key: next.cell.key, ...(next.cell.currency !== undefined ? { currency: next.cell.currency } : {}), held: true };
    }
  }
  return made.map((m) => m.cell);
}
/** The most splits, filter values and characters a definition holds; the longest period of chosen days. */
export const FIGURE_LIMITS = Object.freeze({ splits: 2, values: 20, valueChars: 80, nameChars: { least: 3, most: 80 }, days: 366 });

export type FigureFilters = Partial<Record<FigureDimension, string[]>>;

export interface FigureDefinition {
  id: string;
  /** Staff words: a built-in's in English, a staff-made one's as its proposer typed it. */
  name: string;
  measure: FigureMeasure;
  /** Only the facts with one of these values, per dimension. */
  filters: FigureFilters;
  /** A share: of what the filters keep, the part these keep too. Absent: the measure itself. */
  share?: FigureFilters;
  /** 0 to 2 splits; at most one by time. */
  split: FigureSplit[];
  period: FigurePeriodKind;
}

/** The values a dimension can take, where they are a fixed list; a country is checked against the catalogue; a city or place is free. */
export const FIXED_VALUES: Partial<Record<FigureDimension, readonly string[]>> = {
  capital: ['yes', 'no'],
  placeKind: FACT_PLACE_KINDS,
  vehicle: FACT_VEHICLES,
  handover: FACT_HANDOVERS,
  border: FACT_BORDERS,
  outcome: FACT_OUTCOMES,
};

/** Why a definition is refused: the part, and whether it asks for a fact the store does not keep (a wanted fact). */
export interface FigureRefusal {
  field: string;
  /** The dimension or measure asked for that does not exist. */
  wanted?: string;
}

const isIn = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);

function filtersBad(raw: unknown, field: 'filters' | 'share'): FigureRefusal | FigureFilters {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== 'object' || Array.isArray(raw)) return { field };
  const out: FigureFilters = {};
  for (const [dim, values] of Object.entries(raw as Record<string, unknown>)) {
    if (!isIn(FIGURE_DIMENSIONS, dim)) return { field: `${field}.${dim}`, wanted: dim };
    if (!Array.isArray(values) || !values.length || values.length > FIGURE_LIMITS.values) return { field: `${field}.${dim}` };
    const kept: string[] = [];
    for (const v of values) {
      if (typeof v !== 'string' || !v.trim() || v.trim().length > FIGURE_LIMITS.valueChars) return { field: `${field}.${dim}` };
      const t = dim === 'country' ? v.trim().toUpperCase() : v.trim();
      const fixed = FIXED_VALUES[dim];
      if (fixed && !fixed.includes(t)) return { field: `${field}.${dim}`, wanted: `${dim}=${t}` };
      if (dim === 'country' && !catalogueEntry(t)) return { field: `${field}.${dim}` };
      if (!kept.includes(t)) kept.push(t);
    }
    out[dim] = kept;
  }
  return out;
}

/**
 * A DEFINITION CHECKED WHOLE, as proposed (no id yet): its parts, each one the facts carry — or why not. Every check is made before
 * anything is written.
 */
export function definitionOf(raw: unknown): { def: Omit<FigureDefinition, 'id'> } | { refused: FigureRefusal } {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const name = typeof v.name === 'string' ? v.name.trim().replace(/\s+/g, ' ') : '';
  if (name.length < FIGURE_LIMITS.nameChars.least || name.length > FIGURE_LIMITS.nameChars.most) return { refused: { field: 'name' } };
  if (!isIn(FIGURE_MEASURES, v.measure)) return { refused: { field: 'measure', ...(typeof v.measure === 'string' && v.measure.trim() ? { wanted: v.measure.trim().slice(0, 40) } : {}) } };
  const filters = filtersBad(v.filters, 'filters');
  if ('field' in filters) return { refused: filters as FigureRefusal };
  const share = v.share === undefined || v.share === null ? undefined : filtersBad(v.share, 'share');
  if (share && 'field' in share) return { refused: share as FigureRefusal };
  if (share && (!Object.keys(share).length || rateOf(v.measure))) return { refused: { field: 'share' } };
  const split = v.split === undefined ? [] : v.split;
  if (!Array.isArray(split) || split.length > FIGURE_LIMITS.splits) return { refused: { field: 'split' } };
  for (const s of split) if (!isIn(FIGURE_DIMENSIONS, s) && !isIn(TIME_SPLITS, s)) return { refused: { field: 'split', ...(typeof s === 'string' && s.trim() ? { wanted: s.trim().slice(0, 40) } : {}) } };
  if (new Set(split).size !== split.length || split.filter((s) => isIn(TIME_SPLITS, s)).length > 1) return { refused: { field: 'split' } };
  const period = v.period === undefined ? 'week' : v.period;
  if (!isIn(FIGURE_PERIODS, period)) return { refused: { field: 'period' } };
  return { def: { name, measure: v.measure, filters: filters as FigureFilters, ...(share ? { share: share as FigureFilters } : {}), split: split as FigureSplit[], period } };
}

/**
 * THE BUILT-IN FIGURES: the questions the owner asked first, and what the facts really carry. Never removed, never changed by staff.
 * Ids are never renamed: a link or an assistant names a figure by its id.
 */
export const BUILT_IN_FIGURES: readonly FigureDefinition[] = Object.freeze([
  { id: 'deliveries-by-country', name: 'Deliveries per week by country', measure: 'count', filters: { outcome: ['delivered'] }, split: ['week', 'country'], period: 'month' },
  { id: 'bike-share-capital', name: 'Share of deliveries by bike, in capital cities and elsewhere', measure: 'count', filters: { outcome: ['delivered'] }, share: { vehicle: ['bike'] }, split: ['capital'], period: 'month' },
  { id: 'vehicle-share-capital', name: 'Deliveries by vehicle kind, in capital cities and elsewhere', measure: 'count', filters: { outcome: ['delivered'] }, split: ['vehicle', 'capital'], period: 'month' },
  { id: 'paid-by-vehicle-capital', name: 'What customers paid by vehicle kind, in capital cities and elsewhere', measure: 'paid', filters: { outcome: ['delivered'] }, split: ['vehicle', 'capital'], period: 'month' },
  { id: 'fee-by-country', name: "SeeBuyGet's fee by country", measure: 'fee', filters: { outcome: ['delivered', 'returned', 'unclaimed'] }, split: ['country'], period: 'month' },
  { id: 'holding-by-us', name: 'Holding fees paid by SeeBuyGet, by country', measure: 'holdingByUs', filters: {}, split: ['country'], period: 'month' },
  { id: 'door-or-shop', name: 'Collected at a shop or handed at the door', measure: 'count', filters: { outcome: ['delivered'] }, split: ['handover'], period: 'month' },
  { id: 'not-collected-share', name: 'Share not collected: returned or closed after nobody came', measure: 'count', filters: { outcome: ['delivered', 'returned', 'unclaimed'] }, share: { outcome: ['returned', 'unclaimed'] }, split: ['country'], period: 'month' },
  { id: 'cross-border-share', name: 'Share of deliveries across a border', measure: 'count', filters: { outcome: ['delivered'] }, share: { border: ['cross'] }, split: ['country'], period: 'quarter' },
  { id: 'busiest-places', name: 'Busiest shops and hub counters', measure: 'count', filters: { outcome: ['delivered'] }, split: ['place'], period: 'month' },
  { id: 'kg-by-city', name: 'Weight delivered by city', measure: 'kg', filters: { outcome: ['delivered'] }, split: ['city'], period: 'month' },
  { id: 'on-time-by-city', name: 'Ready to collect by the time promised, by city', measure: 'onTime', filters: {}, split: ['city'], period: 'month' },
  { id: 'trip-hours-by-week', name: 'Average hours from taken in to ready to collect, by week', measure: 'tripHours', filters: {}, split: ['week', 'border'], period: 'quarter' },
  { id: 'shelf-hours-by-city', name: 'Average hours a parcel waits to be collected, by city', measure: 'shelfHours', filters: {}, split: ['city'], period: 'month' },
] as FigureDefinition[]);

export const BUILT_IN_IDS: ReadonlySet<string> = new Set(BUILT_IN_FIGURES.map((f) => f.id));

/* ------------------------------------------------------------------------------------------------------------------------- period -- */

export interface FigurePeriod {
  kind: FigurePeriodKind;
  /** First and last day, inclusive, `YYYY-MM-DD` (UTC). */
  from: string;
  to: string;
}

const DAY = 86_400_000;
const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(`${s}T00:00:00Z`)) && dayOf(Date.parse(`${s}T00:00:00Z`)) === s;

/** The Sunday a week starts on, for a day (a week runs Sunday to Saturday: getUTCDay, 0 is Sunday). */
export function weekStartOf(day: string): string {
  const ms = Date.parse(`${day}T00:00:00Z`);
  return dayOf(ms - new Date(ms).getUTCDay() * DAY);
}

/**
 * THE PERIOD ASKED: the week (Sunday to Saturday), month or quarter holding `at` (today where none is given), or the days from `from` to
 * `to` (at most a year). Null where what is asked is not a period.
 */
export function periodOf(kind: string | undefined, at: string | undefined, from: string | undefined, to: string | undefined, now: number = Date.now()): FigurePeriod | null {
  const k = kind || 'week';
  if (!isIn(FIGURE_PERIODS, k)) return null;
  if (k === 'days') {
    if (!isDay(from) || !isDay(to) || from > to) return null;
    if ((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY + 1 > FIGURE_LIMITS.days) return null;
    return { kind: k, from, to };
  }
  const day = at === undefined || at === '' ? dayOf(now) : at;
  if (!isDay(day)) return null;
  const d = new Date(`${day}T00:00:00Z`);
  if (k === 'week') {
    const start = weekStartOf(day);
    return { kind: k, from: start, to: dayOf(Date.parse(`${start}T00:00:00Z`) + 6 * DAY) };
  }
  const firstMonth = k === 'month' ? d.getUTCMonth() : Math.floor(d.getUTCMonth() / 3) * 3;
  const months = k === 'month' ? 1 : 3;
  const start = Date.UTC(d.getUTCFullYear(), firstMonth, 1);
  const end = Date.UTC(d.getUTCFullYear(), firstMonth + months, 1) - DAY;
  return { kind: k, from: dayOf(start), to: dayOf(end) };
}

/** Every day of a period, in order. */
export function daysOf(p: Pick<FigurePeriod, 'from' | 'to'>): string[] {
  const out: string[] = [];
  for (let ms = Date.parse(`${p.from}T00:00:00Z`); ms <= Date.parse(`${p.to}T00:00:00Z`); ms += DAY) out.push(dayOf(ms));
  return out;
}

/* ------------------------------------------------------------------------------------------------------------------------ answer -- */

/** One cell of an answer: its place in the split, and its value — or only that it is built from fewer than MIN_CELL deliveries. */
export interface FigureCell {
  /** The split's values, in the order of the definition's split. */
  key: string[];
  /** For a money measure: the currency of this cell. */
  currency?: string;
  /** Deliveries counted in the cell (for a share: those the filters keep), or absent where fewer than MIN_CELL: never said exactly. */
  deliveries?: number;
  /** Fewer than MIN_CELL deliveries: no figure is given. */
  small?: true;
  /**
   * 2026-12-21 — HIDDEN SO A SMALL GROUP CANNOT BE WORKED OUT (the advice the owner brought: "preventing users from deducing a small
   * number by subtracting one total from another"). Either a cell hidden beside a small one, so the total less the cells shown never
   * gives the small one (the statistics offices' secondary suppression), or a share whose part — or what is left of it — is fewer than
   * MIN_CELL deliveries ("2 of 40 refused at the door" names two people as surely as a count of 2). No figure is given.
   */
  held?: true;
  /** The measure: a count, kilograms, or money in its currency's units. Absent for a share or a small cell. */
  value?: number;
  /** A share, 0 to 1. Absent where not a share, or a small cell. */
  share?: number;
}

/** A money figure's cells, summed in one reporting money beside them: marked converted, at today's market rates. */
export interface FigureConverted {
  key: string[];
  currency: string;
  value: number;
  /** Cells left out: in a money with no rate, or small. */
  leftOut: number;
}

export interface FigureAnswer {
  figure: FigureDefinition & { builtIn: boolean };
  period: FigurePeriod;
  /** The countries counted: the reader's (or the one picked). Null: every country (the reader works in every country). */
  countries: string[] | null;
  /** How it is counted, from the definition (the console says it in the reader's words). */
  how: { measure: FigureMeasure; filters: FigureFilters; share?: FigureFilters; split: FigureSplit[]; minCell: number; moneyBy: 'currency' | null };
  cells: FigureCell[];
  /** The whole period, all cells together (per currency for money). */
  total: FigureCell[];
  /** A money figure's totals in one reporting money, marked converted. */
  converted?: FigureConverted[];
  /** 2026-12-20 — the currencies of amounts left out of the converted totals: no rate to convert them by today. Said under them. */
  noRate?: string[];
  /**
   * 2026-12-20 — a figure that reads the vehicle kind: the share (0 to 1) of the deliveries its other filters keep whose vehicle kind is
   * not known (ended before it was kept, or never on a vehicle leg's stamp). Absent where none, or fewer than MIN_CELL deliveries.
   */
  vehicleUnknown?: number;
  /** Countries counted with no capital set, where the figure uses `capital`: everything there reads "not a capital". */
  capitalsUnset?: string[];
  /** Days of the period older than the window the counts are worked out again in (kept as they were last built). */
  daysKept: number;
}

/** What answering reads besides the days: the reader's countries, and each country's capitals. */
export interface AnswerContext {
  /** Null: every country. */
  scope: readonly string[] | null;
  capitalsOf(country: string): string[];
  /** 2026-12-20 — the country's town names merged (country-checklist.ts townMergesOf): read when the figure is read. */
  townMergesOf?(country: string): Array<{ from: string; to: string }>;
  /** A sum in one currency in the reporting money, or undefined where there is no rate. */
  convert?(amount: number, from: string): { value: number; currency: string } | undefined;
}

const MEASURE_SUM: Record<FigureMeasure, keyof FactRow> = { count: 'count', kg: 'grams', paid: 'paid', fee: 'fee', holdingByUs: 'holdingByUs', onTime: 'onTime', tripHours: 'tripMin', shelfHours: 'shelfMin' };
const valueOf = (measure: FigureMeasure, sum: number): number => (measure === 'count' ? sum : measure === 'kg' ? Math.round(sum) / 1000 : Math.round(sum) / 100);

/**
 * 2026-12-20 — A TOWN'S NAME AS IT IS COUNTED: merged into another by the country's town names where one says so (followed, so a chain
 * of merges ends in one name, never in a loop); else as it was given.
 */
export function townNamed(country: string, city: string, merges: ReadonlyArray<{ from: string; to: string }>): string {
  if (!city || !merges.length) return city;
  const into = new Map(merges.map((m) => [cityKey(m.from, country), m.to]));
  let name = city;
  for (let i = 0; i < merges.length; i++) {
    const next = into.get(cityKey(name, country));
    if (next === undefined) break;
    name = next;
  }
  return name;
}

/** ANSWER A FIGURE over these days (any order; days outside the period are ignored). */
export function answerFigure(def: FigureDefinition & { builtIn?: boolean }, days: readonly FactDay[], period: FigurePeriod, ctx: AnswerContext, keptBefore?: string): FigureAnswer {
  const money = MONEY_MEASURES.includes(def.measure);
  const rate = rateOf(def.measure);
  // On time is a share itself: the part that was on time, of those promised a time.
  const isShare = Boolean(def.share) || def.measure === 'onTime';
  const sumField = def.measure === 'onTime' ? 'timed' : MEASURE_SUM[def.measure];
  const countOf = (row: FactRow): number => (rate ? (row[rate.over] ?? 0) : row.count);
  const inPeriod = days.filter((d) => d.day >= period.from && d.day <= period.to);
  // Each country's capitals, by their compared names, once.
  const capitals = new Map<string, Set<string>>();
  const merged = new Map<string, Array<{ from: string; to: string }>>();
  const townOf = (country: string, city: string): string => {
    if (!ctx.townMergesOf || !city) return city;
    if (!merged.has(country)) merged.set(country, ctx.townMergesOf(country));
    return townNamed(country, city, merged.get(country)!);
  };
  const capitalOf = (country: string, city: string): 'yes' | 'no' => {
    if (!capitals.has(country)) capitals.set(country, new Set(ctx.capitalsOf(country).map((c) => cityKey(c, country)).filter(Boolean)));
    const town = townOf(country, city);
    return town && capitals.get(country)!.has(cityKey(town, country)) ? 'yes' : 'no';
  };
  const dimOf = (row: FactRow, day: string, dim: FigureSplit): string => {
    if (dim === 'capital') return capitalOf(row.country, row.city);
    if (dim === 'city') return townOf(row.country, row.city);
    if (dim === 'day') return day;
    if (dim === 'week') return weekStartOf(day);
    if (dim === 'month') return day.slice(0, 7);
    return String(row[dim]);
  };
  const keeps = (row: FactRow, day: string, filters: FigureFilters | undefined): boolean => Object.entries(filters ?? {}).every(([dim, values]) => (values as string[]).includes(dimOf(row, day, dim as FigureDimension)));
  const scope = ctx.scope ? new Set(ctx.scope.map((c) => c.toUpperCase())) : null;
  // A cell: deliveries kept by the filters, the measure over them, and for a share the same over the part.
  type Tally = { key: string[]; currency?: string; deliveries: number; sum: number; part: number; partDeliveries: number };
  const cells = new Map<string, Tally>();
  const totals = new Map<string, Tally>();
  const add = (into: typeof cells, key: string[], currency: string | undefined, row: FactRow, inPart: boolean) => {
    const k = JSON.stringify([key, currency ?? null]);
    const cell = into.get(k) ?? { key, ...(currency !== undefined ? { currency } : {}), deliveries: 0, sum: 0, part: 0, partDeliveries: 0 };
    cell.deliveries += countOf(row);
    cell.sum += Number(row[sumField] ?? 0);
    if (def.measure === 'onTime') {
      cell.part += row.onTime ?? 0;
      cell.partDeliveries += row.onTime ?? 0;
    } else if (inPart) {
      cell.part += Number(row[sumField] ?? 0);
      cell.partDeliveries += countOf(row);
    }
    into.set(k, cell);
  };
  for (const d of inPeriod) {
    for (const row of d.rows) {
      // Never another country's: a row of no known country only for somebody who works in every country.
      if (scope && !scope.has(row.country)) continue;
      if (!keeps(row, d.day, def.filters)) continue;
      // A rate is read over what it is a rate of: a town with nothing promised has no line, rather than a small group of none.
      if (rate && !countOf(row)) continue;
      const inPart = def.share ? keeps(row, d.day, def.share) : true;
      const key = def.split.map((s) => dimOf(row, d.day, s));
      const currency = money ? row.currency : undefined;
      add(cells, key, currency, row, inPart);
      add(totals, [], currency, row, inPart);
    }
  }
  const smallGroup = (n: number) => n > 0 && n < MIN_CELL;
  const shown = (c: Tally): FigureCell => {
    const base = { key: c.key, ...(c.currency !== undefined ? { currency: c.currency } : {}) };
    if (c.deliveries < MIN_CELL) return { ...base, small: true };
    // On time says how SeeBuyGet did, not what a person did: five late of a hundred names nobody, and hiding it would hide a town that does well.
    if (def.share && (smallGroup(c.partDeliveries) || smallGroup(c.deliveries - c.partDeliveries))) return { ...base, deliveries: c.deliveries, held: true };
    if (isShare) return { ...base, deliveries: c.deliveries, share: c.sum > 0 ? Math.round((c.part / c.sum) * 10_000) / 10_000 : 0 };
    // An average, in hours to one decimal.
    if (rate) return { ...base, deliveries: c.deliveries, value: Math.round((c.sum / c.deliveries / 60) * 10) / 10 };
    return { ...base, deliveries: c.deliveries, value: valueOf(def.measure, c.sum) };
  };
  const order = (a: FigureCell, b: FigureCell) => {
    const ka = JSON.stringify([a.key, a.currency ?? '']);
    const kb = JSON.stringify([b.key, b.currency ?? '']);
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  };
  const out = withoutSubtraction([...cells.values()], shown, Boolean(def.share)).sort(order);
  const total = [...totals.values()].map(shown).sort(order);
  // A money figure, beside its cells: their sums in one reporting money, marked converted — never in place of them.
  let converted: FigureConverted[] | undefined;
  const noRate = new Set<string>();
  if (money && !def.share && ctx.convert) {
    const groups = new Map<string, FigureConverted>();
    for (const cell of [...out, ...total.map((t) => ({ ...t, key: ['*'] }))]) {
      const k = JSON.stringify(cell.key);
      const at = cell.value !== undefined ? ctx.convert(cell.value, cell.currency!) : undefined;
      const g = groups.get(k) ?? { key: cell.key, currency: at?.currency ?? '', value: 0, leftOut: 0 };
      if (at) {
        g.value = Math.round((g.value + at.value) * 100) / 100;
        g.currency = at.currency;
      } else {
        g.leftOut += 1;
        if (cell.value !== undefined && cell.currency) noRate.add(cell.currency);
      }
      groups.set(k, g);
    }
    converted = [...groups.values()].filter((g) => g.currency);
  }
  // The vehicle kind not known: over the deliveries every filter but the vehicle's keeps, so a figure of bikes says it too.
  let vehicleUnknown: number | undefined;
  const usesVehicle = def.split.includes('vehicle') || 'vehicle' in def.filters || Boolean(def.share && 'vehicle' in def.share);
  if (usesVehicle) {
    const { vehicle: _v, ...others } = def.filters;
    let all = 0;
    let unknown = 0;
    for (const d of inPeriod)
      for (const row of d.rows) {
        if ((scope && !scope.has(row.country)) || !keeps(row, d.day, others)) continue;
        all += countOf(row);
        if (row.vehicle === 'unknown') unknown += countOf(row);
      }
    if (all >= MIN_CELL && unknown > 0) vehicleUnknown = Math.round((unknown / all) * 10_000) / 10_000;
  }
  const usesCapital = def.split.includes('capital') || 'capital' in def.filters || Boolean(def.share && 'capital' in def.share);
  const counted = new Set(inPeriod.flatMap((d) => d.rows.map((r) => r.country)).filter((c) => c && (!scope || scope.has(c))));
  const capitalsUnset = usesCapital ? [...counted].filter((c) => !ctx.capitalsOf(c).length).sort() : [];
  return {
    figure: { ...def, builtIn: Boolean(def.builtIn) },
    period,
    countries: ctx.scope ? [...ctx.scope].map((c) => c.toUpperCase()).sort() : null,
    how: { measure: def.measure, filters: def.filters, ...(def.share ? { share: def.share } : {}), split: def.split, minCell: MIN_CELL, moneyBy: money ? 'currency' : null },
    cells: out,
    total,
    ...(converted && converted.length ? { converted } : {}),
    ...(noRate.size ? { noRate: [...noRate].sort() } : {}),
    ...(vehicleUnknown !== undefined ? { vehicleUnknown } : {}),
    ...(capitalsUnset.length ? { capitalsUnset } : {}),
    daysKept: keptBefore ? daysOf(period).filter((d) => d < keptBefore).length : 0,
  };
}
