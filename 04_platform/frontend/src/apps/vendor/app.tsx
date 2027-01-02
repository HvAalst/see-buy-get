import { AppLayer } from '../../shared/ui/AppLayer';
import { useState } from 'preact/hooks';
import { AgreementGate } from '../../shared/documents/Agreement';
import { BootScreen } from '../../shared/ui/BootScreen';
import { useRegisterSW } from 'virtual:pwa-register/preact';
import { ConnectivityNote, BottomNav, Button, Checklist, Icon, NotificationBell, PaperSheet, Pill, TopBar, type NavItem } from '../../shared/ui';
import { AccountMenu } from '../../shared/account/AccountMenu';
import { ChangePasswordSheet } from '../../shared/account/ChangePasswordSheet';
import { SettingsSheet } from '../../shared/account/SettingsSheet';
import type { ComputerSignedIn } from '../../shared/account/computers';
import { isSellerSignIn, leaveStoreSignIn, storeSignInFor } from '../../shared/account/storeSignIn';
import { useAccount } from '../../shared/account/useAccount';
import { useComputerAsked } from '../../shared/account/useComputerAsked';
import type { SettingsPage } from '../../shared/launch';
import { ArchiveSection } from '../../shared/archive/ArchiveSection';
import { useArchive, type ArchiveApiState } from '../../shared/archive/useArchive';
import { useDestination, type DestinationApiState } from '../../shared/archive/useDestination';
import { useT } from '../../shared/i18n';
import { vendorConfig } from './api';
import { forgetSeller, sellsHere } from './seller/api';
import { SellerApp } from './seller/SellerApp';
import { money, vendorWorkLine } from './logic';
import { AccountSetup } from './screens/AccountSetup';
import { AddressAsk } from './screens/AddressAsk';
import { BooksScreen } from './screens/BooksScreen';
import { DockScreen } from './screens/DockScreen';
import { MintScreen } from './screens/MintScreen';
import { OrdersScreen, type OrdersScreenProps } from './screens/OrdersScreen';
import { SignInScreen } from './screens/SignInScreen';
import { ConnectScreen } from './screens/ConnectScreen';
import { StoreScreen } from './screens/StoreScreen';
import { OpensSoonNote } from '../../shared/opening/OpensSoonNote';
import { useVendorApp, type Screen, type VendorActions, type VendorState } from './useVendorApp';
import '../../shared/screens.css';
import './vendor.css';
import { screensOf, useScreenNav } from '../../shared/nav';
import { NavScreen } from '../../shared/ui/NavScreen';

// 2026-11-02 — Back, as an app means it (shared/nav.ts): the orders are home and every other screen is a tab's, so
// they swap in place and Back from any of them is the orders. A shortcut may open any screen; Ship starts a new parcel.
const TABS: readonly Screen[] = ['mint', 'books', 'dock', 'notes', 'store'];
// 2026-11-15 — and Connect your shop system, opened from the sign-up's last screen (?go=connect).
const LAUNCH = screensOf<Screen>({ orders: true, mint: true, books: true, dock: true, store: true, notes: true, connect: true });

/**
 * 2026-12-30 — TWO KINDS OF STORE, ONE APP. A store with a web shop signs in with an email and a password and has its orders, its dock and
 * its books; somebody who sells in a chat signs in with their phone number and has three pages (seller/SellerApp.tsx). This phone opens on
 * the one that was used on it last, and either sign-in opens the other. 2026-12-31 — or on the one an address asks for (`?signin=phone`,
 * `?signin=email`: our page about selling), and a computer on the one whose phone said yes, whichever half showed the code.
 */
export function App() {
  const [sells, setSells] = useState(opensOnSeller);
  if (sells) {
    return (
      <SellerApp
        onWebStore={() => {
          forgetSeller();
          setSells(false);
        }}
      />
    );
  }
  return <StoreApp onSeller={() => setSells(true)} />;
}

