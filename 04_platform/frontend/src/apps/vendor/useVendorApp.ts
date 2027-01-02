import { pathDone } from '../../shared/steps';
import { useSignInAgain } from '../../shared/signInAgain';
import { forgetForms, formsHere, useKeptForm } from '../../shared/keptForm';
import type { CodeWay } from '../../shared/account/CodeWays';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { isMintSourced, isSignInRequired, narrow, sbgConfirmDevice, sbgDevicePhone, signInEnded, type SbgError } from '../../lib/sbg';
import { deviceAskOf, saveShopDeviceKey, shopDeviceKey, shopDevicesApi, type DeviceAsk } from '../../shared/account/shopDevice';
import { myAppsApi, readHandOver, takeHandOverFromAddress } from '../../shared/account/myApps';
import type { Paired } from '../../shared/account/pairing';
import type { ComputerSignedIn } from '../../shared/account/computers';
import { takeStoreSignIn } from '../../shared/account/storeSignIn';
import { t } from '../../shared/i18n'; // plain t(): toasts/notes are built at action time in the store's active locale
import { onLaunch } from '../../shared/launch';
import { openLinkedLoad } from '../../shared/linkedLoad';
import { labelGot, pageGot, usePaper } from '../../shared/ui/PaperSheet';
import { papersBody } from './papers';
import { hubOriginOf, type HubOptionView } from './hubs';
import { downloadZpl, triggerDownload } from '../../shared/download';
import { topUpTermsOf, type TopUpTerms } from '../../shared/topup-fee';
import { downscaleImage } from '../../shared/media';
import { uploadFailureSentence } from '../../shared/ui/ErrorNote';
import type { Uploaded } from '../../shared/upload';
import type { Gs1DisputeView } from '../../shared/gs1';
import type { StoreGs1Api } from './gs1';
import type { StoreReplyKind } from '../../shared/storeReply';
import type { IconName } from '../../shared/ui/Icon';
import { refusalSentence } from '../../shared/ui/ErrorNote';
import type { LiveTagRead } from '../../shared/ui/LiveBagTag';
import type { RefusalBody } from '../../shared/RefusalCard';
import type { Refusal } from '../../shared/refusal';

/** One of its heavy orders sent as freight, as the store's list reads it (GET dispatch/posted). */
export interface VendorLoad {
  freightId: string;
  code: string;
  description: string;
  destLabel: string;
  weightKg: number;
  status: string;
  /** Refused at the door (the user, 2026-10-27): by when the store says where the goods go, and what it said. */
  refusal?: Refusal;
  canDecideRefusal?: boolean;
  /** Where it was picked up — where "back" takes refused goods. */
  pickupLabel?: string;
  /** A return: the load its goods were refused on. */
  returnOf?: { freightId: string; code: string };
  /** One of its own parcels called off at a hub, brought to its door as this load (2026-10-27) — and the most it pays. */
  bringsBack?: { parcelId: string; atMdpId: string; hubName: string; handedAt?: string };
  maxSpend?: number;
  /** Withdrawn — for a load to its door, only ever because the store sent the box to a shop instead. */
  cancelledAt?: string;
  /** 2026-12-23 — the photographs its note names, whether its driver can be written to, and that it is later than it should be. */
  photos?: import('../../shared/LoadContact').LoadPhotoView[];
  canMessage?: boolean;
  late?: import('../../shared/LoadContact').LoadLateView;
  /** 2026-12-29 — no driver took it, and it stood there too long: what can be changed (shared/UntakenLoad.tsx). */
  untaken?: import('../../shared/UntakenLoad').UntakenView;
  scheduledPickupAt?: string;
  commitMode?: string;
  currency?: string;
  canCancel?: boolean;
}
import {
  clearCreds,
  createVendorClient,
  type VendorClient,
  fetchPlace,
  fetchPoints,
  purgeVendorTokens,
  readCreds,
  readDeveloper,
  saveDeveloper,
  clearDeveloper,
  developerSession,
  developerLink,
  readEmail,
  saveCreds,
  saveEmail,
  vendorForgot,
  vendorLogin,
  vendorReset,
  vendorSession,
  vendorConfig,
} from './api';
import { EMPTY_MINT, dimsComplete, fromHandoff, measureOf, mintDangerous, money, type MintForm } from './logic';
import type {
  ApiKeyRow,
  CallbackRow,
  CallOffView,
  MoveView,
  MovedView,
  CalledOffView,
  CheckoutRow,
  DockPlan,
  IssuedKey,
  LedgerSummary,
  MintView,
  NetworkPoint,
  DamageReportRow,
  OrderDetail,
  OrderRow,
  OrderStats,
  OriginOption,
  PlaceFound,
  QuoteView, ReturnOfferView,
  PinAddress,
  SettlementRow,
  VendorFundingView,
  VendorLoginView,
  VendorView,
} from './types';
import type { OwnReceipt } from '../../lib/sbg/personas/receipts';

export type Screen = 'orders' | 'mint' | 'books' | 'dock' | 'store' | 'notes' | 'connect';

/** One entry of the store's history on Connect: who (the owner, or a developer by name), what, and when. */
export interface StoreActivityRow {
  at: string;
  developer?: string;
  act: 'key_made' | 'key_revoked' | 'address_set' | 'address_cleared' | 'code_setting' | 'test_sent' | 'secret_made' | 'developer_invited' | 'developer_removed';
  kind?: string;
  mode?: string;
  hint?: string;
  label?: string;
  url?: string;
  on?: boolean;
  name?: string;
}

/** A store's developer, as its owner reads them. */
export interface StoreDeveloperRow {
  devId: string;
  name: string;
  email: string;
  invitedAt: string;
  lastSignInAt?: string;
  removedAt?: string;
}
export type MintStep = 'source' | 'parcel' | 'dest' | 'origin' | 'price' | 'label';
export type Phase = 'boot' | 'signin' | 'ready' | 'outdated';

export interface Toast {
  id: number;
  tone: 'ok' | 'info' | 'warn' | 'danger';
  icon?: IconName;
  title: string;
  detail?: string;
}

/** R2 — the vendor shipment register query (server-side). Empty strings mean "no filter". */
export interface OrderQuery {
  q: string;
  status: string;
  pudo: string;
  from: string;
  to: string;
  paid: '' | 'paid' | 'unpaid';
  sort: 'newest' | 'oldest' | 'cost_desc' | 'cost_asc';
  offset: number;
  /** 2026-11-29 — with those finished more than 60 days ago (archived) too. */
  older?: boolean;
}

export const ORDER_LIMIT = 20;
export const INITIAL_ORDER_QUERY: OrderQuery = { q: '', status: '', pudo: '', from: '', to: '', paid: '', sort: 'newest', offset: 0 };

/** Turn the UI query into the API query — dropping empties, stringifying the page bounds. */
export function orderApiQuery(q: OrderQuery) {
  return {
    q: q.q || undefined,
    status: q.status || undefined,
    pudo: q.pudo || undefined,
    from: q.from || undefined,
    to: q.to || undefined,
    paid: q.paid || undefined,
    sort: q.sort,
    limit: String(ORDER_LIMIT),
    offset: String(q.offset),
    older: q.older ? ('1' as const) : undefined,
  };
}

/** R3 — the vendor bookkeeping (ledger) register query. Empty strings mean "no filter". */
export interface LedgerQuery {
  q: string;
  type: '' | 'TOP_UP' | 'BILLING' | 'REBATE';
  direction: '' | 'in' | 'out';
  from: string;
  to: string;
  sort: 'newest' | 'oldest' | 'amount_desc' | 'amount_asc';
  offset: number;
}

export const LEDGER_LIMIT = 20;
export const INITIAL_LEDGER_QUERY: LedgerQuery = { q: '', type: '', direction: '', from: '', to: '', sort: 'newest', offset: 0 };

export function ledgerApiQuery(q: LedgerQuery) {
  return {
    q: q.q || undefined,
    type: q.type || undefined,
    direction: q.direction || undefined,
    from: q.from || undefined,
    to: q.to || undefined,
    sort: q.sort,
    limit: String(LEDGER_LIMIT),
    offset: String(q.offset),
  };
}

export interface VendorState {
  phase: Phase;
  screen: Screen;
  vendor: VendorView | null;
  /** A prepayment asked for and not yet confirmed by the payment provider. Null when nothing is waiting. */
  funding: VendorFundingView | null;
  /** What this sister charges to prepay, so the sheet can say it before an amount is committed to.
   *  Null where nobody decided a fee — the default, and then no sentence is shown at all. */
  topUpTerms: TopUpTerms | null;
  /** 2026-12-14 — whether the top-up sheet asks for a phone: false where the money goes through a payment page. True until read. */
  topUpNeedsPhone: boolean;
  /** 2026-12-23 — the sheet asks the store's address first: its invoices must carry one, and none is given. */
  topUpNeedsAddress: boolean;
  /** 2027-01-02 — the numbers they typed from their receipts that are not in the balance yet (shared/ReceiptSheet.tsx). */
  receipts: OwnReceipt[];
  orders: OrderRow[];
  /** The damage claim reports on this store's orders, newest first. Read with the orders. */
  damageReports: DamageReportRow[];
  ordersTotal: number;
  /** How many finished more than 60 days ago are archived and not in the list (2026-11-29). */
  ordersOlder: number;
  ordersState: 'idle' | 'loading' | 'ready' | 'error';
  orderQuery: OrderQuery;
  /** Store-wide counts (whole store, never the current page) — the header nudge + spoken summary read these. */
  orderStats: OrderStats | null;
  /** R3 — the bookkeeping register (the money ledger): a filtered/paged page + the current view's totals. */
  ledger: SettlementRow[];
  ledgerTotal: number;
  ledgerState: 'idle' | 'loading' | 'ready' | 'error';
  ledgerQuery: LedgerQuery;
  ledgerSummary: LedgerSummary | null;
  checkouts: CheckoutRow[];
  detail: OrderDetail | null;
  detailState: 'idle' | 'loading' | 'ready';
  /** 2026-10-27 — an order the store asked to call off, and what doing it would do: said before it is done. */
  callOff: { parcelId: string; view: CallOffView; backTo?: string } | null;
  /** 2026-11-06 — an order being moved to another shop: picking the shop, then its new price, then moved. */
  move: { parcelId: string; view?: MoveView } | null;
  /** 2026-10-27 — a load to its door no driver has taken, the store asking to send the box to a shop instead: said first. */
  switchTo: { freightId: string; view: CallOffView; backTo?: string } | null;
  /** 2026-12-24 — the address its pin stands at, read when My store opens; null until read, empty where none is known. */
  pinAddress: PinAddress | null;
  callbacks: CallbackRow[];
  apiKeys: ApiKeyRow[];
  /** 2026-11-15 — signed in as the store's developer (by a link): the app holds only Connect. */
  developer: { name: string; store: string } | null;
  /** …and, for the owner, the store's developers; null until read. */
  developers: StoreDeveloperRow[] | null;
  /** …and who did what on Connect, newest first; null until read. */
  activity: StoreActivityRow[] | null;
  /** A key the moment it was minted — the ONE time a secret is on screen, and it is gone when dismissed. */
  issuedKey: IssuedKey | null;
  storeState: 'idle' | 'loading' | 'ready';
  /** The dock's work list. Null until fetched, and null again for a store with no dock — the screen reads
   *  `vendor.collection` to tell those two apart, never this. */
  dock: DockPlan | null;
  /** A post-mount loader: 'idle' is treated as 'loading' by the screen, so the empty state never flashes
   *  before the first response (the register epic's lesson). */
  dockState: 'idle' | 'loading' | 'ready' | 'error';
  points: NetworkPoint[];
  pointsState: 'idle' | 'loading' | 'ready' | 'error';
  originOptions: OriginOption[] | null;
  /** Reading B — the hubs this parcel may be handed in at, in bulk, each priced from the hub. */
  hubOptions: HubOptionView[] | null;
  originState: 'idle' | 'loading' | 'ready' | 'error';
  /** Returns this store has been asked to decide on. Loaded with the orders, because that is where a
   *  store operator already looks and a decision nobody sees is a decision nobody makes. */
  returns: ReturnOfferView[];
  /** Its heavy orders sent as freight, and where each stands — refused at the door among them (the user, 2026-10-27). */
  loads: VendorLoad[];
  /** 2026-11-02 — the load a notice named (`?load=<id>`): brought into sight on the list, and marked. */
  soughtLoad: { id: string; seq: number } | null;
  quote: QuoteView | null;
  quoteState: 'idle' | 'loading' | 'ready' | 'error';
  minted: MintView | null;
  /** DT — the twin's planned journey (hop labels + when it should be ready), fetched after mint for the label step. */
  mintedJourney: { hops: string[]; pickupReadyAt?: string; mdpRouted: boolean } | null;
  mintStep: MintStep;
  /** 2026-12-26 — what was filled in of this order before is back (shared/keptForm.ts): said on its first step, with "Start again". */
  mintBack: boolean;
  form: MintForm;
  error: SbgError | null;
  toasts: Toast[];
  busy: string | null;
  /** Round 40 — the password was right on a phone or browser new to the store: a code went to its number (or it gives one first). */
  deviceAsk: (DeviceAsk & { email: string }) | null;
  refreshing: boolean;
  stale: boolean;
}

