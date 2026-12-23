import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import type { SbgClient, SbgError } from '../../../lib/sbg';
import { createBuyerReturnsApi, type BuyerReturnTerms } from '../../../lib/sbg/personas/buyer-returns';
import { formatDate, formatMoney, useT } from '../../../shared/i18n';
import type { Uploaded } from '../../../shared/upload';
import { Button, Card, CodeCard, ErrorNote, Note } from '../../../shared/ui';
import { PhotoField } from './PhotoField';

const MAX_PHOTOS = 3;
const dayOf = (iso: string) => formatDate(iso, { dateStyle: 'medium' });

/**
 * 2026-12-15 — SENDING A STORE'S PARCEL BACK, ASKED BY ITS BUYER (backend buyer-return.service.ts). On a store's parcel they
 * collected: within the store's days they ask, with why and up to three photos; the store's answer is read here — a decline with
 * its reason, or the code to show at the shop they collected at, with the price where they pay it. No refund passes through here.
 */
export function BuyerReturn({ parcelId, client, upload }: { parcelId: string; client: SbgClient | null; upload: (file: File) => Promise<Uploaded> }) {
  const t = useT();
  const api = useMemo(() => (client ? createBuyerReturnsApi(client) : null), [client]);
  const [terms, setTerms] = useState<BuyerReturnTerms | null>(null);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);

  const load = useCallback(async () => {
    if (!api) return;
    const r = await api.terms(parcelId);
    setTerms(r.error ? null : (r.data ?? null));
  }, [api, parcelId]);
  useEffect(() => void load(), [load]);

  if (!terms || terms.can === 'no') return null;
  const store = terms.storeName ?? '';
  const cur = terms.current;

  const send = async () => {
    if (!api) return;
    setBusy(true);
    setError(null);
    const r = await api.ask(parcelId, { reason: reason.trim(), ...(photos.length ? { photoRefs: photos } : {}) });
    setBusy(false);
    if (r.error) return setError(r.error);
    setAsking(false);
    setReason('');
    setPhotos([]);
    await load();
  };

  return (
    <Card title={t('returns.buyer.title', { store })}>
      {cur?.state === 'asked' ? <Note icon="clock" title={t('returns.buyer.asked', { day: dayOf(cur.askedAt), store })} detail={t('returns.buyer.askedDetail')} /> : null}
      {cur?.state === 'declined' ? <Note tone="warn" icon="info" title={t('returns.buyer.declined', { store })} detail={t('returns.buyer.declinedDetail', { reason: cur.declineReason ?? '' })} /> : null}
      {cur?.state === 'accepted' && cur.code ? (
        <>
          <Note tone="ok" icon="check" title={t('returns.buyer.accepted', { store })} detail={t('returns.buyer.takeTo', { shop: cur.fromShop, day: dayOf(cur.codeUntil ?? cur.askedAt) })} />
          <CodeCard label={t('returns.buyer.codeLabel')} code={cur.code} sayLabel={t('returns.buyer.hear')} />
          <p class="hint">{cur.paidBy === 'buyer' && cur.price ? t('returns.buyer.youPayNow', { amount: formatMoney(cur.price.amount, cur.price.currency) }) : t('returns.buyer.storePaysNow')}</p>
        </>
      ) : null}
      {cur?.state === 'handed_in' ? <Note tone="ok" icon="check" title={t('returns.buyer.handedIn', { shop: cur.fromShop })} detail={t('returns.buyer.handedInDetail', { store, parcel: cur.returnParcelId ?? '' })} /> : null}
      {cur?.state === 'lapsed' ? <Note icon="info" title={t('returns.buyer.lapsed')} detail={terms.can === 'yes' ? t('returns.buyer.lapsedDetail') : undefined} /> : null}

      {terms.can === 'none' ? <Note icon="info" title={t('returns.buyer.none', { store })} detail={t('returns.buyer.noneDetail')} /> : null}
      {terms.can === 'closed' && terms.windowEndsAt ? <Note icon="info" title={t('returns.buyer.closed', { store, day: dayOf(terms.windowEndsAt) })} /> : null}

      {terms.can === 'yes' ? (
        asking ? (
          <div>
            {error ? <ErrorNote error={error} showDetail /> : null}
            <div class="field">
              <label class="field__label" for={`return-reason-${parcelId}`}>
                {t('returns.buyer.reason')}
              </label>
              <textarea id={`return-reason-${parcelId}`} class="input" rows={3} maxLength={500} value={reason} placeholder={t('returns.buyer.reasonPh')} onInput={(e) => setReason(e.currentTarget.value)} />
            </div>
            {photos.length ? <p class="hint">{t('returns.buyer.photos', { count: photos.length })}</p> : null}
            {photos.length < MAX_PHOTOS ? (
              <PhotoField key={`return-photo-${photos.length}`} id={`return-photo-${parcelId}-${photos.length}`} value="" label={t('returns.buyer.photo')} upload={upload} onCapture={(ref) => setPhotos((p) => (p.includes(ref) || p.length >= MAX_PHOTOS ? p : [...p, ref]))} disabled={busy} />
            ) : null}
            <Button chevron={false} busy={busy} disabled={reason.trim().length < 3} onClick={() => void send()}>
              {t('returns.buyer.send')}
            </Button>
            <Button variant="link" icon="close" onClick={() => setAsking(false)}>
              {t('returns.buyer.cancel')}
            </Button>
          </div>
        ) : (
          <>
            {terms.windowEndsAt ? <p class="card__note">{t('returns.buyer.until', { day: dayOf(terms.windowEndsAt) })}</p> : null}
            <p class="card__note">{terms.paidBy === 'buyer' ? t('returns.buyer.youPay') : t('returns.buyer.storePays')}</p>
            <Button variant="outline" chevron={false} onClick={() => setAsking(true)}>
              {t('returns.buyer.ask')}
            </Button>
          </>
        )
      ) : null}
    </Card>
  );
}
