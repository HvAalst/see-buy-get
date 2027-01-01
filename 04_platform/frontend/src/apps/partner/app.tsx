import { useEffect, useMemo, useState } from 'preact/hooks';
import { useRegisterSW } from 'virtual:pwa-register/preact';
import { PasskeyOffer } from '../../shared/account/PasskeyOffer';
import { SettingsSheet } from '../../shared/account/SettingsSheet';
import { ShareSheet } from '../../shared/account/ShareSheet';
import { useAccount } from '../../shared/account/useAccount';
import { useIsComputer } from '../../shared/account/ComputerSignIn';
import { useComputerAsked } from '../../shared/account/useComputerAsked';
import type { SettingsPage } from '../../shared/launch';
import { AgreementGate } from '../../shared/documents/Agreement';
import { HelpLink } from '../../shared/guide/HelpLink';
import { useT, type MessageKey } from '../../shared/i18n';
import { onLaunch } from '../../shared/launch';
import { screensOf, useScreenNav } from '../../shared/nav';
import { BottomNav, BrandMark, Icon, NotificationBell } from '../../shared/ui';
import { createNotificationsApi } from '../../lib/sbg/personas/notifications';
import { AppsSheet } from '../../shared/ui/AppLauncher';
import type { IconName } from '../../shared/ui/Icon';
import { InstallGuideSheet } from '../../shared/ui/InstallBar';
import { useWideScreen } from '../../shared/useWideScreen';
import { ConsoleMenu } from '../tower/ConsoleMenu';
import { readPhone } from './api';
import { hasBank, waitsOf } from './bank';
import { isCarrier, sectionShown, sectionsOf } from './carrier';
import type { Section } from './logic';
import { hasMail } from './mail';
import { BankNote, BankScreen } from './screens/BankScreen';
import { PayoutKeyNote } from './screens/PayoutKey';
import { CarrierHome } from './screens/CarrierHome';
import { ChooseScreen, OfficeSettings } from './screens/ChooseScreen';
import { HandsScreen } from './screens/HandsScreen';
import { MailNote, MailScreen } from './screens/MailScreen';
import { MoneyScreen } from './screens/MoneyScreen';
import { PayScreen } from './screens/PayScreen';
import { PricesScreen } from './screens/PricesScreen';
import { HoldNote } from './screens/HoldNote';
import { HomeScreen } from './screens/HomeScreen';
import { ContactPanel, LookBar, LookEnded } from './screens/LookScreens';
import { SignInScreen } from './screens/SignInScreen';
import { VisitScreen } from './screens/VisitScreen';
import { usePartnerApp } from './usePartnerApp';
import '../../shared/screens.css';
import '../../shared/console.css';
import '../tower/tower.css';
import './partner.css';

/** Every section, for Back and for a shortcut's `?go=` (shared/nav.ts). */
const SECTIONS = screensOf<Section>({ home: true, hands: true, money: true, pay: true, prices: true, bank: true, mail: true });

const SECTION: Record<Section, { label: MessageKey; icon: IconName }> = {
  home: { label: 'partner.app.nav.owed', icon: 'wallet' },
  hands: { label: 'partner.app.nav.hands', icon: 'person' },
  // 2026-11-21 — paid in, paid out, waiting (the payments plan, 4e).
  money: { label: 'partner.app.nav.money', icon: 'repeat' },
  // 2026-12-26 — a carrier's own, where SeeBuyGet only matches: who to pay now, and what its senders pay.
  pay: { label: 'partner.sell.nav.pay', icon: 'send' },
  prices: { label: 'partner.sell.nav.prices', icon: 'edit' },
  // 2026-12-29 — the account it keeps for SeeBuyGet money alone.
  bank: { label: 'partner.app.nav.bank', icon: 'bank' },
  // 2026-12-29 — the email of its country, which it answers.
  mail: { label: 'partner.app.nav.mail', icon: 'mail' },
};

/**
 * 2026-11-20 — THE PARTNER APP (the payments plan, 3c; the owner: "console for staff and partner app with live view"; a
 * separate Partner app). A partner company's own people, added by SeeBuyGet's staff, sign in as themselves and read live
 * what their company owes its shops, hubs and drivers: in all, per hand, and every step. It borrows the console's design
 * system, as the Business app does — built for an office desk, and whole on a phone. Nothing here moves money: what is paid
 * in and paid out comes with step 4.
 */
