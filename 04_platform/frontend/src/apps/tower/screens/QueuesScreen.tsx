import { Abbreviated } from '../../../shared/ui/Abbr';
import { IdNumberNote } from '../../../shared/ui/IdNumberNote';
import type { SbgError } from '../../../lib/sbg';
import { pickedCountry } from '../../../lib/sbg/pickedCountry';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon, Listing, LISTING_PAGE, Pager, useKept, useKeptStore, type Kept, refusalSentence } from '../../../shared/ui';
import { DocumentStrip } from './DocumentStrip';
import { TwinNote } from './SellerPanel';
import { ThingsPanel } from './ThingsPanel';
import { saveFile } from '../fileOut';
import { SiteStopLine } from './SiteStopStaff';
import { PlacedFromAddressLine } from './PlacedFromAddress';
import { TwoPlacesMap } from './TwoPlacesMap';
import { placedFromAddress } from '../network';
import { useFiscalAsked } from '../../../shared/fiscalAsked';
import { pageNameFor } from '../../../shared/handle';
import { noBsnIn } from '../../../shared/idNumbers';
import { renewalBlocker } from '../../../shared/papers';
import { CarriersFold } from './CarriersFold';
import { FleetsPanel } from './FleetsPanel';
import { MissingDeclarationsPanel } from './MissingDeclarationsPanel';
import { SignupStepsFold } from './SignupStepsFold';
import { HeldPayPanel } from './HeldPayPanel';
import { boxRowId, isSought, leadOf, SoughtMark, useSoughtBoxes, type SoughtBoxes } from '../../../shared/soughtBox';
import { useT, type Translate, type MessageKey } from '../../../shared/i18n';
import { telOf } from '../../../shared/hubReach';
import { platformOf } from '../../../shared/install';
import {
  CLAIM_SLOW_DAYS,
  DISPOSAL_LONG_DAYS,
  disposalNotYet,
  amount,
  claimBlocker,
  coverLine,
  daysWaiting,
  freightCoverLine,
  STALLED_REASON,
  documentsOf,
  missingWords,
  shelfSlots,
  stuckDays,
  carrierBearsLine,
  stuckLabel,
  reportRowWords,
  applicationPapers,
  needsRecordTick,
  hubPapersOf,
  hubPlaceOf,
  twoPlacesOf,
  type HubApplication,
  type AddressChangeRow,
  type ShopHoursWatchRow,
  type RiderIdRow,
  type SellerIdRow,
  type BadgePhotoRow,
  type BadgeDisputeRow,
  type BadgeFoundRow,
  type BadgeIdMissRow,
  type BadgeIdMissCounterRow,
  type BadgePhotoStep,
  type BadgeReach,
  type BadgeStoppedRow,
  type CounterFoundRow,
  type CounterReach,
  type DriverStopShown,
  type IdMissCounterStep,
  type IdMissPlace,
  type ApprovalRow,
  type DamageReportRow,
  type ClaimCap,
  type ClaimDecision,
  type ClaimRow,
  type DisposalRow,
  type FreightClaimRow,
  type StalledRow,
  type DriverApplication,
  answersLine,
} from '../queues';
import { countryNameOf } from '../presence';
import { AFTER_LABEL, SHOP_DOES_LABEL, type UnclaimedGoodsRule } from '../checklist';
import type { TowerActions, TowerState } from '../useTowerApp';
import { stamp, stampDay, stampTime } from '../stamp';

/**
 * The three queues where somebody is WAITING FOR A PERSON — migrated from the vanilla tower.
 *
 * They share a file because they share a shape: a list of situations that stop dead until somebody
 * decides, each row carrying what the decision costs and what it is checked against BEFORE it is made.
 * On this side of the console the alternative is finding out from a refusal, which is exactly what the
 * old claims panel did.
 */

/* ------------------------------------------------------------------ evidence -- */

/** The claim's own words for the same strip. Two callers, one implementation. */
function ClaimEvidence({ refs, state, actions, claim }: { refs: string[]; state: TowerState; actions: TowerActions; claim: { parcelId: string } | { freightId: string } }) {
  // 2026-12-14 — through the claim's own door: staff who work the claims, in the parcel's or the load's country, while it waits.
  const client = actions.client();
  const load = (mediaId: string, variant: 'full' | 'thumb') =>
    !client ? Promise.resolve({ data: null, error: 'offline' }) : 'parcelId' in claim ? client.api.disputeEvidenceBlob(claim.parcelId, mediaId, variant) : client.api.freightClaimEvidenceBlob(claim.freightId, mediaId, variant);
  return <DocumentStrip refs={refs} state={state} actions={actions} load={load} titleKey="tower.claims.evidenceTitle" emptyKey="tower.claims.evidenceNone" />;
}

/**
 * 2026-12-14 — the bytes of a picture through the door of the record it was sent with (an ID photo never opens for staff through the
 * general one): `open` names the door; offline, nothing.
 */
function throughDoor(actions: TowerActions, open: (api: NonNullable<ReturnType<TowerActions['client']>>['api'], mediaId: string, variant: 'full' | 'thumb') => Promise<{ data?: unknown; error?: unknown }>) {
  const client = actions.client();
  return (mediaId: string, variant: 'full' | 'thumb') => (client ? open(client.api, mediaId, variant) : Promise.resolve({ data: null, error: 'offline' }));
}

/* -------------------------------------------------------------------- claims -- */

/**
 * Damage claims. The one screen in this console where a person is waiting for an ANSWER.
 *
 * Oldest first, deliberately: the case somebody has waited longest for is the one that most needs an
 * answer, and a queue sorted newest-first quietly buries exactly those.
 */
export function ClaimsScreen({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const rows = state.claims;
  const now = Date.now();

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.claims.title')}</h1>
        <p class="cons__lede">{t('tower.claims.lede')}</p>
      </header>

      <p class="cons__caveat">
        <Icon name="warning" size={18} />
        <span>
          <b>{t('tower.claims.caveatLead')}</b> {t('tower.claims.caveat')}
        </span>
      </p>

      {/* 2026-11-15 — a driver's pay held for a problem reported: decided by the protocol, first, since the money waits on it. */}
      <HeldPayPanel state={state} actions={actions} />

      <QueuePanel
        count={rows == null && state.freightClaims == null ? null : (rows?.length ?? 0) + (state.freightClaims?.length ?? 0)}
        countLabel={t('tower.claims.count', { n: (rows?.length ?? 0) + (state.freightClaims?.length ?? 0) })}
        state={state}
        actions={actions}
        emptyTitle={t('tower.claims.emptyTitle')}
        emptyBody={t('tower.claims.emptyBody')}
      >
        {rows?.length ? (
          <Listing rows={rows} words={(row) => [row.parcelId, row.vendorId, row.reason, row.origin]}>
            {(shown) => (
          <table class="ctbl ctbl--stack">
            <thead>
              <tr>
                <th>{t('tower.claims.col.claim')}</th>
                <th>{t('tower.claims.col.cover')}</th>
                <th>{t('tower.claims.col.evidence')}</th>
                <th>{t('tower.claims.col.waiting')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <ClaimRowView key={row.parcelId} row={row} now={now} state={state} actions={actions} />
              ))}
            </tbody>
          </table>
            )}
          </Listing>
        ) : null}
        {/* FP3b — the freight claims, under the parcel ones: same decision, a different answer to "covered for what". */}
        {state.freightClaims?.length ? (
          <>
            <h2 class="cons__panelt" style="margin-top:20px">{t('tower.claims.freightTitle')}</h2>
            <Listing rows={state.freightClaims} words={(row) => [row.code, row.description, row.destLabel, row.kind, row.reason, row.senderName, row.carrierName, row.raisedBy]}>
              {(shown) => (
            <table class="ctbl ctbl--stack">
              <thead>
                <tr>
                  <th>{t('tower.claims.col.claim')}</th>
                  <th>{t('tower.claims.col.cover')}</th>
                  <th>{t('tower.claims.col.evidence')}</th>
                  <th>{t('tower.claims.col.waiting')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => (
                  <FreightClaimRowView key={row.freightId} row={row} now={now} state={state} actions={actions} />
                ))}
              </tbody>
            </table>
              )}
            </Listing>
          </>
        ) : null}
      </QueuePanel>

      <DamageReports rows={state.damageReports} actions={actions} />
    </>
  );
}

/**
 * THE DAMAGE CLAIM REPORTS MADE — every problem reported, newest first.
 *
 * The user, 2026-10-12: "I wonder whether that is our jurisdiction." Where the company that carried a parcel has
 * stated no cover — which is every company, until one states it — a reported problem is not a claim waiting on
 * staff: a report is made on the spot and handed to whoever it is for. So this is not a queue and nothing in it is
 * decided here. It is what staff read when somebody rings about a report, and where they can take the file.
 */
function DamageReports({ rows, actions }: { rows: DamageReportRow[] | null; actions: TowerActions }) {
  const t = useT();
  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.claimReports.title')}</span>
        {rows ? <span class="ctbl__sub">{t('tower.claimReports.count', { n: rows.length })}</span> : null}
      </div>
      <p class="cons__lede">{t('tower.claimReports.lede')}</p>
      {rows === null ? (
        <p class="cons__empty">{t('tower.queues.loading')}</p>
      ) : rows.length === 0 ? (
        <div class="cons__empty">
          <p class="cons__emptyt">{t('tower.claimReports.emptyTitle')}</p>
          <p>{t('tower.claimReports.emptyBody')}</p>
        </div>
      ) : (
        <Listing rows={rows} words={(row) => [row.number, row.parcelId, row.store, row.reason, row.from, row.to, row.heldBy]}>
          {(shown) => (
        <table class="ctbl ctbl--stack">
          <thead>
            <tr>
              <th>{t('tower.reports.col.report')}</th>
              <th>{t('tower.reports.col.problem')}</th>
              <th>{t('tower.reports.col.where')}</th>
              <th>{t('tower.reports.col.handedOn')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => {
              const says = reportRowWords(row, t);
              return (
                <tr key={row.parcelId}>
                  <td>
                    <div class="ctbl__strong">{row.number}</div>
                    <div class="ctbl__sub">{[row.store, stamp(row.madeAt)].filter(Boolean).join(' · ')}</div>
                  </td>
                  <td>
                    <span class="ctbl__lbl">{t('tower.reports.col.problem')}</span>
                    <div>{row.reason}</div>
                    <div class="ctbl__sub">{says.by}</div>
                  </td>
                  <td>
                    <span class="ctbl__lbl">{t('tower.reports.col.where')}</span>
                    <div>{says.hands}</div>
                    <div class="ctbl__sub">{`${row.from} → ${row.to}`}</div>
                  </td>
                  <td class="ctbl__sub"><span class="ctbl__lbl">{t('tower.reports.col.handedOn')}</span>{says.handedOn}</td>
                  <td>
                    <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => void actions.downloadDamageReport(row.parcelId)}>
                      {t('tower.reports.download')}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
          )}
        </Listing>
      )}
    </section>
  );
}

function ClaimRowView({ row, now, state, actions }: { row: ClaimRow; now: number; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const open = state.openId === row.parcelId;
  const waited = daysWaiting(row.raisedAt, now);
  const slow = waited != null && waited >= CLAIM_SLOW_DAYS;

  return (
    <>
      <tr class={open ? 'is-open' : undefined}>
        <td>
          <div class="ctbl__strong">{row.parcelId}</div>
          <div class="ctbl__sub">
            <span class={row.origin === 'buyer' ? 'ctag ctag--warn' : 'ctag ctag--quiet'}>
              {row.origin === 'buyer' ? t('tower.claims.fromBuyer') : t('tower.claims.fromCounter')}
            </span>{' '}
            {row.reason || '—'}
          </div>
        </td>
        <td class="ctbl__sub"><span class="ctbl__lbl">{t('tower.claims.col.cover')}</span>{coverLine(row, t)}</td>
        <td class="ctbl__mono"><span class="ctbl__lbl">{t('tower.claims.col.evidence')}</span>{row.evidence?.length ? t('tower.claims.nPhotos', { n: row.evidence.length }) : t('tower.claims.noEvidence')}</td>
        <td><span class="ctbl__lbl">{t('tower.claims.col.waiting')}</span>
          <div>{waited == null ? '—' : t('tower.wait.days', { n: waited })}</div>
          {slow ? <span class="ctag ctag--warn">{t('tower.claims.slow')}</span> : null}
        </td>
        <td>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" aria-expanded={open} onClick={() => actions.open(open ? null : row.parcelId)}>
            {open ? t('common.close') : t('tower.claims.decide')}
          </button>
        </td>
      </tr>
      {open ? (
        <tr class="is-open ctbl__editor">
          <td colSpan={5}>
            {/* The evidence FIRST, above the form: look, then decide. */}
            <ClaimEvidence refs={row.evidence ?? []} state={state} actions={actions} claim={{ parcelId: row.parcelId }} />
            <ClaimForm
              id={row.parcelId}
              cap={row}
              body={t('tower.claims.decideBody', { max: amount(row.awardCap, row.currency) })}
              busy={state.busyId === row.parcelId}
              state={state}
              actions={actions}
              onDecide={(decision, award, note) => actions.resolveClaim(row.parcelId, decision, award, note)}
            />
          </td>
        </tr>
      ) : null}
    </>
  );
}

/** FP3b — one freight claim: what the sender says, what the driver recorded, and what it is covered for. */
function FreightClaimRowView({ row, now, state, actions }: { row: FreightClaimRow; now: number; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const open = state.openId === row.freightId;
  const waited = daysWaiting(row.raisedAt, now);
  const slow = waited != null && waited >= CLAIM_SLOW_DAYS;
  const kind = row.kind === 'damaged' ? t('tower.claims.freightDamaged') : row.kind === 'short' ? t('tower.claims.freightShort') : t('tower.claims.freightNotReceived');
  return (
    <>
      <tr class={open ? 'is-open' : undefined}>
        <td>
          <div class="ctbl__strong">
            {row.code} · {row.description}
          </div>
          <div class="ctbl__sub">
            <span class="ctag ctag--warn">{kind}</span> {row.reason}
          </div>
          <div class="ctbl__sub">
            {t('tower.claims.freightParties', { sender: row.senderName, carrier: row.carrierName ?? '—', dest: row.destLabel })}
            {row.receiverName ? ` · ${t('tower.claims.freightReceivedBy', { name: row.receiverName })}` : ''}
            {row.attempts ? ` · ${t('tower.claims.freightAttempts', { n: row.attempts })}` : ''}
          </div>
        </td>
        <td class="ctbl__sub"><span class="ctbl__lbl">{t('tower.claims.col.cover')}</span>
          {freightCoverLine(row, t)}
          {/* FP8 — the other side of an award: the carrier bears it up to the haul's price. Said before deciding. */}
          {carrierBearsLine(row, t) ? <div>{carrierBearsLine(row, t)}</div> : null}
          {/* CL1 — which party owns this loss, and why. An award decided without it is decided blind. */}
          {row.standingWhy ? <div class="ctbl__sub">{row.standingWhy}</div> : null}
        </td>
        <td class="ctbl__mono"><span class="ctbl__lbl">{t('tower.claims.col.evidence')}</span>{row.evidence.length ? t('tower.claims.nPhotos', { n: row.evidence.length }) : t('tower.claims.noEvidence')}</td>
        <td><span class="ctbl__lbl">{t('tower.claims.col.waiting')}</span>
          <div>{waited == null ? '—' : t('tower.wait.days', { n: waited })}</div>
          {slow ? <span class="ctag ctag--warn">{t('tower.claims.slow')}</span> : null}
        </td>
        <td>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" aria-expanded={open} onClick={() => actions.open(open ? null : row.freightId)}>
            {open ? t('common.close') : t('tower.claims.decide')}
          </button>
        </td>
      </tr>
      {open ? (
        <tr class="is-open ctbl__editor">
          <td colSpan={5}>
            <ClaimEvidence refs={row.evidence ?? []} state={state} actions={actions} claim={{ freightId: row.freightId }} />
            <ClaimForm
              id={row.code}
              cap={row}
              body={row.coverable ? t('tower.claims.decideBody', { max: amount(row.awardCap, row.currency) }) : t('tower.claims.freightDecideBodyNoBooks')}
              busy={state.busyId === row.freightId}
              state={state}
              actions={actions}
              onDecide={(decision, award, note) => actions.resolveFreightClaim(row.freightId, decision, award, note)}
            />
          </td>
        </tr>
      ) : null}
    </>
  );
}

/**
 * The decision. Three endings, and every one of them carries a reason — including the rejection, because
 * the claimant is shown it and a person whose goods arrived broken is owed an explanation even when they
 * are not owed money.
 */
function ClaimForm({
  id,
  cap,
  body,
  busy,
  actions,
  state,
  onDecide,
}: {
  id: string;
  cap: ClaimCap;
  body: string;
  busy: boolean;
  state: TowerState;
  actions: TowerActions;
  onDecide: (decision: ClaimDecision, award: number | undefined, note: string) => void;
}) {
  const t = useT();
  const [award, setAward] = useState('');
  const [note, setNote] = useState('');

  const decide = (decision: ClaimDecision) => {
    const blocker = claimBlocker(decision, award, note, cap, t);
    if (blocker) {
      actions.showQueueError(blocker);
      return;
    }
    onDecide(decision, decision === 'rejected' || !award.trim() ? undefined : Number(award), note);
  };

  return (
    <div class="twr-knobs">
      <p class="twr-clear__t">{t('tower.claims.decideTitle', { parcel: id })}</p>
      <p class="twr-clear__b">{body}</p>

      <div class="twr-knobs__row">
        <div class="twr-knob">
          <label class="cfield">
            <span class="cfield__label">{t('tower.claims.award', { currency: cap.currency ? ` (${cap.currency})` : '' })}</span>
            <input class="cinput" inputMode="decimal" value={award} onInput={(e) => setAward((e.target as HTMLInputElement).value)} />
            <span class="chint">{t('tower.claims.awardHint')}</span>
          </label>
        </div>
        <div class="twr-knob">
          <label class="cfield">
            <span class="cfield__label">{t('tower.claims.reason')}</span>
            <textarea class="ctextarea" value={note} maxLength={400} onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)} />
            <span class="chint">{t('tower.claims.reasonHint')}</span>
          </label>
        </div>
      </div>

      {state.queueError ? <p class="cerr"><Abbreviated text={state.queueError} /></p> : null}

      <div class="twr-clear__act">
        <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => decide('upheld')}>
          {t('tower.claims.uphold')}
        </button>
        <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => decide('partly_upheld')}>
          {t('tower.claims.partly')}
        </button>
        <button type="button" class="cbtn cbtn--danger" disabled={busy} onClick={() => decide('rejected')}>
          {t('tower.claims.reject')}
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ disposal -- */

/**
 * Parcels nobody claimed and nobody is paying to recover.
 *
 * A QUEUE and not a status, because what happens to them is decided by the law of the sister's
 * jurisdiction rather than by this system. Modelling a disposal rule we do not know would be worse than
 * showing an operator the list and letting them apply the one they do — so the screen stops at "here they
 * are, and here is what closing one costs", and a person decides.
 */
export function DisposalScreen({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const rows = state.disposal;
  // 2026-12-17 (q4 2) — the row a staff notice named (`?go=disposal&box=<parcel>`): marked "This one" and brought into sight, on
  // whichever page it stands (searched for when it is past the first).
  const sought = useSoughtBoxes();
  const lead = leadOf(sought, rows ?? []);
  const leadAt = lead && rows ? rows.findIndex((r) => r.parcelId === lead) : -1;

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.disposal.title')}</h1>
        <p class="cons__lede">{t('tower.disposal.lede')}</p>
      </header>

      <p class="cons__caveat">
        <Icon name="box" size={18} />
        <span>
          <b>{t('tower.disposal.caveatLead')}</b> {t('tower.disposal.caveat')}
        </span>
      </p>

      <QueuePanel
        count={rows?.length ?? null}
        countLabel={t('tower.disposal.count', { n: rows?.length ?? 0 })}
        state={state}
        actions={actions}
        emptyTitle={t('tower.disposal.emptyTitle')}
        emptyBody={t('tower.disposal.emptyBody')}
      >
        {rows?.length ? (
          <Listing rows={rows} words={(row) => [row.parcelId, row.shopName, row.agentDid]} asked={leadAt >= LISTING_PAGE ? lead : null}>
            {(shown) => (
          <table class="ctbl ctbl--stack">
            <thead>
              <tr>
                <th>{t('tower.disposal.col.parcel')}</th>
                <th>{t('tower.disposal.col.where')}</th>
                <th class="ctbl__num">{t('tower.disposal.col.worth')}</th>
                <th class="ctbl__num">{t('tower.disposal.col.owed')}</th>
                <th>{t('tower.disposal.col.held')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <DisposalRowView key={row.parcelId} row={row} state={state} actions={actions} sought={isSought(sought, row.parcelId) ? sought : null} lead={row.parcelId === lead} />
              ))}
            </tbody>
          </table>
            )}
          </Listing>
        ) : null}
      </QueuePanel>
    </>
  );
}

