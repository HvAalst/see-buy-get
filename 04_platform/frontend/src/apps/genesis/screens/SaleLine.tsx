import { Note, type IconName } from '../../../shared/ui';
import { formatMoney, useT, type Translate } from '../../../shared/i18n';
import type { ConsumerParcelView } from '../types';

/**
 * 2026-12-30 — A PARCEL SOLD IN A CHAT, on its own page in My parcels (backend sale.service.ts). To whoever bought it: what they still pay the
 * seller at the counter and whether they may look first, or that the seller has the money. To whoever sold it: whether it is paid; what they
 * do about it is in the Store app. Nothing once the parcel is over without being handed over: called off, brought back or lost.
 */
export function saleSaid(parcel: Pick<ConsumerParcelView, 'sale' | 'relation' | 'status'>, t: Translate): { tone: 'info' | 'ok' | 'warn'; icon: IconName; title: string; detail: string } | null {
  const { sale } = parcel;
  if (!sale || ['Voided', 'Returned', 'Lost'].includes(parcel.status)) return null;
  const amount = formatMoney(sale.total, sale.currency);
  if (parcel.relation === 'received') {
    if (sale.unwanted) return { tone: 'info', icon: 'repeat', title: t('genesis.sale.leftTitle'), detail: t('genesis.sale.leftDetail') };
    if (sale.paid) return { tone: 'ok', icon: 'check', title: t('genesis.sale.paidTitle'), detail: t('genesis.sale.paidDetail', { amount }) };
    if (sale.waiting) return { tone: 'info', icon: 'clock', title: t('genesis.sale.waitingTitle', { amount }), detail: t('genesis.sale.waitingDetail') };
    return { tone: 'warn', icon: 'wallet', title: t('genesis.sale.payTitle', { amount }), detail: t(sale.lookFirst ? 'genesis.sale.lookFirst' : 'genesis.sale.payFirst') };
  }
  if (sale.unwanted) return { tone: 'warn', icon: 'repeat', title: t('genesis.sale.sentTitle'), detail: t('genesis.sale.sentLeft') };
  if (sale.paid) return { tone: 'ok', icon: 'check', title: t('genesis.sale.sentTitle'), detail: t('genesis.sale.sentPaid', { amount }) };
  if (sale.waiting) return { tone: 'warn', icon: 'clock', title: t('genesis.sale.sentTitle'), detail: t('genesis.sale.sentWaiting', { amount }) };
  return { tone: 'info', icon: 'wallet', title: t('genesis.sale.sentTitle'), detail: t('genesis.sale.sentUnpaid', { amount }) };
}

export function SaleLine({ parcel }: { parcel: ConsumerParcelView }) {
  const t = useT();
  const said = saleSaid(parcel, t);
  return said ? <Note {...said} /> : null;
}
