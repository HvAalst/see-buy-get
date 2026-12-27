import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import { bookedDue, collectionDue, counterBlock, counterMoney, counterPaid, orderDue, readFor, releaseDue, walkUpDue, type CounterDue, type CounterMoneyAsk } from './counterPay';
import { agentLedgerTypeWord, dueDetail, gateNotice, homeSummary, money } from './logic';
import type { AgentView, CollectView, GateView, IntakePreview, ParcelView, PhonePay } from './types';

/*
 * 2026-12-27 — PAID AT THE COUNTER WITHOUT CASH, where our own company sells (the owner: "We have to avoid cash payments, all money should
 * enter our system digital"). Held to here: it is by QR code or phone first and cash only where that was chosen for this very parcel;
 * no cash at all where the country takes none, or the shop's balance is too low for it; only a payment for this very thing, paid in
 * full at the price as it is now, takes it in; one for another parcel is the customer's money to give back; and with no signal it is
 * cash, or it waits.
 */
const due = (over: Partial<CounterDue> = {}): CounterDue => ({ for: 'take_in', ref: 'PUD-1', amount: 6, currency: 'EUR', ...over });
const pay = (over: Partial<PhonePay> = {}): PhonePay => ({ parcelId: 'PUD-1', for: 'take_in', paymentId: 'cp_1', state: 'asked', phoneEnds: '', byQr: true, amount: 6, currency: 'EUR', test: false, askedAt: '2026-12-27T09:00:00Z', ...over });
const TERMS = { counterPay: { by: 'qr' as const, currency: 'EUR' }, cashAccepted: true };
const ask = (over: Partial<CounterMoneyAsk> = {}) => counterMoney({ terms: TERMS, due: due(), pay: null, cashFor: '', moved: null, gate: { ok: true }, online: true, ...over });