export function App() {
  const t = useT();
  const { state, actions } = usePartnerApp();
  const wide = useWideScreen();
  const [settings, setSettings] = useState(false);
  const [apps, setApps] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [guide, setGuide] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  // THE APP'S OWN SERVICE WORKER: the app shell kept for opening, registered in prompt mode like every app's — a new version
  // waits for the tap in the mast — and it keeps none of the partner's figures (vite.config.ts; main.tsx keepNoReads).
  const sw = useRegisterSW();
  const [needRefresh] = sw.needRefresh;
  const client = actions.partnerClient();
  // The person's own account (PIN, recovery email, phone), reached through the partner session, which carries them.
  // 2026-12-29 — not for our staff looking along: nobody of the partner's is behind that session.
  const looking = Boolean(state.partner?.looking);
  const account = useAccount(client?.client.sbg ?? null, state.phase === 'ready' && !looking);
  // 2026-12-26 — "Connect a computer": from the menu, or a computer's code scanned with the phone's own camera (`?computer=`).
  const onComputer = useIsComputer();
  const [settingsAt, setSettingsAt] = useState<SettingsPage | null>(null);
  const computer = useComputerAsked(() => {
    setSettingsAt('computer');
    setSettings(true);
  }, state.phase === 'ready' && Boolean(account.account));
  const open = state.phase === 'ready' && Boolean(state.partner);
  // 2026-11-26 — THE PARTNER'S OWN BELL (the owner: "wire in the notification bell as well"): the company's inbox, read by its
  // people, through the session that reads for it; each notice opens where it is acted on (Money), on one tap.
  const bell = useMemo(() => (client ? createNotificationsApi(client.client.sbg) : null), [client]);
  useScreenNav<Section>({ screen: state.section, home: 'home', tabs: SECTIONS, ready: open, go: actions.go, launch: SECTIONS });
  // The bell's welcome elsewhere, and the menu here: the guide to getting the most out of the app, on one tap.
  useEffect(() => onLaunch('guide', () => setGuide(true)), []);

  if (state.phase === 'boot') return <div class="twr-boot" aria-busy="true" />;
  if (state.phase === 'visit') return <VisitScreen onSignIn={actions.leavePage} />;
  if (state.phase === 'signin') return <SignInScreen state={state} actions={actions} />;
  if (state.phase === 'lookEnded') return <LookEnded onSignIn={actions.signInInstead} />;
  if (state.phase === 'choose' || !state.partner) return <ChooseScreen state={state} actions={actions} />;

  const partner = state.partner;
  // 2026-12-26 — a company that may sell trips itself has its own office here: its permission, whom to pay, its prices.
  const carrier = isCarrier(state.permit);
  // Until the first read has said which office this is, no section is offered: the menu never changes under a thumb.
  const known = Boolean(state.permit || state.owed || state.owedFailed);
  const bank = hasBank(state.bank);
  const mail = hasMail(state.mail);
  const order = known ? sectionsOf(carrier, bank, mail) : [];
  // A notice about the account or an email opens its page before that was read: the page waits for it, and is not sent Home meanwhile.
  const section = sectionShown(state.section, carrier, bank || (state.section === 'bank' && !state.bank), mail || (state.section === 'mail' && !state.mail));
  // For a carrier the account stands under Money: that is the tab that stays lit.
  const lit = carrier && section === 'bank' ? 'money' : section;
  const labelOf = (s: Section): MessageKey => (carrier && s === 'home' ? 'partner.sell.nav.home' : SECTION[s].label);
  return (
    <div class={`cons pa${looking ? ' pa-along' : ''}`}>
      {looking ? <LookBar partner={partner.name} onClose={actions.closeLook} /> : null}
      <header class="cons__mast">
        <div class="cons__brand">
          <BrandMark size={26} />
          <span class="cons__brandname">{t('partner.app.title')}</span>
          <span class="cons__mastwork pa-mast__name">· {partner.name}</span>
        </div>
        <div class="pa-mast__end">
          <NotificationBell api={bell} shared={{ canMark: !looking, whose: 'partner', looking }} />
          {needRefresh ? (
            <button type="button" class="topbar__lead" onClick={() => void sw.updateServiceWorker(true)} aria-label={t('update.ready.aria')} title={t('update.ready.title')}>
              <Icon name="refresh" size={22} />
            </button>
          ) : null}
          <ConsoleMenu
            name={partner.memberName}
            under={partner.name}
            entries={looking ? [
              { key: 'help', icon: 'info', label: t('guide.link'), onGo: () => setHelpOpen(true) },
              { key: 'out', icon: 'close', label: t('partner.look.close'), danger: true, onGo: actions.closeLook },
            ] : [
              // ONE Settings entry for how this person signs in (the user: these actions live in Settings).
              { key: 'settings', icon: 'settings', label: t('partner.app.menu.settings'), onGo: () => setSettings(true) },
              // 2026-12-26 — a computer signed in from this phone, as a chat app's linked devices (the owner). Not offered on the computer itself.
              ...(onComputer ? [] : [{ key: 'computer', icon: 'tv' as const, label: t('computer.row'), onGo: () => { setSettingsAt('computer'); setSettings(true); } }]),
              { key: 'share', icon: 'send', label: t('account.share.title'), onGo: () => setSharing(true) },
              { key: 'install', icon: 'bell', label: t('install.menu'), onGo: () => setGuide(true) },
              { key: 'switch', icon: 'repeat', label: t('partner.app.menu.switch'), onGo: () => void actions.backToList() },
              { key: 'apps', icon: 'grid', label: t('common.allApps'), onGo: () => setApps(true) },
              { key: 'help', icon: 'info', label: t('guide.link'), onGo: () => setHelpOpen(true) },
              { key: 'out', icon: 'lock', label: t('partner.app.signOut'), danger: true, onGo: actions.signOut },
            ]}
          />
        </div>
        <HelpLink app="partner" open={helpOpen} onOpenChange={setHelpOpen} />
      </header>

      <div class="cons__body">
        {wide ? (
          <nav class="cons__rail" aria-label={t('partner.app.nav.heading')}>
            <div class="cons__railgroup">
              <p class="cons__railhead">{t('partner.app.nav.heading')}</p>
              {order.map((s) => (
                <button key={s} type="button" class={`cons__railitem${lit === s ? ' cons__railitem--on' : ''}`} aria-current={lit === s ? 'page' : undefined} onClick={() => actions.go(s)}>
                  <Icon name={carrier && s === 'home' ? 'home' : SECTION[s].icon} size={18} />
                  <span>{t(labelOf(s))}</span>
                </button>
              ))}
            </div>
          </nav>
        ) : null}

        <main class="cons__main">
          {/* Right after a sign-in that took a code: the fingerprint, offered once. */}
          {looking ? null : <PasskeyOffer api={account.passkey} look="console" />}
          {section === 'home' && state.permit?.heldAt ? <HoldNote at={state.permit.heldAt} reason={state.permit.heldReason} office={partner.office} /> : null}
          {known && section === 'home' ? <MailNote page={state.mail} onGo={() => actions.go('mail')} t={t} /> : null}
          {known && section === 'home' ? <BankNote page={state.bank} onGo={() => actions.go('bank')} t={t} /> : null}
          {/* 2027-01-01 — the account first, then its key: one thing asked at a time. */}
          {known && section === 'home' && !['give', 'again'].includes(waitsOf(state.bank) ?? '') ? <PayoutKeyNote view={state.payoutKey} onGo={() => actions.go('money')} t={t} /> : null}
          {!known ? (
            <p class="cons__empty" aria-busy="true" />
          ) : section === 'hands' ? (
            <HandsScreen state={state} />
          ) : section === 'pay' ? (
            <PayScreen state={state} actions={actions} />
          ) : section === 'prices' ? (
            <PricesScreen state={state} actions={actions} />
          ) : section === 'bank' ? (
            <BankScreen state={state} actions={actions} carrier={carrier} />
          ) : section === 'mail' ? (
            <MailScreen state={state} actions={actions} />
          ) : section === 'money' ? (
            <MoneyScreen state={state} actions={actions} carrier={carrier} />
          ) : carrier ? (
            <CarrierHome state={state} actions={actions} />
          ) : (
            <HomeScreen state={state} />
          )}
          {known && section === 'home' && partner.contact ? <ContactPanel name={partner.contact} office={partner.office} /> : null}
        </main>
      </div>

      {wide || !known ? null : <BottomNav items={order.map((s) => ({ key: s as string, label: t(labelOf(s)), icon: carrier && s === 'home' ? ('home' as const) : SECTION[s].icon }))} active={lit} onSelect={(s) => actions.go(s as Section)} />}

      {/* 2026-12-09 — and the office of the partner's country, with a button to call it (never a printed number). */}
      <SettingsSheet open={settings} onClose={() => { setSettings(false); setSettingsAt(null); computer.done(); }} api={account} startAt={settingsAt} computerCode={computer.code} onSignOut={actions.signOut}>
        {partner.office ? <OfficeSettings office={partner.office} contact={partner.contact} /> : null}
      </SettingsSheet>
      <AppsSheet open={apps} onClose={() => setApps(false)} carry={() => account.carry(readPhone() ?? undefined)} />
      <ShareSheet open={sharing} onClose={() => setSharing(false)} api={account} />
      <InstallGuideSheet open={guide} onClose={() => setGuide(false)} app="partner" />
      {/* What they agreed to, asked again when a version since asks it. */}
      {looking ? null : <AgreementGate sbg={client?.client.sbg ?? null} onSignOut={actions.signOut} />}
    </div>
  );
}
