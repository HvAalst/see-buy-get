import { AppLayer } from '../../shared/ui/AppLayer';
import { EarningsScreen } from './screens/EarningsScreen';
import { recordContractFor } from './contractAsk';
import { goToInvitation } from '../../shared/invitation';
import { AgreementGate } from '../../shared/documents/Agreement';
import { BootScreen } from '../../shared/ui/BootScreen';
import { useRegisterSW } from 'virtual:pwa-register/preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { onLaunch } from '../../shared/launch';
import type { LessonAsk } from '../../shared/learn/LearnPlayer';
import { ConnectivityNote, BottomNav, Button, Checklist, Icon, NotificationBell, Pill, TopBar, type NavItem } from '../../shared/ui';
import { AccountMenu } from '../../shared/account/AccountMenu';
import { useAccount } from '../../shared/account/useAccount';
import { ArchiveSection } from '../../shared/archive/ArchiveSection';
import { useArchive } from '../../shared/archive/useArchive';
import { useDestination, type DestinationApiState } from '../../shared/archive/useDestination';
import { useT } from '../../shared/i18n';
import { DashboardScreen } from './screens/DashboardScreen';
import { DriversScreen } from './screens/DriversScreen';
import { LinesScreen } from './screens/LinesScreen';
import { RunsScreen } from './screens/RunsScreen';
import { SessionsScreen } from './screens/SessionsScreen';
import { SignInScreen } from './screens/SignInScreen';
import { VehiclesScreen } from './screens/VehiclesScreen';
import { SitesScreen } from './screens/SitesScreen';
import { DispatchScreen } from './screens/DispatchScreen';
import { OrdersScreen } from './screens/OrdersScreen';
import { SystemScreen } from './screens/SystemScreen';
import { LiveMapScreen } from './screens/LiveMapScreen';
import { useFleetApp, type FleetActions, type FleetState, type Screen } from './useFleetApp';
import type { SbgClient } from '../../lib/sbg';
import type { ArchiveApiState } from '../../shared/archive/useArchive';
import '../../shared/screens.css';
import './fleet.css';
import { cardsToRead, fleetWorkLine } from './logic';
import { screensOf, useScreenNav } from '../../shared/nav';
import { NavScreen } from '../../shared/ui/NavScreen';

// 2026-11-02 — Back, as an app means it (shared/nav.ts): the dashboard is home, the tab bar's screens swap in place,
// what is reached from the dashboard (earnings, a dispatch, the notes, its own system) comes in over it, and a shortcut
// may open any screen.
const TABS: readonly Screen[] = ['vehicles', 'drivers', 'sessions', 'lines', 'runs', 'orders', 'sites'];
const LAUNCH = screensOf<Screen>({ dash: true, vehicles: true, drivers: true, sessions: true, lines: true, runs: true, orders: true, sites: true, earnings: true, dispatch: true, notes: true, system: true, live: true });

