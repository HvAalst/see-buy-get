import type { Result, SbgClient } from '../../lib/sbg';

/**
 * YARDS THAT HOLD EMPTY CONTAINERS, as a fleet sees them (2026-12-02 — the owner: "fix the weaknesses as recommended").
 *
 * Hauliers are the ones who drive to a yard, and the list of yards was only in the Business app and the console. A
 * fleet reads the same finder — which yards exist, what each SAYS it holds, how to ring them — and may say what it
 * found there, beside the yard's own words. Never the yard's list of container numbers: that is the yard's own.
 */
export interface YardVisit {
  byId: string;
  byName: string;
  found: 'nothing' | 'closed' | 'empties';
  note?: string;
  at: string;
  answeredAt?: string;
  /** Older than twenty days and unanswered: shown, no longer counted. */
  old?: boolean;
}

export interface Yard {
  entityId: string;
  placeLabel: string;
  country: string;
  note?: string;
  saidAt: string;
  saidBy: string;
  saidCount: number;
  inboundCount: number;
  status?: 'stated' | 'questioned' | 'confirmed';
  visits?: YardVisit[];
  /** Accounts the yard answered in the last 90 days: a count, never a verdict. */
  answered90?: number;
  /** What it says stands there, counted by type, line and state. Counts, never container numbers. */
  stock?: Array<{ typeCode?: string; typeLabel?: string; line?: string; sound: number; damaged: number; repair: number; unstated: number }>;
  /** What it says it offers: the lines it takes, its services, its lifting equipment, whether it buys or sells. */
  profile?: { lines: string[]; services: string[]; lifting: string[]; trade: string[] };
  contact?: { phone?: string; hours?: string; address?: string };
}

export function yardsApi(sbg: SbgClient) {
  return {
    list: async (): Promise<Result<Yard[]>> => {
      const r = (await sbg.request((c) => c.GET('/v1/sbg/depots', {} as never))) as Result<{ items?: Yard[] }>;
      return (r.error ? r : { ...r, data: r.data?.items ?? [] }) as Result<Yard[]>;
    },
    /** What this fleet found there. Answered with the yard's row as it now stands. */
    visit: (entityId: string, body: { found: 'nothing' | 'closed' | 'empties'; note?: string }): Promise<Result<Yard>> =>
      sbg.request((c) => c.POST('/v1/sbg/depots/{entityId}/visits', { params: { path: { entityId } }, body: body as never })) as never,
  };
}

export type YardsApi = ReturnType<typeof yardsApi>;

/** The number to ring, as a link a phone dials — or nothing where the yard gave none. */
export function yardCall(yard: Pick<Yard, 'contact'>): string | null {
  const digits = (yard.contact?.phone ?? '').replace(/[^+\d]/g, '');
  return digits.length >= 6 ? `tel:${digits}` : null;
}
