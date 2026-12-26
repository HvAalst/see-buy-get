import { countryNameIn } from '../../../shared/documents/documents';
import { readerLocale, useT } from '../../../shared/i18n';
import { cash } from '../../../shared/money';
import { ctag } from '../../../shared/ui/ctag';
import { Listing } from '../../../shared/ui/Listing';
import { carriersHint, carriersWaiting, pausesSaid, permitState, type CarrierRow } from '../carriers';
import { ConsoleFold } from '../ConsoleFold';
import { Queue } from '../Queue';

/**
 * 2026-12-26 — EVERY CARRIER THAT ASKED TO SELL TRIPS, OR SELLS THEM: what waits for one of us first, then who is late paying people.
 * Each opens the company's record, where the permission is given. `waiting`: only those one of us has to act on (Joining the network).
 */
export function CarriersFold({ rows, onOpen, waiting = false }: { rows: readonly CarrierRow[] | null; onOpen: (entityId: string) => void; waiting?: boolean }) {
  const t = useT();
  const list = (waiting ? carriersWaiting(rows) : rows) ?? [];
  if (!list.length) return null;
  return (
    <ConsoleFold title={t('tower.sells.list.title')} hint={waiting ? t('tower.sells.list.waits', { n: list.length }) : carriersHint(rows ?? [], t)} defaultOpen={waiting || Boolean(carriersWaiting(list)?.length) || list.some((r) => r.overdueHands > 0)}>
      <p class="chint">{t('tower.sells.list.lede')}</p>
      <Listing rows={list} words={(r) => [r.name, r.country, countryNameIn(r.country, readerLocale() ?? 'en'), t(permitState(r).word)]}>
        {(shown) => (
          <Queue
            rows={shown}
            rowKey={(r) => r.entityId}
            onOpen={(r) => onOpen(r.entityId)}
            cols={[
              { head: t('tower.col.state'), cell: (r) => <span class={ctag(permitState(r).tone)}>{t(permitState(r).word)}</span> },
              { head: t('tower.sells.list.company'), lead: true, cell: (r) => r.name },
              { head: t('tower.sells.list.country'), cell: (r) => countryNameIn(r.country, readerLocale() ?? 'en') },
              { head: t('tower.sells.list.lateCol'), num: true, cell: (r) => (r.overdueHands ? t('tower.sells.list.lateCell', { amount: cash(r.overdue, r.currency), n: r.overdueHands }) : null) },
              { head: t('tower.col.details'), words: true, cell: (r) => [pausesSaid(r.pauses, t), r.notReceived ? t('tower.sells.list.notReceived', { n: r.notReceived }) : ''].filter(Boolean).join(' ') || null },
            ]}
          />
        )}
      </Listing>
    </ConsoleFold>
  );
}
