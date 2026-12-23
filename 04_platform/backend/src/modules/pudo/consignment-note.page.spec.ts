import { consignmentNotePage } from './consignment-note.page';
import type { ConsignmentNote } from './consignment-note.types';

/**
 * THE NOTE ON ONE A4 PAGE (the owner, 2026-12-23: "An actual cmr fits on one page"). What fits is reckoned here, without a
 * browser; that the reckoning holds on paper was measured in one, over random notes, when it was made.
 */
describe('the consignment note as a page', () => {
  const at = '2026-12-23T08:10:00Z';
  const how = 'Confirmed electronically in the SeeBuyGet app';
  const note = (over: Partial<ConsignmentNote> = {}): ConsignmentNote => ({
    number: 'CMR-FRT-0427',
    kind: 'cmr',
    electronic: true,
    title: 'CMR — International consignment note',
    freightId: 'fr_1',
    code: 'FRT-0427',
    status: 'delivered',
    sender: { name: 'Example Sender', address: '1 Example Street, Leiden', country: 'Netherlands' },
    consignee: { name: 'Example Consignee', address: '8 Example Road, Sofia', country: 'Bulgaria' },
    delivery: { place: '8 Example Road, Sofia', country: 'Bulgaria', at },
    takingOver: { place: '1 Example Street, Leiden', country: 'Netherlands', at },
    documents: ['Commercial invoice INV-1', 'Packing list'],
    goods: { description: 'Garden furniture', nature: 'GEN', natureWords: 'General goods', cargoClass: 'P4', packaging: 'pallet', packages: 6, grossKg: 1840, volumeM3: 9.6, dangerous: false, fragile: false },
    instructions: ['Deliver between 08:00 and 16:00'],
    carriage: { amount: 1450, currency: 'EUR', paidBy: 'sender', note: 'Carriage charges paid by the sender through SeeBuyGet.' },
    carrier: { name: 'Example Carrier', address: '1 Example Quay, Rotterdam', country: 'Netherlands', driverName: 'A. Driver', plate: 'XX-00-YY' },
    reservations: ['One pallet with torn wrapping'],
    established: { place: 'Leiden', at },
    confirmations: { sender: { by: 'J. Sender', at, how }, carrier: { by: 'A. Driver', at, how }, consignee: { by: 'P. Consignee', at, how } },
    attempts: [],
    ...over,
  });
  const many = (n: number, what: string) => Array.from({ length: n }, (_, i) => `${what} number ${i + 1}. as one sentence of ordinary length`);
  /** The first page and, where there is one, the second. */
  const pages = (html: string) => html.split('<div class="sheet second">');
  /** One box of the form, from its heading to the next one's. */
  const box = (page: string, label: string) => page.slice(page.indexOf(label)).split('<div class="box__h">')[0];

  it('an ordinary load is one page in the larger type, with each of the 24 boxes once', () => {
    const html = consignmentNotePage(note());
    expect(html).toContain('@page { size: A4;');
    expect(pages(html)).toHaveLength(1);
    expect(html).toContain('body { --type: 9pt; }');
    expect(html).not.toContain('page 2');
    for (let no = 1; no <= 24; no += 1) expect({ no, times: html.split(`<span class="no">${no}</span>`).length - 1 }).toEqual({ no, times: 1 });
  });

  it('the goods stand in the columns of the form: marks, packages, packing, nature, weight, volume', () => {
    const html = consignmentNotePage(note({ goods: { ...note().goods, marks: ['SSCC 1', 'SSCC 2'], fragile: true, temperatureBand: '2 to 8 °C' } }));
    const cells = [...html.matchAll(/<td>(.*?)<\/td>/g)].map((m) => m[1]);
    expect(cells).toEqual(['SSCC 1<br>SSCC 2', '6', 'pallet', '<b>Garden furniture</b><br>General goods<br>2 to 8 °C<br><i>Fragile</i>', '<span class="empty">—</span>', '1840 kg', '9.6 m³']);
    // More marks than the column holds run across the page under it.
    const lots = consignmentNotePage(note({ goods: { ...note().goods, marks: ['A1', 'A2', 'A3', 'A4', 'A5'] } }));
    expect(lots).toContain('<td>5 marks, listed below</td>');
    expect(box(lots, 'Marks and numbers of the packages')).toContain('<div>A1 · A2 · A3 · A4</div><div>A5</div>');
  });

  it('a note with more to say is set smaller before anything leaves the page', () => {
    const html = consignmentNotePage(note({ documents: many(8, 'Paper'), instructions: many(9, 'Instruction'), reservations: many(6, 'Reservation') }));
    expect(html).toContain('body { --type: 8pt; }');
    expect(pages(html)).toHaveLength(1);
  });

  it('Amharic takes more room than it has letters, and is reckoned so', () => {
    const size = (word: string) => consignmentNotePage(note({ instructions: Array.from({ length: 9 }, () => word.repeat(100)) })).match(/--type: (\d)pt/)?.[1];
    expect(size('a')).toBe('9');
    expect(size('ዕ')).toBe('8');
  });

  it('what a page cannot hold goes to a second, under its own box, whole and once, and the box says so', () => {
    const lists = { documents: many(20, 'Paper'), instructions: many(20, 'Instruction'), reservations: many(20, 'Reservation'), seals: many(20, 'Seal'), agreements: many(8, 'Agreement') };
    const html = consignmentNotePage(note(lists));
    const [first, second] = pages(html);
    expect(second).toContain('CMR-FRT-0427');
    expect(first).toContain('Continued on page 2');
    for (const line of Object.values(lists).flat()) expect(html.split(`<div>${line}</div>`)).toHaveLength(2);
    for (const [label, what] of [['Documents attached', 'Paper'], ['Sender’s instructions', 'Instruction'], ['Carrier’s reservations and observations', 'Reservation']]) {
      // The first of them stays, so no box of the form is found empty; the order is kept across the two.
      expect(box(first, label)).toContain(`${what} number 1.`);
      expect(box(first, label)).toContain('More of this box is on page 2');
      expect(box(second, label)).toContain(`${what} number 20.`);
      expect(box(second, label)).not.toContain(`${what} number 1.`);
      const inOrder = (page: string) => [...box(page, label).matchAll(/ number (\d+)\./g)].map((m) => Number(m[1]));
      expect([...inOrder(first), ...inOrder(second)]).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
      // The boxes give up lines in turn: none is left with one line while its neighbour keeps ten.
      expect(inOrder(first).length).toBeGreaterThan(1);
    }
    // A box that lost nothing says nothing.
    expect(box(first, 'To be paid by')).not.toContain('page 2');
  });

  it('who signed, and what the consignee found, never leave the first page', () => {
    const found = 'Received with reservations: 3 packages short';
    const [first, second] = pages(
      consignmentNotePage(
        note({
          instructions: many(40, 'Instruction'),
          confirmations: { ...note().confirmations, consignee: { by: 'P. Consignee', at, how, reservations: found, remarks: `Receiver’s remarks: ${'the bags were split at the seam. '.repeat(20)}` } },
          claim: { line: 'Claim by the receiver', decision: 'Decided: upheld' },
        }),
      ),
    );
    const signed = box(first, 'Goods received — signature and stamp of the consignee');
    expect(signed).toContain('P. Consignee');
    expect(signed).toContain(found);
    expect(box(first, 'Signature and stamp of the carrier')).toContain('A. Driver');
    expect(second).toContain('the bags were split at the seam');
  });

  it('nor do they where they are the tallest thing on the page; and a box is never emptied, however long its one line', () => {
    const long = `Received with reservations: ${'three packages short and two of them damaged at the corner. '.repeat(9)}`;
    const found = pages(consignmentNotePage(note({ sender: { name: 'Example Sender', address: 'Building 4, second gate, '.repeat(60) }, confirmations: { ...note().confirmations, consignee: { by: 'P. Consignee', at, how, reservations: long } } })))[0];
    expect(box(found, 'Goods received — signature and stamp of the consignee')).toContain(long);
    const only = 'One long instruction of the sender, written as a single line. '.repeat(20);
    expect(box(pages(consignmentNotePage(note({ instructions: [only], reservations: many(40, 'Reservation') })))[0], 'Sender’s instructions')).toContain(only);
  });

  it('seals and positions have a box only where there are any', () => {
    expect(consignmentNotePage(note())).not.toContain('Seals on the load');
    expect(consignmentNotePage(note({ seals: ['SN 1, closed by the sender'] }))).toContain('<div class="box__h">Seals on the load — their numbers and what became of each</div>');
  });

  it('nothing a person typed is printed unescaped, on either page', () => {
    const html = consignmentNotePage(note({ instructions: [...many(60, 'Instruction'), '<script>x</script>'], goods: { ...note().goods, description: '<img src=x>', marks: ['<b>1</b>'] }, carrier: { name: 'A & <i>B</i>' } }));
    expect(pages(html)[1]).toContain('&lt;script&gt;x&lt;/script&gt;');
    for (const raw of ['<script>x', '<img src=x>', '<b>1</b>', '<i>B</i>']) expect(html).not.toContain(raw);
  });
});