function DisposalRowView({ row, state, actions, sought = null, lead = false }: { row: DisposalRow; state: TowerState; actions: TowerActions; sought?: SoughtBoxes | null; lead?: boolean }) {
  const t = useT();
  const open = state.openId === row.parcelId;
  const long = row.heldDays >= DISPOSAL_LONG_DAYS;

  return (
    <>
      <tr id={boxRowId(row.parcelId)} tabIndex={-1} class={[open ? 'is-open' : '', sought ? 'is-sought' : ''].filter(Boolean).join(' ') || undefined} aria-current={sought ? 'true' : undefined}>
        <td class="ctbl__strong">
          {row.parcelId}
          {/* 2026-12-17 (q4 2) — the one a staff notice named: said in words beside the outline. */}
          {sought ? <div><SoughtMark parcelId={row.parcelId} sought={sought} lead={lead} inConsole /></div> : null}
          {/* 2026-12-14 — why it is here, in words: given up by its receiver, or no answer from them (never "given up"). */}
          {row.why ? <div><span class="ctag ctag--info">{t(row.why === 'no_answer' ? 'tower.disposal.why.no_answer' : 'tower.disposal.why.given_up')}</span></div> : null}
          {/* 2026-12-15 — kept on its shelf by an earlier close with no rule in force; back now that its country's rule is known. */}
          {row.kept ? <div><span class="ctag ctag--quiet">{t('tower.disposal.keptTag')}</span></div> : null}
          {/* 2026-12-16 — closed, and its box on its way to the hub or kept there (E8): where it is, in words. */}
          {row.box ? <div><span class="ctag ctag--info">{t('tower.disposal.box.tag')}</span></div> : null}
          {/* 2026-12-16 — a week at its shop with no driver for its hub (the staff notice): said in words, as what to do. */}
          {row.box?.waitingLong ? <div><span class="ctag ctag--warn">{boxWaitingLong(row, t)}</span></div> : null}
          {/* Its country's rule for goods nobody collects (E8), or that there is none yet, said before Close is opened. */}
          {row.country ? (
            <div class="ctbl__sub">
              {row.rule
                ? t('tower.disposal.ruleLine', { country: countryNameOf(row.country, state.catalogue), days: row.rule.keptDays, date: row.closableFrom ? stampDay(row.closableFrom) : '—' })
                : t('tower.disposal.noRule', { country: countryNameOf(row.country, state.catalogue) })}
            </div>
          ) : null}
        </td>
        {/* A NAME, not the DID this column used to print — the operator reads it to know whose shelf this is
            and who is owed. Where the server cannot name one, it says so rather than showing the key. */}
        <td class="ctbl__strong"><span class="ctbl__lbl">{t('tower.disposal.col.where')}</span>{row.box ? boxWhere(row, t) : row.shopName ?? t('tower.disposal.unknownShop')}</td>
        <td class="ctbl__num"><span class="ctbl__lbl">{t('tower.disposal.col.worth')}</span>{row.declaredValue != null ? amount(row.declaredValue, row.valueCurrency ?? row.currency) : '—'}</td>
        <td class="ctbl__num ctbl__strong"><span class="ctbl__lbl">{t('tower.disposal.col.owed')}</span>{amount(row.owedToShop, row.currency)}</td>
        <td><span class="ctbl__lbl">{t('tower.disposal.col.held')}</span>
          <div>{t('tower.wait.days', { n: row.heldDays })}</div>
          {long ? <span class="ctag ctag--warn">{t('tower.disposal.longHeld')}</span> : null}
        </td>
        <td>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" aria-expanded={open} onClick={() => actions.open(open ? null : row.parcelId)}>
            {open ? t('common.close') : row.box ? t('tower.disposal.record') : t('tower.disposal.close')}
          </button>
        </td>
      </tr>
      {open ? (
        <tr class="is-open ctbl__editor">
          <td colSpan={6}>
            {row.box ? <RecordDoneForm row={row} state={state} actions={actions} /> : <DisposalForm row={row} state={state} actions={actions} />}
          </td>
        </tr>
      ) : null}
    </>
  );
}

/**
 * 2026-12-16 — a closed box waiting too long: a week at its shop with no driver for its hub (days since it was closed, and what to
 * do), or two days with its driver and not at its hub (days since the shop handed it over, and with whom).
 */
export function boxWaitingLong(row: DisposalRow, t: Translate, now: number = Date.now()): string {
  const box = row.box!;
  if (box.where === 'driver') {
    const days = Math.max(0, Math.floor((now - Date.parse(box.since)) / 86_400_000));
    return t('tower.disposal.box.driverLong', { days, driver: box.driverName ?? t('tower.disposal.box.aDriver'), hub: box.hubName });
  }
  const days = Math.max(0, Math.floor((now - Date.parse(box.closedAt)) / 86_400_000));
  return t('tower.disposal.box.noDriver', { days, hub: box.hubName });
}

/** 2026-12-16 — where a closed box is now (E8): at its shop, with the driver the shop handed it to, or kept at its hub. */
export function boxWhere(row: DisposalRow, t: Translate): string {
  const box = row.box!;
  if (box.where === 'hub') return t('tower.disposal.box.atHub', { hub: box.hubName, date: stampDay(box.since) });
  if (box.where === 'driver') return t('tower.disposal.box.withDriver', { driver: box.driverName ?? t('tower.disposal.box.aDriver'), hub: box.hubName });
  return t('tower.disposal.box.atShop', { shop: row.shopName ?? t('tower.disposal.unknownShop'), hub: box.hubName });
}

/**
 * 2026-12-16 — RECORD WHAT WAS DONE WITH A CLOSED BOX KEPT AT ITS HUB (E8): what the rule says, as it stood when it was closed; staff
 * press once it is done, and who and when are kept with the parcel. Before the hub has it, said so and not offered.
 */
function RecordDoneForm({ row, state, actions }: { row: DisposalRow; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const [note, setNote] = useState('');
  const busy = state.busyId === row.parcelId;
  const box = row.box!;
  const atHub = box.where === 'hub';
  const afterKey = (AFTER_LABEL as Record<string, MessageKey | undefined>)[box.after];
  const country = row.country ? countryNameOf(row.country, state.catalogue) : '';
  return (
    <div class="twr-clear">
      <p class="twr-clear__t">{t('tower.disposal.recordTitle', { parcel: row.parcelId })}</p>
      <p class="twr-clear__b">{boxWhere(row, t)}</p>
      {afterKey ? <p class="twr-clear__b">{t('tower.disposal.recordBody', { country, after: t(afterKey) })}</p> : null}
      {!atHub ? <p class="chint">{t('tower.disposal.notAtHub')}</p> : null}
      <label class="cfield">
        <span class="cfield__label">{t('tower.disposal.recordNote')}</span>
        <textarea class="ctextarea" value={note} maxLength={300} onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)} />
        <span class="chint">{t('tower.disposal.recordNoteHint')}</span>
      </label>
      {state.queueError ? <p class="cerr"><Abbreviated text={state.queueError} /></p> : null}
      <div class="twr-clear__act">
        <button type="button" class="cbtn cbtn--primary" disabled={busy || !atHub} onClick={() => void actions.recordDisposed(row.parcelId, note)}>
          {t('tower.disposal.recordConfirm')}
        </button>
        <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => actions.open(null)}>
          {t('tower.disposal.keep')}
        </button>
      </div>
    </div>
  );
}

function DisposalForm({ row, state, actions }: { row: DisposalRow; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const [reason, setReason] = useState('');
  const busy = state.busyId === row.parcelId;
  // 2026-12-15 — under its country's rule it is closed once its days after notice are over; with no rule, the box is kept.
  const notYet = disposalNotYet(row);
  const country = row.country ? countryNameOf(row.country, state.catalogue) : '';
  const rule = row.rule as UnclaimedGoodsRule | undefined;

  return (
    <div class="twr-clear">
      <p class="twr-clear__t">{t('tower.disposal.closeTitle', { parcel: row.parcelId })}</p>
      <p class="twr-clear__b">
        {row.country && !rule
          ? t('tower.disposal.closeBodyKept', { amount: amount(row.owedToShop, row.currency), country })
          : t('tower.disposal.closeBody', { amount: amount(row.owedToShop, row.currency) })}
      </p>
      {rule && AFTER_LABEL[rule.after] && SHOP_DOES_LABEL[rule.shopDoes] ? (
        <p class="twr-clear__b">{t('tower.disposal.closeRule', { shopDoes: t(SHOP_DOES_LABEL[rule.shopDoes]), country, after: t(AFTER_LABEL[rule.after]) })}</p>
      ) : null}
      {notYet && row.closableFrom ? <p class="chint">{t('tower.disposal.notYet', { date: stampDay(row.closableFrom) })}</p> : null}

      <label class="cfield">
        <span class="cfield__label">{t('tower.disposal.reason')}</span>
        <textarea class="ctextarea" value={reason} maxLength={300} placeholder={t('tower.disposal.reasonPlaceholder')} onInput={(e) => setReason((e.target as HTMLTextAreaElement).value)} />
        <span class="chint">{t('tower.disposal.reasonHint')}</span>
      </label>

      {state.queueError ? <p class="cerr"><Abbreviated text={state.queueError} /></p> : null}

      <div class="twr-clear__act">
        <button
          type="button"
          class="cbtn cbtn--danger"
          disabled={busy || !reason.trim() || notYet}
          onClick={() => void actions.closeDisposal(row.parcelId, reason)}
        >
          {t('tower.disposal.confirm')}
        </button>
        <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => actions.open(null)}>
          {t('tower.disposal.keep')}
        </button>
        {!reason.trim() ? <span class="chint">{t('tower.disposal.needReason')}</span> : null}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- approvals -- */

/** Shops waiting to be let onto the network — the KYC queue, where the network decides who carries for it. */
export function ApprovalsScreen({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const rows = state.approvals;
  // 2026-11-30 — what is typed in a row (a reason, a date) is kept while the row is off the page, so the queue can be searched and paged.
  const kept = useKeptStore();
  // 2026-12-17 (round 4) — a fleet asked for from a fleet office's line under Declarations missing: its row under Fleets, in view and marked.
  const [shownFleet, setShownFleet] = useState<{ did: string; at: number } | null>(null);
  const fleetListed = (did: string) => (state.fleets ?? []).some((f) => f.did === did);

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.approvals.title')}</h1>
        <p class="cons__lede">{t('tower.approvals.lede')}</p>
      </header>

      <QueuePanel
        count={rows?.length ?? null}
        countLabel={t('tower.approvals.count', { n: rows?.length ?? 0 })}
        state={state}
        actions={actions}
        emptyTitle={t('tower.approvals.emptyTitle')}
        emptyBody={t('tower.approvals.emptyBody')}
      >
        {rows?.length ? (
          <Listing rows={rows} words={(row) => [row.shopName, row.zone, row.did]}>
            {(shown) => (
          <table class="ctbl ctbl--stack">
            <thead>
              <tr>
                <th>{t('tower.approvals.col.shop')}</th>
                <th class="ctbl__num">{t('tower.approvals.col.shelf')}</th>
                <th>{t('tower.approvals.col.kit')}</th>
                <th>{t('tower.approvals.col.docs')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <ApprovalRowView key={row.did} row={row} state={state} actions={actions} kept={kept} />
              ))}
            </tbody>
          </table>
            )}
          </Listing>
        ) : null}
      </QueuePanel>

      {/* 2026-12-26 — a carrier that asked to sell trips where we only match: its record opens, where two of us give the permission. */}
      <CarriersFold rows={state.carriers ?? null} onOpen={actions.openCompany} waiting />

      <DriverApplicationsPanel state={state} actions={actions} />

      {/* 2026-12-16 — let in before their country asked a criminal record, asked it now: nobody stopped, each asked or checked. */}
      <MissingDeclarationsPanel client={actions.client?.() ?? null} fleetListed={fleetListed} onShowFleet={(did) => setShownFleet({ did, at: Date.now() })} />

      <HubApplicationsPanel state={state} actions={actions} />

      <AddressChangesPanel state={state} actions={actions} />

      <ShopHoursWatchPanel state={state} />

      {/* 2026-12-31 — a photo and a name of a new seller, before they stand on our own page; and whatever somebody told us of. */}
      <ThingsPanel state={state} actions={actions} />

      <SellerIdsPanel state={state} actions={actions} />

      <RiderIdsPanel state={state} actions={actions} />

      <BadgePhotosPanel state={state} actions={actions} />

      <FleetsPanel state={state} actions={actions} shown={shownFleet} />

      <StalledPanel rows={state.stalled} />

      {/* 2026-12-25 — where sign-ups stop: each step of the front page's sign-up, counted. Folded; read when it opens. */}
      <SignupStepsFold client={actions.client?.() ?? null} />
    </>
  );
}

/**
 * HEAVY-REGISTRY DRIVERS WAITING TO BE VETTED — the queue that had no screen.
 *
 * `GET fleet/drivers/kyc-queue` has existed on the server the whole time and nothing in any console read
 * it, so a driver who uploaded an ID and a licence copy sat in KYC_PENDING with nobody able to look: the
 * documents were submitted, the decision route was live, and there was no surface between them. The
 * sandbox had one waiting since the 9th of August.
 *
 * It belongs on this screen because this is the screen about people joining, and it is a real queue —
 * somebody is waiting on US — so it sits above the chase list rather than below it.
 *
 * THE DOCUMENTS ARE THE POINT. A vetting decision taken without looking at the licence is a rubber stamp,
 * and the one thing it guards is whether this person may legally drive.
 */
