import { AskToOpen } from '../../../shared/opening/AskToOpen';
import { InviteRow } from '../../../shared/account/InviteRow';
import { agentConfig } from '../api';
import { useEffect, useRef, useState } from 'preact/hooks';
import { AuthImage, Button, Card, ErrorNote, GlanceNumber, Icon, NeedsSignalNote, Note, Pill, PlaceBox, PushPrompt, ReadAloud, Sheet, TopUpCostNote, type IconName, PhoneField } from '../../../shared/ui';
import { usePageCamera } from '../../../shared/ui/usePageCamera';
import { BsnCoverNote } from '../../../shared/ui/IdNumberNote';
import { capLine, type CustodyCapView } from '../../../shared/custodyCap';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { formatDate, useT, type MessageKey } from '../../../shared/i18n';
import { fromPlaceWords } from '../../../shared/placewords';
import { MapSearchSheet } from '../../../shared/ui/MapSearchSheet';
import { canLocate, currentPosition } from '../../../shared/position';
import { canAccept, canAcceptPaid, gateNotice, openHoursLine, homeSummary, licenceNotice, licenceReady, money, moneyShuts, papersReady, papersStep, papersWaitFor, setUpLeft, setUpOpens, MIN_SHELF_SLOTS, type SetUpItem } from '../logic';
import { PhotoField } from './PhotoField';
// 2026-11-03 — the shop's ID and trading licence: a photo, or a photo or PDF from the phone (the shared field).
import { PhotoField as PaperField } from '../../../shared/ui/PhotoField';
import { PeopleSheet } from './PeopleSheet';
import { ShopScreens, type ScreenAsk } from './ScreensSheet';
import { MaterialsSheet } from './MaterialsSheet';
import { LearnSheet } from '../../../shared/learn/LearnSheet';
import { addPictureGroup } from '../../../shared/learn/pictures';
import { onLaunch } from '../../../shared/launch';
import type { LessonAsk } from '../../../shared/learn/LearnPlayer';
import { SiteToolsSheet } from '../../../shared/site-tools/SiteToolsSheet';
import type { AgentActions, AgentState, Screen } from '../useAgentApp';
import type { GeoPoint } from '../../../shared/geo';
import type { AgentView, DayHours, Weekday, WeeklyHours } from '../types';
import { useConnectivity } from '../../../shared/connectivity';
import { DeclarationCard } from '../../../shared/DeclarationCard';
import { InvoiceDetailsFirst, useDetailsFirst } from '../../../shared/InvoiceDetailsFirst';
import { PaidNotHere, ReceiptRows, ReceiptSheet } from '../../../shared/ReceiptSheet';
import { RecordDeclarationCard } from '../../../shared/RecordDeclarationCard';
import { StoppedCard } from '../../../shared/StoppedCard';
import type { SbgClient } from '../../../lib/sbg';
import { longerLine, OpenLonger } from '../../../shared/OpenLonger';
import { ComingInCard } from './ComingInCard';
import { TakeOutRow, TakeOutSheet } from './TakeOutSheet';
import { CashUpRow, CashUpSheet } from './CashUpSheet';
import { SiteNameSheet } from '../../../shared/SiteNameSheet';
import { closesNextDay, fullDaysOf, hoursProblems, meetsShopHours, MOST_PERIODS, SHOP_LEAST_DAYS, SHOP_LEAST_DAY_HOURS, type HoursAsk, type HoursPeriod } from '../../../shared/shopHours';
import { ClosuresSheet, closuresRowSub } from './ClosuresSheet';

// This app's lesson pictures, and no other app's (shared/learn/pictures.tsx says why).
addPictureGroup('shop', () => import('../../../shared/learn/pictures/shop'));
addPictureGroup('returns', () => import('../../../shared/learn/pictures/returns'));
addPictureGroup('float', () => import('../../../shared/learn/pictures/float'));

export interface HomeScreenProps {
  state: AgentState;
  actions: AgentActions;
  /** Round 39 — for the security declaration, which the owner signs (never somebody at the counter). */
  sbg?: SbgClient | null;
  /** 2026-12-05 — "People at the counter" asked for by its notice (`?go=people`), and when: opened once, then let go. */
  peopleAsk?: number | null;
  onPeopleShown?: () => void;
  /** 2026-12-09 — its name, asked for by the notice that SeeBuyGet refused a name (`?go=name`): opened once, then let go. */
  nameAsk?: number | null;
  onNameShown?: () => void;
  /** 2026-12-09 (w6-hub round 2) — its pin, asked for by the notice sent with its papers from its address (`?go=pin`): opened once. */
  pinAsk?: number | null;
  onPinShown?: () => void;
  /** 2026-12-15 (E6) — its hours, asked for by the notice that they are below a shop's least (`?go=hours`): opened once. */
  hoursAsk?: number | null;
  onHoursShown?: () => void;
  /** 2027-01-02 — a payment they typed the number of, asked for by its notice (`?go=receipt`): opened once. */
  receiptAsk?: number | null;
  onReceiptShown?: () => void;
  /** 2026-12-16 — its take-out, asked for by the notices of what became of one (`?go=takeout`): the sheet opened once. */
  takeOutAsk?: number | null;
  onTakeOutShown?: () => void;
}

/** The counter jobs, in field-frequency order. Each is one row — one task per screen. */
const JOBS: Array<{ screen: Screen; icon: IconName; titleKey: MessageKey; subKey: MessageKey; gated?: boolean; owner?: boolean }> = [
  { screen: 'accept', icon: 'box', titleKey: 'agent.accept.title', subKey: 'agent.home.jobAcceptSub', gated: true },
  { screen: 'release', icon: 'person', titleKey: 'agent.counter.title', subKey: 'agent.home.jobCounterSub' },
  { screen: 'handover', icon: 'truck', titleKey: 'agent.handover.title', subKey: 'agent.home.jobHandoverSub' },
  { screen: 'bag', icon: 'bag', titleKey: 'agent.bag.title', subKey: 'agent.home.jobBagSub' },
  { screen: 'receivebag', icon: 'bag', titleKey: 'agent.receivebag.title', subKey: 'agent.home.jobReceiveBagSub' },
  { screen: 'void', icon: 'refresh', titleKey: 'agent.void.title', subKey: 'agent.home.jobVoidSub' },
  // Round 35 — the tamper protocol: a parcel found cut or opened is held here and operations told.
  { screen: 'tamper', icon: 'warning', titleKey: 'agent.tamper.title', subKey: 'agent.home.jobTamperSub' },
  { screen: 'rates', icon: 'scale', titleKey: 'agent.rates.title', subKey: 'agent.home.jobRatesSub', owner: true },
  { screen: 'consignments', icon: 'bag', titleKey: 'agent.consignments.title', subKey: 'agent.home.jobConsignmentsSub' },
  // FB2b — answering a driver's price is occasional, not part of the daily counter loop, so it lives here
  // as a job rather than taking a fifth slot in the bottom nav. The badge above carries the urgency.
  { screen: 'freight', icon: 'truck', titleKey: 'agent.freight.title', subKey: 'agent.home.jobFreightSub', owner: true },
];

/** A shop's week, Sunday to Saturday (the user, 2026-10-26: "saturday should be the last day of the week"). */
const DAYS: Array<{ key: Weekday; labelKey: MessageKey }> = [
  { key: 'sun', labelKey: 'agent.hours.day.sun' },
  { key: 'mon', labelKey: 'agent.hours.day.mon' },
  { key: 'tue', labelKey: 'agent.hours.day.tue' },
  { key: 'wed', labelKey: 'agent.hours.day.wed' },
  { key: 'thu', labelKey: 'agent.hours.day.thu' },
  { key: 'fri', labelKey: 'agent.hours.day.fri' },
  { key: 'sat', labelKey: 'agent.hours.day.sat' },
];

type SheetKind = 'topup' | 'receipt' | 'takeout' | 'cashup' | 'price' | 'close' | 'photo' | 'location' | 'address' | 'hours' | 'closures' | 'name' | 'people' | 'tools' | 'materials' | 'learn' | 'screens' | null;

/**
 * WHERE MY SHOP SAYS OPEN OR CLOSED, what the shop does about it: "Close for now" (asked first) or "Reopen the shop" — and,
 * 2026-12-24, "Stay open longer today": on a busy day today's closing time moves later in two taps, by the owner or whoever works
 * the counter (shared/OpenLonger.tsx). That link is there only while the server says a later time can still be chosen.
 */