export function App() {
  const t = useT();
  const { state, actions , sbg, formsBack } = useFleetApp();
  // The person behind this account — their photo, PIN, address and page. The menu is ABSENT where the
  // sign-in is not a person at all (a store's shared secret), rather than opening onto a refusal.
  // 2026-11-19 — a fleet's office connects the fleet's Mollie account here (the payments plan, part 2).
  const account = useAccount(sbg, state.phase === 'ready', { mollie: true });
  // The paperwork behind the money: every consignment note this fleet carried, frozen at each signature.
  // Loaded only once the office opens it — a carrier's archive is history, not something to fetch at boot.
  const archive = useArchive(sbg, state.phase === 'ready' && state.screen === 'notes');
  const destination = useDestination(sbg, state.phase === 'ready' && state.screen === 'notes');
  const sw = useRegisterSW();
  const [needRefresh] = sw.needRefresh;
  // P3 — the plan board is read at a desk: it asks for the width while it is open.
  const [wide, setWide] = useState(false);
  const nav = useScreenNav<Screen>({
    screen: state.screen,
    home: 'dash',
    tabs: TABS,
    ready: state.phase === 'ready',
    go: actions.go,
    launch: LAUNCH,
    // A dispatch opened from the icon is opened as a shift row opens it: with its drivers fetched, for whoever was last chosen.
    open: (to) => (to === 'dispatch' ? actions.openDispatch() : actions.go(to)),
  });
  // 2026-12-09 — ONE VEHICLE FROM A NOTICE (w4-console 1): `?vehicle=<id>` — an office hand-over not confirmed at the meeting —
  // opens Vehicles and that vehicle's upkeep sheet, where the hand-over is: one tap from the bell, or from the phone's notification.
  const [careAsk, setCareAsk] = useState<{ vehicleId: string; at: number } | null>(null);
  // The listener is set once; it goes through the latest `go`, as tower/openFromLink.ts does, never the first render's.
  const goLatest = useRef(actions.go);
  goLatest.current = actions.go;
  useEffect(
    () =>
      onLaunch('vehicle', (vehicleId) => {
        goLatest.current('vehicles');
        setCareAsk({ vehicleId, at: Date.now() });
      }),
    [],
  );
  // 2026-12-15 — a lesson asked for by a link (`?lesson=<id>`: a practice round coming back, or a notice): the Fleet screen, and
  // Learn on it at that lesson. Listened for once the office is open, so the link waits through the sign-in (shared/launch.ts).
  const [lessonAsk, setLessonAsk] = useState<LessonAsk | null>(null);
  const ready = state.phase === 'ready';
  useEffect(() => {
    if (!ready) return;
    return onLaunch('lesson', (asked) => {
      goLatest.current('dash');
      setLessonAsk({ ...asked, at: Date.now() });
    });
  }, [ready]);

  // 2026-12-28 — a business's invitation to a contract, opened on this phone or computer: Orders opens on the contracts, once.
  useEffect(() => {
    if (ready && goToInvitation('carrier')) goLatest.current('orders');
  }, [ready]);

  if (state.phase === 'outdated') return <UpdateGate />;
  if (state.phase === 'boot') return <Boot />;

  if (state.phase === 'signin') {
    return (
      <div class="app app--sections">
        <TopBar title={t('fleet.appTitle')} subtitle={t('fleet.signInSubtitle')} />
        <main class="app__scroll app__scroll--nonav">
          {/* 2026-11-02 — what every installed app has: the call to install, what is shared to it, its gestures. */}
          <AppLayer app="fleet" chats={null} />
          <SignInScreen actions={actions} error={state.error} busy={state.busy === 'signin'} company={state.company} />
        </main>
        <Toasts state={state} actions={actions} noNav />
      </div>
    );
  }

  const onShift = state.dashboard?.sessions.active ?? 0;
  // A badge of open runs, which is the one number on this tab that changes on its own — a shipper booking
  // space is somebody else acting on the fleet's behalf, and the office should see it without looking.
  const openRuns = state.departures.filter((d) => d.status === 'open').length;
  // And the cards drivers have sent: each is a driver off the road, or about to be, until the office reads it.
  const cards = cardsToRead(state.drivers);

  const tabs: NavItem<Screen>[] = [
    { key: 'dash', label: t('fleet.nav.dash'), icon: 'grid' },
    { key: 'vehicles', label: t('fleet.nav.vehicles'), icon: 'truck' },
    { key: 'drivers', label: t('fleet.nav.drivers'), icon: 'person', badge: cards || undefined },
    { key: 'sessions', label: t('fleet.nav.sessions'), icon: 'route', badge: onShift || undefined },
    { key: 'lines', label: t('fleet.nav.lines'), icon: 'repeat' },
    // F3 — its own tab, not a section under Lines. Drawing a line is setup, once per road; putting a
    // departure on one is the weekly work, and burying this week's run under that form inverts the two.
    { key: 'runs', label: t('fleet.nav.runs'), icon: 'clock', badge: openRuns || undefined },
    // P1 — the orders arriving under its contracts, by the day they must arrive: what the office plans from.
    { key: 'orders', label: t('fleet.nav.orders'), icon: 'box' },
    // Where the fleet works from: its depots and yards, and who works from each.
    { key: 'sites', label: t('fleet.nav.sites'), icon: 'pin' },
  ];

  return (
    <div class="app app--sections">
      <TopBar
        title={t('fleet.appTitle')}
        subtitle={state.screen === 'live' ? t('fleet.live.title') : fleetWorkLine(state.dashboard, t)}
        subtitleHint={state.manager?.company}
        onBack={state.screen === 'dash' ? undefined : nav.back}
        backLabel={nav.backTo && nav.backTo !== 'dash' ? t('common.back') : t('fleet.backLabel')}
        end={
          <>
            {/* The office's inbox. Until this existed, everything the server addressed to a fleet — a load
                handed back, and now space sold and claims to answer — landed in an inbox no screen opened. */}
            <NotificationBell
              api={actions.notifications}
              act={(it) =>
                it.kind === 'contract_asked' && typeof it.data?.entityId === 'string'
                  ? {
                      label: t('fleet.contracts.recordFor', { name: String(it.data.name ?? '') }),
                      run: () => {
                        recordContractFor({ entityId: String(it.data!.entityId), name: String(it.data!.name ?? '') });
                        actions.go('orders');
                      },
                    }
                  : null
              }
            />
            {needRefresh ? (
              <button
                type="button"
                class="topbar__lead"
                onClick={() => void sw.updateServiceWorker(true)}
                aria-label={t('fleet.update.aria')}
                title={t('fleet.update.title')}
              >
                <Icon name="refresh" size={24} />
              </button>
            ) : null}
            <Pill tone={onShift ? 'ok' : 'idle'} dot>
              {t('fleet.onShift', { count: onShift })}
            </Pill>
            {/* Last in the bar: live state first, the place you visit last. */}
            <AccountMenu api={account} app="fleet" onSignOut={actions.signOut} tips={state.manager?.did} />
          </>
        }
      />

      <main class={'app__scroll' + ((wide && state.screen === 'orders') || state.screen === 'live' ? ' app__scroll--wide' : '')}>
        {/* 2026-11-02 — what every installed app has: the call to install, what is shared to it, its gestures. */}
        <AppLayer app="fleet" chats={actions.chatApi} onRefresh={actions.refresh} />
        <ConnectivityNote stale={state.stale} />
        <NavScreen nav={nav}>
          {state.screen === 'orders' ? (
            <OrdersScreen sbg={sbg} managerDid={state.manager?.did} who={state.manager?.did} onWide={setWide} />
          ) : (
            <ScreenRouter screen={state.screen} state={state} actions={actions} formsBack={formsBack} archive={archive} destination={destination} sbg={sbg} careAsk={careAsk} onCareShown={() => setCareAsk(null)} lessonAsk={lessonAsk} noPin={account.account?.hasPin === false} />
          )}
        </NavScreen>
      </main>

      <BottomNav<Screen> items={tabs} active={state.screen} onSelect={(key) => actions.go(key)} labels={false} />

      <Toasts state={state} actions={actions} />
      {/* What they agreed to, asked again when a version since asks it, or first when somebody else signed them up (2026-10-25). */}
      <AgreementGate sbg={state.phase === 'ready' ? sbg : null} onSignOut={actions.signOut} />
    </div>
  );
}

