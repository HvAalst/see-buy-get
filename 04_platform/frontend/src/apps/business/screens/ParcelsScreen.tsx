import { ctag } from '../../../shared/ui/ctag';
import { usePageCamera } from '../../../shared/ui/usePageCamera';
import { useKeptForm, type FormStore } from '../../../shared/keptForm';
import { KeptNote } from '../../../shared/ui/KeptNote';
import { AskToOpen } from '../../../shared/opening/AskToOpen';
import { businessConfig } from '../api';
import { countryNameIn } from '../../../shared/documents/documents';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { useCallback, useEffect, useState } from 'preact/hooks';
import { formatDate, useT } from '../../../shared/i18n';
import { CodeCard } from '../../../shared/ui/CodeCard';
import { downscaleImage } from '../../../shared/media';
import { uploadFailureSentence, refusalSentence } from '../../../shared/ui/ErrorNote';
import { failedWords, mediaIdOf, type Uploaded } from '../../../shared/upload';
import { Listing, LiveBagTag, PaperSheet, ServerListing, usePaper, useServerListing, WeightInput } from '../../../shared/ui';
import { MonthlyInvoices } from '../../../shared/MonthlyInvoices';
import { pageOfSvg } from '../../../shared/ui/paperPreview';
import { ConsolePick } from '../../tower/ConsolePick';
import { SitePicker } from '../../tower/screens/SitePicker';
import type { BusinessClient, BusinessView } from '../api';
import { mayAct, mayManage, sectionsFor, type Section } from '../logic';
import {
  bookWord,
  EMPTY_PARCEL,
  money,
  OWN_PLACE,
  TO_PLACE,
  parcelPriceGaps,
  parcelSendGaps,
  parcelSize,
  parcelsApi,
  parcelStage,
  sendBody,
  shopChoices,
  stageTag,
  stepSaid,
  type BusinessParcel,
  type BusinessParcelDetail,
  type DockView,
  type NetworkShop,
  type ParcelCollection,
  type ParcelAccount,
  rateLine,
  type ParcelBookLine,
  type ParcelCallOff,
  type ParcelMove,
  moveLine,
  moveShopChoices,
  type ParcelForm,
} from '../parcels';
import { AnotherWaySheet } from '../../../shared/AnotherWaySheet';
import { defaultReaderLanguage, readerLanguageChoices } from '../../../shared/readerLanguage';
import type { SbgError } from '../../../lib/sbg';