export function ShopOpenActions({ agent, busy, onCloseAsk, actions }: { agent: AgentView | null | undefined; busy: string | null; onCloseAsk: () => void; actions: Pick<AgentActions, 'setOpen' | 'openLonger'> }) {
  const t = useT();
  const open = agent?.openState !== 'closed';
  return (
    <div class="home__shopactions">
      <Button variant="link" icon={open ? 'close' : 'home'} full={false} onClick={() => (open ? onCloseAsk() : void actions.setOpen(true))} busy={busy === 'open'}>
        {open ? t('agent.home.closeForNow') : t('agent.home.reopen')}
      </Button>
      <OpenLonger longer={agent?.longer} busy={busy === 'longer'} onChoose={(minutes) => void actions.openLonger(minutes)} />
    </div>
  );
}

/**
 * The PUDO's operational cockpit (My shop). Action-first: shop identity + status at the top, the wallet the
 * day runs on, a live health strip (shelf occupancy + rating), then the counter jobs, then the shop settings —
 * each edited in its own slide-up sheet. Backed entirely by what the shop already exposes; the heavier
 * dashboard sections (staff, payouts, forecasts) are deliberately out of scope.
 */
export function HomeScreen({ state, actions, sbg, peopleAsk, onPeopleShown, nameAsk, onNameShown, pinAsk, onPinShown, hoursAsk, onHoursShown, receiptAsk, onReceiptShown, takeOutAsk, onTakeOutShown }: HomeScreenProps) {
  const t = useT();
  const [sheet, setSheet] = useState<SheetKind>(null);
  const agent = state.agent;
  // 2026-12-14 — a lesson asked for by a link (`?lesson=<id>`: a practice round coming back, or a notice): Learn opens at it.
  const [lessonAsk, setLessonAsk] = useState<LessonAsk | null>(null);
  useEffect(
    () =>
      onLaunch('lesson', (asked) => {
        setLessonAsk({ ...asked, at: Date.now() });
        setSheet('learn');
      }),
    [],
  );
  // 2026-12-24 — the code a television shows, scanned with the phone's own camera (`?screen=<code>`, from seebuyget.com/tv): Screens
  // opens, and on it the sheet that connects it, the code filled in. It waits through the sign-in, as a lesson does.
  const [screenAsk, setScreenAsk] = useState<ScreenAsk | null>(null);
  useEffect(
    () =>
      onLaunch('screen', (code) => {
        setScreenAsk({ code, at: Date.now() });
        setSheet('screens');
      }),
    [],
  );
  const [topUpBy, setTopUpBy] = useState<{ amount: number } | null>(null);
  const gate = gateNotice(agent, state.gate, t);
  // Papers first, money after: a shop that is not approved yet is not told to top up to take a parcel in.
  const step = papersStep(agent);
  const awaitingApproval = step?.kind === 'send' || step?.kind === 'with_staff';
  const open = agent?.openState !== 'closed';
  // One of the shop's people at the counter: the owner's rows — money, prices, hours, people, papers — are not theirs.
  const staff = state.staff;

  // 2026-12-05 — the shop's own sign-in typed too many wrong badge codes today: its notice opens "People at the counter" here,
  // in one tap, where each of its people is added to sign in as themselves. Not for one of those people: the sheet is the owner's.
  useEffect(() => {
    if (peopleAsk == null) return;
    if (!staff) setSheet('people');
    onPeopleShown?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peopleAsk]);

  // 2026-12-09 — SeeBuyGet refused the shop's name: its notice opens the name here, in one tap, to choose another. The owner's.
  useEffect(() => {
    if (nameAsk == null) return;
    if (!staff) setSheet('name');
    onNameShown?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nameAsk]);

  // 2026-12-09 (w6-hub round 2) — its papers sent from where its address placed it: the notice opens its map here, in one tap, to
  // drop its own pin (approval waits for it). The owner's, as the map row is.
  useEffect(() => {
    if (pinAsk == null) return;
    if (!staff) setSheet('location');
    onPinShown?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinAsk]);

  // 2026-12-15 (E6) — its hours below a shop's least: the notice opens its hours here, in one tap. The owner's, as the hours row is.
  useEffect(() => {
    if (hoursAsk == null) return;
    if (!staff) setSheet('hours');
    onHoursShown?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hoursAsk]);

  // 2026-12-16 — a notice of what became of its take-out (paid, back, put back with why): the take-out sheet here, in one tap, where
  // it is said. The owner's, as the take-out row is.
  useEffect(() => {
    if (takeOutAsk == null) return;
    if (!staff) setSheet('takeout');
    onTakeOutShown?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [takeOutAsk]);
  useEffect(() => {
    if (receiptAsk == null) return;
    if (!staff) setSheet('receipt');
    onReceiptShown?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [receiptAsk]);

  // Refresh the shelf occupancy each time the cockpit is shown (Home re-mounts on navigation), so a bag just
  // received or a pickup just handed over shows the new free-slot count — not a stale first-mount snapshot.
  useEffect(() => {
    void actions.loadShelf();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shelf = state.shelf;
  const usedPct = shelf && shelf.capacity > 0 ? Math.round(((shelf.capacity - shelf.available) / shelf.capacity) * 100) : 0;
  const occTone = usedPct > 85 ? 'danger' : usedPct > 60 ? 'warn' : 'ok';

  // 2026-12-09 (w2-shop) — a set-up item opens the place it is set in Shop settings: the map, the hours, the shelf.
  const openSetting = (item: SetUpItem) => {
    const to = setUpOpens(item);
    if ('screen' in to) actions.go(to.screen);
    else setSheet(to.sheet);
  };

  const r = agent?.rating;
  const ratingText = r?.count ? (r.isNew ? t('agent.home.ratingNew') : r.average.toFixed(1)) : '—';

  return (
    <div class="scr">
      {state.error ? <ErrorNote error={state.error} onRetry={actions.refresh} /> : null}
      {/* Round 39 — the security declaration, while it asks for their hand: at joining, and every year. */}
      {state.staff ? null : <DeclarationCard sbg={sbg ?? null} />}
      {/* 2026-12-16 — the criminal record its country asks since it was let in: the owner's one tick, its work going on meanwhile. */}
      {state.staff || !agent ? null : <RecordDeclarationCard sbg={sbg ?? null} who={{ kind: 'shop', did: agent.did }} />}
      {/* Round 40 — the trading licence, from thirty days before it runs out: the owner's to renew, never the counter's. */}
      {state.staff ? null : <Licence state={state} actions={actions} />}

      {/* Shop identity — photo + name + status. The photo taps through to its own sheet. */}
      <Card>
        <div class="shophead">
          {staff ? (
            <div class="shophead__photo">{agent?.shopfrontMediaId ? <AuthImage mediaId={agent.shopfrontMediaId} load={actions.loadMedia} alt={t('agent.home.photoAlt')} /> : <Icon name="home" size={26} />}</div>
          ) : (
            <button type="button" class="shophead__photo" onClick={() => setSheet('photo')} aria-label={agent?.shopfrontMediaId ? t('agent.home.changePhoto') : t('agent.home.addPhoto')}>
              {agent?.shopfrontMediaId ? (
                <AuthImage mediaId={agent.shopfrontMediaId} load={actions.loadMedia} alt={t('agent.home.photoAlt')} />
              ) : (
                <span class="shophead__placeholder">
                  <Icon name="camera" size={26} />
                  <span>{t('agent.home.addPhoto')}</span>
                </span>
              )}
            </button>
          )}
          <div class="shophead__body">
            <h1 class="shophead__name">{agent?.shopName ?? '…'}</h1>
            {/* 2026-12-09 — for 90 days after a rename, what customers see beside the name (P3). */}
            {agent?.formerly ? <p class="shophead__meta">{t('shop.formerly', { name: agent.formerly })}</p> : null}
            <p class="shophead__meta">{agent ? (agent.priceZone ? t('agent.priceZone', { zone: agent.priceZone.name, group: agent.priceZone.groupName }) : t('agent.zone', { zone: agent.zone })) : ''}</p>
            {/* 2026-11-09 — its GS1 location number, given by SeeBuyGet: tap the letters to learn what it is. */}
            {agent?.gln ? <p class="shophead__meta"><Abbreviated text={t('agent.gln', { gln: agent.gln })} /></p> : null}
            {/* 2026-11-09 — a hub's counter: what goes to and comes from the hub's floor goes by hand. */}
            {agent?.hubCounterOf ? <p class="shophead__meta">{t('agent.hubCounter')}</p> : null}
            <Pill tone={open ? 'ok' : 'idle'} dot>{open ? t('agent.open') : t('agent.closed')}</Pill>
            {/* 2026-12-17 — its switch and its hours disagree: said here, where it sets open or closed, never as a notice. */}
            {openHoursLine(agent, t) ? (
              <p class="shophead__meta" role="status">
                {openHoursLine(agent, t)}
              </p>
            ) : null}
            {/* 2026-12-24 — open longer today: said where it says open or closed, a live fact for whoever is at the counter. */}
            {longerLine(agent?.longer, t) ? (
              <p class="shophead__meta" role="status">
                {longerLine(agent?.longer, t)}
              </p>
            ) : null}
          </div>
        </div>
        <ShopOpenActions agent={agent} busy={state.busy} onCloseAsk={() => setSheet('close')} actions={actions} />
      </Card>

      {/* 2026-12-09 — stopped by SeeBuyGet staff (the owner's S3). 2027-01-01 — in the card all four apps share, above everything but the shop's
          own name: its notice opens this screen, and the answer is the one thing to do. */}
      <StoppedCard sbg={sbg ?? null} app="agent" owner={agent?.did} stop={agent?.stoppedByStaff} title={t('agent.logic.gateStoppedTitle')} goesOn={t('agent.logic.gateStoppedGoesOn')} staff={Boolean(staff)} />

      <ShopMoney agent={agent} staff={staff} onTopUp={() => setSheet('topup')} />
      {/* 2026-12-15 (E2) — take money out of the balance, where the shop's company lets it: one tap from the balance. */}
      <TakeOutRow view={state.takeOut} staff={staff} onOpen={() => setSheet('takeout')} />
      {/* 2026-12-22 — the day's cash at the counter (money slice 3): the owner's every line, a person at the counter their own. Not
          where SeeBuyGet holds no money for the shop: no cash parcel is charged there. */}
      {agent && (staff || agent.balance !== null) ? <CashUpRow staff={!!staff} onOpen={() => setSheet('cashup')} /> : null}

      {/* Live health: shelf occupancy + rating. */}
      <div class="healthstrip">
        <div class="health">
          <span class="health__label">{t('agent.home.occupancyTitle')}</span>
          <div class="occbar" role="img" aria-label={t('agent.home.occupancyAria', { pct: usedPct })}>
            <span class={`occbar__fill occbar__fill--${occTone}`} style={`width:${usedPct}%`} />
          </div>
          <span class="health__sub">{shelf ? `${t('agent.home.occupancyLabel', { free: shelf.available, total: shelf.capacity })}${shelf.held ? ` · ${t('agent.home.occupancyHeld', { count: shelf.held })}` : ''}${occTone === 'danger' ? ` · ${t('agent.home.occupancyNearlyFull')}` : ''}` : state.shelfState === 'error' ? t('agent.home.occupancyUnavailable') : t('agent.records.loadingShort')}</span>
        </div>
        <div class="health">
          <span class="health__label">{t('agent.home.ratingLabel')}</span>
          <span class="health__big">{ratingText}</span>
        </div>
      </div>

      {/* A TOP-UP STILL WAITING ON THE PROVIDER, said on the home screen and not only inside the sheet.
          "Why is my balance still low" is asked here, looking at the float — and the answer to it is the
          most useful sentence this screen can carry that day. */}
      {state.funding?.status === 'awaiting' ? (
        <button type="button" class="row" onClick={() => setSheet('topup')}>
          <span class="row__ic">
            <Icon name="clock" size={24} />
          </span>
          <span class="row__body">
            {/* Paid, and being checked with M-Pesa before it is credited (2026-11-01): said, not "waiting for your payment". */}
            <span class="row__t">
              {state.funding.checking
                ? t('agent.home.topUpChecking', { amount: money(state.funding.checking.amount, state.funding.checking.currency) })
                : t('agent.home.topUpWaitNote', { amount: money(state.funding.amount, state.funding.currency) })}
            </span>
            <span class="row__s">{state.funding.checking ? t('agent.home.topUpCheckingRow') : t('agent.home.topUpWaitRow', { reference: state.funding.reference })}</span>
          </span>
          <span class="row__end">
            <Icon name="chevronRight" size={22} />
          </span>
        </button>
      ) : null}

      {/* 2027-01-01 — a number they typed from their receipt whose payment is not in the wallet: what became of it, where they look for it. */}
      <ReceiptRows receipts={state.receipts} kind="agent" onOpen={() => setSheet('receipt')} />

      {/* The same ask as the store's, and for a sharper reason: a shopkeeper who has paid at a kiosk is
          standing at their own counter unable to scan, and the alternative to being told is refreshing. */}
      <PushPrompt
        api={actions.notifications}
        title={t('agent.push.title')}
        reason={t('agent.push.reason')}
        turnOn={t('agent.push.turnOn')}
        notNow={t('agent.push.notNow')}
        storageKey="glos-agent-push-asked"
      />

      {/* 2026-12-09 (w2-shop) — what the shop has still to set itself, each one tap from where it is set: a live fact, never dismissed. */}
      {staff ? null : <SetUp agent={agent} onOpen={openSetting} />}
      {staff ? null : <Papers state={state} actions={actions} onSetUp={openSetting} sbg={sbg ?? null} />}
      {/* Round 38 — a new shop's custody cap: what it holds, the most it may now, how it grows. A live fact, never dismissed. */}
      <CapNote view={state.custodyCap} />
      {gate ? <Note tone={gate.tone} icon={gate.tone === 'danger' ? 'lock' : gate.tone === 'info' ? 'clock' : 'wallet'} title={gate.title} detail={gate.detail} /> : null}
      {/* 2026-11-04 — not open in this shop's country: the way to ask SeeBuyGet to open there. */}
      {!staff && state.gate?.code === 'COUNTRY_NOT_OPEN' ? <AskToOpen country={agent?.country} kind="shop" config={agentConfig()} /> : null}

      {/* 2026-11-05 — PRE-DROP-OFF: what is booked to be handed in here, each holding a place on the shelf. */}
      <ComingInCard expected={shelf?.expected} held={shelf?.held} />

      {/* Quick actions — the counter jobs, under their own heading as the settings below them have theirs. */}
      <Card title={t('agent.home.jobsTitle')}>
      <div class="rows" role="list">
        {JOBS.filter((j) => !(staff && j.owner)).map((j) => {
          // 2026-12-27 — the balance too low for cash: open all the same, for a parcel paid by phone or QR code.
          const paidOnly = Boolean(j.gated) && canAcceptPaid(state.gate);
          // 2027-01-01 — stopped by staff: what was booked here before is still taken in, so the counter stays open for that.
          const bookedOnly = Boolean(j.gated) && state.gate?.code === 'SHOP_STOPPED';
          const disabled = j.gated ? !canAccept(state.gate) && !paidOnly && !bookedOnly : false;
          const shut = awaitingApproval ? 'agent.home.approvalFirst' : moneyShuts(state.gate) ? 'agent.home.topUpFirst' : 'agent.home.shutNow';
          return (
            <button key={j.screen} type="button" class="row" disabled={disabled} onClick={() => actions.go(j.screen)}>
              <span class="row__ic">
                <Icon name={j.icon} size={24} />
              </span>
              <span class="row__body">
                <span class="row__t">{t(j.titleKey)}</span>
                <span class="row__s">{t(disabled ? shut : bookedOnly ? 'agent.home.bookedOnly' : paidOnly ? 'agent.counterPay.homeSub' : j.subKey)}</span>
              </span>
              <span class="row__end">
                {j.screen === 'handover' && state.shopParcels.length ? <span class="row__count">{state.shopParcels.length}</span> : null}
                <Icon name="chevronRight" size={22} />
              </span>
            </button>
          );
        })}
      </div>
      </Card>

      {/* Shop settings — each opens its own sheet (or the shelf screen). The owner's, all of them. */}
      {staff ? null : <Card title={t('agent.home.shopSettings')}>
        <div class="rows">
          <SettingRow icon="pin" title={t('agent.home.locationRow')} sub={t('agent.home.locationSub')} onClick={() => setSheet('location')} />
          {/* 2026-12-09 (w6-hub round 2) — its typed address, placed again by the same search as at sign-up. Not a hub's counter: it
              stands at its hub's address. */}
          {agent && !agent.hubCounterOf ? <SettingRow icon="home" title={t('agent.address.row')} sub={agent.physicalAddress || t('agent.address.rowNone')} onClick={() => setSheet('address')} /> : null}
          {/* 2026-12-09 — the shop's name, its own to change (P3); the old one still finds it for 90 days. Not a hub's counter: it carries the hub's name. */}
          {agent && !agent.hubCounterOf ? <SettingRow icon="home" title={t('agent.name.row')} sub={agent.shopName} onClick={() => setSheet('name')} /> : null}
          <SettingRow icon="clock" title={t('agent.home.hoursRow')} sub={t('agent.home.hoursSub')} onClick={() => setSheet('hours')} />
          {/* 2026-12-15 (E6) — a holiday is planned here, ahead, rather than by shorter hours: whole days, its own to change or call off. */}
          <SettingRow icon="moon" title={t('agent.closures.row')} sub={closuresRowSub(agent, t)} onClick={() => setSheet('closures')} />
          <SettingRow icon="scale" title={t('agent.home.changePrice')} sub={t('agent.home.priceSub', { price: money(agent?.pricePerParcel, agent?.currency) })} onClick={() => setSheet('price')} />
          <SettingRow icon="grid" title={t('agent.home.shelfLink')} sub={t('agent.home.shelfSub')} onClick={() => actions.go('shelf')} />
          {/* 2026-12-24 — a television at the counter: where each parcel goes on the shelf and where it is taken from, by itself. */}
          {sbg ? <SettingRow icon="tv" title={t('screens.name')} sub={t('agent.screens.rowSub')} onClick={() => setSheet('screens')} /> : null}
          <SettingRow icon="person" title={t('agent.people.row')} sub={t('agent.people.rowSub')} onClick={() => setSheet('people')} />
          {/* 2026-11-13 — its tools: what it can lift and weigh decides what it takes (the owner: "shop and hub tools"). */}
          {actions.tools ? <SettingRow icon="weight" title={t('tools.row')} sub={t('tools.rowSub')} onClick={() => setSheet('tools')} /> : null}
        </div>
      </Card>}

      {/* 2026-12-13 — posters and guides SeeBuyGet approved for the shops of this country: the owner's and the counter's alike. */}
      {sbg && agent ? (
        <Card>
          <div class="rows">
            <SettingRow icon="printer" title={t('agent.materials.row')} sub={t('agent.materials.rowSub')} onClick={() => setSheet('materials')} />
            {/* 2026-12-14 — lessons on the counter's work, with practice on these same screens: theirs to take or to leave. */}
            <SettingRow icon="star" title={t('learn.title')} sub={t('agent.learn.rowSub')} onClick={() => setSheet('learn')} />
          </div>
        </Card>
      ) : null}

      {/* Help, "stop showing me this" and sign out moved to the account menu in the bar — they belong
          to the person, not to this screen. Read aloud stays: it reads out what is on THIS screen. */}
      <InviteRow app="agent" />

      <div class="scr__foot">
        <ReadAloud text={() => homeSummary(state.agent, state.gate, t)} label={t('agent.readAloud')} />
      </div>

      <TopUpSheet open={sheet === 'topup'} onClose={() => setSheet(null)} state={state} actions={actions} start={topUpBy} onReceipt={staff ? undefined : () => setSheet('receipt')} />
      {!staff ? (
        <ReceiptSheet
          open={sheet === 'receipt'}
          onClose={() => setSheet(null)}
          sbg={sbg ?? null}
          payer={agent ? { kind: 'agent', id: agent.did } : null}
          currency={agent?.currency}
          receipts={state.receipts}
          onReceipts={actions.keepReceipts}
          onArrived={() => void actions.refresh()}
        />
      ) : null}
      {!staff ? <TakeOutSheet open={sheet === 'takeout'} onClose={() => setSheet(null)} view={state.takeOut} busy={state.busy === 'takeout'} onAsk={actions.askTakeOut} onCancel={actions.cancelTakeOut} /> : null}
      {sheet === 'cashup' ? (
        <CashUpSheet
          read={actions.cashUp}
          staff={!!staff}
          onClose={() => setSheet(null)}
          sheet={staff ? undefined : { page: actions.cashSheet, file: actions.cashSheetFile, busy: state.busy === 'cash-sheet' }}
          onTopUp={
            staff
              ? undefined
              : (amount) => {
                  // 2026-12-27 — exactly what the day's cash took off the balance, filled in: one tap from the figure to the top-up.
                  setTopUpBy({ amount });
                  setSheet('topup');
                }
          }
        />
      ) : null}
      <PriceSheet open={sheet === 'price'} onClose={() => setSheet(null)} state={state} actions={actions} />
      <PhotoSheet open={sheet === 'photo'} onClose={() => setSheet(null)} state={state} actions={actions} />
      <LocationSheet open={sheet === 'location'} onClose={() => setSheet(null)} state={state} actions={actions} />
      <AddressSheet open={sheet === 'address'} onClose={() => setSheet(null)} state={state} actions={actions} />
      <HoursSheet open={sheet === 'hours'} onClose={() => setSheet(null)} state={state} actions={actions} onClosures={() => setSheet('closures')} />
      <ClosuresSheet open={sheet === 'closures'} onClose={() => setSheet(null)} state={state} actions={actions} />
      <NameSheet open={sheet === 'name'} onClose={() => setSheet(null)} state={state} actions={actions} />
      <PeopleSheet open={sheet === 'people'} onClose={() => setSheet(null)} api={actions.people} />
      {/* The shop's screens are its owner's to connect; one of its people who scanned a screen's code is told so. */}
      <ShopScreens staff={!!staff} sbg={sbg ?? null} open={sheet === 'screens'} onClose={() => setSheet(null)} asked={screenAsk} onAsked={() => setScreenAsk(null)} />
      {sbg && agent ? <MaterialsSheet open={sheet === 'materials'} onClose={() => setSheet(null)} sbg={sbg} did={agent.did} /> : null}
      {sbg && agent ? <LearnSheet open={sheet === 'learn'} onClose={() => setSheet(null)} sbg={sbg} who={staff?.memberId ?? agent.did} country={agent.country} currency={agent.currency} ask={lessonAsk} /> : null}
      {actions.tools ? <SiteToolsSheet open={sheet === 'tools'} onClose={() => setSheet(null)} load={actions.tools.load} save={actions.tools.save} upload={actions.tools.upload} /> : null}

      <Sheet open={sheet === 'close'} onClose={() => setSheet(null)} title={t('agent.home.closeSheetTitle')}>
        <p class="t-body">{t('agent.home.closeSheetBody')}</p>
        <Button
          chevron={false}
          busy={state.busy === 'open'}
          onClick={() => {
            setSheet(null);
            void actions.setOpen(false);
          }}
        >
          {t('agent.home.closeConfirm')}
        </Button>
        <Button variant="link" icon="check" onClick={() => setSheet(null)}>
          {t('agent.home.stayOpen')}
        </Button>
      </Sheet>
    </div>
  );
}

/**
 * The money the day runs on — or, where we hold none for this shop, that fact. NULL is not an empty float: showing 0.00 and a
 * Top up button there invites a top-up the network would have to refuse. The owner's alone: one of the shop's people at the
 * counter (`staff`) is shown nothing of it.
 *
 * 2026-12-14 — and under it, its credit line: what is left of it now and the limit, in the same money as the balance. Nothing
 * where the server says none (no money held here) or predates it.
 */
export function ShopMoney({ agent, staff, onTopUp }: { agent: AgentView | null; staff: unknown; onTopUp: () => void }) {
  const t = useT();
  if (staff) return null;
  if (agent && agent.balance === null) return <GlanceNumber label={t('agent.home.noFloat')} value="—" sub={t('agent.home.noFloatSub')} />;
  return (
    <GlanceNumber
      label={t('agent.home.walletLabel')}
      value={money(agent?.balance, agent?.currency)}
      sub={agent ? t('agent.home.chargePer', { price: money(agent.pricePerParcel, agent.currency) }) : undefined}
      also={agent?.credit ? t('agent.home.creditLeft', { left: money(agent.credit.left, agent.currency), limit: money(agent.credit.limit, agent.currency) }) : undefined}
      aside={
        <Button variant="link" icon="wallet" full={false} onClick={onTopUp}>
          {t('agent.home.topUp')}
        </Button>
      }
    />
  );
}

function SettingRow({ icon, title, sub, onClick }: { icon: IconName; title: string; sub: string; onClick: () => void }) {
  return (
    <button type="button" class="row" onClick={onClick}>
      <span class="row__ic"><Icon name={icon} size={24} /></span>
      <span class="row__body">
        <span class="row__t">{title}</span>
        <span class="row__s">{sub}</span>
      </span>
      <span class="row__end"><Icon name="chevronRight" size={22} /></span>
    </button>
  );
}

/**
 * TOP UP — WHICH IS ASKING TO PAY, NOT PAYING.
 *
 * This sheet used to take a number, close itself, and show "Balance topped up · Added 50.00". The money
 * had not moved and nobody outside the building had said it had: the shop's own word created the entry.
 * It now hands back a reference, and the sheet's job is to make that reference impossible to mistype and
 * to be honest about what happens next — the float changes when the payment provider confirms it.
 *
 * So the sheet has two faces. With a request waiting, it shows the reference and the rail's own words and
 * offers nothing else, because there is nothing else to do. With none, it asks for an amount.
 * `start` (2026-12-27): asked for from the cash-up, the amount to start from — anew each time it is asked.
 */
export function TopUpSheet({ open, onClose, state, actions, start, onReceipt }: { open: boolean; onClose: () => void; state: AgentState; actions: AgentActions; start?: { amount: number } | null; onReceipt?: () => void }) {
  const t = useT();
  const [amount, setAmount] = useState('50');
  useEffect(() => {
    if (start) setAmount(String(start.amount));
  }, [start]);
  const [phone, setPhone] = useState('');
  const value = Number(amount);
  // Asked of M-Pesa through SeeBuyGet: with no signal it is said here, and the button waits, rather than an error behind the sheet.
  const { online } = useConnectivity();
  // A float is paid into in the shop's company's money: the box says which, and so does the button.
  const currency = state.agent?.currency;
  const waiting = state.funding?.status === 'awaiting' ? state.funding : null;
  const refused = state.funding?.status === 'failed' ? state.funding : null;

  if (waiting) {
    return (
      <Sheet open={open} onClose={onClose} title={t(waiting.pushed ? 'agent.home.topUpPushTitle' : 'agent.home.topUpWaitTitle')}>
        {/*
         * TWO WAYS OF WAITING, AND THEY ASK DIFFERENT THINGS OF THE PERSON.
         *
         * A prompt is on their phone: the job is to pick it up and enter a PIN, and the biggest thing on
         * the sheet should say so. Nobody pushed anything: the job is to read a reference off this screen
         * and type it at a kiosk, and the reference is the biggest thing. Showing the wrong one leaves a
         * shopkeeper watching a handset that is never going to ring.
         */}
        {waiting.checking ? (
          <Note
            tone="ok"
            icon="check"
            title={t('agent.home.topUpChecking', { amount: money(waiting.checking.amount, waiting.checking.currency) })}
            detail={t('agent.home.topUpCheckingBody', { ref: waiting.checking.providerRef })}
          />
        ) : (
          <Note
            tone="info"
            icon={waiting.pushed ? 'keypad' : 'clock'}
            title={t(waiting.pushed ? 'agent.home.topUpPushNote' : 'agent.home.topUpWaitNote', { amount: money(waiting.amount, waiting.currency) })}
            detail={waiting.instructions}
          />
        )}
        <div class="field">
          <span class="field__label">{t(waiting.pushed ? 'agent.home.topUpReferenceAlso' : 'agent.home.topUpReference')}</span>
          <p class="payref">{waiting.reference}</p>
        </div>
        <p class="t-body">{t('agent.home.topUpWaitBody')}</p>
        {/* 2026-12-22 — back without paying, or never sent there: the payment page again (Mollie's iDEAL). */}
        {waiting.link ? (
          <Button chevron={false} onClick={() => globalThis.location?.assign(waiting.link!)}>
            {t('common.topUp.payNow')}
          </Button>
        ) : null}
        <Button variant="outline" chevron={false} busy={state.refreshing} onClick={() => void actions.refresh()}>
          {t('agent.home.topUpCheck')}
        </Button>
        {waiting.checking ? null : <PaidNotHere byPhone={state.topUpNeedsPhone} onReceipt={onReceipt} />}
        <Button variant="link" icon="close" onClick={onClose}>
          {t('agent.home.notNow')}
        </Button>
      </Sheet>
    );
  }

  return (
    <Sheet open={open} onClose={onClose} title={t('agent.home.topUpTitle')}>
      <p class="t-body">{t('agent.home.topUpBody')}</p>
      {/* A prompt the payer answered "no" to, said in the provider's own words — because the next thing
          they will do is ask again, and "nothing happened" is not an answer they can act on. */}
      {refused?.failureReason ? <Note tone="warn" icon="clock" title={t('agent.home.topUpRefused')} detail={refused.failureReason} /> : null}
      <div class="field">
        <label class="field__label" for="topup">
          {currency ? t('agent.home.amountIn', { currency }) : t('agent.home.amount')}
        </label>
        <input id="topup" class="input" type="number" inputMode="decimal" min="1" step="any" value={amount} onInput={(e) => setAmount(e.currentTarget.value)} />
      </div>
      {/*
       * WHAT IT COSTS, HERE, WHERE THE AMOUNT IS BEING DECIDED.
       *
       * Directly under the box rather than by the button, because the threshold can only change what
       * somebody types while they are still typing it. Nothing at all renders where this sister charges
       * no fee, which is the default.
       */}
      <TopUpCostNote terms={state.topUpTerms} amount={value} risesBy={t('agent.home.topUpLands')} />
      {/*
       * THE NUMBER THE PROMPT GOES TO — typed, never read off the shop's record.
       *
       * The phone that pays is often not the one we have on file: a shopkeeper sends somebody to the
       * kiosk, the float is topped up from the owner's own line. And a PIN request landing on a handset
       * whose owner did not ask for it is the one thing worse than no prompt at all. Optional, because
       * the paybill has to keep working for everybody who has no phone to hand.
       */}
      {/* 2026-12-14 — only where the money is paid from a phone: a payment page asks no number. */}
      {state.topUpNeedsPhone ? (
        <div class="field">
          <label class="field__label" for="topup-phone">
            {t('agent.home.topUpPhone')}
          </label>
          <PhoneField id="topup-phone" value={phone} onInput={(v) => setPhone(v)} />
          <p class="hint">{t('agent.home.topUpPhoneHint')}</p>
        </div>
      ) : null}
      <NeedsSignalNote title={t('agent.home.topUpNeedsSignalTitle')} detail={t('agent.home.topUpNeedsSignalDetail')} />
      <Button
        chevron={false}
        busy={state.busy === 'topup'}
        disabled={!(value > 0) || !online}
        onClick={() => void actions.topUp(value, (state.topUpNeedsPhone && phone.trim()) || undefined)}
      >
        {value > 0 ? t(state.topUpNeedsPhone && phone.trim() ? 'agent.home.askAmountPush' : 'agent.home.askAmount', { amount: money(value, currency) }) : t('agent.home.addMoney')}
      </Button>
      <PaidNotHere byPhone={state.topUpNeedsPhone} onReceipt={onReceipt} />
      <Button variant="link" icon="close" onClick={onClose}>
        {t('agent.home.notNow')}
      </Button>
    </Sheet>
  );
}

function PriceSheet({ open, onClose, state, actions }: { open: boolean; onClose: () => void; state: AgentState; actions: AgentActions }) {
  const t = useT();
  // A number for the box to edit, not a sum said in words: no money beside it, no thousands separator.
  const [price, setPrice] = useState((Number(state.agent?.pricePerParcel) || 0).toFixed(2));
  const value = Number(price);
  return (
    <Sheet open={open} onClose={onClose} title={t('agent.home.priceTitle')}>
      <p class="t-body">{t('agent.home.priceBody')}</p>
      <div class="field">
        <label class="field__label" for="price">
          {state.agent?.currency ? t('agent.home.pricePerParcelIn', { currency: state.agent.currency }) : t('agent.home.pricePerParcel')}
        </label>
        <input id="price" class="input" type="number" inputMode="decimal" min="0" step="0.05" value={price} onInput={(e) => setPrice(e.currentTarget.value)} />
      </div>
      <Button
        chevron={false}
        busy={state.busy === 'price'}
        disabled={!(value >= 0)}
        onClick={() => {
          onClose();
          void actions.setPrice(Math.round(value * 100) / 100);
        }}
      >
        {t('agent.home.savePrice')}
      </Button>
      <Button variant="link" icon="close" onClick={onClose}>
        {t('agent.home.keepPrice')}
      </Button>
    </Sheet>
  );
}

function PhotoSheet({ open, onClose, state, actions }: { open: boolean; onClose: () => void; state: AgentState; actions: AgentActions }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const agent = state.agent;
  const camera = usePageCamera((f) => void actions.saveShopfront(f), { title: t('agent.home.photoTitle') });
  return (
    <Sheet open={open} onClose={onClose} title={t('agent.home.photoTitle')}>
      {camera.view}
      <div class="shopphoto">
        {agent?.shopfrontMediaId ? <AuthImage mediaId={agent.shopfrontMediaId} load={actions.loadMedia} alt={t('agent.home.photoAlt')} /> : <span class="shopphoto__empty"><Icon name="camera" size={30} /></span>}
      </div>
      <input
        ref={input}
        class="photo__input"
        type="file"
        data-upload="photo"
        accept="image/*"
        capture="environment"
        disabled={state.busy === 'shopfront'}
        onClick={camera.tap}
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (f) void actions.saveShopfront(f);
        }}
      />
      <Button chevron={false} busy={state.busy === 'shopfront'} onClick={() => input.current?.click()}>
        {agent?.shopfrontMediaId ? t('agent.home.changePhoto') : t('agent.home.addPhoto')}
      </Button>
      <p class="hint" style="margin-top:6px">{t('agent.home.photoHint')}</p>
      <Button variant="link" icon="check" onClick={onClose}>{t('agent.done')}</Button>
    </Sheet>
  );
}

/**
 * 2026-12-21 — WHERE THE SHOP IS, on the map from edge to edge (the owner: "In the shop app we can apply similar search as driver
 * app so we can increase the map size. Also the map and simple can be hidden … Read aloud only for three words is marginal").
 * The full-screen map of every app (MapSearchSheet): no Map/Simple switch; one search on the map takes a street, a place or the
 * shop's three words; under the map, the shop's three words in a box with a speaker beside them, its town, and Save.
 */
export function LocationSheet({ open, onClose, state, actions }: { open: boolean; onClose: () => void; state: AgentState; actions: AgentActions }) {
  const t = useT();
  const agent = state.agent;
  const [pin, setPin] = useState<GeoPoint | null>(agent?.location ?? null);
  const [query, setQuery] = useState('');
  const [finding, setFinding] = useState(false);
  const [found, setFound] = useState<{ kind: 'notFound' } | { kind: 'near'; where: string } | null>(null);
  const [here, setHere] = useState<'idle' | 'asking' | 'off'>('idle');
  // 2026-12-20 — the town or city it is counted in: the one it said, else the one its pin is in, to confirm or correct.
  const cityWas = agent?.city ?? agent?.cityFound ?? '';
  const [city, setCity] = useState(cityWas);
  // Each time the sheet opens: the shop's own pin and town, and no search left from last time.
  useEffect(() => {
    if (open) {
      setPin(agent?.location ?? null);
      setQuery('');
      setFound(null);
      setHere('idle');
      setCity(agent?.city ?? agent?.cityFound ?? '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  /** Three words put the pin on them; anything else is looked for in the shop's own country. */
  const search = async () => {
    const q = query.trim();
    if (!q) return;
    const byWords = fromPlaceWords(q);
    if (byWords) {
      setPin(byWords);
      setFound(null);
      return;
    }
    setFinding(true);
    const g = await actions.geocodePlace(q, agent?.country ? [agent.country] : []);
    setFinding(false);
    if (!g) return setFound({ kind: 'notFound' });
    setPin(g.location);
    setFound({ kind: 'near', where: g.matched ?? q });
  };
  const hereNow = async () => {
    if (!canLocate()) return setHere('off');
    setHere('asking');
    const point = await currentPosition(10_000);
    if (!point) return setHere('off');
    setHere('idle');
    setPin(point);
    setFound(null);
  };

  const moved = pin && (pin.lat !== agent?.location?.lat || pin.lng !== agent?.location?.lng);
  // Said or corrected: a shop that never said one confirms the town offered by saving it as it stands.
  const cityChanged = city.trim() !== (agent?.city ?? '') && Boolean(city.trim() || agent?.city);
  return (
    <MapSearchSheet
      open={open}
      onClose={onClose}
      title={t('agent.loc.title')}
      searchId="loc-search"
      query={query}
      onQuery={(q) => {
        setQuery(q);
        setFound(null);
      }}
      onSearch={() => void search()}
      searching={finding}
      placeholder={t('agent.loc.searchPh')}
      mapLabel={t('agent.loc.mapLabel')}
      pin={pin}
      onDrop={(loc) => {
        setPin(loc);
        setFound(null);
      }}
      findHere
    >
      {found?.kind === 'notFound' ? <p class="card__note" data-loc-found="none">{t('agent.loc.notFound')}</p> : null}
      {pin ? (
        // The words follow the pin on the map above — set there, not only shown (PlaceView, 2026-11-02). 2026-12-24 — an address first,
        // where there is one: what the search found, or the shop's own while the pin is where it was.
        <PlaceBox
          point={pin}
          address={found?.kind === 'near' ? found.where : moved ? null : agent?.physicalAddress}
          label={t(found?.kind === 'near' ? 'place.sheet.chosen' : 'agent.address.title')}
          wordsLabel={t('agent.loc.yourWords')}
          aloud={(words) => t('agent.loc.wordsAloud', { words })}
          aloudLabel={t('agent.loc.sayWords')}
        >
          {found?.kind === 'near' ? <span class="hint" data-loc-found="near">{t('agent.loc.foundNear', { where: found.where })}</span> : null}
        </PlaceBox>
      ) : found ? null : (
        <p class="card__note">{t('agent.loc.noPin')}</p>
      )}
      {here === 'asking' ? <Note tone="info" icon="pin" title={t('place.sheet.locating')} /> : null}
      {here === 'off' ? <Note tone="info" icon="pin" title={t('place.sheet.locOff')} /> : null}

      <div class="field">
        <label class="field__label" for="loc-city">{t('agent.loc.cityLabel')}</label>
        <input id="loc-city" class="input" value={city} maxLength={60} autocomplete="address-level2" onInput={(e) => setCity(e.currentTarget.value)} />
        {!agent?.city ? <p class="hint">{t('agent.loc.cityHint')}</p> : null}
      </div>

      <Button
        chevron={false}
        disabled={!pin || (!moved && !cityChanged)}
        busy={state.busy === 'location'}
        onClick={async () => {
          if (pin) {
            await actions.setLocationPin(pin.lat, pin.lng, cityChanged ? city.trim() : undefined);
            onClose();
          }
        }}
      >
        {t(moved ? 'agent.loc.save' : cityChanged ? 'agent.loc.saveCity' : 'agent.loc.save')}
      </Button>
      <Button variant="link" icon="pin" busy={here === 'asking'} onClick={() => void hereNow()}>
        {t('place.sheet.here')}
      </Button>
    </MapSearchSheet>
  );
}

/**
 * 2026-12-09 (w6-hub round 2) — THE SHOP'S ADDRESS, changed: placed again by the same address search as at sign-up (the common
 * practice of address validation at entry, whenever an address is entered). An address no search finds is refused, and the sheet
 * stays open with the server's sentence, to type it fuller. A shop with its own pin keeps it; one still placed from its address moves.
 */
export function AddressSheet({ open, onClose, state, actions }: { open: boolean; onClose: () => void; state: AgentState; actions: Pick<AgentActions, 'setShopAddress'> }) {
  const t = useT();
  const agent = state.agent;
  const [draft, setDraft] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (open) {
      setDraft(agent?.physicalAddress ?? '');
      setFailed(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const typed = draft.trim();
  return (
    <Sheet open={open} onClose={onClose} title={t('agent.address.title')}>
      <div class="field">
        <label class="field__label" for="shop-address">{t('agent.address.label')}</label>
        <input id="shop-address" class="input" value={draft} onInput={(e) => setDraft(e.currentTarget.value)} autocomplete="street-address" />
      </div>
      <p class="hint">{t(agent?.locatedBy === 'pin' ? 'agent.address.hintPinned' : 'agent.address.hintFromAddress')}</p>
      {/* 2026-12-10 (w6-hub round 3) — an approved shop: it keeps working while its country's staff look at the new address. */}
      {agent && ['APPROVED_UNFUNDED', 'ACTIVE', 'LOCKED'].includes(agent.status) ? <p class="hint">{t('agent.address.looked')}</p> : null}
      {/* The server's own sentence: it names the address no map found and what to type instead (street and town, or the nearest town). */}
      {failed && state.error ? <ErrorNote error={state.error} asSaid /> : null}
      <div class="scr__cta">
        <Button
          chevron={false}
          disabled={!typed || typed === (agent?.physicalAddress ?? '')}
          busy={state.busy === 'address'}
          onClick={async () => {
            if (await actions.setShopAddress(typed)) onClose();
            else setFailed(true);
          }}
        >
          {t('agent.address.save')}
        </Button>
      </div>
      <Button variant="link" icon="check" onClick={onClose}>{t('agent.done')}</Button>
    </Sheet>
  );
}

/**
 * 2026-12-09 — THE SHOP'S NAME (P3; settled by common practice: a renamed business is listed "formerly …" for a while). Saved at
 * once; customers who knew the old name still find the shop by it for 90 days, shown beside the new one.
 */
export function NameSheet({ open, onClose, state, actions }: { open: boolean; onClose: () => void; state: AgentState; actions: Pick<AgentActions, 'renameShop'> }) {
  const t = useT();
  const agent = state.agent;
  // 2026-12-09 — once every 30 days, said before the shop types; a name SeeBuyGet refused, with why (the shared sheet).
  return (
    <SiteNameSheet
      open={open}
      onClose={onClose}
      current={agent?.shopName ?? ''}
      standing={{ ...(agent?.renameFrom ? { renameFrom: agent.renameFrom } : {}), ...(agent?.nameRefused ? { nameRefused: agent.nameRefused } : {}) }}
      busy={state.busy === 'name'}
      save={actions.renameShop}
      words={{ title: t('agent.name.title'), label: t('agent.name.label'), hint: t('agent.name.hint'), save: t('agent.name.save') }}
      doneLabel={t('agent.done')}
    />
  );
}

/** 2026-12-17 — what is wrong with a day's hours, said in its row (shared/shopHours.ts hoursProblems), as the server refuses them. */
const HOURS_WRONG: Record<HoursAsk, MessageKey> = {
  form: 'agent.hours.wrong.form',
  many: 'agent.hours.wrong.many',
  same: 'agent.hours.wrong.same',
  overlap: 'agent.hours.wrong.overlap',
};
/** Approved: hours below a shop's least are refused (E6) — before, any hours are kept, and the papers wait for them. */
const HELD_TO_HOURS: ReadonlyArray<AgentView['status']> = ['APPROVED_UNFUNDED', 'ACTIVE', 'LOCKED'];

export function HoursSheet({ open, onClose, state, actions, onClosures }: { open: boolean; onClose: () => void; state: AgentState; actions: AgentActions; onClosures: () => void }) {
  const t = useT();
  const agent = state.agent;
  const [draft, setDraft] = useState<WeeklyHours>({});
  // Load the current schedule each time the sheet opens.
  useEffect(() => {
    if (open) setDraft({ ...(agent?.openingHours ?? {}) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const setDay = (day: Weekday, value: DayHours | null) => setDraft((d) => ({ ...d, [day]: value }));
  // 2026-12-17 — up to MOST_PERIODS periods a day (a lunch break), by the common practice of Google Business Profile: the first is
  // the day's open/close, the others follow in `more`. Each is edited where it stands; one added after the last, two hours on.
  const periodsOf = (d: DayHours): HoursPeriod[] => [{ open: d.open, close: d.close }, ...(d.more ?? [])];
  const asDay = (list: HoursPeriod[]): DayHours => ({ open: list[0].open, close: list[0].close, ...(list.length > 1 ? { more: list.slice(1) } : {}) });
  const setPeriod = (day: Weekday, k: number, value: HoursPeriod) =>
    setDraft((d) => {
      const list = d[day] ? periodsOf(d[day]!) : [];
      list[k] = value;
      return { ...d, [day]: asDay(list) };
    });
  const addPeriod = (day: Weekday) =>
    setDraft((d) => {
      const list = d[day] ? periodsOf(d[day]!) : [];
      const [h, m] = (list[list.length - 1]?.close ?? '12:00').split(':').map(Number);
      const from = Math.min(((h || 0) + 1) * 60 + (m || 0), 22 * 60);
      const hm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
      return { ...d, [day]: asDay([...list, { open: hm(from), close: hm(Math.min(from + 4 * 60, 23 * 60 + 59)) }]) };
    });
  const removePeriod = (day: Weekday, k: number) =>
    setDraft((d) => {
      const list = d[day] ? periodsOf(d[day]!).filter((_, i) => i !== k) : [];
      return { ...d, [day]: list.length ? asDay(list) : null };
    });
  // 2026-12-15 (E6) — the least, as the server holds it, and how many days of these hours meet it: said as the shop sets them.
  const least = { days: agent?.setUpLeast?.days ?? SHOP_LEAST_DAYS, dayHours: agent?.setUpLeast?.dayHours ?? SHOP_LEAST_DAY_HOURS };
  const full = fullDaysOf(draft, least.dayHours);
  const meets = meetsShopHours(draft, least);
  const held = Boolean(agent && HELD_TO_HOURS.includes(agent.status));
  // 2026-12-17 — what the server would refuse, day by day (shared/shopHours.ts hoursProblems, its rules): said in the row, in words,
  // and the hours are not sent until it is put right.
  const wrong = hoursProblems(draft);
  const anyWrong = Object.keys(wrong).length > 0;

  return (
    <Sheet open={open} onClose={onClose} title={t('agent.hours.title')}>
      <p class="hint">{t('agent.hours.hint')}</p>
      <p class="hint">{t('agent.hours.rule', { days: least.days, hours: least.dayHours })}</p>
      <div class="hours">
        {DAYS.map(({ key, labelKey }) => {
          const day = draft[key];
          const isOpen = Boolean(day);
          const periods = day ? periodsOf(day) : [];
          const problem = wrong[key];
          return (
            <div key={key} class="hoursrow" role="group" aria-label={t(labelKey)}>
              <span class="hoursrow__day">{t(labelKey)}</span>
              <label class="checkline hoursrow__toggle">
                <input type="checkbox" checked={isOpen} onChange={(e) => setDay(key, e.currentTarget.checked ? { open: '08:00', close: '18:00' } : null)} />
                <span>{isOpen ? t('agent.hours.open') : t('agent.hours.closed')}</span>
              </label>
              {periods.map((p, k) => (
                <div key={k} class="hoursrow__times">
                  <input class="input input--time" type="time" value={p.open} aria-label={t('agent.hours.from')} aria-invalid={problem ? 'true' : undefined} onInput={(e) => setPeriod(key, k, { open: e.currentTarget.value, close: p.close })} />
                  <span class="hoursrow__dash">–</span>
                  <input class="input input--time" type="time" value={p.close} aria-label={t('agent.hours.to')} aria-invalid={problem ? 'true' : undefined} onInput={(e) => setPeriod(key, k, { open: p.open, close: e.currentTarget.value })} />
                  {k > 0 ? (
                    <Button variant="link" icon="trash" chevron={false} onClick={() => removePeriod(key, k)}>
                      {t('agent.hours.removePeriod')}
                    </Button>
                  ) : null}
                </div>
              ))}
              {/* Past midnight, said in words: "Closes at 02:00 the next day" — never read as closing before it opens. */}
              {periods.filter((p) => closesNextDay(p)).map((p) => (
                <p key={`next-${p.open}`} class="hint">
                  {t('agent.hours.nextDay', { time: p.close })}
                </p>
              ))}
              {isOpen && periods.length < MOST_PERIODS ? (
                <Button variant="link" icon="plus" chevron={false} onClick={() => addPeriod(key)}>
                  {t('agent.hours.addPeriod')}
                </Button>
              ) : null}
              {problem ? <Note tone="danger" icon="warning" title={t(HOURS_WRONG[problem])} /> : null}
            </div>
          );
        })}
      </div>
      {meets ? (
        <Note tone="info" icon="check" title={t('agent.hours.meets', { has: full, hours: least.dayHours })} />
      ) : (
        <Note tone="warn" icon="clock" title={t('agent.hours.below', { has: full, hours: least.dayHours, more: least.days - full })} detail={t(held ? 'agent.hours.belowHeld' : 'agent.hours.belowNew')} />
      )}
      {anyWrong ? <Note tone="warn" icon="warning" title={t('agent.hours.wrongSave')} /> : null}
      {held && !meets ? (
        <Button variant="outline" onClick={onClosures}>
          {t('agent.closures.row')}
        </Button>
      ) : null}
      <div class="scr__cta">
        <Button
          chevron={false}
          busy={state.busy === 'hours'}
          disabled={(held && !meets) || anyWrong}
          onClick={async () => {
            // A refusal is said by the app as the server says it, and the sheet stays open to put it right.
            if (await actions.saveHours(draft as Record<string, DayHours | null>)) onClose();
          }}
        >
          {t('agent.hours.save')}
        </Button>
      </div>
      <Button variant="link" icon="check" onClick={onClose}>{t('agent.done')}</Button>
    </Sheet>
  );
}

/** Round 38 — where this shop stands under its company's custody cap; nothing when none applies to it now. */
function CapNote({ view }: { view: CustodyCapView | null }) {
  const t = useT();
  const line = capLine(view, t);
  return line ? <Note tone={line.full ? 'warn' : 'info'} icon="info" title={line.title} detail={line.detail} /> : null;
}

/**
 * Round 40 — THE TRADING LICENCE (the user: "Expiry, notice, grace"): what the shop is told from thirty days before it runs out,
 * and the way to send the renewed one — a photo of it, and the date it runs to as written on it. Staff read it; until then the
 * date on record is the one that counts, and the card says the licence is with SeeBuyGet.
 */
function Licence({ state, actions }: HomeScreenProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [photo, setPhoto] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const notice = licenceNotice(state.agent, t, (iso) => formatDate(`${iso}T12:00:00Z`));
  if (!notice) return null;
  return (
    <>
      <Note tone={notice.tone} icon={notice.tone === 'info' ? 'check' : 'badge'} title={notice.title} detail={notice.detail} />
      {notice.send ? (
        <Button variant="outline" onClick={() => setOpen(true)}>
          {t('agent.licence.send')}
        </Button>
      ) : null}
      {open ? (
        <Sheet open onClose={() => setOpen(false)} title={t('agent.licence.send')}>
          <p class="t-body">{t('agent.licence.sheetBody')}</p>
          <PhotoField id="licence-renewed" value={photo} label={t('agent.licence.photo')} upload={(file) => actions.uploadPhoto('kyc_licence', file)} onCapture={setPhoto} />
          <div class="field">
            <label class="field__label" for="licence-until">
              {t('agent.licence.dateLabel')}
            </label>
            <input id="licence-until" class="input" type="date" value={expiresAt} onInput={(e) => setExpiresAt(e.currentTarget.value)} />
            <p class="hint" style="margin-top:8px">{t('agent.licence.dateHint')}</p>
          </div>
          <Button
            chevron={false}
            disabled={!licenceReady({ photo, expiresAt })}
            busy={state.busy === 'licence'}
            onClick={async () => {
              const sent = await actions.sendLicenceRenewal({ copyRef: photo, expiresAt });
              if (!sent) return;
              setOpen(false);
              setPhoto('');
              setExpiresAt('');
            }}
          >
            {t('agent.papers.submit')}
          </Button>
          <Button variant="link" icon="close" onClick={() => setOpen(false)}>
            {t('agent.papers.notNow')}
          </Button>
        </Sheet>
      ) : null}
    </>
  );
}

/**
 * A SHOP THAT IS NOT YET APPROVED: what is wanted of it, and the way to send it.
 *
 * This is where a new shop used to read "Your shop is draft" and nothing else. Staff can only approve a shop that
 * has sent a copy of an ID, its trading licence and a photograph of the shop — and no screen sent them, so every
 * shop that signed up waited for an approval that could not come. (The courier's app had the same hole and the same
 * card: see Clearance there.)
 *
 * Papers with staff show that they are, and no button: sending them twice is not an action.
 */
export function Papers({ state, actions, onSetUp, sbg }: HomeScreenProps & { onSetUp: (item: SetUpItem) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  // 2026-12-09 (w2-shop) — what the papers wait for (its hours, its shelf): said here, with the send held, before anything is sent
  // to be refused — each a tap from where it is set. The server refuses the same (AgentService.submitKyc).
  const wait = papersWaitFor(state.agent);
  const [idCopy, setIdCopy] = useState('');
  const [licence, setLicence] = useState('');
  const [shopFront, setShopFront] = useState('');
  // 2026-11-04 — what was uploaded at sign-up and not sent: found, shown, and in the sheet already (logic.ts unsentPapersOf).
  const [waiting, setWaiting] = useState<{ count: number; until?: string } | null>(null);
  const step = papersStep(state.agent);
  const asks = Boolean(step && step.kind !== 'with_staff' && step.kind !== 'pay_in');
  // 2026-12-23 — what its invoices must carry comes before its papers: asked in the same sheet, read with this card.
  const detailsFirst = useDetailsFirst(sbg, 'shop', state.agent?.did, asks, state.error?.code === 'INVOICE_DETAILS_NEEDED' ? 1 : 0);
  useEffect(() => {
    if (!asks) return;
    let live = true;
    void actions.unsentPapers().then((found) => {
      if (!live) return;
      if (found.idCopy) setIdCopy((v) => v || found.idCopy!);
      if (found.licence) setLicence((v) => v || found.licence!);
      if (found.shopFront) setShopFront((v) => v || found.shopFront!);
      const count = [found.idCopy, found.licence, found.shopFront].filter(Boolean).length;
      setWaiting(count ? { count, until: found.until } : null);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asks]);
  if (!step) return null;

  if (step.kind === 'with_staff') return <Note tone="info" icon="check" title={t('agent.papers.pendingTitle')} detail={t('agent.papers.pendingBody')} />;
  if (step.kind === 'pay_in') return <Note tone="info" icon="wallet" title={t('agent.papers.approvedTitle')} detail={t('agent.papers.approvedBody')} />;

  return (
    <>
      {step.refusedWhy ? (
        <Note tone="danger" icon="warning" title={t('agent.papers.refusedTitle')} detail={t('agent.papers.refusedBody', { reason: step.refusedWhy })} />
      ) : (
        <Note tone="warn" icon="badge" title={t('agent.papers.needTitle')} detail={t('agent.papers.needBody')} />
      )}
      {waiting ? <Note tone="info" icon="clock" title={t('common.papers.waitingTitle', { count: waiting.count })} detail={t('common.papers.waitingBody', { day: waiting.until ? formatDate(waiting.until, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '' })} /> : null}
      <Button variant="outline" onClick={() => setOpen(true)}>
        {t(step.refusedWhy ? 'agent.papers.sendAgain' : 'agent.papers.send')}
      </Button>

      {open ? (
        <Sheet open onClose={() => setOpen(false)} title={t('agent.papers.send')}>
          <InvoiceDetailsFirst first={detailsFirst}>
          <p class="t-body">{t('agent.papers.sheetBody')}</p>
          <BsnCoverNote country={state.agent?.country} />
          <PaperField id="papers-id" document value={idCopy} label={t('agent.papers.idPhoto')} upload={(file) => actions.uploadPaper('kyc_id', file)} onCapture={setIdCopy} />
          <PaperField id="papers-licence" document hint={false} value={licence} label={t('agent.papers.licencePhoto')} upload={(file) => actions.uploadPaper('kyc_licence', file)} onCapture={setLicence} />
          {/* 2026-11-04 — the shop's front taken, chosen from the phone, or a PDF (the camera alone failed on a phone low on memory). */}
          <PaperField id="papers-shop" document hint={false} value={shopFront} label={t('agent.papers.shopPhoto')} upload={(file) => actions.uploadPaper('shop', file)} onCapture={setShopFront} />
          {wait.length ? (
            <>
              <Note tone="warn" icon="clock" title={t(wait.length > 1 ? 'agent.papers.waitBoth' : wait[0] === 'hours' ? 'agent.papers.waitHours' : 'agent.papers.waitShelf')} />
              <SetUpRows
                items={wait}
                least={state.agent?.setUpLeast}
                onOpen={(item) => {
                  setOpen(false);
                  onSetUp(item);
                }}
              />
            </>
          ) : null}
          <Button
            chevron={false}
            disabled={!papersReady({ idCopy, licence, shopFront }) || wait.length > 0}
            busy={state.busy === 'papers'}
            onClick={async () => {
              const sent = await actions.sendPapers({ idCopyRef: idCopy, tradingLicenceRef: licence, shopPhotoRefs: [shopFront] });
              if (!sent) return;
              setOpen(false);
              setIdCopy('');
              setLicence('');
              setShopFront('');
            }}
          >
            {t('agent.papers.submit')}
          </Button>
          <Button variant="link" icon="close" onClick={() => setOpen(false)}>
            {t('agent.papers.notNow')}
          </Button>
          </InvoiceDetailsFirst>
        </Sheet>
      ) : null}
    </>
  );
}

/**
 * 2026-12-09 (w2-shop) — FINISH SETTING UP YOUR SHOP: what the shop has still to set itself — its pin (it stands where its address
 * places it until then), its opening hours and its shelf — each a row that opens where it is set, in one tap. A live fact (the
 * teaching rule: live facts are never dismissed), gone once all are set. The common practice of an onboarding checklist: what is
 * missing is shown before the papers could be refused for it.
 */
export function SetUp({ agent, onOpen }: { agent: AgentView | null; onOpen: (item: SetUpItem) => void }) {
  const t = useT();
  const left = setUpLeft(agent);
  if (!left.length) return null;
  return (
    <Card title={t('agent.setUp.title')}>
      <p class="hint">{t('agent.setUp.lede')}</p>
      <SetUpRows items={left} least={agent?.setUpLeast} onOpen={onOpen} />
    </Card>
  );
}

const SET_UP_ROW: Record<SetUpItem, { icon: IconName; titleKey: MessageKey }> = {
  pin: { icon: 'pin', titleKey: 'agent.setUp.pin' },
  hours: { icon: 'clock', titleKey: 'agent.setUp.hours' },
  shelf: { icon: 'grid', titleKey: 'agent.setUp.shelf' },
};

/** One row an item, each opening where it is set; said beside it, what it is held to (or, for the pin, where the shop stands now). */
function SetUpRows({ items, least, onOpen }: { items: SetUpItem[]; least?: AgentView['setUpLeast']; onOpen: (item: SetUpItem) => void }) {
  const t = useT();
  const sub = (item: SetUpItem) =>
    item === 'pin' ? t('agent.setUp.pinSub') : item === 'hours' ? t('agent.setUp.hoursSub', { days: least?.days ?? SHOP_LEAST_DAYS, hours: least?.dayHours ?? SHOP_LEAST_DAY_HOURS }) : t('agent.setUp.shelfSub', { n: least?.slots ?? MIN_SHELF_SLOTS });
  return (
    <div class="rows" role="list">
      {items.map((item) => (
        <SettingRow key={item} icon={SET_UP_ROW[item].icon} title={t(SET_UP_ROW[item].titleKey)} sub={sub(item)} onClick={() => onOpen(item)} />
      ))}
    </div>
  );
}
