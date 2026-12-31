import { rememberWay, type CodeWay } from '../../shared/account/CodeWays';
import { readCarry } from '../../shared/account/carry';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { dropJoinAway, fleetLanding, JOIN_LATER_MS, joinRestored, joinSnapshot, laterKept, laterSnapshot, readJoinAway, readJoinLater, readJoinMemory, writeJoinLater, writeJoinMemory, type JoinResume } from './joinMemory';
import { stepCounter } from './joinSteps';
import { visitBegan, visitFinished, visitWentOn } from '../../shared/visits';
import { changeScreen, type Way } from './screenMotion';
import { isHandlePath, screenAddress, SCREEN_WORDS } from './homeNav';
import { t } from '../../shared/i18n';
import type { Uploaded } from '../../shared/upload';
import type { SbgError } from '../../lib/sbg';
import {
  countJoinStep,
  deviceMarker,
  fetchCountries,
  fetchTruckSubtypes,
  fetchMarket,
  fetchMarketSeries,
  fetchPoints,
  fetchProfile,
  findAgents,
  type AgentCard,
  type AgentQuery,
  fetchStoreReputation,
  geocode,
  handOff,
  handOffSeller,
  handOffStore,
  type MarketRow,
  type MarketSeriesView,
  type ProfileView,
  type StoreReputation,
  registerStore,
  requestCode,
  requestEmailCode,
  verifyEmailCode,
  enrollByEmail,
  openWithEmail,
  signup,
  verifyCode,
  type NetworkPoint,
  type OperatingCountry,
  type SignupView,
  type VendorRegisteredView,
} from './api';
import { currentPath, townSlugFromPath } from './prerendered';
import { ADVICE_PAGE, INVITATION_PAGE, ORDER_PAGE, SELLING_PAGE, splitLocale } from './sitePaths';
import { helpPageOf, type HelpPage } from './help';
import { infoPageOf, type InfoPage } from './pages';
import { directoryPageOf, type DirectoryPage } from './directory';
import { readLinkKey } from '../../shared/archive/documentLink';
import { readReportKey } from '../../shared/damage/damageReport';
import { addressBody } from '../../shared/account/address';
import { carriedForm, carriedStep, countriesOf, codeLooksValid, driverSendsPapers, emailKnownHere, EMPTY_JOIN, firstStep, FLEET_PAPERS, fleetSignupBody, madeAtThePin, nextStep, notBegun, readDeepLink, MARKET_REACH_KM, normalizePhone, numberKnownHere, onlyJoinable, prevStep, roleById, roleFor, sellerSignupBody, signupBody, stepBlocker, stepsFor, type JoinForm, type JoinStep, type RoleSpec, type SellsWay } from './logic';
import { saveShopDeviceKey } from '../../shared/account/shopDevice';
import { isPinReset } from '../../shared/account/recovery';
import { isNewDevice } from '../../shared/account/pin';
import { rememberSent } from '../../shared/account/sentCode';
import { captureInvite } from '../../shared/invite';
import { dropInvitation, heldInvitation } from '../../shared/invitation';
import { readEmailLink } from './emailLink';
import { takeCarry, type Carried, enrollPerson, openWithPin, mySignups, sendPapersAgain, sendShopPapers as sendShopPapersApi, signUpDriver, signUpFleet, signUpSeller, uploadPaper, uploadCompanyPaper, type FleetSignupView, type PersonSession } from './api';
import { refusalSentence } from '../../shared/ui/ErrorNote';

export type Screen = 'welcome' | 'roles' | 'join' | 'signin' | 'market' | 'store' | 'profile' | 'agents' | 'verify' | 'document' | 'report' | 'link' | 'town' | 'help' | 'info' | 'directory' | 'zones' | 'invitation' | 'advice' | 'order' | 'selling';

/** FB3b — how far the visitor cares to look. `null` IS a choice: the whole market. */
export type MarketReach = number | null;
export const MARKET_REACHES: MarketReach[] = [...MARKET_REACH_KM, null];

export interface HomeState {
  screen: Screen;
  /** A fingerprint carried in on ?note=, so a printed address lands straight on the answer. */
  verifyInitial?: string;
  /** The key of a link to a document, carried in on #doc= and taken out of the address the moment it is read. */
  docKey?: string;
  /** The key of a link to a damage claim report, carried in on #report= and taken out of the address the same way. */
  reportKey?: string;
  /** 2026-11-03 — the key of a "Yes, it is me" email, carried in on #link= and taken out of the address the same way. */
  linkToken?: string;
  role: RoleSpec | null;
  step: JoinStep;
  form: JoinForm;
  /** The sandbox's echoed OTP, shown so a demo can complete without an SMS gateway. */
  issuedCode: string | null;
  /** 2026-11-16 — when the code was sent and how: another way is offered a minute later (the plan's D2 to D4). */
  codeSentAt?: number;
  codeVia?: CodeWay;
  points: NetworkPoint[];
  pointsState: 'idle' | 'loading' | 'ready' | 'error';
  /** The countries the network can take somebody on in. Empty until loaded — see countriesState. */
  countries: OperatingCountry[];
  countriesState: 'idle' | 'loading' | 'ready' | 'error';
  /** The truck body types, read from the network. Empty until a courier picks a truck and we fetch them. */
  truckSubtypes: Array<{ id: string; label: string }>;
  /** What the account became — the "you are in" card. */
  account: SignupView | null;
  store: VendorRegisteredView | null;
  /** A store's public reputation, reached by ?store=<id> from the widget or a link. */
  /** The public profile at /@handle. Null until one is asked for. */
  profile: ProfileView | null;
  /** 2026-12-10 — the handle of the page being shown (or asked for), for its address while it is open (homeNav.ts). */
  profileHandle: string | null;
  /** CL6 — the agent finder. `basis` travels with the rows: this list is alphabetical, never ranked. */
  agents: AgentCard[] | null;
  agentsBasis: string | null;
  agentsState: 'idle' | 'loading' | 'ready' | 'error';
  agentsError: string | null;
  agentQuery: { specialism: string; place: string; placeId?: string; country: string };
  /** 2026-12-28 — where nobody names the place asked about: who works elsewhere in its country. */
  agentsElsewhere?: AgentCard[];
  /** 2026-12-09 — the countries agents are registered in, listed first in the finder's country sheet. Null until read. */
  agentCountries: string[] | null;
  profileState: 'idle' | 'loading' | 'ready' | 'error';
  profileError: SbgError | null;
  reputation: StoreReputation | null;
  reputationState: 'idle' | 'loading' | 'ready' | 'error';
  reputationError: SbgError | null;
  error: SbgError | null;
  busy: string | null;
  /* --- FB3b: the public freight market --- */
  /** What the visitor typed. Kept verbatim so the heading can say the name THEY used, not the gazetteer's. */
  marketQuery: string;
  /** Where the market is measured from. Null until a place resolves — nothing is fetched before that,
   *  because there is no sensible default point for a visitor who could be on any continent. */
  marketAt: { lat: number; lng: number } | null;
  /** The place the geocoder actually matched, when it differs from what was typed. */
  marketPlace: string | null;
  /** 2026-12-10 — what was looked up, as it was asked, once it placed: the market's address says it (homeNav.ts). */
  marketAsked: string | null;
  marketReach: MarketReach;
  market: MarketRow[];
  marketState: 'idle' | 'locating' | 'loading' | 'ready' | 'error';
  /** The server's own word for what the prices mean. Rendered, never paraphrased. */
  marketBasis: string | null;
  /** FB4 — which half of the market is on screen: today's open loads, or the series over time. */
  marketView: 'loads' | 'series';
  series: MarketSeriesView | null;
  seriesState: 'idle' | 'loading' | 'ready' | 'error';
  /** The town page being shown, by its address (`/towns/<slug>`). */
  townSlug: string | null;
  /** The help page being shown, by its address (`/help/`, `/help/<article>/`, `/help/contact/`). */
  helpPage: HelpPage | null;
  /** /about/ or /for/<who>/: the pages written to be quoted. */
  infoPage: InfoPage | null;
  /** /directory/ or /directory/<cc>/: the logistics directory. */
  directoryPage: DirectoryPage | null;
  /* --- a fleet signs itself up --- */
  /** The person, signed in after the PIN step: in memory only, for the papers and the sign-up. */
  person: PersonSession | null;
  /** 2026-11-03 — a shop's own sign-in, the moment its account is made: its papers are uploaded and sent with it. Memory only. */
  shopSession: PersonSession | null;
  /** Whether the shop sent its papers on the papers step (false: it skipped, and stays pending). */
  shopPapersSent: boolean;
  /** The PIN step asks for a recovery email too: a first PIN (`first`), or a PIN replaced on a new device (`reset`). */
  pinEmail: 'first' | 'reset' | null;
  /**
   * The number already opens with a PIN, and that one is asked, not a new one: carried from a signed-in app (2026-11-04), known on
   * this phone or browser, or said so by the server once its code was typed (2026-12-23).
   */
  samePin: boolean;
  /** 2026-12-23 — the email address typed is on an account that opens with a phone number: said at the number, which is asked instead. */
  emailHeld: boolean;
  /** The fleets this person signed up before, read after the PIN. Null until then. */
  fleetSignups: FleetSignupView[] | null;
  /** They have a sign-up already and chose to sign up another fleet. */
  fleetAnother: boolean;
  /** Papers that came back, being sent again for this fleet. */
  resendFor: string | null;
  /** 2026-12-25 — put back after the phone closed the page, and to sign in again first: the step they go on at. */
  resume: JoinResume | null;
  /** What the sign-up (or the papers sent again) came back as: the done screen. */
  fleetSignup: FleetSignupView | null;
  /** 2026-12-28 — the code of the business's invitation this fleet was signed up with, for its last screen to say who asked. */
  fleetInvitation: string | null;
  /** 2026-12-25 — a sign-up kept on this phone or computer with "Finish later" (joinMemory.ts): which kind, and until when. Read after the first paint. */
  later: { roleId: string; until: number; sells?: SellsWay } | null;
}

