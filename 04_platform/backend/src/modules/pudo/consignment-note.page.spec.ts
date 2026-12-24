import { consignmentNotePage, useNoteWords } from './consignment-note.page';
import type { ConsignmentNote } from './consignment-note.types';
import { NOTICE_EN, NOTICE_TRANSLATIONS, type NoticeKey } from './notice-words/catalog';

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
    expect(html).toContain('.sheet { --type: 9pt; }');
    expect(html).not.toContain('page 2');
    for (let no = 1; no <= 24; no += 1) expect({ no, times: html.split(`<span class="no">${no}</span>`).length - 1 }).toEqual({ no, times: 1 });
  });

  it('the goods stand in the columns of the form: marks, packages, packing, nature, weight, volume', () => {
    const html = consignmentNotePage(note({ goods: { ...note().goods, marks: ['SSCC 1', 'SSCC 2'], fragile: true, temperatureBand: '2 to 8 °C' } }));
    const cells = [...html.matchAll(/<div class="cell"><div class="box__h">.*?<\/div><div>(.*?)<\/div><\/div>/g)].map((m) => m[1]);
    expect(cells).toEqual(['SSCC 1<br>SSCC 2', '6', 'pallet', '<b>Garden furniture</b><br>General goods<br>2 to 8 °C<br><i>Fragile</i>', '<span class="empty">—</span>', '1840 kg', '9.6 m³']);
    // More marks than the column holds run across the page under it.
    const lots = consignmentNotePage(note({ goods: { ...note().goods, marks: ['A1', 'A2', 'A3', 'A4', 'A5'] } }));
    expect(lots).toContain('<div>5 marks, listed below</div>');
    expect(lots.slice(lots.lastIndexOf('Marks and numbers')).split('<div class="box__h">')[0]).toContain('<div>A1 · A2 · A3 · A4</div><div>A5</div>');
  });

  // 2026-12-24 — one consignment, packages of different kinds (packing.ts).
  it('packages of different kinds stand line by line, and together under them', () => {
    const lines = [
      { count: 2, kind: 'Euro pallet', kg: 480, m3: 2.78 },
      { count: 1, kind: 'Roll cage', kg: 160, m3: 1.01 },
    ];
    const cells = (over: Partial<ConsignmentNote['goods']>) => [...consignmentNotePage(note({ goods: { ...note().goods, grossKg: 640, packages: 3, volumeM3: 3.79, ...over } })).matchAll(/<div class="cell"><div class="box__h">.*?<\/div><div>(.*?)<\/div><\/div>/g)].map((m) => m[1]);
    const [, count, kind, , , kg, m3] = cells({ lines });
    expect([count, kind, kg, m3]).toEqual(['2<br>1<br><b>3 together</b>', 'Euro pallet<br>Roll cage', '480 kg<br>160 kg<br><b>640 kg</b>', '2.78 m³<br>1.01 m³<br><b>3.79 m³</b>']);
    // One nobody measured: the space of the others is not the load's.
    expect(cells({ lines: [lines[0], { ...lines[1], m3: undefined }], volumeM3: undefined })[6]).toBe('<span class="empty">—</span>');
    // One kind of package: its word, in place of the way it is handled.
    expect(cells({ lines: [{ count: 3, kind: 'Euro pallet', kg: 640 }] }).slice(1, 3)).toEqual(['3', 'Euro pallet']);
    // More kinds than the boxes hold: the packing list says which.
    const seven = cells({ lines: Array.from({ length: 7 }, (_, i) => ({ count: 1, kind: 'Box', kg: i + 1 })), packages: 7 });
    expect(seven.slice(1, 3)).toEqual(['7', 'Mixed: see the packing list']);
  });

  it('a note with more to say is set smaller before anything leaves the page', () => {
    const html = consignmentNotePage(note({ documents: many(8, 'Paper'), instructions: many(9, 'Instruction'), reservations: many(6, 'Reservation') }));
    expect(html).toContain('.sheet { --type: 8pt; }');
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
    expect(consignmentNotePage(note({ seals: ['SN 1, closed by the sender'] }))).toContain('<div class="box__h">Seals on the load — their numbers and what became of each<span');
  });

  /* The labels in other languages (the owner, 2026-12-23: "Add the languages but keep them optionally to be selected by the user"). */
  const OTHERS = ['nl', 'bg', 'sw', 'am', 'fr', 'ar'] as const;
  const offered = (html: string) => [...html.matchAll(/<input class="in pick" type="checkbox" id="in-(\w+)">/g)].map((m) => m[1]);

  it('offers every language, the two countries’ own first, and none is on until it is ticked', () => {
    const html = consignmentNotePage(note());
    expect(offered(html)).toEqual(['nl', 'bg', 'sw', 'am', 'fr', 'ar']);
    expect(html).not.toContain('checked>');
    expect(html).toContain('.l { display: none; }');
    // From Belgium to Morocco: Dutch and French, then Arabic.
    const other = consignmentNotePage(note({ takingOver: { place: 'Gent', country: 'Belgium', at }, delivery: { place: 'Tanger', country: 'Morocco' } }));
    expect(offered(other).slice(0, 3)).toEqual(['nl', 'fr', 'ar']);
    // A country the note does not know loses nobody a language.
    expect(offered(consignmentNotePage(note({ takingOver: { place: 'x' }, delivery: { place: 'y' } })))).toHaveLength(6);
    // The ticks stand before the page, and are never on paper.
    expect(html.indexOf('id="in-ar"')).toBeLessThan(html.indexOf('<div class="sheet">'));
    expect(html.slice(html.indexOf('@media print'))).toContain('p.pick, input.pick, label.pick { display: none; }');
    for (const lang of OTHERS) expect(html).toContain(`#in-${lang}:checked ~ .sheet .l-${lang}`);
  });

  it('each box, each column and the title carry their name in every language, beside the English', () => {
    const html = consignmentNotePage(note({ seals: ['SN 1'], gpsWatch: ['Watch 1'], goods: { ...note().goods, marks: ['1', '2', '3', '4', '5'] } }));
    const keys = (Object.keys(NOTICE_EN) as NoticeKey[]).filter((k) => k.startsWith('cmr.') && k !== 'cmr.title.national');
    expect(keys).toHaveLength(27);
    for (const key of keys)
      for (const lang of OTHERS) {
        const word = NOTICE_TRANSLATIONS[lang][key]!.replace(/'/g, '&#39;');
        expect({ key, lang, there: html.includes(`<bdi lang="${lang}">${word}</bdi>`) }).toEqual({ key, lang, there: true });
      }
    expect(box(html, 'Sender (name, address, country)')).toContain(' / <bdi lang="nl">');
    // The national note has its own title.
    expect(consignmentNotePage(note({ kind: 'national' }))).toContain(`<bdi lang="nl">${NOTICE_TRANSLATIONS.nl['cmr.title.national']}</bdi>`);
    // What was written in the boxes is said once, as it was written.
    expect(html.split('Garden furniture')).toHaveLength(2);
  });

  it('two languages beside the English are reckoned with: a size smaller where they need it, and no line lost', () => {
    const sizes = (n: ConsignmentNote) => /\.sheet \{ --type: ([\d.]+)pt; \} \.in:checked ~ \.sheet \{ --type: ([\d.]+)pt; \}/.exec(consignmentNotePage(n))?.slice(1).map(Number);
    expect(sizes(note())).toEqual([9, 9]);
    for (const [papers, instructions, type] of [[9, 8, [9, 8]], [9, 21, [8, 7.5]], [12, 22, [8, 7]]] as const) {
      const n = note({ documents: many(papers, 'Paper'), reservations: [], instructions: many(instructions, 'Instruction') });
      expect(sizes(n)).toEqual(type);
      expect(pages(consignmentNotePage(n))).toHaveLength(1);
    }
  });

  it('a country’s own words for a label are used on a note from or to it, and on no other', () => {
    useNoteWords((lang, country) => (lang === 'nl' && country === 'NL' ? { 'cmr.box.sender': 'Verzender <hier>' } : undefined));
    try {
      expect(consignmentNotePage(note())).toContain('<bdi lang="nl">Verzender &lt;hier&gt;</bdi>');
      const elsewhere = consignmentNotePage(note({ takingOver: { place: 'Gent', country: 'Belgium' } }));
      expect(elsewhere).not.toContain('Verzender &lt;hier&gt;');
      expect(elsewhere).toContain(`<bdi lang="nl">${NOTICE_TRANSLATIONS.nl['cmr.box.sender']}</bdi>`);
    } finally {
      useNoteWords(() => undefined);
    }
  });

  it('nothing a person typed is printed unescaped, on either page', () => {
    const html = consignmentNotePage(note({ instructions: [...many(60, 'Instruction'), '<script>x</script>'], goods: { ...note().goods, description: '<img src=x>', marks: ['<b>1</b>'] }, carrier: { name: 'A & <i>B</i>' } }));
    expect(pages(html)[1]).toContain('&lt;script&gt;x&lt;/script&gt;');
    for (const raw of ['<script>x', '<img src=x>', '<b>1</b>', '<i>B</i>']) expect(html).not.toContain(raw);
  });
});
