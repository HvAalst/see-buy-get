import { PasskeyOffer } from '../../shared/account/PasskeyOffer';
import { AppLayer } from '../../shared/ui/AppLayer';
import type { SbgClient, SbgError } from '../../lib/sbg';
import { AgreementGate } from '../../shared/documents/Agreement';
import { BootScreen } from '../../shared/ui/BootScreen';
import { useRegisterSW } from 'virtual:pwa-register/preact';
import { useMemo, useState } from 'preact/hooks';
import { ConnectivityNote, BottomNav, Button, Checklist, ErrorNote, FeedbackFlash, Icon, NotificationBell, OutboxNote, Pill, TopBar, type NavItem } from '../../shared/ui';
import { useT } from '../../shared/i18n';
import { BoardScreen } from './screens/BoardScreen';
import { EarningsScreen } from './screens/EarningsScreen';
import { HomeScreen } from './screens/HomeScreen';
import { LoadsScreen } from './screens/LoadsScreen';
import { NotHeard } from './screens/NotHeard';
import { OffersScreen } from './screens/OffersScreen';
import { RouteScreen } from './screens/RouteScreen';
import { SignInScreen } from './screens/SignInScreen';
import { FirstDaySheet } from './screens/FirstDaySheet';
import { InviteElsewhere } from './screens/InviteElsewhere';
import { WelcomeScreen, type InviteOver } from './screens/WelcomeScreen';
import { firstDayWaits, setFirstDay } from './firstDay';
import { dropDriverInvite, heldDriverInvite } from '../../shared/driverInvite';
import { practiceRun } from '../../shared/learn/practice-boot';
import { FleetSheet } from './screens/FleetSheet';
import { EndShiftSheet } from './screens/EndShiftSheet';
import { ArrivalCard } from './screens/ArrivalCard';
import { arrivalOf, headingOf } from './arrival';
import { CoverSheet, coverRowSub, keepsOwnCover } from './screens/DriverCoverCard';
import { BadgePhotoSheet, badgePhotoRowSub } from './screens/BadgePhotoSheet';
import { LoadOutsSheet } from './screens/LoadOutsSheet';
import { RatingSheet } from './screens/RatingSheet';
import { HandedLooseSheet } from './screens/HandedLooseSheet';
import { HandOverSheet } from './screens/Breakdown';
import { PlaceFromLinkSheet } from './screens/PlaceFromLink';
import { RouteSheet, type GivenPlace } from './screens/Routes';
import { mapsLinkOf, placeNameOf } from '../../shared/conversation/sharedInLogic';
import type { SharedIn } from '../../shared/launch';
import { driverNoticeAct, homeAgainFor } from './notices';
import { useDriverApp, type DriverActions, type DriverState, type Screen } from './useDriverApp';
import '../../shared/screens.css';
import './driver.css';
import { badgeToShow, driverWorkLine, keptEndRefused, type KeptEnd } from './logic';
import { whyStuck } from '../../shared/outboxWhy';
import { AccountMenu } from '../../shared/account/AccountMenu';
import { useAccount } from '../../shared/account/useAccount';
import { isRidden, namedVehicleClass, vehicleWord } from './vehicle-words';
import { LoadFinderContext, loadFinderFor } from '../../shared/loadFinder';
import { screensOf, useScreenNav } from '../../shared/nav';
import { NavScreen } from '../../shared/ui/NavScreen';

type Tab = 'home' | 'route' | 'board' | 'loads' | 'earnings';

// 2026-11-02 — Back, as an app means it (shared/nav.ts): every screen here is a tab's, so they swap in place and Back
// from any of them is the van. An offer is the route tab's face while there is one. A shortcut may open any screen but
// the offers, which open themselves when one comes.
const TABS: readonly Screen[] = ['route', 'offers', 'board', 'loads', 'earnings'];
/** Where loads are taken and carried: the line about a silent phone stands on these (NotHeard.tsx). */
const LOAD_SCREENS: readonly Screen[] = ['route', 'offers', 'board', 'loads'];
const LAUNCH = screensOf<Screen>({ home: true, route: true, offers: true, loads: true, earnings: true, board: true }).filter((s) => s !== 'offers');

