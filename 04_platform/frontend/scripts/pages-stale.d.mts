/** The comparisons of pages-stale.mjs, for its tests. */
export function builtData(html: string): { towns?: unknown[]; documents?: Record<string, { number?: number }>; directory?: { index?: { countries: unknown[] }; country?: { country: string; entries: unknown[] } } } | null;
export function townsKey(towns: unknown): string;
export function entriesKey(entries: unknown): string;
export function countriesKey(countries: unknown): string;
export function openKey(rows: unknown): string;
export function pricesKey(prices: unknown): string;
/** Asks again while the site is away (no answer, or 502, 503, 504); any other answer is returned as it is. */
export function asked<R extends { status: number }>(ask: () => Promise<R>, how?: { tries?: number; waitMs?: number; sleep?: (ms: number) => Promise<unknown> }): Promise<R>;
