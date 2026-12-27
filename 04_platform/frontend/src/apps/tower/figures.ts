import type { components } from '../../lib/sbg';
import { countryNameIn } from '../../shared/documents/documents';
import { formatMoney, formatNumber, getLocale, type MessageKey, type Translate } from '../../shared/i18n';
import { toCsv } from '../../shared/csv';
import { stampDayUtc, stampMonth } from './stamp';

/**
 * 2026-12-20 — THE CONSOLE'S FIGURES, as the console reads them (backend figures.ts, figures.service.ts). A figure is a definition —
 * what is measured, over which facts, split how, for which period — answered by the server over the daily counts, within the reader's
 * countries only, money never added across currencies, and no group of fewer than 10 deliveries shown. What this file holds is the
 * screen's own reading: the words for each part, how it is counted said from the definition, the period stepped back and on, the CSV,
 * and what stops a proposal before it is sent. The server refuses the same, whatever a screen lets through.
 */

export const FIGURE_DIMENSIONS = ['country', 'city', 'capital', 'place', 'placeKind', 'vehicle', 'handover', 'border', 'outcome'] as const;
export type FigureDimension = (typeof FIGURE_DIMENSIONS)[number];
export const TIME_SPLITS = ['day', 'week', 'month'] as const;
export type FigureSplit = FigureDimension | (typeof TIME_SPLITS)[number];
export const FIGURE_MEASURES = ['count', 'kg', 'paid', 'fee', 'holdingByUs', 'onTime', 'tripHours', 'shelfHours'] as const;
export type FigureMeasure = (typeof FIGURE_MEASURES)[number];
export const MONEY_MEASURES: readonly FigureMeasure[] = ['paid', 'fee', 'holdingByUs'];
/** 2026-12-27 — already a share or an average (backend RATE_MEASURES): no share is taken of it. */
export const RATE_MEASURES: readonly FigureMeasure[] = ['onTime', 'tripHours', 'shelfHours'];
export const FIGURE_PERIODS = ['week', 'month', 'quarter', 'days'] as const;
export type FigurePeriodKind = (typeof FIGURE_PERIODS)[number];
export const MIN_CELL = 10;

/** The values a dimension takes where they are a fixed list (as the server checks them); a country, a city, a place are typed. */
export const FIXED_VALUES: Partial<Record<FigureDimension, readonly string[]>> = {
  capital: ['yes', 'no'],
  placeKind: ['shop', 'hub', 'none'],
  vehicle: ['bike', 'motorcycle', 'tuktuk', 'car', 'van', 'bus', 'truck', 'none', 'unknown'],
  handover: ['door', 'shop', 'other'],
  border: ['cross', 'domestic'],
  outcome: ['delivered', 'returned', 'unclaimed', 'voided'],
};

export type FigureFilters = Partial<Record<FigureDimension, string[]>>;

export interface FigureDefinition {
  id: string;
  name: string;
  measure: FigureMeasure;
  filters: FigureFilters;
  share?: FigureFilters;
  split: FigureSplit[];
  period: FigurePeriodKind;
}

export type FigureState = 'built_in' | 'proposed' | 'approved' | 'withdrawn' | 'declined';

export interface FigureView {
  figure: FigureDefinition;
  state: FigureState;
  builtIn: boolean;
  proposedBy?: string;
  proposedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  withdrawAsked?: { by: string; at: string; reason: string };
  mine: boolean;
}

export interface FigureWish {
  id: string;
  at: string;
  by: string;
  name: string;
  wanted: string;
}

export interface FigureList {
  items: FigureView[];
  wishes: FigureWish[];
  /** 2026-12-20 — towns shops and hubs gave that the map does not know: perhaps another's spelling, to merge in the country's tick list. */
  unknownTowns?: Array<{ country: string; town: string; places: number }>;
  counts?: { lastAt?: string; windowStart?: string };
  /** 2026-12-27 — an AI picks the figure for a question typed in the bar. */
  ai?: boolean;
}

/* -------------------------------------------------------------------------------------------------------- asked, and what changed -- */

/** 2026-12-27 — what became of a question put to the figures (backend figure-ask.types.ts). */
export type FigureAskView = components['schemas']['FigureAskView'];
export type FigureChanges = components['schemas']['FigureChanges'];
export type FigureChange = FigureChanges['items'][number];

