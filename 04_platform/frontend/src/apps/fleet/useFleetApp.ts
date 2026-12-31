import { pathDone } from '../../shared/steps';
import { useSignInAgain } from '../../shared/signInAgain';
import { energyWord } from '../../shared/vehicleEnergy';
import { forgetForms, formsHere, useKeptForm } from '../../shared/keptForm';
import { hereUntilThere } from '../../shared/begunForms';
import { triggerDownload } from '../../shared/download';
import { equipmentToSend, equipmentWords } from '../../shared/equipment';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { isSignInRequired, isUnknownIdentity, narrow, signInEnded, type SbgError } from '../../lib/sbg';
import type { SavedTrip } from '../driver/trips';
import type { components } from '../../lib/sbg/schema';
import type { MediaKind } from '../../lib/sbg/personas/media';
import type { MarketSeriesView } from '../../shared/market';
import { t } from '../../shared/i18n';
import { downscaleImage } from '../../shared/media';
import type { GeoPoint } from '../../shared/geo';
import type { LineEndsBody, LineZoneAt, LineZones } from '../../shared/lineZones';
import { refusalSentence, uploadFailureSentence } from '../../shared/ui/ErrorNote';
import type { Uploaded } from '../../shared/upload';
import { perKmText } from '../../shared/money';
import type { IconName } from '../../shared/ui/Icon';
import type { BadgePhotoNow } from '../../shared/ui/BadgePhotoShown';
import { saveDeviceKey } from '../../shared/account/pin';
import { numberOf, type ComputerSignedIn } from '../../shared/account/computers';
import { clearManager, createFleetClient, fleetConfig, managerLookup, managerSession, managerChoices, managerSessionByFleet, changeManagerPin, purgeFleetTokens, forgetLastFleet, readManager, rememberWho, saveManager, type FleetClient } from './api';
import { LIVE_READ_GAP_MS, openLive, throttleReads, type LiveState } from '../../shared/live';
import { tellScreens } from '../../shared/useLiveTick';
import { EMPTY_DRIVER, EMPTY_LINE, EMPTY_RUN, EMPTY_VEHICLE, hazardArea, isHeavySelection, lineBlocker, runBlocker, type DriverForm, type LineForm, type RunForm, type VehicleForm } from './logic';
import type { FleetEarningsSummary, FleetJobRow,
  DispatchView,
  AssignmentRow,
  CorridorRow,
  DepartureRow,
  DashboardView,
  DriverRow,
  HazardRow,
  SubtypeRow,
  VehicleRow,
} from './types';

/** How often the dashboard’s numbers, and the loads and hazards beside the live map, are read again while either is open and in front. */
export const MAP_EVERY_MS = 45_000;

/** ONE LIVE VIEW: what the live connection says that the console's sweep reads again (a vehicle moving is the map's alone, a notice the bell's). */
export const SWEPT: ReadonlySet<string> = new Set(['changed', 'orders', 'loads', 'plan', 'vehicles', 'runs', 'cases']);

/** 2026-12-07 — whether SeeBuyGet staff stopped this fleet, or lifted its stop, between two reads of its dashboard (the review of W5):
 * then the map's own read is not enough, and everything is read again. */
export function stopChanged(before: Pick<DashboardView, 'stopped'> | null | undefined, after: Pick<DashboardView, 'stopped'> | null | undefined): boolean {
  return (before?.stopped?.at ?? null) !== (after?.stopped?.at ?? null);
}
import type { PaperView } from '../../shared/papers';
import type { GiveBackReason } from '../../shared/giveBack';
import { duplicateField, type DuplicateField } from '../../shared/duplicate';
import { recordChecked } from '../../shared/recordDeclaration';
import type { RunCancelReason } from '../../shared/runCancel';

/** An offer of a place this fleet made: the number it typed (its last digits), and what became of it. */
export type FleetOfferRow = components['schemas']['FleetOfferView'];
export type RemovalReason = 'left' | 'ended' | 'other';

/** The fleet company's OWN papers, as GET fleet/managers/:did/papers answers. */
export interface OwnPapers {
  papers: PaperView[];
  /** Which of them its company enforces. Usually none — and the card says so, never implies it. */
  enforced: string[];
  notOffered: string[];
  recordedAt?: string;
  /** A renewed document the office sent, waiting to be read. Its date is the office's own reading. */
  sent?: Partial<Record<OwnPaperKind, { copyRef: string; expiresAt: string; reference?: string; sentAt: string }>>;
  /** Why the last one sent was turned down — the staff member's own sentence, shown as written; never who (2026-12-07). */
  refused?: Partial<Record<OwnPaperKind, { reason: string; at: string }>>;
  /** Its insurance cover, checked by SeeBuyGet off the policy it sent and still running: what opens loads that ask for cover. */
  cover?: { policy?: string; expiresAt: string; covers?: 'goods_in_transit' | 'carrier_liability' | 'both'; limit?: number; currency?: string; checkedAt?: string };
}

export type OwnPaperKind = 'operator_licence' | 'carrier_insurance';

export type Screen = 'dash' | 'vehicles' | 'drivers' | 'sessions' | 'lines' | 'runs' | 'orders' | 'sites' | 'earnings' | 'dispatch' | 'notes' | 'system' | 'live';
export type Phase = 'boot' | 'signin' | 'ready' | 'outdated';

export interface Toast {
  id: number;
  tone: 'ok' | 'info' | 'warn' | 'danger';
  icon?: IconName;
  title: string;
  detail?: string;
}

export interface FleetState {
  /** Step one's answer: the fleet named by the company code, before anybody has proved who they are. */
  company: { code: string; did: string; name: string } | null;
  /** The papers being gathered for one driver. `for` is the did whose sheet is open, null when closed. */
  kyc: { for: string | null; idCopyRef: string; licenceCopyRef: string; photoRef: string };
  phase: Phase;
  screen: Screen;
  manager: { did: string; company: string } | null;
  dashboard: DashboardView | null;
  /** What drivers reported on the roads around the fleet's vehicles. Empty is "nothing reported", never "clear". */
  hazards: HazardRow[];
  /** 2026-12-26 — the live connection: open, trying again, or not to be had. The live map reads by itself more often without it. */
  stream: LiveState;
  vehicles: VehicleRow[];
  drivers: DriverRow[];
  assignments: AssignmentRow[];
  corridors: CorridorRow[];
  /** F3 — the departures this fleet has put on its own lines, soonest first. */
  departures: DepartureRow[];
  /** 2026-11-12 — the fleet's trips every week (the owner: "also for a fleet"); null until read. */
  trips: SavedTrip[] | null;
  /**
   * The currency this fleet's prices are in, and whether the server had to guess it.
   *
   * A fleet's country is optional at registration, so "nobody said" is a real state and the fallback to
   * USD is a real guess. A Kenyan fleet typing 450 and publishing 450 USD is the money bug this exists to
   * prevent, so the form names the currency it is asking in and says when it is assumed.
   */
  runCurrency: string;
  runCurrencyAssumed: boolean;
  /**
   * Why this fleet's runs are NOT on the shipper's board, in the server's words — suspended, or a paper its
   * company enforces has lapsed. Empty while it trades. The board filters these runs out silently for the
   * shipper; the fleet is the one party that must be told, or it watches a screen where nothing arrives.
   */
  notOffered: string[];
  /** The company's own transport licence and cover. Null until read. */
  ownPapers: OwnPapers | null;
  subtypes: SubtypeRow[];
  error: SbgError | null;
  toasts: Toast[];
  busy: string | null;
  refreshing: boolean;
  stale: boolean;
  vForm: VehicleForm;
  dForm: DriverForm;
  /** The driver being added is already registered on the network — which detail matched, and this fleet's code to hand them. */
  driverDuplicate: { field: DuplicateField } | null;
  /** Places this fleet has offered to drivers already on the network — the only way one joins it. */
  fleetOffers: FleetOfferRow[];
  cForm: { driverDid: string; vehicleId: string; corridorId: string };
  /** F1 — the line this fleet is about to propose. */
  lForm: LineForm;
  /** The departure being declared. */
  rForm: RunForm;
  /* FP1 — the earnings register. */
  earnRows: FleetJobRow[];
  earnTotal: number;
  earnState: 'idle' | 'loading' | 'ready' | 'error';
  earnQuery: EarningsQuery;
  earnSummary: FleetEarningsSummary | null;
  /* FP5 — dispatch: the market as one driver on shift would see it. */
  dispatch: DispatchView | null;
  /** CL3 — the market as a whole, so an empty board can say whether that is the market or this reach.
   *  Null until the series has been read; the board never waits on it. */
  market: MarketSeriesView | null;
  /** 2026-12-30 — the vehicle or the driver whose papers were tapped on the dashboard, until its own screen has opened them. */
  papersAsk: { subject: 'vehicle' | 'driver'; id: string } | null;
  /** 2026-12-30 — a driver just added: their invitation to the Driver app opens by itself on Drivers. */
  inviteAsk: string | null;
  /** The driver being dispatched for ('' = let the server's first driver on shift stand in). */
  dispatchDriver: string;
  /** Reach in km from where they are; 0 = the whole market. */
  dispatchRadius: number;
  dispatchState: 'idle' | 'loading' | 'ready' | 'error';
}

export interface EarningsQuery {
  q: string;
  status: '' | 'claimed' | 'in_transit' | 'delivered' | 'cancelled';
  paid: '' | 'paid' | 'unpaid';
  driver: string;
  from: string;
  to: string;
  sort: 'newest' | 'oldest' | 'earn_desc' | 'earn_asc';
  offset: number;
}
export const EARN_LIMIT = 20;
const INITIAL_EARN_QUERY: EarningsQuery = { q: '', status: '', paid: '', driver: '', from: '', to: '', sort: 'newest', offset: 0 };
/** The wire form of the query: empty strings are absent, numbers are strings. */
function earnApiQuery(q: EarningsQuery): Record<string, string | undefined> {
  return { q: q.q || undefined, status: q.status || undefined, paid: q.paid || undefined, driver: q.driver || undefined, from: q.from || undefined, to: q.to || undefined, sort: q.sort, limit: String(EARN_LIMIT), offset: String(q.offset) };
}

const EMPTY_COUPLE = { driverDid: '', vehicleId: '', corridorId: '' };

