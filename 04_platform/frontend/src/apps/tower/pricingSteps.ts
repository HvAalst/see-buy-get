import { holds } from './staffRoles';
import { holdsEvery } from './staffCountries';
import type { StepState } from './GuidedSteps';
import type { ZoneSetup } from './zones';
import { cellCost, workingCard, type PriceCardTerms, type PriceCardView, type PriceCardsView, type PriceCostCell } from './priceCards';

/**
 * 2026-12-31 — ZONES AND PRICES, STEP BY STEP: what each step needs, worked out from what the server has (the owner: "What we did for
 * connecting a tv screen in a couple of steps is very helpful and will save us time and losses"). Nothing here is kept on this computer, so
 * the work can be left at any step and gone on with elsewhere, by a colleague too.
 */
export const PRICING_STEPS = ['zones', 'way', 'prices', 'try', 'start', 'approve'] as const;
export type PricingStep = (typeof PRICING_STEPS)[number];
export interface PricingStepRow {
  key: PricingStep;
  state: StepState;
  /** Whether it can be opened now: a step whose own needs are not there yet cannot. */
  open: boolean;
}

/** A card approved and in force that prices nothing, because the country prices the other way and nothing says it will change. */
export function idleCard(view: PriceCardsView): PriceCardView | undefined {
  return !view.inForce && !view.modeNext ? view.inForceOther : undefined;
}

/** The approved card that is still to start, where there is one: the first of them. */
export function comingCard(view: PriceCardsView): PriceCardView | undefined {
  return view.pending.filter((c) => c.status === 'scheduled').sort((a, b) => (a.effectiveFrom ?? '').localeCompare(b.effectiveFrom ?? ''))[0];
}

/** Whether a card is for somebody else than the reader to decide: they made it ready themselves. */
export function madeBy(card: Pick<PriceCardView, 'readyBy'> | undefined, me: string | undefined): boolean {
  return Boolean(card?.readyBy && me && card.readyBy.trim().toLowerCase() === me.trim().toLowerCase());
}

/** `looked`: what the prices leave was looked at just now, on this screen; nobody else can tell, so elsewhere that step is gone through again. */
export function pricingSteps(zones: ZoneSetup, view: PriceCardsView, me?: string, looked = false): PricingStepRow[] {
  const card = workingCard(view);
  const idle = !card && Boolean(idleCard(view));
  const finished = !card && !idle && Boolean(view.inForce || comingCard(view));
  const drafted = card?.status === 'draft';
  const zonesDone = Boolean(zones.inForce || zones.scheduled.length);
  const priced = card ? !drafted || !card.problems.length : finished || idle;
  const asked = card ? !drafted : finished || idle;
  const done: Record<PricingStep, boolean> = { zones: zonesDone, way: Boolean(card) || finished || idle, prices: priced, try: asked || (looked && priced), start: asked, approve: finished };
  const open: Record<PricingStep, boolean> = { zones: true, way: true, prices: Boolean(card), try: Boolean(card) && priced, start: Boolean(card) && priced, approve: asked };
  // A card with one price per size needs no zones: they are still to do, and hold nothing up.
  const noZonesNeeded = (card ?? view.inForce)?.kind === 'fixed';
  const now = PRICING_STEPS.find((k) => !done[k] && !(k === 'zones' && noZonesNeeded));
  const waits = card?.status === 'filed' || (card && ['ready', 'cleared'].includes(card.status) && madeBy(card, me));
  return PRICING_STEPS.map((key) => ({ key, open: open[key], state: done[key] ? 'done' : key === 'zones' && noZonesNeeded ? 'skip' : key !== now ? 'todo' : key === 'approve' && waits ? 'waits' : 'now' }));
}

/** A draft that somebody gave back to be changed, and that was not made ready again since. */
export function givenBack(view: PriceCardsView): PriceCardView | undefined {
  const card = workingCard(view);
  return card?.status === 'draft' && card.backWhy ? card : undefined;
}

/**
 * The step the work is at: where the steps open. A card given back opens at its prices, where what has to change is read, though every price is
 * still filled in. All of them done: the last one, which says so.
 */
export function stepToOpen(steps: PricingStepRow[], view: PriceCardsView): PricingStep {
  if (givenBack(view)) return 'prices';
  return steps.find((s) => s.state === 'now' || s.state === 'waits')?.key ?? 'approve';
}

/* ------------------------------------------------------------------ prices -- */

/** A round step for prices of this size: 0.05 for a price of 1.51, 5 for one of 150. The country's own rounding first, where it has one. */
export function roundStep(smallest: number, cashStep = 0): number {
  if (cashStep > 0) return cashStep;
  if (!(smallest > 0)) return 0.05;
  return Math.max(0.05, 10 ** Math.floor(Math.log10(smallest)) / 20);
}
const upTo = (n: number, step: number): number => Math.round(Math.ceil(Math.round((n / step) * 1e6) / 1e6) * step * 100) / 100;

