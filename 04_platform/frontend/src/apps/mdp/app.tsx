import { AppLayer } from '../../shared/ui/AppLayer';
import type { SbgClient } from '../../lib/sbg';
import { AgreementGate } from '../../shared/documents/Agreement';
import { BootScreen } from '../../shared/ui/BootScreen';
import { useRegisterSW } from 'virtual:pwa-register/preact';
import { ExplainerReset, OutboxNote, ConnectivityNote, BottomNav, Button, Checklist, FeedbackFlash, Icon, NotificationBell, PaperSheet, Pill, Sheet, TopBar, type NavItem } from '../../shared/ui';
import type { StaffAtCounter } from '../agent/staff';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { ParcelFinderContext, parcelFinderFor } from '../../shared/parcelFinder';
import { AccountMenu } from '../../shared/account/AccountMenu';
import { ChangePasswordSheet } from '../../shared/account/ChangePasswordSheet';
import { mdpConfig } from './api';
import { useAccount } from '../../shared/account/useAccount';
import { useT } from '../../shared/i18n';
import { fillingBags, floorOpen, homeSummary, unsortedAt } from './logic';
import { arrivalsAtTheDoor } from './arrivals';
import { ArrivalScreen } from './screens/ArrivalScreen';
import { ArrivalsScreen } from './screens/ArrivalsScreen';
import { AttentionScreen } from './screens/AttentionScreen';
import { DropScreen } from './screens/DropScreen';
import { HomeScreen } from './screens/HomeScreen';
import { LoadScreen } from './screens/LoadScreen';
import { NewToteScreen } from './screens/NewToteScreen';
import { RatesScreen } from './screens/RatesScreen';
import { SortScreen } from './screens/SortScreen';
import { SignInScreen } from './screens/SignInScreen';
import { LockScreen } from './screens/LockScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { useMdpApp, type MdpActions, type MdpState, type Screen } from './useMdpApp';
import { SwitchPerson, WhoIsWorking } from './screens/SwitchPerson';
import { useIdleReturn } from './idle';
import type { ScreenAsk } from './screens/WallScreensCard';
import { PrintScreen } from './screens/PrintScreen';
import { WallBoard, keepWall, wallKept } from './screens/WallBoard';
import { PairedWall } from './screens/PairedWall';
import { wallPageOf, wallScreenKept } from './wallScreen';
import { WALL_VERSION_ASK_MS } from './wallUpdate';
import { takeVersion } from '../../shared/takeVersion';
import { reloadWithSignal, useVersionFile } from '../../shared/versionFile';
import { TV_BASE, TV_OFF } from '../../shared/tv/tvCode';
import { DeskFloor, useDeskWidth } from './screens/DeskFloor';
import { deskShows, wallEnds, wallLosesRole, wallOffered } from './wall';
import '../../shared/screens.css';
import './mdp.css';
import { screensOf, useScreenNav } from '../../shared/nav';
import { onLaunch } from '../../shared/launch';
import type { LessonAsk } from '../../shared/learn/LearnPlayer';
import { NavScreen } from '../../shared/ui/NavScreen';

/** 2026-12-10 — this build's version, as the build wrote it (vite.config.ts); empty where none was (a test's run). */
declare const __SBG_BUILD__: string | undefined;
const OWN_BUILD = typeof __SBG_BUILD__ === 'string' ? __SBG_BUILD__ : '';

type Tab = 'home' | 'arrivals' | 'sort' | 'load';

// 2026-11-02 — Back, as an app means it (shared/nav.ts): the hub's home, the tab bar's screens swap in place, and a
// shortcut may open any screen but one arrival, which is opened from its list.
const TABS: readonly Screen[] = ['arrivals', 'sort', 'load'];
const LAUNCH = screensOf<Screen>({ home: true, drop: true, sort: true, load: true, newtote: true, rates: true, arrivals: true, arrival: true, settings: true, attention: true, print: true }).filter((s) => s !== 'arrival');

/** To another of our addresses, in place of this page: Back never lands on a page that only sends on. */
const goTo = (address: string) => window.location.replace(address);

/**
 * 2026-12-09 — THE HUB APP, OR A PAIRED WALL SCREEN (weakness A2). A screen on the floor connected to the hub shows its wall board by
 * itself, nobody signed in on it. 2026-12-24 — chosen by the address (`?wall`, where seebuyget.com/tv sends a hub's screen) and the
 * key it keeps; asked for with no key, it is seebuyget.com/tv that shows the code to connect it. Without `?wall` it is the Hub app.
 */