export function App() {
  const t = useT();
  const { state, actions, notifications, sbg } = useDriverApp();
  // The person behind the driver record — their photo, PIN, address and page. Loaded once the token
  // exists, which is also exactly when there is a bar to put the avatar in.
  // 2026-11-19 — a courier connects its own Mollie account here (the payments plan, part 2).
  const account = useAccount(sbg, state.phase === 'ready', { mollie: true });
  const sw = useRegisterSW();
  const [needRefresh] = sw.needRefresh;
  // 2026-12-30 — opened from their office's invitation: the welcome, one thing on a screen, in place of the sign-in (WelcomeScreen.tsx); why
  // it opens nothing where it does not; and, once in, what comes on a first day.
  const [invited, setInvited] = useState(() => (practiceRun() ? null : heldDriverInvite()));
  const [inviteOver, setInviteOver] = useState<InviteOver | null>(null);
  const [firstDay, setFirstDayOpen] = useState(() => !practiceRun() && firstDayWaits());
  // The agreement is asked first; until it is known that none waits, nothing is laid over it.
  const [agreed, setAgreed] = useState(false);
  // Who they drive for belongs to the person, so it is a row in the account menu; a fleet's offer is answered in a sheet.
  const [fleetOpen, setFleetOpen] = useState(false);
  // 2026-12-21 — a place shared from Google Maps: read from its link, then the routes' sheet with it as where to or from.
  const [linkPlace, setLinkPlace] = useState<{ link: string; name: string } | null>(null);
  const [givenRoad, setGivenRoad] = useState<{ given?: GivenPlace } | null>(null);
  const takePlace = (shared: SharedIn) => {
    const link = mapsLinkOf(shared);
    if (link) setLinkPlace({ link, name: placeNameOf(shared) });
  };
  // 2026-12-26 — or the trip they are on, for their office to follow: on a shift, for a fleet whose office sees where they are.
  const takeTrip = (shared: SharedIn) => {
    const link = mapsLinkOf(shared);
    setTripError(null);
    if (link) void actions.shareTrip(link).then((error) => (error ? setTripError({ error, shared }) : undefined));
  };
  const [tripError, setTripError] = useState<{ error: SbgError; shared: SharedIn } | null>(null);
  // 2026-11-13 — their own insurance cover, reachable on every screen (the owner could not find it after skipping the papers).
  const [coverOpen, setCoverOpen] = useState(false);
  // 2026-12-02 — "End your shift?" is the frame's: the status in the bar opens it on every screen (the owner), and so does
  // the link on the vehicle's sheet.
  const [endOpen, setEndOpen] = useState(false);
  // 2026-12-17 (round 6, E13) — …opened on a shift ended with no signal and refused when it was sent (bags aboard, no reason): from the
  // outbox's line at the top, in one tap, on the reasons with the server's count; that same kept step goes again with the reason.
  const [endKept, setEndKept] = useState<KeptEnd | null>(null);
  const closeEnd = () => {
    setEndOpen(false);
    setEndKept(null);
  };
  // 2026-12-04 — "Show my badge" asked for by its notice (`?go=badge`: the badge has a new code), and when: the home screen on
  // shift opens it, once, and an ask that waited through a whole sign-in or an off-shift spell is let go (BADGE_ASK_MS).
  const [badgeAsk, setBadgeAsk] = useState<number | null>(null);
  // 2026-12-05 — their badge photo: the one counters see, and a new one (a row in the menu; `?go=badge-photo` from its notices).
  const [badgePhotoOpen, setBadgePhotoOpen] = useState(false);
  // 2026-12-08 — a hub's load-out list of the bags it loaded onto their vehicle, to confirm (`?go=load-out`, its notice: one tap).
  const [loadOutsOpen, setLoadOutsOpen] = useState(false);
  // 2026-12-27 — "Your rating": where a look at it stands, and what they can say (`?go=rating`: its notices, the note on Home, their numbers).
  const [ratingOpen, setRatingOpen] = useState(false);
  // 2026-12-13 — the loose parcels a shop handed them, to confirm (round C, item 8).
  const [handedLooseOpen, setHandedLooseOpen] = useState(false);
  // 2026-12-09 — the office moved their loads to another driver: its notice (`?go=hand-over`) opens "Hand my loads over" to read
  // that driver's badge as they meet, in one tap, wherever they are.
  const [handOverOpen, setHandOverOpen] = useState(false);
  // Round 19 — a load's package scanned into any box finds its load: one of theirs opens on My loads.
  const loadFinder = useMemo(() => (sbg ? loadFinderFor(sbg, () => actions.go('loads')) : null), [sbg]);
  const nav = useScreenNav<Screen>({
    screen: state.screen,
    home: 'home',
    tabs: TABS,
    ready: state.phase === 'ready',
    go: actions.go,
    launch: LAUNCH,
    // A shortcut does what the tab bar does with the same key: the route shows the offers while they wait, and the route
    // and the loads stay shut off shift — the van's screen is where it opens then.
    open: (to) => {
      // 2026-11-02 — off shift, a notice about a load opens the van's screen, where the shift starts: a tap that went
      // nowhere would leave a driver tapping again (the owner: "we must reduce the tapping").
      if ((to === 'route' || to === 'loads') && !state.session.active) return actions.go('home');
      actions.go(to === 'route' && state.offers.length ? 'offers' : to);
    },
    // 2026-12-04 — a badge's new code: its notice opens "Show my badge" on the home screen, where the new code is (one tap).
    // 2026-12-05 — a badge photo compared with their ID: its notice opens the badge photo, on whatever screen they are on.
    other: (key) => {
      if (key === 'badge-photo') return setBadgePhotoOpen(true);
      if (key === 'load-out') return setLoadOutsOpen(true);
      if (key === 'rating') return setRatingOpen(true);
      if (key === 'handed-loose') return setHandedLooseOpen(true);
      if (key === 'hand-over') return setHandOverOpen(true);
      // 2026-12-09 — their fleet closed its account: its notice opens "Your fleet", where another fleet's offer, or riding for
      // themselves where they may, is (one tap).
      if (key === 'fleet') return setFleetOpen(true);
      if (key !== 'badge') return;
      actions.go('home');
      setBadgeAsk(Date.now());
    },
  });

  if (state.phase === 'outdated') return <UpdateGate />;
  if (state.phase === 'boot') return <Boot />;

  if (state.phase === 'signin') {
    return (
      <div class="app app--sections">
        <TopBar title={t('driver.appTitle')} subtitle={t('driver.signinSubtitle')} />
        <main class="app__scroll app__scroll--nonav">
          {/* 2026-11-02 — what every installed app has. 2026-12-30 — not over an invitation: there the app goes on the phone after the sign-in (FirstDaySheet.tsx). */}
          {invited ? null : <AppLayer app="driver" chats={null} />}
          {invited ? (
            <WelcomeScreen
              invite={invited}
              onSignIn={actions.signIn}
              onSetPin={actions.setPinAndSignIn}
              onPhoneConfirmed={actions.phoneConfirmed}
              onDone={() => {
                dropDriverInvite();
                setInvited(null);
                setFirstDay(true);
                setFirstDayOpen(true);
              }}
              onLeave={(why) => {
                // One that opens nothing is let go; passed over by choice, it is kept: it still lets them choose a new PIN here.
                if (why) dropDriverInvite();
                setInviteOver(why ?? null);
                setInvited(null);
              }}
              error={state.error}
            />
          ) : (
            <SignInScreen onSignIn={actions.signIn} onSendCode={actions.sendPinCode} onSetPin={actions.setPinAndSignIn} onPhoneConfirmed={actions.phoneConfirmed} error={state.error} inviteOver={inviteOver} />
          )}
        </main>
        <Toasts state={state} actions={actions} noNav />
      </div>
    );
  }

  const onShift = state.session.active;
  const arrival = arrivalOf(state.session.assignment?.work, state.arrivalPutAway);
  const tab: Tab = state.screen === 'offers' ? 'route' : (state.screen as Tab);

  // "My bike" for somebody on a bicycle. The word is derived from what is registered, so nobody sets it
  // and nobody can set it wrong — see vehicle-words.ts.
  const vehicle = vehicleWord(namedVehicleClass(state.vehicle, state.vehicles), t);

  const tabs: NavItem<Tab>[] = [
    // The glyph follows the word: a truck tab above "My bike" would just move the lie into the icon.
    { key: 'home', label: t('driver.nav.home', { vehicle }), icon: isRidden(namedVehicleClass(state.vehicle, state.vehicles)) ? 'bike' : 'truck' },
    { key: 'route', label: t('driver.nav.route'), icon: 'route', disabled: !onShift },
    // FB2 — deliberately NOT gated on the shift. Deciding whether to buy a tail-lift, or whether this
    // corridor is worth running at all, is a thing an operator does at the coffee table with the engine off.
    { key: 'board', label: t('driver.nav.board'), icon: 'search' },
    { key: 'loads', label: t('driver.nav.loads'), icon: 'box', badge: state.claims.length || undefined, disabled: !onShift },
    { key: 'earnings', label: t('driver.nav.earnings'), icon: 'wallet' },
  ];

  return (
    <LoadFinderContext.Provider value={loadFinder}>
    <div class="app app--sections">
      <TopBar
        title={t('driver.appTitle')}
        subtitle={driverWorkLine(state.session, headingOf(state.session.assignment?.work), state.remainingTotes, t)}
        subtitleHint={state.driver?.displayName}
        onBack={state.screen === 'home' ? undefined : nav.back}
        backLabel={t('driver.backToVan', { vehicle })}
        end={
          <>
            {/* 2026-11-02 — what is answered in "Your fleet", a sheet behind the account menu — a fleet's offer, a day on
                its roster, leaving it — opens it on a tap (the owner: "we must reduce the tapping, so that's why it should
                open"); every other notice names its own screen (apps/driver/notices.ts). */}
            {/* 2026-12-07 — a notice that opens Home reads the driver again first: Home says what the notice says (the review of W5). */}
            <NotificationBell api={notifications} act={driverNoticeAct(t, () => setFleetOpen(true), homeAgainFor(actions))} />
            {needRefresh ? (
              <button
                type="button"
                class="topbar__lead"
                onClick={() => void sw.updateServiceWorker(true)}
                aria-label={t('driver.update.aria')}
                title={t('driver.update.title')}
              >
                <Icon name="refresh" size={24} />
              </button>
            ) : null}
            {onShift ? (
              <button type="button" class="pillbtn" data-end-shift aria-label={t('driver.shift.endAria')} onClick={() => setEndOpen(true)}>
                <Pill tone="ok" dot>
                  {t('driver.onShift')}
                </Pill>
              </button>
            ) : (
              <Pill tone="idle" dot>
                {t('driver.offDuty')}
              </Pill>
            )}
            {/* Last in the bar on purpose: the pill is live state a driver checks constantly, the menu
                is a place they visit. Reading order ends on the thing tapped least. */}
            <AccountMenu
              api={account}
              app="driver"
              onSignOut={actions.signOut}
              shifts={actions.downloadShifts}
              tips={state.driver?.did}
              rows={[
                { key: 'fleet', icon: 'truck', label: t('driver.fleet.row'), sub: state.driver?.fleetName ?? t(state.driver?.removedFrom ? 'driver.fleet.rowNone' : 'driver.fleet.rowOwn'), onClick: () => setFleetOpen(true) },
                ...(keepsOwnCover(state.driver) ? [{ key: 'cover', icon: 'badge' as const, label: t('driver.cover.title'), sub: coverRowSub(state.driver, t), onClick: () => setCoverOpen(true) }] : []),
                ...(state.driver ? [{ key: 'badge-photo', icon: 'camera' as const, label: t('driver.badgePhoto.row'), sub: badgePhotoRowSub(state.driver, t), onClick: () => setBadgePhotoOpen(true) }] : []),
              ]}
            />
          </>
        }
      />

      <main class="app__scroll">
        {/* 2026-11-02 — what every installed app has: the call to install, what is shared to it, its gestures. */}
        <AppLayer app="driver" chats={actions.chatApi} onRefresh={actions.refresh} onPlace={takePlace} onTrip={state.session.officeSees ? takeTrip : undefined} />
        {practiceRun() ? null : <InviteElsewhere name={state.driver?.displayName} onSignOut={() => {
          setInvited(heldDriverInvite());
          actions.signOut();
        }} />}
        {tripError ? <ErrorNote error={tripError.error} asSaid onRetry={() => takeTrip(tripError.shared)} /> : null}
        {linkPlace ? (
          <PlaceFromLinkSheet
            link={linkPlace.link}
            name={linkPlace.name}
            actions={actions}
            onClose={() => setLinkPlace(null)}
            onChoose={(given) => {
              setLinkPlace(null);
              setGivenRoad(given ? { given } : {});
            }}
          />
        ) : null}
        {givenRoad ? (
          <RouteSheet
            actions={actions}
            given={givenRoad.given}
            goes={state.session.active}
            onClose={() => setGivenRoad(null)}
            onSaved={(trip) => (state.session.active ? void actions.goTrip(trip) : undefined)}
          />
        ) : null}
        <ConnectivityNote stale={state.stale} />
        <OutboxNote
          fix={(item) => {
            const kept = keptEndRefused(item, state.driver?.did, whyStuck(item));
            if (!kept) return null;
            // 2026-12-17 (round 6) — the shift went on after the moment the phone ended it: ended now, in the ordinary sheet, instead.
            if (kept.answer.endNow) {
              return {
                title: t('driver.endKept.title'),
                label: t('driver.endKept.endNow'),
                onClick: () => {
                  setEndKept(null);
                  setEndOpen(true);
                },
              };
            }
            return {
              title: t('driver.endKept.title'),
              label: t('driver.endKept.fix', { count: kept.answer.aboard ?? 1 }),
              onClick: () => {
                setEndKept(kept);
                setEndOpen(true);
              },
            };
          }}
        />
        {/* 2026-11-16 — right after a sign-in that took a code: the fingerprint, offered once (the plan's D5). */}
        <PasskeyOffer api={account.passkey} />
        {/* 2026-12-22 — at the end of the road said: "You're at …" and the next step, over whichever screen is open (arrival.ts). */}
        {onShift && arrival ? (
          <ArrivalCard leg={arrival} busy={state.busy} onDone={() => void actions.legDone()} onWayBack={() => void actions.wayBack()} onEndShift={() => setEndOpen(true)} onLater={actions.putArrivalAway} />
        ) : null}
        {/* 2026-12-29 — loads with them and notifications off: said where loads are taken and carried, never on Home or Earnings. */}
        {LOAD_SCREENS.includes(state.screen) ? <NotHeard key={state.screen} api={notifications} loads={state.claims.length} /> : null}
        <NavScreen nav={nav}>
          <ScreenRouter screen={state.screen} state={state} actions={actions} onOpenFleet={() => setFleetOpen(true)} sbg={sbg} onEndShift={() => setEndOpen(true)} badgeAsk={badgeAsk} onBadgeShown={() => setBadgeAsk(null)} noEmail={Boolean(account.account && !account.account.email)} />
        </NavScreen>
      </main>

      <BottomNav<Tab>
        items={tabs}
        active={tab}
        onSelect={(key) => actions.go(key === 'route' && state.offers.length ? 'offers' : (key as Screen))}
        labels={false}
      />

      <FleetSheet open={fleetOpen} onClose={() => setFleetOpen(false)} state={state} actions={actions} sbg={sbg} />
      {(onShift && state.vehicle) || endKept ? <EndShiftSheet open={endOpen} onClose={closeEnd} state={state} actions={actions} sbg={sbg} kept={endKept} /> : null}
      {coverOpen ? <CoverSheet state={state} actions={actions} sbg={sbg} onClose={() => setCoverOpen(false)} withStatus /> : null}
      {badgePhotoOpen ? <BadgePhotoSheet state={state} actions={actions} onClose={() => setBadgePhotoOpen(false)} /> : null}
      {loadOutsOpen ? <LoadOutsSheet sbg={sbg} onClose={() => setLoadOutsOpen(false)} /> : null}
      {ratingOpen ? <RatingSheet sbg={sbg} office={state.driver?.fleetName} onChanged={() => void actions.refresh()} onClose={() => setRatingOpen(false)} /> : null}
      {handedLooseOpen ? <HandedLooseSheet sbg={sbg} onClose={() => setHandedLooseOpen(false)} /> : null}
      {handOverOpen ? <HandOverSheet open actions={actions} onClose={() => setHandOverOpen(false)} badge={badgeToShow(state.session, state.driver?.badgeId)} /> : null}
      <Toasts state={state} actions={actions} />
      {/* What they agreed to, asked again when a version since asks it, or first when somebody else signed them up (2026-10-25). */}
      <AgreementGate sbg={state.phase === 'ready' ? sbg : null} onSignOut={actions.signOut} onSettled={() => setAgreed(true)} />
      {firstDay && agreed && state.driver ? (
        <FirstDaySheet
          state={state}
          onClose={() => {
            setFirstDay(false);
            setFirstDayOpen(false);
          }}
        />
      ) : null}
      <FeedbackFlash />
    </div>
    </LoadFinderContext.Provider>
  );
}

