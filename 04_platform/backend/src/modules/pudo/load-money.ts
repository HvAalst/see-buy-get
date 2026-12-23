import { catalogueEntry } from '../../foundation/countries/catalogue';
import type { Freight } from './dispatch.types';
import { NETWORK_CURRENCY } from './pudo.config';

/**
 * 2026-12-22 — THE MONEY A LOAD'S CARRIAGE PRICE IS IN (the owner: "On the CMR it says: to be paid by 7 KES which is EUR in the
 * Netherlands"). Frozen with the price at the claim (Freight.lockedCurrency); else its poster's (postedCurrency), in which the
 * price was offered and agreed; else the money of the country it is taken over in. The network's only where none is known.
 */
export function carriageCurrencyOf(f: Pick<Freight, 'lockedCurrency' | 'postedCurrency' | 'pickupCountry'>): string {
  return f.lockedCurrency ?? f.postedCurrency ?? countryCurrencyOf(f);
}

/** The money of the country a load is taken over in, else the network's. */
export function countryCurrencyOf(f: Pick<Freight, 'pickupCountry'>): string {
  return (f.pickupCountry ? catalogueEntry(f.pickupCountry.toUpperCase())?.currency : undefined) ?? NETWORK_CURRENCY;
}

/**
 * 2026-12-23 — the money a job stands in among its driver's (the owner's phone: "7.00", and of what money was not said): frozen at the
 * claim; else, where the shipper pays the driver, the carriage price's own. Nothing where SeeBuyGet pays: the driver's own money then.
 */
export function jobCurrencyOf(f: Pick<Freight, 'lockedCurrency' | 'postedCurrency' | 'pickupCountry' | 'settlement'>): string | undefined {
  return f.lockedCurrency ?? (f.settlement === 'between_parties' ? carriageCurrencyOf(f) : undefined);
}
