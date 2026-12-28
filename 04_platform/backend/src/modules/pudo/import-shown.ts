import { unnamed } from './driver-shown';
import { documentShown } from './company-shown';
import { handOf, type FloorHand } from './hub-floor-shown';
import type { ContactCard } from './contact-card.service';
import { clearancePlace } from './clearance-places';
import type { ClearanceOffer, ContainerBoxView, CustomsHold, DocumentGrant, ImportDetail, ImportRow, RequiredPaperView } from './import.types';
import type { Quote } from './quote.types';
import type { TransitAuthority } from './transit-authority.service';

/**
 * 2026-12-08 — AN IMPORT, A QUOTATION, A COMPANY'S OWN ENTRY AND A CARRIER'S TRANSIT AUTHORITY, AS EACH READER READS THEM (the
 * staff-names sweep, family D, group 2; the owner: "go ahead with families B and D after A."): without the names of the
 * SeeBuyGet staff who acted for a company. What was done, when and by which side is each reader's to read; who of us did it is
 * staff's alone, as on a yard's register (yard-shown.ts) and a hub's floor (hub-floor-shown.ts). The owner, 2026-12-05: "The use
 * of id in combination with names should be minimum".
 *
 * AN IMPORT has two parties, the importer and its clearing agent, and nobody else reads it (an onlooker is told it does not
 * exist). The two work one record together — the agent asks for a paper and the importer sees who asked; a customs hold carries
 * both parties' accounts side by side, told apart by who gave them — so each party keeps reading the other's people's names, as
 * it did. Only a name of STAFF, who stood in for either party, is taken out for both of them: `…Staff` says so instead, and a
 * screen says "SeeBuyGet staff" in its reader's language. The quotation behind the agent's fee is read the same way.
 *
 * A COMPANY'S OWN ENTRY — how to reach it, and what a clearing agent says it clears — is the company's: its own people read who
 * of them wrote it, never a name of staff. On a PUBLIC page, the agent finder, a directory or the yard finder it names no person
 * at all: the company wrote it, or SeeBuyGet staff did.
 *
 * A TRANSIT AUTHORITY is only ever recorded and withdrawn by staff, so a company reading a carrier's register reads neither name.
 *
 * The side is marked WHEN IT IS WRITTEN (the controller's sign-in, never a typed field: `signed`), and the name taken out ON A
 * COPY at every door. Nothing is backfilled: a record with no mark keeps its name for the parties, as before.
 */

/** Who did something on an import, a quotation or a company's entry: a name, or a name with whether SeeBuyGet staff stood in. */
export type ImportHand = FloorHand;

/** Who reads an import or its quotation: staff, or a company that is a party to it. */
export type ImportReader = 'staff' | 'party';

/** Who reads a company's own entry: staff, the company itself, or anybody else (a public page, a finder, a directory). */
export type EntryReader = 'staff' | 'own' | 'public';

export function importReaderOf(actor: { role?: string } | undefined): ImportReader {
  return actor?.role === 'operator' ? 'staff' : 'party';
}

/** The reader of one company's entry, from the sign-in: staff, the company it acts as (`own`) being the owner, or anybody. */
export function entryReaderOf(actor: { role?: string } | undefined, ownerId: string, own: string | undefined): EntryReader {
  if (actor?.role === 'operator') return 'staff';
  return own !== undefined && own === ownerId ? 'own' : 'public';
}

/** A name as a record keeps it: `{ key: name }`, and `{ keyStaff: true }` beside it where staff stood in. */
export function signed<K extends string>(key: K, by: ImportHand): Record<K, string> {
  const hand = handOf(by);
  return { [key]: hand.name, ...(hand.byStaff ? { [`${key}Staff`]: true } : {}) } as Record<K, string>;
}

/** The same, written onto a record in place: the name, and its staff mark set or taken off (a non-staff hand clears it). */
export function sign(target: object, key: string, by: ImportHand): void {
  const hand = handOf(by);
  const t = target as Record<string, unknown>;
  t[key] = hand.name;
  if (hand.byStaff) t[`${key}Staff`] = true;
  else delete t[`${key}Staff`];
}

/** A copy without each of `keys` whose `…Staff` mark is set: a party's own people's names stay, staff's go. */
export function staffNamesOut<T extends object>(o: T, keys: readonly string[]): T {
  let copy: Record<string, unknown> | undefined;
  for (const key of keys) {
    if (!(o as Record<string, unknown>)[`${key}Staff`]) continue;
    copy ??= { ...(o as Record<string, unknown>) };
    delete copy[key];
  }
  return (copy ?? o) as T;
}

/** One paper on the agent's list: who added, supplied, accepted and rejected it — never who of staff. */
export function paperShown<T extends RequiredPaperView>(line: T): T {
  return staffNamesOut(line, ['addedBy', 'suppliedBy', 'acceptedBy', 'rejectedBy']);
}

