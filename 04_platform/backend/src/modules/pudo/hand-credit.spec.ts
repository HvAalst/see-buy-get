import { Test } from '@nestjs/testing';
import { randomBytes } from 'crypto';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import type { EntityService } from '../../foundation/entity/entity.service';
import type { OperatorAccountService } from '../../foundation/entity/operator-account.service';
import { FundingService } from '../../foundation/funding/funding.service';
import { FUNDING_RAIL, type FundingPayer, type FundingRail, type RailPayment } from '../../foundation/funding/funding.types';
import type { FxService } from '../../foundation/money/fx.service';
import type { AgentService } from './agent.service';
import { ruleBookOf, useCountryRuleBook } from './country-checklist';
import { HandCreditService } from './hand-credit.service';
import type { HandCreditDto } from './hand-credit.types';
import type { VendorService } from './vendor.service';

/**
 * 2027-01-01 — MONEY CREDITED ON OUR WORD (hand-credit.types.ts). What these hold: the server sees for itself that it fits or a second person
 * reads it too; two people above what a country sets, by every door; the request they made is what is paid, so it cannot be paid again; a payment
 * taken back waits for a name again; and one that is nobody's leaves with the number on its receipt.
 */
const AMINA = { name: 'Amina', key: 'operator:op-amina' };
const BRIAN = { name: 'Brian', key: 'operator:op-brian' };
const WHY = 'They sent us a picture of the message from M-Pesa.';
const NOW = Date.parse('2027-01-01T10:00:00.000Z');
const reader = { active: true, role: 'operator', staffCountries: ['*'] } as unknown as IntrospectionResult;