function DriverApplicationsPanel({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const rows = state.driverApplications;
  const kept = useKeptStore();

  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.drivers.title')}</span>
        {/* Null is "not read yet" and must never render as a zero. */}
        {rows === null ? null : <span class="ctbl__sub">{t('tower.drivers.count', { n: rows.length })}</span>}
      </div>
      <p class="cons__lede">{t('tower.drivers.lede')}</p>
      {rows === null ? (
        <p class="cons__empty">{t('tower.drivers.loading')}</p>
      ) : rows.length === 0 ? (
        <p class="cons__empty">{t('tower.drivers.none')}</p>
      ) : (
        <Listing rows={rows} words={(row) => [row.displayName, row.registry, row.jurisdiction, row.licence?.number, row.courierAsk?.plate, row.did]}>
          {(shown) => (
        <table class="ctbl ctbl--stack">
          <thead>
            <tr>
              <th>{t('tower.drivers.col.driver')}</th>
              <th>{t('tower.drivers.col.licence')}</th>
              <th>{t('tower.drivers.col.papers')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <DriverApplicationRow key={row.did} row={row} state={state} actions={actions} kept={kept} />
            ))}
          </tbody>
        </table>
          )}
        </Listing>
      )}
    </section>
  );
}

export function DriverApplicationRow({ row, state, actions, kept }: { row: DriverApplication; state: TowerState; actions: TowerActions; kept: Kept }) {
  const t = useT();
  const busy = state.busyId === row.did;
  const [why, setWhy] = useKept<string | null>(kept, `why:${row.did}`, null);
  /*
   * THE RECORD CHECK, TICKED BY THE PERSON WHO DID IT.
   *
   * A fleet asserts this when it registers its own driver, so a fleet applicant arrives with it already
   * true. NOBODY asserts it for a courier who registered themselves — and approval is blocked without it,
   * which left the independent path permanently closed with no control anywhere to open it. It is not
   * something the applicant may tick: a self-declared clear record is not a check.
   */
  const [cleared, setCleared] = useKept(kept, `cleared:${row.did}`, false);
  const needsRecord = needsRecordTick(row);
  const refs = applicationPapers(row);
  const ask = row.courierAsk;

  return (
    <>
      <tr>
        <td>
          <div class="ctbl__strong">{row.displayName}</div>
          <div class="ctbl__sub">
            {row.registry} · {row.jurisdiction ?? '—'}
            {row.criminalRecordClear || ask || row.recordAsked === false ? '' : ` · ${t('tower.drivers.recordNotClear')}`}
          </div>
          {/* AN ASK, NOT A SIGN-UP: somebody a fleet's office once vetted, now asking to be contracted directly. */}
          {ask ? <div class="ctbl__sub">{t('tower.drivers.asks', { vehicle: ask.vehicleClass, plate: ask.plate, country: countryNameOf(ask.country, state.catalogue) })}</div> : null}
        </td>
        <td class="ctbl__sub"><span class="ctbl__lbl">{t('tower.drivers.col.licence')}</span>
          <div class="ctbl__mono">{row.licence?.number ?? '—'}</div>
          <div>{row.licence?.expiresAt ? row.licence.expiresAt.slice(0, 10) : t('tower.papers.noDate')}</div>
        </td>
        <td class="ctbl__sub"><span class="ctbl__lbl">{t('tower.drivers.col.papers')}</span>{ask ? t('tower.drivers.sent', { date: ask.askedAt.slice(0, 10) }) : row.kyc?.submittedAt ? t('tower.drivers.sent', { date: row.kyc.submittedAt.slice(0, 10) }) : t('tower.drivers.noPapers')}</td>
        <td>
          {needsRecord ? (
            <label class="cfield cfield--check">
              <input type="checkbox" checked={cleared} onChange={(e) => setCleared((e.target as HTMLInputElement).checked)} />
              <span>{t('tower.drivers.recordCleared')}</span>
            </label>
          ) : null}
          <span class="twr-clear__act">
            <button
              type="button"
              class="cbtn cbtn--primary cbtn--sm"
              disabled={busy || (needsRecord && !cleared)}
              onClick={() => void actions.decideDriver(row.did, true, undefined, cleared, Boolean(ask))}
            >
              {t('tower.approvals.approve')}
            </button>
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} aria-expanded={why != null} onClick={() => setWhy(why == null ? '' : null)}>
              {t('tower.approvals.refuse')}
            </button>
          </span>
        </td>
      </tr>
      <tr class="ctbl__editor">
        <td colSpan={4}>
          {/* The papers themselves, open on the row rather than behind a tap: this decision should not be
              possible to take without having looked, and a click to reveal is a click people skip. */}
          <DocumentStrip refs={refs} state={state} actions={actions} load={throughDoor(actions, (api, id, v) => api.driverPaperBlob(row.did, id, v))} emptyKey="tower.drivers.nothingToSee" titleKey="tower.drivers.whatTheySent" />
          {why != null ? (
            <>
              <label class="cfield">
                <span class="cfield__label">{t('tower.drivers.whyLabel')}</span>
                <textarea class="ctextarea" rows={2} value={why} disabled={busy} onInput={(e) => setWhy((e.target as HTMLTextAreaElement).value)} />
              </label>
              <span class="twr-clear__act">
                <button
                  type="button"
                  class="cbtn cbtn--danger cbtn--sm"
                  disabled={busy || !why.trim()}
                  onClick={() => {
                    void actions.decideDriver(row.did, false, why.trim(), undefined, Boolean(ask));
                    setWhy(null);
                  }}
                >
                  {t('tower.approvals.refuseConfirm')}
                </button>
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => setWhy(null)}>
                  {t('common.close')}
                </button>
              </span>
            </>
          ) : null}
        </td>
      </tr>
    </>
  );
}

/**
 * HUBS WAITING TO BE VETTED (the ISO 28000 check: "hubs are not vetted at all"). A hub that signed itself up sorts nothing
 * and is routed nothing until one of us has looked at its papers — the licence, the ID of the person who answers for it,
 * the premises — which are open on the row, as a driver's licence is above: a decision without looking is a rubber stamp.
 */
/**
 * Round 39 — A LIGHT COURIER'S ID, TO BE SEEN (the user: "Ride at once, smaller cap"). They ride already; until one of us
 * has seen a photo of their ID, how many they may carry at once stays at the start. Seen: it grows from now. Not: the
 * reason is what they are shown, and they send another.
 */
function RiderIdsPanel({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const rows = state.riderIds;
  const kept = useKeptStore();
  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.riderIds.title')}</span>
        {rows === null ? null : <span class="ctbl__sub">{t('tower.riderIds.count', { n: rows.length })}</span>}
      </div>
      <p class="cons__lede">{t('tower.riderIds.lede')}</p>
      {rows === null ? (
        <p class="cons__empty">{t('tower.queues.loading')}</p>
      ) : rows.length === 0 ? (
        <p class="cons__empty">{t('tower.riderIds.none')}</p>
      ) : (
        <Listing rows={rows} words={(row) => [row.displayName, row.country, row.did]}>
          {(shown) => (
        <table class="ctbl ctbl--stack">
          <thead>
            <tr>
              <th>{t('tower.riderIds.col.rider')}</th>
              <th>{t('tower.riderIds.col.sent')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <RiderIdRowView key={row.did} row={row} state={state} actions={actions} kept={kept} />
            ))}
          </tbody>
        </table>
          )}
        </Listing>
      )}
    </section>
  );
}

export function RiderIdRowView({ row, state, actions, kept }: { row: RiderIdRow; state: TowerState; actions: TowerActions; kept: Kept }) {
  const t = useT();
  const busy = state.busyId === row.did;
  const [why, setWhy] = useKept<string | null>(kept, `why:${row.did}`, null);
  return (
    <>
      <tr>
        <td>
          <div class="ctbl__strong">{row.displayName}</div>
          <div class="ctbl__sub">{row.country ? countryNameOf(row.country, state.catalogue) : ''}</div>
        </td>
        <td class="ctbl__sub"><span class="ctbl__lbl">{t('tower.riderIds.col.sent')}</span>{row.idCheck.sentAt.slice(0, 10)}</td>
        <td>
          <span class="twr-clear__act">
            <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy} onClick={() => void actions.decideRiderId(row.did, true)}>
              {t('tower.riderIds.seeIt')}
            </button>
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} aria-expanded={why != null} onClick={() => setWhy(why == null ? '' : null)}>
              {t('tower.riderIds.notIt')}
            </button>
          </span>
        </td>
      </tr>
      <tr class="ctbl__editor">
        <td colSpan={3}>
          <DocumentStrip refs={[row.idCheck.photoRef]} state={state} actions={actions} load={throughDoor(actions, (api, id, v) => api.driverPaperBlob(row.did, id, v))} emptyKey="tower.riderIds.nothingToSee" titleKey="tower.riderIds.whatTheySent" />
          {why != null ? (
            <>
              <label class="cfield">
                <span class="cfield__label">{t('tower.riderIds.whyLabel')}</span>
                <textarea class="ctextarea" rows={2} value={why} disabled={busy} onInput={(e) => setWhy((e.target as HTMLTextAreaElement).value)} />
              </label>
              <span class="twr-clear__act">
                <button type="button" class="cbtn cbtn--danger cbtn--sm" disabled={busy || !why.trim()} onClick={() => void actions.decideRiderId(row.did, false, why.trim())}>
                  {t('tower.riderIds.sendBack')}
                </button>
              </span>
            </>
          ) : null}
        </td>
      </tr>
    </>
  );
}

/**
 * 2026-12-30 — THE ID OF SOMEBODY WHO SELLS IN A CHAT, LOOKED AT ONCE. Their order links take no orders until one of us has seen it.
 * The photo is deleted with the answer, yes or no, which the row says before anybody answers; a no carries the reason the seller
 * reads, and they send another. The citizen service number is said only for the country whose law keeps it out (idNumbers.ts).
 */
export function SellerIdsPanel({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const rows = state.sellerIds ?? null;
  const kept = useKeptStore();
  return (
    <section class="cons__panel" data-seller-ids>
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.sellerIds.title')}</span>
        {rows === null ? null : <span class="ctbl__sub">{t('tower.sellerIds.count', { n: rows.length })}</span>}
      </div>
      <p class="cons__lede">{t('tower.sellerIds.lede')}</p>
      {rows === null ? (
        <p class="cons__empty">{t('tower.queues.loading')}</p>
      ) : rows.length === 0 ? (
        <p class="cons__empty">{t('tower.sellerIds.none')}</p>
      ) : (
        <Listing rows={rows} words={(row) => [row.name, countryNameOf(row.country, state.catalogue), row.country, row.vendorId]}>
          {(shown) => (
        <table class="ctbl ctbl--stack">
          <thead>
            <tr>
              <th>{t('tower.sellerIds.col.seller')}</th>
              <th>{t('tower.sellerIds.col.sent')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              // A photo sent again is another photo: nothing of the one before it stays on the row.
              <SellerIdRowView key={`${row.vendorId}:${row.sentAt}`} row={row} state={state} actions={actions} kept={kept} />
            ))}
          </tbody>
        </table>
          )}
        </Listing>
      )}
    </section>
  );
}

export function SellerIdRowView({ row, state, actions, kept }: { row: SellerIdRow; state: TowerState; actions: TowerActions; kept: Kept }) {
  const t = useT();
  useFiscalAsked();
  const busy = state.busyId === row.vendorId;
  const [why, setWhy] = useKept<string | null>(kept, `why:${row.vendorId}:${row.sentAt}`, null);
  // Without a photo it is not about their ID: they are paid on the account of a seller we stopped, and may go on or are stopped too.
  const { photoRef } = row;
  const decide = (ok: boolean, ...reason: [] | [string]) => void (photoRef ? actions.decideSellerId(row.vendorId, photoRef, ok, ...reason) : actions.decideSellerAccount(row.vendorId, ok, ...reason));
  return (
    <>
      <tr>
        <td>
          <div class="ctbl__strong" dir="auto">{row.name}</div>
          <div class="ctbl__sub">{countryNameOf(row.country, state.catalogue)}</div>
        </td>
        <td class="ctbl__sub"><span class="ctbl__lbl">{t('tower.sellerIds.col.sent')}</span>{stamp(row.sentAt)}</td>
        <td>
          <span class="twr-clear__act">
            <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy} onClick={() => decide(true)}>
              {t(photoRef ? 'tower.sellerIds.yes' : 'tower.twin.ok')}
            </button>
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} aria-expanded={why != null} onClick={() => setWhy(why == null ? '' : null)}>
              {t(photoRef ? 'tower.sellerIds.no' : 'tower.seller.stop')}
            </button>
          </span>
        </td>
      </tr>
      <tr class="ctbl__editor">
        <td colSpan={3}>
          {row.twin ? <TwinNote twin={row.twin} /> : null}
          {photoRef ? (
            <>
              <DocumentStrip refs={[photoRef]} state={state} actions={actions} load={throughDoor(actions, (api) => api.sellerIdPhotoBlob(row.vendorId))} emptyKey="tower.riderIds.nothingToSee" titleKey="tower.riderIds.whatTheySent" />
              <span class="cfield__label">{t('tower.sellerIds.look')}</span>
              <ul class="chint" data-seller-look>
                <li>{t('tower.sellerIds.look.id')}</li>
                <li>{t('tower.sellerIds.look.read')}</li>
                <li>{t('tower.sellerIds.look.date')}</li>
                <li>{t('tower.sellerIds.look.theirs')}</li>
                <li data-seller-page>{t('tower.sellerIds.look.name', { page: `@${pageNameFor(row.name, row.country) || pageNameFor('seller', row.country)}` })}</li>
                {noBsnIn(row.country) ? (
                  <li data-seller-bsn>
                    <Abbreviated text={t('tower.sellerIds.look.bsn')} />
                  </li>
                ) : null}
              </ul>
              <p class="chint" data-seller-deleted>{t('tower.sellerIds.deleted')}</p>
            </>
          ) : (
            <p class="chint">{t('tower.twin.about')}</p>
          )}
          {why != null ? (
            <>
              <label class="cfield">
                <span class="cfield__label">{t(photoRef ? 'tower.sellerIds.whyLabel' : 'tower.seller.why')}</span>
                <textarea class="ctextarea" rows={2} maxLength={300} value={why} disabled={busy} onInput={(e) => setWhy((e.target as HTMLTextAreaElement).value)} />
                {photoRef ? null : <span class="chint">{t('tower.seller.whyHint')}</span>}
              </label>
              <span class="twr-clear__act">
                <button type="button" class="cbtn cbtn--danger cbtn--sm" disabled={busy || why.trim().length < (photoRef ? 1 : 3)} onClick={() => decide(false, why.trim())}>
                  {t(photoRef ? 'tower.sellerIds.sendBack' : 'tower.seller.stop')}
                </button>
              </span>
            </>
          ) : null}
        </td>
      </tr>
    </>
  );
}

/**
 * 2026-12-05 — A BADGE PHOTO, COMPARED WITH THE DRIVER'S ID BEFORE ANY COUNTER SHOWS IT (the owner: "Improve as recommended").
 * The office of the driver's fleet sent it, or a courier for themselves, with a photo of the driver's ID. Accepted only with
 * the number read off that ID, which the server holds against the one they signed up with — so a face is put on a badge only
 * beside the ID of the person the badge is. Sent back: the reason is what whoever sent it is shown. Either way the photo of
 * the ID is deleted.
 */
export function BadgePhotosPanel({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const rows = state.badgePhotos;
  const kept = useKeptStore();
  // 2026-12-07 — every driver read as stopped, on whichever list and page: words written to stop them before are forgotten, so a
  // stop and a lift made by others meanwhile never bring the form back open with them (the third review of W5).
  useEffect(() => {
    for (const row of state.badgeStopped ?? []) forgetStopWords(kept, row.did);
  }, [state.badgeStopped, kept]);
  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.badgePhotos.title')}</span>
        {rows === null ? null : <span class="ctbl__sub">{t('tower.badgePhotos.count', { n: rows.length })}</span>}
      </div>
      <p class="cons__lede">{t('tower.badgePhotos.lede')}</p>
      {rows === null ? (
        <p class="cons__empty">{t('tower.queues.loading')}</p>
      ) : rows.length === 0 ? (
        <p class="cons__empty">{t('tower.badgePhotos.none')}</p>
      ) : (
        <Listing rows={rows} words={(row) => [row.displayName, row.badgeId, row.fleetName, row.country, row.did]}>
          {(shown) => (
        <table class="ctbl ctbl--stack">
          <thead>
            <tr>
              <th>{t('tower.badgePhotos.col.driver')}</th>
              <th>{t('tower.badgePhotos.col.sent')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <BadgePhotoRowView key={row.did} row={row} state={state} actions={actions} kept={kept} />
            ))}
          </tbody>
        </table>
          )}
        </Listing>
      )}
      <BadgeDisputesList state={state} actions={actions} kept={kept} />
      <BadgeIdMissesList state={state} actions={actions} kept={kept} />
      <BadgeIdMissCountersList state={state} actions={actions} kept={kept} />
      {/* 2026-12-07 — and any shop or hub found by part of its name, to read its history after it left that list (W1). */}
      <CounterFind state={state} actions={actions} kept={kept} />
      <BadgeStoppedList state={state} actions={actions} kept={kept} />
      <BadgeTakeOff state={state} actions={actions} kept={kept} />
    </section>
  );
}

/** Where a number that was not the driver's was typed: the shop's or hub's name, SeeBuyGet staff, or a counter not named. */
function idMissPlaceKey(p: IdMissPlace): 'tower.badgePhotos.idMisses.atStaff' | 'tower.badgePhotos.idMisses.atUnknown' | null {
  if (p.staff) return 'tower.badgePhotos.idMisses.atStaff';
  return p.name ? null : 'tower.badgePhotos.idMisses.atUnknown';
}

