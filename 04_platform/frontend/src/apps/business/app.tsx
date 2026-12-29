import { PasskeyOffer } from '../../shared/account/PasskeyOffer';
import { AppsSheet } from '../../shared/ui/AppLauncher';
import { readPhone } from './api';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useRegisterSW } from 'virtual:pwa-register/preact';
import { onLaunch } from '../../shared/launch';
import { AgreementGate } from '../../shared/documents/Agreement';
import { HelpLink } from '../../shared/guide/HelpLink';
import { BottomNav, BrandMark, Icon, NotificationBell, Sheet } from '../../shared/ui';
import { useT, type MessageKey } from '../../shared/i18n';
import type { IconName } from '../../shared/ui/Icon';
import { useWideScreen } from '../../shared/useWideScreen';
import { SettingsSheet } from '../../shared/account/SettingsSheet';
import { ShareSheet } from '../../shared/account/ShareSheet';
import { InstallGuideSheet } from '../../shared/ui/InstallBar';
import { LinkedChat } from '../../shared/conversation/LinkedChat';
import { createConversationsApi } from '../../lib/sbg';
import { useAccount } from '../../shared/account/useAccount';
import { useIsComputer } from '../../shared/account/ComputerSignIn';
import { useComputerAsked } from '../../shared/account/useComputerAsked';
import type { SettingsPage } from '../../shared/launch';
import { ConsoleMenu } from '../tower/ConsoleMenu';
import { DepotsScreen } from '../tower/screens/DepotsScreen';
import { mayAct, navGroupsFor, navSectionOf, sectionsFor, type Section } from './logic';
import { useBusinessApp } from './useBusinessApp';
import { screensOf, useScreenNav } from '../../shared/nav';
import { SignInScreen } from './screens/SignInScreen';
import { ChooseScreen } from './screens/ChooseScreen';
import { HomeScreen } from './screens/HomeScreen';
import type { LessonAsk } from '../../shared/learn/LearnPlayer';
import { PeopleScreen } from './screens/PeopleScreen';
import { DetailsScreen, type DetailsPanel } from './screens/DetailsScreen';
import { LoadsScreen, type LoadAskedFor } from './screens/LoadsScreen';
import { RunsScreen, type RunAskedFor } from './screens/RunsScreen';
import { ClientsScreen } from './screens/ClientsScreen';
import { ContractsScreen } from './screens/ContractsScreen';
import { goToInvitation } from '../../shared/invitation';
import { InboundScreen } from './screens/InboundScreen';
import { ClearingScreen } from './screens/ClearingScreen';
import { DeskScreen } from './screens/DeskScreen';
import type { WorkAsked } from './screens/ClearingWork';
import { FreightClearingDetail } from './screens/FreightClearing';
import { TradeScreen, type TradeAsked } from './screens/TradeScreen';
import { ParcelsScreen } from './screens/ParcelsScreen';
import { ScreensScreen, type ScreenAskedFor } from './screens/ScreensScreen';
import '../../shared/screens.css';
import { BootScreen } from '../../shared/ui/BootScreen';
import '../../shared/console.css';
import '../tower/tower.css';
import './business.css';

/** Every section, for Back and for a shortcut's `?go=` (shared/nav.ts); one the business does not do opens its home. */
const SECTIONS = screensOf<Section>({ home: true, desk: true, loads: true, runs: true, parcels: true, contracts: true, clients: true, trade: true, clearing: true, yard: true, inbound: true, people: true, screens: true, details: true });

