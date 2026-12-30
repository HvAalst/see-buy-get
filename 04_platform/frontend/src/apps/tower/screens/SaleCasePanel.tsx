import { useEffect, useState } from 'preact/hooks';
import { narrow } from '../../../lib/sbg';
import { formatMoney, useT } from '../../../shared/i18n';
import { Icon, Sheet } from '../../../shared/ui';
import { ctag } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import type { FlagCaseRow, SaleForStaff } from '../cases';
import { Facts } from '../Queue';
import { stamp } from '../stamp';
import type { TowerActions } from '../useTowerApp';
import { SellerPanel } from './SellerPanel';

/** The shortest reason the server takes (sale.service.ts), and the longest. */
const REASON = { least: 3, most: 300 } as const;

/**
 * 2026-12-30 — SOLD IN A CHAT, AND THE SELLER DOES NOT ANSWER. The buyer stands at the shop and says they paid; the seller does not say
 * whether the money is there. One of us rings both (CaseReachPanel, above this), asks each for proof, and says what they found: the money
 * is there and the shop hands the parcel over, or it did not arrive and the parcel stays. Both read the reason. The money for the goods
 * goes from the buyer to the seller and never through us, so nothing here pays or returns any.
 *
 * What can be decided is the order's to say, not the case's: a case somebody closed by hand while the order still waits can be decided here.
 */
export function SaleCasePanel({ row, actions, busy, onActed }: { row: FlagCaseRow; actions: TowerActions; busy: boolean; onActed: (r: FlagCaseRow) => void }) {
  const t = useT();
  const client = actions.client();
  const [sale, setSale] = useState<SaleForStaff | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  /** Which of the two answers is being given a reason; the words stay when it is put away. */
  const [saying, setSaying] = useState<'yes' | 'no' | null>(null);
  const [reason, setReason] = useState('');
  const [refused, setRefused] = useState<string | null>(null);

  // Read again after everything that happens to the case: the seller may have answered meanwhile.
  useEffect(() => {
    if (!client) return;
    let mine = true;
    void client.api.saleForStaff(row.subject).then((r) => {
      if (!mine) return;
      if (r.error) return setFailed(refusalSentence(r.error));
      setFailed(null);
      setSale(narrow<SaleForStaff>(r.data) ?? null);
    });
    return () => {
      mine = false;
    };
  }, [client, row.subject, row.state, row.history.length]);

  if (!sale) {
    return (
      <section class="cons__panel" data-sale-case>
        {failed ? (
          <p class="cerr" role="alert">
            {failed}
          </p>
        ) : (
          <p class="cons__empty">{t('tower.queues.loading')}</p>
        )}
      </section>
    );
  }

  const open = Boolean(sale.saidPaidAt) && !sale.paidAt;
  const byStaff = sale.paidBy === 'staff';
  const sellerSays = sale.notSeenAt ? `${t('tower.sale.notSeen')} · ${stamp(sale.notSeenAt)}` : sale.paidAt && !byStaff ? `${t('tower.sale.seen')} · ${stamp(sale.paidAt)}` : sale.saidPaidAt ? t('tower.sale.noAnswer') : null;
  // The same facts beside the reason, which on a phone lies over the page.
  const facts = (
    <Facts
      data-sale-facts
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
  const answer = (which: 'yes' | 'no') => {
    setRefused(null);
    setSaying(which);
  };
  const decide = async () => {
    const r = await actions.decideSale(row.caseId, row.subject, saying === 'yes', reason.trim());
    if (!r) return;
    if (!('sale' in r)) return setRefused(refusalSentence(r));
    setSaying(null);
    setReason('');
    setSale(r.sale);
    if (r.row) onActed(r.row);
  };

  return (
    <>
    <section class="cons__panel" data-sale-case>
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.sale.title')}</span>
      </div>
      {facts}
      {open ? (
        <>
          <p class="chint" data-sale-how>{t('tower.sale.how')}</p>
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy} onClick={() => answer('yes')}>
              <Icon name="check" size={14} />
              {t('tower.sale.yes')}
            </button>
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => answer('no')}>
              <Icon name="close" size={14} />
              {t('tower.sale.no')}
            </button>
          </div>
        </>
      ) : byStaff || sale.staffNo ? (
        // What one of us found, with who and why: it stays on the case after it closed.
        <Facts
          data-sale-decided
          rows={[
            [t('tower.sale.decision'), <span class={ctag(byStaff ? 'ok' : 'warn')}>{t(byStaff ? 'tower.sale.seen' : 'tower.sale.no')}</span>],
            [t('tower.sale.decidedBy'), `${(byStaff ? sale.decidedBy : sale.staffNo?.name) ?? ''} · ${stamp(byStaff ? sale.paidAt : sale.staffNo?.at)}`],
            [t('tower.sale.why'), <bdi>{byStaff ? sale.reason : sale.staffNo?.reason}</bdi>],
          ]}
        />
      ) : sale.paidAt ? null : (
        <p class="chint">{t('tower.sale.nothing')}</p>
      )}

      {saying ? (
        <Sheet open onClose={() => setSaying(null)} title={t(saying === 'yes' ? 'tower.sale.yes' : 'tower.sale.no')}>
          {facts}
          <p class="chint">{t(saying === 'yes' ? 'tower.sale.yesDoes' : 'tower.sale.noDoes')}</p>
          <label class="cfield">
            <span class="cfield__label">{t('tower.sale.reason')}</span>
            <textarea class="ctextarea" rows={3} maxLength={REASON.most} value={reason} disabled={busy} onInput={(e) => setReason(e.currentTarget.value)} />
            <span class="chint">{t('tower.sale.reasonHint')}</span>
          </label>
          {refused ? (
            <p class="cerr" role="alert">
              {refused}
            </p>
          ) : null}
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--primary" disabled={busy || reason.trim().length < REASON.least} onClick={() => void decide()}>
              {t(saying === 'yes' ? 'tower.sale.yes' : 'tower.sale.no')}
            </button>
          </div>
        </Sheet>
      ) : null}
    </section>
    <SellerPanel vendorId={sale.vendorId} actions={actions} />
    </>
  );
}
