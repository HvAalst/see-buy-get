import type { MessageKey } from '../../shared/i18n';

/**
 * A COUNTRY'S PRICE CARD, the console's half (2026-11-08 — zone pricing, step 2). Views mirror the server's
 * price-card.types.ts; the helpers are pure, so the screen's edits and words are tested without drawing it.
 */

export interface PriceBand {
  key: string;
  name: string;
  maxZones: number | null;
  maxKm: number | null;
}
export interface EndCharge {
  perParcel: number;
  perKg: number;
}
export interface PriceCardTerms {
  bands: PriceBand[];
  steps: number[];
  table: Record<string, number[]>;
  perExtraKg: Record<string, number>;
  groupCharges: Record<string, EndCharge>;
  zoneCharges: Record<string, EndCharge>;
  pairs: Array<{ a: string; b: string; band: string }>;
  weight: { divisorShop: number; divisorDoor: number; stepKg: number; maxKg: number; volumeFromKg: number };
  surcharges: { door: number; oversize: number; oversizeCm: number; fragile: number };
  minimum: number;
  cashStep: number;
}
export type CardStatus = 'draft' | 'ready' | 'filed' | 'cleared' | 'scheduled' | 'in_force' | 'past' | 'withdrawn';

/** 2026-11-08 — one pair of zones in a week: its parcels' card prices and what carrying them was planned to cost (step 4). */
export interface PriceReportRow {
  from: string;
  fromName: string;
  to: string;
  toName: string;
  band: string;
  parcels: number;
  price: number;
  planned: number;
  below: number;
}
export interface PriceReportView {
  entityId: string;
  currency: string;
  week: string;
  weekEnds: string;
  rows: PriceReportRow[];
  totals: { parcels: number; price: number; planned: number; below: number };
  unplanned: number;
}

