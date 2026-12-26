import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t, translatedLocales } from './i18n';
import { HandsBody, keySays, PaymentAccountBody, PayoutsBody, paymentState, type HubPaymentRow, type PartnerPayoutsView, type PaymentAccountRead } from '../apps/tower/screens/PartnerPaymentFold';

/*
 * 2026-11-20 — THE PARTNER'S PAYMENT ACCOUNT, SEEN (the payments plan, step 4a). What is held to here: staff see which provider
 * the partner's money goes through and that it is test money; what the account holds, or that the provider did not say;
 * that its own provider comes later, with its keys and two staff to switch it live; a try, with how the stand-in answers; and
 * every payment with where it stands — waiting, paid, or not paid and why — by the phone's last digits only.
 */
const tt = t as never;
const row = (over: Partial<HubPaymentRow> = {}): HubPaymentRow => ({ paymentId: 'hp_1', kind: 'in', reference: 'try_abc', amount: 250, currency: 'ETB', phoneEnds: '123', state: 'asked', test: true, askedAt: '2026-11-20T09:00:00Z', askedBy: 'Amina Otieno', ...over });
const read = (over: Partial<PaymentAccountRead['account']> = {}, payments: HubPaymentRow[] = [row()]): PaymentAccountRead => ({ account: { provider: 'stand-in', test: true, currency: 'ETB', ready: ['stand-in'], balance: 0, feeOwed: 0, ...over }, payments });

describe('where a payment stands, in words', () => {
  it('waiting, paid, or not paid — and why, where it is one the screens know', () => {
    expect(paymentState(row(), tt)).toBe('Waiting on the phone');
    expect(paymentState(row({ state: 'paid' }), tt)).toBe('Paid');
    expect(paymentState(row({ state: 'failed', why: 'declined' }), tt)).toBe('Not paid: declined on the phone');
    expect(paymentState(row({ state: 'failed', why: 'expired' }), tt)).toBe('Not paid: never answered');
    expect(paymentState(row({ state: 'failed' }), tt)).toBe('Not paid');
  });
});

