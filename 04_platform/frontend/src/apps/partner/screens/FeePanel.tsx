import { dayShort } from '../../../shared/carrierPay';
import { formatDate, useT, type Translate } from '../../../shared/i18n';
import { cash } from '../../../shared/money';
import { monthSaid } from '../../../shared/MonthlyInvoices';
import { ctag } from '../../../shared/ui/ctag';
import { pageGot, PaperSheet, usePaper } from '../../../shared/ui/PaperSheet';
import type { CarrierFee } from '../carrier';
import type { PartnerActions, PartnerState } from '../usePartnerApp';

/**
 * 2026-12-26 — WHAT SEEBUYGET CHARGES A CARRIER: a percentage of each price its senders paid, counted as it sells and invoiced once a
 * month. The one thing the carrier owes SeeBuyGet: none of its senders' money passes through us.
 */
export function FeeBody({ fee, onOpen, t }: { fee: CarrierFee | null; onOpen: (invoiceId: string, number: string) => void; t: Translate }) {
  if (!fee) return <p class="cons__empty" aria-busy="true" />;
  const money = (n: number) => cash(n, fee.currency);
  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('partner.app.money.title')}</h1>
        <p class="cons__lede">{t('partner.sell.fee.lede', { pct: fee.feePct })}</p>
      </header>
      <section class="cons__panel">
        <p class="cfield__label">{t('partner.sell.fee.title')}</p>
        <div class="crows">
          <div class="crow crow--static">
            <span class="crow__body">
              <span class="crow__name">{t('partner.sell.fee.month')}</span>
              <span class="crow__sub">{t('partner.sell.fee.parcels', { n: fee.parcels })}</span>
            </span>
            <span class="crow__tail">{money(fee.counting)}</span>
          </div>
          {fee.waiting > 0 ? (
            <div class="crow crow--static">
              <span class="crow__body">
                <span class="crow__name">{t('partner.sell.fee.waiting')}</span>
                {fee.waitsFor ? <span class="crow__sub">{t('partner.sell.fee.waitsFor')}</span> : null}
              </span>
              <span class="crow__tail">{money(fee.waiting)}</span>
            </div>
          ) : null}
          {fee.unpaid > 0 ? (
            <div class="crow crow--static">
              <span class="crow__body">
                <span class="crow__name">{t('partner.sell.fee.unpaid')}</span>
              </span>
              <span class="crow__tail">{money(fee.unpaid)}</span>
            </div>
          ) : null}
        </div>
        {fee.invoices.length ? (
          <div class="crows">
            {fee.invoices.map((i) => (
              <button type="button" class="crow" key={i.invoiceId} onClick={() => onOpen(i.invoiceId, i.number)}>
                <span class="crow__body">
                  <span class="crow__top">
                    <span class="crow__name">{monthSaid(i.month)}</span>
                    <span class={ctag(i.paidAt ? 'ok' : 'warn')}>{i.paidAt ? t('partner.sell.fee.paid', { date: formatDate(i.paidAt) }) : t('partner.sell.fee.payBy', { date: dayShort(i.payBy) })}</span>
                    {i.test ? <span class="ctag ctag--quiet">{t('invoices.test')}</span> : null}
                  </span>
                  <span class="crow__sub">
                    {i.number} · {i.sellerName} · {t('partner.sell.fee.parcels', { n: i.parcels })}
                  </span>
                </span>
                <span class="crow__tail">{cash(i.amount, i.currency)}</span>
              </button>
            ))}
          </div>
        ) : (
          <p class="chint">{t('partner.sell.fee.none')}</p>
        )}
      </section>
    </>
  );
}

export function FeePanel({ state, actions }: { state: PartnerState; actions: PartnerActions }) {
  const t = useT();
  const paper = usePaper();
  const open = (invoiceId: string, number: string) => {
    const client = actions.partnerClient();
    if (client) paper.show(t('invoices.titleOf', { number }), async () => pageGot(await client.feePage(invoiceId), t('invoices.gone')));
  };
  return (
    <>
      <FeeBody fee={state.fee} onOpen={open} t={t} />
      <PaperSheet state={paper} look="console" />
    </>
  );
}
