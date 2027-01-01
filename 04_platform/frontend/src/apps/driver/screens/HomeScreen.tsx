import { TelemetryStrip } from './TelemetryStrip';
import { InviteRow } from '../../../shared/account/InviteRow';
import { ManifestSheet } from '../../../shared/ui/ManifestSheet';
import { createDriverApi } from '../../../lib/sbg/personas/driver';
import { EnergyChoice } from '../../../shared/ui/EnergyChoice';
import { DarkSpellNote } from './DarkSpellNote';
import { TripForOffice } from './TripForOffice';
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Checklist, ErrorNote, Explainer, ExplainerBlock, GlanceNumber, Icon, Listing, Note, OpenInMaps, PhotoField, Pill, PushPrompt, QrBlock, ReadAloud, Sheet } from '../../../shared/ui';
import { formatDate, useT, readerLocale } from '../../../shared/i18n';
import { paperDay } from '../../../shared/papers';
import { qrPayload } from '../../../shared/qr';
import { VehicleSticker } from '../../../shared/ui/VehicleSticker';
import { isRidden, namedVehicleClass, stickerPlace, vehicleWord } from '../vehicle-words';
import {
  canStartShift,
  capacitySubLine,
  cardReader,
  cardWords,
  type CardReader,
  driverStatusNotice,
  badgeToShow,
  hoursWords,
  restSays,
  isFull,
  minEarnFilter,
  offShiftSummary,
  rateBand,
  removalWords,
  removedLine,
  shiftSummary,
  usedPercent,
  litresOf,
  addsOwnVehicles,
  stoppedGoesOn,
  notTakingNew,
  fleetBlockLine,
} from '../logic';
import { RatingNote } from './RatingSheet';
import { followLink } from '../../../shared/launch';
import type { RecentVehicleView } from '../types';
import { ReportDefectSheet } from './VehicleCheck';
import { BreakdownSheet, HandOverSheet, HandOverWaitingLine, TakeOverLink } from './Breakdown';
import { LoadSpaceSheet } from './LoadSpaceSheet';
import { StartShiftSheet } from './StartShiftSheet';
import { OwnVehicleLinks } from './OwnVehicleLinks';
import { PlateClaimsCard } from '../../../shared/plates/PlateClaims';
import { BsnCoverNote } from '../../../shared/ui/IdNumberNote';
import { equipmentWords } from '../../../shared/equipment';
import { OutOfServiceNote } from '../../../shared/upkeep/OutOfServiceNote';
import { trailerApi, trailerLine } from '../../../shared/trailers';
import { TrailersCard } from '../../../shared/trailers/TrailersCard';
import { HitchSheet } from './HitchSheet';
import { RoutesList } from './Routes';
import { RoadLoadCard } from './RoadLoad';
import { saidRoute } from './RouteSet';
import { ScreenTitle } from './ScreenTitle';
import { IdPhotoCard } from './IdPhotoCard';
import { CarrierPlaceCard } from './CarrierPlaceCard';
import { DriverCoverCard } from './DriverCoverCard';
import { LearnCard } from '../../../shared/learn/LearnCard';
import { addPictureGroup } from '../../../shared/learn/pictures';
import { DeclarationCard } from '../../../shared/DeclarationCard';
import { StoppedCard } from '../../../shared/StoppedCard';
import { practiceRun } from '../../../shared/learn/practice-boot';
import { firstDayHref } from './FirstDaySheet';
import type { SbgClient } from '../../../lib/sbg';
import type { DriverActions, DriverState } from '../useDriverApp';

// This app's lesson pictures, and no other app's (shared/learn/pictures.tsx says why).
addPictureGroup('driver', () => import('../../../shared/learn/pictures/driver'));

export interface HomeScreenProps {
  state: DriverState;
  actions: DriverActions;
  /** Open "Your fleet" — where a fleet's offer is answered. The sheet belongs to the shell, beside the account menu. */
  onOpenFleet?: () => void;
  /** Round 39 — for the security declaration: a rider in no fleet signs their own; a fleet's driver is covered by the fleet. */
  sbg?: SbgClient | null;
  /** 2026-12-02 — ask "End your shift?": the sheet is the frame's, opened from the status in the bar too. */
  onEndShift?: () => void;
  /** 2026-12-04 — when "Show my badge" was asked for by its notice (`?go=badge`), and how the ask is let go once answered. */
  badgeAsk?: number | null;
  onBadgeShown?: () => void;
  /** 2026-12-30 — their account has no recovery email yet: known, and none. */
  noEmail?: boolean;
}

/** 2026-12-04 — an ask for the badge older than this (it waited through a sign-in, or came off shift) opens nothing. */
export const BADGE_ASK_MS = 2 * 60 * 1000;
/** While "Show my badge" is open, the pass in force is asked again this often: a counter's wrong codes may replace it. */
export const BADGE_FRESH_MS = 25 * 1000;

export function HomeScreen({ state, actions, onOpenFleet, sbg, onEndShift, badgeAsk, onBadgeShown, noEmail }: HomeScreenProps) {
  return state.session.active && state.vehicle ? <OnShift state={state} actions={actions} onOpenFleet={onOpenFleet} sbg={sbg} onEndShift={onEndShift} badgeAsk={badgeAsk} onBadgeShown={onBadgeShown} /> : <OffShift state={state} actions={actions} onOpenFleet={onOpenFleet} sbg={sbg} onEndShift={onEndShift} noEmail={noEmail} />;
}

/**
 * A FLEET WANTS THIS DRIVER — said on the screen they are already on, both faces of it.
 *
 * The offer is answered in "Your fleet", which lives behind the account menu: the right home for it and the last
 * place anybody looks. A notification says it once; this says it for as long as the offer is open.
 */
function FleetOfferNote({ state, onOpenFleet }: Pick<HomeScreenProps, 'state' | 'onOpenFleet'>) {
  const t = useT();
  const offer = state.fleetOffers[0];
  if (!offer) return null;
  return (
    <>
      <Note
        tone="info"
        icon="truck"
        title={state.fleetOffers.length > 1 ? t('driver.home.offersTitle', { count: state.fleetOffers.length }) : t('driver.home.offerTitle', { company: offer.companyName })}
        detail={t('driver.home.offerDetail', { day: formatDate(offer.expiresAt, { day: 'numeric', month: 'short' }) })}
      />
      {onOpenFleet ? (
        <Button variant="outline" chevron={false} onClick={onOpenFleet}>
          {t('driver.home.offerSee')}
        </Button>
      ) : null}
    </>
  );
}

/**
 * The notification ask — on the OFF-SHIFT face only, and that is not a compromise.
 *
 * It went on both faces first, reasoning that a driver might open the app at either. Measured on shift it
 * cost 350px in the middle of the working screen and pushed the vehicle and "End my shift" under the
 * fold, which is a bad trade for a question, and the argument for it was wrong anyway: **you cannot be on
 * shift without having been off shift first.** The off-shift home is the first screen of every working
 * day, because a shift has to be started from it — so nobody is missed by asking only there, and it is
 * the better moment regardless. A driver at the coffee table can think about a question; a driver
 * mid-shift is working, and the reason we would give them (a load near you goes to whoever takes it
 * first) is most persuasive before the day starts rather than in the middle of it.
 */
function PushAsk({ actions }: { actions: DriverActions }) {
  const t = useT();
  return (
    <PushPrompt
      api={actions.notifications}
      title={t('driver.push.title')}
      reason={t('driver.push.reason')}
      turnOn={t('driver.push.turnOn')}
      notNow={t('driver.push.notNow')}
      storageKey="glos-driver-push-asked"
    />
  );
}

/* ============================================================== off shift == */

/**
 * 2026-12-07 — HELD FOR AN ID (the national ID on their registration went to somebody else): off a shift, why none starts; on one,
 * that nothing new is taken while what they carry is still theirs to deliver. Either way the one thing that ends it — the number of
 * their own ID card on record — is one tap away, in Settings' ID case.
 */
function HeldForId({ onShift = false }: { onShift?: boolean }) {
  const t = useT();
  return (
    <>
      <Note tone="danger" icon="block" title={t(onShift ? 'driver.home.notTakingTitle' : 'driver.home.offRoadTitle')} detail={t('account.id.held', { what: t('account.id.reg.driver') })} />
      <Button variant="outline" chevron={false} onClick={() => void followLink('/?settings=id')}>
        {t('account.id.own.openHeld')}
      </Button>
    </>
  );
}

