import { useEffect, useState } from 'preact/hooks';
import { Button, Icon, Note, Sheet } from '../../../shared/ui';
import { formatDate, formatMoney, useT } from '../../../shared/i18n';
import { paidWay, printReceipt, refundLine, taxLine } from '../payments';
import type { PaymentRow } from '../types';

export interface PaymentsSheetProps {
  open: boolean;
  onClose: () => void;
  /** Reads the list: null when it could not be read. */
  load: () => Promise<PaymentRow[] | null>;
}

/**
 * 2026-12-22 — Account › Payments: everything the person paid, newest first, and a receipt for each (the money audit).
 * Read fresh each time it opens: a payment made a minute ago is in it.
 */
export function PaymentsSheet({ open, onClose, load }: PaymentsSheetProps) {
  const t = useT();
  const [rows, setRows] = useState<PaymentRow[] | null | 'loading'>('loading');
  const [shown, setShown] = useState<PaymentRow | null>(null);
  const [blocked, setBlocked] = useState(false);

  const read = () => {
    setRows('loading');
    void load().then(setRows);
  };
  useEffect(() => {
    if (!open) return;
    setShown(null);
    setBlocked(false);
    read();
  }, [open]);

  const close = () => (shown ? setShown(null) : onClose());

  return (
    <Sheet open={open} onClose={close} title={shown ? t('send.receipt.title') : t('send.payments.title')}>
      {shown ? (
        <Receipt row={shown} blocked={blocked} onPrint={() => setBlocked(!printReceipt(shown, t))} onBack={() => { setShown(null); setBlocked(false); }} />
      ) : rows === 'loading' ? (
        <p class="hint">{t('common.loading')}</p>
      ) : rows === null ? (
        <>
          <Note tone="warn" icon="warning" title={t('send.payments.failed')} />
          <div style="margin-top:10px">
            <Button variant="outline" chevron={false} onClick={read}>{t('common.retry')}</Button>
          </div>
        </>
      ) : rows.length === 0 ? (
        <p class="hint">{t('send.payments.none')}</p>
      ) : (
        <div class="rows">
          {rows.map((r) => (
            <button key={r.parcelId} type="button" class="row" onClick={() => setShown(r)}>
              <span class="row__ic"><Icon name="wallet" size={24} /></span>
              <span class="row__body">
                <span class="row__t">{formatMoney(r.amount, r.currency)} · {paidWay(r, t)}</span>
                <span class="row__s">
                  {formatDate(r.at)} · {r.trackingKey ?? r.parcelId}
                  {r.refund ? <><br />{refundLine(r.refund, t)}</> : null}
                </span>
              </span>
              <span class="row__end"><Icon name="chevronRight" size={22} /></span>
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}

function Receipt({ row, blocked, onPrint, onBack }: { row: PaymentRow; blocked: boolean; onPrint: () => void; onBack: () => void }) {
  const t = useT();
  const tax = taxLine(row, t);
  return (
    <div>
      {row.seller ? (
        <p class="hint">
          {t('send.receipt.paidTo')}: <strong>{row.seller.name}</strong>
          {row.seller.address ? <><br />{row.seller.address}</> : null}
          {row.seller.taxNumber ? <><br />{t('send.receipt.taxNumber', { number: row.seller.taxNumber })}</> : null}
        </p>
      ) : null}
      <div class="rows">
        <div class="row row--static">
          <span class="row__body">
            <span class="row__t">{formatMoney(row.amount, row.currency)}</span>
            <span class="row__s">
              {paidWay(row, t)} · {formatDate(row.at, { dateStyle: 'long', timeStyle: 'short' })}
              <br />
              {t('send.receipt.for', { parcel: row.trackingKey ?? row.parcelId })}
              {row.from && row.to ? <><br />{t('send.receipt.route', { from: row.from, to: row.to })}</> : null}
              {tax ? <><br />{tax}</> : null}
            </span>
          </span>
        </div>
      </div>
      {row.refund ? <Note tone="info" icon="wallet" title={refundLine(row.refund, t)} /> : null}
      {row.test ? <Note tone="info" icon="warning" title={t('send.receipt.test')} /> : null}
      {blocked ? <Note tone="warn" icon="warning" title={t('send.receipt.blocked')} /> : null}
      <div class="scr__cta">
        <Button onClick={onPrint}>{t('send.receipt.print')}</Button>
        <Button variant="outline" chevron={false} onClick={onBack}>{t('common.back')}</Button>
      </div>
    </div>
  );
}
