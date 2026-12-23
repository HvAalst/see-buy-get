import type { BooksService } from '../../foundation/books/books.service';
import type { JournalEntry } from '../../foundation/books/books.types';
import type { EntityService } from '../../foundation/entity/entity.service';
import type { PaymentHubService } from '../../foundation/payment-hub/payment-hub.service';
import type { AgentService } from './agent.service';
import { ruleBookOf, useCountryRuleBook } from './country-checklist';
import type { DriverService } from './driver.service';
import type { FleetManagerService } from './fleet-manager.service';
import { detailsMissing, monthBefore, reminderMoment } from './invoice-details';
import type { MdpService } from './mdp.service';
import type { NotificationService } from './notification.service';
import { selfBilledLinesOf, selfBilledTotals, vatOf, type SelfBillingBooks } from './self-billing';
import { SelfBillingService } from './self-billing.service';

/*
 * 2026-12-22 — SELF-BILLING (the owner: "go ahead with … self billing. In fact it should be standard wired when a country is
 * switched on"). Held to here: what each party is owed for a month is read from the books alone (work credited, amounts taken
 * back; payments left out); one invoice per party, currency and month, the month just ended only; numbered in a series of its
 * own, test money in another; the country's switch; the company's own VAT number and address first; the party's VAT number
 * decides the VAT; the page says self-billing in the country's words; only the party reads it.
 */
const NL = { entityId: 'ent_nl', kind: 'sister', name: 'SeeBuyGet Nederland', jurisdiction: 'NL', currency: 'EUR', tax: { ratePct: 0.21, label: 'BTW' }, taxRegistration: 'NL000000001B01', record: { legalName: 'SeeBuyGet Nederland B.V.', registeredAddress: { line1: 'Herengracht 1', postalCode: '1015 BA', city: 'Amsterdam', country: 'NL' } } };
const BG = { entityId: 'ent_bg', kind: 'sister', name: 'SeeBuyGet България', jurisdiction: 'BG', currency: 'EUR', tax: { ratePct: 0.2, label: 'ДДС' }, taxRegistration: 'BG200000001', record: { legalName: 'СийБайГет ЕООД', registeredAddress: { line1: 'бул. Витоша 1', city: 'София', country: 'BG' } } };
const KE = { entityId: 'ent_ke', kind: 'sister', name: 'SeeBuyGet Kenya', jurisdiction: 'KE', currency: 'KES', tax: { ratePct: 0.16, label: 'VAT' } };
const PARTNER = { entityId: 'ent_partner', kind: 'partner', did: 'did:glos:partner', name: 'Partner BG', jurisdiction: 'BG', record: { legalName: 'Partner BG ООД', registeredAddress: { line1: 'ул. Раковски 1', city: 'Пловдив', country: 'BG' }, taxRegistrations: [{ kind: 'vat', number: 'BG300000001' }] } };

const HUB = { mdpId: 'mdp_1', did: 'did:glos:hub', name: 'Hub Utrecht', address: 'Kanaalweg 1, Utrecht', country: 'NL' };
const SHOP = { did: 'did:glos:shop', shopName: 'Winkel De Hoek', physicalAddress: 'Hoek 2, Utrecht', country: 'NL' };
const COURIER = { did: 'did:glos:courier', displayName: 'Amos', jurisdiction: 'NL', carrierPlace: { address: 'Straat 3, Utrecht' } };
const FLEET = { did: 'did:glos:fleet', companyName: 'Vervoer B.V.', tradingName: 'Snel Vervoer', jurisdiction: 'NL', depotAddress: 'Depot 4, Utrecht', requirements: { businessRegistrationNo: '81000001' } };

let n = 0;
const acct = (entityId: string, code: string, cp?: string) => [entityId, code, 'EUR', cp].filter(Boolean).join(':');
const entry = (entityId: string, kind: string, at: string, lines: Array<[string, number]>, ref = 'r'): JournalEntry => ({ entryId: `e${++n}`, entityId, currency: entityId === 'ent_ke' ? 'KES' : 'EUR', kind, ref, at, lines: lines.map(([accountId, amount]) => ({ accountId, amount })) }) as unknown as JournalEntry;