describe('how it is paid', () => {
  it('nothing here where no payment without cash works, nothing is to be paid, or it is in another money: cash as before', () => {
    expect(ask({ terms: { cashAccepted: true } })).toBeNull();
    expect(ask({ terms: null })).toBeNull();
    expect(ask({ due: null })).toBeNull();
    expect(ask({ due: due({ amount: 0 }) })).toBeNull();
    expect(ask({ due: due({ currency: 'KES' }) })).toBeNull();
    // A price the counter does not know yet is asked for all the same.
    expect(ask({ due: due({ amount: null }) })?.way).toBe('digital');
  });

  it('by QR code or phone first; cash for the one parcel it was chosen for, never the next', () => {
    expect(ask()?.way).toBe('digital');
    expect(ask({ cashFor: 'take_in|PUD-1' })?.way).toBe('cash');
    expect(ask({ cashFor: 'take_in|PUD-1', due: due({ ref: 'PUD-2' }) })?.way).toBe('digital');
  });

  it('no signal: cash — but not where the country takes none, nor for what was paid already', () => {
    expect(ask({ online: false })?.way).toBe('cash');
    expect(ask({ online: false, terms: { ...TERMS, cashAccepted: false } })).toMatchObject({ way: 'digital', noCash: 'country' });
    expect(ask({ online: false, pay: pay({ state: 'paid' }) })?.way).toBe('digital');
  });

  it('no cash where the country takes none, or the balance is too low for it — which a collection does not ask', () => {
    expect(ask({ terms: { ...TERMS, cashAccepted: false }, cashFor: 'take_in|PUD-1' })).toMatchObject({ way: 'digital', noCash: 'country' });
    const low = { ok: false, paidOk: true };
    expect(ask({ gate: low, cashFor: 'take_in|PUD-1' })).toMatchObject({ way: 'digital', noCash: 'balance' });
    expect(ask({ gate: low, due: due({ for: 'collection' }), cashFor: 'collection|PUD-1' })).toMatchObject({ way: 'cash', noCash: null });
    // Closed for another reason: nothing is said of the balance.
    expect(ask({ gate: { ok: false } })?.noCash).toBeNull();
  });

  it('paid: only for this very thing, and only where it is enough for the price as it is now', () => {
    expect(counterPaid(ask({ pay: pay({ state: 'paid' }) }))).toBe('cp_1');
    expect(counterPaid(ask({ pay: pay() }))).toBeUndefined();
    expect(counterPaid(ask({ pay: pay({ state: 'paid' }), due: due({ for: 'booked' }) }))).toBeUndefined();
    const moved = { key: 'take_in|PUD-1', was: 6, now: 7 };
    const short = ask({ pay: pay({ state: 'paid' }), moved });
    expect(short).toMatchObject({ paid: false, due: { amount: 7 }, shown: 6 });
    expect(counterPaid(short)).toBeUndefined();
    expect(counterBlock(short, true, t)).toBe(t('agent.counterPay.moved', { now: money(7, 'EUR'), paid: money(6, 'EUR') }));
    // The counter shows another price since (a new weight): what the server said of the old one counts no more.
    expect(ask({ due: due({ amount: 9 }), moved })?.due.amount).toBe(9);
  });

  it('paid for another parcel: said as money to give back — not one still waiting, nor a partner’s payment', () => {
    expect(ask({ due: due({ ref: 'PUD-2' }), pay: pay({ state: 'paid' }) })?.other?.paymentId).toBe('cp_1');
    expect(ask({ due: due({ ref: 'PUD-2' }), pay: pay() })?.other).toBeNull();
    expect(ask({ due: due({ ref: 'PUD-2' }), pay: pay({ state: 'paid', for: undefined }) })?.other).toBeNull();
  });

  it('what it still needs, in words', () => {
    expect(counterBlock(null, true, t)).toBeNull();
    expect(counterBlock(ask({ cashFor: 'take_in|PUD-1' }), true, t)).toBeNull();
    expect(counterBlock(ask(), true, t)).toBe(t('agent.counterPay.first'));
    expect(counterBlock(ask({ pay: pay() }), true, t)).toBe(t('agent.counterPay.waiting'));
    expect(counterBlock(ask({ pay: pay({ byQr: undefined, phoneEnds: '123' }) }), true, t)).toBe(t('agent.accept.pay.waiting', { ends: '123' }));
    expect(counterBlock(ask({ pay: pay({ state: 'paid' }) }), true, t)).toBeNull();
    // Paid or not: only the server knows what was paid.
    expect(counterBlock(ask({ online: false, pay: pay({ state: 'paid' }) }), false, t)).toBe(t('agent.counterPay.needsSignal'));
  });
});