/** What another part of the console asks this screen to open: a figure, for days of its own where it says so, or one written out to propose. */
export interface FigureAsked {
  seq: number;
  id?: string;
  period?: { kind: FigurePeriodKind; at?: string; from?: string; to?: string };
  /** The words it was asked with, where the AI chose it. */
  question?: string;
  drafted?: Omit<FigureDefinition, 'id'>;
}

export interface FigureCell {
  key: string[];
  currency?: string;
  deliveries?: number;
  small?: true;
  /** 2026-12-21 — hidden so a small group cannot be worked out by subtraction (figures.ts on the server). */
  held?: true;
  value?: number;
  share?: number;
}

export interface FigureAnswer {
  figure: FigureDefinition & { builtIn: boolean };
  period: { kind: FigurePeriodKind; from: string; to: string };
  countries: string[] | null;
  how: { measure: FigureMeasure; filters: FigureFilters; share?: FigureFilters; split: FigureSplit[]; minCell: number; moneyBy: 'currency' | null };
  cells: FigureCell[];
  total: FigureCell[];
  converted?: Array<{ key: string[]; currency: string; value: number; leftOut: number }>;
  capitalsUnset?: string[];
  /** 2026-12-20 — currencies left out of the converted totals: no rate today. */
  noRate?: string[];
  /** 2026-12-20 — a figure reading the vehicle kind: the share (0 to 1) of its deliveries whose kind is not known. */
  vehicleUnknown?: number;
  daysKept: number;
}

/* -------------------------------------------------------------------------------------------------------------------------- words -- */

export const MEASURE_LABEL: Record<FigureMeasure, MessageKey> = {
  count: 'tower.figures.m.count',
  kg: 'tower.figures.m.kg',
  paid: 'tower.figures.m.paid',
  fee: 'tower.figures.m.fee',
  holdingByUs: 'tower.figures.m.holdingByUs',
  onTime: 'tower.figures.m.onTime',
  tripHours: 'tower.figures.m.tripHours',
  shelfHours: 'tower.figures.m.shelfHours',
};
/** How each measure is counted, in one line. */
export const MEASURE_HOW: Record<FigureMeasure, MessageKey> = {
  count: 'tower.figures.how.count',
  kg: 'tower.figures.how.kg',
  paid: 'tower.figures.how.paid',
  fee: 'tower.figures.how.fee',
  holdingByUs: 'tower.figures.how.holdingByUs',
  onTime: 'tower.figures.how.onTime',
  tripHours: 'tower.figures.how.tripHours',
  shelfHours: 'tower.figures.how.shelfHours',
};
export const DIMENSION_LABEL: Record<FigureSplit, MessageKey> = {
  country: 'tower.figures.d.country',
  city: 'tower.figures.d.city',
  capital: 'tower.figures.d.capital',
  place: 'tower.figures.d.place',
  placeKind: 'tower.figures.d.placeKind',
  vehicle: 'tower.figures.d.vehicle',
  handover: 'tower.figures.d.handover',
  border: 'tower.figures.d.border',
  outcome: 'tower.figures.d.outcome',
  day: 'tower.figures.d.day',
  week: 'tower.figures.d.week',
  month: 'tower.figures.d.month',
};
export const PERIOD_LABEL: Record<FigurePeriodKind, MessageKey> = {
  week: 'tower.figures.p.week',
  month: 'tower.figures.p.month',
  quarter: 'tower.figures.p.quarter',
  days: 'tower.figures.p.days',
};
export const STATE_LABEL: Record<FigureState, MessageKey> = {
  built_in: 'tower.figures.s.builtIn',
  proposed: 'tower.figures.s.proposed',
  approved: 'tower.figures.s.approved',
  withdrawn: 'tower.figures.s.withdrawn',
  declined: 'tower.figures.s.declined',
};
/** The tag beside a figure: its state in words, never a colour alone. */
export const STATE_TAG: Record<FigureState, string> = { built_in: 'ctag--quiet', proposed: 'ctag--info', approved: 'ctag--ok', withdrawn: 'ctag--quiet', declined: 'ctag--quiet' };

