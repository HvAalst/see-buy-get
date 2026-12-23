import { catalogueEntry } from '../../foundation/countries/catalogue';
import type { FxRate, FxService } from '../../foundation/money/fx.service';
import type { DriverPay, Freight, PriceBreakdown } from './dispatch.types';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { NETWORK_CURRENCY } from './pudo.config';

/**
 * 2026-12-23 — THE LOAD'S OWN MONEY: its poster's (postedCurrency), in which the budget was set and the price offered and agreed; else
 * that of the country it is taken over in. Undefined where neither is known.
 */
export function ownMoneyOf(f: Pick<Freight, 'postedCurrency' | 'pickupCountry'>): string | undefined {
  return f.postedCurrency ?? (f.pickupCountry ? catalogueEntry(f.pickupCountry.toUpperCase())?.currency : undefined);
}

/**
 * 2026-12-22 — THE MONEY A LOAD'S CARRIAGE PRICE IS IN (the owner: "On the CMR it says: to be paid by 7 KES which is EUR in the
 * Netherlands"). The load's own, WHOEVER DRIVES IT: until 2026-12-23 the money of the company that pays the driver came first, so a
 * driver of a Kenyan fleet turned a Dutch load's 7 euros into 7 shillings on box 20 (the owner: "Box 20 still reads KES 7").
 */
export function carriageCurrencyOf(f: Pick<Freight, 'lockedCurrency' | 'postedCurrency' | 'pickupCountry'>): string {
  return ownMoneyOf(f) ?? f.lockedCurrency ?? NETWORK_CURRENCY;
}

/** The money of the country a load is taken over in, else the network's. */
export function countryCurrencyOf(f: Pick<Freight, 'pickupCountry'>): string {
  return ownMoneyOf({ pickupCountry: f.pickupCountry }) ?? NETWORK_CURRENCY;
}

/**
 * The money a job's price is in for who DRIVES it. Where the shipper pays them, the carriage price's own; where SeeBuyGet pays them,
 * that of the company that does, frozen at the claim (Freight.lockedCurrency).
 */
export function lockedCurrencyOf(f: Pick<Freight, 'lockedCurrency' | 'postedCurrency' | 'pickupCountry' | 'settlement'>): string {
  return f.settlement === 'between_parties' ? carriageCurrencyOf(f) : f.lockedCurrency ?? carriageCurrencyOf(f);
}

/** What the driver is paid for a load, in lockedCurrencyOf's money: the agreed price, or what it came to in the money of who pays them. */
export function driverPayOf(f: Pick<Freight, 'lockedPrice' | 'driverPay'>): number | undefined {
  return f.driverPay?.amount ?? f.lockedPrice;
}

/** An amount in the load's own money, in the money its driver is paid in — at the rate fixed at the claim. */
export function inDriverMoney(f: Pick<Freight, 'lockedPrice' | 'driverPay'>, amount: number): number {
  return f.driverPay && f.lockedPrice ? cents((amount * f.driverPay.amount) / f.lockedPrice) : cents(amount);
}

const cents = (n: number): number => Math.round(n * 100) / 100;

/** The rate, or a refusal that says which two moneys cannot be brought together. */
function rateOr(fx: FxService | undefined, own: string, paidIn: string, way: 'to_driver' | 'to_load'): FxRate {
  try {
    if (fx) return way === 'to_driver' ? fx.rateFor(own, paidIn) : fx.quoteRate(paidIn, own);
  } catch {
    // No rate for one of the two: said below, in words.
  }
  throw refused('FX_REQUIRED', said('refuse.dispatch.noRateForThisLoad', { load: own, driver: paidIn }));
}

