import { unnamed } from './driver-shown';
import type { CompanyDocument } from '../../foundation/entity/company-documents.service';
import type { EntityChange } from '../../foundation/entity/entity.types';
import type { Site } from './site.service';

/**
 * 2026-12-08 — A COMPANY'S OWN RECORDS AS THE COMPANY READS THEM (the staff-names sweep, family D, group 3; the owner: "go ahead
 * with families B and D after A."): its papers, the history of what changed on its record and its terms, and the places it keeps —
 * without the names of the SeeBuyGet staff who put a paper on record, verified, rejected or struck it, changed something for it,
 * or saved a place for it. What was done, when and that SeeBuyGet staff did it is the company's to read; who of us did it is
 * staff's alone, as on a yard's register (yard-shown.ts) and an import (import-shown.ts). The owner, 2026-12-05: "The use of id in
 * combination with names should be minimum".
 *
 * Two readers. STAFF read every record whole. THE COMPANY — a business, or an administrator of the company or of the company
 * above it — reads its own people's names, and "SeeBuyGet staff" where staff did it: the `…Staff` side stays, and its app says
 * it in the reader's language, never a name and never English kept in the record.
 *
 * The side is marked WHEN IT IS WRITTEN (the sign-in that did it: `auditHand`, `byStaff`), and the name taken out ON A COPY at
 * every door. Nothing is backfilled: an unmarked name the company's own people could have written stays; one only staff can write
 * (a paper's verifier, rejecter or striker; a company switched on; a business's check moved on) is never given to the company.
 */

/** Who reads a company's own records: staff, or the company (its own people, its administrators, those of the company above). */
export type CompanyReader = 'staff' | 'company';

export function companyReaderOf(actor: { role?: string } | undefined): CompanyReader {
  return actor?.role === 'operator' ? 'staff' : 'company';
}

/** A paper as the company reads it: who of its own put it on record — never who of staff did, verified, rejected or struck it. */
export function documentShown<T extends CompanyDocument>(d: T, reader: CompanyReader): T {
  if (reader === 'staff') return d;
  const copy: Partial<CompanyDocument> = { ...d };
  // Only staff verify, reject and strike a paper (pudo.controller.ts @Roles('operator'); two of them strike).
  delete copy.verifiedBy;
  delete copy.rejectedBy;
  delete copy.struckBy;
  if (d.uploadedByStaff) delete copy.uploadedBy;
  return copy as T;
}

/**
 * A change only staff make, whether or not it was marked: switching a company on, putting it on hold or letting it go on, and moving a business's check on from
 * the business's own asking (checking, verified, refused).
 */
function onlyStaffMake(c: EntityChange): boolean {
  return c.what === 'activated' || c.what === 'hold' || c.what === 'holdLifted' || (c.what === 'verification' && c.to !== 'asked');
}

/** 2026-12-26 — a partner's hold: staff read who of them put it there, the company since when and why (PartnerHoldService). */
export function holdShown(hold: { at: string; by: string; reason: string } | undefined, reader: CompanyReader): { hold?: { at: string; reason: string; by?: string } } {
  if (!hold) return {};
  return { hold: reader === 'staff' ? { ...hold } : { at: hold.at, reason: hold.reason } };
}

/** One line of a company's history as the company reads it: its own people by name, "SeeBuyGet staff" for ours. */
export function changeShown(c: EntityChange, reader: CompanyReader): EntityChange {
  if (reader === 'staff' || (!c.byStaff && !onlyStaffMake(c))) return c;
  return { ...unnamed(c, 'by'), byStaff: true } as EntityChange;
}

export function changesShown(changes: EntityChange[], reader: CompanyReader): EntityChange[] {
  return reader === 'staff' ? changes : changes.map((c) => changeShown(c, reader));
}

/** A place a company keeps: who of its own saved it — never who of staff did. */
export type SiteShown = Omit<Site, 'createdBy'> & { createdBy?: string };
export function siteShown(s: Site, reader: CompanyReader): SiteShown {
  return reader === 'staff' || !s.createdByStaff ? s : unnamed(s, 'createdBy');
}
