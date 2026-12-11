import { countryDeskRow, deskOf, exportDeskRow, importDeskRow, parcelDeskRow, type DeskRow } from './clearing-desk';
import type { ExportConsignment } from './export.types';
import type { ImportConsignment } from './import.types';
import type { Quote } from './quote.types';
import type { AbroadParcelRow } from './border-parcels.controller';

/*
 * 2026-12-11 — THE CLEARING DESK (the clearing-agent plan, part 1): whose move each file waits on, read off the file. The failure
 * worth guarding is a file that waits on the agent shown as waiting on somebody else — it would sit there, and nobody would move.
 */
const AGENT = 'ent_agent';
const imp = (over: Partial<ImportConsignment> = {}): ImportConsignment =>
  ({ importId: 'imp_1', code: 'IMP-001', importerEntityId: 'ent_importer', agentEntityId: AGENT, appointedAt: '2026-12-01T08:00:00.000Z', goodsDescription: 'Factory plant', destCountry: 'KE', destPort: 'Mombasa', originCountry: 'NL', required: [], createdAt: '2026-11-30T08:00:00.000Z', status: 'appointed', ...over }) as ImportConsignment;
const line = (key: string, over: Record<string, string> = {}) => ({ key, label: key, addedAt: '2026-12-01T09:00:00.000Z', ...over });
const quote = (over: Partial<Quote> = {}): Quote => ({ quoteId: 'q_1', amount: 100, currency: 'KES', status: 'open', createdAt: '2026-12-02T08:00:00.000Z', ...over }) as Quote;