/** A grant over the importer's papers: who granted and revoked it — never who of staff. */
export function grantShown(g: DocumentGrant): DocumentGrant {
  return staffNamesOut(g, ['grantedBy', 'revokedBy']);
}

/** What the state did, with every party's account — none of them under a name of staff. */
export function holdShown(h: CustomsHold): CustomsHold {
  return { ...h, accounts: h.accounts.map((a) => staffNamesOut(a, ['by'])) };
}

/** The box and its clock: who ended the spell, said the free days or spoke at a gate — never who of staff. */
export function boxShown(b: ContainerBoxView): ContainerBoxView {
  return {
    ...staffNamesOut(b, ['endedBy']),
    freeDays: b.freeDays.map((c) => staffNamesOut(c, ['by'])),
    clock: staffNamesOut(b.clock, ['freeDaysBy']),
    interchange: b.interchange.map((g) => ({ ...g, accounts: g.accounts.map((a) => staffNamesOut(a, ['by'])) })),
  };
}

/** A quotation as a party reads it: who quoted, agreed, confirmed it paid and attached the proforma — never who of staff. */
export function quoteShown(q: Quote, reader: ImportReader): Quote {
  if (reader === 'staff') return q;
  return {
    ...staffNamesOut(q, ['createdBy', 'agreedBy', 'paidBy']),
    history: q.history.map((h) => staffNamesOut(h, ['by'])),
    ...(q.proforma ? { proforma: staffNamesOut(q.proforma, ['addedBy']) } : {}),
    // 2026-12-11 — a line's receipt (part 5): who gave it, never who of staff.
    ...(q.lines ? { lines: q.lines.map((l) => (l.receipt ? { ...l, receipt: staffNamesOut(l.receipt, ['addedBy']) } : l)) } : {}),
  };
}

/** One import as a list reads it: who of the agent recorded the release — never who of staff. */
export function importRowShown<T extends ImportRow & { releasedBy?: string; releasedByStaff?: boolean }>(row: T, reader: ImportReader): T {
  return reader === 'staff' ? row : staffNamesOut(row, ['releasedBy']);
}

/** One import in full, as a party reads it. Staff read it whole. */
export function importShown<T extends ImportDetail>(d: T, reader: ImportReader): T {
  if (reader === 'staff') return d;
  return {
    ...importRowShown(d, reader),
    // The importer's papers ride along: read as the company reads them (company-shown.ts), never with a name of staff.
    required: d.required.map((line) => paperShown(line.document ? { ...line, document: documentShown(line.document, 'company') } : line)),
    documents: d.documents.map((doc) => documentShown(doc, 'company')),
    grants: d.grants.map((g) => grantShown(g)),
    customsHolds: d.customsHolds.map((h) => holdShown(h)),
    // 2026-12-11 — the clearance's release line carries the same name as `releasedBy`: never who of staff (part 4).
    ...(d.clearance ? { clearance: { ...d.clearance, entries: d.clearance.entries.map((e) => staffNamesOut(e, ['by'])), ...(d.clearance.latest ? { latest: staffNamesOut(d.clearance.latest, ['by']) } : {}) } } : {}),
    ...(d.fee ? { fee: quoteShown(d.fee, reader) } : {}),
    ...(d.box ? { box: boxShown(d.box) } : {}),
  };
}

/** `T` with `saidBy` that may be left out. */
export type SaidByShown<T extends { saidBy?: string }> = Omit<T, 'saidBy'> & { saidBy?: string };

/** Who wrote a company's entry, as each reader reads it: staff always; the company where its own person did; anybody else never. */
function entryShown<T extends { saidBy?: string; saidByStaff?: boolean }>(o: T, reader: EntryReader): SaidByShown<T> {
  if (reader === 'staff') return o;
  if (reader === 'own') return staffNamesOut(o, ['saidBy']);
  return unnamed(o, 'saidBy');
}

/** What a clearing agent says it clears. */
export function offerShown(offer: ClearanceOffer, reader: EntryReader): ClearanceOffer {
  const picked = (offer.placeIds ?? []).flatMap((id) => clearancePlace(id) ?? []);
  return entryShown(picked.length ? { ...offer, picked } : offer, reader);
}

/** How to reach a company — the desk number is the service's business (`of` leaves it out of every published card). */
export function contactShown(card: ContactCard, reader: EntryReader): SaidByShown<ContactCard> {
  return entryShown(card, reader);
}

/** A carrier's transit authority: staff recorded and withdrew it, so nobody but staff reads either name. */
export type TransitAuthorityShown = Omit<TransitAuthority, 'recordedBy' | 'withdrawnBy'> & Partial<Pick<TransitAuthority, 'recordedBy' | 'withdrawnBy'>>;
export function transitShown(a: TransitAuthority, reader: ImportReader): TransitAuthorityShown {
  if (reader === 'staff') return a;
  const copy: Partial<TransitAuthority> = { ...a };
  delete copy.recordedBy;
  delete copy.withdrawnBy;
  return copy as TransitAuthorityShown;
}
