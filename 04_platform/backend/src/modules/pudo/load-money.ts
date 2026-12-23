import { catalogueEntry } from '../../foundation/countries/catalogue';
import type { Freight } from './dispatch.types';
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
