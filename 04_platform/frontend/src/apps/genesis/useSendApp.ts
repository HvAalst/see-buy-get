import { pathDone } from '../../shared/steps';
import { useSignInAgain } from '../../shared/signInAgain';
import { visitBegan, visitBooked, visitFinished } from '../../shared/visits';
import { countryOfNumber, deviceCountry } from '../../shared/phone/dial';
import { offerPasskeyAfterCode } from '../../shared/account/PasskeyOffer';
import { rememberWay, type CodeWay } from '../../shared/account/CodeWays';
import { carriedEntry, takeCarryFromAddress } from '../../shared/account/carry';
import { sendConfig } from './api';
import { captureInvite } from '../../shared/invite';
import { onLaunch } from '../../shared/launch';
import { forgetForms, formsHere, useKeptForm } from '../../shared/keptForm';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Agreement } from '../../shared/documents/documents';
import { getLocale, t } from '../../shared/i18n'; // plain t(): toasts/outbound text are built at action time in the sender's active locale
import { isSignInRequired, narrow, signInEnded, type SbgError } from '../../lib/sbg';
import { asksForEmail, isPinReset } from '../../shared/account/recovery';
import { PIN_LENGTH, saveDeviceKey } from '../../shared/account/pin';
import { numberOf, type ComputerSignedIn } from '../../shared/account/computers';
import type { MediaKind } from '../../lib/sbg/personas/media';
import type { MerchantTag } from '../../lib/sbg/personas/consumer';
import { downscaleImage, type MediaView } from '../../shared/media';
import { uploadFailureSentence } from '../../shared/ui/ErrorNote';
import { failedWords, mediaIdOf, type Uploaded } from '../../shared/upload';
import { openChannel, pickContacts, type PickedContact, type ShareChannel } from '../../shared/device';
import {
  clearDid,
  createConsumerClient,
  enroll,
  fetchPlace,
  fetchPoints,
  fetchQuote,
  fetchTrack,
  handoffToRole,
  pinLogin,
  changePinWithCurrent,
  previewInvite,
  purgeConsumerTokens,
  readDid,
  readInviteMap,
  readPhone,
  recentKeys,
  rememberKey,
  requestOtp,
  saveDid,
  savePhone,
  verifyOtp,
  writeInviteMap,
  type ConsumerClient,
  type InviteEntry,
} from './api';
import { pickPhoneFromContacts, readSmsOtp } from '../../shared/device';
import { classifyParcel, fetchCarrierQuote } from './api';
import { carriedTowns, carrierChosen, carriersOf, cleanPhone, codeReady, followLanding, goodsWordBody, normalizeKey, parseDims, phoneReady, toPay, EMPTY_DIMS, type DimsForm } from './logic';
import type { AnyTrackView, AuthResult, CarrierQuoteView, ClassifyView, ConsumerParcelView, DoorPreview, MoveView, InviteSummary, InviteView, MintResult, MyParcels, NetworkPoint, PersonRole, PersonView, PlaceFound, QuoteView, SwitchResult, BookingPayView, PaymentRow } from './types';
import { refusalSentence } from '../../shared/ui/ErrorNote';

// 2026-11-13 — 'load': posting something too big for a shop as a load (unusual loads, U5).
export type Screen = 'send' | 'track' | 'parcels' | 'messages' | 'account' | 'load';
export type WizardStep = 'parcel' | 'from' | 'to' | 'quote' | 'book' | 'done';
/** The consumer sign-in flow: enroll walks phone → code → pin; login is phone + pin together. */
export type AuthMode = 'login' | 'enroll';
export type AuthStep = 'phone' | 'code' | 'pin' | 'email';

export interface SendState {
  screen: Screen;
  /** 2026-12-23 — the load a notice named (`?load=`): first in My parcels, marked. `seq` moves each time, so the same one is shown again. */
  soughtLoad: { id: string; seq: number } | null;

  /* --- the send wizard, one decision per step --- */
  step: WizardStep;
  /** PG3: what the sender MEASURED — the size tier is derived from this, never tapped. */
  dims: DimsForm;
  fragile: boolean;
  derived: ClassifyView | null; // the server-derived tier + cargo class for the typed dims
  deriveBusy: boolean;
  deriveError: SbgError | null;
  fromDid: string | null;
  toDid: string | null;
  /** 2026-12-17 — the towns the front page's price was seen for (`?from=&to=`, carriedTowns): the shop lists open on their shops. */
  carried: { from: string | null; to: string | null };
  points: NetworkPoint[];
  pointsState: 'idle' | 'loading' | 'ready' | 'error';
  pointsError: SbgError | null;
  quote: QuoteView | null;
  quoteState: 'idle' | 'loading' | 'ready' | 'error';
  quoteError: SbgError | null;
  /** 2026-12-26 — where we only match: the carriers that sell this trip, and the one the sender chose. */
  carrierQuote: CarrierQuoteView | null;
  carrierId: string | null;
  /**
   * "Near me" (the user, 2026-10-25: "the asker should be able to filter quotations from 'near me'"): price the road
   * only from the carriers near the shop the parcel starts from. The booking sends the same, so it is charged the
   * price it was shown.
   */
  nearMe: boolean;
  /** PG3: the booking half (signed-in only) — receiver + the mint result. */
  receiverMobile: string;
  /** 2026-11-23 — to another EU country: the sender's word that it holds no alcohol, tobacco, medicines or weapons (step 3b). */
  noGoodsWithOwnRules: boolean;
  /** 2026-12-13 — the sender’s word: nothing in it is on the list of goods we never carry (shared/ui/ForbiddenGoods). */
  nothingForbidden: boolean;
  mintBusy: boolean;
  mintError: SbgError | null;
  minted: MintResult | null;
  /** The drop-off shop name snapshotted at mint (so the done screen names the RIGHT shop after back-nav). */
  mintedFromName: string | null;

  /* --- track --- */
  key: string;
  result: AnyTrackView | null;
  trackState: 'idle' | 'loading' | 'ready' | 'error';
  trackError: SbgError | null;
  recent: string[];

  /* --- consumer identity (S20/S21) --- */
  identity: PersonView | null; // null = not signed in
  restoring: boolean; // a stored session is being silently restored on boot
  authMode: AuthMode;
  authStep: AuthStep;
  authPhone: string;
  /** True only when the phone was REMEMBERED from a prior session (device storage) → login is PIN-only.
   *  A first-time typist keeps the editable field; typing a digit must never flip the input to read-only. */
  phoneKnown: boolean;
  /** The email step is "confirm it is you" (a PIN replaced on a new device), not "add a recovery email" (a first PIN). */
  authReset: boolean;
  authCode: string; // the 6-digit OTP
  authPin: string; // the 4-digit PIN
  /** The versions of the terms of use, the data notice and the cookie statement agreed to on the sign-up (2026-10-25). */
  authAgreement: Agreement | null;
  authBusy: boolean;
  authError: SbgError | null;
  authDevCode: string | null; // sandbox convenience: the OTP echoed back, shown as a hint
  /** 2026-11-16 — when the code was sent and how (text, WhatsApp, Telegram): another way is offered a minute later. */
  authSentAt?: number;
  authVia?: CodeWay;
  /** The recovery email a first PIN needs, and the code that proves somebody reads it. */
  authEmail: string;
  authEmailCode: string;

  /* --- my parcels (the receiver/sender home) --- */
  parcels: MyParcels | null;
  parcelsState: 'idle' | 'loading' | 'ready' | 'error';
  parcelsError: SbgError | null;
  openParcelId: string | null; // detail view
  openParcelDetail: ConsumerParcelView | null; // the single-parcel twin (carries the S22 collect token)
  openParcelState: 'idle' | 'loading' | 'ready' | 'error';
  openParcelError: SbgError | null;
  /** The final-notice card: which answer is in flight, and anything that came back from it. */
  noticeBusy: string | null;
  noticeError: SbgError | null;
  /** The code to pass to the person they named. Held in state rather than only on the twin so the
   *  screen can show it the moment it exists, without a second round trip. */
  proxyCode: { name: string; code: string } | null;
  /** The store rating in flight, and whether this parcel has already been rated in this session. */
  rateBusy: boolean;
  ratedParcels: string[];
  podBusy: boolean; // S23: attaching the delivered-state photo
  disputeBusy: boolean; // S23: filing a dispute
  disputeError: SbgError | null;

  /* --- account / role switch --- */
  switchBusy: PersonRole | null;
  accountBusy: boolean;
  accountError: SbgError | null;
  accountNote: string | null;

  /* --- profile (S29): the person's own name + avatar --- */
  savingProfile: boolean; // a display-name save is in flight
  avatarBusy: boolean; // an avatar image is being uploaded + saved
  /** Why the last profile photo did not go, in words — shown in the profile sheet, under its button (2026-11-02). */
  avatarSaid: string | null;

  /* --- invites (S24) --- */
  invites: InviteSummary | null;
  invitesState: 'idle' | 'loading' | 'ready' | 'error';
  inviteBusy: boolean;
  inviteNote: string | null; // "Invite sent" / "Link copied" feedback
  inviteToken: string | null; // captured from a ?invite= landing
  invited: boolean; // the landing token validated → show the welcome
  /** Arrived from a store's checkout widget (?follow=1) and not signed in: the sign-in says whose number to use. */
  following: boolean;
  /** S28 — the on-device token→contact map (names/numbers NEVER sent to the server). */
  inviteMap: InviteEntry[];
  inviteSending: string | null; // the contact key (tel|name) currently being sent, for a per-row spinner

