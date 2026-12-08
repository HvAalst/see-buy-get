import { unnamed } from './driver-shown';
import type { FloorHand } from './hub-floor-shown';
import type { DepotArrival } from './depot-arrival.service';
import type { DepotBoxSaid, DepotRegister, DepotVisit, EmptyDepot, GateMove, YardProfile } from './empty-depot.service';

/**
 * 2026-12-08 — A YARD AS EACH READER READS IT (the staff-names sweep, family D, yards; the owner: "go ahead with families B and D
 * after A."): a yard's entry, what it offers, the boxes it says stand there, its gate book, its answer to what a visitor found and
 * its answer to an announced visit — without the names of the SeeBuyGet staff who did any of it for the yard, and, for anybody but
 * the yard itself, without the names of the yard's own people either. What was said, when and by which side is each reader's to
 * read; who of us did it is staff's alone, as on a hub's floor (hub-floor-shown.ts) and a driver's record (driver-shown.ts). The
 * owner, 2026-12-05: "The use of id in combination with names should be minimum".
 *
 * Three readers. STAFF read every record whole. THE YARD (its own company) keeps its own people's names — they work the gate under
 * them — and reads "SeeBuyGet staff" where staff stood in. ANYBODY ELSE (another company, a fleet, a haulier reading the answer to
 * its own visit) reads no person's name at all: the yard's people are not theirs, and staff never are. The side stays with every
 * record (`…ByStaff`), so a screen says "SeeBuyGet staff" in its reader's language — never a name, and never English kept in the
 * record.
 *
 * The side is marked WHEN IT IS WRITTEN (the controller's sign-in, never a typed field), and the name taken out ON A COPY at every
 * door. Nothing is backfilled: a record with no mark was written by the yard (staff could write it too, so an unmarked name stays
 * for the yard; anybody else reads no name either way).
 */

/** Who did something at a yard: a name, or a name with whether SeeBuyGet staff stood in. The same shape as on a hub's floor. */
export type YardHand = FloorHand;

/** Who is reading a yard's record: staff, the yard's own company, or anybody else. */
export type YardReader = 'staff' | 'yard' | 'other';

/** The reader of one yard's record, from the sign-in: staff, or the company it acts as (`own`) being the yard or not. */
export function yardReaderOf(actor: { role?: string } | undefined, yardId: string, own: string | undefined): YardReader {
  if (actor?.role === 'operator') return 'staff';
  return own !== undefined && own === yardId ? 'yard' : 'other';
}

/** Whether a name stays: for staff always; for the yard where its own person wrote it; for anybody else never. */
function keeps(reader: YardReader, byStaff: boolean | undefined): boolean {
  return reader === 'staff' || (reader === 'yard' && !byStaff);
}

/** `T` with a name that may be left out. */
export type Unnamed<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

function named<T extends object, K extends keyof T>(o: T, key: K, keep: boolean): Unnamed<T, K> {
  return keep ? o : (unnamed(o, key) as Unnamed<T, K>);
}

/** A visitor's account as each reader reads it: who of the yard answered it, only for staff and the yard itself. */
export type DepotVisitShown = Unnamed<DepotVisit, 'answeredBy'>;
export function visitShown(v: DepotVisit, reader: YardReader): DepotVisitShown {
  return named(v, 'answeredBy', keeps(reader, v.answeredByStaff));
}

/** What the yard offers, without the name of whoever said it — unless the reader may read it. */
export type YardProfileShown = Unnamed<YardProfile, 'saidBy'>;
export function profileShown(p: YardProfile, reader: YardReader): YardProfileShown {
  return named(p, 'saidBy', keeps(reader, p.saidByStaff));
}

/** A box said to stand there, or a move through the gate: `by` only where the reader may read it. */
export function handShown<T extends { by: string; byStaff?: true }>(o: T, reader: YardReader): Unnamed<T, 'by'> {
  return named(o, 'by', keeps(reader, o.byStaff));
}

/** A yard's entry — on its own, or as a row of the finder with its accounts and what it offers. */
export type YardEntryShown<T extends EmptyDepot> = Omit<T, 'saidBy' | 'closedBy' | 'confirmedBy' | 'visits' | 'profile'> &
  Partial<Pick<EmptyDepot, 'saidBy' | 'closedBy' | 'confirmedBy'>> & { visits?: DepotVisitShown[]; profile?: YardProfileShown };

export function entryShown<T extends EmptyDepot & { visits?: DepotVisit[]; profile?: YardProfile }>(d: T, reader: YardReader): YardEntryShown<T> {
  if (reader === 'staff') return d as YardEntryShown<T>;
  const copy: Partial<EmptyDepot> & { visits?: DepotVisitShown[]; profile?: YardProfileShown } = { ...d };
  if (!keeps(reader, d.saidByStaff)) delete copy.saidBy;
  if (!keeps(reader, d.closedByStaff)) delete copy.closedBy;
  if (!keeps(reader, d.confirmedByStaff)) delete copy.confirmedBy;
  if (d.visits) copy.visits = d.visits.map((v) => visitShown(v, reader));
  if (d.profile) copy.profile = profileShown(d.profile, reader);
  return copy as YardEntryShown<T>;
}

/** A yard's register as the yard reads it (only the yard and staff read one): its own people named, staff not. */
export type DepotRegisterShown = Omit<DepotRegister, 'said' | 'gate' | 'visits' | 'profile' | 'confirmedBy'> & {
  said: Array<Unnamed<DepotBoxSaid, 'by'>>;
  gate: Array<Unnamed<GateMove, 'by'>>;
  visits: DepotVisitShown[];
  profile?: YardProfileShown;
  confirmedBy?: string;
};

export function registerShown(r: DepotRegister, reader: YardReader): DepotRegisterShown {
  if (reader === 'staff') return r;
  return {
    ...named(r, 'confirmedBy', keeps(reader, r.confirmedByStaff)),
    said: r.said.map((s) => handShown(s, reader)),
    gate: r.gate.map((m) => handShown(m, reader)),
    visits: r.visits.map((v) => visitShown(v, reader)),
    ...(r.profile ? { profile: profileShown(r.profile, reader) } : {}),
  };
}

/** One month of the gate book as the yard reads it. */
export function gateBookShown<B extends { moves: GateMove[] }>(book: B, reader: YardReader): Omit<B, 'moves'> & { moves: Array<Unnamed<GateMove, 'by'>> } {
  return reader === 'staff' ? book : { ...book, moves: book.moves.map((m) => handShown(m, reader)) };
}

/** A visit announced to a yard: who at the yard answered it, for staff and the yard itself — never for the haulier. */
export function arrivalShown(a: DepotArrival, reader: YardReader): Unnamed<DepotArrival, 'answeredBy'> {
  return named(a, 'answeredBy', keeps(reader, a.answeredByStaff));
}
