// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../../shared/i18n';
import { tap, withText } from '../../../shared/taps';
import { counterMoney, type CounterDue, type CounterMoneyAsk } from '../counterPay';
import { money } from '../logic';
import type { PhonePay } from '../types';
import { CounterPayCard, type CounterPayProps } from './CounterPayCard';

/*
 * 2026-12-27 — HOW IT IS PAID AT THIS COUNTER, TAPPED THROUGH (CounterPayCard.tsx). Held to here: the code or the prompt is asked with the
 * amount in it, only once everything else the parcel needs is there; cash is one tap away, and gone where it may not be taken; the
 * code to scan and the reference to pay by are shown; a payment is given back after being asked twice, also one for another parcel.
 */
let host: HTMLElement | null = null;
afterEach(async () => {
  if (host) await act(async () => render(null, host!));
  host?.remove();
  host = null;
});
const actions = { askCounterPay: vi.fn(async () => undefined), payInCash: vi.fn(), giveCounterPayBack: vi.fn(async () => undefined) };
const due: CounterDue = { for: 'take_in', ref: 'PUD-1', amount: 6, currency: 'EUR' };
const pay = (over: Partial<PhonePay> = {}): PhonePay => ({ parcelId: 'PUD-1', for: 'take_in', paymentId: 'cp_1', state: 'asked', phoneEnds: '', byQr: true, amount: 6, currency: 'EUR', test: false, askedAt: '2026-12-27T09:00:00Z', ...over });
const QR = { counterPay: { by: 'qr' as const, currency: 'EUR' }, cashAccepted: true };
const PHONE = { counterPay: { by: 'phone' as const, currency: 'EUR' }, cashAccepted: true };
async function draw(ask: Partial<CounterMoneyAsk> = {}, props: Partial<CounterPayProps> = {}) {
  vi.clearAllMocks();
  const online = ask.online ?? true;
  const m = counterMoney({ terms: QR, due, pay: null, cashFor: '', moved: null, gate: { ok: true }, online, ...ask });
  expect(m).not.toBeNull();
  host?.remove();
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => render(<CounterPayCard m={m!} online={online} busy={null} actions={actions} {...props} />, host!));
  return { el: host, m: m! };
}
const button = (words: string) => withText(host!, 'button', words) as HTMLButtonElement | undefined;
const choice = (words: string) => {
  const label = withText(host!, 'button, label', words);
  return (label?.querySelector('input') ?? label) as HTMLElement;
};
const EUR6 = money(6, 'EUR');

describe('asking', () => {
  it('a code with the amount in it, one tap; cash one tap away, for this parcel', async () => {
    const { m } = await draw();
    await tap(button(t('agent.counterPay.askQr', { amount: EUR6 })));
    expect(actions.askCounterPay).toHaveBeenCalledWith(m, '');
    await tap(choice(t('agent.counterPay.cash')));
    expect(actions.payInCash).toHaveBeenCalledWith(m.due, true);
    expect(host!.textContent).toContain(t('agent.counterPay.direct'));
  });

  it('not before the rest is there: why is said, and nothing is asked', async () => {
    // …with no booking the price is not final before the parcel is measured, so the button names none; a booked one's stands.
    await draw({}, { before: t('agent.accept.photoFirst') });
    expect(button(t('agent.accept.pay.askQr'))!.disabled).toBe(true);
    expect(host!.textContent).not.toContain(EUR6);
    expect(host!.textContent).toContain(t('agent.accept.photoFirst'));
    await draw({ due: { ...due, for: 'booked' } }, { before: t('agent.accept.photoFirst') });
    expect(button(t('agent.counterPay.askQr', { amount: EUR6 }))!.disabled).toBe(true);
  });

  it('by phone: the sender’s own number to start from, and never without a whole one', async () => {
    const { m } = await draw({ terms: PHONE }, { phone: '+254700000123' });
    await tap(button(t('agent.counterPay.askPhone', { amount: EUR6 })));
    expect(actions.askCounterPay).toHaveBeenCalledWith(m, '+254700000123');
    await draw({ terms: PHONE });
    expect(button(t('agent.counterPay.askPhone', { amount: EUR6 }))!.disabled).toBe(true);
  });

  it('a price not known yet is asked for without one', async () => {
    await draw({ due: { ...due, amount: null } });
    expect(button(t('agent.accept.pay.askQr'))!.disabled).toBe(false);
  });

  it('in cash: said what happens with it, no code asked; the days a parcel waited are the shop’s own, so nothing of a balance', async () => {
    await draw({ cashFor: 'take_in|PUD-1' });
    expect(host!.textContent).toContain(t('agent.counterPay.cashNote'));
    expect(button(t('agent.counterPay.askQr', { amount: EUR6 }))).toBeUndefined();
    const days = { ...due, for: 'collection' as const, yours: true };
    await draw({ due: days, cashFor: 'collection|PUD-1' });
    expect(host!.textContent).not.toContain(t('agent.counterPay.cashNote'));
    await draw({ due: days });
    expect(host!.textContent).toContain(t('agent.counterPay.directYours'));
  });

  it('no cash here, or not with this balance: why, and no choice', async () => {
    await draw({ terms: { ...QR, cashAccepted: false } });
    expect(host!.textContent).toContain(t('agent.counterPay.noCash'));
    expect(withText(host!, 'button, label', t('agent.counterPay.cash'))).toBeUndefined();
    await draw({ gate: { ok: false, paidOk: true } });
    expect(host!.textContent).toContain(t('agent.counterPay.gateLow'));
    expect(withText(host!, 'button, label', t('agent.counterPay.cash'))).toBeUndefined();
  });

  it('no signal: cash, said — or that it waits, where no cash is taken', async () => {
    await draw({ online: false });
    expect(host!.textContent).toContain(t('agent.counterPay.offlineCash'));
    await draw({ online: false, terms: { ...QR, cashAccepted: false } });
    expect(host!.textContent).toContain(t('agent.counterPay.needsSignal'));
    expect(button(t('agent.counterPay.askQr', { amount: EUR6 }))!.disabled).toBe(true);
  });
});

