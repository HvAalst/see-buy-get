import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import type { SbgClient, SbgError } from '../../../lib/sbg';
import { createBuyerReturnsApi, type StoreReturnRow } from '../../../lib/sbg/personas/buyer-returns';
import { formatDate, formatMoney, useT, type MessageKey } from '../../../shared/i18n';
import { AuthImage, Button, Card, ErrorNote, Listing, PastLink, Pill } from '../../../shared/ui';
import type { NetworkPoint } from '../types';
import type { VendorActions } from '../useVendorApp';
import { ShopPicker } from './ShopPicker';

const dayOf = (iso: string) => formatDate(iso, { dateStyle: 'medium' });

/**
 * 2026-12-15 — RETURNS BUYERS ASKED FOR (backend buyer-return.service.ts), in the store's Orders. Each with the buyer's words and
 * photos; accepted — the way back priced and held, a store that pays billed only when the buyer hands it in — or declined with a
 * reason the buyer reads. Where the order was not handed in at a shop, the store names the shop it comes back to.
 *
 * 2026-12-16 — CHOSEN, NEVER TYPED: that shop is picked with the store's own shop picker (ShopPicker.tsx, as a buyer's collection shop
 * is): found near a place, on the map or in the list, previewed before it is chosen. The store's shops are read once it is needed.
 */
export interface ReturnShops {
  points: readonly NetworkPoint[];
  ready: boolean;
  load: () => void;
  findPlace: VendorActions['findPlace'];
}

export function BuyerReturns({ client, vendorId, shops }: { client: SbgClient | null; vendorId: string | undefined; shops?: ReturnShops }) {
  const t = useT();
  const api = useMemo(() => (client ? createBuyerReturnsApi(client) : null), [client]);
  const [rows, setRows] = useState<StoreReturnRow[] | null>(null);
  const load = useCallback(async () => {
    if (!api || !vendorId) return;
    const r = await api.forStore(vendorId);
    setRows(r.error ? null : (r.data?.items ?? []));
  }, [api, vendorId]);
  useEffect(() => void load(), [load]);

  if (!api || !vendorId || !rows || !rows.length) return null;
  const waiting = rows.filter((r) => r.state === 'asked').length;
  // 2026-12-27 — asked, and accepted but not handed in yet, are the store's work; the rest is over and stands behind a link.
  const open = rows.filter((r) => r.state === 'asked' || r.state === 'accepted');
  const over = rows.filter((r) => !open.includes(r));
  const list = (some: StoreReturnRow[]) => (
    <Listing rows={some} words={(r) => [r.parcelId, r.externalOrderId ?? '', r.reason]}>
      {(shown) => (
        <div class="rows" role="list">
          {shown.map((r) => (
            <ReturnRow key={r.returnId} row={r} vendorId={vendorId} api={api} shops={shops} onChanged={() => void load()} />
          ))}
        </div>
      )}
    </Listing>
  );
  return (
    <Card title={t('returns.store.title')} aside={waiting ? <span class="row__count">{waiting}</span> : undefined}>
      <p class="card__note">{waiting ? t('returns.store.waiting', { count: waiting }) : t('returns.store.lede')}</p>
      {open.length ? list(open) : null}
      <PastLink title={t('returns.store.over')} count={over.length}>
        {list(over)}
      </PastLink>
    </Card>
  );
}

