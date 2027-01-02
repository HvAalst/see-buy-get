import { Test } from '@nestjs/testing';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import type { EntityService } from '../../foundation/entity/entity.service';
import type { OperatorAccountService } from '../../foundation/entity/operator-account.service';
import { FundingService } from '../../foundation/funding/funding.service';
import { FUNDING_RAIL, type FundingPayer, type FundingRail, type RailPayment } from '../../foundation/funding/funding.types';
import type { FxService } from '../../foundation/money/fx.service';
import type { AgentService } from './agent.service';
import { useCountryRuleBook } from './country-checklist';
import { HandCreditService } from './hand-credit.service';
import { OwnReceiptService } from './own-receipt.service';
import { OWN_ASK_US_HOURS, OWN_LOOK_DAYS, OWN_TRIES } from './own-receipt.types';
import type { VendorService } from './vendor.service';
import type { WalletGateService } from './wallet-gate.service';
import { MediaService } from './media.service';
import type { NotificationService } from './notification.service';
import type { OwnPayer } from './own-receipt.types';

/**
 * 2027-01-01 — A SHOP FINDS ITS OWN PAYMENT with the number on its receipt, and since 2027-01-02 a store (own-receipt.types.ts). What these hold: into the wallet at once where
 * nothing speaks against it, and one of us looks first where something does; a number typed before the payment came waits for it; nobody guesses
 * their way to somebody else's money; and what never came is told to staff, and forgotten after its days.
 */
