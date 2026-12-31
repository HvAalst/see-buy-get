import { pathDone } from '../../shared/steps';
import { useSignInAgain } from '../../shared/signInAgain';
import type { TelemetryView } from './screens/TelemetryStrip';
import { offerPasskeyAfterCode } from '../../shared/account/PasskeyOffer';
import { forgetForms } from '../../shared/keptForm';
import { gateDone } from './gateForms';
import type { KeptWhere } from './screens/EndShiftSheet';
import { rememberWay, type CodeWay } from '../../shared/account/CodeWays';
import { energyWord } from '../../shared/vehicleEnergy';
import { discard, drain, onOutboxChange, onOutboxSent, outboxItems, sendAgainWith } from '../../shared/outbox';
import { whyStuck } from '../../shared/outboxWhy';
import { onLaunch } from '../../shared/launch';
import { holdPhoto, mayHold } from '../../shared/heldPhotos';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { asksForEmail, isPinReset } from '../../shared/account/recovery';
import { readerHeaders, saidError, signInEnded, type SbgError } from '../../lib/sbg';
import { stickerProof, stickerScanned } from '../../shared/sticker';
import type { CheckResultView, CheckSheetView } from './screens/VehicleCheck';
import type { BreakdownView, HandOverWaitingView, TakeOverView, TakenOverView } from './screens/Breakdown';
import type { IconName } from '../../shared/ui/Icon';
import type { HeldByAuthorityView } from '../../shared/heldByAuthority';
import { forgetFiles, keepFile, keptFileMark } from '../../shared/keptFiles';
import { forgetPapers, invoicePaperRef, keepPaper, keptPaper, manifestPaperRef, needsKeeping, noteMark } from '../../shared/keptPapers';
import type { CustodyCapView } from '../../shared/custodyCap';
import { choosePin, createDriverClient, driverConfig, driverSession, isMintSourced, isSignInRequired, narrow, purgeDriverTokens, requestPhoneCode, verifyPhoneCode, type DriverClient } from './api';
import { adoptDidFromUrl, clearDid, forgetTrips, keepTrips, keptTrips, markNearPending, nearPending, saveDid, saveNearEarn, saveRadius, saveRoute, savedNearEarn, savedRadius, savedRoute } from './storage';
import type {
  BoardRow,
  ClaimsView,
  DriverJobRow,
  DriverJobsSummary,
  DriverRecord,
  LoadBagView,
  DeclaredLegView,
  GeocodeResult,
  RecentVehicleView,
  RideAloneTerms,
  ExpectedLoadView,
  AheadView,
  OfferView,
  RatesView,
  RoadConstraint,
  SavedRoute,
  SessionView,
  SuggestView,
  VehicleView,
} from './types';
import type { DepartureView, StillComing } from './types';
import type { LiveTagRead } from '../../shared/ui/LiveBagTag';
import type { BadgePhotoNow } from '../../shared/ui/BadgePhotoShown';
import { startOf, tripsInOrder, withTrip, type SavedTrip } from './trips';
import { atLegEnd, legOf } from './arrival';
import type { SaidPassage } from './passage';
import { boardOriginPin, cardReader, cardWords, DEFAULT_WORK_RADIUS_KM, endAboardRefusal, endPathOf, type EndShiftAnswer, keptEndRefused, lastReadingBreached, leftDetail, minEarnFilter, nearOnOpen, originReady, secondLook, workRadius } from './logic';
import { pinAfterRename, type GeoPoint, type PinSource } from '../../shared/geo';
import { currentPosition, handoverFix, herePosition } from '../../shared/position';
import { usePlaceReport } from './placeReport';
import { formatDate, t } from '../../shared/i18n';
import { downscaleImage } from '../../shared/media';
import { uploadFailureSentence, refusalSentence } from '../../shared/ui/ErrorNote';
import type { Uploaded } from '../../shared/upload';
import { triggerDownload } from '../../shared/download';
import type { MediaKind } from '../../lib/sbg/personas/media';
import type { HeldProblem } from './screens/HeldProblems';
import type { RoadLoadView } from './screens/RoadLoad';
import type { DeclaredLegBody } from '../../lib/sbg/personas/driver';
import type { components } from '../../lib/sbg/schema';

/** A fleet that has offered this driver a place, and what has to be finished before saying yes — as the server says it. */
export type FleetOffer = components['schemas']['DriverOfferView'];

export type Screen = 'home' | 'route' | 'offers' | 'loads' | 'earnings' | 'board';

/** FB1 — the operator's own reach on the board. `null` is not "no filter chosen yet": it IS the choice, and
 *  it means the whole market. There is no platform clamp here; 15 km governs interruptions, not browsing. */
export type BoardReach = number | null;
export const BOARD_REACHES: BoardReach[] = [25, 100, 300, null];

/* --- R5: the driver jobs + earnings register query --- */
export interface JobsQuery {
  q: string;
  status: '' | 'available' | 'claimed' | 'in_transit' | 'delivered';
  paid: '' | 'paid' | 'unpaid';
  from: string;
  to: string;
  sort: 'newest' | 'oldest' | 'earn_desc' | 'earn_asc';
  offset: number;
}
export const JOBS_LIMIT = 20;
export const INITIAL_JOBS_QUERY: JobsQuery = { q: '', status: '', paid: '', from: '', to: '', sort: 'newest', offset: 0 };
export function jobsApiQuery(q: JobsQuery) {
  return { q: q.q || undefined, status: q.status || undefined, paid: q.paid || undefined, from: q.from || undefined, to: q.to || undefined, sort: q.sort, limit: String(JOBS_LIMIT), offset: String(q.offset) };
}
export type Phase = 'boot' | 'signin' | 'ready' | 'outdated';

export interface Toast {
  id: number;
  tone: 'ok' | 'info' | 'warn' | 'danger';
  /** A name from the monoline set — never a glyph, so an emoji cannot reach the icon slot. */
  icon?: IconName;
  title: string;
  detail?: string;
}

export interface DriverState {
  phase: Phase;
  /* No `did` here on purpose: identity lives in the `did` useState alone. Two copies of the
     same fact drift, and the copy nothing reads drifts silently. */
  screen: Screen;
  driver: DriverRecord | null;
  session: SessionView;
  vehicle: VehicleView | null;
  remaining: number;
  /** Bag spaces left in the hold — on a line-haul this is usually what binds, not the kilos. */
  remainingTotes: number | null;
  claims: ClaimsView['claims'];
  /** 2026-11-06 — parcels handed to this driver loose, each with its shop. */
  loose: NonNullable<ClaimsView['loose']>;
  rates: RatesView | null;
  /** Round 38 — where this rider stands under their company's custody cap. Null until read; `capped` false when none applies. */
  custodyCap: CustodyCapView | null;
  offers: OfferView[];
  /** F3 — lots still filling along the declared route. Advisory: nothing here can be claimed. */
  expected: ExpectedLoadView[];
  /** 2026-11-05 — parcels coming in at shops on this road, to take on ahead (pre-drop-off). */
  ahead: AheadView[];
  offerIndex: number;
  route: SavedRoute | null;
  /** The roads this driver has declared before, newest first — offered instead of naming two places daily. */
  legs: DeclaredLegView[];
  /** F3 — the scheduled runs the fleet has put this driver on. Empty for a driver on no line. */
  departures: DepartureView[];
  /** The vehicles this driver has driven before — so the day can start over a coffee, not at the bus. */
  vehicles: RecentVehicleView[];
  /** Fleets that have offered this driver a place. Only they can answer one, and only from this sign-in. */
  fleetOffers: FleetOffer[];
  /** The coming days their fleet has said who drives, and whether they do. Empty in no fleet, or where nobody has said. */
  rosterDays: Array<{ day: string; rostered: boolean }>;
  /** What riding for themselves would take — read only for a driver who is in no fleet; null for everybody else. */
  rideAlone: RideAloneTerms | null;
  /** R5 — the driver jobs + earnings register (a filtered/paged page + the current view's totals). */
  jobs: DriverJobRow[];
  jobsTotal: number;
  jobsState: 'idle' | 'loading' | 'ready' | 'error';
  jobsQuery: JobsQuery;
  jobsSummary: DriverJobsSummary | null;
  /** FB1 — the open board: the whole market, each row carrying why it can or cannot be taken. */
  board: BoardRow[];
  boardState: 'idle' | 'loading' | 'ready' | 'error';
  /** The operator's own reach. null = the whole market, which is the default: we do not narrow it for them. */
  boardReach: BoardReach;
  /** Where the board was priced FROM — the browsing origin, which is NOT necessarily where the driver is.
   *  Null until one is available: the board cannot be honest without one, because every distance, price and
   *  the whole sort order are relative to it. */
  boardFrom: { lat: number; lng: number } | null;
  /**
   * FB3a — the place the operator chose to look from. `null` means "wherever I am", which is the default.
   *
   * The board's whole subject is REPOSITIONING — take the marginal load because it puts you where the good
   * one is — and an operator cannot ask that question about anywhere but their own doorstep while the origin
   * is the GPS. Deciding whether to run to Mombasa happens at the coffee table in Nairobi.
   */
  boardOrigin: CustomPlace | null;
  /** The half-typed place in the origin picker. Separate from `boardOrigin` so the board is not refetched
   *  against a pin the operator is still moving. */
  boardPlace: CustomPlace;
  /** The crowd-sourced road map around the driver: what other drivers have reported, never a survey. */
  road: RoadConstraint[];
  /**
   * 2026-11-12 — the driver's saved trips (the owner: "much like an alarm"); null until read. 2026-12-03 — and their routes
   * with no days: one list, the way a driver says where they are going. What the phone kept is shown until the server answers.
   */
  trips: SavedTrip[] | null;
  /** Why the list could not be read, while it could not: said on the list with a way to ask again, never an empty screen. */
  tripsError: SbgError | null;
  /** 2026-11-15 — loads delivered whose pay is held for a problem the sender reported; null until read (the hold). */
  heldProblems: HeldProblem[] | null;
  /** 2026-11-23 — the road route's load, for a driver of the fleet that runs one; null until read (step 3c). */
  roadLoad: RoadLoadView | null;
  /** 2026-11-24 — the GPS watch of RO e-Transport, as the server said with the last position sent; null where none. */
  telemetry: TelemetryView | null;
  /** A trip whose bell was tapped off shift: run once the shift starts. */
  pendingTrip: SavedTrip | null;
  /** 2026-12-22 — the road (its declaredAt) whose "You're at …" card was put away: not said again for it. */
  arrivalPutAway: string | null;
  roadState: 'idle' | 'loading' | 'error' | 'ready';
  /**
   * CL5 — whether a photograph of an official document may be kept in this country, and the notice the
   * person must agree to. Absent until asked; NEVER assumed true, because assuming it invites a picture
   * we then have to refuse.
   */
  observationNotice: { country?: string; mayHoldEvidence: boolean; version: string; text: string } | null;
  observations: Array<{ observationId: string; subject: string; place: string; happenedOn: string; tier: 'told' | 'evidenced' }>;
  /** Where that list was read from. Null until the phone gives a fix — the distances need one. */
  roadAt: { lat: number; lng: number } | null;
  /** Round 14 — the last border or hub step said on this phone, per load: shown at once, with or without a signal. */
  said: Record<string, SaidPassage>;
  /** Held by an authority, or let go (null), as said on this phone per load: shown at once, with or without a signal. */
  held: Record<string, HeldByAuthorityView | null>;
  /** 2026-12-23 — when a late load comes, as said on this phone and not yet read back from the server. */
  coming: Record<string, { when: StillComing; at: string }>;
  /** Screen-level failure — rendered as an ErrorNote, never as a raw string. */
  error: SbgError | null;
  toasts: Toast[];
  /** Key of the single in-flight mutation. Every mutating control reads this. */
  busy: string | null;
  refreshing: boolean;
  /** A refresh failed for want of network; what is on screen is the last known truth. */
  stale: boolean;
  /** What is typed before a shift and for a search: the vehicle's code, and for "Loads near me" how far and the least a load must pay. */
  form: {
    /** The sticker as scanned (`<number>:<secret>`, the secret never shown), or its number typed. */
    vehicleQr: string;
    /** 2026-12-03 — the check code under the sticker's QR code, typed with its number when the camera cannot read it. */
    vehicleCheck: string;
    /** The least a load near me must pay, as typed; kept on the phone. A route keeps its own. */
    minEarn: string;
    /** The patch, in km; kept on the phone. */
    radiusKm: number;
  };
}

/** A place the driver named and pinned themselves. `from` records whether the pin outlives a rename. */
export interface CustomPlace {
  label: string;
  pin: GeoPoint | null;
  from: PinSource;
}

/** 2026-12-03 — "Loads near me" goes to the account this long after the last change: one send for five taps of "+". */
const NEAR_SEND_AFTER_MS = 1_200;

const EMPTY_PLACE: CustomPlace = { label: '', pin: null, from: null };
const EMPTY_FORM = {
  vehicleQr: '',
  vehicleCheck: '',
  minEarn: '',
  radiusKm: DEFAULT_WORK_RADIUS_KM,
};

const INITIAL: DriverState = {
  phase: 'boot',
  screen: 'home',
  driver: null,
  session: { active: false },
  vehicle: null,
  remaining: 0,
  remainingTotes: null,
  claims: [],
  loose: [],
  rates: null,
  custodyCap: null,
  offers: [],
  expected: [],
  ahead: [],
  offerIndex: 0,
  route: null,
  legs: [],
  departures: [],
  rosterDays: [],
  vehicles: [],
  fleetOffers: [],
  rideAlone: null,
  jobs: [],
  jobsTotal: 0,
  jobsState: 'idle',
  jobsQuery: INITIAL_JOBS_QUERY,
  jobsSummary: null,
  board: [],
  boardState: 'idle',
  boardReach: null, // the whole market until the operator says otherwise
  boardFrom: null,
  boardOrigin: null, // …and from where they are, until they say otherwise
  boardPlace: { ...EMPTY_PLACE },
  road: [],
  trips: null,
  tripsError: null,
  heldProblems: null,
  roadLoad: null,
  telemetry: null,
  pendingTrip: null,
  arrivalPutAway: null,
  roadState: 'idle',
  observationNotice: null,
  observations: [],
  roadAt: null,
  said: {},
  held: {},
  coming: {},
  error: null,
  toasts: [],
  busy: null,
  refreshing: false,
  stale: false,
  form: { ...EMPTY_FORM },
};

const isOffline = (e: SbgError) => e.code === 'NETWORK' || e.code === 'OFFLINE' || e.code === 'TIMEOUT';

/**
 * Where a failure leaves the shell.
 *
 * 'boot' renders a bare spinner — no error, no retry, no sign-out. Leaving the app there was the
 * boot hang: ANY non-NOT_FOUND failure of the first `me()` (offline cold start, timeout, 500, 403,
 * a failed mint) pinned it forever, because nothing ever re-entered `refresh`. A failure must
 * always land on a screen that can explain itself and offer a way out, so 'boot' is promoted to
 * 'ready': the shell then renders the ErrorNote (with its Try again) and the sign-out control.
 *
 * Exported and pure so the rule is unit-tested rather than trusted.
 */
export function phaseAfterFailure(phase: Phase, code: string): Phase {
  if (code === 'CLIENT_OUTDATED') return 'outdated'; // a 426 is a full-screen gate, never a note
  return phase === 'boot' ? 'ready' : phase;
}

/** Haptic confirmation for a completed mutation — audible feedback a driver feels, not reads. */
function buzz(): void {
  try {
    navigator.vibrate?.(120);
  } catch {
    /* unsupported */
  }
}

/** The offers a search for work found, on screen from the first (a route's, near the driver, or a second look). */
function withOffers(s: DriverState, v: SuggestView | undefined): DriverState {
  return {
    ...s,
    // REP4 — keep the freight-pause flag in lock-step with THESE offers (suggest returns the live verdict),
    // so the "freight is paused" note never lags the marketplace it explains.
    driver: s.driver && v?.freightPaused != null ? { ...s.driver, freightPaused: v.freightPaused } : s.driver,
    remaining: v?.remainingCapacityKg ?? s.remaining,
    remainingTotes: v?.remainingTotes ?? s.remainingTotes,
    offers: v?.offers ?? [],
    expected: v?.expected ?? [],
    ahead: v?.ahead ?? [],
    offerIndex: 0,
    screen: 'offers',
  };
}

/**
 * `makeClient`: how the app reaches the server for a driver — the real client, or (2026-12-03) the stand-in server a test
 * runs the whole app against (driver/hookHarness.ts), so what it does over time is run, not read from its source.
 */