const OCTOBER: JournalEntry[] = [
  entry('ent_nl', 'sort-labour', '2026-10-03T10:00:00Z', [[acct('ent_nl', 'expense.provider_fees'), 121], [acct('ent_nl', 'payable.provider', 'mdp_1'), -121]], 'p_1'),
  entry('ent_nl', 'receiving-labour', '2026-10-04T10:00:00Z', [[acct('ent_nl', 'expense.provider_fees'), 242], [acct('ent_nl', 'payable.provider', 'mdp_1'), -242]], 'arr_1'),
  entry('ent_nl', 'driver-payout', '2026-10-05T10:00:00Z', [[acct('ent_nl', 'expense.provider_fees'), 2000], [acct('ent_nl', 'payable.provider', 'did:glos:courier'), -2000]], 'drv_1'),
  entry('ent_nl', 'driver-clawback', '2026-10-20T10:00:00Z', [[acct('ent_nl', 'payable.provider', 'did:glos:courier'), 500], [acct('ent_nl', 'expense.provider_fees'), -500]], 'f_9'),
  entry('ent_nl', 'labour', '2026-10-06T10:00:00Z', [[acct('ent_nl', 'expense.provider_fees'), 80], [acct('ent_nl', 'deposit.agent', 'did:glos:shop'), -80]], 'p_2'),
  // A shop's top-up moves its balance too: not its work, so not on its invoice.
  entry('ent_nl', 'agent-top-up', '2026-10-07T10:00:00Z', [[acct('ent_nl', 'cash.custody'), 5000], [acct('ent_nl', 'deposit.agent', 'did:glos:shop'), -5000]]),
  // Paid out: a payment, not a supply.
  entry('ent_nl', 'provider-settlement', '2026-10-25T10:00:00Z', [[acct('ent_nl', 'payable.provider', 'mdp_1'), 363], [acct('ent_nl', 'cash.custody'), -363]], 'po_1'),
  entry('ent_nl', 'driver-payout', '2026-10-08T10:00:00Z', [[acct('ent_nl', 'expense.provider_fees'), 3000], [acct('ent_nl', 'payable.provider', 'did:glos:fleet'), -3000]], 'drv_2'),
  // September: done in its own month, never again.
  entry('ent_nl', 'sort-labour', '2026-09-28T10:00:00Z', [[acct('ent_nl', 'expense.provider_fees'), 100], [acct('ent_nl', 'payable.provider', 'mdp_1'), -100]], 'p_0'),
  entry('ent_bg', 'partner-statement', '2026-10-10T10:00:00Z', [[acct('ent_bg', 'expense.provider_fees'), 10000], [acct('ent_bg', 'payable.provider', 'ent_partner'), -10000]], 'pst_1'),
  entry('ent_ke', 'driver-payout', '2026-10-10T10:00:00Z', [[acct('ent_ke', 'expense.provider_fees'), 10000], [acct('ent_ke', 'payable.provider', 'did:glos:courier'), -10000]], 'drv_ke'),
];

