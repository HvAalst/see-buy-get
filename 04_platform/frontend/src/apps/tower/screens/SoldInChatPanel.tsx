import { useEffect, useState } from 'preact/hooks';
import { narrow } from '../../../lib/sbg';
import { formatMoney, useT } from '../../../shared/i18n';
import { Icon } from '../../../shared/ui';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import type { SaleForStaff } from '../cases';
import { Facts } from '../Queue';
import { stamp, stampDay } from '../stamp';
import type { TowerActions } from '../useTowerApp';

/** What was sold in a chat, for how much, and between whom: the same facts beside a case and beside the parcel. */
export function SaleFacts({ sale, ...rest }: { sale: SaleForStaff; 'data-sale-facts'?: boolean }) {
  const t = useT();
  const said = sale.paidBy === 'staff';
  const sellerSays = sale.notSeenAt ? `${t('tower.sale.notSeen')} · ${stamp(sale.notSeenAt)}` : sale.paidAt && !said ? `${t('tower.sale.seen')} · ${stamp(sale.paidAt)}` : sale.saidPaidAt ? t('tower.sale.noAnswer') : null;
  return (
    <Facts
      {...rest}
      rows={[
        [t('tower.sale.what'), <bdi>{sale.what}</bdi>],
        [t('tower.sale.sum'), formatMoney(sale.total, sale.currency)],
        [t('tower.sale.seller'), <bdi>{sale.seller}</bdi>],
        [t('tower.sale.buyer'), sale.buyer ? <bdi>{sale.buyer}</bdi> : null],
        [t('tower.sale.tail'), sale.tail ? <bdi class="ctbl__mono" dir="ltr">{sale.tail}</bdi> : null],
        [t('tower.sale.saidPaid'), sale.saidPaidAt ? stamp(sale.saidPaidAt) : null],
        [t('tower.sale.reference'), sale.reference ? <bdi class="ctbl__mono" dir="ltr">{sale.reference}</bdi> : sale.saidPaidAt ? t('tower.sale.noReference') : null],
        [t('tower.sale.sellerSays'), sellerSays],
      ]}
    />
  );
}

/**
 * 2026-12-31 — A BUYER WHO CANNOT ORDER, AND THE WAY BACK (the owner: "build the buyer limit"). Their number is held back by a count: two
 * parcels nobody came for within 90 days. Whoever writes to us that it was not their fault, a shop that was closed or an illness, is found by the
 * parcel they name: what was sold stands under it, and one of us lets them order again. Their number is never shown here.
 */
export function SoldInChatPanel({ parcelId, actions }: { parcelId: string; actions: TowerActions }) {
  const t = useT();
  const client = actions.client();
  const [sale, setSale] = useState<SaleForStaff | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [again, setAgain] = useState(false);

  useEffect(() => {
    if (!client) return;
    let mine = true;
    setSale(null);
    setAgain(false);
    void client.api.saleForStaff(parcelId).then((r) => {
      if (!mine) return;
      setFailed(r.error ? refusalSentence(r.error) : null);
      if (!r.error) setSale(narrow<SaleForStaff>(r.data) ?? null);
    });
    return () => {
      mine = false;
    };
  }, [client, parcelId]);

  const letOrder = async () => {
    if (!client) return;
    setBusy(true);
    setFailed(null);
    const r = await client.api.letBuyerOrder(parcelId);
    setBusy(false);
    if (r.error) return setFailed(refusalSentence(r.error));
    setSale(narrow<SaleForStaff>(r.data) ?? null);
    setAgain(true);
  };

  return (
    <section class="cons__panel" data-sold-in-chat>
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.sale.lookupTitle')}</span>
      </div>
      {failed ? (
        <p class="cerr" role="alert">
          {failed}
        </p>
      ) : null}
      {sale ? <SaleFacts sale={sale} data-sale-facts /> : failed ? null : <p class="cons__empty">{t('tower.queues.loading')}</p>}
      {sale?.buyerPausedUntil ? (
        <div data-buyer-paused>
          <p class="cons__caveat">
            <Icon name="warning" size={16} />
            <span>{t('tower.sale.paused', { date: stampDay(sale.buyerPausedUntil) })}</span>
          </p>
          <p class="chint">{t('tower.sale.pausedNote', { n: sale.buyerMissed ?? 0 })}</p>
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => void letOrder()}>
              <Icon name="check" size={14} />
              {t('tower.sale.orderAgain')}
            </button>
          </div>
        </div>
      ) : again ? (
        <p class="twr-done">
          <Icon name="check" size={16} />
          {t('tower.sale.ordersAgain')}
        </p>
      ) : null}
    </section>
  );
}