/**
 * 2026-12-06 — ID NUMBERS AT COUNTERS THAT WERE NOT THE DRIVER'S (the owner: "fix 3 and 4", the third): three or more in a day,
 * typed at counters with no badge photo to compare. The driver and their office were told already; one of us looks into it —
 * where each was typed, and the badge photo's history beside it — and writes what was found, which goes in the history and
 * takes the driver off this list. Where, never the number, never who at the counter typed it.
 */
function BadgeIdMissesList({ state, actions, kept }: { state: TowerState; actions: TowerActions; kept: Kept }) {
  const t = useT();
  const rows = state.badgeIdMisses;
  if (!rows?.length) return null;
  return (
    <>
      <h3 class="cons__sub">{t('tower.badgePhotos.idMisses.title', { n: rows.length })}</h3>
      <p class="chint">{t('tower.badgePhotos.idMisses.lede')}</p>
      {/* Searched and paged as every list on staff's screens is, by the places too: what a reader started on a row stays. */}
      <Listing rows={rows} words={(row) => [row.displayName, row.badgeId, row.fleetName, row.country, row.did, ...row.misses.places.map((p) => p.name)]}>
        {(shown) => (
          <table class="ctbl ctbl--stack">
            <thead>
              <tr>
                <th scope="col">{t('tower.col.name')}</th>
                <th scope="col">{t('tower.col.details')}</th>
                <th scope="col">{t('tower.col.act')}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <BadgeIdMissRowView key={row.did} row={row} state={state} actions={actions} kept={kept} />
              ))}
            </tbody>
          </table>
        )}
      </Listing>
    </>
  );
}

function BadgeIdMissRowView({ row, state, actions, kept }: { row: BadgeIdMissRow; state: TowerState; actions: TowerActions; kept: Kept }) {
  const t = useT();
  const busy = state.busyId === row.did;
  // Which of the two is being done — a new code for the badge, or what was found — and the words of each, kept while the
  // row is open, so a list read again does not lose them. Two acts, two reasons: neither carries into the other.
  const [act, setAct] = useKept<'newCode' | 'seen' | null>(kept, `badge-idmiss-act:${row.did}`, null);
  const [why, setWhy] = useKept<string>(kept, `badge-idmiss-why:${row.did}`, '');
  const [newWhy, setNewWhy] = useKept<string>(kept, `badge-idmiss-newwhy:${row.did}`, '');
  const [refusal, setRefusal] = useState<SbgError | null>(null);
  const when = (iso: string) => stamp(iso);
  const choose = (next: 'newCode' | 'seen') => {
    setRefusal(null);
    setAct(act === next ? null : next);
  };
  const given = row.misses.newCode;
  return (
    <>
      <tr>
        <td>
          <span class="ctbl__lbl">{t('tower.col.name')}</span>
          <div class="ctbl__strong">{row.displayName}</div>
          <div class="ctbl__sub">{[row.badgeId, row.fleetName, row.country ? countryNameOf(row.country, state.catalogue) : ''].filter(Boolean).join(' · ')}</div>
        </td>
        <td class="ctbl__sub">
          <span class="ctbl__lbl">{t('tower.col.details')}</span>
          {t('tower.badgePhotos.idMisses.count', { count: row.misses.count, date: stampDay(row.misses.since) })}
        </td>
        <td>
          <span class="ctbl__lbl">{t('tower.col.act')}</span>
          <span class="twr-clear__act">
            {/* 2026-12-06 — the owner: "fix as recommended", the third: a badge that may be in the wrong hands stops at once. */}
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} aria-expanded={act === 'newCode'} onClick={() => choose('newCode')}>
              {t('tower.badgePhotos.idMisses.newCodeAsk')}
            </button>
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} aria-expanded={act === 'seen'} onClick={() => choose('seen')}>
              {t('tower.badgePhotos.idMisses.seenAsk')}
            </button>
          </span>
        </td>
      </tr>
      <tr class="ctbl__editor">
        <td colSpan={3}>
          <p class="chint">{t('tower.badgePhotos.idMisses.typedAt')}</p>
          <ul class="twr-checklist">
            {row.misses.places.map((p, i) => {
              const said = idMissPlaceKey(p);
              return (
                <li key={`${p.at ?? ''}:${i}`}>
                  {said ? t(said) : p.name}
                  {p.at ? <span class="ctbl__sub"> · {when(p.at)}</span> : null}
                </li>
              );
            })}
          </ul>
          {/* A new code given while this waits, said, so nobody gives it another without knowing. */}
          {given ? (
            <p class="chint">
              {given.by ? t('tower.badgePhotos.idMisses.newCodeGiven', { when: when(given.at), name: given.by }) : t('tower.badgePhotos.idMisses.newCodeGivenNoName', { when: when(given.at) })}
            </p>
          ) : null}
          {/* 2026-12-06 — the owner: "fix as recommended", the fourth: the driver, or their office, called while this waits. */}
          <BadgeCall row={row} actions={actions} plain />
          <BadgeHistory did={row.did} actions={actions} />
          {/* 2026-12-06 — the owner: "fix all as recommended", the first: a driver whose badge may be in the wrong hands is stopped. */}
          <DriverStop row={row} where="idmiss" state={state} actions={actions} kept={kept} />
          {act === 'newCode' ? (
            <>
              <label class="cfield">
                <span class="cfield__label">{t('tower.badgePhotos.idMisses.newCodeWhy')}</span>
                <textarea class="ctextarea" rows={2} value={newWhy} disabled={busy} onInput={(e) => setNewWhy((e.target as HTMLTextAreaElement).value)} />
              </label>
              <p class="chint">{t('tower.badgePhotos.idMisses.newCodeNote')}</p>
              {refusal ? (
                <p class="chint" role="alert">
                  {refusalSentence(refusal)}
                </p>
              ) : null}
              <span class="twr-clear__act">
                <button
                  type="button"
                  class="cbtn cbtn--danger cbtn--sm"
                  disabled={busy || !newWhy.trim()}
                  onClick={async () => {
                    const r = await actions.badgeNewCode(row.did, newWhy.trim());
                    setRefusal(r);
                    if (!r) {
                      setAct(null);
                      setNewWhy('');
                    }
                  }}
                >
                  {t('tower.badgePhotos.idMisses.newCodeDo')}
                </button>
              </span>
            </>
          ) : null}
          {act === 'seen' ? (
            <>
              <label class="cfield">
                <span class="cfield__label">{t('tower.badgePhotos.idMisses.seenWhy')}</span>
                <textarea class="ctextarea" rows={2} value={why} disabled={busy} onInput={(e) => setWhy((e.target as HTMLTextAreaElement).value)} />
              </label>
              <p class="chint">{t('tower.badgePhotos.idMisses.seenNote')}</p>
              {refusal ? (
                <p class="chint" role="alert">
                  {refusalSentence(refusal)}
                </p>
              ) : null}
              <span class="twr-clear__act">
                <button
                  type="button"
                  class="cbtn cbtn--primary cbtn--sm"
                  disabled={busy || !why.trim()}
                  onClick={async () => {
                    const r = await actions.badgeIdMissesSeen(row.did, why.trim());
                    setRefusal(r);
                    if (!r) {
                      setAct(null);
                      setWhy('');
                    }
                  }}
                >
                  {t('tower.badgePhotos.idMisses.seenDo')}
                </button>
              </span>
            </>
          ) : null}
        </td>
      </tr>
    </>
  );
}

/**
 * 2026-12-06 — SHOPS AND HUBS WHERE THE ID NUMBERS TYPED WERE NOT THE DRIVER'S FOR FIVE OR MORE DIFFERENT DRIVERS IN A DAY (the
 * owner: "fix as recommended", the fifth). A driver's own count tells nobody of a counter that types numbers that are not the
 * driver's for many drivers, one or two each: a counter that does not read the card, or one handing parcels to people who are
 * not the drivers. Its name, how many drivers, since when — never a number, never which drivers, never who at the counter
 * typed it. One of us looks into it and writes what was found, kept with the shop or hub, which takes it off this list; what
 * was found there before stands beside it.
 */
function BadgeIdMissCountersList({ state, actions, kept }: { state: TowerState; actions: TowerActions; kept: Kept }) {
  const t = useT();
  const rows = state.badgeIdMissCounters;
  if (!rows?.length) return null;
  return (
    <>
      <h3 class="cons__sub">{t('tower.badgePhotos.idMissCounters.title', { n: rows.length })}</h3>
      <p class="chint">{t('tower.badgePhotos.idMissCounters.lede')}</p>
      {/* Searched and paged as every list on staff's screens is, by the name and the country too: what was started on a row stays. */}
      <Listing rows={rows} words={(row) => [row.name, row.did, row.country, row.country ? countryNameOf(row.country, state.catalogue) : undefined]}>
        {(shown) => (
          <table class="ctbl ctbl--stack">
            <thead>
              <tr>
                <th scope="col">{t('tower.col.name')}</th>
                <th scope="col">{t('tower.col.details')}</th>
                <th scope="col">{t('tower.col.act')}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <BadgeIdMissCounterRowView key={row.did} row={row} state={state} actions={actions} kept={kept} />
              ))}
            </tbody>
          </table>
        )}
      </Listing>
    </>
  );
}

function BadgeIdMissCounterRowView({ row, state, actions, kept }: { row: BadgeIdMissCounterRow; state: TowerState; actions: TowerActions; kept: Kept }) {
  const t = useT();
  const busy = state.busyId === row.did;
  // What was found, kept while the row is open, so a list read again does not lose the words.
  const [open, setOpen] = useKept<boolean>(kept, `badge-idmisscounter-open:${row.did}`, false);
  const [why, setWhy] = useKept<string>(kept, `badge-idmisscounter-why:${row.did}`, '');
  const [refusal, setRefusal] = useState<SbgError | null>(null);
  const when = (iso: string) => stamp(iso);
  // Its name; with none kept, what it is. A named one says what it is on the line below, with its country.
  const name = row.name ?? t(row.kind === 'shop' ? 'tower.badgePhotos.idMissCounters.aShop' : row.kind === 'hub' ? 'tower.badgePhotos.idMissCounters.aHub' : 'tower.badgePhotos.idMissCounters.aCounter');
  const kind = row.name && row.kind ? t(row.kind === 'shop' ? 'tower.badgePhotos.idMissCounters.kindShop' : 'tower.badgePhotos.idMissCounters.kindHub') : '';
  const sub = [kind, row.country ? countryNameOf(row.country, state.catalogue) : ''].filter(Boolean).join(' · ');
  const before = row.before ?? [];
  return (
    <>
      <tr>
        <td>
          <span class="ctbl__lbl">{t('tower.col.name')}</span>
          <div class="ctbl__strong">{name}</div>
          {sub ? <div class="ctbl__sub">{sub}</div> : null}
        </td>
        <td class="ctbl__sub">
          <span class="ctbl__lbl">{t('tower.col.details')}</span>
          {t('tower.badgePhotos.idMissCounters.drivers', { count: row.drivers, date: stampDay(row.since) })}
          {/* 2026-12-06 — of how many drivers checked there that day (the owner: "fix all as recommended", the third). */}
          {row.share ? <div>{t('tower.badgePhotos.idMissCounters.share', { missed: row.share.missed, checked: row.share.checked })}</div> : null}
        </td>
        <td>
          <span class="ctbl__lbl">{t('tower.col.act')}</span>
          <span class="twr-clear__act">
            <button
              type="button"
              class="cbtn cbtn--ghost cbtn--sm"
              disabled={busy}
              aria-expanded={open}
              onClick={() => {
                setRefusal(null);
                setOpen(!open);
              }}
            >
              {t('tower.badgePhotos.idMisses.seenAsk')}
            </button>
          </span>
        </td>
      </tr>
      <tr class="ctbl__editor">
        <td colSpan={3}>
          {/* 2026-12-06 — call the shop or hub about it, as a driver's row calls the driver or their office (the owner: "fix all as
              recommended", the second). */}
          <CounterCall row={row} actions={actions} />
          {/* 2026-12-06 — every step kept with it, as a driver's row has its badge photo history (the owner: "fix all as
              recommended", the fourth). */}
          <CounterHistory did={row.did} actions={actions} />
          {/* What one of us found here before, the latest first: so the next does not start from nothing. */}
          {before.length ? (
            <ul class="twr-checklist">
              {before.map((s, i) => (
                <li key={`${s.at}:${i}`}>
                  {s.by
                    ? t('tower.badgePhotos.idMissCounters.before', { when: when(s.at), name: s.by, reason: s.reason ?? '' })
                    : t('tower.badgePhotos.idMissCounters.beforeNoName', { when: when(s.at), reason: s.reason ?? '' })}
                </li>
              ))}
            </ul>
          ) : null}
          {open ? (
            <>
              <label class="cfield">
                <span class="cfield__label">{t('tower.badgePhotos.idMisses.seenWhy')}</span>
                <textarea class="ctextarea" rows={2} value={why} disabled={busy} onInput={(e) => setWhy((e.target as HTMLTextAreaElement).value)} />
              </label>
              <p class="chint">{t('tower.badgePhotos.idMissCounters.seenNote')}</p>
              {refusal ? (
                <p class="chint" role="alert">
                  {refusalSentence(refusal)}
                </p>
              ) : null}
              <span class="twr-clear__act">
                <button
                  type="button"
                  class="cbtn cbtn--primary cbtn--sm"
                  disabled={busy || !why.trim()}
                  onClick={async () => {
                    const r = await actions.badgeIdMissCounterSeen(row.did, why.trim());
                    setRefusal(r);
                    if (!r) {
                      setOpen(false);
                      setWhy('');
                    }
                  }}
                >
                  {t('tower.badgePhotos.idMisses.seenDo')}
                </button>
              </span>
            </>
          ) : null}
        </td>
      </tr>
    </>
  );
}

/**
 * 2026-12-06 — CALL THE SHOP, OR THE HUB (the owner: "fix all as recommended", the second), on the list of shops and hubs where ID
 * numbers typed were not the drivers', as a driver's row calls the driver or their office. The number is asked when the button
 * is pressed and only while the shop or hub is on the list (a shop's mobile is looked up with a record against this member of
 * staff), then handed to the phone or computer as a call link: never printed. Held by this row alone, gone when the row goes.
 * Two presses, on purpose, as BadgeCall: a call link the person presses is dialled everywhere.
 */
function CounterCall({ row, actions }: { row: BadgeIdMissCounterRow; actions: TowerActions }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const [reach, setReach] = useState<CounterReach | null>(null);
  const [refusal, setRefusal] = useState<SbgError | null>(null);
  const ask = async () => {
    setAsking(true);
    setRefusal(null);
    const r = await actions.counterReach(row.did);
    setAsking(false);
    if (!r) return;
    if ('who' in r) setReach(r);
    else setRefusal(r);
  };
  const dial = reach?.held && reach.phone ? telOf(reach.phone) : null;
  const note = reach
    ? dial
      ? 'tower.badgePhotos.callNowNote'
      : reach.who === 'hub'
        ? 'tower.badgePhotos.idMissCounters.callNoneHub'
        : 'tower.badgePhotos.idMissCounters.callNoneShop'
    : 'tower.badgePhotos.idMissCounters.callNote';
  return (
    <>
      <span class="twr-clear__act">
        {dial ? (
          <a class="cbtn cbtn--primary cbtn--sm" href={dial}>
            <Icon name="phone" size={14} />
            {t('tower.badgePhotos.callNow')}
          </a>
        ) : (
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={asking || reach !== null} onClick={() => void ask()}>
            <Icon name="phone" size={14} />
            {t(row.kind === 'hub' ? 'tower.badgePhotos.idMissCounters.callHub' : 'tower.badgePhotos.idMissCounters.callShop')}
          </button>
        )}
      </span>
      <p class="chint">{t(note)}</p>
      {/* A computer with no app for calls opens nothing at "Call now", and says nothing: said here, on a computer only. */}
      {dial && platformOf() === 'other' ? <p class="chint">{t('tower.badgePhotos.callNowDesk')}</p> : null}
      {refusal ? (
        <p class="chint" role="alert">
          {refusalSentence(refusal)}
        </p>
      ) : null}
    </>
  );
}

function counterStepWords(s: IdMissCounterStep) {
  // A tell kept before the drivers checked there were counted says how many drivers alone.
  if (s.act === 'told') return typeof s.checked === 'number' ? 'tower.badgePhotos.idMissCounters.step.toldOf' : 'tower.badgePhotos.idMissCounters.step.told';
  if (s.act === 'called') return s.reach === 'hub' ? 'tower.badgePhotos.idMissCounters.step.calledHub' : 'tower.badgePhotos.idMissCounters.step.calledShop';
  return 'tower.badgePhotos.idMissCounters.step.seen';
}

/**
 * 2026-12-06 — A SHOP'S OR HUB'S HISTORY (the owner: "fix all as recommended", the fourth), on the list of shops and hubs where
 * ID numbers typed were not the drivers', as a driver's row has its badge photo history: when staff were told and of how many
 * drivers, who looked into it and what they found, who looked its number up to call it, newest first, as the server wrote it
 * at the time. Read each time History is opened, so it says what happened since; an answer to an older opening is dropped.
 * Staff's alone: it holds no number and no driver.
 */
