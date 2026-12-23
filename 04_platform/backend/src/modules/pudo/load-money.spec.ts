import type { Freight } from './dispatch.types';
import { carriageCurrencyOf, countryCurrencyOf, jobCurrencyOf, lockedCurrencyOf, moneyToLock, ownMoneyOf } from './load-money';

/** 2026-12-23 — the owner, of a load in the Netherlands: "is the currency change also made in the consignment note? Box 20 still reads KES 7". */
describe('the money of a load’s price', () => {
  const load = (more: Partial<Freight> = {}) => ({ pickupCountry: 'NL', ...more }) as Freight;
  const direct = (more: Partial<Freight> = {}) => load({ settlement: 'between_parties', ...more });

  it('is the load’s own on the note, whoever drives it: its poster’s, else the country’s it is taken over in', () => {
    expect(carriageCurrencyOf(load())).toBe('EUR');
    expect(carriageCurrencyOf(load({ postedCurrency: 'GBP' }))).toBe('GBP');
    // Frozen at the claim in the money of a Kenyan driver's company: until now it came first.
    expect(carriageCurrencyOf(direct({ lockedCurrency: 'KES' }))).toBe('EUR');
    expect(carriageCurrencyOf(load({ postedCurrency: 'EUR', lockedCurrency: 'KES' }))).toBe('EUR');
    // Only where the load says nothing of itself is the driver's asked, and the network's last.
    expect(carriageCurrencyOf({ lockedCurrency: 'UGX' })).toBe('UGX');
    expect(carriageCurrencyOf({})).toBe('KES');
    expect(ownMoneyOf({})).toBeUndefined();
    expect(ownMoneyOf({ pickupCountry: 'nl' })).toBe('EUR');
    expect(countryCurrencyOf({ pickupCountry: 'BG' })).toBe(countryCurrencyOf(load({ pickupCountry: 'BG', postedCurrency: 'GBP' })));
  });

  it('is the same for the driver where the shipper pays them, and their company’s where SeeBuyGet does', () => {
    expect(lockedCurrencyOf(direct({ lockedCurrency: 'KES' }))).toBe('EUR');
    expect(jobCurrencyOf(direct({ lockedCurrency: 'KES' }))).toBe('EUR');
    expect(lockedCurrencyOf(load({ lockedCurrency: 'KES' }))).toBe('KES');
    expect(jobCurrencyOf(load({ lockedCurrency: 'KES' }))).toBe('KES');
    // Frozen in none: a Dutch load is not read in shillings.
    expect(lockedCurrencyOf(direct())).toBe('EUR');
    expect(lockedCurrencyOf(load())).toBe('EUR');
    expect(jobCurrencyOf(load())).toBeUndefined();
  });

  it('is frozen so at the claim', () => {
    expect(moneyToLock(direct(), 'KES')).toBe('EUR');
    expect(moneyToLock(direct(), undefined)).toBe('EUR');
    expect(moneyToLock(load(), 'KES')).toBe('KES');
    expect(moneyToLock(load(), undefined)).toBeUndefined();
    expect(moneyToLock({ settlement: 'between_parties' }, 'UGX')).toBe('UGX');
  });
});