/**
 * EVERY PRICE FILLED IN FROM WHAT IT COSTS, with so much on top, rounded up: somewhere to start from, each to be changed by hand. Never cheaper
 * for a heavier parcel or for a longer way, which the card refuses. A weight whose cost is not known yet keeps its price.
 */
export function fillFromCosts(terms: PriceCardTerms, costs: PriceCostCell[], pct: number): PriceCardTerms {
  const known = costs.map((c) => c.cost).filter((c) => c > 0);
  const step = roundStep(known.length ? Math.min(...known) : 0, terms.cashStep);
  const more = 1 + Math.max(0, pct) / 100;
  const table: Record<string, number[]> = {};
  const perExtraKg: Record<string, number> = { ...terms.perExtraKg };
  terms.bands.forEach((b, bi) => {
    const before = bi > 0 ? table[terms.bands[bi - 1].key] : undefined;
    const row: number[] = [];
    terms.steps.forEach((kg, i) => {
      const cost = cellCost(costs, b.key, kg)?.cost;
      const price = cost === undefined ? (terms.table[b.key]?.[i] ?? 0) : upTo(cost * more, step);
      row.push(Math.max(price, row[i - 1] ?? 0, before?.[i] ?? 0));
    });
    table[b.key] = row;
    const last = terms.steps.length - 1;
    if (terms.steps[last] < terms.weight.maxKg && last > 0) {
      const [a, z] = [cellCost(costs, b.key, terms.steps[last - 1]), cellCost(costs, b.key, terms.steps[last])];
      if (a && z) perExtraKg[b.key] = upTo(Math.max(0, (z.cost - a.cost) / (terms.steps[last] - terms.steps[last - 1])) * more, Math.min(step, 0.05)) || perExtraKg[b.key];
    }
  });
  return { ...terms, table, perExtraKg };
}

/** What one example parcel brings in, costs and leaves: in a full bag, and alone in one. */
export interface LeftRow {
  band: string;
  bandName: string;
  kg: number;
  /** Its place among the card's weights. */
  at: number;
  price: number;
  cost: number;
  left: number;
  alone: number;
  leftAlone: number;
}
const r2 = (n: number) => Math.round(n * 100) / 100;

/** A small, a medium and a large parcel (1, 5 and 15 kg, or the card's first weight that takes them), at every distance the card knows. */
export function examplesOf(terms: PriceCardTerms, costs: PriceCostCell[]): LeftRow[] {
  const places = [...new Set([1, 5, 15].map((kg) => terms.steps.findIndex((s) => s >= kg)).filter((i) => i >= 0))];
  return terms.bands.flatMap((b) =>
    places.flatMap((at) => {
      const kg = terms.steps[at];
      const c = cellCost(costs, b.key, kg);
      if (!c) return [];
      const price = terms.table[b.key]?.[at] ?? 0;
      return [{ band: b.key, bandName: b.name, kg, at, price, cost: c.cost, left: r2(price - c.cost), alone: c.alone, leftAlone: r2(price - c.alone) }];
    }),
  );
}

/** One price that differs between two cards of the same kind: what it was, and what it is. */
export interface PriceChange {
  bandName: string;
  kg: number;
  was: number;
  is: number;
}
/** What changes from the card in force to the new one, price by price; null where the two cannot be laid beside each other. */
export function changesFrom(was: PriceCardView | undefined, is: PriceCardView): PriceChange[] | null {
  if (!was || was.kind !== is.kind) return null;
  const out: PriceChange[] = [];
  for (const b of is.bands) {
    const row = was.table[b.key];
    if (!row) return null;
    is.steps.forEach((kg, i) => {
      const at = was.steps.indexOf(kg);
      const now = is.table[b.key]?.[i] ?? 0;
      if (at >= 0 && row[at] !== now) out.push({ bandName: b.name, kg, was: row[at], is: now });
    });
  }
  return out;
}

/* ------------------------------------------------------------ who approves -- */

interface Person {
  name: string;
  revokedAt?: string;
}
/**
 * WHO CAN APPROVE IT: the administrators among our staff who work in the country, and the company's own, each once, never the reader. Null
 * where the list could not be had: then nothing is said, never "nobody".
 */
export function whoCanApprove(staff: Array<Person & { roles?: string[]; countries?: string[] }> | null, admins: Person[] | null, country: string, me: string | undefined): string[] | null {
  if (!staff && !admins) return null;
  const same = (n: string) => n.trim().toLowerCase();
  const names = [...(staff ?? []).filter((p) => !p.revokedAt && holds(p.roles, 'admin') && (holdsEvery(p.countries) || (p.countries ?? []).includes(country))), ...(admins ?? []).filter((p) => !p.revokedAt)].map((p) => p.name.trim()).filter((n) => n && same(n) !== same(me ?? ''));
  return names.filter((n, i) => names.findIndex((x) => same(x) === same(n)) === i);
}
