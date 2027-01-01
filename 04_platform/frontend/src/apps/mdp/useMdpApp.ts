import { pathDone } from '../../shared/steps';
import { useSignInAgain } from '../../shared/signInAgain';
import type { CodeWay } from '../../shared/account/CodeWays';
import { unsentPapersOf } from '../../shared/papers';
import { stickerProof, stickerScanned } from '../../shared/sticker';
import { paperForUpload } from '../../shared/media';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { isSignInRequired, narrow, saidError, sbgConfirmDevice, sbgDevicePhone, sbgForgot, sbgLogin, sbgReset, signInEnded, type SbgError } from '../../lib/sbg';
import { deviceAskOf, saveShopDeviceKey, shopDeviceKey, shopDevicesApi, type DeviceAsk } from '../../shared/account/shopDevice';
import { myAppsApi, readHandOver, takeHandOverFromAddress } from '../../shared/account/myApps';
import type { LoginView } from '../../lib/sbg/appclient';
import type { Paired } from '../../shared/account/pairing';
import type { ComputerSignedIn } from '../../shared/account/computers';
import type { IconName } from '../../shared/ui/Icon';
import { signal } from '../../shared/feedback';
import { drainNow, onOutboxSent, outboxItems, setOutboxActor, waitForSignalOn } from '../../shared/outbox';
import { t } from '../../shared/i18n';
import { clearDid, createMdpClient, tabSignIn, mdpConfig, purgeMdpTokens, readDid, readEmail, saveDid, saveEmail, type MdpClient } from './api';
import { followTheFingerprint, forgetSignIn, keptSignIn, noteSignInEnds, unlockOnThisPhone } from './keptSignIn';
import { accountUnlockId } from '../../shared/account/unlock';
import { addToQueue, dropFromQueue, findMyHub, floorOpen, loadableBags, money, unsortedAt } from './logic';
import { onIt, replaceArrival, unitsLine, type HubArrival, type HubArrivalScan, type HubArrivalsView, type HubBulk } from './arrivals';
import { downscaleImage } from '../../shared/media';
import { uploadFailureSentence } from '../../shared/ui/ErrorNote';
import type { Uploaded } from '../../shared/upload';
import { downloadZpl } from '../../shared/download';
import { labelGot, usePaper } from '../../shared/ui/PaperSheet';
import { holdPhoto } from '../../shared/heldPhotos';
import { errorSentence, type BadgeIdCheck, type BadgeRead } from '../../shared/ui';
import { sealTries, type SealTries, type UnitHold } from '../../shared/tamper';
import type { DropView, HubFloorView, HubHandover, LoadView, MdpView, NewToteView, ParcelRow, RatesView, SortView, ToteView } from './types';
import type { HubLoadOutView } from './outOnTime';
import { clearStaff, readStaff, saveStaff, type StaffAtCounter, type StaffSession } from '../agent/staff';
import { peopleApi } from '../agent/people';
import { openLive, type LiveState } from '../../shared/live';
import { forgetForms } from '../../shared/keptForm';
import { tellScreens } from '../../shared/useLiveTick';
import { forThisHub, gatherLive, readWhoAgain, roleNow, type HubMe } from './hubLive';
import { comingFromTable, floorQueueOf, isKeptFloorStep, keepHubView, keepMoves, keepTable, moveOfDrop, moveOfSort, movesFromServer, readHubView, readMoves, readTable, receivedFromTable, sortFromTable, tableIsStale, withMove, type KeptMove, type SortTable } from './keptSort';

/** Where this device keeps who is working the hub's floor: the tab's, like the session. */
export const HUB_STAFF_KEY = 'glos-mdp-staff';

export type Screen = 'home' | 'drop' | 'sort' | 'load' | 'newtote' | 'rates' | 'arrivals' | 'arrival' | 'settings' | 'attention' | 'print';
export type Phase = 'boot' | 'signin' | 'locked' | 'ready' | 'outdated';

export interface Toast {
  id: number;
  tone: 'ok' | 'info' | 'warn' | 'danger';
  icon?: IconName;
  title: string;
  detail?: string;
}

export interface MdpState {
  phase: Phase;
  screen: Screen;
  hub: MdpView | null;
  totes: ToteView[];
  inbound: ParcelRow[];
  /** Sticker ids waiting to be sorted, in pile order. */
  queue: string[];
  /** The last sort instruction — the big PLACE IN BAG panel. */
  last: SortView | null;
  /** The last registered tote — shown for print + laminate. */
  lastTote: NewToteView | null;
  rates: RatesView | null;
  ratesState: 'idle' | 'loading' | 'ready' | 'error';
  error: SbgError | null;
  toasts: Toast[];
  busy: string | null;
  /** Round 40 — the password was right on a phone or browser new to the hub: a code went to its number (or it gives one first). */
  deviceAsk: (DeviceAsk & { email: string }) | null;
  refreshing: boolean;
  stale: boolean;
  /** dropCode: the bag's tag as scanned (`<number>:<secret>`, the secret never shown) or its number typed; dropCheck: the
   *  check code under its QR code, typed with the number (2026-12-03). */
  form: { dropCode: string; dropCheck: string; sortId: string; loadCode: string; badge: string; arrivalCode: string };
  /** Reading B — whether this hub takes stores' parcels in bulk, and what is coming to it. Null until read. */
  arrivals: HubArrivalsView | null;
  /** The arrival open on the floor. */
  arrivalId: string | null;
  /** The last parcel scanned in off it: which, where it goes, and whether it had been scanned in before. */
  arrivalScan: { arrivalId: string; parcelId: string; destination: string; already: boolean } | null;
  /** Round 35 — a parcel found cut or opened, being reported: which, its photograph, what is seen. `null` when closed. */
  tamper: { parcelId: string; photoRef: string; note: string } | null;
  /** Round 36 — the bag scanned to drop, looked at before it is opened: how it was closed, held; a seal read that did not match. */
  drop: { bag?: { closedWith?: 'seal' | 'photo'; held?: UnitHold; fromCountry?: string } | null; mismatch?: string; tries?: SealTries; offPlan?: Array<{ parcelId: string; planned: string }>; kept?: boolean };
  /** One of the hub's people working its floor on this device, under their own name; null for the hub's own sign-in. */
  staff: StaffAtCounter | null;
  /** 2026-10-27 — an old label scanned of a parcel its store called off here: which new label goes over it. */
  relabel: { oldId: string; newId: string } | null;
  /** 2026-10-27 — the boxes called off here going to their store's door, kept aside for that load's driver. */
  handovers: HubHandover[];
  /** …and the one whose old label was just scanned at the sort. */
  aside: { parcelId: string; loadCode: string } | null;
  /** 2026-12-08 — scans waiting their turn to be sorted, after the one being sent (hub plan part 1). */
  sortWaiting: number;
  /** 2026-12-08 — the sign-in kept on this phone, locked until its fingerprint, face or PIN opens it (hub plan part 2, D3). */
  locked: { name: string } | null;
  /** 2026-12-08 — when the sort table kept on this phone was read (hub plan part 2); null where none is kept. */
  tableAt: string | null;
  /** 2026-12-08 — the moves the server asked of steps kept with no signal, listed until each is done (hub plan part 2). */
  moves: KeptMove[];
  /** 2026-12-08 — a sort waiting for the tag of the bag its parcel went in (hub plan part 4, D5): the next scan is that bag. */
  putAsk: { parcelId: string; toteCode: string; bay?: string } | null;
  /** 2026-12-08 — the bags loaded onto the vehicle whose pass is kept in the form, since its pass was scanned (hub plan part 5). */
  loaded: LoadedBag[];
  /** …and the load-out list just finished of them, shown to print; null until one is. */
  loadOut: HubLoadOutView | null;
  /** 2026-12-09 — the hub's live view (weakness A): open, coming back after a drop, or off. Its screens read slowly while it is open. */
  live: LiveState;
  /**
   * 2026-12-09 — A SHARED PHONE LEFT ALONE (the owner's answer H7): the person on it was signed out after 30 minutes with no tap, and
   * the phone asks who is working, onto this hub only. Nothing of theirs is kept on the screen; null otherwise.
   */
  whoIsWorking: { hubDid: string } | null;
}

/** 2026-12-08 — a bag loaded onto the vehicle being loaded: its number, where it goes, how many parcels went with it. */
export interface LoadedBag {
  code: string;
  dest?: string;
  parcels: number;
}

/** How many of the parcels standing at a hub one read of its floor brings (all of a thin or a standard hub's). */
const FLOOR_PAGE = 1000;
/** After a sort, the floor is read again once the scanning pauses this long: a run of scans costs one read. */
const FLOOR_AFTER_MS = 2500;

const EMPTY_FORM = { dropCode: '', dropCheck: '', sortId: '', loadCode: '', badge: '', arrivalCode: '' };

/** 2026-12-03 — the bag's number out of what is in the drop box (scanned with its secret, or typed). */
const dropNumber = (box: string): string => stickerScanned(box).code.toUpperCase();

const INITIAL: MdpState = {
  phase: 'boot',
  screen: 'home',
  hub: null,
  totes: [],
  inbound: [],
  queue: [],
  last: null,
  lastTote: null,
  rates: null,
  ratesState: 'idle',
  error: null,
  toasts: [],
  busy: null,
  deviceAsk: null,
  refreshing: false,
  stale: false,
  form: { ...EMPTY_FORM },
  arrivals: null,
  arrivalId: null,
  arrivalScan: null,
  tamper: null,
  staff: null,
  drop: {},
  relabel: null,
  handovers: [],
  aside: null,
  sortWaiting: 0,
  tableAt: null,
  moves: [],
  locked: null,
  putAsk: null,
  loaded: [],
  loadOut: null,
  live: 'off',
  whoIsWorking: null,
};

const isOffline = (e: SbgError) => e.code === 'NETWORK' || e.code === 'OFFLINE' || e.code === 'TIMEOUT';

export function phaseAfterFailure(phase: Phase, code: string): Phase {
  if (code === 'CLIENT_OUTDATED') return 'outdated';
  return phase === 'boot' ? 'ready' : phase;
}

function buzz(): void {
  try {
    navigator.vibrate?.(120);
  } catch {
    /* unsupported */
  }
}

/**
 * `makeClient` is how the hook reaches the server: the real client in the app, a stand-in in the tests that run the hook
 * whole (mdp/hookHarness.ts, 2026-12-05, as the Shop app's of 2026-12-03). The only seam; nothing else about the app changes
 * for a test.
 */