describe('the fold, for our staff', () => {
  it('4e — what came in, went back and went out of the account, paid', () => {
    const html = renderToString(<PaymentAccountBody read={{ ...read({}, []), totals: { paidIn: 1250, givenBack: 250, paidOut: 65 } }} t={tt} />);
    expect(html).toMatch(/Paid in [^<]*1,250[^<]* · given back [^<]*250[^<]* · paid out [^<]*65/);
    expect(renderToString(<PaymentAccountBody read={read({}, [])} t={tt} />)).not.toContain('Paid in ');
  });

  it('the stand-in, test money, what it holds — and that the partner’s own provider comes later, switched live by two', () => {
    // No payments: only the account itself can say it is test money.
    const html = renderToString(<PaymentAccountBody read={read({ balance: 1250 }, [])} t={tt} onTry={() => undefined} />);
    expect(html).toContain('Stand-in');
    expect(html).toContain('Test money');
    expect(html).toMatch(/Holds [^<]*1,250/);
    expect(html).toContain('two of our staff switch it live');
    expect(html).toContain('no real money moves');
  });

  it('a try: phone and amount, how the stand-in answers — and each payment by the phone’s last digits, never the number', () => {
    const html = renderToString(<PaymentAccountBody read={read({}, [row(), row({ paymentId: 'hp_2', reference: 'PUD-1', askedBy: undefined, state: 'failed', why: 'declined', phoneEnds: '000' })])} t={tt} onTry={() => undefined} />);
    expect(html).toContain('Try a payment');
    expect(html).toContain('declined for a number ending in 0000');
    expect(html).toContain('Phone, with its country code');
    expect(html).toContain('Amount (ETB)');
    expect(html).toContain('A try by Amina Otieno');
    expect(html).toContain('Paid in · PUD-1');
    expect(html).toContain('Not paid: declined on the phone');
    expect(html).toContain('phone ending 123');
    expect(html).toContain('2026-11-20 09:00');
  });

  it('what it holds unknown where the provider did not say; no payments said as that', () => {
    const html = renderToString(<PaymentAccountBody read={read({ balance: undefined }, [])} t={tt} onTry={() => undefined} />);
    expect(html).toContain('What it holds is not known: the provider did not answer.');
    expect(html).toContain('No payments yet.');
  });

  it('a live account offers no try, and says nothing of the stand-in', () => {
    const html = renderToString(<PaymentAccountBody read={read({ provider: 'telebirr', test: false })} t={tt} onTry={() => undefined} />);
    expect(html).toContain('telebirr');
    expect(html).not.toContain('Try a payment');
    expect(html).not.toContain('two of our staff switch it live');
  });

  it('our fee (4b): what it is, who set it and when, what the partner owes so far — and a form to set it; each payment says its parcel and our fee on it', () => {
    const none = renderToString(<PaymentAccountBody read={read({}, [])} t={tt} onFee={() => undefined} />);
    expect(none).toContain('Our fee');
    expect(none).toContain('No fee set yet.');
    expect(none).toContain('a loan until a company of ours can invoice it');
    expect(none).toContain('Set the fee');
    const set = renderToString(
      <PaymentAccountBody
        read={read({ feePct: 3, feeSetBy: 'Amina Otieno', feeSetAt: '2026-11-20T10:00:00Z', feeOwed: 540 }, [row({ askedBy: undefined, reference: 'PUD-1', state: 'paid', usedFor: 'PUD-1', fee: 270 })])}
        t={tt}
      />,
    );
    expect(set).toContain('3% of every payment, set by Amina Otieno on 2026-11-20 10:00.');
    expect(set).toMatch(/Owed so far: [^<]*540/);
    expect(set).toContain('for PUD-1');
    expect(set).toMatch(/our fee [^<]*270/);
    // No form without the hand that sets it.
    expect(set).not.toContain('Set the fee');
  });

  it('its payouts (4c): what waits and why, what was paid, by whom when now — and paying out now', () => {
    const view: PartnerPayoutsView = {
      currency: 'ETB',
      waiting: 2,
      waitingAmount: 340,
      shortAmount: 300,
      paidAmount: 65,
      rows: [
        { payoutId: 'pp_1', payeeId: 'did:glos:courier', payeeKind: 'driver', amount: 300, currency: 'ETB', steps: 1, state: 'waiting', why: 'balance', day: '2026-11-20' },
        { payoutId: 'pp_2', payeeId: 'mdp_addis', payeeKind: 'hub', amount: 40, currency: 'ETB', steps: 2, state: 'waiting', why: 'no_number', day: '2026-11-20' },
        { payoutId: 'pp_3', payeeId: 'did:glos:shop-bole', payeeKind: 'shop', amount: 65, currency: 'ETB', steps: 3, state: 'paid', day: '2026-11-20', askedBy: 'Amina Otieno' },
      ],
    };
    const html = renderToString(<PayoutsBody payouts={view} t={tt} onPayNow={() => undefined} />);
    expect(html).toContain('Payouts to its hands');
    expect(html).toMatch(/2 wait: [^<]*340[^<]*\. Paid so far: [^<]*65/);
    expect(html).toContain('Pay out now');
    expect(html).toContain('Waits: the account does not hold enough');
    expect(html).toContain('Waits: no payout number yet');
    expect(html).toContain('>Paid<');
    expect(html).toContain('3 steps');
    expect(html).toContain('paid out now by Amina Otieno');
    expect(renderToString(<PayoutsBody payouts={{ ...view, rows: [] }} t={tt} />)).not.toContain('Pay out now');
  });

  it('sits on a partner’s own Money page, its words in every language', () => {
    // 2026-12-25 — a partner's money is on its own "Money" page, and no longer in its record.
    const screen = readFileSync(join('src', 'apps/tower/screens/MoneyScreen.tsx'), 'utf8');
    expect(screen).toMatch(/\{company\.kind === 'partner' && client \? \(\s*<>\s*(?:\{[^\n]*\n\s*)*(?:<Partner\w+Fold [^\n]*\n\s*){3}<PartnerPaymentFold entityId=\{company\.entityId\} /);
    expect(readFileSync(join('src', 'apps/tower/screens/CompanyRecordScreen.tsx'), 'utf8')).not.toMatch(/<PartnerPaymentFold/);
    const api = readFileSync(join('src', 'lib/sbg/personas/operator.ts'), 'utf8');
    expect(api).toMatch(/partnerPaymentAccount: \(entityId: string\) => sbg\.request\(\(c\) => c\.GET\('\/v1\/sbg\/entities\/\{entityId\}\/payment-account'/);
    expect(api).toMatch(/tryPartnerPayment: \(entityId: string, phone: string, amount: number\) =>\s*sbg\.request\(\(c\) => c\.POST\('\/v1\/sbg\/entities\/\{entityId\}\/payment-account\/try'/);
    expect(api).toMatch(/setPartnerFee: \(entityId: string, pct: number\) => sbg\.request\(\(c\) => c\.POST\('\/v1\/sbg\/entities\/\{entityId\}\/payment-account\/fee'/);
    expect(screen).toContain('setFee={(id, pct) => client.api.setPartnerFee(id, pct)}');
    expect(screen).toContain('loadPayouts={(id) => client.api.partnerPayouts(id)} payNow={(id) => client.api.payPartnerNow(id)}');
    expect(api).toMatch(/partnerPayouts: \(entityId: string\) => sbg\.request\(\(c\) => c\.GET\('\/v1\/sbg\/entities\/\{entityId\}\/partner-payouts'/);
    expect(api).toMatch(/payPartnerNow: \(entityId: string\) => sbg\.request\(\(c\) => c\.POST\('\/v1\/sbg\/entities\/\{entityId\}\/partner-payouts\/run'/);
    for (const locale of translatedLocales()) {
      const words = readFileSync(join('src', `shared/i18n/words/${locale}/tower.ts`), 'utf8');
      expect(words).toContain('"tower.partner.pay.tryHint"');
    }
  });
});

/*
 * 2026-11-25 — ROUTE PLAN PART 4, SEEN: how a partner's hands are paid — to bank accounts in the European Union, through the
 * provider its country uses — the key's standing in words (none, test, waiting for a second person, live), the key entered as a
 * password and never shown, the live switch offered only for a live key not switched on yet, and a payout by the account's last
 * digits.
 */
describe('paying its hands (route plan part 4)', () => {
  const bank = (over: Partial<PaymentAccountRead['account']> = {}) => read({ currency: 'EUR', paysTo: 'bank', payoutProvider: 'revolut', payoutTest: true, ...over }, []).account;

  it('says where its hands are paid and through whom; no provider for its country: test money', () => {
    const html = renderToString(<HandsBody a={bank()} t={tt} />);
    expect(html).toContain(t('tower.partner.pay.paysToBank'));
    expect(html).toContain('Revolut Business');
    expect(html).toContain(t('tower.partner.pay.keyNone'));
    const none = renderToString(<HandsBody a={read({ paysTo: 'phone' }, []).account} t={tt} />);
    expect(none).toContain(t('tower.partner.pay.paysToPhone'));
    expect(none).toContain(t('tower.partner.pay.noPayoutProvider'));
  });

  it('the key in words: test, waiting for a second person, live by whom', () => {
    expect(keySays(bank({ keyEnds: '6789', keyTest: true, keyBy: 'Staff Ann', keyAt: '2026-11-25T10:00:00Z' }), tt)).toBe('Test key …6789, entered by Staff Ann on 2026-11-25 10:00: test money only.');
    expect(keySays(bank({ keyEnds: '6789', keyTest: false, keyBy: 'Staff Ann', keyAt: '2026-11-25T10:00:00Z' }), tt)).toContain('waiting for a second person');
    expect(keySays(bank({ keyEnds: '6789', keyTest: false, keyBy: 'Staff Ann', keyAt: '2026-11-25T10:00:00Z', liveBy: 'Staff Ben', liveAt: '2026-11-25T11:00:00Z' }), tt)).toContain('switched on by Staff Ben on 2026-11-25 11:00: real money');
  });

  it('the key is typed as a password; the live switch only for a live key nobody switched on yet', () => {
    const typing = renderToString(<HandsBody a={bank()} t={tt} onKey={() => undefined} onLive={() => undefined} />);
    expect(typing).toMatch(/id="partner-payout-key"[^>]*type="password"|type="password"[^>]*id="partner-payout-key"/);
    expect(typing).not.toContain(t('tower.partner.pay.liveBtn'));
    const waiting = renderToString(<HandsBody a={bank({ keyEnds: '6789', keyTest: false, keyBy: 'Staff Ann' })} t={tt} onKey={() => undefined} onLive={() => undefined} />);
    expect(waiting).toContain(t('tower.partner.pay.liveBtn'));
    const live = renderToString(<HandsBody a={bank({ keyEnds: '6789', keyTest: false, keyBy: 'Staff Ann', liveBy: 'Staff Ben', payoutTest: false })} t={tt} onKey={() => undefined} onLive={() => undefined} />);
    expect(live).not.toContain(t('tower.partner.pay.liveBtn'));
    expect(live).toContain(t('tower.partner.pay.liveTag'));
  });

  it('a payout to a bank account by its last digits, and the two new waits in words', () => {
    const html = renderToString(<PaymentAccountBody read={read({ currency: 'EUR', paysTo: 'bank' }, [row({ kind: 'out', reference: 'pp_1', askedBy: undefined, toBank: true, phoneEnds: '678', currency: 'EUR', state: 'paid' })])} t={tt} />);
    expect(html).toContain('account ending 678');
    expect(html).not.toContain('phone ending 678');
    const waits = renderToString(<PayoutsBody payouts={{ currency: 'EUR', waiting: 2, waitingAmount: 50, shortAmount: 0, paidAmount: 0, rows: [{ payoutId: 'p1', payeeId: 'did:a', payeeKind: 'driver', amount: 20, currency: 'EUR', steps: 1, state: 'waiting', why: 'no_bank', day: '2026-11-25' }, { payoutId: 'p2', payeeId: 'did:b', payeeKind: 'shop', amount: 30, currency: 'EUR', steps: 1, state: 'waiting', why: 'bank_new', day: '2026-11-25' }] }} t={tt} />);
    expect(waits).toContain(t('tower.partner.pay.wait.no_bank'));
    expect(waits).toContain(t('tower.partner.pay.wait.bank_new'));
  });
});
