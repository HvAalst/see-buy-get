import { useStep } from '../../../shared/steps';
import { AuthImage, Button, Card, ErrorNote, Icon, Listing, Note, PastLink, PhotoField, Pill, ReadAloud, RefusalNote, Sheet, PhoneField } from '../../../shared/ui';
import { formatDate, useT, type MessageKey } from '../../../shared/i18n';
import type { SbgClient, SbgError } from '../../../lib/sbg';
import type { DuplicateField } from '../../../shared/duplicate';
import { KeptNote } from '../../../shared/ui/KeptNote';
import { EMPTY_DRIVER, cardsFirst, cardsToRead, driverAction, driverMissing, isHeavySelection, leftAboardPatternLine, licenceSource, recordHeldLine, paperDay, paperLine, paperLineClass, papersToShow, readingDiffers, shortDid, toggleClass } from '../logic';
import { doingNow, doingWords, onShift } from '../driverNow';
import { vehicleWord } from '../../driver/vehicle-words';
import { renewalBlocker } from '../../../shared/papers';
import { VEHICLE_CLASSES, type DriverRow } from '../types';
import type { FleetActions, FleetOfferRow, FleetState, RemovalReason } from '../useFleetApp';
import { useEffect, useState } from 'preact/hooks';
import { ConversationList, ConversationSheet } from '../../../shared/conversation/Conversations';
import type { ChatThread } from '../../../shared/conversation/logic';
import { PaperSheet, usePaper } from '../../../shared/ui/PaperSheet';
import { MOYALE_COUNTRIES } from '../../../shared/manifestGaps';
import { BadgePhotoSheet, badgePhotoLine, stoppedLine } from './BadgePhotoSheet';
import { BsnCoverNote, IdNumberNote } from '../../../shared/ui/IdNumberNote';
import { criminalRecordAsked, recordStaffTicks } from '../../../shared/criminalRecordAsked';
import { useFiscalAsked } from '../../../shared/fiscalAsked';
import { RecordCheckCard } from './RecordCheckCard';
import { CallDriver } from './CallDriver';
import { InviteButton, InviteDriverSheet, startLine } from './InviteDriver';
import { AboardButton, Carries, DriverPill, useClock } from './DriverNow';
import { ManifestSheet } from '../../../shared/ui/ManifestSheet';
import { recordRowId, useBringIntoSight, useSoughtRecord } from '../../../shared/soughtBox';

export interface DriversScreenProps {
  state: FleetState;
  actions: FleetActions;
  /** 2026-12-26 — what was filled in before is back on the form: said, with the way to start again. */
  back?: boolean;
  sbg?: SbgClient | null;
}

/**
 * The drivers pool: onboard (light = active now, heavy = papers first) and follow each
 * driver's stage. The KYC DECISION is SeeBuyGet ops' — this screen submits papers and then
 * says "SeeBuyGet is checking", it never offers an approve button that would 403.
 */
/** Which of the driver's details is already registered, as the heading says it. */
const DUP_TITLE: Partial<Record<DuplicateField, MessageKey>> = {
  phone: 'fleet.drivers.dupTitle.phone',
  nationalId: 'fleet.drivers.dupTitle.nationalId',
  licence: 'fleet.drivers.dupTitle.licence',
};

