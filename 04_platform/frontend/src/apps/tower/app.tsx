import { HelpLink } from '../../shared/guide/HelpLink';
import { consoleArticles } from '../../shared/guide/staff-articles';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useOpenChecklistFromLink, useOpenCompanyFromLink, useOpenFromLink, useOpenHubFromLink, useOpenInvoiceDetailsFromLink, useOpenJoiningFromLink, useOpenMessageFromLink, useOpenMovingFromLink, useOpenNamingFromLink, useOpenNewcomerFromLink, useOpenPartnerMoneyFromLink, useOpenPayoutFromLink, useOpenRateFromLink, useOpenStepsFromLink, useOpenStopFromLink, useOpenTextFromLink, useOpenTakeOutsFromLink } from './openFromLink';
import { BrandMark, ErrorNote, NotificationBell } from '../../shared/ui';
import { asksToSignIn } from '../../shared/ui/ErrorNote';
import { useT } from '../../shared/i18n';
import { CountryPick } from './CountryPick';
import { ConsoleBar } from './ConsoleBar';
import type { FigureAsked } from './figures';
import type { BarHit, HitKind } from './bar';
import type { SupportAsked } from './screens/SupportScreen';
import { CompaniesScreen } from './screens/CompaniesScreen';
import { CompanyRecordScreen } from './screens/CompanyRecordScreen';
import { CompanyHappeningScreen } from './screens/CompanyHappeningScreen';
import { CompanyPeopleScreen } from './screens/CompanyPeopleScreen';
import { LedgerScreen } from './screens/LedgerScreen';
import { openCompanyOf } from './companyView';
import { companyTags } from './money';
import { countryNameOf } from './presence';
import { ctag } from '../../shared/ui/ctag';
import { BordersScreen } from './screens/BordersScreen';
import { CorridorsScreen } from './screens/CorridorsScreen';
import { OpenCountrySteps } from './screens/OpenCountrySteps';
import { PresenceScreen } from './screens/PresenceScreen';
import { ConnectionsScreen } from './screens/ConnectionsScreen';
import { CodeRoutesScreen } from './screens/CodeRoutesScreen';
import { RegulationsScreen } from './screens/RegulationsScreen';
import { FilesScreen } from './screens/FilesScreen';
import { LegalScreen } from './screens/LegalScreen';
import { TrainingScreen } from './screens/TrainingScreen';
import { TrainingGateNudge } from './TrainingGate';
import { AbroadScreen } from './screens/AbroadScreen';
import { StaffReadsScreen } from './screens/StaffReadsScreen';
import { StaffScreen } from './screens/StaffScreen';
import { DocumentsScreen } from './screens/DocumentsScreen';
import { LanguagesScreen } from './screens/LanguagesScreen';
import { ZonesScreen } from './screens/ZonesScreen';
import { ZonePricesScreen } from './screens/ZonePricesScreen';
import type { MoneyStep } from './partnerMoneySteps';
import { PartnerMoneySteps } from './screens/PartnerMoneySteps';
import { ZonesAndPricesSteps } from './screens/ZonesAndPricesSteps';
import { HubDensityScreen } from './screens/HubDensityScreen';
import { MessagesScreen } from './screens/MessagesScreen';
import { messagesWaiting } from './messages';
import { questionsWaiting, staffAsk } from './questions';
import { QuestionsScreen } from './screens/QuestionsScreen';
import { HazardsScreen } from './screens/HazardsScreen';
import { CasesScreen } from './screens/CasesScreen';
import { caseScreenOf } from './cases';
import { PapersScreen } from './screens/PapersScreen';
import { waitingCount } from './papers';
import { papersWaiting } from './company';
import { casesWaiting } from './paperReports';
import { ApprovalsScreen, ClaimsScreen, DisposalScreen } from './screens/QueuesScreen';
import { ReportsScreen } from './screens/ReportsScreen';
import { MoneyScreen } from './screens/MoneyScreen';
import { CountryPaymentsScreen } from './screens/CountryPaymentsScreen';
import { ExchangeRatesScreen } from './screens/ExchangeRatesScreen';
import { FiguresScreen } from './screens/FiguresScreen';
import { StopsScreen } from './screens/StopsScreen';
import { VisitorsScreen } from './screens/VisitorsScreen';
import { HealthScreen } from './screens/HealthScreen';
import { PicturesScreen } from './screens/PicturesScreen';
import { SupportScreen } from './screens/SupportScreen';
import { NetworkScreen, StaffSetupScreen } from './screens/NetworkScreen';
import { RatesScreen } from './screens/RatesScreen';
import { ImportsScreen } from './screens/ImportsScreen';
import { AccountMovesScreen } from './screens/AccountMovesScreen';
import { PaperReportsScreen } from './screens/PaperReportsScreen';
import { IdDisputesScreen } from './screens/IdDisputesScreen';
import { LowRatingsScreen } from './screens/LowRatingsScreen';
import { StoppedScreen } from './screens/StoppedScreen';
import { BusinessesScreen } from './screens/BusinessesScreen';
import { StoresScreen } from './screens/StoresScreen';
import { movesWaiting } from './accountMoves';
import { disputesWaiting } from './idDisputes';
import { ratingsWaiting } from './lowRatings';
import { openJoining } from './joinSteps';
import { openMoving } from './moveSteps';
import { openNaming } from './nameSteps';
import { openPayout } from './payoutSteps';
import { openStop, stopsWaiting } from './stopSteps';
import { waitingOnStaff } from './businesses';
import { businessesWaiting } from './gs1Disputes';
import { MarketScreen } from './screens/MarketScreen';
import { DepotsScreen } from './screens/DepotsScreen';
import { MoversScreen } from './screens/MoversScreen';
import { SignInScreen } from './screens/SignInScreen';
import { WelcomeScreen } from './screens/WelcomeScreen';
import { passwordTokenFrom, welcomeTokenFrom } from './staff';
import { openStaffSteps } from './staffSteps';
import { ConsoleMenu } from './ConsoleMenu';
import { consClass, useTextSize } from './textSize';
import { ConsolePhoneNav, ConsoleRail } from './ConsoleNav';
import { SettingsScreen } from './screens/SettingsScreen';
import { carriersWaiting } from './carriers';
import { joiningWaiting } from './fleets';
import { applicationsOpen } from './partners';
import { SCREEN_META, companyGroupsFor, companyLanding, companyPagesOf, groupsFor, inCompany, offersCompanies } from './nav';
import { PilotScreen } from './screens/PilotScreen';
import { waitingLine } from './queues';
import { useWideScreen } from '../../shared/useWideScreen';
import { useTowerApp, type Screen } from './useTowerApp';
import { holds, offered } from './staffRoles';
import { riskWaiting } from './risks';
import { RisksScreen } from './screens/RisksScreen';
import { ReadAgainOnPick } from './readAgainOnPick';
import '../../shared/console.css';
import './tower.css';
// 2026-12-24 — last, so it has the last word: the console's standard look (ISO 9241-125; standard.css says what and why).
import './standard.css';
// 2026-12-25 — and after it, the same look in the dark (dark.css; look.ts says when): only names change their values.
import './dark.css';
import { standardStamps } from './stamp';