const VALUE_LABEL: Record<string, MessageKey> = {
  'capital:yes': 'tower.figures.v.capitalYes',
  'capital:no': 'tower.figures.v.capitalNo',
  'placeKind:shop': 'tower.figures.v.shop',
  'placeKind:hub': 'tower.figures.v.hub',
  'placeKind:none': 'tower.figures.v.noPlace',
  'vehicle:bike': 'tower.figures.v.bike',
  'vehicle:motorcycle': 'tower.figures.v.motorcycle',
  'vehicle:tuktuk': 'tower.figures.v.tuktuk',
  'vehicle:car': 'tower.figures.v.car',
  'vehicle:van': 'tower.figures.v.van',
  'vehicle:bus': 'tower.figures.v.bus',
  'vehicle:truck': 'tower.figures.v.truck',
  'vehicle:none': 'tower.figures.v.noVehicle',
  'vehicle:unknown': 'tower.figures.v.unknown',
  'handover:door': 'tower.figures.v.door',
  'handover:shop': 'tower.figures.v.atShop',
  'handover:other': 'tower.figures.v.other',
  'border:cross': 'tower.figures.v.cross',
  'border:domestic': 'tower.figures.v.domestic',
  'outcome:delivered': 'tower.figures.v.delivered',
  'outcome:returned': 'tower.figures.v.returned',
  'outcome:unclaimed': 'tower.figures.v.unclaimed',
  'outcome:voided': 'tower.figures.v.voided',
};

/** A value of a split or a filter, in the reader's words: a fixed value by its word, a day as a date, a place by its name if known. */
export function valueWord(dim: FigureSplit, value: string, t: Translate, placeName?: (id: string) => string | undefined): string {
  const fixed = VALUE_LABEL[`${dim}:${value}`];
  if (fixed) return t(fixed);
  if (dim === 'day' || dim === 'week') return dim === 'week' ? t('tower.figures.v.weekFrom', { day: dayWord(value) }) : dayWord(value);
  if (dim === 'month') return stampMonth(value);
  if (dim === 'place') return value ? (placeName?.(value) ?? value) : t('tower.figures.v.noPlace');
  return value || t('tower.figures.v.unknownPlace');
}

const filtersSaid = (f: FigureFilters, t: Translate): string =>
  (Object.entries(f) as Array<[FigureDimension, string[]]>).map(([d, vs]) => `${t(DIMENSION_LABEL[d])}: ${vs.map((v) => valueWord(d, v, t)).join(', ')}`).join('; ');

/** HOW IT IS COUNTED, line by line, from the answer's own definition — never typed. */
export function howLines(a: FigureAnswer, t: Translate): string[] {
  const h = a.how;
  const lines = [t(MEASURE_HOW[h.measure])];
  if (Object.keys(h.filters).length) lines.push(t('tower.figures.how.only', { what: filtersSaid(h.filters, t) }));
  if (h.share) lines.push(t('tower.figures.how.share', { what: filtersSaid(h.share, t) }));
  if (h.split.length) lines.push(t('tower.figures.how.split', { what: h.split.map((s) => t(DIMENSION_LABEL[s])).join(', ') }));
  const usesCapital = h.split.includes('capital') || 'capital' in h.filters || Boolean(h.share && 'capital' in h.share);
  if (usesCapital) lines.push(t('tower.figures.how.capital'));
  if (a.capitalsUnset?.length) lines.push(t('tower.figures.how.capitalsUnset', { countries: a.capitalsUnset.join(', ') }));
  lines.push(t('tower.figures.how.small', { n: h.minCell }));
  if (h.moneyBy) lines.push(t('tower.figures.how.money'));
  lines.push(a.countries ? t('tower.figures.how.countries', { countries: a.countries.join(', ') }) : t('tower.figures.how.everyCountry'));
  lines.push(t('tower.figures.how.period', { from: dayWord(a.period.from), to: dayWord(a.period.to) }));
  if (a.daysKept > 0) lines.push(t('tower.figures.how.kept', { n: a.daysKept }));
  return lines;
}

/** A day of the figures, as the server counted it (a day on the world's clock): written as every day in the console. */
export const dayWord = (day: string): string => stampDayUtc(day) || day;

/** A cell's figure in words: "fewer than 10", a share as a percentage, money in its currency, kilograms, or a count. */
export function cellWord(c: FigureCell, measure: FigureMeasure, t: Translate): string {
  if (c.small) return t('tower.figures.small', { n: MIN_CELL });
  if (c.held) return t('tower.figures.held');
  if (c.share !== undefined) return formatNumber(c.share, { style: 'percent', maximumFractionDigits: 1 });
  if (c.value === undefined) return '—';
  if (MONEY_MEASURES.includes(measure)) return formatMoney(c.value, c.currency);
  if (RATE_MEASURES.includes(measure)) return t('tower.figures.hoursValue', { n: c.value, hours: formatNumber(c.value, { maximumFractionDigits: 1 }) });
  if (measure === 'kg') return t('tower.figures.kgValue', { kg: formatNumber(c.value, { maximumFractionDigits: 1 }) });
  return formatNumber(c.value);
}