export function useDriverApp(makeClient: (did: string) => DriverClient = createDriverClient) {
  const [state, setState] = useState<DriverState>(INITIAL);

  const [did, setDid] = useState<string | null>(null);
  const client = useMemo(() => (did ? makeClient(did) : null), [did, makeClient]);
  const toastSeq = useRef(0);
  const toastTimers = useRef(new Set<number>());

  /* ---------------------------------------------------------------- toasts */

  const pushToast = useCallback((toast: Omit<Toast, 'id'>) => {
    const id = ++toastSeq.current;
    setState((s) => ({ ...s, toasts: [...s.toasts, { ...toast, id }] }));
    // A queue, not the legacy one-shot banner: the old `state.msg` was spliced in at render
    // and cleared immediately, so any unrelated re-render ate the message before it was read.
    // The handle is tracked so unmount can cancel it — an uncancelled 5.2s timer fires setState
    // on a dead component (and a sign-out leaves a queue of them still pending).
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

  /**
   * One place decides what a failure means to the shell:
   *  - 426 CLIENT_OUTDATED is a full-screen gate, never a toast — the app is not usable;
   *  - offline/timeout marks the screen stale and KEEPS the last known data, because
   *    wiping a driver's claimed loads because a tunnel ate one request is unacceptable;
   *  - anything else becomes a rendered ErrorNote;
   *  - and it ALWAYS lands on a screen that renders (see `phaseAfterFailure`).
   *
   * It deliberately does NOT touch `busy`. Releasing the single-flight lock here freed every
   * control while the action was still running — a failed claim re-enabled the deck during its
   * own trailing refresh, so a second claim could be fired into the same offer. `run()`'s
   * `finally` owns that lock, from first tap to last await, and nothing else may clear it.
   */
  const fail = useCallback((error: SbgError) => {
    // A shift that ended (or a PIN changed on another phone) is not an error on this screen: back to sign-in,
    // with nothing of the last driver's left behind on a phone that may be changing hands.
    if (isSignInRequired(error)) {
      purgeDriverTokens(null);
      clearDid();
      setDid(null);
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

  /** Ticket of the newest refresh. An older one that finishes late is not allowed to commit. */
  const refreshEpoch = useRef(0);
  /** How many refreshes are on the wire — background recovery never stacks another one. */
  const refreshesRunning = useRef(0);

  /**
   * The boot/refresh sequence, in the legacy order: me → session → (claims, rates) → ping.
   * Rates soft-fail (the screen is still usable without a benchmark) and ping is
   * fire-and-forget (it feeds the fleet map; a driver never waits on it).
   *
   * Re-entrancy: refreshes DO overlap — a mutation's trailing refresh can race a foreground or
   * `online` retry — so each takes an epoch and only the newest may write. Without that, an
   * older refresh reaching its terminal setState after a newer one resurrects the data it read
   * before the mutation landed (claims that are gone, capacity that is wrong).
   */
  /** A shift end still in the outbox: the driver ended it with no signal, and the phone is the record until it sends. */
  const endQueued = useCallback(() => outboxItems().some((i) => i.path === endPathOf(did ?? '') && i.state !== 'blocked'), [did]);

  /**
   * THE PAPERS KEPT ON THE PHONE (shared/keptPapers.ts): the consignment note of each load of theirs, claimed or on the
   * road, fetched while there is signal and again once it changed; the notes of loads no longer theirs forgotten. Read
   * only after the loads were: a refresh that failed, or a shift that ended, forgets nothing.
   */
  const listsComing = useRef(new Set<string>()); // the packing lists being fetched now: a refresh meanwhile starts none again
  const listsFor = useRef<string | null>(null); // the driver they are fetched for; nobody, from the moment they sign out
  const keepLists = useCallback(
    async (mine: ClaimsView['claims']) => {
      if (!client || !did) return;
      listsFor.current = did;
      const lists = mine.filter((c) => c.ownPackingList);
      await forgetFiles(did, lists.map((c) => c.ref));
      for (const c of lists) {
        const which = c.ownPackingList!.at;
        if (listsComing.current.has(c.ref) || (await keptFileMark(did, c.ref)) === which) continue;
        listsComing.current.add(c.ref);
        try {
          const r = await client.api.freightPackingList(c.ref);
          if (r.error && isOffline(r.error)) return; // no signal now: the copies there are stay as they are
          // Signed out while it came, or while it was being written: nothing of theirs is left on the phone.
          if (r.data instanceof Blob && listsFor.current === did) await keepFile(did, c.ref, r.data, which);
          if (listsFor.current !== did) return void (await forgetFiles(did));
        } finally {
          listsComing.current.delete(c.ref);
        }
      }
    },
    [client, did],
  );

  const keepNotes = useCallback(
    async (claims: ClaimsView['claims']) => {
      if (!client || !did) return;
      const mine = claims.filter((c) => c.kind === 'freight' && (c.status === 'claimed' || c.status === 'in_transit'));
      // Round 38 — the invoice of a load carried across a border, kept beside its note; every other copy forgotten.
      const invoices = mine.filter((c) => c.invoiceToShow);
      // 2026-11-10 — and the border manifest of a load across Moyale, kept beside them.
      const manifests = mine.filter((c) => c.borderManifest?.toShow);
      // 2026-12-24 — and the packing list its sender attached, a file: beside the note, not after it, as it may be megabytes.
      void keepLists(mine);
      forgetPapers(did, [...mine.map((c) => c.ref), ...invoices.map((c) => invoicePaperRef(c.ref)), ...manifests.map((c) => manifestPaperRef(c.ref))]);
      for (const c of mine) {
        if (!needsKeeping(keptPaper(did, c.ref), noteMark(c))) continue;
        const r = await client.api.freightNote(c.ref);
        if (r.error) return; // no signal now: the copies there are stay as they are
        const doc = (r as { data?: unknown }).data;
        keepPaper(did, c.ref, typeof doc === 'string' ? doc : String(doc ?? ''), noteMark(c));
      }
      for (const c of invoices) {
        const ref = invoicePaperRef(c.ref);
        if (!needsKeeping(keptPaper(did, ref), c.status)) continue;
        const r = await client.api.freightInvoice(c.ref);
        if (r.error) return;
        const doc = (r as { data?: unknown }).data;
        keepPaper(did, ref, typeof doc === 'string' ? doc : String(doc ?? ''), c.status);
      }
      for (const c of manifests) {
        const ref = manifestPaperRef(c.ref);
        if (!needsKeeping(keptPaper(did, ref), c.status)) continue;
        const r = await client.api.freightManifest(c.ref);
        if (r.error) return;
        const doc = (r as { data?: unknown }).data;
        keepPaper(did, ref, typeof doc === 'string' ? doc : String(doc ?? ''), c.status);
      }
    },
    [client, did, keepLists],
  );

  /**
   * 2026-12-03 — "LOADS NEAR ME" SENT TO THE ACCOUNT, so a new phone has it. Marked as not yet sent first: should the send
   * fail, or the app close before it lands, the phone's is the newer and goes up at the next open (`nearOnOpen`). A send
   * overtaken by a later change leaves the mark for the later one to clear.
   */
  const nearSeq = useRef(0);
  const nearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sendNear = useCallback(
    async (radiusKm: number, minEarn: number | undefined) => {
      if (!client || !did) return;
      const mine = nearSeq.current;
      markNearPending(did, true);
      const r = await client.api.setNear(did, radiusKm, minEarn ?? 0);
      if (!r.error && mine === nearSeq.current) markNearPending(did, false);
    },
    [client, did],
  );

  const refresh = useCallback(async () => {
    if (!client || !did) return;
    const epoch = ++refreshEpoch.current;
    const superseded = () => epoch !== refreshEpoch.current;

    refreshesRunning.current += 1;
    setState((s) => ({ ...s, refreshing: true }));
    try {
      const meR = await client.api.me(did);
      if (superseded()) return;
      if (meR.error) {
        /**
         * Erasing the driver's ID is destructive, so it must fire ONLY on a real identity problem:
         *  - the endpoint itself answered NOT_FOUND (the driver record is genuinely gone), or
         *  - the MINT rejected the ID as unknown (the backend answers 400 there, not 404).
         * A mint-sourced 404 must NOT qualify: a wrong VITE_SBG_API, a moved proxy path or an HTML
         * 404 page looks identical to a deleted driver, and one misrouted deploy would then sign out
         * every driver in the field and delete the ID they signed in with.
         */
        const identityGone = meR.error.code === 'NOT_FOUND' && !isMintSourced(meR.error);
        if (identityGone) {
          clearDid();
          client.client.session.clear();
          purgeDriverTokens(null);
          setState((s) => ({ ...INITIAL, phase: 'signin', error: meR.error, toasts: s.toasts }));
          setDid(null);
          return;
        }
        fail(meR.error);
        return;
      }
      const driver = narrow<DriverRecord>(meR.data);

      const sesR = await client.api.session(did);
      if (superseded()) return;
      if (sesR.error) {
        setState((s) => ({ ...s, driver, phase: 'ready' }));
        fail(sesR.error);
        return;
      }
      // A read from memory still says "on shift" after the driver ended it in a dead spot; the queued end wins.
      const session = endQueued() ? { active: false } : (narrow<SessionView>(sesR.data) ?? { active: false });

      let vehicle: VehicleView | null = null;
      let remaining = 0;
      let remainingTotes: number | null = null;
      let claims: ClaimsView['claims'] = [];
      let loose: NonNullable<ClaimsView['loose']> = [];
      let rates: RatesView | null = null;

      if (session.active && session.vehicle) {
        vehicle = session.vehicle;
        const clR = await client.api.claims(did);
        if (superseded()) return;
        if (clR.error) {
          setState((s) => ({ ...s, driver, session, vehicle, phase: 'ready' }));
          fail(clR.error);
          return;
        }
        const cv = narrow<ClaimsView>(clR.data);
        remaining = cv?.remainingCapacityKg ?? 0;
        remainingTotes = cv?.remainingTotes ?? null;
        claims = cv?.claims ?? [];
        loose = cv?.loose ?? [];
        // The papers kept on the phone: each load of theirs, its note fetched while there is signal. Not awaited.
        void keepNotes(claims);

        // Network per-km benchmark (vehicles roam, so no lat/lng). Soft-fail by design.
        const rtR = await client.api.vehicleRates();
        if (superseded()) return;
        rates = rtR.error ? null : narrow<RatesView>(rtR.data);
      }

      // The roads and the vehicles this driver has used before. Soft-fail both: not knowing the history only
      // costs them the shortcut, so it must never take down the boot that tells them whether they are on shift.
      const legsR = await client.api.driverLegs(did);
      if (superseded()) return;
      const legs = legsR.error ? [] : narrow<{ legs: DeclaredLegView[] }>(legsR.data)?.legs ?? [];

      const vehR = session.active ? null : await client.api.driverVehicles(did); // only the morning screen needs it
      if (superseded()) return;
      const vehicles = !vehR || vehR.error ? [] : narrow<{ vehicles: RecentVehicleView[] }>(vehR.data)?.vehicles ?? [];

      // F3 — the runs this driver is rostered on. Soft-fail like the rest of the history: an independent
      // courier is on no line at all, and a fleet that has not rostered anybody is the ordinary case.
      const depR = await client.api.driverDepartures(did);
      if (superseded()) return;
      const departures = depR.error ? [] : narrow<{ items: DepartureView[] }>(depR.data)?.items ?? [];

      // A fleet that wants this driver. Soft-fail: not hearing of an offer must never stop the day from starting.
      const offR = await client.api.fleetOffers(did);
      if (superseded()) return;
      const fleetOffers = offR.error ? [] : narrow<FleetOffer[]>(offR.data) ?? [];

      // Their days on the fleet's roster. Soft-fail: a roster is the office's planning, never a gate on the day.
      let rosterDays: Array<{ day: string; rostered: boolean }> = [];
      if (driver?.managerDid) {
        const rosR = await client.api.driverRoster(did);
        if (superseded()) return;
        rosterDays = rosR.error ? [] : narrow<{ days: Array<{ day: string; rostered: boolean }> }>(rosR.data)?.days ?? [];
      }

      // In no fleet: the other way back onto the road, and whether this app can offer it. Soft-fail to "not said"
      // — the sheet then shows only how a fleet takes somebody on, which is still true.
      // Round 38 — the custody cap: only an independent rider can be under one. Soft, kept from the last good read.
      const capR = driver && !driver.managerDid ? await client.api.custodyCap() : null;
      if (superseded()) return;
      const custodyCap = !capR ? null : capR.error ? undefined : narrow<CustodyCapView>(capR.data) ?? null;

      let rideAlone: RideAloneTerms | null = null;
      if (driver && !driver.managerDid && driver.removedFrom) {
        const aloneR = await client.api.rideAloneTerms(did);
        if (superseded()) return;
        rideAlone = aloneR.error ? null : narrow<RideAloneTerms>(aloneR.data) ?? null;
      }

      // 2026-12-03 — "Loads near me": the account's, unless this phone holds a change the account has not had yet.
      const near = nearOnOpen(session.near, { radiusKm: savedRadius(did), minEarn: savedNearEarn(did) }, nearPending(did));
      if (session.near && !near.push) {
        saveRadius(did, near.radiusKm);
        saveNearEarn(did, near.minEarn);
      }

      setState((s) => ({
        ...s,
        phase: 'ready',
        driver,
        session,
        vehicle,
        departures,
        fleetOffers,
        rosterDays,
        rideAlone,
        remaining,
        remainingTotes,
        claims,
        loose,
        rates,
        custodyCap: custodyCap === undefined ? s.custodyCap : custodyCap,
        route: savedRoute(did),
        legs,
        vehicles,
        // The patch they used last, and the least they asked of it — a rider should find their own screen already set up
        // rather than configuring it every morning, on this phone or a new one. What is being typed is never written over.
        form: {
          ...s.form,
          radiusKm: near.radiusKm,
          minEarn: s.form.minEarn !== '' ? s.form.minEarn : String(near.minEarn ?? ''),
        },
        error: null,
        stale: false,
        refreshing: false,
        // A stale tab can still be sitting on offers/loads after the shift ended — send it home. Earnings and the
        // freight market are exempt (a driver reviews jobs + pay, and shops for work, OFF shift), matching the
        // ScreenRouter guard in app.tsx — the market was missing here, so a refresh threw a driver off it (2026-11-02).
        screen: !session.active && s.screen !== 'home' && s.screen !== 'earnings' && s.screen !== 'board' ? 'home' : s.screen,
        offers: session.active ? s.offers : [],
        expected: session.active ? s.expected : [],
        ahead: session.active ? s.ahead : [],
      }));

      if (near.push) void sendNear(near.radiusKm, near.minEarn);
      void client.api.ping(did);
    } finally {
      refreshesRunning.current -= 1;
    }
  }, [client, did, fail, endQueued, keepNotes, sendNear]);

  /**
   * WHERE THE DRIVER IS, sent while the shift lasts (placeReport.ts). The live fleet map, the market's read on supply and "a load on the
   * road you are on" all run on it.
   */
  usePlaceReport<{ telemetry?: TelemetryView; hours?: SessionView['hours'] }>({
    client,
    did,
    active: state.session.active,
    // 2026-11-24 — each position's answer says whether the run is watched for RO e-Transport, and how often to send.
    everyMinute: Boolean(state.telemetry?.everyMinute),
    // 2026-12-22 — at the end of the road said: "You're at …" at once (arrival.ts), signal or not; the server notes it from this position too.
    onPlace: (p) =>
      setState((s) => {
        const leg = legOf(s.session.assignment?.work);
        if (!leg || leg.arrivedAt || !atLegEnd(leg, p) || !s.session.assignment) return s;
        globalThis.navigator?.vibrate?.([200, 100, 200]);
        return { ...s, session: { ...s.session, assignment: { ...s.session.assignment, work: { ...leg, arrivedAt: new Date().toISOString() } } } };
      }),
    onAnswer: (said) => {
      const tm = said?.telemetry ?? null;
      setState((s) => (JSON.stringify(s.telemetry) === JSON.stringify(tm) ? s : { ...s, telemetry: tm }));
      // 2026-12-23 — and the hours as they stand: heard from where the vehicle stood all night, they rested, and the warning goes at once.
      const hours = said?.hours;
      if (hours) setState((s) => (s.session.active && JSON.stringify(s.session.hours) !== JSON.stringify(hours) ? { ...s, session: { ...s.session, hours } } : s));
    },
  });

  /**
   * A notification tap lands here: `?offer=<id>` opens THAT offer and nothing else.
   *
   * The point of the pop-up is one decision in one view, so arriving from it must not dump the driver on a
   * home screen to go and find the load again. The offer already lives on the server, so this works on a cold
   * start with no route declared — we fetch what is still awaiting an answer and open the card. The parameter
   * is stripped once used: a later refresh (or the driver simply re-opening the app) must not re-jump them
   * onto a load they have already dealt with.
   *
   * 2026-11-02 — read by shared/launch.ts, which takes it off the address and hands it here: "Open" under the offer's
   * notice in the bell lands on the same card, with no page loaded again (the owner: "a 'mark as read' or 'respond'
   * button"). Held until the driver is signed in and the app has loaded.
   */
  const linkedOffer = useRef<string | null>(null);
  const openOfferFromLink = useCallback(async () => {
    if (!client || !did) return;
    const offerId = linkedOffer.current;
    if (!offerId) return;
    linkedOffer.current = null;
    const r = await client.api.activeOffers(did);
    if (r.error) return; // the offer lapsed, or we are offline: the app opens where it normally would
    const offers = narrow<OfferView[]>(r.data) ?? [];
    const index = offers.findIndex((o) => o.offerId === offerId);
    if (index < 0) {
      // Someone else took it, or it expired while the phone was in a pocket: said, and where they look for another is open (2026-12-31).
      setState((s) => (s.session.active ? { ...s, screen: 'route' } : s));
      return pushToast({ tone: 'warn', icon: 'truck', title: t('driver.offers.gone') });
    }
    setState((s) => ({ ...s, offers, offerIndex: index, screen: 'offers' }));
  }, [client, did, pushToast]);
  // However the link came — the address the app opened at, or Open in the bell — it is held, and opened now if the app
  // is ready; on a cold start the boot below opens it once the driver is signed in and the app has loaded.
  const openOfferRef = useRef(openOfferFromLink);
  openOfferRef.current = openOfferFromLink;
  useEffect(
    () =>
      onLaunch('offer', (id) => {
        linkedOffer.current = id;
        void openOfferRef.current();
      }),
    [],
  );

  /* -------------------------------------------------------------- recovery */

  // Always-current handles, so the recovery listeners can be attached ONCE and still call the
  // newest refresh and read the newest state. Re-subscribing on every state change would
  // otherwise add and remove two window listeners on every keystroke.
  const refreshRef = useRef(refresh);
  const stateRef = useRef(state);
  useEffect(() => {
    refreshRef.current = refresh;
    stateRef.current = state;
  });

  /**
   * The way back in.
   *
   * A driver who opens the app in a dead spot, or whose phone slept through the failure, gets a
   * screen that has already given up. Coming back online, or bringing the app to the front, is
   * the moment to try again — and it costs one request. It stands down while a mutation owns the
   * app (its own trailing refresh is coming) and while a refresh is already on the wire.
   */
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const retry = () => {
      const s = stateRef.current;
      if (s.phase === 'signin' || s.phase === 'outdated') return; // nothing to retry into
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

  /* ------------------------------------------------------------- identity */

  useEffect(() => {
    // A DID arriving in `?driver=` is a (re-)sign-in — a shared phone may be changing hands — so
    // no token from an earlier driver may survive it. `adoptDidFromUrl()` also returns the STORED
    // DID on an ordinary cold start, which must keep its token (that is what makes the token
    // survive a navigation), hence the explicit look at the query string first.
    const fromUrl = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('driver') : null;
    const stored = adoptDidFromUrl();
    if (fromUrl) purgeDriverTokens(null);
    if (stored) setDid(stored);
    else setState((s) => ({ ...s, phase: 'signin' }));
  }, []);

  useEffect(() => {
    // Identity settled: drop every other driver's stored token. The per-DID key already stops a
    // foreign token being read; this stops it being kept.
    //
    // Guarded on `did`: this effect also runs on the FIRST render, when `did` is still null and
    // purging "all but null" would wipe the very token we just persisted — defeating the
    // survives-navigation guarantee and forcing a fresh mint on every cold start, which is a second
    // failure point on exactly the flaky links this app is built for.
    if (did) purgeDriverTokens(did);
    // Boot, then honour a notification tap — in that order, so the offer screen opens over a loaded app
    // rather than being overwritten by the refresh that follows it.
    if (client && did) void refresh().then(() => openOfferFromLink());
    // refresh is stable per (client, did)
  }, [client, did, refresh, openOfferFromLink]);

  /**
   * Phone + PIN. The SERVER finds the driver this phone was registered to and mints the token; it is seeded into
   * that driver's session. Resolves to whether it worked, so the screen can keep what was typed on a failure.
   */
  const signIn = useCallback(async (phone: string, pin: string): Promise<boolean> => {
    if (!phone.trim() || !pin.trim()) return false;
    const r = await driverSession(phone.trim(), pin.trim());
    if (r.error) {
      setState((s) => ({ ...s, error: r.error }));
      return false;
    }
    const signedIn = r.data!;
    pathDone('sign-in');
    // Whatever is in sessionStorage belongs to whoever used this phone before.
    client?.client.session.clear();
    purgeDriverTokens(null);
    saveDid(signedIn.did);
    await createDriverClient(signedIn.did).client.seed(signedIn.token);
    setState((s) => ({ ...INITIAL, phase: 'boot', toasts: s.toasts }));
    setDid(signedIn.did);
    return true;
  }, [client]);

  /** First time, or a forgotten PIN: send a code. Resolves to the code itself in a sandbox, `''` when it was sent, null on failure. */
  const sendPinCode = useCallback(async (phone: string, via?: CodeWay): Promise<string | null> => {
    const r = await requestPhoneCode(phone.trim(), via);
    if (r.error) {
      setState((s) => ({ ...s, error: r.error }));
      return null;
    }
    if (via) rememberWay(via);
    setState((s) => ({ ...s, error: null }));
    return r.data?.code ?? '';
  }, []);

  /**
   * The code proves the phone; the new PIN replaces any old one; then sign in with it.
   *
   * A FIRST PIN needs a recovery email, and only the server knows whether this person has one. So it is asked, and
   * `'email'` is the answer "ask them for it" — a next step, not an error. The phone code is spent the moment it is
   * checked and the proof it bought lasts half an hour, so the second call must not check it again.
   */
  const verifiedPhone = useRef('');
  const setPinAndSignIn = useCallback(async (phone: string, code: string, pin: string, recovery?: { email: string; code: string }): Promise<'ok' | 'email' | 'email-reset' | 'failed'> => {
    const number = phone.trim();
    if (verifiedPhone.current !== number) {
      const verified = await verifyPhoneCode(number, code.trim());
      if (verified.error) {
        setState((s) => ({ ...s, error: verified.error }));
        return 'failed';
      }
      verifiedPhone.current = number;
    }
    const chosen = await choosePin(number, pin.trim(), recovery);
    if (chosen.error) {
      if (!recovery && asksForEmail(chosen.error)) {
        setState((s) => ({ ...s, error: null }));
        // A first PIN wants a recovery address; a PIN replaced on a phone it never worked on wants the one on the account.
        return isPinReset(chosen.error) ? 'email-reset' : 'email';
      }
      // A proof that ran out is asked for again, from the start.
      if (chosen.error.code === 'PHONE_NOT_VERIFIED') verifiedPhone.current = '';
      setState((s) => ({ ...s, error: chosen.error }));
      return 'failed';
    }
    verifiedPhone.current = '';
    const signedIn = await signIn(phone, pin);
    // 2026-11-16 — a sign-in that took a code: the fingerprint may be offered once, with the PIN just chosen (the plan's D5).
    if (signedIn) offerPasskeyAfterCode(pin.trim());
    return signedIn ? 'ok' : 'failed';
  }, [signIn]);

  /** 2026-11-17 — the number confirmed by Truecaller instead of a code: the PIN is chosen without one. */
  const phoneConfirmed = useCallback((phone: string) => {
    verifiedPhone.current = phone.trim();
    setState((s) => ({ ...s, error: null }));
  }, []);

  const signOut = useCallback(() => {
    // The papers kept on this phone are the driver's: they go with them.
    if (did) forgetPapers(did);
    listsFor.current = null;
    if (did) void forgetFiles(did);
    // …and so do their routes: a list of the places somebody drives to is not left on a phone they signed out of.
    if (did) forgetTrips(did);
    client?.client.session.clear();
    purgeDriverTokens(null);
    clearDid();
    setDid(null);
    forgetForms('driver');
    setState(() => ({ ...INITIAL, phase: 'signin' }));
  }, [client, did]);

  /* ------------------------------------------------------------ navigation */

  /* ------------------------------------------------- jobs + earnings register (R5) */

  const jobsEpoch = useRef(0);
  const fetchJobsWith = useCallback(
    async (query: JobsQuery) => {
      if (!client || !did) return;
      const epoch = ++jobsEpoch.current;
      setState((s) => (s.jobsState === 'ready' ? s : { ...s, jobsState: 'loading' }));
      const [pageR, sumR] = await Promise.all([client.api.jobs(did, jobsApiQuery(query)), client.api.jobsSummary(did, jobsApiQuery(query))]);
      if (epoch !== jobsEpoch.current) return;
      if (pageR.error) {
        setState((s) => ({ ...s, jobsState: 'error', jobsSummary: null }));
        fail(pageR.error);
        return;
      }
      const page = narrow<{ items?: DriverJobRow[]; total?: number }>(pageR.data);
      const items = page.items ?? [];
      const total = page.total ?? 0;
      if (items.length === 0 && total > 0 && query.offset >= total) {
        const lastOffset = Math.max(0, (Math.ceil(total / JOBS_LIMIT) - 1) * JOBS_LIMIT);
        setState((s) => (s.jobsQuery.offset === query.offset ? { ...s, jobsQuery: { ...s.jobsQuery, offset: lastOffset } } : s));
        void fetchJobsWith({ ...query, offset: lastOffset });
        return;
      }
      const summary = sumR.error ? null : narrow<DriverJobsSummary>(sumR.data);
      setState((s) => ({ ...s, jobs: items, jobsTotal: total, jobsState: 'ready', jobsSummary: summary }));
    },
    [client, did, fail],
  );
  const queryJobs = useCallback(
    (patch: Partial<JobsQuery>) => {
      const offsetOnly = Object.keys(patch).length === 1 && 'offset' in patch;
      const next: JobsQuery = { ...stateRef.current.jobsQuery, ...patch, offset: offsetOnly ? (patch.offset ?? 0) : 0 };
      setState((s) => ({ ...s, jobsQuery: next, jobsState: 'loading' }));
      void fetchJobsWith(next);
    },
    [fetchJobsWith],
  );
  const loadJobs = useCallback(() => {
    void fetchJobsWith(stateRef.current.jobsQuery);
  }, [fetchJobsWith]);

  /* ------------------------------------------------------------ the open board (FB1) */

  const boardEpoch = useRef(0);
  /**
   * Load the market from where the operator is standing.
   *
   * The position is not optional garnish: every distance, every price and the whole sort order are relative
   * to it, so without a fix there is nothing honest to show. A default pin would produce a board that looks
   * complete and is wrong in every number — worse than an empty screen that says why.
   */
  const fetchBoard = useCallback(
    async (reach: BoardReach) => {
      if (!client) return;
      const epoch = ++boardEpoch.current;
      setState((s) => ({ ...s, boardState: s.boardState === 'ready' ? s.boardState : 'loading' }));
      // FB3a — a named origin is used AS GIVEN and never waits on the GPS. Asking the device where it is in
      // order to answer a question about somewhere else would fail the browse for the one operator most
      // likely to be indoors, at a desk, deciding where to work next.
      const chosen = stateRef.current.boardOrigin;
      const at = boardOriginPin(chosen, chosen?.pin ? null : await herePosition());
      if (epoch !== boardEpoch.current) return;
      if (!at) {
        setState((s) => ({ ...s, boardState: 'error', boardFrom: null }));
        return;
      }
      const res = await client.api.freightBoard(at, reach ?? undefined);
      if (epoch !== boardEpoch.current) return;
      if (res.error) {
        setState((s) => ({ ...s, boardState: 'error' }));
        fail(res.error);
        return;
      }
      const page = narrow<{ items?: BoardRow[] }>(res.data);
      setState((s) => ({ ...s, board: page.items ?? [], boardState: 'ready', boardFrom: at }));
    },
    [client, fail],
  );
  const loadBoard = useCallback(() => {
    void fetchBoard(stateRef.current.boardReach);
  }, [fetchBoard]);

  /* ------------------------------------------- the counter, as drivers are asked at it */

  /**
   * CL5 — ASK WHETHER WE MAY KEEP A PHOTOGRAPH HERE, BEFORE OFFERING A CAMERA.
   *
   * The answer is about a jurisdiction, not about this moment, so it is read when the form opens and not
   * on any timer. The notice travels with it: the screen shows the server's words and hands the version
   * back with the consent, so there is never a second copy of a consent text in the world.
   */
  const loadObservationNotice = useCallback(
    async (country: string) => {
      if (!client || !country) return;
      const [notice, list] = await Promise.all([client.api.observationNotice(country), client.api.fieldObservations(country)]);
      setState((s) => ({
        ...s,
        // A failure leaves it NULL, which the screen reads as "no camera". Defaulting to yes on an error
        // would invite exactly the photograph we then have to refuse.
        observationNotice: notice.error ? null : (narrow<{ country?: string; mayHoldEvidence: boolean; version: string; text: string }>(notice.data) ?? null),
        observations: list.error ? s.observations : (narrow<{ items: DriverState['observations'] }>(list.data)?.items ?? []),
      }));
    },
    [client],
  );

  /** The atlas, read once when the form first opens. Public, and it does not change while somebody looks. */
  const countries = useCallback(async (): Promise<Array<{ code: string; name: string }>> => {
    if (!client) return [];
    const r = await client.api.countryCatalogue();
    if (r.error) return [];
    return narrow<{ items: Array<{ code: string; name: string }> }>(r.data)?.items ?? [];
  }, [client]);

  /**
   * CL5 — record what you were asked for. Answers whether it took, so the sheet can shut itself.
   *
   * A refusal is SHOWN rather than swallowed: the server's refusals here are the rules of the feature —
   * not first-hand, the country will not allow a photograph, the notice has moved on — and each one tells
   * the person something they need in order to try again.
   */
  const recordObservation = useCallback(
    async (body: {
      country: string;
      place: string;
      subject: string;
      note?: string;
      happenedOn: string;
      firstHand: boolean;
      evidenceMediaId?: string;
      consentAgreed?: boolean;
      consentNoticeVersion?: string;
    }): Promise<boolean> => {
      if (!client) return false;
      setState((s) => ({ ...s, busy: 'observation' }));
      const r = await client.api.recordObservation(body);
      setState((s) => ({ ...s, busy: null }));
      if (r.error) {
        pushToast({ tone: 'danger', icon: 'warning', title: t('driver.counter.refused'), detail: refusalSentence(r.error) });
        return false;
      }
      pushToast({ tone: 'ok', icon: 'check', title: t('driver.counter.saved') });
      await loadObservationNotice(body.country);
      return true;
    },
    [client, pushToast, loadObservationNotice],
  );

  /**
   * FP4 — a driver sends their renewed licence: the photo, and the date they read off it. To their fleet's
   * office, or — a courier without a fleet — to the network's staff.
   *
   * Nothing switches on here: the date waits beside the photo until whoever records their licence reads
   * the same card. Refreshes the driver's own record so the home screen says "sent" the moment it is,
   * not on the next poll.
   */
  const sendLicenceRenewal = useCallback(
    async (body: { copyRef: string; expiresAt: string; number?: string }): Promise<boolean> => {
      if (!client || !did) return false;
      setState((s) => ({ ...s, busy: 'licence' }));
      const r = await client.api.sendLicenceRenewal(did, body);
      setState((s) => ({ ...s, busy: null }));
      if (r.error) {
        pushToast({ tone: 'danger', icon: 'warning', title: t('driver.licence.refused'), detail: refusalSentence(r.error) });
        return false;
      }
      // Who it went to is read off the answer, not assumed: their fleet's office, or the network's staff.
      const reader = cardReader(narrow<DriverRecord>(r.data)) ?? 'network';
      pushToast({ tone: 'ok', icon: 'check', title: t(cardWords(reader).sent) });
      await refresh();
      return true;
    },
    [client, did, pushToast, refresh],
  );

  /**
   * YES TO A FLEET'S OFFER. Every session this driver held has ended on the server — each carried the old fleet —
   * so the fresh token that comes back is seeded before anything else is asked, or the next call is a sign-out.
   * The refusal comes back to the sheet rather than the screen's error slot, which the sheet sits over.
   */
  const acceptFleetOffer = useCallback(
    async (offerId: string): Promise<SbgError | null> => {
      if (!client || !did) return null;
      setState((s) => ({ ...s, busy: 'fleet-offer' }));
      const r = await client.api.acceptFleetOffer(did, offerId);
      setState((s) => ({ ...s, busy: null }));
      if (r.error) return r.error;
      const moved = narrow<{ companyName: string; token?: { access_token: string; token_type: 'Bearer'; expires_in: number } }>(r.data);
      if (moved?.token) await client.client.seed(moved.token);
      pushToast({ tone: 'ok', icon: 'truck', title: t('driver.fleet.doneToast', { company: moved?.companyName ?? '' }), detail: t('driver.fleet.doneDetail') });
      await refresh();
      return null;
    },
    [client, did, pushToast, refresh],
  );

  /**
   * LEAVE THE FLEET. The driver's own decision, asked of nobody. The server ends every session this driver holds
   * (each named the fleet) and hands this phone a new one, which is seeded before anything else is asked — as when
   * a place is accepted. A refusal (a shift still running, something still in their hands) goes back to the sheet.
   */
  const leaveFleet = useCallback(async (): Promise<SbgError | null> => {
    if (!client || !did) return null;
    setState((s) => ({ ...s, busy: 'fleet-leave' }));
    const r = await client.api.leaveFleet(did);
    setState((s) => ({ ...s, busy: null }));
    if (r.error) return r.error;
    const left = narrow<{ companyName: string; runs?: string[]; token?: { access_token: string; token_type: 'Bearer'; expires_in: number } }>(r.data);
    if (left?.token) await client.client.seed(left.token);
    pushToast({ tone: 'info', icon: 'truck', title: t('driver.fleet.leftToast', { company: left?.companyName ?? '' }), detail: leftDetail(left?.runs ?? [], t) });
    await refresh();
    return null;
  }, [client, did, pushToast, refresh]);

  /**
   * RIDE FOR THEMSELVES. Resolves to the refusal, so the sheet can show the server's sentence where the driver is
   * looking; null means they are a courier now. No new sign-in: the one they hold already names no fleet.
   */
  /** 2026-11-03 — a courier's own vehicle registered before it was asked: what it runs on, one tap, saved at once. */
  const sayOwnEnergy = useCallback(
    async (vehicle: { vehicleId: string; plate: string }, energy: string) => {
      if (!client) return;
      setState((s) => ({ ...s, busy: `energy:${vehicle.vehicleId}` }));
      const r = await client.api.setVehicleEnergy(vehicle.vehicleId, energy);
      setState((s) => ({ ...s, busy: null }));
      if (r.error) {
        // The refusal in the reader's language — never the server's English title over its sentence (2026-12-08).
        pushToast({ tone: 'warn', icon: 'warning', title: refusalSentence(r.error) });
        return;
      }
      pushToast({ tone: 'ok', icon: 'check', title: t('vehicle.energy.saved', { plate: vehicle.plate, energy: energyWord(energy, t).toLowerCase() }) });
      await refresh();
    },
    [client, pushToast, refresh],
  );

  const rideAlone = useCallback(
    async (body: { country: string; vehicleClass: string; plate: string; truckSubtype?: string; energy?: string; idCopyRef?: string; licenceCopyRef?: string }): Promise<SbgError | null> => {
      if (!client || !did) return null;
      setState((s) => ({ ...s, busy: 'ride-alone' }));
      const r = await client.api.rideAlone(did, body);
      setState((s) => ({ ...s, busy: null }));
      if (r.error) return r.error;
      const done = narrow<{ companyName?: string; asked?: unknown }>(r.data);
      // Something heavier than a motorcycle is an ask staff decide; a bicycle or a motorcycle is done.
      if (done?.asked) pushToast({ tone: 'ok', icon: 'check', title: t('driver.alone.askedToast'), detail: t('driver.alone.askedDetail') });
      else pushToast({ tone: 'ok', icon: 'check', title: t('driver.alone.doneToast'), detail: done?.companyName ? t('driver.alone.doneDetailCompany', { company: done.companyName }) : t('driver.alone.doneDetail') });
      await refresh();
      return null;
    },
    [client, did, pushToast, refresh],
  );

  /**
   * Round 39 — A LIGHT COURIER SENDS A PHOTO OF THEIR ID. Resolves to the refusal, shown where they are looking; null when
   * it is with SeeBuyGet. Until a member of staff has seen it, how many they may carry stays at its start.
   */
  const sendIdPhoto = useCallback(
    async (photoRef: string): Promise<SbgError | null> => {
      if (!client || !did) return null;
      setState((s) => ({ ...s, busy: 'id-photo' }));
      const r = await client.api.sendIdPhoto(did, photoRef);
      setState((s) => ({ ...s, busy: null }));
      if (r.error) return r.error;
      pushToast({ tone: 'ok', icon: 'check', title: t('driver.idPhoto.sentToast'), detail: t('driver.idPhoto.sentDetail') });
      await refresh();
      return null;
    },
    [client, did, pushToast, refresh],
  );

  /**
   * 2026-12-05 — A COURIER SENDS A NEW BADGE PHOTO, with a photo of their ID it is compared with (the owner: "Improve as
   * recommended"). Resolves to the refusal, shown where they are looking; null when both are with SeeBuyGet. Counters show
   * the photo from before until it has been compared.
   */
  const sendBadgePhoto = useCallback(
    async (photoRef: string, idPhotoRef: string): Promise<SbgError | null> => {
      if (!client || !did) return null;
      setState((s) => ({ ...s, busy: 'badge-photo' }));
      const r = await client.api.sendBadgePhoto(did, photoRef, idPhotoRef);
      setState((s) => ({ ...s, busy: null }));
      if (r.error) return r.error;
      pushToast({ tone: 'ok', icon: 'check', title: t('driver.badgePhoto.sentToast'), detail: t('driver.badgePhoto.sentDetail') });
      await refresh();
      return null;
    },
    [client, did, pushToast, refresh],
  );

  /** 2026-12-05 — the badge photo every counter shows now, read when its sheet opens; null when it could not be read. */
  const badgePhotoShown = useCallback(async (): Promise<BadgePhotoNow | null> => {
    if (!client || !did) return null;
    const r = await client.api.badgePhotoShown(did);
    return r.error ? null : (narrow<BadgePhotoNow>(r.data) ?? {});
  }, [client, did]);

  /**
   * 2026-12-05 — "THIS IS NOT ME" (the owner: "build in the order as recommended", the fourth of the five): the badge photo
   * counters show is off every counter at once, and SeeBuyGet looks at it. Resolves to the refusal, shown where they are
   * looking; null once it is off.
   */
  const badgePhotoNotMe = useCallback(async (): Promise<SbgError | null> => {
    if (!client || !did) return null;
    setState((s) => ({ ...s, busy: 'badge-photo-not-me' }));
    const r = await client.api.badgePhotoNotMe(did);
    setState((s) => ({ ...s, busy: null }));
    if (r.error) return r.error;
    pushToast({ tone: 'ok', icon: 'check', title: t('driver.badgePhoto.notMeToast'), detail: t('driver.badgePhoto.notMeToastDetail') });
    await refresh();
    return null;
  }, [client, did, pushToast, refresh]);

  /** No to a fleet's offer. The fleet is told; nothing else changes. */
  const declineFleetOffer = useCallback(
    async (offerId: string): Promise<SbgError | null> => {
      if (!client || !did) return null;
      setState((s) => ({ ...s, busy: 'fleet-offer' }));
      const r = await client.api.declineFleetOffer(did, offerId);
      setState((s) => ({ ...s, busy: null }));
      if (r.error) return r.error;
      pushToast({ tone: 'info', icon: 'check', title: t('driver.fleet.declinedToast') });
      await refresh();
      return null;
    },
    [client, did, pushToast, refresh],
  );

  /**
   * SEND THE DOCUMENTS THAT GET AN INDEPENDENT COURIER CLEARED TO WORK.
   *
   * The twin of sendLicenceRenewal, and it exists for the same reason: the route always took the
   * driver's own token, and only a fleet ever had a screen for it. A courier who registered for a van
   * sat at DRAFT, on a screen telling them a fleet office had to activate them, with nothing to press.
   */
  const sendClearance = useCallback(
    async (body: { idCopyRef: string; licenceCopyRef: string }): Promise<boolean> => {
      if (!client || !did) return false;
      setState((s) => ({ ...s, busy: 'clearance' }));
      const r = await client.api.submitKyc(did, body);
      setState((s) => ({ ...s, busy: null }));
      if (r.error) {
        pushToast({ tone: 'danger', icon: 'warning', title: t('driver.clearance.refused'), detail: refusalSentence(r.error) });
        return false;
      }
      pushToast({ tone: 'ok', icon: 'check', title: t('driver.clearance.sent') });
      await refresh();
      return true;
    },
    [client, did, pushToast, refresh],
  );

  /* ------------------------------------------------- the road, as drivers report it */

  /**
   * What other drivers have reported around here.
   *
   * Needs the phone's own fix and says so when it cannot get one, rather than falling back to a guessed
   * point: a hazard list drawn around the wrong village is worse than none, because it reads as a survey
   * of a road the driver is not on.
   */
  const loadRoad = useCallback(async () => {
    if (!client) return;
    setState((s) => ({ ...s, roadState: s.roadState === 'ready' ? s.roadState : 'loading' }));
    const at = await herePosition();
    if (!at) {
      setState((s) => ({ ...s, roadState: 'error', roadAt: null }));
      return;
    }
    const r = await client.api.roadNear(at);
    if (r.error) {
      setState((s) => ({ ...s, roadState: 'error' }));
      return;
    }
    const page = narrow<{ items?: RoadConstraint[] }>(r.data);
    setState((s) => ({ ...s, road: page.items ?? [], roadState: 'ready', roadAt: at }));
  }, [client]);
  const setBoardReach = useCallback(
    (reach: BoardReach) => {
      setState((s) => ({ ...s, boardReach: reach, boardState: 'loading' }));
      void fetchBoard(reach);
    },
    [fetchBoard],
  );

  /* --- FB3a: where the operator is looking from --- */

  /** Edit the origin DRAFT. Renaming a pinned place carries the pin or drops it by the shared rule, so a
   *  typo over a found name cannot leave the map pointing at the old town under the new one's label. */
  const setBoardPlace = useCallback((patch: Partial<CustomPlace> & { from?: PinSource }) => {
    setState((s) => {
      const next: CustomPlace = { ...s.boardPlace, ...patch };
      if (patch.label !== undefined && patch.pin === undefined) next.pin = pinAfterRename(s.boardPlace.pin, s.boardPlace.from);
      return { ...s, boardPlace: next };
    });
  }, []);

  /** Commit the draft and re-read the market from there. Needs both halves: a name nobody can place is not
   *  an origin, and a pin with no name cannot be said back to the operator on the row above the list. */
  const applyBoardOrigin = useCallback(() => {
    const draft = stateRef.current.boardPlace;
    if (!originReady(draft)) return false;
    const origin: CustomPlace = { ...draft, label: draft.label.trim() };
    setState((s) => ({ ...s, boardOrigin: origin, boardState: 'loading' }));
    void fetchBoard(stateRef.current.boardReach);
    return true;
  }, [fetchBoard]);

  /** Back to wherever the device is. The draft is kept: an operator toggling between home and a corridor
   *  they are considering should not have to type the corridor's name twice. */
  const useMyPosition = useCallback(() => {
    setState((s) => ({ ...s, boardOrigin: null, boardState: 'loading' }));
    void fetchBoard(stateRef.current.boardReach);
  }, [fetchBoard]);

  /**
   * FB0c — name a price for a load posted for negotiation.
   *
   * Proposing reserves nothing, so the board is NOT optimistically mutated: the row stays exactly where it
   * is, available to everyone, because that is the truth until the shipper accepts. The board is reloaded
   * afterwards for the same reason — the market may have moved while the driver was typing.
   *
   * FB3a — `from` is asked of the DEVICE, never taken from the board's browsing origin. Since the operator
   * can now look at Mombasa from Nairobi, the two have come apart: the origin says where they were LOOKING,
   * and only the device says where they will actually drive from. Sending the browsed point would book a
   * 480 km empty run as if it were nothing, understating the deadhead on the load and in the market series
   * both — the exact "never invent a split" failure the loaded/deadhead work exists to prevent.
   */
  /** 2026-11-13 — take the poster's price back: the load is the driver's at it (unusual loads, U4). */
  const takeCounter = useCallback(
    async (row: BoardRow) => {
      if (!client || !row.mine?.counter) return false;
      const key = `take-counter:${row.freightId}`;
      setState((s) => ({ ...s, busy: key, error: null }));
      const res = await client.api.takeCounter(row.mine.proposalId);
      setState((s) => ({ ...s, busy: null }));
      if (res.error) {
        fail(res.error);
        return false;
      }
      buzz();
      pushToast({ tone: 'ok', icon: 'wallet', title: t('driver.board.counterTaken'), detail: row.code });
      void fetchBoard(stateRef.current.boardReach);
      await refresh();
      return true;
    },
    [client, fail, fetchBoard, pushToast, refresh, t],
  );

  const proposePrice = useCallback(
    async (row: BoardRow, price: number, note?: string) => {
      if (!client) return false;
      const from = await herePosition();
      if (!from) {
        // Its sentence is the note's line (2026-12-08): before, "Something went wrong" was, and why — the position — was not said.
        const err: SbgError = { ...saidError(t('driver.board.proposeNeedsPositionWhy')), retryable: true };
        fail(err);
        return false;
      }
      const key = `propose:${row.freightId}`;
      setState((s) => ({ ...s, busy: key, error: null }));
      const res = await client.api.proposeForFreight(row.freightId, { from, price, note: note || undefined });
      setState((s) => ({ ...s, busy: null }));
      if (res.error) {
        fail(res.error);
        return false;
      }
      pushToast({ tone: 'ok', icon: 'wallet', title: t('driver.board.proposeSent'), detail: row.code });
      void fetchBoard(stateRef.current.boardReach);
      return true;
    },
    [client, fail, fetchBoard, pushToast, t],
  );

  const go = useCallback(
    (screen: Screen) => {
      setState((s) => ({ ...s, screen, error: null }));
      if (screen === 'earnings') void fetchJobsWith(stateRef.current.jobsQuery);
      if (screen === 'board') void fetchBoard(stateRef.current.boardReach);
    },
    [fetchJobsWith, fetchBoard],
  );

  const setForm = useCallback(
    (p: Partial<DriverState['form']>) => setState((s) => ({ ...s, form: { ...s.form, ...p } })),
    [],
  );

  /** A change to "Loads near me" goes to the account a moment after the last tap (`sendNear`); marked unsent meanwhile. */
  const keepNear = useCallback(() => {
    if (!did) return;
    nearSeq.current += 1;
    markNearPending(did, true);
    if (nearTimer.current) clearTimeout(nearTimer.current);
    nearTimer.current = setTimeout(() => {
      nearTimer.current = null;
      const f = stateRef.current.form;
      void sendNear(f.radiusKm, minEarnFilter(f.minEarn));
    }, NEAR_SEND_AFTER_MS);
  }, [did, sendNear]);
  // Closed before it went: the mark stays, and the next open sends it.
  useEffect(
    () => () => {
      if (nearTimer.current) clearTimeout(nearTimer.current);
    },
    [],
  );

  /** 2026-12-03 — how far "Loads near me" looks, kept the moment it is changed: 1 to 15 km, on the phone and the account. */
  const setRadius = useCallback(
    (km: number) => {
      const radiusKm = workRadius(km);
      if (did) saveRadius(did, radiusKm);
      setState((s) => ({ ...s, form: { ...s.form, radiusKm } }));
      keepNear();
    },
    [did, keepNear],
  );

  /** 2026-12-03 — the least a load near me must pay, kept as it is typed; blank or nothing: every load. */
  const setNearEarn = useCallback(
    (minEarn: string) => {
      if (did) saveNearEarn(did, minEarnFilter(minEarn));
      setState((s) => ({ ...s, form: { ...s.form, minEarn } }));
      keepNear();
    },
    [did, keepNear],
  );

  /* -------------------------------------------------------------- mutations */

  const run = useCallback(
    async (key: string, fn: () => Promise<void>) => {
      // Single-flight: every mutating control in this app is double-tappable on a slow
      // network, and a duplicate start-session or claim is a real dispatch incident.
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
        // Never leave the app wedged: an unexpected throw must still free the control.
        setState((s) => (s.busy === key ? { ...s, busy: null } : s));
      }
    },
    [],
  );

  /** Export the whole current-filter jobs set (every page) as a CSV download — server-rendered. */
  const exportJobs = useCallback(async () => {
    if (!client || !did) return;
    await run('export-jobs', async () => {
      const q = stateRef.current.jobsQuery;
      const r = await client.api.jobsExport(did, { q: q.q || undefined, status: q.status || undefined, paid: q.paid || undefined, from: q.from || undefined, to: q.to || undefined, sort: q.sort });
      if (r.error) return fail(r.error);
      triggerDownload('jobs.csv', narrow<string>(r.data));
      pushToast({ tone: 'ok', icon: 'check', title: t('driver.toast.jobsExported'), detail: t('driver.toast.jobsExportedDetail') });
    });
  }, [client, did, run, fail, pushToast]);

  /**
   * 2026-12-18 — "DOWNLOAD MY SHIFTS" (Settings; the owner: "1 to 4 it is"): every shift SeeBuyGet keeps of theirs, saved as shifts.csv.
   * Answers with why not, said in the row itself; nothing else on the screen moves.
   */
  const downloadShifts = useCallback(async (): Promise<SbgError | null> => {
    if (!client || !did) return { code: 'NOT_SIGNED_IN', status: 0, title: '', detail: '', retryable: false } as SbgError;
    const r = await client.api.shiftsExport(did);
    if (r.error) return r.error;
    triggerDownload('shifts.csv', narrow<string>(r.data));
    return null;
  }, [client, did]);

  /**
   * Start the shift — and, in the same breath, say where it is going. The leg is optional here on purpose:
   * a driver who does not yet know is not blocked, and Find work declares it for them when they pick a route.
   *
   * WITH THE DRIVER'S PIN. The start of a shift is where the network writes down who is driving which vehicle,
   * and an open app is not proof of who is holding the phone. Resolves to the refusal, so the PIN sheet — which
   * sits over the screen — can say "that is not your PIN" where the driver is looking; null means it started.
   */
  const startShift = useCallback(async (pin: string, vehicleId?: string, leg?: DeclaredLegBody, odometerKm?: number): Promise<SbgError | null> => {
    if (!client || !did) return null;
    const qr = state.form.vehicleQr.trim();
    // One of the two: the vehicle they picked from their own history, or the QR on a dashboard in front of them.
    if (!vehicleId && !qr) {
      pushToast({ tone: 'warn', icon: 'scan', title: t('driver.toast.scanQrFirst') });
      return null;
    }
    let refused: SbgError | null = null;
    await run('start', async () => {
      // An end still in the pocket goes first: the server must hear "ended" before "started" or it refuses the second.
      if (endQueued()) await drain({ baseUrl: driverConfig().baseUrl, token: () => client.client.session.getToken(), headers: readerHeaders });
      // 2026-12-03 — a vehicle not on their list: its sticker's QR code as scanned, or its number with the check code.
      const proof = stickerProof(stickerScanned(qr), state.form.vehicleCheck);
      const r = await client.api.startSession(did, vehicleId ? { vehicleId } : { vehicleQr: qr, ...(proof && 'check' in proof ? { check: proof.check } : {}) }, pin.trim(), leg, odometerKm);
      if (r.error) {
        // A dead sign-in is the shell's to handle; anything else is said in the sheet that asked for the PIN.
        if (isSignInRequired(r.error)) fail(r.error);
        else refused = r.error;
        return;
      }
      buzz();
      pathDone('shift');
      setState((s) => ({ ...s, form: { ...EMPTY_FORM } }));
      pushToast({ tone: 'ok', icon: 'truck', title: t('driver.toast.shiftStarted'), detail: t('driver.toast.shiftStartedDetail') });
      await refresh();
    });
    return refused;
  }, [client, did, state.form.vehicleQr, state.form.vehicleCheck, run, fail, pushToast, refresh, endQueued]);

  /**
   * Hold new offers for a while — chosen with the duration in the same breath, because the only moment
   * anyone knows how long they need is when they are stopping.
   */
  const snoozeWork = useCallback(
    async (minutes?: number, asBreak = false) => {
      if (!client || !did) return;
      await run('snooze', async () => {
        const r = await client.api.snoozeWork(did, minutes, asBreak);
        if (r.error) return fail(r.error);
        buzz();
        // 2026-12-18 — a break (shift-breaks.ts): until when, by the server's clock, and that what is aboard stays theirs.
        const until = (r.data as { snoozedUntil?: string } | undefined)?.snoozedUntil;
        if (asBreak) pushToast({ tone: 'ok', icon: 'clock', title: t('driver.toast.onBreak'), detail: until ? t('driver.toast.onBreakUntil', { time: formatDate(until, { timeStyle: 'short' }) }) : undefined });
        else pushToast({ tone: 'ok', icon: 'clock', title: t('driver.toast.snoozed'), detail: minutes ? t('driver.toast.snoozedFor', { count: minutes }) : t('driver.toast.snoozedOpen') });
        await refresh();
      });
    },
    [client, did, run, fail, pushToast, refresh],
  );

  /**
   * Set (or clear) the standing floor under an interruption.
   *
   * Deliberately NOT the minimum on the work-search screen. That one narrows a list the driver is already
   * reading; this one decides whether the phone is allowed to speak first, and it is the only one the
   * lock-screen nudge can see. Clearing is the same call with nothing in it, so a driver can never end up
   * with a silencer whose off switch lives somewhere else.
   */
  const setMinEarn = useCallback(
    async (amount?: number) => {
      if (!client || !did) return;
      await run('min-earn', async () => {
        const r = await client.api.setMinEarn(did, amount);
        if (r.error) return fail(r.error);
        buzz();
        pushToast({
          tone: 'ok',
          icon: 'wallet',
          title: amount ? t('driver.toast.minEarnSet', { amount: String(amount) }) : t('driver.toast.minEarnCleared'),
        });
        await refresh();
      });
    },
    [client, did, run, fail, pushToast, refresh],
  );

  /**
   * Switch off (or back on) the road worked out from a load the driver took.
   *
   * A switch rather than a prompt, and off is honoured for the shift: without that, turning it off would
   * clear a road the very next claim puts straight back, which is an argument rather than a control.
   */
  const setDerivedLeg = useCallback(
    async (on: boolean) => {
      if (!client || !did) return;
      await run('derived-leg', async () => {
        const r = await client.api.setDerivedLeg(did, on);
        if (r.error) return fail(r.error);
        buzz();
        pushToast({ tone: 'ok', icon: 'route', title: on ? t('driver.toast.derivedLegOn') : t('driver.toast.derivedLegOff') });
        await refresh();
      });
    },
    [client, did, run, fail, pushToast, refresh],
  );

  /** Take work again, now. Always available — a snooze must never be a state you cannot leave. */
  const resumeWork = useCallback(async () => {
    if (!client || !did) return;
    // 2026-12-18 — ending a break early says so; ending held offers says work comes again.
    const wasBreak = Boolean(state.session.break?.until);
    await run('snooze', async () => {
      const r = await client.api.resumeWork(did);
      if (r.error) return fail(r.error);
      buzz();
      pushToast({ tone: 'ok', icon: 'check', title: t(wasBreak ? 'driver.toast.breakEnded' : 'driver.toast.resumed'), detail: t('driver.toast.resumedDetail') });
      await refresh();
    });
  }, [client, did, run, fail, pushToast, refresh, state.session.break?.until]);

  // 2026-12-17 — with bags of parcels still aboard, why they stay (E13): the server refuses an end without it, in words.
  // 2026-12-17 (round 5) — refused because the server found bags this phone did not list (or "another reason" without its words): not a
  // toast — the answer goes back to the sheet, which stays open on the reasons with the server's count (endAboardRefusal).
  const endShift = useCallback(async (odometerKm?: number, leftAboard?: { reason: 'several_days' | 'breakdown' | 'closed' | 'other'; note?: string; keptWhere?: KeptWhere }): Promise<EndShiftAnswer | undefined> => {
    if (!client || !did) return undefined;
    let answer: EndShiftAnswer | undefined;
    await run('end', async () => {
      const r = await client.api.endSession(did, odometerKm, leftAboard);
      if (r.error) {
        answer = endAboardRefusal(r.error, refusalSentence(r.error));
        if (answer) return;
        return fail(r.error);
      }
      buzz();
      // 2026-12-17 (round 6) — an end kept earlier with no signal and refused when sent is settled by this one: let go, said no more.
      for (const i of outboxItems()) if (i.state === 'blocked' && i.path === endPathOf(did)) discard(i.id);
      // The shift has ended whatever the reading said; a reading that could not be kept is said, with the reason.
      const odo = (r.data as { odometer?: { kept: boolean; why?: string } } | undefined)?.odometer;
      if (odo && !odo.kept) pushToast({ tone: 'warn', icon: 'warning', title: t('driver.toast.readingNotKept'), detail: odo.why ?? '' });
      // A 202 is the outbox: the end is recorded here and goes when there is signal. Said as such, and the shift
      // shows as over from now — the refresh reads the queue before it believes what it last knew.
      if (r.status === 202) pushToast({ tone: 'ok', icon: 'offline', title: t('driver.toast.shiftClosed'), detail: t('driver.toast.shiftEndQueued') });
      else pushToast({ tone: 'ok', icon: 'check', title: t('driver.toast.shiftClosed'), detail: t('driver.toast.shiftClosedDetail') });
      await refresh();
    });
    return answer;
  }, [client, did, run, fail, pushToast, refresh]);

  /**
   * 2026-12-17 (round 6, E13) — A SHIFT ENDED WITH NO SIGNAL, REFUSED WHEN IT WAS SENT for bags aboard: the driver tapped why in "End your
   * shift?" (opened from the outbox's line), and the same kept step goes again with the reason — its first name, its moment — so the
   * shift ends when the driver ended it (the practice: a deferred write that fails is surfaced to its author with the way to fix it).
   * Refused again for a reason the sheet can take: back to the sheet, with the server's new count. Still no signal: it waits, said so.
   */
  const endKept = useCallback(
    async (id: string, leftAboard: { reason: 'several_days' | 'breakdown' | 'closed' | 'other'; note?: string; keptWhere?: KeptWhere }, odometerKm?: number): Promise<EndShiftAnswer | undefined> => {
      if (!client || !did) return undefined;
      let answer: EndShiftAnswer | undefined;
      await run('end', async () => {
        const note = leftAboard.reason === 'other' ? leftAboard.note?.trim() || undefined : undefined;
        // 2026-12-18 (L97) — and where they are kept overnight, where the country asks it.
        if (!sendAgainWith(id, { leftAboard: leftAboard.reason, leftAboardNote: note, odometerKm, ...(leftAboard.keptWhere ? { keptWhere: leftAboard.keptWhere } : {}) })) return;
        let sent: unknown;
        const off = onOutboxSent((item, body) => {
          if (item.id === id) sent = body;
        });
        try {
          await drain({ baseUrl: driverConfig().baseUrl, token: () => client.client.session.getToken(), headers: readerHeaders });
        } finally {
          off();
        }
        const still = outboxItems().find((i) => i.id === id);
        if (still?.state === 'blocked') {
          // Refused again: the sheet takes it where it can (a count changed, words missing); any other refusal is the outbox line's.
          answer = keptEndRefused(still, did, whyStuck(still))?.answer;
          return;
        }
        buzz();
        const odo = (sent as { odometer?: { kept: boolean; why?: string } } | undefined)?.odometer;
        if (odo && !odo.kept) pushToast({ tone: 'warn', icon: 'warning', title: t('driver.toast.readingNotKept'), detail: odo.why ?? '' });
        if (still) pushToast({ tone: 'ok', icon: 'offline', title: t('driver.toast.shiftClosed'), detail: t('driver.toast.shiftEndQueued') });
        else pushToast({ tone: 'ok', icon: 'check', title: t('driver.toast.shiftClosed'), detail: t('driver.toast.shiftClosedDetail') });
        await refresh();
      });
      return answer;
    },
    [client, did, run, pushToast, refresh],
  );

  // 2026-12-17 (round 6, E13) — a kept end refused when it was sent: the shift is still on at the server, so the app reads it again and
  // shows it on; the outbox line at the top says why, and opens "End your shift?" on the reasons in one tap (app.tsx).
  const refusedEnd = useRef<string | null>(null);
  useEffect(() => {
    if (!did) return undefined;
    const look = () => {
      const blocked = outboxItems().find((i) => i.state === 'blocked' && i.path === endPathOf(did))?.id ?? null;
      const fresh = blocked !== null && blocked !== refusedEnd.current;
      refusedEnd.current = blocked;
      if (fresh) void refresh();
    };
    refusedEnd.current = outboxItems().find((i) => i.state === 'blocked' && i.path === endPathOf(did))?.id ?? null;
    return onOutboxChange(look);
  }, [did, refresh]);

  /** The daily check: what the vehicle is asked about. The sheet shows the server's refusal in its own words. */
  const loadCheck = useCallback(
    async (pick: { vehicleId?: string; vehicleQr?: string }): Promise<{ data?: CheckSheetView; error?: SbgError }> => {
      if (!client || !did) return {};
      const r = await client.api.checkSheet(did, pick);
      return r.error ? { error: r.error } : { data: narrow<CheckSheetView>(r.data) ?? undefined };
    },
    [client, did],
  );

  const sendCheck = useCallback(
    async (pick: { vehicleId?: string; vehicleQr?: string }, answers: Array<{ item: string; ok: boolean; note?: string; photoRef?: string }>): Promise<{ data?: CheckResultView; error?: SbgError }> => {
      if (!client || !did) return {};
      const r = await client.api.submitCheck(did, { ...pick, answers });
      if (r.error) return { error: r.error };
      buzz();
      await refresh();
      return { data: narrow<CheckResultView>(r.data) ?? undefined };
    },
    [client, did, refresh],
  );

  /** A problem with the vehicle they are out in. The office hears at once; said back in a toast. */
  const sendDefect = useCallback(
    async (body: { item: string; note: string; photoRef?: string; safe: boolean }): Promise<SbgError | null> => {
      if (!client || !did) return null;
      const r = await client.api.reportDefect(did, body);
      if (r.error) return r.error;
      buzz();
      pushToast(body.safe ? { tone: 'ok', icon: 'check', title: t('driver.toast.defectSent'), detail: t('driver.toast.defectSentDetail') } : { tone: 'warn', icon: 'warning', title: t('driver.toast.defectUnsafe'), detail: t('driver.toast.defectUnsafeDetail') });
      return null;
    },
    [client, did, pushToast],
  );

  /** Broken down on the road: the office hears at once, with where the phone is. Answers what was kept, or why not. */
  const sendBreakdown = useCallback(
    async (body: { cause: string; note: string; photoRef?: string; lat?: number; lng?: number }): Promise<{ data?: BreakdownView; queued?: boolean; error?: SbgError }> => {
      if (!client || !did) return {};
      // Dated now, whenever it reaches the office: with no signal it waits on this phone (shared/outbox.ts).
      const r = await client.api.reportBreakdown(did, { ...body, observedAt: new Date().toISOString() });
      if (r.error) return { error: r.error };
      buzz();
      if (r.status === 202) return { queued: true };
      return { data: narrow<BreakdownView>(r.data) ?? undefined };
    },
    [client, did],
  );

  /** The broken-down vehicles of this driver's fleet with loads still to take over. Nothing on a failure: it is only a link. */
  const loadTakeOvers = useCallback(async (): Promise<TakeOverView[]> => {
    if (!client || !did) return [];
    const r = await client.api.breakdownsToTakeOver(did);
    return r.error ? [] : (narrow<TakeOverView[]>(r.data) ?? []);
  }, [client, did]);

  /**
   * 2026-12-09 (w4-console round 3) — the office hand-overs waiting for this driver to read the other driver's badge when they meet,
   * for the line on Home. Nothing on a failure or with no signal: it is only a link, and the bell has said it too.
   */
  const loadHandOversWaiting = useCallback(async (): Promise<HandOverWaitingView[]> => {
    if (!client || !did) return [];
    const r = await client.api.handOversWaiting(did);
    return r.error ? [] : (narrow<HandOverWaitingView[]>(r.data) ?? []);
  }, [client, did]);

  /**
   * The loads taken over, with the other driver's code: they are this driver's from now. 2026-12-03 — where this phone is
   * goes with it (handoverFix: how sure, and when): their pass's QR code scanned off their phone is enough; its six
   * digits typed are taken only where this phone surely says it is at the vehicle.
   */
  const sendTakeOver = useCallback(
    async (body: { breakdownId: string; pass: string }): Promise<{ data?: TakenOverView; error?: SbgError }> => {
      if (!client || !did) return {};
      const r = await client.api.takeOver(did, { ...body, position: await handoverFix() });
      if (r.error) return { error: r.error };
      buzz();
      await refresh();
      return { data: narrow<TakenOverView>(r.data) ?? undefined };
    },
    [client, did, refresh],
  );

  /**
   * 2026-12-09 — THE DRIVER HANDING OVER READS THE OTHER DRIVER'S BADGE FIRST (F7): who it is, as a counter is shown it (BadgeHolder
   * asks with the pass in the field); said to be them (`confirmed`), that driver may take the loads over. Asked with signal only: a
   * hand-over to a driver needs one, so nothing of it is kept on this phone.
   */
  const readTakersBadge = useCallback(
    async (pass: string, confirmed = false) => {
      if (!client || !did) return null;
      const r = await client.api.readTakersBadge(did, { pass, ...(confirmed ? { confirmed: true } : {}) });
      if (!r.error && confirmed) buzz();
      return { data: r.data ?? null, error: r.error ?? null };
    },
    [client, did],
  );

  /** "Tell me when I can start": asked while resting; the answer comes the moment the rest is over. */
  const tellWhenRested = useCallback(async () => {
    if (!client || !did) return;
    await run('rest', async () => {
      const r = await client.api.tellWhenRested(did);
      if (r.error) return fail(r.error);
      pushToast({ tone: 'ok', icon: 'check', title: t('driver.toast.restAsked'), detail: t('driver.toast.restAskedDetail') });
      await refresh();
    });
  }, [client, did, run, fail, pushToast, refresh]);

  /** 2026-12-23 — "Did you rest?", answered: yes starts the working day again where the silence ended; no leaves the hours as they are. */
  const answerRest = useCallback(
    async (rested: boolean) => {
      if (!client || !did) return;
      await run('rest', async () => {
        const r = await client.api.answerRest(did, rested);
        if (r.error) return fail(r.error);
        if (rested) {
          buzz();
          pushToast({ tone: 'ok', icon: 'check', title: t('driver.toast.restTaken'), detail: t('driver.toast.restTakenDetail') });
        }
        await refresh();
      });
    },
    [client, did, run, fail, pushToast, refresh],
  );

  /** 2026-12-26 — the trip they share from Google Maps, given to their office for this shift; none takes it back (TripForOffice.tsx). */
  const shareTrip = useCallback(
    async (url?: string): Promise<SbgError | null> => {
      if (!client || !did) return null;
      let refusedWith: SbgError | null = null;
      await run('share-trip', async () => {
        const r = await client.api.shareTrip(did, url);
        if (r.error) {
          refusedWith = r.error;
          return;
        }
        const trip = narrow<{ trip?: { url: string; at: string } }>(r.data)?.trip;
        setState((s) => (s.session.assignment ? { ...s, session: { ...s.session, assignment: { ...s.session.assignment, tripLink: trip } } } : s));
        pushToast({ tone: 'ok', icon: 'check', title: t(trip ? 'driver.trip.shared' : 'driver.trip.stopped') });
      });
      return refusedWith;
    },
    [client, did, run, pushToast],
  );

  /**
   * 2026-11-12 — the driver sets what the vehicle takes (the owner: "the driver should be able to adjust the weight and volume");
   * 2026-11-13 — and, on their own vehicle, the loading equipment it carries (the whole list), in the same save.
   */
  const setLoadSpace = useCallback(
    async (vehicleId: string, body: { capacityKg: number; volumeM3: number | null; loadLengthM?: number | null }, equipment?: string[]): Promise<SbgError | null> => {
      if (!client) return null;
      const r = await client.api.setLoadSpace(vehicleId, body);
      if (r.error) return r.error;
      if (equipment) {
        const e = await client.api.setVehicleEquipment(vehicleId, equipment);
        if (e.error) return e.error;
      }
      buzz();
      pushToast({ tone: 'ok', icon: 'check', title: t('driver.toast.loadSaved'), detail: body.volumeM3 != null ? t('driver.toast.loadSavedDetail', { kg: body.capacityKg, litres: Math.round(body.volumeM3 * 1000) }) : t('driver.toast.loadSavedKg', { kg: body.capacityKg }) });
      await refresh();
      return null;
    },
    [client, pushToast, refresh],
  );

  /** 2026-11-21 — the plate of a vehicle of their own, corrected (the owner: "a mistake in the number plate"). */
  const correctPlate = useCallback(
    async (vehicleId: string, plate: string): Promise<SbgError | null> => {
      if (!client) return null;
      const r = await client.api.correctPlate(vehicleId, plate);
      if (r.error) return r.error;
      buzz();
      const now = narrow<{ plate: string }>(r.data)?.plate ?? plate;
      pushToast({ tone: 'ok', icon: 'check', title: t('driver.own.plateSaved', { plate: now }), detail: t('driver.own.plateSavedDetail') });
      await refresh();
      return null;
    },
    [client, pushToast, refresh],
  );

  /** 2026-11-21 — another vehicle of a courier's own (the owner: "I can't add a second car of mine"): on their list at once. */
  const addOwnVehicle = useCallback(
    async (body: { vehicleClass: string; plate: string; truckSubtype?: string; energy?: string }): Promise<SbgError | null> => {
      if (!client || !did) return null;
      const r = await client.api.addOwnVehicle(did, body);
      if (r.error) return r.error;
      buzz();
      const added = narrow<{ vehicle: { plate: string } }>(r.data)?.vehicle.plate ?? body.plate;
      pushToast({ tone: 'ok', icon: 'check', title: t('driver.own.added', { plate: added }), detail: t('driver.own.addedDetail') });
      await refresh();
      return null;
    },
    [client, did, pushToast, refresh],
  );

  /** 2026-11-21 — a vehicle of their own taken off their list: sold, scrapped, or added by mistake. */
  const retireOwnVehicle = useCallback(
    async (vehicleId: string, plate: string): Promise<SbgError | null> => {
      if (!client || !did) return null;
      const r = await client.api.retireOwnVehicle(did, vehicleId);
      if (r.error) return r.error;
      buzz();
      pushToast({ tone: 'ok', icon: 'check', title: t('driver.own.removed', { plate }) });
      await refresh();
      return null;
    },
    [client, did, pushToast, refresh],
  );

  /** The bodies a truck is registered with — empty where they cannot be read: the server still asks for one. */
  const truckBodies = useCallback(async (): Promise<Array<{ id: string; label: string }>> => {
    if (!client) return [];
    const r = await client.api.truckSubtypes();
    return r.error ? [] : (narrow<Array<{ id: string; label: string }>>(r.data) ?? []).map((b) => ({ id: b.id, label: b.label }));
  }, [client]);

  /** 2026-11-13 — who works with this driver on a job (unusual loads, U1): loads that need more hands are offered by it. */
  const setHelpers = useCallback(
    async (helpers: number): Promise<SbgError | null> => {
      if (!client || !did) return null;
      const r = await client.api.setHelpers(did, helpers);
      if (r.error) return r.error;
      buzz();
      pushToast({ tone: 'ok', icon: 'check', title: t('driver.helpers.saved') });
      await refresh();
      return null;
    },
    [client, did, pushToast, refresh],
  );

  const matchRate = useCallback(
    async (vehicleId: string, price: number) => {
      if (!client) return;
      await run('rate', async () => {
        const r = await client.api.setVehiclePrice(vehicleId, price);
        if (r.error) return fail(r.error);
        buzz();
        pushToast({ tone: 'ok', icon: 'wallet', title: t('driver.toast.rateUpdated'), detail: t('driver.toast.rateUpdatedDetail') });
        await refresh();
      });
    },
    [client, run, fail, pushToast, refresh],
  );

  /**
   * F3 — THE WAITING CLOCK, started and stopped at the gate.
   *
   * No time is sent: the server takes its own when the tap lands. A typed time is a claim in a dispute
   * the driver has a stake in; a tap is a record, and that is what lets the shipper accept the number.
   *
   * Refreshes afterwards rather than patching the row locally, because what comes back is not just the
   * timestamp — it is the minutes, the free window deducted, and the amount. Guessing any of those on the
   * phone would mean the driver and the fleet reading different numbers off the same wait.
   */
  const clockGate = useCallback(
    async (departureId: string, bookingId: string, where: 'loading' | 'delivery', arrived: boolean) => {
      if (!client || !did) return;
      await run(`${arrived ? 'arrive' : 'free'}:${bookingId}:${where}`, async () => {
        const r = arrived
          ? await client.api.departureArrived(departureId, bookingId, where)
          : await client.api.departureFreeToGo(departureId, bookingId, where);
        if (r.error) {
          setState((s) => ({ ...s, error: r.error }));
          return;
        }
        await refresh();
      });
    },
    [client, did, run, refresh],
  );

  /**
   * SECURED AND READY TO PULL AWAY.
   *
   * The photograph that settles an argument about damage is taken HERE, hours before the argument —
   * at the loading gate, where the driver is already standing and already tapping.
   */
  const secureBooking = useCallback(
    async (departureId: string, bookingId: string, confirmed: string[], securementPhotoRef?: string): Promise<boolean> => {
      if (!client || !did) return false;
      let ok = false;
      await run(`secure:${bookingId}`, async () => {
        const r = await client.api.secureBooking(departureId, bookingId, { confirmed, ...(securementPhotoRef ? { securementPhotoRef } : {}) });
        if (r.error) {
          setState((s) => ({ ...s, error: r.error }));
          return;
        }
        ok = true;
        await refresh();
      });
      return ok;
    },
    [client, did, run, refresh],
  );

  /**
   * HANDED OVER at the door — the ending a run did not have.
   *
   * Resolves TRUE only when it went through, so the sheet stays open on a refusal with the name still in
   * it: re-typing "the man at the loading bay" in the rain is the kind of small cruelty that teaches a
   * driver to skip the field entirely.
   */
  const handOver = useCallback(
    async (
      departureId: string,
      bookingId: string,
      proof: { receiverName: string; photoRef: string; remarks?: string; confirmed: string[] },
    ): Promise<boolean> => {
      if (!client || !did) return false;
      let ok = false;
      await run(`deliver:${bookingId}`, async () => {
        const r = await client.api.handOver(departureId, bookingId, proof);
        if (r.error) {
          setState((s) => ({ ...s, error: r.error }));
          return;
        }
        ok = true;
        await refresh();
      });
      return ok;
    },
    [client, did, run, refresh],
  );

  /**
   * 2026-12-03 — WHICH SEARCH THE OFFERS ON SCREEN CAME FROM. Every search for work counts one up; a second look near the
   * driver (below) lands only on the search it belongs to, never on a later one.
   */
  const searchSeq = useRef(0);

  const runSuggest = useCallback(
    async (from: { lat: number; lng: number }, to: { lat: number; lng: number }, minEarn?: number) => {
      if (!client || !did) return;
      searchSeq.current += 1;
      await run('suggest', async () => {
        const r = await client.api.suggestWork(did, { from, to, ...(minEarn ? { minEarn } : {}) });
        if (r.error) return fail(r.error);
        const v = narrow<SuggestView>(r.data);
        setState((s) => withOffers(s, v));
      });
    },
    [client, did, run, fail],
  );

  /* ------------------------------------------------- the hold on a delivered load's pay (2026-11-15) */

  /* ------------------------------------------------------- a road route's load (2026-11-23, step 3c) */

  const loadRoadLoad = useCallback(async () => {
    if (!client || !did) return;
    const r = await client.api.roadLoad(did);
    if (!r.error) setState((s) => ({ ...s, roadLoad: narrow<RoadLoadView>(r.data) ?? { routes: [] } }));
  }, [client, did]);

  /** Take the bags that fit from a route's load: each claimed as any bag is; what was not taken is said, with why. */
  const takeRoadLoad = useCallback(
    async (from: string, to: string, codes: string[], hubName: string) => {
      if (!client || !did || !codes.length) return;
      await run(`road-${from}-${to}`, async () => {
        const r = await client.api.takeRoadLoad(did, codes);
        if (r.error) return fail(r.error);
        const res = narrow<{ taken: string[]; refused: Array<{ code: string; why: string }> }>(r.data) ?? { taken: [], refused: [] };
        if (res.taken.length) {
          buzz();
          pushToast({ tone: 'ok', icon: 'box', title: t('driver.roadLoad.takenToast', { count: res.taken.length }), detail: t('driver.roadLoad.takenToastDetail', { hub: hubName }) });
        }
        if (res.refused.length) {
          pushToast({ tone: 'warn', icon: 'box', title: t('driver.roadLoad.notTaken', { count: res.refused.length }), detail: res.refused.map((x) => `${x.code}: ${x.why}`).join(' · ') });
        }
        await Promise.all([refresh(), loadRoadLoad()]);
      });
    },
    [client, did, run, fail, pushToast, refresh, loadRoadLoad],
  );

  const loadHeldProblems = useCallback(async () => {
    if (!client || !did) return;
    const r = await client.api.heldProblems(did);
    if (!r.error) setState((s) => ({ ...s, heldProblems: (narrow<{ items?: HeldProblem[] }>(r.data)?.items ?? []) as HeldProblem[] }));
  }, [client, did]);

  /** Answer a reported problem once: words and the driver's own photos, shown beside the report. */
  const answerHeldProblem = useCallback(
    async (freightId: string, words: string, photoRefs: string[]): Promise<boolean> => {
      if (!client) return false;
      const key = `hold-answer:${freightId}`;
      setState((s) => ({ ...s, busy: key, error: null }));
      const r = await client.api.answerHeldProblem(freightId, words, photoRefs);
      setState((s) => ({ ...s, busy: null }));
      if (r.error) {
        fail(r.error);
        return false;
      }
      buzz();
      pushToast({ tone: 'ok', icon: 'check', title: t('driver.hold.answeredToast'), detail: t('driver.hold.answeredToastDetail') });
      await loadHeldProblems();
      return true;
    },
    [client, fail, pushToast, loadHeldProblems, t],
  );

  /* ------------------------------------------------------------ saved trips (2026-11-12) */

  /**
   * 2026-12-03 — THE LIST IS THERE AT ONCE, AND SAYS SO WHEN IT CANNOT BE READ. It is the way a driver says where they are
   * going, so what the phone kept is shown while the server is asked, and a read that fails is said on the list with a
   * way to ask again — where it used to leave the card off the screen for good.
   */
  const loadTrips = useCallback(async () => {
    if (!client || !did) return;
    const kept = stateRef.current.trips === null ? keptTrips<SavedTrip>(did) : null;
    if (kept) setState((s) => (s.trips === null ? { ...s, trips: tripsInOrder(kept) } : s));
    const r = await client.api.trips(did);
    if (r.error) {
      const tripsError = r.error;
      setState((s) => ({ ...s, tripsError }));
      return;
    }
    setState((s) => ({ ...s, trips: tripsInOrder(narrow<SavedTrip[]>(r.data) ?? []), tripsError: null }));
  }, [client, did]);
  // The list as it stands, kept on the phone after every change to it.
  useEffect(() => {
    if (did && state.trips) keepTrips(did, state.trips);
  }, [did, state.trips]);

  /** 2026-12-02 — the server's answer to an act on one trip, put in the list held: no second read of the whole list. */
  const putTrip = useCallback((data: unknown) => {
    const changed = narrow<SavedTrip | null>(data);
    if (changed?.tripId) setState((s) => ({ ...s, trips: withTrip(s.trips, changed) }));
  }, []);

  /**
   * 2026-12-03 — A ROUTE SAVED: the server's answer is put in the list held, and given back so the screen can go on it
   * at once. Returns the route, or why it did not go.
   */
  const saveTrip = useCallback(
    async (body: Record<string, unknown>): Promise<{ trip?: SavedTrip; failed?: SbgError }> => {
      if (!client || !did) return {};
      const r = await client.api.saveTrip(did, body);
      if (r.error) return { failed: r.error };
      const trip = narrow<SavedTrip | null>(r.data) ?? undefined;
      buzz();
      putTrip(r.data);
      // With days it is a trip, rung like an alarm: said once, here. Without, it is simply saved.
      pushToast({ tone: 'ok', icon: 'check', title: t('driver.toast.routeSaved'), ...(trip?.days.length ? { detail: t('driver.toast.tripSavedDetail') } : {}) });
      return { trip };
    },
    [client, did, pushToast, putTrip],
  );

  const skipTrip = useCallback(
    async (trip: SavedTrip, day: string, skip: boolean) => {
      if (!client || !did) return;
      await run('trip', async () => {
        const r = await client.api.skipTrip(did, trip.tripId, day, skip);
        if (r.error) return fail(r.error);
        putTrip(r.data);
      });
    },
    [client, did, run, fail, putTrip],
  );

  const pauseTrip = useCallback(
    async (trip: SavedTrip, paused: boolean) => {
      if (!client || !did) return;
      await run('trip', async () => {
        const r = await client.api.pauseTrip(did, trip.tripId, paused);
        if (r.error) return fail(r.error);
        putTrip(r.data);
      });
    },
    [client, did, run, fail, putTrip],
  );

  const removeTrip = useCallback(
    async (trip: SavedTrip) => {
      if (!client || !did) return;
      await run('trip', async () => {
        const r = await client.api.removeTrip(did, trip.tripId);
        if (r.error) return fail(r.error);
        setState((s) => ({ ...s, trips: (s.trips ?? []).filter((x) => x.tripId !== trip.tripId) }));
      });
    },
    [client, did, run, fail],
  );

  /** 2026-12-02 — a trip changed where it stands: its days, its time, its name. Returns why it did not go, or nothing. */
  const changeTrip = useCallback(
    async (trip: SavedTrip, body: Record<string, unknown>): Promise<SbgError | null> => {
      if (!client || !did) return null;
      const r = await client.api.updateTrip(did, trip.tripId, body);
      if (r.error) return r.error;
      buzz();
      putTrip(r.data);
      return null;
    },
    [client, did, putTrip],
  );

  /**
   * 2026-12-02 — THE ROAD SAID, SHOWN AS SAID AT ONCE. Telling the server is best-effort and not waited for, so the
   * screen the driver lands on did not know the road had been set until its next refresh — and could not confirm it, or
   * give the way there. What they said is put on the shift here, as the server will have it; the next refresh replaces it
   * with the server's own. Nothing off shift: there is no shift to put it on.
   */
  /** 2026-12-03 — the same for a patch: "Loads near me" is said on the shift at once, so the screen can confirm it. */
  const sayArea = useCallback((radiusKm: number) => {
    setState((s) => (s.session.active && s.session.assignment ? { ...s, session: { ...s.session, assignment: { ...s.session.assignment, work: { kind: 'area' as const, radiusKm, declaredAt: new Date().toISOString() } } } } : s));
  }, []);

  const sayLeg = useCallback((route: SavedRoute) => {
    setState((s) => (s.session.active && s.session.assignment ? { ...s, session: { ...s.session, assignment: { ...s.session.assignment, work: { kind: 'leg' as const, fromLabel: route.fromLabel, from: route.from, toLabel: route.toLabel, to: route.to, declaredAt: new Date().toISOString(), source: 'declared' as const } } } } : s));
  }, []);

  /**
   * A TRIP, GONE ON NOW (the owner: "much like an alarm"): its two ends put on the route and its loads asked for — the bell's
   * one tap. Off shift there is nothing to put them on: held, and run the moment the shift starts.
   *
   * 2026-12-03 — a route that starts where the phone is (the owner: "from their current location to a saved destination")
   * asks the phone now. A phone that cannot say starts it where it was saved, and says so. Standing at its end already,
   * nothing is set: a road from here to here matches no load, and "Your route is set" would be a lie.
   */
  const goTrip = useCallback(
    async (trip: SavedTrip) => {
      if (!stateRef.current.session.active) {
        setState((s) => ({ ...s, pendingTrip: trip, screen: 'home' }));
        return;
      }
      // 2026-12-03 — a reading from the last two minutes at once; the phone is asked only where there is none.
      const start = startOf(trip, trip.fromHere ? await herePosition(8_000) : null, t('driver.route.hereLabel'));
      if ('there' in start) return pushToast({ tone: 'info', icon: 'pin', title: t('driver.toast.routeThere', { place: trip.to.label }) });
      // Saved standing at its end, with no position to go from: there is no road to set until the phone can say.
      if ('noHere' in start) return pushToast({ tone: 'warn', icon: 'pin', title: t('driver.toast.noLocation'), detail: t('driver.toast.noLocationDetail') });
      if (start.saved) pushToast({ tone: 'warn', icon: 'pin', title: t('driver.toast.noLocation'), detail: t('driver.toast.routeFromSaved') });
      const from = start.from;
      const route: SavedRoute = { from: { lat: from.lat, lng: from.lng }, to: { lat: trip.to.lat, lng: trip.to.lng }, fromLabel: from.label, toLabel: trip.to.label, tripId: trip.tripId };
      if (did) saveRoute(did, route);
      setState((s) => ({ ...s, pendingTrip: null, route }));
      if (client && did) void client.api.declareLeg(did, { fromLabel: route.fromLabel, from: route.from, toLabel: route.toLabel, to: route.to });
      sayLeg(route);
      // 2026-12-03 — what this route asks a load to pay, set by the driver or by their fleet; none, every load.
      await runSuggest(route.from, route.to, trip.minEarn);
    },
    [client, did, runSuggest, sayLeg, pushToast],
  );

  /**
   * 2026-12-22 — THE ROAD DONE (the arrival card, arrival.ts): taken off the shift, so what is offered is the loads around the driver,
   * and kept for the fleet office as where and when it ended. With no signal it stays, and the card with it: tapped again later.
   */
  const legDone = useCallback(async () => {
    if (!client || !did) return;
    await run('leg-done', async () => {
      const r = await client.api.legDone(did);
      if (r.error) return fail(r.error);
      setState((s) => (s.session.assignment ? { ...s, session: { ...s.session, assignment: { ...s.session.assignment, work: undefined } } } : s));
      pushToast({ tone: 'ok', icon: 'check', title: t('driver.toast.routeDone'), detail: t('driver.toast.routeDoneDetail') });
    });
  }, [client, did, run, fail, pushToast]);

  /** 2026-12-22 — the way back: the same road turned round, from where the phone is now (else from the end just reached). */
  const wayBack = useCallback(async () => {
    const leg = legOf(stateRef.current.session.assignment?.work);
    if (!leg || !client || !did) return;
    await run('way-back', async () => {
      const here = await herePosition(8_000);
      const route: SavedRoute = { from: here ? { lat: here.lat, lng: here.lng } : leg.to, to: leg.from, fromLabel: here ? t('driver.route.hereLabel') : leg.toLabel, toLabel: leg.fromLabel };
      saveRoute(did, route);
      setState((s) => ({ ...s, route }));
      void client.api.declareLeg(did, { fromLabel: route.fromLabel, from: route.from, toLabel: route.toLabel, to: route.to });
      sayLeg(route);
    });
    const r = stateRef.current.route;
    if (r) await runSuggest(r.from, r.to);
  }, [client, did, run, sayLeg, runSuggest]);

  /** 2026-12-22 — "Not now": the card put away for this road; the road stays as it is. */
  const putArrivalAway = useCallback(() => {
    setState((s) => {
      const leg = legOf(s.session.assignment?.work);
      return leg ? { ...s, arrivalPutAway: leg.declaredAt } : s;
    });
  }, []);

  // The bell's tap (?trip=): the trip read and gone on — held until the driver is signed in and the app has loaded.
  const linkedTrip = useRef<string | null>(null);
  const openTripFromLink = useCallback(async () => {
    const tripId = linkedTrip.current;
    if (!tripId || !client || !did) return;
    linkedTrip.current = null;
    const r = await client.api.trips(did);
    if (r.error) return;
    const trips = narrow<SavedTrip[]>(r.data) ?? [];
    setState((s) => ({ ...s, trips }));
    const trip = trips.find((x) => x.tripId === tripId);
    if (trip) await goTrip(trip);
  }, [client, did, goTrip]);
  const openTripRef = useRef(openTripFromLink);
  openTripRef.current = openTripFromLink;
  useEffect(
    () =>
      onLaunch('trip', (id) => {
        linkedTrip.current = id;
        void openTripRef.current();
      }),
    [],
  );
  useEffect(() => {
    if (client && did && linkedTrip.current) void openTripRef.current();
  }, [client, did]);
  // Off shift when the bell was tapped: gone on the moment the shift starts.
  useEffect(() => {
    const held = state.pendingTrip;
    if (state.session.active && held) void goTrip(held);
  }, [state.session.active]);

  /**
   * 2026-12-21 — WHERE A GOOGLE MAPS LINK POINTS, shared to the app from Google Maps: the place's position and name, or why
   * not. `found: 'name'` is a place found by the name in the link, which the driver checks on the map.
   */
  const placeFromLink = useCallback(
    async (link: string): Promise<{ place?: LinkPlace; failed?: SbgError }> => {
      if (!client) return {};
      const r = await client.api.placeFromLink(link);
      if (r.error) return { failed: r.error };
      return { place: narrow<LinkPlace>(r.data) ?? undefined };
    },
    [client],
  );

  /** Resolve a typed place to a point + how sure we are — the driver's half of the shared place picker. */
  const geocodePlace = useCallback(
    async (q: string): Promise<GeocodeResult | null> => {
      const query = q.trim();
      if (!client || !query) return null;
      const r = await client.api.geocode(query);
      if (r.error || !r.data) return null;
      return narrow<GeocodeResult>(r.data);
    },
    [client],
  );

  /**
   * Find work AROUND me — the bike/bajaj search, and the one the rider will pull up all day.
   *
   * It asks the phone where it is rather than making them name a place, because for a rider there is no
   * place to name: there is here, and how far they will ride. The radius is also DECLARED, so the pop-ups
   * that reach them for the rest of the shift use the same number they just chose — one decision, not two.
   */
  /**
   * 2026-12-03 — THE SECOND LOOK NEAR THE DRIVER, from where the phone says it is now. Quiet: a failed one leaves the first
   * list standing, one overtaken by another search is dropped, and it never swaps a list the driver has started through.
   */
  const lookAgainNear = useCallback(
    async (mine: number, at: GeoPoint, radiusKm: number) => {
      if (!client || !did) return;
      const minEarn = minEarnFilter(stateRef.current.form.minEarn);
      const r = await client.api.suggestNearby(did, { at, radiusKm, ...(minEarn ? { minEarn } : {}) });
      if (r.error || mine !== searchSeq.current) return;
      const v = narrow<SuggestView>(r.data);
      setState((s) => (s.screen !== 'offers' || s.offerIndex !== 0 ? s : withOffers(s, v)));
    },
    [client, did],
  );

  const findNearby = useCallback(async () => {
    if (!client || !did) return;
    const radiusKm = stateRef.current.form.radiusKm;
    const mine = (searchSeq.current += 1);
    // 2026-12-03 — where the first search looked and the phone's newer reading, in either order: moved further than a
    // quarter of how far they look, the loads are looked for again from where the phone is now (secondLook).
    const second = secondLook(radiusKm, () => mine === searchSeq.current, (at) => void lookAgainNear(mine, at, radiusKm));
    await run('suggest', async () => {
      // 2026-12-03 — a reading from the last two minutes at once; the phone is asked only where there is none.
      // 2026-12-03 — one whose speed nobody knows, older than half a minute, is checked while the search goes on.
      const at = await herePosition(10_000, second.moved);
      if (!at) {
        // No permission, or no signal: say so once, and leave them the route search that needs no GPS.
        pushToast({ tone: 'warn', icon: 'pin', title: t('driver.toast.noLocation'), detail: t('driver.toast.noLocationDetail') });
        return;
      }
      saveRadius(did, radiusKm);
      void client.api.declareArea(did, radiusKm); // best-effort: the search still stands if this fails
      sayArea(radiusKm);
      const r = await client.api.suggestNearby(did, { at, radiusKm, ...(minEarnFilter(stateRef.current.form.minEarn) ? { minEarn: minEarnFilter(stateRef.current.form.minEarn) } : {}) });
      if (r.error) return fail(r.error);
      const v = narrow<SuggestView>(r.data);
      setState((s) => withOffers(s, v));
      second.looked(at);
    });
  }, [client, did, run, fail, pushToast, sayArea, lookAgainNear]);

  const repeatRoute = useCallback(async () => {
    const r = did ? savedRoute(did) : null;
    if (!r) return go('route');
    // 2026-12-03 — a road gone on from a saved route is that route gone on again: from where the phone is NOW, with what
    // it asks a load to pay. Repeating the road as stored set off from where the phone was the last time.
    const trip = r.tripId ? stateRef.current.trips?.find((x) => x.tripId === r.tripId) : undefined;
    if (trip) return goTrip(trip);
    // 2026-12-02 — repeating a road is saying it again: the server is told, as it is when the road is typed.
    if (client && did) void client.api.declareLeg(did, { fromLabel: r.fromLabel, from: r.from, toLabel: r.toLabel, to: r.to });
    sayLeg(r);
    await runSuggest(r.from, r.to);
  }, [did, go, runSuggest, client, sayLeg, goTrip]);

  const setOfferIndex = useCallback((offerIndex: number) => setState((s) => ({ ...s, offerIndex })), []);

  const dropOffer = (offerId: string) =>
    setState((s) => {
      const offers = s.offers.filter((o) => o.offerId !== offerId);
      return { ...s, offers, offerIndex: Math.max(0, Math.min(s.offerIndex, offers.length - 1)) };
    });

  /**
   * 2026-11-05 — PRE-DROP-OFF: take on what a shop has coming for one stop, or let it go. Said on the row at once — the room
   * is held (or freed) on the vehicle — and the kilos left follow from the server's own count.
   */
  const takeOnAhead = useCallback(
    async (a: AheadView) => {
      if (!client || !did) return;
      await run(`ahead-${a.agentDid}:${a.hopKey}`, async () => {
        const r = await client.api.takeOnAhead(did, a.agentDid, a.hopKey);
        if (r.error) return fail(r.error);
        const promise = narrow<{ promiseId: string; state: string; kg: number }>(r.data);
        buzz();
        setState((s) => ({
          ...s,
          remaining: Math.round((s.remaining - (promise?.kg ?? a.kg)) * 100) / 100,
          ahead: s.ahead.map((x) => (x.agentDid === a.agentDid && x.hopKey === a.hopKey ? { ...x, mine: { promiseId: promise?.promiseId ?? '', state: promise?.state ?? 'promised' } } : x)),
        }));
        pushToast({ tone: 'ok', icon: 'box', title: t('driver.ahead.takenToast'), detail: t('driver.ahead.takenToastDetail', { stop: a.hopLabel, shop: a.shopName }) });
      });
    },
    [client, did, run, fail, pushToast],
  );

  const letGoAhead = useCallback(
    async (promiseId: string) => {
      if (!client || !did) return;
      await run(`ahead-${promiseId}`, async () => {
        const r = await client.api.letGoAhead(did, promiseId);
        if (r.error) return fail(r.error);
        setState((s) => {
          const was = s.ahead.find((x) => x.mine?.promiseId === promiseId);
          return {
            ...s,
            remaining: was ? Math.round((s.remaining + was.kg) * 100) / 100 : s.remaining,
            ahead: s.ahead.map((x) => (x.mine?.promiseId === promiseId ? { ...x, mine: undefined } : x)),
          };
        });
        pushToast({ tone: 'info', icon: 'box', title: t('driver.ahead.letGoToast') });
      });
    },
    [client, did, run, fail, pushToast],
  );

  const answerOffer = useCallback(
    async (offer: OfferView, take: boolean) => {
      if (!client) return;
      await run(`${take ? 'claim' : 'ignore'}:${offer.offerId}`, async () => {
        const r = take ? await client.api.claimOffer(offer.offerId) : await client.api.ignoreOffer(offer.offerId);
        if (r.error) {
          // A lapsed or already-taken offer is DEAD: the legacy page left the card on screen,
          // so the next tap failed the same way. Drop it and say why.
          if (r.error.code === 'WINDOW_EXPIRED' || r.error.code === 'INVALID_STATE' || r.error.code === 'CONFLICT') {
            dropOffer(offer.offerId);
          }
          // Reconcile FIRST, then report. A successful refresh ends with `error: null`, so
          // failing before it erased the whole explanation: the card vanished from the deck and
          // the driver was never told why their claim was refused.
          await refresh();
          fail(r.error);
          return;
        }
        buzz();
        dropOffer(offer.offerId);
        if (take) {
          pushToast({
            tone: 'ok',
            icon: 'box',
            title: t('driver.toast.claimed', { kg: offer.weightKg }),
            detail: t('driver.toast.claimedDetail', { dest: offer.destLabel }),
          });
          await refresh();
        }
      });
    },
    [client, run, fail, pushToast, refresh],
  );

  /**
   * Round 37 — taken on its seal: what the driver read off it, photographed, as it was closed. 2026-12-03 — and the bag's
   * tag in front of the phone: its QR code as scanned, or its number with the check code (where the phone surely says it
   * is at the bag). Resolves to the refusal, so the sheet that asked says it where the driver is looking — a seal number
   * not the one it was closed with says how many wrong ones hold the bag; null means it is on board.
   */
  const loadBag = useCallback(
    async (ref: string, take?: { sealNumber?: string; photoRef: string; asClosed: boolean }, proof?: { qr: string } | { check: string } | null): Promise<SbgError | null> => {
      if (!client || !state.driver?.badgeId) return null;
      let refused: SbgError | null = null;
      await run(`load:${ref}`, async () => {
        // 2026-11-10 — where the phone is as the bag is taken: kept with its photo, and (2026-12-03) asked of a number typed.
        const r = await client.api.loadBag(ref, state.driver!.badgeId!, take, take ? await handoverFix() : undefined, proof);
        if (r.error) {
          // 2026-12-04 — no answer in time may still have loaded it, and a bag already taken is told by the loads: they are
          // asked again, and the sheet closes when the bag shows on board (the review of 12-04).
          if (r.error.code === 'TIMEOUT' || r.error.code === 'INVALID_STATE') await refresh();
          // 2026-12-04 — a number typed with its check code waits for signal, and a QR code scanned waits on this phone only
          // from where it surely stood by the bag (shared/outbox.ts): said in the sheet, where the driver still stands at it.
          if (isOffline(r.error) && proof) {
            refused = r.error;
            return;
          }
          if (isSignInRequired(r.error) || isOffline(r.error)) return fail(r.error);
          refused = r.error;
          // Held on the third wrong seal number: the list shows it held.
          if (r.error.code === 'UNIT_HELD') await refresh();
          return;
        }
        buzz();
        // 2026-12-04 — with no signal it waits on this phone and is checked when it goes (its seal number, the QR code): said
        // as that, not "on board" (the review of 12-04). A number typed with its check code is not kept at all: it waits for
        // signal (shared/outbox.ts).
        if (r.status === 202) return pushToast({ tone: 'info', icon: 'offline', title: t('driver.toast.bagLoadQueued', { ref }), detail: t('driver.toast.bagLoadQueuedDetail') });
        const moved = narrow<LoadBagView>(r.data)?.moved?.length ?? 0;
        pushToast({
          tone: 'ok',
          icon: 'box',
          title: t('driver.toast.onBoard', { ref }),
          detail: moved === 1 ? t('driver.toast.parcelsLoadedOne', { count: moved }) : t('driver.toast.parcelsLoadedMany', { count: moved }),
        });
        await refresh();
      });
      return refused;
    },
    [client, state.driver, run, fail, pushToast, refresh],
  );

  /**
   * Round 37 — A BAG A COUNTER LOADED ONTO THIS DRIVER, by the pass on their phone: read now — the number off its seal,
   * a photograph, as it was closed. It is received nowhere until they have. With no signal it waits on this phone.
   */
  const takeBag = useCallback(
    async (ref: string, body: { sealNumber?: string; photoRef: string; asClosed: boolean }): Promise<true | SbgError | null> => {
      if (!client) return null;
      let ok: true | SbgError | null = null;
      await run(`take:${ref}`, async () => {
        const r = await client.api.takeBag(ref, { ...body, position: await handoverFix() });
        if (r.error) {
          if (!isOffline(r.error)) await refresh();
          // 2026-12-03 — a refusal is said in the sheet that asked (a wrong seal number: how many wrong ones hold the bag).
          if (isSignInRequired(r.error) || isOffline(r.error)) return fail(r.error);
          ok = r.error;
          return;
        }
        buzz();
        ok = true;
        if (r.status === 202) return pushToast({ tone: 'info', icon: 'offline', title: t('driver.toast.bagReadQueued'), detail: t('driver.toast.bagReadQueuedDetail') });
        pushToast({ tone: 'ok', icon: 'box', title: t('driver.toast.bagRead', { ref }), detail: t('driver.toast.bagReadDetail') });
        await refresh();
      });
      return ok;
    },
    [client, run, fail, pushToast, refresh],
  );

  /**
   * 2026-12-04 — A BAG ABOARD, ITS TAG SHOWN: its QR code (the secret in it) and the check code, for the hub or shop it is
   * handed to when the tag on the bag is lost or will not scan. Only the driver carrying it is answered; asked fresh each
   * time the sheet opens, so a tag made new at a counter shows the new one. 2026-12-04 — the answer as it came: its QR code
   * changes every 30 seconds and is asked again while the sheet is open (shared/ui/LiveBagTag.tsx).
   */
  const bagTag = useCallback<LiveTagRead>(async (code) => (client && code ? client.api.bagSticker(code) : null), [client]);

  /**
   * 2026-12-04 — WHILE "SHOW MY BADGE" IS OPEN, THE PASS IN FORCE (the review of 12-04): five wrong codes at a counter give the
   * badge a new code while it is on the screen. Only the shift is asked again — not the loads, the rates and the rest a full
   * refresh asks — and nothing changes on the screen unless the pass did.
   */
  const refreshBadge = useCallback(async () => {
    if (!client || !did) return;
    const r = await client.api.session(did);
    if (r.error) return;
    const fresh = narrow<SessionView>(r.data);
    if (!fresh?.active) return;
    setState((s) =>
      s.session.active && (s.session.handoverPass !== fresh.handoverPass || s.session.handoverQr !== fresh.handoverQr)
        ? { ...s, session: { ...s.session, handoverPass: fresh.handoverPass, handoverQr: fresh.handoverQr } }
        : s,
    );
  }, [client, did]);

  /** 2026-11-06 — the open shops near a closed one this bag goes to (the owner, point 6). */
  const shopsNear = useCallback(
    async (kind: 'bag' | 'parcel', ref: string): Promise<{ closed: { did: string; name: string; marked: boolean }; shops: Array<{ did: string; name: string; km: number }> } | null> => {
      const did = stateRef.current.driver?.did;
      if (!client || !did) return null;
      const r = kind === 'bag' ? await client.api.bagShopsNear(did, ref) : await client.api.parcelShopsNear(did, ref);
      if (r.error) {
        fail(r.error);
        return null;
      }
      return narrow<{ closed: { did: string; name: string; marked: boolean }; shops: Array<{ did: string; name: string; km: number }> }>(r.data) ?? null;
    },
    [client, fail],
  );

  /** …the driver's pick, its buyers asked (or the door found shut, said): the bag then says where most chose. */
  const askBuyers = useCallback(
    async (kind: 'bag' | 'parcel', ref: string, shopDids: string[], shut: boolean): Promise<boolean> => {
      const did = stateRef.current.driver?.did;
      if (!client || !did) return false;
      let ok = false;
      await run(`shop-choice:${ref}`, async () => {
        const r = kind === 'bag' ? await client.api.bagShopChoice(did, ref, shopDids, shut) : await client.api.parcelShopChoice(did, ref, shopDids, shut);
        if (r.error) return fail(r.error);
        ok = true;
        pushToast({ tone: 'ok', icon: 'send', title: t('driver.shopClosed.asked'), detail: t('driver.shopClosed.askedDetail') });
        await refresh();
      });
      return ok;
    },
    [client, run, fail, pushToast, refresh, t],
  );

  /** Round 37 — a bag the driver takes or carries, not as it was closed: held where it is, operations told. */
  const reportBagTamper = useCallback(
    async (ref: string, body: { finding: 'seal_not_as_written' | 'seal_broken' | 'wrap_cut'; numberRead?: string; photoRefs: string[]; note?: string }): Promise<boolean> => {
      if (!client) return false;
      let ok = false;
      await run(`bag-tamper:${ref}`, async () => {
        const r = await client.api.reportBagTamper(ref, body);
        if (r.error) {
          if (!isOffline(r.error)) await refresh();
          return fail(r.error);
        }
        buzz();
        ok = true;
        if (r.status === 202) return pushToast({ tone: 'warn', icon: 'offline', title: t('driver.toast.tamperQueued'), detail: t('driver.toast.bagHeldQueuedDetail') });
        pushToast({ tone: 'warn', icon: 'warning', title: t('driver.toast.bagHeld', { ref }), detail: t('driver.toast.bagHeldDetail') });
        await refresh();
      });
      return ok;
    },
    [client, run, fail, pushToast, refresh],
  );

  /** S26/S33 — downscale + EXIF-strip + upload a captured securement photo → its mediaId (null on failure). */
  const uploadPhoto = useCallback(
    async (kind: MediaKind, file: File): Promise<Uploaded> => {
      if (!client) return { failed: t('upload.failed') };
      // Why it did not go, in words for under the photo (2026-11-02, the owner: "It silently refused").
      try {
        const { dataUrl, thumbDataUrl } = await downscaleImage(file);
        const r = await client.api.uploadMedia(kind, dataUrl, thumbDataUrl);
        if (r.error) {
          // No signal, and the photo of a report that waits on this phone: it waits too, and goes first (shared/heldPhotos.ts).
          const held = isOffline(r.error) && mayHold(kind) ? holdPhoto(kind, dataUrl, thumbDataUrl) : null;
          if (held) {
            pushToast({ tone: 'info', icon: 'camera', title: t('driver.toast.photoHeld'), detail: t('driver.toast.photoHeldDetail') });
            return held;
          }
          const said = uploadFailureSentence(r.error, 'photo');
          pushToast({ tone: 'danger', icon: 'camera', title: t('driver.toast.photoFailed'), detail: said });
          return { failed: said };
        }
        return narrow<{ mediaId: string }>(r.data)?.mediaId ?? { failed: t('upload.failed') };
      } catch (e) {
        const said = uploadFailureSentence(e, 'photo');
        pushToast({ tone: 'danger', icon: 'camera', title: t('driver.toast.photoUnreadable'), detail: said });
        return { failed: said };
      }
    },
    [client, pushToast],
  );

  /**
   * Authenticated byte loader for another driver's ROAD photo — a media endpoint needs the bearer, so no
   * plain <img src> can reach one.
   *
   * Thumbnails by default, and that is deliberate: this runs on a connection the driver pays for by the
   * megabyte, and the road list is read at a junction. Nothing here loads until a photo is asked for.
   */
  const loadRoadPhoto = useCallback(
    (mediaId: string, variant: 'full' | 'thumb' = 'thumb') =>
      client ? client.api.mediaBlob(mediaId, variant) : Promise.resolve({ data: null, error: {} as unknown }),
    [client],
  );

  /** S32b/S33 — pick up a claimed dedicated-freight job (claimed → in_transit), through the load-safety gate:
   *  the confirmed checklist keys + the securement photo mediaId. */
  const pickupFreight = useCallback(
    async (ref: string, check: { confirmed: string[]; securementPhotoId: string; reservations?: string; seals?: Array<{ sealId: string; number: string; photoRef: string }>; inspection?: Array<{ point: string; photoRef: string }>; countedPieces?: number; scannedPackages?: number[] }) => {
      const did = stateRef.current.driver?.did;
      if (!client || !did) return;
      await run(`freight:${ref}`, async () => {
        // 2026-11-10 — where the phone is as the goods are taken over: kept with the photo and the time; never refused for.
        const r = await client.api.pickupFreight(ref, did, { ...check, position: await handoverFix() });
        if (r.error) {
          // Reconcile FIRST, then report (mirror answerOffer): if the job moved on elsewhere the stale
          // 'Pick up' row would loop the same 400 on every re-tap — a refresh flips it to its true control.
          // Skip it while offline so the row stays and the driver can retry when the network returns.
          if (!isOffline(r.error)) await refresh();
          return fail(r.error);
        }
        buzz();
        gateDone(did, 'pickup', ref);
        pathDone('load-pickup');
        pushToast({ tone: 'ok', icon: 'truck', title: t('driver.toast.freightPickedUp'), detail: t('driver.toast.freightPickedUpDetail') });
        await refresh();
      });
    },
    [client, run, fail, pushToast, refresh],
  );

  /** S32b/S33 — deliver an in-transit dedicated-freight job (in_transit → delivered), with the confirmed
   *  unload-checklist keys. */
  const deliverFreight = useCallback(
    async (ref: string, check: { confirmed: string[]; receiverName: string; podPhotoId: string; remarks?: string; exceptions?: Array<{ kind: 'short' | 'over' | 'damaged' | 'wrong' | 'refused'; count: number; photoRefs?: string[] }>; sealsAtDelivery?: "as_on_the_note" | "not_as_on_the_note"; terminalReceipt?: string; deliveryCode?: string; nameChecked?: boolean; paidSeen?: boolean; scannedPackages?: number[]; packagesByHand?: boolean }) => {
      const did = stateRef.current.driver?.did;
      if (!client || !did) return;
      await run(`freight:${ref}`, async () => {
        const r = await client.api.deliverFreight(ref, did, { ...check, position: await handoverFix() });
        if (r.error) {
          if (!isOffline(r.error)) await refresh(); // reconcile a moved-on job before showing the error
          return fail(r.error);
        }
        buzz();
        gateDone(did, 'deliver', ref);
        pathDone('load-deliver');
        // A part refused at the handover (2026-10-27): said as it is delivered — those packages stay with the driver.
        const refused = check.exceptions?.find((x) => x.kind === 'refused')?.count ?? 0;
        // 2026-11-15 — paid first by a person: the pay waits 24 hours for a problem to be reported (the hold).
        const held = Boolean(narrow<{ heldPay?: { until?: string } }>(r.data)?.heldPay?.until);
        pushToast({ tone: 'ok', icon: 'check', title: t('driver.toast.freightDelivered'), detail: refused ? t('driver.toast.freightDeliveredPart', { n: refused }) : held ? t('driver.toast.freightDeliveredHeld') : t('driver.toast.freightDeliveredDetail') });
        await refresh();
      });
    },
    [client, run, fail, pushToast, refresh],
  );

  /** FP3b — the driver was at the door and could not hand over: the attempt is written down, the sender is told,
   *  and the load stays on the van (nothing moves in the list — the same row keeps its Deliver control). */
  const failDelivery = useCallback(
    async (ref: string, input: { outcome: 'absent' | 'refused' | 'unreachable' | 'no_code'; note?: string }) => {
      const did = stateRef.current.driver?.did;
      if (!client || !did) return;
      await run(`freight:${ref}`, async () => {
        const r = await client.api.failDelivery(ref, did, { ...input, position: await handoverFix() });
        if (r.error) {
          if (!isOffline(r.error)) await refresh();
          return fail(r.error);
        }
        gateDone(did, 'deliver', ref); // the next time at the door is a new one: another name, another photo
        pushToast({ tone: 'info', icon: 'truck', title: t('driver.toast.attemptRecorded'), detail: t('driver.toast.attemptRecordedDetail') });
        await refresh();
      });
    },
    [client, run, fail, pushToast, refresh],
  );

  /** FP8 — the driver gives a claimed load back before pickup. It goes back on the market, the sender's charge
   *  comes back, and the sender (and the office that put it on them) is told why. Their list loses the row. */
  const handBack = useCallback(
    async (ref: string, reason: string) => {
      const did = stateRef.current.driver?.did;
      if (!client || !did) return;
      await run(`freight:${ref}`, async () => {
        const r = await client.api.handBack(ref, reason);
        if (r.error) {
          if (!isOffline(r.error)) await refresh();
          return fail(r.error);
        }
        gateDone(did, 'pickup', ref);
        pushToast({ tone: 'info', icon: 'truck', title: t('driver.toast.handedBack'), detail: t('driver.toast.handedBackDetail') });
        await refresh();
      });
    },
    [client, run, fail, pushToast, refresh],
  );

  /** A load the shipper pays them for directly: they say it was paid, the price agreed (the user, 2026-10-27: "Driver ticks
   *  'paid'"). On the record for both sides; their loads and their register read it back. */
  const sayPaid = useCallback(
    async (ref: string) => {
      if (!client) return;
      await run(`paid:${ref}`, async () => {
        const r = await client.api.paidDirect(ref);
        if (r.error) return fail(r.error);
        pushToast({ tone: 'ok', icon: 'check', title: t('common.paidDirect.toast'), detail: t('common.paidDirect.toastDetail') });
        await refresh();
        void fetchJobsWith(stateRef.current.jobsQuery);
      });
    },
    [client, run, fail, pushToast, refresh, fetchJobsWith],
  );

  /** …or, delivered, NOT paid yet (2026-10-27): the shipper is told and sees it on the load. */
  const sayNotPaid = useCallback(
    async (ref: string) => {
      if (!client) return;
      await run(`notpaid:${ref}`, async () => {
        const r = await client.api.notPaidDirect(ref);
        if (r.error) return fail(r.error);
        pushToast({ tone: 'info', icon: 'info', title: t('common.paidDirect.notPaidToast'), detail: t('common.paidDirect.notPaidToastDetail') });
        void fetchJobsWith(stateRef.current.jobsQuery);
      });
    },
    [client, run, fail, pushToast, fetchJobsWith],
  );

  /** S33b — log a temperature reading for a cold-chain freight in transit. An out-of-band reading warns the
   *  driver (and flags the load for the control tower). */
  const logTemp = useCallback(
    async (ref: string, celsius: number) => {
      const did = stateRef.current.driver?.did;
      if (!client || !did) return;
      await run(`temp:${ref}`, async () => {
        const r = await client.api.recordTemp(ref, did, celsius);
        if (r.error) {
          if (!isOffline(r.error)) await refresh();
          return fail(r.error);
        }
        buzz();
        // Warn on THIS reading's own verdict, not the sticky freight flag (which stays true after any past
        // breach) — an in-band reading logged after a recovery must read as fine, not as a fresh alert.
        const breach = lastReadingBreached(narrow<{ tempReadings?: Array<{ breach: boolean }> }>(r.data)?.tempReadings);
        pushToast(
          breach
            ? { tone: 'warn', icon: 'warning', title: t('driver.toast.tempOutOfRange'), detail: t('driver.toast.tempOutOfRangeDetail') }
            : { tone: 'ok', icon: 'check', title: t('driver.toast.tempLogged') },
        );
        await refresh();
      });
    },
    [client, run, fail, pushToast, refresh],
  );

  /**
   * Round 14 — the load is at a border post, has cleared it, or is at a hub. Where the phone is goes with it when the
   * phone knows (the rest of the drive is worked out from there); without a fix the step is said all the same. With no
   * signal it waits on this phone, and the screen shows it as said so the next step can follow.
   */
  const sayPassage = useCallback(
    async (ref: string, kind: SaidPassage['kind'], place?: string, seals?: { asTheyWere?: boolean; replaced?: Array<{ sealId: string; newNumber: string; photoRef: string; officer?: string }> }) => {
      if (!client) return;
      await run(`passage:${ref}`, async () => {
        const name = place?.trim().replace(/\s+/g, ' ');
        const location = await currentPosition(5_000);
        const at = new Date().toISOString();
        const r = await client.api.recordPassage(ref, { kind, ...(kind === 'at_border' && name ? { post: name } : {}), ...(kind === 'at_hub' && name ? { hub: name } : {}), ...(kind === 'cleared_border' && seals ? { seals } : {}), ...(location ? { location } : {}), observedAt: at });
        if (r.error) {
          if (!isOffline(r.error)) await refresh();
          return fail(r.error);
        }
        buzz();
        const post = kind === 'cleared_border' ? (stateRef.current.claims.find((c) => c.ref === ref)?.passage?.atPost?.post ?? stateRef.current.said[ref]?.post) : kind === 'at_border' ? name : undefined;
        setState((s) => ({ ...s, said: { ...s.said, [ref]: { kind, at, ...(post ? { post } : {}), ...(kind === 'at_hub' && name ? { hub: name } : {}) } } }));
        if (r.status === 202) return pushToast({ tone: 'ok', icon: 'offline', title: t('driver.toast.passageQueued'), detail: t('driver.toast.passageQueuedDetail') });
        pushToast({ tone: 'ok', icon: 'check', title: t(kind === 'at_border' ? 'driver.toast.atBorder' : kind === 'cleared_border' ? 'driver.toast.borderCleared' : 'driver.toast.atHub'), detail: t('driver.toast.passageToldDetail') });
        await refresh();
      });
    },
    [client, run, fail, pushToast, refresh],
  );

  /**
   * HELD BY THE POLICE OR CUSTOMS on the road — and let go. SeeBuyGet operations, the shipper and the fleet's office are
   * told. Said where the signal may be gone: it waits on this phone, dated when said, and the card says it at once.
   */
  const sayHeld = useCallback(
    async (ref: string, body: { by: 'police' | 'customs' | 'other'; who?: string; note?: string }): Promise<boolean> => {
      if (!client) return false;
      let ok = false;
      await run(`held:${ref}`, async () => {
        const location = await currentPosition(5_000);
        const at = new Date().toISOString();
        const r = await client.api.sayHeld(ref, { ...body, ...(location ? { location } : {}), observedAt: at });
        if (r.error) {
          if (!isOffline(r.error)) await refresh();
          return fail(r.error);
        }
        buzz();
        ok = true;
        setState((s) => ({ ...s, held: { ...s.held, [ref]: { by: body.by, ...(body.who ? { who: body.who } : {}), ...(body.note ? { note: body.note } : {}), since: at } } }));
        if (r.status === 202) return pushToast({ tone: 'warn', icon: 'offline', title: t('driver.toast.heldQueued'), detail: t('driver.toast.heldQueuedDetail') });
        pushToast({ tone: 'warn', icon: 'warning', title: t('driver.toast.held'), detail: t('driver.toast.heldDetail') });
        setState((s) => ({ ...s, held: Object.fromEntries(Object.entries(s.held).filter(([k]) => k !== ref)) }));
        await refresh();
      });
      return ok;
    },
    [client, run, fail, pushToast, refresh],
  );

  /** 2026-12-23 — WHEN A LOAD THAT SHOULD HAVE ARRIVED COMES, in one tap: the sender is told. It waits here with no signal. */
  const sayStillComing = useCallback(
    async (ref: string, when: StillComing): Promise<boolean> => {
      if (!client) return false;
      let ok = false;
      await run(`coming:${ref}`, async () => {
        const at = new Date().toISOString();
        const r = await client.api.stillComing(ref, { when, observedAt: at });
        if (r.error) {
          if (!isOffline(r.error)) await refresh();
          return fail(r.error);
        }
        buzz();
        ok = true;
        setState((s) => ({ ...s, coming: { ...s.coming, [ref]: { when, at } } }));
        if (r.status === 202) return pushToast({ tone: 'ok', icon: 'offline', title: t('driver.toast.heldQueued'), detail: t('driver.toast.stillComingQueuedDetail') });
        pushToast({ tone: 'ok', icon: 'check', title: t('driver.toast.stillComing') });
        await refresh();
        // Read back from the server from here on: what this phone said is let go of.
        setState((s) => ({ ...s, coming: Object.fromEntries(Object.entries(s.coming).filter(([k]) => k !== ref)) }));
      });
      return ok;
    },
    [client, run, fail, pushToast, refresh],
  );

  const sayLetGo = useCallback(
    async (ref: string): Promise<boolean> => {
      if (!client) return false;
      let ok = false;
      await run(`held:${ref}`, async () => {
        const r = await client.api.sayLetGo(ref, { observedAt: new Date().toISOString() });
        if (r.error) {
          if (!isOffline(r.error)) await refresh();
          return fail(r.error);
        }
        buzz();
        ok = true;
        setState((s) => ({ ...s, held: { ...s.held, [ref]: null } }));
        if (r.status === 202) return pushToast({ tone: 'ok', icon: 'offline', title: t('driver.toast.letGoQueued'), detail: t('driver.toast.letGoQueuedDetail') });
        pushToast({ tone: 'ok', icon: 'check', title: t('driver.toast.letGo'), detail: t('driver.toast.letGoDetail') });
        setState((s) => ({ ...s, held: Object.fromEntries(Object.entries(s.held).filter(([k]) => k !== ref)) }));
        await refresh();
      });
      return ok;
    },
    [client, run, fail, pushToast, refresh],
  );

  /**
   * Round 15 — a seal on the load found broken on the road: what broke it, its photographs and any official paper. Its
   * shipper is told at once. With no signal it waits on this phone, photographs and all, dated now.
   */
  const reportBrokenSeal = useCallback(
    async (ref: string, sealId: string, input: { cause: string; note?: string; photoRefs: string[]; paperRef?: string }) => {
      if (!client) return;
      await run(`seal:${ref}`, async () => {
        const location = await currentPosition(5_000);
        const r = await client.api.reportBrokenSeal(ref, sealId, { ...input, ...(location ? { location } : {}), observedAt: new Date().toISOString() });
        if (r.error) {
          if (!isOffline(r.error)) await refresh();
          return fail(r.error);
        }
        buzz();
        if (r.status === 202) return pushToast({ tone: 'ok', icon: 'offline', title: t('driver.toast.sealQueued'), detail: t('driver.toast.sealQueuedDetail') });
        pushToast({ tone: 'warn', icon: 'warning', title: t('driver.toast.sealReported'), detail: t('driver.toast.sealReportedDetail') });
        await refresh();
      });
    },
    [client, run, fail, pushToast, refresh],
  );

  /**
   * Round 35 — TAMPERING FOUND (the tamper protocol): a seal not the one written, the seals not as the note says, the wrap
   * cut. The load is held where it is and SeeBuyGet operations is told; it changes hands once operations releases it.
   * With no signal it waits on this phone, photograph and all, dated now.
   */
  const reportTamper = useCallback(
    async (ref: string, input: { finding: 'seal_not_as_written' | 'seal_not_as_on_the_note' | 'wrap_cut' | 'inspection_failed'; sealId?: string; numberRead?: string; photoRefs: string[]; note?: string; atDelivery?: boolean }) => {
      if (!client) return;
      await run(`tamper:${ref}`, async () => {
        const location = await currentPosition(5_000);
        const r = await client.api.reportTamper(ref, { ...input, ...(location ? { location } : {}), observedAt: new Date().toISOString() });
        if (r.error) {
          if (!isOffline(r.error)) await refresh();
          return fail(r.error);
        }
        buzz();
        if (r.status === 202) return pushToast({ tone: 'warn', icon: 'offline', title: t('driver.toast.tamperQueued'), detail: t('driver.toast.tamperQueuedDetail') });
        pushToast({ tone: 'warn', icon: 'warning', title: t('driver.toast.tamperReported'), detail: t('driver.toast.tamperReportedDetail') });
        await refresh();
      });
    },
    [client, run, fail, pushToast, refresh],
  );

  /**
   * One tap from the cab.
   *
   * The position comes from the phone, never from a form — the whole premise is that nobody fills in a
   * form at a junction with a truck behind them. Without a fix there is nothing to report ABOUT, so this
   * says so and changes nothing.
   */
  const reportRoad = useCallback(
    async (kind: string, value?: number, note?: string, photoRef?: string) => {
      if (!client) return;
      await run('report-road', async () => {
        const at = await currentPosition();
        if (!at) {
          pushToast({ tone: 'warn', icon: 'pin', title: t('driver.toast.noLocation'), detail: t('driver.toast.noLocationDetail') });
          return;
        }
        const r = await client.api.reportRoad({ kind, at, ...(value != null ? { value } : {}), ...(note?.trim() ? { note: note.trim() } : {}), ...(photoRef ? { photoRef } : {}), observedAt: new Date().toISOString() });
        if (r.error) return fail(r.error);
        buzz();
        // Kept on this phone: other drivers see it once it reaches SeeBuyGet, dated now. Said so, not "they will see it".
        if (r.status === 202) return pushToast({ tone: 'ok', icon: 'offline', title: t('driver.toast.roadQueued'), detail: t('driver.toast.roadQueuedDetail') });
        pushToast({ tone: 'ok', icon: 'check', title: t('driver.toast.roadReported'), detail: t('driver.toast.roadReportedDetail') });
        await loadRoad();
      });
    },
    [client, run, fail, pushToast, loadRoad],
  );

  /**
   * A later passer-by answers: still there, or gone.
   *
   * "Gone" DISPUTES it — it does not remove it, and the toast says so out loud. A driver who taps that
   * expects the warning to disappear, and the one thing this screen must never do is let them believe it
   * has: being wrong about a bridge that is still standing is the failure the whole feature exists around.
   */
  const answerRoad = useCallback(
    async (constraintId: string, stillThere: boolean, note?: string, photoRef?: string) => {
      if (!client) return;
      await run(`road:${constraintId}`, async () => {
        const body = { ...(note?.trim() ? { note: note.trim() } : {}), ...(photoRef ? { photoRef } : {}), observedAt: new Date().toISOString() };
        const r = stillThere ? await client.api.confirmRoad(constraintId, body) : await client.api.refuteRoad(constraintId, body);
        if (r.error) return fail(r.error);
        buzz();
        if (r.status === 202) return pushToast({ tone: 'ok', icon: 'offline', title: t('driver.toast.roadQueued'), detail: t('driver.toast.roadAnswerQueuedDetail') });
        pushToast(
          stillThere
            ? { tone: 'ok', icon: 'check', title: t('driver.toast.roadConfirmed') }
            : { tone: 'warn', icon: 'warning', title: t('driver.toast.roadRefuted'), detail: t('driver.toast.roadRefutedDetail') },
        );
        await loadRoad();
      });
    },
    [client, run, fail, pushToast, loadRoad],
  );

  // A REPORT KEPT ON THIS PHONE HAS ARRIVED. The breakdown is said, because the driver was told to phone the office in case
  // it did not; a hazard's list is read again, so what other drivers now see is what this one sees.
  useEffect(
    () =>
      onOutboxSent((item) => {
        if (/\/breakdown$/.test(item.path)) {
          pushToast({ tone: 'ok', icon: 'check', title: t('driver.toast.breakdownArrived'), detail: t('driver.toast.breakdownArrivedDetail') });
          void refresh();
        } else if (item.path.startsWith('/v1/sbg/route-constraints')) {
          void loadRoad();
        }
      }),
    [pushToast, refresh, loadRoad],
  );
  return {
    state,
    // The Web Push controls (N1b) — surfaced for the TopBar NotificationBell; null while signed out.
    notifications: client?.notifications ?? null,
    // The raw client, for the shared account menu — the account is the PERSON, so the surface behind it
    // is the same one every other app talks to and the driver app holds no opinion about it.
    sbg: client?.client.sbg ?? null,
    actions: {
      /** The same controls, inside actions so a SCREEN can ask for permission where somebody sees the ask. */
      notifications: client?.notifications ?? null,
      refresh,
      clockGate,
      handOver,
      secureBooking,
      signIn,
      sendPinCode,
      setPinAndSignIn,
      phoneConfirmed,
      signOut,
      go,
      setForm,
      setRadius,
      setNearEarn,
      geocodePlace,
      placeFromLink,
      findNearby,
      snoozeWork,
      resumeWork,
      setMinEarn,
      setDerivedLeg,
      queryJobs,
      loadJobs,
      loadBoard,
      loadObservationNotice,
      recordObservation,
      sendLicenceRenewal,
      acceptFleetOffer,
      declineFleetOffer,
      leaveFleet,
      rideAlone,
      sayOwnEnergy,
      sendIdPhoto,
      sendBadgePhoto,
      badgePhotoShown,
      badgePhotoNotMe,
      sendClearance,
      countries,
      loadRoad,
      reportRoad,
      answerRoad,
      setBoardReach,
      setBoardPlace,
      applyBoardOrigin,
      useMyPosition,
      proposePrice,
      /** CV1 — the conversations API for the signed-in driver (null until signed in). */
      chatApi: client?.conversations ?? null,
      exportJobs,
      downloadShifts,
      startShift,
      endShift,
      endKept,
      loadCheck,
      sendCheck,
      sendDefect,
      sendBreakdown,
      loadTakeOvers,
      sendTakeOver,
      readTakersBadge,
      loadHandOversWaiting,
      tellWhenRested,
      answerRest,
      shareTrip,
      /** 2026-11-20 — what a partner company owes this courier for the road, named (the payments plan, 3a). */
      partnerOwed: () => (client ? client.api.partnerOwed() : Promise.resolve({ data: null, error: null })),
      /** 2026-12-22 — every payment SeeBuyGet sent this driver as a courier, a page at a time (money slice 2). */
      payouts: (offset: number) => (client && did ? client.api.payouts(did, offset) : Promise.resolve({ data: null, error: null })),
      /** FP2 — the consignment note of a load this driver carries. */
      freightNote: (freightId: string) => client!.api.freightNote(freightId),
      freightInvoice: (freightId: string) => client!.api.freightInvoice(freightId),
      freightPackingList: (freightId: string) => client!.api.freightPackingList(freightId),
      freightManifest: (freightId: string) => client!.api.freightManifest(freightId),
      /** 2026-11-19 — paid at the handover by Mollie (the payments plan, part 2b): look, and ask for the price agreed. */
      freightMollie: (freightId: string) => client!.api.freightMollie(freightId),
      askFreightMollie: (freightId: string) => client!.api.askFreightMollie(freightId),
      matchRate,
      setLoadSpace,
      correctPlate,
      addOwnVehicle,
      retireOwnVehicle,
      truckBodies,
      setHelpers,
      takeCounter,
      loadTrips,
      loadHeldProblems,
      loadRoadLoad,
      takeRoadLoad,
      answerHeldProblem,
      saveTrip,
      skipTrip,
      pauseTrip,
      removeTrip,
      changeTrip,
      goTrip,
      repeatRoute,
      legDone,
      wayBack,
      putArrivalAway,
      setOfferIndex,
      answerOffer,
      takeOnAhead,
      letGoAhead,
      loadBag,
      takeBag,
      bagTag,
      refreshBadge,
      reportBagTamper,
      shopsNear,
      askBuyers,
      uploadPhoto,
      loadRoadPhoto,
      pickupFreight,
      deliverFreight,
      failDelivery,
      handBack,
      sayPaid,
      sayNotPaid,
      logTemp,
      sayPassage,
      sayHeld,
      sayLetGo,
      sayStillComing,
      reportBrokenSeal,
      reportTamper,
      pushToast,
      dismissToast,
    },
  };
}

export type DriverActions = ReturnType<typeof useDriverApp>['actions'];

/** 2026-12-21 — a place read from a Google Maps link (backend maps-link.ts). */
export interface LinkPlace {
  lat: number;
  lng: number;
  label?: string;
  found: 'link' | 'name';
}
