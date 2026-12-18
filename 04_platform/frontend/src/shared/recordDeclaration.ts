import type { SbgClient } from '../lib/sbg';

/**
 * 2026-12-16 — A DECLARATION MISSING (backend record-declaration.controller.ts). A shop or a hub let in before its country's law
 * asked a criminal record, whose country asks it now: its owner declares it in their own app, with the same words as at sign-up,
 * and its work goes on meanwhile (re-screening practice: an existing licensee is asked, never stopped by the change itself).
 * Vetting staff read who has not yet, and check a driver's record themselves.
 */
export type RecordOwner = { kind: 'shop'; did: string } | { kind: 'hub'; id: string };

export interface RecordDeclarationView {
  missing: boolean;
  /** 2026-12-18 (L95) — the declaration was made, and its country asks it again after a number of months. */
  again?: true;
  /** 2026-12-18 (L95) — its country takes no new work from it until it is declared (work already taken goes on). */
  holds?: true;
}

/** One row of vetting staff's queue (backend record-declaration.types.ts MissingDeclarationRow). */
export interface MissingDeclarationRow {
  /**
   * 2026-12-17 (round 4) — `fleet`: a fleet office whose drivers' record checks are still missing past its country's limit after it was
   * asked. Staff chase the office; the tick stays the office's, in its Fleet app (the server refuses it to staff).
   */
  kind: 'shop' | 'hub' | 'driver' | 'fleet';
  /** The shop's DID, the hub's id, the driver's DID, the fleet office's DID. */
  id: string;
  name: string;
  country: string;
  askedAt?: string;
  /** 2026-12-16 — since when it is missing: its owner asked, or (a courier riding for themselves) listed for staff. */
  missingSince?: string;
  /** 2026-12-17 — a fleet office's line: how many of its drivers there are unchecked past the limit. */
  drivers?: number;
  /** 2026-12-17 — a fleet office's line: its number, called in one tap (never printed). */
  phone?: string;
}

function pathOf(who: RecordOwner): string {
  return who.kind === 'shop' ? `/v1/sbg/agents/${encodeURIComponent(who.did)}/record-declaration` : `/v1/sbg/mdps/${encodeURIComponent(who.id)}/record-declaration`;
}

/** Whether the owner's country asks a declaration they have not made. */
export function readRecordDeclaration(sbg: SbgClient, who: RecordOwner) {
  return sbg.request<RecordDeclarationView>((c) => c.GET(pathOf(who) as never, {} as never) as never);
}

/** The owner declares it: a clean criminal record, which SeeBuyGet may ask to see (nothing checks it by itself). */
export function declareRecord(sbg: SbgClient, who: RecordOwner) {
  return sbg.request<RecordDeclarationView>((c) => c.POST(pathOf(who) as never, { body: { declare: true } } as never) as never);
}

/** Vetting staff: the shops, hubs and drivers whose country asks a criminal record they have not given. */
export function missingDeclarations(sbg: SbgClient) {
  return sbg.request<{ items: MissingDeclarationRow[] }>((c) => c.GET('/v1/sbg/record-declarations/missing' as never, {} as never) as never);
}

/**
 * A driver's record checked: by vetting staff for a courier riding for themselves, and — 2026-12-16 (E12) — by a fleet's own office for
 * its own driver, from the Fleet app, at the same door. Each is refused the other's.
 */
export function recordChecked(sbg: SbgClient, did: string) {
  return sbg.request<{ ok: boolean }>((c) => c.POST(`/v1/sbg/fleet/drivers/${encodeURIComponent(did)}/record-checked` as never, { body: {} } as never) as never);
}