/** How long each cell's bar is, 0 to 100, against the largest of its currency (a share against 100 %). Small cells have none. */
export function barOf(c: FigureCell, cells: readonly FigureCell[]): number | null {
  if (c.small) return null;
  if (c.share !== undefined) return Math.round(c.share * 100);
  if (c.value === undefined) return null;
  const most = Math.max(0, ...cells.filter((x) => x.currency === c.currency && x.value !== undefined).map((x) => x.value!));
  return most > 0 ? Math.round((c.value / most) * 100) : 0;
}

/* ------------------------------------------------------------------------------------------------------------------------- period -- */

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The day a period is asked from, stepped one period back (-1) or on (+1): a week by seven days, a month or quarter by its length. */
export function stepped(kind: FigurePeriodKind, from: string, by: -1 | 1): string {
  const d = new Date(`${from}T00:00:00Z`);
  if (kind === 'week') return iso(d.getTime() + by * 7 * DAY);
  if (kind === 'month') return iso(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + by, 1));
  if (kind === 'quarter') return iso(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 3 * by, 1));
  return from;
}

/* ---------------------------------------------------------------------------------------------------------------------------- csv -- */

/** The answer as a file for a spreadsheet: one row per cell, the split's values, the currency, the deliveries and the figure. */
export function answerCsv(a: FigureAnswer, t: Translate, placeName?: (id: string) => string | undefined): string {
  const money = MONEY_MEASURES.includes(a.how.measure);
  const headers = [...a.how.split.map((s) => t(DIMENSION_LABEL[s])), ...(money ? [t('tower.figures.col.currency')] : []), t('tower.figures.col.deliveries'), a.how.share ? t('tower.figures.col.share') : t(MEASURE_LABEL[a.how.measure])];
  const row = (c: FigureCell, key: string[]) => [
    ...key,
    ...(money ? [c.currency ?? ''] : []),
    c.small ? t('tower.figures.small', { n: MIN_CELL }) : (c.deliveries ?? ''),
    c.small ? '' : c.share !== undefined ? c.share : (c.value ?? ''),
  ];
  const rows = a.cells.map((c) => row(c, c.key.map((v, i) => valueWord(a.how.split[i], v, t, placeName))));
  for (const c of a.total) rows.push(row(c, a.how.split.map((_, i) => (i === 0 ? t('tower.figures.total') : ''))));
  return '﻿' + toCsv(headers, rows);
}

/* ------------------------------------------------------------------------------------------------------------------------ propose -- */

/** A filter as typed: its dimension, and its values — ticked for a fixed list, typed and parted by commas for a country, city or place. */
export interface FilterDraft {
  dim: FigureDimension | '';
  values: string[];
  typed: string;
}

export interface FigureDraft {
  name: string;
  measure: FigureMeasure | '';
  filters: FilterDraft[];
  /** The share's part, where the figure is a share. */
  shareOn: boolean;
  share: FilterDraft[];
  split: Array<FigureSplit | ''>;
  period: FigurePeriodKind;
}

export const EMPTY_FILTER: FilterDraft = { dim: '', values: [], typed: '' };
export const EMPTY_FIGURE_DRAFT: FigureDraft = { name: '', measure: '', filters: [{ ...EMPTY_FILTER }], shareOn: false, share: [{ ...EMPTY_FILTER }], split: ['', ''], period: 'month' };

/** A filter's values as sent: ticked, or typed and parted by commas (a country in capitals). */
export function filterValues(f: FilterDraft): string[] {
  if (!f.dim) return [];
  if (FIXED_VALUES[f.dim]) return f.values;
  return [...new Set(f.typed.split(',').map((v) => v.trim()).filter(Boolean).map((v) => (f.dim === 'country' ? v.toUpperCase() : v)))];
}

const filtersOf = (fs: FilterDraft[]): FigureFilters => Object.fromEntries(fs.filter((f) => f.dim && filterValues(f).length).map((f) => [f.dim, filterValues(f)]));

/** Why a proposal cannot be sent yet, said beside the button; null when it can. */
export const takesShare = (d: Pick<FigureDraft, 'measure' | 'shareOn'>): boolean => d.shareOn && !(d.measure && RATE_MEASURES.includes(d.measure));