export function DriversScreen({ state, actions, back = false, sbg = null }: DriversScreenProps) {
  const t = useT();
  // 2026-12-15 — whose criminal record the law of the fleet's country asks (E5): read before the record tick is drawn.
  useFiscalAsked();
  const f = state.dForm;
  const missing = driverMissing(f, t);
  const heavy = isHeavySelection(f.classes);
  // The form is always on this screen: begun once something was typed in it.
  const begun = [f.displayName, f.fullName, f.nationalId, f.mobile].some((v) => v.trim());
  useStep('add-driver', begun && (!missing ? 'ready' : !f.displayName.trim() || !f.fullName.trim() ? 'name' : !f.nationalId.trim() || !f.mobile.trim() ? 'number' : 'licence'));
  // CV3 — the thread a driver shared, open read-only.
  const [thread, setThread] = useState<ChatThread | null>(null);
  // FP4 — whose renewed licence is being recorded. Held by id and read off the list each time: a driver who
  // sends a clearer photograph while the sheet is open must not leave it showing the one that was deleted.
  const [licenceDid, setLicenceDid] = useState<string | null>(null);
  // 2026-12-30 — tapped under "Papers" on the dashboard: this driver's licence opens as soon as they are listed.
  const { papersAsk } = state;
  useEffect(() => {
    if (papersAsk?.subject !== 'driver' || !state.drivers.some((d) => d.did === papersAsk.id)) return;
    setLicenceDid(papersAsk.id);
    actions.papersShown();
  }, [papersAsk, state.drivers]);
  // 2026-12-30 — whose invitation to the Driver app is open: a driver just added comes here by themselves.
  const [inviteDid, setInviteDid] = useState<string | null>(null);
  const { inviteAsk } = state;
  useEffect(() => {
    if (!inviteAsk || !state.drivers.some((d) => d.did === inviteAsk)) return;
    setInviteDid(inviteAsk);
    actions.inviteShown();
  }, [inviteAsk, state.drivers]);
  // 2026-11-10 — whose passport is being recorded (a fleet in Kenya or Ethiopia: for a load across the Moyale border).
  const [passportDid, setPassportDid] = useState<string | null>(null);
  const moyale = MOYALE_COUNTRIES.includes(state.dashboard?.country ?? '');
  const licenceFor = state.drivers.find((d) => d.did === licenceDid) ?? null;
  const waiting = cardsToRead(state.drivers);
  // 2026-12-18 — a notice naming a driver (`?go=drivers&record=<driver>`, e.g. a shift SeeBuyGet ended for them): their line in the pool,
  // put first, marked "This one" and brought into sight. A driver whose record check is due is the record card's to mark.
  const sought = useSoughtRecord();
  const soughtDid = sought?.ids.find((id) => state.drivers.some((d) => d.did === id && !d.recordMissing));
  useBringIntoSight(soughtDid ? recordRowId(soughtDid) : undefined, sought?.seq, Boolean(soughtDid));
  const pool = cardsFirst(state.drivers);
  const poolRows = soughtDid ? [...pool.filter((d) => d.did === soughtDid), ...pool.filter((d) => d.did !== soughtDid)] : pool;
  // 2026-12-30 — what each is doing now, against a clock that moves; and whose vehicle's list is open.
  const clock = useClock();
  const [aboardOf, setAboardOf] = useState<string | null>(null);
  const doingOf = (d: DriverRow) => doingNow(d, state.assignments.find((a) => a.driverDid === d.did), clock, state.dashboard?.hours?.limit);
  // Who is being taken off the fleet.
  const [removing, setRemoving] = useState<DriverRow | null>(null);
  // 2026-12-05 — whose badge photo is open: held by id and read off the list, so a photo sent or decided shows at once.
  const [badgeDid, setBadgeDid] = useState<string | null>(null);
  // The place being offered: the number typed, and what the server said about it.
  const [offerPhone, setOfferPhone] = useState('');
  const [offerRefused, setOfferRefused] = useState<SbgError | null>(null);
  const offer = async (phone: string) => {
    setOfferPhone(phone);
    const refused = await actions.offerPlace(phone);
    setOfferRefused(refused);
    if (!refused) setOfferPhone('');
  };

  // 2026-12-27 — an offer still waiting for a yes on the page; the ones answered, taken back or lapsed behind a link (PastLink.tsx).
  const waitingOffers = state.fleetOffers.filter((o) => o.status === 'open');
  const pastOffers = state.fleetOffers.filter((o) => o.status !== 'open');
  const offersList = (rows: typeof state.fleetOffers) => (
          <Listing rows={rows} words={(o) => [o.driverName, o.phoneEnding, o.status, t(`fleet.offers.pill.${o.status}` as MessageKey)]}>
            {(shown) => (
              <div class="rows" role="list" style="margin-top:14px">
                {shown.map((o) => (
                  <div key={o.offerId} class="row row--static" role="listitem">
                    <span class="row__body">
                      <span class="row__t">{o.driverName ?? t('fleet.offers.ending', { ending: o.phoneEnding })}</span>
                      <span class="row__s">{offerLine(o, t)}</span>
                    </span>
                    <span class="row__end">
                      <Pill tone={o.status === 'accepted' ? 'ok' : o.status === 'open' ? 'warn' : 'idle'} dot>
                        {t(`fleet.offers.pill.${o.status}` as MessageKey)}
                      </Pill>
                      {o.status === 'open' ? (
                        <Button variant="link" icon="refresh" full={false} busy={state.busy === 'offer:' + o.offerId} onClick={() => void actions.withdrawOffer(o.offerId)}>
                          {t('fleet.offers.withdraw')}
                        </Button>
                      ) : null}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Listing>
  );

  return (
    <div class="scr">
      {state.error ? <ErrorNote error={state.error} onRetry={actions.refresh} /> : null}

      {/* A CARD SOMEBODY SENT IS SOMEBODY WAITING ON THIS OFFICE — so it is the first thing on the screen the
          tab's number leads to, not a line in a pool three cards down. Each is a driver off the road, or
          about to be, until it is read. Nothing is here when nothing waits. */}
      {waiting ? (
        <Card title={waiting === 1 ? t('fleet.card.waitingOne') : t('fleet.card.waitingMany', { count: waiting })}>
          <p class="card__note">{t('fleet.card.waitingDetail')}</p>
          <Listing rows={state.drivers.filter((d) => d.licenceRenewal)} words={(d) => [d.displayName, d.badgeId, d.did]}>
            {(shown) => (
              <div class="rows" role="list">
                {shown.map((d) => (
                  <div key={d.did} class="row row--static" role="listitem">
                    <span class="row__body">
                      <span class="row__t">{d.displayName}</span>
                      {papersToShow(d.papers).map((p) => (
                        <span key={p.kind} class={paperLineClass(p.state)}>
                          {paperLine(p, t)}
                        </span>
                      ))}
                      <span class="row__s">{t('fleet.card.read', { date: formatDate(d.licenceRenewal!.sentAt), expires: paperDay(d.licenceRenewal!.expiresAt) })}</span>
                    </span>
                    <span class="row__end">
                      <Button variant="link" icon="scan" full={false} onClick={() => setLicenceDid(d.did)}>
                        {t('fleet.card.readBtn')}
                      </Button>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Listing>
        </Card>
      ) : null}

      {/* 2026-12-16 (E12, the owner: "as per recommendation") — WHERE THE COUNTRY'S LAW CAME TO ASK A DRIVER'S CRIMINAL RECORD AFTER THEY
          JOINED, this office checks its own drivers' and ticks each here, as it did at registration. The notice opens this screen; the
          drivers keep driving meanwhile. Nothing is here when nobody's check is missing. */}
      <RecordCheckCard drivers={state.drivers} sought={sought} busy={state.busy} check={actions.checkRecord} />

      {/* CV3 — only what a driver CHOSE to share, and only while they drive for this fleet. Read, never write. */}
      {/* 2026-12-27 — read only, so nothing waits here: behind a link, asked of the server when it is opened (PastLink.tsx). */}
      <PastLink title={t('fleet.chat.title')} icon="chat">
        <ConversationList api={actions.chatApi} source="shared" onOpen={setThread} emptyText={t('fleet.chat.empty')} />
        <ConversationSheet api={actions.chatApi} thread={thread} onClose={() => setThread(null)} readOnly />
      </PastLink>

      <Card title={t('fleet.drivers.onboardTitle')}>
        <p class="card__note">{t('fleet.drivers.onboardNote')}</p>
        <KeptNote back={back} onAgain={() => actions.setDForm({ ...EMPTY_DRIVER })} />
        <div class="grid2">
          <div class="field">
            <label class="field__label" for="d-display">
              {t('fleet.drivers.displayName')}
            </label>
            <input id="d-display" class="input" value={f.displayName} onInput={(e) => actions.setDForm({ displayName: e.currentTarget.value })} placeholder={t('fleet.drivers.displayNamePh')} />
          </div>
          <div class="field">
            <label class="field__label" for="d-full">
              {t('fleet.drivers.fullName')}
            </label>
            <input id="d-full" class="input" value={f.fullName} onInput={(e) => actions.setDForm({ fullName: e.currentTarget.value })} />
          </div>
        </div>
        <div class="grid2" style="margin-top:12px">
          <div class="field">
            <label class="field__label" for="d-id">
              {t('fleet.drivers.nationalId')}
            </label>
            <input id="d-id" class="input input--mono" value={f.nationalId} onInput={(e) => actions.setDForm({ nationalId: e.currentTarget.value })} spellcheck={false} />
            <IdNumberNote country={state.dashboard?.country} typed={f.nationalId} error={state.error} foreign={f.foreignDocument} onForeign={(yes) => actions.setDForm({ foreignDocument: yes })} />
          </div>
          <div class="field">
            <label class="field__label" for="d-mobile">
              {t('fleet.drivers.mobile')}
            </label>
            <PhoneField id="d-mobile" value={f.mobile} onInput={(v) => actions.setDForm({ mobile: v })} autoComplete="off" />
          </div>
        </div>
        <div class="field" style="margin-top:12px">
          <span class="field__label">{t('fleet.drivers.clearedToDrive')}</span>
          <div class="chips">
            {VEHICLE_CLASSES.map((c) => {
              const on = f.classes.includes(c);
              return (
                <button key={c} type="button" class={`chip chip--tap${on ? ' chip--on' : ''}`} aria-pressed={on} onClick={() => actions.setDForm({ classes: toggleClass(f.classes, c) })}>
                  {vehicleWord(c, t)}
                </button>
              );
            })}
          </div>
        </div>
        {heavy ? (
          <>
            <div class="grid2" style="margin-top:12px">
              <div class="field">
                <label class="field__label" for="d-lic">
                  {t('fleet.drivers.licenceNumber')}
                </label>
                <input id="d-lic" class="input input--mono" value={f.licenceNumber} onInput={(e) => actions.setDForm({ licenceNumber: e.currentTarget.value })} spellcheck={false} />
              </div>
              <div class="field">
                <label class="field__label" for="d-exp">
                  {t('fleet.drivers.licenceExpires')}
                </label>
                <input id="d-exp" class="input" type="date" value={f.licenceExpiresAt} onInput={(e) => actions.setDForm({ licenceExpiresAt: e.currentTarget.value })} />
              </div>
            </div>
            {/* 2026-12-15 — only where the law of the fleet's country asks a driver's record (E5): elsewhere a driver is let in without it. */}
            {/* 2026-12-18 (L95) — where only SeeBuyGet staff's tick counts, no tick here: it says staff check it. */}
            {criminalRecordAsked(state.dashboard?.country, 'driver') && recordStaffTicks(state.dashboard?.country) ? (
              <p class="hint" style="margin-top:12px" data-record-staff-checks>
                {t('fleet.drivers.recordStaffChecks')}
              </p>
            ) : criminalRecordAsked(state.dashboard?.country, 'driver') ? (
              <label class="checkline" style="margin-top:12px">
                <input type="checkbox" checked={f.criminalRecordClear} onChange={(e) => actions.setDForm({ criminalRecordClear: e.currentTarget.checked })} />
                <span>{t('fleet.drivers.criminalClear')}</span>
              </label>
            ) : null}
          </>
        ) : (
          <p class="hint" style="margin-top:12px">
            {t('fleet.drivers.lightRegistry')}
          </p>
        )}
        <div style="margin-top:14px">
          <Button chevron={false} onClick={() => void actions.submitDriver()} disabled={Boolean(missing)} busy={state.busy === 'driver'}>
            {t('fleet.drivers.onboardCta')}
          </Button>
          {missing ? <p class="hint" style="margin-top:8px">{missing}</p> : null}
        </div>
        {/* Already registered on the network: never added a second time. The office offers them a place, and they
            say yes from their own app — one tap here, with the number already typed above. */}
        {state.driverDuplicate ? (
          <div style="margin-top:12px">
            <Note
              tone="warn"
              icon="lock"
              title={t(DUP_TITLE[state.driverDuplicate.field] ?? 'fleet.drivers.dupTitle.phone')}
              detail={[t('fleet.drivers.dupOffer'), state.driverDuplicate.field === 'phone' ? '' : t('fleet.drivers.dupTypo'), state.driverDuplicate.field === 'nationalId' ? t('fleet.drivers.dupDispute') : ''].filter(Boolean).join(' ')}
            />
            {f.mobile.trim() ? (
              <Button variant="outline" chevron={false} busy={state.busy === 'offer'} onClick={() => void offer(f.mobile)}>
                {t('fleet.drivers.dupOfferCta', { phone: f.mobile.trim() })}
              </Button>
            ) : null}
          </div>
        ) : null}
      </Card>

      {/* THE ONLY WAY SOMEBODY ALREADY ON THE NETWORK JOINS THIS FLEET.

          It was the fleet's code, typed by whoever had it. The office names the driver now — by the number they
          sign in with — and the driver answers from their own app. Until they say yes the office sees the number
          it typed and nothing else: not a name, not where they drive today. */}
      <Card title={t('fleet.offers.title')}>
        <p class="card__note">{t('fleet.offers.note')}</p>
        <div class="field">
          <label class="field__label" for="offer-phone">
            {t('fleet.offers.phone')}
          </label>
          <PhoneField
            id="offer-phone"
            value={offerPhone}
            onInput={(v) => {
              setOfferPhone(v);
              setOfferRefused(null);
            }}
            autoComplete="off"
          />
        </div>
        {offerRefused ? <RefusalNote error={offerRefused} /> : null}
        <div style="margin-top:12px">
          <Button chevron={false} disabled={!offerPhone.trim()} busy={state.busy === 'offer'} onClick={() => void offer(offerPhone)}>
            {t('fleet.offers.cta')}
          </Button>
        </div>
        {state.fleetOffers.length ? (
          <>
            {waitingOffers.length ? offersList(waitingOffers) : null}
            <PastLink title={t('fleet.offers.over')} count={pastOffers.length}>
              {offersList(pastOffers)}
            </PastLink>
          </>
        ) : null}
      </Card>

      <Card title={t('fleet.drivers.poolTitle', { count: state.drivers.length })}>
        {state.drivers.length === 0 ? (
          <p class="hint">{t('fleet.drivers.empty')}</p>
        ) : (
          <Listing rows={poolRows} words={(d) => [d.displayName, d.badgeId, shortDid(d.did), doingOf(d) ? doingWords(doingOf(d)!, t, clock) : null, ...(d.licence?.classes ?? []).map((c) => vehicleWord(c, t))]}>
            {(shown) => (
          <div class="rows" role="list">
            {shown.map((d) => {
              const action = driverAction(d);
              const doing = doingOf(d);
              const out = doing && onShift(doing.state) ? doing : null;
              const plate = out ? state.vehicles.find((v) => v.vehicleId === out.vehicleId)?.plate : undefined;
              return (
                <div key={d.did} id={d.did === soughtDid ? recordRowId(d.did) : undefined} tabIndex={d.did === soughtDid ? -1 : undefined} class={d.did === soughtDid ? 'row row--static row--sought' : 'row row--static'} role="listitem" aria-current={d.did === soughtDid ? 'true' : undefined}>
                  <span class="row__body">
                    {/* 2026-12-30 — the name opens the licence, as a vehicle's plate opens its papers. */}
                    <button type="button" class="row__open" aria-haspopup="dialog" onClick={() => setLicenceDid(d.did)}>
                    <span class="row__t">
                      {d.displayName}
                      {d.did === soughtDid ? (
                        <>
                          {' '}
                          <span class="pill pill--info">{t('common.thisOne')}</span>
                        </>
                      ) : null}
                      <Icon name="chevronRight" size={18} />
                    </span>
                    <span class="row__s">
                      {[d.badgeId ?? shortDid(d.did), (d.licence?.classes ?? []).map((c) => vehicleWord(c, t)).join(', ')].filter(Boolean).join(' · ')}
                    </span>
                    {/* The work this driver's RATE is turning away — said here because this is where the
                        lever is. Only once enough loads have been refused to mean something, and never as
                        a benchmark against what anybody else charges. */}
                    {/* FP4 — the licence, when it is not simply in date: lapsed (no shift can start), running out, or undated. */}
                    {papersToShow(d.papers).map((p) => (
                      <span key={p.kind} class={paperLineClass(p.state)}>
                        {paperLine(p, t)}
                      </span>
                    ))}
                    {d.licenceRenewal ? <span class="row__s row__s--warn">{t('fleet.card.sentRow', { date: formatDate(d.licenceRenewal.sentAt) })}</span> : null}
                    </button>
                    {/* 2026-12-30 — how far a new driver is with the Driver app, until their first shift. */}
                    {startLine(d, t) ? <span class={d.start?.state === 'none' || d.start?.state === 'ended' ? 'row__s row__s--warn' : 'row__s'} data-driver-start={d.start?.state}>{startLine(d, t)}</span> : null}
                    {/* 2026-12-30 — on a shift: in which vehicle, what is aboard and the room left. What they are doing is the pill's to say, unless
                        a paper or a stop says something more pressing there. */}
                    {out ? <span class="row__s">{[plate, ...(d.stoppedByStaff || d.offRoad?.length ? [doingWords(out, t, clock)] : [])].filter(Boolean).join(' · ')}</span> : null}
                    <Carries doing={out} />
                    {out?.over ? <span class="row__s row__s--danger">{t('fleet.dash.overLimit', { limit: out.limit ?? state.dashboard?.hours?.limit ?? 13 })}</span> : null}
                    {d.recordMissing ? <span class="row__s row__s--warn">{t('fleet.record.row')}</span> : null}
                    {/* 2026-12-18 (L95) — kept off the road until the record is ticked, and by whom. */}
                    {(() => {
                      const held = recordHeldLine(d, t);
                      return held ? <span class="row__s row__s--warn" data-record-held>{held}</span> : null;
                    })()}
                    {/* 2026-12-06 — stopped by SeeBuyGet staff, with their words, and how to answer (the owner: "fix all as recommended"). */}
                    {(() => {
                      const stopped = stoppedLine(d, t);
                      return stopped ? <span class="row__s row__s--warn">{stopped}</span> : null;
                    })()}
                    {(() => {
                      const line = badgePhotoLine(d, t);
                      return line ? <span class={line.warn ? 'row__s row__s--warn' : 'row__s'}>{line.text}</span> : null;
                    })()}
                    {/* 2026-12-17 (round 5, E13) — shifts of the last 30 days ended with bags aboard, by reason: a count for the office, no score. */}
                    {(() => {
                      const aboard = leftAboardPatternLine(d, t);
                      return aboard ? (
                        <span class="row__s" data-left-aboard-pattern>
                          {aboard}
                        </span>
                      ) : null;
                    })()}
                    {d.rateReach?.rateLooksHigh ? (
                      <span class="row__s">
                        {d.rateReach.ratePerKm
                          ? t('fleet.drivers.rateHigh', { count: d.rateReach.overBudget, rate: String(d.rateReach.ratePerKm) })
                          : t('fleet.drivers.rateHighNoRate', { count: d.rateReach.overBudget })}
                      </span>
                    ) : null}
                  </span>
                  <span class="row__end">
                    <DriverPill d={d} doing={doing} clock={clock} />
                    <InviteButton d={d} onOpen={() => setInviteDid(d.did)} />
                    <CallDriver sbg={sbg} did={d.did} name={d.displayName} />
                    {out?.vehicleId ? <AboardButton onOpen={() => setAboardOf(out.vehicleId!)} /> : null}
                    <Button variant="link" icon={d.licenceRenewal ? 'scan' : 'badge'} full={false} onClick={() => setLicenceDid(d.did)}>
                      {t(d.licenceRenewal ? 'fleet.card.readBtn' : 'fleet.drivers.licenceBtn')}
                    </Button>
                    {moyale ? (
                      <Button variant="link" icon="paper" full={false} onClick={() => setPassportDid(d.did)}>
                        {t('fleet.passport.btn')}
                      </Button>
                    ) : null}
                    <Button variant="link" icon="badge" full={false} onClick={() => setBadgeDid(d.did)}>
                      {t('fleet.badgePhoto.btn')}
                    </Button>
                    <Button variant="link" icon="close" full={false} onClick={() => setRemoving(d)}>
                      {t('fleet.remove.btn')}
                    </Button>
                    {action === 'submit-kyc' ? (
                      <Button variant="link" icon="mail" full={false} onClick={() => actions.setKyc({ for: d.did, idCopyRef: '', licenceCopyRef: '', photoRef: '' })}>
                        {t('fleet.drivers.sendPapers')}
                      </Button>
                    ) : null}
                  </span>
                </div>
              );
            })}
          </div>
            )}
          </Listing>
        )}
      </Card>

      {aboardOf ? <ManifestSheet open onClose={() => setAboardOf(null)} fetchManifest={() => actions.vehicleManifest(aboardOf)} fetchCsv={() => actions.vehicleManifestCsv(aboardOf)} /> : null}

      {/* THE PAPERS THEMSELVES.

          Before this the "send papers" button posted the literal strings 'id.jpg' and 'licence.jpg' —
          the contract asked for two document references and was satisfied with two filenames. So an SBG
          admin approving a driver was approving nothing, and the national id, licence number and expiry
          a manager types were unverifiable claims made by the party who benefits from them being wrong.

          Both documents are REQUIRED, because without them the approval means nothing. The face is not:
          it is the driver's badge picture, and a cracked camera in a yard at dusk must not be the reason
          a real driver cannot start work. */}
      <Sheet open={Boolean(state.kyc.for)} onClose={() => actions.setKyc({ for: null })} title={t('fleet.kyc.title')}>
        <p class="card__note">{t('fleet.kyc.lede')}</p>
        <BsnCoverNote country={state.dashboard?.country} />
        <PhotoField
          id="kyc-id"
          value={state.kyc.idCopyRef}
          label={t('fleet.kyc.idLabel')}
          upload={(file) => actions.uploadPhoto('kyc_id', file)}
          onCapture={(ref) => actions.setKyc({ idCopyRef: ref })}
        />
        <PhotoField
          id="kyc-licence"
          value={state.kyc.licenceCopyRef}
          label={t('fleet.kyc.licenceLabel')}
          upload={(file) => actions.uploadPhoto('driving_licence', file)}
          onCapture={(ref) => actions.setKyc({ licenceCopyRef: ref })}
        />
        {/* Said out loud so a manager knows it is safe to skip, and knows what it is FOR — a photo asked
            for with no stated purpose is a photo people refuse. */}
        <p class="card__note">{t('fleet.kyc.faceNote')}</p>
        <PhotoField
          id="kyc-face"
          value={state.kyc.photoRef}
          label={t('fleet.kyc.faceLabel')}
          upload={(file) => actions.uploadPhoto('avatar', file)}
          onCapture={(ref) => actions.setKyc({ photoRef: ref })}
        />
        <Note tone="info" icon="info" title={t('fleet.kyc.checkTitle')} detail={t('fleet.kyc.checkDetail')} />
        <Button
          chevron={false}
          disabled={!state.kyc.idCopyRef || !state.kyc.licenceCopyRef}
          busy={state.busy === `kyc:${state.kyc.for}`}
          onClick={() => void actions.submitKyc(state.kyc.for!, state.kyc.idCopyRef, state.kyc.licenceCopyRef, state.kyc.photoRef)}
        >
          {t('fleet.kyc.send')}
        </Button>
        <Button variant="link" icon="close" onClick={() => actions.setKyc({ for: null })}>
          {t('fleet.kyc.later')}
        </Button>
      </Sheet>

      <InviteDriverSheet
        sbg={sbg}
        driver={state.drivers.find((x) => x.did === inviteDid) ?? null}
        fleet={state.manager?.company ?? ''}
        country={state.dashboard?.country}
        onClose={() => setInviteDid(null)}
        onInvited={() => void actions.refresh()}
      />
      <LicenceSheet
        driver={licenceFor}
        onClose={() => setLicenceDid(null)}
        state={state}
        actions={actions}
        onLetIn={(did) => {
          setLicenceDid(null);
          setInviteDid(did);
        }}
      />
      <PassportSheet driver={state.drivers.find((x) => x.did === passportDid) ?? null} onClose={() => setPassportDid(null)} state={state} actions={actions} />
      <RemoveSheet driver={removing} onClose={() => setRemoving(null)} state={state} actions={actions} />
      <BadgePhotoSheet driver={state.drivers.find((x) => x.did === badgeDid) ?? null} onClose={() => setBadgeDid(null)} state={state} actions={actions} />

      <div class="scr__foot">
        <ReadAloud
          text={() => {
            const pending = state.drivers.filter((d) => d.status === 'KYC_PENDING').length;
            return t('fleet.drivers.aloudPool', { count: state.drivers.length }) + (pending ? t('fleet.drivers.aloudPending', { count: pending }) : '');
          }}
          label={t('fleet.readAloud')}
        />
      </div>
    </div>
  );
}

const OFFER_DAY: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };

/** What became of an offer, as a sentence — the status pill says the word, this says the rest. */
function offerLine(o: FleetOfferRow, t: ReturnType<typeof useT>): string {
  if (o.status === 'open') return t('fleet.offers.line.open', { day: formatDate(o.expiresAt, OFFER_DAY) });
  if (o.status === 'accepted') return t('fleet.offers.line.accepted', { ending: o.phoneEnding });
  if (o.status === 'declined') return t('fleet.offers.line.declined');
  if (o.status === 'withdrawn') return t('fleet.offers.line.withdrawn');
  return t('fleet.offers.line.lapsed', { day: formatDate(o.expiresAt, OFFER_DAY) });
}

const REMOVAL_REASONS: RemovalReason[] = ['left', 'ended', 'other'];

/**
 * TAKE A DRIVER OFF THE FLEET — the office's own decision about its own roster.
 *
 * Until this existed only network staff could suspend a driver, so a fleet could not get somebody off its trucks
 * and its name without asking us. A reason is always given, because the driver is shown it; and what it does is
 * said before it is done. A load in their hands or a run they are on is refused by name — the server's sentence
 * says what has to happen first.
 */
function RemoveSheet({ driver, onClose, state, actions }: { driver: DriverRow | null; onClose: () => void; state: FleetState; actions: FleetActions }) {
  const t = useT();
  const [reason, setReason] = useState<RemovalReason | null>(null);
  const [note, setNote] = useState('');
  const [refused, setRefused] = useState<SbgError | null>(null);
  const close = () => {
    setReason(null);
    setNote('');
    setRefused(null);
    onClose();
  };
  const name = driver?.displayName ?? '';
  return (
    <Sheet open={Boolean(driver)} onClose={close} title={driver ? t('fleet.remove.title', { name }) : ''}>
      <p class="t-body">{t('fleet.remove.body')}</p>
      {refused ? <RefusalNote error={refused} /> : null}
      <div class="field">
        <span class="field__label">{t('fleet.remove.why')}</span>
        <div class="rows" role="list">
          {REMOVAL_REASONS.map((r) => (
            <button key={r} type="button" class="row" role="listitem" aria-pressed={reason === r} onClick={() => setReason(r)}>
              <span class="row__body">
                <span class="row__t">{t(`fleet.remove.reason.${r}` as MessageKey)}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
      {reason === 'other' ? (
        <div class="field">
          <label class="field__label" for="remove-note">
            {t('fleet.remove.note')}
          </label>
          <textarea id="remove-note" class="input" rows={3} maxLength={300} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
        </div>
      ) : null}
      <Button
        chevron={false}
        danger
        disabled={!reason || (reason === 'other' && !note.trim())}
        busy={driver ? state.busy === 'remove:' + driver.did : false}
        onClick={async () => {
          if (!driver || !reason) return;
          const failed = await actions.removeDriver(driver.did, name, reason, reason === 'other' ? note : '');
          setRefused(failed);
          if (!failed) close();
        }}
      >
        {t('fleet.remove.cta', { name })}
      </Button>
      <Button variant="link" icon="close" onClick={close}>
        {t('common.cancel')}
      </Button>
    </Sheet>
  );
}

/**
 * FP4 — the renewed licence, recorded by the fleet office. The new date is the whole of the renewal: the day it
 * is saved the driver can start a shift again, and nothing else has to be cleared. The driver's own word is
 * deliberately not enough — the office records what it has seen.
 *
 * WHAT IT HAS SEEN is, more and more, a photograph: a driver whose licence is running out sends the new card
 * from their own app, and it arrives here. Then the sheet shows the card at a size its date can be read at,
 * with the date and number the driver read off it BESIDE the fields and never in them — their reading is
 * their word, and the date is there to replace their word. A date typed here that differs from theirs is
 * pointed out before it is saved. A card that cannot be read is refused, in a sentence the driver is shown.
 *
 * With no card sent the office records the date from the card in somebody's hand, as it always could, and
 * is told where the date on record came from.
 */
/**
 * 2026-11-10 — A DRIVER'S PASSPORT, for a load across the Moyale border between Kenya and Ethiopia: read off the passport in
 * the driver's hand, as a licence is, and printed on the load's border manifest. A passport that has run out is refused.
 */
function PassportSheet({ driver, onClose, state, actions }: { driver: DriverRow | null; onClose: () => void; state: FleetState; actions: FleetActions }) {
  const t = useT();
  const [form, setForm] = useState({ name: '', number: '', country: '', expiresAt: '' });
  const [refused, setRefused] = useState<SbgError | null>(null);
  useEffect(() => {
    setForm({ name: driver?.passport?.name ?? '', number: driver?.passport?.number ?? '', country: driver?.passport?.country ?? '', expiresAt: driver?.passport?.expiresAt ?? '' });
    setRefused(null);
  }, [driver?.did]);
  const ready = form.name.trim().length > 1 && /^[A-Za-z0-9]{5,20}$/.test(form.number.trim()) && /^[A-Z]{2}$/.test(form.country) && /^\d{4}-\d{2}-\d{2}$/.test(form.expiresAt);
  const busy = driver ? state.busy === 'passport:' + driver.did : false;
  return (
    <Sheet open={Boolean(driver)} onClose={onClose} title={driver ? t('fleet.passport.title', { name: driver.displayName ?? driver.did }) : ''}>
      <p class="t-body">{t('fleet.passport.body')}</p>
      {driver?.passport ? <p class="hint">{t('fleet.passport.current', { number: driver.passport.number, country: driver.passport.country, date: paperDay(driver.passport.expiresAt) })}</p> : null}
      <div class="field">
        <label class="field__label" for="pp-name">
          {t('fleet.passport.name')}
        </label>
        <input id="pp-name" class="input" maxLength={120} value={form.name} onInput={(e) => setForm({ ...form, name: e.currentTarget.value })} />
      </div>
      <div class="grid2" style="margin-top:12px">
        <div class="field">
          <label class="field__label" for="pp-num">
            {t('fleet.passport.number')}
          </label>
          <input id="pp-num" class="input input--mono" maxLength={20} value={form.number} onInput={(e) => setForm({ ...form, number: e.currentTarget.value })} spellcheck={false} />
        </div>
        <div class="field">
          <label class="field__label" for="pp-c">
            {t('fleet.passport.country')}
          </label>
          <input id="pp-c" class="input input--mono" maxLength={2} value={form.country} onInput={(e) => setForm({ ...form, country: e.currentTarget.value.toUpperCase() })} spellcheck={false} />
        </div>
      </div>
      <div class="field" style="margin-top:12px">
        <label class="field__label" for="pp-exp">
          {t('fleet.passport.expires')}
        </label>
        <input id="pp-exp" class="input" type="date" value={form.expiresAt} onInput={(e) => setForm({ ...form, expiresAt: e.currentTarget.value })} />
      </div>
      {refused ? <RefusalNote error={refused} /> : null}
      <Button
        chevron={false}
        disabled={!ready}
        busy={busy}
        onClick={async () => {
          if (!driver || !ready) return;
          const failed = await actions.recordPassport(driver.did, { name: form.name.trim(), number: form.number.trim(), country: form.country, expiresAt: form.expiresAt });
          setRefused(failed);
          if (!failed) onClose();
        }}
      >
        {t('fleet.passport.save')}
      </Button>
      <Button variant="link" icon="close" onClick={onClose}>
        {t('common.cancel')}
      </Button>
    </Sheet>
  );
}

function LicenceSheet({ driver, onClose, state, actions, onLetIn }: { driver: DriverRow | null; onClose: () => void; state: FleetState; actions: FleetActions; /** Their new phone, or a lost PIN. */ onLetIn: (did: string) => void }) {
  const t = useT();
  const [number, setNumber] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState('');
  const [refusing, setRefusing] = useState(false);
  const [reason, setReason] = useState('');
  const [refused, setRefused] = useState<SbgError | null>(null);
  const card = driver?.licenceRenewal;
  const current = driver?.licence?.number && driver.licence.number !== 'n/a' ? driver.licence.number : '';
  // The number starts from what the driver read off the NEW card, when they gave one: it is checked against
  // the photograph like the date is, but a number is long and a typo in it locks nobody out of work.
  const shownNumber = number ?? card?.number ?? current;
  const blocker = renewalBlocker(expiresAt);
  const differs = readingDiffers(card, expiresAt, blocker !== null);
  const busy = driver ? state.busy === 'licence:' + driver.did : false;
  const source = licenceSource(driver?.licence);
  const lastRefusal = driver?.licenceRenewalRefusal;
  const reset = () => {
    setNumber(null);
    setExpiresAt('');
    setRefusing(false);
    setReason('');
    setRefused(null);
  };
  // Another driver, or a different photograph from the same one: what was typed against the last card is
  // not a reading of this one.
  useEffect(reset, [driver?.did, card?.copyRef]);
  const close = () => {
    reset();
    onClose();
  };
  return (
    <Sheet open={Boolean(driver)} onClose={close} title={driver ? t('fleet.drivers.licenceSheetTitle', { name: driver.displayName }) : ''}>
      {driver && card ? (
        <>
          <p class="t-body">{t('fleet.card.body')}</p>
          <p class="hint">
            {t('fleet.card.read', { date: formatDate(card.sentAt), expires: paperDay(card.expiresAt) })}
            {card.number ? ` ${t('fleet.card.number', { number: card.number })}` : ''}
          </p>
          <DriverCard did={driver.did} mediaId={card.copyRef} name={driver.displayName} actions={actions} />
        </>
      ) : (
        <>
          <p class="t-body">{t('fleet.drivers.licenceBody')}</p>
          {source && driver?.licence?.recordedAt ? (
            <p class="hint">{t(source === 'card' ? 'fleet.card.fromCard' : 'fleet.card.fromWord', { date: formatDate(driver.licence.recordedAt) })}</p>
          ) : null}
          {driver && source === 'card' && driver.licence?.copyRef ? (
            <DriverCard did={driver.did} mediaId={driver.licence.copyRef} name={driver.displayName} actions={actions} recorded />
          ) : null}
          {lastRefusal ? <Note tone="info" icon="info" title={t('fleet.card.lastRefused', { date: formatDate(lastRefusal.at), reason: lastRefusal.reason })} /> : null}
          <p class="hint">{t('fleet.card.howItArrives')}</p>
        </>
      )}
      {driver?.offRoad?.length ? <Note tone="danger" icon="clock" title={t('fleet.papers.offRoad')} detail={driver.offRoad.join(' · ')} /> : null}
      {refused ? <RefusalNote error={refused} /> : null}
      {driver && card && refusing ? (
        <>
          <div class="field">
            <label class="field__label" for="l-why">
              {t('fleet.card.refuseWhy')}
            </label>
            <textarea id="l-why" class="input" rows={3} maxLength={500} value={reason} onInput={(e) => setReason(e.currentTarget.value)} />
          </div>
          <Button
            chevron={false}
            danger
            disabled={!reason.trim()}
            busy={busy}
            onClick={async () => {
              const failed = await actions.refuseLicence(driver.did, driver.displayName, reason);
              setRefused(failed);
              if (!failed) close();
            }}
          >
            {t('fleet.card.refuseSend')}
          </Button>
          <Button variant="link" icon="close" onClick={() => setRefusing(false)}>
            {t('common.cancel')}
          </Button>
        </>
      ) : (
        <>
          <div class="grid2">
            <div class="field">
              <label class="field__label" for="l-num">
                {t('fleet.drivers.licenceNumber')}
              </label>
              <input id="l-num" class="input input--mono" value={shownNumber} onInput={(e) => setNumber(e.currentTarget.value)} spellcheck={false} />
            </div>
            <div class="field">
              <label class="field__label" for="l-exp">
                {t(card ? 'fleet.card.readDate' : 'fleet.drivers.licenceNewExpires')}
              </label>
              <input id="l-exp" class="input" type="date" value={expiresAt} onInput={(e) => setExpiresAt(e.currentTarget.value)} />
            </div>
          </div>
          {differs && card ? <Note tone="warn" icon="warning" title={t('fleet.card.differs', { expires: paperDay(card.expiresAt) })} detail={t('fleet.card.differsDetail')} /> : null}
          {expiresAt && blocker === 'tower.papers.datePast' ? <p class="hint">{t('fleet.card.datePast')}</p> : null}
          <Button
            chevron={false}
            disabled={blocker !== null}
            busy={busy}
            onClick={async () => {
              if (!driver || blocker !== null) return;
              const n = shownNumber.trim();
              const failed = await actions.renewLicence(driver.did, { expiresAt, ...(n && n !== current ? { number: n } : {}) });
              setRefused(failed);
              if (!failed) close();
            }}
          >
            {t(card ? 'fleet.card.record' : 'fleet.drivers.saveLicence')}
          </Button>
          {card ? (
            <Button variant="link" icon="close" danger onClick={() => setRefusing(true)}>
              {t('fleet.card.refuse')}
            </Button>
          ) : null}
          {/* 2026-12-30 — the driver opened by their name: the way back in when their phone or their PIN is gone. */}
          {driver ? (
            <Button variant="link" icon="phone" onClick={() => onLetIn(driver.did)}>
              {t('fleet.invite.lost')}
            </Button>
          ) : null}
          <Button variant="link" icon="close" onClick={close}>
            {t('common.cancel')}
          </Button>
        </>
      )}
    </Sheet>
  );
}

/**
 * A CARD TO BE READ, at the width of the sheet. Pressing it opens the photograph at its own size in another
 * tab — never downloaded: it is somebody's licence, and the server holds the only copy.
 *
 * When the bytes cannot be had, this says so in words and says what to do. A grey tile under "the card they
 * sent" would be a claim about evidence that only the thing that fetched it knows to be false.
 */
function DriverCard({ did, mediaId, name, actions, recorded }: { did: string; mediaId: string; name: string; actions: FleetActions; recorded?: boolean }) {
  const t = useT();
  const [gone, setGone] = useState(false);
  useEffect(() => setGone(false), [mediaId]);
  // 2026-11-02 — the card at full size in the slide-up, never in the browser (the owner: "the print function in slide
  // up"): a page with the photograph on it, "Actual size" to read the date off it, Print where it is wanted on paper.
  const paper = usePaper();
  const load = (id: string) => actions.loadDriverCard(did, id) as Promise<{ data: Blob | null; error: unknown }>;
  // The card a date was ALREADY read from is history: if it cannot be shown, nothing is waiting on it.
  if (gone) return recorded ? null : <Note tone="warn" icon="warning" title={t('fleet.card.gone')} detail={t('fleet.card.goneDetail')} />;
  return (
    <>
      {recorded ? <p class="hint">{t('fleet.card.recordedCard')}</p> : null}
      <button
        type="button"
        class="cardphoto"
        title={t('fleet.card.open')}
        aria-label={t('fleet.card.open')}
        onClick={() =>
          paper.show(t('fleet.card.alt', { name }), async () => {
            const r = await load(mediaId);
            // A photograph, whatever type the bytes say: it is shown by an <img>, which runs nothing.
            return !r.error && r.data ? { paper: { kind: 'image', blob: r.data } } : { error: t('fleet.card.gone') };
          })
        }
      >
        <AuthImage mediaId={mediaId} load={load} alt={t('fleet.card.alt', { name })} class="cardphoto__img" onFailed={() => setGone(true)} />
      </button>
      <PaperSheet state={paper} />
    </>
  );
}