const SECTION: Record<Section, { label: MessageKey; icon: IconName }> = {
  home: { label: 'business.nav.home', icon: 'home' },
  desk: { label: 'business.nav.desk', icon: 'check' },
  loads: { label: 'business.nav.domestic', icon: 'truck' },
  runs: { label: 'business.nav.runs', icon: 'route' },
  parcels: { label: 'business.nav.parcels', icon: 'parcel' },
  contracts: { label: 'business.nav.contracts', icon: 'badge' },
  clients: { label: 'business.nav.clients', icon: 'bag' },
  trade: { label: 'business.trade.title', icon: 'ship' },
  clearing: { label: 'business.nav.clearing', icon: 'globe' },
  yard: { label: 'business.nav.yard', icon: 'grid' },
  inbound: { label: 'business.nav.inbound', icon: 'box' },
  people: { label: 'business.nav.people', icon: 'person' },
  screens: { label: 'screens.name', icon: 'tv' },
  details: { label: 'business.nav.details', icon: 'badge' },
};

/**
 * THE BUSINESS APP — a customer's own workplace on the network, apart from the staff console.
 *
 * The user, 2026-10-04: a separate app for shippers and expeditors, the expeditor acting as the shipper's agent, and
 * we never handle their payments. It borrows the console's design system (it is built for a desk the same way) and
 * hosts the console's import and yard screens as they stand — the server decides what a business sign-in reaches.
 *
 * WHAT IS EVERYBODY'S AND WHAT IS AN OWNER'S is decided by the server on every request; the screens only stop offering
 * what would be refused.
 */
/** 2026-11-02 — what a notice named, and the section it opens in. */
type LinkedAsked = { section: 'loads'; load: LoadAskedFor } | { section: 'runs'; run: RunAskedFor } | { section: 'trade'; trade: TradeAsked } | { section: 'screens'; screen: ScreenAskedFor } | { section: 'desk'; work: WorkAsked };

