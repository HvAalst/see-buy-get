import { useEffect, useMemo, useState } from 'preact/hooks';
import { readerLocale, useT, type MessageKey } from '../../../shared/i18n';
import { ServerListing, useServerListing, type ServerPage } from '../../../shared/ui/Listing';
import { ctag } from '../../../shared/ui/ctag';
import { countryNameIn } from '../../../shared/documents/documents';
import { createBuyerReturnsApi, type StaffReturnRow } from '../../../lib/sbg/personas/buyer-returns';
import type { TowerActions, TowerState } from '../useTowerApp';
import { DocumentStrip, throughDoor } from './DocumentStrip';
import { stampDay } from '../stamp';
import { Queue } from '../Queue';

type Client = ReturnType<TowerActions['client']>;

const dayOf = (iso: string) => stampDay(iso);

/**
 * 2026-12-15 — RETURNS BUYERS ASKED FOR, for support (backend buyer-return.controller.ts, GET sbg/buyer-returns): each in the
 * parcel's country, where it stands and why — the buyer's words, the store's answer. Read only: the store decides, and the photos
 * are the buyer's and the store's (counted here, never shown). A parcel opens in the lookup above with one tap.
 *
 * 2026-12-16 — read a page at a time and searched on the server, as every list is: the screen holds the twenty it shows. How many
 * wait for their store is the server's own count, in the reader's countries (`state=asked`).
 *
 * 2026-12-16 — and the buyer's photos themselves, under the return they were added to: each opened only through support's own door to
 * that return (staff-pictures.controller.ts, `buyerReturnPhotoBlob`), in the parcel's country, every look noted — never the general
 * media door. Deleted 90 days after the return was asked for, the strip says so instead.
 */
export function BuyerReturnsPanel({ client, onOpen, state, actions }: { client: Client; onOpen: (parcelId: string) => void; state?: TowerState; actions?: TowerActions }) {
  const t = useT();
  const api = useMemo(() => (client ? createBuyerReturnsApi(client.client.sbg) : null), [client]);
  const list = useServerListing<StaffReturnRow>(async (ask): Promise<ServerPage<StaffReturnRow> | null> => {
    if (!api) return null;
    const r = await api.forStaff(ask);
    const page = r.error ? undefined : r.data;
    return page && Array.isArray(page.items) ? { items: page.items, total: Number(page.total ?? page.items.length) } : null;
  }, [api]);
  const [waiting, setWaiting] = useState(0);
  useEffect(() => {
    if (!api) return;
    let gone = false;
    void api.forStaff({ state: 'asked', limit: 1, offset: 0 }).then((r) => {
      if (!gone && !r.error) setWaiting(Number(r.data?.total ?? r.data?.items?.length ?? 0));
    });
    return () => {
      gone = true;
    };
  }, [api]);
  if (!api || list.rows === null) return null;
  const tone = (s: StaffReturnRow['state']) => (s === 'asked' ? 'warn' : s === 'declined' || s === 'lapsed' ? 'quiet' : 'info');

  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.buyerReturns.title')}</span>
        {waiting ? <span class="chint">{t('tower.buyerReturns.waiting', { n: waiting })}</span> : null}
      </div>
      <p class="chint">{t('tower.buyerReturns.lede')}</p>
      <ServerListing list={list} empty={<p class="cons__empty">{t('tower.buyerReturns.none')}</p>}>
          {(shown) => (
            <Queue
              rows={shown}
              rowKey={(r) => r.returnId}
              onOpen={(r) => onOpen(r.parcelId)}
              cols={[
                { head: t('tower.col.state'), cell: (r) => <span class={ctag(tone(r.state))}>{t(`tower.buyerReturns.state.${r.state}` as MessageKey)}</span> },
                { head: t('tower.col.parcel'), lead: true, cell: (r) => t('tower.buyerReturns.open', { parcel: r.parcelId }) },
                { head: t('tower.col.shop'), cell: (r) => r.storeName },
                { head: t('tower.col.country'), cell: (r) => countryNameIn(r.country, readerLocale() ?? 'en') },
                {
                  head: t('tower.col.details'),
                  words: true,
                  cell: (r) => [t('tower.buyerReturns.asked', { date: dayOf(r.askedAt) }), t(r.paidBy === 'buyer' ? 'tower.buyerReturns.paidByBuyer' : 'tower.buyerReturns.paidByStore'), t('tower.buyerReturns.photos', { n: r.photoCount })].join(' · '),
                },
                {
                  head: t('tower.col.why'),
                  words: true,
                  cell: (r) => (
                    <>
                      <div>“{r.reason}”</div>
                      {state && actions && r.photoCount > 0 ? (
                        <DocumentStrip
                          refs={r.photoRefs ?? []}
                          state={state}
                          actions={actions}
                          load={throughDoor(actions, (doors, id, v) => doors.buyerReturnPhotoBlob(r.returnId, id, v))}
                          titleKey="tower.buyerReturns.photosTitle"
                          emptyKey="tower.buyerReturns.photosGone"
                        />
                      ) : null}
                    </>
                  ),
                  sub: (r) => (
                    <>
                      {r.declineReason ? <div>{t('tower.buyerReturns.declined', { reason: r.declineReason })}</div> : null}
                      {r.codeUntil ? <div>{t('tower.buyerReturns.codeUntil', { date: dayOf(r.codeUntil) })}</div> : null}
                    </>
                  ),
                },
                {
                  head: t('tower.col.act'),
                  cell: (r) =>
                    r.returnParcelId ? (
                      <>
                        <span class="chint">{t('tower.buyerReturns.handedIn', { date: dayOf(r.handedInAt ?? r.askedAt), parcel: r.returnParcelId })}</span>
                        <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => onOpen(r.returnParcelId!)}>
                          {t('tower.buyerReturns.open', { parcel: r.returnParcelId })}
                        </button>
                      </>
                    ) : null,
                },
              ]}
            />
          )}
      </ServerListing>
    </section>
  );
}