function aWorld(opts: { live?: boolean; nl?: Record<string, unknown>; entries?: JournalEntry[] } = {}) {
  const entries = opts.entries ?? OCTOBER;
  const told: Array<{ did: string; kind: string; title: string; body: string; link?: string }> = [];
  const companies: Record<string, unknown> = { ent_nl: opts.nl ?? NL, ent_bg: BG, ent_ke: KE, ent_partner: PARTNER };
  const books = {
    journal: (f?: { entityId?: string }) => entries.filter((e) => !f?.entityId || e.entityId === f.entityId),
    accountById: (id: string) => {
      const [, code, , ...cp] = id.split(':');
      return { code, ...(cp.length ? { counterparty: cp.join(':') } : {}) };
    },
  } as unknown as BooksService;
  const entities = { sisters: () => [opts.nl ?? NL, BG, KE], find: (id?: string) => (id ? companies[id] : undefined) } as unknown as EntityService;
  const mdps = { find: (id: string) => (id === HUB.mdpId ? HUB : undefined) } as unknown as MdpService;
  const agents = { find: (did: string) => (did === SHOP.did ? SHOP : undefined) } as unknown as AgentService;
  const drivers = { find: (did: string) => (did === COURIER.did ? COURIER : undefined) } as unknown as DriverService;
  const fleets = {
    get: (did: string) => {
      if (did !== FLEET.did) throw new Error('no such fleet');
      return FLEET;
    },
  } as unknown as FleetManagerService;
  const hub = { account: () => ({ live: opts.live ?? true }) } as unknown as PaymentHubService;
  const notifications = { notify: async (did: string, x: { kind: string; title: string; body: string; link?: string }) => void told.push({ did, kind: x.kind, title: x.title, body: x.body, link: x.link }) } as unknown as NotificationService;
  return { svc: new SelfBillingService(books, entities, mdps, agents, drivers, fleets, hub, undefined, notifications), told };
}

const NOV_2 = Date.parse('2026-11-02T09:00:00Z');

afterEach(() => useCountryRuleBook(undefined));

describe('self-billing: the pure parts', () => {
  it('a month’s work per party from the books: credited work and amounts taken back; a shop’s handling, not its top-ups; no payments', () => {
    // An earning that also moves a shop's balance (the shop paying for it): the courier's work, never a line of the shop's.
    const paidFromFloat = entry('ent_nl', 'driver-payout', '2026-10-09T10:00:00Z', [[acct('ent_nl', 'deposit.agent', 'did:glos:shop'), 700], [acct('ent_nl', 'payable.provider', 'did:glos:courier'), -700]], 'drv_3');
    const reader: SelfBillingBooks = {
      journal: (f) => [...OCTOBER, paidFromFloat].filter((e) => e.entityId === f?.entityId),
      accountById: (id) => {
        const [, code, , ...cp] = id.split(':');
        return { code: code as never, ...(cp.length ? { counterparty: cp.join(':') } : {}) };
      },
    };
    const groups = [...selfBilledLinesOf(reader, 'ent_nl', '2026-10').values()];
    const byPayee = Object.fromEntries(groups.map((g) => [g.payeeId, g.lines.map((l) => [l.what, l.amount, l.reference])]));
    expect(byPayee).toEqual({
      mdp_1: [['sorting', 1.21, 'p_1'], ['receiving', 2.42, 'arr_1']],
      'did:glos:courier': [['carriage', 20, 'drv_1'], ['carriage', 7, 'drv_3'], ['taken_back', -5, 'f_9']],
      'did:glos:shop': [['handling', 0.8, 'p_2']],
      'did:glos:fleet': [['carriage', 30, 'drv_2']],
    });
  });

  it('VAT: included with a VAT number in the company’s country; reverse-charged in another; none without one', () => {
    expect(vatOf({ supplierVat: 'NL1B01', supplierCountry: 'NL', companyCountry: 'NL', rate: 0.21 })).toBe('included');
    expect(vatOf({ supplierVat: 'BG3', supplierCountry: 'BG', companyCountry: 'NL', rate: 0.21 })).toBe('reverse');
    expect(vatOf({ supplierVat: ' ', supplierCountry: 'NL', companyCountry: 'NL', rate: 0.21 })).toBe('none');
    expect(vatOf({ supplierVat: 'NL1B01', supplierCountry: 'NL', companyCountry: 'NL', rate: 0 })).toBe('none');
    expect(selfBilledTotals([{ at: '', what: 'sorting', reference: '', amount: 121 }], 'included', 0.21)).toEqual({ gross: 121, net: 100, tax: 21 });
    expect(selfBilledTotals([{ at: '', what: 'sorting', reference: '', amount: 121 }], 'none', 0.21)).toEqual({ gross: 121, net: 121, tax: 0 });
  });
});

