import { useEffect, useState } from 'preact/hooks';
import { narrow, type Result } from '../../../lib/sbg';
import { useT, type MessageKey, type Translate } from '../../../shared/i18n';
import { cash } from '../../../shared/money';
import { workWords, type PartnerOwedRow } from '../../../shared/partnerOwed';
import { Listing } from '../../../shared/ui/Listing';
import { ConsoleFold } from '../ConsoleFold';
import { Queue } from '../Queue';

/**
 * 2026-11-20 — WHAT THE PARTNER OWES, FOR OUR STAFF (the payments plan, 3a; the owner: "console for staff"). On a partner
 * company's own page: what it owes in all, what it owes each hand — a shop, a hub, a courier, a fleet — and every step, newest
 * first. Read only: the partner pays, nothing here moves money.
 */
export interface PartnerLedgerView {
  partnerEntityId: string;
  partnerName: string;
  currency: string;
  owed: number;
  byPayee: Array<{ payeeId: string; payeeKind: PartnerOwedRow['payeeKind']; amount: number; steps: number }>;
  lines: PartnerOwedRow[];
  /** Each hand by its name, as the partner reads it too. */
  names?: Record<string, string>;
}

/** 2026-12-26 — a carrier's record is what everybody earned: what it still owes stands with its weeks (CarrierWeeksFold), after what was paid and the cash held. */
const ofCarrier = (view: Pick<PartnerLedgerView, 'lines'>): boolean => view.lines.some((l) => l.carrier);
const total = (view: PartnerLedgerView, t: Translate): string => t(ofCarrier(view) ? 'tower.partner.earnedTotal' : 'tower.partner.owedTotal', { amount: cash(view.owed, view.currency) });

const KIND: Record<PartnerOwedRow['payeeKind'], MessageKey> = { shop: 'tower.partner.kind.shop', hub: 'tower.partner.kind.hub', driver: 'tower.partner.kind.driver', fleet: 'tower.partner.kind.fleet' };

/** The fold's inside, from what the server said — pure, for the test. */
export function PartnerOwedBody({ view, t }: { view: PartnerLedgerView; t: Translate }) {
  if (view.lines.length === 0) return <p class="cons__empty">{t('tower.partner.owedNone')}</p>;
  const who = (id: string): string => view.names?.[id] ?? id;
  return (
    <>
      <p class="chint">
        <b>{total(view, t)}</b>
      </p>
      <p class="cfield__label">{t('tower.partner.byPayee')}</p>
      <Listing rows={view.byPayee} words={(p) => [who(p.payeeId), p.payeeId, p.payeeKind, t(KIND[p.payeeKind])]}>
        {(shown) => (
          <Queue
            rows={shown}
            rowKey={(p) => p.payeeId}
            cols={[
              { head: t('tower.col.kind'), cell: (p) => <span class="ctag ctag--quiet">{t(KIND[p.payeeKind])}</span> },
              { head: t('tower.col.who'), lead: true, cell: (p) => who(p.payeeId) },
              { head: t('tower.col.details'), words: true, cell: (p) => t('tower.partner.steps', { n: p.steps }) },
              { head: t('tower.col.amount'), num: true, cell: (p) => cash(p.amount, view.currency) },
            ]}
          />
        )}
      </Listing>
      <p class="cfield__label">{t('tower.partner.lines')}</p>
      <Listing rows={view.lines} words={(l) => [l.reference, who(l.payeeId), l.payeeId, l.payeeKind, t(KIND[l.payeeKind]), t(workWords(l)), l.at.slice(0, 10)]}>
        {(shown) => (
          <Queue
            rows={shown}
            rowKey={(l) => l.lineId}
            cols={[
              {
                head: t('tower.col.state'),
                cell: (l) => (
                  <>
                    <span class="ctag ctag--quiet">{t(KIND[l.payeeKind])}</span>
                    {l.takenBack ? <span class="ctag ctag--quiet">{t('partner.owed.takenBack')}</span> : null}
                  </>
                ),
              },
              { head: t('tower.col.what'), lead: true, cell: (l) => t(workWords(l)) },
              { head: t('tower.col.ref'), cell: (l) => l.reference },
              { head: t('tower.col.who'), cell: (l) => who(l.payeeId) },
              { head: t('tower.col.when'), num: true, cell: (l) => l.at.slice(0, 16).replace('T', ' ') },
              { head: t('tower.col.amount'), num: true, cell: (l) => cash(l.amount, l.currency) },
            ]}
          />
        )}
      </Listing>
    </>
  );
}

export function PartnerOwedFold({ entityId, load }: { entityId: string; load: (entityId: string) => Promise<Result<unknown>> }) {
  const t = useT();
  const [view, setView] = useState<PartnerLedgerView | null>(null);
  useEffect(() => {
    void load(entityId).then((r) => setView(r.error || !r.data ? null : narrow<PartnerLedgerView>(r.data)));
  }, [entityId]);
  if (!view) return null;
  return (
    <ConsoleFold title={t(ofCarrier(view) ? 'tower.partner.earnedTitle' : 'tower.partner.owedTitle')} hint={view.lines.length ? total(view, t) : t('tower.partner.owedNoneShort')} defaultOpen={view.lines.length > 0}>
      <PartnerOwedBody view={view} t={t} />
    </ConsoleFold>
  );
}