const INITIAL: VendorState = {
  phase: 'boot',
  screen: 'orders',
  vendor: null,
  funding: null,
  topUpTerms: null,
  topUpNeedsPhone: true,
  topUpNeedsAddress: false,
  receipts: [],
  orders: [],
  damageReports: [],
  ordersTotal: 0,
  ordersOlder: 0,
  ordersState: 'idle',
  orderQuery: INITIAL_ORDER_QUERY,
  orderStats: null,
  ledger: [],
  ledgerTotal: 0,
  ledgerState: 'idle',
  ledgerQuery: INITIAL_LEDGER_QUERY,
  ledgerSummary: null,
  checkouts: [],
  detail: null,
  detailState: 'idle',
  callOff: null,
  move: null,
  switchTo: null,
  pinAddress: null,
  callbacks: [],
  apiKeys: [],
  developer: null,
  developers: null,
  activity: null,
  issuedKey: null,
  storeState: 'idle',
  dock: null,
  dockState: 'idle',
  points: [],
  pointsState: 'idle',
  originOptions: null,
  hubOptions: null,
  originState: 'idle',
  returns: [],
  loads: [],
  soughtLoad: null,
  quote: null,
  quoteState: 'idle',
  minted: null,
  mintedJourney: null,
  mintStep: 'source',
  mintBack: false,
  form: { ...EMPTY_MINT },
  error: null,
  toasts: [],
  busy: null,
  deviceAsk: null,
  refreshing: false,
  stale: false,
};

const isOffline = (e: SbgError) => e.code === 'NETWORK' || e.code === 'OFFLINE' || e.code === 'TIMEOUT';

export function phaseAfterFailure(phase: Phase, code: string): Phase {
  if (code === 'CLIENT_OUTDATED') return 'outdated';
  return phase === 'boot' ? 'ready' : phase;
}