describe('waiting, paid, given back', () => {
  it('the code to scan, waiting: not asked twice while it is read, and again once it is read no longer', async () => {
    await draw({ pay: pay({ qrSvg: '<svg xmlns="http://www.w3.org/2000/svg"/>' }) });
    expect(host!.querySelector('img')?.getAttribute('src')).toContain('data:image/svg+xml');
    expect(host!.querySelector('img')?.getAttribute('alt')).toBe(t('agent.accept.pay.qrLabel', { amount: EUR6 }));
    expect(host!.querySelector('[role="status"]')?.textContent).toContain(t('agent.counterPay.waiting'));
    expect(button(t('agent.accept.pay.askAgain'))!.disabled).toBe(true);
    await draw({ pay: pay({ quiet: true }) });
    expect(button(t('agent.accept.pay.askAgain'))!.disabled).toBe(false);
  });

  it('no request reached the phone: the reference to pay by, and how', async () => {
    await draw({ terms: PHONE, pay: pay({ byQr: undefined, phoneEnds: '123', payRef: 'CP-7Q2', payHow: 'Pay to Till 1234' }) });
    expect(host!.querySelector('.payref')?.textContent).toBe('CP-7Q2');
    expect(host!.textContent).toContain('Pay to Till 1234');
    expect(host!.querySelector('[role="status"]')?.textContent).toContain(t('agent.counterPay.waiting'));
  });

  it('paid: said, nothing to choose or ask; given back only after being asked once more', async () => {
    await draw({ pay: pay({ state: 'paid' }) });
    expect(host!.querySelector('[role="status"]')?.textContent).toContain(EUR6);
    expect(button(t('agent.accept.pay.askAgain'))).toBeUndefined();
    expect(withText(host!, 'button, label', t('agent.counterPay.cash'))).toBeUndefined();
    await tap(button(t('agent.counterPay.giveBack')));
    expect(actions.giveCounterPayBack).not.toHaveBeenCalled();
    await tap(button(t('agent.counterPay.keepIt')));
    await tap(button(t('agent.counterPay.giveBack')));
    await tap(button(t('agent.counterPay.giveBackSure', { amount: EUR6 })));
    expect(actions.giveCounterPayBack).toHaveBeenCalledWith('cp_1');
  });

  it('paid, and the price moved: both said, and the new one can be asked', async () => {
    const { m } = await draw({ pay: pay({ state: 'paid' }), moved: { key: 'take_in|PUD-1', was: 6, now: 7 } });
    expect(host!.textContent).toContain(t('agent.counterPay.moved', { now: money(7, 'EUR'), paid: EUR6 }));
    await tap(button(t('agent.counterPay.askQr', { amount: money(7, 'EUR') })));
    expect(actions.askCounterPay).toHaveBeenCalledWith(m, '');
  });

  it('given back: where it went; not paid: why, and asked again', async () => {
    await draw({ pay: pay({ state: 'failed', givenBack: 6, backState: 'sent' }) });
    expect(host!.textContent).toContain(t('agent.counterPay.gaveBack', { amount: EUR6 }));
    await draw({ pay: pay({ state: 'failed', givenBack: 6, backState: 'owed' }) });
    expect(host!.textContent).toContain(t('agent.counterPay.gaveBackPhone', { amount: EUR6 }));
    // A whole sentence: never in a chip, which does not break its line (in Bulgarian it ran off a phone's screen).
    expect(host!.querySelector('.pill')).toBeNull();
    await draw({ pay: pay({ state: 'failed', why: 'declined' }) });
    expect(button(t('agent.accept.pay.askAgain'))!.disabled).toBe(false);
  });

  it('paid for a parcel that was not taken in: said, and given back from here', async () => {
    await draw({ pay: pay({ parcelId: 'PUD-9', state: 'paid' }) });
    expect(host!.textContent).toContain(t('agent.counterPay.other', { amount: EUR6, parcel: 'PUD-9' }));
    await tap(button(t('agent.counterPay.giveBack')));
    await tap(button(t('agent.counterPay.giveBackSure', { amount: EUR6 })));
    expect(actions.giveCounterPayBack).toHaveBeenCalledWith('cp_1');
  });

  it('test money is said', async () => {
    await draw({ terms: { ...QR, counterPay: { ...QR.counterPay, test: true } } });
    expect(host!.textContent).toContain(t('agent.accept.pay.test'));
    await draw();
    expect(host!.textContent).not.toContain(t('agent.accept.pay.test'));
  });
});
