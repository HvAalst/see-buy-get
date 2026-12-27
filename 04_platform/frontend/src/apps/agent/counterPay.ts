import type { Translate } from '../../shared/i18n';
import { money } from './logic';
import type { CollectView, CounterPayFor, CounterPayOffer, GateView, IntakePreview, ParcelView, PhonePay, TakeInTerms } from './types';

/**
 * 2026-12-27 — PAID AT THIS COUNTER WITHOUT CASH, where our own company sells (the owner: "We have to avoid cash payments, all money
 * should enter our system digital"; backend counter-pay.service.ts). Whoever stands at the counter pays SeeBuyGet itself: by a code on
 * this screen, or by a prompt on their phone, as their country's money goes. That is offered first; cash is the second choice, until
 * the country turns it off. The same for a parcel with no booking, one booked in the Send app, one collected with something to pay, and a
 * buyer's return. What is to be paid and how it stands is worked out here, once, for the screens and for the act itself.
 */

/** What is to be paid at the counter now, and for what. */
export interface CounterDue {
  for: CounterPayFor;
  /** The parcel's number, or the code of a buyer's return. */
  ref: string;
  /** Null while the counter does not know it: it is said as the payment is asked. */
  amount: number | null;
  currency?: string;
  /** All of it is for the days a parcel waited here: the shop's own to keep, in cash or on its balance. */
  yours?: boolean;
}

export const dueKey = (d: Pick<CounterDue, 'for' | 'ref'>): string => `${d.for}|${d.ref.trim().toUpperCase()}`;

/** The price of one thing the server said had moved while the counter still showed the old one. */
export interface PriceMoved {
  key: string;
  was: number | null;
  now: number;
}

export interface CounterMoney {
  /** With the price as it is now. */
  due: CounterDue;
  /** …and as this counter showed it. */
  shown: number | null;
  offer: CounterPayOffer;
  way: 'digital' | 'cash';
  /** Why cash is no choice here, or null where it is: the country takes none, or the shop's balance is too low for it. */
  noCash: 'country' | 'balance' | null;
  /** The payment asked for this very thing. */
  mine: PhonePay | null;
  /** Paid, and enough for what it costs now. */
  paid: boolean;
  /** A payment for something else that was paid and never used: the customer's money, to give back. */
  other: PhonePay | null;
}

export interface CounterMoneyAsk {
  terms: Pick<TakeInTerms, 'counterPay' | 'cashAccepted'> | null | undefined;
  due: CounterDue | null;
  pay: PhonePay | null;
  /** The thing the counter chose cash for: one parcel's choice, never the next one's. */
  cashFor: string;
  moved: PriceMoved | null;
  gate?: Pick<GateView, 'ok' | 'paidOk'> | null;
  online: boolean;
}

/** How what is to be paid here is paid — or null where nothing is to be paid, or no payment without cash works for it: then it is cash. */
export function counterMoney({ terms, due, pay, cashFor, moved, gate, online }: CounterMoneyAsk): CounterMoney | null {
  const offer = terms?.counterPay;
  if (!offer || !due) return null;
  if (due.currency && due.currency.toUpperCase() !== offer.currency.toUpperCase()) return null;
  const key = dueKey(due);
  const amount = moved?.key === key && moved.was === due.amount ? moved.now : due.amount;
  if (amount != null && !(amount > 0)) return null;
  const ours = pay?.for ? pay : null;
  const mine = ours && `${ours.for}|${ours.parcelId}` === key ? ours : null;
  const noCash = !terms.cashAccepted ? 'country' : gate && !gate.ok && gate.paidOk && due.for !== 'collection' ? 'balance' : null;
  const held = mine?.state === 'paid';
  const way = held || noCash ? 'digital' : online && cashFor !== key ? 'digital' : 'cash';
  return {
    due: { ...due, amount },
    shown: due.amount,
    offer,
    way,
    noCash,
    mine,
    paid: held && (amount == null || mine!.amount + 0.005 >= amount),
    other: ours && !mine && ours.state === 'paid' ? ours : null,
  };
}

/** What the payment still needs before the parcel is taken in or handed over — or null. */
export function counterBlock(m: CounterMoney | null, online: boolean, t: Translate): string | null {
  if (!m || m.way === 'cash') return null;
  // Paid or not, it needs a signal: only the server knows what was paid, and one kept on this phone for hours would be given back.
  if (!online) return t('agent.counterPay.needsSignal');
  if (m.paid) return null;
  if (m.mine?.state === 'paid') return t('agent.counterPay.moved', { now: money(m.due.amount ?? 0, m.offer.currency), paid: money(m.mine.amount, m.mine.currency) });
  if (m.mine?.state === 'asked') return m.mine.byQr || m.mine.payRef ? t('agent.counterPay.waiting') : t('agent.accept.pay.waiting', { ends: m.mine.phoneEnds });
  return t('agent.counterPay.first');
}

/** The payment that goes with the act: only one that is paid, only for this very thing. */
export const counterPaid = (m: CounterMoney | null): string | undefined => (m?.way === 'digital' && m.paid ? m.mine!.paymentId : undefined);

/** A parcel with no booking: its price as this counter says it, or the shop's own where the country has no price for it. */
export function walkUpDue(parcelId: string, price: { gross: number; currency: string } | null, own: number | null | undefined, currency?: string): CounterDue {
  const ref = parcelId.trim().toUpperCase();
  if (price) return { for: 'take_in', ref, amount: price.gross, currency: price.currency };
  return { for: 'take_in', ref, amount: own && own > 0 ? Math.round(own * 100) / 100 : null, ...(currency ? { currency } : {}) };
}

/** One booked in the Send app: at the weight found here, where the counter's scale counts. Nothing where it was paid, or a carrier sells it. */
export function bookedDue(pm: IntakePreview | null): CounterDue | null {
  if (!pm || pm.kind !== 'peer_send' || pm.paidOnline || pm.carrier || !pm.intakeReady) return null;
  return { for: 'booked', ref: pm.parcelId, amount: pm.cashDue, ...(pm.currency ? { currency: pm.currency } : {}) };
}

/** What is owed as a parcel is collected: its way back or its clearance, and the days it waited here. Two moneys at once are taken in cash. */
export function collectionDue(parcelId: string, due: { amount: number; currency: string } | undefined, holding: number | undefined, holdingCurrency: string | undefined): CounterDue | null {
  const days = holding && holding > 0 ? holding : 0;
  if (!due && !days) return null;
  if (due && days && holdingCurrency && due.currency.toUpperCase() !== holdingCurrency.toUpperCase()) return null;
  const currency = due?.currency ?? holdingCurrency;
  return { for: 'collection', ref: parcelId, amount: Math.round(((due?.amount ?? 0) + days) * 100) / 100, ...(currency ? { currency } : {}), ...(due ? {} : { yours: true }) };
}

export const releaseDue = (p: ParcelView | null | undefined): CounterDue | null => (p ? collectionDue(p.parcelId, p.payAtCollection, p.holdingOwed, p.holdingCurrency) : null);
export const orderDue = (v: CollectView | null | undefined): CounterDue | null => (v ? collectionDue(v.parcel.parcelId, v.payAtCollection, v.holdingOwed, v.currency) : null);

/** How long an open payment is read again by itself: a prompt is gone in minutes, a page or a reference stays open for half an hour. */
export const readFor = (pay: PhonePay): number => (pay.for ? (pay.byQr || pay.payRef ? 31 : 3) : pay.byQr ? 16 : 3) * 60_000;