export function App() {
  const t = useT();
  const { state, actions } = useBusinessApp();
  const wide = useWideScreen();
  const [settings, setSettings] = useState(false);
  // 2026-11-04 — "All SeeBuyGet apps", as in every other app's menu.
  const [apps, setApps] = useState(false);
  // 2026-11-01 — share SeeBuyGet, as every app's settings offer it.
  const [sharing, setSharing] = useState(false);
  // 2026-11-02 — "Get the most out of the app": the install bar's guide, from the menu, as every app that installs has it.
  const [guide, setGuide] = useState(false);
  // 2026-11-02 — THE APP'S OWN SERVICE WORKER, now that it installs: the app shell kept for opening, and the push the bell's
  // "Turn on notifications" subscribes through. Registered in prompt mode like every app's — a new version waits for the
  // tap in the mast, never swaps itself in mid-task — and it keeps none of the business's data (vite.config.ts).
  const sw = useRegisterSW();
  const [needRefresh] = sw.needRefresh;
  const [helpOpen, setHelpOpen] = useState(false);
  const [more, setMore] = useState(false);
  const client = actions.businessClient();
  const sbg = client?.client.sbg ?? null;
  const chats = useMemo(() => (sbg ? createConversationsApi(sbg) : null), [sbg]);
  // The person's own account (PIN, recovery email, phone) — reached through the business session, which carries them.
  const account = useAccount(client?.client.sbg ?? null, state.phase === 'ready');
  // 2026-12-26 — "Connect a computer": from the menu, or a computer's code scanned with the phone's own camera (`?computer=`).
  const onComputer = useIsComputer();
  const [settingsAt, setSettingsAt] = useState<SettingsPage | null>(null);
  const computer = useComputerAsked(() => {
    setSettingsAt('computer');
    setSettings(true);
  }, state.phase === 'ready' && Boolean(account.account));
  // 2026-11-02 — Back, as an app means it (shared/nav.ts), on a phone as at a desk: every section is top-level — the
  // rail's or the tab bar's — so they swap in place, keep their place on the page, and Back from any of them is home.
  useScreenNav<Section>({ screen: state.section, home: 'home', tabs: SECTIONS, ready: state.phase === 'ready' && Boolean(state.business) && !state.settingUp, go: actions.go, launch: SECTIONS, other: (key) => (key === 'licences' || key === 'authorisations' ? openPanel(key) : key === 'exports' || key === 'imports' ? askTrade(key === 'exports' ? 'export' : 'import') : undefined) });

  // 2026-11-02 — A RECORD A NOTICE NAMES (shared/launch.ts; the owner: "wire it in"; "we must reduce the tapping, so
  // that's why it should open"): a tap on the notice in the bell, or a tapped notification on a closed app. A load opens
  // under Loads on the part the notice is about, a booking under Runs, an export or an import under Import & export —
  // once the business is open; a business with no such section is told so, in words.
  const [asked, setAsked] = useState<LinkedAsked | null>(null);
  // 2026-12-11 — a panel of Business details a notice or a desk row names (`?go=licences`, `?go=authorisations`): opened there,
  // scrolled to, in one tap (part 3's weaknesses; the rule: a notice with a place opens there).
  const [panel, setPanel] = useState<DetailsPanel | null>(null);
  const [loadSaid, setLoadSaid] = useState<string | null>(null);
  const asks = useRef(0);
  const openPanel = (id: DetailsPanel['id'], agent?: string) => setPanel({ id, seq: ++asks.current, ...(agent ? { agent } : {}) });
  // 2026-12-25 — one record of Import & export, or (an app icon's shortcut from before the two were one page, `?go=exports`,
  // `?go=imports`) that way's list.
  const askTrade = (way: TradeAsked['way'], id?: string) => setAsked({ section: 'trade', trade: { way, ...(id ? { id } : {}), seq: ++asks.current } });
  // Its tab pressed while it is open: back to its list, as a tab does in any app.
  const [tradeAgain, setTradeAgain] = useState(0);
  // 2026-12-12 — a road load this business clears at a border (part 7): over whatever is open, from the desk or a notice.
  const [clearing, setClearing] = useState<string | null>(null);
  // 2026-12-25 — a lesson asked for by a link (`?lesson=<id>`: a practice round coming back, or a notice): the overview opens, and
  // Learn on it at that lesson. Kept until the business is open, so the link waits through the sign-in.
  const [lessonAsk, setLessonAsk] = useState<LessonAsk | null>(null);
  useEffect(() => {
    const offs = [
      onLaunch('lesson', (l) => {
        actions.go('home');
        setLessonAsk({ ...l, at: Date.now() });
      }),
      onLaunch('load', (l) => setAsked({ section: 'loads', load: { ...l, seq: ++asks.current } })),
      onLaunch('run', (r) => setAsked({ section: 'runs', run: { ...r, seq: ++asks.current } })),
      onLaunch('export', (id) => askTrade('export', id)),
      onLaunch('import', (id) => askTrade('import', id)),
      onLaunch('clear', (id) => setClearing(id)),
      // 2026-12-28 — clearing work a trader put out: the Clearing desk, opened on it.
      onLaunch('clearjob', (id) => setAsked({ section: 'desk', work: { id, seq: ++asks.current } })),
      // 2026-12-29 — a clearing agent's own link, sent to its client: Business details, on the authorisation for that agent.
      onLaunch('authorise', (handle) => openPanel('authorisations', handle)),
      // 2026-12-24 — the code a television shows, scanned with the phone's own camera (seebuyget.com/tv): Screens opens with it.
      onLaunch('screen', (code) => setAsked({ section: 'screens', screen: { code, seq: ++asks.current } })),
      // 2026-11-02 — the bell's welcome: the guide to getting the most out of the app, kept in the menu, on one tap.
      onLaunch('guide', () => setGuide(true)),
    ];
    return () => offs.forEach((off) => off());
  }, []);
  const open = state.phase === 'ready' && Boolean(state.business) && !state.settingUp;
  useEffect(() => {
    if (!asked || !open || !state.business) return;
    if (!sectionsFor(state.business.activities, Boolean(state.business.clearsIn?.length), state.business.appointedOn ?? []).includes(asked.section)) {
      setAsked(null);
      setLoadSaid(t(asked.section === 'screens' ? 'business.screens.notHere' : 'business.linked.notHere'));
      return;
    }
    setLoadSaid(null);
    if (state.section !== asked.section) actions.go(asked.section);
  }, [asked, open]);
  // 2026-12-28 — a contract a carrier offered with a link, opened on this phone or computer: Carriers opens on it, once.
  const hasCarriers = Boolean(state.business) && sectionsFor(state.business!.activities).includes('contracts');
  useEffect(() => {
    if (!open || !goToInvitation('contract')) return;
    if (hasCarriers) actions.go('contracts');
    else setLoadSaid(t('business.contracts.held.noCarriers'));
  }, [open]);
  // Said once, where it was asked: gone with the next section.
  useEffect(() => setLoadSaid(null), [state.section]);
  const answered = () => setAsked(null);
  useEffect(() => {
    if (panel && open && state.section !== 'details') actions.go('details');
  }, [panel, open]);

  if (state.phase === 'boot') return <BootScreen text={t('business.loading')} />;
  if (state.phase === 'signin') return <SignInScreen state={state} actions={actions} />;
  // A business just signed up stays on its sign-up (2026-11-02) — the same screen, so the wizard keeps its place — until
  // its papers and the ask are done or left for later.
  if (state.phase === 'choose' || !state.business || state.settingUp) return <ChooseScreen state={state} actions={actions} />;

  const business = state.business;
  const sections = sectionsFor(business.activities, Boolean(business.clearsIn?.length), business.appointedOn ?? []);
  const section = sections.includes(state.section) ? state.section : 'home';
  // The menu in groups (2026-10-29): shipments first, by the way the goods go; then partners, places, the company.
  const groups = navGroupsFor(business.activities, Boolean(business.clearsIn?.length), business.appointedOn ?? []);
  const marked = navSectionOf(section);
  const shipments = groups.find((g) => g.key === 'shipments')?.sections ?? [];
  const others = groups.filter((g) => g.key !== 'shipments');
  const inMore = others.some((g) => g.sections.includes(marked));
  // Domestic holds two ways to send in the country: a load of your own, or space on a carrier's run.
  const domesticTabs = (section === 'loads' || section === 'runs') && sections.includes('runs') ? (
    <div class="twr-tabs" role="tablist" aria-label={t('business.nav.domestic')}>
      {(['loads', 'runs'] as Section[]).map((s) => (
        <button key={s} type="button" role="tab" aria-selected={section === s} class={`cbtn cbtn--sm ${section === s ? 'cbtn--on' : 'cbtn--ghost'}`} onClick={() => actions.go(s)}>
          {t(s === 'loads' ? 'business.nav.loads' : 'business.nav.runs')}
        </button>
      ))}
    </div>
  ) : null;
  // The console's screens read who is signed in and a client; a business member is "a company" to them.
  const who = { mode: 'company' as const, name: business.you.name, entityId: business.entityId };
  const towerActions = { client: () => client };
  const press = (s: Section) => {
    if (s === 'trade' && section === 'trade') setTradeAgain((n) => n + 1);
    actions.go(s);
  };

  return (
    <div class="cons biz">
      <header class="cons__mast">
        <div class="cons__brand">
          <BrandMark size={26} />
          <span class="cons__brandname">{t('business.appTitle')}</span>
          <span class="cons__mastwork biz-mast__name">· {business.name}</span>
        </div>
        <div class="biz-mast__end">
          {/* The business's inbox. Until this was here, what a carrier told a business — a load that could not be
              delivered, an order coming in several loads — was recorded for it and could be read by nobody. */}
          <NotificationBell api={client?.notifications ?? null} shared={{ canMark: mayAct(business.you.role) }} />
          {/* 2026-11-02 — a new version of the app itself, taken only by this tap, as in every app that installs. */}
          {needRefresh ? (
            <button type="button" class="topbar__lead" onClick={() => void sw.updateServiceWorker(true)} aria-label={t('update.ready.aria')} title={t('update.ready.title')}>
              <Icon name="refresh" size={22} />
            </button>
          ) : null}
          <ConsoleMenu
            name={business.you.name}
            under={business.name}
            entries={[
              // ONE Settings entry for how this person signs in (the user: these actions live in Settings).
              { key: 'settings', icon: 'settings', label: t('business.menu.settings'), onGo: () => setSettings(true) },
              // 2026-12-26 — a computer signed in from this phone, as a chat app's linked devices (the owner). Not offered on the computer itself.
              ...(onComputer ? [] : [{ key: 'computer', icon: 'tv' as const, label: t('computer.row'), onGo: () => { setSettingsAt('computer'); setSettings(true); } }]),
              { key: 'share', icon: 'send', label: t('account.share.title'), onGo: () => setSharing(true) },
              // 2026-11-02 — installing, and letting its notifications through, kept here once the home's bar has gone.
              { key: 'install', icon: 'bell', label: t('install.menu'), onGo: () => setGuide(true) },
              { key: 'switch', icon: 'repeat', label: t('business.menu.switch'), onGo: () => void actions.backToList() },
              { key: 'apps', icon: 'grid', label: t('common.allApps'), onGo: () => setApps(true) },
              { key: 'help', icon: 'info', label: t('guide.link'), onGo: () => setHelpOpen(true) },
              { key: 'out', icon: 'lock', label: t('business.signOut'), danger: true, onGo: actions.signOut },
            ]}
          />
        </div>
        <HelpLink app="business" open={helpOpen} onOpenChange={setHelpOpen} />
      </header>

      <div class="cons__body">
        {wide ? (
          <nav class="cons__rail" aria-label={t('business.nav.heading')}>
            {groups.map((g) => (
              <div class="cons__railgroup" key={g.key}>
                {/* A heading over several; a group of one is drawn as its one item (a heading over a single row is a
                    label for a list that is not a list — the console's own rule). */}
                <p class="cons__railhead">{t(g.label)}</p>
                {g.sections.map((s) => (
                  <button key={s} type="button" class={`cons__railitem${marked === s ? ' cons__railitem--on' : ''}`} aria-current={marked === s ? 'page' : undefined} onClick={() => press(s)}>
                    <Icon name={SECTION[s].icon} size={18} />
                    <span>{t(SECTION[s].label)}</span>
                  </button>
                ))}
              </div>
            ))}
          </nav>
        ) : null}

        <main class="cons__main">
          {/* 2026-11-16 — right after a sign-in that took a code: the fingerprint, offered once (the plan's D5). */}
          <PasskeyOffer api={account.passkey} look="console" />
          {state.note ? (
            <p class="cnote biz-note" role="status">
              <Icon name="check" size={16} />
              <span>{state.note}</span>
            </p>
          ) : null}
          {loadSaid ? (
            <p class="cnote biz-note" role="status">
              <Icon name="info" size={16} />
              <span>{loadSaid}</span>
            </p>
          ) : null}
          {domesticTabs}
          {section === 'loads' ? (
            <LoadsScreen business={business} actions={actions} client={client} asked={asked?.section === 'loads' ? asked.load : null} onAsked={answered} />
          ) : section === 'runs' ? (
            <RunsScreen business={business} actions={actions} client={client} asked={asked?.section === 'runs' ? asked.run : null} onAsked={answered} />
          ) : section === 'parcels' ? (
            <ParcelsScreen business={business} client={client} onGo={actions.go} />
          ) : section === 'contracts' ? (
            <ContractsScreen business={business} actions={actions} client={client} />
          ) : section === 'clients' ? (
            <ClientsScreen business={business} actions={actions} client={client} />
          ) : section === 'trade' ? (
            <TradeScreen key={tradeAgain} business={business} client={client} asked={asked?.section === 'trade' ? asked.trade : null} onAsked={answered} />
          ) : section === 'desk' ? (
            <DeskScreen
              client={client}
              company={{ entityId: business.entityId, name: business.you.name, act: mayAct(business.you.role) }}
              asked={asked?.section === 'desk' ? asked.work : null}
              onAsked={answered}
              onGo={(where) => (where === 'licences' ? openPanel('licences') : actions.go('details'))}
              onOpen={(r) => (r.kind === 'import' || r.kind === 'export' ? askTrade(r.kind, r.id) : r.kind === 'freight' ? setClearing(r.id) : r.kind === 'mandate' ? openPanel('authorisations') : actions.go('clearing'))}
            />
          ) : section === 'clearing' ? (
            <ClearingScreen business={business} client={client} />
          ) : section === 'yard' ? (
            <DepotsScreen state={{ who }} actions={towerActions as never} />
          ) : section === 'inbound' ? (
            <InboundScreen business={business} client={client} />
          ) : section === 'people' ? (
            <PeopleScreen business={business} actions={actions} client={client} />
          ) : section === 'screens' ? (
            <ScreensScreen business={business} actions={actions} client={client} asked={asked?.section === 'screens' ? asked.screen : null} onAsked={answered} />
          ) : section === 'details' ? (
            <DetailsScreen business={business} actions={actions} client={client} focus={panel} onFocused={() => setPanel(null)} />
          ) : (
            <HomeScreen business={business} actions={actions} client={client} lessonAsk={lessonAsk} />
          )}
        </main>
        {clearing && open ? <FreightClearingDetail freightId={clearing} client={client} act={mayAct(business.you.role)} onClose={() => setClearing(null)} /> : null}
      </div>

      {wide ? null : (
        <>
          {/* On a phone the shipments are one tap away — the day's work — and the rest is under More. */}
          <BottomNav
            labels={false}
            items={[...shipments.map((s) => ({ key: s as string, label: t(SECTION[s].label), icon: SECTION[s].icon })), ...(others.length ? [{ key: 'more', label: t('business.nav.more'), icon: 'grid' as IconName }] : [])]}
            active={inMore ? 'more' : marked}
            onSelect={(s) => (s === 'more' ? setMore(true) : press(s as Section))}
          />
          <Sheet open={more} onClose={() => setMore(false)} title={t('business.nav.more')}>
            <div class="cons__sheetlist">
              {others.map((g) => (
                <div key={g.key}>
                  <p class="cons__railhead">{t(g.label)}</p>
                  {g.sections.map((s) => (
                    <button key={s} type="button" class={`cons__sheetitem${marked === s ? ' cons__sheetitem--on' : ''}`} aria-current={marked === s ? 'page' : undefined} onClick={() => { setMore(false); actions.go(s); }}>
                      <Icon name={SECTION[s].icon} size={22} />
                      <span>{t(SECTION[s].label)}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </Sheet>
        </>
      )}

      <SettingsSheet open={settings} onClose={() => { setSettings(false); setSettingsAt(null); computer.done(); }} api={account} startAt={settingsAt} computerCode={computer.code} onSignOut={actions.signOut} />
      <AppsSheet open={apps} onClose={() => setApps(false)} carry={() => account.carry(readPhone() ?? undefined)} />
      <ShareSheet open={sharing} onClose={() => setSharing(false)} api={account} app="business" />
      <InstallGuideSheet open={guide} onClose={() => setGuide(false)} app="business" />
      {/* 2026-12-23 — a driver's message about one of its loads: its notice (`?chat=`) opens the chat over whatever is open, as in the other apps. */}
      {chats ? <LinkedChat api={chats} /> : null}
      {/* What they agreed to, asked again when a version since asks it (2026-10-25). */}
      <AgreementGate sbg={client?.client.sbg ?? null} onSignOut={actions.signOut} />
    </div>
  );
}