  /* --- media library (S27) --- */
  media: MediaView[];
  mediaState: 'idle' | 'loading' | 'ready' | 'error';
  mediaRemoving: string | null;
}

const INITIAL: SendState = {
  screen: 'send',
  soughtLoad: null,
  step: 'parcel',
  dims: EMPTY_DIMS,
  fragile: false,
  derived: null,
  deriveBusy: false,
  deriveError: null,
  fromDid: null,
  toDid: null,
  carried: { from: null, to: null },
  points: [],
  pointsState: 'idle',
  pointsError: null,
  quote: null,
  quoteState: 'idle',
  quoteError: null,
  carrierQuote: null,
  carrierId: null,
  nearMe: false,
  receiverMobile: '',
  noGoodsWithOwnRules: false,
  nothingForbidden: false,
  mintBusy: false,
  mintError: null,
  minted: null,
  mintedFromName: null,
  key: '',
  result: null,
  trackState: 'idle',
  trackError: null,
  recent: [],
  identity: null,
  restoring: false,
  authMode: 'login',
  authStep: 'phone',
  authPhone: '',
  phoneKnown: false,
  authReset: false,
  authCode: '',
  authPin: '',
  authAgreement: null,
  authBusy: false,
  authError: null,
  authDevCode: null,
  authEmail: '',
  authEmailCode: '',
  parcels: null,
  parcelsState: 'idle',
  parcelsError: null,
  openParcelId: null,
  openParcelDetail: null,
  openParcelState: 'idle',
  openParcelError: null,
  noticeBusy: null,
  noticeError: null,
  proxyCode: null,
  rateBusy: false,
  ratedParcels: [],
  podBusy: false,
  disputeBusy: false,
  disputeError: null,
  switchBusy: null,
  accountBusy: false,
  accountError: null,
  accountNote: null,
  savingProfile: false,
  avatarBusy: false,
  avatarSaid: null,
  invites: null,
  invitesState: 'idle',
  inviteBusy: false,
  inviteNote: null,
  inviteToken: null,
  invited: false,
  following: false,
  inviteMap: [],
  inviteSending: null,
  media: [],
  mediaState: 'idle',
  mediaRemoving: null,
};

/** Whose half-described parcel it is while nobody is signed in. */
const GUEST = 'guest';
/** 2026-12-26 — the parcel being described, as the first step opens: what is kept on this phone is held against it (shared/keptForm.ts). */
const NO_PARCEL: Pick<SendState, 'dims' | 'fragile' | 'fromDid' | 'toDid' | 'receiverMobile'> = { dims: EMPTY_DIMS, fragile: false, fromDid: null, toDid: null, receiverMobile: '' };

/**
 * The Send app's state. The anonymous half (send wizard + public track) is unchanged and never needs
 * an account. S21 layers the AUTHENTICATED consumer on top: a phone+PIN identity, a seeded bearer
 * session (per-personDid, sessionStorage), the receiver/sender "my parcels" home, and the role switcher.
 * Only the parcels/account surfaces are gated — Send and Track stay open to everyone (signed-off O1).
 *
 * 2026-12-06 — `makeClient` is how it makes the signed-in client, its one seam: the tests hand it a stand-in server's
 * (genesis/hookHarness.ts) and run the hook whole, as the Driver, Shop, Hub and Fleet apps and the console are run; the app
 * uses the real one. The open doors (the price, the shops, tracking, signing in) go through fetch, which the tests stand in.
 */