/** `make`: the store's client, as the app makes it; a test hands in a stand-in server (hookHarness.ts). */
export function useVendorApp(make: (vendorId: string) => VendorClient = createVendorClient) {
  const [state, setState] = useState<VendorState>(INITIAL);
  // WHICH STORE is open on this device — and nothing that could open it. The session holds the token a sign-in returned.
  const [creds, setCreds] = useState<{ vendorId: string } | null>(null);
  const client = useMemo(() => (creds ? make(creds.vendorId) : null), [creds, make]);
  // 2026-11-02 — the store's papers open in the slide-up, as they will print, never in the browser (the owner: "the
  // print function in slide up"): one sheet for the app, drawn in app.tsx.
  const paper = usePaper();
  const showPaper = paper.show;
  const toastSeq = useRef(0);
  const toastTimers = useRef(new Set<number>());

  /* ---------------------------------------------------------------- toasts */

  const pushToast = useCallback((toast: Omit<Toast, 'id'>) => {
    const id = ++toastSeq.current;
    setState((s) => ({ ...s, toasts: [...s.toasts, { ...toast, id }] }));
    const handle = window.setTimeout(() => {
      toastTimers.current.delete(handle);
      setState((s) => ({ ...s, toasts: s.toasts.filter((x) => x.id !== id) }));
    }, 5200);
    toastTimers.current.add(handle);
  }, []);

  useEffect(() => {
    const timers = toastTimers.current;
    return () => {
      for (const h of timers) window.clearTimeout(h);
      timers.clear();
    };
  }, []);

  const dismissToast = useCallback((id: number) => {
    setState((s) => ({ ...s, toasts: s.toasts.filter((x) => x.id !== id) }));
  }, []);

  /* ---------------------------------------------------------------- errors */

  const signOutRef = useRef<() => void>(() => undefined);

  /**
   * The sign-in on this device has ended (the token died, the password was changed elsewhere, the store is gone):
   * the only way forward is the sign-in screen, because nothing that could sign the store back in is kept here.
   * Everything else follows the shared shell rules.
   */
  const fail = useCallback((error: SbgError) => {
    if (isSignInRequired(error) || (isMintSourced(error) && (error.code === 'AUTH_FAILED' || error.code === 'UNAUTHORIZED'))) {
      signOutRef.current();
      setState((s) => ({ ...INITIAL, phase: 'signin', error, toasts: s.toasts }));
      return;
    }
    setState((s) => {
      const phase = phaseAfterFailure(s.phase, error.code);
      if (phase === 'outdated') return { ...s, phase, refreshing: false };
      return { ...s, phase, error, stale: isOffline(error) ? true : s.stale, refreshing: false };
    });
  }, []);
  // 2026-12-31 — a box that says "Please sign in again." goes there with one tap (shared/signInAgain.ts).
  useSignInAgain(state.phase === 'ready', () => fail(signInEnded()));

  /* --------------------------------------------------------------- refresh */

  const refreshEpoch = useRef(0);
  const refreshesRunning = useRef(0);
  const ordersEpoch = useRef(0);

  /**
   * The register's ONE order-page loader — every path (a store refresh, a search, a filter, a page turn)
   * runs through here so a single epoch decides which response wins: a slow store refresh can no longer
   * clobber a fresher query, nor the reverse. It shows "loading" only when the list isn't already
   * populated, so a background refresh over a ready list never flashes. And it snaps an out-of-range page
   * (offset past the end after the set shrank under us — orders settled/voided, or a refresh at a stale
   * page) back onto the last real page, instead of stranding the merchant on a false "no shipments match".
   */
  const fetchOrdersWith = useCallback(
    async (query: OrderQuery) => {
      if (!client || !creds) return;
      const epoch = ++ordersEpoch.current;
      setState((s) => (s.ordersState === 'ready' ? s : { ...s, ordersState: 'loading' }));
      const r = await client.api.orders(creds.vendorId, orderApiQuery(query));
      if (epoch !== ordersEpoch.current) return; // a newer query/refresh won the race
      if (r.error) {
        setState((s) => ({ ...s, ordersState: 'error' }));
        fail(r.error);
        return;
      }
      const page = narrow<{ items?: OrderRow[]; total?: number; older?: number }>(r.data);
      const items = page.items ?? [];
      const total = page.total ?? 0;
      if (items.length === 0 && total > 0 && query.offset >= total) {
        const lastOffset = Math.max(0, (Math.ceil(total / ORDER_LIMIT) - 1) * ORDER_LIMIT);
        setState((s) => (s.orderQuery.offset === query.offset ? { ...s, orderQuery: { ...s.orderQuery, offset: lastOffset } } : s));
        void fetchOrdersWith({ ...query, offset: lastOffset });
        return;
      }
      setState((s) => ({ ...s, orders: items, ordersTotal: total, ordersOlder: page.older ?? 0, ordersState: 'ready' }));
      // The reports on the store's orders, read beside them. A failed read leaves the list as it was: it is not an error a store can act on.
      void client.api.damageReports(creds.vendorId).then((rr) => {
        if (epoch !== ordersEpoch.current || rr.error) return;
        setState((s) => ({ ...s, damageReports: narrow<{ items?: DamageReportRow[] }>(rr.data)?.items ?? [] }));
      });
    },
    [client, creds, fail],
  );

  const refresh = useCallback(async () => {
    if (!client || !creds) return;
    const epoch = ++refreshEpoch.current;
    const superseded = () => epoch !== refreshEpoch.current;

    refreshesRunning.current += 1;
    setState((s) => ({ ...s, refreshing: true }));
    try {
      const meR = await client.api.me(creds.vendorId);
      if (superseded()) return;
      if (meR.error) {
        if (meR.error.code === 'NOT_FOUND' && !isMintSourced(meR.error)) {
          clearCreds();
          client.client.session.clear();
          purgeVendorTokens(null);
          setState((s) => ({ ...INITIAL, phase: 'signin', error: meR.error, toasts: s.toasts }));
          setCreds(null);
          return;
        }
        fail(meR.error);
        return;
      }
      const vendor = narrow<VendorView>(meR.data);
      // 2026-11-15 — the store's developer reads its record and Connect, nothing else of the store's.
      const dev = readDeveloper();
      if (dev) {
        setState((s) => ({ ...s, phase: 'ready', vendor, developer: dev, screen: 'connect', error: null, stale: false, refreshing: false }));
        void loadConnectRef.current();
        return;
      }

      // The register page loads on its own (ordersEpoch-guarded) path; the header counts come from the
      // store-wide stats endpoint, NOT the filtered page. Both run alongside the checkouts inbox.
      void fetchOrdersWith(stateRef.current.orderQuery);
      const [statsR, checkoutsR, returnsR, fundingR, loadsR] = await Promise.all([client.api.orderStats(creds.vendorId), client.api.checkouts(creds.vendorId), client.api.returns(creds.vendorId), client.api.funding(creds.vendorId), client.api.loads()]);
      if (superseded()) return;
      setState((s) => ({
        ...s,
        phase: 'ready',
        vendor,
        orderStats: statsR.error ? s.orderStats : (narrow<OrderStats>(statsR.data) ?? s.orderStats),
        checkouts: checkoutsR.error ? s.checkouts : (narrow<CheckoutRow[]>(checkoutsR.data) ?? []),
        returns: returnsR.error ? s.returns : (narrow<{ items: ReturnOfferView[] }>(returnsR.data)?.items ?? []),
        loads: loadsR.error ? s.loads : (narrow<{ items: VendorLoad[] }>(loadsR.data)?.items ?? []),
        // A prepayment still waiting on the provider — the answer to "why is my balance still low".
        funding: fundingR.error ? s.funding : (narrow<{ open: VendorFundingView | null }>(fundingR.data)?.open ?? null),
        // What a prepayment costs, carried on the same read so the sheet never has to ask separately.
        // Kept from the last good read on a failure: a fee that blinks out when one request fails would
        // leave the sheet quietly promising a free top-up it cannot honour.
        topUpTerms: fundingR.error ? s.topUpTerms : topUpTermsOf(narrow<{ terms?: unknown }>(fundingR.data)?.terms),
        topUpNeedsPhone: fundingR.error ? s.topUpNeedsPhone : narrow<{ needsPhone?: boolean | null }>(fundingR.data)?.needsPhone !== false,
        // 2026-12-23 — its address first, where its invoices lack one: asked in the sheet.
        topUpNeedsAddress: fundingR.error ? s.topUpNeedsAddress : narrow<{ needsAddress?: boolean }>(fundingR.data)?.needsAddress === true,
        receipts: fundingR.error ? s.receipts : (narrow<{ receipts?: OwnReceipt[] }>(fundingR.data)?.receipts ?? []),
        error: null,
        stale: false,
        refreshing: false,
      }));
      // Surface a stats failure like any other — a swallowed count error would let the header silently read
      // "every label is paid" on missing data (the OrdersScreen also refuses to assert all-paid when null).
      if (checkoutsR.error) fail(checkoutsR.error);
      else if (statsR.error) fail(statsR.error);
    } finally {
      refreshesRunning.current -= 1;
    }
  }, [client, creds, fail, fetchOrdersWith]);

  /* -------------------------------------------------------------- recovery */

  const refreshRef = useRef(refresh);
  const stateRef = useRef(state);
  useEffect(() => {
    refreshRef.current = refresh;
    stateRef.current = state;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const retry = () => {
      const s = stateRef.current;
      if (s.phase === 'signin' || s.phase === 'outdated') return;
      if (s.busy || refreshesRunning.current > 0) return;
      void refreshRef.current();
    };
    const onVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      retry();
    };
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  /* --------------------------------------------------- shipment register (R2) */

  /** The register's one control point: merge a change into the query and reload. Any change EXCEPT paging
   *  resets to the first page (a new search/filter should not land you on page 5). */
  const queryOrders = useCallback(
    (patch: Partial<OrderQuery>) => {
      const offsetOnly = Object.keys(patch).length === 1 && 'offset' in patch;
      const next: OrderQuery = { ...stateRef.current.orderQuery, ...patch, offset: offsetOnly ? (patch.offset ?? 0) : 0 };
      setState((s) => ({ ...s, orderQuery: next, ordersState: 'loading' }));
      void fetchOrdersWith(next);
    },
    [fetchOrdersWith],
  );

  /* ----------------------------------------------- bookkeeping register (R3) */

  const ledgerEpoch = useRef(0);

  /** The bookkeeping loader — mirrors the shipment loader: one epoch decides which response wins, it shows
   *  "loading" only when the list isn't already populated, and it clamps an out-of-range page. It fetches
   *  the page AND the current-view totals together (the summary is filter-dependent, unlike the store-wide
   *  shipment counts). The always-current balance rides along on the summary. */
  const fetchLedgerWith = useCallback(
    async (query: LedgerQuery) => {
      if (!client || !creds) return;
      const epoch = ++ledgerEpoch.current;
      setState((s) => (s.ledgerState === 'ready' ? s : { ...s, ledgerState: 'loading' }));
      const [pageR, sumR] = await Promise.all([client.api.ledger(creds.vendorId, ledgerApiQuery(query)), client.api.ledgerSummary(creds.vendorId, ledgerApiQuery(query))]);
      if (epoch !== ledgerEpoch.current) return; // a newer query/refresh won the race
      if (pageR.error) {
        // Blank the filter-dependent summary too: a failed load must not leave the PREVIOUS filter's totals
        // in the header beside the new filter's error state (the whole-store balance is unaffected).
        setState((s) => ({ ...s, ledgerState: 'error', ledgerSummary: null }));
        fail(pageR.error);
        return;
      }
      const page = narrow<{ items?: SettlementRow[]; total?: number }>(pageR.data);
      const items = page.items ?? [];
      const total = page.total ?? 0;
      if (items.length === 0 && total > 0 && query.offset >= total) {
        const lastOffset = Math.max(0, (Math.ceil(total / LEDGER_LIMIT) - 1) * LEDGER_LIMIT);
        setState((s) => (s.ledgerQuery.offset === query.offset ? { ...s, ledgerQuery: { ...s.ledgerQuery, offset: lastOffset } } : s));
        void fetchLedgerWith({ ...query, offset: lastOffset });
        return;
      }
      // The summary is filter-dependent, so a failed summary must NOT keep the previous filter's totals next
      // to this filter's rows — blank it (the header then shows neutral wording, never a mismatched total).
      const summary = sumR.error ? null : narrow<LedgerSummary>(sumR.data);
      setState((s) => ({ ...s, ledger: items, ledgerTotal: total, ledgerState: 'ready', ledgerSummary: summary }));
    },
    [client, creds, fail],
  );

  /** The bookkeeping register's control point: merge a change into the query and reload (any change except
   *  paging resets to the first page). */
  const queryLedger = useCallback(
    (patch: Partial<LedgerQuery>) => {
      const offsetOnly = Object.keys(patch).length === 1 && 'offset' in patch;
      const next: LedgerQuery = { ...stateRef.current.ledgerQuery, ...patch, offset: offsetOnly ? (patch.offset ?? 0) : 0 };
      setState((s) => ({ ...s, ledgerQuery: next, ledgerState: 'loading' }));
      void fetchLedgerWith(next);
    },
    [fetchLedgerWith],
  );

  /* ------------------------------------------------------------- identity */

  useEffect(() => {
    // Opened from another app's "Your SeeBuyGet apps": the hand-over signs in (below), not the store kept from before.
    if (readHandOver(globalThis.location?.hash)) return;
    const stored = readCreds();
    if (stored) setCreds(stored);
    else setState((s) => ({ ...s, phase: 'signin' }));
  }, []);

  useEffect(() => {
    if (creds) purgeVendorTokens(creds.vendorId);
    if (client && creds) void refresh();
  }, [client, creds, refresh]);

  /**
   * A SIGN-IN, HANDED TO THIS DEVICE. What is kept is which store it is, the email for next time, and the token —
   * never the password, and never the signing secret. A fresh sign-in may be a different store on a shared
   * computer: every other token goes first.
   */
  const enter = useCallback(async (vendorId: string, token: { access_token: string; expires_in?: number }, email?: string) => {
    pathDone('sign-in');
    purgeVendorTokens(null);
    saveCreds(vendorId);
    if (email) saveEmail(email);
    const next = createVendorClient(vendorId);
    await next.client.seed({ access_token: token.access_token, expires_in: token.expires_in ?? 3600 });
    setState((s) => ({ ...INITIAL, phase: 'boot', toasts: s.toasts }));
    setCreds({ vendorId });
  }, []);

  /** 2026-12-26 — connected from the phone (shared/account/ComputerSignIn.tsx): this computer is signed in, and remembered where its owner said it is theirs. */
  const computerConnected = useCallback(
    async (c: ComputerSignedIn) => {
      const login = c.signIn as unknown as VendorLoginView;
      if (!login.vendorId) return;
      if (login.email) saveShopDeviceKey(login.email, c.device, 'store');
      // 2026-12-28 — the address to fill in next time, only on a computer that is theirs.
      await enter(login.vendorId, login.token, c.device ? login.email : undefined);
    },
    [enter],
  );

  /** 2026-12-31 — connected on our page about selling, or on the other half of this app: its sign-in was left in this tab (shared/account/storeSignIn.ts). */
  useEffect(() => {
    const left = takeStoreSignIn('store');
    if (left) void computerConnected(left);
  }, [computerConnected]);

  /** 2026-11-03 — opened from "Your SeeBuyGet apps" in another app on this phone: its one-time hand-over signs the store in. */
  useEffect(() => {
    const taking = takeHandOverFromAddress<VendorLoginView>(vendorConfig());
    if (!taking) return;
    setState((s) => ({ ...s, busy: 'signin', error: null }));
    void taking.then(async (r) => {
      if (r.error || !r.data.vendorId) return setState((s) => ({ ...s, phase: 'signin', busy: null, error: r.error }));
      if (r.data.email) saveShopDeviceKey(r.data.email, r.data.device, 'store');
      await enter(r.data.vendorId, r.data.token, r.data.email);
    });
  }, [enter]);

  /**
   * 2026-11-15 — A STORE'S DEVELOPER, SIGNED IN BY THEIR LINK (?dev=<code>): the code is used once for a session that opens
   * only Connect; the address is cleaned of it at once, so a link copied from the bar opens nothing.
   */
  useEffect(() => {
    const code = new URLSearchParams(globalThis.location?.search ?? '').get('dev');
    if (!code) return;
    try {
      const url = new URL(globalThis.location.href);
      url.searchParams.delete('dev');
      globalThis.history?.replaceState(null, '', url.toString());
    } catch {
      /* an address that cannot be rewritten keeps its code; the code works once anyway */
    }
    setState((s) => ({ ...s, busy: 'signin', error: null }));
    void developerSession(code).then(async (r) => {
      if (r.error || !r.data?.vendorId) return setState((s) => ({ ...s, phase: 'signin', busy: null, error: r.error ?? null }));
      saveDeveloper(r.data.name, r.data.storeName);
      await enter(r.data.vendorId, r.data.token);
    });
  }, [enter]);

  /** …and asking for a new link by email: the same answer whether or not the address is a store's developer. */
  const requestDeveloperLink = useCallback(async (email: string): Promise<boolean> => {
    const mail = email.trim().toLowerCase();
    if (!mail) return false;
    setState((s) => ({ ...s, busy: 'dev-link', error: null }));
    const r = await developerLink(mail);
    setState((s) => ({ ...s, busy: null, ...(r.error ? { error: r.error } : {}) }));
    return !r.error;
  }, []);

  /** HOW A STORE SIGNS IN: its account's email and password. */
  const signIn = useCallback(
    async (email: string, password: string) => {
      const mail = email.trim().toLowerCase();
      if (!mail || !password) return;
      setState((s) => ({ ...s, busy: 'signin', error: null }));
      const r = await vendorSession(mail, password, shopDeviceKey(mail, 'store'));
      if (r.error || !r.data) {
        // Round 40 — the store's sign-in works only on its own phones and browsers: a new one is confirmed by a code.
        const ask = r.error ? deviceAskOf(r.error) : null;
        if (ask) return setState((s) => ({ ...s, busy: null, error: null, deviceAsk: { ...ask, email: mail } }));
        setState((s) => ({ ...s, busy: null, error: r.error }));
        return;
      }
      await enter(r.data.vendorId, r.data.token, mail);
    },
    [enter],
  );

  /** Round 40 — the code from the store's number, typed on this browser: it is one of the store's from now, and signed in. */
  const confirmDevice = useCallback(
    async (code: string) => {
      const ask = stateRef.current.deviceAsk;
      if (!ask) return;
      setState((s) => ({ ...s, busy: 'signin', error: null }));
      const r = await sbgConfirmDevice(vendorConfig(), ask.challenge, code.trim());
      const data = r.data as unknown as VendorLoginView | undefined;
      if (r.error || !data?.vendorId) return setState((s) => ({ ...s, busy: null, error: r.error ?? null }));
      saveShopDeviceKey(ask.email, data.device, 'store');
      await enter(data.vendorId, data.token, ask.email);
    },
    [enter],
  );

  /** Round 40 — a store with no number yet gives one: the code goes to it. */
  const giveDevicePhone = useCallback(async (phone: string, via?: CodeWay) => {
    const ask = stateRef.current.deviceAsk;
    if (!ask) return;
    setState((s) => ({ ...s, busy: 'signin', error: null }));
    const r = await sbgDevicePhone(vendorConfig(), ask.challenge, phone, undefined, via);
    if (r.error || !r.data) return setState((s) => ({ ...s, busy: null, error: r.error ?? null }));
    const sent = r.data;
    setState((s) => ({ ...s, busy: null, deviceAsk: s.deviceAsk ? { ...s.deviceAsk, challenge: sent.challenge, sentTo: sent.sentTo, needsPhone: false, ...(sent.code ? { code: sent.code } : {}), ...(sent.via ? { via: sent.via } : {}), ...(sent.ways?.length ? { ways: sent.ways } : {}) } : null }));
  }, []);

  /** 2026-11-03 — linked by a phone the store already uses (pairing.ts): this browser is the store's from now, and signed in. */
  const devicePaired = useCallback(
    async (signedIn: Paired) => {
      const ask = stateRef.current.deviceAsk;
      if (!signedIn.vendorId) return;
      saveShopDeviceKey(signedIn.email || ask?.email || '', signedIn.device, 'store');
      await enter(signedIn.vendorId, signedIn.token, signedIn.email || ask?.email);
    },
    [enter],
  );

  /** Back to the email and password: another store, or another try. */
  const cancelDeviceAsk = useCallback(() => setState((s) => ({ ...s, deviceAsk: null, error: null })), []);

  /**
   * THE OLD DOOR, for a store that has set no account up yet: its store ID and signing secret, one last time. The
   * secret is used for this one request and kept nowhere; once inside, the store is asked to set its account up.
   * A store that HAS an account is refused here by the server, in words that say so.
   */
  const signInWithSecret = useCallback(
    async (vendorId: string, secret: string) => {
      const id = vendorId.trim();
      if (!id || !secret.trim()) return;
      setState((s) => ({ ...s, busy: 'signin', error: null }));
      const r = await vendorLogin(id, secret.trim());
      if (r.error || !r.data) {
        setState((s) => ({ ...s, busy: null, error: r.error }));
        return;
      }
      await enter(id, r.data.token);
    },
    [enter],
  );

  /**
   * A STORE THAT SIGNED IN WITH ITS SECRET SETS UP ITS ACCOUNT. From this moment it signs in with these, the secret
   * signs nobody in, and this device carries the new sign-in. Answers the refusal, for the sheet it was typed in.
   */
  const setUpAccount = useCallback(
    async (email: string, password: string): Promise<SbgError | null> => {
      if (!client || !creds) return null;
      const mail = email.trim().toLowerCase();
      const r = await client.client.sbg.request((c) => c.POST('/v1/sbg/vendors/{id}/account', { params: { path: { id: creds.vendorId } }, body: { email: mail, password } }));
      if (r.error) return r.error;
      const data = r.data as unknown as { email: string; token: { access_token: string; expires_in?: number } };
      saveEmail(data.email);
      await client.client.seed({ access_token: data.token.access_token, expires_in: data.token.expires_in ?? 3600 });
      setState((s) => ({ ...s, vendor: s.vendor ? { ...s.vendor, hasAccount: true } : s.vendor }));
      pushToast({ tone: 'ok', icon: 'check', title: t('vendor.toast.accountSetUp'), detail: t('vendor.toast.accountSetUpDetail', { email: data.email }) });
      return null;
    },
    [client, creds, pushToast],
  );

  /** After a password change: the server signed every session out and handed this device a fresh sign-in. */
  const adoptToken = useCallback(
    async (token: { access_token: string; expires_in?: number }) => {
      await client?.client.seed({ access_token: token.access_token, expires_in: token.expires_in ?? 3600 });
    },
    [client],
  );

  const forgot = useCallback(async (email: string) => {
    const r = await vendorForgot(email.trim().toLowerCase());
    if (r.error) return { error: r.error, resetToken: null as string | null };
    return { error: null, resetToken: r.data?.resetToken ?? null };
  }, []);

  const reset = useCallback(async (token: string, password: string) => {
    const r = await vendorReset(token.trim(), password);
    return r.error ?? null;
  }, []);

  /** The sign-in is over here: ended by somebody, or run out. What they had begun stays for them until they are back (shared/keptForm.ts). */
  const leave = useCallback(() => {
    client?.client.session.clear();
    purgeVendorTokens(null);
    clearCreds();
    clearDeveloper();
    setCreds(null);
    setState(() => ({ ...INITIAL, phase: 'signin' }));
  }, [client]);
  useEffect(() => {
    signOutRef.current = leave;
  }, [leave]);
  /** Their own sign-out: nothing they began stays on this phone. */
  const signOut = useCallback(() => {
    forgetForms('vendor');
    leave();
  }, [leave]);

  /* ----------------------------------------------------------- navigation */

  /** The address its pin stands at. Not known, or no signal: the three words say where it is, and nobody is told of an error. */
  const pinAsk = useRef(0);
  const loadPinAddress = useCallback(async () => {
    if (!client || !creds) return;
    // Only the newest answer counts: one still on its way for the old pin would be offered as the address of the new one.
    const mine = ++pinAsk.current;
    const r = await client.api.pinAddress(creds.vendorId);
    if (!r.error && mine === pinAsk.current) setState((s) => ({ ...s, pinAddress: narrow<PinAddress>(r.data) ?? {} }));
  }, [client, creds]);

  // 2026-12-24 — a store that never gave an address is asked for it on every screen (AddressAsk): the one its pin stands at is offered.
  const noAddress = Boolean(state.vendor && state.vendor.location && !state.vendor.address?.trim());
  useEffect(() => {
    if (noAddress) void loadPinAddress();
  }, [noAddress, loadPinAddress]);

  const loadStore = useCallback(async () => {
    if (!client || !creds) return;
    setState((s) => ({ ...s, storeState: 'loading' }));
    void loadPinAddress();
    const [cbR, keyR] = await Promise.all([client.api.callbacks(creds.vendorId), client.api.apiKeys(creds.vendorId)]);
    setState((s) => ({
      ...s,
      storeState: 'ready',
      callbacks: cbR.error ? s.callbacks : (narrow<CallbackRow[]>(cbR.data) ?? []),
      apiKeys: keyR.error ? s.apiKeys : (narrow<ApiKeyRow[]>(keyR.data) ?? []),
    }));
  }, [client, creds, loadPinAddress]);

  /**
   * 2026-11-15 — CONNECT YOUR SHOP SYSTEM, read on its own: where order updates go and what became of them, the keys, and
   * — for the owner — the store's developers. Opened straight from a link, it no longer waits for the Store screen.
   */
  const loadConnect = useCallback(async () => {
    if (!client || !creds) return;
    const dev = readDeveloper();
    const [cbR, keyR, devR] = await Promise.all([client.api.callbacks(creds.vendorId), client.api.apiKeys(creds.vendorId), dev ? Promise.resolve(null) : client.api.developers(creds.vendorId)]);
    setState((s) => ({
      ...s,
      callbacks: cbR.error ? s.callbacks : (narrow<CallbackRow[]>(cbR.data) ?? []),
      apiKeys: keyR.error ? s.apiKeys : (narrow<ApiKeyRow[]>(keyR.data) ?? []),
      ...(devR && !devR.error ? { developers: narrow<{ items?: StoreDeveloperRow[] }>(devR.data)?.items ?? [] } : {}),
    }));
  }, [client, creds]);
  /** The history alone, read again after something on the page changed. */
  const loadActivity = useCallback(async () => {
    if (!client || !creds) return;
    const r = await client.api.activity(creds.vendorId);
    if (!r.error) setState((s) => ({ ...s, activity: narrow<{ items?: StoreActivityRow[] }>(r.data)?.items ?? [] }));
  }, [client, creds]);
  const loadConnectRef = useRef(loadConnect);
  useEffect(() => {
    loadConnectRef.current = loadConnect;
  }, [loadConnect]);

  /* -------------------------------------------------------------- the dock */

  /**
   * The dock's work list.
   *
   * Only fetched for a store that HAS a dock: the endpoint 404s otherwise, and a store that has never
   * asked for one should be offered the idea rather than shown an error about it.
   */
  const loadDock = useCallback(async () => {
    if (!client || !creds) return;
    if (!stateRef.current.vendor?.collection) {
      setState((s) => ({ ...s, dock: null, dockState: 'ready' }));
      return;
    }
    setState((s) => ({ ...s, dockState: 'loading' }));
    const r = await client.api.dockPlan(creds.vendorId);
    if (r.error) {
      setState((s) => ({ ...s, dockState: 'error' }));
      fail(r.error);
      return;
    }
    setState((s) => ({ ...s, dock: narrow<DockPlan>(r.data) ?? null, dockState: 'ready' }));
  }, [client, creds, fail]);

  /**
   * 2026-12-04 — A BAG ON THE DOCK, ITS TAG FOR THE SCREEN: the QR code that changes every 30 seconds, for the driver loading
   * it to scan here, as it came (shared/ui/LiveBagTag.tsx asks again while it is shown).
   */
  const dockBagSticker = useCallback<LiveTagRead>(async (code) => (client && creds && code ? client.api.dockBagSticker(creds.vendorId, code) : null), [client, creds]);

  const go = useCallback(
    (screen: Screen) => {
      setState((s) => ({ ...s, screen, error: null }));
      if (screen === 'store') {
        void loadStore();
        // The pin editor draws the network as context; fetch once.
        if (stateRef.current.pointsState !== 'ready') void loadPointsRef.current();
      }
      if (screen === 'orders') void refresh();
      if (screen === 'books') void fetchLedgerWith(stateRef.current.ledgerQuery);
      if (screen === 'dock') void loadDock();
      if (screen === 'connect') void loadConnect();
    },
    [loadStore, refresh, fetchLedgerWith, loadDock, loadConnect],
  );

  /**
   * 2026-11-02 — A LOAD A NOTICE NAMES (`?load=<id>`, shared/launch.ts; the owner: "wire it in"): Open under the notice in
   * the bell, or a tapped notification. A store reads its loads under "Sent as freight" on its orders: the list read
   * afresh, and that load brought into sight and marked — its refused goods' card with it. Not among this store's loads,
   * it says so in words. Held until the store is signed in.
   */
  const linkedLoad = useRef<string | null>(null);
  const soughtSeq = useRef(0);
  const openLoadFromLink = useCallback(async () => {
    const id = linkedLoad.current;
    if (!id || !client || stateRef.current.phase !== 'ready') return;
    linkedLoad.current = null;
    await openLinkedLoad<VendorLoad>(id, {
      mayRead: true,
      fetch: async () => {
        const r = await client.api.loads();
        if (r.error) {
          fail(r.error);
          return null;
        }
        return narrow<{ items: VendorLoad[] }>(r.data)?.items ?? [];
      },
      keep: (loads) => {
        setState((s) => ({ ...s, loads, soughtLoad: null }));
        if (stateRef.current.screen !== 'orders') go('orders');
      },
      // Counted, so the same load asked for again is brought into sight again.
      open: (l) => {
        const seq = ++soughtSeq.current;
        setState((s) => ({ ...s, soughtLoad: { id: l.freightId, seq } }));
      },
      say: () => pushToast({ tone: 'warn', icon: 'warning', title: t('vendor.loads.notYours') }),
    });
  }, [client, fail, go, pushToast]);
  const openLoadRef = useRef(openLoadFromLink);
  openLoadRef.current = openLoadFromLink;
  useEffect(
    () =>
      onLaunch('load', (l) => {
        linkedLoad.current = l.id;
        void openLoadRef.current();
      }),
    [],
  );
  // A link that came before the sign-in opens once the store is in.
  useEffect(() => {
    if (state.phase === 'ready' && linkedLoad.current) void openLoadRef.current();
  }, [state.phase, client]);

  /* ----------------------------------------------------------------- mint */

  const loadPoints = useCallback(async () => {
    setState((s) => ({ ...s, pointsState: 'loading' }));
    // 2026-11-13 — TEST MODE: signed in, the store's own view of the map (a country being tested shows to its testers).
    const r = client ? ((await client.api.networkPointsMine()) as unknown as Awaited<ReturnType<typeof fetchPoints>>) : await fetchPoints();
    if (r.error) {
      setState((s) => ({ ...s, pointsState: 'error' }));
      fail(r.error);
      return;
    }
    setState((s) => ({ ...s, points: r.data ?? [], pointsState: 'ready' }));
  }, [fail, client]);
  /**
   * The buyer's address — the one on the order — or a place near them, looked for in the countries the shops are in,
   * to put the nearest shops first (2026-10-25: three words were a guess nobody could check). Null where it is not
   * found, or there is no signal. Kept with nobody: the place only orders the list.
   */
  const findPlace = useCallback(async (q: string): Promise<PlaceFound | null> => {
    const countries = [...new Set(stateRef.current.points.map((p) => p.country).filter((c): c is string => Boolean(c)))];
    const r = await fetchPlace(q, countries);
    if (r.error || !r.data || r.data.confidence === 'fallback') return null;
    return r.data;
  }, []);
  const loadPointsRef = useRef(loadPoints);
  useEffect(() => {
    loadPointsRef.current = loadPoints;
  }, [loadPoints]);

  // 2026-12-26 — AN ORDER HALF FILLED IN IS NOT LOST, when the phone closes the app or somebody looks at another screen: its measures, its
  // photo and the buyer are kept on this phone for a day. What the shop's checkout filled in by itself is not kept until something is added.
  const orders = useMemo(() => formsHere('vendor', creds?.vendorId), [creds?.vendorId]);
  const begunFor = state.form.checkoutId ? state.checkouts.find((c) => c.id === state.form.checkoutId) : undefined;
  const order = useKeptForm({
    store: orders,
    kind: 'order',
    form: state.form,
    blank: begunFor ? fromHandoff({ ...EMPTY_MINT }, begunFor) : EMPTY_MINT,
    put: (form) => setState((s) => ({ ...s, form })),
    live: !state.minted,
    leave: ['noGoodsWithOwnRules'],
  });
  const orderSent = order.done;

  const startMint = useCallback(
    (checkout?: CheckoutRow, again = false) => {
      setState((s) => {
        const blank = checkout ? fromHandoff({ ...EMPTY_MINT }, checkout) : { ...EMPTY_MINT };
        // The same order, begun and not sent: what was filled in stays.
        const kept = !again && !s.minted && s.form.checkoutId === blank.checkoutId && JSON.stringify(s.form) !== JSON.stringify(blank);
        return {
          ...s,
          mintBack: kept,
          screen: 'mint',
          minted: null,
          mintedJourney: null,
          quote: null,
          quoteState: 'idle',
          originOptions: null,
          hubOptions: null,
          originState: 'idle',
          form: kept ? s.form : blank,
          mintStep: 'parcel',
          error: null,
        };
      });
      if (stateRef.current.pointsState !== 'ready') void loadPoints();
    },
    [loadPoints],
  );

  /** The ship tab: the order begun and not sent, whichever it was, while its checkout still waits — else a new one. */
  const resumeMint = useCallback(() => {
    const { form, minted, checkouts } = stateRef.current;
    startMint(form.checkoutId && !minted ? checkouts.find((c) => c.id === form.checkoutId) : undefined);
  }, [startMint]);

  const setForm = useCallback((p: Partial<MintForm>) => {
    setState((s) => ({ ...s, form: { ...s.form, ...p } }));
  }, []);

  /** Round 13 — a crossing parcel's papers: three copies, opened to print with the label — in the slide-up. */
  const printPapers = useCallback(
    async (parcelId: string) => {
      if (!client || !creds) return;
      showPaper(t('vendor.papers.title'), async () => {
        const r = await client.api.papersPage(creds.vendorId, parcelId);
        return r.error ? { error: r.error as SbgError } : pageGot(r, t('common.doc.gone'));
      });
    },
    [client, creds, showPaper],
  );

  /** 2026-12-22 — the store's monthly invoices, one as its page, and a month's statement as a page (shared/MonthlyInvoices). */
  const monthlyInvoices = useCallback(async (): Promise<{ data?: unknown; error?: unknown }> => (client && creds ? client.api.monthlyInvoices(creds.vendorId) : { error: true }), [client, creds]);
  const monthlyInvoicePage = useCallback(async (invoiceId: string): Promise<{ data?: unknown; error?: unknown }> => (client && creds ? client.api.monthlyInvoicePage(creds.vendorId, invoiceId) : { error: true }), [client, creds]);
  const statementPage = useCallback(async (month?: string): Promise<{ data?: unknown; error?: unknown }> => (client && creds ? client.api.statementPage(creds.vendorId, month) : { error: true }), [client, creds]);

  /** Derive the size tier live once all four measurements are in. */
  const classify = useCallback(async () => {
    if (!client) return;
    const f = stateRef.current.form;
    if (!dimsComplete(f)) return;
    const r = await client.api.classify(Number(f.l), Number(f.w), Number(f.h), Number(f.kg));
    if (!r.error) {
      const c = narrow<{ size: string; dedicated?: boolean }>(r.data);
      setState((s) => ({ ...s, form: { ...s.form, derivedSize: c?.size ?? null, dedicatedCargo: Boolean(c?.dedicated) } }));
    }
  }, [client]);

  const toStep = useCallback((mintStep: MintStep) => {
    setState((s) => ({ ...s, mintStep, error: null }));
  }, []);

  const pickDest = useCallback(
    async (destDid: string) => {
      if (!client) return;
      setState((s) => ({ ...s, form: { ...s.form, destDid, originDid: '' }, mintStep: 'origin', originState: 'loading', originOptions: null, hubOptions: null }));
      const f = stateRef.current.form;
      const size = f.derivedSize ?? 'M';
      // The buyer's own shop among them (2026-11-05): handed in and collected there, one stop.
      const origins = stateRef.current.points.filter((p) => p.openState === 'open' && p.takesNew !== false).map((p) => p.did);
      // Reading B — and the hubs that take parcels in bulk, priced from the hub, asked at the same time.
      const [r, hubs] = await Promise.all([client.api.quoteOrigins(destDid, origins, size, measureOf(f), f.fragile), creds ? client.hubs.options(creds.vendorId, destDid, size, measureOf(f), f.fragile) : Promise.resolve(null)]);
      if (r.error) {
        setState((s) => ({ ...s, originState: 'error' }));
        fail(r.error);
        return;
      }
      const hubOptions = hubs && !hubs.error ? (narrow<{ hubs: HubOptionView[] }>(hubs.data)?.hubs ?? []) : [];
      setState((s) => ({ ...s, originOptions: narrow<{ options: OriginOption[] }>(r.data)?.options ?? [], hubOptions, originState: 'ready' }));
    },
    [client, fail],
  );

  const pickOrigin = useCallback(
    async (originDid: string) => {
      if (!client) return;
      // Reading B — a hub chosen as where it starts: its price is the one the hubs were offered at, from the hub.
      const hubId = hubOriginOf(originDid);
      if (hubId) {
        const hub = stateRef.current.hubOptions?.find((h) => h.mdpId === hubId);
        if (!hub?.quote) return;
        setState((s) => ({ ...s, form: { ...s.form, originDid }, mintStep: 'price', quote: hub.quote ?? null, quoteState: 'ready' }));
        return;
      }
      setState((s) => ({ ...s, form: { ...s.form, originDid }, mintStep: 'price', quoteState: 'loading', quote: null }));
      const f = stateRef.current.form;
      const r = await client.api.quote(originDid, f.destDid, f.derivedSize ?? 'M', measureOf(f), f.fragile);
      if (r.error) {
        setState((s) => ({ ...s, quoteState: 'error' }));
        fail(r.error);
        return;
      }
      setState((s) => ({ ...s, quote: narrow<QuoteView>(r.data), quoteState: 'ready' }));
    },
    [client, fail],
  );

  const run = useCallback(async (key: string, fn: () => Promise<void>) => {
    let blocked = false;
    setState((s) => {
      if (s.busy) {
        blocked = true;
        return s;
      }
      return { ...s, busy: key, error: null };
    });
    if (blocked) return;
    try {
      await fn();
    } finally {
      setState((s) => (s.busy === key ? { ...s, busy: null } : s));
    }
  }, []);

  /* ------------------------------------------------- the dock's own actions */
  // Below `run` because every one of them takes the single-flight lock. `loadDock` sits further up, with
  // the other loaders, because `go` has to reach it.

  /** Enable the dock, then immediately load its (empty) plan so the screen lands on the real thing. */
  const enableDock = useCallback(
    async (input: { label: string; zone: string; location: { lat: number; lng: number }; bays?: number; closedRoom?: number }) => {
      if (!client || !creds) return;
      await run('dock-enable', async () => {
        const r = await client.api.setCollectionPoint(creds.vendorId, input);
        if (r.error) return fail(r.error);
        setState((s) => ({ ...s, vendor: narrow<VendorView>(r.data) ?? s.vendor }));
        await loadDock();
        pushToast({ tone: 'ok', icon: 'home', title: t('vendor.dock.enabled'), detail: input.label });
      });
    },
    [client, creds, run, fail, loadDock, pushToast, t],
  );

  /** 2026-11-06 — its room for bags, said again: the bags it works on at once, and the closed ones it keeps in a corner. */
  const saveDockRoom = useCallback(
    async (bays: number, closedRoom: number) => {
      const dock = stateRef.current.vendor?.collection;
      if (!client || !creds || !dock) return;
      await run('dock-room', async () => {
        const r = await client.api.setCollectionPoint(creds.vendorId, { label: dock.label, zone: dock.zone, ...(dock.country ? { country: dock.country } : {}), location: dock.location, bays, closedRoom });
        if (r.error) return fail(r.error);
        setState((s) => ({ ...s, vendor: narrow<VendorView>(r.data) ?? s.vendor }));
        await loadDock();
        pushToast({ tone: 'ok', icon: 'bag', title: t('vendor.dock.roomSaved') });
      });
    },
    [client, creds, run, fail, loadDock, pushToast, t],
  );

  /** Stop collecting here. Bags a driver has already accepted stay with that driver — said out loud on the
   *  screen, because it is the one consequence a store cannot undo from here. */
  const disableDock = useCallback(async () => {
    if (!client || !creds) return;
    await run('dock-disable', async () => {
      const r = await client.api.clearCollectionPoint(creds.vendorId);
      if (r.error) return fail(r.error);
      setState((s) => ({ ...s, vendor: narrow<VendorView>(r.data) ?? s.vendor, dock: null, dockState: 'ready' }));
      pushToast({ tone: 'info', icon: 'home', title: t('vendor.dock.disabled') });
    });
  }, [client, creds, run, fail, pushToast, t]);

  const openDockBag = useCallback(
    async (destZone: string) => {
      if (!client || !creds) return;
      await run(`dock-open-${destZone}`, async () => {
        const r = await client.api.openDockBag(creds.vendorId, destZone);
        if (r.error) return fail(r.error); // includes STAGING_FULL, a real limit that should read as one
        await loadDock();
      });
    },
    [client, creds, run, fail, loadDock],
  );

  const fillDockBag = useCallback(
    async (code: string, parcelId: string) => {
      if (!client || !creds) return;
      await run(`dock-fill-${parcelId}`, async () => {
        const r = await client.api.fillDockBag(creds.vendorId, code, parcelId);
        if (r.error) return fail(r.error);
        await loadDock();
      });
    },
    [client, creds, run, fail, loadDock],
  );

  /** 2026-11-06 — its waiting parcels sent through another hub than their plans', the reason said; then bagged for it. */
  const sendDockAnotherWay = useCallback(
    async (parcelIds: string[], toHubId: string, reason: 'no_transport' | 'hub_full' | 'faster' | 'other', note?: string): Promise<boolean> => {
      if (!client || !creds) return false;
      let ok = false;
      await run('dock-another-way', async () => {
        const r = await client.api.dockAnotherWay(creds.vendorId, parcelIds, toHubId, reason, note);
        if (r.error) return fail(r.error);
        const done = narrow<{ sent: string[]; to: { label: string } }>(r.data);
        ok = true;
        await loadDock();
        pushToast({ tone: 'ok', icon: 'repeat', title: t('anotherWay.sent', { count: done?.sent.length ?? 0, hub: done?.to.label ?? '' }) });
      });
      return ok;
    },
    [client, creds, run, fail, loadDock, pushToast, t],
  );

  /** Sealing is the store's own act and nothing else does it: closing the bag is what tells drivers near
   *  the dock there is something to collect. */
  const sealDockBag = useCallback(
    async (code: string, opts: { acknowledgeShortShip?: boolean; shortShipReason?: string; closure?: { seal?: string; photoRef: string } } = {}): Promise<boolean> => {
      if (!client || !creds) return false;
      let ok = false;
      await run(`dock-seal-${code}`, async () => {
        const r = await client.api.sealDockBag(creds.vendorId, code, opts);
        if (r.error) return fail(r.error);
        ok = true;
        await loadDock();
        pushToast({ tone: 'ok', icon: 'truck', title: t('vendor.dock.sealed'), detail: code });
      });
      return ok;
    },
    [client, creds, run, fail, loadDock, pushToast, t],
  );

  /**
   * A PHOTOGRAPH THE STORE TAKES — a bag's seal, what is in a box, a GS1 licence: made smaller on this phone, its location
   * stripped, uploaded as the store's own. Its id, or why it did not go in words for under the photo: every failure here
   * used to be a bare null, shown as nothing but "did not go" (2026-11-02, the owner: "It silently refused").
   */
  const storePhoto = useCallback(
    async (kind: 'seal' | 'content' | 'gs1_licence', file: File): Promise<Uploaded> => {
      if (!client) return { failed: t('upload.failed') };
      try {
        const { dataUrl, thumbDataUrl } = await downscaleImage(file);
        const r = await client.api.uploadMedia(kind, dataUrl, thumbDataUrl);
        if (r.error) return { failed: uploadFailureSentence(r.error, 'photo') };
        return narrow<{ mediaId?: string }>(r.data)?.mediaId ?? { failed: t('upload.failed') };
      } catch (e) {
        return { failed: uploadFailureSentence(e, 'photo') };
      }
    },
    [client],
  );

  /** Round 36 — the photograph of a bag closed for the road, its coded seal in view: the store's own. */
  const uploadSealPhoto = useCallback(
    async (file: File): Promise<Uploaded> => storePhoto('seal', file),
    [storePhoto],
  );

  const submitMint = useCallback(async () => {
    if (!client || !creds) return;
    const f = stateRef.current.form;
    // 2026-11-03 — an order going as a load of its own: its dangerous goods, when it said it has them.
    const dangerous = mintDangerous(f);
    await run('mint', async () => {
      const r = await client.api.mint({
        ...(dangerous.natureCode ? { natureCode: dangerous.natureCode } : {}),
        ...(dangerous.dangerousGoods ? { dangerousGoods: dangerous.dangerousGoods } : {}),
        vendorId: creds.vendorId,
        // Reading B — handed in at a hub, in bulk: the hub, and no shop.
        ...(hubOriginOf(f.originDid) ? { handInMdpId: hubOriginOf(f.originDid)! } : { originPudoDid: f.originDid }),
        destPudoDid: f.destDid,
        ...(f.checkoutId ? { checkoutId: f.checkoutId } : {}),
        ...(f.externalOrderId.trim() ? { externalOrderId: f.externalOrderId.trim() } : {}),
        ...(f.buyerMobile.trim() ? { buyerMobile: f.buyerMobile.trim() } : {}),
        ...(f.buyerEmail.trim() ? { buyerEmail: f.buyerEmail.trim() } : {}),
        ...(f.buyerName.trim() ? { buyerName: f.buyerName.trim() } : {}),
        dimensionsCm: { l: Number(f.l), w: Number(f.w), h: Number(f.h) },
        weightKg: Number(f.kg),
        contentPhotoRef: f.photoRef,
        routeMode: f.routeMode,
        fragile: f.fragile,
        // FP8 — box 13, for the freight lane. The server ignores them on a parcel-sized order.
        ...(f.instructions.trim() ? { instructions: f.instructions.trim() } : {}),
        ...(f.deliveryWindow.trim() ? { deliveryWindow: f.deliveryWindow.trim() } : {}),
        // Round 13 — crossing a border, its commercial invoice goes with it.
        ...(stateRef.current.quote?.crossesBorder ? { invoice: papersBody(f.papers) } : {}),
        // 2026-11-22 — to another EU country: the store's word on what it holds (BG-2).
        ...(stateRef.current.quote?.withinUnion ? { noGoodsWithOwnRules: f.noGoodsWithOwnRules } : {}),
      });
      if (r.error) return fail(r.error);
      // S32: a heavy/oversized order (cargo class P4+) is DIVERTED into the dedicated-freight lane — the
      // response carries no parcel/label. Confirm it and return to the start instead of walking into the
      // label step (which dereferences the absent parcel). Parity with the old CARGO_REQUIRES_DEDICATED path.
      const diverted = r.data as { diverted?: boolean; cargoClass?: string; freight?: { equipmentGaps?: string[] } } | null;
      if (diverted?.diverted) {
        // S32c: advise if a pickup/dropoff site can't handle the cargo (no lifting gear) — arrange it.
        const gaps = diverted.freight?.equipmentGaps ?? [];
        const sites = gaps.map((g) => (g === 'origin' ? t('vendor.toast.sitePickup') : t('vendor.toast.siteDestination'))).join(' and ');
        const gapNote = gaps.length ? ' ' + t('vendor.toast.freightGap', { sites }) : '';
        orderSent();
        pathDone('store-order');
        setState((s) => ({ ...s, minted: null, mintStep: 'source', form: { ...EMPTY_MINT } }));
        pushToast({ tone: 'info', icon: 'truck', title: t('vendor.toast.freightTitle'), detail: t('vendor.toast.freightDetail', { cls: diverted.cargoClass ?? '' }) + gapNote });
        await refresh();
        return;
      }
      const minted = narrow<MintView>(r.data);
      orderSent();
      pathDone('store-order');
      setState((s) => ({ ...s, minted, mintedJourney: null, mintStep: 'label' }));
      pushToast(
        minted.paid
          ? { tone: 'ok', icon: 'check', title: t('vendor.toast.mintedTitle'), detail: t('vendor.toast.mintedDetail') }
          : { tone: 'warn', icon: 'wallet', title: t('vendor.toast.unpaidTitle'), detail: t('vendor.toast.unpaidDetail') },
      );
      // DT — the parcel is born with a digital twin + a planned route; fetch it to show on the label step.
      const pid = minted?.parcel?.parcelId;
      if (pid) {
        const jr = await client.api.parcelRoute(pid);
        const j = narrow<{ planned?: boolean; hops?: Array<{ label: string }>; pickupReadyAt?: string; mdpRouted?: boolean }>(jr.data);
        if (j?.planned && j.hops?.length) {
          setState((s) => ({ ...s, mintedJourney: { hops: j.hops!.map((h) => h.label), pickupReadyAt: j.pickupReadyAt, mdpRouted: Boolean(j.mdpRouted) } }));
        }
      }
      await refresh();
    });
  }, [client, creds, run, fail, pushToast, refresh, orderSent]);

  /** Unpaid mint → top up → settle the parcel → the label releases. */
  /**
   * Answer a return: yes, pay for its journey home — or no.
   *
   * Both go through one action because they are one decision with two endings, and both refresh: an
   * accepted return mints a new shipment that belongs in the list below it, and a declined one has to
   * leave the card so nobody answers it twice.
   */
  const answerReturn = useCallback(
    async (offerId: string, accept: boolean, reason?: string) => {
      if (!client || !creds) return;
      await run(`return:${offerId}`, async () => {
        const r = accept ? await client.api.acceptReturn(creds.vendorId, offerId) : await client.api.declineReturn(creds.vendorId, offerId, reason);
        if (r.error) return fail(r.error);
        pushToast({
          tone: 'ok',
          icon: accept ? 'truck' : 'check',
          title: accept ? t('vendor.returns.acceptedToast') : t('vendor.returns.declinedToast'),
        });
        await refresh();
      });
    },
    [client, creds, run, fail, pushToast, refresh],
  );

  /** Refused at the door (the user, 2026-10-27): the store says where the goods go. The refusal in words, or null. */
  const decideRefusal = useCallback(
    async (freightId: string, body: RefusalBody): Promise<string | null> => {
      if (!client) return null;
      const r = await client.api.decideRefusal(freightId, body);
      if (r.error) return refusalSentence(r.error);
      pushToast({ tone: 'ok', icon: 'truck', title: t(body.choice === 'give_up' ? 'refusal.done.giveUp' : body.choice === 'back' ? 'refusal.done.back' : 'refusal.done.elsewhere') });
      await refresh();
      return null;
    },
    [client, pushToast, refresh],
  );

  /** Where a typed place is, for "to another place": a stand-in for a name nobody found is not a place. */
  const geocodePlace = useCallback(
    async (q: string): Promise<{ location: { lat: number; lng: number }; confidence: 'exact' | 'approx' | 'fallback'; matched?: string } | null> => {
      const query = q.trim();
      if (!client || !query) return null;
      const r = await client.api.geocode(query);
      if (r.error || !r.data) return null;
      const found = narrow<{ location: { lat: number; lng: number }; confidence: 'exact' | 'approx' | 'fallback'; matched?: string }>(r.data);
      return found.confidence === 'fallback' ? null : found;
    },
    [client],
  );

  /** Round 27 — an order's label, opened to print again: the store's own, once paid — in the slide-up, on its page. */
  const printOrderLabel = useCallback(
    async (parcelId: string) => {
      if (!client || !creds) return;
      showPaper(t('common.doc.label'), async () => {
        const r = await client.api.orderLabel(creds.vendorId, parcelId);
        if (r.error) return { error: r.error };
        return labelGot(narrow<{ svg?: string }>(r.data)?.svg, `${t('common.doc.label')} — ${parcelId}`, t('common.doc.labelGone'));
      });
    },
    [client, creds, showPaper],
  );

  /** Round 27 — the same label as a file for the store's thermal label printer (ZPL). */
  const thermalOrderLabel = useCallback(
    async (parcelId: string) => {
      if (!client || !creds) return;
      await run(`thermal:${parcelId}`, async () => {
        const r = await client.api.orderLabelZpl(creds.vendorId, parcelId);
        if (r.error) return fail(r.error);
        downloadZpl(`label-${parcelId}`, String(r.data ?? ''));
      });
    },
    [client, creds, run, fail],
  );

  const settleOrder = useCallback(
    async (parcelId: string) => {
      if (!client || !creds) return;
      await run(`settle:${parcelId}`, async () => {
        const r = await client.api.settle(parcelId);
        if (r.error) return fail(r.error);
        pushToast({ tone: 'ok', icon: 'check', title: t('vendor.toast.paidTitle'), detail: t('vendor.toast.paidDetail') });
        const again = await client.api.order(creds.vendorId, parcelId);
        if (!again.error) {
          setState((s) => ({
            ...s,
            // Paid now, its label issues now — kept, so the label step shows it (it read the order and dropped the label).
            minted: s.minted && s.minted.parcel.parcelId === parcelId ? { ...s.minted, paid: true, parcel: narrow<OrderDetail>(again.data), label: narrow<{ label?: MintView['label'] }>(r.data)?.label ?? s.minted.label } : s.minted,
          }));
        }
        await refresh();
      });
    },
    [client, creds, run, fail, pushToast, refresh],
  );

  /**
   * ASK to prepay — which is not prepaying.
   *
   * The twin of the shop app's, and changed for the same reason: this used to claim "Balance topped up"
   * the instant the request returned, and the balance it claimed rested on the store's own word. The
   * money model's rule 5 says money is created only by a confirmed payment, so what comes back now is a
   * reference to quote, and the balance moves when the provider confirms it.
   */
  const topUp = useCallback(
    async (amount: number, phone?: string, address?: string) => {
      if (!client || !creds || !(amount > 0)) return;
      await run('topup', async () => {
        // 2026-12-23 — the address its invoices must carry, kept before the money is asked: a payment refused after it asks it no more.
        if (address) {
          const kept = await client.api.update(creds.vendorId, { address });
          if (kept.error) return fail(kept.error);
          setState((s) => ({ ...s, topUpNeedsAddress: false, vendor: s.vendor ? { ...s.vendor, address } : s.vendor }));
        }
        const r = await client.api.topUp(creds.vendorId, amount, phone);
        if (r.error) {
          if (r.error.code === 'INVOICE_DETAILS_NEEDED') setState((s) => ({ ...s, topUpNeedsAddress: true }));
          return fail(r.error);
        }
        const funding = narrow<VendorFundingView>(r.data);
        setState((s) => ({ ...s, funding }));
        // 2026-12-22 — a rail with a payment page (Mollie's iDEAL, the Netherlands): it opens, and the page sends them back here.
        if (funding.link) return void globalThis.location?.assign(funding.link);
        pushToast({ tone: 'info', icon: 'wallet', title: t('vendor.toast.topUpAsked'), detail: t('vendor.toast.topUpAskedDetail', { reference: funding.reference }) });
      });
    },
    [client, creds, run, fail, pushToast],
  );

  /** 2027-01-02 — the numbers on their receipts, as their sheet has them now: it asks the server itself. */
  const keepReceipts = useCallback((receipts: OwnReceipt[]) => setState((s) => ({ ...s, receipts })), []);

  /** Move the store's map pin — the origin ranking and "near your store" all key off it. True once it is kept. */
  const saveLocation = useCallback(
    async (location: { lat: number; lng: number }): Promise<boolean> => {
      if (!client || !creds) return false;
      let ok = false;
      await run('location', async () => {
        const r = await client.api.update(creds.vendorId, { location });
        if (r.error) return fail(r.error);
        ok = true;
        // The old pin's address goes with the old pin.
        setState((s) => ({ ...s, pinAddress: null, vendor: s.vendor ? { ...s.vendor, location } : s.vendor }));
        pushToast({ tone: 'ok', icon: 'pin', title: t('vendor.toast.pinSaved') });
        void loadPinAddress();
        await refresh();
      });
      return ok;
    },
    [client, creds, run, fail, pushToast, refresh, loadPinAddress],
  );

  /** 2026-12-24 — the store's own address, as its invoices and transport notes carry it. True once it is kept. */
  const saveAddress = useCallback(
    async (address: string): Promise<boolean> => {
      if (!client || !creds) return false;
      let ok = false;
      await run('address', async () => {
        const said = address.trim();
        const r = await client.api.update(creds.vendorId, { address: said });
        if (r.error) return fail(r.error);
        ok = true;
        setState((s) => ({ ...s, ...(said ? { topUpNeedsAddress: false } : {}), vendor: s.vendor ? { ...s.vendor, address: said || undefined } : s.vendor }));
        pushToast({ tone: 'ok', icon: 'check', title: t('vendor.toast.addressSaved') });
      });
      return ok;
    },
    [client, creds, run, fail, pushToast],
  );

  /* ---------------------------------------------------------------- orders */

  const openOrder = useCallback(
    async (parcelId: string) => {
      if (!client || !creds) return;
      setState((s) => ({ ...s, detailState: 'loading' }));
      const r = await client.api.order(creds.vendorId, parcelId);
      if (r.error) {
        setState((s) => ({ ...s, detailState: 'idle' }));
        fail(r.error);
        return;
      }
      setState((s) => ({ ...s, detail: narrow<OrderDetail>(r.data), detailState: 'ready' }));
    },
    [client, creds, fail],
  );

  /** 2026-11-13 — the store's side, beside a weight a hub found on its order (site tools, T2): once, then shown as written. */
  const answerWeight = useCallback(
    async (parcelId: string, text: string): Promise<SbgError | null> => {
      if (!client || !creds) return null;
      const r = await client.api.weightAnswer(creds.vendorId, parcelId, text);
      if (r.error) return r.error;
      await openOrder(parcelId);
      return null;
    },
    [client, creds, openOrder],
  );

  const closeOrder = useCallback(() => {
    setState((s) => ({ ...s, detail: null, detailState: 'idle', callOff: null, move: null }));
  }, []);

  /** 2026-10-27 — what calling the order off would do and cost, asked before anything is done. */
  const askCallOff = useCallback(
    async (parcelId: string, backTo?: string) => {
      if (!client || !creds) return;
      await run(`calloff-ask:${parcelId}`, async () => {
        const r = await client.api.callOffPreview(creds.vendorId, parcelId, backTo);
        if (r.error) return fail(r.error);
        const view = narrow<CallOffView>(r.data);
        setState((s) => ({ ...s, callOff: { parcelId, view, ...(backTo ? { backTo } : {}) } }));
        // Not handed in at a shop: the store picks one — from the shops of the network, read once.
        if (view.outcome === 'pick' && stateRef.current.pointsState === 'idle') void loadPointsRef.current();
      });
    },
    [client, creds, run, fail],
  );

  const cancelCallOff = useCallback(() => setState((s) => ({ ...s, callOff: null })), []);

  /** 2026-11-06 — moving an order to another shop: the shop picked first, from the network's shops (read once). */
  const startMove = useCallback((parcelId: string) => {
    setState((s) => ({ ...s, move: { parcelId }, callOff: null }));
    if (stateRef.current.pointsState === 'idle') void loadPointsRef.current();
  }, []);

  /** …then what it would cost from there and do to the balance — asked, nothing done. */
  const askMove = useCallback(
    async (parcelId: string, to: string) => {
      if (!client || !creds) return;
      await run(`move-ask:${parcelId}`, async () => {
        const r = await client.api.movePreview(creds.vendorId, parcelId, to);
        if (r.error) return fail(r.error);
        const view = narrow<MoveView>(r.data);
        setState((s) => ({ ...s, move: { parcelId, view } }));
      });
    },
    [client, creds, run, fail],
  );

  const cancelMove = useCallback(() => setState((s) => ({ ...s, move: null })), []);

  /** Moved at the price the store was shown — refused with the new one if it changed — then the order read again. */
  const confirmMove = useCallback(
    async (parcelId: string) => {
      const view = stateRef.current.move?.parcelId === parcelId ? stateRef.current.move.view : undefined;
      if (!client || !creds || !view) return;
      await run(`move:${parcelId}`, async () => {
        const r = await client.api.moveOrder(creds.vendorId, parcelId, { to: view.to.did, expectedTotal: view.now });
        if (r.error) {
          // The price moved since it was shown: asked again, so the store sees the new one before anything is done.
          if (r.error.code === 'PRICE_CHANGED') await askMove(parcelId, view.to.did);
          return fail(r.error);
        }
        const done = narrow<MovedView>(r.data);
        pushToast({ tone: 'ok', icon: 'repeat', title: t('vendor.move.done', { shop: done.to.shopName }), detail: t('vendor.move.doneDetail', { amount: money(done.now, done.currency) }) });
        setState((s) => ({ ...s, move: null }));
        await refresh();
        await openOrder(parcelId);
      });
    },
    [client, creds, run, fail, pushToast, refresh, openOrder, askMove],
  );

  /** Call it off: withdrawn and its money back, or brought back from the hub at the price it was told — then read again. */
  const confirmCallOff = useCallback(
    async (parcelId: string, choice: { reason?: string; maxSpend?: number } = {}) => {
      if (!client || !creds) return;
      const backTo = stateRef.current.callOff?.parcelId === parcelId ? stateRef.current.callOff.backTo : undefined;
      await run(`calloff:${parcelId}`, async () => {
        const r = await client.api.callOff(creds.vendorId, parcelId, { ...(choice.reason ? { reason: choice.reason } : {}), ...(backTo ? { backTo } : {}), ...(choice.maxSpend ? { maxSpend: choice.maxSpend } : {}) });
        if (r.error) {
          setState((s) => ({ ...s, callOff: null }));
          return fail(r.error);
        }
        const done = narrow<CalledOffView>(r.data);
        pushToast(
          done.outcome === 'bring_back'
            ? { tone: 'ok', icon: 'repeat', title: t('vendor.callOff.doneBack', { shop: done.backTo ?? '' }), detail: t('vendor.callOff.doneBackDetail', { id: done.returnParcelId ?? '', amount: money(done.amount, done.currency) }) }
            : done.outcome === 'to_door'
              ? { tone: 'ok', icon: 'truck', title: t('vendor.callOff.doneDoor'), detail: t('vendor.callOff.doneDoorDetail', { code: done.returnLoadCode ?? '', amount: money(done.amount, done.currency) }) }
              : { tone: 'ok', icon: 'check', title: done.amount ? t('vendor.callOff.doneRefund', { amount: money(done.amount, done.currency) }) : t('vendor.callOff.doneRefundNothing') },
        );
        setState((s) => ({ ...s, callOff: null }));
        await refresh();
        await openOrder(parcelId);
      });
    },
    [client, creds, run, fail, pushToast, refresh, openOrder],
  );

  /** 2026-10-27 — the most it pays for its parcel's way to its door, raised while no driver has taken the load. */
  const raiseMaxSpend = useCallback(
    async (freightId: string, amount: number): Promise<string | null> => {
      if (!client || !creds) return null;
      let refused: string | null = null;
      await run(`raise:${freightId}`, async () => {
        const r = await client.api.raiseMaxSpend(creds.vendorId, freightId, amount);
        if (r.error) {
          refused = refusalSentence(r.error);
          return;
        }
        pushToast({ tone: 'ok', icon: 'truck', title: t('vendor.loads.raisedTitle', { amount: money(amount, stateRef.current.vendor?.currency) }), detail: t('vendor.loads.raised') });
        await refresh();
      });
      return refused;
    },
    [client, creds, run, pushToast, refresh],
  );

  /** 2026-10-27 — no driver has taken its load home: what sending the box to a shop instead would do, asked before it is done. */
  const askSwitch = useCallback(
    async (freightId: string, backTo?: string) => {
      if (!client || !creds) return;
      await run(`switch-ask:${freightId}`, async () => {
        const r = await client.api.switchPreview(creds.vendorId, freightId, backTo);
        if (r.error) return fail(r.error);
        const view = narrow<CallOffView>(r.data);
        setState((s) => ({ ...s, switchTo: { freightId, view, ...(backTo ? { backTo } : {}) } }));
        // The shops of the network, read once.
        if (view.outcome === 'pick' && stateRef.current.pointsState === 'idle') void loadPointsRef.current();
      });
    },
    [client, creds, run, fail],
  );

  const cancelSwitch = useCallback(() => setState((s) => ({ ...s, switchTo: null })), []);

  /**
   * The box to that shop instead, at the price it was told: a new parcel from the hub, the load withdrawn — then read again.
   * Refused (a driver took it meanwhile, or the balance does not cover it): said in the sheet, where the store is looking.
   */
  const confirmSwitch = useCallback(
    async (freightId: string) => {
      if (!client || !creds) return;
      const asked = stateRef.current.switchTo;
      if (asked?.freightId !== freightId || !asked.backTo) return;
      const backTo = asked.backTo;
      await run(`switch:${freightId}`, async () => {
        const r = await client.api.switchToShop(creds.vendorId, freightId, backTo);
        if (r.error) {
          const why = refusalSentence(r.error);
          setState((s) => ({ ...s, switchTo: { freightId, view: { parcelId: asked.view.parcelId, outcome: 'no', why } } }));
          await refresh();
          return;
        }
        const done = narrow<CalledOffView>(r.data);
        setState((s) => ({ ...s, switchTo: null }));
        pushToast({ tone: 'ok', icon: 'repeat', title: t('vendor.callOff.doneBack', { shop: done.backTo ?? '' }), detail: t('vendor.callOff.doneBackDetail', { id: done.returnParcelId ?? '', amount: money(done.amount, done.currency) }) });
        await refresh();
      });
    },
    [client, creds, run, pushToast, refresh],
  );

  /** Export the WHOLE current-filter result set (every page) as a CSV download — the server renders it
   *  (owner-scoped, with the same columns + formula-injection guard as the multi-select export). */
  const exportOrders = useCallback(async () => {
    if (!client || !creds) return;
    await run('export', async () => {
      const q = stateRef.current.orderQuery;
      const r = await client.api.exportOrders(creds.vendorId, {
        q: q.q || undefined,
        status: q.status || undefined,
        pudo: q.pudo || undefined,
        from: q.from || undefined,
        to: q.to || undefined,
        paid: q.paid || undefined,
        sort: q.sort,
      });
      if (r.error) return fail(r.error);
      triggerDownload('shipments.csv', narrow<string>(r.data));
      pushToast({ tone: 'ok', icon: 'check', title: t('vendor.toast.shipmentsExported'), detail: t('vendor.toast.shipmentsExportedDetail') });
    });
  }, [client, creds, run, fail, pushToast]);

  /** Export the WHOLE current-filter bookkeeping set (every page) as a CSV download — the server renders it. */
  const exportLedger = useCallback(async () => {
    if (!client || !creds) return;
    await run('export-ledger', async () => {
      const q = stateRef.current.ledgerQuery;
      const r = await client.api.ledgerExport(creds.vendorId, {
        q: q.q || undefined,
        type: q.type || undefined,
        direction: q.direction || undefined,
        from: q.from || undefined,
        to: q.to || undefined,
        sort: q.sort,
      });
      if (r.error) return fail(r.error);
      triggerDownload('bookkeeping.csv', narrow<string>(r.data));
      pushToast({ tone: 'ok', icon: 'check', title: t('vendor.toast.booksExported'), detail: t('vendor.toast.booksExportedDetail') });
    });
  }, [client, creds, run, fail, pushToast]);

  /* ----------------------------------------------------------------- store */

  const savePolicy = useCallback(
    async (patch: { mode: 'full' | 'capped'; freeOverSubtotal: number; buyerContributionCap: number; maxTransportSpend?: number; insurer?: { name: string; email: string } | null; returnsPaidBy?: 'vendor' | 'buyer'; returnWindowDays?: number }) => {
      if (!client || !creds) return;
      await run('policy', async () => {
        const r = await client.api.update(creds.vendorId, { shippingPolicy: patch });
        if (r.error) return fail(r.error);
        pushToast({ tone: 'ok', icon: 'check', title: t('vendor.toast.policySaved') });
        await refresh();
      });
    },
    [client, creds, run, fail, pushToast, refresh],
  );

  /** The owner invites a developer; they are emailed a link. Returns why it did not go, or nothing. */
  const inviteDeveloper = useCallback(
    async (name: string, email: string): Promise<boolean> => {
      if (!client || !creds) return false;
      let ok = false;
      await run('dev-invite', async () => {
        const r = await client.api.inviteDeveloper(creds.vendorId, { name: name.trim(), email: email.trim() });
        if (r.error) return fail(r.error);
        ok = true;
        pushToast({ tone: 'ok', icon: 'mail', title: t('vendor.dev.sentToast', { email: email.trim() }) });
        await loadConnect();
      });
      return ok;
    },
    [client, creds, run, fail, pushToast, loadConnect, t],
  );

  const removeDeveloper = useCallback(
    async (devId: string) => {
      if (!client || !creds) return;
      await run(`dev-remove:${devId}`, async () => {
        const r = await client.api.removeDeveloper(creds.vendorId, devId);
        if (r.error) return fail(r.error);
        await loadConnect();
      });
    },
    [client, creds, run, fail, loadConnect],
  );

  /** 2026-11-15 — whether the collection code is emailed to buyers who give an email and a name (plan R3). */
  const setEmailCode = useCallback(
    async (on: boolean) => {
      if (!client || !creds) return;
      await run('email-code', async () => {
        const r = await client.api.update(creds.vendorId, { emailCodeToBuyers: on });
        if (r.error) return fail(r.error);
        pushToast({ tone: 'ok', icon: 'check', title: t(on ? 'vendor.toast.emailCodeOn' : 'vendor.toast.emailCodeOff') });
        await refresh();
      });
    },
    [client, creds, run, fail, pushToast, refresh],
  );

  /** CV5 — whether our ready_for_pickup callback carries the buyer's collection code. */
  const setCallbackCode = useCallback(
    async (on: boolean) => {
      if (!client || !creds) return;
      await run('callback-code', async () => {
        const r = await client.api.update(creds.vendorId, { callbackCarriesCode: on });
        if (r.error) return fail(r.error);
        pushToast({ tone: 'ok', icon: 'check', title: t(on ? 'vendor.toast.callbackCodeOn' : 'vendor.toast.callbackCodeOff') });
        await refresh();
      });
    },
    [client, creds, run, fail, pushToast, refresh],
  );

  const saveCallback = useCallback(
    async (callbackUrl: string) => {
      if (!client || !creds) return;
      await run('callback', async () => {
        const r = await client.api.update(creds.vendorId, { callbackUrl });
        if (r.error) return fail(r.error);
        pushToast({ tone: 'ok', icon: 'check', title: callbackUrl ? t('vendor.toast.callbackSaved') : t('vendor.toast.callbackRemoved') });
        await refresh();
      });
    },
    [client, creds, run, fail, pushToast, refresh],
  );

  /**
   * A message to the store's own system SENT AGAIN, or a test sent — and what became of it, said at once (the server answers
   * once the first try is made). Arrived, or not and why: a store that pressed a button deserves to know which.
   */
  const sendCallback = useCallback(
    async (callbackId?: string) => {
      if (!client || !creds) return;
      await run(callbackId ? `callback-resend:${callbackId}` : 'callback-test', async () => {
        const r = callbackId ? await client.api.resendCallback(creds.vendorId, callbackId) : await client.api.testCallback(creds.vendorId);
        if (r.error) return fail(r.error);
        const sent = r.data as unknown as CallbackRow;
        pushToast(
          sent.state === 'delivered'
            ? { tone: 'ok', icon: 'check', title: t('vendor.toast.callbackArrived') }
            : { tone: 'warn', icon: 'warning', title: t('vendor.toast.callbackNotArrived'), ...(sent.lastError ? { detail: sent.lastError } : {}) },
        );
        // The list it was pressed from is the store screen's: read again, so it says what became of it.
        await loadStore();
      });
    },
    [client, creds, run, fail, pushToast, loadStore, t],
  );

  /**
   * Mint a key and put the secret on screen — once.
   *
   * It is held in state rather than pushed through a toast because the merchant has to be able to READ it,
   * select it and copy it before it is gone, and a toast that disappears on a timer is exactly the wrong
   * container for the only copy of a credential.
   */
  const issueApiKey = useCallback(
    async (kind: 'publishable' | 'secret', mode: 'test' | 'live', label: string) => {
      if (!client || !creds) return;
      await run('issue-key', async () => {
        const r = await client.api.issueApiKey(creds.vendorId, { kind, mode, label: label.trim() || undefined });
        if (r.error) return fail(r.error);
        setState((s) => ({ ...s, issuedKey: narrow<IssuedKey>(r.data) ?? null }));
        await loadStore();
      });
    },
    [client, creds, run, fail, loadStore],
  );

  /**
   * Replace the store's signing secret. Being signed in is not enough: the second proof is the account's PASSWORD —
   * so a store that has LOST its secret can still replace it — or, for a store with no account yet, the current
   * secret. The new secret is returned for the screen to show ONCE and is kept nowhere on this device; every sign-in
   * the store had is ended by the server, and the answer carries a fresh one for this device.
   *
   * A REFUSAL IS ANSWERED TO THE SHEET IT WAS TYPED IN — a wrong password said on the screen behind an open sheet is
   * said to nobody. Only a sign-in that has really ended goes the shell's way, to the sign-in screen.
   */
  const rotateSecret = useCallback(
    async (proof: string): Promise<{ secret: string | null; error: SbgError | null }> => {
      if (!client || !creds) return { secret: null, error: null };
      let secret: string | null = null;
      let error: SbgError | null = null;
      await run('rotate-secret', async () => {
        const withAccount = stateRef.current.vendor?.hasAccount === true;
        const r = await client.client.sbg.request((c) => c.POST('/v1/sbg/vendors/{id}/secret/rotate', { params: { path: { id: creds.vendorId } }, body: withAccount ? { password: proof } : { secret: proof } }));
        if (r.error) {
          if (isSignInRequired(r.error)) return fail(r.error);
          error = r.error;
          return;
        }
        const data = r.data as unknown as { secret: string; secretRotatedAt?: string; token: { access_token: string; expires_in?: number } };
        await client.client.seed({ access_token: data.token.access_token, expires_in: data.token.expires_in ?? 3600 });
        // The card says when the secret was last changed: now.
        setState((s) => ({ ...s, vendor: s.vendor ? { ...s.vendor, secretRotatedAt: data.secretRotatedAt ?? s.vendor.secretRotatedAt } : s.vendor }));
        secret = data.secret;
      });
      return { secret, error };
    },
    [client, creds, run, fail],
  );

  /** Forget the one-time secret. Nothing to undo — it was never stored on our side either. */
  const dismissIssuedKey = useCallback(() => setState((s) => ({ ...s, issuedKey: null })), []);

  const revokeApiKey = useCallback(
    async (keyId: string) => {
      if (!client || !creds) return;
      await run('revoke-key', async () => {
        const r = await client.api.revokeApiKey(creds.vendorId, keyId);
        if (r.error) return fail(r.error);
        pushToast({ tone: 'ok', icon: 'check', title: t('vendor.toast.keyRevoked') });
        await loadStore();
      });
    },
    [client, creds, run, fail, pushToast, loadStore],
  );

  /**
   * Round 30 — THE PHOTO OF WHAT IS IN THE BOX, kept for real (the user: "A store's content photo, really kept"). It
   * used to be the file's name and nothing more, so a damage claim on a store's parcel had no "before" to show. Now it is
   * downscaled, its location data stripped, and uploaded as the store's own: the order names the id we hold.
   */
  const uploadContentPhoto = useCallback(
    async (file: File): Promise<Uploaded> => storePhoto('content', file),
    [storePhoto],
  );

  /** A photo the store holds, for the order that shows it: its bytes, fetched with the store's own sign-in. */
  const loadMedia = useCallback(
    async (mediaId: string) => (client ? client.api.mediaBlob(mediaId, 'thumb') : { data: null, error: 'offline' }) as Promise<{ data: Blob | null; error: unknown }>,
    [client],
  );

  /**
   * Round 29 — the store's GS1 prefix and the disputes it is in, bound to the store signed in. The card keeps its own
   * form; a prefix saved or given up reloads the store, whose record says it.
   */
  const gs1 = useMemo<StoreGs1Api | null>(() => {
    if (!client || !creds) return null;
    const id = creds.vendorId;
    const api = client.api;
    const settled = async (r: Promise<{ error: SbgError | null }>) => {
      const { error } = await r;
      if (!error) await refresh();
      return { error };
    };
    return {
      set: (companyPrefix, extensionDigit) => settled(api.setGs1(id, companyPrefix, extensionDigit)),
      clear: () => settled(api.clearGs1(id)),
      disputes: async () => {
        const r = await api.gs1Disputes(id);
        return r.error ? null : (narrow<{ items?: Gs1DisputeView[] }>(r.data)?.items ?? []);
      },
      open: (body) => api.openGs1Dispute(id, body),
      sendLicence: (disputeId, licenceRef) => api.sendGs1Licence(id, disputeId, licenceRef),
      withdraw: (disputeId) => api.withdrawGs1Dispute(id, disputeId),
      licencePhoto: (file) => storePhoto('gs1_licence', file),
    };
  }, [client, creds, refresh, storePhoto]);

  /**
   * 2026-11-05 — the store's one answer to what its receivers said, bound to the store signed in. The card reads its record
   * again after each, from the public door a buyer's page reads, so it shows what a buyer now sees.
   */
  const storeReply = useMemo(() => {
    if (!client || !creds) return null;
    const id = creds.vendorId;
    return {
      set: async (kind: StoreReplyKind, text?: string) => (await client.api.setStoreReply(id, kind, text)).error,
      clear: async () => (await client.api.clearStoreReply(id)).error,
    };
  }, [client, creds]);

  /** Round 40 — the store's own phones and browsers, in Settings: read and forgotten as a shop's are. */
  /** 2026-11-03 — "Your SeeBuyGet apps" in the picture menu: the shop or the hub this email signs in to, opened here. */
  const myApps = useMemo(() => (client ? myAppsApi((path) => client.client.sbg.request((raw) => raw.GET(path as never) as never), (path, body) => client.client.sbg.request((raw) => raw.POST(path as never, { body } as never) as never), readEmail, 'store') : undefined), [client]);

  const storeDevices = useMemo(
    () => (client ? shopDevicesApi((path, body) => client.client.sbg.request((raw) => raw.POST(path as never, { body } as never) as never), readEmail, 'store') : undefined),
    [client],
  );

  return {
    state,
    // The raw client, for the shared account menu — the account is the PERSON, so the surface behind it
    // is the same one every other app talks to and this app holds no opinion about it.
    sbg: client?.client.sbg ?? null,
    /** The paper being shown in the slide-up: its papers abroad, an order's label. */
    paper,
    actions: {
      refresh,
      /** CV1 — the conversations API for this store (null until signed in). */
      chatApi: client?.conversations ?? null,
      /** The Web Push controls — a store is run by a person, and they wait on a payment like anybody else. */
      notifications: client?.notifications ?? null,
      /** Reading B — the hubs it may hand its parcels in at, and its arrivals there. */
      hubs: client?.hubs ?? null,
      gs1,
      storeReply,
      uploadContentPhoto,
      loadMedia,
      issueApiKey,
      dismissIssuedKey,
      rotateSecret,
      revokeApiKey,
      queryOrders,
      queryLedger,
      exportLedger,
      signIn,
      confirmDevice,
      devicePaired,
      computerConnected,
      giveDevicePhone,
      cancelDeviceAsk,
      storeDevices,
      myApps,
      signInWithSecret,
      setUpAccount,
      adoptToken,
      forgot,
      reset,
      readEmail,
      signOut,
      go,
      startMint,
      resumeMint,
      setForm,
      printPapers,
      monthlyInvoices,
      monthlyInvoicePage,
      statementPage,
      classify,
      toStep,
      pickDest,
      findPlace,
      pickOrigin,
      submitMint,
      settleOrder,
      printOrderLabel,
      thermalOrderLabel,
      topUp,
      keepReceipts,
      saveLocation,
      saveAddress,
      openOrder,
      answerWeight,
      closeOrder,
      askCallOff,
      cancelCallOff,
      confirmCallOff,
      startMove,
      askMove,
      cancelMove,
      confirmMove,
      raiseMaxSpend,
      askSwitch,
      cancelSwitch,
      confirmSwitch,
      exportOrders,
      savePolicy,
      answerReturn,
      decideRefusal,
      geocodePlace,
      saveCallback,
      sendCallback,
      setCallbackCode,
      setEmailCode,
      loadActivity,
      requestDeveloperLink,
      inviteDeveloper,
      removeDeveloper,
      loadPoints,
      loadDock,
      dockBagSticker,
      enableDock,
      saveDockRoom,
      disableDock,
      openDockBag,
      fillDockBag,
      sendDockAnotherWay,
      sealDockBag,
      uploadSealPhoto,
      pushToast,
      dismissToast,
    },
  };
}

export type VendorActions = ReturnType<typeof useVendorApp>['actions'];
