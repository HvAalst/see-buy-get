import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { IBAN_LENGTH, ibanIn, inFours, payeeIn, payToSaid, withName } from './payTo';

/** Where a seller is paid, read from one box: the server refuses the same mistyped IBAN (backend/src/foundation/payouts/iban.spec.ts, the same cases). */
describe('where a seller is paid', () => {
  const iban = 'NL91ABNA0417164300';

  it('finds an IBAN in what somebody typed, with the name on the account beside it', () => {
    expect(ibanIn('nl91 abna 0417 1643 00')).toEqual({ iban, rest: '' });
    expect(ibanIn('NL91ABNA0417164300, H. Tadesse')).toEqual({ iban, rest: 'H. Tadesse' });
    expect(ibanIn('ABN AMRO IBAN: NL91 ABNA 0417 1643 00 H. Tadesse')).toEqual({ iban, rest: 'ABN AMRO H. Tadesse' });
    expect(ibanIn('NL91 ABNA 0417 1643 01')).toBe('wrong');
    expect(ibanIn('NL91 ABNA 0417 1643')).toBe('wrong');
    for (const other of ['', '0712 345 678', '+251 911 234 567, Telebirr', 'CBE 1000123456789', 'Till No12345678', 'M-PESA 0712345678', 'KE12 ABCD 1234 5678 9012 3']) expect([other, ibanIn(other)]).toEqual([other, undefined]);
  });

  it('knows the countries the server knows', () => {
    const server = readFileSync('../backend/src/foundation/payouts/iban.ts', 'utf8');
    const listed = Object.fromEntries([...server.slice(server.indexOf('SEPA_IBAN_LENGTH'), server.indexOf('};')).matchAll(/([A-Z]{2}): (\d+)/g)].map((m) => [m[1], Number(m[2])]));
    expect(IBAN_LENGTH).toEqual(listed);
  });

  it('shows an IBAN in fours, copies what a payment app takes, and says the name on the account', () => {
    expect(inFours(iban)).toBe('NL91 ABNA 0417 1643 00');
    expect(payToSaid('nl91abna0417164300, H. Tadesse')).toEqual({ shown: 'NL91 ABNA 0417 1643 00', copy: iban, name: 'H. Tadesse' });
    expect(payToSaid('0712 345 678')).toEqual({ shown: '0712 345 678', copy: '0712345678' });
    expect(payToSaid('Telebirr 0911 234 567')).toEqual({ shown: 'Telebirr 0911 234 567', copy: '0911234567' });
    expect(payToSaid('+254 (712) 345-678 Hana')).toEqual({ shown: '+254 (712) 345-678 Hana', copy: '+254712345678' });
    // Two numbers in it: neither is chosen for them.
    expect(payToSaid('Paybill 247247, account 0712345678').copy).toBe('Paybill 247247, account 0712345678');
    expect(withName(iban, ' H. Tadesse ')).toBe('NL91 ABNA 0417 1643 00, H. Tadesse');
    expect(ibanIn(withName(iban, 'H. Tadesse'))).toEqual({ iban, rest: 'H. Tadesse' });
  });

  it('reads whom a payment code pays, where the code says it', () => {
    expect(payeeIn('00020101021126170013et.gov.nbe.QR5204000053032305802ET5912HANA FASHION6005ADDIS63041234')).toBe('HANA FASHION');
    expect(payeeIn(['BCD', '002', '1', 'SCT', '', 'H.  Tadesse', iban, ''].join('\n'))).toBe('H. Tadesse');
    expect(payeeIn('upi://pay?pa=hana@bank&pn=Hana%20Fashion')).toBe('Hana Fashion');
    for (const none of ['', 'https://pay.example/abc', '000201', '0002015912HA', 'SOME WALLET CODE 123']) expect([none, payeeIn(none)]).toEqual([none, undefined]);
  });
});
