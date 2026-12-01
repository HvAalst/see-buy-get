import { formatNumber, type Translate } from './i18n';

/**
 * SIZE OR WEIGHT, WHICHEVER IS MORE (the user, 2026-10-27: "build the say"): a measured parcel's quote says which of the two
 * set its price, and what it counts as in kilograms. A box counts by its size as length × width × height ÷ 7,875 (the
 * density SeeBuyGet's own medium declares: 45 × 35 × 25 cm is 5 kg), and is never charged more than one whole bag.
 */
export interface ChargedBy {
  by: 'size' | 'weight';
  countsAsKg: number;
  weighsKg: number;
  wholeBag?: true;
  /** 2026-12-01 — a price list set the price: the number ITS size rule divides by, not the network's 7,875. */
  divisor?: number;
}

/** "7.6", "5", "12.5": a kilogram figure as a person writes it. */
const kg = (n: number) => String(Math.round(n * 10) / 10);

/** The one line under a measured parcel's price: what set it. Nothing for a parcel priced by its size band. */
export function sizePriceLine(c: ChargedBy | undefined, t: Translate): string | null {
  if (!c) return null;
  if (c.wholeBag) return t('common.sizePrice.wholeBag', { counts: kg(c.countsAsKg) });
  if (c.by === 'size') return t('common.sizePrice.bySize', { counts: kg(c.countsAsKg), weighs: kg(c.weighsKg) });
  // 2026-12-01 — "counts as less (9 kg)" under a 9 kg box was the weight said twice: a figure only where its size is less.
  return c.countsAsKg < c.weighsKg ? t('common.sizePrice.byWeight', { weighs: kg(c.weighsKg), counts: kg(c.countsAsKg) }) : t('common.sizePrice.byWeightSame', { weighs: kg(c.weighsKg) });
}

/** The rule a tap away: the price list's own, with its number, where a list set the price; else the network's. */
export function sizePriceRule(c: ChargedBy | undefined, t: Translate): string {
  return c?.divisor ? t('common.sizePrice.whyRuleList', { divisor: formatNumber(c.divisor) }) : t('common.sizePrice.whyRule');
}