// …and its one way of writing a date and a time (stamp.ts). Here and nowhere else: the Business and Partner apps draw some of
// these screens for customers, who read a date as their own language writes it.
standardStamps();

/**
 * The operator console shell: a masthead, a navigation, and one work area — the navigation being a
 * grouped sidebar at a desk and a bottom bar with a slide-up sheet on anything narrower.
 *
 * No TopBar and no offline worker — two of the three things every other app in this repo has (its one worker, since
 * 2026-12-05, shows notices and keeps nothing). They are
 * answers to a question this surface does not ask ("a phone, in the field, maybe with no signal"). The
 * third, the BottomNav, IS here, but only below 1100px: a console is run at a desk and carried to a
 * tablet, and on the tablet it should behave like everything else this network puts in a hand. What it
 * keeps everywhere is the shared TOKENS and the shared meanings: orange is a state, blue is the action,
 * and every string is a catalogue key.
 */
export function App() {
  const t = useT();
  const textSize = useTextSize();
  const { state, actions } = useTowerApp();
  // Asked before the early returns, because a hook cannot be called conditionally — and read here rather
  // than left to CSS, because a stylesheet can move a menu but cannot swap it for a different one.
  const wide = useWideScreen();
  const [helpOpen, setHelpOpen] = useState(false);
  // 2026-12-09 — the hub a notice asked for (`?hub=`, w-stop 1): the network screen opens its card, then forgets it.
  const [askedHub, setAskedHub] = useState<string | null>(null);
  // 2026-12-16 (round 3, N2) — the country a notice asked for (`?checklist=`): Where we operate is paged, so its list is searched for
  // the country and its row opened, wherever the row stood; then forgotten.
  const [askedCountry, setAskedCountry] = useState<string | null>(null);
  // 2026-12-17 (y6) — the company whose take-outs a notice asked for (`?takeouts=`): Money opens at that company, its take-outs marked.
  const [askedTakeOuts, setAskedTakeOuts] = useState<{ entityId: string; seq: number } | null>(null);
  // 2026-12-23 — the company whose missing invoice details a notice asked for (`?invoices=`): Money opens at that company, the list in sight.
  const [askedDetails, setAskedDetails] = useState<{ entityId: string; seq: number } | null>(null);
  // 2026-12-24 — the currency a notice asked for (`?rate=`): Exchange rates opens with it in sight, marked.
  const [askedRate, setAskedRate] = useState<{ currency: string; seq: number } | null>(null);
  const [askedText, setAskedText] = useState<{ key: string; seq: number } | null>(null);
  // 2026-12-21 — what the console's bar asked a screen to open (ConsoleBar.tsx): each screen opens it once, by `seq`.
  const [askedSupport, setAskedSupport] = useState<SupportAsked | null>(null);
  const [askedMessage, setAskedMessage] = useState<{ reference: string; seq: number } | null>(null);
  const [askedShop, setAskedShop] = useState<{ name: string; seq: number } | null>(null);
  const [askedCase, setAskedCase] = useState<{ id: string; seq: number } | null>(null);
  const [askedBusiness, setAskedBusiness] = useState<{ id: string; seq: number } | null>(null);
  const [askedFigure, setAskedFigure] = useState<FigureAsked | null>(null);
  // 2026-12-31 — the steps for zones and prices, open in place of the page they were opened from (ZonesAndPricesSteps.tsx), and closed once
  // another page or another company is opened: coming back to the page shows the page.
  const [stepsAt, setStepsAt] = useState<{ entityId: string; on: Screen } | null>(null);
  const stepsOpen = Boolean(stepsAt && stepsAt.on === state.screen && stepsAt.entityId === state.entityId);
  const stepsShown = useRef(false);
  useEffect(() => {
    if (stepsShown.current && !stepsOpen) setStepsAt(null);
    stepsShown.current = stepsOpen;
  }, [stepsOpen]);
  // 2026-12-31 — and the steps for a partner's bank account and payment key (PartnerMoneySteps.tsx), the same way.
  const [moneyAt, setMoneyAt] = useState<{ entityId: string; on: Screen; step?: MoneyStep } | null>(null);
  const moneyOpen = Boolean(moneyAt && moneyAt.on === state.screen && moneyAt.entityId === state.entityId);
  const moneyShown = useRef(false);
  useEffect(() => {
    if (moneyShown.current && !moneyOpen) setMoneyAt(null);
    moneyShown.current = moneyOpen;
  }, [moneyOpen]);
  // 2026-12-31 — and the steps that open one country (OpenCountrySteps.tsx), in place of Where we operate until another page is opened.
  const [opening, setOpening] = useState<string | null>(null);
  useEffect(() => {
    if (state.screen !== 'presence') setOpening(null);
  }, [state.screen]);
  // Opened by the link a new member of staff was emailed: they choose their password before anything else is shown.
  const [welcome, setWelcome] = useState<string | null>(() => welcomeTokenFrom(typeof location === 'undefined' ? '' : location.hash));
  const [welcomed, setWelcomed] = useState<string | null>(null);
  // 2026-12-25 — and by the link a COMPANY'S ADMINISTRATOR was emailed (`#password=`): with their first email, or asked for
  // with "Forgot your password?". Whoever came by one lands on the company's sign-in afterwards, used or dead.
  const [choose, setChoose] = useState<string | null>(() => passwordTokenFrom(typeof location === 'undefined' ? '' : location.hash));
  const [byCompanyLink, setByCompanyLink] = useState<boolean>(() => choose !== null);
  const [companyWelcomed, setCompanyWelcomed] = useState<string | null>(null);
  // 2027-01-01 — the link pasted into a tab where the console is open already: only what stands after the `#` changes then, so the
  // page is not loaded again and nothing happened at all.
  useEffect(() => {
    const onHash = () => {
      const staff = welcomeTokenFrom(location.hash);
      const company = passwordTokenFrom(location.hash);
      if (!staff && !company) return;
      setWelcome(staff);
      setChoose(company);
      setByCompanyLink(company !== null);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  // The token leaves the address bar with the screen: it is not left there to be bookmarked or read off a shared screen.
  const leaveWelcome = () => {
    history.replaceState(null, '', location.pathname + location.search);
    setWelcome(null);
    setChoose(null);
  };

  if (state.phase === 'boot') return <div class="twr-boot" aria-busy="true" />;

  if (state.phase === 'outdated') {
    return (
      <div class="twr-signin">
        <div class="twr-signin__card">
          <h1 class="cons__title">{t('tower.outdated.title')}</h1>
          <p class="cons__lede">{t('tower.outdated.body')}</p>
          <button type="button" class="cbtn cbtn--primary" style="margin-top:14px" onClick={() => location.reload()}>
            {t('tower.outdated.cta')}
          </button>
        </div>
      </div>
    );
  }

  if (welcome || choose) {
    return (
      <WelcomeScreen
        kind={choose ? 'company' : 'staff'}
        key={(choose ?? welcome)!}
        token={(choose ?? welcome)!}
        onLeave={leaveWelcome}
        onDone={(email) => {
          const company = choose !== null;
          leaveWelcome();
          if (company) setCompanyWelcomed(email);
          else setWelcomed(email);
          // Somebody else's session open in this browser is not the new person's way in: they sign in as themselves.
          if (state.phase !== 'signin') actions.signOut();
        }}
      />
    );
  }

  if (state.phase === 'signin') {
    return <SignInScreen actions={actions} state={state} error={state.signInError} busy={state.loading} welcomed={welcomed} startAs={byCompanyLink ? 'company' : 'staff'} companyWelcomed={companyWelcomed} />;
  }

  // The setup key outside a sandbox: one screen, and no way to any other — the server refuses it all the rest.
  if (state.who?.setupOnly) {
    return (
      <div class={consClass(textSize)}>
        <header class="cons__mast">
          <div class="cons__brand">
            <BrandMark size={26} />
            <span class="cons__brandname">{t('tower.appTitle')}</span>
          </div>
          <ConsoleMenu
            name={state.who.name}
            warn={t('tower.signIn.unverified')}
            entries={[
              { key: 'help', icon: 'info' as const, label: t('guide.link'), onGo: () => setHelpOpen(true) },
              { key: 'out', icon: 'lock' as const, label: t('tower.signOut'), danger: true, onGo: actions.signOut },
            ]}
          />
          <HelpLink app="console" open={helpOpen} onOpenChange={setHelpOpen} articles={consoleArticles()} />
        </header>
        <main class="cons__main twr-setup">
          <StaffSetupScreen actions={actions} />
        </main>
      </div>
    );
  }

  /**
   * The navigation is built from WHAT THIS CALLER REACHES, never trimmed after the fact.
   *
   * Network staff work the hazard queue; a company's administrator does not, and a section whose every
   * row would answer 403 is worse than a missing one — it teaches somebody that the console is broken.
   * The companies view appears only for somebody who reaches more than one, because a comparison of one
   * company with itself is not a comparison. `groupsFor` then does the rest: it puts each reachable
   * screen under its group and DROPS a group nothing is left in, so an administrator is offered two
   * groups rather than four, two of them empty.
   */
  const isOperator = state.who?.mode === 'operator';
  // Round 38 — a member of staff is offered the screens of the roles they hold (staffRoles.ts); the setup key, all.
  const staffRoles = isOperator ? state.who?.roles : undefined;
  const available: Screen[] = ([
    // `movers` belongs in THIS list and not below it: the route behind it is operator-only, because it
    // carries hand-back reasons and names drivers. Offered to a company administrator it was a section
    // whose every read answers 403 — the same defect already tracked against the finance endpoint, and
    // one I introduced in the slice that added the screen.
    /*
     * WHAT IS STAFF'S AND WHAT IS THEIRS — the user, looking at a company's console: "Setup and money also
     * contain a lot of info that belongs to operators and not to them."
     *
     * RATES moved in here, because what a sister charges is an operator's knob and was the first thing a
     * company administrator saw on signing in. COMPANY moved out, because their own record is theirs to
     * keep — an operator picks a company from a list, an administrator IS one.
     */
    ...(isOperator ? (['network', 'pilot', 'stores', 'cases', 'hazards', 'claims', 'disposal', 'approvals', 'businesses', 'accountmoves', 'iddisputes', 'lowratings', 'stopped', 'paperreports', 'papers', 'reports', 'support', 'corridors', 'presence', 'pictures', 'borders', 'abroad', 'movers', 'rates', 'corules', 'ledger', 'connections', 'codes', 'rules', 'legal', 'files', 'training', 'staffreads', 'staff', 'risks', 'messages', 'documents', 'languages', 'figures', 'fxrates', 'payways', 'questions', 'visitors', 'stops', 'apphealth'] as Screen[]) : []),
    // 2026-11-09 — staff always: the first company is created there (it was offered only once two existed, so on a
    // server with the group alone nobody could create one — the owner: "'the companies' doesn't have the option").
    ...(offersCompanies(isOperator, state.entities?.length ?? 0) ? (['companies'] as Screen[]) : []),
    // 2026-12-25 — one company's own pages: what is happening there and who can sign in for it, for its own administrator too.
    'cohappening',
    'copeople',
    // Their own books and what they are owed — never the network's ledger, which is not theirs to read.
    'money',
    'company',
    // 2026-11-08 — a country's zones are its own company's to keep (the owner: "every country ... determine zones"); staff's administration reads and keeps them too.
    'zones',
    // 2026-11-08 — and its price card, beside its zones.
    'zoneprices',
    // 2026-11-12 — where hubs are needed, beside its zones (the plan "Hubs on the Road", step 3).
    'hubdensity',
    // Their own entry, their saved places and their password. Staff act for nobody and have none.
    ...(state.who?.entityId ? (['settings'] as Screen[]) : []),
    'imports',
    'market',
    // Y4 — offered to BOTH: a yard reads its own register here, and network staff read the directory.
    // The routes behind it answer either way, which is what the movers defect taught.
    'depots',
  ] as Screen[]).filter((s) => offered(s, staffRoles));
  // 2026-11-03 — a proofreader lands on what is theirs (Languages), not on a screen that tells them it is somebody else's.
  const landOn = staffRoles && !offered(state.screen, staffRoles) && state.screen !== 'settings' ? available[0] : undefined;
  useEffect(() => {
    if (landOn) actions.go(landOn);
  }, [landOn]);
  // 2026-12-05 — a notice opens the console at its screen, if it is one this person is offered (openFromLink.ts).
  useOpenFromLink(available, actions.go);
  // 2026-12-09 — and a notice about one hub opens its card on that screen (openFromLink.ts).
  useOpenHubFromLink(available, actions.go, setAskedHub);
  // 2026-12-16 — and a notice about one country's tick list opens that country's row on Where we operate (openFromLink.ts).
  useOpenChecklistFromLink(available, actions.go, (country) => {
    actions.open(country);
    setOpening(null);
    setAskedCountry(country);
  });
  // 2026-12-17 (y6) — and a notice about one company's take-outs brought in line opens Money at that company, marked (openFromLink.ts).
  useOpenTakeOutsFromLink(available, actions.go, (entityId) => {
    if (state.entityId !== entityId) void actions.chooseEntity(entityId);
    setAskedTakeOuts((was) => ({ entityId, seq: (was?.seq ?? 0) + 1 }));
  });
  // 2026-12-23 — and a notice about the invoice details of those we pay opens Money at the company that owes them (openFromLink.ts).
  useOpenInvoiceDetailsFromLink(available, actions.go, (entityId) => {
    if (state.entityId !== entityId) void actions.chooseEntity(entityId);
    setAskedDetails((was) => ({ entityId, seq: (was?.seq ?? 0) + 1 }));
  });
  // 2026-12-24 — and a notice about one currency's rate opens Exchange rates at it (openFromLink.ts).
  useOpenRateFromLink(available, actions.go, (currency) => setAskedRate((was) => ({ currency, seq: (was?.seq ?? 0) + 1 })));
  // 2027-01-01 — and a notice about one text opens its steps under Terms and notices (openFromLink.ts).
  useOpenTextFromLink(available, actions.go, (key) => setAskedText((was) => ({ key, seq: (was?.seq ?? 0) + 1 })));
  // 2027-01-01 — and a notice about a new colleague opens their steps under Network staff (openFromLink.ts).
  useOpenNewcomerFromLink(available, actions.go, (id) => openStaffSteps({ id }));
  // 2027-01-01 — and a notice about somebody we stopped opens that stop (openFromLink.ts).
  useOpenStopFromLink(available, actions.go, (who) => openStop({ show: who }));
  useOpenJoiningFromLink(available, actions.go, openJoining);
  useOpenMovingFromLink(available, actions.go, openMoving);
  // 2027-01-01 — and a notice about a payment without a name opens its steps (openFromLink.ts).
  useOpenNamingFromLink(available, actions.go, openNaming);
  // 2027-01-02 — and one about a payment we made opens what became of it (openFromLink.ts).
  useOpenPayoutFromLink(available, actions.go, openPayout);
  // 2026-12-29 — and a notice about one company, a partner of theirs, opens that company's first page (openFromLink.ts).
  useOpenCompanyFromLink(available, (entityId) => void actions.enterCompany(entityId));
  // 2026-12-31 — and a notice that a price card waits opens that company's steps for zones and prices, at the approval (openFromLink.ts).
  useOpenStepsFromLink(available, (entityId) => {
    setStepsAt({ entityId, on: 'zoneprices' });
    void actions.enterCompany(entityId, 'zoneprices');
  });
  // 2026-12-31 — and a notice that a partner's bank account or payment key waits opens the steps for its money, at what waits.
  useOpenPartnerMoneyFromLink(available, (entityId) => {
    setMoneyAt({ entityId, on: 'cohappening' });
    void actions.enterCompany(entityId);
  });
  // 2026-12-29 — and a notice about one message opens it on Messages (openFromLink.ts).
  useOpenMessageFromLink(available, actions.go, (reference) => {
    if (state.supportStatus !== 'open') void actions.readSupport('open');
    setAskedMessage((was) => ({ reference, seq: (was?.seq ?? 0) + 1 }));
  });
  // A member of staff's own notices: what waits on them, told even when the console is closed. Nobody else has any.
  const notices = actions.notices();
  /*
   * 2026-12-25 — A COMPANY THAT IS OPEN HAS A SIDEBAR OF ITS OWN (the owner: "opening 1 new company would come with it's own
   * sidebar and show everything related to what is happening"). Somebody with a list of companies (staff, or an administrator of
   * several) opens one from that list: the sidebar is then that company's pages and the way back, and nothing of the network's.
   * An administrator of one company alone IS that company: its pages lead their sidebar, with what else is theirs under them.
   */
  const company = openCompanyOf(state);
  const listed = available.includes('companies');
  const viewing = listed && inCompany(state.screen);
  const groups = !listed ? [...companyGroupsFor(available, company?.kind), ...groupsFor(available)] : viewing ? companyGroupsFor(available, company?.kind) : groupsFor(available);
  // A page this company does not have (zone prices, and a partner was opened from a notice): its first page, never another company's figures.
  const strayed = company && inCompany(state.screen) && !companyPagesOf(company.kind).includes(state.screen) ? companyLanding(available, company.kind) : null;
  useEffect(() => {
    if (strayed) actions.go(strayed);
  }, [strayed]);
  const companyHead = company ? (
    <div class="twr-railco">
      <b class="twr-railco__name">{company.name}</b>
      <span class="twr-railco__sub">{company.kind === 'group' ? t('tower.rates.group') : [company.jurisdiction ? countryNameOf(company.jurisdiction, state.catalogue) : null, company.currency].filter(Boolean).join(' · ')}</span>
      {companyTags(company).length ? (
        <span class="twr-caps">
          {companyTags(company).map((tag) => (
            <span key={tag.key} class={ctag(tag.tone)}>
              {tag.n != null ? t(tag.key, { n: tag.n }) : t(tag.key)}
            </span>
          ))}
        </span>
      ) : null}
    </div>
  ) : null;
  const inCompanyNav = viewing ? { name: company?.name ?? t('tower.co.none.title'), backLabel: t('tower.nav.companies'), onBack: () => actions.go('companies'), head: companyHead } : undefined;
  // 2026-12-21 — a hit from the bar, opened where it lives: only on a screen this person is offered (the server found it by the same roles).
  const openHit = (kind: HitKind, hit: BarHit) => {
    const seq = Date.now();
    if (hit.screen === 'support' && (kind === 'parcels' || kind === 'loads' || kind === 'bags' || kind === 'customers')) {
      if (!available.includes('support')) return;
      actions.go('support');
      // 2026-12-21 — a customer opens on their latest parcel's trail.
      return setAskedSupport({ kind: kind === 'customers' ? 'parcels' : kind, ref: hit.open, seq });
    }
    if (hit.screen === 'papers' && available.includes('papers')) {
      actions.go('papers');
      return actions.open(hit.open);
    }
    if (hit.screen === 'network' && available.includes('network')) {
      actions.go('network');
      if (kind === 'hubs') return setAskedHub(hit.open);
      if (kind === 'shops') return setAskedShop({ name: hit.open, seq });
      return;
    }
    if (hit.screen === 'cases' && available.includes('cases')) {
      actions.go('cases');
      return setAskedCase({ id: hit.open, seq });
    }
    if (hit.screen === 'businesses' && available.includes('businesses')) {
      actions.go('businesses');
      return setAskedBusiness({ id: hit.open, seq });
    }
    // 2026-12-25 — a company found opens as a company: on what is happening there, with its own sidebar.
    if (hit.screen === 'companies' && available.includes('cohappening')) void actions.enterCompany(hit.open);
  };

  /**
   * THE FOUR QUEUES ARE THE ONLY THINGS THAT COUNT.
   *
   * Not the companies, not the pictures, not the rates — a number beside a section reads as "this many
   * things are waiting for you", and "3" beside the companies would be a fact wearing the clothes of a
   * demand. Null while unread, everywhere: a badge of 0 says "you are up to date", which is a different
   * claim from "we have not looked yet".
   */
  const counts: Partial<Record<Screen, number | null>> = {
    cases: state.casesWaiting,
    hazards: state.hazards?.length ?? null,
    claims: state.claims == null && state.freightClaims == null && state.heldPays == null ? null : (state.claims?.length ?? 0) + (state.freightClaims?.length ?? 0) + (state.heldPays?.length ?? 0),
    disposal: state.disposal?.length ?? null,
    approvals: joiningWaiting(state.approvals, state.driverApplications, state.fleets, state.hubApplications, state.riderIds, state.badgePhotos, state.badgeDisputes, state.badgeIdMisses, state.badgeIdMissCounters, state.addressChanges, carriersWaiting(state.carriers), state.sellerIds, state.things),
    // A business waiting for its check, and — round 18 — a GS1 prefix two businesses say is theirs, waiting to be decided.
    businesses: businessesWaiting(waitingOnStaff(state.businesses), state.gs1Disputes),
    // Every one that is still open waits on one of us: a first look, or a second person's approval.
    accountmoves: movesWaiting(state.accountMoves),
    // Waiting on us: to be decided, to be approved, or an appointment whose day has come.
    iddisputes: disputesWaiting(state.idDisputes),
    // 2026-12-27 — a low rating to decide on, or a driver who objects to a pause: not the one the reader paused themselves.
    lowratings: ratingsWaiting(state.lowRatings, state.who?.name),
    // 2027-01-01 — somebody we stopped who answered, or whose day to look again is here: not an answer to a stop of the reader's own.
    stopped: stopsWaiting(state.stopped),
    // Every open one waits on one of us: to dismiss it, or — two of us — to strike the paper.
    paperreports: casesWaiting(state.paperReports),
    // FP4 — who is waiting on somebody HERE: off the road, or a renewed card sent and not yet read. A courier
    // whose licence is merely running out is waiting on nobody; one who has sent the new card is waiting on us.
    papers: waitingCount(state.papers),
    reports: state.reports?.length ?? null,
    // Round 39 — what incidents proposed, and ratings past their quarter.
    risks: riskWaiting(state.risk),
    // Every open message waits on one of us: a person wrote, and is waiting for an answer.
    messages: messagesWaiting(state.supportStatus === 'open' ? state.support : null),
    // Asked by people whom none of our pages answered: a page to write.
    questions: questionsWaiting(state.questionStatus === 'open' ? state.questions : null),
    // 2026-12-26 — companies that applied to become a partner wait for whoever may make a company. None: no number, never a nought.
    ...(isOperator && holds(staffRoles, 'admin') ? { companies: applicationsOpen(state.partnerApplications).length || null } : {}),
    // A company's own record is not a queue — except when a licence or a policy of theirs has lapsed or is in its last
    // two weeks: that waits on them and on nobody else, and their console opens on another screen.
    ...(isOperator ? {} : { company: papersWaiting(state.expiring) }),
  };

  return (
    <div class={consClass(textSize)}>
      <header class="cons__mast">
        <div class="cons__brand">
          <BrandMark size={26} />
          <span class="cons__brandname">{t('tower.appTitle')}</span>
          {/* The live line carries WORK, never identity — the same rule as the phone apps' TopBar. And it
              belongs to whoever HAS that work: the hazard queue is network staff's, so for a company
              administrator this slot stays empty rather than reporting forever that it is loading a
              queue nobody is going to fetch for them. */}
          {isOperator && (holds(staffRoles, 'support') || holds(staffRoles, 'vetting')) ? (
            <span class="cons__mastwork">
              ·{' '}
              {waitingLine(
                {
                  hazards: state.hazards?.length ?? null,
                  claims: state.claims == null && state.freightClaims == null && state.heldPays == null ? null : (state.claims?.length ?? 0) + (state.freightClaims?.length ?? 0) + (state.heldPays?.length ?? 0),
                  disposal: state.disposal?.length ?? null,
                  approvals: joiningWaiting(state.approvals, state.driverApplications, state.fleets, state.hubApplications, state.riderIds, state.badgePhotos, state.badgeDisputes, state.badgeIdMisses, state.badgeIdMissCounters, state.addressChanges, carriersWaiting(state.carriers), state.sellerIds, state.things),
                },
                t,
              )}
            </span>
          ) : null}
          {/* ONE LIVE VIEW: whether lists and counts are moving by themselves, or waiting for the connection to come
              back. Nothing until it has opened once, so a console does not flash "reconnecting" as it starts. */}
          {state.live === 'live' ? (
            <span class="ctag ctag--ok" title={t('tower.live.onHint')}>
              {t('tower.live.on')}
            </span>
          ) : state.live === 'connecting' ? (
            <span class="ctag ctag--warn" title={t('tower.live.backHint')}>
              {t('tower.live.back')}
            </span>
          ) : null}
        </div>
        {/*
          * ONE CONTROL, not six things along a line. What was here: "Signed in as X", the company, an
          * unverified tag, then Change password, Help and Sign out — four different weights competing,
          * with the identity (the thing an operator checks before a decision that names them) the
          * quietest of them. The user pointed at BondBridge's topbar, and it is right.
          *
          * The ONE thing that stays outside, visible without opening anything, is the unverified
          * warning: a name typed beside a shared setup key proves nothing, and every decision taken
          * here is attributed to it. A warning behind a click is a warning nobody reads.
          */}
        {/* 2026-12-21 — the one bar: Search finds records, people and pages; Ask answers from the figures (ConsoleBar.tsx). Staff's. */}
        {isOperator ? (
          <ConsoleBar
            client={actions.client()}
            offered={available}
            nameOf={(s) => t(SCREEN_META[s].labelKey)}
            onOpenHit={openHit}
            onOpenPage={actions.go}
            asks={available.includes('figures')}
            by={state.who?.name}
            onFigure={(asked) => {
              actions.go('figures');
              setAskedFigure({ ...asked, seq: Date.now() });
            }}
          />
        ) : null}
        {/* 2026-11-01 — the country a member of staff reads their lists in, among their own (staff separated by country). */}
        {state.who?.named ? <CountryPick state={state} actions={actions} /> : null}
        <div class="twr-mast__end">
          {/* 2026-12-05 — their notices: the list, turning them on on this computer, and the count on the console's icon. */}
          {notices ? <NotificationBell api={notices} /> : null}
          <ConsoleMenu
            name={state.who?.name ?? ''}
            under={state.who?.entityId ? companyName(state) : undefined}
            warn={state.creds?.mode === 'operator' ? t('tower.signIn.unverified') : undefined}
            entries={[
              // SETTINGS for anybody with an account of their own (the user: "these sort of actions live in
              // settings"). A company administrator keeps their entry, places and password there; a member of staff
              // their password, two-step sign-in and notices. The setup key is nobody in particular and has none.
              ...(state.who?.entityId || state.creds?.mode === 'staff' ? [{ key: 'settings', icon: 'edit' as const, label: t('tower.nav.settings'), onGo: () => actions.go('settings') }] : []),
              { key: 'help', icon: 'info' as const, label: t('guide.link'), onGo: () => setHelpOpen(true) },
              { key: 'out', icon: 'lock' as const, label: t('tower.signOut'), danger: true, onGo: actions.signOut },
            ]}
          />
        </div>
        <HelpLink app="console" open={helpOpen} onOpenChange={setHelpOpen} articles={consoleArticles()} ask={isOperator ? staffAsk(actions.client) : undefined} />
      </header>

      <div class="cons__body">
        {wide ? <ConsoleRail groups={groups} screen={state.screen} counts={counts} onGo={actions.go} company={inCompanyNav} /> : null}

        <main class="cons__main">
          {/* 2026-12-31 — the sign-in ended while they worked: one tap to the sign-in, above whatever each screen says of its own read. */}
          {state.error && asksToSignIn(state.error) ? <ErrorNote error={state.error} /> : null}
          {/* Off in a sandbox until somebody sets it up; required everywhere else, where nobody gets this far without it. */}
          {state.creds?.mode === 'staff' && state.staffTwoStep === false && state.screen !== 'settings' ? (
            <p class="cnote twr-nudge">
              <span>{t('tower.twoStep.nudge')}</span>
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => actions.go('settings')}>
                {t('tower.twoStep.nudgeCta')}
              </button>
            </p>
          ) : null}
          {/* 2026-12-14 — a lesson that keeps some of one's screens closed (vetting, money) is said on every screen. */}
          <TrainingGateNudge state={state} actions={actions} />
          {/* 2026-12-09 — every screen reads again when a country is picked (C1): drawn anew under the country now picked. */}
          {/* 2026-12-25 — a narrow screen has no sidebar to name the open company: said over each of its pages. */}
          {viewing && !wide && companyHead ? <div class="twr-costrip">{companyHead}</div> : null}
          <ReadAgainOnPick picked={state.picked}>
          {state.screen === 'settings' ? (
            <SettingsScreen state={state} actions={actions} />
          ) : !offered(state.screen, staffRoles) ? (
            // Round 38 — never a screen of refusals: a member of staff who lands outside their roles is told whose it is.
            <p class="cons__empty">{t('tower.roles.notYours')}</p>
          ) : state.screen === 'presence' ? (
            opening ? (
              <OpenCountrySteps key={opening} state={state} actions={actions} code={opening} onLeave={() => setOpening(null)} />
            ) : (
              <PresenceScreen state={state} actions={actions} askedCountry={askedCountry} onAskedCountrySeen={() => setAskedCountry(null)} onSteps={setOpening} />
            )
          ) : state.screen === 'connections' ? (
            <ConnectionsScreen state={state} actions={actions} />
          ) : state.screen === 'codes' ? (
            <CodeRoutesScreen state={state} actions={actions} />
          ) : state.screen === 'rules' ? (
            <RegulationsScreen state={state} actions={actions} />
          ) : state.screen === 'legal' ? (
            <LegalScreen state={state} actions={actions} />
          ) : state.screen === 'files' ? (
            <FilesScreen state={state} actions={actions} />
          ) : state.screen === 'training' ? (
            <TrainingScreen state={state} actions={actions} />
          ) : state.screen === 'staff' ? (
            <StaffScreen state={state} actions={actions} />
          ) : state.screen === 'staffreads' ? (
            <StaffReadsScreen state={state} actions={actions} />
          ) : state.screen === 'documents' ? (
            <DocumentsScreen state={state} actions={actions} asked={askedText} />
          ) : state.screen === 'languages' ? (
            <LanguagesScreen state={state} actions={actions} />
          ) : stepsOpen ? (
            <ZonesAndPricesSteps key={stepsAt!.entityId} state={state} actions={actions} entityId={stepsAt!.entityId} onLeave={() => setStepsAt(null)} />
          ) : moneyOpen ? (
            <PartnerMoneySteps key={moneyAt!.entityId} state={state} actions={actions} entityId={moneyAt!.entityId} openAt={moneyAt!.step} onLeave={() => setMoneyAt(null)} />
          ) : state.screen === 'zones' ? (
            <ZonesScreen state={state} actions={actions} onSteps={() => state.entityId && setStepsAt({ entityId: state.entityId, on: 'zones' })} />
          ) : state.screen === 'zoneprices' ? (
            <ZonePricesScreen state={state} actions={actions} onSteps={() => state.entityId && setStepsAt({ entityId: state.entityId, on: 'zoneprices' })} />
          ) : state.screen === 'hubdensity' ? (
            <HubDensityScreen state={state} actions={actions} />
          ) : state.screen === 'corridors' ? (
            <CorridorsScreen state={state} actions={actions} />
          ) : state.screen === 'support' ? (
            <SupportScreen state={state} actions={actions} asked={askedSupport} />
          ) : state.screen === 'pictures' ? (
            <PicturesScreen state={state} actions={actions} />
          ) : state.screen === 'figures' ? (
            <FiguresScreen state={state} actions={actions} asked={askedFigure} />
          ) : state.screen === 'fxrates' ? (
            <ExchangeRatesScreen state={state} actions={actions} asked={askedRate} />
          ) : state.screen === 'payways' ? (
            <CountryPaymentsScreen state={state} actions={actions} />
          ) : state.screen === 'money' ? (
            <MoneyScreen state={state} actions={actions} askedTakeOuts={askedTakeOuts} askedDetails={askedDetails} onPartnerMoney={(entityId, step) => setMoneyAt({ entityId, on: 'money', step })} />
          ) : state.screen === 'network' ? (
            <NetworkScreen state={state} actions={actions} askedHub={askedHub} onAskedHubSeen={() => setAskedHub(null)} askedShop={askedShop} />
          ) : state.screen === 'pilot' ? (
            <PilotScreen actions={actions} />
          ) : state.screen === 'borders' ? (
            <BordersScreen state={state} actions={actions} />
          ) : state.screen === 'abroad' ? (
            <AbroadScreen state={state} actions={actions} />
          ) : state.screen === 'company' ? (
            <CompanyRecordScreen state={state} actions={actions} />
          ) : state.screen === 'cohappening' ? (
            <CompanyHappeningScreen state={state} actions={actions} reaches={(page) => available.includes(page) && companyPagesOf(company?.kind).includes(page)} onPartnerMoney={(entityId) => setMoneyAt({ entityId, on: 'cohappening' })} />
          ) : state.screen === 'copeople' ? (
            <CompanyPeopleScreen state={state} actions={actions} />
          ) : state.screen === 'ledger' ? (
            <LedgerScreen state={state} actions={actions} />
          ) : state.screen === 'companies' ? (
            <CompaniesScreen state={state} actions={actions} />
          ) : state.screen === 'movers' ? (
            <MoversScreen state={state} actions={actions} />
          ) : state.screen === 'market' ? (
            <MarketScreen actions={actions} />
          ) : state.screen === 'depots' ? (
            <DepotsScreen state={state} actions={actions} />
          ) : state.screen === 'imports' ? (
            <ImportsScreen state={state} actions={actions} />
          ) : state.screen === 'rates' ? (
            <RatesScreen state={state} actions={actions} />
          ) : state.screen === 'corules' ? (
            <RatesScreen state={state} actions={actions} part="rules" />
          ) : state.screen === 'claims' ? (
            <ClaimsScreen state={state} actions={actions} />
          ) : state.screen === 'disposal' ? (
            <DisposalScreen state={state} actions={actions} />
          ) : state.screen === 'reports' ? (
            <ReportsScreen state={state} actions={actions} />
          ) : state.screen === 'businesses' ? (
            <BusinessesScreen state={state} actions={actions} asked={askedBusiness} />
          ) : state.screen === 'stores' ? (
            <StoresScreen state={state} actions={actions} />
          ) : state.screen === 'accountmoves' ? (
            <AccountMovesScreen state={state} actions={actions} />
          ) : state.screen === 'iddisputes' ? (
            <IdDisputesScreen state={state} actions={actions} />
          ) : state.screen === 'lowratings' ? (
            <LowRatingsScreen state={state} actions={actions} />
          ) : state.screen === 'stopped' ? (
            <StoppedScreen
              state={state}
              actions={actions}
              onHub={(mdpId) => {
                setAskedHub(mdpId);
                actions.go('network');
              }}
            />
          ) : state.screen === 'paperreports' ? (
            <PaperReportsScreen state={state} actions={actions} />
          ) : state.screen === 'approvals' ? (
            <ApprovalsScreen state={state} actions={actions} />
          ) : state.screen === 'papers' ? (
            <PapersScreen state={state} actions={actions} />
          ) : state.screen === 'cases' ? (
            <CasesScreen
              state={state}
              actions={actions}
              asked={askedCase}
              // 2026-12-28 — what a case is about, opened where it lives, as a hit of the bar is: only on a screen this person is offered.
              canOpen={(o) => available.includes(caseScreenOf(o.kind))}
              onOpen={(o) => openHit(o.kind, { id: o.ref, label: o.ref, screen: caseScreenOf(o.kind), open: o.ref })}
              // 2027-01-01 — and where somebody of it has to stop, the steps for that: only for who is offered them, and back to the cases after.
              onStop={available.includes('stopped') ? (people, caseId) => { openStop({ steps: { people, caseId }, back: 'cases' }); actions.go('stopped'); } : undefined}
            />
          ) : state.screen === 'risks' ? (
            <RisksScreen state={state} actions={actions} />
          ) : state.screen === 'visitors' ? (
            <VisitorsScreen actions={actions} />
          ) : state.screen === 'stops' ? (
            <StopsScreen actions={actions} />
          ) : state.screen === 'apphealth' ? (
            <HealthScreen actions={actions} />
          ) : state.screen === 'questions' ? (
            <QuestionsScreen state={state} actions={actions} />
          ) : state.screen === 'messages' ? (
            <MessagesScreen state={state} actions={actions} asked={askedMessage} onPartner={listed ? (entityId) => void actions.enterCompany(entityId) : undefined} />
          ) : (
            <HazardsScreen state={state} actions={actions} />
          )}
          </ReadAgainOnPick>
        </main>
      </div>

      {wide ? null : <ConsolePhoneNav groups={groups} screen={state.screen} counts={counts} onGo={actions.go} company={inCompanyNav} />}
    </div>
  );
}

/** The name of the company somebody is signed in as — its id until the list arrives to name it. */
function companyName(state: { who?: { entityId?: string } | null; entities?: { entityId: string; name: string }[] | null }): string {
  const id = state.who?.entityId ?? '';
  return state.entities?.find((e) => e.entityId === id)?.name ?? id;
}