export function HubOrWallScreen({ go = goTo }: { go?: (address: string) => void } = {}) {
  const [page] = useState(() => wallPageOf(typeof location === 'undefined' ? '' : location.search, wallScreenKept()));
  useEffect(() => {
    if (page === 'connect') go(TV_BASE);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);
  if (page === 'connect') return null;
  if (page === 'board') return <WallScreenUpdated onOff={() => go(TV_OFF)} />;
  return <App onWallScreen={() => window.location.assign(TV_BASE)} />;
}

/**
 * 2026-12-09 — A WALL SCREEN, KEPT ON THE APP'S NEW VERSION (wallUpdate.ts): nobody taps the "new version" button on a wall, so the
 * screen asks every hour whether one waits, and takes it by itself in the hub's quiet hour at night, the floor still — the one place
 * a waiting version is taken without a tap. A person's phone or desk still takes it only when they tap.
 */
function WallScreenUpdated(props: { onOff: () => void }) {
  // 2026-12-10 — a browser that keeps no service worker (a television's, or one that refused it) learns of a new version from the
  // app's version.json instead, and takes it by reloading — only once its page answers, so a wall never shows a browser's error page.
  // 2026-12-24 — a board that fills the screen takes it in place, and goes on filling it (shared/takeVersion.ts): with a worker too,
  // whose new version then waits until the page is closed, and is the one that answers when it opens again.
  const [noWorker, setNoWorker] = useState(() => typeof navigator === 'undefined' || !('serviceWorker' in navigator));
  const sw = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (registration) window.setInterval(() => void registration.update().catch(() => undefined), WALL_VERSION_ASK_MS);
      else setNoWorker(true);
    },
    onRegisterError() {
      setNoWorker(true);
    },
  });
  const base = import.meta.env.BASE_URL;
  const fileWaits = useVersionFile(noWorker, OWN_BUILD, `${base}version.json`);
  const [waiting] = sw.needRefresh;
  const update = useMemo(
    () =>
      noWorker
        ? { waiting: fileWaits, apply: () => takeVersion(base, { reload: () => reloadWithSignal(base, (u, i) => fetch(u, i), () => window.location.reload()) }) }
        : { waiting, apply: () => takeVersion(base, { reload: () => sw.updateServiceWorker(true) }) },
    [noWorker, fileWaits, waiting], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return <PairedWall {...props} update={update} />;
}