/** The day a week away from a week's Sunday (YYYY-MM-DD): -7 the week before, +7 the week after. */
export function weekShift(week: string, days: number): string {
  return new Date(Date.parse(`${week}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** What a pair's price leaves after its planned cost: below zero, priced below what carrying it costs. */
export function marginOf(row: { price: number; planned: number }): number {
  return Math.round((row.price - row.planned) * 100) / 100;
}
export interface PriceCardView extends PriceCardTerms {
  version: number;
  /** 2026-11-12 — a zones card ("by factors") or a fixed card: one price per size, near or far (the owner's D3). */
  kind: 'zones' | 'fixed';
  status: CardStatus;
  zoneMapVersion: number;
  currency: string;
  createdAt: string;
  createdBy: string;
  readyBy?: string;
  /** 2026-11-08 — how it measures the km between two zones: by road, estimated, or still being measured (step 4). */
  distances?: 'estimate' | 'roads' | 'measuring';
  distancesWhy?: string;
  filedRef?: string;
  filedBy?: string;
  clearedRef?: string;
  clearedBy?: string;
  approvedBy?: string;
  approvedAt?: string;
  effectiveFrom?: string;
  withdrawnBy?: string;
  /** 2026-12-31 — given back to be changed, its prices kept: by whom, when, and what to change. */
  backBy?: string;
  backAt?: string;
  backWhy?: string;
  problems: string[];
}
export interface PriceCostCell {
  band: string;
  stepKg: number;
  price: number;
  cost: number;
  /** 2026-12-31 — the same parcel alone in its bag: what the first ones cost, before a line runs full. */
  alone: number;
}
/** The figures under the costs a company may still be keeping at what every company starts with. */
export type CostFigure = 'freightPerKm' | 'mdpSortFee' | 'toteLoadFee';
export interface PriceCardsView {
  entityId: string;
  currency: string;
  settings: { filingRequired: boolean; noticeDays: number };
  zoneMaps: number[];
  /** 2026-11-12 — how parcels are priced here (the owner's D3): the card that prices is the one in force of the mode's kind. */
  mode: 'fixed' | 'factors';
  /** 2026-12-31 — how they will be priced, from when, and by the card that brings it: approved, and not started yet. */
  modeNext?: { mode: 'fixed' | 'factors'; from: string; card: number };
  inForce?: PriceCardView;
  /** A card of the other kind in force too: it prices nothing. */
  inForceOther?: PriceCardView;
  pending: PriceCardView[];
  history: PriceCardView[];
  costs: PriceCostCell[];
  /** 2026-12-31 — the figures under those costs that this company never set itself. */
  startFigures: CostFigure[];
}
export interface ZonePriceLine {
  key: string;
  label: string;
  amount: number;
}
export interface ZonePrice {
  version: number;
  currency: string;
  fromName: string;
  toName: string;
  bandName: string;
  zonesCrossed: number;
  km: number;
  billableKg: number;
  by: 'weight' | 'size';
  lines: ZonePriceLine[];
  amount: number;
}

/** The card being worked on (a draft, ready, filed or cleared): there is at most one. */
export function workingCard(view: PriceCardsView | null): PriceCardView | undefined {
  return view?.pending.find((c) => ['draft', 'ready', 'filed', 'cleared'].includes(c.status));
}

/** A card's terms, copied out of its view — what a draft is edited as. */
export function termsOf(card: PriceCardView): PriceCardTerms {
  const { bands, steps, table, perExtraKg, groupCharges, zoneCharges, pairs, weight, surcharges, minimum, cashStep } = card;
  return JSON.parse(JSON.stringify({ bands, steps, table, perExtraKg, groupCharges, zoneCharges, pairs, weight, surcharges, minimum, cashStep })) as PriceCardTerms;
}

/** One price in the table changed. */
export function setCell(t: PriceCardTerms, band: string, index: number, value: number): PriceCardTerms {
  const row = [...(t.table[band] ?? t.steps.map(() => 0))];
  row[index] = value;
  return { ...t, table: { ...t.table, [band]: row } };
}

/** A weight added to the table, in its place among the others; each band gets a price of nothing there, to be filled in. */
export function addStep(t: PriceCardTerms, kg: number): PriceCardTerms {
  if (!(kg > 0) || t.steps.includes(kg)) return t;
  const steps = [...t.steps, kg].sort((a, b) => a - b);
  const at = steps.indexOf(kg);
  const table = Object.fromEntries(Object.entries(t.table).map(([k, row]) => [k, [...row.slice(0, at), 0, ...row.slice(at)]]));
  return { ...t, steps, table };
}

/** A weight taken out of the table, with its prices. The last weight stays: a card always has one. */
export function removeStep(t: PriceCardTerms, index: number): PriceCardTerms {
  if (t.steps.length <= 1) return t;
  return { ...t, steps: t.steps.filter((_, i) => i !== index), table: Object.fromEntries(Object.entries(t.table).map(([k, row]) => [k, row.filter((_, i) => i !== index)])) };
}

/** The estimated cost of a cell, and whether the price stands below it. */
export function cellCost(costs: PriceCostCell[], band: string, stepKg: number): PriceCostCell | undefined {
  return costs.find((c) => c.band === band && c.stepKg === stepKg);
}
export function belowCost(price: number, cost: number | undefined): boolean {
  return cost != null && price > 0 && price < cost;
}

/** The words for a card's status. */
export function statusKey(status: CardStatus): MessageKey {
  return `tower.prices.st.${status}` as MessageKey;
}

/** The first day a card can be approved from: today plus the country's notice. As the date input wants it. */
export function earliestDay(today: string, noticeDays: number): string {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + noticeDays);
  return d.toISOString().slice(0, 10);
}

/** The instant a card is approved from: absent for the earliest the notice allows, else the start of the day chosen. */
export function approveFrom(day: string, earliest: string): string | undefined {
  if (!day || day <= earliest) return undefined;
  return new Date(`${day}T00:00:00`).toISOString();
}

/** A number typed into a price box: a figure, or 0 where nothing usable was typed. */
/**
 * 2026-11-12 — a fixed card's weight said as the size it stands for (the owner's D3: "one price per size"): the network's
 * sizes weigh 1, 5 and 15 kg; its last weight is the heaviest; any other weight is said as itself.
 */
export function sizeOfStep(kg: number, last: boolean): 'S' | 'M' | 'L' | 'heavy' | null {
  if (last) return 'heavy';
  return kg === 1 ? 'S' : kg === 5 ? 'M' : kg === 15 ? 'L' : null;
}

export function figure(text: string): number {
  const n = Number(text.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}
