import type { ContactCard } from './contact-card.service';
import type { ClearanceOffer, ContainerBoxView, ImportDetail } from './import.types';
import type { Quote } from './quote.types';
import type { TransitAuthority } from './transit-authority.service';
import { contactShown, entryReaderOf, importReaderOf, importRowShown, importShown, offerShown, quoteShown, sign, signed, staffNamesOut, transitShown } from './import-shown';

/*
 * 2026-12-08 — AN IMPORT, A QUOTATION, A COMPANY'S OWN ENTRY AND A TRANSIT AUTHORITY AS EACH READER READS THEM (the staff-names
 * sweep, family D, group 2): staff whole; a party to the import the names of both parties' people and never a name of SeeBuyGet
 * staff; a company's own entry its own people's names, and on a public page no person's name at all. The record is never changed.
 */
describe('an import, a quotation, a company entry and a transit authority as each reader reads them', () => {
  const AT = '2026-12-08T10:00:00.000Z';

  describe('who is reading', () => {
    it('staff by the sign-in; anybody else on an import is a party (the service already refused an onlooker)', () => {
      expect(importReaderOf({ role: 'operator' })).toBe('staff');
      expect(importReaderOf({ role: 'business' })).toBe('party');
      expect(importReaderOf({ role: 'entity_admin' })).toBe('party');
      expect(importReaderOf(undefined)).toBe('party');
    });

    it('a company entry: staff, the company itself, or anybody — staff stay staff even with a company beside them', () => {
      expect(entryReaderOf({ role: 'operator' }, 'ent_agent', 'ent_agent')).toBe('staff');
      expect(entryReaderOf({ role: 'business' }, 'ent_agent', 'ent_agent')).toBe('own');
      expect(entryReaderOf({ role: 'business' }, 'ent_agent', 'ent_other')).toBe('public');
      expect(entryReaderOf({ role: 'business' }, 'ent_agent', undefined)).toBe('public');
      expect(entryReaderOf(undefined, 'ent_agent', undefined)).toBe('public');
    });
  });

  describe('the side is marked when it is written', () => {
    it('a staff hand carries the mark; a party hand does not, and clears an old mark when it signs over it', () => {
      expect(signed('by', { name: 'Ops One', byStaff: true })).toEqual({ by: 'Ops One', byStaff: true });
      expect(signed('by', 'Selam')).toEqual({ by: 'Selam' });
      expect(signed('by', { name: 'Selam' })).toEqual({ by: 'Selam' });
      const line: Record<string, unknown> = {};
      sign(line, 'acceptedBy', { name: 'Ops One', byStaff: true });
      expect(line).toEqual({ acceptedBy: 'Ops One', acceptedByStaff: true });
      sign(line, 'acceptedBy', 'Selam');
      expect(line).toEqual({ acceptedBy: 'Selam' });
    });

    it('takes out only the names whose mark is set, on a copy', () => {
      const o = { addedBy: 'Ops One', addedByStaff: true as const, suppliedBy: 'Hans' };
      const shown = staffNamesOut(o, ['addedBy', 'suppliedBy']);
      expect(shown).toEqual({ addedByStaff: true, suppliedBy: 'Hans' });
      expect(o.addedBy).toBe('Ops One');
      // Nothing marked: the very same record, not a copy.
      const plain = { addedBy: 'Selam' };
      expect(staffNamesOut(plain, ['addedBy'])).toBe(plain);
    });
  });

  const box = (): ContainerBoxView =>
    ({
      containerNo: 'MSCU1234565',
      firstSeenAt: AT,
      timesUsed: 1,
      endedBy: 'Ops One',
      endedByStaff: true,
      interchange: [{ side: 'out', gate: 'Djibouti', accounts: [{ by: 'Ops One', byStaff: true, at: AT, stance: 'sound', photoRefs: [] }, { by: 'Abebe', at: AT, stance: 'damaged', photoRefs: [] }], photoRefs: [], stated: true, disputed: true }],
      freeDays: [{ kind: 'detention', days: 14, by: 'Ops One', byStaff: true, byEntityId: 'ent_importer', at: AT }, { kind: 'demurrage', days: 7, by: 'Hans', byEntityId: 'ent_importer', at: AT }],
      clock: { kind: 'detention', freeDays: 14, freeDaysBy: 'Ops One', freeDaysByStaff: true, overdue: false, basis: 'Counted from SeeBuyGet staff' },
    }) as unknown as ContainerBoxView;

  const quote = (): Quote =>
    ({
      quoteId: 'quo_1',
      subject: { kind: 'import', id: 'imp_1' },
      issuer: { name: 'Selam Clearing', entityId: 'ent_agent' },
      payer: { name: 'Hans Imports', entityId: 'ent_importer' },
      amount: 18000,
      currency: 'ETB',
      proforma: { fileName: 'p.pdf', contentType: 'application/pdf', size: 1, fingerprint: 'f', addedBy: 'Ops One', addedByStaff: true, addedAt: AT },
      agreedAt: AT,
      agreedBy: 'Hans',
      status: 'paid',
      paidAt: AT,
      paidBy: 'Ops Two',
      paidByStaff: true,
      history: [
        { at: AT, by: 'Ops One', byStaff: true, what: 'quoted' },
        { at: AT, by: 'Hans', what: 'agreed' },
      ],
      createdAt: AT,
      createdBy: 'Ops One',
      createdByStaff: true,
    }) as unknown as Quote;

  const detail = (): ImportDetail =>
    ({
      importId: 'imp_1',
      code: 'IMP-1',
      releasedAt: AT,
      releasedBy: 'Ops One',
      releasedByStaff: true,
      required: [
        { key: 'bl', label: 'Bill of lading', addedBy: 'Ops One', addedByStaff: true, addedAt: AT, acceptedBy: 'Selam', acceptedAt: AT, stale: false, expired: false, state: 'accepted' },
        { key: 'pl', label: 'Packing list', addedBy: 'Selam', addedAt: AT, rejectedBy: 'Ops Two', rejectedByStaff: true, rejectedAt: AT, stale: false, expired: false, state: 'rejected' },
      ],
      documents: [],
      grants: [{ grantId: 'gr_1', grantedBy: 'Ops One', grantedByStaff: true, grantedAt: AT, revokedBy: 'Hans', revokedAt: AT }],
      customsHolds: [{ holdId: 'h1', kind: 'queue', at: AT, recordedBy: 'ent_agent', recordedAt: AT, accounts: [{ by: 'Ops One', byStaff: true, at: AT, stance: 'happened' }, { by: 'Hans', at: AT, stance: 'disputed' }] }],
      fee: quote(),
      box: box(),
      // 2026-12-11 — part 4: the release on the timeline carries the same name as releasedBy.
      clearance: {
        entries: [
          { kind: 'declared', who: 'agent', at: AT, reference: 'E1', by: 'Selam' },
          { kind: 'released', who: 'agent', at: AT, by: 'Ops One', byStaff: true },
        ],
        latest: { kind: 'released', who: 'agent', at: AT, by: 'Ops One', byStaff: true },
      },
    }) as unknown as ImportDetail;

  describe('an import', () => {
    it('staff read it whole, names and marks', () => {
      const d = detail();
      expect(importShown(d, 'staff')).toBe(d);
      expect(quoteShown(d.fee!, 'staff')).toBe(d.fee);
    });

    it('a party reads every act staff did as SeeBuyGet staff, and both parties’ own people by name', () => {
      const d = detail();
      const shown = importShown(d, 'party');
      const text = JSON.stringify(shown);
      expect(text).not.toContain('Ops One');
      expect(text).not.toContain('Ops Two');
      // The other side's people, and its own, stay: the two work one record together.
      expect(shown.required[0]).toMatchObject({ addedByStaff: true, acceptedBy: 'Selam' });
      expect(shown.required[0].addedBy).toBeUndefined();
      expect(shown.required[1]).toMatchObject({ addedBy: 'Selam', rejectedByStaff: true });
      expect(shown.grants[0]).toMatchObject({ grantedByStaff: true, revokedBy: 'Hans' });
      expect(shown.customsHolds[0].accounts).toEqual([
        { byStaff: true, at: AT, stance: 'happened' },
        { by: 'Hans', at: AT, stance: 'disputed' },
      ]);
      expect(shown).toMatchObject({ releasedByStaff: true });
      expect(shown.clearance.entries.map((e) => e.by)).toEqual(['Selam', undefined]);
      expect(shown.clearance.latest).toMatchObject({ kind: 'released', byStaff: true });
      expect(shown.clearance.latest!.by).toBeUndefined();
      expect(shown.releasedBy).toBeUndefined();
      expect(shown.fee).toMatchObject({ createdByStaff: true, paidByStaff: true, agreedBy: 'Hans' });
      expect(shown.fee!.history.map((h) => h.by)).toEqual([undefined, 'Hans']);
      expect(shown.fee!.proforma).toMatchObject({ addedByStaff: true });
      expect(shown.box!.freeDays.map((c) => c.by)).toEqual([undefined, 'Hans']);
      expect(shown.box!.interchange[0].accounts.map((a) => a.by)).toEqual([undefined, 'Abebe']);
      expect(shown.box!.clock).toMatchObject({ freeDaysByStaff: true });
      expect(shown.box!.endedByStaff).toBe(true);
      // The record itself is never changed.
      expect(d.required[0].addedBy).toBe('Ops One');
      expect(d.fee!.paidBy).toBe('Ops Two');
      expect(d.box!.endedBy).toBe('Ops One');
    });

    it('a list row reads the release the same way', () => {
      const row = { importId: 'imp_1', releasedBy: 'Ops One', releasedByStaff: true } as never;
      expect(importRowShown(row, 'party')).toEqual({ importId: 'imp_1', releasedByStaff: true });
      expect(importRowShown(row, 'staff')).toBe(row);
    });
  });

  describe('a company’s own entry', () => {
    const offer = (over: Partial<ClearanceOffer> = {}): ClearanceOffer => ({ specialisms: ['vehicles'], places: ['Bole'], saidAt: AT, saidBy: 'Selam', ...over }) as ClearanceOffer;
    const card = (over: Partial<ContactCard> = {}): ContactCard => ({ entityId: 'ent_agent', phone: '+251911000000', saidAt: AT, saidBy: 'Selam', ...over }) as ContactCard;

    it('staff read who wrote it, whoever did', () => {
      expect(offerShown(offer({ saidBy: 'Ops One', saidByStaff: true }), 'staff')).toMatchObject({ saidBy: 'Ops One', saidByStaff: true });
      expect(contactShown(card({ saidBy: 'Ops One', saidByStaff: true }), 'staff')).toMatchObject({ saidBy: 'Ops One' });
    });

    it('the company reads its own person by name, and SeeBuyGet staff where staff wrote it', () => {
      expect(offerShown(offer(), 'own')).toMatchObject({ saidBy: 'Selam' });
      const staff = offerShown(offer({ saidBy: 'Ops One', saidByStaff: true }), 'own');
      expect(staff.saidBy).toBeUndefined();
      expect(staff.saidByStaff).toBe(true);
      expect(contactShown(card({ saidBy: 'Ops One', saidByStaff: true }), 'own').saidBy).toBeUndefined();
    });

    it('a public page, a finder or another company reads no person at all — the company said it, or staff did', () => {
      expect(offerShown(offer(), 'public').saidBy).toBeUndefined();
      expect(contactShown(card(), 'public').saidBy).toBeUndefined();
      const staff = contactShown(card({ saidBy: 'Ops One', saidByStaff: true }), 'public');
      expect(JSON.stringify(staff)).not.toContain('Ops One');
      expect(staff.saidByStaff).toBe(true);
    });
  });

  describe('a transit authority', () => {
    const authority = (): TransitAuthority => ({ authorityId: 'ta_1', carrierDid: 'did:fleet', country: 'KE', reference: 'T-1', expiresAt: '2027-01-01', recordedBy: 'Ops One', recordedAt: AT, withdrawnAt: AT, withdrawnBy: 'Ops Two', withdrawnReason: 'expired bond' });

    it('only staff read who recorded or withdrew it; everybody else reads what, when and why', () => {
      const a = authority();
      expect(transitShown(a, 'staff')).toBe(a);
      const shown = transitShown(a, 'party');
      expect(shown.recordedBy).toBeUndefined();
      expect(shown.withdrawnBy).toBeUndefined();
      expect(shown).toMatchObject({ recordedAt: AT, withdrawnAt: AT, withdrawnReason: 'expired bond' });
      expect(a.recordedBy).toBe('Ops One');
    });
  });
});
