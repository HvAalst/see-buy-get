import type { Result, SbgClient } from '../../lib/sbg';
import type { Translate } from '../../shared/i18n';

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
  /** Where it is, and how well we know: a pin the yard put at its gate, or its name read as a town — no gate (2026-12-29). */
  location?: { lat: number; lng: number };
  locationFrom?: 'pin' | 'name';
  saidAt: string;
  /** A fleet is handed no person's name: not the yard's people's, not staff's (2026-12-08). Kept optional for staff's own reads. */
  saidBy?: string;
  /** SeeBuyGet staff listed it for the yard: said as "SeeBuyGet staff", never a name. */
  saidByStaff?: boolean;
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
  contact?: {
    phone?: string;
    hours?: string;
    address?: string;
    /** The days and hours the yard receives visitors, where it gave them: a visit outside them is said before it is announced. */
    visitDays?: string[];
    visitFrom?: string;
    visitTo?: string;
    visitHoursByDay?: Partial<Record<string, { from: string; to: string }>>;
    closedDates?: Array<{ date: string; from?: string; to?: string }>;
  };
}

/** A visit this fleet announced to a yard (2026-12-02), with the yard's answer. */
export interface YardArrival {
  id: string;
  yardId: string;
  yardLabel: string;
  purpose: 'collect' | 'return';
  typeCode?: string;
  releaseRef?: string;
  truckPlate: string;
  driverName?: string;
  at: string;
  state: 'asked' | 'accepted' | 'declined' | 'done' | 'cancelled';
  reason?: string;
  missed?: boolean;
}

export interface YardArrivalBody {
  purpose: 'collect' | 'return';
  typeCode?: string;
  releaseRef?: string;
  truckPlate: string;
  driverName?: string;
  at: string;
}

export function yardsApi(sbg: SbgClient) {
  return {
    /** What this fleet announced, at any yard. */
    mine: async (): Promise<Result<YardArrival[]>> => {
      const r = (await sbg.request((c) => c.GET('/v1/sbg/depot-arrivals/mine', {} as never))) as Result<{ items?: YardArrival[] }>;
      return (r.error ? r : { ...r, data: r.data?.items ?? [] }) as Result<YardArrival[]>;
    },
    announce: (entityId: string, body: YardArrivalBody): Promise<Result<YardArrival>> =>
      sbg.request((c) => c.POST('/v1/sbg/depots/{entityId}/arrivals', { params: { path: { entityId } }, body: body as never })) as never,
    cancel: (arrivalId: string): Promise<Result<YardArrival>> =>
      sbg.request((c) => c.POST('/v1/sbg/depot-arrivals/{arrivalId}/cancel', { params: { path: { arrivalId } }, body: {} as never })) as never,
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

/**
 * 2026-12-08 — WHO LISTED A YARD, in the reader's language (the staff-names sweep, yards): "SeeBuyGet staff" where staff listed it
 * for the yard; otherwise the yard itself. A fleet is never handed a person's name — not of staff, and not of the yard's people —
 * so a name is said only where one came (staff reading).
 */
export function listedBy(yard: Pick<Yard, 'saidBy' | 'saidByStaff' | 'placeLabel'>, t: Translate): string {
  return yard.saidBy ? yard.saidBy : yard.saidByStaff ? t('common.seeBuyGetStaff') : yard.placeLabel;
}

/** The number to ring, as a link a phone dials — or nothing where the yard gave none. */
export function yardCall(yard: Pick<Yard, 'contact'>): string | null {
  const digits = (yard.contact?.phone ?? '').replace(/[^+\d]/g, '');
  return digits.length >= 6 ? `tel:${digits}` : null;
}
