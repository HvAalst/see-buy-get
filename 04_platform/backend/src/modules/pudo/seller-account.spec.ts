import { SALE_KEPT_DAYS, SALE_PRINT_DAYS } from './sale.types';
import { accountEnds, accountPrints } from './seller-account';
import { SellerService } from './seller.service';

/*
 * 2026-12-31 — WHERE A SELLER IS PAID, KEPT SMALL (the owner: "my worry is rather when we would be hacked and the data is on the street"): read
 * back as its last four, changed with the PIN, deleted when it is of no use, and known again by a print after a stop. Everybody is made up.
 */
const DAY = 86_400_000;
const T0 = Date.parse('2026-12-31T09:00:00.000Z');
const IBAN = 'NL91 ABNA 0417 1643 00';
const IBAN_2 = 'NL02 ABNA 0123 4567 89';

describe('what is made of an account', () => {
  it.each([
    [`${IBAN}, H. Tadesse`, '4300'],
    ['0712 345 678 M-Pesa Hana', '5678'],
    ['Paybill 247247, account 0712 345 679', '5679'],
    ['Till 51234', '1234'],
    ['٠٧١٢٣٤٥٦٧٨', '5678'],
    ['@hana-pay', 'apay'],
  ])('%s is known by %s', (typed, ends) => expect(accountEnds(typed)).toBe(ends));

  it('is one print however it is typed, and another for another account, a till or a code', () => {
    const p = (payTo: string, dial = '+254') => accountPrints({ payTo }, dial);
    expect(p('0712 345 678 M-Pesa')).toEqual(p('+254712345678, Wanjiku'));
    expect(p('Paybill 247247, account 0712345678')).toEqual(p('0712-345-678'));
    expect(p('+254712345678', '+256')).toEqual(p('0712345678'));
    expect(p('0712345679')).not.toEqual(p('0712345678'));
    expect(p(`${IBAN}, H. Tadesse`)).toEqual(p('IBAN NL91ABNA0417164300'));
    // A bank's own short number is many people's.
    expect(p('Paybill 247247')).toEqual([]);
    expect(p('@hana-pay')).toEqual([]);
    expect(accountPrints({ payTo: '0712345678', code: 'QR' }, '+254')).toHaveLength(2);
    expect(accountPrints({ code: ['BCD', '002', '1', 'SCT', '', 'H. Tadesse', 'NL91ABNA0417164300', ''].join('\n') }, '+31')).toContain(p(IBAN)[0]);
    expect(p('0712345678')[0]).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('a seller’s account with us', () => {
  const COUNTRY: Record<string, string> = { a: 'KE', b: 'KE', c: 'UG' };
  function setUp() {
    const told: Array<{ did: string; title: string }> = [];
    const pins: string[] = [];
    const vendors = {
      byDid: (did: string) => (COUNTRY[did] ? { vendorId: did, did, name: `Shop ${did}`, country: COUNTRY[did], seller: true } : undefined),
      get: (id: string) => ({ vendorId: id, did: id, name: `Shop ${id}`, country: COUNTRY[id] }),
      has: (id: string) => Boolean(COUNTRY[id]) && !gone.has(id),
    };
    const gone = new Set<string>();
    const persons = {
      confirmPin: (_did: string, pin: string) => {
        pins.push(pin);
        if (pin !== '13570') throw new Error('not your PIN');
      },
    };
    const notifications = { notify: async (did: string, n: { title: string }) => void told.push({ did, title: n.title }) };
    const media = { dropCheckedPaper: () => undefined };
    const s = new SellerService(vendors as never, persons as never, {} as never, media as never, notifications as never);
    // A private map: each test starts with the sellers it needs.
    const map = (s as unknown as { sellers: Map<string, unknown> }).sellers;
    for (const id of ['a', 'b', 'c']) map.set(id, { vendorId: id, personDid: `did:p:${id}`, since: new Date(T0).toISOString(), idOk: { at: new Date(T0).toISOString(), by: 'Amina' } });
    const stopped = (s as unknown as { stoppedAccounts: Map<string, unknown> }).stoppedAccounts;
    for (const k of [...stopped.keys()]) stopped.delete(k);
    return { s, told, pins, gone, stopped, view: (id: string, now = T0) => s.payWayOf(s.find(id)!, now), kept: () => JSON.stringify([...map.values(), ...stopped.values()]) };
  }

  it('is read back as its last four: never the number, the name or the code', () => {
    const { s, view } = setUp();
    expect(view('a')).toEqual({});
    s.setPayWay('a', { payTo: `${IBAN}, H. Tadesse` }, T0);
    expect(view('a')).toEqual({ ends: '4300', setAt: new Date(T0).toISOString(), asksPin: true });
    // The buyer who has to pay still reads it whole.
    expect(s.payToNow(s.find('a')!, T0)).toEqual({ payTo: `${IBAN}, H. Tadesse` });
  });

  it('asks the PIN for a change and not for the first, and a mistyped IBAN costs no try', () => {
    const { s, view, pins } = setUp();
    s.setPayWay('a', { payTo: IBAN }, T0);
    expect(pins).toEqual([]);
    expect(() => s.setPayWay('a', { payTo: IBAN_2 }, T0 + 1)).toThrow(/PIN/);
    expect(() => s.setPayWay('a', { payTo: 'NL91 ABNA 0417 1643 01', pin: '13570' }, T0 + 1)).toThrow(/IBAN/);
    expect(pins).toEqual([]);
    expect(() => s.setPayWay('a', { payTo: IBAN_2, pin: '11111' }, T0 + 1)).toThrow(/not your PIN/);
    expect(view('a').ends).toBe('4300');
    s.setPayWay('a', { payTo: IBAN_2, pin: '13570' }, T0 + 1);
    expect(view('a')).toMatchObject({ ends: '6789', pausedUntil: expect.any(String) });
    // Taken away is a change too; the same again is none.
    expect(() => s.setPayWay('a', { payTo: '' }, T0 + 2)).toThrow(/PIN/);
    const tries = pins.length;
    s.setPayWay('a', { payTo: IBAN_2 }, T0 + 2);
    expect(pins).toHaveLength(tries);
  });

  it('forgets the one before once the change counts, and the account after 90 days with nothing open', () => {
    const { s, view, told, kept } = setUp();
    s.setPayWay('a', { payTo: IBAN }, T0);
    s.setPayWay('a', { payTo: IBAN_2, pin: '13570' }, T0 + 1);
    s.tidyPayWays(() => undefined, T0 + 2);
    expect(kept()).toContain('0417');
    s.tidyPayWays(() => undefined, T0 + 2 * DAY);
    expect(kept()).not.toContain('0417');
    expect(s.payToNow(s.find('a')!, T0 + 2 * DAY)).toEqual({ payTo: IBAN_2 });

    const late = T0 + (SALE_KEPT_DAYS + 5) * DAY;
    // Something open, or ended a week ago: it stays.
    s.tidyPayWays(() => undefined, late);
    s.tidyPayWays(() => late - 7 * DAY, late);
    expect(view('a', late).ends).toBe('6789');
    told.length = 0;
    s.tidyPayWays(() => late - (SALE_KEPT_DAYS + 1) * DAY, late);
    expect(kept()).not.toContain('0123');
    expect(view('a', late)).toEqual({ asksPin: true, deletedAt: new Date(late).toISOString() });
    expect(told).toEqual([{ did: 'a', title: 'We deleted where your buyers pay you' }]);
    s.tidyPayWays(() => 0, late + DAY);
    expect(told).toHaveLength(1);
    // The next one asks the PIN: the account was gone, not the phone it is typed on.
    expect(() => s.setPayWay('a', { payTo: IBAN }, late + DAY)).toThrow(/PIN/);
    s.setPayWay('a', { payTo: IBAN, pin: '13570' }, late + DAY);
    expect(view('a', late + DAY)).toEqual({ ends: '4300', setAt: expect.any(String), asksPin: true });
  });

  it('of a seller we stopped is known again under another name; a person decides, and nothing is stopped by itself', () => {
    const { s, gone, stopped, kept } = setUp();
    s.setPayWay('a', { payTo: '0712 345 678 M-Pesa' }, T0);
    s.setPayWay('b', { payTo: '+254712345678, Wanjiku' }, T0);
    expect(s.toCheck()).toEqual([]);
    s.stop('a', true, 'Amina Otieno', 'Took money and sent nothing', T0 + 1);
    expect(JSON.stringify([...stopped.values()])).not.toContain('712345678');
    const twin = { at: new Date(T0 + 1).toISOString(), country: 'KE', name: 'Shop a', reason: 'Took money and sent nothing' };
    expect(s.toCheck()).toEqual([{ vendorId: 'b', name: 'Shop b', country: 'KE', since: expect.any(String), sentAt: new Date(T0).toISOString(), twin }]);
    expect(s.find('b')!.stopped).toBeUndefined();
    // Elsewhere: that there is one, and in which country. Not who, and not why.
    s.setPayWay('c', { payTo: '+254 712 345 678' }, T0);
    expect(s.twinOf(s.find('c')!)).toEqual({ at: twin.at, country: 'KE' });

    // They may go on with it: not asked again, and still said on their page. Another account asks again.
    s.decideAccount('b', true, 'Amina Otieno', undefined, T0 + 2);
    expect(s.toCheck().map((r) => r.vendorId)).toEqual(['c']);
    expect(s.twinOf(s.find('b')!)).toEqual(twin);
    // The stopped one closes their account: known for two years, without a name.
    s.forget('a');
    gone.add('a');
    expect(s.twinOf(s.find('b')!)).toEqual({ at: twin.at, country: 'KE', reason: twin.reason });
    s.tidyPayWays(() => undefined, T0 + SALE_PRINT_DAYS * DAY);
    expect(stopped.size).toBe(1);
    s.tidyPayWays(() => undefined, T0 + (SALE_PRINT_DAYS + 1) * DAY);
    expect(stopped.size).toBe(0);
    expect(kept()).not.toContain('Took money');
  });

  it('is stopped with why where staff say no; let go on again, its print is gone', () => {
    const { s, stopped } = setUp();
    s.setPayWay('a', { payTo: '0712345678' }, T0);
    s.setPayWay('b', { payTo: '0712345678' }, T0);
    s.stop('a', true, 'Amina Otieno', 'A cheat', T0);
    expect(() => s.decideAccount('b', false, 'Amina Otieno', ' ', T0)).toThrow(/why/i);
    s.decideAccount('b', false, 'Amina Otieno', 'The same person again', T0);
    expect(s.find('b')!.stopped).toMatchObject({ by: 'Amina Otieno', reason: 'The same person again' });
    expect(s.toCheck()).toEqual([]);
    // Stopped, and changing where they are paid: that one is known too.
    s.setPayWay('b', { payTo: '0722000111', pin: '13570' }, T0);
    s.setPayWay('c', { payTo: '+254722000111' }, T0);
    expect(s.toCheck().map((r) => r.vendorId)).toEqual(['c']);
    s.stop('b', false, 'Amina Otieno', undefined, T0);
    s.stop('a', false, 'Amina Otieno', undefined, T0);
    expect(stopped.size).toBe(0);
    expect(s.toCheck()).toEqual([]);
  });
});
