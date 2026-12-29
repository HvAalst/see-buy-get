import { amountOf, dayOfCell, readBankFile, sameAccount, type BankFileReading } from './bank-file';

const read = (text: string | Buffer, columns?: Parameters<typeof readBankFile>[1]): BankFileReading => {
  const r = readBankFile(Buffer.isBuffer(text) ? text : Buffer.from(text, 'utf8'), columns);
  if (!('reading' in r)) throw new Error(JSON.stringify(r));
  return r.reading;
};
const other = (text: string | Buffer) => {
  const r = readBankFile(Buffer.isBuffer(text) ? text : Buffer.from(text, 'utf8'));
  return 'refusal' in r ? r.refusal : 'asked' in r ? r.asked : 'read';
};

const CAMT = `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08"><BkToCstmrStmt><GrpHdr><MsgId>1</MsgId></GrpHdr>
<Stmt><Id>7</Id><Acct><Id><IBAN>NL91 ABNA 0417 1643 00</IBAN></Id><Ccy>EUR</Ccy></Acct>
<Bal><Tp><CdOrPrtry><Cd>OPBD</Cd></CdOrPrtry></Tp><Amt Ccy="EUR">1000.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>2026-12-20</Dt></Dt></Bal>
<Bal><Tp><CdOrPrtry><Cd>CLBD</Cd></CdOrPrtry></Tp><Amt Ccy="EUR">1174.50</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>2026-12-27</Dt></Dt></Bal>
<!-- a comment the bank left -->
<Ntry><Amt Ccy="EUR">250.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><Sts><Cd>BOOK</Cd></Sts><BookgDt><Dt>2026-12-21</Dt></BookgDt><NtryDtls><TxDtls><Refs><EndToEndId>NOTPROVIDED</EndToEndId></Refs><RltdPties><Dbtr><Pty><Nm>Stichting Mollie Payments</Nm></Pty></Dbtr></RltdPties><RmtInf><Ustrd>Payout &amp; settlement 1.2.3</Ustrd></RmtInf></TxDtls></NtryDtls></Ntry>
<Ntry><Amt Ccy="EUR">75.50</Amt><CdtDbtInd>DBIT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><DtTm>2026-12-23T10:00:00</DtTm></BookgDt><NtryDtls>
<TxDtls><Refs><EndToEndId>SBG4K7Q2M9X</EndToEndId></Refs><Amt Ccy="EUR">50.00</Amt><RltdPties><Cdtr><Nm>Kiosk Zuid</Nm></Cdtr></RltdPties></TxDtls>
<TxDtls><Refs><EndToEndId>SBGAAAABBBB</EndToEndId></Refs><Amt Ccy="EUR">25.50</Amt><RltdPties><Cdtr><Nm>Hub Oost</Nm></Cdtr></RltdPties></TxDtls></NtryDtls></Ntry>
<Ntry><Amt Ccy="EUR">9.99</Amt><CdtDbtInd>DBIT</CdtDbtInd><Sts><Cd>PDNG</Cd></Sts><BookgDt><Dt>2026-12-27</Dt></BookgDt></Ntry>
</Stmt></BkToCstmrStmt></Document>`;

const MT = `{1:F01ABNANL2AXXX0000000000}{4:
:20:STARTUMSE
:25:NL91ABNA0417164300EUR
:28C:00001/001
:60F:C261220EUR1000,00
:61:2612211221C250,00NTRFNONREF//B6L21
:86:/TRTP/SEPA/IBAN/NL12INGB0001234567/NAME/Stichting Mollie/REMI/Settlement 1.2.3
:61:2612231223D50,00NTRFSBG4K7Q2M9X
Kiosk
:86:166?00Ueberweisung?20SBG4K7Q2M9X Partner:?21 3 steps?32Kiosk ?33Zuid
:61:2612311231RC5,00NMSCNONREF
:62F:C261231EUR1195,00
-}`;