describe('what is to be paid', () => {
  it('a parcel with no booking: its price here, or the shop’s own where the country has none, or not known yet', () => {
    expect(walkUpDue(' pud-1 ', { gross: 6.25, currency: 'EUR' }, 9, 'EUR')).toEqual({ for: 'take_in', ref: 'PUD-1', amount: 6.25, currency: 'EUR' });
    expect(walkUpDue('PUD-1', null, 4.999, 'EUR')).toEqual({ for: 'take_in', ref: 'PUD-1', amount: 5, currency: 'EUR' });
    expect(walkUpDue('PUD-1', null, 0, 'EUR').amount).toBeNull();
  });

  it('a booked one: not where it was paid, a carrier sells it, a store sent it, or it is taken in already', () => {
    const pm = (over: Partial<IntakePreview> = {}) => ({ parcelId: 'PUD-1', kind: 'peer_send', intakeReady: true, cashDue: 6, currency: 'EUR', ...over }) as IntakePreview;
    expect(bookedDue(pm())).toEqual({ for: 'booked', ref: 'PUD-1', amount: 6, currency: 'EUR' });
    for (const not of [{ paidOnline: true }, { carrier: { name: 'Nile' } }, { kind: 'vendor_order' }, { intakeReady: false }]) expect(bookedDue(pm(not as never)), JSON.stringify(not)).toBeNull();
    expect(bookedDue(null)).toBeNull();
  });

  it('a collection: its way back and the days it waited together; the days alone are the shop’s own; two moneys at once are cash', () => {
    expect(collectionDue('PUD-1', { amount: 6, currency: 'EUR' }, 2.5, 'EUR')).toEqual({ for: 'collection', ref: 'PUD-1', amount: 8.5, currency: 'EUR' });
    expect(releaseDue({ parcelId: 'PUD-1', holdingOwed: 2.5, holdingCurrency: 'EUR' } as ParcelView)).toEqual({ for: 'collection', ref: 'PUD-1', amount: 2.5, currency: 'EUR', yours: true });
    expect(orderDue({ parcel: { parcelId: 'PUD-1' }, payAtCollection: { amount: 6, currency: 'EUR' }, currency: 'EUR' } as CollectView)).toEqual({ for: 'collection', ref: 'PUD-1', amount: 6, currency: 'EUR' });
    expect(collectionDue('PUD-1', { amount: 6, currency: 'EUR' }, 100, 'KES')).toBeNull();
    expect(collectionDue('PUD-1', undefined, 0, 'EUR')).toBeNull();
    expect(releaseDue(null)).toBeNull();
  });

  it('read again by itself: a prompt for three minutes, a code or a reference for as long as it stays open', () => {
    expect([readFor(pay()), readFor(pay({ byQr: undefined })), readFor(pay({ byQr: undefined, payRef: 'CP-7' }))]).toEqual([31 * 60_000, 3 * 60_000, 31 * 60_000]);
    // A partner's payment as it was.
    expect([readFor(pay({ for: undefined })), readFor(pay({ for: undefined, byQr: undefined }))]).toEqual([16 * 60_000, 3 * 60_000]);
  });
});

describe('the words around it', () => {
  const agent = { did: 'did:shop', status: 'active', balance: 2, currency: 'EUR' } as unknown as AgentView;
  const low = { ok: false, paidOk: true, code: 'WALLET_INSUFFICIENT', balance: 2, shortfall: 4 } as GateView;

  it('a balance too low for cash: still open for what is paid by phone or QR code', () => {
    expect(gateNotice(agent, low, t)).toEqual({ tone: 'warn', title: t('agent.logic.gateLowTitle'), detail: t('agent.counterPay.gateLow') });
    expect(gateNotice(agent, { ...low, paidOk: undefined }, t)?.detail).not.toBe(t('agent.counterPay.gateLow'));
    expect(homeSummary(agent, low, t)).toContain(t('agent.logic.homeCanAccept'));
    expect(homeSummary(agent, { ...low, paidOk: undefined }, t)).not.toContain(t('agent.logic.homeCanAccept'));
  });

  it('why it is paid as it is collected: no word of cash where it is paid by phone or QR code', () => {
    const back = { amount: 6, currency: 'EUR' };
    expect(dueDetail(back, undefined, t, false)).toBe(t('agent.counterPay.why.wayBack'));
    expect(dueDetail(back, 'KE', t, false)).toBe(t('agent.counterPay.why.abroad'));
    expect(dueDetail({ ...back, fromShop: true }, undefined, t, false)).toBe(t('agent.counterPay.why.uncollected'));
    expect(dueDetail({ ...back, fromShop: true, holding: 2, holdingDays: 3 }, undefined, t, false)).toBe(t('agent.counterPay.why.uncollectedDays', { amount: money(2, 'EUR'), days: 3 }));
    for (const why of [dueDetail(back, undefined, t, false), dueDetail(back, 'KE', t, false)]) expect(why.toLowerCase()).not.toContain('cash');
  });

  it('is named on the earnings', () => {
    expect(agentLedgerTypeWord('COUNTER_PAID', t)).toBe(t('agent.logic.ledgerCounterPaid'));
  });
});
