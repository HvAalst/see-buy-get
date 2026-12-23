import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createDriverApi, narrow, type components, type SbgClient, type SbgError } from '../../../lib/sbg';
import { formatDate, useT } from '../../../shared/i18n';
import { Button, ErrorNote, Note, Sheet } from '../../../shared/ui';

type LoadOut = components['schemas']['HubLoadOutView'];
type LoadOuts = components['schemas']['DriverLoadOutsView'];

const whenOf = (iso: string) => formatDate(iso, { dateStyle: 'medium', timeStyle: 'short' });

/**
 * 2026-12-08 — A HUB'S LOAD-OUT LIST, ON THE DRIVER'S PHONE (hub plan part 5): opened from its notice in one tap (`?go=load-out`).
 * The bags a hub loaded onto their vehicle — each bag's number, where it goes, its seal, its parcels — and one tap to confirm it
 * is what they took. Nothing typed. A list not right is not confirmed: they say so at the hub, before they drive off.
 */
export function LoadOutsSheet({ sbg, onClose }: { sbg: SbgClient | null; onClose: () => void }) {
  const t = useT();
  const api = useMemo(() => (sbg ? createDriverApi(sbg) : null), [sbg]);
  const [items, setItems] = useState<LoadOut[] | null>(null);
  const [error, setError] = useState<SbgError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!api) return;
    const r = await api.myLoadOuts();
    if (r.error) return setError(r.error);
    setError(null);
    setItems(narrow<LoadOuts>(r.data).items);
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  const confirm = async (id: string) => {
    if (!api) return;
    setBusy(id);
    const r = await api.confirmLoadOut(id);
    setBusy(null);
    if (r.error) return setError(r.error);
    const done = narrow<LoadOut>(r.data);
    setItems((xs) => (xs ?? []).map((o) => (o.loadOutId === id ? done : o)));
  };

  return (
    <Sheet open onClose={onClose} title={t('driver.loadOut.title')}>
      {error ? <ErrorNote error={error} onRetry={() => void load()} /> : null}
      {items && !items.length ? <p class="t-body">{t('driver.loadOut.none')}</p> : null}
      {(items ?? []).map((o) => (
        <section key={o.loadOutId} class="card">
          <p class="t-body">
            <b>{o.hubName}</b>
          </p>
          <p class="hint">{`${whenOf(o.at)} · ${t('driver.loadOut.totals', { bags: o.bags.length, parcels: o.parcels })}`}</p>
          {o.plate ? <p class="hint">{t('driver.loadOut.vehicle', { plate: o.trailerPlate ? `${o.plate} + ${o.trailerPlate}` : o.plate })}</p> : null}
          {o.bags.map((b) => (
            <div key={b.code} class="kv">
              <span class="mono">{b.code}</span>
              <b>{[b.to, b.sealNumber ? t('driver.loadOut.seal', { seal: b.sealNumber }) : null, t('driver.loadOut.parcels', { count: b.parcels.length })].filter(Boolean).join(' · ')}</b>
            </div>
          ))}
          {o.confirmedAt ? (
            <Note tone="ok" icon="check" title={t('driver.loadOut.confirmed', { when: whenOf(o.confirmedAt) })} />
          ) : (
            <>
              <Button chevron={false} busy={busy === o.loadOutId} onClick={() => void confirm(o.loadOutId)}>
                {t('driver.loadOut.confirm')}
              </Button>
              <p class="hint">{t('driver.loadOut.notRight')}</p>
            </>
          )}
        </section>
      ))}
      <Button variant="link" icon="close" onClick={onClose}>
        {t('driver.loadOut.close')}
      </Button>
    </Sheet>
  );
}