const INITIAL: HomeState = {
  screen: 'welcome',
  townSlug: null,
  helpPage: null,
  infoPage: null,
  directoryPage: null,
  agents: null,
  agentsBasis: null,
  agentsState: 'idle',
  agentsError: null,
  agentQuery: { specialism: '', place: '', country: '' },
  agentCountries: null,
  role: null,
  step: 'phone',
  form: { ...EMPTY_JOIN },
  issuedCode: null,
  points: [],
  pointsState: 'idle',
  countries: [],
  countriesState: 'idle',
  truckSubtypes: [],
  account: null,
  store: null,
  profile: null,
  profileHandle: null,
  profileState: 'idle',
  profileError: null,
  reputation: null,
  reputationState: 'idle',
  reputationError: null,
  error: null,
  busy: null,
  marketQuery: '',
  marketAt: null,
  marketPlace: null,
  marketAsked: null,
  marketReach: null, // the whole market, until the visitor narrows it
  market: [],
  marketState: 'idle',
  marketBasis: null,
  marketView: 'loads',
  series: null,
  seriesState: 'idle',
  person: null,
  shopSession: null,
  shopPapersSent: false,
  pinEmail: null,
  samePin: false,
  emailHeld: false,
  fleetSignups: null,
  fleetAnother: false,
  resendFor: null,
  resume: null,
  fleetSignup: null,
  fleetInvitation: null,
  later: null,
};

/** The steps of a sign-up, in its own order: with papers for a driver on a licence and for a shop. */
const stepsOf = (role: RoleSpec, form: Pick<JoinForm, 'licenceClasses'>): JoinStep[] => stepsFor(role.kind, driverSendsPapers(role.kind, form), role.id === 'pudo');

/** A sign-up kept with "Finish later", as the front page says it: what it is, and until when. */
const laterSaid = (kept: { roleId: string; at: number; form: Partial<JoinForm> }): NonNullable<HomeState['later']> => ({ roleId: kept.roleId, until: kept.at + JOIN_LATER_MS, ...(kept.form.sells ? { sells: kept.form.sells } : {}) });

/** A change to the state: the next state, or how to make it from the one before. */
type HomeUpdate = HomeState | ((s: HomeState) => HomeState);

/** Everything a fleet's sign-up holds, cleared whenever a join starts again. */
/** What is kept of the sign-up under way. Put back and not signed in yet, it is still at the step it was at, not at the PIN. */
function joinKept(s: HomeState) {
  const at = s.resume && (s.step === 'pin' || s.step === 'code' || s.step === 'phone') ? { step: s.resume.step, resendFor: s.resume.resendFor } : { step: s.step, resendFor: s.resendFor };
  return joinSnapshot({ screen: s.screen, roleId: s.role?.id, ...at, form: s.form, pinEmail: s.pinEmail, samePin: s.samePin, account: s.role?.id === 'pudo' && s.step === 'papers' ? s.account : null }, Date.now());
}

/** This page was opened from another page of ours (a link in the help, say), not by the phone's own start of the app. */
function openedFromHere(): boolean {
  const from = globalThis.document?.referrer;
  return Boolean(from) && from.startsWith(`${globalThis.location?.origin}/`);
}

/** 2026-12-25 — how long to wait before asking for the countries again, each time it could not be read: twice more. */
export const COUNTRIES_AGAIN_MS: readonly number[] = [1500, 4000];

const NO_FLEET = { fleetInvitation: null, person: null, pinEmail: null, emailHeld: false, fleetSignups: null, fleetAnother: false, resendFor: null, resume: null, fleetSignup: null } as const;

/**
 * The front door's state. No session, no phases, no toasts — every call is a public POST
 * and every failure renders inline next to the control that caused it.
 */