describe('self-billing: made once a month', () => {
  it('the month just ended, once per party: a hub, a courier, a shop, a fleet and a partner, each told; not Kenya, not September', async () => {
    const w = aWorld();
    const made = await w.svc.issueDue(NOV_2);
    const seen = made.map((i) => [i.entityId, i.payeeKind, i.payeeId, i.month, i.gross, i.vat]).sort();
    expect(seen).toEqual(
      [
        ['ent_bg', 'partner', 'ent_partner', '2026-10', 100, 'included'],
        ['ent_nl', 'courier', 'did:glos:courier', '2026-10', 15, 'none'],
        ['ent_nl', 'fleet', 'did:glos:fleet', '2026-10', 30, 'none'],
        ['ent_nl', 'hub', 'mdp_1', '2026-10', 3.63, 'none'],
        ['ent_nl', 'shop', 'did:glos:shop', '2026-10', 0.8, 'none'],
      ].sort(),
    );
    expect(made.filter((i) => i.entityId === 'ent_nl').map((i) => i.number).sort()).toEqual(['NL-2026-SB00001', 'NL-2026-SB00002', 'NL-2026-SB00003', 'NL-2026-SB00004']);
    expect(made.find((i) => i.payeeKind === 'partner')?.number).toBe('3000000001');
    expect(w.told.map((t) => t.did).sort()).toEqual(['did:glos:courier', 'did:glos:fleet', 'did:glos:hub', 'did:glos:partner', 'did:glos:shop']);
    expect(w.told.every((t) => t.kind === 'self_billed_invoice')).toBe(true);
    // 2026-12-23 — each opens its invoice, in the party's own app, in one tap.
    const linkTo = (kind: string) => made.find((i) => i.payeeKind === kind)!.invoiceId;
    expect(w.told.find((t) => t.did === 'did:glos:hub')?.link).toBe(`/?go=settings&invoices=${linkTo('hub')}`);
    expect(w.told.find((t) => t.did === 'did:glos:courier')?.link).toBe(`/?go=earnings&invoices=${linkTo('courier')}`);
    expect(w.told.find((t) => t.did === 'did:glos:partner')?.link).toBe(`/?go=money&invoices=${linkTo('partner')}`);
    expect(w.told.find((t) => t.did === 'did:glos:hub')?.title).toMatch(/^Invoice NL-2026-SB0000\d, made for you: your work in October 2026$/);
    expect(await w.svc.issueDue(NOV_2 + 3_600_000)).toEqual([]);
    // December looks at November only: October is never made twice, September never at all.
    expect(await w.svc.issueDue(Date.parse('2026-12-02T09:00:00Z'))).toEqual([]);
  });

  it('test money: a test series of its own', async () => {
    const w = aWorld({ live: false });
    const made = await w.svc.issueDue(NOV_2);
    expect(made.find((i) => i.payeeKind === 'hub')).toMatchObject({ test: true });
    expect(made.find((i) => i.payeeKind === 'hub')?.number).toMatch(/^TEST-NL-2026-SB0000\d$/);
    expect(made.find((i) => i.payeeKind === 'partner')?.number).toBe('TEST-BG-3000000001');
  });

  it('a country whose staff turned it off makes none', async () => {
    useCountryRuleBook(ruleBookOf({ NL: { self_billing: { on: false } } }));
    const made = await aWorld().svc.issueDue(NOV_2);
    expect(made.map((i) => i.entityId)).toEqual(['ent_bg']);
  });

  it('a real one waits for our own VAT number and address; counted as waiting, made on the next look once they are in', async () => {
    const bare = { ...NL, taxRegistration: undefined, record: { legalName: 'SeeBuyGet Nederland B.V.' } };
    const w = aWorld({ nl: bare });
    const made = await w.svc.issueDue(NOV_2);
    expect(made.filter((i) => i.entityId === 'ent_nl')).toEqual([]);
    expect(w.svc.waitingFor('ent_nl')).toBe(4);
  });

  it('the party’s own VAT number: the amount includes the VAT, split on the page; a number of another shape is refused', async () => {
    const w = aWorld();
    expect(() => w.svc.setDetails('hub', 'mdp_1', { vatNumber: 'NL!' })).toThrow(expect.objectContaining({ code: 'VALIDATION_FAILED' }));
    expect(w.svc.setDetails('hub', 'mdp_1', { vatNumber: 'nl 0012.34567 b01', name: 'Hub Utrecht B.V.' })).toMatchObject({ name: 'Hub Utrecht B.V.', vatNumber: 'NL001234567B01', editable: true });
    expect(() => w.svc.setDetails('partner', 'ent_partner', { vatNumber: 'BG1234' })).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    const made = await w.svc.issueDue(NOV_2);
    const hub = made.find((i) => i.payeeKind === 'hub')!;
    expect(hub).toMatchObject({ vat: 'included', rate: 0.21, gross: 3.63, net: 3, tax: 0.63, supplier: { name: 'Hub Utrecht B.V.', vatNumber: 'NL001234567B01' } });
    const page = w.svc.html(hub.invoiceId, 'hub', 'mdp_1');
    expect(page).toContain('Btw / VAT 21%');
    expect(page).not.toContain('Geen btw');
  });

  it('the page: marked self-billing in the country’s words, the party as supplier and our company as customer; only the party reads it', async () => {
    const w = aWorld();
    const made = await w.svc.issueDue(NOV_2);
    const shop = made.find((i) => i.payeeKind === 'shop')!;
    const page = w.svc.html(shop.invoiceId, 'shop', 'did:glos:shop');
    expect(page).toContain('<b>Factuur uitgereikt door afnemer / Self-billing</b>');
    expect(page).toContain('Van / From<br><b>Winkel De Hoek</b><br>Hoek 2, Utrecht');
    expect(page).toContain('Aan / To<br><b>SeeBuyGet Nederland B.V.</b><br>Herengracht 1, 1015 BA Amsterdam, NL<br>Btw-nummer / VAT number: NL000000001B01');
    expect(page).toContain('Pakketafhandeling / Parcel handling');
    expect(page).toContain('Geen btw: de leverancier heeft ons geen btw-nummer gegeven.');
    expect(page).toContain('binnen 30 dagen');
    expect(() => w.svc.html(shop.invoiceId, 'hub', 'mdp_1')).toThrow(expect.objectContaining({ code: 'NOT_FOUND' }));
    const partner = made.find((i) => i.payeeKind === 'partner')!;
    expect(w.svc.html(partner.invoiceId, 'partner', 'ent_partner')).toContain('Самофактуриране / Self-billing');
    expect(w.svc.viewFor('shop', 'did:glos:shop', 'NL')).toMatchObject({ on: true, invoices: [expect.objectContaining({ number: shop.number, vat: 'none' })], details: { name: 'Winkel De Hoek', editable: true } });
  });
});

