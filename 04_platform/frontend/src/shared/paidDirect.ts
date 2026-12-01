import type { Translate } from './i18n';
import { cash } from './money';
import { readerLocale } from './i18n';

/**
 * A LOAD SETTLED BETWEEN THE PARTIES, PAID (the user, 2026-10-27: "Driver ticks 'paid'"). The shipper pays its carrier
 * directly, at the price agreed on SeeBuyGet; the driver it is on — or the office of the fleet that carries it — says it was
 * paid, and when. Their word, on the load for both sides. No money moves through SeeBuyGet.
 */
export interface PaidDirectView {
  at: string;
  amount: number;
  currency?: string;
  /** 2026-11-19 — or `mollie`: Mollie confirmed the payment itself (the payments plan, part 2b), with its id in `reference`. */
  by: 'driver' | 'office' | 'mollie';
  reference?: string;
}

/** Delivered, and the carrier says the shipper has NOT paid yet: when, and who said so (2026-10-27). */
export interface NotPaidView {
  at: string;
  by: 'driver' | 'office';
}

/** The shipper's answer to a driver's "not paid": it paid, with a reference the driver can check (2026-10-27). */
export interface PaidAnswerView {
  at: string;
  reference: string;
  byName?: string;
}

/** The shipper's own answer, as it reads it back on its load. */
export function ownAnswerLine(a: PaidAnswerView, t: Translate): string {
  return t('common.paidDirect.ownAnswer', { reference: a.reference, when: paidWhen(a.at) });
}

/** The carrier's side: what the shipper answered, beside what the carrier said. */
export function shipperAnswerLine(a: { at: string; reference: string }, t: Translate): string {
  return t('common.paidDirect.shipperAnswered', { reference: a.reference, when: paidWhen(a.at) });
}

/** When it was said, short: "27 Oct, 14:05". */
export function paidWhen(at: string): string {
  return new Date(at).toLocaleString(readerLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** The carrier's side: paid, how much, and who said so when. */
export function paidDirectLine(p: PaidDirectView, t: Translate, currency?: string): string {
  const vars = { amount: cash(p.amount, p.currency ?? currency), when: paidWhen(p.at) };
  if (p.by === 'mollie') return t('common.paidDirect.saidByMollie', vars);
  return p.by === 'office' ? t('common.paidDirect.saidByOffice', vars) : t('common.paidDirect.saidByDriver', vars);
}

/**
 * The shipper's side, on its own load: that it pays the driver directly, and — once the carrier says so — that it was paid.
 * Nothing on a load SeeBuyGet pays the driver for.
 */
export function shipperPaidLine(row: { paysDriverDirect?: boolean; paidDirect?: PaidDirectView; notPaidDirect?: NotPaidView; agreedPrice?: number; currency?: string }, t: Translate): string | null {
  if (row.paidDirect) {
    const vars = { amount: cash(row.paidDirect.amount, row.paidDirect.currency ?? row.currency), when: paidWhen(row.paidDirect.at) };
    if (row.paidDirect.by === 'mollie') return t('common.paidDirect.shipperMollie', vars);
    return row.paidDirect.by === 'office' ? t('common.paidDirect.shipperOffice', vars) : t('common.paidDirect.shipperDriver', vars);
  }
  // Delivered, and the carrier says it has not been paid (2026-10-27): said plainly, with the price agreed.
  if (row.notPaidDirect) return t('common.paidDirect.shipperNotPaid', { amount: cash(row.agreedPrice ?? 0, row.currency), when: paidWhen(row.notPaidDirect.at) });
  return row.paysDriverDirect ? t('common.paidDirect.shipperPays') : null;
}

/** May the carrier say it was NOT paid yet: delivered, a matched load with a price, nothing said either way. */
export function maySayNotPaid(row: { direct?: boolean; status: string; earning?: number | null; paidDirectAt?: string; notPaidDirectAt?: string }): boolean {
  return Boolean(row.direct) && row.status === 'delivered' && row.earning != null && !row.paidDirectAt && !row.notPaidDirectAt;
}

/**
 * May the carrier say it was paid: a load the shipper pays directly, with a price agreed, taken and not withdrawn, and not
 * said yet. The server holds the same rule; this only decides whether the button is there.
 */
export function maySayPaid(row: { direct?: boolean; status: string; earning?: number | null; paidDirectAt?: string }): boolean {
  return Boolean(row.direct) && row.earning != null && !row.paidDirectAt && (row.status === 'claimed' || row.status === 'in_transit' || row.status === 'delivered');
}
