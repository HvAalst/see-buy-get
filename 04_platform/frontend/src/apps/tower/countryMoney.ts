import { amount } from './queues';
import { holdsEvery } from './staffCountries';

/** What the server adds up a country at a time: a float, or today's fees. */
export interface CountryMoney {
  country?: string;
  currency: string;
  amount: number;
}

/** One line of money on the screen: the country it is of, where more than one is in view, and its figures. */
export interface MoneyLine {
  key: string;
  where?: string;
  float?: string;
  fees?: string;
}

/**
 * 2026-12-23 — THE ONE COUNTRY IN VIEW: the one picked at the top, or the only one the reader works in; null where several are. The
 * owner: "the console also shows on the homepage/overview KES, that should not be general but always specific per country. staff
 * Operators of other countries need not see a currency that isn't theirs."
 */
export function countryInView(s: { picked: string | null; who: { countries?: string[] } | null }): string | null {
  if (s.picked) return s.picked;
  const mine = s.who?.countries;
  return mine && !holdsEvery(mine) && mine.length === 1 ? mine[0] : null;
}

/**
 * Each country's money on a line of its own, by its name — and with one country in view its figures alone, for there the name is
 * said at the top. Never a figure across countries, and never one of no country: the network has no money of its own.
 */
export function moneyLines(m: { floats?: CountryMoney[]; fees?: CountryMoney[] }, one: boolean, nameOf: (code: string) => string): MoneyLine[] {
  const lines = new Map<string, MoneyLine>();
  const lineOf = (row: CountryMoney): MoneyLine => {
    const key = `${row.country ?? ''} ${row.currency}`;
    const line = lines.get(key) ?? { key, ...(!one && row.country ? { where: nameOf(row.country) } : {}) };
    lines.set(key, line);
    return line;
  };
  for (const row of m.floats ?? []) lineOf(row).float = amount(row.amount, row.currency);
  for (const row of m.fees ?? []) lineOf(row).fees = amount(row.amount, row.currency);
  return [...lines.values()].sort((a, b) => (a.where ?? '').localeCompare(b.where ?? ''));
}