describe('the clearing desk', () => {
  describe('an import, step by step', () => {
    it('asks the agent for its list first, then to check what was handed over', () => {
      expect(importDeskRow(imp(), undefined, 'Yukel')).toMatchObject({ waiting: 'you', step: 'publish_list', since: '2026-12-01T08:00:00.000Z', party: 'Yukel', place: 'Mombasa' });
      const handed = imp({ required: [line('tin', { documentId: 'doc_1', suppliedAt: '2026-12-03T08:00:00.000Z' }), line('invoice')] as never });
      expect(importDeskRow(handed, undefined, 'Yukel')).toMatchObject({ waiting: 'you', step: 'check_papers', count: 1, since: '2026-12-03T08:00:00.000Z' });
    });

    it('waits on the importer for what is missing or sent back, counting both', () => {
      const c = imp({ required: [line('tin', { documentId: 'doc_1', suppliedAt: '2026-12-03T08:00:00.000Z', rejectedAt: '2026-12-04T08:00:00.000Z' }), line('invoice')] as never });
      expect(importDeskRow(c, undefined, 'Yukel')).toMatchObject({ waiting: 'them', step: 'papers_missing', count: 2 });
    });

    it('then the fee: the agent quotes, the importer agrees; then customs', () => {
      const done = imp({ required: [line('tin', { documentId: 'doc_1', suppliedAt: '2026-12-03T08:00:00.000Z', acceptedAt: '2026-12-04T08:00:00.000Z' })] as never });
      expect(importDeskRow(done, undefined, 'Yukel')).toMatchObject({ waiting: 'you', step: 'quote_fee' });
      expect(importDeskRow(done, quote(), 'Yukel')).toMatchObject({ waiting: 'them', step: 'fee_agreement' });
      // 2026-12-11 — part 4: papers and fee done, the declaration is the agent's to lodge; lodged, customs' to release.
      expect(importDeskRow(done, quote({ agreedAt: '2026-12-05T08:00:00.000Z' }), 'Yukel')).toMatchObject({ waiting: 'you', step: 'declare', since: '2026-12-05T08:00:00.000Z' });
      const lodged = { ...done, steps: [{ key: 'declared', at: '2026-12-06T07:00:00.000Z', reference: 'E1', by: 'W', recordedAt: '2026-12-06T07:10:00.000Z' }] } as never;
      expect(importDeskRow(lodged, quote({ agreedAt: '2026-12-05T08:00:00.000Z' }), 'Yukel')).toMatchObject({ waiting: 'customs', step: 'awaiting_release', since: '2026-12-06T07:00:00.000Z' });
      const taken = { ...done, steps: [{ key: 'declared', at: '2026-12-06T07:00:00.000Z', reference: 'E1', by: 'W', recordedAt: '2026-12-06T07:10:00.000Z', withdrawn: { at: '2026-12-06T08:00:00.000Z', by: 'W', reason: 'wrong' } }] } as never;
      expect(importDeskRow(taken, quote({ agreedAt: '2026-12-05T08:00:00.000Z' }), 'Yukel')).toMatchObject({ waiting: 'you', step: 'declare' });
      const held = { ...done, customsHolds: [{ holdId: 'h1', kind: 'queue', at: '2026-12-06T08:00:00.000Z', recordedBy: AGENT, recordedAt: '2026-12-06T08:00:00.000Z', accounts: [{}] }] } as never;
      expect(importDeskRow(held, quote({ agreedAt: '2026-12-05T08:00:00.000Z' }), 'Yukel')).toMatchObject({ waiting: 'customs', step: 'held', since: '2026-12-06T08:00:00.000Z' });
    });

    it('puts a hold the importer recorded, and the agent has not answered, before everything else', () => {
      const c = imp({ customsHolds: [{ holdId: 'h1', kind: 'queue', at: '2026-12-06T08:00:00.000Z', recordedBy: 'ent_importer', recordedAt: '2026-12-06T09:00:00.000Z', accounts: [{}] }] } as never);
      expect(importDeskRow(c, undefined, 'Yukel')).toMatchObject({ waiting: 'you', step: 'answer_hold' });
      const answered = imp({ customsHolds: [{ holdId: 'h1', kind: 'queue', at: '2026-12-06T08:00:00.000Z', recordedBy: 'ent_importer', recordedAt: '2026-12-06T09:00:00.000Z', accounts: [{}, {}] }] } as never);
      expect(importDeskRow(answered, undefined, 'Yukel').step).toBe('publish_list');
    });

    it('is done once released', () => {
      expect(importDeskRow({ ...imp(), releasedAt: '2026-12-07T08:00:00.000Z' } as never, undefined, 'Yukel')).toMatchObject({ waiting: 'done', step: 'released' });
    });
  });

  describe('an export', () => {
    const exp = (papers: unknown[], over: Record<string, unknown> = {}): ExportConsignment =>
      ({ exportId: 'exp_1', code: 'EXP-001', exporterEntityId: 'ent_exporter', goodsDescription: 'Cut flowers', originCountry: 'KE', loadingPort: 'Mombasa', papers, agent: { entityId: AGENT, appointedAt: '2026-12-01T08:00:00.000Z', appointedBy: 'Wanjiru' }, ...over }) as ExportConsignment;

    it('asks the agent to check, then waits on the exporter, then asks for the export entry, then the fee', () => {
      expect(exportDeskRow(exp([{ key: 'commercial_invoice', suppliedAt: '2026-12-02T08:00:00.000Z' }, { key: 'export_entry' }]), undefined, 'Flora')).toMatchObject({ waiting: 'you', step: 'check_papers', count: 1 });
      expect(exportDeskRow(exp([{ key: 'commercial_invoice' }, { key: 'packing_list', optional: true }, { key: 'export_entry' }]), undefined, 'Flora')).toMatchObject({ waiting: 'them', step: 'papers_missing', count: 1 });
      const papersIn = [{ key: 'commercial_invoice', suppliedAt: '2026-12-02T08:00:00.000Z', acceptedAt: '2026-12-03T08:00:00.000Z' }];
      expect(exportDeskRow(exp([...papersIn, { key: 'export_entry' }]), undefined, 'Flora')).toMatchObject({ waiting: 'you', step: 'give_entry' });
      const entered = [...papersIn, { key: 'export_entry', suppliedAt: '2026-12-04T08:00:00.000Z', acceptedAt: '2026-12-04T08:00:00.000Z' }];
      expect(exportDeskRow(exp(entered), undefined, 'Flora')).toMatchObject({ waiting: 'you', step: 'quote_fee' });
      // 2026-12-11 (part 4): the fee agreed, the file waits on customs' release; released, on the exporter's box.
      const agreed = quote({ agreedAt: '2026-12-05T08:00:00.000Z' });
      // W3 — customs release goods it can examine: until the load to the port is posted, the move is the exporter's.
      expect(exportDeskRow(exp(entered), agreed, 'Flora')).toMatchObject({ waiting: 'them', step: 'to_port', since: '2026-12-05T08:00:00.000Z' });
      expect(exportDeskRow(exp(entered, { ladenFreightId: 'frt_9' }), agreed, 'Flora')).toMatchObject({ waiting: 'customs', step: 'awaiting_release', since: '2026-12-05T08:00:00.000Z' });
      const released = [{ key: 'released', at: '2026-12-05T12:00:00.000Z', by: 'Wanjiru', recordedAt: '2026-12-05T12:01:00.000Z' }];
      expect(exportDeskRow(exp(entered, { steps: released }), agreed, 'Flora')).toMatchObject({ waiting: 'them', step: 'to_port', since: '2026-12-05T12:00:00.000Z' });
      expect(exportDeskRow(exp(entered, { loaded: { at: '2026-12-06T08:00:00.000Z' } }), undefined, 'Flora')).toMatchObject({ waiting: 'done', step: 'loaded' });
    });

    it('asks the agent to answer a hold the exporter recorded, and waits on customs while one is open', () => {
      const papers = [
        { key: 'commercial_invoice', suppliedAt: '2026-12-02T08:00:00.000Z', acceptedAt: '2026-12-03T08:00:00.000Z' },
        { key: 'export_entry', suppliedAt: '2026-12-04T08:00:00.000Z', acceptedAt: '2026-12-04T08:00:00.000Z' },
      ];
      const hold = (recordedBy: string, accounts: number) => ({ holdId: 'hld_1', kind: 'physical_exam', at: '2026-12-05T10:00:00.000Z', recordedBy, recordedAt: '2026-12-05T10:05:00.000Z', accounts: Array.from({ length: accounts }, () => ({ by: 'x', at: '2026-12-05T10:05:00.000Z', stance: 'happened' })) });
      const agreed = quote({ agreedAt: '2026-12-05T08:00:00.000Z' });
      expect(exportDeskRow(exp(papers, { customsHolds: [hold('ent_exporter', 1)] }), agreed, 'Flora')).toMatchObject({ waiting: 'you', step: 'answer_hold', since: '2026-12-05T10:05:00.000Z' });
      expect(exportDeskRow(exp(papers, { customsHolds: [hold(AGENT, 1)] }), agreed, 'Flora')).toMatchObject({ waiting: 'customs', step: 'held', since: '2026-12-05T10:00:00.000Z' });
      expect(exportDeskRow(exp(papers, { ladenFreightId: 'frt_9', customsHolds: [{ ...hold(AGENT, 1), releasedAt: '2026-12-05T16:00:00.000Z' }] }), agreed, 'Flora')).toMatchObject({ waiting: 'customs', step: 'awaiting_release' });
    });
  });

  describe('parcels and countries', () => {
    const row = (step: string) => ({ parcelId: 'P-1', step, to: 'KE', carrier: 'Air Cargo Ltd', arrival: 'NBO', contents: 'Phone covers' }) as AbroadParcelRow;
    it('asks the agent to record customs on an arrived parcel, and waits on others otherwise', () => {
      expect(parcelDeskRow(row('customs'), '2026-12-02T08:00:00.000Z')).toMatchObject({ waiting: 'you', step: 'record_customs' });
      expect(parcelDeskRow(row('held'), '2026-12-02T08:00:00.000Z')).toMatchObject({ waiting: 'them', step: 'duty_unpaid' });
      expect(parcelDeskRow(row('coming'), '2026-12-02T08:00:00.000Z')).toMatchObject({ waiting: 'them', step: 'on_the_way' });
      expect(parcelDeskRow(row('given_up'), '2026-12-02T08:00:00.000Z')).toBeNull();
      expect(parcelDeskRow(row('to_hand'), '2026-12-02T08:00:00.000Z')).toBeNull();
    });
    it('asks the agent to accept a country it was named for', () => {
      expect(countryDeskRow({ country: 'KE', name: 'Kenya' }, '2026-12-01T08:00:00.000Z')).toMatchObject({ kind: 'country', id: 'KE', waiting: 'you', step: 'accept_country' });
    });
  });

  describe('in order', () => {
    const r = (code: string, waiting: DeskRow['waiting'], since: string): DeskRow => ({ kind: 'import', id: code, code, title: '', country: 'KE', waiting, step: 'publish_list', since });
    it('the agent’s own moves first, the longest waiting at the top; finished ones last and gone after a month', () => {
      const now = Date.parse('2026-12-11T08:00:00.000Z');
      const view = deskOf(
        [r('THEM', 'them', '2026-12-01'), r('YOU-NEW', 'you', '2026-12-10'), r('YOU-OLD', 'you', '2026-12-02'), r('CUSTOMS', 'customs', '2026-12-03'), r('DONE-OLD', 'done', '2026-10-01'), r('DONE', 'done', '2026-12-09'), null],
        now,
      );
      expect(view.rows.map((x) => x.code)).toEqual(['YOU-OLD', 'YOU-NEW', 'CUSTOMS', 'THEM', 'DONE']);
      expect(view.yours).toBe(2);
    });
  });
});
