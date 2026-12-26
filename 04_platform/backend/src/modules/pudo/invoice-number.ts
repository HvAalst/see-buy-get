/**
 * 2026-12-22 — HOW A COUNTRY NUMBERS ITS INVOICES. Most of our countries: the country, the year and a running number in a
 * series of its own per kind (NL-2026-S00001), the count starting again each year. Bulgaria asks a number of exactly ten
 * digits that runs on without starting again (its VAT Act, art. 114(1)(2)): one series per kind, told apart by its first
 * digit (1000000001 for a store's or a business's monthly invoice, 2… for a fee invoice, 3… for a self-billed one, 4… for our fee to a carrier). A
 * test invoice keeps "TEST-" in front, so it can never be taken for a number of the real series.
 */

export type InvoiceSeries = 'store' | 'fee' | 'self' | 'carrier';

/** The letters after the year where a country writes its numbers with the year in them. */
const SERIES_LETTERS: Readonly<Record<InvoiceSeries, string>> = { store: 'S', fee: '', self: 'SB', carrier: 'C' };
/** The first digit of a ten-digit series. */
const SERIES_DIGIT: Readonly<Record<InvoiceSeries, string>> = { store: '1', fee: '2', self: '3', carrier: '4' };

const TEN_DIGITS = new Set(['BG']);

/** What a counter is kept per, beside the company and the kind: the year, or nothing where the count never starts again. */
export function counterScope(country: string, year: number): string {
  return TEN_DIGITS.has(country.toUpperCase()) ? 'all' : String(year);
}

export function invoiceNumber(country: string, year: number, series: InvoiceSeries, next: number, test: boolean): string {
  const c = country.toUpperCase();
  const real = TEN_DIGITS.has(c) ? `${SERIES_DIGIT[series]}${String(next).padStart(9, '0')}` : `${c}-${year}-${SERIES_LETTERS[series]}${String(next).padStart(5, '0')}`;
  return test ? `TEST-${TEN_DIGITS.has(c) ? `${c}-` : ''}${real}` : real;
}
