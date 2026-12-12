import { QuoteService } from './quote.service';
import { pdfDataUrl } from '../../foundation/entity/company.test-util';

/**
 * QUOTATIONS FOR ANYONE — the user, 2026-10-04: "we do handle quotations for anyone. Like proforma invoices are common
 * so we have a field for it, but the user needs to confirm open/paid."
 *
 * What must hold: only the two parties touch it, a confirmed payment does not quietly change its figure, and every
 * turn keeps the name of who said so.
 */
describe('a quotation', () => {
  const carrier = { name: 'Kilima Freight', did: 'did:glos:kilima' };
  const shipper = { name: 'Abebe Import PLC', entityId: 'biz-et-abebe', did: 'did:glos:abebe-biz' };
  const stranger = { name: 'Somebody', did: 'did:glos:stranger' };
  const make = (svc: QuoteService, over: Partial<{ agreed: boolean }> = {}) =>
    svc.quote({ subject: { kind: 'freight', id: 'frt_1', code: 'FRT-001' }, issuer: carrier, payer: { name: shipper.name, entityId: shipper.entityId, did: shipper.did }, amount: 18000, currency: 'etb', reference: 'Q-77', ...over }, 'Abebe Kebede');

  it('is a record: an amount, a currency, a reference, open until a party says it is paid', () => {
    const q = make(new QuoteService());
    expect(q).toMatchObject({ amount: 18000, currency: 'ETB', reference: 'Q-77', status: 'open' });
    expect(q.history).toEqual([expect.objectContaining({ what: 'quoted', by: 'Abebe Kebede' })]);
  });

  it('refuses an amount of nothing and a currency that is not three letters', () => {
    const svc = new QuoteService();
    expect(() => svc.quote({ subject: { kind: 'freight', id: 'x' }, issuer: carrier, payer: shipper, amount: 0, currency: 'ETB' }, 'A')).toThrow(/above zero/);
    expect(() => svc.quote({ subject: { kind: 'freight', id: 'x' }, issuer: carrier, payer: shipper, amount: 5, currency: 'birr' }, 'A')).toThrow(/three letters/);
  });

  it('is confirmed paid by either party, by name — never by somebody who is neither', () => {
    const svc = new QuoteService();
    const q = make(svc);
    expect(() => svc.setStatus(q.quoteId, 'paid', stranger)).toThrow(/No such quotation/);
    // A person in the business acts as the business, recognised by its entityId whatever DID they carry.
    const paid = svc.setStatus(q.quoteId, 'paid', { name: 'Selam', entityId: shipper.entityId }, 'TELEBIRR-551');
    expect(paid).toMatchObject({ status: 'paid', paidBy: 'Selam', paidReference: 'TELEBIRR-551' });
    expect(() => svc.setStatus(q.quoteId, 'paid', carrier)).toThrow(/Already confirmed paid by Selam/);
    const open = svc.setStatus(q.quoteId, 'open', carrier);
    expect(open.paidAt).toBeUndefined();
    expect(open.history.map((h) => `${h.what}:${h.by}`)).toEqual(['quoted:Abebe Kebede', 'paid:Selam', 'open:Kilima Freight']);
  });

  // 2026-12-08 — the staff-names sweep, family D, group 2: staff standing in for a party are marked where they sign, and a party
  // refused because staff already confirmed it paid is told "SeeBuyGet staff", never a name of staff (import-shown.ts).
  it('marks what SeeBuyGet staff did for a party, and names no member of staff to a party it refuses', () => {
    const svc = new QuoteService();
    const q = svc.quote({ subject: { kind: 'import', id: 'imp_1' }, issuer: carrier, payer: { name: shipper.name, entityId: shipper.entityId }, amount: 5, currency: 'ETB' }, { name: 'Ops One', byStaff: true });
    expect(q).toMatchObject({ createdBy: 'Ops One', createdByStaff: true });
    expect(q.history[0]).toMatchObject({ by: 'Ops One', byStaff: true });
    const paid = svc.setStatus(q.quoteId, 'paid', { name: 'Ops Two', byStaff: true, entityId: shipper.entityId });
    expect(paid).toMatchObject({ paidBy: 'Ops Two', paidByStaff: true });
    expect(() => svc.setStatus(q.quoteId, 'paid', carrier)).toThrow(/Already confirmed paid by SeeBuyGet staff/);
    // Staff, asking again, read who of them did.
    expect(() => svc.setStatus(q.quoteId, 'paid', { name: 'Ops One', byStaff: true, entityId: shipper.entityId })).toThrow(/Already confirmed paid by Ops Two/);
    // A party signing over it clears the mark: its own person is named.
    svc.setStatus(q.quoteId, 'open', carrier);
    const again = svc.setStatus(q.quoteId, 'paid', { name: 'Selam', entityId: shipper.entityId });
    expect(again.paidBy).toBe('Selam');
    expect(again.paidByStaff).toBeUndefined();
  });

  it('will not change a figure somebody confirmed paid until it is set back to open', () => {
    const svc = new QuoteService();
    const q = make(svc);
    svc.setStatus(q.quoteId, 'paid', carrier);
    expect(() => make(svc)).toThrow(/set it back to open/);
    svc.setStatus(q.quoteId, 'open', carrier);
    expect(svc.quote({ subject: { kind: 'freight', id: 'frt_1' }, issuer: carrier, payer: shipper, amount: 19000, currency: 'ETB' }, 'Abebe Kebede').amount).toBe(19000);
  });

  it('is agreed by the payer alone', () => {
    const svc = new QuoteService();
    const q = make(svc);
    expect(() => svc.agree(q.quoteId, carrier)).toThrow(/Only Abebe Import PLC can agree/);
    expect(svc.agree(q.quoteId, { name: 'Selam', entityId: shipper.entityId }).agreedBy).toBe('Selam');
  });

  it('keeps the proforma as handed over, fingerprinted, for the two parties alone', () => {
    const svc = new QuoteService();
    const q = make(svc);
    const dataUrl = pdfDataUrl('proforma');
    expect(() => svc.attachProforma(q.quoteId, stranger, { dataUrl })).toThrow(/No such quotation/);
    const withFile = svc.attachProforma(q.quoteId, carrier, { dataUrl, fileName: 'PF-77.pdf' });
    expect(withFile.proforma).toMatchObject({ fileName: 'PF-77.pdf', contentType: 'application/pdf', addedBy: 'Kilima Freight' });
    const file = svc.proformaFile(q.quoteId, { name: 'Selam', entityId: shipper.entityId });
    expect(file.bytes.toString()).toContain('proforma');
    expect(file.fingerprint).toBe(withFile.proforma!.fingerprint);
    expect(() => svc.proformaFile(q.quoteId, stranger)).toThrow(/No proforma/);
    expect(() => svc.attachProforma(q.quoteId, carrier, { dataUrl: 'data:text/plain;base64,aGk=' })).toThrow();
  });
});