describe('2026-12-29 — a bank’s file, read (bank-file.ts)', () => {
  it('reads CAMT.053: the account, its days, what it held, each line with its sign and the other side; a batch line by line; nothing pending', () => {
    expect(read(CAMT)).toEqual({
      kind: 'camt', account: 'NL91ABNA0417164300', currency: 'EUR', from: '2026-12-21', to: '2026-12-27', opening: 1000, closing: 1174.5, unread: 0,
      lines: [
        { day: '2026-12-21', amount: 250, currency: 'EUR', text: 'Payout & settlement 1.2.3', who: 'Stichting Mollie Payments' },
        { day: '2026-12-23', amount: -50, currency: 'EUR', text: 'SBG4K7Q2M9X', who: 'Kiosk Zuid' },
        { day: '2026-12-23', amount: -25.5, currency: 'EUR', text: 'SBGAAAABBBB', who: 'Hub Oost' },
      ],
    });
  });

  it('refuses XML that is no statement, is cut off, or brings a document type of its own', () => {
    expect(other('<Document><CstmrCdtTrfInitn/></Document>')).toBe('not_a_statement');
    expect(other(CAMT.slice(0, 900))).toBe('damaged');
    expect(other('<!DOCTYPE a [<!ENTITY b "c">]><Document><Stmt/></Document>')).toBe('damaged');
    expect(other(CAMT.replace('</Stmt>', '</Stmt><Stmt><Acct><Id><IBAN>NL02RABO0123456789</IBAN></Id></Acct></Stmt>'))).toBe('two_accounts');
  });

  it('reads MT940: both ways of writing what stands beside a line, and a payment taken back', () => {
    expect(read(MT)).toEqual({
      kind: 'mt940', account: 'NL91ABNA0417164300', currency: 'EUR', from: '2026-12-21', to: '2026-12-31', opening: 1000, closing: 1195, unread: 0,
      lines: [
        { day: '2026-12-21', amount: 250, currency: 'EUR', text: expect.stringContaining('Settlement 1.2.3'), who: 'Stichting Mollie' },
        { day: '2026-12-23', amount: -50, currency: 'EUR', text: 'SBG4K7Q2M9X Partner: 3 steps SBG4K7Q2M9X Kiosk', who: 'Kiosk Zuid' },
        { day: '2026-12-31', amount: -5, currency: 'EUR', text: '' },
      ],
    });
    // Booked in January, counted from December: the year nearest the value day.
    expect(read(MT.replace('2612311231RC', '2612310102RC')).lines[2].day).toBe('2027-01-02');
  });

  it('reads a table under the bank’s own name, one column in and one out, newest first, and works out what the account held', () => {
    const r = read('Commercial Bank\nAccount,1000123456789\n\nDate,Details,Debit,Credit,Balance\n27/12/2026,Fee,"10.00",,"1,240.00"\n21/12/2026,"Paid in, shop 4",,"1,250.00","1,250.00"\nTotal,,10.00,1250.00,\n');
    expect(r).toMatchObject({ kind: 'table', from: '2026-12-21', to: '2026-12-27', opening: 0, closing: 1240, unread: 0 });
    expect(read('Date,Details,Amount\n21/12/2026,Shop,5\n99/99/2026,Shop,6').unread).toBe(1);
    expect(r.lines).toEqual([{ day: '2026-12-21', amount: 1250, text: 'Paid in, shop 4' }, { day: '2026-12-27', amount: -10, text: 'Fee' }]);
  });

  it('reads a Dutch, an Arabic and an Amharic heading, and a sign in a column of its own', () => {
    expect(read('"Datum";"Naam / Omschrijving";"Rekening";"Af Bij";"Bedrag (EUR)";"Mededelingen"\n"20261223";"Kiosk Zuid";"NL91ABNA0417164300";"Af";"1.250,75";"SBG4K7Q2M9X"')).toMatchObject({ account: 'NL91ABNA0417164300', lines: [{ day: '2026-12-23', amount: -1250.75, text: 'SBG4K7Q2M9X', who: 'Kiosk Zuid' }] });
    expect(read('التاريخ,البيان,مدين,دائن\n2026-12-23,رسوم,12.50,\n2026-12-24,تحويل,,300').lines.map((l) => l.amount)).toEqual([-12.5, 300]);
    expect(read('ቀን,ዝርዝር,ወጪ,ገቢ\n23/12/2026,ክፍያ,12.50,').lines).toEqual([{ day: '2026-12-23', amount: -12.5, text: 'ክፍያ' }]);
  });

  it('gives a table back it cannot read, with its headings and what stands under them, and reads it once told', () => {
    const text = 'Wanneer;Wat;Hoeveel\n23-12-2026;Kiosk Zuid;-50,00\n24-12-2026;Mollie;250,00';
    expect(other(text)).toEqual({ heading: 0, headings: ['Wanneer', 'Wat', 'Hoeveel'], examples: [['23-12-2026', 'Kiosk Zuid', '-50,00'], ['24-12-2026', 'Mollie', '250,00']] });
    expect(read(text, { heading: 0, day: 0, text: 1, amount: 2 }).lines).toEqual([{ day: '2026-12-23', amount: -50, text: 'Kiosk Zuid' }, { day: '2026-12-24', amount: 250, text: 'Mollie' }]);
    expect(readBankFile(Buffer.from(text), { heading: 0, day: 9, amount: 2 })).toEqual({ refusal: 'not_a_statement' });
    // Told wrongly: asked again, never read as nothing.
    expect(readBankFile(Buffer.from(text), { heading: 0, day: 1, amount: 2 })).toHaveProperty('asked');
  });

  it('leaves out what a bank only announced, and says no to what is no statement', () => {
    expect(read('Date completed (UTC),State,Description,Amount,Fee,Total amount\n2026-12-23,COMPLETED,Kiosk,-50.00,-0.20,-50.20\n2026-12-24,PENDING,Hub,-10.00,0,-10.00').lines).toEqual([{ day: '2026-12-23', amount: -50.2, text: 'Kiosk' }]);
    expect([other(''), other('%PDF-1.7 …'), other('just a letter from the bank'), other('Date,Amount\n,')]).toEqual(['empty', 'pdf', 'not_a_statement', 'no_lines']);
  });

  it('reads the text of an older bank programme', () => {
    expect(read(Buffer.from('Date;Libellé;Débit;Crédit\n23/12/2026;Café réglé;5,00;', 'latin1')).lines).toEqual([{ day: '2026-12-23', amount: -5, text: 'Café réglé' }]);
  });

  it('amounts and days as banks write them', () => {
    expect(['1.234,56', '1,234.56', '1 234,56-', '(45.00)', 'ETB 1,200.00 CR', '12.50DR', '1,234', '1.234.567', '-0,5', '€ 7', '1,5'].map((x) => amountOf(x))).toEqual([1234.56, 1234.56, -1234.56, -45, 1200, -12.5, 1234, 1234567, -0.5, 7, 1.5]);
    expect(['', 'n/a', '12-13', 'abc'].map((x) => amountOf(x))).toEqual([undefined, undefined, undefined, undefined]);
    expect(amountOf('1478.125', true)).toBe(1478.13);
    expect([dayOfCell('3/4/2026'), dayOfCell('3/4/2026', true), dayOfCell('03-Dec-26'), dayOfCell('Dec 3, 2026'), dayOfCell('2026-12-03T10:00'), dayOfCell('31/02/2026')]).toEqual(['2026-04-03', '2026-03-04', '2026-12-03', '2026-12-03', '2026-12-03', undefined]);
  });

  it('knows one account in two ways of writing it', () => {
    expect([sameAccount('NL91 ABNA 0417 1643 00', '0417164300'), sameAccount('1000123456789', '1000-1234-56789'), sameAccount('1000123456789', '6789'), sameAccount('NL91ABNA0417164300', 'NL02RABO0123456789')]).toEqual([true, true, false, false]);
  });
});