export function useSendApp(makeClient: (personDid: string) => ConsumerClient = createConsumerClient) {
  // The towns a price was seen for on the front page, read once as the app opens; a new parcel starts without them (INITIAL).
  const [state, setState] = useState<SendState>(() => ({ ...INITIAL, carried: carriedTowns(globalThis.location?.search ?? '') }));
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  });

  useEffect(() => {
    const remembered = readPhone();
    setState((s) => ({ ...s, recent: recentKeys(), authPhone: remembered ?? '', phoneKnown: Boolean(remembered) }));
    // 2026-11-04 — opened from another app of theirs, signed out here: what it carried (shared/account/carry.ts) fills the
    // sign-in — a number that opens with a PIN signs in with it; a checked one without chooses one; else the number is asked.
    void takeCarryFromAddress(sendConfig())?.then((r) => {
      if (!r.data || readDid()) return;
      const entry = carriedEntry(r.data);
      setState((s) => ({
        ...s,
        screen: 'account',
        authMode: entry.start === 'signin' ? 'login' : 'enroll',
        authStep: entry.start === 'phone' ? 'phone' : 'pin',
        authPhone: entry.phone || s.authPhone,
        phoneKnown: entry.start === 'signin',
        ...(entry.email ? { authEmail: entry.email } : {}),
        authError: null,
      }));
    });
  }, []);

  // S24: opened via an invite link (/send/?invite=<token>). A device that already holds a session is a
  // member — the invite is a no-op for them, so we leave their restore alone (readDid is sync, so this is
  // race-safe against the async session restore). For a fresh device we validate the token and welcome the
  // newcomer straight into the enrol flow. A TRANSIENT preview failure keeps the token (enrol accept is
  // best-effort anyway); only a definitive "invalid" drops it.
  useEffect(() => {
    const token = captureInvite();
    if (!token || readDid()) return;
    setState((s) => ({ ...s, inviteToken: token }));
    void previewInvite(token).then((r) => {
      if (r.data?.valid) setState((s) => ({ ...s, screen: 'account', authMode: 'enroll', invited: true }));
      else if (r.data && !r.data.valid) setState((s) => ({ ...s, inviteToken: null }));
    });
  }, []);

  // Arriving from a store's checkout widget: ?follow=1 → My parcels, behind whatever sign-in this device needs. Read
  // once and stripped, like every other link here: a refresh must not throw somebody back onto the sign-up they left.
  useEffect(() => {
    const landing = followLanding(globalThis.location?.search ?? '', { session: Boolean(readDid()), knownPhone: Boolean(readPhone()) });
    if (!landing) return;
    try {
      const url = new URL(location.href);
      url.searchParams.delete('follow');
      history.replaceState(null, '', url.toString());
    } catch {
      /* a browser that refuses the rewrite still lands on the right screen */
    }
    setState((s) => ({ ...s, screen: 'parcels', following: landing.following, ...(landing.authMode ? { authMode: landing.authMode } : {}) }));
  }, []);

  /**
   * Arriving from the final-notice notification: ?parcel=PUD-1 opens that parcel.
   *
   * HELD until the session restores rather than acted on at boot. The twin is authenticated, so opening
   * it needs an identity that arrives asynchronously — reading the param and firing immediately would
   * race the restore and drop the person on an empty list, which is the tap they made going nowhere.
   *
   * The param is stripped as it is read, exactly as the driver's offer link is: a refresh (or simply
   * re-opening the app) must not keep re-jumping somebody onto a parcel they have already dealt with.
   *
   * 2026-11-02 — read by shared/launch.ts, which takes it off the address, so "Open" under a parcel's notice in the bell
   * lands here too, with no page loaded again (the owner: "I need a 'mark as read' or 'respond' button").
   */
  const [deepParcel, setDeepParcel] = useState<string | null>(null);
  useEffect(() => onLaunch('parcel', (id) => setDeepParcel(id)), []);

  useEffect(() => {
    if (!deepParcel || !state.identity) return; // signed out: it waits, and opens the moment they sign in
    setDeepParcel(null);
    setState((s) => ({ ...s, screen: 'parcels' }));
    void openParcel(deepParcel);
  }, [deepParcel, state.identity]);

  /**
   * 2026-12-23 — A LOAD A NOTICE NAMES (`?load=<freightId>`): later than expected, or when the driver says it comes. As a parcel's: held
   * until the session is back, then My parcels with that load first and marked, its driver one tap away.
   */
  const [deepLoad, setDeepLoad] = useState<string | null>(null);
  useEffect(() => onLaunch('load', (l) => setDeepLoad(l.id)), []);
  useEffect(() => {
    if (!deepLoad || !state.identity) return;
    setDeepLoad(null);
    closeParcel();
    setState((s) => ({ ...s, screen: 'parcels', soughtLoad: { id: deepLoad, seq: (s.soughtLoad?.seq ?? 0) + 1 } }));
  }, [deepLoad, state.identity]);

  /* ----------------------------------------------------------------- points */

  const pointsEpoch = useRef(0);
  // 2026-11-13 — TEST MODE: signed in, the map comes from the account's own view — a tester sees the shops of a country being tested.
  const pointsClient = useRef<ConsumerClient | null>(null);

  const loadPoints = useCallback(async () => {
    const epoch = ++pointsEpoch.current;
    setState((s) => ({ ...s, pointsState: 'loading', pointsError: null }));
    const signedIn = pointsClient.current;
    const r = signedIn ? ((await signedIn.api.networkPointsMine()) as unknown as Awaited<ReturnType<typeof fetchPoints>>) : await fetchPoints();
    if (epoch !== pointsEpoch.current) return;
    if (r.error) {
      setState((s) => ({ ...s, pointsState: 'error', pointsError: r.error }));
      return;
    }
    setState((s) => ({ ...s, points: r.data ?? [], pointsState: 'ready' }));
  }, []);

  /* ----------------------------------------------------------------- wizard */

  const setDims = useCallback((patch: Partial<DimsForm>) => {
    // Any edit invalidates the derived tier — it belongs to the previous measurements.
    setState((s) => ({ ...s, dims: { ...s.dims, ...patch }, derived: null, deriveError: null }));
  }, []);

  const setFragile = useCallback((fragile: boolean) => setState((s) => ({ ...s, fragile })), []);

  const deriveEpoch = useRef(0);

  /** Classify the typed dims (the ONLY way a size exists here), then move to the drop-off picker —
   *  unless the load needs dedicated freight, in which case the step stays and explains. */
  const submitParcel = useCallback(async () => {
    const parsed = parseDims(stateRef.current.dims);
    if (!parsed) return;
    const epoch = ++deriveEpoch.current;
    setState((s) => ({ ...s, deriveBusy: true, deriveError: null }));
    const r = await classifyParcel({ l: parsed.l, w: parsed.w, h: parsed.h }, parsed.kg);
    if (epoch !== deriveEpoch.current) return;
    if (r.error || !r.data) {
      setState((s) => ({ ...s, deriveBusy: false, deriveError: r.error ?? null }));
      return;
    }
    const derived = r.data;
    setState((s) => ({ ...s, deriveBusy: false, derived, step: derived.dedicated ? s.step : 'from' }));
    if (!derived.dedicated && (stateRef.current.pointsState === 'idle' || stateRef.current.pointsState === 'error')) void loadPoints();
  }, [loadPoints]);

  const quoteEpoch = useRef(0);

  // `nearMe` is passed by the switch that has just changed it: the state ref only catches up after the next render.
  const runQuote = useCallback(async (fromDid: string, toDid: string, nearMe: boolean = stateRef.current.nearMe) => {
    const size = stateRef.current.derived?.size;
    if (!size) return;
    const epoch = ++quoteEpoch.current;
    setState((s) => ({ ...s, step: 'quote', quote: null, carrierQuote: null, quoteState: 'loading', quoteError: null }));
    // The same dims the tier was derived from, so the figure shown here is the figure the mint charges —
    // and, because the mint refuses a total it did not quote, the figure that lets the send go through.
    const r = await fetchQuote(fromDid, toDid, size, parseDims(stateRef.current.dims) ?? undefined, carriersOf({ ...stateRef.current, fromDid, nearMe }));
    if (epoch !== quoteEpoch.current) return;
    if (r.error) {
      // 2026-12-26 — no company of ours sells here: where we only match, a local carrier does, at its own price. Its answer is shown, or
      // why there is none; where it is not such a country, why our own price was refused.
      if (r.error.code === 'FORBIDDEN') {
        const c = await fetchCarrierQuote(fromDid, toDid, size, parseDims(stateRef.current.dims) ?? undefined);
        if (epoch !== quoteEpoch.current) return;
        if (c.data?.carriers.length) {
          const offers = c.data;
          // The carrier chosen before stays chosen while it still sells: a new price for it is what the sender is asked about.
          setState((s) => ({ ...s, carrierQuote: offers, carrierId: offers.carriers.some((x) => x.entityId === s.carrierId) ? s.carrierId : null, quoteState: 'ready' }));
          return;
        }
        const why = c.error?.code === 'FORBIDDEN' ? c.error : r.error;
        setState((s) => ({ ...s, quoteState: 'error', quoteError: why }));
        return;
      }
      setState((s) => ({ ...s, quoteState: 'error', quoteError: r.error }));
      return;
    }
    setState((s) => ({ ...s, quote: r.data, quoteState: 'ready' }));
  }, []);

  const pickCarrier = useCallback((carrierId: string) => setState((s) => ({ ...s, carrierId, mintError: null })), []);

  const pickFrom = useCallback((did: string) => {
    // The same shop at both ends is a choice now (same-shop collection, 2026-11-05), so a collection shop is kept.
    setState((s) => ({ ...s, fromDid: did, step: 'to' }));
  }, []);

  /**
   * An address or a place typed to find the nearest shops, looked for in the countries the shops are in. Nothing is
   * kept: the place only orders the list, on this phone (2026-10-25). Null where it is not found, or there is no signal.
   */
  const findPlace = useCallback(async (q: string): Promise<PlaceFound | null> => {
    const countries = [...new Set(stateRef.current.points.map((p) => p.country).filter((c): c is string => Boolean(c)))];
    const r = await fetchPlace(q, countries);
    if (r.error || !r.data || r.data.confidence === 'fallback') return null;
    return r.data;
  }, []);

  /**
   * 2026-12-27 — AN ADDRESS OF A LOAD, LOOKED FOR ANYWHERE (the owner: "In the Netherlands the destination doesn't find a foreign
   * address"). A load goes from door to door, by a driver who may drive to another country: the countries our shops are in say nothing
   * about where it goes. A street and a number with no town is looked for around the other end first — or, before there is one,
   * around a shop of ours in the person's own country — and the names come in the language they read.
   */
  const findLoadPlace = useCallback(async (q: string, otherEnd?: { lat: number; lng: number } | null): Promise<PlaceFound | null> => {
    const { points, authPhone } = stateRef.current;
    const home = countryOfNumber(authPhone) ?? deviceCountry();
    const near = otherEnd ?? points.find((p) => p.location && p.country === home)?.location;
    const r = await fetchPlace(q, [], { near, lang: getLocale() });
    if (r.error || !r.data || r.data.confidence === 'fallback') return null;
    return r.data;
  }, []);

  const pickTo = useCallback(
    (did: string) => {
      setState((s) => ({ ...s, toDid: did }));
      const { fromDid } = stateRef.current;
      if (fromDid) void runQuote(fromDid, did);
    },
    [runQuote],
  );

  const setNearMe = useCallback(
    (nearMe: boolean) => {
      setState((s) => ({ ...s, nearMe, mintError: null }));
      const { fromDid, toDid } = stateRef.current;
      if (fromDid && toDid) void runQuote(fromDid, toDid, nearMe);
    },
    [runQuote],
  );

  const retryQuote = useCallback(() => {
    const { fromDid, toDid } = stateRef.current;
    if (fromDid && toDid) void runQuote(fromDid, toDid);
  }, [runQuote]);

  const mintEpoch = useRef(0);

  const backTo = useCallback((step: WizardStep) => {
    mintEpoch.current++; // abandoning the book step invalidates any in-flight mint (it must not yank us to 'done')
    setState((s) => ({ ...s, step, quoteState: step === 'quote' ? s.quoteState : 'idle', quote: step === 'quote' ? s.quote : null, carrierQuote: step === 'quote' ? s.carrierQuote : null, mintError: null }));
  }, []);

  const startAgain = useCallback(() => {
    mintEpoch.current++;
    // Keep the public wizard scaffolding AND a not-yet-redeemed invite token (resetting the wizard must not
    // consume it — only signOut deliberately drops it).
    setState((s) => ({ ...INITIAL, screen: 'send', points: s.points, pointsState: s.pointsState, recent: s.recent, identity: s.identity, authPhone: s.authPhone, inviteToken: s.inviteToken, invited: s.invited, following: s.following }));
  }, []);

  /* ------------------------------------------------------------------ track */

  const trackEpoch = useRef(0);

  const runTrack = useCallback(async (rawKey?: string) => {
    const key = normalizeKey(rawKey ?? stateRef.current.key);
    if (!key) return;
    const epoch = ++trackEpoch.current;
    setState((s) => ({ ...s, key, screen: 'track', trackState: 'loading', trackError: null }));
    const r = await fetchTrack(key);
    if (epoch !== trackEpoch.current) return;
    if (r.error) {
      setState((s) => ({ ...s, trackState: 'error', trackError: r.error, result: null }));
      return;
    }
    setState((s) => ({ ...s, result: r.data, trackState: 'ready', recent: rememberKey(key) }));
  }, []);

  const setKey = useCallback((key: string) => {
    setState((s) => ({ ...s, key }));
  }, []);

  // Arriving from the "your order is on its way" email: ?track=T-1234 runs that tracking code once, then the param
  // is stripped so a refresh does not re-run it over whatever the person typed since.
  useEffect(() => {
    const key = new URLSearchParams(globalThis.location?.search ?? '').get('track');
    if (!key) return;
    try {
      const url = new URL(location.href);
      url.searchParams.delete('track');
      url.searchParams.delete('p'); // which package the label is on (packageScan.ts): the same page for each of them
      history.replaceState(null, '', url.toString());
    } catch {
      /* the track still runs; it may re-run on a reload */
    }
    void runTrack(key);
  }, [runTrack]);

  /* -------------------------------------------------- consumer identity */

  const [did, setDid] = useState<string | null>(null);
  const client = useMemo<ConsumerClient | null>(() => (did ? makeClient(did) : null), [did, makeClient]);
  pointsClient.current = client;

  // 2026-12-26 — A PARCEL HALF DESCRIBED IS NOT LOST when the phone closes the app: its measures, its two shops and the receiver's number
  // are kept on this phone for a day, for the person signed in or for a guest, and are back on the first step. Its price and its size are
  // asked again. What a guest began is the person's once they sign in.
  const here = useMemo(() => formsHere('send', did ?? GUEST), [did]);
  useEffect(() => {
    if (did) formsHere('send', GUEST)?.drop('parcel');
  }, [did]);
  const { dims, fragile, fromDid, toDid, receiverMobile } = state;
  const parcel = useKeptForm({
    store: here,
    kind: 'parcel',
    form: { dims, fragile, fromDid, toDid, receiverMobile },
    blank: NO_PARCEL,
    put: (was) => setState((s) => ({ ...s, ...was, derived: null, deriveError: null })),
    live: state.step !== 'done',
  });
  const parcelSent = parcel.done;

  // Signing in or out changes which shops a tester sees: a map already read is read again.
  useEffect(() => {
    if (stateRef.current.pointsState === 'ready') void loadPoints();
  }, [client]);
  const parcelsEpoch = useRef(0);
  const authEpoch = useRef(0);

  const loadParcels = useCallback(async () => {
    if (!client) return;
    const epoch = ++parcelsEpoch.current;
    setState((s) => ({ ...s, parcelsState: 'loading', parcelsError: null }));
    const r = await client.api.myParcels();
    if (epoch !== parcelsEpoch.current) return;
    if (r.error) {
      if (isSignInRequired(r.error)) {
        signOutRef.current(r.error);
        return;
      }
      setState((s) => ({ ...s, parcelsState: 'error', parcelsError: r.error }));
      return;
    }
    const parcels = narrow<MyParcels>(r.data);
    setState((s) => ({ ...s, parcels, parcelsState: 'ready' }));
    // A parcel waiting at a shop is one this person will collect with no signal at the counter. Its detail — the
    // only place the collection code travels — is fetched now so the read cache holds it before it is needed.
    for (const p of parcels?.received ?? []) {
      if (p.status === 'Ready_For_Pickup' || p.status === 'Unclaimed') void client.api.parcel(p.parcelId);
    }
  }, [client]);

  /**
   * Silent boot restore: prove the stored token still lives via me(). A real session end (mint-sourced
   * 401) signs out and surfaces the message; a TRANSIENT failure (offline/timeout/5xx) keeps the DID +
   * seeded token so a reload — or the online/visibility retry below — can restore. Never sign a
   * low-connectivity user out over a dropped connection (the reference agent's fail() draws the same line).
   */
  const restore = useCallback(async () => {
    if (!client) return;
    const r = await client.api.me();
    if (r.error) {
      if (isSignInRequired(r.error)) {
        signOutRef.current(r.error);
        return;
      }
      setState((s) => ({ ...s, restoring: false, parcelsError: r.error }));
      return;
    }
    setState((s) => ({ ...s, identity: narrow<PersonView>(r.data), restoring: false }));
    void loadParcels();
  }, [client, loadParcels]);

  useEffect(() => {
    const stored = readDid();
    if (stored) {
      setDid(stored);
      setState((s) => ({ ...s, restoring: true }));
    }
  }, []);

  useEffect(() => {
    if (did) purgeConsumerTokens(did);
    if (client && did) void restore();
  }, [client, did, restore]);

  // Recovery path after a transient boot failure: when the network or the tab comes back and we hold a
  // stored identity but no live session, re-run restore rather than stranding the user signed-out.
  useEffect(() => {
    const retry = () => {
      if (client && readDid() && !stateRef.current.identity && globalThis.document?.visibilityState !== 'hidden') void restore();
    };
    globalThis.addEventListener?.('online', retry);
    globalThis.document?.addEventListener?.('visibilitychange', retry);
    return () => {
      globalThis.removeEventListener?.('online', retry);
      globalThis.document?.removeEventListener?.('visibilitychange', retry);
    };
  }, [client, restore]);

  /* -------------------------------------------------- sign in / out */

  const completeSignIn = useCallback(async (data: AuthResult, phone: string) => {
    pathDone('sign-in');
    purgeConsumerTokens(null);
    saveDid(data.personId);
    savePhone(phone);
    const next = makeClient(data.personId);
    await next.client.seed({ access_token: data.token.access_token, expires_in: data.token.expires_in ?? 3600 });
    setState((s) => ({
      ...s,
      identity: { personId: data.personId, roles: data.roles ?? [], hasPin: data.hasPin ?? true, createdAt: data.createdAt ?? '', displayName: data.displayName, avatarMediaId: data.avatarMediaId },
      // A guest who tapped "Sign in to book it" mid-wizard returns to their booking (the quote survives sign-in
      // and the CTA becomes "Book this send"); every other sign-in lands on My parcels.
      screen: (s.step === 'quote' || s.step === 'book') && s.quote ? 'send' : 'parcels',
      mintBusy: false, // a session that died mid-mint must not leave the CTA spinning after re-sign-in
      authBusy: false,
      authError: null,
      authCode: '',
      authPin: '',
      authEmail: '',
      authEmailCode: '',
      authStep: 'phone',
      savingProfile: false, // a prior person's in-flight profile save must not leave a stuck spinner
      avatarBusy: false,
      avatarSaid: null,
      accountError: null,
      accountNote: null,
      parcels: null,
      parcelsState: 'idle',
      media: [], // a fresh person: never show the previous account's media (its bytes would 403 anyway)
      mediaState: 'idle',
      mediaRemoving: null,
      invites: null,
      invitesState: 'idle',
      inviteMap: [], // hydrated per-person from device storage when the invite sheet opens
      inviteSending: null,
      inviteToken: null, // the invite (if any) was credited on the server at enrol; done with it now
      invited: false,
      following: false, // they are in: the list itself says what shows up there
    }));
    setDid(data.personId); // triggers restore() → loadParcels()
  }, [makeClient]);

  // Any manual edit (typing, "Not you?", pick-from-contacts) means the number is no longer the remembered
  // one → drop PIN-only mode so the editable field stays put while they type.
  const setAuthPhone = useCallback((v: string) => setState((s) => ({ ...s, authPhone: v, phoneKnown: false, authError: null })), []);
  const setAuthCode = useCallback((v: string) => setState((s) => ({ ...s, authCode: v, authError: null })), []);
  const setAuthPin = useCallback((v: string) => setState((s) => ({ ...s, authPin: v, authError: null })), []);
  const setAuthAgreement = useCallback((v: Agreement | null) => setState((s) => ({ ...s, authAgreement: v, authError: null })), []);
  const setAuthEmail = useCallback((v: string) => setState((s) => ({ ...s, authEmail: v, authError: null })), []);
  const setAuthEmailCode = useCallback((v: string) => setState((s) => ({ ...s, authEmailCode: v, authError: null })), []);
  // A navigation bumps the auth epoch so any in-flight request bails out instead of clobbering the step.
  const setAuthMode = useCallback((mode: AuthMode) => {
    authEpoch.current++;
    setState((s) => ({ ...s, authMode: mode, authStep: 'phone', authCode: '', authPin: '', authEmail: '', authEmailCode: '', authError: null }));
  }, []);
  // "Back" always returns to phone entry: the OTP is single-use (consumed on verify), so the code step is
  // never a valid place to return to — re-requesting a fresh code from phone entry is the only real path.
  const authBack = useCallback(() => {
    authEpoch.current++;
    setState((s) => ({ ...s, authStep: 'phone', authCode: '', authError: null }));
  }, []);

  const requestCode = useCallback(async (via?: CodeWay) => {
    const phone = cleanPhone(stateRef.current.authPhone);
    if (!phoneReady(phone)) return;
    const epoch = ++authEpoch.current;
    setState((s) => ({ ...s, authBusy: true, authError: null }));
    const r = await requestOtp(phone, via);
    if (epoch !== authEpoch.current) return;
    if (r.error) {
      setState((s) => ({ ...s, authBusy: false, authError: r.error }));
      return;
    }
    if (via) rememberWay(via);
    visitBegan('sender');
    setState((s) => ({ ...s, authBusy: false, authStep: 'code', authCode: '', authDevCode: r.data?.code ?? null, authSentAt: Date.now(), authVia: via ?? 'sms' }));
  }, []);

  const submitCode = useCallback(async (codeOverride?: string) => {
    const phone = cleanPhone(stateRef.current.authPhone);
    const code = codeOverride ?? stateRef.current.authCode;
    if (!codeReady(code, 6)) return;
    const epoch = ++authEpoch.current;
    setState((s) => ({ ...s, authBusy: true, authError: null }));
    const r = await verifyOtp(phone, code);
    if (epoch !== authEpoch.current) return;
    if (r.error) {
      setState((s) => ({ ...s, authBusy: false, authError: r.error }));
      return;
    }
    // Clear the now-consumed code as we advance, so it can never be re-submitted (and rejected as stale).
    setState((s) => ({ ...s, authBusy: false, authStep: 'pin', authPin: '', authCode: '' }));
  }, []);

  // 2026-11-17 — the number confirmed by Truecaller instead of a code: on to the PIN, as after a code typed right.
  const truecallerConfirmed = useCallback(() => {
    authEpoch.current++;
    visitBegan('sender');
    setState((s) => ({ ...s, authBusy: false, authError: null, authStep: 'pin', authPin: '', authCode: '' }));
  }, []);

  const submitEnroll = useCallback(async () => {
    const phone = cleanPhone(stateRef.current.authPhone);
    const pin = stateRef.current.authPin;
    if (!codeReady(pin, PIN_LENGTH)) return;
    const epoch = ++authEpoch.current;
    setState((s) => ({ ...s, authBusy: true, authError: null }));
    // On the email step the address and its code ride along; before it, the server is asked whether it needs one.
    const onEmailStep = stateRef.current.authStep === 'email';
    const recovery = onEmailStep ? { email: stateRef.current.authEmail.trim(), code: stateRef.current.authEmailCode } : undefined;
    const r = await enroll(phone, pin, stateRef.current.inviteToken ?? undefined, recovery, stateRef.current.authAgreement);
    if (epoch !== authEpoch.current) return;
    if (r.error) {
      // A FIRST PIN needs a recovery email. That is the next thing to fill in, not an error: the phone stays
      // verified and the PIN stays typed. Somebody replacing a forgotten PIN already has one and never sees this.
      if (!onEmailStep && asksForEmail(r.error)) {
        // …or a PIN replaced on a device it never worked on: the same step, asked for a different reason.
        setState((s) => ({ ...s, authBusy: false, authStep: 'email', authError: null, authReset: isPinReset(r.error) }));
        return;
      }
      setState((s) => ({ ...s, authBusy: false, authError: r.error }));
      return;
    }
    // 2026-11-16 — a sign-in that took a code: the fingerprint may be offered once, with the PIN just chosen (the plan's D5).
    offerPasskeyAfterCode(pin);
    // A PIN put in the place of a forgotten one is no new sign-up.
    if (!stateRef.current.authReset) visitFinished('sender');
    await completeSignIn(r.data as AuthResult, phone);
  }, [completeSignIn]);

  // `unlock` (2026-11-02): a ticket a fingerprint or face on this phone was just checked for, sent in the PIN's place.
  const submitLogin = useCallback(async (unlock?: string) => {
    const phone = cleanPhone(stateRef.current.authPhone);
    const pin = unlock ?? stateRef.current.authPin;
    if (!phoneReady(phone) || (!unlock && !codeReady(pin, PIN_LENGTH))) return;
    const epoch = ++authEpoch.current;
    setState((s) => ({ ...s, authBusy: true, authError: null }));
    const r = await pinLogin(phone, pin);
    if (epoch !== authEpoch.current) return;
    if (r.error) {
      setState((s) => ({ ...s, authBusy: false, authError: r.error }));
      return;
    }
    await completeSignIn(r.data as AuthResult, phone);
  }, [completeSignIn]);

  /** 2026-12-26 — connected from the phone (shared/account/ComputerSignIn.tsx): this computer is signed in, and remembered where its owner said it is theirs. */
  const computerConnected = useCallback(async (c: ComputerSignedIn) => {
    if (c.who) saveDeviceKey(c.who, c.device);
    const phone = numberOf(c.who);
    setState((s) => ({ ...s, authPhone: phone, phoneKnown: Boolean(phone) }));
    await completeSignIn(c.signIn as unknown as AuthResult, phone);
  }, [completeSignIn]);

  // WebOTP (mobile): on the enroll code step, auto-read the SMS one-time code on Android and submit it.
  // Feature-detected + aborted when the user leaves the step; the manual CodeBoxes is always the fallback.
  useEffect(() => {
    if (state.authStep !== 'code' || state.authMode !== 'enroll') return;
    const ac = new AbortController();
    void readSmsOtp(ac.signal).then((code) => {
      if (!code || ac.signal.aborted) return;
      setAuthCode(code);
      void submitCode(code);
    });
    return () => ac.abort();
  }, [state.authStep, state.authMode, setAuthCode, submitCode]);

  /** Confirm the number by picking it from the address book (Android Contact Picker) instead of typing. */
  const pickContact = useCallback(async () => {
    const tel = await pickPhoneFromContacts();
    if (tel) setState((s) => ({ ...s, authPhone: tel, authError: null }));
  }, []);

  const signOut = useCallback(
    (error: SbgError | null = null) => {
      client?.client.session.clear();
      purgeConsumerTokens(null);
      clearDid();
      setDid(null);
      // Their own sign-out: nothing they began stays. A sign-in that ran out keeps it, for them alone, until they are back.
      if (!error) forgetForms('send');
      // A booking is bound to the signed-in person: their receiver number (PII) + the minted label (a
      // drop-off credential) must not survive to the next person on a shared phone, and the wizard must
      // never strand a guest on a dead "Make my label". Reset the whole wizard/booking half to INITIAL and
      // bump the epochs so an in-flight classify/quote/mint can't resurrect state after sign-out.
      deriveEpoch.current++;
      quoteEpoch.current++;
      mintEpoch.current++;
      setState((s) => ({
        ...s,
        identity: null,
        restoring: false,
        parcels: null,
        parcelsState: 'idle',
        openParcelId: null,
        savingProfile: false, // drop any in-flight profile-save spinner from the signed-out person
        avatarBusy: false,
        avatarSaid: null,
        accountError: null,
        accountNote: null,
        media: [], // clear the signed-out person's media (bytes are owner-gated, but don't show stale cells)
        mediaState: 'idle',
        mediaRemoving: null,
        // The wizard/booking half back to INITIAL (public points/recent/track survive).
        step: 'parcel',
        dims: EMPTY_DIMS,
        fragile: false,
        derived: null,
        deriveBusy: false,
        deriveError: null,
        fromDid: null,
        toDid: null,
        quote: null,
        quoteState: 'idle',
        quoteError: null,
        carrierQuote: null,
        carrierId: null,
        nearMe: false,
        receiverMobile: '',
        noGoodsWithOwnRules: false,
        nothingForbidden: false,
        mintBusy: false,
        mintError: null,
        minted: null,
        mintedFromName: null,
        screen: error ? s.screen : 'send',
        authMode: 'login',
        authStep: 'phone',
        authCode: '',
        authPin: '',
        authError: error,
        inviteToken: null, // a stale invite must not survive sign-out and credit the next person to enrol
        invited: false,
        following: false,
        invites: null,
        invitesState: 'idle',
        inviteMap: [], // the next person re-hydrates their own map from device storage
        inviteSending: null,
      }));
    },
    [client],
  );
  const signOutRef = useRef(signOut);
  useEffect(() => {
    signOutRef.current = signOut;
  }, [signOut]);

  /* ------------------------------------------------------------ booking (PG3) */

  const setReceiver = useCallback((v: string) => setState((s) => ({ ...s, receiverMobile: v, mintError: null })), []);

  /** Confirm the receiver's number from the address book instead of typing it (Android Contact Picker). */
  const pickReceiverContact = useCallback(async () => {
    const tel = await pickPhoneFromContacts();
    if (tel) setState((s) => ({ ...s, receiverMobile: tel, mintError: null }));
  }, []);

  const toBook = useCallback(() => setState((s) => ({ ...s, step: 'book', mintError: null })), []);
  /** 2026-11-23 — the sender's word on what a parcel to another EU country holds (step 3b). */
  const setGoodsWord = useCallback((said: boolean) => setState((s) => ({ ...s, noGoodsWithOwnRules: said })), []);
  const setNothingForbidden = useCallback((said: boolean) => setState((s) => ({ ...s, nothingForbidden: said })), []);

  /** The mint: the SAME genesis the vendor console gets, from the sender's own phone. On success the
   *  wizard lands on the label (their drop-off credential) and My Parcels refreshes underneath. */
  const submitMint = useCallback(async () => {
    const { dims, fragile, fromDid, toDid, receiverMobile, quote, points, carrierQuote, carrierId } = stateRef.current;
    const seller = quote ? null : carrierChosen(carrierQuote, carrierId);
    const { near } = carriersOf(stateRef.current);
    const parsed = parseDims(dims);
    const receiver = cleanPhone(receiverMobile);
    if (!client || !parsed || !fromDid || !toDid || !phoneReady(receiver)) return;
    // 2026-12-13 — as the button: never booked without the sender’s word that nothing in it is on the list of goods we never carry.
    if (!stateRef.current.nothingForbidden) return;
    // 2026-12-26 — and never without a carrier where the sender is the one to choose it.
    if (carrierQuote && !quote && !seller) return;
    // Snapshot the drop-off shop name NOW: the done screen must name the shop the parcel was actually
    // minted at, even if the user back-navigates and re-picks a different shop while this is in flight.
    const fromName = points.find((p) => p.did === fromDid)?.shopName ?? null;
    // The GROSS, matching what the price card showed and what the counter will collect. The server gates on
    // the same figure — consent is to money a person hands over, and tax is part of that money.
    const expectedTotal = toPay({ quote, carrierQuote, carrierId })?.total;
    const epoch = ++mintEpoch.current;
    setState((s) => ({ ...s, mintBusy: true, mintError: null }));
    const r = await client.api.createParcel({
      receiverMobile: receiver,
      originPudoDid: fromDid,
      destPudoDid: toDid,
      dimensionsCm: { l: parsed.l, w: parsed.w, h: parsed.h },
      weightKg: parsed.kg,
      fragile: fragile || undefined,
      ...(near ? { near } : {}),
      expectedTotal,
      // 2026-12-26 — where we only match: the carrier the sender chose, at the price shown.
      ...(seller ? { carrierEntityId: seller.entityId } : {}),
      // 2026-11-23 — to another EU country on its road route: the sender's word (step 3b).
      ...goodsWordBody(quote, stateRef.current.noGoodsWithOwnRules),
      // 2026-12-13 — the sender’s word: nothing in it is on the list of goods we never carry.
      nothingForbidden: stateRef.current.nothingForbidden,
    });
    if (epoch !== mintEpoch.current) return; // the booking was abandoned (back / start again) — don't teleport
    if (r.error) {
      if (isSignInRequired(r.error)) return signOutRef.current(r.error);
      // The market moved between the quote and the mint: bounce the sender back to the fresh price to re-consent.
      // 2026-12-26 — and a carrier that sells no more since it was chosen: back to those that do, with why.
      if (r.error.code === 'PRICE_CHANGED' || (seller && r.error.params?.field === 'carrierEntityId')) {
        setState((s) => ({ ...s, mintBusy: false, mintError: r.error }));
        if (fromDid && toDid) void runQuote(fromDid, toDid);
        return;
      }
      setState((s) => ({ ...s, mintBusy: false, mintError: r.error }));
      return;
    }
    parcelSent();
    pathDone('send-parcel');
    visitBooked();
    setState((s) => ({ ...s, mintBusy: false, minted: narrow<MintResult>(r.data), mintedFromName: fromName, step: 'done' }));
    void loadParcels(); // the new send is already in their home
  }, [client, loadParcels, runQuote, parcelSent]);

  /* -------------------------------------------------- my parcels + account */

  // Open the detail AND fetch the single-parcel twin — only that endpoint carries the S22 collect token.
  // The list row shows instantly; the fetched twin enriches it (the QR + code) when it lands.
  const openParcelEpoch = useRef(0);
  const openParcel = useCallback(
    async (id: string) => {
      const epoch = ++openParcelEpoch.current;
      setState((s) => ({ ...s, openParcelId: id, openParcelDetail: null, openParcelState: 'loading', openParcelError: null }));
      if (!client) return;
      const r = await client.api.parcel(id);
      if (epoch !== openParcelEpoch.current) return;
      if (r.error) {
        if (isSignInRequired(r.error)) {
          signOutRef.current(r.error);
          return;
        }
        setState((s) => ({ ...s, openParcelState: 'error', openParcelError: r.error }));
        return;
      }
      setState((s) => ({ ...s, openParcelDetail: narrow<ConsumerParcelView>(r.data), openParcelState: 'ready', openParcelError: null }));
    },
    [client],
  );
  const closeParcel = useCallback(() => {
    openParcelEpoch.current++;
    setState((s) => ({ ...s, openParcelId: null, openParcelDetail: null, openParcelState: 'idle', openParcelError: null, disputeError: null }));
  }, []);

  /** S26: downscale + EXIF-strip + upload a captured photo → its mediaId, or why it did not go in words. */
  const uploadPhoto = useCallback(
    async (kind: MediaKind, file: File): Promise<Uploaded> => {
      if (!client) return { failed: t('upload.failed') };
      // Every failure used to come back null and be shown as nothing but "upload failed" — the photo this phone could not
      // open, the server's refusal, no signal alike (2026-11-02, the owner: "It silently refused"). Now each is said.
      try {
        const { dataUrl, thumbDataUrl } = await downscaleImage(file);
        const r = await client.api.uploadMedia(kind, dataUrl, thumbDataUrl);
        if (r.error) {
          if (isSignInRequired(r.error)) signOutRef.current(r.error);
          return { failed: uploadFailureSentence(r.error, 'photo') };
        }
        return narrow<{ mediaId: string }>(r.data)?.mediaId ?? { failed: t('upload.failed') };
      } catch (e) {
        return { failed: uploadFailureSentence(e, 'photo') };
      }
    },
    [client],
  );

  /** S23: attach the receiver's delivered-state photo to the open parcel (returns the updated twin). */
  const submitPod = useCallback(
    async (photoRef: string) => {
      const id = stateRef.current.openParcelId;
      if (!client || !id || !photoRef) return;
      setState((s) => ({ ...s, podBusy: true, disputeError: null }));
      const r = await client.api.pod(id, photoRef);
      if (r.error) {
        if (isSignInRequired(r.error)) return signOutRef.current(r.error);
        setState((s) => ({ ...s, podBusy: false, disputeError: r.error }));
        return;
      }
      setState((s) => ({ ...s, podBusy: false, openParcelDetail: narrow<ConsumerParcelView>(r.data), mediaState: 'idle' })); // new photo → refresh the library next visit
    },
    [client],
  );

  /**
   * The receiver answers "your collection window has closed".
   *
   * Refreshes the LIST as well as the twin, because three of the four answers change what the parcel is
   * and a home screen still saying "waiting past its date" after somebody said they were coming is the
   * app not listening.
   */
  /** 2026-11-06 — its pickup shop closed: one of the shops the driver with it picked, chosen. */
  /** 2026-11-13 — the sender's side, beside a weight a hub found (site tools, T2): once, then shown as written. */
  const answerWeight = useCallback(
    async (text: string): Promise<SbgError | null> => {
      const id = stateRef.current.openParcelId;
      if (!client || !id) return null;
      const r = await client.api.weightAnswer(id, text);
      if (r.error) return r.error;
      const found = narrow<NonNullable<ConsumerParcelView['weightFound']>>(r.data);
      setState((s) => (s.openParcelDetail?.parcelId === id ? { ...s, openParcelDetail: { ...s.openParcelDetail, weightFound: found } } : s));
      return null;
    },
    [client],
  );

  const choosePickupShop = useCallback(
    async (shopDid: string) => {
      const id = stateRef.current.openParcelId;
      if (!client || !id) return;
      setState((s) => ({ ...s, noticeBusy: `shop:${shopDid}`, noticeError: null }));
      const r = await client.api.choosePickupShop(id, shopDid);
      if (r.error) {
        if (isSignInRequired(r.error)) return signOutRef.current(r.error);
        setState((s) => ({ ...s, noticeBusy: null, noticeError: r.error }));
        return;
      }
      const body = narrow<{ parcel: ConsumerParcelView }>(r.data);
      setState((s) => ({ ...s, noticeBusy: null, openParcelDetail: body.parcel }));
      void loadParcels();
    },
    [client, loadParcels],
  );

  const respondToNotice = useCallback(
    async (choice: 'coming' | 'proxy' | 'relinquish' | 'not-mine', note?: string) => {
      const id = stateRef.current.openParcelId;
      if (!client || !id) return;
      setState((s) => ({ ...s, noticeBusy: choice, noticeError: null }));
      const r = await client.api.respondToNotice(id, choice, note);
      if (r.error) {
        if (isSignInRequired(r.error)) return signOutRef.current(r.error);
        setState((s) => ({ ...s, noticeBusy: null, noticeError: r.error }));
        return;
      }
      const body = narrow<{ parcel: ConsumerParcelView }>(r.data);
      setState((s) => ({ ...s, noticeBusy: null, openParcelDetail: body.parcel }));
      void loadParcels();
    },
    [client, loadParcels],
  );

  /** 2026-11-21 — a booking paid online (the payments plan, 5a): whether it can be, and the latest payment. */
  /** 2026-12-22 — everything the person paid, newest first, for Account › Payments. Null when it could not be read. */
  const myPayments = useCallback(async (): Promise<PaymentRow[] | null> => {
    if (!client) return null;
    const r = await client.api.myPayments();
    if (r.error) {
      if (isSignInRequired(r.error)) signOutRef.current(r.error);
      return null;
    }
    return narrow<{ items: PaymentRow[] }>(r.data)?.items ?? [];
  }, [client]);

  const bookingPay = useCallback(
    async (id: string): Promise<BookingPayView | null> => {
      if (!client) return null;
      const r = await client.api.bookingPay(id);
      if (r.error) {
        if (isSignInRequired(r.error)) signOutRef.current(r.error);
        return null;
      }
      return narrow<BookingPayView>(r.data);
    },
    [client],
  );

  /** 2026-11-21 — call off a booking before it is handed in (5c): null when done, or the server's words. */
  const cancelBooking = useCallback(
    async (id: string): Promise<string | null> => {
      if (!client) return null;
      const r = await client.api.cancelBooking(id);
      if (r.error) {
        if (isSignInRequired(r.error)) {
          signOutRef.current(r.error);
          return null;
        }
        return refusalSentence(r.error);
      }
      void openParcel(id);
      void loadParcels();
      return null;
    },
    [client, openParcel, loadParcels],
  );

  /** 2027-01-02 — its code was closed by too many wrong ones: a new one, at once on the parcel; or the server's words. */
  const newCode = useCallback(
    async (id: string): Promise<string | null> => {
      if (!client) return null;
      const r = await client.api.newCode(id);
      if (r.error) {
        if (isSignInRequired(r.error)) {
          signOutRef.current(r.error);
          return null;
        }
        return refusalSentence(r.error);
      }
      await openParcel(id);
      return null;
    },
    [client, openParcel],
  );

  /** Pay it now: where to go to pay by iDEAL, or why not. */
  const payBooking = useCallback(
    async (id: string): Promise<{ checkoutUrl?: string; error?: string }> => {
      if (!client) return {};
      const r = await client.api.payBooking(id);
      if (r.error) {
        if (isSignInRequired(r.error)) {
          signOutRef.current(r.error);
          return {};
        }
        return { error: refusalSentence(r.error) };
      }
      const v = narrow<BookingPayView>(r.data);
      return v?.checkoutUrl ? { checkoutUrl: v.checkoutUrl } : { error: t('send.pay.failed') };
    },
    [client],
  );

  /**
   * 2026-11-06 — DROPPED OFF AT ANOTHER SHOP: what it would cost from there (asked, nothing done), and moving it at the price
   * the sender was shown. The move answers the server's refusal in its own words, or nothing; done, the parcel is read again.
   */
  const movePreview = useCallback(
    async (id: string, to: string): Promise<MoveView | null> => {
      if (!client) return null;
      const r = await client.api.movePreview(id, to);
      if (r.error) {
        if (isSignInRequired(r.error)) signOutRef.current(r.error);
        return null;
      }
      return narrow<MoveView>(r.data);
    },
    [client],
  );

  const moveParcel = useCallback(
    async (id: string, to: string, expectedTotal: number): Promise<string | null> => {
      if (!client) return null;
      const r = await client.api.moveParcel(id, to, expectedTotal);
      if (r.error) {
        if (isSignInRequired(r.error)) {
          signOutRef.current(r.error);
          return null;
        }
        return refusalSentence(r.error);
      }
      void openParcel(id);
      void loadParcels();
      return null;
    },
    [client, openParcel, loadParcels],
  );

  /** Name somebody to collect. The code comes back to THEM to pass on — we do not choose who they trust. */
  const nominateCollector = useCallback(
    async (name: string, phone?: string) => {
      const id = stateRef.current.openParcelId;
      if (!client || !id || !name.trim()) return;
      setState((s) => ({ ...s, noticeBusy: 'nominate', noticeError: null }));
      const r = await client.api.nominateCollector(id, name.trim(), phone);
      if (r.error) {
        if (isSignInRequired(r.error)) return signOutRef.current(r.error);
        setState((s) => ({ ...s, noticeBusy: null, noticeError: r.error }));
        return;
      }
      setState((s) => ({ ...s, noticeBusy: null, proxyCode: narrow<{ name: string; code: string }>(r.data) }));
      void openParcel(id);
    },
    [client, openParcel],
  );

  /**
   * THEIR OWN DOOR, PAID FIRST BY MOBILE MONEY (2026-10-27): what it would be — with a place, the most to allow suggested —
   * or the server's reason it cannot be. Null where it could not be asked.
   */
  const doorPreview = useCallback(
    async (id: string, to?: { lat: number; lng: number }): Promise<DoorPreview | null> => {
      if (!client) return null;
      const r = await client.api.doorPreview(id, to);
      if (r.error) {
        if (isSignInRequired(r.error)) signOutRef.current(r.error);
        return null;
      }
      return narrow<DoorPreview>(r.data);
    },
    [client],
  );

  /** Ask M-Pesa for it: the box is held at the hub meanwhile. Answers the server's refusal in its own words, or nothing. */
  const requestDoor = useCallback(
    async (id: string, body: { lat: number; lng: number; label: string; maxSpend: number; phone: string }): Promise<string | null> => {
      if (!client) return null;
      const r = await client.api.door(id, body);
      if (r.error) {
        if (isSignInRequired(r.error)) {
          signOutRef.current(r.error);
          return null;
        }
        return refusalSentence(r.error);
      }
      void openParcel(id);
      return null;
    },
    [client, openParcel],
  );

  /** Give it up: before paying, at once; with no driver yet, to the shop instead — all of it back. */
  const cancelDoor = useCallback(
    async (id: string): Promise<string | null> => {
      if (!client) return null;
      const r = await client.api.doorCancel(id);
      if (r.error) {
        if (isSignInRequired(r.error)) {
          signOutRef.current(r.error);
          return null;
        }
        return refusalSentence(r.error);
      }
      void openParcel(id);
      return null;
    },
    [client, openParcel],
  );

  /** Raise the most while no driver has taken it: M-Pesa asks for the difference. Answers the server's refusal, or nothing. */
  const raiseDoor = useCallback(
    async (id: string, maxSpend: number): Promise<string | null> => {
      if (!client) return null;
      const r = await client.api.doorRaise(id, maxSpend);
      if (r.error) {
        if (isSignInRequired(r.error)) {
          signOutRef.current(r.error);
          return null;
        }
        return refusalSentence(r.error);
      }
      void openParcel(id);
      return null;
    },
    [client, openParcel],
  );

  /**
   * Rate the store this parcel came from.
   *
   * The parcel id is remembered locally so the card can thank them and stop asking — the twin does not
   * carry the rating back, and re-showing the form to somebody who just filled it in reads as though
   * their answer was lost.
   */
  const rateStore = useCallback(
    async (stars: number, tags: MerchantTag[]) => {
      const id = stateRef.current.openParcelId;
      if (!client || !id || !stars) return;
      setState((s) => ({ ...s, rateBusy: true }));
      const r = await client.api.rateStore(id, stars, tags);
      if (r.error) {
        if (isSignInRequired(r.error)) return signOutRef.current(r.error);
        setState((s) => ({ ...s, rateBusy: false, disputeError: r.error }));
        return;
      }
      setState((s) => ({ ...s, rateBusy: false, ratedParcels: [...s.ratedParcels, id] }));
    },
    [client],
  );

  /** S23: file a delivery dispute (reason + photo) on the open parcel → routed to vendor / sender + tower. */
  const submitDispute = useCallback(
    async (reason: string, photoRef: string) => {
      const id = stateRef.current.openParcelId;
      if (!client || !id || !reason.trim() || !photoRef) return;
      setState((s) => ({ ...s, disputeBusy: true, disputeError: null }));
      const r = await client.api.dispute(id, reason, photoRef);
      if (r.error) {
        if (isSignInRequired(r.error)) return signOutRef.current(r.error);
        setState((s) => ({ ...s, disputeBusy: false, disputeError: r.error }));
        return;
      }
      setState((s) => ({ ...s, disputeBusy: false, openParcelDetail: narrow<ConsumerParcelView>(r.data), mediaState: 'idle' })); // new photo → refresh the library next visit
      void loadParcels(); // the status flips to Disputed on the list (and the sender sees it on theirs)
    },
    [client, loadParcels],
  );

  const switchRole = useCallback(
    async (role: PersonRole) => {
      if (!client || role === 'consumer') return;
      setState((s) => ({ ...s, switchBusy: role, accountError: null }));
      const r = await client.api.switchRole(role);
      if (r.error) {
        setState((s) => ({ ...s, switchBusy: null, accountError: r.error }));
        return;
      }
      const sw = narrow<SwitchResult>(r.data);
      // Hand the actor token to the target app + navigate (page unloads). Vendor opens for its own sign-in.
      await handoffToRole(role, sw.entityDid, sw.token);
    },
    [client],
  );

  /**
   * Change the PIN — proven with the CURRENT one, never with the open session (a phone left unlocked is not proof of
   * who holds it). The server signs every other session out and hands this one a fresh sign-in, seeded here.
   */
  const changePin = useCallback(
    async (currentPin: string, pin: string): Promise<boolean> => {
      const phone = readPhone();
      if (!client || !phone || !codeReady(pin, PIN_LENGTH) || !codeReady(currentPin, PIN_LENGTH)) return false;
      setState((s) => ({ ...s, accountBusy: true, accountError: null, accountNote: null }));
      const r = await changePinWithCurrent(phone, currentPin, pin);
      if (r.error || !r.data) {
        setState((s) => ({ ...s, accountBusy: false, accountError: r.error ?? null }));
        return false;
      }
      await client.client.seed({ access_token: r.data.token.access_token, expires_in: r.data.token.expires_in ?? 3600 });
      setState((s) => ({ ...s, accountBusy: false, accountNote: t('send.toast.pinUpdated'), identity: s.identity ? { ...s.identity, hasPin: true } : s.identity }));
      return true;
    },
    [client],
  );

  /* -------------------------------------------------- profile (S29) */

  /** Save the person's display name (→ the Identity Vault). Resolves true on success so the caller can
   *  keep the edit sheet open (and the typed name) on a failure. */
  const saveDisplayName = useCallback(
    async (name: string): Promise<boolean> => {
      const trimmed = name.trim();
      if (!client || !trimmed) return false;
      const startDid = readDid(); // guard: if the person signs out / switches mid-save, drop the result
      setState((s) => ({ ...s, savingProfile: true, accountError: null, accountNote: null }));
      const r = await client.api.setProfile({ displayName: trimmed });
      if (readDid() !== startDid) return false; // a different (or no) person now — never splice A's name onto B
      if (r.error) {
        if (isSignInRequired(r.error)) { signOutRef.current(r.error); return false; }
        setState((s) => ({ ...s, savingProfile: false, accountError: r.error }));
        return false;
      }
      const view = narrow<PersonView>(r.data);
      setState((s) => ({ ...s, savingProfile: false, accountNote: t('send.toast.nameSaved'), identity: s.identity ? { ...s.identity, displayName: view?.displayName } : s.identity }));
      return true;
    },
    [client],
  );

  /**
   * Set the avatar: downscale + upload the image (kind 'avatar'), then point the profile at the new
   * mediaId. The server purges the previous avatar's bytes, so a person keeps exactly one. A failed
   * upload leaves the old avatar untouched.
   */
  const saveAvatar = useCallback(
    async (file: File) => {
      if (!client) return;
      const startDid = readDid(); // guard: if the person signs out / switches mid-upload, drop the result
      setState((s) => ({ ...s, avatarBusy: true, avatarSaid: null, accountError: null, accountNote: null }));
      const up = await uploadPhoto('avatar', file);
      if (readDid() !== startDid) return; // a different (or no) person now
      const mediaId = mediaIdOf(up);
      if (!mediaId) {
        // WHY, IN THE SHEET (the owner, 2026-11-02: "It silently refused"). It used to be an error with no code of its
        // own, read out as "Something went wrong" on the screen BEHIND the open sheet.
        setState((s) => ({ ...s, avatarBusy: false, avatarSaid: failedWords(up) ?? t('send.toast.photoNotSavedDetail') }));
        return;
      }
      const r = await client.api.setProfile({ avatarMediaId: mediaId });
      if (readDid() !== startDid) return; // person changed mid-save — never splice A's avatar onto B
      if (r.error) {
        if (isSignInRequired(r.error)) return signOutRef.current(r.error);
        setState((s) => ({ ...s, avatarBusy: false, accountError: r.error, avatarSaid: refusalSentence(r.error) }));
        return;
      }
      const view = narrow<PersonView>(r.data);
      setState((s) => ({
        ...s,
        avatarBusy: false,
        avatarSaid: null,
        accountNote: t('send.toast.photoUpdated'),
        identity: s.identity ? { ...s.identity, avatarMediaId: view?.avatarMediaId } : s.identity,
        mediaState: 'idle', // the new avatar (and the purge of the old) → refresh the library next visit
      }));
    },
    [client, uploadPhoto],
  );

  /* -------------------------------------------------- media library (S27) */

  /** Load this person's media (the library source — PII-free views). */
  const loadMyMedia = useCallback(async () => {
    if (!client) return;
    const startDid = readDid(); // guard: if the person signs out / switches mid-fetch, don't write stale media
    setState((s) => ({ ...s, mediaState: 'loading' }));
    const r = await client.api.myMedia();
    if (readDid() !== startDid) return; // a different (or no) person now — drop this result
    if (r.error) {
      if (isSignInRequired(r.error)) return signOutRef.current(r.error);
      setState((s) => ({ ...s, mediaState: 'error' }));
      return;
    }
    setState((s) => ({ ...s, media: narrow<MediaView[]>(r.data) ?? [], mediaState: 'ready' }));
  }, [client]);

  /** Authenticated byte loader for <MediaLibrary>/<AuthImage> (media is owner-gated — no plain <img src>). */
  const loadMedia = useCallback(
    (mediaId: string) => (client ? client.api.mediaBlob(mediaId) : Promise.resolve({ data: null, error: {} as unknown })),
    [client],
  );

  /** Remove one of the person's own asset images (evidence bins are locked server-side → MEDIA_LOCKED). */
  const removeMedia = useCallback(
    async (mediaId: string) => {
      if (!client) return;
      setState((s) => ({ ...s, mediaRemoving: mediaId }));
      const r = await client.api.deleteMedia(mediaId);
      if (r.error) {
        if (isSignInRequired(r.error)) return signOutRef.current(r.error);
        setState((s) => ({ ...s, mediaRemoving: null }));
        return;
      }
      setState((s) => ({ ...s, mediaRemoving: null, media: s.media.filter((m) => m.mediaId !== mediaId) }));
    },
    [client],
  );

  /* -------------------------------------------------- invites (S24 → S28) */

  /** Load the server's per-token join counts AND hydrate the on-device token→contact map + the sender name. */
  const loadInvites = useCallback(async () => {
    if (!client) return;
    const personId = stateRef.current.identity?.personId ?? '';
    setState((s) => ({ ...s, invitesState: 'loading', inviteMap: personId ? readInviteMap(personId) : [] }));
    const r = await client.api.myInvites();
    if (r.error) {
      if (isSignInRequired(r.error)) return signOutRef.current(r.error);
      setState((s) => ({ ...s, invitesState: 'error' }));
      return;
    }
    setState((s) => ({ ...s, invites: narrow<InviteSummary>(r.data), invitesState: 'ready' }));
  }, [client]);

  /** Open the OS contact multi-picker (Android). Numbers stay on-device; the sheet stages the chosen ones. */
  const pickInviteContacts = useCallback((): Promise<PickedContact[]> => pickContacts(), []);

  /**
   * Invite ONE contact via a channel: mint (or reuse) that contact's token, map it to the contact
   * ON-DEVICE, and open the channel's deep link straight to them. The server only ever sees an opaque
   * token; the name/number never leave the phone.
   */
  const inviteContact = useCallback(
    async (contact: { name: string; tel: string; email?: string }, channel: ShareChannel) => {
      if (!client) return;
      const personId = stateRef.current.identity?.personId;
      if (!personId) return;
      if (stateRef.current.inviteSending) return; // single-flight: one send at a time, so no map races
      const key = contact.tel || contact.name || 'link';
      setState((s) => ({ ...s, inviteSending: key, inviteNote: null }));

      // Reuse this contact's existing token (a re-send) or mint a fresh one so re-sending never spams tokens.
      const existing = stateRef.current.inviteMap.find((e) => (contact.tel && e.tel === contact.tel) || (!contact.tel && contact.name && e.name === contact.name));
      let token = existing?.token ?? '';
      if (!token) {
        const r = await client.api.createInvite([channel]);
        if (r.error) {
          if (isSignInRequired(r.error)) return signOutRef.current(r.error);
          setState((s) => ({ ...s, inviteSending: null, inviteNote: r.error.code === 'INVITE_LIMIT' ? t('send.toast.inviteTooMany') : t('send.toast.inviteCreateFail') }));
          return;
        }
        token = narrow<InviteView>(r.data)?.token ?? '';
        if (!token) {
          setState((s) => ({ ...s, inviteSending: null, inviteNote: t('send.toast.inviteCreateFail') }));
          return;
        }
      }

      const url = `${globalThis.location?.origin ?? ''}/send/?invite=${token}`;
      // S29: personalise the card with the sender's own display name when they've set one ("Join Hans on
      // SeeBuyGet"); a person who hasn't named themselves still gets the zero-friction "Join me" text.
      const senderName = stateRef.current.identity?.displayName?.trim();
      const text = senderName
        ? t('send.toast.inviteTextNamed', { name: senderName })
        : t('send.toast.inviteTextAnon');
      const how = await openChannel(channel, { text, url, tel: contact.tel || undefined, email: contact.email || undefined });

      // Persist the token→contact map ON DEVICE. Re-read at write time + a functional state update so a
      // stale snapshot can never clobber another entry, and dedupe by token so a re-send updates in place.
      // `delivered` gates the "Sent" pill: a failed open keeps the token (reusable) but shows Send to retry.
      const entry: InviteEntry = { token, name: contact.name || contact.tel || t('send.toast.sharedLink'), tel: contact.tel, at: new Date().toISOString(), delivered: how !== 'failed' };
      writeInviteMap(personId, [...readInviteMap(personId).filter((e) => e.token !== token), entry]);
      setState((s) => ({
        ...s,
        inviteSending: null,
        inviteMap: [...s.inviteMap.filter((e) => e.token !== token), entry],
        inviteNote: how === 'copied' ? t('send.toast.linkCopied') : how === 'failed' ? t('send.toast.inviteOpenFail') : t('send.toast.inviteSent'),
      }));
      void loadInvites();
    },
    [client, loadInvites],
  );

  /* ------------------------------------------------------------------- nav */

  const go = useCallback((screen: Screen) => {
    // Leaving a screen abandons any open parcel detail + its in-flight fetch, so returning to My parcels
    // lands on the list and refetches the twin — never re-showing a stale (possibly already-collected) token.
    openParcelEpoch.current++;
    setState((s) => ({ ...s, screen, openParcelId: null, openParcelDetail: null, openParcelState: 'idle', openParcelError: null, accountError: null, accountNote: null }));
  }, []);

  // 2026-12-31 — a box that says "Please sign in again." goes there with one tap (shared/signInAgain.ts). Send a parcel and Find a parcel are
  // open to everybody, so from those it is My parcels that asks who they are.
  useSignInAgain(Boolean(state.identity), () => {
    signOutRef.current(signInEnded());
    if (state.screen === 'send' || state.screen === 'track') go('parcels');
  });

  return {
    state,
    /** What was filled in of a parcel before is back on its first step. */
    parcelBack: parcel.back,
    // The Web Push controls (N1b) — surfaced for the TopBar NotificationBell; null while signed out.
    notifications: client?.notifications ?? null,
    /** The signed-in client, for the shared account hook behind Settings; null while signed out. */
    sbg: client?.client.sbg ?? null,
    actions: {
      /** The same controls, inside actions so a SCREEN can ask for permission where somebody sees the ask. */
      notifications: client?.notifications ?? null,
      /** CV5 — the conversations API for this person (null until signed in). */
      chatApi: client?.conversations ?? null,
      go,
      setDims,
      setFragile,
      submitParcel,
      pickFrom,
      findPlace,
      findLoadPlace,
      pickTo,
      setNearMe,
      pickCarrier,
      retryQuote,
      backTo,
      startAgain,
      loadPoints,
      runTrack,
      setKey,
      // booking (PG3)
      setReceiver,
      pickReceiverContact,
      toBook,
      setGoodsWord,
      setNothingForbidden,
      submitMint,
      // identity
      setAuthPhone,
      setAuthCode,
      setAuthPin,
      setAuthAgreement,
      setAuthEmail,
      setAuthEmailCode,
      setAuthMode,
      authBack,
      pickContact,
      requestCode,
      truecallerConfirmed,
      submitCode,
      submitEnroll,
      submitLogin,
      computerConnected,
      signOut,
      // my parcels + account
      loadParcels,
      openParcel,
      doorPreview,
      requestDoor,
      cancelDoor,
      raiseDoor,
    rateStore,
    respondToNotice,
    choosePickupShop,
    answerWeight,
    nominateCollector,
    myPayments,
    bookingPay,
    payBooking,
    cancelBooking,
    newCode,
    movePreview,
    moveParcel,
      closeParcel,
      uploadPhoto,
      submitPod,
      submitDispute,
      switchRole,
      changePin,
      saveDisplayName,
      saveAvatar,
      loadMyMedia,
      loadMedia,
      removeMedia,
      loadInvites,
      pickInviteContacts,
      inviteContact,
    },
  };
}

export type SendActions = ReturnType<typeof useSendApp>['actions'];
