import { FxService } from '../../foundation/money/fx.service';
import type { Freight, PriceBreakdown } from './dispatch.types';
import { carriageCurrencyOf, countryCurrencyOf, driverPayOf, inDriverMoney, inLoadMoney, jobCurrencyOf, lockedCurrencyOf, moneyToLock, ownMoneyOf, priceToLock, requireRate } from './load-money';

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

  describe('two moneys: the load’s, and the one its driver is paid in', () => {
    /** A euro is 140 Kenyan shillings, and nobody has said what a Tanzanian one is. */
    const rates = () => {
      const fx = new FxService();
      fx.setRate('EUR', 1, 'staff');
      fx.setRate('KES', 140, 'staff');
      return fx;
    };
    const sums: PriceBreakdown = { baseFee: 280, ratePerKm: 80, deadheadKm: 2, loadedKm: 8, distanceKm: 10, multiplier: 1.4, effectiveRate: 112, total: 1400 };

    it('leaves a price as it is where the two are one money, or one of them is not known', () => {
      for (const paidIn of ['EUR', undefined]) expect(priceToLock(load(), sums, undefined, paidIn, undefined)).toEqual({ price: 1400, breakdown: sums });
      expect(priceToLock({}, sums, 650, 'KES', undefined)).toEqual({ price: 650, breakdown: sums });
      expect(priceToLock(load(), sums, 650, 'EUR', undefined)).toEqual({ price: 650, breakdown: sums });
    });

    it('from the driver’s own rates: they are paid their figure, and the shipper pays what it comes to, with the buffer every quoted price has', () => {
      const r = priceToLock(load(), sums, undefined, 'KES', rates());
      expect(r.pay).toMatchObject({ amount: 1400, currency: 'KES', rate: 140, rateSource: 'staff/staff' });
      expect(r.pay!.rateAt).toMatch(/^\d{4}-/);
      expect(r.price).toBe(10.15); // 1400 / 140 = 10, and 1.5 %
      // The same sum in the load's money: its kilometres and its multiplier are what they were.
      expect(r.breakdown).toMatchObject({ total: 10.15, baseFee: 2.03, deadheadKm: 2, loadedKm: 8, distanceKm: 10, multiplier: 1.4 });
      expect(r.breakdown.ratePerKm).toBeCloseTo((80 / 140) * 1.015, 6);
      expect(r.breakdown.effectiveRate).toBeCloseTo((112 / 140) * 1.015, 6);
      expect(sums.total).toBe(1400);
    });

    it('agreed for the load: the shipper pays exactly that, and the driver what it is worth at the market rate', () => {
      const r = priceToLock(load(), sums, 7, 'KES', rates());
      expect(r.price).toBe(7);
      expect(r.pay).toMatchObject({ amount: 980, currency: 'KES', rate: 140 }); // it was paid as 7 shillings
      const f = { lockedPrice: r.price, driverPay: r.pay };
      expect(driverPayOf(f)).toBe(980);
      expect(inDriverMoney(f, 3.5)).toBe(490);
      expect(driverPayOf({ lockedPrice: 7 })).toBe(7);
      expect(inDriverMoney({ lockedPrice: 7 }, 3.5)).toBe(3.5);
      expect(driverPayOf({})).toBeUndefined();
    });

    it('paid between the two of them: one price, in the load’s money, and nothing for us to pay out', () => {
      expect(priceToLock(direct(), sums, undefined, 'KES', rates())).toMatchObject({ price: 10.15, breakdown: { total: 10.15 } });
      expect(priceToLock(direct(), sums, undefined, 'KES', rates())).not.toHaveProperty('pay');
      expect(priceToLock(direct(), sums, 7, 'KES', rates())).toMatchObject({ price: 7, breakdown: { total: 10.15 } });
      // A price they agreed waits for no rate: what the driver's own came to is kept, in the money it is in.
      expect(priceToLock(direct(), sums, 7, 'TZS', rates())).toEqual({ price: 7, breakdown: { ...sums, currency: 'TZS' } });
    });

    it('is refused, naming both, where SeeBuyGet would pay in a money nobody has given a rate for', () => {
      const says = (run: () => unknown) => {
        try {
          run();
        } catch (e) {
          return { code: (e as { code?: string }).code, message: (e as Error).message };
        }
        return undefined;
      };
      for (const fx of [rates(), undefined]) {
        expect(says(() => priceToLock(load(), sums, 7, 'TZS', fx))).toMatchObject({ code: 'FX_REQUIRED', message: expect.stringMatching(/EUR.*TZS/) });
        expect(says(() => priceToLock(load(), sums, undefined, 'TZS', fx))).toMatchObject({ code: 'FX_REQUIRED', message: expect.stringMatching(/EUR.*TZS/) });
        expect(says(() => priceToLock(direct(), sums, undefined, 'TZS', fx))).toMatchObject({ code: 'FX_REQUIRED' });
        expect(says(() => requireRate(load(), 'TZS', fx))).toMatchObject({ code: 'FX_REQUIRED' });
        expect(says(() => requireRate(direct(), 'TZS', fx))).toBeUndefined();
      }
      expect(says(() => requireRate(load(), 'KES', rates()))).toBeUndefined();
      expect(says(() => requireRate(load(), 'EUR', undefined))).toBeUndefined();
      expect(says(() => requireRate(load(), undefined, undefined))).toBeUndefined();
    });

    it('holds a budget against the driver’s price in the load’s money, and says nothing where it cannot', () => {
      expect(inLoadMoney(load(), 1400, 'KES', rates())).toBe(10.15); // to the cent what the claim would bill on
      expect(inLoadMoney(load(), 1400, 'EUR', undefined)).toBe(1400);
      expect(inLoadMoney(load(), 1400, undefined, undefined)).toBe(1400);
      expect(inLoadMoney(load(), 1400, 'TZS', rates())).toBeUndefined();
      expect(inLoadMoney(load(), 1400, 'KES', undefined)).toBeUndefined();
    });
  });
});