/**
 * 2026-12-23 — THE PRICE A CLAIM FIXES, IN BOTH MONEYS (the owner: "you can fix the weakness"). A load's price is in the load's own money;
 * a driver's rates, and what SeeBuyGet pays them, are in the money of the company that pays them (`paidIn`). Until now one number was
 * read in both, so 7 euros would have been paid as 7 shillings, and a price worked out from rates in shillings billed in euros.
 *
 * - worked out from the driver's rates: their figure is what they are paid; the shipper's is that, changed at the buffered rate every
 *   price a customer is charged is changed at.
 * - agreed between the two: that is what the shipper pays; the driver is paid it at the market rate of this moment, kept with the load.
 * - the shipper pays the driver: one price, in the load's money, and nothing of ours to pay out.
 */
export function priceToLock(
  f: Pick<Freight, 'postedCurrency' | 'pickupCountry' | 'settlement'>,
  computed: PriceBreakdown,
  agreed: number | undefined,
  paidIn: string | undefined,
  fx: FxService | undefined,
): { price: number; breakdown: PriceBreakdown; pay?: DriverPay } {
  const own = ownMoneyOf(f);
  if (!own || !paidIn || own === paidIn) return { price: agreed ?? computed.total, breakdown: computed };
  // Agreed between the two and paid between the two: nothing here waits for a rate; what the driver's rates came to stays in their money.
  const direct = f.settlement === 'between_parties';
  if (direct && agreed != null && inLoadMoney(f, 1, paidIn, fx) == null) return { price: agreed, breakdown: { ...computed, currency: paidIn } };
  const breakdown = inMoney(computed, rateOr(fx, own, paidIn, 'to_load').rate);
  const price = agreed ?? breakdown.total;
  if (direct) return { price, breakdown };
  const r = rateOr(fx, own, paidIn, 'to_driver');
  return { price, breakdown, pay: { amount: agreed == null ? computed.total : cents(agreed * r.rate), currency: paidIn, rate: r.rate, rateAt: r.at, rateSource: r.source } };
}

/** Refused, in words, where SeeBuyGet would pay this driver and no rate brings the two moneys together: before a price nobody could accept is named. */
export function requireRate(f: Pick<Freight, 'postedCurrency' | 'pickupCountry' | 'settlement'>, paidIn: string | undefined, fx: FxService | undefined): void {
  const own = ownMoneyOf(f);
  if (f.settlement !== 'between_parties' && own && paidIn && own !== paidIn) rateOr(fx, own, paidIn, 'to_driver');
}

/** A price worked out from a driver's rates (in `paidIn`) as the load's money, for its budget. Undefined where there is no rate between the two. */
export function inLoadMoney(f: Pick<Freight, 'postedCurrency' | 'pickupCountry'>, amount: number, paidIn: string | undefined, fx: FxService | undefined): number | undefined {
  const own = ownMoneyOf(f);
  if (!own || !paidIn || own === paidIn) return amount;
  try {
    return fx?.convertForQuote(amount, paidIn, own);
  } catch {
    return undefined;
  }
}

/** The breakdown in another money: its sums and its rates changed, its kilometres and its multiplier not. */
function inMoney(b: PriceBreakdown, rate: number): PriceBreakdown {
  return { ...b, baseFee: cents(b.baseFee * rate), ratePerKm: b.ratePerKm * rate, effectiveRate: b.effectiveRate * rate, total: cents(b.total * rate) };
}

/** What the claim freezes: `paidIn` is the money of the company that pays the driver, which has no part where the shipper does. */
export function moneyToLock(f: Pick<Freight, 'postedCurrency' | 'pickupCountry' | 'settlement'>, paidIn: string | undefined): string | undefined {
  return f.settlement === 'between_parties' ? ownMoneyOf(f) ?? paidIn : paidIn;
}

/**
 * 2026-12-23 — the money a job stands in among its driver's (the owner's phone: "7.00", and of what money was not said): as above, and
 * nothing where SeeBuyGet pays and no money was frozen: the driver's own money then.
 */
export function jobCurrencyOf(f: Pick<Freight, 'lockedCurrency' | 'postedCurrency' | 'pickupCountry' | 'settlement'>): string | undefined {
  return f.settlement === 'between_parties' ? carriageCurrencyOf(f) : f.lockedCurrency;
}