function CounterHistory({ did, actions }: { did: string; actions: TowerActions }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [steps, setSteps] = useState<IdMissCounterStep[] | null>(null);
  const [asking, setAsking] = useState(false);
  const [refusal, setRefusal] = useState<SbgError | null>(null);
  const asked = useRef(0);
  const read = async () => {
    const mine = ++asked.current;
    setAsking(true);
    setRefusal(null);
    // 2026-12-07 — what an earlier opening read is not shown as now: a read that then fails would leave it beside the error.
    setSteps(null);
    const r = await actions.counterHistory(did);
    if (mine !== asked.current) return;
    setAsking(false);
    if (!r) return;
    if (Array.isArray(r)) setSteps(r);
    else setRefusal(r);
  };
  const when = (iso: string) => stamp(iso);
  const said = (s: IdMissCounterStep) => t(counterStepWords(s), { count: s.drivers, checked: s.checked ?? 0 });
  return (
    <>
      <span class="twr-clear__act">
        <button
          type="button"
          class="cbtn cbtn--ghost cbtn--sm"
          aria-expanded={open}
          onClick={() => {
            const next = !open;
            setOpen(next);
            if (next) void read();
          }}
        >
          <Icon name="clock" size={14} />
          {t('tower.badgePhotos.history')}
        </button>
      </span>
      {open ? (
        <>
          <p class="chint">{t('tower.badgePhotos.idMissCounters.historyNote')}</p>
          {/* 2026-12-08 — in the reader's words when nothing answered (W1's review). */}
          {refusal ? <ReadFailed error={refusal} /> : null}
          {steps === null ? (
            asking ? (
              <p class="cons__empty">{t('tower.queues.loading')}</p>
            ) : null
          ) : steps.length === 0 ? (
            <p class="cons__empty">{t('tower.badgePhotos.idMissCounters.historyNone')}</p>
          ) : (
            <Listing rows={steps} words={(s) => [said(s), s.by, s.reason, when(s.at)]}>
              {(shown) => (
                <table class="ctbl ctbl--stack">
                  <thead>
                    <tr>
                      <th>{t('tower.badgePhotos.col.when')}</th>
                      <th>{t('tower.badgePhotos.col.what')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((s, i) => (
                      <tr key={`${s.at}:${s.act}:${i}`}>
                        <td class="ctbl__sub">
                          <span class="ctbl__lbl">{t('tower.badgePhotos.col.when')}</span>
                          {when(s.at)}
                        </td>
                        <td>
                          <div class="ctbl__strong">{said(s)}</div>
                          {s.by ? <div class="ctbl__sub">{t('tower.badgePhotos.historyBy', { by: s.by })}</div> : null}
                          {s.reason ? <div class="ctbl__sub">{t('tower.badgePhotos.idMissCounters.historyFound', { reason: s.reason })}</div> : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Listing>
          )}
        </>
      ) : null}
    </>
  );
}

/** A page of shops and hubs found: the words and the page asked, and the country it was asked in. */
interface CounterFound {
  q: string;
  offset: number;
  picked: string | null;
  items: CounterFoundRow[];
  total: number;
}

/**
 * A READ THAT FAILED, IN THE READER'S WORDS (W1's review, 2026-12-08): the server's own sentence for a refusal, which it writes
 * in the reader's language; with no answer at all (no signal, a time-out) or the server's own failure, that the list could not
 * be read — never the browser's English ("Failed to fetch") or a lookup key.
 */
function ReadFailed({ error }: { error: SbgError }) {
  const t = useT();
  const written = error.status >= 400 && error.status < 500 && error.status !== 401 && error.status !== 426 ? error.detail?.trim() : '';
  return (
    <p class="chint" role="alert">
      {written || t('common.listFailed')}
    </p>
  );
}

/**
 * 2026-12-07 — A SHOP OR HUB FOUND BY PART OF ITS NAME (the owner: "Still many weaknesses, fix them as well", W1): what is kept
 * about the ID numbers typed at a shop or hub outlives its row on the list above, and here it is found again to read its
 * History. Asked only when "Find shops and hubs" (or Enter) is pressed, a page at a time, in the countries the reader's lists
 * show: every one whose name has each word typed, with what is kept said in a count and a date, or that nothing is. No call and
 * no "Looked into" here: both are for a shop or hub while it waits, on the list. A look, not an act.
 *
 * Its review (2026-12-08): the page found is read again by itself when the list above changes or another country is picked, so
 * a shop or hub looked into says so; that one waits on the list is said from the list drawn above, never from an older answer.
 * A page that cannot be read leaves the page shown beside why; an answer to an older ask is dropped. While it reads, it says
 * so, and the field keeps the keyboard.
 *
 * Its second review (2026-12-08): a change while a search or a page pressed is still being read is owed, never dropped — what
 * that read brings is read again once it comes, in the country picked by then, and said of the country each page was asked in.
 * A refusal answers a press, and stays until the next press or typing: a page read again by itself never takes it away. An open
 * History closes only when its row's count or day of the latest step changes, never on a page read again that changed neither.
 */
function CounterFind({ state, actions, kept }: { state: TowerState; actions: TowerActions; kept: Kept }) {
  const t = useT();
  const [name, setName] = useKept<string>(kept, 'counter-find', '');
  const [found, setFound] = useState<CounterFound | null>(null);
  const [looking, setLooking] = useState(false);
  const [refusal, setRefusal] = useState<SbgError | null>(null);
  // Which ask is the latest (an answer to an older one is dropped), whether one pressed is still unanswered, whether the list
  // above or the country changed meanwhile, and the page drawn — kept beside it, so a read that follows an answer at once reads
  // the page that answer drew, never the one before it.
  const asked = useRef(0);
  const pressed = useRef(false);
  const owed = useRef(false);
  const shown = useRef<CounterFound | null>(null);
  const draw = (page: CounterFound | null) => {
    shown.current = page;
    setFound(page);
  };
  // The page drawn, read again by itself once a change owed to it can be paid.
  const payOwed = () => {
    if (!owed.current) return;
    owed.current = false;
    const now = shown.current;
    if (now) void find(now.q, now.offset, 'again');
  };
  // 'new': a search pressed — a refusal takes away what was found before. 'page': an arrow — the page shown stays beside the
  // refusal. 'again': read again by itself — the page shown stays, a refusal changes nothing, and none it finds is taken away.
  const find = async (q: string, offset: number, how: 'new' | 'page' | 'again'): Promise<void> => {
    if (!q) return;
    if (how !== 'again') {
      if (pressed.current) return;
      pressed.current = true;
      setLooking(true);
      setRefusal(null);
    }
    const mine = ++asked.current;
    // The country these words are looked in: the one the request goes with, whatever this render last drew.
    const picked = pickedCountry();
    const r = await actions.findCounters(q, offset);
    if (mine !== asked.current) return;
    pressed.current = false;
    setLooking(false);
    if (!('items' in r)) {
      if (how === 'again') return;
      setRefusal(r);
      if (how === 'new') {
        owed.current = false;
        draw(null);
        return;
      }
      // An arrow refused: the page still shown is read again if the list above or the country changed meanwhile.
      payOwed();
      return;
    }
    // A page past the end (fewer found since the last page was read): the first page, rather than "none".
    if (!r.items.length && offset > 0) return find(q, 0, how);
    draw({ q, offset, picked, ...r });
    payOwed();
  };
  // The list above changed (one looked into, or one more told of), or another country was picked: the page shown is read again
  // — at once, or once a search or a page pressed has its answer, which is then the page shown.
  const listKey = `${state.picked ?? ''}|${(state.badgeIdMissCounters ?? []).map((c) => c.did).sort().join(',')}`;
  const lastKey = useRef(listKey);
  useEffect(() => {
    if (lastKey.current === listKey) return;
    lastKey.current = listKey;
    if (pressed.current) {
      owed.current = true;
      return;
    }
    const now = shown.current;
    if (now) void find(now.q, now.offset, 'again');
  }, [listKey]);
  return (
    <>
      <h3 class="cons__sub">{t('tower.badgePhotos.counterFind.title')}</h3>
      <p class="chint">{t('tower.badgePhotos.counterFind.lede')}</p>
      <label class="cfield">
        <span class="cfield__label">{t('tower.badgePhotos.counterFind.label')}</span>
        {/* Read-only while it reads, never disabled: a disabled field drops the keyboard, and nothing gives it back. */}
        <input
          class="cinput"
          value={name}
          autoComplete="off"
          readOnly={looking}
          aria-busy={looking}
          onInput={(e) => {
            setName((e.target as HTMLInputElement).value);
            // Other words: what was found for the last ones goes, and an answer still coming for them is dropped.
            asked.current += 1;
            pressed.current = false;
            owed.current = false;
            setLooking(false);
            draw(null);
            setRefusal(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void find(name.trim(), 0, 'new');
          }}
        />
      </label>
      <span class="twr-clear__act">
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={looking || !name.trim()} onClick={() => void find(name.trim(), 0, 'new')}>
          {t('tower.badgePhotos.counterFind.do')}
        </button>
      </span>
      {looking ? (
        <p class="cons__empty" role="status">
          {t('common.loading')}
        </p>
      ) : null}
      {refusal ? <ReadFailed error={refusal} /> : null}
      {found && !found.items.length ? (
        <p class="chint" role="status">
          {found.picked
            ? t('tower.badgePhotos.counterFind.nonePicked', { name: found.q, country: countryNameOf(found.picked, state.catalogue) })
            : t('tower.badgePhotos.counterFind.none', { name: found.q })}
        </p>
      ) : null}
      {found?.items.length ? (
        <>
          <table class="ctbl ctbl--stack">
            <thead>
              <tr>
                <th scope="col">{t('tower.col.name')}</th>
                <th scope="col">{t('tower.col.details')}</th>
              </tr>
            </thead>
            <tbody>
              {/* Keyed by what its History reads: a new count or a new latest day closes an open History, so what it read is
                  never left beside a newer count; a page read again that changed neither leaves it open (the second review). */}
              {found.items.map((row) => (
                <CounterFoundRowView key={`${row.did}:${row.steps}:${row.lastAt ?? ''}`} row={row} state={state} actions={actions} />
              ))}
            </tbody>
          </table>
          <Pager offset={found.offset} limit={LISTING_PAGE} total={found.total} busy={looking} onOffset={(o) => void find(found.q, o, 'page')} />
        </>
      ) : null}
    </>
  );
}

/**
 * One shop or hub found: its name, what it is and where; what is kept in a count and a date, or that nothing is; its History.
 * Whether it waits on the list above is said from that list as drawn now — not from the answer's `waiting`, which was true when
 * it was read — and not at all while the list is unread.
 */
function CounterFoundRowView({ row, state, actions }: { row: CounterFoundRow; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const sub = [t(row.kind === 'hub' ? 'tower.badgePhotos.idMissCounters.kindHub' : 'tower.badgePhotos.idMissCounters.kindShop'), row.country ? countryNameOf(row.country, state.catalogue) : ''].filter(Boolean).join(' · ');
  // What is kept, by the day of its latest step; with nothing kept, said as nothing and no History to open.
  const lastAt = row.steps > 0 ? row.lastAt : undefined;
  const listed = state.badgeIdMissCounters?.some((c) => c.did === row.did) ?? false;
  return (
    <>
      <tr>
        <td>
          <span class="ctbl__lbl">{t('tower.col.name')}</span>
          <div class="ctbl__strong">{row.name}</div>
          {row.formerly ? <div class="ctbl__sub">{t('shop.formerly', { name: row.formerly })}</div> : null}
          <div class="ctbl__sub">{sub}</div>
        </td>
        <td class="ctbl__sub">
          <span class="ctbl__lbl">{t('tower.col.details')}</span>
          {lastAt
            ? t('tower.badgePhotos.counterFind.steps', { count: row.steps, date: stampDay(lastAt) })
            : t('tower.badgePhotos.counterFind.nothing')}
          {listed ? <div>{t('tower.badgePhotos.counterFind.waiting')}</div> : null}
        </td>
      </tr>
      {/* Its History, read each time it is opened: the same as on the list, so a step written since is there. */}
      {lastAt ? (
        <tr class="ctbl__editor">
          <td colSpan={2}>
            <CounterHistory did={row.did} actions={actions} />
          </td>
        </tr>
      ) : null}
    </>
  );
}

/**
 * 2026-12-06 — DRIVERS ONE OF US STOPPED (the owner: "fix all as recommended", the first), the longest stopped first. The case
 * that stopped a driver may have left its own list since; here they are called, their history read, and let drive again.
 * Searched and paged as every list on staff's screens is, by why and by whom too.
 */
function BadgeStoppedList({ state, actions, kept }: { state: TowerState; actions: TowerActions; kept: Kept }) {
  const t = useT();
  const rows = state.badgeStopped;
  if (!rows?.length) return null;
  return (
    <>
      <h3 class="cons__sub">{t('tower.badgePhotos.stop.title', { n: rows.length })}</h3>
      <p class="chint">{t('tower.badgePhotos.stop.lede')}</p>
      <Listing rows={rows} words={(row) => [row.displayName, row.badgeId, row.fleetName, row.country, row.did, row.stopped.reason, row.stopped.by]}>
        {(shown) => (
          <table class="ctbl ctbl--stack">
            <thead>
              <tr>
                <th scope="col">{t('tower.col.name')}</th>
                <th scope="col">{t('tower.col.since')}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <BadgeStoppedRowView key={row.did} row={row} state={state} actions={actions} kept={kept} />
              ))}
            </tbody>
          </table>
        )}
      </Listing>
    </>
  );
}

function BadgeStoppedRowView({ row, state, actions, kept }: { row: BadgeStoppedRow; state: TowerState; actions: TowerActions; kept: Kept }) {
  const t = useT();
  return (
    <>
      <tr>
        <td>
          <span class="ctbl__lbl">{t('tower.col.name')}</span>
          <div class="ctbl__strong">{row.displayName}</div>
          <div class="ctbl__sub">{[row.badgeId, row.fleetName, row.country ? countryNameOf(row.country, state.catalogue) : ''].filter(Boolean).join(' · ')}</div>
        </td>
        <td class="ctbl__sub">
          <span class="ctbl__lbl">{t('tower.col.since')}</span>
          {t('tower.badgePhotos.stop.since', { date: stampDay(row.stopped.at) })}
        </td>
      </tr>
      <tr class="ctbl__editor">
        <td colSpan={2}>
          {/* Call, read what happened, then decide: why they may drive again is what the driver and their office are shown. */}
          <BadgeCall row={row} actions={actions} />
          <BadgeHistory did={row.did} actions={actions} />
          <DriverStop row={row} where="stopped" state={state} actions={actions} kept={kept} />
        </td>
      </tr>
    </>
  );
}

/**
 * 2026-12-06 — STOP A DRIVER, OR LET THEM DRIVE AGAIN (the owner: "fix all as recommended", the first): on a row whose case may
 * mean the badge is in the wrong hands (ID numbers that were not the driver's, "This is not me", the badge found by its number)
 * and on the list of drivers stopped. A shift under way ends at once; no shift starts and no counter hands them anything until
 * one of us lets them drive again. Each with why, which the driver and their office are shown; who did it is kept in the badge
 * photo history, staff's alone. `where` keeps one list's words apart from another's for the same driver.
 */
/** The lists a driver's stop form is on: what it types is kept apart for each. */
const DRIVER_STOP_WHERE = ['dispute', 'idmiss', 'found', 'stopped'] as const;

/**
 * 2026-12-07 — words written to stop a driver, forgotten once the driver is seen stopped — by anyone (the third review of W5). The
 * form is keyed 'stop' again after a lift, and would otherwise open with words written before a stop and a lift made by others
 * meanwhile, ready to stop the driver again for a case just cleared. Exported so it is tested.
 */
export function forgetStopWords(kept: Kept, did: string): void {
  for (const where of DRIVER_STOP_WHERE) {
    kept.delete(`driver-stop-open:${where}:stop:${did}`);
    kept.delete(`driver-stop-why:${where}:stop:${did}`);
  }
}

function DriverStop({ row, where, state, actions, kept, after }: { row: { did: string; stopped?: DriverStopShown }; where: (typeof DRIVER_STOP_WHERE)[number]; state: TowerState; actions: TowerActions; kept: Kept; after?: () => void }) {
  const t = useT();
  const stopped = row.stopped;
  const when = (iso: string) => stamp(iso);
  // The row shows a stop: its stop words go, here too — a driver found by their badge number is on no list read again.
  const stoppedAt = stopped?.at;
  useEffect(() => {
    if (stoppedAt) forgetStopWords(kept, row.did);
  }, [stoppedAt, row.did, kept]);
  return (
    <>
      {stopped ? (
        <p class="chint">
          {stopped.by
            ? t('tower.badgePhotos.stop.stoppedBy', { when: when(stopped.at), name: stopped.by, reason: stopped.reason })
            : t('tower.badgePhotos.stop.stoppedNoName', { when: when(stopped.at), reason: stopped.reason })}
        </p>
      ) : null}
      {/* Keyed by what it does, and by the stop it lifts: a stop made by somebody else meanwhile turns it into "Let them drive
          again" with empty words, so words written to stop a driver are never sent as why they may drive again; and a stop made
          again since empties it too, so words about the old one are never sent for the new one (the second review of W5). The
          server is told which stop it lifts, and refuses another. */}
      <DriverStopAct key={stopped ? `again:${stopped.at}` : 'stop'} again={Boolean(stopped)} stoppedAt={stopped?.at} did={row.did} where={where} state={state} actions={actions} kept={kept} after={after} />
    </>
  );
}

function DriverStopAct({ again, stoppedAt, did, where, state, actions, kept, after }: { again: boolean; stoppedAt?: string; did: string; where: string; state: TowerState; actions: TowerActions; kept: Kept; after?: () => void }) {
  const t = useT();
  const busy = state.busyId === did;
  // What is kept for the form, by the stop it lifts too: words kept for an older stop are not shown for a newer one.
  const mode = again ? `again:${stoppedAt ?? ''}` : 'stop';
  const [open, setOpen] = useKept<boolean>(kept, `driver-stop-open:${where}:${mode}:${did}`, false);
  const [why, setWhy] = useKept<string>(kept, `driver-stop-why:${where}:${mode}:${did}`, '');
  const [refusal, setRefusal] = useState<SbgError | null>(null);
  return (
    <>
      <span class="twr-clear__act">
        <button
          type="button"
          class="cbtn cbtn--ghost cbtn--sm"
          disabled={busy}
          aria-expanded={open}
          onClick={() => {
            setRefusal(null);
            setOpen(!open);
          }}
        >
          {t(again ? 'tower.badgePhotos.stop.againAsk' : 'tower.badgePhotos.stop.ask')}
        </button>
      </span>
      {open ? (
        <>
          <label class="cfield">
            <span class="cfield__label">{t(again ? 'tower.badgePhotos.stop.againWhy' : 'tower.badgePhotos.stop.why')}</span>
            <textarea class="ctextarea" rows={2} value={why} disabled={busy} onInput={(e) => setWhy((e.target as HTMLTextAreaElement).value)} />
          </label>
          <p class="chint">{t(again ? 'tower.badgePhotos.stop.againNote' : 'tower.badgePhotos.stop.note')}</p>
          {refusal ? (
            <p class="chint" role="alert">
              {refusalSentence(refusal)}
            </p>
          ) : null}
          <span class="twr-clear__act">
            <button
              type="button"
              class={again ? 'cbtn cbtn--primary cbtn--sm' : 'cbtn cbtn--danger cbtn--sm'}
              disabled={busy || !why.trim()}
              onClick={async () => {
                const said = why.trim();
                const r = again ? await actions.letDriverDriveAgain(did, said, stoppedAt) : await actions.stopDriver(did, said);
                setRefusal(r);
                if (r) return;
                setOpen(false);
                setWhy('');
                after?.();
              }}
            >
              {t(again ? 'tower.badgePhotos.stop.againDo' : 'tower.badgePhotos.stop.do')}
            </button>
          </span>
        </>
      ) : null}
    </>
  );
}

/**
 * 2026-12-05 — "THIS IS NOT ME" (the owner: "build in the order as recommended", the fourth of the five): drivers who said the
 * badge photo counters showed is not them. It is off every counter already; one of us looks at it — calls the driver or their
 * office — and takes it off for good or puts it back, each with the reason the driver and their office are shown.
 */
function BadgeDisputesList({ state, actions, kept }: { state: TowerState; actions: TowerActions; kept: Kept }) {
  const t = useT();
  const rows = state.badgeDisputes;
  if (!rows?.length) return null;
  return (
    <>
      <h3 class="cons__sub">{t('tower.badgePhotos.disputesTitle', { n: rows.length })}</h3>
      <p class="chint">{t('tower.badgePhotos.disputesLede')}</p>
      {/* Searched and paged as every list on staff's screens is: a reason started on a row stays while you search or turn the page. */}
      <Listing rows={rows} words={(row) => [row.displayName, row.badgeId, row.fleetName, row.country, row.did]}>
        {(shown) => (
          <table class="ctbl ctbl--stack">
            <thead>
              <tr>
                <th scope="col">{t('tower.col.name')}</th>
                <th scope="col">{t('tower.col.details')}</th>
                <th scope="col">{t('tower.col.act')}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <BadgeDisputeRowView key={row.did} row={row} state={state} actions={actions} kept={kept} />
              ))}
            </tbody>
          </table>
        )}
      </Listing>
    </>
  );
}

function BadgeDisputeRowView({ row, state, actions, kept }: { row: BadgeDisputeRow; state: TowerState; actions: TowerActions; kept: Kept }) {
  const t = useT();
  const busy = state.busyId === row.did;
  // Which of the two is being said, and why: kept while the row is open, so a list read again does not lose the words.
  const [act, setAct] = useKept<'off' | 'back' | null>(kept, `badge-dispute-act:${row.did}`, null);
  const [why, setWhy] = useKept<string>(kept, `badge-dispute-why:${row.did}`, '');
  const [refusal, setRefusal] = useState<SbgError | null>(null);
  const choose = (next: 'off' | 'back') => {
    setRefusal(null);
    setAct(act === next ? null : next);
  };
  return (
    <>
      <tr>
        <td>
          <span class="ctbl__lbl">{t('tower.col.name')}</span>
          <div class="ctbl__strong">{row.displayName}</div>
          <div class="ctbl__sub">{[row.badgeId, row.fleetName, row.country ? countryNameOf(row.country, state.catalogue) : ''].filter(Boolean).join(' · ')}</div>
        </td>
        <td class="ctbl__sub">
          <span class="ctbl__lbl">{t('tower.col.details')}</span>
          {t('tower.badgePhotos.disputedOn', { date: stampDay(row.disputed.saidAt) })}
        </td>
        <td>
          <span class="ctbl__lbl">{t('tower.col.act')}</span>
          <span class="twr-clear__act">
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} aria-expanded={act === 'back'} onClick={() => choose('back')}>
              {t('tower.badgePhotos.putBackAsk')}
            </button>
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} aria-expanded={act === 'off'} onClick={() => choose('off')}>
              {t('tower.badgePhotos.takeOffAsk')}
            </button>
          </span>
        </td>
      </tr>
      <tr class="ctbl__editor">
        <td colSpan={3}>
          <DocumentStrip refs={[row.disputed.photoRef]} state={state} actions={actions} load={throughDoor(actions, (api, id, v) => api.driverPaperBlob(row.did, id, v))} emptyKey="tower.badgePhotos.nothingToSee" titleKey="tower.badgePhotos.disputedPhoto" />
          {/* Look, call, then decide: the call is how one of us finds out whose face it is. */}
          <BadgeCall row={row} actions={actions} />
          <BadgeHistory did={row.did} actions={actions} />
          <DriverStop row={row} where="dispute" state={state} actions={actions} kept={kept} />
          {act ? (
            <>
              <label class="cfield">
                <span class="cfield__label">{t(act === 'off' ? 'tower.badgePhotos.takeOffWhy' : 'tower.badgePhotos.putBackWhy')}</span>
                <textarea class="ctextarea" rows={2} value={why} disabled={busy} onInput={(e) => setWhy((e.target as HTMLTextAreaElement).value)} />
              </label>
              <p class="chint">{t('tower.badgePhotos.reasonShown')}</p>
              {refusal ? <p class="chint" role="alert">{refusalSentence(refusal)}</p> : null}
              <span class="twr-clear__act">
                <button
                  type="button"
                  class={act === 'off' ? 'cbtn cbtn--danger cbtn--sm' : 'cbtn cbtn--primary cbtn--sm'}
                  disabled={busy || !why.trim()}
                  onClick={async () => {
                    const said = why.trim();
                    const r = act === 'off' ? await actions.takeOffBadgePhoto(row.did, said) : await actions.putBackBadgePhoto(row.did, said);
                    setRefusal(r);
                    if (!r) {
                      setAct(null);
                      setWhy('');
                    }
                  }}
                >
                  {t(act === 'off' ? 'tower.badgePhotos.takeOff' : 'tower.badgePhotos.putBackDo')}
                </button>
              </span>
            </>
          ) : null}
        </td>
      </tr>
    </>
  );
}