/**
 * 2026-12-11 — LINE BY LINE (the clearing-agent plan, part 5, D5): the agent's own fee apart from what it pays out, the
 * figure their sum; each line may carry its official receipt, given by either party at any time, never required.
 */
describe('an itemised quotation', () => {
  const agent = { name: 'Wanjiru Clearing', entityId: 'ent_agent' };
  const importer = { name: 'Yukel Trading', entityId: 'ent_importer' };
  const stranger = { name: 'Somebody', did: 'did:glos:stranger' };
  const itemised = (svc: QuoteService, lines: Array<{ lineId?: string; kind: string; label?: string; amount: number }>, amount?: number) =>
    svc.quote({ subject: { kind: 'import', id: 'imp_1@ent_agent@2026-12-01', code: 'IMP-001' }, issuer: agent, payer: importer, amount, lines, currency: 'KES' }, 'Wanjiru');

  it('sums its lines into the figure, whatever figure was typed beside them', () => {
    const svc = new QuoteService();
    const q = itemised(svc, [{ kind: 'agent_fee', amount: 150.1 }, { kind: 'duty_tax', amount: 1200.2 }, { kind: 'levy', label: 'IDF', amount: 35 }], 99);
    expect(q.amount).toBe(1385.3);
    expect(q.lines!.map((l) => [l.kind, l.label, l.amount])).toEqual([
      ['agent_fee', undefined, 150.1],
      ['duty_tax', undefined, 1200.2],
      ['levy', 'IDF', 35],
    ]);
    expect(new Set(q.lines!.map((l) => l.lineId)).size).toBe(3);
  });

  it('refuses a kind it does not know, a line of nothing, and "another cost" without its name', () => {
    const svc = new QuoteService();
    expect(() => itemised(svc, [{ kind: 'bribe', amount: 5 }])).toThrow(/not a kind of cost/);
    expect(() => itemised(svc, [{ kind: 'agent_fee', amount: 0 }])).toThrow(/above zero/);
    expect(() => itemised(svc, [{ kind: 'other', label: '  ', amount: 5 }])).toThrow(/Say what this other cost is/);
  });

  it('takes a receipt from either party, paid or not — a number, a file, or both; never from somebody who is neither', () => {
    const svc = new QuoteService();
    const q = itemised(svc, [{ kind: 'agent_fee', amount: 100 }, { kind: 'duty_tax', amount: 1200 }]);
    const duty = q.lines![1].lineId;
    expect(() => svc.attachReceipt(q.quoteId, duty, stranger, { reference: 'X' })).toThrow(/No such quotation/);
    expect(() => svc.attachReceipt(q.quoteId, 'lin_nope', agent, { reference: 'X' })).toThrow(/no such line/i);
    expect(() => svc.attachReceipt(q.quoteId, duty, agent, { reference: '  ' })).toThrow(/number, its file, or both/);
    svc.setStatus(q.quoteId, 'paid', importer, 'MPESA-1');
    // Paid first, receipt after: the usual order.
    const withNo = svc.attachReceipt(q.quoteId, duty, agent, { reference: 'KRA-55' });
    expect(withNo.lines![1].receipt).toMatchObject({ reference: 'KRA-55', addedBy: 'Wanjiru Clearing' });
    // A file given later keeps the number given before.
    const withFile = svc.attachReceipt(q.quoteId, duty, importer, { dataUrl: pdfDataUrl('duty receipt'), fileName: 'KRA-55.pdf' });
    expect(withFile.lines![1].receipt).toMatchObject({ reference: 'KRA-55', fileName: 'KRA-55.pdf', contentType: 'application/pdf', addedBy: 'Yukel Trading' });
    // And a number given later keeps the file.
    const again = svc.attachReceipt(q.quoteId, duty, agent, { reference: 'KRA-55A' });
    expect(again.lines![1].receipt).toMatchObject({ reference: 'KRA-55A', fileName: 'KRA-55.pdf' });
    expect(svc.receiptFile(q.quoteId, duty, importer).bytes.toString()).toContain('duty receipt');
    expect(() => svc.receiptFile(q.quoteId, duty, stranger)).toThrow(/No receipt file/);
    expect(() => svc.receiptFile(q.quoteId, q.lines![0].lineId, agent)).toThrow(/No receipt file/);
    expect(again.history.filter((h) => h.what === 'receipt')).toHaveLength(3);
  });

  it('keeps a receipted line through a re-quote by its id, and refuses to drop it', () => {
    const svc = new QuoteService();
    const q = itemised(svc, [{ kind: 'agent_fee', amount: 100 }, { kind: 'port_storage', label: 'KPA storage', amount: 300 }]);
    const [fee, storage] = q.lines!;
    svc.attachReceipt(q.quoteId, storage.lineId, agent, { reference: 'KPA-9' });
    const requoted = itemised(svc, [{ lineId: fee.lineId, kind: 'agent_fee', amount: 120 }, { lineId: storage.lineId, kind: 'port_storage', label: 'KPA storage, 6 days', amount: 450 }, { kind: 'permit', amount: 20 }]);
    expect(requoted.amount).toBe(590);
    expect(requoted.lines![1]).toMatchObject({ lineId: storage.lineId, amount: 450, receipt: { reference: 'KPA-9' } });
    expect(() => itemised(svc, [{ lineId: fee.lineId, kind: 'agent_fee', amount: 120 }])).toThrow(/stays on the quotation/);
    // Nor by going back to one figure.
    expect(() => svc.quote({ subject: { kind: 'import', id: 'imp_1@ent_agent@2026-12-01' }, issuer: agent, payer: importer, amount: 500, currency: 'KES' }, 'Wanjiru')).toThrow(/stays on the quotation/);
    // A line id given twice keeps its receipt once; the second is a new line.
    const twice = itemised(svc, [{ lineId: storage.lineId, kind: 'port_storage', amount: 450 }, { lineId: storage.lineId, kind: 'port_storage', amount: 10 }]);
    expect(twice.lines![0].receipt).toBeDefined();
    expect(twice.lines![1].receipt).toBeUndefined();
    expect(twice.lines![1].lineId).not.toBe(storage.lineId);
  });

  it('without a receipted line, goes back to one figure and forgets its lines', () => {
    const svc = new QuoteService();
    itemised(svc, [{ kind: 'agent_fee', amount: 100 }]);
    const one = svc.quote({ subject: { kind: 'import', id: 'imp_1@ent_agent@2026-12-01' }, issuer: agent, payer: importer, amount: 500, currency: 'KES' }, 'Wanjiru');
    expect(one.amount).toBe(500);
    expect(one.lines).toBeUndefined();
  });
});