const AMINA = { name: 'Amina', key: 'operator:op-amina' };
const NOW = Date.parse('2027-01-01T10:00:00.000Z');
const HOUR = 3_600_000;
const reader = { active: true, role: 'operator', staffCountries: ['*'] } as unknown as IntrospectionResult;
const SARAH = 'did:shop:sarah';
const RIVER = 'did:shop:river';
const sarah: OwnPayer = { kind: 'agent', id: SARAH };
const river: OwnPayer = { kind: 'agent', id: RIVER };
const HANA: OwnPayer = { kind: 'vendor', id: 'ven_hana' };
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('a shop finds its own payment', () => {
  let funding: FundingService;
  let desk: HandCreditService;
  let own: OwnReceiptService;
  let credited: Array<[to: string, gross: number]>;
  let shops: Array<Record<string, unknown> & { did: string; shopName: string; country: string }>;
  let n: number;
  let media: MediaService;
  let told: Array<[did: string, body: string]>;
  /** The top-up fee their register has beside a payment, by its entry in the books. */
  let fees: Map<string, number>;
  const picture = (ownerDid = SARAH) => media.upload({ ownerDid, kind: 'payment_picture', dataUrl: PIXEL }).mediaId;

  const pay = (over: Partial<RailPayment> = {}): RailPayment => ({ provider: 'mpesa', providerRef: 'RJ84K2LMN0', amount: 400, currency: 'KES', fee: 0, paidAt: '2027-01-01T09:00:00.000Z', payerLabel: 'SARAH W', ...over });
  const came = (over: Partial<RailPayment> = {}) => funding.confirm(pay(over), NOW).unmatched!;
  const asks = (payerDid = SARAH, amount = 400) => funding.open({ payerKind: 'agent', payerDid, amount }, NOW - 2 * HOUR);

  beforeEach(async () => {
    n = 0;
    const rail = { provider: 'mpesa', open: async () => ({ reference: `SBG-${['K7QX', 'M2RT', 'W9ZC', 'H4NB'][n++]}-AAAA`, instructions: '' }) } as unknown as FundingRail;
    const moduleRef = await Test.createTestingModule({ providers: [FundingService, { provide: FUNDING_RAIL, useValue: rail }] }).compile();
    funding = moduleRef.get(FundingService);
    credited = [];
    shops = [
      { did: SARAH, shopName: 'Mama Sarah Shop', zone: 'Kawangware', country: 'KE', status: 'ACTIVE' },
      { did: RIVER, shopName: 'Riverside Corner', zone: 'Kibera', country: 'KE', status: 'ACTIVE' },
      { did: 'did:shop:lusaka', shopName: 'Lusaka Corner', zone: 'Kabwata', country: 'ZM', status: 'ACTIVE' },
    ];
    const find = (did: string) => shops.find((s) => s.did === did);
    const payer: FundingPayer = {
      resolve: (did: string) => ({ entityId: `ent_${find(did)?.country ?? 'KE'}`, currency: find(did)?.country === 'ZM' ? 'ZMW' : 'KES', label: find(did)?.shopName ?? did }),
      credit: (did, c) => {
        credited.push([did, c.gross]);
        return { entryId: `je_${credited.length}` };
      },
      reverse: () => ({ entryId: 'je_back' }),
    };
    funding.register('agent', payer);
    funding.register('vendor', payer);
    media = new MediaService();
    told = [];
    const agents = { list: () => shops, find, hasPhone: () => true, phoneForStaff: () => '+254700000001' } as unknown as AgentService;
    const stores = [{ vendorId: HANA.id, did: 'did:store:hana', name: 'Hana Fashion', country: 'KE', contactMobile: '+254700000002' }];
    const vendors = { list: () => stores, has: (id: string) => id === HANA.id, get: () => stores[0], topUpFeeOf: (_id: string, entry?: string) => fees.get(entry ?? '') ?? 0 } as unknown as VendorService;
    const notifications = { notify: async (did: string, x: { body: string }) => void told.push([did, x.body]) } as unknown as NotificationService;
    const entities = { get: (id: string) => ({ jurisdiction: id.replace('ent_', '') }) } as unknown as EntityService;
    const staff = { onStaff: () => [{ operatorId: 'op-brian', name: 'Brian', roles: ['money'], countries: ['*'] }] } as unknown as OperatorAccountService;
    const fx = { convert: (usd: number, _from: string, currency: string) => (currency === 'KES' ? usd * 129.4 : undefined) } as unknown as FxService;
    desk = new HandCreditService(funding, agents, vendors, entities, staff, undefined, fx, media);
    desk.onModuleInit();
    fees = new Map();
    const gate = { topUpFeeOf: (_did: string, entry?: string) => fees.get(entry ?? '') ?? 0 } as unknown as WalletGateService;
    own = new OwnReceiptService(funding, agents, vendors, desk, media, notifications, gate);
    own.onModuleInit();
  });
  afterEach(() => useCountryRuleBook(undefined));

  it('into the wallet at once, with nobody of ours, and what they had asked to pay is what it pays', async () => {
    const asked = await asks();
    came();
    expect(own.say(sarah, ' rj84 k2lm n0 ', NOW)).toMatchObject({ state: 'here', found: true, amount: 400, currency: 'KES' });
    expect(credited).toEqual([[SARAH, 400]]);
    expect(funding.get(asked.fundingId).status).toBe('confirmed');
    expect(own.of(sarah, NOW)).toEqual([]);
    // Typed once more, it is there already, and is not credited again.
    const again = own.say(sarah, 'RJ84K2LMN0', NOW);
    expect([again.state, again.found, credited.length]).toEqual(['here', undefined, 1]);
    // Staff read who found it, and never the number: taken back, it has to be asked for again.
    const past = desk.list(AMINA).past;
    expect(past).toEqual([expect.objectContaining({ state: 'credited', proof: 'own', by: 'Mama Sarah Shop' })]);
    expect(JSON.stringify(past)).not.toContain('RJ84K2LMN0');
  });

  it('a shop from before its country was written on its record is where we began: into the wallet at once as well', () => {
    delete (shops[0] as { country?: string }).country;
    came();
    expect(own.say(sarah, 'RJ84K2LMN0', NOW).state).toBe('here');
  });

  it('asked for another sum after they paid: that request is about another payment, and waits on', async () => {
    came();
    const later = await funding.open({ payerKind: 'agent', payerDid: SARAH, amount: 900 }, NOW + HOUR);
    expect(own.say(sarah, 'RJ84K2LMN0', NOW + 2 * HOUR).state).toBe('here');
    expect(funding.get(later.fundingId).status).toBe('awaiting');
  });

  describe('one of us looks first', () => {
    const looked = (id = SARAH) => {
      expect(own.say({ kind: 'agent', id }, 'RJ84K2LMN0', NOW).state).toBe('looks');
      expect(credited).toEqual([]);
    };
    it('above what the country sets for one person; the shop stands first in the steps, and two of us decide', () => {
      const u = came({ amount: 20_000 });
      looked();
      const sheet = desk.sheet(u.id, reader, AMINA);
      expect(sheet.likely[0]).toMatchObject({ id: SARAH, typedAt: new Date(NOW).toISOString() });
      expect(desk.list(AMINA).items[0].typedBy).toEqual(['Mama Sarah Shop']);
      expect(() => desk.credit(u.id, { kind: 'agent', payee: RIVER, proof: 'own' }, AMINA, NOW)).toThrow(/did not type/);
      expect(desk.credit(u.id, { kind: 'agent', payee: SARAH, proof: 'own' }, AMINA, NOW)).toMatchObject({ state: 'waits', row: { because: ['sum'] } });
    });
    it('the reference is nearly what somebody else was asked to pay with', async () => {
      const theirs = await asks(RIVER);
      came({ reference: `${theirs.reference.slice(0, -1)}B` });
      looked();
    });
    it('another shop typed the same number: neither has it by itself', () => {
      own.say(river, 'RJ84K2LMN0', NOW - HOUR);
      own.say(sarah, 'RJ84K2LMN0', NOW - HOUR);
      const u = came();
      expect(credited).toEqual([]);
      looked();
      expect(desk.sheet(u.id, reader, AMINA).likely.map((p) => p.name)).toEqual(['Riverside Corner', 'Mama Sarah Shop']);
    });
    it('it was taken back from somebody before', () => {
      const u = came();
      desk.credit(u.id, { kind: 'agent', payee: RIVER, proof: 'receipt', receipt: 'RJ84K2LMN0' }, AMINA, NOW);
      desk.takeBack(u.id, 'Another shop paid this, and called us.', AMINA, NOW);
      credited.length = 0;
      looked();
    });
    it('the shop is stopped, or the money is not that of its country', () => {
      shops[0].stoppedByStaff = { at: 'x' };
      came();
      looked();
      looked('did:shop:lusaka');
    });
    it('it waits for a second person already', () => {
      const u = came();
      desk.credit(u.id, { kind: 'agent', payee: RIVER, proof: 'word', why: 'They showed us the message on a video call.' }, AMINA, NOW);
      looked();
    });
  });

  it('typed before the payment came: it goes to the shop the moment it arrives', async () => {
    expect(own.say(sarah, 'RJ84K2LMN0', NOW).state).toBe('notYet');
    expect(own.of(sarah, NOW)).toEqual([expect.objectContaining({ receipt: 'RJ84K2LMN0', state: 'notYet' })]);
    funding.confirm(pay(), Date.now());
    expect(credited).toEqual([[SARAH, 400]]);
    expect(desk.list(AMINA).items).toEqual([]);
  });

  it('somebody else’s, sent back, or the reference we gave: said, with no sum of another account', async () => {
    const asked = await asks(SARAH, 700);
    expect(() => own.say(sarah, asked.reference, NOW)).toThrow(/reference you pay with/);
    expect(() => own.say(sarah, 'RJ8', NOW)).toThrow(/too short/);
    const u = came();
    desk.credit(u.id, { kind: 'agent', payee: RIVER, proof: 'receipt', receipt: 'RJ84K2LMN0' }, AMINA, NOW);
    const other = own.say(sarah, 'RJ84K2LMN0', NOW);
    expect(other).toEqual({ receipt: 'RJ84K2LMN0', at: new Date(NOW).toISOString(), state: 'other' });
    expect(own.forget(sarah, 'rj84k2lmn0', NOW)).toEqual([]);
  });

  it('nobody guesses: after so many numbers that are not theirs a right one is not told either, until tomorrow', () => {
    for (let i = 0; i < OWN_TRIES; i++) expect(own.say(sarah, `RJ00000${i}`, NOW).state).toBe('notYet');
    // One they typed before is looked at again, and taking one off gives no try back.
    expect(own.say(sarah, 'RJ000004', NOW).state).toBe('notYet');
    own.forget(sarah, 'RJ000004', NOW);
    came();
    expect(() => own.say(sarah, 'RJ84K2LMN0', NOW)).toThrow(/tomorrow/);
    expect(own.say(river, 'RJ000009', NOW).state).toBe('notYet');
    expect(own.say(sarah, 'RJ84K2LMN0', NOW + 24 * HOUR).state).toBe('here');
  });

  it('a day later and nothing came: staff look for it on the statement, at what the shop asked to pay; and after its days it is gone', async () => {
    const typed = Date.now();
    own.say(sarah, 'RJ84K2LMN0', typed);
    const asked = await funding.open({ payerKind: 'agent', payerDid: SARAH, amount: 400 }, typed);
    expect(own.notHere(typed + (OWN_ASK_US_HOURS - 1) * HOUR)).toEqual([]);
    expect(own.notHere(typed + OWN_ASK_US_HOURS * HOUR)).toEqual([expect.objectContaining({ who: `agent~${SARAH}`, kind: 'agent', name: 'Mama Sarah Shop', receipt: 'RJ84K2LMN0', fundingId: asked.fundingId, askedAmount: 400, currency: 'KES' })]);
    expect(own.of(sarah, typed + OWN_LOOK_DAYS * 24 * HOUR)).toEqual([]);
    own.notHere(typed + OWN_LOOK_DAYS * 24 * HOUR);
    expect(own.of(sarah, typed)).toEqual([]);
  });

  it('a store finds its own as a shop does, and staff can call it where one of us looks first', () => {
    came();
    expect(own.say(HANA, 'RJ84K2LMN0', NOW)).toMatchObject({ state: 'here', amount: 400 });
    expect(credited).toEqual([['ven_hana', 400]]);
    const large = came({ providerRef: 'RJ84K2LARGE', amount: 20_000 });
    expect(own.say(HANA, 'RJ84K2LARGE', NOW).state).toBe('looks');
    expect(desk.sheet(large.id, reader, AMINA).likely[0]).toMatchObject({ kind: 'vendor', id: 'ven_hana', typedAt: new Date(NOW).toISOString(), callHeld: true });
    expect(desk.reach(large.id, 'ven_hana', reader, 'x')).toEqual({ held: true, phone: '+254700000002' });
    expect(desk.credit(large.id, { kind: 'vendor', payee: 'ven_hana', proof: 'own' }, AMINA, NOW)).toMatchObject({ state: 'waits' });
  });

  it('what the top-up fee took off it is said with it, for a shop and for a store', () => {
    fees.set('je_1', 20);
    came();
    expect(own.say(sarah, 'RJ84K2LMN0', NOW)).toMatchObject({ state: 'here', amount: 400, fee: 20 });
    came({ providerRef: 'RJ84K2STORE' });
    fees.set('je_2', 23.2);
    expect(own.say(HANA, 'RJ84K2STORE', NOW)).toMatchObject({ state: 'here', amount: 400, fee: 23.2 });
    came({ providerRef: 'RJ84K2NOFEE' });
    expect(own.say(HANA, 'RJ84K2NOFEE', NOW)).not.toHaveProperty('fee');
  });

  describe('a picture with the number', () => {
    const kept = (ref: string) => media.get(ref)?.status === 'active';
    const shown = (ref: string) => own.show(sarah, 'RJ84K2LMN0', ref, SARAH);

    it('not arrived: one of us looks at once and not a day later; it credits nothing, and goes when the payment comes by itself', () => {
      own.say(sarah, 'RJ84K2LMN0');
      expect(own.notHere()).toEqual([]);
      const ref = picture();
      expect(shown(ref)).toEqual([expect.objectContaining({ state: 'notYet', picture: ref })]);
      expect(credited).toEqual([]);
      expect(own.notHere()).toEqual([expect.objectContaining({ receipt: 'RJ84K2LMN0', picture: ref })]);
      expect(own.picturesOf(`agent~${SARAH}`)).toEqual([ref]);
      funding.confirm(pay(), Date.now());
      expect(credited).toEqual([[SARAH, 400]]);
      expect([kept(ref), own.picturesOf(`agent~${SARAH}`)]).toEqual([false, []]);
    });

    it('taken again or taken off, the one before is deleted; and with the number it goes', () => {
      own.say(sarah, 'RJ84K2LMN0');
      const [first, second] = [picture(), picture()];
      shown(first);
      shown(second);
      expect([kept(first), kept(second)]).toEqual([false, true]);
      expect(own.show(sarah, 'RJ84K2LMN0', undefined, SARAH)[0].picture).toBeUndefined();
      expect(kept(second)).toBe(false);
      const third = picture();
      shown(third);
      own.forget(sarah, 'RJ84K2LMN0');
      expect(kept(third)).toBe(false);
      const fourth = picture();
      own.say(sarah, 'RJ84K2LMN0');
      shown(fourth);
      own.forgetPayer(sarah);
      expect([kept(fourth), own.of(sarah)]).toEqual([false, []]);
    });

    it('only their own, and only where somebody looks', () => {
      own.say(sarah, 'RJ84K2LMN0');
      expect(() => shown(picture(RIVER))).toThrow();
      expect(() => own.show(sarah, 'RJ84K2NONE', picture(), SARAH)).toThrow(/no longer waits/);
    });

    it('one of us decides with it: kept with the decision, for as long as what was written about it', () => {
      const u = funding.confirm(pay({ amount: 20_000 }), Date.now()).unmatched!;
      own.say(sarah, 'RJ84K2LMN0');
      const ref = picture();
      shown(ref);
      expect(desk.sheet(u.id, reader, AMINA).likely[0].picture).toBe(ref);
      const asked = desk.credit(u.id, { kind: 'agent', payee: SARAH, proof: 'own' }, AMINA);
      expect(asked.row!.picture).toBe(ref);
      desk.second(u.id, asked.row!.at, { name: 'Brian', key: 'operator:op-brian' });
      expect(own.of(sarah)).toEqual([]);
      own.forget(sarah, 'RJ84K2LMN0');
      expect([kept(ref), desk.list(AMINA).past[0].picture]).toEqual([true, ref]);
      expect(own.picturesOf(`agent~${SARAH}`)).toEqual([ref]);
      const months = (Date.parse(media.get(ref)!.expiresAt!) - Date.now()) / (30.4 * 24 * HOUR);
      expect(Math.round(months)).toBe(13);
      desk.list(AMINA, Date.now() + 400 * 24 * HOUR);
      expect(kept(ref)).toBe(false);
    });
  });

  it('one of us looked and it is not there: they hear it with what to do, a picture brings it back to us, and should it come it is theirs', () => {
    const who = `agent~${SARAH}`;
    own.say(sarah, 'RJ84K2LMN0');
    own.show(sarah, 'RJ84K2LMN0', picture(), SARAH);
    own.notOnStatement(who, 'RJ84K2LMN0', 'elsewhere', 'Amina');
    expect(told).toEqual([[SARAH, expect.stringContaining('went to another number')]]);
    expect(own.of(sarah)[0]).toMatchObject({ state: 'notFound', why: 'elsewhere' });
    expect(JSON.stringify(own.of(sarah))).not.toContain('Amina');
    expect(own.notHere()).toEqual([]);
    expect(() => own.notOnStatement(who, 'RJ84K2LMN0', 'notThere', 'Amina')).toThrow(/no longer waits/);
    own.show(sarah, 'RJ84K2LMN0', picture(), SARAH);
    expect(own.of(sarah)[0].state).toBe('notYet');
    expect(own.notHere()).toHaveLength(1);
    own.notOnStatement(who, 'RJ84K2LMN0', 'notThere', 'Amina');
    funding.confirm(pay(), Date.now());
    expect(credited).toEqual([[SARAH, 400]]);
  });
});
