import type { CompanyDocument } from '../../foundation/entity/company-documents.service';
import type { EntityChange } from '../../foundation/entity/entity.types';
import { auditHand } from '../../foundation/auth/acting';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { changeShown, changesShown, companyReaderOf, documentShown, siteShown } from './company-shown';
import { importShown } from './import-shown';
import type { ImportDetail } from './import.types';
import type { Site } from './site.service';

/*
 * 2026-12-08 — A COMPANY'S OWN RECORDS AS EACH READER READS THEM (the staff-names sweep, family D, group 3): staff whole; the
 * company — a business, or an administrator of the company or the company above it — its own people's names, and the side where
 * SeeBuyGet staff did it, never a name of staff. The record is never changed.
 */
describe('a company’s own records as each reader reads them', () => {
  const AT = '2026-12-08T10:00:00.000Z';

  it('who is reading: staff by the sign-in; anybody else is the company', () => {
    expect(companyReaderOf({ role: 'operator' })).toBe('staff');
    expect(companyReaderOf({ role: 'entity_admin' })).toBe('company');
    expect(companyReaderOf({ role: 'business' })).toBe('company');
    expect(companyReaderOf(undefined)).toBe('company');
  });

  it('the side comes from the sign-in, never from anything typed', () => {
    expect(auditHand({ role: 'operator', actorName: 'Ops One' } as IntrospectionResult)).toEqual({ name: 'Ops One', byStaff: true });
    expect(auditHand({ role: 'entity_admin', actorName: 'Wanjiru' } as IntrospectionResult)).toEqual({ name: 'Wanjiru' });
    expect(auditHand({ role: 'business', actorName: 'Selam' } as IntrospectionResult, 'Ops One')).toEqual({ name: 'Selam' });
  });

  const paper = (over: Partial<CompanyDocument> = {}): CompanyDocument =>
    ({
      documentId: 'doc_1',
      entityId: 'biz_1',
      kind: 'certificate_of_incorporation',
      title: 'Certificate',
      version: 1,
      fingerprint: 'f'.repeat(64),
      contentType: 'application/pdf',
      size: 10,
      uploadedBy: 'Selam',
      uploadedAt: AT,
      status: 'verified',
      verifiedBy: 'Ops Two',
      verifiedAt: AT,
      ...over,
    }) as CompanyDocument;

  describe('a paper', () => {
    it('staff read it whole', () => {
      const d = paper({ uploadedBy: 'Ops One', uploadedByStaff: true });
      expect(documentShown(d, 'staff')).toBe(d);
    });

    it('the company reads who of its own put it on record, never who of staff verified, rejected or struck it', () => {
      const d = paper({ rejectedBy: 'Ops Three', struckBy: 'Ops One and Ops Two', strikeReason: 'expired' });
      const shown = documentShown(d, 'company');
      expect(shown).toMatchObject({ uploadedBy: 'Selam', status: 'verified', verifiedAt: AT, strikeReason: 'expired' });
      expect(shown.verifiedBy).toBeUndefined();
      expect(shown.rejectedBy).toBeUndefined();
      expect(shown.struckBy).toBeUndefined();
      expect(JSON.stringify(shown)).not.toMatch(/Ops/);
      // The record itself is never changed.
      expect(d).toMatchObject({ verifiedBy: 'Ops Two', rejectedBy: 'Ops Three', struckBy: 'Ops One and Ops Two' });
    });

    it('a paper staff put on record: the company reads that SeeBuyGet staff did, and no name', () => {
      const d = paper({ uploadedBy: 'Ops One', uploadedByStaff: true, mine: false } as Partial<CompanyDocument>);
      const shown = documentShown(d, 'company');
      expect(shown).toMatchObject({ uploadedByStaff: true, mine: false });
      expect(shown.uploadedBy).toBeUndefined();
      expect(d.uploadedBy).toBe('Ops One');
    });
  });

  describe('a line of its history', () => {
    const change = (over: Partial<EntityChange>): EntityChange => ({ at: AT, by: 'Wanjiru', what: 'record', from: '—', to: 'licences', ...over });

    it('its own administrator by name; staff marked read "SeeBuyGet staff"; staff read every name', () => {
      const own = change({});
      expect(changeShown(own, 'company')).toBe(own);
      const ours = change({ by: 'Ops One', byStaff: true, what: 'tax' });
      const shown = changeShown(ours, 'company');
      expect(shown).toEqual({ at: AT, byStaff: true, what: 'tax', from: '—', to: 'licences' });
      expect(ours.by).toBe('Ops One');
      expect(changeShown(ours, 'staff')).toBe(ours);
      expect(changesShown([own, ours], 'staff')).toEqual([own, ours]);
      expect(changesShown([own, ours], 'company').map((c) => c.by)).toEqual(['Wanjiru', undefined]);
    });

    it('a change only staff make never carries a name to the company, marked or not', () => {
      expect(changeShown(change({ by: 'Ops One', what: 'activated', from: 'draft', to: 'active' }), 'company')).toMatchObject({ byStaff: true });
      expect(changeShown(change({ by: 'Ops One', what: 'activated' }), 'company').by).toBeUndefined();
      for (const to of ['checking', 'verified', 'refused']) {
        const shown = changeShown(change({ by: 'Ops Two', what: 'verification', from: 'asked', to }), 'company');
        expect(shown.by).toBeUndefined();
        expect(shown.byStaff).toBe(true);
      }
      // The business asking for its check is its own person.
      expect(changeShown(change({ by: 'Selam', what: 'verification', from: 'unverified', to: 'asked' }), 'company')).toMatchObject({ by: 'Selam' });
    });
  });

  describe('a place it keeps', () => {
    const site = (over: Partial<Site>): Site => ({ siteId: 's1', entityId: 'biz_1', kind: 'port', name: 'Mombasa', location: { lat: -4.04, lng: 39.66 }, from: 'pin', createdBy: 'Selam', createdAt: AT, ...over });

    it('who of its own saved it, never who of staff', () => {
      const own = site({});
      expect(siteShown(own, 'company')).toBe(own);
      const ours = site({ createdBy: 'Ops One', createdByStaff: true });
      const shown = siteShown(ours, 'company');
      expect(shown).toMatchObject({ createdByStaff: true, name: 'Mombasa' });
      expect(shown.createdBy).toBeUndefined();
      expect(siteShown(ours, 'staff')).toBe(ours);
      expect(ours.createdBy).toBe('Ops One');
    });
  });

  describe('the importer’s papers on an import', () => {
    it('a party reads them as the company does: no name of staff on any paper, on the list or the line', () => {
      const staffPaper = paper({ documentId: 'doc_bl', uploadedBy: 'Ops One', uploadedByStaff: true, status: 'awaiting_verification', verifiedBy: undefined });
      const checked = paper({ documentId: 'doc_pl' });
      const d = {
        importId: 'imp_1',
        code: 'IMP-1',
        required: [
          { key: 'bl', label: 'Bill of lading', documentId: 'doc_bl', document: staffPaper, stale: false, expired: false, state: 'supplied' },
          { key: 'pl', label: 'Packing list', documentId: 'doc_pl', document: checked, stale: false, expired: false, state: 'accepted' },
        ],
        documents: [staffPaper, checked],
        grants: [],
        customsHolds: [],
      } as unknown as ImportDetail;
      const shown = importShown(d, 'party');
      expect(JSON.stringify(shown)).not.toMatch(/Ops/);
      expect(shown.documents.map((p) => [p.uploadedBy, p.uploadedByStaff])).toEqual([
        [undefined, true],
        ['Selam', undefined],
      ]);
      expect(shown.required[0].document).toMatchObject({ uploadedByStaff: true });
      expect(shown.required[1].document!.verifiedBy).toBeUndefined();
      expect(importShown(d, 'staff')).toBe(d);
      expect(d.documents[0].uploadedBy).toBe('Ops One');
    });
  });
});