const ABOARD_KIND = { bag: 'common.aboard.kind.bag', load: 'common.aboard.kind.freight', parcel: 'common.aboard.kind.parcel' } as const;

/**
 * 2026-12-06 — STOPPED BY SEEBUYGET STAFF. 2027-01-01 — in the card all four apps share, with their answer, and what is aboard: theirs to bring
 * first, or to keep safe until it is fetched from them.
 */
function DriverStopped({ driver, sbg, onShift = false }: { driver: HomeScreenProps['state']['driver']; sbg: SbgClient | null; onShift?: boolean }) {
  const t = useT();
  const stop = driver?.stoppedByStaff;
  if (!stop) return null;
  return (
    <StoppedCard
      sbg={sbg}
      app="driver"
      owner={driver?.did}
      stop={stop}
      title={t('driver.home.stoppedTitle')}
      goesOn={stoppedGoesOn(stop, Boolean(driver?.managerDid), onShift, t)}
      more={(mine) =>
        mine.aboard.length ? (
          <>
            <h3 class="t-label">{t('driver.loads.show.aboard', { n: mine.aboard.reduce((n, a) => n + (a.what === 'parcel' ? a.parcels ?? 1 : 1), 0) })}</h3>
            {mine.bringsFirst ? null : <p class="t-body">{t('driver.home.stoppedKeep')}</p>}
            <Listing rows={mine.aboard} words={(a) => [a.code, a.to]}>
              {(shown) => (
                <div class="rows" role="list">
                  {shown.map((a) => (
                    <div key={`${a.what}:${a.code}:${a.to ?? ''}`} class="row row--static" role="listitem">
                      <span class="row__body">
                        <span class="row__t">{a.code ? `${t(ABOARD_KIND[a.what])} ${a.code}` : t('common.aboard.parcels', { count: a.parcels ?? 0 })}</span>
                        <span class="row__s">{[a.what === 'bag' && a.parcels ? t('common.aboard.parcels', { count: a.parcels }) : '', a.to ? t('driver.bar.heading', { place: a.to }) : ''].filter(Boolean).join(' · ')}</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Listing>
          </>
        ) : null
      }
    />
  );
}

/**
 * 2026-12-07 — THEIR FLEET IS STOPPED BY SEEBUYGET STAFF (W5): on a shift or off it, the same note. A shift still starts — what they
 * carry, and a load or bag they claimed before, is still theirs — and nothing new is taken. Why is their office's to tell: staff's
 * words went to the office, and only the company is sent here. 2026-12-09 — the same note for a fleet closed, not approved, paused,
 * or out of a paper it must hold (F3), each in its own words and the way back.
 */
function FleetStoppedNote({ driver }: { driver: HomeScreenProps['state']['driver'] }) {
  const t = useT();
  const line = fleetBlockLine(driver, t);
  return line ? <Note tone="danger" icon="block" title={t('driver.home.notTakingTitle')} detail={`${line} ${t('driver.home.notTakingDeliver')}`} /> : null;
}

/**
 * 2026-12-30 — WHAT A FLEET'S NEW DRIVER IS SHOWN, ONE AT A TIME: until their first shift, that a first day can be practised with examples; and
 * after it, that an email address is a second way back in — it is no longer asked before they may start (the invitation of their office
 * stands in for it). Each is put away with a tap, and stays away.
 */
export function FirstDays({ state, noEmail }: { state: DriverState; noEmail?: boolean }) {
  const t = useT();
  const d = state.driver;
  if (!d?.managerDid || !d.appStart?.signedInAt || practiceRun()) return null;
  if (!d.appStart.shiftAt)
    return (
      <ExplainerBlock who={d.did} id="driver.practice.first">
        <p class="t-body">{t('driver.firstDay.practiseBody')}</p>
        <Button variant="outline" chevron={false} onClick={() => globalThis.location?.assign(firstDayHref(state))}>
          {t('driver.firstDay.practise')}
        </Button>
      </ExplainerBlock>
    );
  return noEmail ? (
    <ExplainerBlock who={d.did} id="driver.email.later">
      <p class="t-body">{t('driver.firstDay.email')}</p>
      <Button variant="outline" chevron={false} onClick={() => void followLink('/?settings=email')}>
        {t('driver.firstDay.emailAdd')}
      </Button>
    </ExplainerBlock>
  ) : null;
}

function OffShift({ state, actions, onOpenFleet, sbg, noEmail }: HomeScreenProps) {
  const t = useT();
  const notice = driverStatusNotice(state.driver?.status, t, Boolean(state.driver?.managerDid));
  // FP4 — a lapsed licence stops the shift before the walk to the yard, in the server's own words (the same
  // ones the coupling would refuse with). A licence running out is said here too, once, where it can be acted on.
  const offRoad = state.driver?.offRoad ?? [];
  const licenceDue = (state.driver?.papers ?? []).find((p) => p.kind === 'licence' && p.state === 'due');
  // Who records their licence decides what the note can tell them to do, and who a card sent from here goes
  // to: their fleet's office, or — for a courier who rides on their own — the network.
  // BETWEEN FLEETS: a fleet took them off and none has taken them on. Not their own boss — nobody contracted them
  // as one — and no office is theirs, so there is nobody to send a card to, and no shift can start until a
  // fleet offers them a place.
  const removed = state.driver && !state.driver.managerDid ? state.driver.removedFrom : undefined;
  const reader = cardReader(state.driver);
  const words = cardWords(reader ?? 'office');
  // Once the new card is sent, the notes keep their FACTS (how long is left, why no shift can start) and
  // drop the instruction to send it — the note below says it has been, and telling somebody to do what
  // they have just done reads as "it did not go through".
  const cardSent = reader !== null && Boolean(state.driver?.licenceRenewal);
  // Signed up before SeeBuyGet opened in their country: no shift until the day it does (the server refuses one too).
  const notOpenIn = state.driver?.notOpenIn;
  // 2026-12-06 — stopped by SeeBuyGet staff (the owner: "fix all as recommended", the first): no shift until staff let them
  // drive again, said with why before they walk to the yard (the server refuses the start too).
  const stopped = state.driver?.stoppedByStaff;
  // 2026-12-07 — held for an ID: no shift until the number of their own ID card is on record, said before they walk to the yard,
  // with Settings' ID case one tap away (the server refuses the start too).
  const held = notTakingNew(state.driver) === 'held';
  // 2027-01-01 — …but for what is aboard, where it is theirs to bring: a shift starts for that alone.
  const ready = canStartShift(state.driver?.status) && offRoad.length === 0 && !removed && !notOpenIn && !held && (!stopped || Boolean(stopped.bringsFirst));
  // 2026-12-21 — the start of a shift is one sheet, step by step (StartShiftSheet.tsx): the vehicle, where today, the daily
  // check and the PIN are kept there now, not down this screen.
  const [startOpen, setStartOpen] = useState(false);
  // The vehicles no fleet owns — the server sends a dashboard code only for those, so this is both
  // "which are mine" and "which stickers am I allowed to see" in one read.
  const mine = state.vehicles.filter((v) => Boolean(v.qr));
  // 2026-11-03 — the first of their own that does not say what it runs on (registered before it was asked).
  const unsaid = state.vehicles.find((v) => v.own && !v.energy) ?? null;
  /*
   * WHAT THIS DRIVER ACTUALLY RIDES, and the sticker instruction that follows from it.
   *
   * "Put it on the dashboard, where it can be scanned from the driver's seat" is good instruction in a
   * truck and nonsense on a bicycle. The sticker sheet is per-VEHICLE (a courier can own more than one),
   * so its copy follows the vehicle being shown; everything else on this screen follows the one the app
   * is named after. The user spotted this one before it was built.
   */
  const namedClass = namedVehicleClass(state.vehicle, state.vehicles);
  const vehicle = vehicleWord(namedClass, t);
  const rest = restSays(state.session.hours, t, (iso) => new Date(iso).toLocaleString(readerLocale(), { weekday: 'short', hour: '2-digit', minute: '2-digit' }));
  const [sticker, setSticker] = useState<RecentVehicleView | null>(null);
  // 2026-11-13 — one of their own, opened to say what it takes and carries.
  const [loadFor, setLoadFor] = useState<RecentVehicleView | null>(null);
  // 2026-11-21 — one of their own, corrected or taken off; and another added (the owner: "can't edit the car details when I made
  // a mistake in the number plate, also I can't add a second car of mine"). The sheets come when first opened, as the upkeep's do.
  const [ownFor, setOwnFor] = useState<RecentVehicleView | null>(null);
  const [adding, setAdding] = useState(false);
  const [OwnSheets, setOwnSheets] = useState<typeof import('./OwnVehicleSheet') | null>(null);
  const openOwn = (then: () => void) =>
    void import('./OwnVehicleSheet').then(
      (m) => {
        setOwnSheets(m);
        then();
      },
      () => undefined, // no signal and not yet saved on the phone: the button simply waits for one
    );
  const addsOwn = addsOwnVehicles(state.driver) && Boolean(state.driver?.licence?.classes?.length);
  const licensed = state.driver?.licence?.classes ?? [];
  // A courier's own vehicle has the upkeep a fleet's office keeps for its own: off the road and back, readings,
  // services, the daily check's defects and a breakdown's ending (2026-10-25 — the server had it all, no screen did).
  const [careFor, setCareFor] = useState<RecentVehicleView | null>(null);
  // The sheet and its words come when it is first opened (OwnUpkeep.tsx): most drivers never open it.
  const [CareSheet, setCareSheet] = useState<(typeof import('./OwnUpkeep'))['VehicleCareSheet'] | null>(null);
  const openCare = (v: RecentVehicleView) =>
    void import('./OwnUpkeep').then(
      (m) => {
        setCareSheet(() => m.VehicleCareSheet);
        setCareFor(v);
      },
      () => setCareFor(null), // no signal and not yet saved on the phone: the button simply waits for one
    );
  const stickerRidden = isRidden(sticker?.vehicleClass);

  return (
    <div class="scr">
      <ScreenTitle title={t('driver.home.startTitle')} aloud={() => offShiftSummary(t)} />
      {/* 2026-12-21 — THE ONE WAY IN, AT THE TOP (the owner: testers did not find the button under the fold, nor what to do
          to open a shift). Off while a note below says why no shift can start; the note is the next thing read. */}
      <Button onClick={() => setStartOpen(true)} disabled={!ready} busy={state.busy === 'start'}>
        {t('driver.home.startShift')}
      </Button>
      {ready ? null : <p class="hint" data-start-blocked>{t('driver.shiftSheet.blocked')}</p>}
      <DriverStopped driver={state.driver} sbg={sbg ?? null} />
      <Explainer who={state.driver?.did} id="driver.shift.how" text={t('driver.home.startLede', { place: stickerPlace(namedClass, t) })} />

      <FirstDays state={state} noEmail={noEmail} />

      <FleetOfferNote state={state} onOpenFleet={onOpenFleet} />
      {/* 2026-12-09 (w4-console round 3) — loads the office moved off their shift: whose badge to read when they meet, one tap to
          "Hand my loads over" (the app's own sheet, as its notice opens it). */}
      <HandOverWaitingLine actions={actions} onOpen={() => void followLink('/?go=hand-over')} />
      {/* 2026-11-12 — a trip's bell tapped off shift: its loads open the moment the shift starts. */}
      {state.pendingTrip ? <Note tone="info" icon="truck" title={t('driver.trips.pendingTitle', { clock: state.pendingTrip.startTime ?? '', from: state.pendingTrip.fromHere ? t('driver.routes.here') : state.pendingTrip.from.label, to: state.pendingTrip.to.label })} detail={t('driver.trips.pendingBody')} /> : null}
      {removed ? (
        <Note tone="warn" icon="truck" title={t('driver.home.betweenTitle')} detail={`${removedLine(removed, formatDate(removed.at, { day: 'numeric', month: 'short' }), t)} ${removalWords(removed, t, Boolean(state.rideAlone?.offered))}`} />
      ) : null}
      {notice ? <Note tone="warn" icon="clock" title={t('driver.home.notActivated')} detail={notice} /> : null}
      {held ? <HeldForId /> : null}
      {/* 2026-12-07 — their fleet stopped by SeeBuyGet staff (W5): a shift still starts, so it is said before it does, not instead. */}
      {!stopped && notTakingNew(state.driver) === 'fleet' ? <FleetStoppedNote driver={state.driver} /> : null}
      {/* 2026-12-27 — new loads paused for their rating, or a look at it they can say something about first: "Your rating" in one tap. */}
      <RatingNote driver={state.driver} open />
      {notOpenIn ? <Note tone="info" icon="clock" title={t('opening.title', { country: notOpenIn })} detail={t('opening.driver')} /> : null}
      <Clearance state={state} actions={actions} />
      {offRoad.length ? (
        <Note tone="danger" icon="clock" title={t('driver.home.offRoadTitle')} detail={offRoad.join('. ') + '.' + (cardSent ? '' : ' ' + t(words.offRoad))} />
      ) : null}
      {!offRoad.length && licenceDue ? (
        <Note
          tone="warn"
          icon="clock"
          title={t('driver.home.licenceDueTitle', { days: licenceDue.daysLeft ?? 0 })}
          detail={cardSent ? undefined : t(words.due)}
        />
      ) : null}
      {reader ? <LicenceRenewal state={state} actions={actions} reader={reader} needed={offRoad.length > 0 || Boolean(licenceDue)} /> : null}
      {/* Round 39 — a light courier whose ID nobody has seen: here, where they are on shift or not, a photo of it to send. */}
      {/* Round 39 — the security declaration, while it asks for their hand: at joining, and every year. */}
      {state.driver && !state.driver.managerDid ? <DeclarationCard sbg={sbg ?? null} /> : null}
      {state.custodyCap?.idUnseen ? <IdPhotoCard state={state} actions={actions} /> : null}
      {/* Riding for themselves, they are the carrier: its address, or the station it works from, for its notes (2026-10-28). */}
      <CarrierPlaceCard state={state} actions={actions} sbg={sbg ?? null} />
      {/* Their own insurance cover: what opens loads whose sender asks for cover (2026-10-28). */}
      <DriverCoverCard state={state} actions={actions} sbg={sbg ?? null} />
      {/* 2026-12-14 — the driver's lessons, off shift: never in the way of a run (training, slice 2). */}
      <LearnCard sbg={sbg ?? null} who={state.driver?.did} app="driver" />
      {/* 2026-11-12 — their saved trips, like an alarm (the owner: "much like an alarm"); 2026-12-03 — one list with their routes. */}
      <RoutesList state={state} actions={actions} onShift={false} />
      {/* 2026-11-23 — the road route's load, for a driver of the fleet that runs it: seen here, taken on shift (step 3c). */}
      <RoadLoadCard state={state} actions={actions} onShift={false} />
      {/* 2026-11-13 — their own trailers, riding for themselves (trailer plan D1); a fleet's driver uses the fleet's, hitched on shift. */}
      {state.driver && !state.driver.managerDid ? <TrailersCard sbg={sbg ?? null} upload={(file) => actions.uploadPhoto('registration', file)} /> : null}
      {/* A refused start names the paper (FP4) — that sentence was written for the driver, so it is shown. */}
      {/* FP8 — and a refused start after a working day names the rest owed (HOURS_EXCEEDED), the same way. */}
      {state.error ? <ErrorNote error={state.error} onRetry={actions.refresh} showDetail={state.error.code === 'CANNOT_COUPLE' || state.error.code === 'HOURS_EXCEEDED'} /> : null}
      {/* RESTING — said before they try. Until now the only way to learn when the next shift could start was to start
          one and be refused. "Tell me when" is theirs to press: for most working days that moment is in the night,
          and only somebody waiting for it wants to hear it. */}
      {rest ? (
        <>
          <Note tone="info" icon="clock" title={rest.title} detail={rest.detail} />
          {rest.asked ? null : (
            <Button variant="outline" chevron={false} busy={state.busy === 'rest'} onClick={() => void actions.tellWhenRested()}>
              {t('driver.home.restTellMe')}
            </Button>
          )}
        </>
      ) : null}
      <DarkSpellNote />

      {/* Before the walk to the yard, which is the one calm moment in a driver's day. Below the notices,
          because a lapsed licence is not a thing to read second. */}
      <PushAsk actions={actions} />

      {/* Your own vehicles first — the morning question is "which one today?", and it has an answer before
          the driver has walked anywhere. One in use by someone else is shown and blocked, never hidden. */}
      {/* `title`, not `label`: `label` is only the section's aria-label and renders nothing, so this card
          asked "Which vehicle?" of nobody at all — the fourth instance of that same defect. */}
      {/* 2026-11-03 — their own vehicle, registered before it was asked what it runs on: asked once, one tap saves it. */}
      {unsaid ? (
        <Card title={t('vehicle.energy.askTitle', { vehicle: vehicleWord(unsaid.vehicleClass, t) })}>
          <p class="card__note">{t('vehicle.energy.askDetail')}</p>
          <EnergyChoice id="own-energy" vehicleClass={unsaid.vehicleClass} value="" hint={false} onChange={(energy) => void actions.sayOwnEnergy(unsaid, energy)} />
        </Card>
      ) : null}

      {/* 2026-11-21 — "Did you sell …?" to the owner, one tap each way; and where the plates they asked about stand. */}
      <PlateClaimsCard sbg={sbg} onChanged={() => void actions.refresh()} />

      {state.vehicles.some((v) => v.own) || mine.length ? (
        <Card title={t('driver.home.yourVehicles')}>

          {/*
            * THE DASHBOARD STICKER, FOR A VAN THAT IS THEIR OWN.
            *
            * A shift starts by scanning the sticker on the dashboard, and a fleet prints those for its
            * vehicles. A courier who registered their own van at signup had nowhere to get one — the code
            * was on the record and on no screen they could reach. They can start by tapping the van above,
            * so this is not the way in; it is how the sticker gets onto the dashboard in the first place,
            * for the mornings when scanning is quicker and for anyone else who ever drives it.
            *
            * Only for a vehicle no fleet owns: the server withholds the code for a fleet's van, because a
            * sticker is a physical thing and handing its code to a phone is a coupling from anywhere.
            */}
          {mine.length ? (
            <Button variant="link" icon="badge" full={false} onClick={() => setSticker(mine[0])}>
              {t(mine.length === 1 ? 'driver.home.stickerOne' : 'driver.home.stickerMany', { vehicle })}
            </Button>
          ) : null}
          {/* Its upkeep, for each vehicle that is the courier's own — the same sheet a fleet's office has. */}
          {mine.map((v) => (
            <Button key={`care-${v.vehicleId}`} variant="link" icon="settings" full={false} onClick={() => openCare(v)}>
              {t('driver.home.upkeep', { plate: v.plate })}
            </Button>
          ))}
          {/* 2026-11-13 — what each of their own takes and carries, before a shift too (the owner: "build loading equipment"). */}
          {state.vehicles.filter((v) => v.own).map((v) => (
            <Button key={`load-${v.vehicleId}`} variant="link" icon="box" full={false} onClick={() => setLoadFor(v)}>
              {t('driver.load.openFor', { plate: v.plate })}
            </Button>
          ))}
          {/* 2026-11-21 — its plate corrected, or taken off their vehicles; and another of their own added. */}
          <OwnVehicleLinks vehicles={state.vehicles} adds={addsOwn} onOpen={(v) => openOwn(() => setOwnFor(v))} onAdd={() => openOwn(() => setAdding(true))} />
        </Card>
      ) : (
        /* A courier with no vehicle on their list (the last one taken off): the way to add the one they ride. */
        <OwnVehicleLinks vehicles={state.vehicles} adds={addsOwn} onOpen={(v) => openOwn(() => setOwnFor(v))} onAdd={() => openOwn(() => setAdding(true))} />
      )}

      {loadFor ? <LoadSpaceSheet open actions={actions} onClose={() => setLoadFor(null)} vehicle={loadFor} word={vehicleWord(loadFor.vehicleClass, t)} own sbg={sbg ?? null} helpers={state.session.helpers} /> : null}
      {OwnSheets && ownFor ? <OwnSheets.OwnVehicleSheet vehicle={ownFor} onClose={() => setOwnFor(null)} actions={actions} sbg={sbg ?? null} /> : null}
      {OwnSheets && adding ? <OwnSheets.AddOwnVehicleSheet classes={licensed} onClose={() => setAdding(false)} actions={actions} sbg={sbg ?? null} /> : null}
      {CareSheet ? <CareSheet vehicle={careFor} sbg={sbg ?? null} onClose={() => setCareFor(null)} onChanged={() => actions.refresh()} uploadPhoto={actions.uploadPhoto} office={false} /> : null}

      {sticker ? (
        <Sheet open onClose={() => setSticker(null)} title={t('driver.home.stickerTitle', { plate: sticker.plate })}>
          <p class="t-body">{t(stickerRidden ? 'driver.home.stickerBodyRidden' : 'driver.home.stickerBody')}</p>
          {/* A code meant to live on a dashboard is not finished until it is on paper: ONE clean sheet, the code at a
              fixed 62mm. 2026-12-03 — its QR code with the vehicle's secret and the check code under it, read from the
              server each time; a new one stops the sticker printed before. */}
          <VehicleSticker
            sbg={sbg ?? null}
            vehicleId={sticker.vehicleId}
            plate={sticker.plate}
            printNote={t(stickerRidden ? 'driver.home.stickerPrintNoteRidden' : 'driver.home.stickerPrintNote')}
            qrLabel={t('driver.home.stickerQrLabel', { plate: sticker.plate })}
            printLabel={t('driver.home.stickerPrint')}
            printBlocked={t('driver.home.stickerPrintBlocked')}
          />
          {mine.length > 1 ? (
            <div class="rows" role="list">
              {mine.map((v) => (
                <button key={v.vehicleId} type="button" class="row" role="listitem" aria-pressed={v.vehicleId === sticker.vehicleId} onClick={() => setSticker(v)}>
                  <span class="row__ic">
                    <Icon name={isRidden(v.vehicleClass) ? 'bike' : 'truck'} size={24} />
                  </span>
                  <span class="row__body">
                    <span class="row__t">{v.plate}</span>
                  </span>
                </button>
              ))}
            </div>
          ) : null}
          <Button variant="link" icon="close" onClick={() => setSticker(null)}>
            {t('driver.close')}
          </Button>
        </Sheet>
      ) : null}

      <StartShiftSheet open={startOpen} onClose={() => setStartOpen(false)} state={state} actions={actions} sbg={sbg ?? null} />

      <ExplainerBlock who={state.driver?.did} id="driver.shift.what">
        <Card title={t('driver.home.whatHappens')} tone="soft">
          <Checklist
            items={[
              t('driver.home.scan1', { vehicle }),
              t('driver.home.scan2'),
              t('driver.home.scan3', { vehicle }),
            ]}
          />
        </Card>
      </ExplainerBlock>

      {/* HELP, "STOP SHOWING ME THIS" AND SIGN OUT USED TO SIT HERE, loose, at the bottom of a screen a
          driver had to scroll to — and again on the other face of it, arranged differently. They belong
          to the person rather than to the shift, so they are in the account menu in the bar now.
          READ ALOUD STAYS: it reads out what is on THIS screen, so it is a control of the screen — beside its name. */}
      <InviteRow app="driver" />
    </div>
  );
}

/**
 * GETTING CLEARED, FOR SOMEBODY WHO HAS NOBODY TO DO IT FOR THEM.
 *
 * Anything heavier than a motorcycle puts a courier in the heavy registry, which starts at DRAFT and
 * needs an ID copy and a licence copy read by network staff. A fleet driver's office sends those. An
 * INDEPENDENT courier has no office — and until this card there was nothing on their screen but a
 * sentence telling them to wait for one, which is why signing up on your own looked impossible.
 *
 * Shown only to a courier with no fleet behind them, and only while they are not yet cleared. A driver
 * whose documents are with staff sees that they are, and no button: sending them twice is not an action.
 */
function Clearance({ state, actions }: HomeScreenProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [idCopy, setIdCopy] = useState('');
  const [licenceCopy, setLicenceCopy] = useState('');
  const driver = state.driver;
  // A fleet driver's papers are their office's business; a SUSPENDED one is not a paperwork problem.
  if (!driver || driver.managerDid || driver.removedFrom || driver.status === 'ACTIVE' || driver.status === 'SUSPENDED') return null;

  if (driver.status === 'KYC_PENDING') {
    return <Note tone="info" icon="check" title={t('driver.clearance.pendingTitle')} detail={t('driver.clearance.pendingBody')} />;
  }

  return (
    <>
      <Note tone="warn" icon="badge" title={t('driver.clearance.needTitle')} detail={t('driver.clearance.needBody')} />
      <Button variant="outline" onClick={() => setOpen(true)}>
        {t('driver.clearance.send')}
      </Button>

      {open ? (
        <Sheet open onClose={() => setOpen(false)} title={t('driver.clearance.send')}>
          <p class="t-body">{t('driver.clearance.sheetBody')}</p>
          <BsnCoverNote country={driver.workCountry} />
          <PhotoField id="kyc-id" value={idCopy} label={t('driver.clearance.idPhoto')} upload={(file) => actions.uploadPhoto('kyc_id', file)} onCapture={setIdCopy} />
          <PhotoField id="kyc-licence" value={licenceCopy} label={t('driver.clearance.licencePhoto')} upload={(file) => actions.uploadPhoto('driving_licence', file)} onCapture={setLicenceCopy} />
          <Button
            chevron={false}
            disabled={!idCopy || !licenceCopy}
            busy={state.busy === 'clearance'}
            onClick={async () => {
              const ok = await actions.sendClearance({ idCopyRef: idCopy, licenceCopyRef: licenceCopy });
              if (!ok) return;
              setOpen(false);
              setIdCopy('');
              setLicenceCopy('');
            }}
          >
            {t('driver.clearance.submit')}
          </Button>
          <Button variant="link" icon="close" onClick={() => setOpen(false)}>
            {t('driver.notYet')}
          </Button>
        </Sheet>
      ) : null}
    </>
  );
}

/**
 * FP4 — THE RENEWED CARD, sent from here: by a courier who rides on their own to the network's staff, and
 * by a fleet's driver to their own fleet's office. The same card, the same button, the same three states;
 * only the name of who reads it changes (cardWords).
 *
 * A courier was once told to "show the fleet office", which they do not have. A fleet driver was told the
 * same, and had one — which then typed a date off a card it may never have seen. So the card travels as a
 * photograph, with the date its owner read off it, and waits until whoever records their licence reads the
 * same photograph.
 *
 * Shown only when there is something to do or something to know: a licence running out or lapsed, a card
 * waiting to be checked, or a card that was not accepted and why. A driver whose licence is fine sees
 * nothing here at all.
 */
function LicenceRenewal({ state, actions, needed, reader }: HomeScreenProps & { needed: boolean; reader: CardReader }) {
  const t = useT();
  const words = cardWords(reader);
  const [open, setOpen] = useState(false);
  const [photo, setPhoto] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [number, setNumber] = useState('');
  const pending = state.driver?.licenceRenewal;
  const refusal = state.driver?.licenceRenewalRefusal;
  if (!pending && !refusal && !needed) return null;
  // The server refuses a date already past as the typo it is; the form says so by not letting it through.
  const ready = Boolean(photo) && Boolean(expiresAt) && expiresAt > isoDay(new Date());

  return (
    <>
      {pending ? (
        <Note tone="info" icon="check" title={t('driver.licence.pendingTitle', { date: formatDate(pending.sentAt) })} detail={t(words.pending, { expires: paperDay(pending.expiresAt) })} />
      ) : refusal ? (
        // The reason is the own sentence of whoever read the card, written for this driver — shown as it was written.
        <Note tone="warn" icon="warning" title={t('driver.licence.refusedTitle')} detail={refusal.reason} />
      ) : null}
      <Button variant={pending ? 'link' : 'outline'} icon="camera" full={!pending} onClick={() => setOpen(true)}>
        {t(pending ? 'driver.licence.sendAgain' : refusal ? 'driver.licence.sendNew' : 'driver.licence.send')}
      </Button>

      {open ? (
        <Sheet open onClose={() => setOpen(false)} title={t('driver.licence.send')}>
          <p class="t-body">{t(words.sheetBody)}</p>
          <PhotoField id="licence-photo" value={photo} label={t('driver.licence.photo')} upload={(file) => actions.uploadPhoto('driving_licence', file)} onCapture={setPhoto} />
          <label class="field">
            <span class="field__label">{t('driver.licence.expires')}</span>
            <input class="input" type="date" min={isoDay(new Date(Date.now() + 86_400_000))} value={expiresAt} onInput={(e) => setExpiresAt((e.target as HTMLInputElement).value)} />
          </label>
          <label class="field">
            <span class="field__label">{t('driver.licence.number')}</span>
            <input class="input" value={number} autoComplete="off" onInput={(e) => setNumber((e.target as HTMLInputElement).value)} />
          </label>
          <Button
            chevron={false}
            disabled={!ready}
            busy={state.busy === 'licence'}
            onClick={async () => {
              const ok = await actions.sendLicenceRenewal({ copyRef: photo, expiresAt, ...(number.trim() ? { number: number.trim() } : {}) });
              if (!ok) return;
              setOpen(false);
              setPhoto('');
              setExpiresAt('');
              setNumber('');
            }}
          >
            {t('driver.licence.submit')}
          </Button>
          <Button variant="link" icon="close" onClick={() => setOpen(false)}>
            {t('driver.notYet')}
          </Button>
        </Sheet>
      ) : null}
    </>
  );
}

/** A calendar day as the phone reckons it, in the form a date input and the server both read. */
function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * How this shift takes work, and the one control that stops it for a while.
 *
 * The declaration and the snooze belong on the same card because they answer the same question — what will
 * reach me right now — and a driver who wants to be left alone should not have to hunt for it in a settings
 * screen. The duration is chosen at the moment of snoozing: it is the only moment anyone knows how long they
 * need, and picking it there is also what lets most snoozes end by themselves.
 */
function WorkCard({ state, actions, nothingNew = false }: HomeScreenProps & { nothingNew?: boolean }) {
  const t = useT();
  const [ask, setAsk] = useState(false);
  const [askFloor, setAskFloor] = useState(false);
  const [floorDraft, setFloorDraft] = useState('');
  const work = state.session.assignment?.work;
  const quiet = state.session.quiet;
  const until = state.session.assignment?.snoozedUntil;
  const snoozed = !!until && new Date(until).getTime() > Date.now();
  // 2026-12-18 — A BREAK (shift-breaks.ts; the owner: "build 1 to 5"): the one running, until when, and its end in one tap; or one due.
  const breakUntil = state.session.break?.until;
  const onBreak = !!breakUntil && new Date(breakUntil).getTime() > Date.now();
  const due = state.session.break?.due;

  if (onBreak) {
    return (
      <Card label={t('driver.home.breakLabel')}>
        <p class="t-body">{t('driver.home.breakUntil', { time: formatDate(breakUntil!, { timeStyle: 'short' }) })}</p>
        {/* What a break is, in plain words: free time, nothing new, and what is aboard is still theirs. */}
        <p class="card__note">{t('driver.home.breakNote')}</p>
        <Button variant="outline" chevron={false} busy={state.busy === 'snooze'} onClick={() => void actions.resumeWork()}>
          {t('driver.home.breakEnd')}
        </Button>
      </Card>
    );
  }

  if (snoozed) {
    return (
      <Card label={t('driver.home.snoozeLabel')}>
        <p class="t-body">{t('driver.home.snoozedUntil', { time: formatDate(until!, { timeStyle: 'short' }) })}</p>
        {/* Say what it does NOT stop: a driver holding a bag must never wonder if they have abandoned it. */}
        <p class="card__note">{t('driver.home.snoozedNote')}</p>
        <Button variant="outline" chevron={false} busy={state.busy === 'snooze'} onClick={() => void actions.resumeWork()}>
          {t('driver.home.resumeNow')}
        </Button>
      </Card>
    );
  }

  return (
    // 2027-01-01 — to somebody who gets nothing new, only what is about the shift itself: no way they are going, no least pay, no offers.
    <Card label={t(nothingNew ? 'driver.bar.onShift' : 'driver.home.headingLabel')}>
      {/* 2026-12-18 — a break due: a reminder with the button, never a block — the shift limit stays the one limit. */}
      {due ? (
        <>
          <Note
            tone="warn"
            icon="clock"
            title={t('driver.home.breakDueTitle')}
            detail={t(due.afterBreak ? 'driver.home.breakDueSince' : 'driver.home.breakDueFromStart', { h: Math.floor(due.workedMin / 60), m: due.workedMin % 60 })}
          />
          <Button variant="outline" onClick={() => setAsk(true)}>
            {t('driver.home.snoozeNew')}
          </Button>
        </>
      ) : null}
      {nothingNew ? null : (
        <>
          <p class="t-body">
            {work?.kind === 'area'
              ? t('driver.home.workArea', { km: work.radiusKm })
              : work
                ? t('driver.home.legLine', { from: work.fromLabel, to: work.toLabel })
                : t('driver.home.headingUnset')}
          </p>
          {/* Whose road this is. An inference shown as the driver's own decision is a lie about who chose, so a
              road we worked out says so and carries its own way out — a switch, not a question, because taking
              the load already answered the question and asking again in a moving vehicle spends an
              interruption on something we know. */}
          <p class="card__note">
            {work?.kind === 'leg' && work.source === 'derived'
              ? t('driver.home.headingDerivedNote')
              : work
                ? t('driver.home.headingNote')
                : t('driver.home.headingUnsetNote')}
          </p>
          {work?.kind === 'leg' && work.source === 'derived' ? (
            <Button variant="outline" chevron={false} full={false} busy={state.busy === 'derived-leg'} onClick={() => void actions.setDerivedLeg(false)}>
              {t('driver.home.headingDerivedOff')}
            </Button>
          ) : null}
          {/* The way back, for a driver who switched it off and changed their mind. Only shown once it IS off,
              so it is never a control looking for a problem. */}
          {state.session.assignment?.derivedLegOff ? (
            <Button variant="link" icon="refresh" full={false} busy={state.busy === 'derived-leg'} onClick={() => void actions.setDerivedLeg(true)}>
              {t('driver.home.headingDerivedOn')}
            </Button>
          ) : null}
        </>
      )}
      {/* 2026-12-02 — the way there, in the phone's own maps app, the destination already in it (the owner). */}
      {saidRoute(state) ? <OpenInMaps point={saidRoute(state)!.to} label={t('driver.navigateTo', { label: saidRoute(state)!.toLabel })} /> : null}
      {nothingNew ? null : (
        <Button variant="link" icon="route" full={false} onClick={() => actions.go('route')}>
          {work ? t('driver.home.headingChange') : t('driver.home.headingSet')}
        </Button>
      )}
      {/* FP8 — the shift clock, where the shift is. A limit nobody can see coming is a refusal nobody understands. */}
      {state.session.hours ? <p class={state.session.hours.over || state.session.hours.week?.over ? 'card__note row__s--danger' : 'card__note'}>{hoursWords(state.session.hours, t)}</p> : null}
      {/* Round 11 — their fleet's own system is told where they are. The fleet's choice; said to the driver for as long as it applies. */}
      {state.session.positionsToFleetSystem ? (
        <p class="card__note">{t('driver.home.positionsToFleet', { fleet: state.session.positionsToFleetSystem.fleetName, n: state.session.positionsToFleetSystem.everyMin })}</p>
      ) : null}
      {/* 2026-12-26 — and their office sees it on its live map; and the trip in Google Maps, for when that is over this app. */}
      <TripForOffice state={state} actions={actions} />
      {/* Round 16 — the fleet's watch on a vehicle standing still: said to the one it watches, while it watches. */}
      {state.session.active && state.session.standstillWatchMin ? <p class="card__note">{t('driver.home.standstillWatch', { n: state.session.standstillWatchMin })}</p> : null}
      {/* Round 17 — and its watch on a phone gone silent: the driver learns the app must stay open to be heard. */}
      {state.session.active && state.session.silentWatchMin ? <p class="card__note">{t('driver.home.silentWatch', { n: state.session.silentWatchMin })}</p> : null}
      {/* The standing floor, and — the half that makes it safe to be standing — what it kept quiet today.
          A silencer nobody can see working is how somebody hears nothing for a week and blames us, so the
          setting and its effect are one line, never a number buried in a settings screen. */}
      {nothingNew ? null : (
        <>
          <p class="card__note">
            {quiet?.floor ? t('driver.home.minEarnSet', { amount: String(quiet.floor) }) : t('driver.home.minEarnUnset')}
            {quiet?.floor && quiet.belowFloor > 0
              ? ` ${quiet.belowFloor === 1 ? t('driver.home.minEarnQuietedOne') : t('driver.home.minEarnQuietedMany', { count: quiet.belowFloor })}`
              : ''}
          </p>
          {/* The OTHER silence, and the one nobody was ever told about: priced above what shippers will pay.
              Said as a consequence for THEM, never as a benchmark against anybody else — an average rate
              pushed at independent operators is price signalling however kindly it is worded, and warning only
              the dear ones would be the network leaning on prices in its own favour. Shown only once enough
              loads have been refused for it to mean anything, and only to the driver who actually holds the
              lever: a fleet driver's rate belongs to their manager. */}
          {quiet?.rateLooksHigh && quiet.rateIsYours ? (
            <Note
              tone="warn"
              icon="wallet"
              title={t('driver.home.rateHighTitle', { count: quiet.overBudget })}
              detail={quiet.ratePerKm ? t('driver.home.rateHighDetail', { rate: String(quiet.ratePerKm) }) : t('driver.home.rateHighDetailNoRate')}
            />
          ) : null}
          <Button
            variant="link"
            icon="wallet"
            full={false}
            onClick={() => {
              setFloorDraft(quiet?.floor ? String(quiet.floor) : '');
              setAskFloor(true);
            }}
          >
            {quiet?.floor ? t('driver.home.minEarnChange') : t('driver.home.minEarnSetCta')}
          </Button>
        </>
      )}
      <Button variant="link" icon="pause" full={false} onClick={() => setAsk(true)}>
        {t('driver.home.snoozeNew')}
      </Button>

      <Sheet open={askFloor} onClose={() => setAskFloor(false)} title={t('driver.home.minEarnSheetTitle')}>
        <p class="t-body">{t('driver.home.minEarnSheetBody')}</p>
        <div class="field">
          <label class="field__label" for="nudge-min-earn">
            {t('driver.home.minEarnFieldLabel')}
          </label>
          <input
            id="nudge-min-earn"
            class="input"
            type="number"
            inputMode="decimal"
            min="0"
            step="1"
            value={floorDraft}
            placeholder={t('driver.home.minEarnPlaceholder')}
            onInput={(e) => setFloorDraft(e.currentTarget.value)}
          />
        </div>
        {/* Clearing is the same control, not a different screen — a driver must never have to hunt for the
            way out of a setting that is making their phone quiet. */}
        {/* The SAME parser the work-search box uses. Two boxes a driver types a minimum into must not
            disagree about what "0", a blank or a stray minus sign mean — and this one is the parser that
            already refuses a negative before the backend's @Min(0) can 400 on it. */}
        <Button
          busy={state.busy === 'min-earn'}
          chevron={false}
          onClick={() => {
            setAskFloor(false);
            void actions.setMinEarn(minEarnFilter(floorDraft));
          }}
        >
          {minEarnFilter(floorDraft) ? t('driver.home.minEarnSave') : t('driver.home.minEarnClear')}
        </Button>
      </Sheet>

      <Sheet open={ask} onClose={() => setAsk(false)} title={t('driver.home.snoozeSheetTitle')}>
        <p class="t-body">{t('driver.home.snoozeSheetBody')}</p>
        <div class="rows">
          {/* 2026-12-18 — three breaks, which count as a break, and offers held while the driver goes on, which does not. */}
          {[
            { minutes: 15, asBreak: true },
            { minutes: 30, asBreak: true },
            { minutes: 45, asBreak: true },
            { minutes: undefined, asBreak: false },
          ].map((choice) => (
            <button
              key={choice.minutes ?? 'open'}
              type="button"
              class="row"
              onClick={() => {
                setAsk(false);
                void actions.snoozeWork(choice.minutes, choice.asBreak);
              }}
            >
              <span class="row__ic"><Icon name="clock" size={24} /></span>
              <span class="row__body"><span class="row__t">{choice.asBreak ? t('driver.home.breakFor', { count: choice.minutes! }) : t('driver.home.snoozeOpen')}</span></span>
              <span class="row__end"><Icon name="chevronRight" size={22} /></span>
            </button>
          ))}
        </div>
        <p class="card__note">{t('driver.home.snoozeSheetNote')}</p>
        <Button variant="link" icon="close" onClick={() => setAsk(false)}>{t('driver.notYet')}</Button>
      </Sheet>
    </Card>
  );
}

/* =============================================================== on shift == */

function OnShift({ state, actions, onOpenFleet, sbg, onEndShift, badgeAsk, onBadgeShown }: HomeScreenProps) {
  const t = useT();
  const [confirm, setConfirm] = useState<'rate' | null>(null);
  const [aboardOpen, setAboardOpen] = useState(false);
  // 2026-12-02 — the vehicle's own sheet, behind its number plate; what it offers opens in its place.
  const [vehicleOpen, setVehicleOpen] = useState(false);
  const fromVehicle = (open: () => void) => {
    setVehicleOpen(false);
    open();
  };
  const [defectOpen, setDefectOpen] = useState(false);
  const [loadOpen, setLoadOpen] = useState(false);
  // 2026-11-13 — a trailer to hitch on this shift (trailer plan D2).
  const [hitchOpen, setHitchOpen] = useState(false);
  const towed = state.session.assignment?.trailer;
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  // 2026-12-09 — the badge of the driver come for the loads, read first (F7).
  const [handOverOpen, setHandOverOpen] = useState(false);
  const [badgeOpen, setBadgeOpen] = useState(false);
  const shown = badgeToShow(state.session, state.driver?.badgeId);
  // 2026-12-04 — THE BADGE'S NOTICE OPENS IT (the review of 12-04): its new code is here, one tap from the bell; the ask is
  // let go either way, so coming back to this screen later does not open it again.
  useEffect(() => {
    if (!badgeAsk) return;
    onBadgeShown?.();
    if (Date.now() - badgeAsk > BADGE_ASK_MS) return;
    setBadgeOpen(true);
    void actions.refreshBadge();
  }, [badgeAsk]);
  // While it is open, the pass in force: five wrong codes at the counter in front of the driver replace it on the spot.
  useEffect(() => {
    if (!badgeOpen) return;
    const every = window.setInterval(() => void actions.refreshBadge(), BADGE_FRESH_MS);
    return () => window.clearInterval(every);
  }, [badgeOpen]);
  const v = state.vehicle!;
  const notTaking = notTakingNew(state.driver);
  // 2027-01-01 — stopped by staff, or kept from new work for any other reason: the way to new work is not offered under the line that says so.
  const nothingNew = Boolean(state.driver?.stoppedByStaff || notTaking);
  // Read from the vehicle as the driver's fleet sees it, or — a courier's own — from their list of vehicles.
  const shiftOrder = v.outOfService ?? state.vehicles.find((r) => r.vehicleId === v.vehicleId)?.outOfService;
  const band = rateBand(v.pricePerKm, state.rates?.benchmark, t, state.rates?.currency);
  const pct = usedPercent(v.capacityKg, state.remaining);

  return (
    <div class="scr">
      {state.error ? <ErrorNote error={state.error} onRetry={actions.refresh} /> : null}
      {/* 2027-01-01 — stopped, and bringing what is aboard first: on this shift nothing new comes. */}
      <DriverStopped driver={state.driver} sbg={sbg ?? null} onShift />
      {/* Round 39 — on shift too: a load is refused without it, and the refusal says it is signed here. */}
      {state.driver && !state.driver.managerDid ? <DeclarationCard sbg={sbg ?? null} /> : null}
      <FleetOfferNote state={state} onOpenFleet={onOpenFleet} />
      <DarkSpellNote />
      {/* FP8 — over the shift limit: said once, at the top, with what still happens (deliveries) and what does not
          (new loads). The board and the offers say it again in their own place. */}
      {/* 2026-12-23 — silent for as long as a rest with the shift still open: one question in place of the warning, which their answer
          settles. A load kept aboard overnight keeps the shift open, and the night was counted as work. */}
      {state.session.hours?.restAsk ? (
        <RestQuestion ask={state.session.hours.restAsk} busy={state.busy === 'rest'} onAnswer={actions.answerRest} />
      ) : state.session.hours?.over ? (
        <Note tone="danger" icon="clock" title={t('driver.home.hoursOverTitle')} detail={t('driver.home.hoursOverDetail', { limit: state.session.hours.limit, rest: state.session.hours.restHours })} />
      ) : state.session.hours?.week?.over ? (
        // 2026-12-18 — past the week's hours, where the country counts a week: the same place, its own words (deliveries go on, nothing new until Sunday).
        <Note tone="danger" icon="clock" title={t('driver.home.weekOverTitle')} detail={t('driver.home.weekOverDetail', { limit: state.session.hours.week.limit })} />
      ) : null}
      {/* 2026-12-07 — kept off the road on a shift (held for an ID, or a paper lapsed since it began): said once, at the top, as
          the hours are — what still happens (deliveries) and what does not (anything new). The board says it on every row. */}
      {notTaking === 'held' ? <HeldForId onShift /> : null}
      {notTaking === 'papers' ? <Note tone="danger" icon="block" title={t('driver.home.notTakingTitle')} detail={`${(state.driver?.offRoad ?? []).join('. ')}. ${t('driver.home.notTakingDeliver')}`} /> : null}
      {/* 2026-12-07 — their fleet stopped by SeeBuyGet staff (W5): the company, what is still theirs to do, and who knows why. */}
      {notTaking === 'fleet' && !state.driver?.stoppedByStaff ? <FleetStoppedNote driver={state.driver} /> : null}
      {/* 2026-12-09 — the vehicle of this shift taken out of service by SeeBuyGet staff (w2-fleet 1): why, since when, what still happens. */}
      {shiftOrder ? <OutOfServiceNote order={shiftOrder} onShift /> : null}
      <RatingNote driver={state.driver} open />

      {/* The one big number: how much room is left, readable at arm's length. */}
      <GlanceNumber
        label={t('driver.home.spaceLabel', { vehicle: vehicleWord(v.vehicleClass, t) })}
        value={state.remaining}
        unit="kg"
        percent={pct}
        alert={isFull(state.remaining) || state.remainingTotes === 0}
        sub={capacitySubLine(state.remaining, v.capacityKg, state.claims.length, t, state.remainingTotes ?? undefined, vehicleWord(v.vehicleClass, t))}
      />

      {/* 2026-11-24 — the GPS watch of RO e-Transport: in or near Romania, a position every minute; a silence, a warning. */}
      <TelemetryStrip telemetry={state.telemetry} />

      {/* 2026-11-23 — the road route's load (step 3c): every bag waiting for the fleet's route, and taking the ones that fit. */}
      <RoadLoadCard state={state} actions={actions} onShift />

      {/* 2026-12-02 — THE VEHICLE BEHIND ITS NUMBER PLATE (the owner: "I prefer if the list is hidden behind a numberplate
          lookalike button (bright yellow, large black font type) with a right arrow which opens a slideup sheet with the
          list regarding the particular vehicle. That will save up space"). The card stood open on every visit — nine
          lines and seven links — between the driver and the work. Now one button, drawn as what it is. */}
      <button type="button" class="platebtn" data-vehicle-open aria-label={t('driver.home.vehicleOpen', { plate: v.plate })} onClick={() => setVehicleOpen(true)}>
        <span class="platebtn__no">{v.plate}</span>
        <Icon name="chevronRight" size={28} />
      </button>
      {/* Shown only when somebody's load waits for this driver: not put behind the plate, where nobody would look. */}
      <TakeOverLink actions={actions} courier={!state.driver?.managerDid} badge={shown} />
      {/* 2026-12-09 (w4-console round 3) — whose badge to read when they meet, where the office moved this driver's loads: one tap. */}
      <HandOverWaitingLine actions={actions} onOpen={() => setHandOverOpen(true)} again={handOverOpen ? 1 : 0} />
      <Sheet open={vehicleOpen} onClose={() => setVehicleOpen(false)} title={t('driver.home.yourVehicle')}>
        <div class="parts" data-vehicle-sheet>
          <p class="plate">{v.plate}</p>
          <p class="veh__class">
            {vehicleWord(v.vehicleClass, t)}
            {v.truckSubtype ? ` · ${v.truckSubtype.replace(/_/g, ' ')}` : ''}
            {t('driver.home.carriesUpTo', { kg: v.capacityKg })}
          </p>
          <p>{v.verified ? <Pill tone="ok">{t('driver.home.checked')}</Pill> : <Pill tone="idle">{t('driver.home.notChecked')}</Pill>}</p>
          {/* 2026-11-12 — what it takes, as the driver says (the owner: "the driver should be able to adjust the weight and volume"). */}
          <p class="card__note">{v.volumeM3 != null ? t('driver.home.loadSpace', { litres: litresOf(v.volumeM3)! }) : t('driver.home.loadSpaceUnknown')}</p>
          {/* 2026-11-13 — towing (trailer plan D2): what the pair carries, and the trailer off; or one to hitch, behind a car or a van. */}
          {towed ? <p class="card__note">{t('trailer.towing', { line: trailerLine(towed, t) })}</p> : null}
          {/* 2026-11-13 — what it carries for loading (the owner: "build loading equipment"); nothing said where by hand only. */}
          {equipmentWords(v.equipment, t) ? <p class="card__note">{t('equipment.line', { list: equipmentWords(v.equipment, t) })}</p> : null}
          {/* Each opens its own sheet in this one's place: one sheet at a time on a phone. */}
          <div class="linkcol">
            <Button variant="link" icon="edit" full={false} onClick={() => fromVehicle(() => setLoadOpen(true))}>
              {t('driver.load.open')}
            </Button>
            {towed ? (
              <Button variant="link" icon="truck" full={false} onClick={() => fromVehicle(() => void (sbg ? trailerApi(sbg).unhitch(state.driver!.did).then(() => actions.refresh()) : undefined))}>
                {t('trailer.unhitch', { plate: towed.plate })}
              </Button>
            ) : v.vehicleClass === 'van' || v.vehicleClass === 'car' ? (
              <Button variant="link" icon="truck" full={false} onClick={() => fromVehicle(() => setHitchOpen(true))}>
                {t('trailer.hitch')}
              </Button>
            ) : null}
            {/* 2026-11-24 — everything aboard, with its codes and totals (corridor compliance, slice 2). */}
            <Button variant="link" icon="box" full={false} onClick={() => fromVehicle(() => setAboardOpen(true))}>
              {t('common.aboard.open')}
            </Button>
            <Button variant="link" icon="warning" full={false} onClick={() => fromVehicle(() => setDefectOpen(true))}>
              {t('driver.defect.open')}
            </Button>
            <Button variant="link" icon="warning" full={false} onClick={() => fromVehicle(() => setBreakdownOpen(true))}>
              {t('driver.brk.open')}
            </Button>
            <Button variant="link" icon="repeat" full={false} onClick={() => fromVehicle(() => setHandOverOpen(true))}>
              {t('driver.hov.open')}
            </Button>
            <Button variant="link" icon="power" full={false} danger onClick={() => fromVehicle(() => onEndShift?.())}>
              {t('driver.home.endMyShift')}
            </Button>
          </div>
        </div>
      </Sheet>
      <ReportDefectSheet open={defectOpen} actions={actions} onClose={() => setDefectOpen(false)} />
      {loadOpen ? <LoadSpaceSheet open={loadOpen} actions={actions} onClose={() => setLoadOpen(false)} vehicle={v} word={vehicleWord(v.vehicleClass, t)} own={!v.managerDid && Boolean(state.driver?.did) && v.ownerDriverDid === state.driver?.did} sbg={sbg ?? null} onShift helpers={state.session.helpers} /> : null}
      {hitchOpen && state.driver ? <HitchSheet open onClose={() => setHitchOpen(false)} sbg={sbg ?? null} driverDid={state.driver.did} towing={state.driver.licence?.towing ?? []} onDone={() => void actions.refresh()} /> : null}
      <BreakdownSheet open={breakdownOpen} actions={actions} onClose={() => setBreakdownOpen(false)} courier={!state.driver?.managerDid} onHandOver={() => setHandOverOpen(true)} />
      <HandOverSheet open={handOverOpen} actions={actions} onClose={() => setHandOverOpen(false)} badge={shown} />
      {aboardOpen && sbg && state.driver ? <ManifestSheet open onClose={() => setAboardOpen(false)} fetchManifest={() => createDriverApi(sbg).manifest(state.driver!.did)} fetchCsv={() => createDriverApi(sbg).manifestCsv(state.driver!.did)} /> : null}

      {band ? (
        <Card title={t('driver.home.priceTitle')} label={t('driver.home.priceLabel')}>
          <p class="t-body">{band.headline}</p>
          <p class="card__note">{band.detail}</p>
          {band.showMatch ? (
            <Button variant="link" icon="wallet" full={false} onClick={() => setConfirm('rate')}>
              {t('driver.home.matchPerKm', { label: band.matchLabel })}
            </Button>
          ) : null}
        </Card>
      ) : null}

      {/* How this shift takes work — the thing that decides which loads are pushed at this driver. Shown
          because a stale declaration is worse than none: after turning round, or stopping for lunch, it must
          be easy to see and to change. */}
      <WorkCard state={state} actions={actions} nothingNew={nothingNew} />

      {nothingNew ? null : (
        <div class="scr__cta">
          <Button onClick={() => actions.go('route')}>{t('driver.home.findWork')}</Button>
        </div>
      )}

      {state.route && !nothingNew ? (
        <Button variant="outline" busy={state.busy === 'suggest'} onClick={() => void actions.repeatRoute()}>
          {t('driver.repeat', { from: state.route.fromLabel, to: state.route.toLabel })}
        </Button>
      ) : null}

      {/* My loads and the badge: one list, drawn as one panel. */}
      <div class="rows">
      <button type="button" class="row" onClick={() => actions.go('loads')}>
        <span class="row__ic">
          <Icon name="box" size={24} />
        </span>
        <span class="row__body">
          <span class="row__t">{t('driver.nav.loads')}</span>
          <span class="row__s">{t('driver.home.myLoadsSub')}</span>
        </span>
        <span class="row__end">
          {state.claims.length ? <span class="row__count">{state.claims.length}</span> : null}
          <Icon name="chevronRight" size={22} />
        </span>
      </button>

      {/* The badge is what a shop or hub scans to hand parcels over — it must be
          showable, not just stored. What it shows is this shift's pass, never the bare number. */}
      {shown ? (
        <button
          type="button"
          class="row"
          onClick={() => {
            setBadgeOpen(true);
            // A counter that got the code wrong five times has had it replaced: show the one in force (the shift alone).
            void actions.refreshBadge();
          }}
        >
          <span class="row__ic">
            <Icon name="badge" size={24} />
          </span>
          <span class="row__body">
            <span class="row__t">{t('driver.home.showBadge')}</span>
            <span class="row__s">{t('driver.home.showBadgeSub')}</span>
          </span>
          <span class="row__end">
            <Icon name="chevronRight" size={22} />
          </span>
        </button>
      ) : null}
      </div>

      <div class="scr__foot">
        <ReadAloud text={() => shiftSummary(v.plate, state.remaining, state.claims.length, t)} />
      </div>

      <Sheet open={badgeOpen && Boolean(shown)} onClose={() => setBadgeOpen(false)} title={t('driver.home.badgeSheetTitle')}>
        <p class="t-body">{t('driver.home.badgeBody')}</p>
        {shown ? (
          <QrBlock value={qrPayload('badge', shown.qr)} size={188} caption={shown.pass} label={t('driver.home.badgeQrLabel', { id: shown.pass })} />
        ) : null}
        <Checklist items={[t('driver.home.badgeShift'), t('driver.home.badge1'), t('driver.home.badge2')]} />
        <Button variant="link" icon="close" onClick={() => setBadgeOpen(false)}>
          {t('driver.close')}
        </Button>
      </Sheet>

      <Sheet open={confirm === 'rate'} onClose={() => setConfirm(null)} title={t('driver.home.rateSheetTitle')}>
        {band ? (
          <>
            <p class="t-body">{t('driver.home.rateBody', { price: band.matchText })}</p>
            <Checklist items={[t('driver.home.rate1'), t('driver.home.rate2')]} />
            <Button
              chevron={false}
              busy={state.busy === 'rate'}
              onClick={() => {
                setConfirm(null);
                void actions.matchRate(v.vehicleId, band.matchPrice);
              }}
            >
              {t('driver.home.setPerKm', { price: band.matchText })}
            </Button>
            <Button variant="link" icon="close" onClick={() => setConfirm(null)}>
              {t('driver.home.leavePrice')}
            </Button>
          </>
        ) : null}
      </Sheet>
    </div>
  );
}

/** 2026-12-23 — "Did you rest?": the two times nothing was seen between, and the driver's own yes or no (FleetService.answerRest). */
function RestQuestion({ ask, busy, onAnswer }: { ask: { from: string; to: string }; busy: boolean; onAnswer: (rested: boolean) => Promise<void> }) {
  const t = useT();
  const when = (iso: string) => new Date(iso).toLocaleString(readerLocale(), { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <Card title={t('driver.home.restAskTitle')}>
      <p class="t-body" data-rest-ask>
        {t('driver.home.restAskDetail', { from: when(ask.from), to: when(ask.to) })}
      </p>
      <Button variant="outline" chevron={false} icon="moon" busy={busy} onClick={() => void onAnswer(true)}>
        {t('driver.home.restAskYes')}
      </Button>
      <Button variant="link" icon="truck" full={false} disabled={busy} onClick={() => void onAnswer(false)}>
        {t('driver.home.restAskNo')}
      </Button>
    </Card>
  );
}