function ReturnRow({ row: r, vendorId, api, shops, onChanged }: { row: StoreReturnRow; vendorId: string; api: ReturnType<typeof createBuyerReturnsApi>; shops?: ReturnShops; onChanged: () => void }) {
  const t = useT();
  const [declining, setDeclining] = useState(false);
  const [why, setWhy] = useState('');
  const [backTo, setBackTo] = useState<{ did: string; name: string } | null>(null);
  const [picking, setPicking] = useState(false);
  const choose = () => {
    if (shops && !shops.ready) shops.load();
    setPicking(true);
  };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);
  const act = async (go: () => Promise<{ error?: SbgError | null }>) => {
    setBusy(true);
    setError(null);
    const got = await go();
    setBusy(false);
    if (got.error) return setError(got.error);
    onChanged();
  };
  const tone = r.state === 'asked' ? 'warn' : r.state === 'accepted' || r.state === 'handed_in' ? 'ok' : 'idle';
  return (
    <div class="row row--static" role="listitem">
      <span class="row__body">
        <span class="row__t">
          {r.externalOrderId ? `${r.externalOrderId} · ${r.parcelId}` : r.parcelId} <Pill tone={tone}>{t(`returns.store.state.${r.state}` as MessageKey)}</Pill>
        </span>
        <span class="row__s">{t('returns.store.asked', { day: dayOf(r.askedAt) })}</span>
        <span class="row__s">{t('returns.store.reason', { reason: r.reason })}</span>
        <span class="row__s">{t('returns.store.from', { shop: r.fromShop })}</span>
        {r.toShop ? <span class="row__s">{t('returns.store.backTo', { shop: r.toShop })}</span> : r.backTo ? <span class="row__s">{t('returns.store.backTo', { shop: r.backTo.name })}</span> : null}
        <span class="row__s">{t(r.paidBy === 'buyer' ? 'returns.store.buyerPays' : 'returns.store.storePays')}</span>
        {r.price && r.state === 'accepted' ? <span class="row__s">{t('returns.store.price', { amount: formatMoney(r.price.amount, r.price.currency) })}</span> : null}
        {r.codeUntil ? <span class="row__s">{t('returns.store.until', { day: dayOf(r.codeUntil) })}</span> : null}
        {r.returnParcelId ? <span class="row__s">{t('returns.store.handedIn', { parcel: r.returnParcelId })}</span> : null}
        {r.declineReason ? <span class="row__s">{t('returns.store.declined', { reason: r.declineReason })}</span> : null}
        {r.photoRefs.map((m, i) => (
          <AuthImage key={m} mediaId={m} load={(id) => api.photo(vendorId, r.returnId, id) as never} alt={t('returns.store.photo', { n: i + 1 })} />
        ))}
        {error ? <ErrorNote error={error} showDetail /> : null}
        {r.state === 'asked' ? (
          declining ? (
            <>
              <div class="field">
                <label class="field__label" for={`decline-${r.returnId}`}>
                  {t('returns.store.declineWhy')}
                </label>
                <input id={`decline-${r.returnId}`} class="input" maxLength={300} value={why} onInput={(e) => setWhy(e.currentTarget.value)} />
              </div>
              <Button variant="outline" chevron={false} busy={busy} disabled={why.trim().length < 3} onClick={() => void act(() => api.decline(vendorId, r.returnId, why.trim()))}>
                {t('returns.store.declineSend')}
              </Button>
            </>
          ) : (
            <>
              {r.backTo ? null : (
                <div class="field">
                  <span class="field__label">{t('returns.store.backToField')}</span>
                  {backTo ? <p class="card__note">{t('returns.store.backTo', { shop: backTo.name })}</p> : <p class="hint">{t('returns.store.backToHint')}</p>}
                  {picking && shops && !shops.ready ? <p class="hint">{t('vendor.mint.findingShops')}</p> : null}
                  {picking && shops ? (
                    <ShopPicker
                      points={shops.points}
                      findPlace={shops.findPlace}
                      onPick={(did) => {
                        setBackTo({ did, name: shops.points.find((p) => p.did === did)?.shopName ?? did });
                        setPicking(false);
                      }}
                      placeLabel={t('returns.store.backToPlace')}
                      placeHolder={t('returns.store.backToPlacePh')}
                      placeId={`back-place-${r.returnId}`}
                      chooseLabel={t('returns.store.backToHere')}
                      sheetTitle={t('returns.store.backToField')}
                      mapLabel={(count) => t('returns.store.backToMap', { count })}
                    />
                  ) : shops ? (
                    <Button variant="outline" full={false} chevron={false} onClick={choose}>
                      {t(backTo ? 'returns.store.backToChange' : 'returns.store.backToChoose')}
                    </Button>
                  ) : null}
                </div>
              )}
              <Button chevron={false} busy={busy} disabled={!r.backTo && !backTo} onClick={() => void act(() => api.accept(vendorId, r.returnId, r.backTo ? undefined : backTo?.did))}>
                {t('returns.store.accept')}
              </Button>
              <Button variant="link" icon="close" onClick={() => setDeclining(true)}>
                {t('returns.store.decline')}
              </Button>
            </>
          )
        ) : null}
      </span>
    </div>
  );
}