/**
 * 2026-12-06 — CALL THE DRIVER, OR THEIR OFFICE (the owner: "fixthe recommended weaknesses", the third of the five): a courier
 * themselves, a fleet's driver through their office, as the network contracts the fleet. The number is asked when the button is
 * pressed (for a courier the server writes the look down against this member of staff), then handed to the phone or computer
 * as a call link: never printed, as the directory's numbers never are. Held by this row alone, gone when the row goes. Two
 * presses, on purpose: a call link the person presses is dialled everywhere, where one opened after waiting on the server is
 * refused by a browser once its moment has passed, on a slow line most of all.
 *
 * 2026-12-06 — the same button on the list of ID numbers that were not the driver's (the owner: "fix as recommended", the
 * fourth), while the driver's case waits there. `plain`: nothing written there is shown to the driver, so when there is nobody to
 * call it says where else to ask, never that a reason reaches them.
 */
function BadgeCall({ row, actions, plain = false }: { row: { did: string; reach?: 'driver' | 'office' }; actions: TowerActions; plain?: boolean }) {
  const t = useT();
  const office = row.reach === 'office';
  const [asking, setAsking] = useState(false);
  const [reach, setReach] = useState<BadgeReach | null>(null);
  const [refusal, setRefusal] = useState<SbgError | null>(null);
  const ask = async () => {
    setAsking(true);
    setRefusal(null);
    const r = await actions.badgePhotoReach(row.did);
    setAsking(false);
    if (!r) return;
    if ('who' in r) setReach(r);
    else setRefusal(r);
  };
  const dial = reach?.held && reach.phone ? telOf(reach.phone) : null;
  const note = reach
    ? dial
      ? 'tower.badgePhotos.callNowNote'
      : reach.who === 'office'
        ? plain
          ? 'tower.badgePhotos.callNoneOfficePlain'
          : 'tower.badgePhotos.callNoneOffice'
        : plain
          ? 'tower.badgePhotos.callNoneDriverPlain'
          : 'tower.badgePhotos.callNoneDriver'
    : office
      ? 'tower.badgePhotos.callOfficeNote'
      : 'tower.badgePhotos.callDriverNote';
  return (
    <>
      <span class="twr-clear__act">
        {dial ? (
          <a class="cbtn cbtn--primary cbtn--sm" href={dial}>
            <Icon name="phone" size={14} />
            {t('tower.badgePhotos.callNow')}
          </a>
        ) : (
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={asking || reach !== null} onClick={() => void ask()}>
            <Icon name="phone" size={14} />
            {t(office ? 'tower.badgePhotos.callOffice' : 'tower.badgePhotos.callDriver')}
          </button>
        )}
      </span>
      <p class="chint">{t(note)}</p>
      {/* 2026-12-06 — a computer with no app for calls opens nothing at "Call now", and says nothing: said here, on a computer
          only, as a phone always has one. */}
      {dial && platformOf() === 'other' ? <p class="chint">{t('tower.badgePhotos.callNowDesk')}</p> : null}
      {refusal ? (
        <p class="chint" role="alert">
          {refusalSentence(refusal)}
        </p>
      ) : null}
    </>
  );
}

/** The words of a step in a driver's badge photo history, each named in full so every language carries it. */
const BADGE_STEP_WORDS = {
  withPapers: 'tower.badgePhotos.step.withPapers',
  accepted: 'tower.badgePhotos.step.accepted',
  sentBack: 'tower.badgePhotos.step.sentBack',
  notMe: 'tower.badgePhotos.step.notMe',
  putBack: 'tower.badgePhotos.step.putBack',
  renewedRead: 'tower.badgePhotos.step.renewedRead',
  renewedRecorded: 'tower.badgePhotos.step.renewedRecorded',
  // 2026-12-06 — ID numbers typed at counters that were not the driver's: told, and looked into (each with how many).
  idMisses: 'tower.badgePhotos.step.idMisses',
  idMissesSeen: 'tower.badgePhotos.step.idMissesSeen',
  // 2026-12-06 — the badge given a new code by one of us (the owner: "fix as recommended", the third).
  newCode: 'tower.badgePhotos.step.newCode',
  // 2026-12-06 — stopped from driving by one of us, and let drive again (the owner: "fix all as recommended", the first).
  stopped: 'tower.badgePhotos.step.stopped',
  driveAgain: 'tower.badgePhotos.step.driveAgain',
} as const;

function badgeStepWords(s: BadgePhotoStep) {
  if (s.act === 'sent') return s.who === 'office' ? 'tower.badgePhotos.step.sentOffice' : 'tower.badgePhotos.step.sentDriver';
  if (s.act === 'takenOff') return s.disputed ? 'tower.badgePhotos.step.takenOffDisputed' : 'tower.badgePhotos.step.takenOff';
  if (s.act === 'called') return s.reach === 'office' ? 'tower.badgePhotos.step.calledOffice' : 'tower.badgePhotos.step.calledDriver';
  return BADGE_STEP_WORDS[s.act];
}

/**
 * 2026-12-06 — A DRIVER'S BADGE PHOTO HISTORY (the owner: "fixthe recommended weaknesses", the fifth of the five): what was done
 * to it, when, by whom and why, newest first, as the server wrote it at the time. Read for this driver each time History is
 * opened, so it says what happened since, and held by this row alone; an answer to an older opening is dropped. Staff's alone:
 * it holds no number and no photo.
 */