function ScreenRouter({ screen, state, actions, formsBack, archive, destination, sbg, careAsk, onCareShown, lessonAsk, noPin }: { screen: Screen; state: FleetState; actions: FleetActions; formsBack: { driver: boolean; vehicle: boolean; run: boolean }; archive: ArchiveApiState; destination: DestinationApiState; sbg: SbgClient | null; careAsk: { vehicleId: string; at: number } | null; onCareShown: () => void; lessonAsk: LessonAsk | null; noPin: boolean }) {
  switch (screen) {
    case 'notes':
      return (
        <div class="scr">
          <ArchiveSection archive={archive} destination={destination} />
        </div>
      );
    case 'vehicles':
      return <VehiclesScreen state={state} actions={actions} back={formsBack.vehicle} sbg={sbg} careAsk={careAsk} onCareShown={onCareShown} />;
    case 'sites':
      return <SitesScreen state={state} sbg={sbg} />;
    case 'drivers':
      return <DriversScreen state={state} actions={actions} back={formsBack.driver} sbg={sbg} />;
    case 'sessions':
      return <SessionsScreen state={state} actions={actions} sbg={sbg} />;
    case 'lines':
      return <LinesScreen state={state} actions={actions} />;
    case 'runs':
      return <RunsScreen state={state} actions={actions} back={formsBack.run} />;
    case 'earnings':
      return <EarningsScreen state={state} actions={actions} sbg={sbg} />;
    case 'dispatch':
      return <DispatchScreen state={state} actions={actions} />;
    // 2026-12-26 — where every vehicle on a shift is now. Reached from the top of the dashboard, never a tab of its own.
    case 'live':
      return <LiveMapScreen sbg={sbg} did={state.manager?.did} dashboard={state.dashboard} hazards={state.hazards} stream={state.stream} onVehicles={() => actions.go('vehicles')} drivers={state.drivers} assignments={state.assignments} manifest={actions} />;
    // Round 11 — its own transport system, told of its work. Reached from the dashboard, never a tab of its own.
    case 'system':
      return <SystemScreen sbg={sbg} managerDid={state.manager?.did} />;
    default:
      return <DashboardScreen state={state} actions={actions} sbg={sbg} lessonAsk={lessonAsk} noPin={noPin} />;
  }
}

function Toasts({ state, actions, noNav }: { state: FleetState; actions: FleetActions; noNav?: boolean }) {
  if (state.toasts.length === 0) return null;
  return (
    <div class={`toasts${noNav ? ' toasts--nonav' : ''}`} role="status" aria-live="polite">
      {state.toasts.map((t) => (
        <button type="button" class="toast" key={t.id} onClick={() => actions.dismissToast(t.id)}>
          {t.icon ? <Icon name={t.icon} size={20} class="toast__ic" /> : null}
          <span>
            <span class="toast__t">{t.title}</span>
            {t.detail ? <span class="toast__d">{` ${t.detail}`}</span> : null}
          </span>
        </button>
      ))}
    </div>
  );
}

function Boot() {
  const t = useT();
  return <BootScreen text={t('fleet.boot')} />;
}

function UpdateGate() {
  const t = useT();
  return (
    <div class="gate">
      <Icon name="arrowUp" size={46} class="gate__glyph" />
      <h1 class="scr__title">{t('fleet.gate.title')}</h1>
      <p class="scr__lede">{t('fleet.gate.body')}</p>
      <Checklist items={[t('fleet.gate.safe'), t('fleet.gate.quick')]} />
      <Button onClick={() => location.reload()}>{t('fleet.gate.cta')}</Button>
    </div>
  );
}