type Err = SbgError | null | undefined;
const words = (e: Err) => (e ? refusalSentence(e) : null);
const when = (iso: string) => formatDate(iso, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/**
 * PARCELS (the user, 2026-10-29: business parcels "Billed to the business", from "A prepaid balance"). The parcel account
 * first — its balance, a top-up waiting to be confirmed — then sending one from a shop to a shop, and the parcels sent:
 * where each stands, the code for its receiver, its label, paying for one the balance did not cover, and calling one off.
 */
export function ParcelsScreen({ business, client, onGo }: { business: BusinessView; client: BusinessClient | null; onGo?: (section: Section) => void }) {
  const t = useT();
  const works = mayAct(business.you.role);
  const owner = mayManage(business.you.role);
  const api = client ? parcelsApi(client.client.sbg) : null;
  const [account, setAccount] = useState<ParcelAccount | null>(null);
  // 2026-11-30 — the list comes from the server a page at a time, searched there: every parcel the business ever sent
  // can be reached, where the newest 200 were. `read` says when it is read again: after anything on this screen changed.
  const [read, setRead] = useState(0);
  const [openRow, setOpenRow] = useState<BusinessParcel | null>(null);
  const [shops, setShops] = useState<NetworkShop[]>([]);
  // 2026-11-23 — where a parcel may be collected: the business's own country, and other EU countries (step 3b).
  const [toShops, setToShops] = useState<NetworkShop[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [topping, setTopping] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [bookOpen, setBookOpen] = useState(false);
  // Its own places a parcel can be delivered to (2026-10-29).
  const [places, setPlaces] = useState<Array<{ siteId: string; name: string }>>([]);

  const load = useCallback(async () => {
    if (!api) return;
    const a = await api.account();
    if (a.error) return setError(words(a.error));
    setAccount(a.data ?? null);
    setRead((n) => n + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client]);

  useEffect(() => {
    void load();
  }, [load]);

  const accountOpen = Boolean(account?.open);
  const list = useServerListing<BusinessParcel>(
    async (ask) => {
      if (!api || !accountOpen) return { items: [], total: 0 };
      const l = await api.list(ask);
      return l.error ? null : { items: l.data?.items ?? [], total: l.data?.total ?? 0 };
    },
    [client, accountOpen, read],
  );

  useEffect(() => {
    if (!api || !sending || shops.length) return;
    void api.shops().then((r) => {
      const all = r.error ? [] : ((r.data as NetworkShop[] | undefined) ?? []);
      setShops(shopChoices(all, business.country));
      setToShops(shopChoices(all, business.country, true));
    });
    const sites = (client?.api as never as { sites?: (entityId: string) => Promise<{ data?: unknown; error?: unknown }> }).sites;
    void sites?.(business.entityId).then((r) => setPlaces(r.error || !r.data ? [] : (((r.data as { sites?: Array<{ siteId: string; name: string; kind: string }> }).sites ?? []).filter((s) => s.kind === 'delivery' || s.kind === 'loading'))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, sending]);

  const act = async (key: string, fn: () => Promise<{ error?: Err }>, note?: string): Promise<boolean> => {
    setBusy(key);
    setError(null);
    setDone(null);
    const r = await fn();
    setBusy(null);
    if (r.error) {
      setError(words(r.error));
      return false;
    }
    if (note) setDone(note);
    await load();
    return true;
  };

  if (!account) {
    return (
      <>
        <Head />
        {error ? <p class="cerr"><Abbreviated text={error} /></p> : <p class="cons__empty">{t('business.loading')}</p>}
      </>
    );
  }

  if (!account.open) {
    return (
      <>
        <Head />
        {error ? <p class="cerr"><Abbreviated text={error} /></p> : null}
        <section class="cons__panel">
          <div class="cons__panelhead">
            <span class="cons__panelt">{t('business.parcels.openTitle')}</span>
          </div>
          <ol class="biz-steps">
            <li>{t('business.parcels.openStep1')}</li>
            <li>{t('business.parcels.openStep2')}</li>
            <li>{t('business.parcels.openStep3')}</li>
          </ol>
          {!account.canOpen ? (
            <>
              <p class="chint">{account.whyNot}</p>
              {/* 2026-11-04 — and the way to ask SeeBuyGet to open where this business is. */}
              <AskToOpen country={business.country} kind="other" config={businessConfig()} />
              {/* 2026-11-03 — the owner: "it is not clear how to open a parcel account so that is an open end": say where to go
                  next. A load is settled between the business and its carrier, so it works where we hold no money yet. */}
              {onGo && sectionsFor(business.activities).includes('loads') ? (
                <>
                  <p class="chint">{t('business.parcels.notYetNext')}</p>
                  <div class="twr-panelend">
                    <button type="button" class="cbtn cbtn--primary" onClick={() => onGo('loads')}>
                      {t('business.parcels.toLoads')}
                    </button>
                  </div>
                </>
              ) : null}
            </>
          ) : !works ? (
            <p class="chint">{t('business.parcels.viewerNoOpen')}</p>
          ) : (
            <div class="twr-panelend">
              <button type="button" class="cbtn cbtn--primary" disabled={busy !== null} onClick={() => void act('open', () => api!.open(), t('business.parcels.opened'))}>
                {t('business.parcels.open')}
              </button>
            </div>
          )}
        </section>
      </>
    );
  }

  const currency = account.company?.currency ?? '';
  // The row opened stays open when the list is searched or paged past it.
  const opened = openId ? (list.rows?.find((r) => r.parcelId === openId) ?? (openRow?.parcelId === openId ? openRow : undefined)) : undefined;

  return (
    <>
      <Head />
      {done ? <p class="cnote">{done}</p> : null}
      {error ? <p class="cerr"><Abbreviated text={error} /></p> : null}

      <div class="twr-kpis biz-kpis">
        <div class={`twr-kpi${(account.balance ?? 0) <= 0 ? ' twr-kpi--risk' : ''}`}>
          <div class="twr-kpi__v">{money(account.balance, currency)}</div>
          <div class="twr-kpi__l">{t('business.parcels.balance')}</div>
        </div>
        <div class="twr-kpi">
          <div class="twr-kpi__v">{account.moving}</div>
          <div class="twr-kpi__l">{t('business.parcels.moving')}</div>
        </div>
        <div class={`twr-kpi${account.unpaid ? ' twr-kpi--risk' : ''}`}>
          <div class="twr-kpi__v">{account.unpaid}</div>
          <div class="twr-kpi__l">{t('business.parcels.unpaidCount')}</div>
        </div>
      </div>

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('business.parcels.moneyTitle')}</span>
        </div>
        <p class="chint">{t('business.parcels.heldBy', { company: account.company?.name ?? '' })}</p>
        {/* 2026-11-12 — its own rate, agreed with our company (the owner's D3). */}
        {account.rate ? <p class="chint">{rateLine(account.rate, account.company?.name ?? '', currency, t)}</p> : null}
        {account.waiting ? (
          <p class="cnote" role="status">
            {t(account.waiting.pushed ? 'business.parcels.waitingPushed' : 'business.parcels.waiting', { amount: money(account.waiting.amount, account.waiting.currency), reference: account.waiting.reference })}
            {account.waiting.instructions ? ` ${account.waiting.instructions}` : ''}
          </p>
        ) : null}
        {/* 2026-12-22 — the page to pay on (Mollie's iDEAL): it was never opened. */}
        {account.waiting?.link ? (
          <div class="twr-panelend">
            <a class="cbtn" href={account.waiting.link}>
              {t('common.topUp.payNow')}
            </a>
          </div>
        ) : null}
        {account.terms?.freeAbove && account.terms.amount ? <p class="chint">{t('business.parcels.terms', { fee: money(account.terms.amount, currency), above: money(account.terms.freeAbove, currency) })}</p> : null}
        {/* 2026-12-23 — its address before any money in: an owner's to give, under its details, one tap away. */}
        {works && account.addressNeeded ? <p class="chint">{t(owner ? 'business.parcels.addressFirst' : 'business.parcels.addressOwner')}</p> : null}
        {works && !topping ? (
          <div class="twr-panelend">
            {!account.addressNeeded ? (
              <button type="button" class="cbtn cbtn--ghost" onClick={() => setTopping(true)}>
                {t('business.parcels.topUp')}
              </button>
            ) : owner && onGo ? (
              <button type="button" class="cbtn cbtn--primary" onClick={() => onGo('details')}>
                {t('business.parcels.addressGo')}
              </button>
            ) : null}
            <button type="button" class="cbtn cbtn--ghost" onClick={() => setBookOpen(!bookOpen)}>
              {t(bookOpen ? 'business.parcels.bookHide' : 'business.parcels.bookShow')}
            </button>
          </div>
        ) : null}
        {topping ? (
          <TopUpForm
            currency={currency}
            busy={busy === 'top-up'}
            onCancel={() => setTopping(false)}
            onAsk={async (amount, phone) => {
              // 2026-12-22 — a payment page (Mollie's iDEAL, the Netherlands): it opens at once; the page sends them back here.
              let link: string | undefined;
              const asked = async () => {
                const r = await api!.topUp(amount, phone);
                link = r.data?.waiting?.link;
                return r;
              };
              if (await act('top-up', asked, t('business.parcels.asked'))) {
                setTopping(false);
                if (link) globalThis.location?.assign(link);
              }
            }}
          />
        ) : null}
        {bookOpen && api ? <Book api={api} currency={currency} /> : null}
      </section>

      {/* 2026-12-22 — one invoice a month, and the statement of any month (the money audit, slice 4). */}
      {api && account?.open ? <MonthlyInvoices look="console" load={api.invoices} page={api.invoicePage} statement={api.statementPage} /> : null}

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('business.parcels.sendTitle')}</span>
        </div>
        {!works ? (
          <p class="chint">{t('business.parcels.viewerNoSend')}</p>
        ) : !sending ? (
          <>
            <p class="chint">{t('business.parcels.sendHint')}</p>
            <div class="twr-panelend">
              <button type="button" class="cbtn cbtn--primary" onClick={() => setSending(true)}>
                {t('business.parcels.sendOpen')}
              </button>
            </div>
          </>
        ) : api ? (
          <SendForm
            api={api}
            begun={client?.begun ?? null}
            shops={shops}
            toShops={toShops}
            country={business.country}
            places={places}
            collection={account.collection}
            balance={account.balance ?? 0}
            onCancel={() => setSending(false)}
            onSent={async (sent) => {
              setSending(false);
              setOpenId(sent.parcel.parcelId);
              setDone(t(sent.paid ? 'business.parcels.sentPaid' : 'business.parcels.sentUnpaid', { id: sent.parcel.parcelId }));
              await load();
            }}
          />
        ) : null}
      </section>

      {/* 2026-11-15 — the collection code by email to receivers (plan R3): the account's own switch. */}
      {api ? <EmailCodePanel api={api} on={Boolean(account.emailCode)} onChanged={() => void load()} /> : null}
      {api ? <CollectPanel api={api} siteApi={client?.api ?? null} business={business} works={works} collection={account.collection} onChanged={() => void load()} /> : null}

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('business.parcels.listTitle', { n: account.sent })}</span>
        </div>
        {
          <ServerListing list={list} loading={<p class="cons__empty">{t('business.loading')}</p>} failed={
              // Could not be read: said so, with the way to ask again — never as “none yet”.
              <p class="cons__empty">
                {t('common.listFailed')}{' '}
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={list.reload}>
                  {t('common.retry')}
                </button>
              </p>
            }
            empty={<p class="cons__empty">{t('business.parcels.none')}</p>}>
            {(shown) => (
          <div class="crows">
            {shown.map((r) => {
              // 2026-12-17 (q4 1) — a closed box dealt with under its country's rule is tagged with what was done, as its steps say it.
              const tag = stageTag(r, t);
              return (
                <button key={r.parcelId} type="button" class={`crow${openId === r.parcelId ? ' crow--on' : ''}`} onClick={() => {
                  setOpenRow(r);
                  setOpenId(openId === r.parcelId ? null : r.parcelId);
                }}>
                  <span class="crow__body">
                    <span class="crow__top">
                      <span class="crow__name">{r.reference ? `${r.reference} · ` : ''}{r.toOwnPlace ? t('business.parcels.toPlace', { place: r.toOwnPlace.label }) : t('business.parcels.toShop', { shop: r.to.name })}</span>
                      <span class={ctag(tag.tone)}>{tag.words}</span>
                    </span>
                    <span class="crow__sub">{[r.receiver, money(r.cost, r.currency), r.sentBy, when(r.createdAt)].filter(Boolean).join(' · ')}</span>
                    <span class="crow__sub ctbl__mono">{r.parcelId}</span>
                  </span>
                </button>
              );
            })}
          </div>
            )}
          </ServerListing>
        }
      </section>

      {opened && api ? <ParcelOpened key={opened.parcelId} api={api} row={opened} works={works} busy={busy} act={act} /> : null}
    </>
  );
}

function Head() {
  const t = useT();
  return (
    <header class="cons__head">
      <h1 class="cons__title">{t('business.parcels.title')}</h1>
      <p class="cons__lede">{t('business.parcels.lede')}</p>
    </header>
  );
}

/* ------------------------------------------------------- its own place -- */

/**
 * COLLECTED FROM ITS OWN PLACE (the user, 2026-10-29: "they can set their own (business address) pick up"). One of its
 * places where goods are loaded becomes where drivers collect its parcels: they are bagged there by where they go, each
 * bag closed with its seal and a photograph, and the drivers near are told there is a bag to collect.
 */
function EmailCodePanel({ api, on, onChanged }: { api: ReturnType<typeof parcelsApi>; on: boolean; onChanged: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('business.parcels.emailCode.title')}</span>
      </div>
      <label class="checkline">
        <input
          type="checkbox"
          checked={on}
          disabled={busy}
          onChange={async (e) => {
            setBusy(true);
            setError(null);
            const r = await api.emailCode(e.currentTarget.checked);
            setBusy(false);
            if (r.error) return setError(refusalSentence(r.error));
            onChanged();
          }}
        />
        <span>{t('business.parcels.emailCode.tick')}</span>
      </label>
      <p class="chint">{t('business.parcels.emailCode.note')}</p>
      {error ? <p class="cerr">{error}</p> : null}
    </section>
  );
}

function CollectPanel({ api, siteApi, business, works, collection, onChanged }: { api: ReturnType<typeof parcelsApi>; siteApi: unknown; business: BusinessView; works: boolean; collection?: ParcelCollection; onChanged: () => void }) {
  const t = useT();
  const [siteId, setSiteId] = useState('');
  const [bays, setBays] = useState('2');
  const [corner, setCorner] = useState('0');
  // 2026-11-06 — its room for bags, said again once its place is chosen.
  const [roomBays, setRoomBays] = useState(String(collection?.bays ?? 2));
  const [roomCorner, setRoomCorner] = useState(String(collection?.closedRoom ?? 0));
  const roomOk = Number.isInteger(Number(roomBays)) && Number(roomBays) >= 1 && Number.isInteger(Number(roomCorner)) && Number(roomCorner) >= 0;
  const roomChanged = Number(roomBays) !== (collection?.bays ?? 2) || Number(roomCorner) !== (collection?.closedRoom ?? 0);
  const [dock, setDock] = useState<DockView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState<string | null>(null);
  // 2026-12-03 — a bag's tag shown on the screen: its QR code (with the bag's secret) and check code, for the driver.
  const [tagOf, setTagOf] = useState<string | null>(null);
  const [seal, setSeal] = useState('');
  const [photoRef, setPhotoRef] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoSaid, setPhotoSaid] = useState<string | null>(null);
  // 2026-11-06 — the group being sent another way (its key and its parcels).
  const [another, setAnother] = useState<{ key: string; parcelIds: string[] } | null>(null);

  const loadDock = useCallback(async () => {
    if (!collection) return setDock(null);
    const r = await api.dock();
    if (r.error) setError(words(r.error));
    else setDock(r.data ?? null);
  }, [api, collection]);
  useEffect(() => {
    void loadDock();
  }, [loadDock]);

  const run = async (fn: () => Promise<{ error?: Err; data?: unknown }>, after?: () => void) => {
    setBusy(true);
    setError(null);
    const r = await fn();
    setBusy(false);
    if (r.error) return setError(words(r.error));
    if (r.data && (r.data as DockView).groups) setDock(r.data as DockView);
    after?.();
  };

  const photo = async (file: File | undefined) => {
    if (!file) return;
    setPhotoBusy(true);
    setPhotoSaid(null);
    const up = await uploadContent(api, file);
    setPhotoBusy(false);
    setPhotoRef(mediaIdOf(up) ?? '');
    setPhotoSaid(failedWords(up));
  };
  // 2026-12-25 — on a phone, the page's own camera (usePageCamera): what was typed here stays.
  const camera = usePageCamera((file) => void photo(file), { title: t('business.parcels.bagPhoto') });

  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('business.parcels.collectTitle')}</span>
      </div>
      {error ? <p class="cerr"><Abbreviated text={error} /></p> : null}
      {!collection ? (
        <>
          <p class="chint">{t('business.parcels.collectHint')}</p>
          {works ? (
            <>
              <div class="biz-two">
                <SitePicker kind="loading" entityId={business.entityId} api={siteApi as never} value={siteId} onChange={setSiteId} label={t('business.parcels.collectPlace')} addLabel={t('business.parcels.collectAdd')} />
                <label class="cfield">
                  <span class="cfield__label">{t('business.parcels.collectBays')}</span>
                  <input class="cinput" inputMode="numeric" value={bays} onInput={(e) => setBays((e.target as HTMLInputElement).value)} />
                  <span class="chint">{t('business.parcels.collectBaysHint')}</span>
                </label>
                <label class="cfield">
                  <span class="cfield__label">{t('business.parcels.collectCorner')}</span>
                  <input class="cinput" inputMode="numeric" value={corner} onInput={(e) => setCorner((e.target as HTMLInputElement).value)} />
                  <span class="chint">{t('business.parcels.collectCornerHint')}</span>
                </label>
              </div>
              <div class="twr-panelend">
                <button type="button" class="cbtn cbtn--primary" disabled={busy || !siteId} onClick={() => void run(() => api.collectFrom(siteId, Number(bays) || undefined, Number.isInteger(Number(corner)) && Number(corner) >= 0 ? Number(corner) : undefined), onChanged)}>
                  {t('business.parcels.collectSet')}
                </button>
              </div>
            </>
          ) : null}
        </>
      ) : (
        <>
          <p class="chint">{t('business.parcels.collectAt', { place: collection.label, zone: collection.zone, bays: collection.bays })}</p>
          {/* 2026-11-06 — the closed bags waiting there for drivers, and the corner they stand in. */}
          {dock && (dock.corner > 0 || dock.closedWaiting > 0) ? <p class="chint">{t('business.parcels.dockCorner', { waiting: dock.closedWaiting, corner: dock.corner })}</p> : null}
          {works ? (
            <>
              <div class="biz-two">
                <label class="cfield">
                  <span class="cfield__label">{t('business.parcels.collectBays')}</span>
                  <input class="cinput" inputMode="numeric" value={roomBays} onInput={(e) => setRoomBays((e.target as HTMLInputElement).value)} />
                </label>
                <label class="cfield">
                  <span class="cfield__label">{t('business.parcels.collectCorner')}</span>
                  <input class="cinput" inputMode="numeric" value={roomCorner} onInput={(e) => setRoomCorner((e.target as HTMLInputElement).value)} />
                  <span class="chint">{t('business.parcels.collectCornerHint')}</span>
                </label>
              </div>
              <div class="twr-panelend">
                <button type="button" class="cbtn cbtn--ghost" disabled={busy || !roomOk || !roomChanged} onClick={() => void run(() => api.collectRoom(Number(roomBays), Number(roomCorner)), onChanged)}>
                  {t('business.parcels.roomSave')}
                </button>
              </div>
            </>
          ) : null}
          {dock && dock.groups.length === 0 && dock.bags.length === 0 ? <p class="cons__empty">{t('business.parcels.dockEmpty')}</p> : null}
          <AnotherWaySheet
            open={another !== null}
            count={another?.parcelIds.length ?? 0}
            ways={dock?.ways ?? []}
            exclude={another?.key}
            busy={busy}
            onSend={(toHubId, reason, note) => {
              if (!another) return;
              void run(() => api.anotherWay(another.parcelIds, toHubId, reason, note), () => setAnother(null));
            }}
            onClose={() => setAnother(null)}
          />
          {dock?.groups.length ? (
            <Listing rows={dock.groups} words={(g) => [g.label, ...g.parcels.map((p) => p.parcelId)]}>
              {(shown) => (
            <div class="crows">
              {shown.map((g) => (
                <div class="crow" key={g.key}>
                  <span class="crow__body">
                    <span class="crow__top">
                      <span class="crow__name">{t('business.parcels.dockFor', { zone: g.label, n: g.parcels.length })}</span>
                    </span>
                    <span class="crow__sub ctbl__mono">{g.parcels.map((p) => p.parcelId).join(' · ')}</span>
                    {/* 2026-11-06 — no driver going their way, the hub on it full: through another hub, the reason said. */}
                    {works && dock.ways?.length ? (
                      <button type="button" class="cbtn cbtn--sm cbtn--ghost" disabled={busy} onClick={() => setAnother({ key: g.key, parcelIds: g.parcels.map((p) => p.parcelId) })}>
                        {t('anotherWay.open')}
                      </button>
                    ) : null}
                  </span>
                  {works ? (
                    <span class="crow__tail">
                      {g.openBagCode ? (
                        <button type="button" class="cbtn cbtn--sm cbtn--primary" disabled={busy} onClick={() => void (async () => { for (const p of g.parcels) await run(() => api.fillBag(g.openBagCode!, p.parcelId)); })()}>
                          {t('business.parcels.dockFill', { code: g.openBagCode })}
                        </button>
                      ) : (
                        <button type="button" class="cbtn cbtn--sm cbtn--ghost" disabled={busy || dock.free <= 0} onClick={() => void run(() => api.openBag(g.key))}>
                          {t('business.parcels.dockOpen')}
                        </button>
                      )}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
              )}
            </Listing>
          ) : null}
          {dock?.bags.length ? (
            <Listing rows={dock.bags} words={(b) => [b.code, b.destination, b.status]}>
              {(shown) => (
            <div class="crows">
              {shown.map((b) => (
                <div class="crow" key={b.code}>
                  <span class="crow__body">
                    <span class="crow__top">
                      <span class="crow__name ctbl__mono">{b.code}</span>
                      <span class={ctag(b.status === 'filling' ? 'info' : 'ok')}>{t(b.status === 'filling' ? 'business.parcels.bagOpen' : 'business.parcels.bagClosed')}</span>
                    </span>
                    <span class="crow__sub">{[b.destination, t('business.parcels.bagCount', { n: b.parcelIds.length })].filter(Boolean).join(' · ')}</span>
                  </span>
                  {works && b.status === 'filling' && b.parcelIds.length ? (
                    <span class="crow__tail">
                      <button type="button" class="cbtn cbtn--sm cbtn--primary" onClick={() => { setClosing(b.code); setSeal(''); setPhotoRef(''); }}>
                        {t('business.parcels.bagClose')}
                      </button>
                    </span>
                  ) : b.status !== 'filling' ? (
                    <span class="crow__tail">
                      <button type="button" class="cbtn cbtn--sm" aria-expanded={tagOf === b.code} onClick={() => setTagOf(tagOf === b.code ? null : b.code)}>
                        {t('common.sticker.showTag')}
                      </button>
                    </span>
                  ) : null}
                </div>
              ))}
              {(() => {
                const shownTag = shown.find((b) => b.code === tagOf && b.status !== 'filling');
                // 2026-12-04 — its QR code changes every 30 seconds, asked for while it is shown (the owner: "I love the idea of
                // point 1 and 2"); typing closed (five wrong check codes) said under it; a bag gone from here asks the list again.
                return shownTag ? (
                  <div class="cnote">
                    <p>{t('common.sticker.tagLede')}</p>
                    <LiveBagTag key={shownTag.code} code={shownTag.code} read={api.bagSticker} label={t('common.sticker.tagFor', { code: shownTag.code })} console onRefused={() => void loadDock()} />
                  </div>
                ) : null;
              })()}
            </div>
              )}
            </Listing>
          ) : null}
          {closing ? (
            <div class="cnote">
              {camera.view}
              <p>{t('business.parcels.bagCloseLede', { code: closing })}</p>
              <div class="biz-two">
                <label class="cfield">
                  <span class="cfield__label">{t('business.parcels.bagSeal')}</span>
                  <input class="cinput" maxLength={40} value={seal} onInput={(e) => setSeal((e.target as HTMLInputElement).value)} />
                </label>
                <label class="cfield">
                  <span class="cfield__label">{t('business.parcels.bagPhoto')}</span>
                  <input class="cinput" type="file" data-upload="photo" accept="image/jpeg,image/png,image/webp" capture="environment" disabled={photoBusy} onClick={camera.tap} onChange={(e) => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; (e.currentTarget as HTMLInputElement).value = ''; void photo(f); }} />
                  {photoSaid ? <span class="cerr">{photoSaid}</span> : photoBusy ? <span class="chint">{t('photo.uploading')}</span> : photoRef ? <span class="chint">{t('business.parcels.f.photoKept')}</span> : null}
                </label>
              </div>
              <div class="twr-panelend">
                <button type="button" class="cbtn cbtn--primary" disabled={busy || !photoRef} onClick={() => void run(() => api.sealBag(closing, { ...(seal.trim() ? { seal: seal.trim() } : {}), photoRef }), () => setClosing(null))}>
                  {t('business.parcels.bagCloseNow')}
                </button>
                <button type="button" class="cbtn cbtn--ghost" onClick={() => setClosing(null)}>
                  {t('business.parcels.cancel')}
                </button>
              </div>
            </div>
          ) : null}
          {works ? (
            <div class="twr-panelend">
              <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => void run(() => api.stopCollecting(), onChanged)}>
                {t('business.parcels.collectStop')}
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ top up -- */

function TopUpForm({ currency, busy, onAsk, onCancel }: { currency: string; busy: boolean; onAsk: (amount: number, phone?: string) => void; onCancel: () => void }) {
  const t = useT();
  const [amount, setAmount] = useState('');
  const [phone, setPhone] = useState('');
  const n = Number(amount.replace(',', '.'));
  const ready = Number.isFinite(n) && n > 0;
  return (
    <>
      <div class="biz-two">
        <label class="cfield">
          <span class="cfield__label">{t('business.parcels.topUpAmount', { currency })}</span>
          <input class="cinput" inputMode="decimal" value={amount} onInput={(e) => setAmount((e.target as HTMLInputElement).value)} />
        </label>
        <label class="cfield">
          <span class="cfield__label">{t('business.parcels.topUpPhone')}</span>
          <input class="cinput" type="tel" inputMode="tel" value={phone} onInput={(e) => setPhone((e.target as HTMLInputElement).value)} />
          <span class="chint">{t('business.parcels.topUpPhoneHint')}</span>
        </label>
      </div>
      <div class="twr-panelend">
        <button type="button" class="cbtn cbtn--primary" disabled={!ready || busy} onClick={() => onAsk(n, phone)}>
          {t('business.parcels.topUpAsk')}
        </button>
        <button type="button" class="cbtn cbtn--ghost" onClick={onCancel}>
          {t('business.parcels.cancel')}
        </button>
      </div>
    </>
  );
}

function Book({ api, currency }: { api: ReturnType<typeof parcelsApi>; currency: string }) {
  const t = useT();
  // 2026-11-30 — by page from the server, searched there (a parcel's number, a note): every line can be reached, where
  // the newest 200 were — and a book that could not be read says so, where it said “nothing yet”.
  // A pick of ONE kind, asked of the server: its search finds a parcel's number or a note, not the word printed here.
  const [kind, setKind] = useState('');
  const book = useServerListing<ParcelBookLine>(async (ask) => {
    const r = await api.book({ ...ask, ...(kind ? { type: kind } : {}) });
    return r.error || !r.data ? null : { items: r.data.items, total: r.data.total };
  }, [api, kind]);
  return (
    <>
    <ConsolePick
      label={t('business.parcels.book.kind')}
      value={kind}
      onChange={(v) => {
        setKind(v);
        book.setOffset(0);
      }}
      options={[{ value: '', label: t('business.parcels.book.everyKind') }, ...['TOP_UP', 'BILLING', 'REBATE'].map((k) => ({ value: k, label: t(bookWord(k)) }))]}
    />
    <ServerListing
      list={book}
      loading={<p class="cons__empty">{t('business.loading')}</p>}
      empty={<p class="cons__empty">{t(kind ? 'business.parcels.book.noneOfKind' : 'business.parcels.bookEmpty')}</p>}
      failed={
        <p class="cons__empty">
          {t('common.listFailed')}{' '}
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={book.reload}>
            {t('common.retry')}
          </button>
        </p>
      }
    >
      {(shown) => (
    <div class="crows">
      {shown.map((l) => (
        <div class="crow" key={l.id}>
          <span class="crow__body">
            <span class="crow__top">
              <span class="crow__name">{t(bookWord(l.type))}</span>
              <span class={ctag(l.sign === '+' ? 'ok' : 'quiet')}>
                {l.sign === '+' ? '+' : '−'}
                {money(l.amount, l.currency || currency)}
              </span>
            </span>
            <span class="crow__sub">{[l.parcelId, when(l.at)].filter(Boolean).join(' · ')}</span>
          </span>
        </div>
      ))}
    </div>
      )}
    </ServerListing>
    </>
  );
}

/* -------------------------------------------------------------------- send -- */

export function SendForm({ api, begun, shops, toShops, country, places, collection, balance, onSent, onCancel }: { api: ReturnType<typeof parcelsApi>; /** 2026-12-26 — where it is kept while it is not sent (begunForms.ts). */ begun: FormStore | null; shops: NetworkShop[]; toShops: NetworkShop[]; country: string; places: Array<{ siteId: string; name: string }>; collection?: ParcelCollection; balance: number; onSent: (sent: { parcel: BusinessParcelDetail; paid: boolean }) => void; onCancel: () => void }) {
  const t = useT();
  // Collected from its own place, where it set one: offered first, as the way it usually sends.
  const blank: ParcelForm = { ...EMPTY_PARCEL, ...(collection ? { originDid: OWN_PLACE } : {}) };
  const [form, setForm] = useState<ParcelForm>(blank);
  // Its word on what is inside is given again: a tick is a statement of the moment.
  const kept = useKeptForm({ store: begun, kind: 'parcel', form, blank, put: setForm, leave: ['noGoodsWithOwnRules'] });
  const [quote, setQuote] = useState<{ flexible: number; currency: string; withinUnion?: { fromCountry: string; toCountry: string }; door?: { via: string; suggestedMax: number }; priceList?: { from: string; to: string; band: string } } | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoSaid, setPhotoSaid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<ParcelForm>) => setForm((f) => ({ ...f, ...patch }));
  const size = parcelSize(form);
  const priceGaps = parcelPriceGaps(form, t);
  const gaps = parcelSendGaps(form, t);
  // 2026-11-23 — a shop in another EU country says its country (step 3b).
  const options = toShops.map((s) => ({ value: s.did, label: s.shopName, sub: s.country && s.country !== country ? `${s.zone} · ${countryNameIn(s.country, 'en')}` : s.zone }));
  // Delivered to one of its own places, by a driver from the shop nearest it — or collected at a shop.
  const toOptions = [...places.map((p) => ({ value: `${TO_PLACE}${p.siteId}`, label: t('business.parcels.f.toPlace', { place: p.name }), sub: t('business.parcels.f.toPlaceSub') })), ...options];
  const toPlace = form.destDid.startsWith(TO_PLACE);
  // 2026-11-05 — PRE-DROP-OFF: a booking holds a place at the shop it is handed in at; a shop with none left is shown full, not offered.
  const fromOptions = [...(collection ? [{ value: OWN_PLACE, label: t('business.parcels.f.ownPlace', { place: collection.label }), sub: t('business.parcels.f.ownPlaceSub') }] : []), ...shops.map((s) => (s.freeSlots === 0 ? { value: s.did, label: s.shopName, sub: t('business.parcels.f.shopFull'), disabled: true } : { value: s.did, label: s.shopName, sub: s.zone }))];

  // Priced as soon as both shops and the four measurements are in, the way the mint will price it.
  useEffect(() => {
    setQuote(null);
    setQuoteError(null);
    if (priceGaps.length || !size) return;
    let live = true;
    void api.price(form.originDid, form.destDid, size, form.fragile).then((r) => {
      if (!live) return;
      if (r.error) setQuoteError(words(r.error));
      else {
        setQuote(r.data ?? null);
        // The most for the last leg starts at what we suggest; theirs to change.
        if (r.data?.door) setForm((f) => (f.most ? f : { ...f, most: String(r.data!.door!.suggestedMax) }));
      }
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.originDid, form.destDid, form.l, form.w, form.h, form.kg, form.fragile]);

  const photo = async (file: File | undefined) => {
    if (!file) return;
    setPhotoBusy(true);
    setPhotoSaid(null);
    const up = await uploadContent(api, file);
    setPhotoBusy(false);
    set({ photoRef: mediaIdOf(up) ?? '' });
    setPhotoSaid(failedWords(up));
  };
  // 2026-12-25 — on a phone, the page's own camera (usePageCamera): what was typed here stays.
  const camera = usePageCamera((file) => void photo(file), { title: t('business.parcels.f.photo') });

  const send = async () => {
    const body = sendBody(form, quote?.flexible, Boolean(quote?.withinUnion));
    if (!body) return;
    setBusy(true);
    setError(null);
    const r = await api.send(body);
    setBusy(false);
    if (r.error) return setError(words(r.error));
    kept.done();
    if (r.data) onSent(r.data);
  };

  const price = quote ? quote.flexible : null;
  return (
    <>
      <KeptNote back={kept.back} onAgain={() => setForm(blank)} />
      <div class="biz-two">
        <ConsolePick label={t('business.parcels.f.from')} value={form.originDid} placeholder={t('business.parcels.f.pickShop')} options={fromOptions} onChange={(originDid) => set({ originDid })} />
        <ConsolePick label={t('business.parcels.f.to')} value={form.destDid} placeholder={t('business.parcels.f.pickShop')} options={toOptions} onChange={(destDid) => set({ destDid, most: '' })} />
      </div>
      <div class="biz-two">
        <label class="cfield">
          <span class="cfield__label">{t('business.parcels.f.receiver')}</span>
          <input class="cinput" type="tel" inputMode="tel" maxLength={30} value={form.receiver} onInput={(e) => set({ receiver: (e.target as HTMLInputElement).value })} />
          <span class="chint">{t('business.parcels.f.receiverHint')}</span>
        </label>
        <label class="cfield">
          <span class="cfield__label">{t('business.parcels.f.reference')}</span>
          <input class="cinput" maxLength={60} value={form.reference} onInput={(e) => set({ reference: (e.target as HTMLInputElement).value })} />
        </label>
      </div>
      {/* 2026-11-15 — the receiver's email and name: the code is emailed where the business chose it (plan R3). */}
      <div class="biz-two">
        <label class="cfield">
          <span class="cfield__label">{t('business.parcels.f.receiverEmail')}</span>
          <input class="cinput" type="email" inputMode="email" maxLength={120} value={form.receiverEmail} onInput={(e) => set({ receiverEmail: (e.target as HTMLInputElement).value })} />
        </label>
        {form.receiverEmail.trim() ? (
          <ConsolePick label={t('common.receiverLanguage')} value={form.receiverLanguage || defaultReaderLanguage()} options={readerLanguageChoices()} hint={t('common.receiverLanguageHint')} onChange={(receiverLanguage) => set({ receiverLanguage })} />
        ) : null}
        <label class="cfield">
          <span class="cfield__label">{t('business.parcels.f.receiverName')}</span>
          <input class="cinput" maxLength={80} value={form.receiverName} onInput={(e) => set({ receiverName: (e.target as HTMLInputElement).value })} />
        </label>
      </div>
      <fieldset class="cfield biz-size">
        <legend class="cfield__label">{t('business.parcels.f.size')}</legend>
        <div class="biz-size__row">
          {(['l', 'w', 'h'] as const).map((k) => (
            <label key={k} class="cfield">
              <span class="chint">{t(k === 'l' ? 'business.parcels.f.length' : k === 'w' ? 'business.parcels.f.width' : 'business.parcels.f.height')}</span>
              <input class="cinput" inputMode="decimal" value={form[k]} onInput={(e) => set({ [k]: (e.target as HTMLInputElement).value } as Partial<ParcelForm>)} />
            </label>
          ))}
          {/* 2026-11-05 — the weight in kilograms or grams; the form still holds kilograms. Not wrapped in a <label>: the
              unit buttons are controls of their own, and a label may hold only the one it names. */}
          <div class="cfield">
            <label class="chint" for="biz-parcel-kg">{t('business.parcels.f.weight')}</label>
            <WeightInput id="biz-parcel-kg" console value={form.kg} onInput={(kg) => set({ kg })} />
          </div>
        </div>
      </fieldset>
      <label class="cfield--check">
        <input type="checkbox" checked={form.fragile} onChange={(e) => set({ fragile: (e.target as HTMLInputElement).checked })} />
        <span>{t('business.parcels.f.fragile')}</span>
      </label>
      {camera.view}
      <label class="cfield">
        <span class="cfield__label">{t('business.parcels.f.photo')}</span>
        <input class="cinput" type="file" data-upload="photo" accept="image/jpeg,image/png,image/webp" capture="environment" disabled={photoBusy} onClick={camera.tap} onChange={(e) => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; (e.currentTarget as HTMLInputElement).value = ''; void photo(f); }} />
        {photoSaid ? <span class="cerr">{photoSaid}</span> : <span class="chint">{photoBusy ? t('photo.uploading') : form.photoRef ? t('business.parcels.f.photoKept') : t('business.parcels.f.photoHint')}</span>}
      </label>

      {toPlace && quote?.door ? (
        <label class="cfield">
          <span class="cfield__label">{t('business.parcels.f.most', { currency: quote.currency })}</span>
          <input class="cinput" inputMode="decimal" value={form.most} onInput={(e) => set({ most: (e.target as HTMLInputElement).value })} />
          <span class="chint">{t('business.parcels.f.mostHint', { via: quote.door.via, suggested: money(quote.door.suggestedMax, quote.currency) })}</span>
        </label>
      ) : null}
      {quoteError ? <p class="cerr"><Abbreviated text={quoteError} /></p> : null}
      {price != null ? (
        <p class="cnote">
          {/* 2026-11-08 — from the country's price card: the price, not a most with the rest given back. */}
          {quote?.priceList ? t('business.parcels.priceList', { price: money(price, quote.currency), from: quote.priceList.from, to: quote.priceList.to }) : t('business.parcels.price', { price: money(price, quote!.currency) })} {price > balance ? t('business.parcels.priceShort') : ''}
        </p>
      ) : null}
      {quote?.withinUnion ? (
        <>
          <p class="chint">{t('common.union.body', { from: countryNameIn(quote.withinUnion.fromCountry, 'en'), to: countryNameIn(quote.withinUnion.toCountry, 'en') })}</p>
          <label class="cfield--check">
            <input type="checkbox" checked={form.noGoodsWithOwnRules} onChange={(e) => set({ noGoodsWithOwnRules: e.currentTarget.checked })} />
            <span>{t('common.union.none')}</span>
          </label>
        </>
      ) : null}
      {gaps.length ? <p class="chint">{t('business.parcels.stillNeeded', { list: gaps.join(', ') })}</p> : null}
      {error ? <p class="cerr"><Abbreviated text={error} /></p> : null}
      <div class="twr-panelend">
        <button type="button" class="cbtn cbtn--primary" disabled={busy || gaps.length > 0 || price == null || (Boolean(quote?.withinUnion) && !form.noGoodsWithOwnRules)} onClick={() => void send()}>
          {price != null ? t('business.parcels.sendFor', { price: money(price, quote!.currency) }) : t('business.parcels.send')}
        </button>
        <button type="button" class="cbtn cbtn--ghost" onClick={() => { kept.done(); onCancel(); }}>
          {t('business.parcels.cancel')}
        </button>
      </div>
    </>
  );
}

/**
 * A photograph of what is inside, made smaller here and kept with us as the business's own — or why it did not go, in
 * words for under the picker (2026-11-02). A photo of any size or kind the phone can open is taken: it is made to fit.
 */
async function uploadContent(api: ReturnType<typeof parcelsApi>, file: File): Promise<Uploaded> {
  try {
    const { dataUrl, thumbDataUrl } = await downscaleImage(file);
    const r = await api.upload(dataUrl, thumbDataUrl);
    if (r.error) return { failed: uploadFailureSentence(r.error, 'photo') };
    return r.data?.mediaId ?? { failed: uploadFailureSentence(undefined, 'photo') };
  } catch (e) {
    return { failed: uploadFailureSentence(e, 'photo') };
  }
}

/* --------------------------------------------------------- its own door -- */

/**
 * ITS LAST LEG TO ITS OWN PLACE (2026-10-29): where it stands, and what the business can do — post it once its balance holds
 * the most, or raise the most while no driver has taken it. Collected at the shop with its code, the leg is withdrawn.
 */
function DoorLeg({ api, row, works, busy, act }: { api: ReturnType<typeof parcelsApi>; row: BusinessParcel; works: boolean; busy: string | null; act: (key: string, fn: () => Promise<{ error?: Err }>, note?: string) => Promise<boolean> }) {
  const t = useT();
  const d = row.toOwnPlace!;
  const [most, setMost] = useState('');
  const line =
    d.state === 'waiting'
      ? t('business.parcels.door.waiting', { via: d.via, most: money(d.maxSpend, d.currency) })
      : d.state === 'short'
        ? t('business.parcels.door.short', { via: d.via, most: money(d.maxSpend, d.currency) })
        : d.state === 'posted'
          ? d.loadStatus === 'claimed'
            ? t('business.parcels.door.taken', { name: d.driverName ?? '', code: d.loadCode ?? '', via: d.via })
            : t('business.parcels.door.posted', { code: d.loadCode ?? '', most: money(d.maxSpend, d.currency) })
          : d.state === 'handed'
            ? t('business.parcels.door.handed', { name: d.driverName ?? '', place: d.label })
            : d.state === 'delivered'
              ? d.receivedBy
                ? t('business.parcels.door.deliveredBy', { place: d.label, name: d.receivedBy })
                : t('business.parcels.door.delivered', { place: d.label })
              : t('business.parcels.door.collected', { via: d.via });
  const untaken = d.state === 'waiting' || d.state === 'short' || (d.state === 'posted' && d.loadStatus !== 'claimed');
  return (
    <div class={`cnote${d.state === 'short' ? ' cnote--warn' : ''}`}>
      <p>
        <strong>{t('business.parcels.door.title', { place: d.label })}</strong> {line}
      </p>
      {works && d.state === 'short' ? (
        <div class="twr-panelend">
          <button type="button" class="cbtn cbtn--primary" disabled={busy !== null} onClick={() => void act(`door:${row.parcelId}`, () => api.postDoor(row.parcelId), t('business.parcels.door.postedNow', { id: row.parcelId }))}>
            {t('business.parcels.door.post')}
          </button>
        </div>
      ) : null}
      {works && untaken ? (
        <div class="twr-panelend">
          <input class="cinput" inputMode="decimal" aria-label={t('business.parcels.door.newMost')} placeholder={t('business.parcels.door.newMost')} value={most} onInput={(e) => setMost((e.target as HTMLInputElement).value)} />
          <button type="button" class="cbtn cbtn--ghost" disabled={busy !== null || !(Number(most) > 0)} onClick={() => void act(`raise:${row.parcelId}`, () => api.raiseDoor(row.parcelId, Number(most)), t('business.parcels.door.raised', { most: money(Number(most), d.currency) })).then((ok) => ok && setMost(''))}>
            {t(d.state === 'posted' ? 'business.parcels.door.raise' : 'business.parcels.door.change')}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ opened -- */

function ParcelOpened({ api, row, works, busy, act }: { api: ReturnType<typeof parcelsApi>; row: BusinessParcel; works: boolean; busy: string | null; act: (key: string, fn: () => Promise<{ error?: Err }>, note?: string) => Promise<boolean> }) {
  const t = useT();
  const [d, setD] = useState<BusinessParcelDetail | null>(null);
  const [off, setOff] = useState<ParcelCallOff | null>(null);
  // 2026-11-06 — handed in at another shop instead: the shop picked, its price shown, then moved.
  const [mv, setMv] = useState<{ shops: NetworkShop[]; to?: string; view?: ParcelMove } | null>(null);
  const [most, setMost] = useState('');
  const [labelError, setLabelError] = useState<string | null>(null);

  useEffect(() => {
    void api.detail(row.parcelId).then((r) => setD(r.error ? null : (r.data ?? null)));
  }, [api, row.parcelId, row.status, row.paid]);

  // 2026-11-02 — the label in the slide-up, on its page as it will print (the owner: "the print function in slide up").
  const paper = usePaper();
  const print = () => {
    setLabelError(null);
    const title = t('business.parcels.labelTitle');
    paper.show(title, async () => {
      const r = await api.label(row.parcelId);
      if (r.error || !r.data?.svg) return { error: words(r.error) ?? '' };
      return { paper: { kind: 'page', html: pageOfSvg(r.data.svg, `${title} — ${row.parcelId}`) } };
    });
  };

  const stage = parcelStage(row);
  const callable = works && !row.toOwnPlace?.loadStatus && (stage === 'unpaid' || stage === 'to_hand_in' || stage === 'at_your_place' || stage === 'on_its_way');
  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">
          {row.reference ? `${row.reference} · ` : ''}
          {row.parcelId}
        </span>
        <span class={ctag(stageTag(row, t).tone)}>{stageTag(row, t).words}</span>
      </div>
      <dl class="cons__facts">
        <div class="cons__fact">
          <dt class="cons__factk">{t(row.fromOwnPlace ? 'business.parcels.fact.collectedFrom' : 'business.parcels.fact.from')}</dt>
          <dd class="cons__factv">{row.from ? `${row.from.name} · ${row.from.zone}` : '—'}</dd>
        </div>
        <div class="cons__fact">
          <dt class="cons__factk">{t(row.toOwnPlace ? 'business.parcels.fact.deliveredTo' : 'business.parcels.fact.to')}</dt>
          <dd class="cons__factv">
            {row.toOwnPlace ? t('business.parcels.fact.viaShop', { place: row.toOwnPlace.label, shop: row.to.name }) : `${row.to.name} · ${row.to.zone}`}
          </dd>
        </div>
        <div class="cons__fact">
          <dt class="cons__factk">{t(row.toOwnPlace ? 'business.parcels.fact.receivesIt' : 'business.parcels.fact.receiver')}</dt>
          <dd class="cons__factv">{row.receiver}</dd>
        </div>
        <div class="cons__fact">
          <dt class="cons__factk">{t('business.parcels.fact.cost')}</dt>
          <dd class="cons__factv">
            {money(row.cost, row.currency)}
            {d?.platformFee != null ? ` · ${t('business.parcels.fact.fee', { fee: money(d.platformFee, row.currency) })}` : ''}
            {d?.tax ? ` · ${t('business.parcels.fact.tax', { tax: money(d.tax, row.currency), label: d.taxLabel ?? '' })}` : ''}
          </dd>
        </div>
        {d?.coverLimit ? (
          <div class="cons__fact">
            <dt class="cons__factk">{t('business.parcels.fact.cover')}</dt>
            <dd class="cons__factv">{money(d.coverLimit, row.currency)}</dd>
          </div>
        ) : null}
        {row.sentBy ? (
          <div class="cons__fact">
            <dt class="cons__factk">{t('business.parcels.fact.sentBy')}</dt>
            <dd class="cons__factv">
              {row.sentBy} · {when(row.createdAt)}
            </dd>
          </div>
        ) : null}
      </dl>

      {row.toOwnPlace ? <DoorLeg api={api} row={row} works={works} busy={busy} act={act} /> : null}

      {row.collectionCode ? (
        <>
          <CodeCard label={t('business.parcels.code')} code={row.collectionCode} scanAs="collect" />
          <p class="chint">{t('business.parcels.codeHint')}</p>
        </>
      ) : null}

      {labelError ? <p class="cerr"><Abbreviated text={labelError} /></p> : null}
      <div class="twr-panelend">
        {row.paid && stage !== 'called_off' ? (
          <button type="button" class="cbtn cbtn--ghost" onClick={() => void print()}>
            {t('business.parcels.printLabel')}
          </button>
        ) : null}
        {works && !row.paid && stage !== 'called_off' ? (
          <button type="button" class="cbtn cbtn--primary" disabled={busy !== null} onClick={() => void act(`pay:${row.parcelId}`, () => api.pay(row.parcelId), t('business.parcels.paidNow', { id: row.parcelId }))}>
            {t('business.parcels.payNow', { price: money(row.cost, row.currency) })}
          </button>
        ) : null}
        {works && stage === 'to_hand_in' && !mv && !off ? (
          <button type="button" class="cbtn cbtn--ghost" onClick={() => void api.shops().then((r) => setMv({ shops: moveShopChoices(r.data ?? [], row.from?.did) }))}>
            {t('business.parcels.moveOpen')}
          </button>
        ) : null}
        {callable && !off ? (
          <button type="button" class="cbtn cbtn--ghost" onClick={() => void api.callOffPreview(row.parcelId).then((r) => setOff(r.data ?? { parcelId: row.parcelId, outcome: 'no', why: words(r.error) ?? '' }))}>
            {t('business.parcels.callOff')}
          </button>
        ) : null}
      </div>

      {mv ? (
        <div class="cnote">
          <p>{mv.view ? moveLine(mv.view, t) : t('business.parcels.movePick', { price: money(row.cost, row.currency) })}</p>
          <div class="twr-panelend">
            <ConsolePick
              label={t('business.parcels.moveTo')}
              value={mv.to ?? ''}
              placeholder={t('business.parcels.f.pickShop')}
              options={mv.shops.map((s) => ({ value: s.did, label: s.shopName, sub: s.zone }))}
              onChange={(to) => void api.movePreview(row.parcelId, to).then((r) => setMv((m) => (m ? { ...m, to, view: r.data ?? { parcelId: row.parcelId, from: { did: row.from?.did ?? '', shopName: row.from?.name ?? '' }, to: { did: to, shopName: '' }, was: row.cost ?? 0, now: row.cost ?? 0, difference: 0, canMove: false, why: words(r.error) ?? '' } } : m)))}
            />
            {mv.view?.canMove ? (
              <button type="button" class="cbtn cbtn--primary" disabled={busy !== null} onClick={() => void act(`move:${row.parcelId}`, () => api.move(row.parcelId, mv.view!.to.did, mv.view!.now), t('business.parcels.moved', { id: row.parcelId, shop: mv.view!.to.shopName })).then((ok) => ok && setMv(null))}>
                {t('business.parcels.moveConfirm', { shop: mv.view.to.shopName, amount: money(mv.view.now, mv.view.currency) })}
              </button>
            ) : null}
            <button type="button" class="cbtn cbtn--ghost" onClick={() => setMv(null)}>
              {t('business.parcels.moveKeep')}
            </button>
          </div>
        </div>
      ) : null}

      {off ? (
        <div class="cnote">
          <p>
            {off.outcome === 'refund'
              ? t('business.parcels.offRefund', { amount: money(off.amount ?? 0, off.currency) })
              : off.outcome === 'bring_back'
                ? t('business.parcels.offBringBack', { amount: money(off.amount ?? 0, off.currency), shop: off.backTo ?? '' })
                : off.outcome === 'pick'
                  ? t('business.parcels.offPick', { place: off.door ?? '' })
                  : off.outcome === 'to_door'
                    ? t('business.parcels.offToDoor', { place: off.backTo ?? '', most: money(off.suggestedMax ?? 0, off.currency) })
                    : off.why || t('business.parcels.offNo')}
          </p>
          <div class="twr-panelend">
            {off.outcome === 'pick' && off.door ? (
              <button type="button" class="cbtn cbtn--primary" onClick={() => void api.callOffPreview(row.parcelId, 'door').then((r) => { setOff(r.data ?? { parcelId: row.parcelId, outcome: 'no', why: words(r.error) ?? '' }); setMost(String(r.data?.suggestedMax ?? '')); })}>
                {t('business.parcels.offToPlace', { place: off.door })}
              </button>
            ) : null}
            {off.outcome === 'to_door' ? (
              <>
                <input class="cinput" inputMode="decimal" aria-label={t('business.parcels.offMost')} value={most} onInput={(e) => setMost((e.target as HTMLInputElement).value)} />
                <button type="button" class="cbtn cbtn--primary" disabled={busy !== null || !(Number(most) > 0)} onClick={() => void act(`off:${row.parcelId}`, () => api.callOff(row.parcelId, undefined, { backTo: 'door', maxSpend: Number(most) }), t('business.parcels.calledOffDoor', { id: row.parcelId })).then((ok) => ok && setOff(null))}>
                  {t('business.parcels.offConfirmDoor')}
                </button>
              </>
            ) : null}
            {off.outcome === 'refund' || off.outcome === 'bring_back' ? (
              <button type="button" class="cbtn cbtn--primary" disabled={busy !== null} onClick={() => void act(`off:${row.parcelId}`, () => api.callOff(row.parcelId), t('business.parcels.calledOff', { id: row.parcelId })).then((ok) => ok && setOff(null))}>
                {t(off.outcome === 'refund' ? 'business.parcels.offConfirmRefund' : 'business.parcels.offConfirmBack')}
              </button>
            ) : null}
            <button type="button" class="cbtn cbtn--ghost" onClick={() => setOff(null)}>
              {t('business.parcels.cancel')}
            </button>
          </div>
        </div>
      ) : null}

      {d?.steps.length ? (
        <div class="crows">
          {d.steps.map((s) => (
            <div class="crow" key={`${s.at}:${s.status}`}>
              <span class="crow__body">
                <span class="crow__top">
                  <span class="crow__name">{stepSaid(s, t)}</span>
                </span>
                <span class="crow__sub">{[when(s.at), s.note].filter(Boolean).join(' · ')}</span>
              </span>
            </div>
          ))}
        </div>
      ) : null}
      <PaperSheet state={paper} look="console" />
    </section>
  );
}