function BadgeHistory({ did, actions }: { did: string; actions: TowerActions }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [steps, setSteps] = useState<BadgePhotoStep[] | null>(null);
  const [asking, setAsking] = useState(false);
  const [refusal, setRefusal] = useState<SbgError | null>(null);
  const asked = useRef(0);
  const read = async () => {
    const mine = ++asked.current;
    setAsking(true);
    setRefusal(null);
    // 2026-12-07 — what an earlier opening read is not shown as now: a read that then fails would leave it beside the error.
    setSteps(null);
    const r = await actions.badgePhotoHistory(did);
    if (mine !== asked.current) return;
    setAsking(false);
    if (!r) return;
    if (Array.isArray(r)) setSteps(r);
    else setRefusal(r);
  };
  const when = (iso: string) => stamp(iso);
  return (
    <>
      <span class="twr-clear__act">
        <button
          type="button"
          class="cbtn cbtn--ghost cbtn--sm"
          aria-expanded={open}
          onClick={() => {
            const next = !open;
            setOpen(next);
            if (next) void read();
          }}
        >
          <Icon name="clock" size={14} />
          {t('tower.badgePhotos.history')}
        </button>
      </span>
      {open ? (
        <>
          <p class="chint">{t('tower.badgePhotos.historyNote')}</p>
          {refusal ? (
            <p class="chint" role="alert">
              {refusalSentence(refusal)}
            </p>
          ) : null}
          {steps === null ? (
            asking ? (
              <p class="cons__empty">{t('tower.queues.loading')}</p>
            ) : null
          ) : steps.length === 0 ? (
            <p class="cons__empty">{t('tower.badgePhotos.historyNone')}</p>
          ) : (
            <Listing rows={steps} words={(s) => [t(badgeStepWords(s), { count: s.count ?? 0 }), s.by, s.reason, when(s.at), ...(s.where ?? []).map((p) => p.name)]}>
              {(shown) => (
                <table class="ctbl ctbl--stack">
                  <thead>
                    <tr>
                      <th>{t('tower.badgePhotos.col.when')}</th>
                      <th>{t('tower.badgePhotos.col.what')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((s, i) => (
                      <tr key={`${s.at}:${s.act}:${i}`}>
                        <td class="ctbl__sub">
                          <span class="ctbl__lbl">{t('tower.badgePhotos.col.when')}</span>
                          {when(s.at)}
                        </td>
                        <td>
                          <div class="ctbl__strong">{t(badgeStepWords(s), { count: s.count ?? 0 })}</div>
                          {s.where?.length ? (
                            <div class="ctbl__sub">
                              {t('tower.badgePhotos.historyWhere', {
                                places: s.where
                                  .map((p) => {
                                    const said = idMissPlaceKey(p);
                                    return said ? t(said) : p.name;
                                  })
                                  .join('; '),
                              })}
                            </div>
                          ) : null}
                          {s.by ? <div class="ctbl__sub">{t('tower.badgePhotos.historyBy', { by: s.by })}</div> : null}
                          {s.reason ? <div class="ctbl__sub">{t('tower.badgePhotos.historyWhy', { reason: s.reason })}</div> : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Listing>
          )}
        </>
      ) : null}
    </>
  );
}

/**
 * 2026-12-05 — TAKE A BADGE PHOTO OFF, by the driver's badge number: a counter, an office or the driver told us the face shown
 * is not right. The photo counters show now is opened beside the reason, which the driver and their office are shown; deleted,
 * counters see the name and plate only until a new photo has been compared with the driver's ID.
 */
export function BadgeTakeOff({ state, actions, kept }: { state: TowerState; actions: TowerActions; kept: Kept }) {
  const t = useT();
  const [badge, setBadge] = useKept<string>(kept, 'badge-find', '');
  const [found, setFound] = useState<BadgeFoundRow[] | null>(null);
  const [looking, setLooking] = useState(false);
  const [refusal, setRefusal] = useState<SbgError | null>(null);
  const [why, setWhy] = useKept<string>(kept, 'badge-find-why', '');
  const find = async () => {
    const typed = badge.trim();
    if (!typed) return;
    setLooking(true);
    setRefusal(null);
    const r = await actions.findBadgePhoto(typed);
    setLooking(false);
    if ('items' in r) setFound(r.items);
    else {
      setFound(null);
      setRefusal(r);
    }
  };
  const one = found?.[0];
  const busy = Boolean(one && state.busyId === one.did);
  return (
    <>
      <h3 class="cons__sub">{t('tower.badgePhotos.findTitle')}</h3>
      <p class="chint">{t('tower.badgePhotos.findLede')}</p>
      <label class="cfield">
        <span class="cfield__label">{t('tower.badgePhotos.findLabel')}</span>
        <input
          class="cinput"
          value={badge}
          autoComplete="off"
          // Read-only while it looks, never disabled: a disabled field drops the focus the Enter key was pressed in, and the
          // person is left nowhere on the page (2026-12-08).
          readOnly={looking}
          aria-busy={looking}
          onInput={(e) => {
            setBadge((e.target as HTMLInputElement).value);
            setFound(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void find();
          }}
        />
      </label>
      <span class="twr-clear__act">
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={looking || !badge.trim()} onClick={() => void find()}>
          {t('tower.badgePhotos.find')}
        </button>
      </span>
      {refusal && !one ? <p class="chint" role="alert">{refusalSentence(refusal)}</p> : null}
      {found && !one ? <p class="chint">{t('tower.badgePhotos.findNone', { badge: badge.trim() })}</p> : null}
      {one ? (
        <div class="cnote">
          <div class="ctbl__strong">{one.displayName}</div>
          <div class="ctbl__sub">{[one.badgeId, one.fleetName, one.country ? countryNameOf(one.country, state.catalogue) : ''].filter(Boolean).join(' · ')}</div>
          {one.portrait ? (
            <>
              {/* 2026-12-15 — the badge photo shown now, through the driver's own door: staff who check papers, in their country. */}
              <DocumentStrip refs={[one.portrait.photoRef]} state={state} actions={actions} load={throughDoor(actions, (api, id, v) => api.portraitBlob(one.did, id, v))} emptyKey="tower.badgePhotos.nothingToSee" titleKey="tower.badgePhotos.shownNow" />
              {one.portrait.upheld ? <p class="chint">{t('tower.badgePhotos.foundKept', { reason: one.portrait.upheld.reason })}</p> : null}
            </>
          ) : one.disputed ? (
            <p class="chint">{t('tower.badgePhotos.foundDisputed')}</p>
          ) : one.takenOff ? (
            <p class="chint">{t('tower.badgePhotos.foundTakenOff', { date: stampDay(one.takenOff.at), reason: one.takenOff.reason })}</p>
          ) : (
            <p class="chint">{t('tower.badgePhotos.foundNothing')}</p>
          )}
          {/* Keyed by the driver: another badge found opens with its own history, closed. */}
          <BadgeHistory key={one.did} did={one.did} actions={actions} />
          {/* 2026-12-18 — the driver's shifts, as the driver downloads them, for a question about their hours or an end of shift. */}
          <DriverShiftsDownload key={`shifts:${one.did}`} did={one.did} actions={actions} />
          {/* Stopped or let drive again from here too, then the badge read again: what the row says is what the server holds. */}
          <DriverStop key={`stop:${one.did}`} row={one} where="found" state={state} actions={actions} kept={kept} after={() => void find()} />
          {one.portrait ? (
            <>
              <label class="cfield">
                <span class="cfield__label">{t('tower.badgePhotos.takeOffWhy')}</span>
                <textarea class="ctextarea" rows={2} value={why} disabled={busy} onInput={(e) => setWhy((e.target as HTMLTextAreaElement).value)} />
              </label>
              <p class="chint">{t('tower.badgePhotos.reasonShown')}</p>
              {refusal ? <p class="chint" role="alert">{refusalSentence(refusal)}</p> : null}
              <span class="twr-clear__act">
                <button
                  type="button"
                  class="cbtn cbtn--danger cbtn--sm"
                  disabled={busy || !why.trim()}
                  onClick={async () => {
                    const r = await actions.takeOffBadgePhoto(one.did, why.trim());
                    setRefusal(r);
                    if (r) return;
                    setWhy('');
                    // What it came to, read again: the photo is gone, and why is what the driver and their office read.
                    void find();
                  }}
                >
                  {t('tower.badgePhotos.takeOff')}
                </button>
              </span>
            </>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

/**
 * 2026-12-18 — "DOWNLOAD SHIFTS" ON A DRIVER: every shift SeeBuyGet still keeps of theirs, as the spreadsheet file the driver downloads
 * from their own Settings (the same route, staff let through by its staff area), in the reader's language. Saved, never shown in a tab.
 */
export function DriverShiftsDownload({ did, actions }: { did: string; actions: TowerActions }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<SbgError | 'empty' | null>(null);
  const download = async () => {
    const client = actions.client();
    if (!client) return;
    setBusy(true);
    setFailed(null);
    try {
      await saveFile(async () => {
        const r = (await client.api.driverShiftsExport(did)) as { data?: unknown; error?: SbgError };
        if (r.error || typeof r.data !== 'string') {
          setFailed(r.error ?? 'empty');
          return null;
        }
        return new Blob([r.data], { type: 'text/csv;charset=utf-8' });
      }, `shifts-${did.slice(-8).replace(/[^A-Za-z0-9]/g, '')}.csv`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div style="margin-top:8px">
      <button type="button" class="cbtn cbtn--ghost cbtn--sm" data-shifts-download disabled={busy} onClick={() => void download()}>
        {t('tower.drivers.downloadShifts')}
      </button>
      <p class="chint">{t('tower.drivers.downloadShiftsHint')}</p>
      {failed ? (
        <p class="chint" role="alert">
          {t('tower.drivers.downloadShiftsFailed')} {failed === 'empty' ? '' : refusalSentence(failed)}
        </p>
      ) : null}
    </div>
  );
}

function BadgePhotoRowView({ row, state, actions, kept }: { row: BadgePhotoRow; state: TowerState; actions: TowerActions; kept: Kept }) {
  const t = useT();
  const busy = state.busyId === row.did;
  const [idNumber, setIdNumber] = useKept<string>(kept, `badge-id:${row.did}`, '');
  const [why, setWhy] = useKept<string | null>(kept, `badge-why:${row.did}`, null);
  // 2026-12-05 — the number read is a card's or passport's from another country (asked once the server took it for a BSN).
  const [foreign, setForeign] = useKept<boolean>(kept, `badge-foreign:${row.did}`, false);
  const [refusal, setRefusal] = useState<SbgError | null>(null);
  const who = row.sent.sentBy === 'office' ? t('tower.badgePhotos.byOffice', { fleet: row.fleetName ?? row.sent.senderName ?? '—' }) : t('tower.badgePhotos.byDriver');
  return (
    <>
      <tr>
        <td>
          <div class="ctbl__strong">{row.displayName}</div>
          <div class="ctbl__sub">{[row.badgeId, row.country ? countryNameOf(row.country, state.catalogue) : ''].filter(Boolean).join(' · ')}</div>
        </td>
        <td class="ctbl__sub">
          <span class="ctbl__lbl">{t('tower.badgePhotos.col.sent')}</span>
          {`${stampDay(row.sent.sentAt)} · ${who}`}
        </td>
        <td>
          <span class="twr-clear__act">
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} aria-expanded={why != null} onClick={() => setWhy(why == null ? '' : null)}>
              {t('tower.badgePhotos.notIt')}
            </button>
          </span>
        </td>
      </tr>
      <tr class="ctbl__editor">
        <td colSpan={3}>
          <DocumentStrip refs={[row.sent.photoRef, row.sent.idPhotoRef]} state={state} actions={actions} load={throughDoor(actions, (api, id, v) => api.driverPaperBlob(row.did, id, v))} emptyKey="tower.badgePhotos.nothingToSee" titleKey="tower.badgePhotos.whatWasSent" />
          {row.currentPhotoRef ? <DocumentStrip refs={[row.currentPhotoRef]} state={state} actions={actions} load={throughDoor(actions, (api, id, v) => api.driverPaperBlob(row.did, id, v))} emptyKey="tower.badgePhotos.nothingToSee" titleKey="tower.badgePhotos.shownNow" /> : null}
          <BadgeHistory did={row.did} actions={actions} />
          <label class="cfield">
            <span class="cfield__label">{t('tower.badgePhotos.idNumberLabel')}</span>
            <input class="cinput" value={idNumber} disabled={busy} autoComplete="off" onInput={(e) => setIdNumber((e.target as HTMLInputElement).value)} />
          </label>
          <p class="ctbl__sub">{t('tower.badgePhotos.idNumberHint')}</p>
          <IdNumberNote look="console" country={row.workCountry} typed={idNumber} error={refusal} foreign={foreign} onForeign={setForeign} />
          <span class="twr-clear__act">
            <button
              type="button"
              class="cbtn cbtn--primary cbtn--sm"
              disabled={busy || !idNumber.trim()}
              onClick={async () => setRefusal(await actions.decideBadgePhoto(row.did, { accepted: true, idNumber: idNumber.trim(), ...(foreign ? { foreignDocument: true } : {}) }))}
            >
              {t('tower.badgePhotos.accept')}
            </button>
          </span>
          <RenewedCard row={row} idNumber={idNumber.trim()} foreign={foreign} busy={busy} actions={actions} kept={kept} refusal={refusal} setRefusal={setRefusal} />
          {why != null ? (
            <>
              <label class="cfield">
                <span class="cfield__label">{t('tower.badgePhotos.whyLabel')}</span>
                <textarea class="ctextarea" rows={2} value={why} disabled={busy} onInput={(e) => setWhy((e.target as HTMLTextAreaElement).value)} />
              </label>
              <span class="twr-clear__act">
                <button type="button" class="cbtn cbtn--danger cbtn--sm" disabled={busy || !why.trim()} onClick={() => void actions.decideBadgePhoto(row.did, { accepted: false, reason: why.trim() })}>
                  {t('tower.badgePhotos.sendBack')}
                </button>
              </span>
            </>
          ) : null}
        </td>
      </tr>
    </>
  );
}

/**
 * 2026-12-05 — A RENEWED CARD (the owner: "build in the order as recommended", the fourth of the five): the ID in the photo is
 * the driver's, but renewed, so its number is not the one they signed up with. One member of staff reads the new number off
 * the photo; a second, different one reads it too, and the same number is recorded in place of the old one — the old card's
 * number is not kept. Then the photo is accepted with it. Nobody is shown the number another typed.
 */
function RenewedCard({
  row,
  idNumber,
  foreign,
  busy,
  actions,
  kept,
  refusal,
  setRefusal,
}: {
  row: BadgePhotoRow;
  idNumber: string;
  foreign: boolean;
  busy: boolean;
  actions: TowerActions;
  kept: Kept;
  refusal: SbgError | null;
  setRefusal: (e: SbgError | null) => void;
}) {
  const t = useT();
  const [open, setOpen] = useKept<boolean>(kept, `badge-renewed:${row.did}`, false);
  const waiting = row.renewedId;
  const send = async (step: 'read' | 'confirm') => setRefusal(await actions.readRenewedId(row.did, step, idNumber, foreign || undefined));
  const day = waiting ? stampDay(waiting.at) : '';
  // The second reading was another number: the first may be the one mistyped — this reading can take its place.
  const differs = refusal?.code === 'INVALID_INPUT' && refusal.params?.differs === true;
  if (waiting?.mine) {
    return (
      <>
        <p class="chint">{t('tower.badgePhotos.renewedMine', { date: day })}</p>
        <span class="twr-clear__act">
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy || !idNumber} onClick={() => void send('read')}>
            {t('tower.badgePhotos.renewedReadAgain')}
          </button>
        </span>
      </>
    );
  }
  if (waiting) {
    return (
      <>
        <p class="chint">{t('tower.badgePhotos.renewedTheirs', { by: waiting.by, date: day })}</p>
        <span class="twr-clear__act">
          <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy || !idNumber} onClick={() => void send('confirm')}>
            {t('tower.badgePhotos.renewedConfirm')}
          </button>
          {differs ? (
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy || !idNumber} onClick={() => void send('read')}>
              {t('tower.badgePhotos.renewedReplace')}
            </button>
          ) : null}
        </span>
      </>
    );
  }
  return (
    <>
      <span class="twr-clear__act">
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} aria-expanded={open} onClick={() => setOpen(!open)}>
          {t('tower.badgePhotos.renewedAsk')}
        </button>
      </span>
      {open ? (
        <>
          <p class="chint">{t('tower.badgePhotos.renewedLede')}</p>
          <span class="twr-clear__act">
            <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy || !idNumber} onClick={() => void send('read')}>
              {t('tower.badgePhotos.renewedRead')}
            </button>
          </span>
        </>
      ) : null}
    </>
  );
}

function HubApplicationsPanel({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const rows = state.hubApplications;
  const kept = useKeptStore();

  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.hubs.title')}</span>
        {/* Null is "not read yet" and must never render as a zero. */}
        {rows === null ? null : <span class="ctbl__sub">{t('tower.hubs.count', { n: rows.length })}</span>}
      </div>
      <p class="cons__lede">{t('tower.hubs.lede')}</p>
      {rows === null ? (
        <p class="cons__empty">{t('tower.hubs.loading')}</p>
      ) : rows.length === 0 ? (
        <p class="cons__empty">{t('tower.hubs.none')}</p>
      ) : (
        <Listing rows={rows} words={(row) => [row.name, row.country, row.address, row.mdpId, ...row.zones]}>
          {(shown) => (
        <table class="ctbl ctbl--stack">
          <thead>
            <tr>
              <th>{t('tower.hubs.col.hub')}</th>
              <th>{t('tower.hubs.col.serves')}</th>
              <th>{t('tower.hubs.col.papers')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <HubApplicationRow key={row.mdpId} row={row} state={state} actions={actions} kept={kept} />
            ))}
          </tbody>
        </table>
          )}
        </Listing>
      )}
    </section>
  );
}

export function HubApplicationRow({ row, state, actions, kept }: { row: HubApplication; state: TowerState; actions: TowerActions; kept: Kept }) {
  const t = useT();
  const busy = state.busyId === row.mdpId;
  const [why, setWhy] = useKept<string | null>(kept, `why:${row.mdpId}`, null);
  // 2026-12-09 (w6-hub round 2) — a hub that signed up from its address goes live on its exact place, as a shop: approval waits for its
  // own pin (the server refuses the same, MdpService.decidePapers), said before staff press; its pin beside its address, on the map.
  const place = hubPlaceOf(row);
  const needsPin = place.locatedBy === 'address';
  const places = twoPlacesOf(place);

  return (
    <>
      <tr>
        <td>
          <div class="ctbl__strong">{row.name}</div>
          <div class="ctbl__sub">
            {countryNameOf(row.country, state.catalogue)}
            {row.address ? ` · ${row.address}` : ''}
            {row.contactPhone ? ` · ${row.contactPhone}` : ''}
          </div>
          {/* 2026-12-09 — stopped by one of us (w-stop 2): said as the network screen says it, from the same source. */}
          {row.stoppedByStaff ? <SiteStopLine kind="hub" stopped={row.stoppedByStaff} /> : null}
          <PlacedFromAddressLine row={place} kind="hub" />
        </td>
        <td class="ctbl__sub"><span class="ctbl__lbl">{t('tower.hubs.col.serves')}</span>{row.zones.join(', ')}</td>
        <td class="ctbl__sub"><span class="ctbl__lbl">{t('tower.hubs.col.papers')}</span>{t('tower.hubs.sent', { date: row.papers.submittedAt.slice(0, 10) })}</td>
        <td>
          <span class="twr-clear__act">
            <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy || needsPin} onClick={() => void actions.decideHub(row.mdpId, true)}>
              {t('tower.approvals.approve')}
            </button>
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} aria-expanded={why != null} onClick={() => setWhy(why == null ? '' : null)}>
              {t('tower.approvals.refuse')}
            </button>
          </span>
          {needsPin ? <p class="chint">{t('tower.hubs.needsPin')}</p> : null}
        </td>
      </tr>
      <tr class="ctbl__editor">
        <td colSpan={4}>
          <DocumentStrip refs={hubPapersOf(row)} state={state} actions={actions} load={throughDoor(actions, (api, id, v) => api.hubPaperBlob(row.mdpId, id, v))} emptyKey="tower.hubs.nothingToSee" titleKey="tower.hubs.whatTheySent" />
          {places ? <TwoPlacesMap pin={places.pin} address={places.address} townOnly={places.townOnly} /> : null}
          {why != null ? (
            <>
              <label class="cfield">
                <span class="cfield__label">{t('tower.hubs.whyLabel')}</span>
                <textarea class="ctextarea" rows={2} value={why} disabled={busy} onInput={(e) => setWhy((e.target as HTMLTextAreaElement).value)} />
              </label>
              <span class="twr-clear__act">
                <button
                  type="button"
                  class="cbtn cbtn--danger cbtn--sm"
                  disabled={busy || !why.trim()}
                  onClick={() => {
                    void actions.decideHub(row.mdpId, false, why.trim());
                    setWhy(null);
                  }}
                >
                  {t('tower.approvals.refuseConfirm')}
                </button>
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => setWhy(null)}>
                  {t('common.close')}
                </button>
              </span>
            </>
          ) : null}
        </td>
      </tr>
    </>
  );
}
/**
 * 2026-12-10 (w6-hub round 3) — APPROVED SHOPS AND HUBS THAT CHANGED THEIR ADDRESS (re-checking a vetted address when it changes is
 * common practice). Each keeps working — a list to look at, never a hold: the address before, as one of us last saw it, and now; its
 * pin beside where the new address places it; "Looked at" by this person's own sign-in, kept in the place's staff history.
 */
export function AddressChangesPanel({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const rows = state.addressChanges;
  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.addressChanges.title')}</span>
        {/* Null is "not read yet" and must never render as a zero. */}
        {rows === null ? null : <span class="ctbl__sub">{t('tower.addressChanges.count', { n: rows.length })}</span>}
      </div>
      <p class="cons__lede">{t('tower.addressChanges.lede')}</p>
      {rows === null ? (
        <p class="cons__empty">{t('tower.addressChanges.loading')}</p>
      ) : rows.length === 0 ? (
        <p class="cons__empty">{t('tower.addressChanges.none')}</p>
      ) : (
        <Listing rows={rows} words={(row) => [row.name, row.country, row.from, row.to, row.id]}>
          {(shown) => (
            <table class="ctbl ctbl--stack">
              <thead>
                <tr>
                  <th>{t('tower.addressChanges.col.place')}</th>
                  <th>{t('tower.addressChanges.col.change')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => (
                  <AddressChangeRowView key={`${row.kind}:${row.id}`} row={row} state={state} actions={actions} />
                ))}
              </tbody>
            </table>
          )}
        </Listing>
      )}
    </section>
  );
}

function AddressChangeRowView({ row, state, actions }: { row: AddressChangeRow; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const busy = state.busyId === row.id;
  const places = twoPlacesOf(row);
  return (
    <>
      <tr>
        <td>
          <div class="ctbl__strong">{row.name}</div>
          <div class="ctbl__sub">
            {t(row.kind === 'hub' ? 'tower.addressChanges.kind.hub' : 'tower.addressChanges.kind.shop')} · {countryNameOf(row.country, state.catalogue)}
          </div>
          <PlacedFromAddressLine row={row} kind={row.kind} />
        </td>
        <td class="ctbl__sub">
          <span class="ctbl__lbl">{t('tower.addressChanges.col.change')}</span>
          <div>{row.from ? t('tower.addressChanges.from', { address: row.from }) : t('tower.addressChanges.fromNone')}</div>
          <div class="ctbl__strong">{t('tower.addressChanges.to', { address: row.to ?? '—' })}</div>
          <div>{t('tower.addressChanges.when', { date: row.at.slice(0, 10) })}</div>
          {/* 2026-12-10 (w6-hub round 4) — its own pin since the change, or when one of us asked for it. */}
          {row.pinnedAt ? (
            <div class="ctbl__strong">{t('tower.addressChanges.pinnedSince', { date: row.pinnedAt.slice(0, 10) })}</div>
          ) : row.pinAskedAt ? (
            <div>{t('tower.addressChanges.pinAsked', { date: row.pinAskedAt.slice(0, 10) })}</div>
          ) : null}
        </td>
        <td>
          <span class="twr-clear__act">
            <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy} onClick={() => void actions.addressSeen(row.kind, row.id)}>
              {t('tower.addressChanges.seen')}
            </button>
            {/* The place is sent the one-tap pin notice, in its own language; nothing to ask once it has dropped its own pin since. */}
            {row.pinnedAt ? null : (
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => void actions.askPin(row.kind, row.id)}>
                {t('tower.addressChanges.askPin')}
              </button>
            )}
          </span>
        </td>
      </tr>
      {places ? (
        <tr class="ctbl__editor">
          <td colSpan={3}>
            <TwoPlacesMap pin={places.pin} address={places.address} townOnly={places.townOnly} />
          </td>
        </tr>
      ) : null}
    </>
  );
}

/**
 * 2026-12-15 (E6) — A SHOP'S HOURS AND THE DAYS IT PLANNED TO BE CLOSED (the owner: "8 working hours for 5 days … it should not drop
 * below it. … plan vacation period in advance. never close automatically."). A list to read, never a hold: a shop below a shop's least
 * keeps working and was told on its bell; a closure is the shop's own to plan, short notice marked, why in its own words.
 */
export function ShopHoursWatchPanel({ state }: { state: TowerState }) {
  const t = useT();
  const rows = state.shopHoursWatch;
  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.shopHours.title')}</span>
        {/* Null is "not read yet" and must never render as a zero. */}
        {rows === null ? null : <span class="ctbl__sub">{t('tower.shopHours.count', { n: rows.length })}</span>}
      </div>
      <p class="cons__lede">{t('tower.shopHours.lede')}</p>
      {rows === null ? (
        <p class="cons__empty">{t('tower.shopHours.loading')}</p>
      ) : rows.length === 0 ? (
        <p class="cons__empty">{t('tower.shopHours.none')}</p>
      ) : (
        <Listing rows={rows} words={(row) => [row.shopName, row.country, row.did, ...row.closures.map((c) => c.reason ?? '')]}>
          {(shown) => (
            <table class="ctbl ctbl--stack">
              <thead>
                <tr>
                  <th>{t('tower.shopHours.col.shop')}</th>
                  <th>{t('tower.shopHours.col.hours')}</th>
                  <th>{t('tower.shopHours.col.closures')}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => (
                  <ShopHoursWatchRowView key={row.did} row={row} state={state} />
                ))}
              </tbody>
            </table>
          )}
        </Listing>
      )}
    </section>
  );
}