function ScreenRouter({ screen, state, actions, onOpenFleet, sbg, onEndShift, badgeAsk, onBadgeShown, noEmail }: { screen: Screen; state: DriverState; actions: DriverActions; onOpenFleet: () => void; sbg: SbgClient | null; onEndShift: () => void; badgeAsk: number | null; onBadgeShown: () => void; noEmail: boolean }) {
  // A stale tab (or a restored PWA) can be pointing at an on-shift screen after the shift
  // ended — the legacy page rendered those against a null vehicle. Re-check every time.
  // Earnings is exempt: a driver reviews their jobs + pay whether or not they're on shift. So is the market
  // board — shopping for work, and deciding what to buy next, is exactly what happens off shift.
  if (!state.session.active && screen !== 'home' && screen !== 'earnings' && screen !== 'board') return <HomeScreen state={state} actions={actions} onOpenFleet={onOpenFleet} sbg={sbg} onEndShift={onEndShift} badgeAsk={badgeAsk} onBadgeShown={onBadgeShown} noEmail={noEmail} />;

  switch (screen) {
    case 'route':
      return <RouteScreen state={state} actions={actions} />;
    case 'board':
      return <BoardScreen state={state} actions={actions} />;
    case 'offers':
      return <OffersScreen state={state} actions={actions} />;
    case 'loads':
      return <LoadsScreen state={state} actions={actions} sbg={sbg} />;
    case 'earnings':
      return <EarningsScreen state={state} actions={actions} sbg={sbg} />;
    default:
      return <HomeScreen state={state} actions={actions} onOpenFleet={onOpenFleet} sbg={sbg} onEndShift={onEndShift} badgeAsk={badgeAsk} onBadgeShown={onBadgeShown} noEmail={noEmail} />;
  }
}

function Toasts({ state, actions, noNav }: { state: DriverState; actions: DriverActions; noNav?: boolean }) {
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
  return <BootScreen text={t('driver.boot')} />;
}

/**
 * A 426 is a full-screen gate, not a toast: the server has said this build may not talk to
 * it any more, so every other affordance on screen would be a lie.
 */
function UpdateGate() {
  const t = useT();
  return (
    <div class="gate">
      <Icon name="arrowUp" size={46} class="gate__glyph" />
      <h1 class="scr__title">{t('driver.gate.title')}</h1>
      <p class="scr__lede">{t('driver.gate.body')}</p>
      <Checklist items={[t('driver.gate.item1'), t('driver.gate.item2')]} />
      {/* The one solid blue CTA on this screen — it carries its mandated right chevron. */}
      <Button onClick={() => location.reload()}>{t('driver.gate.cta')}</Button>
    </div>
  );
}