export function draftBlocker(d: FigureDraft): MessageKey | null {
  const name = d.name.trim();
  if (name.length < 3 || name.length > 80) return 'tower.figures.block.name';
  if (!d.measure) return 'tower.figures.block.measure';
  for (const f of [...d.filters, ...(takesShare(d) ? d.share : [])]) if (f.dim && !filterValues(f).length) return 'tower.figures.block.values';
  if (takesShare(d) && !Object.keys(filtersOf(d.share)).length) return 'tower.figures.block.share';
  const split = d.split.filter(Boolean);
  if (new Set(split).size !== split.length) return 'tower.figures.block.splitTwice';
  if (split.filter((s) => (TIME_SPLITS as readonly string[]).includes(s)).length > 1) return 'tower.figures.block.oneTime';
  return null;
}

/** A figure written out (by the AI, backend figure-ask.ts) as the sheet holds it: read, changed and sent by a person like any other. */
export function draftOf(def: Omit<FigureDefinition, 'id'>): FigureDraft {
  const filters = (f: FigureFilters | undefined): FilterDraft[] => {
    const all = (Object.entries(f ?? {}) as Array<[FigureDimension, string[]]>).map(([dim, values]) => (FIXED_VALUES[dim] ? { dim, values, typed: '' } : { dim, values: [], typed: values.join(', ') }));
    return all.length ? all : [{ ...EMPTY_FILTER }];
  };
  return { name: def.name, measure: def.measure, filters: filters(def.filters), shareOn: Boolean(def.share), share: filters(def.share), split: [def.split[0] ?? '', def.split[1] ?? ''], period: def.period };
}

/** A figure in words, before it is one: what is measured, what is kept to, how it is split. */
export function definitionLines(def: Omit<FigureDefinition, 'id'>, t: Translate): string[] {
  return [
    t(MEASURE_LABEL[def.measure]),
    ...(Object.keys(def.filters).length ? [t('tower.figures.how.only', { what: filtersSaid(def.filters, t) })] : []),
    ...(def.share ? [t('tower.figures.how.share', { what: filtersSaid(def.share, t) })] : []),
    ...(def.split.length ? [t('tower.figures.how.split', { what: def.split.map((s) => t(DIMENSION_LABEL[s])).join(', ') })] : []),
  ];
}

/** ONE LARGE CHANGE, SAID: what moved, from what to what — in fixed words filled with what was counted, never why. */
export function changeSaid(c: FigureChange, t: Translate): string {
  const where = c.by === 'country' ? countryNameIn(c.where, getLocale()) : valueWord(c.by as FigureSplit, c.where, t);
  if (c.measure === 'count' && !c.isShare) {
    if (c.now === undefined) return t('tower.figures.ch.gone', { where, least: MIN_CELL, before: c.before ?? 0 });
    if (c.before === undefined) return t('tower.figures.ch.came', { where, least: MIN_CELL, now: c.now });
    return t(c.now > c.before ? 'tower.figures.ch.more' : 'tower.figures.ch.fewer', { where, now: c.now, by: Math.abs(c.now - c.before) });
  }
  const said = (v: number | undefined) => cellWord({ key: [], ...(c.isShare ? { share: v } : { value: v }) }, c.measure, t);
  const word: MessageKey = c.measure === 'onTime' ? 'tower.figures.ch.onTime' : c.measure === 'tripHours' ? 'tower.figures.ch.tripHours' : c.measure === 'shelfHours' ? 'tower.figures.ch.shelfHours' : 'tower.figures.ch.notCollected';
  return t(word, { where, now: said(c.now), before: said(c.before) });
}

/** What a proposal sends. */
export function draftBody(d: FigureDraft): { name: string; measure: string; filters: FigureFilters; share?: FigureFilters; split: string[]; period: string } {
  return {
    name: d.name.trim(),
    measure: d.measure,
    filters: filtersOf(d.filters),
    ...(takesShare(d) ? { share: filtersOf(d.share) } : {}),
    split: d.split.filter(Boolean),
    period: d.period,
  };
}

/** Whether the reader can approve what waits on a figure: something waits, it is not their own ask, and they have a name. */
export function approveBlocker(v: FigureView, who: string | undefined): MessageKey | null {
  if (v.state !== 'proposed' && !v.withdrawAsked) return null;
  if (!who?.trim()) return 'tower.presence.needName';
  if (v.mine) return 'tower.figures.mine';
  return null;
}