function ShopHoursWatchRowView({ row, state }: { row: ShopHoursWatchRow; state: TowerState }) {
  const t = useT();
  const day = (ymd: string) => stampDay(ymd) || ymd;
  return (
    <tr>
      <td>
        <div class="ctbl__strong">{row.shopName}</div>
        <div class="ctbl__sub">{countryNameOf(row.country, state.catalogue)}</div>
      </td>
      <td class="ctbl__sub">
        <span class="ctbl__lbl">{t('tower.shopHours.col.hours')}</span>
        {row.fullDays === undefined ? (
          <div>{t('tower.shopHours.hoursMeet')}</div>
        ) : (
          <div class="ctbl__strong">{t('tower.shopHours.hoursBelow', { has: row.fullDays, days: row.leastDays, hours: row.leastDayHours })}</div>
        )}
      </td>
      <td class="ctbl__sub">
        <span class="ctbl__lbl">{t('tower.shopHours.col.closures')}</span>
        {row.closures.length ? (
          row.closures.map((c) => (
            <div key={c.closureId}>
              <div class={c.now || c.shortNotice ? 'ctbl__strong' : undefined}>
                {t('tower.shopHours.closed', { from: day(c.from), to: day(c.to) })}
                {c.now ? ` · ${t('tower.shopHours.closedNow')}` : ''}
                {c.shortNotice ? ` · ${t('tower.shopHours.shortNotice')}` : ''}
              </div>
              <div>{t('tower.shopHours.planned', { date: day(c.plannedAt.slice(0, 10)) })}</div>
              {c.reason ? <div>{t('tower.shopHours.reason', { reason: c.reason })}</div> : null}
            </div>
          ))
        ) : (
          <div>{t('tower.shopHours.noClosure')}</div>
        )}
        {/* 2026-12-16 (E11) — its closed days this year, of the 42 a year allows: said in words, never by colour alone. */}
        {row.year ? <div class={row.year.left === 0 ? 'ctbl__strong' : undefined}>{t('tower.shopHours.year', { year: row.year.year, used: row.year.closedDays, most: row.year.most })}</div> : null}
      </td>
    </tr>
  );
}

/**
 * THE SHOPS NOBODY IS CHASING — the second half of this screen, and deliberately not a queue.
 *
 * The queue above is decisions we owe. This is people who are waiting on THEMSELVES: a shop that
 * registered and never sent its documents, or one we approved that never funded its float. They are on
 * this screen because it is the screen about shops joining, and they are below the queue, without a
 * count in the rail or a badge on the bar, because nothing here is waiting on network staff.
 *
 * Every row is a phone call, so every row carries what that call is about: how long they have been
 * stuck, why, and exactly which documents are missing.
 */
function StalledPanel({ rows }: { rows: StalledRow[] | null }) {
  const t = useT();
  const now = Date.now();

  return (
    <section class="cons__panel twr-stalled">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.stalled.title')}</span>
        {/* Null is "not read", and it must not be rendered as a zero. */}
        {rows === null ? null : <span class="ctbl__sub">{t('tower.stalled.count', { n: rows.length })}</span>}
      </div>

      <p class="twr-stalled__note">{t('tower.stalled.lede')}</p>

      {rows === null ? (
        <p class="cons__empty">{t('tower.queues.loading')}</p>
      ) : rows.length === 0 ? (
        <div class="cons__empty">
          <p class="cons__emptyt">{t('tower.stalled.emptyTitle')}</p>
          <p>{t('tower.stalled.emptyBody')}</p>
        </div>
      ) : (
        <Listing rows={rows} words={(row) => [row.shopName, row.did, row.zone, row.status, row.reason, t(STALLED_REASON[row.reason] ?? 'tower.stalled.reason.documents'), row.rejectedWhy]}>
          {(shown) => (
        <table class="ctbl ctbl--stack">
          <thead>
            <tr>
              <th>{t('tower.stalled.col.shop')}</th>
              <th class="ctbl__num">{t('tower.stalled.col.stuck')}</th>
              <th>{t('tower.stalled.col.why')}</th>
              <th>{t('tower.stalled.col.missing')}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.did}>
                <td>
                  <div class="ctbl__strong">{row.shopName || row.did}</div>
                  <div class="ctbl__sub">{row.zone || '—'}</div>
                </td>
                <td class="ctbl__num"><span class="ctbl__lbl">{t('tower.stalled.col.stuck')}</span>{stuckLabel(stuckDays(row.since, now), t)}</td>
                <td class="ctbl__sub"><span class="ctbl__lbl">{t('tower.stalled.col.why')}</span>
                  {t(STALLED_REASON[row.reason] ?? 'tower.stalled.reason.documents')}
                  {/* What WE said, on a shop we turned down — so whoever rings them is not guessing. */}
                  {row.rejectedWhy ? <div>{t('tower.stalled.rejectedWhy', { why: row.rejectedWhy })}</div> : null}
                  {/* THE LOOSE END ITSELF. A row that says this is one where somebody is waiting on a
                      message we have not sent — which is the state this whole list used to be in. */}
                  {row.told === false ? <span class="ctag ctag--warn">{t('tower.stalled.notTold')}</span> : null}
                </td>
                <td class="ctbl__sub"><span class="ctbl__lbl">{t('tower.stalled.col.missing')}</span>
                  {/* An approved shop that never topped up is missing no documents at all, and an empty
                      cell there would read as "not loaded" rather than as "nothing outstanding". */}
                  {row.missing.length ? missingWords(row.missing, t) : t('tower.stalled.nothingMissing')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
          )}
        </Listing>
      )}
    </section>
  );
}

export function ApprovalRowView({ row, state, actions, kept }: { row: ApprovalRow; state: TowerState; actions: TowerActions; kept: Kept }) {
  const t = useT();
  const busy = state.busyId === row.did;
  const docs = documentsOf(row);
  // Refusing asks WHY before it will go through — the applicant is shown this sentence, and it is the only
  // thing that tells them what to fix. Approving asks one thing (round 40): the date the trading licence runs to,
  // read off the licence they sent — without it the licence could never lapse.
  const [why, setWhy] = useKept<string | null>(kept, `why:${row.did}`, null);
  const [until, setUntil] = useKept<string | null>(kept, `until:${row.did}`, null);
  const blocker = until == null ? null : renewalBlocker(until);
  // 2026-12-09 (w2-shop) — a pick-up point goes live on its exact place: approval waits for the shop's own pin (the server refuses the
  // same, AgentService.decideKyc). Said before staff press, with the control held, as the Shop app holds its papers' send.
  const needsPin = placedFromAddress(row);
  const places = twoPlacesOf(row);
  // 2026-12-14 — its papers come through the shop's own door: staff who check papers, in the shop's country, while they wait.
  const client = actions.client();
  const paperOf = (mediaId: string, variant: 'full' | 'thumb') => (client ? client.api.shopPaperBlob(row.did, mediaId, variant) : Promise.resolve({ data: null, error: 'offline' }));

  return (
    <>
    <tr>
      <td>
        <div class="ctbl__strong">{row.shopName ?? t('tower.network.unnamedShop')}</div>
        <div class="ctbl__sub">{row.zone ?? '—'}</div>
        {/* 2026-12-09 — stopped by one of us (w-stop 2): said as the network screen says it, from the same source. */}
        {row.stoppedByStaff ? <SiteStopLine kind="shop" stopped={row.stoppedByStaff} /> : null}
        {/* 2026-12-09 (w2-shop) — where it stands: from its address until it drops its own pin. */}
        <PlacedFromAddressLine row={row} />
      </td>
      <td class="ctbl__num"><span class="ctbl__lbl">{t('tower.approvals.col.shelf')}</span>{t('tower.approvals.slots', { n: shelfSlots(row) })}</td>
      <td class="ctbl__sub"><span class="ctbl__lbl">{t('tower.approvals.col.kit')}</span>
        {/* The applicant's OWN answers — the form no longer fills them in for them. */}
        {answersLine(row, t)}
      </td>
      <td class="ctbl__mono"><span class="ctbl__lbl">{t('tower.approvals.col.docs')}</span>
        {/* An application with NO documents is a different decision from one with three, and the screen
            says which it is rather than rendering an empty cell that reads as "not loaded". */}
        {docs.length ? t('tower.approvals.nDocs', { n: docs.length }) : t('tower.approvals.noDocs')}
      </td>
      <td>
        <span class="twr-clear__act">
          <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy || needsPin} aria-expanded={until != null} onClick={() => { setWhy(null); setUntil(until == null ? '' : null); }}>
            {t('tower.approvals.approve')}
          </button>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} aria-expanded={why != null} onClick={() => { setUntil(null); setWhy(why == null ? '' : null); }}>
            {t('tower.approvals.refuse')}
          </button>
        </span>
        {needsPin ? <p class="chint">{t('tower.approvals.needsPin')}</p> : null}
      </td>
    </tr>
    {/* 2026-12-14 — EVERY PAPER IT SENT, ON THE ROW, as a hub's are (the owner: "fix weaknesses as recommended"): the owner's ID and
        the shop's front were counted under "Documents" and never shown, and the ID photo was deleted unseen, while the help told the
        shop staff see them. Open before anybody presses, because this is what the decision is taken on. */}
    <tr class="ctbl__editor">
      <td colSpan={5}>
        <DocumentStrip refs={docs} state={state} actions={actions} load={paperOf} titleKey="tower.approvals.whatTheySent" emptyKey="tower.hubs.nothingToSee" />
      </td>
    </tr>
    {until != null ? (
      <tr class="is-open ctbl__editor">
        <td colSpan={5}>
          {/* The licence is on the row above; a row without one is said here, where its date would be typed. */}
          {row.kyc?.tradingLicenceRef ? null : <DocumentStrip refs={[]} state={state} actions={actions} titleKey="tower.approvals.whatTheySent" emptyKey="tower.approvals.noLicencePhoto" />}
          {/* 2026-12-09 (w6-hub round 2) — its own pin beside where its address places it, before staff let it in. */}
          {places ? <TwoPlacesMap pin={places.pin} address={places.address} townOnly={places.townOnly} /> : null}
          <label class="cfield">
            <span class="cfield__label">{t('tower.approvals.licenceUntil')}</span>
            <input class="cinput" type="date" value={until} disabled={busy} onInput={(e) => setUntil((e.target as HTMLInputElement).value)} />
          </label>
          <p class="chint">{t('tower.approvals.licenceHint')}</p>
          <span class="twr-clear__act">
            <button
              type="button"
              class="cbtn cbtn--primary cbtn--sm"
              disabled={busy || blocker !== null || needsPin}
              onClick={() => {
                void actions.decideApproval(row.did, true, undefined, until);
                setUntil(null);
              }}
            >
              {t('tower.approvals.approveConfirm')}
            </button>
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => setUntil(null)}>
              {t('common.close')}
            </button>
            {blocker && until ? <span class="chint">{t(blocker)}</span> : null}
          </span>
        </td>
      </tr>
    ) : null}
    {why != null ? (
      <tr class="is-open ctbl__editor">
        <td colSpan={5}>
          <label class="cfield">
            <span class="cfield__label">{t('tower.approvals.whyLabel')}</span>
            <textarea class="ctextarea" rows={2} value={why} disabled={busy} onInput={(e) => setWhy((e.target as HTMLTextAreaElement).value)} />
          </label>
          <p class="chint">{t('tower.approvals.whyHint')}</p>
          <span class="twr-clear__act">
            <button
              type="button"
              class="cbtn cbtn--danger cbtn--sm"
              disabled={busy || !why.trim()}
              onClick={() => {
                void actions.decideApproval(row.did, false, why.trim());
                setWhy(null);
              }}
            >
              {t('tower.approvals.refuseConfirm')}
            </button>
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => setWhy(null)}>
              {t('common.close')}
            </button>
          </span>
        </td>
      </tr>
    ) : null}
    </>
  );
}

/* ------------------------------------------------------------------- shared -- */

/** The panel every queue sits in: a count, a refresh, what just happened, and an honest empty state. */
function QueuePanel({
  count,
  countLabel,
  state,
  actions,
  emptyTitle,
  emptyBody,
  children,
}: {
  count: number | null;
  countLabel: string;
  state: TowerState;
  actions: TowerActions;
  emptyTitle: string;
  emptyBody: string;
  children: preact.ComponentChildren;
}) {
  const t = useT();
  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{countLabel}</span>
        <span class="twr-panelend">
          {state.readAt ? <span class="ctbl__sub">{t('tower.hazards.updatedAt', { time: stampTime(state.readAt) })}</span> : null}
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => void actions.refresh()} disabled={state.loading}>
            <Icon name="refresh" size={16} />
            {t('tower.hazards.refresh')}
          </button>
        </span>
      </div>

      {state.done ? (
        <p class="twr-done">
          <Icon name="check" size={16} />
          {state.done}
        </p>
      ) : null}

      {state.error ? (
        <p class="cerr" style="margin:12px 0">
          <b>{t('tower.queues.failedTitle')}</b> — {refusalSentence(state.error)}
        </p>
      ) : null}

      {count === null ? (
        <p class="cons__empty">{t('tower.queues.loading')}</p>
      ) : count === 0 ? (
        <div class="cons__empty">
          <p class="cons__emptyt">{emptyTitle}</p>
          <p>{emptyBody}</p>
        </div>
      ) : (
        children
      )}
    </section>
  );
}