export function useMdpApp(makeClient: (did: string) => MdpClient = createMdpClient) {
  const [state, setState] = useState<MdpState>(INITIAL);
  const [did, setDid] = useState<string | null>(null);
  // 2026-12-08 — a new sign-in on the same hub (a person switched in by PIN, hub plan part 7) is a new client: never the last
  // person's, whose token it may still hold.
  const [signedInAs, setSignedInAs] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const client = useMemo(() => (did ? makeClient(did) : null), [did, makeClient, signedInAs]);
  // 2026-11-02 — a new label opens in the slide-up, on its page as it will print, never in the browser (the owner: "the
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

  const fail = useCallback((error: SbgError) => {
    if (isSignInRequired(error)) {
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
  // 2026-12-08 — parcels sorted on this phone: a floor read that left before a sort landed does not queue them again.
  const sortedHere = useRef(new Set<string>());

  /**
   * Boot/refresh: mdps → my hub by DID → (totes, inbound parcels). The queue is SEEDED
   * from unsorted parcels but never shrunk here — a drop's emptied list may be ahead of
   * the parcel index, and losing queued stickers mid-shift wastes floor time.
   */
  const refresh = useCallback(async () => {
    if (!client || !did) return;
    const epoch = ++refreshEpoch.current;
    const superseded = () => epoch !== refreshEpoch.current;

    refreshesRunning.current += 1;
    setState((s) => ({ ...s, refreshing: true }));
    try {
      const hubsR = await client.api.mdps();
      if (superseded()) return;
      if (hubsR.error) {
        // 2026-12-08 — no signal: the hub as last read on this phone, its floor worked from the kept sort table (hub plan part 2).
        const keptHub = isOffline(hubsR.error) ? readHubView<MdpView>(did) : null;
        if (keptHub) {
          const kept = readTable(keptHub.mdpId);
          table.current = kept;
          setState((s) => ({ ...s, phase: 'ready', hub: s.hub ?? keptHub, stale: true, refreshing: false, tableAt: kept?.at ?? null, moves: readMoves(keptHub.mdpId), queue: addToQueue(s.queue, floorQueueOf(kept).filter((id) => !sortedHere.current.has(id))) }));
          return;
        }
        fail(hubsR.error);
        return;
      }
      const hub = findMyHub(narrow<MdpView[]>(hubsR.data), did);
      if (!hub) {
        // The account exists (the token minted) but no hub carries this DID — a data
        // problem, not an identity one. Say so and keep the retry; never erase the sign-in.
        // The sentence is the line (2026-12-08): it said "We could not find that. Check the code." to a hub that typed none.
        fail({ ...saidError(t('mdp.toast.hubNotFoundDetail')), retryable: true });
        return;
      }
      keepHubView(did, hub);
      // 2026-12-08 — the sign-in kept on this phone, or forgotten, as the hub's fingerprint here is on or off (D3).
      keepOnPhone(did);

      const [floorR, arrivalsR, handoversR, movesR] = await Promise.all([
        // 2026-12-08 — the floor in one read (hub plan part 1): what waits to be sorted, what stands here, its bags. It read the
        // bags, and every parcel at a hub on the network to keep this hub's.
        client.api.floor(hub.mdpId, { limit: FLOOR_PAGE }),
        // Reading B — what stores bring in bulk. Read where the floor is open: a hub not yet approved takes nothing in.
        floorOpen(hub) ? client.api.arrivals(hub.mdpId) : Promise.resolve(null),
        // Boxes called off here going to their store's door, kept aside for their driver (2026-10-27).
        client.api.handovers(hub.mdpId),
        // 2026-12-08 — the moves owed on its floor, the same on every phone of the hub (hub plan part 2).
        client.api.moves(hub.mdpId),
      ]);
      if (superseded()) return;
      if (floorR.error) {
        setState((s) => ({ ...s, hub, phase: 'ready' }));
        fail(floorR.error);
        return;
      }
      const floor = narrow<HubFloorView>(floorR.data);
      const totes: ToteView[] = floor?.bags ?? [];
      const inbound: ParcelRow[] = (floor?.parcels ?? []).filter((p) => p.atMdpId === hub.mdpId);
      // The server's list is the hub's: made on another phone, or done there, it says so here. Unread, the phone's own stands.
      const owedNow = movesR && !movesR.error ? movesFromServer(movesR.data) : null;

      setState((s) => ({
        ...s,
        phase: 'ready',
        hub,
        totes,
        inbound,
        arrivals: arrivalsR && !arrivalsR.error ? (narrow<HubArrivalsView>(arrivalsR.data) ?? s.arrivals) : s.arrivals,
        handovers: handoversR.error ? s.handovers : (narrow<HubHandover[]>(handoversR.data) ?? []),
        queue: addToQueue(s.queue, (floor?.queue ?? unsortedAt(inbound, hub.mdpId).map((p) => p.parcelId)).filter((id) => !sortedHere.current.has(id))),
        error: null,
        stale: false,
        refreshing: false,
        moves: owedNow ?? (s.hub?.mdpId === hub.mdpId ? s.moves : readMoves(hub.mdpId)),
      }));
      if (owedNow) keepMoves(hub.mdpId, owedNow);
      // 2026-12-08 — the sort table, kept for when the signal goes (hub plan part 2).
      void loadTableRef.current(hub, true);

      // What is coming in, soft-failing — said where it is being looked at.
      if (arrivalsR?.error && (stateRef.current.screen === 'arrivals' || stateRef.current.screen === 'arrival')) fail(arrivalsR.error);
    } finally {
      refreshesRunning.current -= 1;
    }
  }, [client, did, fail]);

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
      if (s.phase === 'signin' || s.phase === 'locked' || s.phase === 'outdated') return;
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

  /**
   * 2026-12-08 — AFTER A STEP ON THE FLOOR, THE FLOOR READ AGAIN ONCE (hub plan part 1): not the hub list, what is coming in and
   * the boxes kept aside, which the step did not change. It read all five after every scan, drop and bag closed.
   */
  const refreshFloor = useCallback(async () => {
    const hub = stateRef.current.hub;
    if (!client || !hub) return;
    const r = await client.api.floor(hub.mdpId, { limit: FLOOR_PAGE });
    if (r.error) {
      if (isOffline(r.error)) setState((s) => ({ ...s, stale: true }));
      return;
    }
    const floor = narrow<HubFloorView>(r.data);
    if (!floor || stateRef.current.hub?.mdpId !== hub.mdpId) return;
    setState((s) => ({
      ...s,
      totes: floor.bags ?? [],
      inbound: (floor.parcels ?? []).filter((p) => p.atMdpId === hub.mdpId),
      queue: addToQueue(s.queue, (floor.queue ?? []).filter((id) => !sortedHere.current.has(id))),
      stale: false,
    }));
  }, [client]);

  /** …and after a sort, once the scanning pauses: a run of scans costs one read. */
  const floorTimer = useRef<number | null>(null);
  const floorSoon = useCallback(() => {
    if (floorTimer.current) window.clearTimeout(floorTimer.current);
    floorTimer.current = window.setTimeout(() => {
      floorTimer.current = null;
      void refreshFloor();
    }, FLOOR_AFTER_MS);
  }, [refreshFloor]);
  useEffect(() => () => {
    if (floorTimer.current) window.clearTimeout(floorTimer.current);
  }, []);

  /**
   * 2026-12-08 — THE SORT TABLE KEPT ON THIS PHONE (hub plan part 2; the owner, D2: "Yes, thin + standard"): read with signal —
   * at each full read, and when Sort or Drop opens and the kept one is old — and answered from with none. Not read again while
   * sorts kept from it wait to be sent: the server does not know them yet, and the bags it says would forget them.
   */
  const table = useRef<SortTable | null>(null);
  const loadTable = useCallback(async (hub: MdpView, force = false) => {
    if (!client || !floorOpen(hub)) return;
    if (table.current?.mdpId !== hub.mdpId) table.current = readTable(hub.mdpId);
    if (!force && !tableIsStale(table.current)) return;
    if (outboxItems().some((i) => isKeptFloorStep(i.path, hub.mdpId))) return;
    const r = await client.api.sortTable(hub.mdpId);
    if (r.error) return; // with no signal the kept one serves; the Sort screen says when it was read
    const read = narrow<SortTable>(r.data);
    if (!read || read.mdpId !== hub.mdpId) return;
    // Kept under its own hub; the one being answered from, and its time shown, only while that hub is the one open.
    keepTable(read);
    setState((s) => {
      if (s.hub?.mdpId !== hub.mdpId) return s;
      table.current = read;
      return { ...s, tableAt: read.at };
    });
  }, [client]);
  const loadTableRef = useRef(loadTable);
  useEffect(() => {
    loadTableRef.current = loadTable;
  }, [loadTable]);

  /**
   * 2026-12-08 — WHAT THE SERVER ASKS OF A STEP KEPT WITH NO SIGNAL, as it arrives (hub plan part 2): a parcel to move to
   * another bag, to put in its bag or on the counter's shelf, or to take out and set aside; a bag held for its seal. Listed on
   * the Sort screen, and kept on the phone, until the person taps "Done".
   */
  const hubId = state.hub?.mdpId;
  const movesToldAt = useRef(0);
  useEffect(() => {
    if (!hubId) return;
    const stop = onOutboxSent((item, answer) => {
      if (!isKeptFloorStep(item.path, hubId)) return;
      const body = item.body as { parcelId?: string } | undefined;
      const move = item.path.endsWith('/sort') ? moveOfSort(answer, body?.parcelId ?? '') : moveOfDrop(answer);
      floorSoon();
      if (!move) return;
      setState((s) => {
        const moves = withMove(s.moves, move);
        keepMoves(hubId, moves);
        return { ...s, moves };
      });
      if (move.kind === 'held') signal('error');
      // Told once for a run of answers, not once for each.
      if (Date.now() - movesToldAt.current < 6000) return;
      movesToldAt.current = Date.now();
      pushToast({ tone: 'warn', icon: 'bag', title: t('mdp.kept.movesNew'), detail: t('mdp.kept.movesNewDetail') });
    });
    return () => {
      stop();
    };
  }, [hubId, floorSoon, pushToast]);

  /** A move made: off the list, here and on the phone — and on the server, so off every phone of the hub (kept with no signal). */
  const moveDone = useCallback((id: string) => {
    const mdpId = stateRef.current.hub?.mdpId;
    if (!mdpId) return;
    // An id the server gave (every move since 2026-12-08); one an older app made up on the phone is the phone's alone.
    if (id.startsWith('mv_')) void client?.api.moveDone(mdpId, id);
    setState((s) => {
      const moves = s.moves.filter((m) => m.id !== id);
      keepMoves(mdpId, moves);
      return { ...s, moves };
    });
  }, [client]);

  /* ------------------------------------------------------------- identity */

  useEffect(() => {
    // Opened from another app's "Your SeeBuyGet apps": the hand-over signs in (below), not the hub kept from before.
    if (readHandOver(globalThis.location?.hash)) return;
    const stored = readDid();
    // 2026-12-08 — the browser was closed since: a sign-in kept on this confirmed phone opens by its fingerprint, face or PIN
    // (hub plan part 2, D3), with or without signal.
    const kept = stored && !tabSignIn(stored) ? keptSignIn(stored) : null;
    if (stored && kept) setState((s) => ({ ...s, phase: 'locked', locked: { name: kept.email } }));
    else if (stored) setDid(stored);
    else setState((s) => ({ ...s, phase: 'signin' }));
  }, []);

  // WHO IS SIGNED IN ON THIS PHONE, for the outbox (hub plan part 0, 2026-12-08): an act kept here without a signal goes under
  // the sign-in that made it — the hub's own, or one of its people's — never under whoever is signed in when the signal is back.
  // The Shop app has done this since its people signed in by name; the Hub app never said who, so a kept act went as nobody's.
  const staffKey = state.staff?.memberId;
  const staffName = state.staff?.name;
  useEffect(() => {
    setOutboxActor(did ? (staffKey ? { key: `staff:${did}:${staffKey}`, name: staffName ?? '' } : { key: `hub:${did}`, name: t('mdp.outbox.owner') }) : null);
  }, [did, staffKey, staffName]);

  useEffect(() => {
    if (did) purgeMdpTokens(did);
    // Who is on the floor on this device: the session here is theirs, under their name — or the hub's own.
    setState((s) => ({ ...s, staff: readStaff(did, HUB_STAFF_KEY) }));
    if (client && did) void refresh();
  }, [client, did, refresh]);

  const signIn = useCallback(async (email: string, password: string) => {
    const mail = email.trim().toLowerCase();
    if (!mail || !password) return;
    setState((s) => ({ ...s, busy: 'signin', error: null }));
    // Round 40 — a hub's sign-in works only on its own phones: this one's key goes with it, when it has one.
    const r = await sbgLogin(mdpConfig(), mail, password, undefined, shopDeviceKey(mail, 'hub'));
    if (r.error) {
      const ask = deviceAskOf(r.error);
      if (ask) return setState((s) => ({ ...s, busy: null, error: null, deviceAsk: { ...ask, email: mail } }));
      setState((s) => ({ ...s, busy: null, error: r.error }));
      return;
    }
    await enter(r.data!, mail);
  }, []);

  /** Round 40 — the code from the hub's number, typed on this phone: it is one of the hub's from now, and signed in. */
  const confirmDevice = useCallback(async (code: string) => {
    const ask = stateRef.current.deviceAsk;
    if (!ask) return;
    setState((s) => ({ ...s, busy: 'signin', error: null }));
    const r = await sbgConfirmDevice(mdpConfig(), ask.challenge, code.trim());
    if (r.error || !r.data) return setState((s) => ({ ...s, busy: null, error: r.error ?? null }));
    saveShopDeviceKey(ask.email, r.data.device, 'hub');
    await enter(r.data, ask.email);
  }, []);

  /** Round 40 — a hub with no number yet gives one: the code goes to it. */
  const giveDevicePhone = useCallback(async (phone: string, via?: CodeWay) => {
    const ask = stateRef.current.deviceAsk;
    if (!ask) return;
    setState((s) => ({ ...s, busy: 'signin', error: null }));
    const r = await sbgDevicePhone(mdpConfig(), ask.challenge, phone, undefined, via);
    if (r.error || !r.data) return setState((s) => ({ ...s, busy: null, error: r.error ?? null }));
    const sent = r.data;
    setState((s) => ({ ...s, busy: null, deviceAsk: s.deviceAsk ? { ...s.deviceAsk, challenge: sent.challenge, sentTo: sent.sentTo, needsPhone: false, ...(sent.code ? { code: sent.code } : {}), ...(sent.via ? { via: sent.via } : {}), ...(sent.ways?.length ? { ways: sent.ways } : {}) } : null }));
  }, []);

  /** 2026-11-03 — linked by a phone the hub already uses (pairing.ts): this phone is the hub's from now, and signed in. */
  const devicePaired = useCallback(async (signedIn: Paired) => {
    const ask = stateRef.current.deviceAsk;
    saveShopDeviceKey(signedIn.email || ask?.email || '', signedIn.device, 'hub');
    await enter(signedIn, signedIn.email || ask?.email || '');
    // `enter` is declared below and never changes (useCallback with no deps): read when the phone is linked, not now.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Back to the email and password: another hub, or another try. */
  const cancelDeviceAsk = useCallback(() => setState((s) => ({ ...s, deviceAsk: null, error: null })), []);

  /**
   * 2026-12-08 — KEPT ON THIS PHONE, OR NOT (hub plan part 2, D3): only the hub's own sign-in, only on a phone confirmed for the
   * hub where its fingerprint or face is on for the hub's account, and only for the sign-in's own hours; on any other, whatever
   * an earlier sign-in kept goes. NEVER one of the hub's people's: the phone's lock opens for anybody whose fingerprint or PIN
   * the phone knows, and a sign-in under a person's name opened by somebody else would undo "each of a hub's people by name".
   */
  function keepOnPhone(hubDid: string) {
    const mail = readEmail();
    followTheFingerprint(hubDid, {
      email: mail,
      token: tabSignIn(hubDid),
      passkeyOn: Boolean(mail && accountUnlockId(mail, shopDeviceKey(mail, 'hub'))),
      asPerson: Boolean(readStaff(hubDid, HUB_STAFF_KEY)),
    });
  }

  /**
   * 2026-12-08 — THE LOCK OPENED (hub plan part 2, D3): the phone's own fingerprint, face or PIN, checked on the phone, with no
   * signal needed; then the kept sign-in is this tab's, and the hub opens as it was. Not opened: the lock stays, said so.
   */
  const unlock = useCallback(async () => {
    const hubDid = readDid();
    const kept = hubDid ? keptSignIn(hubDid) : null;
    const passkey = kept ? accountUnlockId(kept.email, shopDeviceKey(kept.email, 'hub')) : undefined;
    if (!hubDid || !kept || !passkey) {
      forgetSignIn(hubDid);
      return setState((s) => ({ ...s, phase: 'signin', locked: null }));
    }
    setState((s) => ({ ...s, busy: 'unlock', error: null }));
    if (!(await unlockOnThisPhone(passkey))) return setState((s) => ({ ...s, busy: null, error: saidError(t('mdp.lock.notOpened')) }));
    const next = createMdpClient(hubDid);
    await next.client.seed({ access_token: kept.token, expires_in: Math.max(60, Math.floor((kept.until - Date.now()) / 1000)) });
    noteSignInEnds(hubDid, kept.until);
    setState((s) => ({ ...INITIAL, phase: 'boot', toasts: s.toasts }));
    setDid(hubDid);
  }, []);

  /** …or another way in: the sign-in screen, the kept sign-in left as it is until a new one replaces it. */
  const signInInstead = useCallback(() => setState((s) => ({ ...s, phase: 'signin', locked: null, busy: null, error: null })), []);

  /** Signed in: the hub's role checked, everything of another hub's purged, this one's token seeded. */
  const enter = useCallback(async (login: { role: string; did: string; token: { access_token: string; expires_in?: number } }, mail: string) => {
    if (login.role !== 'mdp') {
      setState((s) => ({
        ...s,
        busy: null,
        // The sentence is the line (2026-12-08): the sign-in said only "not allowed", never that it was not a hub's account.
        error: saidError(t('mdp.toast.notHubDetail', { role: login.role })),
      }));
      return;
    }
    purgeMdpTokens(null);
    clearStaff(HUB_STAFF_KEY);
    saveDid(login.did);
    saveEmail(mail);
    const next = createMdpClient(login.did);
    await next.client.seed({ access_token: login.token.access_token, expires_in: login.token.expires_in ?? 3600 });
    noteSignInEnds(login.did, Date.now() + (login.token.expires_in ?? 3600) * 1000);
    keepOnPhone(login.did);
    setState((s) => ({ ...INITIAL, phase: 'boot', toasts: s.toasts }));
    setDid(login.did);
  }, []);

  /** 2026-12-26 — connected from the phone (shared/account/ComputerSignIn.tsx): this computer is signed in, and remembered where its owner said it is theirs. */
  const computerConnected = useCallback(
    async (c: ComputerSignedIn) => {
      const login = c.signIn as unknown as LoginView;
      saveShopDeviceKey(login.email, c.device, 'hub');
      // 2026-12-28 — the address to fill in next time, only on a computer that is theirs.
      await enter(login, c.device ? login.email : '');
    },
    [enter],
  );

  /** 2026-11-03 — opened from "Your SeeBuyGet apps" in another app on this phone: its one-time hand-over signs the hub in. */
  useEffect(() => {
    const taking = takeHandOverFromAddress<LoginView>(mdpConfig());
    if (!taking) return;
    setState((s) => ({ ...s, busy: 'signin', error: null }));
    void taking.then(async (r) => {
      if (r.error) return setState((s) => ({ ...s, phase: 'signin', busy: null, error: r.error }));
      saveShopDeviceKey(r.data.email, r.data.device, 'hub');
      await enter(r.data, r.data.email);
    });
  }, [enter]);

  /**
   * ONE OF THE HUB'S PEOPLE, signed in as themselves and now on its floor (the ISO 28000 check: "a hub's own people by
   * name"): their session acts as the hub under their name. Everything of the last sign-in on this device is dropped first.
   */
  const enterAsStaff = useCallback(async (session: StaffSession) => {
    purgeMdpTokens(null);
    saveDid(session.shopDid);
    // 2026-12-08 — and their role on the floor, for the screens they are shown (hub plan part 7); the server asks it at every door.
    const who = { shopDid: session.shopDid, shopName: session.shopName, name: session.name, memberId: session.memberId, ...(session.role ? { role: session.role } : {}) };
    saveStaff(who, HUB_STAFF_KEY);
    const next = createMdpClient(session.shopDid);
    await next.client.seed({ access_token: session.token.access_token, expires_in: session.token.expires_in ?? 3600 });
    // 2026-12-08 — one of the hub's people: their sign-in ends with the tab, and the hub's own kept one goes (D3, keepOnPhone).
    forgetSignIn(session.shopDid);
    setState((s) => ({ ...INITIAL, phase: 'boot', staff: who, toasts: s.toasts }));
    setDid(session.shopDid);
    setSignedInAs((n) => n + 1);
  }, []);

  /** The hub's people, for its owner: added by number, taken out at once, and who did what on the floor. */
  const people = useMemo(
    () =>
      client
        ? peopleApi(
            (path) => client.client.sbg.request((raw) => raw.GET(path as never, {} as never) as never),
            (path, body) => client.client.sbg.request((raw) => raw.POST(path as never, { body } as never) as never),
            'hub',
          )
        : undefined,
    [client],
  );

  /** After a password change: the server signed every session out and handed this device a fresh sign-in. */
  const adoptToken = useCallback(
    async (token: { access_token: string; expires_in?: number }) => {
      await client?.client.seed({ access_token: token.access_token, expires_in: token.expires_in ?? 3600 });
    },
    [client],
  );

  const signOut = useCallback(() => {
    // 2026-12-08 — and the sign-in kept on this phone goes with it (D3).
    forgetSignIn(readDid());
    client?.client.session.clear();
    purgeMdpTokens(null);
    clearStaff(HUB_STAFF_KEY);
    forgetForms('mdp');
    clearDid();
    setDid(null);
    setState(() => ({ ...INITIAL, phase: 'signin' }));
  }, [client]);
  useEffect(() => {
    signOutRef.current = signOut;
  }, [signOut]);

  /**
   * 2026-12-09 — A SHARED PHONE LEFT ALONE (the owner's answer H7): one of the hub's people is signed out after 30 minutes with no
   * tap (idle.ts), and the phone asks who is working, onto this hub only. Never while something they sent waits for its answer: the
   * screen calls this only once nothing is in flight (idleGoesNow). What was half-done on the screen and never sent — a sort waiting
   * for its bag's tag, a bag scanned and not yet received — is put down: nothing of it was written, the parcel stays in the line to
   * sort and the bag waits to be received. What they kept with no signal stays theirs, sent when they sign in again (the outbox).
   * Not the hub's own sign-in: it is kept on the phone behind its lock (D3), as before.
   */
  const idleOut = useCallback(() => {
    const hubDid = stateRef.current.hub?.did ?? readDid();
    if (!stateRef.current.staff || !hubDid) return;
    putRef.current = null;
    signOut();
    setState((s) => ({ ...s, whoIsWorking: { hubDid } }));
  }, [signOut]);
  /** …"Sign in as the hub instead": the hub's own sign-in screen. */
  const leaveWhoIsWorking = useCallback(() => setState((s) => ({ ...s, whoIsWorking: null, error: null })), []);

  /** 2026-12-09 — signed out by what the hub changed, not by a tap (weakness A): the sign-in screen says why, in their language. */
  const signOutSaying = useCallback(
    (line: string) => {
      signOut();
      setState((s) => ({ ...s, error: saidError(line) }));
    },
    [signOut],
  );

  /* ------------------------------------------------------- the live view */

  /**
   * 2026-12-09 — WHO IS SIGNED IN HERE, READ AGAIN (weakness A): the live view named this person, or came back from a drop. Their
   * role as the owner says it now reaches this phone at once — the screens their new role does not open close (app.tsx,
   * SettingsScreen), and the phone says so in their language; somebody taken out is signed out of the shared phone.
   */
  const readWho = useCallback(async () => {
    const staff = stateRef.current.staff;
    if (!client || !staff) return;
    const r = await client.api.me();
    if (r.error) {
      if (isSignInRequired(r.error) || r.error.code === 'FORBIDDEN') signOutSaying(t('mdp.live.signedOut'));
      return; // no signal: as they were, read again when it is back
    }
    const now = roleNow(stateRef.current.staff, narrow<HubMe>(r.data));
    if (!now) return;
    saveStaff(now, HUB_STAFF_KEY);
    setState((s) => (s.staff?.memberId === now.memberId ? { ...s, staff: now } : s));
    pushToast(
      now.role === 'supervisor'
        ? { tone: 'info', icon: 'person', title: t('mdp.live.roleSupervisor') }
        : { tone: 'warn', icon: 'person', title: t('mdp.live.roleClerk'), detail: t('mdp.live.roleClerkDetail') },
    );
  }, [client, pushToast, signOutSaying]);
  const readWhoRef = useRef(readWho);
  const refreshFloorRef = useRef(refreshFloor);
  useEffect(() => {
    readWhoRef.current = readWho;
    refreshFloorRef.current = refreshFloor;
  });

  /** No signal, no listening (weakness A, point 4): the stream is opened while the phone says it is online, and again once it is back. */
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine !== false);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  /**
   * 2026-12-09 — THE HUB LISTENS (weakness A): signed in — its own sign-in or one of its people — with signal, the app opens the one
   * live view and is told, by kind only, what changed at this hub. Once the telling settles (HUB_LIVE_SETTLE_MS) the screens that show
   * it read again (shared/useLiveTick.ts: the desk, the wall board, the list, the bell); the floor the scanning works from is read
   * again; and where the live view named the person on this phone, who they are is read again.
   */
  const listening = state.phase === 'ready' && Boolean(client) && Boolean(did) && online;
  useEffect(() => {
    if (!listening || !client || !did) return;
    const config = mdpConfig();
    const gathered = gatherLive((topics, members) => {
      tellScreens(topics);
      if (topics.includes('floor') || topics.includes('changed')) void refreshFloorRef.current();
      if (readWhoAgain(stateRef.current.staff, topics, members)) void readWhoRef.current();
    });
    const live = openLive({
      url: `${config.baseUrl.replace(/\/$/, '')}/v1/sbg/live`,
      clientId: config.clientId,
      token: () => client.client.session.getToken(),
      onTopics: (topics, said) => {
        if (forThisHub(said, did)) gathered.tell(topics, said);
      },
      onState: (now) => setState((s) => (s.live === now ? s : { ...s, live: now })),
    });
    return () => {
      live.close();
      gathered.stop();
      setState((s) => (s.live === 'off' ? s : { ...s, live: 'off' }));
    };
  }, [listening, client, did]);

  const forgot = useCallback(async (email: string) => {
    const r = await sbgForgot(mdpConfig(), email.trim().toLowerCase());
    if (r.error) return { error: r.error, resetToken: null as string | null, sent: false };
    return { error: null, resetToken: r.data?.resetToken ?? null, sent: Boolean(r.data?.sent) };
  }, []);

  const reset = useCallback(async (token: string, password: string) => {
    const r = await sbgReset(mdpConfig(), token.trim(), password);
    return r.error ?? null;
  }, []);

  /* ----------------------------------------------------------- navigation */

  const loadRates = useCallback(async () => {
    if (!client) return;
    setState((s) => ({ ...s, ratesState: 'loading' }));
    const at = stateRef.current.hub?.location;
    const r = await client.api.ratesNear(at ?? undefined);
    if (r.error) {
      setState((s) => ({ ...s, rates: null, ratesState: 'error' }));
      fail(r.error);
      return;
    }
    setState((s) => ({ ...s, rates: narrow<RatesView>(r.data), ratesState: 'ready' }));
  }, [client, fail]);

  const go = useCallback(
    (screen: Screen) => {
      setState((s) => ({ ...s, screen, error: null, lastTote: screen === 'newtote' ? null : s.lastTote }));
      if (screen === 'rates') void loadRates();
      // Fresh bag/parcel truth for the floor screens costs one round trip.
      if (screen === 'home' || screen === 'arrivals') void refresh();
      else if (screen === 'load' || screen === 'sort') void refreshFloor();
      const hub = stateRef.current.hub;
      if ((screen === 'sort' || screen === 'drop') && hub) void loadTable(hub);
    },
    [loadRates, refresh, refreshFloor, loadTable],
  );

  const setForm = useCallback((p: Partial<MdpState['form']>) => {
    setState((s) => ({ ...s, form: { ...s.form, ...p } }));
  }, []);

  /* ------------------------------------------------------------ mutations */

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

  // `override` carries a freshly scanned value: a camera read sets state AND calls here in
  // the same tick, before stateRef catches up, so the scan passes its value straight in.
  /** Round 36 — the bag scanned to drop: how it was closed (never its seal's number), and whether it is held. */
  const lookDropBag = useCallback(async (override?: string) => {
    if (!client) return;
    // 2026-12-03 — the number looked up; the box keeps what was scanned, its secret sent with the drop.
    const shown = stickerScanned((override ?? stateRef.current.form.dropCode).trim());
    const code = shown.code.toUpperCase();
    if (!code) return;
    setState((s) => ({ ...s, error: null, form: { ...s.form, dropCode: shown.qr ? shown.qr.toUpperCase() : code }, drop: {} }));
    const r = await client.api.bag(code);
    if (r.error) {
      // 2026-12-08 — no signal: the bag as the kept sort table says it is coming, received from that (hub plan part 2).
      const hub = stateRef.current.hub;
      // 2026-12-09 — never at a sort centre's desk, which takes bags in with signal only (the owner's answer H2).
      const coming = isOffline(r.error) && hub && !waitsForSignal.current ? comingFromTable(table.current?.mdpId === hub.mdpId ? table.current : readTable(hub.mdpId), code) : undefined;
      if (coming) {
        return setState((s) => (dropNumber(s.form.dropCode) === code ? { ...s, drop: { bag: { ...(coming.closedWith ? { closedWith: coming.closedWith } : {}), ...(coming.fromCountry ? { fromCountry: coming.fromCountry } : {}) }, kept: true } } : s));
      }
      signal('error');
      setState((s) => ({ ...s, drop: { bag: null } }));
      return fail(r.error);
    }
    const v = narrow<{ closedWith?: 'seal' | 'photo'; held?: UnitHold; fromCountry?: string }>(r.data);
    setState((s) => (dropNumber(s.form.dropCode) === code ? { ...s, drop: { bag: { ...(v?.closedWith ? { closedWith: v.closedWith } : {}), ...(v?.held ? { held: v.held } : {}), ...(v?.fromCountry ? { fromCountry: v.fromCountry } : {}) } } } : s));
  }, [client, fail]);

  /**
   * Round 36 — received on its seal, before it is opened. Answers with the refusal the screen acts on.
   * 2026-11-24 — a bag from another country: with the pass of the driver handing it over, and what is wrong with it (slice 4).
   */
  const submitDrop = useCallback(async (receipt: { sealNumber?: string; photoRef: string; asClosed: boolean }, transfer?: { driverBadgeId?: string; exceptions?: Array<{ note: string; photoRef?: string }> }): Promise<string | null> => {
    if (!client) return null;
    const hub = stateRef.current.hub;
    const box = stateRef.current.form.dropCode.trim();
    const code = dropNumber(box);
    if (!hub || !code) return null;
    // 2026-12-03 — its tag in front of the hub: the QR code's text as scanned, or the check code typed with the number.
    const proof = stickerProof(stickerScanned(box), stateRef.current.form.dropCheck);
    let refused: string | null = null;
    await run('drop', async () => {
      const r = await client.api.dropBag(hub.mdpId, code, receipt, transfer, proof);
      if (r.error) {
        signal('error');
        refused = r.error.code;
        // 2026-12-08 — from another country, with no signal: handed over by name on the driver's pass, which only the server can
        // check — so it waits, closed, for signal (hub plan part 2).
        if (isOffline(r.error) && transfer) return pushToast({ tone: 'warn', icon: 'offline', title: t('mdp.kept.crossWaits'), detail: t('mdp.kept.crossWaitsDetail') });
        // 2026-12-09 — at a sort centre's desk, taken in with signal only: not kept, and said so (the owner's answer H2).
        if (isOffline(r.error) && waitsForSignal.current) {
          setState((s) => ({ ...s, stale: true }));
          return pushToast({ tone: 'warn', icon: 'offline', title: t('mdp.desk.takeInWaits'), detail: t('mdp.desk.takeInWaitsDetail') });
        }
        // 2026-12-04 — with how many wrong numbers so far: the third holds the bag (the review of 12-04).
        if (r.error.code === 'SEAL_MISMATCH') {
          const tries = sealTries(r.error);
          return setState((s) => ({ ...s, drop: { ...s.drop, mismatch: receipt.sealNumber ?? '', ...(tries ? { tries } : { tries: undefined }) } }));
        }
        if (r.error.code === 'TAMPER_REPORT_FIRST') return;
        // Held now — the third wrong number, or a report elsewhere: the bag looked at again, so its held note shows and
        // the form goes, and then the server's own words.
        if (r.error.code === 'UNIT_HELD') await lookDropBag(box);
        return fail(r.error);
      }
      signal('ok');
      pathDone('hub-bag');
      // 2026-12-08 — RECEIVED WITH NO SIGNAL (hub plan part 2): kept on the phone, its seal checked when the signal is back; its
      // parcels, as the kept table has them, join the line to sort.
      if (r.status === 202) {
        const kept = table.current?.mdpId === hub.mdpId ? table.current : readTable(hub.mdpId);
        const got = kept ? receivedFromTable(kept, code) : { table: null, parcels: [] as string[] };
        if (got.table) {
          table.current = got.table;
          keepTable(got.table);
        }
        setState((s) => ({ ...s, queue: addToQueue(s.queue, got.parcels), form: { ...s.form, dropCode: '', dropCheck: '' }, drop: {}, stale: true }));
        pushToast({ tone: 'warn', icon: 'offline', title: t('mdp.kept.dropKept', { code }), detail: t('mdp.kept.dropKeptDetail') });
        return;
      }
      const dropped = narrow<DropView>(r.data);
      const emptied = dropped?.emptied ?? [];
      // 2026-11-06 — kept on the screen until the next bag: the ones not planned to come here, said as the bag is emptied.
      const offPlan = dropped?.offPlan ?? [];
      setState((s) => ({
        ...s,
        queue: addToQueue(s.queue, emptied),
        form: { ...s.form, dropCode: '', dropCheck: '' },
        drop: offPlan.length ? { offPlan } : {},
      }));
      // 2026-11-12 — a whole bag for a hub further on: not opened here, on its way again (Hubs on the Road, step 5).
      if (dropped?.passedOn) {
        // 2026-11-24 — from another country, it goes on resealed: a coded seal put on here before anyone loads it.
        pushToast({ tone: 'ok', icon: 'bag', title: t('mdp.toast.passedOn', { code }), detail: dropped.reseal ? t('mdp.transfer.resealDetail', { next: dropped.passedOn.next }) : t('mdp.toast.passedOnDetail', { next: dropped.passedOn.next, final: dropped.passedOn.final }) });
        await refreshFloor();
        return;
      }
      pushToast({
        tone: 'ok',
        icon: 'bag',
        title: t('mdp.toast.emptied', { code }),
        detail: emptied.length === 1 ? t('mdp.toast.dropDetailOne', { count: emptied.length }) : t('mdp.toast.dropDetailMany', { count: emptied.length }),
      });
      await refreshFloor();
    });
    return refused;
  }, [client, run, fail, pushToast, refreshFloor, lookDropBag]);

  /** Round 36 — a bag not as it was closed: held, operations told. True when the server took it (or keeps it for a signal). */
  const reportBag = useCallback(async (code: string, body: { finding: 'seal_not_as_written' | 'seal_broken' | 'wrap_cut'; numberRead?: string; photoRefs: string[]; note?: string }): Promise<boolean> => {
    if (!client || !code) return false;
    let ok = false;
    await run('bag-report', async () => {
      const r = await client.api.reportBagTamper(code, body);
      if (r.error) {
        signal('error');
        return fail(r.error);
      }
      signal('ok');
      ok = true;
      if (r.status === 202) return pushToast({ tone: 'warn', icon: 'offline', title: t('mdp.tamper.queued'), detail: t('mdp.tamper.queuedDetail') });
      pushToast({ tone: 'warn', icon: 'warning', title: t('mdp.bag.held', { code }), detail: t('mdp.bag.heldDetail') });
      const v = narrow<{ held?: UnitHold }>(r.data);
      setState((s) => (dropNumber(s.form.dropCode) === code ? { ...s, drop: { bag: { ...(s.drop.bag ?? {}), ...(v?.held ? { held: v.held } : {}) } } } : s));
      await refreshFloor();
    });
    return ok;
  }, [client, run, fail, pushToast, refreshFloor]);

  /** Round 36 — a bag closed for the road at this hub: its coded seal and a photograph, or a photograph alone. */
  const closeBag = useCallback(async (code: string, closure: { seal?: string; photoRef: string }): Promise<boolean> => {
    if (!client || !code) return false;
    let ok = false;
    await run('close', async () => {
      const r = await client.api.closeBag(code, closure);
      if (r.error) {
        signal('error');
        return fail(r.error);
      }
      signal('ok');
      ok = true;
      pushToast({ tone: 'ok', icon: 'bag', title: t('mdp.bag.closed', { code }), detail: t(closure.seal ? 'mdp.bag.closedSeal' : 'mdp.bag.closedPhoto', { seal: closure.seal ?? '' }) });
      await refreshFloor();
    });
    return ok;
  }, [client, run, fail, pushToast, refreshFloor]);

  /**
   * 2026-12-08 — ONE SCAN SORTED WITH NO SIGNAL (hub plan part 2; D2): answered from the kept table — the bag for its stop with
   * room, or set it aside — and kept to send, so the server checks it when the signal is back and asks a move where it would
   * put it elsewhere. A sort that reaches the server after all (the signal back between the two) is answered as any.
   */
  const sortKept = useCallback(async (hub: MdpView, id: string) => {
    if (!client) return;
    const kept = table.current?.mdpId === hub.mdpId ? table.current : readTable(hub.mdpId);
    const { answer, table: next } = kept ? sortFromTable(kept, id) : { answer: { kind: 'aside' as const, parcelId: id }, table: null };
    const r = await client.api.sort(hub.mdpId, answer.parcelId, answer.kind === 'bag' ? { bag: answer.bag } : {});
    if (r.error) {
      signal('error');
      return fail(r.error);
    }
    sortedHere.current.add(id);
    if (r.status !== 202) {
      // It reached the server: its answer, and the move it asks, as any kept sort's.
      const sorted = narrow<SortView & { aside?: { why?: string } }>(r.data);
      const move = moveOfSort(r.data, answer.parcelId);
      if (move) setState((s) => {
        const moves = withMove(s.moves, move);
        keepMoves(hub.mdpId, moves);
        return { ...s, moves };
      });
      signal(sorted?.aside ? 'error' : 'ok');
      setState((s) => ({ ...s, last: sorted?.aside || !sorted?.toteCode && !sorted?.counterSlot ? s.last : sorted, error: null, queue: dropFromQueue(s.queue, id) }));
      floorSoon();
      return;
    }
    if (next) {
      table.current = next;
      keepTable(next);
    }
    signal('ok');
    const stop = answer.stop;
    const placed: SortView = {
      parcelId: answer.parcelId,
      nextDestination: { type: stop?.kind === 'mdp' ? 'mdp' : 'pudo', id: stop?.id ?? '', label: stop?.label ?? '', zone: '' },
      toteCode: answer.kind === 'bag' ? answer.bag : '',
      toteId: '',
      fillPct: 0,
      kept: true,
      ...(answer.kind === 'aside' ? { aside: true } : {}),
      ...(answer.kind === 'bag' && stop?.bay ? { bay: stop.bay } : {}),
    };
    setState((s) => ({ ...s, last: placed, error: null, stale: true, queue: dropFromQueue(s.queue, id) }));
  }, [client, fail, floorSoon]);

  /**
   * 2026-12-08 — ONE SCAN SORTED (hub plan part 1). Its answer lands as it is — the bag to put it in, the queue a number
   * shorter, the parcel in its bag — and the floor is read again once the scanning pauses, not after every scan.
   */
  const putRef = useRef<MdpState['putAsk']>(null);
  /**
   * 2026-12-09 — A SORT CENTRE'S DESK SORTS WITH SIGNAL ONLY (hub plan part 8; D2: "(a) for thin and standard hubs; a sort centre
   * with a desk screen keeps (b)", and the level table: "a desk screen needs signal"). Said by the desk's floor beside the scanning
   * once it has read the hub's level; a phone, and a desk below a sort centre, keep sorting with no signal as before.
   */
  const waitsForSignal = useRef(false);
  /**
   * 2026-12-09 — AND TAKING BAGS IN (the owner's answer H2: "Taking bags in also waits for signal at a sort centre"): on that desk, a
   * bag dropped with no signal is not kept on the phone to send later — the outbox is told its path waits for signal while the desk
   * says so — and the kept sort table is not offered to receive it from. Arrivals and check-ins already ask the server. A phone, and
   * a desk below a sort centre, keep taking bags in with no signal as before.
   */
  const takeInWaiting = useRef<string | null>(null);
  const sortWaitsForSignal = useCallback((on: boolean) => {
    waitsForSignal.current = on;
    const mdpId = stateRef.current.hub?.mdpId;
    const path = on && mdpId ? `/v1/sbg/mdps/${encodeURIComponent(mdpId)}/drop-bag` : null;
    if (takeInWaiting.current && takeInWaiting.current !== path) waitForSignalOn(takeInWaiting.current, false);
    if (path) waitForSignalOn(path, true);
    takeInWaiting.current = path;
  }, []);
  /** The sort waiting for its bag's tag is let go: its parcel stays in the line to sort, unsorted. */
  const skipPut = useCallback(() => {
    putRef.current = null;
    setState((s) => ({ ...s, putAsk: null, error: null }));
  }, []);

  /**
   * 2026-12-08 — EACH SORT CONFIRMED BY ITS BAG (hub plan part 4, D5 as recommended: "required at a sort centre, optional
   * below"). After the parcel, the next scan is the tag of the bag it went in: into that bag if it is one for its stop, else
   * refused in the server's words and still asked. With no signal, kept as sorted into the bag scanned — the server checks it
   * when the signal is back and asks a move where it would put it elsewhere.
   */
  const putOne = useCallback(async (hub: MdpView, asked: NonNullable<MdpState['putAsk']>, scanned: string) => {
    if (!client) return;
    // The same parcel scanned again: still asked for its bag.
    if (scanned === asked.parcelId) return;
    const r = await client.api.sort(hub.mdpId, asked.parcelId, undefined, scanned);
    // 2026-12-09 — at a sort centre's desk, sorting waits for signal (D2): refused as any sort with no signal, never kept.
    if (r.error && isOffline(r.error) && !waitsForSignal.current) {
      putRef.current = null;
      setState((s) => ({ ...s, putAsk: null }));
      const kept = await client.api.sort(hub.mdpId, asked.parcelId, { bag: stickerScanned(scanned).code.toUpperCase() });
      if (kept.error) {
        signal('error');
        return fail(kept.error);
      }
      signal('ok');
      sortedHere.current.add(asked.parcelId);
      setState((s) => ({ ...s, error: null, stale: true, queue: dropFromQueue(s.queue, asked.parcelId) }));
      return;
    }
    if (r.error) {
      signal('error');
      return fail(r.error);
    }
    putRef.current = null;
    signal('ok');
    const sorted = narrow<SortView>(r.data);
    sortedHere.current.add(asked.parcelId);
    setState((s) => ({
      ...s,
      putAsk: null,
      last: sorted,
      error: null,
      queue: dropFromQueue(s.queue, asked.parcelId),
      relabel: s.relabel?.newId === asked.parcelId ? null : s.relabel,
      inbound: sorted?.toteId ? s.inbound.map((p) => (p.parcelId === asked.parcelId ? { ...p, toteId: sorted.toteId } : p)) : s.inbound,
      totes: sorted?.toteId ? s.totes.map((b) => (b.toteId === sorted.toteId && !b.parcels.includes(asked.parcelId) ? { ...b, parcels: [...b.parcels, asked.parcelId] } : b)) : s.totes,
    }));
    floorSoon();
  }, [client, fail, floorSoon]);

  const sortOne = useCallback(async (hub: MdpView, id: string) => {
    if (!client) return;
    const asked = putRef.current;
    if (asked) return putOne(hub, asked, id);
    {
      const r = await client.api.sort(hub.mdpId, id);
      // 2026-12-09 — …and at a sort centre's desk not kept at all: it waits for signal (hub plan part 8, D2).
      if (r.error && isOffline(r.error) && !waitsForSignal.current) return sortKept(hub, id);
      if (r.error) {
        signal('error');
        // Called off here by its store (2026-10-27): the box wears its old label. Said which label to put over it, and the
        // queue holds the new one in its place.
        // …or going to its store's own door as a load: set aside for that load's driver, and off the sort queue.
        if (r.error.code === 'SET_ASIDE') {
          const loadCode = String((r.error.params as { loadCode?: string } | undefined)?.loadCode ?? '');
          setState((s) => ({ ...s, aside: { parcelId: id, loadCode }, queue: dropFromQueue(s.queue, id), form: { ...s.form, sortId: '' }, error: null }));
          return;
        }
        if (r.error.code === 'NEW_LABEL') {
          const newId = String((r.error.params as { returnParcelId?: string } | undefined)?.returnParcelId ?? '');
          setState((s) => ({ ...s, relabel: newId ? { oldId: id, newId } : s.relabel, queue: newId ? addToQueue(dropFromQueue(s.queue, id), [newId]) : dropFromQueue(s.queue, id), form: { ...s.form, sortId: '' }, error: null }));
          return;
        }
        // An unknown or mis-scanned sticker must not stay queued forever — but only a
        // definitive verdict (not found / wrong state) removes it.
        if (r.error.code === 'NOT_FOUND' || r.error.code === 'INVALID_STATE') {
          setState((s) => ({ ...s, queue: dropFromQueue(s.queue, id) }));
        } else {
          // Refused for another reason (held, no signal): its number back in the box when the box is empty, to report or retry.
          setState((s) => (s.form.sortId.trim() ? s : { ...s, form: { ...s.form, sortId: id } }));
        }
        return fail(r.error);
      }
      signal('ok');
      const sorted = narrow<SortView>(r.data);
      // 2026-12-08 — asked to be confirmed (hub plan part 4, D5): nothing sorted yet; the bag is named, its tag is asked for.
      if (sorted?.confirm) {
        putRef.current = { parcelId: id, toteCode: sorted.toteCode, ...(sorted.bay ? { bay: sorted.bay } : {}) };
        const ask = putRef.current;
        setState((s) => ({ ...s, last: sorted, putAsk: ask, error: null }));
        return;
      }
      sortedHere.current.add(id);
      setState((s) => ({
        ...s,
        last: sorted,
        error: null,
        queue: dropFromQueue(s.queue, id),
        // Sorted under its new label: nothing left to say about the old one.
        relabel: s.relabel?.newId === id ? null : s.relabel,
        // In its bag now, on this screen, before the floor is read again.
        inbound: sorted?.toteId ? s.inbound.map((p) => (p.parcelId === id ? { ...p, toteId: sorted.toteId } : p)) : s.inbound,
        totes: sorted?.toteId ? s.totes.map((b) => (b.toteId === sorted.toteId && !b.parcels.includes(id) ? { ...b, parcels: [...b.parcels, id] } : b)) : s.totes,
      }));
      floorSoon();
    }
  }, [client, fail, floorSoon, sortKept, putOne]);

  /**
   * 2026-12-08 — SCANS WAIT THEIR TURN (hub plan part 1): a scan while the last is still being sent is kept in line and sent
   * after it, never refused as busy — a hand scanner and a camera kept open read faster than one answer comes back.
   */
  const sortLine = useRef<string[]>([]);
  const sorting = useRef(false);
  const submitSort = useCallback(async (override?: string) => {
    if (!client) return;
    const hub = stateRef.current.hub;
    const id = (override ?? stateRef.current.form.sortId).trim().toUpperCase();
    if (!hub || !id) return;
    if (!sortLine.current.includes(id)) sortLine.current.push(id);
    setState((s) => ({ ...s, sortWaiting: Math.max(0, sortLine.current.length - 1), form: s.form.sortId.trim().toUpperCase() === id ? { ...s.form, sortId: '' } : s.form }));
    if (sorting.current) return;
    sorting.current = true;
    setState((s) => ({ ...s, busy: s.busy ?? 'sort', error: null }));
    try {
      while (sortLine.current.length) {
        await sortOne(hub, sortLine.current[0]);
        sortLine.current.shift();
        setState((s) => ({ ...s, sortWaiting: Math.max(0, sortLine.current.length - 1) }));
      }
    } finally {
      sorting.current = false;
      setState((s) => (s.busy === 'sort' ? { ...s, busy: null, sortWaiting: 0 } : { ...s, sortWaiting: 0 }));
    }
  }, [client, sortOne]);

  /** 2026-10-27 — the new label of a parcel its store called off here: printed, to put over the old one. */
  const printNewLabel = useCallback(
    async (parcelId: string) => {
      const hub = stateRef.current.hub;
      if (!client || !hub) return;
      showPaper(t('common.doc.label'), async () => {
        const r = await client.api.hubLabel(hub.mdpId, parcelId);
        if (r.error) return { error: r.error };
        return labelGot(narrow<{ svg?: string }>(r.data)?.svg, `${t('common.doc.label')} — ${parcelId}`, t('common.doc.labelGone'));
      });
    },
    [client, showPaper],
  );

  /** …and for a thermal label printer: sent to it as it is. */
  const thermalNewLabel = useCallback(
    async (parcelId: string) => {
      const hub = stateRef.current.hub;
      if (!client || !hub) return;
      await run(`thermal:${parcelId}`, async () => {
        const r = await client.api.hubLabelZpl(hub.mdpId, parcelId);
        if (r.error) return fail(r.error);
        downloadZpl(`label-${parcelId}`, String(r.data ?? ''));
      });
    },
    [client, run, fail],
  );

  /** 2026-11-09 — a bag's tag, to print and laminate: our QR, its code, its GRAI once SeeBuyGet's prefix is set. */
  const printBagTag = useCallback(
    async (code: string) => {
      if (!client || !code.trim()) return;
      showPaper(t('mdp.newtote.tagTitle'), async () => {
        const r = await client.api.bagTag(code.trim());
        if (r.error) return { error: r.error };
        return labelGot(narrow<{ svg?: string }>(r.data)?.svg, `${t('mdp.newtote.tagTitle')} — ${code.trim()}`, t('common.doc.labelGone'));
      });
    },
    [client, showPaper],
  );

  /**
   * 2026-12-03 — A NEW TAG for a bag at this hub: the one printed before stops working (lost, worn, or photographed) —
   * the new one is printed at once, to go over the old.
   */
  const renewBagTag = useCallback(
    async (code: string): Promise<boolean> => {
      if (!client || !code.trim()) return false;
      let ok = false;
      await run(`renew:${code.trim()}`, async () => {
        const r = await client.api.renewBagTag(code.trim());
        if (r.error) return fail(r.error);
        ok = true;
        // 2026-12-04 — the bag just made, on the card above, shows the new tag too: its old QR code and check code no
        // longer work (the review of 12-04). The card is the tag as printed — read again, since the answer to a new tag is
        // the code a screen shows, which changes every 30 seconds and is no good on paper.
        const made = stateRef.current.lastTote;
        if (made && made.code.toUpperCase() === code.trim().toUpperCase()) {
          const printed = await client.api.bagTag(made.code);
          const label = printed.error ? null : narrow<{ qr?: string; check?: string }>(printed.data);
          // Not read: the old one is not shown either — the card says the tag did not load, and asks again.
          setState((s) => (s.lastTote?.code === made.code ? { ...s, lastTote: { toteId: s.lastTote.toteId, code: s.lastTote.code, ...(label?.qr && label.check ? { qr: label.qr, check: label.check } : {}) } } : s));
        }
        pushToast({ tone: 'ok', icon: 'bag', title: t('mdp.newtote.renewed', { code: code.trim() }), detail: t('mdp.newtote.renewedDetail') });
      });
      if (ok) await printBagTag(code);
      return ok;
    },
    [client, run, fail, pushToast, printBagTag],
  );

  /**
   * 2026-12-03 — whether five wrong check codes closed typing a bag's number here: said beside "Make a new tag for this
   * bag". Quiet: a bag not at this hub, or no signal, is simply not said to be closed.
   */
  const bagTypingClosed = useCallback(
    async (code: string): Promise<boolean> => {
      if (!client || !code.trim()) return false;
      const r = await client.api.bagSticker(code.trim());
      return !r.error && Boolean(narrow<{ typingClosed?: boolean }>(r.data)?.typingClosed);
    },
    [client],
  );

  /**
   * 2026-12-04 — WHO A BADGE IS (the owner: "go ahead with your suggestions"): the driver's name, the plate of their shift and
   * their badge photo, read with the pass in the field (shared/ui/BadgeHolder.tsx), the answer as it came.
   */
  const readBadge = useCallback<BadgeRead>(async (shown) => (client && shown ? client.api.readBadge(shown) : null), [client]);
  /**
   * 2026-12-06 — THE NUMBER ON THE DRIVER'S CARD, where no badge photo is shown (the owner: "we can ask the number on the id
   * document for dutch nationals"): whether it is the number on record, the answer as it came. Nothing of it is kept here.
   */
  const checkBadgeId = useCallback<BadgeIdCheck>(
    async (shown, idNumber, foreignDocument) => (client && shown && idNumber ? client.api.checkBadgeId(shown, idNumber, foreignDocument) : null),
    [client],
  );

  /** …and for a thermal label printer. */
  const thermalBagTag = useCallback(
    async (code: string) => {
      if (!client || !code.trim()) return;
      await run(`tag:${code.trim()}`, async () => {
        const r = await client.api.bagTag(code.trim());
        if (r.error) return fail(r.error);
        const tag = narrow<{ code: string; zpl: string }>(r.data);
        downloadZpl(`bag-${tag.code}`, tag.zpl);
      });
    },
    [client, run, fail],
  );

  const dismissRelabel = useCallback(() => setState((s) => ({ ...s, relabel: null })), []);

  /** 2026-10-27 — a box going to its store's door handed to the driver who took its load: their pass, scanned at the counter. */
  const handToDriver = useCallback(
    async (parcelId: string, badge: string) => {
      const hub = stateRef.current.hub;
      if (!client || !hub) return;
      await run(`hand:${parcelId}`, async () => {
        const r = await client.api.handToDriver(hub.mdpId, parcelId, badge);
        if (r.error) {
          signal('error');
          return fail(r.error);
        }
        signal('ok');
        setState((s) => ({ ...s, handovers: narrow<HubHandover[]>(r.data) ?? [], aside: s.aside?.parcelId === parcelId ? null : s.aside }));
        pushToast({ tone: 'ok', icon: 'truck', title: t('mdp.handover.handed', { parcel: parcelId }) });
      });
    },
    [client, run, fail, pushToast],
  );

  const dismissAside = useCallback(() => setState((s) => ({ ...s, aside: null })), []);

  const openTamper = useCallback((parcelId: string | null) => {
    setState((s) => ({ ...s, tamper: parcelId === null ? null : { parcelId, photoRef: '', note: '' }, error: null }));
  }, []);
  const setTamper = useCallback((patch: Partial<NonNullable<MdpState['tamper']>>) => {
    setState((s) => (s.tamper ? { ...s, tamper: { ...s.tamper, ...patch } } : s));
  }, []);

  /** Round 35 — a photograph for the tamper report: prepared on the phone; with no signal it waits here and goes with the report. */
  /** 2026-11-04 — a hub's paper, taken, chosen from the phone or a PDF (the owner: "to avoid the low memory issue"). */
  const uploadPaper = useCallback(
    async (kind: 'kyc_id' | 'kyc_licence' | 'shop', file: File): Promise<Uploaded> => {
      if (!client) return { failed: t('upload.failed') };
      try {
        const r = await client.api.uploadPaper(kind, await paperForUpload(file));
        if (r.error) return { failed: uploadFailureSentence(r.error, 'photo') };
        return narrow<{ mediaId: string }>(r.data)?.mediaId ?? { failed: t('upload.failed') };
      } catch (e) {
        return { failed: uploadFailureSentence(e, 'photo') };
      }
    },
    [client],
  );

  /** The papers this hub uploaded and has not sent (shared/papers.ts): kept 48 hours, then deleted. */
  const unsentPapers = useCallback(async () => {
    if (!client) return {};
    const r = await client.api.myMedia();
    const items = narrow<Array<{ mediaId: string; kind: string; link?: unknown; status?: string; createdAt: string; unusedUntil?: string }>>(r.data);
    return Array.isArray(items) ? unsentPapersOf(items) : {};
  }, [client]);

  const uploadPhoto = useCallback(
    async (file: File, kind: 'tamper' | 'seal' | 'kyc_id' | 'kyc_licence' | 'shop' = 'tamper'): Promise<Uploaded> => {
      if (!client) return { failed: t('upload.failed') };
      // Why it did not go, in words for under the photo (2026-11-02, the owner: "It silently refused").
      try {
        const { dataUrl, thumbDataUrl } = await downscaleImage(file);
        const r = await client.api.uploadMedia(kind, dataUrl, thumbDataUrl);
        if (r.error) {
          // A report waits on the phone with its photograph; papers do not — staff cannot approve a photograph we never had.
          const held = isOffline(r.error) && (kind === 'tamper' || kind === 'seal') ? holdPhoto(kind, dataUrl, thumbDataUrl) : null;
          if (held) return held;
          pushToast({ tone: 'danger', icon: 'camera', title: t('mdp.tamper.photoFail'), detail: errorSentence(r.error) });
          return { failed: uploadFailureSentence(r.error, 'photo') };
        }
        return narrow<{ mediaId: string }>(r.data)?.mediaId ?? { failed: t('upload.failed') };
      } catch (e) {
        const said = uploadFailureSentence(e, 'photo');
        pushToast({ tone: 'danger', icon: 'camera', title: t('mdp.tamper.photoFail'), detail: said });
        return { failed: said };
      }
    },
    [client, pushToast],
  );

  /**
   * Round 35 — A PARCEL FOUND CUT OR OPENED at this hub (the tamper protocol): held here — sorted into no bag, loaded
   * onto no bus — and SeeBuyGet operations told at once. With no signal it waits on this phone and goes when it can.
   */
  const submitTamper = useCallback(async () => {
    if (!client) return;
    const hub = stateRef.current.hub;
    const f = stateRef.current.tamper;
    const id = f?.parcelId.trim().toUpperCase() ?? '';
    if (!hub || !f || !id || !f.photoRef) return;
    await run('tamper', async () => {
      const r = await client.api.reportTamper(hub.mdpId, id, { photoRefs: [f.photoRef], ...(f.note.trim() ? { note: f.note.trim() } : {}), observedAt: new Date().toISOString() });
      if (r.error) {
        signal('error');
        return fail(r.error);
      }
      signal('ok');
      setState((s) => ({ ...s, tamper: null, form: s.form.sortId.trim().toUpperCase() === id ? { ...s.form, sortId: '' } : s.form }));
      if (r.status === 202) {
        return pushToast({ tone: 'warn', icon: 'offline', title: t('mdp.tamper.queued'), detail: t('mdp.tamper.queuedDetail') });
      }
      pushToast({ tone: 'warn', icon: 'warning', title: t('mdp.tamper.reported', { id }), detail: t('mdp.tamper.reportedDetail') });
      await refreshFloor();
    });
  }, [client, run, fail, pushToast, refreshFloor]);

  const pickSortId = useCallback((id: string) => {
    setState((s) => ({ ...s, form: { ...s.form, sortId: id } }));
  }, []);

  const pickLoadCode = useCallback((code: string) => {
    setState((s) => ({ ...s, form: { ...s.form, loadCode: code } }));
  }, []);

  const submitLoad = useCallback(async (scanned?: string) => {
    if (!client) return;
    const { badge } = stateRef.current.form;
    const loadCode = scanned ?? stateRef.current.form.loadCode;
    if (!loadCode || !badge.trim()) return;
    // 2026-12-08 — WHAT WAS SORTED AND RECEIVED WITH NO SIGNAL GOES FIRST (hub plan part 2): a bag leaves with what the server
    // knows is in it, and once the moves asked of it are made.
    const mdpId = stateRef.current.hub?.mdpId;
    if (mdpId && outboxItems().some((i) => isKeptFloorStep(i.path, mdpId))) {
      await drainNow().catch(() => undefined);
      if (outboxItems().some((i) => isKeptFloorStep(i.path, mdpId))) {
        signal('error');
        return pushToast({ tone: 'warn', icon: 'offline', title: t('mdp.kept.loadFirst'), detail: t('mdp.kept.loadFirstDetail') });
      }
    }
    const owed = stateRef.current.moves.find((m) => m.from === loadCode.toUpperCase() || m.to === loadCode.toUpperCase());
    if (owed) {
      signal('error');
      return pushToast({ tone: 'warn', icon: 'bag', title: t('mdp.kept.loadMoves', { code: loadCode }), detail: t('mdp.kept.loadMovesDetail') });
    }
    await run('load', async () => {
      const r = await client.api.loadBag(loadCode, badge.trim().toUpperCase());
      if (r.error) return fail(r.error);
      buzz();
      // 2026-12-04 — never kept on this phone without signal (the owner: "a counter should wait for signal for handing a bag
      // to a driver"): only SeeBuyGet can say the pass is this shift's, so with no signal the step is refused as needing one.
      const v = narrow<LoadView>(r.data);
      const moved = v?.moved?.length ?? 0;
      const dest = v?.tote?.destinationLabel;
      // 2026-12-08 — LOADING A VEHICLE (hub plan part 5): the driver's pass is kept for the next bag, the screen stays, and the
      // bag joins the list of this vehicle's, finished as its load-out list.
      const code = loadCode.toUpperCase();
      setState((s) => ({ ...s, form: { ...s.form, loadCode: '' }, loaded: [...s.loaded.filter((b) => b.code !== code), { code, dest, parcels: moved }] }));
      pushToast({
        tone: 'ok',
        icon: 'truck',
        title: t('mdp.toast.onBus', { code: loadCode }),
        detail: dest
          ? t(moved === 1 ? 'mdp.toast.loadMovingToOne' : 'mdp.toast.loadMovingToMany', { count: moved, dest })
          : t(moved === 1 ? 'mdp.toast.loadMovingOne' : 'mdp.toast.loadMovingMany', { count: moved }),
      });
      await refreshFloor();
    });
  }, [client, run, fail, pushToast, refreshFloor]);

  /**
   * 2026-12-08 — A BAG'S TAG SCANNED ON THE LOAD SCREEN (hub plan part 5): with the driver's pass kept, a closed bag ready to go is
   * loaded at once by the same load, every check as it was; one still to close, held or waiting is picked, to be seen to first.
   */
  const loadScanned = useCallback(
    async (box: string) => {
      const code = stickerScanned(box).code.trim().toUpperCase();
      if (!code) return;
      const bag = loadableBags(stateRef.current.totes).find((b) => b.code === code);
      const ready = Boolean(bag?.closedWith) && !bag?.held && !bag?.waitsForRoom;
      if (!bag || !ready || !stateRef.current.form.badge.trim()) {
        setState((s) => ({ ...s, form: { ...s.form, loadCode: code } }));
        if (!bag) {
          signal('error');
          pushToast({ tone: 'warn', icon: 'bag', title: t('mdp.load.notHere', { code }) });
        }
        return;
      }
      await submitLoad(code);
    },
    [submitLoad, pushToast],
  );

  /** 2026-12-08 — the load finished: its bags kept as the vehicle's load-out list, sent to its driver to confirm; the pass let go. */
  const finishLoadOut = useCallback(async () => {
    const mdpId = stateRef.current.hub?.mdpId;
    const codes = stateRef.current.loaded.map((b) => b.code);
    if (!client || !mdpId || !codes.length) return;
    await run('loadOut', async () => {
      const r = await client.api.finishLoadOut(mdpId, codes);
      if (r.error) return fail(r.error);
      buzz();
      pathDone('hub-load');
      setState((s) => ({ ...s, loaded: [], loadOut: narrow<HubLoadOutView>(r.data), form: { ...s.form, badge: '', loadCode: '' } }));
    });
  }, [client, run, fail]);

  /** …its list put away; and a pass let go before any bag was loaded on it (another vehicle at the bay). */
  const closeLoadOut = useCallback(() => setState((s) => ({ ...s, loadOut: null })), []);
  const otherDriver = useCallback(() => setState((s) => (s.loaded.length ? s : { ...s, form: { ...s.form, badge: '', loadCode: '' } })), []);
  /**
   * 2026-12-08 — a vehicle's list not finished, as the server kept it (a part 5 follow-up): its bags back on this phone's list, to
   * finish it or — the driver's badge scanned again — to load more. Only onto a phone loading nothing itself.
   */
  const resumeLoad = useCallback((bags: Array<{ code: string; to?: string; parcels: number }>) => {
    setState((s) => (s.loaded.length ? s : { ...s, loaded: bags.map((b) => ({ code: b.code, ...(b.to ? { dest: b.to } : {}), parcels: b.parcels })), form: { ...s.form, badge: '', loadCode: '' } }));
  }, []);

  /** 2026-12-04 — the tag of the bag just made, asked again when it did not come with it (the review of 12-04). */
  const reloadNewToteTag = useCallback(async () => {
    const made = stateRef.current.lastTote;
    if (!client || !made?.code) return;
    const tag = await client.api.bagTag(made.code);
    if (tag.error) return fail(tag.error);
    const label = narrow<{ qr?: string; check?: string }>(tag.data);
    if (label?.qr && label.check) setState((s) => (s.lastTote?.code === made.code ? { ...s, lastTote: { ...s.lastTote, qr: label.qr, check: label.check } } : s));
  }, [client, fail]);

  const submitNewTote = useCallback(async () => {
    if (!client) return;
    const hub = stateRef.current.hub;
    if (!hub) return;
    await run('newtote', async () => {
      const r = await client.api.newTote(hub.mdpId);
      if (r.error) return fail(r.error);
      buzz();
      const made = narrow<NewToteView>(r.data);
      // 2026-12-03 — its QR code (with the bag's secret) and check code come with its tag: shown here to print.
      const tag = made?.code ? await client.api.bagTag(made.code) : null;
      const label = tag && !tag.error ? narrow<{ qr?: string; check?: string }>(tag.data) : null;
      setState((s) => ({ ...s, lastTote: made ? { ...made, ...(label?.qr ? { qr: label.qr } : {}), ...(label?.check ? { check: label.check } : {}) } : null }));
      await refreshFloor();
    });
  }, [client, run, fail, refreshFloor]);

  /**
   * The hub's papers (the ISO 28000 check: "hubs are vetted"): each the id of a photograph it has just taken — the server
   * takes nothing else. True when they went: the sheet closes on that and on nothing else.
   */
  const sendPapers = useCallback(
    async (papers: { idCopyRef: string; licenceRef: string; photoRefs: string[] }): Promise<boolean> => {
      if (!client) return false;
      const hub = stateRef.current.hub;
      if (!hub) return false;
      let sent = false;
      await run('papers', async () => {
        const r = await client.api.sendPapers(hub.mdpId, papers);
        if (r.error) return fail(r.error);
        sent = true;
        pushToast({ tone: 'ok', icon: 'check', title: t('mdp.papers.sentToast') });
        await refresh();
      });
      return sent;
    },
    [client, run, fail, refresh, pushToast],
  );

  const setPrice = useCallback(
    async (price: number, passOnFee?: number) => {
      if (!client) return;
      const hub = stateRef.current.hub;
      if (!hub || !(price >= 0)) return;
      await run('price', async () => {
        const r = await client.api.setPrice(hub.mdpId, price, passOnFee);
        if (r.error) return fail(r.error);
        buzz();
        // 2026-11-12 — the owner's D3: above the country's ceiling, the fee waits for staff rather than being its own at once.
        const asked = (r.data as { feeAsked?: { pricePerParcel?: number } } | undefined)?.feeAsked;
        // 2026-12-14 — the sort fee within the ceiling is the hub's at once even when its pass-on fee waits: say both.
        pushToast(
          asked && asked.pricePerParcel === undefined
            ? { tone: 'info', icon: 'wallet', title: t('mdp.toast.feeUpdatedTitle'), detail: t('mdp.toast.feePassOnAskedDetail', { price: money(price, hub.currency) }) }
            : asked
              ? { tone: 'info', icon: 'wallet', title: t('mdp.toast.feeAskedTitle'), detail: t('mdp.toast.feeAskedDetail') }
              : { tone: 'ok', icon: 'wallet', title: t('mdp.toast.feeUpdatedTitle'), detail: t('mdp.toast.feeUpdatedDetail', { price: money(price, hub.currency) }) },
        );
        await refresh();
        if (stateRef.current.screen === 'rates') await loadRates();
      });
    },
    [client, run, fail, pushToast, refresh, loadRates],
  );

  /**
   * 2026-12-09 (w6-hub round 2) — the hub drops its own pin (from its settings): where it is from now on, its counter with it. A hub
   * that signed up from its address is approved once it has. True once saved.
   */
  const setHubLocation = useCallback(
    async (lat: number, lng: number) => {
      if (!client) return false;
      const hub = stateRef.current.hub;
      if (!hub) return false;
      let saved = false;
      await run('location', async () => {
        const r = await client.api.setLocation(hub.mdpId, lat, lng);
        if (r.error) return fail(r.error);
        saved = true;
        buzz();
        pushToast({ tone: 'ok', icon: 'check', title: t('mdp.toast.pinSaved') });
        await refresh();
      });
      return saved;
    },
    [client, run, fail, pushToast, refresh],
  );

  /**
   * 2026-12-10 (w6-hub round 3) — the hub's new address (from its settings): the server places it again with the same search as at
   * sign-up, or says no place was found for it (said on the sheet, which stays open to type it fuller). Its counter follows. True once saved.
   */
  const setHubAddress = useCallback(
    async (physicalAddress: string, town?: string) => {
      if (!client) return false;
      const hub = stateRef.current.hub;
      if (!hub) return false;
      let saved = false;
      await run('address', async () => {
        const r = await client.api.setAddress(hub.mdpId, physicalAddress, town);
        if (r.error) return fail(r.error);
        saved = true;
        pushToast({ tone: 'ok', icon: 'check', title: t('mdp.toast.addressSaved') });
        await refresh();
      });
      return saved;
    },
    [client, run, fail, pushToast, refresh],
  );

  /** 2026-12-09 — the hub takes a new name (hubs as shops): at once; the old one still finds it for 90 days; its counter follows. */
  const renameHub = useCallback(
    async (name: string) => {
      if (!client) return false;
      const hub = stateRef.current.hub;
      if (!hub) return false;
      let saved = false;
      await run('name', async () => {
        const r = await client.api.renameHub(hub.mdpId, name);
        if (r.error) return fail(r.error);
        saved = true;
        buzz();
        pushToast({ tone: 'ok', icon: 'check', title: t('mdp.toast.nameSaved') });
        await refresh();
      });
      return saved;
    },
    [client, run, fail, pushToast, refresh],
  );

  /* ------------------------------------------------------------ coming in -- */

  /** Reading B — an arrival opened on the floor, or closed back to the list. */
  const openArrival = useCallback((arrivalId: string | null) => {
    setState((s) => ({ ...s, screen: arrivalId ? 'arrival' : 'arrivals', arrivalId, arrivalScan: null, error: null, form: { ...s.form, arrivalCode: '' } }));
  }, []);

  /** The open arrival's id and the hub, or nothing to act on. */
  const arrivalAt = () => {
    const hub = stateRef.current.hub;
    const id = stateRef.current.arrivalId;
    return hub && id ? { mdpId: hub.mdpId, id } : null;
  };

  /** At the door: the units that came, counted, and a line of the hub's words. Each parcel is scanned in after. */
  const receiveArrival = useCallback(
    async (units: number, note: string) => {
      const at = arrivalAt();
      if (!client || !at) return;
      await run('arrival-receive', async () => {
        const r = await client.api.receiveArrival(at.mdpId, at.id, { units, ...(note.trim() ? { note: note.trim() } : {}) });
        if (r.error) {
          signal('error');
          return fail(r.error);
        }
        signal('ok');
        const a = narrow<HubArrival>(r.data);
        if (a) setState((s) => ({ ...s, arrivals: replaceArrival(s.arrivals, a) }));
        pushToast({ tone: 'ok', icon: 'truck', title: t('mdp.toast.arrivalIn', { units: a ? unitsLine(a.unitKind, units, t) : String(units) }), detail: t('mdp.toast.arrivalInDetail') });
      });
    },
    [client, run, fail, pushToast],
  );

  /** D11 — the store's empties counted out at the door, to whoever brought them (the user, 2026-10-26; no van presumed, 2026-10-27). */
  const emptiesBack = useCallback(
    async (units: number) => {
      const at = arrivalAt();
      if (!client || !at) return;
      await run('arrival-empties', async () => {
        const r = await client.api.emptiesBack(at.mdpId, at.id, units);
        if (r.error) return fail(r.error);
        const a = narrow<HubArrival>(r.data);
        if (a) setState((s) => ({ ...s, arrivals: replaceArrival(s.arrivals, a) }));
        pushToast({ tone: 'ok', icon: 'truck', title: t('mdp.toast.emptiesBack', { units: a ? unitsLine(a.unitKind, units, t) : String(units) }) });
      });
    },
    [client, run, fail, pushToast],
  );

  /**
   * One parcel scanned in off the units, by its label — our QR, its tracking key, or its own barcode (the box finds the
   * parcel by it). From that scan it is the hub's: it joins the parcels waiting for their sort. The last one ends it.
   */
  const scanArrival = useCallback(
    async (override?: string) => {
      const at = arrivalAt();
      const code = (override ?? stateRef.current.form.arrivalCode).trim().toUpperCase();
      if (!client || !at || !code) return;
      await run('arrival-scan', async () => {
        const r = await client.api.scanArrival(at.mdpId, at.id, code);
        if (r.error) {
          signal('error');
          // A code not on this arrival leaves the box empty for the next one — a hand scanner types into what is there;
          // the refusal names the code.
          setState((s) => ({ ...s, arrivalScan: null, form: r.error!.code === 'NOT_FOUND' ? { ...s.form, arrivalCode: '' } : s.form }));
          return fail(r.error);
        }
        const v = narrow<HubArrivalScan>(r.data);
        if (!v) return;
        signal(v.already ? 'warn' : 'ok');
        setState((s) => ({
          ...s,
          arrivals: replaceArrival(s.arrivals, v.arrival),
          arrivalScan: { arrivalId: at.id, parcelId: v.parcelId, destination: v.destination, already: v.already },
          form: { ...s.form, arrivalCode: '' },
          queue: v.already ? s.queue : addToQueue(s.queue, [v.parcelId]),
        }));
        if (v.arrival.state === 'received') {
          pushToast({ tone: 'ok', icon: 'check', title: t('mdp.toast.arrivalAllIn', { n: v.arrival.scannedCount }), detail: t('mdp.toast.arrivalAllInDetail') });
          await refresh();
        }
      });
    },
    [client, run, fail, pushToast, refresh],
  );

  /** Scanning finished by hand: what was booked and not scanned did not come — still the store's, which is told. */
  const finishArrival = useCallback(async () => {
    const at = arrivalAt();
    if (!client || !at) return;
    await run('arrival-finish', async () => {
      const r = await client.api.finishArrival(at.mdpId, at.id);
      if (r.error) {
        signal('error');
        return fail(r.error);
      }
      signal('ok');
      const a = narrow<HubArrival>(r.data);
      if (a) setState((s) => ({ ...s, arrivals: replaceArrival(s.arrivals, a) }));
      const missing = a?.finished?.missing.length ?? 0;
      pushToast({
        tone: missing ? 'warn' : 'ok',
        icon: 'truck',
        title: t('mdp.toast.arrivalFinished', { done: a?.scannedCount ?? 0, all: a ? onIt(a).length : 0 }),
        detail: t(missing ? 'mdp.toast.arrivalFinishedMissing' : 'mdp.toast.arrivalAllInDetail'),
      });
      await refresh();
    });
  }, [client, run, fail, pushToast, refresh]);

  /** Its day is over on the hub's clock and nothing came: said, the store is told and books its parcels again. */
  const missedArrival = useCallback(async () => {
    const at = arrivalAt();
    if (!client || !at) return;
    await run('arrival-missed', async () => {
      const r = await client.api.missedArrival(at.mdpId, at.id);
      if (r.error) {
        signal('error');
        return fail(r.error);
      }
      signal('ok');
      const a = narrow<HubArrival>(r.data);
      if (a) setState((s) => ({ ...s, arrivals: replaceArrival(s.arrivals, a) }));
      pushToast({ tone: 'ok', icon: 'check', title: t('mdp.toast.arrivalMissed'), detail: t('mdp.toast.arrivalMissedDetail') });
    });
  }, [client, run, fail, pushToast]);

  /**
   * The hub's word that it takes stores' parcels in bulk — its days and hours, its doors — or that it no longer does. Its
   * owner's (the server refuses its people). Answers with the refusal, for the sheet to show where it was asked.
   */
  const setBulk = useCallback(
    async (body: { open: boolean; hours?: Record<string, { open: string; close: string } | null> | null; doors?: number | null; fees?: Record<string, number | null> | null }): Promise<{ error: SbgError | null }> => {
      const hub = stateRef.current.hub;
      if (!client || !hub) return { error: null };
      let error: SbgError | null = null;
      await run('bulk', async () => {
        const r = await client.api.setBulk(hub.mdpId, body);
        if (r.error) {
          error = r.error;
          return;
        }
        const bulk = narrow<{ bulk?: HubBulk }>(r.data)?.bulk;
        // The new word in place of the old; the arrivals and the opening hours stay as they were read.
        setState((s) => {
          const { bulk: _was, ...rest } = s.arrivals ?? { arrivals: [] };
          return { ...s, arrivals: { ...rest, ...(bulk ? { bulk } : {}) } };
        });
        // 2026-12-15 — a receiving fee above the ceiling waits for staff (E3): said as a sort fee's wait is said.
        const waits = Boolean(body.fees && bulk?.asked && Object.keys(bulk.asked).length);
        pushToast(waits ? { tone: 'info', icon: 'wallet', title: t('mdp.toast.feeAskedTitle'), detail: t('mdp.toast.feeAskedDetail') } : { tone: 'ok', icon: 'check', title: t(bulk ? 'mdp.bulk.saved' : 'mdp.bulk.stopped') });
      });
      return { error };
    },
    [client, run, pushToast],
  );

  /** Round 40 — the hub's own phones and browsers, in Settings: read and forgotten as the shop's are. */
  /** 2026-11-03 — "Your SeeBuyGet apps" in the picture menu: the shop or the store this email signs in to, opened here. */
  const myApps = useMemo(() => (client ? myAppsApi((path) => client.client.sbg.request((raw) => raw.GET(path as never) as never), (path, body) => client.client.sbg.request((raw) => raw.POST(path as never, { body } as never) as never), readEmail, 'hub') : undefined), [client]);

  const hubDevices = useMemo(
    () => (client ? shopDevicesApi((path, body) => client.client.sbg.request((raw) => raw.POST(path as never, { body } as never) as never), readEmail, 'hub') : undefined),
    [client],
  );

  return {
    state,
    // The raw client, for the shared account menu — the account is the PERSON, so the surface behind it
    // is the same one every other app talks to and this app holds no opinion about it.
    sbg: client?.client.sbg ?? null,
    // 2026-11-02 — the hub's bell, as the shop's: what the network tells the hub had nowhere to show.
    notifications: client?.notifications ?? null,
    /** The paper being shown in the slide-up: a called-off parcel's new label. */
    paper,
    actions: {
      refresh,
      signIn,
      unlock,
      signInInstead,
      confirmDevice,
      devicePaired,
      computerConnected,
      giveDevicePhone,
      cancelDeviceAsk,
      hubDevices,
      myApps,
      /** 2026-12-08 — a page made on the phone (the bays' cards), in the slide-up as it will print. */
      showPage: (title: string, html: string) => showPaper(title, async () => ({ paper: { kind: 'page' as const, html } })),
      signOut,
      signOutSaying,
      idleOut,
      leaveWhoIsWorking,
      enterAsStaff,
      people,
      adoptToken,
      forgot,
      reset,
      go,
      setForm,
      pickSortId,
      openTamper,
      setTamper,
      uploadPhoto,
      uploadPaper,
      unsentPapers,
      submitTamper,
      pickLoadCode,
      submitDrop,
      lookDropBag,
      reportBag,
      closeBag,
      submitSort,
      sortWaitsForSignal,
      skipPut,
      moveDone,
      printNewLabel,
      thermalNewLabel,
      dismissRelabel,
      handToDriver,
      dismissAside,
      submitLoad,
      loadScanned,
      finishLoadOut,
      closeLoadOut,
      otherDriver,
      resumeLoad,
      submitNewTote,
      reloadNewToteTag,
      printBagTag,
      renewBagTag,
      bagTypingClosed,
      readBadge,
      checkBadgeId,
      thermalBagTag,
      sendPapers,
      setPrice,
      renameHub,
      setHubLocation,
      setHubAddress,
      openArrival,
      receiveArrival,
      emptiesBack,
      scanArrival,
      finishArrival,
      missedArrival,
      setBulk,
      pushToast,
      dismissToast,
      readEmail,
    },
  };
}

export type MdpActions = ReturnType<typeof useMdpApp>['actions'];
