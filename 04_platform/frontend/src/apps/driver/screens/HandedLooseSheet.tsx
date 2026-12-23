import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createDriverApi, narrow, type components, type SbgClient, type SbgError } from '../../../lib/sbg';
import { formatDate, useT } from '../../../shared/i18n';
import { Button, CheckGate, ErrorNote, Note, Sheet } from '../../../shared/ui';

type HandOver = components['schemas']['CounterHandOverView'];
type HandOvers = components['schemas']['CounterHandOversView'];

const whenOf = (iso: string) => formatDate(iso, { dateStyle: 'medium', timeStyle: 'short' });

/**
 * 2026-12-13 — THE LOOSE PARCELS A SHOP HANDED YOU, ON YOUR PHONE (the counter reviewed by common practice, round C, item 8: the
 * carrier signs the shipper's list). Opened from its notice in one tap (`?go=handed-loose`): each hand-over of the last day — the
 * shop, the time, its parcels — and one tap to say all of them are with you. Some not: tick those, and send; the shop is told.
 * Nothing typed. Answered once.
 */
export function HandedLooseSheet({ sbg, onClose }: { sbg: SbgClient | null; onClose: () => void }) {
  const t = useT();
  const api = useMemo(() => (sbg ? createDriverApi(sbg) : null), [sbg]);
  const [items, setItems] = useState<HandOver[] | null>(null);
  const [error, setError] = useState<SbgError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // The hand-over whose parcels are being ticked as not with the driver, and those ticked.
  const [picking, setPicking] = useState<string | null>(null);
  const [missing, setMissing] = useState<string[]>([]);

  const load = useCallback(async () => {
    if (!api) return;
    const r = await api.handedLoose();
    if (r.error) return setError(r.error);
    setError(null);
    setItems(narrow<HandOvers>(r.data).items);
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  const answer = async (id: string, notWithMe: string[]) => {
    if (!api) return;
    setBusy(id);
    const r = await api.answerHandedLoose(id, notWithMe);
    setBusy(null);
    if (r.error) return setError(r.error);
    const done = narrow<HandOver>(r.data);
    setItems((xs) => (xs ?? []).map((o) => (o.manifestId === id ? done : o)));
    setPicking(null);
    setMissing([]);
  };

  return (
    <Sheet open onClose={onClose} title={t('driver.handedLoose.title')}>
      {error ? <ErrorNote error={error} onRetry={() => void load()} /> : null}
      {items && !items.length ? <p class="t-body">{t('driver.handedLoose.none')}</p> : null}
      {(items ?? []).map((o) => (
        <section key={o.manifestId} class="card">
          <p class="t-body">
            <b>{o.shopName}</b>
          </p>
          <p class="hint">{`${whenOf(o.at)} · ${t('driver.handedLoose.count', { n: o.parcels.length })}`}</p>
          {o.answeredAt ? (
            o.missing?.length ? (
              <>
                <Note tone="warn" icon="warning" title={t('driver.handedLoose.saidMissing', { when: whenOf(o.answeredAt) })} detail={o.missing.join(', ')} />
                {o.shopAnswer ? <p class="hint">{t('driver.handedLoose.shopAnswer', { text: o.shopAnswer.text })}</p> : null}
              </>
            ) : (
              <Note tone="ok" icon="check" title={t('driver.handedLoose.confirmed', { when: whenOf(o.answeredAt) })} />
            )
          ) : picking === o.manifestId ? (
            <>
              <p class="t-body">{t('driver.handedLoose.pickMissing')}</p>
              <CheckGate items={o.parcels.map((p) => ({ key: p, label: p }))} checked={missing} onChange={setMissing} />
              <Button chevron={false} busy={busy === o.manifestId} disabled={!missing.length} onClick={() => void answer(o.manifestId, missing)}>
                {t('driver.handedLoose.sendMissing')}
              </Button>
              <Button variant="link" icon="chevronLeft" onClick={() => (setPicking(null), setMissing([]))}>
                {t('driver.handedLoose.back')}
              </Button>
            </>
          ) : (
            <>
              <Button chevron={false} busy={busy === o.manifestId} onClick={() => void answer(o.manifestId, [])}>
                {t('driver.handedLoose.allWithMe')}
              </Button>
              <Button variant="link" icon="close" onClick={() => (setPicking(o.manifestId), setMissing([]))}>
                {t('driver.handedLoose.someNot')}
              </Button>
            </>
          )}
        </section>
      ))}
      <Button variant="link" icon="close" onClick={onClose}>
        {t('driver.handedLoose.close')}
      </Button>
    </Sheet>
  );
}