/*
 * 2026-12-23 — THE REMINDER BEFORE THE MONTH ENDS (the owner: "yes, automate the reminder and notify staff"). Held to here: only in
 * the month's last five days, by day on the country's clock; only whoever is owed for this month and whose details are not complete;
 * once a month each, however many of our companies owe it; "no VAT number" said once is an answer; a partner's is its record; not
 * where the country makes no such invoice; staff are told a count, from the reminders kept, then of those left with two days to go.
 */
describe('self-billing: details asked before the month ends', () => {
  const OCT_27 = Date.parse('2026-10-27T09:30:00Z');
  const HOUR = 3_600_000;

  it('the pure parts: what is lacking, and where in its month a country is, on its own clock', () => {
    expect(detailsMissing({}, false)).toEqual(['address', 'vat_number']);
    expect(detailsMissing({ address: ' ', vatNumber: 'NL1' }, false)).toEqual(['address']);
    expect(detailsMissing({ address: 'Hoek 2' }, true)).toEqual([]);
    expect(monthBefore('2026-01')).toBe('2025-12');
    const at = (iso: string, country = 'NL') => reminderMoment(country, Date.parse(iso));
    expect(at('2026-10-26T12:00:00Z')).toEqual({ month: '2026-10', remind: false, last: false });
    expect(at('2026-10-27T07:59:00Z').remind).toBe(false); // 08:59 in Amsterdam
    expect(at('2026-10-27T08:00:00Z')).toEqual({ month: '2026-10', remind: true, last: false });
    expect(at('2026-10-27T19:00:00Z').remind).toBe(false); // 20:00
    expect(at('2026-10-30T07:59:00Z').last).toBe(false);
    expect(at('2026-10-30T08:00:00Z').last).toBe(true);
    expect(at('2026-10-31T02:00:00Z').last).toBe(true);
    // A short month, and one where it is already the next in the country while it is not yet here.
    expect(at('2027-02-24T12:00:00Z').remind).toBe(true);
    expect(at('2027-02-23T12:00:00Z').remind).toBe(false);
    expect(at('2026-10-31T23:30:00Z').month).toBe('2026-11');
  });

  it('each party owed this month whose details are not complete, once, opening them in its own app; not the complete, not before', async () => {
    const w = aWorld();
    expect(await w.svc.remindDue(Date.parse('2026-10-26T09:30:00Z'))).toBe(0);
    expect(await w.svc.remindDue(OCT_27)).toBe(4);
    // The partner's record holds its VAT number and address: nothing to ask. Kenya makes no such invoice.
    expect(w.told.map((t) => [t.did, t.kind, t.link]).sort()).toEqual([
      ['did:glos:courier', 'invoice_details', '/?go=earnings&invoices=details'],
      ['did:glos:fleet', 'invoice_details', '/?go=earnings&invoices=details'],
      ['did:glos:hub', 'invoice_details', '/?go=settings&invoices=details'],
      ['did:glos:shop', 'invoice_details', '/?go=earnings&invoices=details'],
    ]);
    expect(w.told[0].title).toBe('Your invoice for October 2026: details missing');
    expect(w.told[0].body).toMatch(/^Still missing: VAT number\. .*No VAT number\? Save without it, and we do not ask again\.$/);
    // Not again that month, nor for a second company that owes the same party.
    for (const later of [OCT_27 + HOUR, OCT_27 + 24 * HOUR, OCT_27 + 4 * 24 * HOUR]) expect(await w.svc.remindDue(later)).toBe(0);
    expect(w.told).toHaveLength(4);
  });

  it('one party owed by two of our companies: one reminder, and both companies’ staff count it', async () => {
    const both = [...OCTOBER, entry('ent_bg', 'driver-payout', '2026-10-11T10:00:00Z', [[acct('ent_bg', 'expense.provider_fees'), 900], [acct('ent_bg', 'payable.provider', 'did:glos:courier'), -900]], 'drv_bg')];
    const w = aWorld({ entries: both });
    expect(await w.svc.remindDue(OCT_27)).toBe(4);
    expect(w.told.filter((t) => t.did === 'did:glos:courier')).toHaveLength(1);
    expect(w.svc.detailsNotices(OCT_27)).toEqual([
      { entityId: 'ent_nl', country: 'NL', month: '2026-10', step: 'asked', count: 4 },
      { entityId: 'ent_bg', country: 'BG', month: '2026-10', step: 'asked', count: 1 },
    ]);
  });

  it('“no VAT number”, said by saving without one, is an answer: complete, not reminded, and off the staff list', async () => {
    const w = aWorld();
    expect(w.svc.viewFor('hub', 'mdp_1', 'NL').details.missing).toEqual(['vat_number']);
    expect(w.svc.setDetails('hub', 'mdp_1', { vatNumber: '' }).missing).toEqual([]);
    expect(await w.svc.remindDue(OCT_27)).toBe(3);
    expect(w.told.some((t) => t.did === 'did:glos:hub')).toBe(false);
    expect(w.svc.detailsMissing(OCT_27).map((r) => r.kind)).toEqual(['courier', 'fleet', 'shop']);
  });

  it('a partner is told its record lacks something, and where to give it; a tax number of any kind on it is its answer', async () => {
    const had = PARTNER.record;
    const w = aWorld();
    try {
      (PARTNER as { record: unknown }).record = { legalName: 'Partner BG ООД' };
      expect(w.svc.detailsMissing(OCT_27).find((r) => r.kind === 'partner')).toEqual({ entityId: 'ent_bg', country: 'BG', kind: 'partner', payeeId: 'ent_partner', name: 'Partner BG ООД', missing: ['address', 'vat_number'] });
      await w.svc.remindDue(OCT_27);
      expect(w.told.find((t) => t.did === 'did:glos:partner')).toMatchObject({ link: '/?go=money&invoices=details', body: expect.stringMatching(/^Still missing from your company’s record: address, VAT number\. Give it to your country’s office/) });
      (PARTNER as { record: unknown }).record = { ...had, taxRegistrations: [{ kind: 'other', number: '123' }] };
      expect(w.svc.detailsMissing(OCT_27).some((r) => r.kind === 'partner')).toBe(false);
    } finally {
      (PARTNER as { record: unknown }).record = had;
    }
  });

  it('staff: how many were reminded, then with two days to go how many are left; nothing once the month is over, or where it is off', async () => {
    const w = aWorld();
    expect(w.svc.detailsNotices(OCT_27)).toEqual([]);
    await w.svc.remindDue(OCT_27);
    expect(w.svc.detailsNotices(OCT_27)).toEqual([{ entityId: 'ent_nl', country: 'NL', month: '2026-10', step: 'asked', count: 4 }]);
    expect(w.svc.detailsMissing(OCT_27).find((r) => r.kind === 'courier')).toEqual({ entityId: 'ent_nl', country: 'NL', kind: 'courier', payeeId: 'did:glos:courier', name: 'Amos', missing: ['vat_number'], askedAt: new Date(OCT_27).toISOString(), times: 1 });
    w.svc.setDetails('courier', 'did:glos:courier', { vatNumber: 'NL001234567B01' });
    const OCT_30 = Date.parse('2026-10-30T09:30:00Z');
    expect(w.svc.detailsNotices(OCT_30)).toEqual([{ entityId: 'ent_nl', country: 'NL', month: '2026-10', step: 'last', count: 3 }]);
    useCountryRuleBook(ruleBookOf({ NL: { self_billing: { on: false } } }));
    expect(w.svc.detailsNotices(OCT_30)).toEqual([]);
    expect(w.svc.detailsMissing(OCT_30)).toEqual([]);
    useCountryRuleBook(undefined);
    expect(w.svc.detailsNotices(Date.parse('2026-11-01T09:30:00Z'))).toEqual([]);
    // Still on the staff list in the first days after: the month before is read too.
    expect(w.svc.detailsMissing(Date.parse('2026-11-02T09:30:00Z')).map((r) => r.kind)).toEqual(['fleet', 'hub', 'shop']);
  });

  /*
   * 2026-12-23 — THEY COME FIRST (the owner: "we can make it mandatory right? like not being able to continue/start"): no shift, and no
   * papers to staff, before they are in — where a company of ours makes the invoice and its country asks it.
   */
  it('come first: a courier starts no shift and a hub or a shop sends no papers without them; once saved, they do', () => {
    const w = aWorld();
    const refusedFirst = (fn: () => void) => expect(fn).toThrow(expect.objectContaining({ code: 'INVOICE_DETAILS_NEEDED', params: { field: 'vatNumber' } }));
    refusedFirst(() => w.svc.assertMayStart('did:glos:courier'));
    refusedFirst(() => w.svc.assertDetails('hub', 'mdp_1'));
    refusedFirst(() => w.svc.assertDetails('shop', 'did:glos:shop'));
    expect(w.svc.viewFor('hub', 'mdp_1', 'NL').details.needed).toBe(true);
    expect(w.svc.setDetails('hub', 'mdp_1', { vatNumber: '' }).needed).toBe(false);
    w.svc.setDetails('courier', 'did:glos:courier', { vatNumber: 'NL001234567B01' });
    w.svc.setDetails('shop', 'did:glos:shop', {});
    expect(() => {
      w.svc.assertDetails('hub', 'mdp_1');
      w.svc.assertDetails('shop', 'did:glos:shop');
      w.svc.assertMayStart('did:glos:courier');
    }).not.toThrow();
    // A partner's are its company record, which staff keep: never held here.
    expect(w.svc.needed('partner', 'ent_partner')).toEqual([]);
  });

  it('come first: not where the country turned it off, or makes no such invoice, or has no company of ours', () => {
    const w = aWorld();
    const courier = COURIER as { jurisdiction?: string };
    const was = courier.jurisdiction;
    try {
      for (const rule of [{ on: true, detailsFirst: false }, { on: false }]) {
        useCountryRuleBook(ruleBookOf({ NL: { self_billing: rule } }));
        expect(w.svc.needed('courier', 'did:glos:courier')).toEqual([]);
      }
      useCountryRuleBook(undefined);
      expect(w.svc.needed('courier', 'did:glos:courier')).toEqual(['vat_number']);
      for (const country of ['KE', 'FR', undefined]) {
        courier.jurisdiction = country;
        expect(w.svc.needed('courier', 'did:glos:courier')).toEqual([]);
      }
    } finally {
      useCountryRuleBook(undefined);
      courier.jurisdiction = was;
    }
  });

  it('come first for a fleet: its driver is told the office has to, and the office who stood waiting, once a day', async () => {
    const w = aWorld();
    const courier = COURIER as { managerDid?: string };
    try {
      courier.managerDid = 'did:glos:fleet';
      // What the driver cannot fill in never opens a form in the driver's app: another code, and nothing asked of the driver.
      expect(w.svc.needed('courier', 'did:glos:courier')).toEqual([]);
      const start = (at: number) => expect(() => w.svc.assertMayStart('did:glos:courier', at)).toThrow(expect.objectContaining({ code: 'CANNOT_COUPLE', message: expect.stringContaining('office') }));
      start(OCT_27);
      start(OCT_27 + HOUR);
      await Promise.resolve();
      expect(w.told).toEqual([expect.objectContaining({ did: 'did:glos:fleet', kind: 'invoice_details', title: 'Amos cannot start a shift: your invoice details are missing', link: '/?go=earnings&invoices=details' })]);
      start(OCT_27 + 24 * HOUR);
      await Promise.resolve();
      expect(w.told).toHaveLength(2);
      w.svc.setDetails('fleet', 'did:glos:fleet', { address: 'Depot 1', vatNumber: 'NL9' + '12345678' });
      expect(() => w.svc.assertMayStart('did:glos:courier', OCT_27)).not.toThrow();
    } finally {
      delete courier.managerDid;
    }
  });

  it('reminded again the next month it is owed for, with how many months running', async () => {
    const more = [...OCTOBER, entry('ent_nl', 'sort-labour', '2026-11-03T10:00:00Z', [[acct('ent_nl', 'expense.provider_fees'), 121], [acct('ent_nl', 'payable.provider', 'mdp_1'), -121]], 'p_9')];
    const w = aWorld({ entries: more });
    await w.svc.remindDue(OCT_27);
    expect(await w.svc.remindDue(Date.parse('2026-11-26T09:30:00Z'))).toBe(1);
    expect(w.told.filter((t) => t.did === 'did:glos:hub')).toHaveLength(2);
    expect(w.svc.detailsMissing(Date.parse('2026-11-26T09:30:00Z')).find((r) => r.kind === 'hub')).toMatchObject({ times: 2 });
    // The hours after change neither the day it was reminded nor the count.
    await w.svc.remindDue(Date.parse('2026-11-27T10:30:00Z'));
    expect(w.svc.detailsMissing(Date.parse('2026-11-27T10:30:00Z')).find((r) => r.kind === 'hub')).toMatchObject({ askedAt: '2026-11-26T09:30:00.000Z', times: 2 });
  });
});
