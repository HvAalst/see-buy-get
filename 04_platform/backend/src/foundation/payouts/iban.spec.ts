import { ibanIn, ibanProblem, isBic, maskIban, normaliseIban } from './iban';

describe('a bank account number a partner pays a hand to (route plan part 4)', () => {
  it('takes the registry examples of Bulgaria, the Netherlands and Lithuania, written with spaces or not', () => {
    expect(ibanProblem('BG80 BNBG 9661 1020 3456 78')).toBeUndefined();
    expect(ibanProblem('nl91abna0417164300')).toBeUndefined();
    expect(ibanProblem('LT12 1000 0111 0100 1000')).toBeUndefined();
  });

  it('refuses a slip in one digit, by its check digits', () => {
    expect(ibanProblem('BG80 BNBG 9661 1020 3456 79')).toBe('check');
    expect(ibanProblem('NL91ABNA0417164301')).toBe('check');
  });

  it('refuses the wrong length for its country, a country outside SEPA, and what is not an IBAN at all', () => {
    expect(ibanProblem('BG80BNBG966110203456')).toBe('length');
    expect(ibanProblem('KE12ABCD1234567890123')).toBe('not_sepa');
    expect(ibanProblem('0712345678')).toBe('not_iban');
    expect(ibanProblem('')).toBe('not_iban');
  });

  it('shows only its country and last four characters', () => {
    expect(maskIban('BG80 BNBG 9661 1020 3456 78')).toBe('BG•• •••• 5678');
    expect(normaliseIban(' bg80-bnbg 9661 ')).toBe('BG80BNBG9661');
  });

  // The same cases as frontend/src/shared/payTo.test.ts: a seller is told of a mistyped letter before the server refuses it.
  it('finds an IBAN in what somebody typed, with the name on the account beside it', () => {
    const iban = 'NL91ABNA0417164300';
    expect(ibanIn('nl91 abna 0417 1643 00')).toEqual({ iban, rest: '' });
    expect(ibanIn('NL91ABNA0417164300, H. Tadesse')).toEqual({ iban, rest: 'H. Tadesse' });
    expect(ibanIn('ABN AMRO IBAN: NL91 ABNA 0417 1643 00 H. Tadesse')).toEqual({ iban, rest: 'ABN AMRO H. Tadesse' });
    expect(ibanIn('NL91 ABNA 0417 1643 01')).toBe('wrong');
    expect(ibanIn('NL91 ABNA 0417 1643')).toBe('wrong');
    for (const other of ['', '0712 345 678', '+251 911 234 567, Telebirr', 'CBE 1000123456789', 'Till No12345678', 'M-PESA 0712345678', 'KE12 ABCD 1234 5678 9012 3']) expect([other, ibanIn(other)]).toEqual([other, undefined]);
  });

  it('knows a BIC of eight or eleven characters', () => {
    expect(isBic('BNBGBGSF')).toBe(true);
    expect(isBic('bnbg bgsf xxx')).toBe(true);
    expect(isBic('BNBG12')).toBe(false);
  });
});
