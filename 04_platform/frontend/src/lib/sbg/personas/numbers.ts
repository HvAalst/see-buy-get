import type { SbgClient } from '../client';
import type { components } from '../schema';

export type NumbersView = components['schemas']['NumbersView'];
export type NumbersPeriod = NumbersView['period']['kind'];
/** Whose numbers: a driver or a shop, each by its own DID. */
export type NumbersOf = 'driver' | 'shop';

/** 2026-12-27 — YOUR OWN NUMBERS: a week, a month or a year of your work, holding `at` (today where none). Only their owner reads them. */
export function createNumbersApi(sbg: SbgClient, kind: NumbersOf, did: string) {
  return {
    read: (period: NumbersPeriod, at?: string) => {
      const params = { path: { did }, query: { period, ...(at ? { at } : {}) } };
      return kind === 'driver' ? sbg.request((c) => c.GET('/v1/sbg/drivers/{did}/numbers', { params })) : sbg.request((c) => c.GET('/v1/sbg/agents/{did}/numbers', { params }));
    },
  };
}

export type NumbersApi = ReturnType<typeof createNumbersApi>;
