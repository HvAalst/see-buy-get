import { useRegisterSW } from 'virtual:pwa-register/preact';
import { Icon, TopBar } from '../../shared/ui';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Suspense } from 'preact/compat';
import { useLocale, useT, wordsReady } from '../../shared/i18n';
import { WelcomeScreen } from './screens/WelcomeScreen';
import { InfoScreen } from './screens/InfoScreen';
import { PublicShell } from './screens/PublicShell';
import { LanguageButton } from './screens/BarButtons';
import { welcomeSpoken } from './logic';
import { lookAtDocumentLink, lookAtReportLink, takeDocumentLink, takeReportLink, verifyNote } from './api';
// Not in the homepage's first download: each is fetched when it is opened (lazyScreens.ts).
import { AgentsScreen, DamageReportLinkPage, DocumentLinkPage, HomeInstall, InstallAgain, JoinScreen, LaterBox, MarketScreen, ZonesScreen, NoteCheck, ProfileScreen, RolesScreen, SellerPage, SignInScreen, StoreScreen, TownLazy, townBuilt, YesItIsMeScreen, adviceScreen, directoryScreen, helpScreen, invitationScreen, loadAdvicePage, loadDirectoryPage, loadHelpPage, loadInvitationPage, loadOrderPage, loadSellingPage, orderScreen, sellingScreen } from './lazyScreens';
import { roleMeta } from './logic';
import { useHomeApp } from './useHomeApp';
import { addressInLanguage, isHandlePath, useHomeNav } from './homeNav';
import { currentPath } from './prerendered';
import { WAIT_PAGE, splitLocale } from './sitePaths';
import { useBarAway } from './barAway';
import { useMayOfferInstall } from '../../shared/installOffer';
import '../../shared/screens.css';
import './home.css';
import './landing.css';

/**
 * The front door. No bottom nav: this app is a funnel, not a workspace — every screen
 * either sends you onward to a role's app or moves you one step through joining.
 */