/** The Hub app: its sign-in, its floor and its screens. `onWallScreen` opens the page that connects a wall screen, from the sign-in. */
export function App({ onWallScreen }: { onWallScreen?: () => void } = {}) {
  const t = useT();
  const { state, actions , sbg, notifications, paper } = useMdpApp();
  // The person behind this account — their photo, PIN, address and page. The menu is ABSENT where the
  // sign-in is not a person at all (a store's shared secret), rather than opening onto a refusal.
  // A hub's people sign in as the hub: there is no account of theirs behind the hub's menu.
  const account = useAccount(sbg, state.phase === 'ready' && !state.staff);
  // Round 32 — a store parcel's GS1 barcode scanned at the sort finds the parcel, for what stands at this hub.
  const parcelFinder = useMemo(() => (sbg ? parcelFinderFor(sbg) : null), [sbg]);
  // A hub signs in with an email and a password, not a PIN — the menu offers that credential instead.
  const [passwordOpen, setPasswordOpen] = useState(false);
  const sw = useRegisterSW();
  const [needRefresh] = sw.needRefresh;
  // 2026-12-05 — "People on the floor" asked for by its notice (`?go=people`: the hub's own sign-in typed too many wrong badge
  // codes today), opened in one tap — on the hub's settings, where the sheet is since 2026-12-08.
  const [peopleAsk, setPeopleAsk] = useState<number | null>(null);
  // 2026-12-09 — its name, asked for by the notice that SeeBuyGet refused a name (`?go=name`): opened on its settings, in one tap.
  const [nameAsk, setNameAsk] = useState<number | null>(null);
  // 2026-12-09 (w6-hub round 2) — its pin, asked for by the notice sent when it sent its papers from its address (`?go=pin`).
  const [pinAsk, setPinAsk] = useState<number | null>(null);
  // 2026-12-10 — its clock, asked for by the notice that the clock its owner chose is no longer its country's (`?go=clock`).
  const [clockAsk, setClockAsk] = useState<number | null>(null);
  // 2026-12-15 — a lesson asked for by a link (`?lesson=<id>`: a practice round coming back, or a notice): Hub settings open, and
  // Learn on them at that lesson. Listened for once the hub is open, so the link waits through the sign-in (shared/launch.ts).
  const [lessonAsk, setLessonAsk] = useState<LessonAsk | null>(null);
  const ready = state.phase === 'ready';
  // Written without an early exit: the shared navigation's hook below must come first (shared/nav.guard.test.ts).
  useEffect(
    () =>
      ready
        ? onLaunch('lesson', (asked) => {
            actions.go('settings');
            setLessonAsk({ ...asked, at: Date.now() });
          })
        : undefined,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready],
  );
  // 2026-12-24 — the code a television shows, scanned with the phone's own camera (`?screen=<code>`, from seebuyget.com/tv): Hub
  // settings open, and on them the sheet that connects it, the code filled in. It waits through the sign-in, as a lesson does.
  const [screenAsk, setScreenAsk] = useState<ScreenAsk | null>(null);
  useEffect(
    () =>
      ready
        ? onLaunch('screen', (code) => {
            actions.go('settings');
            setScreenAsk({ code, at: Date.now() });
          })
        : undefined,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready],
  );
  // 2026-12-08 — SWITCHING PERSON on the hub's shared phone (hub plan part 7): the next person's number and PIN, the hub left open.
  const [switching, setSwitching] = useState(false);
  // …put down when the screen under it changes: the phone's Back, the top bar's arrow and the tab bar each leave it.
  useEffect(() => setSwitching(false), [state.screen]);
  const nav = useScreenNav<Screen>({
    screen: state.screen,
    home: 'home',
    tabs: TABS,
    ready: state.phase === 'ready',
    go: actions.go,
    // Back from one arrival to the list puts the arrival down, as the list's own way out of it always did.
    back: (to, from) => (from === 'arrival' && to === 'arrivals' ? actions.openArrival(null) : actions.go(to)),
    launch: LAUNCH,
    other: (key) => {
      if (key !== 'people' && key !== 'name' && key !== 'pin' && key !== 'clock') return;
      actions.go('settings');
      // 2026-12-16 (round 3, N1) — one chain, one sheet: `pin` fell through to the people sheet too, two sheets opened by one tap.
      if (key === 'pin') setPinAsk(Date.now());
      else if (key === 'clock') setClockAsk(Date.now());
      else if (key === 'name') setNameAsk(Date.now());
      else setPeopleAsk(Date.now());
    },
  });
  // 2026-12-09 — THE WALL BOARD (hub plan part 8): this tab shows nothing but the floor at a glance, kept for the tab across a
  // reload. Opened by the owner or a supervisor, asked first; its one way off signs this screen out. A sign-in that ends ends it.
  const [wall, setWall] = useState<string | null>(() => wallKept());
  const [wallAsk, setWallAsk] = useState(false);
  useEffect(() => {
    if (!wall || !wallEnds(state.phase)) return;
    keepWall(null);
    setWall(null);
  }, [state.phase, wall]);
  // 2026-12-09 — the supervisor who opened it made a clerk (the hub's live view, weakness A): a clerk never opens the wall board,
  // and its one way off signs the screen out — said on the sign-in screen, in their language.
  useEffect(() => {
    if (!wall || state.phase !== 'ready' || !wallLosesRole(state.staff)) return;
    keepWall(null);
    setWall(null);
    actions.signOutSaying(t('mdp.live.wallClosed'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.staff, state.phase, wall]);
  const leaveWall = () => {
    keepWall(null);
    setWall(null);
    actions.signOut();
  };
  // 2026-12-09 — A DESK (hub plan part 8): on a wide screen the scanning on one side and the floor on the other; a phone keeps its
  // own layout.
  const desk = useDeskWidth();
  // 2026-12-09 — A SHARED PHONE LEFT ALONE (the owner's answer H7): one of the hub's people, 30 minutes with no tap, and the phone
  // asks who is working — never while something sent waits for its answer, never on a wall board (idle.ts).
  useIdleReturn({ on: state.phase === 'ready' && Boolean(state.staff) && !wall, inFlight: Boolean(state.busy), onIdle: actions.idleOut });

  if (state.phase === 'outdated') return <UpdateGate />;
  if (state.phase === 'boot') return <Boot />;

  // 2026-12-08 — the hub's sign-in kept on this confirmed phone, opened by its fingerprint, face or PIN (hub plan part 2, D3).
  if (state.phase === 'locked') {
    return (
      <div class="app app--sections">
        <TopBar title={t('mdp.appTitle')} subtitle={t('mdp.appSubtitleSignin')} />
        <main class="app__scroll app__scroll--nonav">
          {/* What every installed app has first in a scroll area: the call to install, what is shared to it, its gestures. */}
          <AppLayer app="mdp" />
          <LockScreen actions={actions} name={state.locked?.name ?? ''} error={state.error} busy={state.busy === 'unlock'} />
        </main>
        <Toasts state={state} actions={actions} noNav />
      </div>
    );
  }

  // 2026-12-09 — "Who is working?" (H7): the person left was signed out; the next signs in with their number and PIN, onto this hub.
  if (state.phase === 'signin' && state.whoIsWorking) {
    return (
      <div class="app app--sections">
        <TopBar title={t('mdp.appTitle')} subtitle={t('mdp.appSubtitleSignin')} />
        <main class="app__scroll app__scroll--nonav">
          {/* What every installed app has first in a scroll area: the call to install, what is shared to it, its gestures. */}
          <AppLayer app="mdp" />
          <WhoIsWorking hubDid={state.whoIsWorking.hubDid} onHub={actions.leaveWhoIsWorking} onSession={actions.enterAsStaff} />
        </main>
        <Toasts state={state} actions={actions} noNav />
      </div>
    );
  }

  if (state.phase === 'signin') {
    return (
      <div class="app app--sections">
        <TopBar title={t('mdp.appTitle')} subtitle={t('mdp.appSubtitleSignin')} />
        <main class="app__scroll app__scroll--nonav">
          {/* 2026-11-02 — what every installed app has: the call to install, what is shared to it, its gestures. */}
          <AppLayer app="mdp" />
          <SignInScreen actions={actions} error={state.error} busy={state.busy === 'signin'} deviceAsk={state.deviceAsk} />
          {/* 2026-12-09 — a screen for the floor's wall: nobody signs in on it; seebuyget.com/tv shows the code that connects it. */}
          {onWallScreen ? (
            <p class="wallpair__offer">
              <Button variant="link" icon="tv" full={false} onClick={onWallScreen}>
                {t('mdp.wallScreen.offer')}
              </Button>
            </p>
          ) : null}
        </main>
        <Toasts state={state} actions={actions} noNav />
      </div>
    );
  }

  // 2026-12-09 — this tab is the hub's wall board: only the board, nothing to tap but the way off, which signs it out.
  if (wall) return <WallBoard sbg={sbg} hub={state.hub} onLeave={leaveWall} live={state.live} />;

  const unsorted = state.hub ? unsortedAt(state.inbound, state.hub.mdpId).length : 0;
  const deskOn = deskShows({ wide: desk, screen: state.screen, open: floorOpen(state.hub), switching });
  const tab: Tab =
    state.screen === 'sort' || state.screen === 'drop'
      ? 'sort'
      : state.screen === 'load' || state.screen === 'newtote'
        ? 'load'
        : state.screen === 'arrivals' || state.screen === 'arrival'
          ? 'arrivals'
          : 'home';
  // Reading B — what stores bring in bulk and is at the door now: being scanned in, late, due today.
  const atTheDoor = arrivalsAtTheDoor(state.arrivals);

  const tabs: NavItem<Tab>[] = [
    { key: 'home', label: t('mdp.nav.home'), icon: 'grid' },
    { key: 'arrivals', label: t('mdp.nav.arrivals'), icon: 'truck', badge: atTheDoor || undefined },
    { key: 'sort', label: t('mdp.nav.sort'), icon: 'scan', badge: unsorted || undefined },
    { key: 'load', label: t('mdp.nav.bags'), icon: 'bag' },
  ];

  return (
    <ParcelFinderContext.Provider value={parcelFinder}>
    <div class="app app--sections">
      <TopBar
        title={t('mdp.appTitle')}
        // The SAME summary the home screen prints, from the same loaded data — the bar and the tiles
        // under it can never report different numbers because there is only one computation.
        subtitle={state.hub ? homeSummary(unsortedAt(state.inbound, state.hub.mdpId).length, fillingBags(state.totes).length, t) : undefined}
        subtitleHint={state.hub?.name}
        // The arrow does what the phone's Back does (2026-11-02): one arrival goes back to the list it was opened from,
        // every other screen to the one before it — the hub's home, mostly.
        onBack={state.screen === 'home' ? undefined : nav.back}
        backLabel={nav.backTo === 'arrivals' ? t('mdp.backToArrivals') : nav.backTo && nav.backTo !== 'home' ? t('common.back') : t('mdp.backToHub')}
        end={
          <>
            {/* 2026-11-02 — the hub's bell: first in the bar, as the shop's is. */}
            <NotificationBell api={notifications} />
            {needRefresh ? (
              <button
                type="button"
                class="topbar__lead"
                onClick={() => void sw.updateServiceWorker(true)}
                aria-label={t('mdp.update.aria')}
                title={t('mdp.update.title')}
              >
                <Icon name="refresh" size={24} />
              </button>
            ) : null}
            <Pill tone="ok" dot>
              {state.hub ? (state.hub.zones.length === 1 ? t('mdp.zoneOne', { count: state.hub.zones.length }) : t('mdp.zoneMany', { count: state.hub.zones.length })) : '…'}
            </Pill>
            {/* Last in the bar: live state first, the place you visit last. */}
            {state.staff ? (
              <StaffChip
                who={state.staff}
                tips={state.hub?.did}
                onSignOut={actions.signOut}
                onSettings={() => actions.go('settings')}
                onSwitch={() => setSwitching(true)}
                // 2026-12-09 — printing in a batch for everybody on the floor; the wall board for a supervisor (hub plan part 8).
                onPrint={floorOpen(state.hub) ? () => actions.go('print') : undefined}
                onWall={wallOffered(floorOpen(state.hub), state.staff) ? () => setWallAsk(true) : undefined}
              />
            ) : (
              <AccountMenu
                api={account}
                app="mdp"
                onSignOut={actions.signOut}
                tips={state.hub?.did}
                onChangePassword={() => setPasswordOpen(true)}
                devices={actions.hubDevices}
                myApps={actions.myApps}
                // 2026-12-08 — the hub's settings, on a screen of their own (hub plan part 1); and one of its people taking the
                // phone over by their PIN (part 7).
                rows={[
                  { key: 'hub-settings', icon: 'settings', label: t('mdp.settings.title'), sub: t('mdp.settings.menuSub'), onClick: () => actions.go('settings') },
                  { key: 'switch-person', icon: 'person', label: t('mdp.switch.title'), sub: t('mdp.switch.sub'), onClick: () => setSwitching(true) },
                  // 2026-12-09 — printing in a batch, and the wall board for a screen on the floor (hub plan part 8).
                  ...(floorOpen(state.hub) ? [{ key: 'print', icon: 'printer' as const, label: t('mdp.print.title'), sub: t('mdp.print.menuSub'), onClick: () => actions.go('print') }] : []),
                  ...(wallOffered(floorOpen(state.hub), state.staff)
                    ? [{ key: 'wall-board', icon: 'grid' as const, label: t('mdp.wall.menu'), sub: t('mdp.wall.menuSub'), onClick: () => setWallAsk(true) }]
                    : []),
                ]}
              />
            )}
          </>
        }
      />

      <main class={`app__scroll${deskOn ? ' app__scroll--desk' : ''}`}>
        {/* 2026-11-02 — what every installed app has: the call to install, what is shared to it, its gestures. */}
        <AppLayer app="mdp" onRefresh={actions.refresh} />
        <ConnectivityNote stale={state.stale} />
        <OutboxNote />
        {switching && state.hub ? (
          // The next person's number and PIN, onto this hub only; once in, the floor opens under their name.
          <SwitchPerson
            hubDid={state.hub.did}
            onCancel={() => setSwitching(false)}
            onSession={async (session) => {
              setSwitching(false);
              await actions.enterAsStaff(session);
            }}
          />
        ) : (
          <NavScreen nav={nav}>
            {deskOn ? (
              // 2026-12-09 — a desk: the scanning on one side, the floor on the other (hub plan part 8). At a sort centre its sorting
              // waits for signal (D2), said once the floor has read the hub's level.
              <div class="desk">
                <div class="desk__scan">
                  <ScreenRouter screen={state.screen} state={state} actions={actions} sbg={sbg} peopleAsk={peopleAsk} onPeopleShown={() => setPeopleAsk(null)} nameAsk={nameAsk} onNameShown={() => setNameAsk(null)} pinAsk={pinAsk} onPinShown={() => setPinAsk(null)} clockAsk={clockAsk} onClockShown={() => setClockAsk(null)} lessonAsk={lessonAsk} screenAsk={screenAsk} onScreenShown={() => setScreenAsk(null)} />
                </div>
                <DeskFloor sbg={sbg} state={state} onLevel={(level) => actions.sortWaitsForSignal(level === 'sort_centre')} />
              </div>
            ) : (
              <ScreenRouter screen={state.screen} state={state} actions={actions} sbg={sbg} peopleAsk={peopleAsk} onPeopleShown={() => setPeopleAsk(null)} nameAsk={nameAsk} onNameShown={() => setNameAsk(null)} pinAsk={pinAsk} onPinShown={() => setPinAsk(null)} clockAsk={clockAsk} onClockShown={() => setClockAsk(null)} lessonAsk={lessonAsk} screenAsk={screenAsk} onScreenShown={() => setScreenAsk(null)} />
            )}
          </NavScreen>
        )}
      </main>

      {floorOpen(state.hub) ? <BottomNav<Tab> items={tabs} active={tab} onSelect={(key) => actions.go(key as Screen)} labels={false} /> : null}

      {/* 2026-12-09 — the wall board, asked first: what it is, and that its one way off signs the screen out (hub plan part 8). */}
      <Sheet open={wallAsk} onClose={() => setWallAsk(false)} title={t('mdp.wall.openTitle')}>
        <p class="t-body">{t('mdp.wall.openBody')}</p>
        <Button
          chevron={false}
          disabled={!state.hub}
          onClick={() => {
            if (!state.hub) return;
            keepWall(state.hub.did);
            setWall(state.hub.did);
            setWallAsk(false);
          }}
        >
          {t('mdp.wall.openYes')}
        </Button>
        <Button variant="link" icon="close" onClick={() => setWallAsk(false)}>
          {t('mdp.wall.openNo')}
        </Button>
      </Sheet>
      <ChangePasswordSheet open={passwordOpen} onClose={() => setPasswordOpen(false)} config={mdpConfig()} email={actions.readEmail()} onChanged={actions.adoptToken} />
      {/* 2026-11-02 — a called-off parcel's new label, as it will print (the owner: "the print function in slide up"). */}
      <PaperSheet state={paper} />
      <Toasts state={state} actions={actions} />
      {/* What they agreed to, asked again when a version since asks it, or first when somebody else signed them up (2026-10-25). */}
      <AgreementGate sbg={state.phase === 'ready' ? sbg : null} onSignOut={actions.signOut} />
      <FeedbackFlash />
    </div>
    </ParcelFinderContext.Provider>
  );
}

function ScreenRouter({ screen, state, actions, sbg, peopleAsk, onPeopleShown, nameAsk, onNameShown, pinAsk, onPinShown, clockAsk, onClockShown, lessonAsk, screenAsk, onScreenShown }: { screen: Screen; state: MdpState; actions: MdpActions; sbg: SbgClient | null; peopleAsk: number | null; onPeopleShown: () => void; nameAsk: number | null; onNameShown: () => void; pinAsk: number | null; onPinShown: () => void; clockAsk: number | null; onClockShown: () => void; lessonAsk: LessonAsk | null; screenAsk: ScreenAsk | null; onScreenShown: () => void }) {
  const home = <HomeScreen state={state} actions={actions} sbg={sbg} />;
  // A hub not yet approved has no floor to work (the server refuses it): its papers, on the home screen, instead. Its settings
  // and its fees near it open all the same: its owner says them while its papers are with staff.
  if (screen === 'settings') return <SettingsScreen state={state} actions={actions} sbg={sbg} peopleAsk={peopleAsk} onPeopleShown={onPeopleShown} nameAsk={nameAsk} onNameShown={onNameShown} pinAsk={pinAsk} onPinShown={onPinShown} clockAsk={clockAsk} onClockShown={onClockShown} lessonAsk={lessonAsk} screenAsk={screenAsk} onScreenShown={onScreenShown} />;
  if (screen !== 'rates' && !floorOpen(state.hub)) return home;
  switch (screen) {
    case 'drop':
      return <DropScreen state={state} actions={actions} sbg={sbg} />;
    case 'sort':
      return <SortScreen state={state} actions={actions} sbg={sbg} />;
    case 'load':
      return <LoadScreen state={state} actions={actions} sbg={sbg} />;
    case 'newtote':
      return <NewToteScreen state={state} actions={actions} />;
    case 'arrivals':
      return <ArrivalsScreen state={state} actions={actions} />;
    case 'arrival':
      return <ArrivalScreen state={state} actions={actions} />;
    case 'print':
      // 2026-12-09 — bag tags, bay cards and load-out lists chosen and printed at once (hub plan part 8, D10).
      return <PrintScreen sbg={sbg} mdpId={state.hub?.mdpId} hubName={state.hub?.name ?? ''} bags={state.totes} onPrint={actions.showPage} />;
    case 'attention':
      // 2026-12-08 — what needs attention at this hub, each row one tap from where it is done (hub plan part 6).
      return <AttentionScreen sbg={sbg} mdpId={state.hub?.mdpId} actions={actions} />;
    case 'rates':
      // The fee is the owner's: one of the hub's people is shown the floor instead (the server refuses them the door).
      return state.staff ? home : <RatesScreen state={state} actions={actions} />;
    default:
      return home;
  }
}

/**
 * WHO IS ON THE FLOOR, in the bar where the hub's account menu is for the owner: their name, and signing out.
 * 2026-12-08 — and handing the phone to the next person, by their PIN, the hub left open (hub plan part 7); a supervisor told so.
 */
function StaffChip({ who, tips, onSignOut, onSettings, onSwitch, onPrint, onWall }: { who: StaffAtCounter; tips?: string; onSignOut: () => void; onSettings: () => void; onSwitch: () => void; onPrint?: () => void; onWall?: () => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" class="topbar__lead" onClick={() => setOpen(true)} aria-label={t('mdp.staff.chipAria', { name: who.name })} title={who.name}>
        <Icon name="person" size={24} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('mdp.staff.sheetTitle', { name: who.name })}>
        <p class="t-body">{t(who.role === 'supervisor' ? 'mdp.staff.sheetLedeSupervisor' : 'mdp.staff.sheetLede', { hub: who.shopName })}</p>
        <Button
          variant="outline"
          onClick={() => {
            setOpen(false);
            onSwitch();
          }}
        >
          {t('mdp.switch.title')}
        </Button>
        {/* 2026-12-08 — the hub's settings, read by its people (hub plan part 1). */}
        <Button
          variant="outline"
          onClick={() => {
            setOpen(false);
            onSettings();
          }}
        >
          {t('mdp.settings.title')}
        </Button>
        {/* 2026-12-09 — printing in a batch; and the wall board, for a supervisor (hub plan part 8). */}
        {onPrint ? (
          <Button
            variant="outline"
            onClick={() => {
              setOpen(false);
              onPrint();
            }}
          >
            {t('mdp.print.title')}
          </Button>
        ) : null}
        {onWall ? (
          <Button
            variant="outline"
            onClick={() => {
              setOpen(false);
              onWall();
            }}
          >
            {t('mdp.wall.menu')}
          </Button>
        ) : null}
        <Button chevron={false} onClick={onSignOut}>
          {t('mdp.staff.signOut')}
        </Button>
        {/* 2026-12-23 — the tips put away on this hub's screens come back here too: a person of the hub has no account menu. */}
        <ExplainerReset who={tips} />
      </Sheet>
    </>
  );
}

function Toasts({ state, actions, noNav }: { state: MdpState; actions: MdpActions; noNav?: boolean }) {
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
  return <BootScreen text={t('mdp.boot')} />;
}

function UpdateGate() {
  const t = useT();
  return (
    <div class="gate">
      <Icon name="arrowUp" size={46} class="gate__glyph" />
      <h1 class="scr__title">{t('mdp.gate.title')}</h1>
      <p class="scr__lede">{t('mdp.gate.lede')}</p>
      <Checklist items={[t('mdp.gate.item1'), t('mdp.gate.item2')]} />
      <Button onClick={() => location.reload()}>{t('mdp.gate.cta')}</Button>
    </div>
  );
}