/** 2026-12-11 (R2) — the amount printed on a line's receipt: kept beside the line's own, never compared for anybody. */
describe('the amount on a receipt', () => {
  const agent = { name: 'Wanjiru Clearing', entityId: 'ent_agent' };
  const importer = { name: 'Yukel Trading', entityId: 'ent_importer' };
  const dutyLine = () => {
    const svc = new QuoteService();
    const q = svc.quote({ subject: { kind: 'import', id: 'imp_1@ent_agent@2026-12-01', code: 'IMP-001' }, issuer: agent, payer: importer, lines: [{ kind: 'agent_fee', amount: 100 }, { kind: 'duty_tax', amount: 1200 }], currency: 'KES' }, 'Wanjiru');
    return { svc, q, duty: q.lines![1].lineId };
  };

  it('keeps the amount given with a number or a file, and a later number keeps it', () => {
    const { svc, q, duty } = dutyLine();
    svc.attachReceipt(q.quoteId, duty, agent, { reference: 'KRA-1', amount: 1150.456 });
    expect(svc.get(q.quoteId).lines![1].receipt).toMatchObject({ reference: 'KRA-1', amount: 1150.46 });
    svc.attachReceipt(q.quoteId, duty, importer, { reference: 'KRA-1B' });
    expect(svc.get(q.quoteId).lines![1].receipt).toMatchObject({ reference: 'KRA-1B', amount: 1150.46 });
    expect(svc.get(q.quoteId).history.at(-2)!.note).toBe('duty_tax: KRA-1 (KES 1150.46)');
  });

  it('takes an amount alone only for a receipt already given, and never nothing or less', () => {
    const { svc, q, duty } = dutyLine();
    expect(() => svc.attachReceipt(q.quoteId, duty, agent, { amount: 1200 })).toThrow(/number, its file, or both/);
    expect(() => svc.attachReceipt(q.quoteId, duty, agent, { reference: 'KRA-2', amount: 0 })).toThrow(/more than nothing/);
    svc.attachReceipt(q.quoteId, duty, agent, { reference: 'KRA-2' });
    svc.attachReceipt(q.quoteId, duty, importer, { amount: 1199 });
    expect(svc.get(q.quoteId).lines![1].receipt).toMatchObject({ reference: 'KRA-2', amount: 1199 });
  });
});
