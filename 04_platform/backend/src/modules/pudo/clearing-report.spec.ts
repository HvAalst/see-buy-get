import { createHash } from 'crypto';
import { ClearingReportService, evidenceReader } from './clearing-report.service';

/**
 * 2026-12-11 — "I WAS ASKED FOR A PAYMENT WITH NO RECEIPT", REPORTED PRIVATELY (the clearing-agent plan, part 6; D6: seen by
 * staff only). The other party to the file answers beside it where it is about them; nobody else ever reads it.
 */
describe('a payment asked for without a receipt, reported', () => {
  const T0 = Date.UTC(2026, 11, 11, 9);
  const companies: Record<string, { entityId: string; did: string; name: string }> = {
    ent_trader: { entityId: 'ent_trader', did: 'did:biz:trader', name: 'Yukel Trading' },
    ent_agent: { entityId: 'ent_agent', did: 'did:biz:agent', name: 'Wanjiru Clearing' },
    ent_other: { entityId: 'ent_other', did: 'did:biz:other', name: 'Somebody Else' },
  };
  const files: Record<string, { code: string; country: string; traderEntityId: string; agentEntityId?: string; link: string }> = {
    imp_1: { code: 'IMP-001', country: 'KE', traderEntityId: 'ent_trader', agentEntityId: 'ent_agent', link: '/business/?import=imp_1' },
    imp_2: { code: 'IMP-002', country: 'KE', traderEntityId: 'ent_trader', link: '/business/?import=imp_2' },
  };
  const build = () => {
    const told: Array<{ did: string; title: string; link: string; tag: string }> = [];
    const svc = new ClearingReportService(
      { find: (id: string) => companies[id] } as never,
      { reportFileOf: (id: string) => files[id] } as never,
      { reportFileOf: () => undefined } as never,
      { notify: async (did: string, n: { title: string; link: string; tag: string }) => void told.push({ did, title: n.title, link: n.link, tag: n.tag }) } as never,
    );
    return { svc, told };
  };
  const trader = { entityId: 'ent_trader', name: 'Amani' };
  const agent = { entityId: 'ent_agent', name: 'Wanjiru' };
  const report = { fileKind: 'import' as const, fileId: 'imp_1', askedOn: '2026-12-10', amount: 5000, currency: 'kes', paid: false, words: 'Asked for 5,000 to move the container out today, no receipt.' };

  it('keeps a trader’s report about its agent on the file, tells the agent, and lets it answer once', () => {
    const { svc, told } = build();
    const r = svc.make({ ...report, about: 'other_party' }, trader, T0);
    expect(r).toMatchObject({ fileCode: 'IMP-001', country: 'KE', reporterSide: 'trader', aboutEntityId: 'ent_agent', amount: 5000, currency: 'KES', paid: false, madeBy: 'Amani' });
    expect(told).toEqual([expect.objectContaining({ did: 'did:biz:agent', title: 'IMP-001: a report about a payment', link: '/business/?import=imp_1' })]);
    // The trader reads its own, with who of its people made it; the agent reads it, may answer, and is not told who.
    expect(svc.viewsFor('ent_trader')[0]).toMatchObject({ mine: true, answerable: false, madeBy: 'Amani' });
    const theirs = svc.viewsFor('ent_agent', { fileKind: 'import', fileId: 'imp_1' })[0];
    expect(theirs).toMatchObject({ mine: false, answerable: true });
    expect(theirs.madeBy).toBeUndefined();
    expect(() => svc.answer(r.reportId, { words: 'Not us' }, trader)).toThrow(/Only the company the report is about answers it/);
    svc.answer(r.reportId, { words: 'That was the port’s storage charge, receipted.', reference: 'KPA-77' }, agent, T0 + 1000);
    expect(told[1]).toMatchObject({ did: 'did:biz:trader', title: 'IMP-001: your report was answered' });
    expect(() => svc.answer(r.reportId, { words: 'Again' }, agent)).toThrow(/answered already/);
    expect(svc.viewsFor('ent_trader')[0].answer).toMatchObject({ words: 'That was the port’s storage charge, receipted.', reference: 'KPA-77', by: 'Wanjiru' });
    // Nobody else reads it.
    expect(svc.viewsFor('ent_other')).toEqual([]);
  });

  it('tells nobody on the file of a report about an official, and the agent never sees it', () => {
    const { svc, told } = build();
    svc.make({ ...report, about: 'official' }, agent, T0);
    expect(told).toEqual([]);
    expect(svc.viewsFor('ent_trader')).toEqual([]);
    expect(svc.viewsFor('ent_agent')[0]).toMatchObject({ mine: true, reporterSide: 'agent', about: 'official', answerable: false });
  });

  it('refuses a stranger, a file with no other party, a day not come, an amount without its currency, and no words', () => {
    const { svc } = build();
    expect(() => svc.make({ ...report, about: 'official' }, { entityId: 'ent_other', name: 'X' }, T0)).toThrow(/no such import or export of yours/);
    expect(() => svc.make({ ...report, fileId: 'imp_9', about: 'official' }, trader, T0)).toThrow(/no such import or export of yours/);
    expect(() => svc.make({ ...report, fileId: 'imp_2', about: 'other_party' }, trader, T0)).toThrow(/no other party yet/);
    expect(() => svc.make({ ...report, about: 'official', askedOn: '2026-12-25' }, trader, T0)).toThrow(/has not come yet/);
    expect(() => svc.make({ ...report, about: 'official', askedOn: '10/12/2026' }, trader, T0)).toThrow(/Give the day/);
    expect(() => svc.make({ ...report, about: 'official', currency: undefined }, trader, T0)).toThrow(/currency/);
    expect(() => svc.make({ ...report, about: 'official', words: '   ' }, trader, T0)).toThrow(/Say what happened/);
    // Without an amount, none is asked for its currency either.
    expect(svc.make({ fileKind: 'import', fileId: 'imp_2', about: 'official', askedOn: '2026-12-10', words: 'Asked, I refused.' }, trader, T0).amount).toBeUndefined();
  });

  it('keeps a file with it, opened by the company that reported and by staff — never by the company it is about (W3)', () => {
    const { svc } = build();
    const bytes = Buffer.from('%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF');
    const dataUrl = `data:application/pdf;base64,${bytes.toString('base64')}`;
    const r = svc.make({ ...report, about: 'other_party', dataUrl, fileName: 'message.pdf' }, trader, T0);
    expect(r.evidence).toEqual({ fileName: 'message.pdf', contentType: 'application/pdf', size: bytes.length, fingerprint: createHash('sha256').update(bytes).digest('hex') });
    // The reporter sees it named on its own report; the agent it is about reads the words, never the file.
    expect(svc.viewsFor('ent_trader')[0].evidence).toMatchObject({ fileName: 'message.pdf' });
    expect(svc.viewsFor('ent_agent')[0].evidence).toBeUndefined();
    expect(svc.evidenceOf(r.reportId, 'ent_trader', false).bytes.equals(bytes)).toBe(true);
    expect(svc.evidenceOf(r.reportId, undefined, true).fileName).toBe('message.pdf');
    expect(() => svc.evidenceOf(r.reportId, 'ent_agent', false)).toThrow(/no such report/i);
    expect(() => svc.evidenceOf(r.reportId, 'ent_other', false)).toThrow(/no such report/i);
    expect(evidenceReader({ reporterEntityId: 'ent_trader' } as never, undefined, false)).toBe(false);
    // A report with no file says so; a file that is not what it claims refuses the whole report, and nothing is kept.
    const plain = svc.make({ ...report, about: 'official' }, trader, T0);
    expect(() => svc.evidenceOf(plain.reportId, 'ent_trader', false)).toThrow(/carries no file/);
    const before = svc.viewsFor('ent_trader').length;
    expect(() => svc.make({ ...report, about: 'official', dataUrl: `data:application/pdf;base64,${Buffer.from('not a pdf').toString('base64')}` }, trader, T0)).toThrow();
    expect(svc.viewsFor('ent_trader')).toHaveLength(before);
    // A file sent with no name is named after the file's code.
    expect(svc.make({ ...report, about: 'official', dataUrl }, trader, T0).evidence?.fileName).toBe('report-IMP-001');
  });

  it('is taken back by the one who made it alone, and then waits on nobody; staff notes and countries follow it', () => {
    const { svc } = build();
    const a = svc.make({ ...report, about: 'other_party' }, trader, T0);
    const b = svc.make({ ...report, about: 'official' }, trader, T0 + 1);
    expect(svc.staffWaiting().map((w) => w.reportId).sort()).toEqual([a.reportId, b.reportId].sort());
    expect(() => svc.withdraw(a.reportId, agent)).toThrow(/Only the company that made the report takes it back/);
    svc.withdraw(a.reportId, trader, T0 + 2);
    expect(() => svc.answer(a.reportId, { words: 'Late' }, agent)).toThrow(/taken back/);
    expect(svc.viewsFor('ent_agent')[0]).toMatchObject({ answerable: false, withdrawnAt: expect.any(String) });
    svc.note(b.reportId, 'Passed to the authority’s integrity line.', { name: 'Brian (staff)' }, T0 + 3);
    expect(svc.staffWaiting()).toEqual([]);
    const rows = svc.staffList();
    expect(rows.map((r) => [r.reportId, r.open])).toEqual([
      [b.reportId, false],
      [a.reportId, false],
    ]);
    expect(rows[1]).toMatchObject({ reporterName: 'Yukel Trading', aboutName: 'Wanjiru Clearing' });
    // Staff's notes never reach either company.
    expect(JSON.stringify(svc.viewsFor('ent_trader'))).not.toContain('integrity line');
    expect(svc.countriesOf(a.reportId)).toEqual(['KE']);
    expect(svc.countriesOf('rep_none')).toBeNull();
  });
});
