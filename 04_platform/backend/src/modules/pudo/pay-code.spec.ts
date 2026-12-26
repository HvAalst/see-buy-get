import { crc16, PAY_CODE_MAX_BYTES, readPayCode } from './pay-code';
import { countryName, sayEnglish } from './notice-words/say';

/**
 * 2026-12-26 — A CARRIER'S OWN PAYMENT CODE (pay-code.ts): what a shop's screen may show for a sender to scan. Whole, for this country and
 * this money, good for every payment; the name in it kept for the sender to compare. A wallet's own way of writing is kept as it is.
 */
const field = (id: string, value: string): string => `${id}${String(value.length).padStart(2, '0')}${value}`;
/** A bank's code as a business puts it on its counter, closed with its own check letters. */
const bank = (over: Partial<Record<'01' | '53' | '54' | '58' | '59', string>> = {}): string => {
  const f: Record<string, string> = { '00': '01', '01': '11', '52': '4215', '53': '834', '58': 'TZ', '59': 'KILIMA PARCELS', '60': 'MOSHI', ...over };
  const body = `${Object.keys(f).sort().filter((k) => f[k]).map((k) => field(k, f[k])).join('')}6304`;
  return body + crc16(body);
};
const TZ = { country: 'TZ', currency: 'TZS', countrySaid: countryName('Tanzania', 'TZ') };
const NL = { country: 'NL', currency: 'EUR', countrySaid: countryName('Netherlands', 'NL') };
const IN = { country: 'IN', currency: 'INR', countrySaid: countryName('India', 'IN') };
const why = (r: ReturnType<typeof readPayCode>): string => ('refusal' in r ? sayEnglish(r.refusal) : 'taken');

describe('a carrier’s own payment code', () => {
  it('the check letters are the bank card schemes’ own (CRC-16/CCITT-FALSE)', () => {
    expect(crc16('123456789')).toBe('29B1');
  });

  it('a bank’s code: kept to the letter, with the name the sender’s app will show', () => {
    const code = bank();
    expect(readPayCode(` ${code}\n`, TZ)).toEqual({ code, payee: 'KILIMA PARCELS' });
    // One that does not say it is for every payment is the one on the counter, too; without a name, none is made up.
    expect(readPayCode(bank({ '01': '', '59': '' }), TZ)).toEqual({ code: bank({ '01': '', '59': '' }) });
  });

  it('one letter wrong, one payment only, another country, other money: each refused with what to do', () => {
    const code = bank();
    expect(why(readPayCode(code.replace('KILIMA', 'KILIMO'), TZ))).toMatch(/could not be read completely/);
    expect(why(readPayCode(code.slice(0, 40), TZ))).toMatch(/could not be read completely/);
    expect(why(readPayCode(bank({ '01': '12' }), TZ))).toMatch(/made for one payment/);
    expect(why(readPayCode(bank({ '54': '5000' }), TZ))).toMatch(/made for one payment/);
    expect(why(readPayCode(bank({ '58': 'KE' }), TZ))).toMatch(/another country\. Give one for Tanzania/);
    expect(why(readPayCode(bank({ '53': '404' }), TZ))).toMatch(/another currency\. Give one for TZS/);
  });

  it('India’s link: whose it is and in which name; never with an amount in it, and never outside India’s money', () => {
    const code = 'upi://pay?pa=nile@okbank&pn=Nile%20Couriers&cu=INR';
    expect(readPayCode(code, IN)).toEqual({ code, payee: 'Nile Couriers' });
    expect(why(readPayCode(`${code}&am=250`, IN))).toMatch(/made for one payment/);
    expect(why(readPayCode('upi://pay?pn=Nobody', IN))).toMatch(/could not be read completely/);
    expect(why(readPayCode(code, NL))).toMatch(/another currency\. Give one for EUR/);
  });

  it('the euro banks’ transfer code: an account and a name, and no price', () => {
    const code = (amount = '') => ['BCD', '002', '1', 'SCT', '', 'Polder Koeriers', 'NL91ABNA0417164300', amount, '', '', ''].join('\n');
    expect(readPayCode(code(), NL)).toEqual({ code: code().trim(), payee: 'Polder Koeriers' });
    expect(why(readPayCode(code('EUR6.00'), NL))).toMatch(/made for one payment/);
    expect(why(readPayCode(code().replace('NL91ABNA0417164300', '4300'), NL))).toMatch(/could not be read completely/);
    expect(why(readPayCode(code(), TZ))).toMatch(/another currency\. Give one for TZS/);
  });

  it('what a wallet writes in its own way is kept; what is no way to pay a business is not', () => {
    expect(readPayCode('https://pay.example-bank.nl/r/abc123', NL)).toEqual({ code: 'https://pay.example-bank.nl/r/abc123' });
    expect(readPayCode('TILL-0099112233', TZ)).toEqual({ code: 'TILL-0099112233' });
    for (const no of ['https://seebuyget.com/send?track=T-1', 'https://www.seebuyget.com/x', 'sbg:parcel:PUD-1', 'javascript:alert(1)', 'http://pay.example.com/a', 'tel:+254700000000', 'WIFI:S:shop;;', 'bitcoin:1abc', 'https://nowhere', '12345']) {
      expect([no, why(readPayCode(no, TZ))]).toEqual([no, expect.stringMatching(/not a way to pay you/)]);
    }
  });

  it('longer than a shop’s screen can draw is refused, with the number as the way out', () => {
    expect(readPayCode(`W:${'x'.repeat(PAY_CODE_MAX_BYTES - 2)}`, TZ)).toHaveProperty('code');
    expect(why(readPayCode(`W:${'x'.repeat(PAY_CODE_MAX_BYTES - 1)}`, TZ))).toMatch(/too long to show/);
    // Counted in bytes, as the drawing is: 'ሀ' is three.
    expect(why(readPayCode(`W:${'ሀ'.repeat(150)}`, TZ))).toMatch(/too long to show/);
  });
});