const EMPTY_KYC = { for: null, idCopyRef: '', licenceCopyRef: '', photoRef: '' } as const;

const INITIAL: FleetState = {
  dispatch: null,
  market: null,
  papersAsk: null,
  inviteAsk: null,
  dispatchDriver: '',
  dispatchRadius: 50,
  dispatchState: 'idle',
  earnRows: [],
  earnTotal: 0,
  earnState: 'idle',
  earnQuery: INITIAL_EARN_QUERY,
  earnSummary: null,
  company: null,
  kyc: { ...EMPTY_KYC },
  phase: 'boot',
  screen: 'dash',
  manager: null,
  dashboard: null,
  hazards: [],
  stream: 'off',
  vehicles: [],
  drivers: [],
  assignments: [],
  corridors: [],
  departures: [],
  trips: null,
  runCurrency: 'USD',
  runCurrencyAssumed: true,
  notOffered: [],
  ownPapers: null,
  subtypes: [],
  error: null,
  toasts: [],
  busy: null,
  refreshing: false,
  stale: false,
  vForm: { ...EMPTY_VEHICLE },
  dForm: { ...EMPTY_DRIVER },
  driverDuplicate: null,
  fleetOffers: [],
  cForm: { ...EMPTY_COUPLE },
  lForm: { ...EMPTY_LINE },
  rForm: { ...EMPTY_RUN },
};

const isOffline = (e: SbgError) => e.code === 'NETWORK' || e.code === 'OFFLINE' || e.code === 'TIMEOUT';

export function phaseAfterFailure(phase: Phase, code: string): Phase {
  if (code === 'CLIENT_OUTDATED') return 'outdated';
  return phase === 'boot' ? 'ready' : phase;
}

/**
 * `makeClient` is how the hook reaches the server: the real client in the app, a stand-in in the tests that run the hook
 * whole (fleet/hookHarness.ts, 2026-12-05, as the Shop, Driver and Hub apps'). The only seam; nothing else about the app
 * changes for a test.
 */