function opensOnSeller(): boolean {
  const asked = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('signin');
  if (asked) {
    // Said once: loaded again, the app opens as it was left.
    try {
      const url = new URL(location.href);
      url.searchParams.delete('signin');
      history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {
      /* a browser that refuses the rewrite opens the same half again */
    }
  }
  const left = storeSignInFor();
  return left ? left === 'seller' : asked === 'phone' || (asked !== 'email' && sellsHere());
}

function StoreApp({ onSeller }: { onSeller: () => void }) {
  const t = useT();
  const { state, actions, sbg, paper } = useVendorApp();
  // The person behind this account — their photo, PIN, address and page. The menu is ABSENT where there is no
  // person behind the sign-in (a store's account is the store's, unless its operator gave their phone), rather than
  // opening onto a refusal. Such a store still has SETTINGS: its password, and who it contracts with.
  // A developer's sign-in has no person and no account of the store's to read (2026-11-15).
  const account = useAccount(sbg, state.phase === 'ready' && !state.developer);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const noPerson = account.error?.code === 'FORBIDDEN' && !account.account;
  // 2026-12-26 — a computer's code scanned with the phone's camera: the menu opens it, or here where there is no person and no menu.
  const [settingsAt, setSettingsAt] = useState<SettingsPage | null>(null);
  const computer = useComputerAsked(() => {
    setSettingsAt('computer');
    setSettingsOpen(true);
  }, noPerson);
  // A password to change exists only once the store has an account.
  const changePassword = state.vendor?.hasAccount ? () => setPasswordOpen(true) : undefined;
  // A store that ships is a party to a consignment note, and the note — not the order list — is what an
  // insurer, a customs officer or a buyer's lawyer asks for. Fetched only when the screen is open.
  const archive = useArchive(sbg, state.phase === 'ready' && state.screen === 'notes');
  const destination = useDestination(sbg, state.phase === 'ready' && state.screen === 'notes');
  const [receiptAsk, setReceiptAsk] = useState<number | null>(null);
  const sw = useRegisterSW();
  const [needRefresh] = sw.needRefresh;
  const nav = useScreenNav<Screen>({
    screen: state.screen,
    home: 'orders',
    tabs: TABS,
    ready: state.phase === 'ready',
    go: (to) => (to === 'mint' ? actions.resumeMint() : actions.go(to)),
    launch: LAUNCH,
    // 2027-01-02 — what became of a payment they typed the number of, from its notice: open under the balance.
    other: (key) => {
      if (key !== 'receipt') return;
      actions.go('orders');
      setReceiptAsk(Date.now());
    },
  });
  // 2026-12-31 — the code on this computer was scanned by somebody who sells in a chat: their half takes it from here.
  const signInActions = {
    ...actions,
    computerConnected: async (c: ComputerSignedIn) => {
      if (!isSellerSignIn(c)) return actions.computerConnected(c);
      if (leaveStoreSignIn(c)) onSeller();
    },
  };

  if (state.phase === 'outdated') return <UpdateGate />;
  if (state.phase === 'boot') return <Boot />;

  if (state.phase === 'signin') {
    return (
      <div class="app app--sections">
        <TopBar title={t('vendor.appTitle')} subtitle={t('vendor.signInSubtitle')} />
        <main class="app__scroll app__scroll--nonav">
          {/* 2026-11-02 — what every installed app has: the call to install, what is shared to it, its gestures. */}
          <AppLayer app="vendor" chats={null} />
          <SignInScreen state={state} actions={signInActions} error={state.error} onSeller={onSeller} />
        </main>
        <Toasts state={state} actions={actions} noNav />
      </div>
    );
  }

  // 2026-11-15 — THE STORE'S DEVELOPER: one page, Connect your shop system, and a way out. Nothing of the store's money,
  // orders, buyers or account is loaded or shown — the server would refuse it anyway.
  if (state.developer) {
    return (
      <div class="app app--sections">
        <TopBar
          title={t('vendor.appTitle')}
          subtitle={t('vendor.dev.subtitle', { store: state.vendor?.name ?? state.developer.store })}
          end={
            <Button variant="link" icon="power" full={false} onClick={actions.signOut}>
              {t('vendor.dev.signOut')}
            </Button>
          }
        />
        <main class="app__scroll app__scroll--nonav">
          {/* What every installed app has first: the call to install. No chats: a developer has none of the store's. */}
          <AppLayer app="vendor" chats={null} signedOut={false} />
          <ConnectScreen state={state} actions={actions} developer />
        </main>
        <Toasts state={state} actions={actions} noNav />
      </div>
    );
  }

  const tabs: NavItem<Screen>[] = [
    { key: 'orders', label: t('vendor.nav.orders'), icon: 'box', badge: state.checkouts.length || undefined },
    { key: 'mint', label: t('vendor.nav.ship'), icon: 'send' },
    { key: 'books', label: t('vendor.nav.books'), icon: 'wallet' },
    // Shown to every store, including those with no dock — the capability has been complete and invisible,
    // and a tab a merchant can find is the only way they learn it exists. Its empty state is the pitch.
    { key: 'dock', label: t('vendor.nav.dock'), icon: 'truck', badge: state.dock?.staging.used || undefined },
    { key: 'notes', label: t('vendor.nav.notes'), icon: 'badge' },
    { key: 'store', label: t('vendor.nav.store'), icon: 'home' },
  ];

  return (
    <div class="app app--sections">
      <TopBar
        title={t('vendor.appTitle')}
        subtitle={vendorWorkLine(state.orderStats, t)}
        subtitleHint={state.vendor?.name}
        onBack={state.screen === 'orders' ? undefined : nav.back}
        backLabel={t('vendor.backToOrders')}
        end={
          <>
            <NotificationBell api={actions.notifications} />
            {needRefresh ? (
              <button
                type="button"
                class="topbar__lead"
                onClick={() => void sw.updateServiceWorker(true)}
                aria-label={t('vendor.update.aria')}
                title={t('vendor.update.title')}
              >
                <Icon name="refresh" size={24} />
              </button>
            ) : null}
            {state.vendor?.balance === null ? null : (
              <Pill tone={(state.vendor?.balance ?? 0) > 0 ? 'ok' : 'idle'} dot>
                {money(state.vendor?.balance, state.vendor?.currency)}
              </Pill>
            )}
            {/* Last in the bar: live state first, the place you visit last. */}
            <AccountMenu api={account} app="vendor" onSignOut={actions.signOut} tips={state.vendor?.did} onChangePassword={changePassword} devices={actions.storeDevices} myApps={actions.myApps} />
            {noPerson ? (
              <button type="button" class="topbar__lead" onClick={() => setSettingsOpen(true)} aria-label={t('account.settings.title')} title={t('account.settings.title')}>
                <Icon name="settings" size={24} />
              </button>
            ) : null}
          </>
        }
      />

      <main class="app__scroll">
        {/* 2026-11-02 — what every installed app has: the call to install, what is shared to it, its gestures. */}
        <AppLayer app="vendor" chats={actions.chatApi} onRefresh={actions.refresh} />
        <ConnectivityNote stale={state.stale} />
        {/* Said above every screen until it is done: a store still signing in with its secret sets its account up. */}
        <AccountSetup state={state} actions={actions} />
        {/* 2026-12-24 — signed up before the address was asked: asked above every screen until it is given. */}
        <AddressAsk state={state} actions={actions} />
        {/* Signed up before its country opened (COMING, 2026-10-25): said above every screen, as nothing ships yet. */}
        <OpensSoonNote country={state.vendor?.country} detail={t('opening.store')} ask={{ kind: 'store', config: vendorConfig() }} />
        <NavScreen nav={nav}>
          <ScreenRouter screen={state.screen} state={state} actions={actions} archive={archive} destination={destination} client={sbg} receiptAsk={receiptAsk} onReceiptShown={() => setReceiptAsk(null)} />
        </NavScreen>
      </main>

      <BottomNav<Screen> items={tabs} active={state.screen} onSelect={(key) => (key === 'mint' ? actions.resumeMint() : actions.go(key))} labels={false} />

      <Toasts state={state} actions={actions} />
      {/* What they agreed to, asked again when a version since asks it, or first when somebody else signed them up (2026-10-25). */}
      <AgreementGate sbg={state.phase === 'ready' ? sbg : null} onSignOut={actions.signOut} />
      <SettingsSheet open={settingsOpen} onClose={() => { setSettingsOpen(false); setSettingsAt(null); if (noPerson) computer.done(); }} api={account} startAt={settingsAt} computerCode={noPerson ? computer.code : null} onSignOut={actions.signOut} onChangePassword={changePassword} devices={actions.storeDevices} />
      <ChangePasswordSheet open={passwordOpen} onClose={() => setPasswordOpen(false)} config={vendorConfig()} email={actions.readEmail()} onChanged={actions.adoptToken} />
      {/* 2026-11-02 — its papers abroad and an order's label, as they will print (the owner: "the print function in slide up"). */}
      <PaperSheet state={paper} />
    </div>
  );
}

function ScreenRouter({ screen, state, actions, archive, destination, client, receiptAsk, onReceiptShown }: { receiptAsk: number | null; onReceiptShown: () => void; screen: Screen; state: VendorState; actions: VendorActions; archive: ArchiveApiState; destination: DestinationApiState; client: OrdersScreenProps['client'] }) {
  switch (screen) {
    case 'notes':
      return (
        <div class="scr">
          <ArchiveSection archive={archive} destination={destination} />
        </div>
      );
    case 'mint':
      return <MintScreen state={state} actions={actions} />;
    case 'books':
      return <BooksScreen state={state} actions={actions} client={client} />;
    case 'dock':
      return <DockScreen state={state} actions={actions} />;
    case 'store':
      return <StoreScreen state={state} actions={actions} sbg={client} />;
    case 'connect':
      return <ConnectScreen state={state} actions={actions} />;
    default:
      return <OrdersScreen state={state} actions={actions} client={client} receiptAsk={receiptAsk} onReceiptShown={onReceiptShown} />;
  }
}

function Toasts({ state, actions, noNav }: { state: VendorState; actions: VendorActions; noNav?: boolean }) {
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
  return <BootScreen text={t('vendor.boot')} />;
}

function UpdateGate() {
  const t = useT();
  return (
    <div class="gate">
      <Icon name="arrowUp" size={46} class="gate__glyph" />
      <h1 class="scr__title">{t('vendor.updateGate.title')}</h1>
      <p class="scr__lede">{t('vendor.updateGate.body')}</p>
      <Checklist items={[t('vendor.updateGate.safe'), t('vendor.updateGate.seconds')]} />
      <Button onClick={() => location.reload()}>{t('vendor.updateGate.cta')}</Button>
    </div>
  );
}
