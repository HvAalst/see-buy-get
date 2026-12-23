import { describe, expect, it } from 'vitest';
import { countryInView, moneyLines } from './countryMoney';

/** 2026-12-23 — the owner: "the console also shows on the homepage/overview KES, that should not be general but always specific per country." */
describe('the money of the countries in view', () => {
  const names: Record<string, string> = { KE: 'Kenya', NL: 'Netherlands', BG: 'Bulgaria' };
  const nameOf = (code: string) => names[code] ?? code;

  it('is in one country where one is picked, or where the reader works in one', () => {
    expect(countryInView({ picked: 'NL', who: { countries: ['*'] } })).toBe('NL');
    expect(countryInView({ picked: null, who: { countries: ['NL'] } })).toBe('NL');
    expect(countryInView({ picked: null, who: { countries: ['NL', 'KE'] } })).toBeNull();
    expect(countryInView({ picked: null, who: { countries: ['*'] } })).toBeNull();
    // An account from before countries were kept, and nobody signed in: every country, never one by guess.
    expect(countryInView({ picked: null, who: {} })).toBeNull();
    expect(countryInView({ picked: null, who: null })).toBeNull();
  });

  it('says the figure alone in one country, and each with its country’s name in several', () => {
    const floats = [{ country: 'KE', currency: 'KES', amount: 1200 }, { country: 'NL', currency: 'EUR', amount: 40 }];
    expect(moneyLines({ floats: [floats[1]] }, true, nameOf)).toEqual([{ key: 'NL EUR', float: '40.00 EUR' }]);
    expect(moneyLines({ floats }, false, nameOf)).toEqual([
      { key: 'KE KES', where: 'Kenya', float: '1,200.00 KES' },
      { key: 'NL EUR', where: 'Netherlands', float: '40.00 EUR' },
    ]);
  });

  it('puts today’s fees beside the float of the same country and money, by the countries’ names, and adds nothing up', () => {
    const lines = moneyLines(
      { floats: [{ country: 'NL', currency: 'EUR', amount: 40 }, { country: 'KE', currency: 'KES', amount: 1200 }], fees: [{ country: 'NL', currency: 'EUR', amount: 5 }, { country: 'BG', currency: 'EUR', amount: 2 }] },
      false,
      nameOf,
    );
    expect(lines).toEqual([
      { key: 'BG EUR', where: 'Bulgaria', fees: '2.00 EUR' },
      { key: 'KE KES', where: 'Kenya', float: '1,200.00 KES' },
      { key: 'NL EUR', where: 'Netherlands', float: '40.00 EUR', fees: '5.00 EUR' },
    ]);
  });

  it('is nothing where nothing is held, not a figure in the network’s money', () => {
    expect(moneyLines({}, false, nameOf)).toEqual([]);
    expect(moneyLines({ floats: [] }, true, nameOf)).toEqual([]);
  });
});
