import type { SbgClient } from '../client';
import type { components } from '../schema';

export type NumbersView = components['schemas']['NumbersView'];
export type NumbersPeriod = NumbersView['period']['kind'];
/** Whose numbers: a driver, a shop or a fleet by its own DID, a hub or a store by its number. */
export type NumbersOf = NumbersView['kind'];

/**
 * 2026-12-27 — YOUR OWN NUMBERS: a week, a month or a year of your work, holding `at` (today where none). Only their owner reads them; what a
 * driver does for a fleet, that fleet's office too.
 */
export function createNumbersApi(sbg: SbgClient, kind: NumbersOf, id: string) {
  return {
    read: (period: NumbersPeriod, at?: string) => {
      const query = { period, ...(at ? { at } : {}) };
      const byDid = { params: { path: { did: id }, query } };
      const byId = { params: { path: { id }, query } };
      if (kind === 'driver') return sbg.request((c) => c.GET('/v1/sbg/drivers/{did}/numbers', byDid));
      if (kind === 'shop') return sbg.request((c) => c.GET('/v1/sbg/agents/{did}/numbers', byDid));
      if (kind === 'fleet') return sbg.request((c) => c.GET('/v1/sbg/fleet/managers/{did}/numbers', byDid));
      if (kind === 'hub') return sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/numbers', byId));
      return sbg.request((c) => c.GET('/v1/sbg/vendors/{id}/numbers', byId));
    },
  };
}

export type NumbersApi = ReturnType<typeof createNumbersApi>;