export function useFleetApp(makeClient: (did: string) => FleetClient = createFleetClient) {
  const [state, setState] = useState<FleetState>(INITIAL);
  const [managerDid, setManagerDid] = useState<string | null>(null);
  const client = useMemo(() => (managerDid ? makeClient(managerDid) : null), [managerDid, makeClient]);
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
    // The mint rejected the manager DID itself (400): the record is gone — sign out
    // rather than looping. A mint-sourced 404 (misrouted deploy) must NOT do this.
    // 2026-12-31 — and a sign-in that has ended goes to the sign-in, as in every other app (the owner, on a phone: an empty dashboard
    // full of zeros that said "Please sign in again." and led nowhere). What they had begun stays for them until they are back.
    if (isUnknownIdentity(error) || isSignInRequired(error)) {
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
  /** 2026-12-07 — the stop as the last WHOLE read saw it: the dashboard and the runs both read (the second review of W5). The map's
   * own read compares with this, so a read that lost the runs, whose note says the stop too, is read again until it is whole. */
  const stopReadWhole = useRef<Pick<DashboardView, 'stopped'> | null>(null);
  /** 2026-12-07 — the last read lost the runs, and with them what may be put on the board now: it is said, and the next screen
   * opened reads everything again, so "Put it on the board" is never held shut by an old reason (the third review of W5). */
  const runsLost = useRef(false);

  /** The hazards around the vehicles on the road; the ones already shown where they cannot be read just now. */
  const readHazards = useCallback(
    async (dashboard: DashboardView | null | undefined): Promise<HazardRow[] | null> => {
      if (!client) return null;
      const area = hazardArea(dashboard?.sessions.list ?? [], dashboard?.cargo.items ?? []);
      if (!area) return [];
      const r = await client.api.hazardsNear(area.at, area.radiusKm);
      return r.error ? null : (narrow<{ items: HazardRow[] }>(r.data)?.items ?? []);
    },
    [client],
  );

  /**
   * THE SHIFTS, READ AGAIN — the hours, the loads and the hazards, and nothing else: every MAP_EVERY_MS while the dashboard or the live
   * map is open and the tab is in front. Where each vehicle is, the live map reads itself (liveMap.ts).
   */
  const refreshMap = useCallback(async () => {
    if (!client || !managerDid) return;
    const dashR = await client.api.dashboard();
    if (dashR.error) return isSignInRequired(dashR.error) ? fail(dashR.error) : undefined;
    const dashboard = narrow<DashboardView>(dashR.data);
    // 2026-12-07 — a stop made or lifted since the last read (the review of W5): EVERYTHING is read again, so the dashboard,
    // runs and lines say one state. The map alone would clear the stop here while the runs still said it, inside the note on a
    // paper to renew. (The refs are set below, before any read can run.) Compared with the last whole read, not with the
    // dashboard shown: a read after a lift that lost the runs keeps their old stop line, and is read again (the second review).
    if (stopChanged(stopReadWhole.current, dashboard)) {
      await refreshRef.current();
      return;
    }
    const hazards = await readHazards(dashboard);
    setState((s) => ({ ...s, dashboard, hazards: hazards ?? s.hazards }));
  }, [client, managerDid, fail, readHazards]);

  /** One sweep loads the whole console; partial failures keep what arrived and say so. */
  const refresh = useCallback(async () => {
    if (!client || !managerDid) return;
    const epoch = ++refreshEpoch.current;
    const superseded = () => epoch !== refreshEpoch.current;

    refreshesRunning.current += 1;
    setState((s) => ({ ...s, refreshing: true }));
    try {
      const [dashR, vehR, drvR, asgR, corR, subR, depR, ownR, offR] = await Promise.all([
        client.api.dashboard(),
        client.api.vehicles(),
        client.api.drivers(),
        client.api.assignments(),
        client.api.corridors(),
        client.api.truckSubtypes(),
        client.api.departures(managerDid),
        client.api.ownPapers(managerDid),
        client.api.fleetOffers(managerDid),
      ]);
      if (superseded()) return;

      // The runs too (2026-12-07, the third review of W5): what may be put on the board comes with them, and a read that lost
      // them leaves the old reasons standing — said, not kept quiet.
      const firstError = dashR.error ?? vehR.error ?? drvR.error ?? asgR.error ?? corR.error ?? subR.error ?? depR.error;
      if (firstError && isSignInRequired(firstError)) return fail(firstError);
      const hazards = dashR.error ? null : await readHazards(narrow<DashboardView>(dashR.data));
      if (superseded()) return;
      if (!dashR.error && !depR.error) stopReadWhole.current = { stopped: narrow<DashboardView>(dashR.data)?.stopped };
      runsLost.current = Boolean(depR.error);

      setState((s) => ({
        ...s,
        phase: 'ready',
        dashboard: dashR.error ? s.dashboard : narrow<DashboardView>(dashR.data),
        hazards: hazards ?? s.hazards,
        vehicles: vehR.error ? s.vehicles : (narrow<VehicleRow[]>(vehR.data) ?? []),
        drivers: drvR.error ? s.drivers : (narrow<DriverRow[]>(drvR.data) ?? []),
        assignments: asgR.error ? s.assignments : (narrow<AssignmentRow[]>(asgR.data) ?? []),
        corridors: corR.error ? s.corridors : (narrow<CorridorRow[]>(corR.data) ?? []),
        departures: depR.error ? s.departures : (narrow<{ items: DepartureRow[] }>(depR.data)?.items ?? []),
        runCurrency: depR.error ? s.runCurrency : (narrow<{ currency?: string }>(depR.data)?.currency ?? s.runCurrency),
        runCurrencyAssumed: depR.error ? s.runCurrencyAssumed : Boolean(narrow<{ currencyAssumed?: boolean }>(depR.data)?.currencyAssumed),
        notOffered: depR.error ? s.notOffered : (narrow<{ notOffered?: string[] }>(depR.data)?.notOffered ?? []),
        ownPapers: ownR.error ? s.ownPapers : narrow<OwnPapers>(ownR.data),
        fleetOffers: offR.error ? s.fleetOffers : (narrow<FleetOfferRow[]>(offR.data) ?? []),
        subtypes: subR.error ? s.subtypes : (narrow<SubtypeRow[]>(subR.data) ?? []),
        error: null,
        stale: false,
        refreshing: false,
      }));

      if (firstError) fail(firstError);
    } finally {
      refreshesRunning.current -= 1;
    }
  }, [client, managerDid, fail, readHazards]);

  /* ---------------------------------------------------------- the live map */

  // While the dashboard or the live map is open and the tab is in front, they are read again — and stop the moment either
  // is no longer true, so a fleet office's laptop left on another screen costs nobody's data.
  const refreshMapRef = useRef(refreshMap);
  useEffect(() => {
    refreshMapRef.current = refreshMap;
  });
  useEffect(() => {
    if ((state.screen !== 'dash' && state.screen !== 'live') || state.phase !== 'ready') return;
    const tick = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (refreshesRunning.current > 0) return;
      void refreshMapRef.current();
    };
    const id = setInterval(tick, MAP_EVERY_MS);
    return () => clearInterval(id);
  }, [state.screen, state.phase]);

  /* -------------------------------------------------------------- recovery */

  const refreshRef = useRef(refresh);
  const stateRef = useRef(state);
  useEffect(() => {
    refreshRef.current = refresh;
    stateRef.current = state;
  });

  /* ---------------------------------------------------------- one live view */

  // ONE LIVE VIEW (the user, 2026-10-25: "Console and fleet offices"). Signed in, the office listens (shared/live.ts) for
  // what its own people do and each step of its orders, loads, runs, vehicles and plan — the console's sweep reads them
  // again — a vehicle on a shift moving, which the live map reads itself while it is open (liveMap.ts) — and a notice in
  // its bell, which the bell reads itself. At most once every LIVE_READ_GAP_MS; the screens that read their own lists
  // are told too (shared/useLiveTick.ts). The 45-second map stays, for while the connection is down.
  const signedIn = Boolean(client && managerDid) && state.phase === 'ready';
  useEffect(() => {
    if (!signedIn || !client) return;
    const config = fleetConfig();
    const pending = new Set<string>();
    const reads = throttleReads(async () => {
      const topics = [...pending];
      pending.clear();
      tellScreens(topics);
      if (topics.some((name) => SWEPT.has(name))) await refreshRef.current();
    }, LIVE_READ_GAP_MS);
    const live = openLive({
      url: `${config.baseUrl.replace(/\/$/, '')}/v1/sbg/live`,
      clientId: config.clientId,
      token: () => client.client.session.getToken(),
      onTopics: (topics) => {
        for (const name of topics) pending.add(name);
        reads.tell();
      },
      onState: (stream) => setState((s) => (s.stream === stream ? s : { ...s, stream })),
    });
    return () => {
      live.close();
      reads.stop();
    };
  }, [signedIn, client]);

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

  /* ------------------------------------------------------------- identity */

  useEffect(() => {
    const stored = readManager();
    if (stored) {
      setState((s) => ({ ...s, manager: stored }));
      setManagerDid(stored.did);
    } else {
      setState((s) => ({ ...s, phase: 'signin' }));
    }
  }, []);

  useEffect(() => {
    if (managerDid) purgeFleetTokens(managerDid);
    if (client && managerDid) void refresh();
  }, [client, managerDid, refresh]);

  /**
   * Step one: name the fleet. No token, and nothing stored yet.
   *
   * Its whole job is so the person sees they are signing into the RIGHT company before typing a PIN —
   * and so a mistyped company code is caught here rather than blamed on their PIN two fields later,
   * which is the error that makes people think they have forgotten it.
   */
  const findCompany = useCallback(async (code: string) => {
    const trimmed = code.trim();
    if (!trimmed) return;
    setState((s) => ({ ...s, busy: 'signin', error: null }));
    const r = await managerLookup(trimmed);
    if (r.error) {
      setState((s) => ({ ...s, busy: null, error: r.error }));
      return;
    }
    setState((s) => ({ ...s, busy: null, error: null, company: { code: trimmed, did: r.data!.did, name: r.data!.companyName } }));
  }, []);

  /** Back to the code field — somebody at the wrong company must not have to reload the app. */
  const clearCompany = useCallback(() => {
    setState((s) => ({ ...s, company: null, error: null }));
  }, []);

  /**
   * Step two: the person. The SERVER mints the token, and it is seeded into the client.
   *
   * The app used to mint its own fleet_manager token for whatever DID the code resolved to, which made
   * the sign-in screen decoration: anything holding the code had access, and nothing recorded who.
   */
  const signIn = useCallback(async (who: string, secret: string) => {
    const company = stateRef.current.company;
    if (!company || !who.trim() || !secret.trim()) return;
    setState((s) => ({ ...s, busy: 'signin', error: null }));
    const r = await managerSession(company.code, who.trim(), secret);
    if (r.error) {
      setState((s) => ({ ...s, busy: null, error: r.error }));
      return;
    }
    rememberWho(who.trim());
    const m = r.data!;
    purgeFleetTokens(null);
    saveManager(m.did, m.companyName);
    await createFleetClient(m.did).client.seed(m.token);
    setState((s) => ({ ...INITIAL, phase: 'boot', manager: { did: m.did, company: m.companyName }, toasts: s.toasts }));
    setManagerDid(m.did);
  }, []);

  /** 2026-12-26 — connected from the phone (shared/account/ComputerSignIn.tsx): this computer is signed in, and remembered where its owner said it is theirs. */
  const computerConnected = useCallback(async (c: ComputerSignedIn) => {
    // What the office's own sign-in answers with (`managerSession`).
    const m = c.signIn as unknown as NonNullable<Awaited<ReturnType<typeof managerSession>>['data']>;
    if (c.who) saveDeviceKey(c.who, c.device);
    const who = numberOf(c.who) || (c.who?.includes('@') ? c.who : '');
    if (who) rememberWho(who);
    purgeFleetTokens(null);
    saveManager(m.did, m.companyName);
    await createFleetClient(m.did).client.seed(m.token);
    setState((s) => ({ ...INITIAL, phase: 'boot', manager: { did: m.did, company: m.companyName }, toasts: s.toasts }));
    setManagerDid(m.did);
  }, []);

  /** Forgot the code: phone + PIN — or, 2026-12-23, email + password — name the fleets this person manages. Nothing is stored or minted. */
  const findMyFleets = useCallback(async (who: string, secret: string) => {
    if (!who.trim() || !secret.trim()) return null;
    setState((s) => ({ ...s, busy: 'signin', error: null }));
    const r = await managerChoices(who.trim(), secret);
    if (r.error) {
      setState((s) => ({ ...s, busy: null, error: r.error }));
      return null;
    }
    setState((s) => ({ ...s, busy: null, error: null }));
    return r.data!.fleets;
  }, []);

  /** Sign in to the fleet CHOSEN from that list — the server checks who they are, and the manager role, again. */
  const signInToFleet = useCallback(async (did: string, who: string, secret: string) => {
    setState((s) => ({ ...s, busy: 'signin', error: null }));
    const r = await managerSessionByFleet(did, who.trim(), secret);
    if (r.error) {
      setState((s) => ({ ...s, busy: null, error: r.error }));
      return;
    }
    rememberWho(who.trim());
    const m = r.data!;
    purgeFleetTokens(null);
    saveManager(m.did, m.companyName);
    await createFleetClient(m.did).client.seed(m.token);
    setState((s) => ({ ...INITIAL, phase: 'boot', manager: { did: m.did, company: m.companyName }, toasts: s.toasts }));
    setManagerDid(m.did);
  }, []);

  /** The fleet's own sign-in code — readable by the fleet itself only. */
  const loadFleetCode = useCallback(async (): Promise<{ code: string; changedAt?: string } | null> => {
    const did = stateRef.current.manager?.did;
    if (!client || !did) return null;
    const r = await client.client.sbg.request((c) => c.GET('/v1/sbg/fleet/managers/{did}', { params: { path: { did } } }));
    if (r.error) return null;
    const m = r.data as unknown as { loginCode?: string; codeRotatedAt?: string; createdAt?: string };
    // Never changed = as old as the fleet: the code was issued when it was registered.
    return m?.loginCode ? { code: m.loginCode, changedAt: m.codeRotatedAt ?? m.createdAt } : null;
  }, [client]);

  /** Issue the fleet a new code. The old one stops naming the fleet at once; nobody is signed out. */
  const rotateFleetCode = useCallback(async (): Promise<string | null> => {
    const did = stateRef.current.manager?.did;
    if (!client || !did) return null;
    const r = await client.client.sbg.request((c) => c.POST('/v1/sbg/fleet/managers/{did}/code/rotate', { params: { path: { did } }, body: {} }));
    setState((s) => ({ ...s, error: r.error ?? null }));
    return r.error ? null : ((r.data as unknown as { loginCode?: string })?.loginCode ?? null);
  }, [client]);

  /** Change the manager's own PIN, proven with the current one. */
  const changeMyPin = useCallback(async (phone: string, pin: string, newPin: string): Promise<boolean> => {
    const r = await changeManagerPin(phone.trim(), pin, newPin);
    setState((s) => ({ ...s, error: r.error ?? null }));
    return !r.error;
  }, []);

  /** The sign-in is over here: ended by somebody, or run out. What they had begun stays for them until they are back (shared/keptForm.ts). */
  const leave = useCallback(() => {
    refreshEpoch.current++; // a read still on its way does not open the office again
    client?.client.session.clear();
    purgeFleetTokens(null);
    clearManager();
    setManagerDid(null);
    setState(() => ({ ...INITIAL, phase: 'signin' }));
  }, [client]);
  useEffect(() => {
    signOutRef.current = leave;
  }, [leave]);
  /** Their own sign-out: nothing they began stays on this phone. */
  const signOut = useCallback(() => {
    forgetForms('fleet');
    forgetLastFleet();
    leave();
  }, [leave]);

  /* ------------------------------------------------- FP1: the earnings register */

  const earnEpoch = useRef(0);
  const fetchEarningsWith = useCallback(
    async (query: EarningsQuery) => {
      const did = stateRef.current.manager?.did;
      if (!client || !did) return;
      const epoch = ++earnEpoch.current;
      setState((s) => (s.earnState === 'ready' ? s : { ...s, earnState: 'loading' }));
      const [pageR, sumR] = await Promise.all([client.api.earnings(did, earnApiQuery(query)), client.api.earningsSummary(did, earnApiQuery(query))]);
      if (epoch !== earnEpoch.current) return;
      if (pageR.error) {
        setState((s) => ({ ...s, earnState: 'error', earnSummary: null }));
        fail(pageR.error);
        return;
      }
      const page = narrow<{ items?: FleetJobRow[]; total?: number }>(pageR.data);
      const items = page.items ?? [];
      const total = page.total ?? 0;
      // A page past the end (a filter shrank the set): fall back to the last real page rather than showing nothing.
      if (items.length === 0 && total > 0 && query.offset >= total) {
        const lastOffset = Math.max(0, (Math.ceil(total / EARN_LIMIT) - 1) * EARN_LIMIT);
        setState((s) => (s.earnQuery.offset === query.offset ? { ...s, earnQuery: { ...s.earnQuery, offset: lastOffset } } : s));
        void fetchEarningsWith({ ...query, offset: lastOffset });
        return;
      }
      setState((s) => ({ ...s, earnRows: items, earnTotal: total, earnState: 'ready', earnSummary: sumR.error ? null : narrow<FleetEarningsSummary>(sumR.data) }));
    },
    [client, fail],
  );
  const queryEarnings = useCallback(
    (patch: Partial<EarningsQuery>) => {
      const offsetOnly = Object.keys(patch).length === 1 && 'offset' in patch;
      const next: EarningsQuery = { ...stateRef.current.earnQuery, ...patch, offset: offsetOnly ? (patch.offset ?? 0) : 0 };
      setState((s) => ({ ...s, earnQuery: next, earnState: 'loading' }));
      void fetchEarningsWith(next);
    },
    [fetchEarningsWith],
  );
  /** 2026-11-24 — the master manifest of a vehicle on a shift, and its CSV (the owner's brief, feature 3). */
  const vehicleManifest = useCallback(async (vehicleId: string) => {
    const did = stateRef.current.manager?.did;
    if (!client || !did) return { error: { code: 'NOT_SIGNED_IN', status: 0, title: '', detail: '', retryable: false } };
    return client.api.vehicleManifest(did, vehicleId);
  }, [client]);
  const vehicleManifestCsv = useCallback(async (vehicleId: string) => {
    const did = stateRef.current.manager?.did;
    if (!client || !did) return { error: { code: 'NOT_SIGNED_IN', status: 0, title: '', detail: '', retryable: false } };
    return client.api.vehicleManifestCsv(did, vehicleId);
  }, [client]);

  const exportEarnings = useCallback(async () => {
    const did = stateRef.current.manager?.did;
    if (!client || !did) return;
    setState((s) => ({ ...s, busy: 'export-earnings', error: null }));
    try {
      const q = stateRef.current.earnQuery;
      const r = await client.api.earningsExport(did, { ...earnApiQuery(q), limit: undefined, offset: undefined });
      if (r.error) return fail(r.error);
      triggerDownload('fleet-earnings.csv', narrow<string>(r.data));
      pushToast({ tone: 'ok', icon: 'check', title: t('fleet.earn.exported'), detail: t('fleet.earn.exportedDetail') });
    } finally {
      setState((s) => ({ ...s, busy: null }));
    }
  }, [client, fail, pushToast]);

  /**
   * 2026-12-18 — "DOWNLOAD SHIFTS" (the owner: "1 to 4 it is"): the shifts the fleet's drivers drove for it that started within the days
   * picked, saved as fleet-shifts.csv. Answers whether it was saved: the sheet closes on it, and stays open with the server's words
   * where the days are refused.
   */
  const exportShifts = useCallback(async (from: string, to: string): Promise<boolean> => {
    const did = stateRef.current.manager?.did;
    if (!client || !did) return false;
    setState((s) => ({ ...s, busy: 'export-shifts', error: null }));
    try {
      const r = await client.api.shiftsExport(did, { from: from || undefined, to: to || undefined });
      if (r.error) {
        fail(r.error);
        return false;
      }
      triggerDownload('fleet-shifts.csv', narrow<string>(r.data));
      pushToast({ tone: 'ok', icon: 'check', title: t('fleet.shifts.saved'), detail: t('fleet.shifts.savedDetail') });
      return true;
    } finally {
      setState((s) => ({ ...s, busy: null }));
    }
  }, [client, fail, pushToast]);

  /** 2026-12-18 — a sheet opened fresh: an earlier refusal (an earnings search, a download) is not said inside it as if it were its own. */
  const clearError = useCallback(() => setState((s) => (s.error ? { ...s, error: null } : s)), []);

  /* ------------------------------------------------------ FP5: dispatch */

  const dispatchEpoch = useRef(0);
  /**
   * Read the market for one driver on shift. With no driver chosen, the first on shift stands in — the
   * office opening this screen wants the market, not a form — and the choice is kept so a refresh does not
   * silently switch whose prices are on the screen.
   */
  const fetchDispatchWith = useCallback(
    async (driver: string, radius: number) => {
      const did = stateRef.current.manager?.did;
      if (!client || !did) return;
      const epoch = ++dispatchEpoch.current;
      setState((s) => ({ ...s, dispatchState: 'loading' }));
      const r = await client.api.dispatchView(did, { driver: driver || undefined, radiusKm: radius > 0 ? String(radius) : undefined });
      if (epoch !== dispatchEpoch.current) return;
      if (r.error) {
        setState((s) => ({ ...s, dispatchState: 'error' }));
        return fail(r.error);
      }
      const view = narrow<DispatchView>(r.data);
      if (!driver && view.drivers.length) {
        setState((s) => ({ ...s, dispatch: view, dispatchDriver: view.drivers[0].did }));
        void fetchDispatchWith(view.drivers[0].did, radius);
        return;
      }
      setState((s) => ({ ...s, dispatch: view, dispatchState: 'ready' }));
      // CL3 — the market series AFTER the board, never beside it. The board is what the dispatcher came
      // for; an analytics read that is slower must not hold it up, and the line it feeds is a footnote.
      void client.api.marketSeries().then((m) => {
        if (epoch !== dispatchEpoch.current || m.error) return;
        setState((s) => ({ ...s, market: narrow<MarketSeriesView>(m.data) }));
      });
    },
    [client, fail],
  );
  /** Open the dispatch screen, for a named driver (from a shift row) or whoever was last chosen. */
  const openDispatch = useCallback(
    (driverDid?: string) => {
      const driver = driverDid ?? stateRef.current.dispatchDriver;
      setState((s) => ({ ...s, screen: 'dispatch', error: null, dispatchDriver: driver }));
      void fetchDispatchWith(driver, stateRef.current.dispatchRadius);
    },
    [fetchDispatchWith],
  );
  const setDispatchDriver = useCallback(
    (did: string) => {
      setState((s) => ({ ...s, dispatchDriver: did }));
      void fetchDispatchWith(did, stateRef.current.dispatchRadius);
    },
    [fetchDispatchWith],
  );
  const setDispatchRadius = useCallback(
    (km: number) => {
      setState((s) => ({ ...s, dispatchRadius: km }));
      void fetchDispatchWith(stateRef.current.dispatchDriver, km);
    },
    [fetchDispatchWith],
  );

  /* ----------------------------------------------------------- navigation */

  const go = useCallback(
    (screen: Screen) => {
      setState((s) => ({ ...s, screen, error: null }));
      // The register is read when it is opened, not on every refresh: it is a page of hauls, not a live gauge.
      if (screen === 'earnings') void fetchEarningsWith(stateRef.current.earnQuery);
      // 2026-12-07 — the last read lost the runs: everything is read again, so the screen opened says what may be put on the
      // board now (the third review of W5). Not while a read is under way: it answers that already.
      if (runsLost.current && refreshesRunning.current === 0) void refreshRef.current();
    },
    [fetchEarningsWith],
  );

  /** The papers a row of the dashboard speaks of: the screen they stand on, with them open. */
  const openPapers = useCallback((subject: 'vehicle' | 'driver', id: string) => {
    setState((s) => ({ ...s, papersAsk: { subject, id } }));
    go(subject === 'vehicle' ? 'vehicles' : 'drivers');
  }, [go]);
  const papersShown = useCallback(() => setState((s) => ({ ...s, papersAsk: null })), []);
  const inviteShown = useCallback(() => setState((s) => ({ ...s, inviteAsk: null })), []);

  const setVForm = useCallback((p: Partial<VehicleForm>) => {
    setState((s) => ({ ...s, vForm: { ...s.vForm, ...p } }));
  }, []);

  /** S26: downscale + EXIF-strip + upload a captured vehicle/trailer/registration photo → its mediaId. */
  const uploadPhoto = useCallback(
    async (kind: MediaKind, file: File): Promise<Uploaded> => {
      if (!client) return { failed: t('upload.failed') };
      // Why it did not go, in words for under the photo (2026-11-02, the owner: "It silently refused").
      try {
        const { dataUrl, thumbDataUrl } = await downscaleImage(file);
        const r = await client.api.uploadMedia(kind, dataUrl, thumbDataUrl);
        if (r.error) {
          const said = uploadFailureSentence(r.error, 'photo');
          pushToast({ tone: 'danger', icon: 'camera', title: t('fleet.toast.photoUploadFailed'), detail: said });
          return { failed: said };
        }
        return narrow<{ mediaId: string }>(r.data)?.mediaId ?? { failed: t('upload.failed') };
      } catch (e) {
        const said = uploadFailureSentence(e, 'photo');
        pushToast({ tone: 'danger', icon: 'camera', title: t('fleet.toast.photoUnreadable'), detail: said });
        return { failed: said };
      }
    },
    [client, pushToast],
  );

  /** Authenticated byte loader for <AuthImage> — a media endpoint needs the bearer, so no plain <img src>. */
  const loadMedia = useCallback(
    (mediaId: string) => (client ? client.api.mediaBlob(mediaId) : Promise.resolve({ data: null, error: {} as unknown })),
    [client],
  );

  /** Drop a not-yet-registered vehicle photo's bytes so a removed capture never orphans on the server. */
  const deleteMedia = useCallback(
    async (mediaId: string) => {
      if (client) await client.api.deleteMedia(mediaId);
    },
    [client],
  );
  const setDForm = useCallback((p: Partial<DriverForm>) => {
    // Changing what was typed answers a duplicate: the note goes until the form is sent again.
    setState((s) => ({ ...s, dForm: { ...s.dForm, ...p }, driverDuplicate: null }));
  }, []);
  const setCForm = useCallback((p: Partial<FleetState['cForm']>) => {
    setState((s) => ({ ...s, cForm: { ...s.cForm, ...p } }));
  }, []);

  // 2026-12-26 — A DRIVER, A VEHICLE OR A RUN HALF FILLED IN IS NOT LOST when the phone closes the app, and what is begun on the phone goes on
  // at the office's computer: kept by our server for whoever typed it, and on the phone until our server has it (shared/begunForms.ts). An
  // ID number and a licence's number are not kept, nor the word that a criminal record was seen: those are asked again. Each is read as
  // its screen opens, so a computer that was open all day finds what the phone began.
  const forms = useMemo(() => {
    const here = formsHere('fleet', managerDid ?? undefined);
    return here && client?.begun ? hereUntilThere(here, client.begun) : here;
  }, [managerDid, client]);
  const driverForm = useKeptForm({ store: forms, kind: 'driver', form: state.dForm, blank: EMPTY_DRIVER, put: setDForm, live: state.screen === 'drivers', leave: ['nationalId', 'licenceNumber', 'criminalRecordClear'] });
  const vehicleForm = useKeptForm({ store: forms, kind: 'vehicle', form: state.vForm, blank: EMPTY_VEHICLE, put: setVForm, live: state.screen === 'vehicles' });
  const runForm = useKeptForm({ store: forms, kind: 'run', form: state.rForm, blank: EMPTY_RUN, live: state.screen === 'runs', put: (rForm) => setState((s) => ({ ...s, rForm })) });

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

  const submitVehicle = useCallback(async () => {
    if (!client || !managerDid) return;
    const f = stateRef.current.vForm;
    await run('vehicle', async () => {
      const r = await client.api.registerVehicle({
        plate: f.plate.trim(),
        vehicleClass: f.vehicleClass,
        ownerName: f.ownerName.trim(),
        ownerType: f.ownerType,
        managerDid,
        ...(f.vehicleClass === 'truck' && f.truckSubtype ? { truckSubtype: f.truckSubtype } : {}),
        ...(f.energy ? { energy: f.energy } : {}),
        ...(f.capacityKg ? { capacityKg: Number(f.capacityKg) } : {}),
        // Sent only when measured. There is no class default and there must not be one — see fleet.types.
        ...(f.deckM ? { deckM: Number(f.deckM) } : {}),
        ...(f.volumeM3 ? { volumeM3: Number(f.volumeM3) } : {}),
        ...(f.pricePerKm ? { pricePerKm: Number(f.pricePerKm) } : {}),
        // S34 — the pricing profile; each field defaults per class when left blank.
        ...(f.baseFee ? { baseFee: Number(f.baseFee) } : {}),
        ...(f.minMultiplier ? { minMultiplier: Number(f.minMultiplier) } : {}),
        ...(f.maxMultiplier ? { maxMultiplier: Number(f.maxMultiplier) } : {}),
        ...(f.registrationPhotoRef || f.factoryId || f.insuranceRef.trim() || f.insuranceExpiresAt || f.inspectionRef.trim() || f.inspectionExpiresAt
          ? {
              documents: {
                registrationPhotoRef: f.registrationPhotoRef || undefined,
                factoryId: f.factoryId || undefined,
                // FP4 — the papers; a blank date is simply absent (it switches nothing off).
                insuranceRef: f.insuranceRef.trim() || undefined,
                insuranceExpiresAt: f.insuranceExpiresAt || undefined,
                inspectionRef: f.inspectionRef.trim() || undefined,
                inspectionExpiresAt: f.inspectionExpiresAt || undefined,
              },
            }
          : {}),
        ...(f.vehiclePhotoRefs.length ? { vehiclePhotoRefs: f.vehiclePhotoRefs } : {}),
        ...(f.trailerPhotoRefs.length ? { trailerPhotoRefs: f.trailerPhotoRefs } : {}),
        // 2026-11-13 — only what this kind can carry: a piece ticked under another kind before the kind changed is not sent.
        ...(equipmentToSend(f.equipment, f.vehicleClass).length ? { equipment: equipmentToSend(f.equipment, f.vehicleClass) } : {}),
      });
      if (r.error) return fail(r.error);
      const v = narrow<VehicleRow>(r.data);
      pathDone('add-vehicle');
      setState((s) => ({ ...s, vForm: { ...EMPTY_VEHICLE } }));
      pushToast({
        tone: 'ok',
        icon: 'truck',
        title: t('fleet.toast.vehicleRegistered', { plate: v?.plate ?? f.plate }),
        detail: v ? t('fleet.toast.vehicleRegisteredDetail', { qr: v.qr, kg: v.capacityKg, verified: v.verified ? t('fleet.toast.verifiedSuffix') : '' }) : undefined,
      });
      await refresh();
    });
  }, [client, managerDid, run, fail, pushToast, refresh]);

  const submitDriver = useCallback(async () => {
    if (!client || !managerDid) return;
    const f = stateRef.current.dForm;
    await run('driver', async () => {
      const heavy = isHeavySelection(f.classes);
      const r = await client.api.onboardDriver({
        displayName: f.displayName.trim(),
        fullName: f.fullName.trim(),
        nationalId: f.nationalId.trim(),
        ...(f.foreignDocument ? { foreignDocument: true } : {}),
        mobile: f.mobile.trim(),
        licenceClasses: f.classes,
        ...(heavy
          ? {
              licenceNumber: f.licenceNumber.trim(),
              ...(f.licenceExpiresAt ? { licenceExpiresAt: new Date(f.licenceExpiresAt).toISOString() } : {}),
              criminalRecordClear: f.criminalRecordClear,
            }
          : {}),
      });
      if (r.error) {
        /*
         * ALREADY REGISTERED ON THE NETWORK — not an error to retry. They cannot be added a second time; what is
         * expected is that the office OFFERS them a place and they say yes from their own app. The note says so,
         * beside the form, where the office is looking. (It used to hand out the fleet's code for them to type.
         * A code shared round a depot says which fleet — it cannot say who may join it.)
         */
        const field = duplicateField(r.error);
        if (field) {
          setState((s) => ({ ...s, driverDuplicate: { field } }));
          return;
        }
        return fail(r.error);
      }
      const d = narrow<DriverRow>(r.data);
      pathDone('add-driver');
      setState((s) => ({ ...s, dForm: { ...EMPTY_DRIVER }, driverDuplicate: null, inviteAsk: d?.did ?? null }));
      pushToast({
        tone: 'ok',
        icon: 'person',
        title: t('fleet.toast.driverOnboarded', { name: d?.displayName ?? f.displayName }),
        detail: d?.status === 'ACTIVE' ? t('fleet.toast.driverActiveDetail', { badge: d.badgeId ?? '' }) : t('fleet.toast.driverHeavyDetail'),
      });
      await refresh();
    });
  }, [client, managerDid, run, fail, pushToast, refresh]);

  /**
   * Send a driver's papers — with the papers.
   *
   * This used to post the literal strings 'id.jpg' and 'licence.jpg'. The contract required two document
   * references and got two filenames, so an SBG admin approving a driver was approving nothing: the
   * national id, licence number and expiry a manager types are claims by the person who benefits from
   * them being wrong, and there was never anything to check them against.
   *
   * The portrait is passed only when there is one — it is the badge picture, not evidence, and it must
   * never be the reason a real driver cannot be onboarded in a yard at dusk.
   */
  const submitKyc = useCallback(
    async (did: string, idCopyRef: string, licenceCopyRef: string, photoRef?: string) => {
      if (!client || !idCopyRef || !licenceCopyRef) return;
      await run(`kyc:${did}`, async () => {
        const r = await client.api.submitDriverKyc(did, idCopyRef, licenceCopyRef, photoRef || undefined);
        if (r.error) return fail(r.error);
        setState((s) => ({ ...s, kyc: { ...EMPTY_KYC } }));
        pushToast({ tone: 'ok', icon: 'badge', title: t('fleet.toast.kycSubmitted'), detail: t('fleet.toast.kycSubmittedDetail') });
        await refresh();
      });
    },
    [client, run, fail, pushToast, refresh],
  );

  /**
   * 2026-12-05 — A NEW BADGE PHOTO FOR ONE OF THE OFFICE'S DRIVERS, any time after the papers (the owner: "Improve as
   * recommended"): the face and a photo of the driver's ID, both uploaded here. Resolves to the refusal, shown in the sheet;
   * null when both are with SeeBuyGet, which compares them before any counter shows the face.
   */
  const sendBadgePhoto = useCallback(
    async (did: string, photoRef: string, idPhotoRef: string): Promise<SbgError | null> => {
      if (!client || !photoRef || !idPhotoRef) return null;
      let refused: SbgError | null = null;
      await run(`badge-photo:${did}`, async () => {
        const r = await client.api.sendBadgePhoto(did, photoRef, idPhotoRef);
        if (r.error) {
          refused = r.error;
          return;
        }
        pushToast({ tone: 'ok', icon: 'camera', title: t('fleet.badgePhoto.sentToast'), detail: t('fleet.badgePhoto.sentDetail') });
        await refresh();
      });
      return refused;
    },
    [client, run, pushToast, refresh],
  );

  /** 2026-12-05 — the badge photo every counter shows now for one of the office's drivers; null when it could not be read. */
  const badgePhotoShown = useCallback(
    async (did: string): Promise<BadgePhotoNow | null> => {
      if (!client) return null;
      const r = await client.api.badgePhotoShown(did);
      return r.error ? null : (narrow<BadgePhotoNow>(r.data) ?? {});
    },
    [client],
  );

  /** Which driver's papers are being gathered, and what has been captured so far. */
  const setKyc = useCallback((p: Partial<FleetState['kyc']>) => {
    setState((s) => ({ ...s, kyc: { ...s.kyc, ...p } }));
  }, []);

  const setVehiclePrice = useCallback(
    async (vehicleId: string, price: number) => {
      if (!client || !(price >= 0)) return;
      await run(`price:${vehicleId}`, async () => {
        const r = await client.api.setVehiclePrice(vehicleId, price);
        if (r.error) return fail(r.error);
        pushToast({ tone: 'ok', icon: 'wallet', title: t('fleet.toast.rateUpdated'), detail: t('fleet.toast.rateUpdatedDetail', { price: perKmText(price, stateRef.current.dashboard?.currency) }) });
        await refresh();
      });
    },
    [client, run, fail, pushToast, refresh],
  );

  /** 2026-11-03 — what a vehicle runs on, said by its office: one registered before it was asked, or a correction. */
  const setVehicleEnergy = useCallback(
    async (vehicle: { vehicleId: string; plate: string }, energy: string) => {
      if (!client) return;
      await run(`energy:${vehicle.vehicleId}`, async () => {
        const r = await client.api.setVehicleEnergy(vehicle.vehicleId, energy);
        if (r.error) return fail(r.error);
        pushToast({ tone: 'ok', icon: 'truck', title: t('vehicle.energy.saved', { plate: vehicle.plate, energy: energyWord(energy, t).toLowerCase() }) });
        await refresh();
      });
    },
    [client, run, fail, pushToast, refresh],
  );

  /** 2026-11-21 — sold or scrapped: off the fleet's vehicles (the owner: "consider that a vehicle may be sold"). */
  const retireVehicle = useCallback(
    async (vehicle: { vehicleId: string; plate: string }) => {
      if (!client) return;
      await run(`retire:${vehicle.vehicleId}`, async () => {
        const r = await client.api.retireVehicle(vehicle.vehicleId);
        if (r.error) return fail(r.error);
        pushToast({ tone: 'ok', icon: 'truck', title: t('fleet.vehicles.soldDone', { plate: vehicle.plate }) });
        await refresh();
      });
    },
    [client, run, fail, pushToast, refresh],
  );

  /** 2026-11-21 — a vehicle's plate corrected by its office (the owner: "a mistake in the number plate"); the plate it had is kept on it. */
  const correctPlate = useCallback(
    async (vehicle: { vehicleId: string; plate: string }, plate: string) => {
      if (!client) return;
      await run(`plate:${vehicle.vehicleId}`, async () => {
        const r = await client.api.correctPlate(vehicle.vehicleId, plate);
        if (r.error) return fail(r.error);
        pushToast({ tone: 'ok', icon: 'truck', title: t('fleet.vehicles.plateSaved', { plate: r.data?.plate ?? plate }), detail: t('fleet.vehicles.plateSavedDetail') });
        await refresh();
      });
    },
    [client, run, fail, pushToast, refresh],
  );

  /** 2026-11-13 — the loading equipment a vehicle carries, said by its office: the whole list (the owner: "build loading equipment"). */
  const setVehicleEquipment = useCallback(
    async (vehicle: { vehicleId: string; plate: string }, equipment: string[]) => {
      if (!client) return;
      await run(`equipment:${vehicle.vehicleId}`, async () => {
        const r = await client.api.setVehicleEquipment(vehicle.vehicleId, equipment);
        if (r.error) return fail(r.error);
        pushToast({ tone: 'ok', icon: 'truck', title: t('equipment.saved', { plate: vehicle.plate }), detail: equipmentWords(equipment, t) || t('equipment.none') });
        await refresh();
      });
    },
    [client, run, fail, pushToast, refresh],
  );

  /** FP4 — record a vehicle's papers. The DATE is the switch: the day after it passes, the vehicle is off the road. */
  const setVehiclePapers = useCallback(
    async (vehicleId: string, documents: { insuranceRef?: string; insuranceExpiresAt?: string; inspectionRef?: string; inspectionExpiresAt?: string; registrationCountry?: string; trailerPlate?: string; yellowCardNumber?: string; yellowCardExpiresAt?: string; customsLicenceKind?: 'C28' | 'C40'; customsLicenceNumber?: string; customsLicenceExpiresAt?: string }) => {
      if (!client) return;
      await run('papers:' + vehicleId, async () => {
        const r = await client.api.setVehicleDocuments(vehicleId, documents);
        if (r.error) return fail(r.error);
        pushToast({ tone: 'ok', icon: 'check', title: t('fleet.toast.papersSaved'), detail: t('fleet.toast.papersSavedDetail') });
        await refresh();
      });
    },
    [client, run, fail, pushToast, refresh],
  );

  /**
   * Send the company's OWN renewed licence or policy — the image and the date the office read off it.
   *
   * Answers the refusal rather than posting it to the screen's error slot: this is sent from a sheet, and
   * an error drawn behind the sheet is an error nobody sees while the button looks like it did nothing.
   */
  const sendOwnPaper = useCallback(
    async (body: { kind: 'operator_licence' | 'carrier_insurance'; copyRef: string; expiresAt: string; reference?: string }): Promise<SbgError | null> => {
      if (!client || !managerDid) return null;
      let error = null as SbgError | null;
      await run('ownPaper', async () => {
        const r = await client.api.sendOwnPaper(managerDid, body);
        if (r.error) {
          error = r.error;
          return;
        }
        pushToast({ tone: 'ok', icon: 'check', title: t('fleet.ownPapers.sentToast'), detail: t('fleet.ownPapers.sentToastDetail') });
        await refresh();
      });
      return error;
    },
    [client, managerDid, run, pushToast, refresh],
  );

  /**
   * OFFER A PLACE to a driver already on the network, by the phone number they sign in with. Resolves to the
   * refusal so the card can say it where the office typed ("no driver signs in with that number"); null means sent.
   */
  const offerPlace = useCallback(
    async (phone: string): Promise<SbgError | null> => {
      if (!client || !managerDid || !phone.trim()) return null;
      let refused: SbgError | null = null;
      await run('offer', async () => {
        const r = await client.api.offerPlace(managerDid, phone.trim());
        if (r.error) {
          refused = r.error;
          return;
        }
        setState((s) => ({ ...s, driverDuplicate: null }));
        pushToast({ tone: 'ok', icon: 'person', title: t('fleet.offers.sentToast'), detail: t('fleet.offers.sentToastDetail') });
        await refresh();
      });
      return refused;
    },
    [client, managerDid, run, pushToast, refresh],
  );

  /** Take an open offer back. The driver is told it is gone. */
  const withdrawOffer = useCallback(
    async (offerId: string) => {
      if (!client || !managerDid) return;
      await run('offer:' + offerId, async () => {
        const r = await client.api.withdrawOffer(managerDid, offerId);
        if (r.error) return fail(r.error);
        pushToast({ tone: 'info', icon: 'check', title: t('fleet.offers.withdrawnToast') });
        await refresh();
      });
    },
    [client, managerDid, run, fail, pushToast, refresh],
  );

  /**
   * TAKE A DRIVER OFF THE FLEET — with a reason they are shown. Resolves to the refusal (a load in their hands, a
   * run they are on) so the sheet can name what has to happen first; null means they are off.
   */
  const removeDriver = useCallback(
    async (driverDid: string, name: string, reason: RemovalReason, note: string): Promise<SbgError | null> => {
      if (!client || !managerDid) return null;
      let refused: SbgError | null = null;
      await run('remove:' + driverDid, async () => {
        const r = await client.api.removeDriver(managerDid, driverDid, { reason, ...(note.trim() ? { note: note.trim() } : {}) });
        if (r.error) {
          refused = r.error;
          return;
        }
        pushToast({ tone: 'ok', icon: 'person', title: t('fleet.remove.doneToast', { name }), detail: t('fleet.remove.doneDetail') });
        await refresh();
      });
      return refused;
    },
    [client, managerDid, run, pushToast, refresh],
  );

  /**
   * FP4 — record a driver's renewed licence. The new date is the whole of the renewal.
   *
   * Answers the refusal rather than posting it to the screen's error slot: this is saved from a sheet, and
   * an error drawn behind the sheet is an error nobody sees while the button looks like it did nothing.
   */
  /** 2026-11-10 — a driver's passport, for a load across the Moyale border: refused with the reason, shown on the sheet. */
  const recordPassport = useCallback(
    async (did: string, body: { name: string; number: string; country: string; expiresAt: string }): Promise<SbgError | null> => {
      if (!client) return null;
      let refused: SbgError | null = null;
      await run('passport:' + did, async () => {
        const r = await client.api.recordPassport(did, body);
        if (r.error) {
          refused = r.error;
          return;
        }
        pushToast({ tone: 'ok', icon: 'check', title: t('fleet.toast.passportSaved'), detail: t('fleet.toast.passportSavedDetail') });
        await refresh();
      });
      return refused;
    },
    [client, run, pushToast, refresh],
  );

  /**
   * 2026-12-16 (E12) — THIS OFFICE CHECKED ONE OF ITS DRIVERS' CRIMINAL RECORD, where their country's law came to ask it after they joined:
   * ticked as at registration, kept with the office's name. Answers the refusal where there is one.
   */
  const checkRecord = useCallback(
    async (did: string, name: string): Promise<SbgError | null> => {
      if (!client) return null;
      let refused: SbgError | null = null;
      await run('record:' + did, async () => {
        const r = await recordChecked(client.client.sbg, did);
        if (r.error) {
          refused = r.error as SbgError;
          return;
        }
        pushToast({ tone: 'ok', icon: 'check', title: t('fleet.record.toast', { name }) });
        await refresh();
      });
      return refused;
    },
    [client, run, pushToast, refresh],
  );

  const renewLicence = useCallback(
    async (did: string, body: { number?: string; expiresAt: string }): Promise<SbgError | null> => {
      if (!client || !body.expiresAt) return null;
      let refused: SbgError | null = null;
      await run('licence:' + did, async () => {
        const r = await client.api.renewLicence(did, body);
        if (r.error) {
          refused = r.error;
          return;
        }
        pushToast({ tone: 'ok', icon: 'check', title: t('fleet.toast.licenceSaved'), detail: t('fleet.toast.licenceSavedDetail') });
        await refresh();
      });
      return refused;
    },
    [client, run, pushToast, refresh],
  );

  /**
   * The renewed card a driver sent is NOT ACCEPTED. The reason is this office's own sentence and the driver
   * is shown exactly it, so it is asked for here and refused empty by the server.
   */
  const refuseLicence = useCallback(
    async (did: string, name: string, reason: string): Promise<SbgError | null> => {
      if (!client || !reason.trim()) return null;
      let refused: SbgError | null = null;
      await run('licence:' + did, async () => {
        const r = await client.api.refuseLicenceRenewal(did, reason.trim());
        if (r.error) {
          refused = r.error;
          return;
        }
        pushToast({ tone: 'info', icon: 'check', title: t('fleet.card.refusedToast'), detail: t('fleet.card.refusedToastDetail', { name }) });
        await refresh();
      });
      return refused;
    },
    [client, run, pushToast, refresh],
  );

  /**
   * The bytes of a card one of this fleet's drivers sent, for <AuthImage>. Its own door: the driver owns the
   * photograph, and the general media door answers only its owner and network staff.
   */
  const loadDriverCard = useCallback(
    (did: string, mediaId: string) => (client ? client.api.driverCard(did, mediaId) : Promise.resolve({ data: null, error: {} as unknown })),
    [client],
  );

  /** Put a load on a driver. The server applies every gate a claim would, and tells the driver. */
  const assignLoad = useCallback(
    async (freightId: string, driverDid: string, code: string, name: string) => {
      const did = stateRef.current.manager?.did;
      if (!client || !did) return;
      await run('assign:' + freightId, async () => {
        const r = await client.api.assign(did, { freightId, driverDid });
        if (r.error) return fail(r.error);
        pushToast({ tone: 'ok', icon: 'truck', title: t('fleet.dispatch.assigned', { code, name }), detail: t('fleet.dispatch.assignedDetail') });
        await fetchDispatchWith(driverDid, stateRef.current.dispatchRadius);
        await refresh();
      });
    },
    [client, run, fail, pushToast, fetchDispatchWith, refresh],
  );

  const couple = useCallback(async () => {
    if (!client) return;
    const f = stateRef.current.cForm;
    if (!f.driverDid || !f.vehicleId) return;
    await run('couple', async () => {
      // Says which vehicle; starts nothing. The shift is the driver's to start, with their PIN.
      const r = await client.api.suggestVehicle(f.driverDid, f.vehicleId);
      if (r.error) return fail(r.error);
      setState((s) => ({ ...s, cForm: { ...EMPTY_COUPLE } }));
      pushToast({ tone: 'ok', icon: 'route', title: t('fleet.toast.coupled'), detail: t('fleet.toast.coupledDetail') });
      await refresh();
    });
  }, [client, run, fail, pushToast, refresh]);

  /**
   * Put a running shift onto a corridor — the repair for a shift started without one.
   *
   * Without this the only way to add a corridor was to end the shift and start it again, which loses the
   * driver's day: the snooze, the declared road, everything that lives on the coupling.
   */
  const assignCorridor = useCallback(
    async (driverDid: string, corridorId: string) => {
      if (!client || !corridorId) return;
      await run(`corridor:${driverDid}`, async () => {
        const r = await client.api.assignCorridor(driverDid, corridorId);
        if (r.error) return fail(r.error);
        pushToast({ tone: 'ok', icon: 'route', title: t('fleet.toast.corridorSet'), detail: t('fleet.toast.corridorSetDetail') });
        await refresh();
      });
    },
    [client, run, fail, pushToast, refresh],
  );

  const setLForm = useCallback((p: Partial<LineForm>) => setState((s) => ({ ...s, lForm: { ...s.lForm, ...p } })), []);

  /**
   * F1 — propose a line this fleet runs. Re-reads afterwards: the line comes back PROPOSED, and the list is
   * where the fleet sees it waiting for the network rather than assuming it is live.
   */
  const proposeLine = useCallback(async () => {
    if (!client) return;
    const f = stateRef.current.lForm;
    if (lineBlocker(f, stateRef.current.corridors)) return;
    await run('line', async () => {
      const r = await client.api.proposeLine({
        originZone: f.originZone.trim(),
        destZone: f.destZone.trim(),
        ...(f.originPin ? { originPin: f.originPin } : {}),
        ...(f.destPin ? { destPin: f.destPin } : {}),
        vehicleType: f.vehicleType,
        ...(f.name.trim() ? { name: f.name.trim() } : {}),
        ...(f.schedule.trim() ? { schedule: f.schedule.trim() } : {}),
        ...(f.note.trim() ? { note: f.note.trim() } : {}),
      });
      if (r.error) return fail(r.error);
      setState((s) => ({ ...s, lForm: { ...EMPTY_LINE } }));
      pushToast({ tone: 'ok', icon: 'route', title: t('fleet.toast.lineProposed'), detail: t('fleet.toast.lineProposedDetail') });
      await refresh();
    });
  }, [client, run, fail, pushToast, refresh]);

  /** 2026-12-30 — our shops and hubs with their zones, and the zone of a tap: null where it could not be had. */
  const lineZones = useCallback(async () => {
    const r = await client?.api.lineZones();
    return !r || r.error ? null : narrow<LineZones>(r.data);
  }, [client]);
  const lineZoneAt = useCallback(
    async (point: GeoPoint) => {
      const r = await client?.api.lineZoneAt(point);
      return !r || r.error ? null : narrow<LineZoneAt>(r.data);
    },
    [client],
  );
  /** An end of one's own waiting line put elsewhere: null when it was, else what the server said. */
  const changeLineEnds = useCallback(
    async (corridorId: string, body: LineEndsBody): Promise<string | null> => {
      const r = await client?.api.changeLineEnds(corridorId, body);
      if (!r) return null;
      if (r.error) return refusalSentence(r.error);
      pushToast({ tone: 'ok', icon: 'route', title: t('fleet.toast.lineChanged') });
      await refresh();
      return null;
    },
    [client, pushToast, refresh],
  );

  const setRForm = useCallback((p: Partial<RunForm>) => setState((s) => ({ ...s, rForm: { ...s.rForm, ...p } })), []);

  /**
   * F3 — put a departure on one of this fleet's own lines.
   *
   * The datetime the form holds is a LOCAL wall-clock string, because that is what the person typing it
   * means: "leaves Tuesday at six" is six where the truck is. It converts to an instant here, once, rather
   * than being passed around half-resolved.
   */
  const declareRun = useCallback(async () => {
    if (!client || !managerDid) return;
    const f = stateRef.current.rForm;
    if (runBlocker(f)) return;
    await run('run', async () => {
      const r = await client.api.declareDeparture(managerDid, {
        corridorId: f.corridorId,
        vehicleId: f.vehicleId,
        leavesAt: new Date(f.leavesAt).toISOString(),
        // Blank means the whole truck, and the server reads that off the vehicle's own record.
        ...(Number(f.capacityKg) > 0 ? { capacityKg: Number(f.capacityKg) } : {}),
        ...(Number(f.capacityM3) > 0 ? { capacityM3: Number(f.capacityM3) } : {}),
        basis: f.basis,
        amount: Number(f.amount),
        ...(Number(f.minCharge) > 0 ? { minCharge: Number(f.minCharge) } : {}),
        ...(Number(f.km) > 0 ? { km: Number(f.km) } : {}),
        ...(Number(f.waitingPerHour) > 0 ? { freeMin: Number(f.freeMin), waitingPerHour: Number(f.waitingPerHour) } : {}),
        ...(f.settleMethod && f.settleWhen ? { settleMethod: f.settleMethod, settleWhen: f.settleWhen } : {}),
        // A blank limit means "not said"; a typed 0 means "I carry none". Two different facts, and the
        // one thing a forwarder most needs to be able to tell apart.
        ...(f.coverLimit.trim() !== '' ? { coverLimit: Number(f.coverLimit) } : {}),
        ...(f.coverPolicy.trim() ? { coverPolicy: f.coverPolicy.trim() } : {}),
        ...(f.note.trim() ? { note: f.note.trim() } : {}),
      });
      if (r.error) return fail(r.error);
      setState((s) => ({ ...s, rForm: { ...EMPTY_RUN } }));
      pushToast({ tone: 'ok', icon: 'clock', title: t('fleet.toast.runDeclared'), detail: t('fleet.toast.runDeclaredDetail') });
      await refresh();
    });
  }, [client, managerDid, run, fail, pushToast, refresh]);

  /** Say who is driving it. Separate from declaring, because space is sold before a roster exists. */
  const assignRunDriver = useCallback(
    async (departureId: string, driverDid: string) => {
      if (!client || !managerDid) return;
      await run(`run-driver:${departureId}`, async () => {
        const r = await client.api.assignDepartureDriver(managerDid, departureId, driverDid);
        if (r.error) return fail(r.error);
        await refresh();
      });
    },
    [client, managerDid, run, fail, refresh],
  );

  /**
   * Stop selling, mark it gone, or call it off — the last of which carries the reason the shippers are owed.
   *
   * Resolves TRUE only when it went through, so the confirmation sheet can stay open on a refusal with
   * everything typed into it still there.
   */
  const setRunStatus = useCallback(
    async (departureId: string, status: 'open' | 'closed' | 'departed' | 'cancelled'): Promise<boolean> => {
      if (!client || !managerDid) return false;
      let ok = false;
      await run(`run-status:${departureId}`, async () => {
        const r = await client.api.setDepartureStatus(managerDid, departureId, status);
        if (r.error) return fail(r.error);
        ok = true;
        await refresh();
      });
      return ok;
    },
    [client, managerDid, run, fail, refresh],
  );

  /*
   * THE THREE FINAL ANSWERS the call-off sheet can give: call it off, put another truck on it, or put another
   * driver on it. Each is done now or refused by name — nothing is left pending — and each answers the refusal
   * rather than posting it to the screen's error slot, because the sheet is in front of that slot.
   */
  const sheetAct = useCallback(
    async (key: string, call: () => Promise<{ error: SbgError | null }>, done: { title: string; detail?: string }): Promise<SbgError | null> => {
      let error = null as SbgError | null;
      await run(key, async () => {
        const r = await call();
        if (r.error) {
          error = r.error;
          return;
        }
        pushToast({ tone: 'ok', icon: 'check', ...done });
        await refresh();
      });
      return error;
    },
    [run, pushToast, refresh],
  );

  /** Call a run off with a coded reason, the office's words, and — for a closed road or border — where. */
  const callOffRun = useCallback(
    async (departureId: string, why: { reason?: RunCancelReason; note?: string; closureAt?: { lat: number; lng: number } }) =>
      client && managerDid
        ? sheetAct(`run-status:${departureId}`, () => client.api.setDepartureStatus(managerDid, departureId, 'cancelled', why), {
            title: t('fleet.callOff.doneToast'),
            detail: why.closureAt ? t('fleet.callOff.doneToastMapped') : t('fleet.callOff.doneToastDetail'),
          })
        : null,
    [client, managerDid, sheetAct],
  );

  /** Put another of this fleet's trucks on the run instead of calling it off. */
  const swapRunVehicle = useCallback(
    async (departureId: string, vehicleId: string, plate: string) =>
      client && managerDid
        ? sheetAct(`run-vehicle:${departureId}`, () => client.api.swapDepartureVehicle(managerDid, departureId, vehicleId), { title: t('fleet.callOff.swappedToast', { plate }) })
        : null,
    [client, managerDid, sheetAct],
  );

  /** Put another driver on the run instead of calling it off. The same roster the run card uses, answered in the sheet. */
  const rosterInstead = useCallback(
    async (departureId: string, driverDid: string, name: string) =>
      client && managerDid
        ? sheetAct(`run-driver:${departureId}`, () => client.api.assignDepartureDriver(managerDid, departureId, driverDid), { title: t('fleet.callOff.rosteredToast', { name }) })
        : null,
    [client, managerDid, sheetAct],
  );

  /**
   * ANSWERING A CLAIM, in the fleet’s own words.
   *
   * Never weighed by us and never settled through us — we did not take this payment and we carry no
   * cover. What the answer does is turn an accusation into a record both sides can take somewhere.
   */
  const answerClaim = useCallback(
    async (departureId: string, bookingId: string, answer: 'accepted' | 'refused', note: string): Promise<boolean> => {
      if (!client || !managerDid) return false;
      let ok = false;
      await run(`claim:${bookingId}`, async () => {
        const r = await client.api.answerBookingClaim(managerDid, departureId, bookingId, answer, note.trim() || undefined);
        if (r.error) return fail(r.error);
        ok = true;
        await refresh();
      });
      return ok;
    },
    [client, managerDid, run, fail, refresh],
  );

  /**
   * The office recording what its driver did at the door.
   *
   * The driver's own app is the ordinary place for this — they are the one standing there — but a run
   * finished on a phone with no signal has to be closable from a desk, and the office is already trusted
   * with the waiting clock for exactly that reason.
   */
  const markDelivered = useCallback(
    async (departureId: string, bookingId: string) => {
      if (!client) return;
      await run(`deliver:${bookingId}`, async () => {
        const r = await client.api.markDelivered(departureId, bookingId);
        if (r.error) return fail(r.error);
        await refresh();
      });
    },
    [client, run, fail, refresh],
  );

  /**
   * Give a shipper's space back, with the reason they are shown.
   *
   * Answers the refusal rather than posting it to the screen's error slot, for the same reason the papers
   * sheet does: this is sent from a sheet, and an error drawn behind it is one nobody sees.
   */
  const giveBackBooking = useCallback(
    async (departureId: string, bookingId: string, body: { reason: GiveBackReason; note?: string }): Promise<SbgError | null> => {
      if (!client) return null;
      let error = null as SbgError | null;
      await run(`giveback:${bookingId}`, async () => {
        const r = await client.api.giveBackBooking(departureId, bookingId, body);
        if (r.error) {
          error = r.error;
          return;
        }
        pushToast({ tone: 'ok', icon: 'check', title: t('fleet.giveBack.doneToast'), detail: t('fleet.giveBack.doneToastDetail') });
        await refresh();
      });
      return error;
    },
    [client, run, pushToast, refresh],
  );

  /**
   * F4 — record a load this fleet already had, so the space it fills stops being advertised.
   *
   * The form lives in the sheet rather than in this state, the way the shipper's side does: it is filled
   * and gone in one sitting, and a half-typed customer surviving a tab change would be a worse bug than
   * losing it. Resolves TRUE only when it went through, so the sheet can stay open on a refusal.
   */
  const addOwnLoad = useCallback(
    async (
      departureId: string,
      load: { customer: string; description: string; weightKg: number; volumeM3?: number; charge?: number },
    ): Promise<boolean> => {
      if (!client || !managerDid) return false;
      let ok = false;
      await run(`own-load:${departureId}`, async () => {
        const r = await client.api.addOwnLoad(managerDid, departureId, load);
        if (r.error) return fail(r.error);
        ok = true;
        pushToast({ tone: 'ok', icon: 'truck', title: t('fleet.toast.ownAdded'), detail: t('fleet.toast.ownAddedDetail', { customer: load.customer }) });
        await refresh();
      });
      return ok;
    },
    [client, managerDid, run, fail, pushToast, refresh],
  );

  /**
   * Let a waiting charge go, with a reason.
   *
   * Resolves TRUE only when it actually went through, so the sheet above can stay open on a refusal rather
   * than closing over an error nobody read.
   */
  const waiveWait = useCallback(
    async (departureId: string, bookingId: string, where: 'loading' | 'delivery', reason: string): Promise<boolean> => {
      if (!client || !managerDid || !reason.trim()) return false;
      let ok = false;
      await run(`waive:${bookingId}:${where}`, async () => {
        const r = await client.api.waiveWaiting(managerDid, departureId, bookingId, where, reason.trim());
        if (r.error) return fail(r.error);
        ok = true;
        await refresh();
      });
      return ok;
    },
    [client, managerDid, run, fail, refresh],
  );

  /** A haul the shipper pays the fleet for directly: the office says it was paid, the price agreed (the user, 2026-10-27:
   *  "Driver ticks 'paid'" — the driver, or the office of the fleet that carries it). The shipper sees it, with the time. */
  const sayPaid = useCallback(
    async (freightId: string) => {
      if (!client) return;
      await run(`paid:${freightId}`, async () => {
        const r = await client.api.paidDirect(freightId);
        if (r.error) return fail(r.error);
        pushToast({ tone: 'ok', icon: 'check', title: t('common.paidDirect.toast'), detail: t('common.paidDirect.toastDetail') });
        void fetchEarningsWith(stateRef.current.earnQuery);
      });
    },
    [client, run, fail, pushToast, fetchEarningsWith],
  );

  /** …or, delivered, NOT paid yet (2026-10-27): the shipper is told and sees it on the load. */
  const sayNotPaid = useCallback(
    async (freightId: string) => {
      if (!client) return;
      await run(`notpaid:${freightId}`, async () => {
        const r = await client.api.notPaidDirect(freightId);
        if (r.error) return fail(r.error);
        pushToast({ tone: 'info', icon: 'info', title: t('common.paidDirect.notPaidToast'), detail: t('common.paidDirect.notPaidToastDetail') });
        void fetchEarningsWith(stateRef.current.earnQuery);
      });
    },
    [client, run, fail, pushToast, fetchEarningsWith],
  );

  const uncouple = useCallback(
    async (driverDid: string) => {
      if (!client) return;
      await run(`uncouple:${driverDid}`, async () => {
        const r = await client.api.uncouple(driverDid);
        if (r.error) return fail(r.error);
        pushToast({ tone: 'ok', icon: 'check', title: t('fleet.toast.sessionEnded'), detail: t('fleet.toast.sessionEndedDetail') });
        await refresh();
      });
    },
    [client, run, fail, pushToast, refresh],
  );

  /* ------------------------------------------------------------ trips every week (2026-11-12) */

  const loadTrips = useCallback(async () => {
    if (!client) return;
    const r = await client.api.trips();
    if (!r.error) setState((s) => ({ ...s, trips: narrow<SavedTrip[]>(r.data) ?? [] }));
  }, [client]);

  const saveTrips = useCallback(
    async (bodies: Array<Record<string, unknown>>): Promise<SbgError | null> => {
      if (!client) return null;
      for (const body of bodies) {
        const r = await client.api.saveTrip(body);
        if (r.error) {
          await loadTrips();
          return r.error;
        }
      }
      pushToast({ tone: 'ok', icon: 'check', title: t('fleet.toast.tripSaved'), detail: t('fleet.toast.tripSavedDetail') });
      await loadTrips();
      return null;
    },
    [client, pushToast, loadTrips],
  );

  const tripAct = useCallback(
    async (write: () => Promise<{ error?: SbgError | null }>) => {
      await run('trip', async () => {
        const r = await write();
        if (r.error) return fail(r.error);
        await loadTrips();
      });
    },
    [run, fail, loadTrips],
  );

  const geocodePlace = useCallback(
    async (q: string) => {
      if (!client || !q.trim()) return null;
      const r = await client.api.geocodePlace(q.trim());
      return r.error || !r.data ? null : (r.data as unknown as { location: { lat: number; lng: number }; confidence: 'exact' | 'approx' | 'fallback'; matched?: string });
    },
    [client],
  );

  return {
    state,
    /** Which half-filled forms are back on their screens. */
    formsBack: { driver: driverForm.back, vehicle: vehicleForm.back, run: runForm.back },
    // The raw client, for the shared account menu — the account is the PERSON, so the surface behind it
    // is the same one every other app talks to and this app holds no opinion about it.
    sbg: client?.client.sbg ?? null,
    actions: {
      /** 2026-11-20 — what a partner company owes this fleet for its drivers' road, named (the payments plan, 3a). */
      partnerOwed: () => (client ? client.api.partnerOwed() : Promise.resolve({ data: null, error: null })),
      /** 2026-12-22 — every payment SeeBuyGet sent this fleet, a page at a time (money slice 2). */
      payouts: (offset: number) => {
        const did = stateRef.current.manager?.did;
        return client && did ? client.api.payouts(did, offset) : Promise.resolve({ data: null, error: null });
      },
      loadTrips,
      saveTrips,
      skipTrip: (tripId: string, day: string, skip: boolean) => (client ? tripAct(() => client.api.skipTrip(tripId, day, skip) as never) : Promise.resolve()),
      pauseTrip: (tripId: string, paused: boolean) => (client ? tripAct(() => client.api.pauseTrip(tripId, paused) as never) : Promise.resolve()),
      removeTrip: (tripId: string) => (client ? tripAct(() => client.api.removeTrip(tripId) as never) : Promise.resolve()),
      geocodePlace,
      refresh,
      refreshMap,
      signIn,
      findCompany,
      clearCompany,
      signOut,
      findMyFleets,
      signInToFleet,
      computerConnected,
      loadFleetCode,
      rotateFleetCode,
      changeMyPin,
      go,
      setVForm,
      setDForm,
      setCForm,
      uploadPhoto,
      loadMedia,
      deleteMedia,
      submitVehicle,
      submitDriver,
      offerPlace,
      withdrawOffer,
      removeDriver,
      submitKyc,
      setKyc,
      sendBadgePhoto,
      badgePhotoShown,
      setVehiclePrice,
      setVehicleEnergy,
      correctPlate,
      retireVehicle,
      setVehicleEquipment,
      setVehiclePapers,
      sendOwnPaper,
      giveBackBooking,
      callOffRun,
      swapRunVehicle,
      rosterInstead,
      renewLicence,
      recordPassport,
      checkRecord,
      refuseLicence,
      loadDriverCard,
      couple,
      uncouple,
      assignCorridor,
      /** CV3 — read-only conversations the fleet's drivers shared (null until signed in). */
      chatApi: client?.conversations ?? null,
      /** The office's own inbox and push — the bell in the top bar. Null while signed out, which keeps it inert. */
      notifications: client?.notifications ?? null,
      setLForm,
      proposeLine,
      lineZones,
      lineZoneAt,
      changeLineEnds,
      setRForm,
      declareRun,
      assignRunDriver,
      setRunStatus,
      markDelivered,
      answerClaim,
      addOwnLoad,
      waiveWait,
      queryEarnings,
      exportEarnings,
      exportShifts,
      clearError,
      vehicleManifest,
      vehicleManifestCsv,
      sayPaid,
      sayNotPaid,
      openDispatch,
      openPapers,
      papersShown,
      inviteShown,
      setDispatchDriver,
      setDispatchRadius,
      assignLoad,
      /** FP2 — the consignment note of a haul one of this fleet's drivers carried. */
      freightNote: (freightId: string) => client!.api.freightNote(freightId),
      pushToast,
      dismissToast,
    },
  };
}

export type FleetActions = ReturnType<typeof useFleetApp>['actions'];
