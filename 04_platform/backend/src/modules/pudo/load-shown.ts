import { unnamed } from './driver-shown';
import { staffUnnamed } from './hub-floor-shown';
import type { PostedFreightRow } from './dispatch.types';
import type { PartnerStatementView } from './partner-statement.service';
import type { Corridor, CustodyLeg, ParcelLoss, ParcelScan } from './pudo.types';
import { inEnglish, type SayWhy } from './notice-words/refuse';

/**
 * 2026-12-08 — A LOAD, A PARCEL'S STEPS, A LINE AND A PARTNER'S WEEK, AS EACH READER READS THEM (the staff-names sweep, family D,
 * group 4; the owner: "go ahead with families B and D after A."): without the names of the SeeBuyGet staff who decided a claim on
 * a load, answered a carrier's reservations for its sender, called a parcel off, gave it a new code or released it from a hold,
 * published a fleet's line, or marked a partner's week paid. What was decided, when and why is each reader's to read; who of us
 * did it is staff's alone, as on a company's own record (company-shown.ts) and an import (import-shown.ts). The owner,
 * 2026-12-05: "The use of id in combination with names should be minimum".
 *
 * Staff read every record whole. Where the reader's own people could have written the name (a sender's answer to reservations),
 * the side is marked WHEN IT IS WRITTEN (`byStaff`, from the sign-in, never a typed field) and only staff's name is taken out ON A
 * COPY: the Business app says "SeeBuyGet staff" in its reader's language. Where only staff write the name (a claim's decision, a
 * line published, a week paid), it is simply left out for everybody else. Nothing is backfilled.
 */

/** Who reads a load, a line or a parcel's steps: staff, or anybody else (its sender, a store, a shop, a fleet, a partner). */
export type LoadReader = 'staff' | 'party';

export function loadReaderOf(actor: { role?: string } | undefined): LoadReader {
  return actor?.role === 'operator' ? 'staff' : 'party';
}

/**
 * One posted load as its sender reads it: the claim's decision, when and why — never who of staff decided it (only staff do,
 * pudo.controller.ts resolveFreightClaim) — and its answer to the carrier's reservations under the sender's own person's name, or
 * "SeeBuyGet staff" where staff gave it. Staff read the row whole.
 */
export function postedRowShown(row: PostedFreightRow, reader: LoadReader): PostedFreightRow {
  if (reader === 'staff') return row;
  const r = row.reservations;
  return {
    ...row,
    ...(row.claim ? { claim: unnamed(row.claim, 'decidedBy') } : {}),
    ...(r?.answer ? { reservations: { ...r, answer: staffUnnamed(r.answer) } } : {}),
  };
}

/**
 * One step of a parcel, as a store or a shop reads it: when, what and the note — never who took it. `by` holds a shop's, a
 * driver's or a hub's id, and the name of the SeeBuyGet staff who called a parcel off, gave it a new code or released it from a
 * hold; no store or shop screen reads it. Staff read the steps whole (the parcel lookup, the trail).
 */
export type ScanShown = Omit<ParcelScan, 'by' | 'noteSaid'>;

export function scanShown(s: ParcelScan, say: SayWhy = inEnglish): ScanShown {
  return unnamed(scanSaid(s, say), 'by');
}

/**
 * 2026-12-09 — A STEP'S NOTE IN THE READER'S LANGUAGE (the owner: "go ahead with the weaknesses", C): its phrase where the step was
 * kept with one (ParcelScan noteSaid), said by `say`; else the words it was written in — a step written before, or words a person
 * typed. The phrase itself never leaves the server.
 */
export function scanNoteOf(s: Pick<ParcelScan, 'note' | 'noteSaid'>, say: SayWhy = inEnglish): string | undefined {
  return s.noteSaid ? say(s.noteSaid) : s.note;
}

/**
 * 2026-12-09 — A HAND-OVER'S NOTE, AND WHERE A LOST PARCEL TURNED UP, IN THE READER'S LANGUAGE (C2): the phrase where the server
 * kept one beside its English (CustodyLeg noteSaid, ParcelLoss foundNoteSaid); else the words as written — a hand-over or a find
 * kept before, or words staff typed. The phrase itself never leaves the server.
 */
export function legNoteOf(leg: Pick<CustodyLeg, 'note' | 'noteSaid'>, say: SayWhy = inEnglish): string | undefined {
  return leg.noteSaid ? say(leg.noteSaid) : leg.note;
}

export function foundNoteOf(lost: Pick<ParcelLoss, 'foundNote' | 'foundNoteSaid'>, say: SayWhy = inEnglish): string | undefined {
  return lost.foundNoteSaid ? say(lost.foundNoteSaid) : lost.foundNote;
}

/** A step whole, as staff read it, with its note said to the reader. */
export function scanSaid(s: ParcelScan, say: SayWhy = inEnglish): Omit<ParcelScan, 'noteSaid'> {
  const { noteSaid, ...rest } = s;
  return noteSaid ? { ...rest, note: say(noteSaid) } : rest;
}

/** A line as anybody but staff reads it: who published it, and who of staff put an end of it elsewhere (2026-12-30), is staff's alone. */
export function corridorShown(c: Corridor, reader: LoadReader): Corridor {
  if (reader === 'staff' || (c.publishedBy === undefined && c.endsChangedBy === undefined)) return c;
  return unnamed(unnamed(c, 'publishedBy'), 'endsChangedBy') as Corridor;
}

/** A partner's week as the partner reads it: paid, when and the transfer's reference — never who of staff marked it paid. */
export function statementShown(s: PartnerStatementView): PartnerStatementView {
  return s.paidBy === undefined ? s : (unnamed(s, 'paidBy') as PartnerStatementView);
}