export function useHomeApp() {
  // A town page is an ADDRESS (`/towns/<slug>`), known before the first render — in the build and in the browser
  // alike — so the first frame is the town page and a prerendered one hydrates without a flash of the front door.
  const [state, setRaw] = useState<HomeState>(() => {
    const path = currentPath();
    const slug = townSlugFromPath(path);
    if (slug) return { ...INITIAL, screen: 'town', townSlug: slug };
    // The help is an address too: its pages are built into HTML, and the first frame must be that page.
    const helpPage = helpPageOf(path);
    if (helpPage) return { ...INITIAL, screen: 'help', helpPage };
    const directoryPage = directoryPageOf(path);
    if (directoryPage) return { ...INITIAL, screen: 'directory', directoryPage };
    if (INVITATION_PAGE.test(path)) return { ...INITIAL, screen: 'invitation' };
    if (ADVICE_PAGE.test(path)) return { ...INITIAL, screen: 'advice' };
    if (ORDER_PAGE.test(path)) return { ...INITIAL, screen: 'order' };
    if (SELLING_PAGE.test(path)) return { ...INITIAL, screen: 'selling' };
    const infoPage = infoPageOf(path);
    return infoPage ? { ...INITIAL, screen: 'info', infoPage } : INITIAL;
  });
  /** FB3b — which look owns the screen. A slow answer for "Nairobi" must not overwrite a fast one for
   *  "Kaapstad" typed after it; the market is read by someone trying several places in a row. */
  const marketEpoch = useRef(0);
  const seriesEpoch = useRef(0);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  });

  /*
   * 2026-12-10 — A SCREEN SLIDES IN, AND BACK RETURNS TO IT (the owner: the front page's native feel, part 2). A move to
   * another screen is made inside the browser's view transition (screenMotion.ts), a frame later than it is asked for; what
   * is set meanwhile — the answer to the call the move made, say — waits behind it in order, so a quick answer is never
   * overwritten by the move that asked for it. Until the page's own address has been read (a shared link opening a screen),
   * nothing slides: the first screen just appears.
   */
  const held = useRef<HomeUpdate[] | null>(null);
  const setState = useCallback((u: HomeUpdate) => {
    if (held.current) held.current.push(u);
    else setRaw(u);
  }, []);
  const opened = useRef(false);
  const [linksRead, setLinksRead] = useState(false);
  const drawnRef = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    const drawn = drawnRef.current;
    drawnRef.current = null;
    drawn?.();
  }, [state.screen]);
  const moveTo = useCallback(
    (u: HomeUpdate, way?: Way) => {
      const now = stateRef.current;
      const next = typeof u === 'function' ? u(now) : u;
      if (!opened.current || held.current || next.screen === now.screen) return setState(u);
      held.current = [u];
      changeScreen(
        () => {
          const queued = held.current ?? [];
          held.current = null;
          queued.forEach((q) => setRaw(q));
        },
        way ?? (next.screen === 'welcome' ? 'pop' : 'push'),
        () => new Promise<void>((done) => void (drawnRef.current = done)),
      );
    },
    [setState],
  );
  /** Where a sign-up was started from — the front page's tiles or the list of roles — so leaving it goes back there. */
  const joinFrom = useRef<Screen>('welcome');
  // 2026-11-01 — a shared link (/?invite=…): keep its token, for whichever app the newcomer signs up in.
  useEffect(() => {
    captureInvite();
  }, []);

  const loadPoints = useCallback(async () => {
    setState((s) => ({ ...s, pointsState: 'loading' }));
    const r = await fetchPoints();
    if (r.error) {
      setState((s) => ({ ...s, pointsState: 'error' }));
      return;
    }
    setState((s) => ({ ...s, points: r.data ?? [], pointsState: 'ready' }));
  }, []);

  /**
   * Load where the network operates, and preselect when there is only one answer.
   *
   * Preselecting matters: with a single country there is nothing to choose and the wizard shows no
   * control at all, so the form must already hold the country the sign-up will be made in — otherwise the
   * only deployment anybody has ever run would submit a blank one.
   */
  const loadCountries = useCallback(async () => {
    setState((s) => ({ ...s, countriesState: 'loading' }));
    // 2026-12-25 — asked again by itself before the screen says it could not: one answer lost on a phone's thin signal left the
    // sign-up with no country to pick and no way on (the owner's screenshot). Twice more, a little further apart each time.
    let r = await fetchCountries();
    for (const wait of COUNTRIES_AGAIN_MS) {
      if (!r.error) break;
      await new Promise((done) => setTimeout(done, wait));
      r = await fetchCountries();
    }
    if (r.error) {
      setState((s) => ({ ...s, countriesState: 'error' }));
      return;
    }
    const countries = r.data ?? [];
    setState((s) => ({
      ...s,
      countries,
      countriesState: 'ready',
      // Preselect only when there is genuinely one answer — counted over the countries somebody may
      // actually join in, not over the atlas, which is always long.
      form: s.form.country ? s.form : { ...s.form, country: onlyJoinable(countries) },
    }));
  }, []);

  // Back on the network with the countries still not read: asked again, nobody has to find a button for it.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const again = () => {
      if (stateRef.current.countriesState === 'error') void loadCountries();
    };
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, [loadCountries]);

  /**
   * The body types, fetched the first time somebody says they drive a truck.
   *
   * Not restated in the client: the catalogue has more than twenty entries and the hand-typed seven this
   * form shipped with included two that were not real keys, so it offered body types the server refuses.
   */
  const loadTruckSubtypes = useCallback(async () => {
    if (stateRef.current.truckSubtypes.length) return;
    const r = await fetchTruckSubtypes();
    if (r.error) return; // the field simply stays a plain list of nothing; the blocker still says one is needed
    setState((s) => ({ ...s, truckSubtypes: r.data ?? [] }));
  }, []);

  const go = useCallback(
    (screen: Screen) => {
      moveTo((s) => ({ ...s, screen, error: null }));
    },
    [moveTo],
  );

  /**
   * 2026-12-10 — "Check this copy" on a shared document's page: the check, with that copy's own fingerprint in it, so the
   * answer shows at once and nothing is typed. A page that knows no fingerprint opens the check empty, as before.
   */
  const checkCopy = useCallback(
    (sha256?: string) => {
      moveTo((s) => ({ ...s, screen: 'verify', verifyInitial: sha256, error: null }));
    },
    [moveTo],
  );

  /** The same move, coming back: the phone's Back, the top bar's arrow (homeNav.ts). The screen comes in from the left. */
  const goBack = useCallback(
    (screen: Screen) => {
      moveTo((s) => ({ ...s, screen, error: null }), 'pop');
    },
    [moveTo],
  );

  /**
   * A store's public page, by id.
   *
   * Reached from ?store=<id> — the widget chip's link, and anything else anybody wants to paste. No key
   * and no account: the page has to be readable by the shopper deciding whether to buy, which is the
   * whole point of measuring any of this.
   */
  const openStore = useCallback(async (vendorId: string) => {
    if (!vendorId) return;
    moveTo((s) => ({ ...s, screen: 'store', reputationState: 'loading', reputationError: null }));
    const r = await fetchStoreReputation(vendorId);
    if (r.error) {
      setState((s) => ({ ...s, reputationState: 'error', reputationError: r.error }));
      return;
    }
    setState((s) => ({ ...s, reputation: r.data, reputationState: 'ready', reputationError: null }));
  }, [moveTo]);

  /**
   * FINDING AN AGENT — the market dynamic §6a's page-per-participant could not supply on its own.
   *
   * A page closes the findability gap only for somebody who already has the handle. An importer looking
   * for an agent who clears vehicles at Mombasa has nowhere to start, and "ask around" is precisely the
   * out-of-band chasing this whole slice exists to end.
   *
   * It is still not a ranked directory: the answer is a list of PAGES, alphabetical, with every row
   * carrying what the agent SAYS beside what we have actually seen — so a claim with nothing behind it
   * and a claim with forty consignments behind it are visibly different things.
   */
  const agentAsk = useRef(0);
  const findAgentsBy = useCallback(async (q: AgentQuery) => {
    moveTo((s) => ({
      ...s,
      screen: 'agents',
      agentsState: 'loading',
      agentsError: null,
      agentQuery: { specialism: q.specialism ?? '', place: q.place ?? '', ...(q.placeId ? { placeId: q.placeId } : {}), country: q.country ?? '' },
    }));
    const asked = agentAsk.current + 1;
    agentAsk.current = asked;
    const r = await findAgents(q);
    // 2026-12-09 — the results follow each choice as it is made, so an older answer arriving late never overwrites a newer one.
    if (asked !== agentAsk.current) return;
    if (r.error) {
      setState((s) => ({ ...s, agentsState: 'error', agentsError: refusalSentence(r.error) }));
      return;
    }
    const everyone = !q.specialism && !q.place?.trim() && !q.country?.trim();
    setState((s) => ({ ...s, agents: r.data.items, agentsElsewhere: r.data.elsewhere ?? [], agentsBasis: r.data.basis, agentsState: 'ready', agentsError: null, ...(everyone ? { agentCountries: countriesOf(r.data.items) } : {}) }));
  }, [moveTo]);

  /**
   * 2026-12-09 — WHERE AGENTS ARE REGISTERED, for the finder's country sheet to list first. Read once, from the unfiltered
   * finder (an unfiltered search fills it on its own); a failed read leaves every country in one alphabetical list.
   */
  const loadAgentCountries = useCallback(async () => {
    if (stateRef.current.agentCountries) return;
    const r = await findAgents({});
    if (r.error) return;
    setState((s) => ({ ...s, agentCountries: countriesOf(r.data.items) }));
  }, []);

  /**
   * A participant's public page, by handle.
   *
   * The directory, and deliberately not a list: a ranked list of clearing agents would impose an ordering
   * on people whether or not anything went wrong, and while the network is the party appointing them,
   * publishing that ordering is self-dealing. A page per participant carries the same facts and
   * manufactures no loser out of relative position.
   */
  const openProfile = useCallback(async (handle: string) => {
    if (!handle) return;
    moveTo((s) => ({ ...s, screen: 'profile', profileHandle: handle.replace(/^@/, ''), profileState: 'loading', profileError: null }));
    const r = await fetchProfile(handle);
    if (r.error) {
      setState((s) => ({ ...s, profileState: 'error', profileError: r.error }));
      return;
    }
    setState((s) => ({ ...s, profile: r.data, profileState: 'ready', profileError: null }));
  }, [moveTo]);

  /**
   * `/@handle` — read from the PATH, and deliberately NOT stripped afterwards.
   *
   * The store deep link below is a query param that gets cleaned away, because a refresh should not
   * re-jump somebody onto a page they navigated off. A handle is the opposite: `/@fedex` is the canonical
   * address of that participant, so it belongs in the bar where it can be copied, shared and bookmarked.
   * Taking it out would break the one thing the address shape exists for.
   *
   * The host serves this app's index.html for it: the Caddyfile's last rule answers any path that is no file with
   * /index.html (and the dev server falls through the same way); home-nav.test.ts reads that rule.
   *
   * 2026-12-10 — in a language too (the coordinator's round 9): `/sw/@fedex` is the same page in Kiswahili. main.tsx takes the
   * language from the path; the handle is read from what follows it. Only the site's own languages (sitePaths.ts).
   */
  useEffect(() => {
    const path = splitLocale(globalThis.location?.pathname ?? '').rest;
    const handle = /^\/@([A-Za-z0-9][A-Za-z0-9-]*)\/?$/.exec(path)?.[1];
    if (handle) void openProfile(handle);
  }, [openProfile]);

  /**
   * ?note=<fingerprint> — the address printed on the consignment note and in every export bundle.
   *
   * Somebody holding a paper copy types the address and lands on the answer, rather than on a front door
   * that asks them to join a logistics network to find out whether a document is genuine. Kept in the
   * URL deliberately, unlike the store deep link: this one is worth sharing and worth refreshing.
   */
  useEffect(() => {
    const note = new URLSearchParams(globalThis.location?.search ?? '').get('note');
    if (note) setState((s) => ({ ...s, screen: 'verify', verifyInitial: note }));
  }, []);

  /**
   * #doc=<key> — the button in an email: a consignment note, for whoever holds the link, with nobody signed in.
   *
   * After the `#`, so that no server ever saw it. Read once and TAKEN OUT OF THE ADDRESS, unlike the fingerprint
   * above: this one opens a document, and an address bar is photographed, bookmarked and synced to other devices.
   * The key lives in this page's memory from here; a refresh sends somebody back to the email, which still has it.
   */
  useEffect(() => {
    const key = readLinkKey(globalThis.location?.hash);
    if (key === undefined) return;
    try {
      history.replaceState(null, '', `${location.pathname}${location.search}`);
    } catch {
      /* a browser that refuses the rewrite still shows the document */
    }
    setState((s) => ({ ...s, screen: 'document', docKey: key }));
  }, []);

  /**
   * #report=<key> — a damage claim report, for whoever the claimant handed the link to, with nobody signed in. Read
   * once and taken out of the address, exactly as a note's key is, and for the same reason.
   */
  useEffect(() => {
    const key = readReportKey(globalThis.location?.hash);
    if (key === undefined) return;
    try {
      history.replaceState(null, '', `${location.pathname}${location.search}`);
    } catch {
      /* a browser that refuses the rewrite still shows the report */
    }
    setState((s) => ({ ...s, screen: 'report', reportKey: key }));
  }, []);

  /**
   * #link=<key> — the button in a "Yes, it is me" email (2026-11-03). Read once and taken out of the address, as a note's
   * key is: it links an account to the address, and an address bar is photographed, bookmarked and synced.
   */
  useEffect(() => {
    const token = readEmailLink(globalThis.location?.hash);
    if (token === undefined) return;
    try {
      history.replaceState(null, '', `${location.pathname}${location.search}`);
    } catch {
      /* a browser that refuses the rewrite still asks */
    }
    setState((s) => ({ ...s, screen: 'link', linkToken: token }));
  }, []);

  /*
   * A SIGN-UP PUT BACK WHERE IT WAS (the owner, 2026-11-01: "when I have to switch apps, from chrome on mobile to mail, to
   * fetch the security code … the sbg page is refreshed"). A phone's browser loads a page again that it dropped in the
   * background; read before the address is stripped of a link, so a link to a NEW sign-up wins over an old one. Kept as
   * it goes, by the effect after it (joinMemory.ts: never the PIN, a password or a code).
   *
   * 2026-12-25 — a link to the SAME kind of sign-up goes on with the one under way: whoever came from the Fleet app and lost
   * the page to the phone taps "Sign up" there once more, and it was begun again over what they had filled in. A link that
   * brings something of its own (an invitation's place, a signed-in app's details) still starts anew.
   */
  const putBackRef = useRef(false);
  const joinKeptRef = useRef(false);
  const stepsRef = useRef(stepCounter());
  useEffect(() => {
    joinKeptRef.current = true;
    const search = globalThis.location?.search ?? '';
    const link = readDeepLink(search);
    const again = link && 'join' in link && !link.near && !link.place && !link.invite && !link.country && !link.byEmail && !readCarry(globalThis.location?.hash) ? link.join : null;
    if ((link && !again) || new URLSearchParams(search).get('store') || stateRef.current.screen !== 'welcome') return;
    // This tab's own copy; or, an app the phone closed and started afresh, the phone's — not for a tab opened from a page of ours,
    // which may stand beside the sign-up itself.
    const own = readJoinMemory();
    const saved = own ?? (openedFromHere() && !again ? null : readJoinAway(Date.now()));
    if (again && saved?.roleId !== again) return;
    if (saved && !own) dropJoinAway();
    const back = joinRestored(saved, (id) => roleFor(id, saved?.form.sells)?.kind ?? null, Date.now());
    const role = back ? roleFor(back.roleId, back.form.sells) : undefined;
    if (!back || !role) return;
    putBackRef.current = true;
    // The steps up to where they were had been counted before the page went (joinSteps.ts).
    if (saved) stepsRef.current.resumed(role.id, saved.step, stepsOf(role, { ...EMPTY_JOIN, ...back.form }));
    if (saved && !notBegun(saved.step)) visitWentOn();
    // 2026-12-23 — signed up with an email address, and further than the password: this browser knows the address, so that password is asked.
    const known = Boolean(back.form.byEmail) && emailKnownHere(role, back.form.email ?? '');
    const step = known && back.step === 'code' ? 'pin' : back.step;
    setState((st) => ({ ...st, screen: 'join', role, step, form: { ...EMPTY_JOIN, ...back.form }, ...NO_FLEET, pinEmail: back.pinEmail, samePin: back.samePin || known, resume: back.resume, account: back.made, shopSession: null, shopPapersSent: false, issuedCode: null, error: null }));
    void loadPoints();
    void loadCountries();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!joinKeptRef.current) return;
    writeJoinMemory(joinKept(state));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.screen, state.role, state.step, state.form, state.pinEmail, state.samePin, state.resendFor, state.resume]);
  // 2026-12-25 — off to the camera, the gallery or the mail: the half hour counts from here, not from the last letter typed.
  useEffect(() => {
    const doc = globalThis.document;
    if (!doc?.addEventListener) return undefined;
    const gone = () => {
      const kept = doc.visibilityState === 'hidden' && joinKeptRef.current ? joinKept(stateRef.current) : null;
      if (kept) writeJoinMemory(kept);
    };
    doc.addEventListener('visibilitychange', gone);
    return () => doc.removeEventListener('visibilitychange', gone);
  }, []);

  /*
   * 2026-12-25 — EACH STEP OF A SIGN-UP, COUNTED ONCE (joinSteps.ts): which kind of account, which step, the country if one is
   * chosen, and the step they went on from. A count on the server; nothing of the person, and nothing kept here for it.
   */
  const inJoinRef = useRef(false);
  useEffect(() => {
    if (state.screen !== 'join' || !state.role) {
      if (inJoinRef.current) stepsRef.current.left();
      inJoinRef.current = false;
      return;
    }
    inJoinRef.current = true;
    // 2026-12-30 — "How do you sell?" is asked before a store's first step: the server counts no such step (joinSteps.ts), and nothing is begun by reading it.
    if (state.step === 'how') return;
    const body = stepsRef.current.seen({ roleId: state.role.id, step: state.step, country: stateRef.current.form.country, steps: stepsOf(state.role, stateRef.current.form) });
    if (body) void countJoinStep(body).catch(() => undefined);
    // 2026-12-28 — and how far this visit to the site came (shared/visits.ts): begun once a number or an address was given. Papers sent again are no sign-up.
    if (state.step === 'done') {
      if (!stateRef.current.resendFor) visitFinished(state.role.id);
    } else if (state.step !== 'phone') visitBegan(state.role.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.screen, state.role, state.step]);

  /*
   * 2026-12-25 — FINISH LATER (joinMemory.ts). Read after the first paint — the front page is drawn ahead of time, and what a
   * browser keeps is no part of that drawing — and a copy past its seven days is removed there and then. Gone once the sign-up
   * of that kind is made.
   */
  useEffect(() => {
    const kept = laterKept(readJoinLater(), (id) => Boolean(roleById(id)), Date.now());
    if (kept) setState((s) => ({ ...s, later: laterSaid(kept) }));
    else writeJoinLater(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (state.screen !== 'join' || state.step !== 'done' || !state.later || state.later.roleId !== state.role?.id) return;
    writeJoinLater(null);
    setState((s) => ({ ...s, later: null }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.screen, state.step, state.later, state.role]);

  /*
   * `/?join=driver`, `/?go=market` — every card on the front page is a real address (shareable, opens in a new tab,
   * followable by a search engine). Read once and stripped, like the store link: a refresh must not re-run a join.
   */
  useEffect(() => {
    // 2026-11-04 — a sign-up started from a signed-in app: its details, taken once and laid in (the address cleaned of it).
    const carry = readCarry(globalThis.location?.hash);
    if (carry) {
      try {
        history.replaceState(null, '', `${location.pathname}${location.search}`);
      } catch {
        /* a browser that refuses the rewrite still fills the form */
      }
      void takeCarry(carry).then((r) => {
        const carried = r.data;
        if (!carried) {
          setState((s) => (s.screen === 'join' ? { ...s, error: r.error } : s));
          return;
        }
        carriedRef.current = carried;
        setState((s) => (s.screen === 'join' && s.role ? { ...s, form: carriedForm(s.form, carried), step: carriedStep(s.role.kind, s.step, carried, s.role.id === 'pudo'), samePin: Boolean(carried.hasPin) } : { ...s, samePin: Boolean(carried.hasPin) }));
      });
    }
    const link = readDeepLink(globalThis.location?.search ?? '');
    if (!link) return;
    try {
      const url = new URL(location.href);
      url.searchParams.delete('join');
      url.searchParams.delete('go');
      url.searchParams.delete('near');
      url.searchParams.delete('place');
      url.searchParams.delete('row');
      if ('join' in link) ['country', 'by'].forEach((k) => url.searchParams.delete(k));
      if ('go' in link) SCREEN_WORDS.forEach((k) => url.searchParams.delete(k));
      history.replaceState(null, '', url.toString());
    } catch {
      /* a browser that refuses the rewrite still lands on the right screen */
    }
    if ('join' in link) {
      if (!putBackRef.current) startJoin(link.join);
      // 2026-11-12 — the place a hub is wanted, from an invitation: its pin, and its town as the area (the joiner can change both).
      if (link.near || link.place || link.invite) setState((s) => ({ ...s, form: { ...s.form, ...(link.near ? { location: link.near } : {}), ...(link.place ? { zone: link.place } : {}), ...(link.invite ? { inviteCode: link.invite } : {}) } }));
      // 2026-12-30 — and what the Fleet app knows of a fleet whose papers are still to come: not chosen twice.
      if (link.country || link.byEmail) setState((s) => ({ ...s, form: { ...s.form, ...(link.country ? { country: link.country } : {}), ...(link.byEmail ? { byEmail: true } : {}) } }));
    } else if (link.go === 'agents' && (link.country || link.specialism || link.where)) {
      // 2026-12-09 — opened on a country: the finder starts there (one tap on "Any country" widens it).
      // 2026-12-10 — and on what needs clearing and where, as its address kept them (a reload, a link passed on).
      const asked = { specialism: link.specialism ?? '', place: link.where ?? '', ...(link.where && link.spot ? { placeId: link.spot } : {}), country: link.country ?? '' };
      setState((s) => ({ ...s, screen: 'agents', error: null, agentQuery: asked }));
    } else if (link.go === 'market' && (link.where || link.reach || link.view)) {
      // 2026-12-10 — the market as its address kept it: the place looked up again, over the reach it was read at, in the half shown.
      const reach = link.reach ?? null;
      setState((s) => ({ ...s, screen: 'market', error: null, marketQuery: link.where ?? '', marketReach: reach, marketView: link.view ?? 'loads' }));
      // 2026-12-10 — with the point it was found at (round 9), read there at once: the name is not looked up again, so a name
      // that has come to mean somewhere else since cannot move the answer. Without one, looked up as before.
      if (link.where && link.at) {
        const where = link.where;
        setState((s) => ({ ...s, marketAsked: where }));
        void readMarket(link.at, reach);
      } else if (link.where) void lookUpMarket({ where: link.where, reach });
    } else go(link.go);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The deep link, read once and stripped as it is used — a refresh should not re-jump somebody onto a
  // store page they have already read and navigated away from.
  useEffect(() => {
    const id = new URLSearchParams(globalThis.location?.search ?? '').get('store');
    if (!id) return;
    try {
      const url = new URL(location.href);
      url.searchParams.delete('store');
      history.replaceState(null, '', url.toString());
    } catch {
      /* a browser that refuses the rewrite still lands on the right screen */
    }
    void openStore(id);
  }, [openStore]);

  // 2026-12-10 — every address above read (they run in the order written): from here a move to another screen slides in,
  // and is a step the phone's Back returns from (homeNav.ts). A shared link's screen was the first, with the front page under it.
  useEffect(() => {
    opened.current = true;
    setLinksRead(true);
  }, []);

  // 2026-12-10 — the address says what is shown (homeNav.ts screenAddress). Back on the front page it is the front page's again:
  // a page's handle (/@name), a note's fingerprint (?note=) or the finder's choices left in the bar would open that screen over
  // the front page on a reload, or in a link passed on. The finder and the market keep theirs while they are shown — the finder
  // with what it was asked — so a reload or a link passed on opens them again, with the front page under them for Back.
  // 2026-12-10 — and a participant's page its own address (/@handle) while it is open; the page's own path (a language's, /sw/)
  // is kept aside meanwhile, so Back from the page to the finder puts it back.
  // 2026-12-10 — opened at a page's handle, the front page's path is the one in the handle's language (/sw/@name → /sw/).
  const homePath = useRef<string | null>(null);
  const shown = { screen: state.screen, agentQuery: state.agentQuery, profileHandle: state.profileHandle, market: { where: state.marketAt ? state.marketAsked : null, at: state.marketAt, reach: state.marketReach, view: state.marketView } };
  useEffect(() => {
    if (!linksRead || typeof location === 'undefined') return;
    if (!isHandlePath(location.pathname)) homePath.current = location.pathname;
    const want = screenAddress(shown, { path: location.pathname, search: location.search, hash: location.hash, ...(homePath.current ? { home: homePath.current } : {}) });
    if (!want) return;
    try {
      history.replaceState(history.state, '', want);
    } catch {
      /* a browser that refuses the rewrite still shows the screen */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linksRead, state.screen, state.agentQuery, state.profileHandle, state.marketAt, state.marketAsked, state.marketReach, state.marketView]);

  // 2026-11-04 — what a signed-in app carried to this sign-up (shared/account/carry.ts), once taken.
  const carriedRef = useRef<Carried | null>(null);
  const startJoin = useCallback(
    (roleId: string) => {
      const role = roleById(roleId);
      if (!role) return;
      const carried = carriedRef.current;
      if (stateRef.current.screen !== 'join') joinFrom.current = stateRef.current.screen === 'roles' ? 'roles' : 'welcome';
      moveTo((s) => ({
        ...s,
        screen: 'join',
        role,
        step: carried ? carriedStep(role.kind, firstStep(role), carried, role.id === 'pudo') : firstStep(role),
        form: carried ? carriedForm({ ...EMPTY_JOIN }, carried) : { ...EMPTY_JOIN },
        ...NO_FLEET,
        samePin: Boolean(carried?.hasPin),
        issuedCode: null,
        account: null,
        store: null,
        error: null,
      }));
      if (stateRef.current.pointsState !== 'ready') void loadPoints();
      if (stateRef.current.countriesState !== 'ready') void loadCountries();
      else setState((s) => (s.form.country ? s : { ...s, form: { ...s.form, country: onlyJoinable(stateRef.current.countries) } }));
    },
    [loadPoints, loadCountries, moveTo],
  );

  /**
   * 2026-12-30 — "HOW DO YOU SELL?", answered: in chats goes the way a driver goes, with a number, a PIN and the name their buyers know; in a
   * web shop goes as it always did. What was typed stays, for somebody who went back and chose the other.
   */
  const sellIn = useCallback((sells: SellsWay) => {
    setState((s) => {
      const role = s.role ? roleFor(s.role.id, sells) : undefined;
      if (!role) return s;
      const carried = carriedRef.current;
      return { ...s, role, form: { ...s.form, sells, code: '', pin: '' }, step: carried ? carriedStep(role.kind, 'phone', carried) : 'phone', person: null, pinEmail: null, samePin: Boolean(carried?.hasPin), issuedCode: null, error: null };
    });
  }, []);

  const setForm = useCallback(
    (p: Partial<JoinForm>) => {
      setState((s) => ({ ...s, form: { ...s.form, ...p } }));
      // The moment a truck is in play, the body types are needed — and a truck is not registrable without
      // one, so fetching them late would leave somebody looking at an empty required field.
      if (p.vehicleClass === 'truck' || p.licenceClasses?.includes('truck')) void loadTruckSubtypes();
    },
    [loadTruckSubtypes],
  );

  // 2026-12-10 — leaving the sign-up goes back where it was started: the front page's tiles, or the list of roles.
  const back = useCallback(() => {
    const out = joinFrom.current;
    moveTo((s) => {
      if (!s.role) return { ...s, screen: out };
      // 2026-12-30 — a store's number is behind its first question: how it sells.
      if (s.step === 'phone' && firstStep(s.role) === 'how') return { ...s, step: 'how', error: null };
      if (notBegun(s.step)) return { ...s, screen: out, error: null };
      // A fleet's person is signed in by now: back from the papers sent again is back to their list, and back from
      // the first form is out of the join — never into a PIN step whose code has been spent.
      if (s.role.kind === 'fleet' && s.person) {
        if (s.resendFor) return { ...s, resendFor: null, step: 'about', error: null };
        if (s.step === 'about') return s.fleetAnother && s.fleetSignups?.length ? { ...s, fleetAnother: false, error: null } : { ...s, screen: out, error: null };
      }
      // A shop's account is made by now: its papers step goes forward, to done, never back into a sign-up already sent.
      if (s.role.id === 'pudo' && s.step === 'papers') return s;
      const prev = prevStep(s.role.kind, s.step, driverSendsPapers(s.role.kind, s.form), s.role.id === 'pudo');
      // Somebody who signs in with the PIN they have was sent no code, or has spent it: back is to the number.
      return { ...s, step: prev === 'code' && s.samePin ? 'phone' : prev, error: null };
    }, 'pop');
  }, [moveTo]);

  /**
   * 2026-12-25 — FINISH LATER: what was typed is kept on this phone or computer for seven days (never the PIN, a password, a code,
   * the ID number or a photograph), and the sign-up is left for the page it was started from, which now says so.
   */
  const finishLater = useCallback(() => {
    const now = stateRef.current;
    const kept = laterSnapshot({ roleId: now.role?.id, step: now.step, form: now.form }, Date.now());
    if (!kept) return;
    writeJoinLater(kept);
    const out = joinFrom.current;
    moveTo((s) => ({ ...s, screen: out, form: { ...EMPTY_JOIN }, ...NO_FLEET, samePin: false, issuedCode: null, error: null, later: laterSaid(kept) }), 'pop');
  }, [moveTo]);

  /** Go on with the sign-up kept: from its first step — the number or address is confirmed again — with the rest filled in. */
  const goOnLater = useCallback(() => {
    const kept = laterKept(readJoinLater(), (id) => Boolean(roleById(id)), Date.now());
    const role = kept ? roleFor(kept.roleId, kept.form.sells) : undefined;
    if (!kept || !role) {
      writeJoinLater(null);
      setState((s) => ({ ...s, later: null }));
      return;
    }
    // The steps up to where they stopped were counted then: going on is not a second sign-up given up (joinSteps.ts).
    stepsRef.current.resumed(role.id, kept.step, stepsOf(role, { ...EMPTY_JOIN, ...kept.form }));
    if (!notBegun(kept.step)) visitWentOn();
    joinFrom.current = 'welcome';
    moveTo((s) => ({ ...s, screen: 'join', role, step: 'phone', form: { ...EMPTY_JOIN, ...kept.form }, ...NO_FLEET, samePin: false, issuedCode: null, account: null, store: null, error: null }));
    if (stateRef.current.pointsState !== 'ready') void loadPoints();
    if (stateRef.current.countriesState !== 'ready') void loadCountries();
  }, [loadPoints, loadCountries, moveTo]);

  /** Remove what "Finish later" kept, there and then. */
  const dropLater = useCallback(() => {
    writeJoinLater(null);
    setState((s) => ({ ...s, later: null }));
  }, []);

  /** Back to one step to put a detail right — the duplicate note's 'check what you typed'. Everything typed is kept. */
  const revisit = useCallback((step: JoinStep) => {
    setState((s) => ({ ...s, step, error: null }));
  }, []);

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

  /**
   * 2026-12-23 — THE OTHER WAY TO SIGN A FLEET UP: with an email address and a password, or with a number and a PIN. What was refused, sent or
   * typed for the one goes; the address and the number typed stay, for somebody who changes their mind.
   */
  const signUpBy = useCallback((way: 'email' | 'phone') => {
    setState((s) => ({ ...s, error: null, samePin: false, emailHeld: false, pinEmail: null, issuedCode: null, step: 'phone', form: { ...s.form, byEmail: way === 'email', code: '', pin: '', password: '' } }));
  }, []);

  /** The code to the inbox, sent; or why it was not. */
  const sendEmailCode = useCallback(async () => {
    const email = stateRef.current.form.email.trim();
    const r = await requestEmailCode(email);
    if (r.error) {
      setState((s) => ({ ...s, error: r.error }));
      return;
    }
    // For "Forgot your password?" two steps on: the same code, while it is good.
    rememberSent(email);
    const code = r.data?.code ?? null;
    setState((s) => ({ ...s, issuedCode: code, step: 'code', form: { ...s.form, code: code ?? '' }, error: null }));
  }, []);

  /** Step 1 → 2: ask the backend to send (and, in the sandbox, echo) the code. */
  const sendCode = useCallback(async (via?: CodeWay) => {
    const { role, form } = stateRef.current;
    if (!role || stepBlocker(role, 'phone', form, t)) return;
    if (form.byEmail) {
      // A phone or browser that signs in with this address already: its password, and no code.
      // Asked for again from the code's own step, it is sent: there the server has just said it does not know this browser.
      if (stateRef.current.step !== 'code' && emailKnownHere(role, form.email)) {
        setState((s) => ({ ...s, error: null, samePin: true, form: { ...s.form, password: '' }, step: nextStep(role.kind, 'code') }));
        return;
      }
      await run('code', async () => {
        setState((s) => ({ ...s, samePin: false }));
        await sendEmailCode();
      });
      return;
    }
    // 2026-12-23 — a driver's or a fleet's number this phone or browser already signed in with: their PIN is asked, and no code sent.
    if (numberKnownHere(role, form.phone)) {
      setState((s) => ({ ...s, error: null, samePin: true, pinEmail: null, person: null, form: { ...s.form, pin: '' }, step: nextStep(role.kind, 'code') }));
      return;
    }
    await run('code', async () => {
      const r = await requestCode(normalizePhone(form.phone), via);
      if (r.error) {
        setState((s) => ({ ...s, error: r.error }));
        return;
      }
      const code = r.data?.code ?? r.data?.otp ?? r.data?.verificationCode ?? null;
      if (via) rememberWay(via);
      setState((s) => ({ ...s, issuedCode: code, samePin: false, emailHeld: false, person: null, step: 'code', form: { ...s.form, code: code ?? '' }, codeSentAt: Date.now(), codeVia: via ?? 'sms' }));
    });
  }, [run, sendEmailCode]);

  /** 2026-11-17 — step 1 → 3: the number confirmed by Truecaller instead of a code, so the code step is passed. */
  const phoneConfirmed = useCallback(() => {
    const { role, form } = stateRef.current;
    if (!role || stepBlocker(role, 'phone', form, t)) return;
    setState((s) => ({ ...s, error: null, samePin: false, person: null, step: nextStep(role.kind, 'code') }));
  }, []);

  /** Step 2 → 3: the backend marks the number verified, which signup then requires. */
  const confirmCode = useCallback(async () => {
    const { role, form } = stateRef.current;
    if (!role || stepBlocker(role, 'code', form, t)) return;
    await run('verify', async () => {
      if (form.byEmail) {
        const r = await verifyEmailCode(form.email.trim(), form.code.trim());
        if (r.error) {
          setState((s) => ({ ...s, error: r.error }));
          return;
        }
        // The address is on an account that opens with a phone number: that number is asked for, for the account is theirs already.
        if (r.data?.account === 'phone') setState((s) => ({ ...s, error: null, emailHeld: true, samePin: false, issuedCode: null, step: 'phone', form: { ...s.form, byEmail: false, code: '' } }));
        else setState((s) => ({ ...s, error: null, samePin: r.data?.account === 'password', step: nextStep(role.kind, 'code') }));
        return;
      }
      const r = await verifyCode(normalizePhone(form.phone), form.code.trim());
      if (r.error) {
        setState((s) => ({ ...s, error: r.error }));
        return;
      }
      // A fleet's person chooses their PIN next — or types the one the number has already; everybody else goes on to say who they are.
      setState((s) => ({ ...s, samePin: Boolean(r.data?.hasPin), step: nextStep(role.kind, 'code') }));
    });
  }, [run]);

  /** The driver, made under the person's sign-in. The Driver app on this browser then opens with the phone and PIN. */
  const makeDriver = useCallback(async (person: PersonSession) => {
    const { role, form } = stateRef.current;
    if (!role) return;
    const r = await signUpDriver(person, { phone: normalizePhone(form.phone), profile: (signupBody(role, form, deviceMarker()) as { profile: unknown }).profile, ...(form.agreement ? { agreement: form.agreement } : {}) });
    if (r.error || !r.data) {
      setState((s) => ({ ...s, error: r.error }));
      return;
    }
    const made = r.data;
    handOff('driver', made.did, '');
    setState((s) => ({ ...s, account: { role: 'driver', did: made.did, entityStatus: made.entityStatus }, step: 'done', error: null }));
  }, []);

  /**
   * 2026-12-30 — somebody who sells in chats, made the same way. A number that is a web shop's, or whose check is gone, is put right where
   * it is typed: back to it, with why — and signed in as nobody, for the next number is another person's.
   */
  const makeSeller = useCallback(async (person: PersonSession) => {
    const { form } = stateRef.current;
    const body = sellerSignupBody(form);
    const r = await signUpSeller(person, body);
    if (r.error || !r.data) {
      const atTheNumber = r.error?.code === 'PHONE_NOT_VERIFIED' || (r.error?.code === 'DUPLICATE' && r.error.params?.field === 'phone');
      setState((s) => ({ ...s, error: r.error, ...(atTheNumber ? { step: 'phone' as JoinStep, person: null, samePin: false } : {}) }));
      return;
    }
    handOffSeller({ did: r.data.did, vendorId: r.data.vendorId, phone: body.phone });
    setState((s) => ({ ...s, step: 'done', error: null }));
  }, []);

  /**
   * THE PERSON SIGNS IN: the PIN their app opens with — and, the first time, a recovery email behind it. A fleet's
   * person does it before the papers (they are uploaded under this sign-in), and then the fleets they signed up before
   * are read, so somebody coming back is shown those. A driver and a seller in chats do it last, and are made under it.
   */
  const choosePin = useCallback(async (now?: { phone: string; pin: string } | { email: string; password: string }) => {
    const { role, pinEmail, person: signedIn, samePin } = stateRef.current;
    // `now`: a new PIN or password just chosen under "Forgot your …?", not on this page's form until it is drawn again.
    const form = now ? { ...stateRef.current.form, ...now } : stateRef.current.form;
    if (!role || stepBlocker(role, 'pin', form, t, undefined, samePin)) return;
    if (now) setState((s) => ({ ...s, form: { ...s.form, ...now } }));
    if (pinEmail && (!form.recoveryEmail.includes('@') || !/^\d{6}$/.test(form.recoveryCode))) return;
    await run('pin', async () => {
      // A driver whose details were refused (already registered) puts them right and comes back here signed in: the
      // code is spent, so the driver is made again under the sign-in they already have.
      if (madeAtThePin(role) && signedIn) {
        if (role.kind === 'seller') return makeSeller(signedIn);
        // On a motorcycle or larger the photographs come first; the driver is made with them.
        if (driverSendsPapers(role.kind, form)) setState((s) => ({ ...s, step: 'papers', error: null }));
        else await makeDriver(signedIn);
        return;
      }
      if (form.byEmail) {
        const email = form.email.trim();
        // The password they have, where this browser knows the address; else it goes with the code they typed, and this browser is known after.
        let r = samePin && emailKnownHere(role, email) ? await openWithEmail(email, form.password) : null;
        if (!r || isNewDevice(r.error)) r = codeLooksValid(form.code) ? await enrollByEmail(email, form.code.trim(), form.password, form.agreement, form.country) : null;
        // A browser the address was forgotten on, and no code typed: it is sent, and asked for first.
        if (!r) return sendEmailCode();
        if (r.error || !r.data) {
          const again = r.error?.code === 'OTP_INVALID' || r.error?.code === 'OTP_LOCKED';
          setState((s) => ({ ...s, error: r.error, ...(again ? { step: 'code' as JoinStep, form: { ...s.form, code: '' } } : {}) }));
          return;
        }
        const person = r.data;
        const mine = await mySignups(person);
        // The address they sign in with is where the company is written to, until they type another.
        setState((s) => ({ ...s, person, fleetSignups: mine.data?.items ?? [], ...fleetLanding(s.resume, mine.data?.items ?? [], s.form.displayName), resume: null, form: { ...s.form, code: '', contactEmail: s.form.contactEmail || email }, error: null }));
        return;
      }
      const phone = normalizePhone(form.phone);
      const r = samePin
        ? await openWithPin(phone, form.pin)
        : await enrollPerson(phone, form.pin, pinEmail ? { email: form.recoveryEmail.trim(), code: form.recoveryCode } : undefined, form.agreement);
      if (r.error || !r.data) {
        const field = (r.error?.params as { field?: string } | undefined)?.field;
        // Not an error: the server wants a recovery email behind a first PIN, or the account's own on a new device.
        if (!pinEmail && field === 'email') {
          setState((s) => ({ ...s, pinEmail: isPinReset(r.error) ? 'reset' : 'first', error: null }));
          return;
        }
        // The check of the number is spent or gone: back to it.
        const reverify = r.error?.code === 'PHONE_NOT_VERIFIED';
        setState((s) => ({ ...s, error: r.error, ...(reverify ? { step: 'phone' as JoinStep } : {}) }));
        return;
      }
      const person = r.data;
      if (role.kind === 'seller') {
        setState((s) => ({ ...s, person, pinEmail: null, error: null }));
        await makeSeller(person);
        return;
      }
      if (role.kind === 'driver') {
        // On a motorcycle or larger: signed in now, so the ID and licence are photographed under this sign-in, and the
        // driver is made with them on the next step (the owner, 2026-10-30). A bicycle rider is made at once.
        if (driverSendsPapers(role.kind, form)) {
          setState((s) => ({ ...s, person, pinEmail: null, resume: null, step: 'papers', error: null }));
          return;
        }
        setState((s) => ({ ...s, person, pinEmail: null, error: null }));
        await makeDriver(person);
        return;
      }
      const mine = await mySignups(person);
      // Put back after the phone closed the page: on at the step they were at, with what they had filled in (joinMemory.ts).
      setState((s) => ({ ...s, person, pinEmail: null, fleetSignups: mine.data?.items ?? [], ...fleetLanding(s.resume, mine.data?.items ?? [], s.form.displayName), resume: null, error: null }));
    });
  }, [run, makeDriver, makeSeller, sendEmailCode]);

  /** A driver's ID card or licence, photographed and uploaded as the person. */
  const uploadDriverPaper = useCallback(async (kind: string, file: File): Promise<Uploaded> => {
    const person = stateRef.current.person;
    return person ? uploadPaper(person, kind, file) : { failed: t('upload.failed') };
  }, []);
  /** 2026-12-25 — one of a fleet's four, a photo or a PDF, uploaded as the person. */
  const uploadFleetPaper = useCallback(async (kind: (typeof FLEET_PAPERS)[number][1], file: File): Promise<Uploaded> => {
    const person = stateRef.current.person;
    return person ? uploadCompanyPaper(person, kind, file) : { failed: t('upload.failed') };
  }, []);

  /** A driver on a motorcycle or larger: the sign-up, with the photographs of their ID and licence taken on the papers step. */
  /** 2026-11-03 — one of a shop's papers, a photo or a PDF, uploaded with its own sign-in. */
  const uploadShopPaper = useCallback(async (kind: 'kyc_id' | 'kyc_licence' | 'shop', file: File): Promise<Uploaded> => {
    const session = stateRef.current.shopSession;
    if (!session) return { failed: t('upload.failed') };
    // 2026-11-04 — the shop's front by the same door as its papers: a photo taken or chosen, or a PDF.
    return uploadCompanyPaper(session, kind, file);
  }, []);

  /** The shop's papers to staff — or, skipped, the done screen saying the shop waits for them. */
  const sendShopPapers = useCallback(async (skip = false) => {
    const { role, form, shopSession, account } = stateRef.current;
    if (!role || !account) return;
    if (skip || !shopSession) {
      setState((s) => ({ ...s, shopPapersSent: false, step: 'done', error: null }));
      return;
    }
    if (stepBlocker(role, 'papers', form, t)) return;
    await run('submit', async () => {
      const r = await sendShopPapersApi(shopSession, account.did, { idCopyRef: form.shopPapers.idCopyRef, tradingLicenceRef: form.shopPapers.tradingLicenceRef, shopPhotoRefs: [form.shopPapers.shopPhotoRef] });
      if (r.error) return setState((s) => ({ ...s, error: r.error }));
      setState((s) => ({ ...s, shopPapersSent: true, step: 'done', error: null }));
    });
  }, [run]);

  const sendDriverPapers = useCallback(async () => {
    const { role, form, person } = stateRef.current;
    if (!role || !person || stepBlocker(role, 'papers', form, t)) return;
    await run('submit', async () => {
      await makeDriver(person);
    });
  }, [run, makeDriver]);

  /** Sign up another fleet, from the list of the ones already signed up. */
  const signUpAnother = useCallback(() => setState((s) => ({ ...s, fleetAnother: true, resendFor: null, error: null })), []);

  /** Papers came back: take the ones that were wrong again, and send them. The rest of the sign-up stands. */
  const resendPapers = useCallback((did: string) => {
    setState((s) => ({ ...s, resendFor: did, step: 'papers', form: { ...s.form, papers: { ...EMPTY_JOIN.papers } }, error: null }));
  }, []);

  /** The fleet's last step: the sign-up with its papers — or, for papers that came back, the papers alone. */
  /*
   * 2026-12-25 — `later`: THE PAPERS ARE NOT AT HAND (the owner: "I got to 4 papers for the fleet sign up and noticed that I
   * wouldn't get much further"). The fleet is signed up without them and waits, as a shop and a business do; its person sends
   * the four from the list of their fleets. Only a new fleet may: papers asked for again are what is being sent.
   */
  const sendFleet = useCallback(async (later: boolean) => {
    const { role, form, person, resendFor } = stateRef.current;
    const without = later && !resendFor;
    if (!role || !person || (!without && stepBlocker(role, 'papers', form, t))) return;
    // A new fleet waits for what its country asks to be settled: covered by what they agreed to, or agreed to here.
    if (!resendFor && !form.agreementHere) return;
    await run('submit', async () => {
      // 2026-12-28 — signed up from a business's invitation (shared/invitation.ts): its code goes along, so the business reads that its carrier came.
      const invitation = resendFor ? null : heldInvitation('carrier');
      const r = resendFor ? await sendPapersAgain(person, resendFor, form.papers) : await signUpFleet(person, { ...fleetSignupBody(form, { papers: !without }), ...(invitation ? { carrierInvite: invitation } : {}) });
      if (r.error || !r.data) {
        setState((s) => ({ ...s, error: r.error }));
        return;
      }
      if (invitation) dropInvitation();
      setState((s) => ({ ...s, fleetSignup: r.data, fleetInvitation: invitation, step: 'done', error: null }));
    });
  }, [run]);
  const submitFleet = useCallback(() => sendFleet(false), [sendFleet]);
  const submitFleetLater = useCallback(() => sendFleet(true), [sendFleet]);

  /** Plain steps with nothing to send yet. */
  const advance = useCallback(() => {
    setState((s) => {
      if (!s.role) return s;
      const blocker = stepBlocker(s.role, s.step, s.form, t);
      if (blocker) return s;
      return { ...s, step: nextStep(s.role.kind, s.step, driverSendsPapers(s.role.kind, s.form), s.role.id === 'pudo'), error: null };
    });
  }, []);

  /** The final step: create the account (or the store) and hand it to its app. */
  const submit = useCallback(async () => {
    const { role, form } = stateRef.current;
    if (!role) return;

    if (role.kind === 'vendor') {
      if (stepBlocker(role, 'about', form, t) || stepBlocker(role, 'login', form, t)) return;
      await run('submit', async () => {
        const email = form.email.trim().toLowerCase();
        // Round 40 — with the number checked in the first steps: new phones and browsers are confirmed by a code to it.
        const r = await registerStore({ name: form.displayName.trim(), country: form.country.trim() || undefined, addressParts: addressBody(form.country.trim(), form.address, form.addressFormat), email, password: form.password, ownerPhone: normalizePhone(form.phone), ...(form.agreement ? { agreement: form.agreement } : {}) });
        if (r.error) {
          // The check of the number is spent or gone: back to it, rather than a button that can only say no.
          const reverify = r.error.code === 'PHONE_NOT_VERIFIED';
          setState((s) => ({ ...s, error: r.error, ...(reverify ? { step: 'phone' as JoinStep } : {}) }));
          return;
        }
        // The Store app finds the address already filled in: the store signs in with it and the password just chosen —
        // and this browser, the one it was made on, is already the store's.
        handOffStore(email);
        saveShopDeviceKey(email, r.data?.device, 'store');
        setState((s) => ({ ...s, store: r.data, step: 'done' }));
      });
      return;
    }

    if (stepBlocker(role, 'login', form, t)) return;
    await run('submit', async () => {
      const r = await signup(signupBody(role, form, deviceMarker()));
      if (r.error) {
        // Refused too often on one verification (details already registered): the phone has to be verified again,
        // so the person is taken to that step rather than left pressing a button that can only say no.
        const reverify = r.error.code === 'PHONE_NOT_VERIFIED';
        // 2026-12-09 (w6-hub) — its typed address found no place (a shop with no pin of its own): back to where it is typed.
        const retype = r.error.code === 'NOT_FOUND' && (r.error.params?.field === 'physicalAddress' || r.error.params?.field === 'address');
        setState((s) => ({ ...s, error: r.error, ...(reverify ? { step: 'phone' as JoinStep } : retype ? { step: 'where' as JoinStep } : {}) }));
        return;
      }
      const account = r.data!;
      // Same-origin handoff: the role's app finds its identity already stored — and a shop, the phone it signed up on,
      // which is its first (its sign-in works only on its own phones).
      handOff(account.role, account.did, account.email ?? '');
      if (account.email) saveShopDeviceKey(account.email, account.device, account.role === 'mdp' ? 'hub' : 'shop');
      // 2026-11-03 — a shop goes on to its papers, with the sign-in its account was just made with.
      const shopSession = account.role === 'pudo' && account.token?.access_token ? { token: account.token.access_token } : null;
      setState((s) => ({ ...s, account, shopSession, step: shopSession ? 'papers' : 'done' }));
    });
  }, [run]);

  const restart = useCallback(() => {
    setState((s) => ({ ...INITIAL, points: s.points, pointsState: s.pointsState }));
  }, []);

  /* ------------------------------------------------------- FB3b: the market -- */

  const setMarketQuery = useCallback((marketQuery: string) => setState((s) => ({ ...s, marketQuery })), []);

  /** Read the market around a point. Kept separate from the lookup so changing the reach does not re-geocode
   *  a name that has already resolved — and so a market fetch cannot silently move the pin under the reader. */
  const readMarket = useCallback(async (at: { lat: number; lng: number }, reach: MarketReach) => {
    const epoch = ++marketEpoch.current;
    setState((s) => ({ ...s, marketState: 'loading', marketAt: at, marketReach: reach }));
    const r = await fetchMarket(at, reach ?? undefined);
    if (epoch !== marketEpoch.current) return; // a later look already owns the screen
    if (r.error) {
      setState((s) => ({ ...s, marketState: 'error', error: r.error }));
      return;
    }
    setState((s) => ({ ...s, market: r.data?.items ?? [], marketBasis: r.data?.basis ?? null, marketState: 'ready', error: null }));
  }, []);

  /** Resolve what the visitor typed, then read the market there. A name that cannot be placed leaves the
   *  previous answer alone rather than blanking it: they are mid-search, not looking at nothing. */
  // 2026-12-10 — or what the market's address asked for (a reload, a link passed on), with its reach: before the state has it.
  const lookUpMarket = useCallback(async (asked?: { where: string; reach: MarketReach }) => {
    const q = (asked?.where ?? stateRef.current.marketQuery).trim();
    if (!q) return;
    const epoch = ++marketEpoch.current;
    setState((s) => ({ ...s, marketState: 'locating', error: null }));
    const r = await geocode(q);
    if (epoch !== marketEpoch.current) return;
    if (r.error || !r.data?.location) {
      setState((s) => ({ ...s, marketState: 'error', error: r.error ?? null }));
      return;
    }
    setState((s) => ({ ...s, marketPlace: r.data!.matched ?? null, marketAsked: q }));
    await readMarket(r.data.location, asked ? asked.reach : stateRef.current.marketReach);
  }, [readMarket]);

  /** Change the reach over a place already found. Does nothing until there is one — there is no default
   *  point for a visitor who could be on any continent, and guessing one would answer the wrong question. */
  const setMarketReach = useCallback(
    (reach: MarketReach) => {
      const at = stateRef.current.marketAt;
      if (!at) {
        setState((s) => ({ ...s, marketReach: reach }));
        return;
      }
      void readMarket(at, reach);
    },
    [readMarket],
  );

  /**
   * FB4 — read the series for wherever the market view is currently pointed.
   *
   * Deliberately fetched over the SAME place and reach the loads list is showing, so switching between the
   * two halves never silently changes the question being answered. With no place chosen the series is still
   * available — it is the whole network then, which is a real answer rather than a missing one.
   */
  const loadSeries = useCallback(async () => {
    const epoch = ++seriesEpoch.current;
    setState((s) => ({ ...s, seriesState: 'loading' }));
    const at = stateRef.current.marketAt;
    const r = await fetchMarketSeries(at, at ? (stateRef.current.marketReach ?? undefined) : undefined);
    if (epoch !== seriesEpoch.current) return;
    if (r.error) {
      setState((s) => ({ ...s, seriesState: 'error', error: r.error }));
      return;
    }
    setState((s) => ({ ...s, series: r.data ?? null, seriesState: 'ready', error: null }));
  }, []);

  /** Switch halves. */
  const setMarketView = useCallback((marketView: 'loads' | 'series') => setState((s) => ({ ...s, marketView })), []);

  /**
   * The series follows whatever the market view is pointed at — on arrival, and whenever the place or the
   * reach moves underneath it.
   *
   * One effect rather than a call chained onto each control, so there is exactly one rule to hold: the table
   * on screen always describes the place named above it. A cached table left behind by an earlier place
   * would be read as this one's, and this is the screen people take numbers away from.
   */
  useEffect(() => {
    if (state.marketView === 'series') void loadSeries();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.marketView, state.marketAt, state.marketReach]);

  return {
    state,
    /** Every address the page was opened at has been read: the screen showing is the first, and moves from here are steps. */
    opened: linksRead,
    actions: { go, goBack, checkCopy, openStore, openProfile, findAgentsBy, loadAgentCountries, startJoin, sellIn, setForm, back, revisit, signUpBy, sendCode, phoneConfirmed, confirmCode, advance, submit, restart, loadPoints, loadTruckSubtypes, setMarketQuery, lookUpMarket, setMarketReach, setMarketView, loadSeries, choosePin, uploadFleetPaper, uploadDriverPaper, sendDriverPapers, uploadShopPaper, sendShopPapers, signUpAnother, resendPapers, submitFleet, submitFleetLater, loadCountries, finishLater, goOnLater, dropLater },
  };
}

export type HomeActions = ReturnType<typeof useHomeApp>['actions'];
