import { describe, expect, it } from 'vitest';
import type { AccountChecked, AccountStaffView } from './partnerAccounts';
import { MONEY_STEPS, collectWorks, keptAtProvider, keptKey, moneySteps, moneyStepToOpen, nextPayout, waitingKey, waitsForMe, type MoneyFacts, type PayAccount } from './partnerMoneySteps';

/*
 * 2027-01-01 — A PARTNER'S BANK ACCOUNT AND ITS PAYMENT KEY (partnerMoneySteps.ts): whose turn it is at each step, from what the server has.
 * Held to here: what waits for the reader opens first; nobody is sent to do what only a colleague, or the partner itself, can do; and a step
 * that a country does not have is said to be not needed instead of standing open for good.
 */
const checked = (over: Partial<AccountChecked> = {}): AccountChecked => ({ accountId: 'pba_1', bankName: 'Revolut Business', holder: 'SOFIA PARCELS', ends: '5678', currency: 'EUR', givenAt: '2027-01-01T08:00:00Z', givenBy: 'Ivana D.', number: 'BG80BNBG96611020345678', documentId: 'doc_1', ...over });
const facts = (account: Partial<AccountStaffView> = {}, pay: Partial<PayAccount> = {}): MoneyFacts => ({
  account: { entityId: 'sofia', name: 'Sofia Parcels', country: 'BG', legalName: 'Sofia Parcels OOD', wanted: 'needed', currency: 'EUR', history: [], ...account },
  pay: { provider: 'mollie', test: true, currency: 'EUR', ready: [], feeOwed: 0, payoutProvider: 'revolut', paysTo: 'bank', payoutTest: true, collectProvider: 'mollie', collect: { connected: false }, ...pay } as PayAccount,
});
const states = (f: MoneyFacts) => Object.fromEntries(moneySteps(f).map((s) => [s.key, s.state]));
const opens = (f: MoneyFacts) => moneyStepToOpen(moneySteps(f), f);
const live = { keyEnds: '5678', keyTest: false, keyBy: 'Ivana D.', keyAt: '2027-01-01T09:00:00Z', liveBy: 'Brian Kamau', liveAt: '2027-01-01T10:00:00Z' };

describe('whose turn it is', () => {
  it('nobody gave an account: it waits for the partner, the key too, and our fee is what we can do meanwhile', () => {
    const f = facts();
    expect(states(f)).toEqual({ given: 'waits', check: 'todo', second: 'todo', counters: 'waits', key: 'todo', live: 'todo', fee: 'now' });
    // Everything rests on the account, so the steps open there and not at the fee.
    expect(opens(f)).toBe('given');
    expect(waitsForMe(f)).toBeNull();
  });

  it('given: the first check is ours; said to be right: a colleague of whoever said so', () => {
    const first = facts({ waiting: checked() });
    expect([states(first).check, states(first).second, opens(first)]).toEqual(['now', 'todo', 'check']);
    const other = facts({ waiting: checked({ firstBy: 'Amina Otieno' }) });
    expect([states(other).check, states(other).second, opens(other)]).toEqual(['done', 'now', 'second']);
    const mine = facts({ waiting: checked({ firstBy: 'Amina Otieno', firstMine: true }) });
    expect(states(mine).second).toBe('waits');
    expect(waitsForMe(mine)).toBeNull();
    // Two who both look after it cannot finish it between them.
    const contacts = facts({ waiting: checked({ firstBy: 'Amina Otieno', bothContacts: true }) });
    expect(states(contacts).second).toBe('waits');
    expect(waitsForMe(contacts)).toBeNull();
  });

  it('a key that waits goes before what is first in the row, except to whoever put it in', () => {
    const f = facts({ current: checked({ confirmedAt: '2027-01-01T09:00:00Z' }) }, { keyEnds: '1234', keyTest: false, keyBy: 'Ivana D.' });
    expect([states(f).key, states(f).live, opens(f)]).toEqual(['done', 'now', 'live']);
    const mine = facts({ current: checked() }, { keyEnds: '1234', keyTest: false, keyBy: 'Amina Otieno', keyMine: true });
    expect(states(mine).live).toBe('waits');
    expect(waitsForMe(mine)).toBeNull();
    expect(opens(mine)).toBe('fee');
  });

  it('a test key pays nobody: the key is still to be put in, and real money comes after it', () => {
    const f = facts({ current: checked() }, { keyEnds: '1234', keyTest: true });
    expect([states(f).key, states(f).live]).toEqual(['now', 'todo']);
    expect(waitingKey(f.pay)).toBeNull();
    expect(keptKey(f.pay)?.ends).toBe('1234');
  });

  it('a newer key beside the one that pays: that one waits, and the one in use is no longer asked about', () => {
    const f = facts({ current: checked() }, { ...live, next: { ends: '6789', by: 'Ivana D.', at: '2027-01-01T11:00:00Z' } as PayAccount['next'] });
    expect(waitingKey(f.pay)?.ends).toBe('6789');
    expect(opens(f)).toBe('live');
    expect(waitingKey(facts({}, live).pay)).toBeNull();
  });

  it('all of it done: nothing waits, and it opens at the last', () => {
    const f = facts({ current: checked() }, { ...live, feePct: 3, collect: { connected: true, sameCompany: 'yes' } as PayAccount['collect'] });
    expect(moneySteps(f).map((s) => s.state)).toEqual(MONEY_STEPS.map(() => 'done'));
    expect(opens(f)).toBe('fee');
  });
});

