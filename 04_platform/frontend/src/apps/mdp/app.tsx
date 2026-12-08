import { AppLayer } from '../../shared/ui/AppLayer';
import type { SbgClient } from '../../lib/sbg';
import { AgreementGate } from '../../shared/documents/Agreement';
import { useRegisterSW } from 'virtual:pwa-register/preact';
import { OutboxNote, ConnectivityNote, BottomNav, Button, Checklist, FeedbackFlash, Icon, NotificationBell, PaperSheet, Pill, Sheet, TopBar, type NavItem } from '../../shared/ui';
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
import { SwitchPerson } from './screens/SwitchPerson';
import '../../shared/screens.css';
import './mdp.css';
import { screensOf, useScreenNav } from '../../shared/nav';
import { NavScreen } from '../../shared/ui/NavScreen';

type Tab = 'home' | 'arrivals' | 'sort' | 'load';

// 2026-11-02 — Back, as an app means it (shared/nav.ts): the hub's home, the tab bar's screens swap in place, and a
// shortcut may open any screen but one arrival, which is opened from its list.
const TABS: readonly Screen[] = ['arrivals', 'sort', 'load'];
const LAUNCH = screensOf<Screen>({ home: true, drop: true, sort: true, load: true, newtote: true, rates: true, arrivals: true, arrival: true, settings: true, attention: true }).filter((s) => s !== 'arrival');

export function App() {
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
      if (key !== 'people') return;
      actions.go('settings');
      setPeopleAsk(Date.now());
    },
  });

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

  if (state.phase === 'signin') {
    return (
      <div class="app app--sections">
        <TopBar title={t('mdp.appTitle')} subtitle={t('mdp.appSubtitleSignin')} />
        <main class="app__scroll app__scroll--nonav">
          {/* 2026-11-02 — what every installed app has: the call to install, what is shared to it, its gestures. */}
          <AppLayer app="mdp" />
          <SignInScreen actions={actions} error={state.error} busy={state.busy === 'signin'} deviceAsk={state.deviceAsk} />
        </main>
        <Toasts state={state} actions={actions} noNav />
      </div>
    );
  }

  const unsorted = state.hub ? unsortedAt(state.inbound, state.hub.mdpId).length : 0;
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
              <StaffChip who={state.staff} onSignOut={actions.signOut} onSettings={() => actions.go('settings')} onSwitch={() => setSwitching(true)} />
            ) : (
              <AccountMenu
                api={account}
                app="mdp"
                onSignOut={actions.signOut}
                onChangePassword={() => setPasswordOpen(true)}
                devices={actions.hubDevices}
                myApps={actions.myApps}
                // 2026-12-08 — the hub's settings, on a screen of their own (hub plan part 1); and one of its people taking the
                // phone over by their PIN (part 7).
                rows={[
                  { key: 'hub-settings', icon: 'settings', label: t('mdp.settings.title'), sub: t('mdp.settings.menuSub'), onClick: () => actions.go('settings') },
                  { key: 'switch-person', icon: 'person', label: t('mdp.switch.title'), sub: t('mdp.switch.sub'), onClick: () => setSwitching(true) },
                ]}
              />
            )}
          </>
        }
      />

      <main class="app__scroll">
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
            <ScreenRouter screen={state.screen} state={state} actions={actions} sbg={sbg} peopleAsk={peopleAsk} onPeopleShown={() => setPeopleAsk(null)} />
          </NavScreen>
        )}
      </main>

      {floorOpen(state.hub) ? <BottomNav<Tab> items={tabs} active={tab} onSelect={(key) => actions.go(key as Screen)} labels={false} /> : null}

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

function ScreenRouter({ screen, state, actions, sbg, peopleAsk, onPeopleShown }: { screen: Screen; state: MdpState; actions: MdpActions; sbg: SbgClient | null; peopleAsk: number | null; onPeopleShown: () => void }) {
  const home = <HomeScreen state={state} actions={actions} sbg={sbg} />;
  // A hub not yet approved has no floor to work (the server refuses it): its papers, on the home screen, instead. Its settings
  // and its fees near it open all the same: its owner says them while its papers are with staff.
  if (screen === 'settings') return <SettingsScreen state={state} actions={actions} sbg={sbg} peopleAsk={peopleAsk} onPeopleShown={onPeopleShown} />;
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
function StaffChip({ who, onSignOut, onSettings, onSwitch }: { who: StaffAtCounter; onSignOut: () => void; onSettings: () => void; onSwitch: () => void }) {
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
        <Button chevron={false} onClick={onSignOut}>
          {t('mdp.staff.signOut')}
        </Button>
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
  return (
    <div class="boot">
      <span class="boot__spin" aria-hidden="true" />
      <p>{t('mdp.boot')}</p>
    </div>
  );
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