describe('money credited on our word', () => {
  let funding: FundingService;
  let desk: HandCreditService;
  let credited: Array<{ to: string; gross: number; reference: string }>;
  let reversed: string[];

  const SHOPS = [
    { did: 'did:shop:sarah', shopName: 'Mama Sarah Shop', zone: 'Kawangware', country: 'KE', status: 'ACTIVE' },
    { did: 'did:shop:sarah2', shopName: 'Sarah & Sons', zone: 'Kibera', country: 'KE', status: 'ACTIVE' },
    { did: 'did:shop:lusaka', shopName: 'Sarah Lusaka', zone: 'Kabwata', country: 'ZM', status: 'ACTIVE' },
  ];
  const pay = (over: Partial<RailPayment> = {}): RailPayment => ({ provider: 'mpesa', providerRef: `RJ${randomBytes(4).toString('hex').toUpperCase()}`, amount: 400, currency: 'KES', fee: 0, paidAt: '2027-01-01T09:00:00.000Z', payerLabel: 'SARAH W 2547*****678', ...over });
  /** A payment that came without a name. */
  const came = (over: Partial<RailPayment> = {}) => funding.confirm(pay(over), NOW).unmatched!;
  const asks = (payerDid = 'did:shop:sarah', amount = 400) => funding.open({ payerKind: 'agent', payerDid, amount }, Date.parse('2027-01-01T08:50:00.000Z'));
  const to = (payee: string, over: Partial<HandCreditDto> = {}): HandCreditDto => ({ kind: 'agent', payee, proof: 'word', ...over });
  /** One sign of it wrong, as a thumb does. */
  const slip = (reference: string) => `${reference.slice(0, -1)}${reference.endsWith('A') ? 'B' : 'A'}`;

  beforeEach(async () => {
    const rail = { provider: 'mpesa', open: async () => ({ reference: `SBG-${randomBytes(2).toString('hex').toUpperCase()}-${randomBytes(2).toString('hex').toUpperCase()}`, instructions: '' }) } as unknown as FundingRail;
    const moduleRef = await Test.createTestingModule({ providers: [FundingService, { provide: FUNDING_RAIL, useValue: rail }] }).compile();
    funding = moduleRef.get(FundingService);
    credited = [];
    reversed = [];
    const payer: FundingPayer = {
      resolve: (did: string) => {
        const shop = SHOPS.find((s) => s.did === did);
        return { entityId: `ent_${shop?.country ?? 'KE'}`, currency: shop?.country === 'ZM' ? 'ZMW' : 'KES', label: shop?.shopName ?? did };
      },
      credit: (did, c) => {
        credited.push({ to: did, gross: c.gross, reference: c.reference });
        return { entryId: `je_${credited.length}` };
      },
      reverse: (_did, r) => {
        reversed.push(r.reference);
        return { entryId: 'je_back' };
      },
    };
    funding.register('agent', payer);
    funding.register('person', { ...payer, resolve: () => ({ entityId: 'ent_KE', currency: 'KES', label: 'Load of Otieno' }) });
    const agents = { list: () => SHOPS, find: (did: string) => SHOPS.find((s) => s.did === did), hasPhone: () => true, phoneForStaff: () => '+254700000001' } as unknown as AgentService;
    const vendors = { list: () => [{ vendorId: 'ven_hana', name: 'Hana Fashion', country: 'KE' }], has: (id: string) => id === 'ven_hana', get: () => ({ vendorId: 'ven_hana', name: 'Hana Fashion', country: 'KE' }) } as unknown as VendorService;
    const entities = { get: (id: string) => ({ jurisdiction: id.replace('ent_', '') }) } as unknown as EntityService;
    const staff = {
      onStaff: () => [
        { operatorId: 'op-amina', name: 'Amina', roles: ['money'], countries: ['*'] },
        { operatorId: 'op-brian', name: 'Brian', roles: ['money'], countries: ['KE'] },
        { operatorId: 'op-zara', name: 'Zara', roles: ['money'], countries: ['ZM'] },
        { operatorId: 'op-sam', name: 'Sam', roles: ['support'], countries: ['*'] },
      ],
    } as unknown as OperatorAccountService;
    const fx = { convert: (usd: number, _from: string, currency: string) => (currency === 'KES' ? usd * 129.4 : undefined) } as unknown as FxService;
    desk = new HandCreditService(funding, agents, vendors, entities, staff, undefined, fx);
    desk.onModuleInit();
  });
  afterEach(() => useCountryRuleBook(undefined));

  describe('what one of us reads', () => {
    it('why it has no name, who asked for a sum like it, and never the number on its receipt', async () => {
      const request = await asks();
      await asks('did:shop:sarah2', 900);
      const u = came({ providerRef: 'RJ84K2LMN0', reference: slip(request.reference) });
      const sheet = desk.sheet(u.id, reader, AMINA);
      expect(sheet).toMatchObject({ kind: 'unnamed', amount: 400, because: 'unknownReference', from: 'SARAH W 2547*****678', receiptStarts: 'RJ8', seconds: ['Brian'] });
      expect(sheet.likely.map((p) => [p.name, p.signsApart, p.sameSum])).toEqual([['Mama Sarah Shop', 1, true], ['Sarah & Sons', undefined, undefined]]);
      expect(JSON.stringify(sheet)).not.toContain('RJ84K2LMN0');
      expect(JSON.stringify(desk.list(AMINA))).not.toContain('RJ84K2LMN0');
      expect(desk.sameReceipt(u.id, 'rj84 k2lm n0')).toBe(true);
      expect(desk.sameReceipt(u.id, 'RJ84K2LMN1')).toBe(false);
    });

    it('a request that closed is still looked at where the sum or the reference says so, and not for ever', async () => {
      const closed = await asks();
      funding.expire(closed.fundingId, 'nobody paid it');
      const old = await funding.open({ payerKind: 'agent', payerDid: 'did:shop:sarah2', amount: 400 }, Date.parse('2026-12-01T09:00:00.000Z'));
      funding.expire(old.fundingId, 'nobody paid it');
      expect(desk.sheet(came().id, reader, AMINA).likely.map((p) => [p.name, p.askedOver])).toEqual([['Mama Sarah Shop', true]]);
    });

    it('shops and stores by any word of their name, only where that money is paid, and only where the reader works', () => {
      const u = came();
      expect(desk.find(u.id, 'sarah', reader).map((p) => p.name)).toEqual(['Mama Sarah Shop', 'Sarah & Sons']);
      expect(desk.find(u.id, 'hana', reader)).toEqual([expect.objectContaining({ kind: 'vendor', id: 'ven_hana' })]);
      expect(desk.find(u.id, 's', reader)).toEqual([]);
      // Renamed lately: found by the name it had, which stands beside the one it has.
      const shop = SHOPS[1] as { formerNames?: Array<{ name: string; until: string }> };
      shop.formerNames = [{ name: 'Old Market Stall', until: new Date().toISOString() }];
      expect(desk.find(u.id, 'old market', reader)).toEqual([expect.objectContaining({ name: 'Sarah & Sons', formerly: 'Old Market Stall' })]);
      delete shop.formerNames;
      // One from before its country was written on its record is found where we began.
      const old = SHOPS[0] as { country?: string };
      delete old.country;
      expect(desk.find(u.id, 'mama', reader)).toEqual([expect.objectContaining({ name: 'Mama Sarah Shop', country: 'KE' })]);
      old.country = 'KE';
      expect(desk.find(u.id, 'sarah', { ...reader, revocationKey: 'operator:op-zara', staffCountries: ['ZM'] } as IntrospectionResult)).toEqual([]);
    });
  });

  describe('whose it is', () => {
    it('the number they read from their receipt, and a sum below what the country sets: one of us', () => {
      const u = came({ providerRef: 'RJ84K2LMN0' });
      expect(() => desk.credit(u.id, to('did:shop:sarah', { proof: 'receipt', receipt: 'RJ84K2LMN9' }), AMINA, NOW)).toThrow(/not the number on the receipt/);
      expect(desk.credit(u.id, to('did:shop:sarah', { proof: 'receipt', receipt: 'rj84k2lmn0' }), AMINA, NOW)).toMatchObject({ state: 'credited', row: { to: { name: 'Mama Sarah Shop' }, by: 'Amina' } });
      expect(credited).toEqual([{ to: 'did:shop:sarah', gross: 400, reference: 'RJ84K2LMN0' }]);
      expect(desk.list(AMINA)).toMatchObject({ items: [], waits: [], past: [{ state: 'credited' }] });
    });

    it('their own reference with a slip in it, beside the very sum: one of us; another sum, and it is no proof', async () => {
      const request = await asks();
      const other = came({ amount: 300, reference: slip(request.reference) });
      const said = { proof: 'near' as const, fundingId: request.fundingId };
      expect(() => desk.credit(other.id, to('did:shop:sarah', said), AMINA, NOW)).toThrow();
      const u = came({ reference: slip(request.reference) });
      expect(desk.credit(u.id, to('did:shop:sarah', said), AMINA, NOW).state).toBe('credited');
      // THEIR REQUEST is what is paid: it waited on, and could be paid a second time from a statement.
      expect(funding.get(request.fundingId)).toMatchObject({ status: 'confirmed', confirmedAmount: 400 });
      expect(() => desk.fromStatement(request.fundingId, 'BANK-1', 400, undefined, AMINA, NOW)).toThrow();
      expect(credited).toHaveLength(1);
    });

    it('a word of somebody: with how we know, and a second person who is not the one who asked', () => {
      const u = came();
      expect(() => desk.credit(u.id, to('did:shop:sarah', { why: 'she called' }), AMINA, NOW)).toThrow();
      const asked = desk.credit(u.id, to('did:shop:sarah', { why: WHY }), AMINA, NOW);
      expect(asked).toMatchObject({ state: 'waits', row: { because: ['word'], why: WHY, yours: true } });
      expect(credited).toEqual([]);
      expect(desk.list(BRIAN)).toMatchObject({ items: [{ id: u.id, waits: true }], waits: [{ yours: false, by: 'Amina' }] });
      expect(() => desk.second(u.id, asked.row!.at, AMINA, NOW)).toThrow();
      expect(() => desk.second(u.id, '2026-12-31T00:00:00.000Z', BRIAN, NOW)).toThrow();
      // Nobody asks twice, and nobody decides beside the asking.
      expect(() => desk.credit(u.id, to('did:shop:sarah2', { why: WHY }), BRIAN, NOW)).toThrow();
      expect(desk.second(u.id, asked.row!.at, BRIAN, NOW + 60_000)).toMatchObject({ state: 'credited', row: { by: 'Amina', second: 'Brian' } });
      expect(credited).toHaveLength(1);
      expect(funding.unmatchedPayment(u.id)?.appliedBy).toBe('Amina, Brian');
      expect(() => desk.second(u.id, asked.row!.at, BRIAN, NOW)).toThrow();
      expect(desk.answers(NOW + 120_000)).toEqual([expect.objectContaining({ became: 'credited', staffId: 'op-amina', country: 'KE' })]);
    });

    it('a no of the second person: nothing credited, it waits for a name again, and why stands beside it', () => {
      const u = came();
      const asked = desk.credit(u.id, to('did:shop:sarah', { why: WHY }), AMINA, NOW);
      expect(() => desk.notThis(u.id, asked.row!.at, 'no', BRIAN, NOW)).toThrow();
      expect(desk.notThis(u.id, asked.row!.at, 'The picture shows another day than this payment.', BRIAN, NOW)).toEqual({ state: 'again' });
      expect(desk.sheet(u.id, reader, AMINA)).toMatchObject({ before: 'The picture shows another day than this payment.' });
      expect(desk.list(AMINA)).toMatchObject({ items: [{ id: u.id }], waits: [], past: [] });
      expect(desk.credit(u.id, to('did:shop:sarah2', { why: WHY }), AMINA, NOW + 1000).state).toBe('waits');
    });

    it('a load or a door is paid only through what they asked to pay', async () => {
      const u = came();
      expect(() => desk.credit(u.id, { kind: 'person', payee: 'load_1', proof: 'word', why: WHY }, AMINA, NOW)).toThrow();
      const request = await funding.open({ payerKind: 'person', payerDid: 'load_1', amount: 400 }, NOW - 600_000);
      expect(() => desk.credit(u.id, { kind: 'person', payee: 'load_2', fundingId: request.fundingId, proof: 'word', why: WHY }, AMINA, NOW)).toThrow();
      expect(desk.credit(u.id, { kind: 'person', payee: 'load_1', fundingId: request.fundingId, proof: 'word', why: WHY }, AMINA, NOW).state).toBe('waits');
    });

    it('never in another money than it came in', () => {
      const u = came({ providerRef: 'RJ84K2LMN0' });
      expect(() => desk.credit(u.id, to('did:shop:lusaka', { proof: 'receipt', receipt: 'RJ84K2LMN0' }), AMINA, NOW)).toThrow(/exchange rate|ZMW/);
      expect(credited).toEqual([]);
    });
  });

  describe('a large sum', () => {
    it('two of us however well it is known: about a hundred dollars, or what the country sets, or always', () => {
      const big = came({ providerRef: 'RJBIG00001', amount: 13_001 });
      const proof = { proof: 'receipt' as const, receipt: 'RJBIG00001' };
      expect(desk.credit(big.id, to('did:shop:sarah', proof), AMINA, NOW)).toMatchObject({ state: 'waits', row: { because: ['sum'], to: { twoAbove: 13_000 } } });
      useCountryRuleBook(ruleBookOf({ KE: { hand_credits: { above: 0 } } }));
      const small = came({ providerRef: 'RJSMALL001', amount: 5 });
      expect(desk.credit(small.id, to('did:shop:sarah', { ...proof, receipt: 'RJSMALL001' }), AMINA, NOW).state).toBe('waits');
      // No rate for that money: always two.
      const zambian = came({ providerRef: 'RJZAMBIA01', amount: 5, currency: 'ZMW' });
      expect(desk.credit(zambian.id, to('did:shop:lusaka', { ...proof, receipt: 'RJZAMBIA01' }), AMINA, NOW).state).toBe('waits');
      expect(credited).toEqual([]);
    });

    it('…by the doors beside this one too: typed from a statement, and straight at the old one', async () => {
      const request = await asks('did:shop:sarah', 20_000);
      expect(desk.fromStatement(request.fundingId, 'BANK-77', 20_000, undefined, AMINA, NOW)).toMatchObject({ state: 'waits', row: { kind: 'statement', receipt: 'BANK-77' } });
      expect(() => funding.assertOneMay('ent_KE', 'KES', 20_000)).toThrow();
      expect(() => funding.assertOneMay('ent_KE', 'KES', 400)).not.toThrow();
      const asked = desk.list(BRIAN).waits[0];
      expect(desk.sheet(request.fundingId, reader, BRIAN)).toMatchObject({ kind: 'statement', amount: 20_000, ask: { receipt: 'BANK-77', yours: false } });
      expect(desk.second(request.fundingId, asked.at, BRIAN, NOW).state).toBe('credited');
      expect(funding.get(request.fundingId)).toMatchObject({ status: 'confirmed', confirmedAmount: 20_000, providerRef: 'BANK-77' });
      expect(desk.list(BRIAN).past).toEqual([expect.objectContaining({ id: request.fundingId, by: 'Amina', second: 'Brian' })]);
    });

    it('a no to one typed from a statement: nothing stands there as credited, and the request waits on', async () => {
      const request = await asks('did:shop:sarah', 20_000);
      const asked = desk.fromStatement(request.fundingId, 'BANK-78', 20_000, undefined, AMINA, NOW);
      expect(desk.notThis(request.fundingId, asked.row!.at, 'It does not stand on the statement of that day.', BRIAN, NOW)).toEqual({ state: 'again' });
      expect(() => desk.sheet(request.fundingId, reader, AMINA)).toThrow();
      expect([funding.get(request.fundingId).status, credited, desk.list(AMINA).past]).toEqual(['awaiting', [], []]);
    });

    it('a shop with no account to credit is refused before a second person is asked', () => {
      funding.register('agent', { resolve: () => { throw new Error('no account here'); }, credit: () => ({ entryId: '' }), reverse: () => ({ entryId: '' }) });
      const u = came({ amount: 20_000 });
      expect(() => desk.credit(u.id, to('did:shop:sarah', { proof: 'word', why: 'The owner showed the message on the phone.' }), AMINA, NOW)).toThrow('no account here');
      expect(desk.list(AMINA).waits).toEqual([]);
    });

    it('a statement’s receipt that came by itself is not credited a second time', async () => {
      const request = await asks();
      came({ providerRef: 'RJ84K2LMN0' });
      expect(() => desk.fromStatement(request.fundingId, 'rj84k2lmn0', 400, undefined, AMINA, NOW)).toThrow();
      expect(credited).toEqual([]);
    });
  });

  it('taken back: from whoever was credited, by the mirror of that entry, and it waits for a name again', async () => {
    const request = await asks();
    const u = came({ providerRef: 'RJ84K2LMN0' });
    desk.credit(u.id, to('did:shop:sarah', { proof: 'receipt', receipt: 'RJ84K2LMN0', fundingId: request.fundingId }), AMINA, NOW);
    expect(() => desk.takeBack(u.id, 'oops', BRIAN, NOW)).toThrow();
    expect(desk.takeBack(u.id, 'The receipt was of the shop next door, they called.', BRIAN, NOW + 1000)).toMatchObject({ state: 'again', row: { state: 'takenBack', backBy: 'Brian' } });
    expect(reversed).toEqual(['RJ84K2LMN0']);
    expect(desk.list(AMINA)).toMatchObject({ items: [{ id: u.id }], past: [{ state: 'takenBack' }] });
    expect(desk.sheet(u.id, reader, AMINA)).toMatchObject({ before: 'The receipt was of the shop next door, they called.' });
    expect(() => desk.takeBack(u.id, 'The receipt was of the shop next door, they called.', BRIAN, NOW)).toThrow();
    expect(desk.answers(NOW + 2000)).toEqual([expect.objectContaining({ became: 'back', staffId: 'op-amina' })]);
    expect(desk.credit(u.id, to('did:shop:sarah2', { proof: 'receipt', receipt: 'RJ84K2LMN0' }), AMINA, NOW + 3000).state).toBe('credited');
    expect(credited.map((c) => c.to)).toEqual(['did:shop:sarah', 'did:shop:sarah2']);
  });

  it('nobody’s of ours: it goes back with the number on that receipt, always by two, and then waits no more', () => {
    const u = came({ providerRef: 'RJ84K2LMN0', amount: 5 });
    expect(() => desk.sendBack(u.id, 'RJ84K2LMN0', WHY, AMINA, NOW)).toThrow();
    expect(() => desk.sendBack(u.id, 'RK11A2BCD3', 'wrong', AMINA, NOW)).toThrow();
    const asked = desk.sendBack(u.id, 'RK11A2BCD3', 'They paid us by mistake and called to ask for it back.', AMINA, NOW);
    expect(asked).toMatchObject({ state: 'waits', row: { because: ['back'], receipt: 'RK11A2BCD3' } });
    expect(asked.row).not.toHaveProperty('to');
    expect(desk.second(u.id, asked.row!.at, BRIAN, NOW).state).toBe('returned');
    expect(credited).toEqual([]);
    expect(funding.unmatchedPayments()).toEqual([]);
    expect(funding.unmatchedPayment(u.id)).toMatchObject({ returnReceipt: 'RK11A2BCD3', returnedBy: 'Amina, Brian' });
    expect(() => desk.credit(u.id, to('did:shop:sarah', { why: WHY }), AMINA, NOW)).toThrow();
  });

  it('what waits is told until somebody asks, and what one of us wrote is forgotten after thirteen months', () => {
    const u = came();
    expect(desk.unnamed()).toEqual([expect.objectContaining({ id: u.id, currency: 'KES' })]);
    const asked = desk.credit(u.id, to('did:shop:sarah', { why: WHY }), AMINA, NOW);
    expect(desk.unnamed()).toEqual([]);
    expect(desk.staffWaiting()).toEqual([expect.objectContaining({ id: u.id, country: 'KE', first: AMINA })]);
    desk.second(u.id, asked.row!.at, BRIAN, NOW);
    expect(desk.list(AMINA, Date.parse('2028-01-30T00:00:00.000Z')).past).toHaveLength(1);
    expect(desk.list(AMINA, Date.parse('2028-02-02T00:00:00.000Z')).past).toEqual([]);
    expect(funding.unmatchedPayment(u.id)?.appliedBy).toBe('Amina, Brian');
  });
});