export function App() {
  const t = useT();
  const home = useHomeApp();
  const { state, actions, opened } = home;
  // 2026-12-10 — the phone's Back walks the front page's screens, a sheet first (homeNav.ts); the top bar makes room to read (barAway.ts).
  const nav = useHomeNav(home);
  const atHandle = useRef(WAIT_PAGE.test(splitLocale(currentPath()).rest) || isHandlePath(currentPath())).current;
  const barAway = useBarAway(state.screen);
  // Round 13: whether "Add to home screen" can be offered here at all, before its code is fetched. Round 15: asked by the
  // small part that keeps the browser's offer (shared/installOffer.ts); install.ts itself comes with the call, later.
  const canInstall = useMayOfferInstall();
  const sw = useRegisterSW();
  const [needRefresh] = sw.needRefresh;
  // A help page is loaded before it is drawn (main.tsx); reached any other way, it is brought in here, then drawn.
  const [, helpArrived] = useState(0);
  useEffect(() => {
    if (state.screen === 'help' && !helpScreen()) void loadHelpPage().then(() => helpArrived((n) => n + 1));
    if (state.screen === 'invitation' && !invitationScreen()) void loadInvitationPage().then(() => wordsReady()).then(() => helpArrived((n) => n + 1));
    if (state.screen === 'advice' && !adviceScreen()) void loadAdvicePage().then(() => wordsReady()).then(() => helpArrived((n) => n + 1));
    if (state.screen === 'order' && !orderScreen()) void loadOrderPage().then(() => wordsReady()).then(() => helpArrived((n) => n + 1));
    if (state.screen === 'selling' && !sellingScreen()) void loadSellingPage().then(() => wordsReady()).then(() => helpArrived((n) => n + 1));
    if (state.screen === 'directory' && !directoryScreen()) void loadDirectoryPage().then(() => wordsReady()).then(() => helpArrived((n) => n + 1));
  }, [state.screen]);
  // 2026-11-18 — a page built in every language keeps its address in the language it is read in (/sw/about/ in Kiswahili),
  // so a reload, a bookmark or a shared link opens it in that language.
  const locale = useLocale();
  useEffect(() => {
    // 2026-12-10 — and a participant's page (/sw/@name, the coordinator's round 9): its address follows the language chosen on it.
    const want = addressInLanguage(location.pathname, locale);
    if (want) history.replaceState(history.state, '', `${want}${location.search}${location.hash}`);
  }, [locale]);

  /**
   * A subtitle says WHERE YOU ARE. Every one below is a state — joining as a driver, browsing the
   * market, signing in — and the welcome screen deliberately has none.
   *
   * It used to carry "Send · collect · earn", and that was the one screen it could not sit on: the
   * welcome screen is where the mark and the name appear together, and a strapline underneath is a
   * second voice saying the same thing less well. The identity introduces the product there; three
   * words competing with it only blunt both.
   */
  const subtitle =
    state.screen === 'join' && state.role
      ? t('home.subtitle.joining', { role: roleMeta(state.role, t).labelLower })
      : state.screen === 'market'
        ? t('home.subtitle.market')
        : state.screen === 'roles'
          ? t('home.subtitle.roles')
          : state.screen === 'signin'
            ? t('home.subtitle.signin')
            : state.screen === 'help'
              ? t('help.ui.title')
              : undefined;

  // The help is a reading page of its own (help.css): its own top bar, its own look — not inside the app's.
  if (state.screen === 'help' && state.helpPage) {
    const Help = helpScreen();
    return Help ? <Help page={state.helpPage} update={needRefresh ? () => void sw.updateServiceWorker(true) : undefined} /> : null;
  }
  // The public site — the front page and the pages written to be quoted — in its own frame and look (public.css).
  const update = needRefresh ? () => void sw.updateServiceWorker(true) : undefined;
  // 2026-12-10 — the way back to "Add to home screen", at the end of the public pages' foot once the page is up.
  // Round 13: and only where it can be installed — a desk browser, or a phone with it on its home screen already, never
  // fetches the call's code, its pictures or its sheet.
  const footEnd = opened && canInstall ? (
    <Suspense fallback={null}>
      <InstallAgain />
    </Suspense>
  ) : null;
  // 2026-12-30 — OPENED AT SOMEBODY'S PAGE (/@name): the site's frame with nothing in it, until their page is asked for and read. The web server
  // answers these with the same frame (sitePaths.ts WAIT_PATH), so nobody meets our front page on the way to a seller's.
  if (atHandle && ((state.screen === 'welcome' && !opened) || (state.screen === 'profile' && state.profileState === 'loading'))) {
    return (
      <PublicShell update={update} barAway={barAway} footEnd={footEnd}>
        <div class="pg" aria-busy="true" />
      </PublicShell>
    );
  }
  // 2026-12-30 — somebody who sells in a chat has a page of what they sell: the public site's frame, as the page each thing on it opens has.
  if (state.screen === 'profile' && state.profileState === 'ready' && state.profile?.kind === 'seller') {
    return (
      <PublicShell update={update} barAway={barAway} footEnd={footEnd}>
        <Suspense fallback={<div class="pg" aria-busy="true" />}>
          <SellerPage page={state.profile} />
        </Suspense>
      </PublicShell>
    );
  }
  if (state.screen === 'welcome') {
    return (
      <PublicShell update={update} readAloud={() => welcomeSpoken(t)} barAway={barAway} footEnd={footEnd}>
        {/* 2026-12-10 — "Add to home screen", once the page is up: never in the finished HTML, nor in the first download. */}
        {opened && canInstall ? (
          <Suspense fallback={null}>
            <HomeInstall />
          </Suspense>
        ) : null}
        {/* 2026-12-25 — a sign-up kept on this phone or computer with "Finish later": the way to go on, and to remove it. */}
        {opened && state.later ? (
          <Suspense fallback={null}>
            <LaterBox later={state.later} onGoOn={actions.goOnLater} onRemove={actions.dropLater} />
          </Suspense>
        ) : null}
        <WelcomeScreen actions={actions} />
      </PublicShell>
    );
  }
  if (state.screen === 'info' && state.infoPage) {
    return (
      <PublicShell update={update} barAway={barAway} footEnd={footEnd}>
        <InfoScreen page={state.infoPage} />
      </PublicShell>
    );
  }
  // The logistics directory: the public site's frame, its code brought in before it is drawn (main.tsx).
  if (state.screen === 'directory' && state.directoryPage) {
    const Directory = directoryScreen();
    return (
      <PublicShell update={update} barAway={barAway} footEnd={footEnd}>
        {Directory ? <Directory page={state.directoryPage} /> : <div class="pg" aria-busy="true" />}
      </PublicShell>
    );
  }

  // 2026-12-28 — an invitation to a contract, opened from a link: the public site's frame, its code brought in before it is drawn (main.tsx).
  if (state.screen === 'invitation') {
    const Invitation = invitationScreen();
    return (
      <PublicShell update={update} barAway={barAway} footEnd={footEnd}>
        {Invitation ? <Invitation /> : <div class="pg" aria-busy="true" />}
      </PublicShell>
    );
  }

  // 2026-12-30 — a legal adviser's page, opened from the link staff made in the console: the same frame (AdviceScreen.tsx).
  if (state.screen === 'advice') {
    const Advice = adviceScreen();
    return (
      <PublicShell update={update} barAway={barAway} footEnd={footEnd}>
        {Advice ? <Advice /> : <div class="pg" aria-busy="true" />}
      </PublicShell>
    );
  }

  // 2026-12-30 — the page of an order link, opened from a chat: the same frame (OrderScreen.tsx).
  if (state.screen === 'order') {
    const Order = orderScreen();
    return (
      <PublicShell update={update} barAway={barAway} footEnd={footEnd}>
        {Order ? <Order /> : <div class="pg" aria-busy="true" />}
      </PublicShell>
    );
  }

  // 2026-12-31 — our page about selling, at /store/: the same frame (SellingScreen.tsx).
  if (state.screen === 'selling') {
    const Selling = sellingScreen();
    return (
      <PublicShell update={update} barAway={barAway} footEnd={footEnd}>
        {Selling ? <Selling /> : <div class="pg" aria-busy="true" />}
      </PublicShell>
    );
  }

  // 2026-12-17 — a town's page: the build's own copy where it brought one in (prerender.tsx), else fetched as it is taken over.
  const Town = townBuilt() ?? TownLazy;
  return (
    <div class={`app${barAway ? ' app--baraway' : ''}`}>
      {/* The arrow does what the phone's Back does (homeNav.ts): a sign-up a step at a time, any other screen the one before.
          A page at an address of its own (a town, the help, an about page) goes to the page above it, as a website's would. */}
      <TopBar
        title={t('home.appTitle')}
        subtitle={subtitle}
        onBack={() => (state.screen === 'town' ? location.assign('/') : state.screen === 'help' ? location.assign(state.helpPage?.kind === 'index' ? '/' : '/help/') : state.screen === 'info' ? location.assign(state.infoPage?.kind === 'about' ? '/' : '/about/') : state.screen === 'join' ? actions.back() : nav.backTo ? nav.back() : actions.goBack('welcome'))}
        backLabel={t('home.back')}
        end={
          <>
            {needRefresh ? (
              <button
                type="button"
                class="topbar__lead"
                onClick={() => void sw.updateServiceWorker(true)}
                aria-label={t('home.update.aria')}
                title={t('home.update.title')}
              >
                <Icon name="refresh" size={24} />
              </button>
            ) : null}
            {/* 2026-12-10 — the language, by its short code: the screen stays, with what it was asked; its address follows. */}
            <LanguageButton way="inPlace" class="topbar__lang" />
          </>
        }
      />

      <main class={`app__scroll app__scroll--nonav${state.screen === 'info' ? ' app__scroll--land' : ''}`}>
        <Suspense fallback={<div class="scr" aria-busy="true" />}>
        {state.screen === 'market' ? <MarketScreen state={state} actions={actions} /> : null}
        {state.screen === 'zones' ? <ZonesScreen /> : null}
        {state.screen === 'store' ? <StoreScreen state={state} actions={actions} /> : null}
        {state.screen === 'profile' ? <ProfileScreen state={state} actions={actions} /> : null}
        {state.screen === 'agents' ? <AgentsScreen state={state} actions={actions} /> : null}
        {state.screen === 'roles' ? <RolesScreen actions={actions} /> : null}
        {state.screen === 'join' ? <JoinScreen state={state} actions={actions} /> : null}
        {state.screen === 'signin' ? <SignInScreen actions={actions} /> : null}
        {state.screen === 'verify' ? (
          <NoteCheck
            /* Null for a call that never landed, so the screen can tell "we could not reach us" from
               "we did not issue this" — two very different things to say to somebody with a document. */
            check={async (sha256) => {
              const r = await verifyNote(sha256);
              return r.error || !r.data ? null : r.data;
            }}
            initial={state.verifyInitial}
            bare
          />
        ) : null}
        {state.screen === 'document' && state.docKey !== undefined ? (
          <DocumentLinkPage linkKey={state.docKey} look={lookAtDocumentLink} take={takeDocumentLink} onVerify={actions.checkCopy} />
        ) : null}
        {state.screen === 'report' && state.reportKey !== undefined ? <DamageReportLinkPage linkKey={state.reportKey} look={lookAtReportLink} take={takeReportLink} /> : null}
        {state.screen === 'link' && state.linkToken !== undefined ? <YesItIsMeScreen token={state.linkToken} /> : null}
        {/* 2026-12-17 — the build's own copy where it brought one in (prerender.tsx); in a browser, fetched as the page is taken over. */}
        {state.screen === 'town' && state.townSlug ? <Town slug={state.townSlug} /> : null}
        {state.screen === 'info' && state.infoPage ? <InfoScreen page={state.infoPage} /> : null}
        </Suspense>
      </main>
    </div>
  );
}