describe('what a country does not have', () => {
  it('no provider there: no counters, no key and no real money to switch on; the account and our fee stay', () => {
    const f = facts({}, { payoutProvider: undefined, collectProvider: undefined, collect: undefined });
    expect(states(f)).toEqual({ given: 'waits', check: 'todo', second: 'todo', counters: 'skip', key: 'skip', live: 'skip', fee: 'now' });
  });

  it('one that sells its own trips is paid by the sender itself: nothing here is needed', () => {
    const f = facts({ wanted: 'optional' });
    expect(moneySteps(f).map((s) => s.state)).toEqual(MONEY_STEPS.map(() => 'skip'));
    expect(waitsForMe(facts({ wanted: 'optional' }, { keyEnds: '1234', keyTest: false }))).toBeNull();
  });

  it('an account at another bank is said where the key pays only from the provider’s own', () => {
    expect([keptAtProvider('DSK Bank', 'revolut'), keptAtProvider('REVOLUT Bank UAB', 'revolut'), keptAtProvider('Револют', 'revolut'), keptAtProvider('CBE', 'telebirr'), keptAtProvider('CBE', undefined)]).toEqual([false, true, true, true, true]);
  });
});

describe('what its counters take, and when it pays', () => {
  it('works only as a live account of its own company that can be paid into; what our record lacks is ours to put right', () => {
    const c = (over: object) => ({ ...facts().pay, collect: { connected: true, canReceivePayments: true, sameCompany: 'yes', ...over } }) as PayAccount;
    expect(collectWorks(c({}))).toBe(true);
    for (const over of [{ connected: false }, { testmode: true }, { lostAt: '2027-01-01T08:00:00Z' }, { needsRegistration: true }, { canReceivePayments: false }, { sameCompany: 'no' }]) expect(collectWorks(c(over)), JSON.stringify(over)).toBe(false);
    expect(states(facts({ current: checked() }, { collect: { connected: true, needsRegistration: true } as PayAccount['collect'] })).counters).toBe('now');
  });

  it('once a day at 15:00 on the world’s clock: today before it, tomorrow from it on', () => {
    expect(nextPayout(Date.parse('2027-01-01T14:59:00Z'))).toBe('2027-01-01T15:00:00.000Z');
    expect(nextPayout(Date.parse('2027-01-01T15:00:00Z'))).toBe('2027-01-02T15:00:00.000Z');
    expect(nextPayout(Date.parse('2026-12-31T20:00:00Z'))).toBe('2027-01-01T15:00:00.000Z');
  });
});
