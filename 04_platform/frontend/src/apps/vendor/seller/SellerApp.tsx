import { useEffect, useState } from 'preact/hooks';
import { useRegisterSW } from 'virtual:pwa-register/preact';
import { AccountMenu } from '../../../shared/account/AccountMenu';
import type { ComputerSignedIn } from '../../../shared/account/computers';
import { PasskeyOffer } from '../../../shared/account/PasskeyOffer';
import { isSellerSignIn, leaveStoreSignIn } from '../../../shared/account/storeSignIn';
import { useAccount } from '../../../shared/account/useAccount';
import { AgreementGate } from '../../../shared/documents/Agreement';
import { useT } from '../../../shared/i18n';
import { onLaunch } from '../../../shared/launch';
import type { LessonAsk } from '../../../shared/learn/LearnPlayer';
import { screensOf, useScreenNav } from '../../../shared/nav';
import { OpensSoonNote } from '../../../shared/opening/OpensSoonNote';
import { AppLayer } from '../../../shared/ui/AppLayer';
import { BootScreen } from '../../../shared/ui/BootScreen';
import { NavScreen } from '../../../shared/ui/NavScreen';
import { BottomNav, ConnectivityNote, Icon, NotificationBell, TopBar, type NavItem } from '../../../shared/ui';
import { vendorConfig } from '../api';
import { sorted } from './logic';
import { MyStorePage } from './MyStorePage';
import { OrdersPage } from './OrdersPage';
import { SellPage } from './SellPage';
import { SellerSignIn } from './SellerSignIn';
import { useSellerApp, type SellerScreen } from './useSellerApp';

const TABS: readonly SellerScreen[] = ['sell', 'store'];
const LAUNCH = screensOf<SellerScreen>({ orders: true, sell: true, store: true });

/**
 * 2026-12-30 — THE STORE APP FOR SOMEBODY WHO SELLS IN A CHAT (the owner: "I have an idea to make it accessible for social sellers"). Three
 * pages in place of six: their orders, a new link, their store. No web shop to connect, no dock, no balance: the parcel is paid at the
 * counter that takes it in, and the money for the goods goes from the buyer straight to them. `onWebStore`: the sign-in of a store with an
 * email and a password, for whoever has one.
 */
export function SellerApp({ onWebStore }: { onWebStore: () => void }) {
  const t = useT();
  const { state, actions, sbg, notifications, draftBack } = useSellerApp();
  const ready = state.phase === 'ready';
  const account = useAccount(sbg, ready);
  const sw = useRegisterSW();
  const [needRefresh] = sw.needRefresh;
  const nav = useScreenNav<SellerScreen>({ screen: state.screen, home: 'orders', tabs: TABS, ready, go: actions.go, launch: LAUNCH });
  // What a page says at the top of the bar: how many orders ask something of them.
  const [waits, setWaits] = useState(0);
  useEffect(() => setWaits(state.sales ? sorted(state.sales.orders).waiting.length : 0), [state.sales]);
  // A lesson asked for by a link (`?lesson=<id>`: a practice round coming back): My store opens, and Learn on it at that lesson.
  const [lessonAsk, setLessonAsk] = useState<LessonAsk | null>(null);
  useEffect(() => {
    if (!ready) return;
    return onLaunch('lesson', (asked) => {
      actions.go('store');
      setLessonAsk({ ...asked, at: Date.now() });
    });
  }, [ready]);

  if (state.phase === 'boot') return <BootScreen text={t('vendor.boot')} />;
  if (state.phase === 'signin') {
    // 2026-12-31 — the code on this computer was scanned by a store with an email and a password: its half takes it from here.
    const signInActions = {
      ...actions,
      computerConnected: async (c: ComputerSignedIn) => {
        if (isSellerSignIn(c)) return actions.computerConnected(c);
        if (leaveStoreSignIn(c)) onWebStore();
      },
    };
    return (
      <div class="app app--sections">
        <TopBar title={t('vendor.appTitle')} subtitle={t('vendor.signInSubtitle')} />
        <main class="app__scroll app__scroll--nonav">
          <AppLayer app="vendor" chats={null} />
          <SellerSignIn state={state} actions={signInActions} onWebStore={onWebStore} />
        </main>
      </div>
    );
  }
  const tabs: NavItem<SellerScreen>[] = [
    { key: 'orders', label: t('seller.nav.orders'), icon: 'box', badge: waits || undefined },
    { key: 'sell', label: t('seller.nav.sell'), icon: 'plus' },
    { key: 'store', label: t('seller.nav.store'), icon: 'home' },
  ];
  return (
    <div class="app app--sections">
      <TopBar
        title={t('vendor.appTitle')}
        subtitle={waits ? t(waits === 1 ? 'seller.bar.waitsOne' : 'seller.bar.waitsMany', { n: waits }) : t('seller.bar.none')}
        subtitleHint={state.me?.name}
        onBack={state.screen === 'orders' ? undefined : nav.back}
        backLabel={t('vendor.backToOrders')}
        end={
          <>
            <NotificationBell api={notifications} />
            {needRefresh ? (
              <button type="button" class="topbar__lead" onClick={() => void sw.updateServiceWorker(true)} aria-label={t('vendor.update.aria')} title={t('vendor.update.title')}>
                <Icon name="refresh" size={24} />
              </button>
            ) : null}
            <AccountMenu api={account} app="vendor" onSignOut={actions.signOut} />
          </>
        }
      />
      <main class="app__scroll">
        <AppLayer app="vendor" chats={null} signedOut={false} onRefresh={actions.refresh} />
        <ConnectivityNote stale={state.stale} />
        <PasskeyOffer api={account.passkey} />
        <OpensSoonNote country={state.me?.country} detail={t('opening.store')} ask={{ kind: 'store', config: vendorConfig() }} />
        <NavScreen nav={nav}>
          {state.screen === 'sell' ? <SellPage state={state} actions={actions} draftBack={draftBack} /> : state.screen === 'store' ? <MyStorePage state={state} actions={actions} sbg={sbg} lessonAsk={lessonAsk} /> : <OrdersPage state={state} actions={actions} />}
        </NavScreen>
      </main>
      <BottomNav<SellerScreen> items={tabs} active={state.screen} onSelect={actions.go} labels={false} />
      <AgreementGate sbg={sbg} onSignOut={actions.signOut} />
    </div>
  );
}
