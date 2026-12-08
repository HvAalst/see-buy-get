import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createMdpApi, narrow, type components, type SbgClient } from '../../../lib/sbg';
import { formatDate, readerLocale, useT } from '../../../shared/i18n';
import { Button, Card, Note, Sheet } from '../../../shared/ui';
import { loadOutBagLine, loadOutPage, loadOutVehicle, type HubLoadOutView } from '../outOnTime';

/** When a list was finished, in the reader's language. */
const whenOf = (iso: string) => formatDate(iso, { dateStyle: 'medium', timeStyle: 'short' });

/** The list's own facts, a line each: the vehicle, its driver, when, who finished it, how many bags and parcels. */
function LoadOutFacts({ o }: { o: HubLoadOutView }) {
  const t = useT();
  return (
    <>
      <div class="kv">
        <span>{t('mdp.loadOut.vehicle')}</span>
        <b class="mono">{loadOutVehicle(o, t)}</b>
      </div>
      <div class="kv">
        <span>{t('mdp.loadOut.driver')}</span>
        <b>{o.driverName ?? '—'}</b>
      </div>
      <div class="kv">
        <span>{t('mdp.loadOut.when')}</span>
        <b>{whenOf(o.at)}</b>
      </div>
      <div class="kv">
        <span>{t('mdp.loadOut.by')}</span>
        <b>{o.by}</b>
      </div>
      <div class="kv">
        <span>{t('mdp.loadOut.totals')}</span>
        <b>{t('mdp.loadOut.totalsLine', { bags: o.bags.length, parcels: o.parcels })}</b>
      </div>
    </>
  );
}

/**
 * 2026-12-08 — THE LOAD-OUT LIST, JUST FINISHED (hub plan part 5): the vehicle and its driver, the time, each bag with its stop,
 * seal and parcels; sent to the driver's phone to confirm, and printed here on the browser's own print.
 */
export function LoadOutSheet({ o, onClose, onPrint }: { o: HubLoadOutView; onClose: () => void; onPrint: (title: string, html: string) => void }) {
  const t = useT();
  const print = () => onPrint(t('mdp.loadOut.pageTitle', { hub: o.hubName }), loadOutPage(o, t, readerLocale() ?? 'en', whenOf(o.at)));
  return (
    <Sheet open onClose={onClose} title={t('mdp.loadOut.title')}>
      <LoadOutFacts o={o} />
      <ul class="moves">
        {o.bags.map((b) => (
          <li key={b.code} class="moves__row">
            <span class="moves__body">
              <span class="moves__what mono">{b.code}</span>
              <span class="hint">{loadOutBagLine(b, t)}</span>
            </span>
          </li>
        ))}
      </ul>
      <Note tone="info" icon="phone" title={t('mdp.loadOut.sent')} detail={t('mdp.loadOut.sentBody')} />
      <Button chevron={false} onClick={print}>
        {t('mdp.loadOut.print')}
      </Button>
      <Button variant="link" onClick={onClose}>
        {t('mdp.loadOut.done')}
      </Button>
    </Sheet>
  );
}

type HubLoadOutsView = components['schemas']['HubLoadOutsView'];

/**
 * 2026-12-08 — THE LOAD-OUT LISTS OF THE LAST DAY (hub plan part 5): each vehicle loaded here, whether its driver has confirmed
 * it, and each printed again. Read when the Load screen opens and after a list is finished. Nothing where there are none.
 */
export function LoadOutsCard({ sbg, mdpId, seq, onPrint }: { sbg: SbgClient | null; mdpId: string | undefined; seq: string | null; onPrint: (title: string, html: string) => void }) {
  const t = useT();
  const api = useMemo(() => (sbg ? createMdpApi(sbg) : null), [sbg]);
  const [items, setItems] = useState<HubLoadOutView[]>([]);
  const [open, setOpen] = useState<HubLoadOutView | null>(null);

  const load = useCallback(async () => {
    if (!api || !mdpId) return;
    const r = await api.loadOuts(mdpId);
    if (!r.error) setItems(narrow<HubLoadOutsView>(r.data).items);
  }, [api, mdpId]);

  useEffect(() => {
    void load();
  }, [load, seq]);

  if (!items.length) return null;
  return (
    <>
      <Card title={t('mdp.loadOut.listTitle')} tone="soft">
        <div class="rows" role="list">
          {items.map((o) => (
            <div role="listitem" key={o.loadOutId}>
              <button type="button" class="row" onClick={() => setOpen(o)}>
                <span class="row__body">
                  <span class="row__t">{`${loadOutVehicle(o, t)} · ${o.driverName ?? '—'}`}</span>
                  <span class="row__s">{`${whenOf(o.at)} · ${t('mdp.loadOut.totalsLine', { bags: o.bags.length, parcels: o.parcels })}`}</span>
                  <span class="row__s">{t(o.confirmedAt ? 'mdp.loadOut.confirmedYes' : 'mdp.loadOut.confirmedNot')}</span>
                </span>
              </button>
            </div>
          ))}
        </div>
      </Card>
      {open ? <LoadOutSheet o={open} onClose={() => setOpen(null)} onPrint={onPrint} /> : null}
    </>
  );
}
