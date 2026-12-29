import { ctag, type CtagTone } from '../../../shared/ui/ctag';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon, Listing } from '../../../shared/ui';
import { useT, type MessageKey } from '../../../shared/i18n';
import { downscaleImage } from '../../../shared/media';
import { uploadFailureSentence, refusalSentence } from '../../../shared/ui/ErrorNote';
import { ConsoleFold } from '../ConsoleFold';
import { BsnCoverNote, IdNumberNote } from '../../../shared/ui/IdNumberNote';
import type { SbgError } from '../../../lib/sbg';
import { CountrySelect } from './CountrySelect';
import { DocumentStrip } from './DocumentStrip';
import { EMPTY_FLEET_FORM, FLEET_PAPERS, fleetCountries, fleetFormBlocker, fleetStep, fleetsInOrder, fleetsWaitingOnMe, papersOf, type FleetForm, type FleetPaperKey, type FleetSetupRow, type FleetStaffStep, type FleetStep } from '../fleets';
import type { TowerActions, TowerState } from '../useTowerApp';
import { amount } from '../queues';
import { stamp } from '../stamp';

/**
 * FLEETS, AND HOW ONE COMES TO BE — the set-up that had no screen.
 *
 * A fleet does not sign itself up: staff register it, and its office then signs in with the code it is given. The
 * server has taken every step of that the whole time — register, papers, a decision, the bond — and nothing in any
 * console did one of them. The seeder did, for the demo fleet. On a server with nothing on it there could be no fleet.
 *
 * It sits with the other people joining (shops, drivers), because it is the same question — who do we let carry for
 * us — and because two of the four steps are somebody waiting on us.
 *
 * TWO PEOPLE. Whoever puts a fleet's papers on record is not the one who approves them: the row says so to that
 * person and offers no button, and the server refuses it anyway.
 *
 * `shown` (2026-12-17, round 4): a fleet asked for from elsewhere on the screen ("Show the fleet" on a fleet office's line under
 * Declarations missing): its row is brought into view and marked "This one" in words, never by a colour alone.
 */
export function FleetsPanel({ state, actions, shown }: { state: TowerState; actions: TowerActions; shown?: { did: string; at: number } | null }) {
  const t = useT();
  const rows = state.fleets;

  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.fleets.title')}</span>
        {/* Null is "not read yet" and must never render as a zero. */}
        {rows === null ? null : <span class="ctbl__sub">{t('tower.fleets.count', { n: rows.length, waiting: fleetsWaitingOnMe(rows) ?? 0 })}</span>}
      </div>
      <p class="cons__lede">{t('tower.fleets.lede')}</p>

      {state.fleetNote ? (
        state.fleetNote.tone === 'ok' ? (
          <p class="twr-done">
            <Icon name="check" size={16} />
            {state.fleetNote.text}
          </p>
        ) : (
          <p class="cerr" role="alert">
            {state.fleetNote.text}
          </p>
        )
      ) : null}

      <RegisterFleet state={state} actions={actions} />

      {rows === null ? (
        <p class="cons__empty">{t('tower.fleets.loading')}</p>
      ) : rows.length === 0 ? (
        <p class="cons__empty">{t('tower.fleets.none')}</p>
      ) : (
        <table class="ctbl ctbl--stack">
          <thead>
            <tr>
              <th>{t('tower.fleets.col.fleet')}</th>
              <th>{t('tower.fleets.col.numbers')}</th>
              <th>{t('tower.fleets.col.stands')}</th>
            </tr>
          </thead>
          <tbody>
            {fleetsInOrder(rows).map((row) => (
              <FleetRow key={row.did} row={row} state={state} actions={actions} marked={row.did === shown?.did} askedAt={shown?.at} />
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

const FIELD_LABEL: Record<keyof FleetForm, MessageKey> = {
  companyName: 'tower.fleets.f.companyName',
  jurisdiction: 'tower.fleets.f.jurisdiction',
  contactPhone: 'tower.fleets.f.contactPhone',
  ownerFullName: 'tower.fleets.f.ownerFullName',
  ownerNationalId: 'tower.fleets.f.ownerNationalId',
  depotAddress: 'tower.fleets.f.depotAddress',
  businessRegistrationNo: 'tower.fleets.f.businessRegistrationNo',
  transportOperatorLicence: 'tower.fleets.f.transportOperatorLicence',
  taxId: 'tower.fleets.f.taxId',
};

/** The form a fleet is registered with. Folded shut: on most days nobody is registering one. */
function RegisterFleet({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const [form, setForm] = useState<FleetForm>(EMPTY_FLEET_FORM);
  const [open, setOpen] = useState(false);
  // 2026-12-05 — the owner's number is a card's or passport's from another country (asked once the server took it for a BSN).
  const [foreign, setForeign] = useState(false);
  const [refusal, setRefusal] = useState<SbgError | null>(null);
  const countries = fleetCountries(state.catalogue);
  // One country switched on is the answer; nobody should have to pick the only thing on a list.
  const filled: FleetForm = form.jurisdiction || countries.length !== 1 ? form : { ...form, jurisdiction: countries[0].code };
  const blocker = fleetFormBlocker(filled);
  const busy = state.busyId === 'fleet-new';
  const field = (key: Exclude<keyof FleetForm, 'jurisdiction'>, extra: { inputMode?: 'tel'; autoComplete?: string } = {}) => (
    <label class="twr-knob cfield">
      <span class="cfield__label">{t(FIELD_LABEL[key])}</span>
      <input class="cinput" value={form[key]} disabled={busy} inputMode={extra.inputMode} autoComplete={extra.autoComplete ?? 'off'} onInput={(e) => setForm({ ...form, [key]: e.currentTarget.value })} />
    </label>
  );

  return (
    <ConsoleFold title={t('tower.fleets.newTitle')} hint={t('tower.fleets.newHint')} open={open} onOpenChange={setOpen}>
      {countries.length === 0 ? (
        <p class="cons__empty">{t('tower.fleets.noCountry')}</p>
      ) : (
        <>
          <div class="twr-knobs__row">
            {field('companyName')}
            {countries.length > 1 ? (
              <div class="twr-knob">
                <CountrySelect value={form.jurisdiction} onChange={(jurisdiction) => setForm({ ...form, jurisdiction })} label={t('tower.fleets.f.jurisdiction')} options={countries} />
              </div>
            ) : null}
            {field('contactPhone', { inputMode: 'tel' })}
            {field('depotAddress')}
            {field('ownerFullName')}
            {field('ownerNationalId')}
            {field('businessRegistrationNo')}
            {field('transportOperatorLicence')}
            {field('taxId')}
          </div>
          <IdNumberNote look="console" country={filled.jurisdiction} typed={filled.ownerNationalId} error={refusal} foreign={foreign} onForeign={setForeign} />
          <p class="chint">{t('tower.fleets.newPhoneHint')}</p>
          <div class="twr-panelend">
            <button
              type="button"
              class="cbtn cbtn--primary"
              disabled={busy || blocker !== null}
              onClick={async () => {
                setRefusal(null);
                if (!(await actions.registerFleet(filled, { ownerForeignDocument: foreign, onRefused: setRefusal }))) return;
                setForm(EMPTY_FLEET_FORM);
                setForeign(false);
                setOpen(false);
              }}
            >
              {t('tower.fleets.register')}
            </button>
            {blocker ? <span class="ctbl__sub">{t('tower.fleets.stillNeeded', { what: t(FIELD_LABEL[blocker]) })}</span> : null}
          </div>
        </>
      )}
    </ConsoleFold>
  );
}

const STEP_TAG: Record<FleetStep, { tone: CtagTone; key: MessageKey }> = {
  papers: { tone: 'warn', key: 'tower.fleets.step.papers' },
  theirs: { tone: 'info', key: 'tower.fleets.step.theirs' },
  approve: { tone: 'warn', key: 'tower.fleets.step.approve' },
  colleague: { tone: 'info', key: 'tower.fleets.step.colleague' },
  bond: { tone: 'warn', key: 'tower.fleets.step.bond' },
  active: { tone: 'ok', key: 'tower.fleets.step.active' },
  // 2026-12-07 — stopped by staff (W5): said in words, not by the tag's look alone.
  stopped: { tone: 'danger', key: 'tower.fleets.step.stopped' },
  suspended: { tone: 'danger', key: 'tower.fleets.step.suspended' },
};
const PAPER_LABEL: Record<FleetPaperKey, MessageKey> = {
  businessRegCertRef: 'tower.fleets.paper.registration',
  operatorLicenceRef: 'tower.fleets.paper.licence',
  ownerIdRef: 'tower.fleets.paper.ownerId',
  proofOfAddressRef: 'tower.fleets.paper.address',
};

function FleetRow({ row, state, actions, marked = false, askedAt }: { row: FleetSetupRow; state: TowerState; actions: TowerActions; marked?: boolean; askedAt?: number }) {
  const t = useT();
  // 2026-12-17 — asked for from elsewhere on the screen: into view, once each time it is asked.
  const top = useRef<HTMLTableRowElement>(null);
  useEffect(() => {
    if (marked) setTimeout(() => top.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }), 0);
  }, [marked, askedAt]);
  const step = fleetStep(row);
  const busy = state.busyId === row.did;
  const [pictures, setPictures] = useState<Partial<Record<FleetPaperKey, string>>>({});
  const [why, setWhy] = useState<string | null>(null);
  // Why a picture just chosen cannot go, under the four pickers (2026-11-02).
  const [pickSaid, setPickSaid] = useState<string | null>(null);
  const allFour = FLEET_PAPERS.every(([key]) => Boolean(pictures[key]));

  /*
   * MADE SMALLER HERE, as every photograph is (2026-11-02). Read raw, a scan or a phone photo of a paper was nearly always
   * over the 500 KB the server takes, refused only after all four had been chosen, in the server's words. 1600 pixels on
   * the long side keeps an ID card's print readable, as the identity check does.
   */
  const pick = async (key: FleetPaperKey, file: File | null) => {
    setPickSaid(null);
    if (!file) return;
    try {
      const { dataUrl } = await downscaleImage(file, { maxEdge: 1600, quality: 0.8, thumbEdge: 0 });
      setPictures((p) => ({ ...p, [key]: dataUrl }));
    } catch (e) {
      setPictures((p) => ({ ...p, [key]: undefined }));
      setPickSaid(uploadFailureSentence(e, 'photo'));
    }
  };

  return (
    <>
      <tr ref={top} aria-current={marked ? 'true' : undefined}>
        <td>
          <div class="ctbl__strong">
            {row.companyName}
            {marked ? (
              <>
                {' '}
                <span class={ctag('info')}>{t('tower.fleets.thisOne')}</span>
              </>
            ) : null}
            {/* 2026-12-29 — a business waits for this fleet: said in a word beside its name, and by whom under it. */}
            {row.invitedBy?.length ? (
              <>
                {' '}
                <span class={ctag('info')}>{t('tower.fleets.invited')}</span>
              </>
            ) : null}
          </div>
          {row.invitedBy?.length ? <div class="ctbl__sub">{t('tower.fleets.invitedBy', { names: row.invitedBy.join(', ') })}</div> : null}
          <div class="ctbl__sub">
            {row.contactPhone}
            {row.jurisdiction ? ` · ${row.jurisdiction}` : ''}
          </div>
          {row.contactPhoneAsTold ? <div class="ctbl__sub">{t('tower.fleets.phoneAsTold')}</div> : null}
          {row.depotAddress ? <div class="ctbl__sub">{row.depotAddress}</div> : null}
          {row.signedUpAt ? <div class="ctbl__sub">{t('tower.fleets.signedUp', { date: row.signedUpAt.slice(0, 10) })}</div> : null}
        </td>
        <td class="ctbl__sub">
          <span class="ctbl__lbl">{t('tower.fleets.col.numbers')}</span>
          <div class="ctbl__mono">{row.requirements.businessRegistrationNo}</div>
          <div class="ctbl__mono">{row.requirements.transportOperatorLicence}</div>
          <div class="ctbl__mono">{row.requirements.taxId}</div>
        </td>
        <td>
          <span class="ctbl__lbl">{t('tower.fleets.col.stands')}</span>
          <span class={ctag(STEP_TAG[step].tone)}>{t(STEP_TAG[step].key)}</span>
        </td>
      </tr>
      <tr class="ctbl__editor">
        <td colSpan={3}>
          {step === 'papers' ? (
            <>
              {row.refused ? (
                <p class="cerr">
                  <b>{t('tower.fleets.sentBack', { by: row.refused.by ?? t('tower.fleets.aColleague') })}</b> {row.refused.reason}
                </p>
              ) : null}
              <p class="chint">{t('tower.fleets.papersHint')}</p>
              <BsnCoverNote look="console" country={row.jurisdiction} />
              <div class="twr-knobs__row">
                {FLEET_PAPERS.map(([key]) => (
                  <label class="twr-knob cfield" key={key}>
                    <span class="cfield__label">
                      {t(PAPER_LABEL[key])}
                      {pictures[key] ? ` · ${t('tower.fleets.chosen')}` : ''}
                    </span>
                    <input id={`fleet-${key}-${row.did}`} class="cinput" type="file" data-upload="photo" accept="image/*" disabled={busy} onChange={(e) => void pick(key, (e.target as HTMLInputElement).files?.[0] ?? null)} />
                  </label>
                ))}
              </div>
              {pickSaid ? <p class="cerr" role="alert">{pickSaid}</p> : null}
              <div class="twr-panelend">
                <button
                  type="button"
                  class="cbtn cbtn--primary cbtn--sm"
                  disabled={busy || !allFour}
                  onClick={async () => {
                    if (await actions.putFleetPapers(row.did, pictures as Record<FleetPaperKey, string>)) setPictures({});
                  }}
                >
                  {t('tower.fleets.putOnRecord')}
                </button>
                {!allFour ? <span class="ctbl__sub">{t('tower.fleets.allFour')}</span> : null}
              </div>
            </>
          ) : null}

          {step === 'theirs' ? (
            <>
              {row.refused ? (
                <p class="cerr">
                  <b>{t('tower.fleets.sentBack', { by: row.refused.by ?? t('tower.fleets.aColleague') })}</b> {row.refused.reason}
                </p>
              ) : null}
              <p class="chint">{t('tower.fleets.theirsHint')}</p>
            </>
          ) : null}

          {step === 'approve' || step === 'colleague' ? (
            <>
              {/* Open on the row: approving a fleet without having looked at its licence is a rubber stamp. */}
              {/* 2026-12-14 — through the fleet's own door: staff who check papers, in its country, while they wait for a decision. */}
              <DocumentStrip
                refs={papersOf(row)}
                state={state}
                actions={actions}
                load={(mediaId, variant) => {
                  const client = actions.client();
                  return client ? client.api.fleetPaperBlob(row.did, mediaId, variant) : Promise.resolve({ data: null, error: 'offline' });
                }}
                emptyKey="tower.fleets.nothingToSee"
                titleKey="tower.fleets.onRecord"
              />
              <p class="chint">
                {/* Papers the fleet sent itself were entered by nobody here: one of us looks, and that is the second person. */}
                {row.signedUpAt && !row.papers?.enteredBy
                  ? t('tower.fleets.sentByFleet', { date: row.papers?.submittedAt.slice(0, 10) ?? '' })
                  : t('tower.fleets.enteredBy', { by: row.papers?.enteredBy ?? t('tower.fleets.aColleague'), date: row.papers?.submittedAt.slice(0, 10) ?? '' })}{' '}
                {step === 'colleague' ? t('tower.fleets.notYours') : ''}
              </p>
              <span class="twr-clear__act">
                {step === 'approve' ? (
                  <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy} onClick={() => void actions.decideFleet(row.did, true)}>
                    {/* Not "Let them in": approving its papers lets nobody in — the bond does. */}
                    {t('tower.fleets.approve')}
                  </button>
                ) : null}
                {/* Taking one's own entry back is not approving it: whoever put them on record may send them back too. */}
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} aria-expanded={why != null} onClick={() => setWhy(why == null ? '' : null)}>
                  {t('tower.fleets.sendBack')}
                </button>
              </span>
              {why != null ? (
                <>
                  <label class="cfield">
                    <span class="cfield__label">{t('tower.fleets.whyLabel')}</span>
                    <textarea class="ctextarea" rows={2} value={why} disabled={busy} onInput={(e) => setWhy((e.target as HTMLTextAreaElement).value)} />
                  </label>
                  <span class="twr-clear__act">
                    <button
                      type="button"
                      class="cbtn cbtn--danger cbtn--sm"
                      disabled={busy || !why.trim()}
                      onClick={() => {
                        void actions.decideFleet(row.did, false, why.trim());
                        setWhy(null);
                      }}
                    >
                      {t('tower.fleets.sendBackConfirm')}
                    </button>
                    <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => setWhy(null)}>
                      {t('common.close')}
                    </button>
                  </span>
                </>
              ) : null}
            </>
          ) : null}

          {step === 'bond' ? (
            <>
              <p class="chint">{t('tower.fleets.bondHint')}</p>
              <div class="twr-panelend">
                <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy} onClick={() => void actions.recordFleetBond(row.did)}>
                  {t('tower.fleets.recordBond')}
                </button>
              </div>
            </>
          ) : null}

          {(step === 'active' || step === 'stopped') && row.loginCode ? (
            <p class="chint">
              {t('tower.fleets.codeIs')} <b class="ctbl__mono">{row.loginCode}</b> — {t('tower.fleets.codeHint')}
            </p>
          ) : (step === 'active' || step === 'stopped') && row.codeRotatedAt ? (
            // 2026-12-09 — replaced by staff since (w2-fleet 2): the fleet's alone now; said so, never left out in silence.
            <p class="chint">{t('tower.fleets.codeTheirs', { when: stamp(row.codeRotatedAt) })}</p>
          ) : null}

          {step === 'active' || step === 'stopped' ? <FleetStop row={row} state={state} actions={actions} /> : null}
          {/* 2026-12-07 — a closed account keeps its staff history: who stopped it and why, before its owner closed it, is read
              here and nowhere else (the review of W5). Nothing to stop or lift on it. */}
          {step === 'suspended' ? <FleetStaffHistory did={row.did} actions={actions} /> : null}
        </td>
      </tr>
    </>
  );
}

/**
 * 2026-12-07 — STOP A FLEET, OR LET IT WORK AGAIN (the owner: "Still many weaknesses, fix them as well", W5). It replaced a bare
 * "suspend" that took no reason, named nobody, told nobody and had no way back. Stopped, a fleet takes on nothing new and finishes
 * what it carries; its office is shown why, its drivers only that it is stopped. Who did it is kept in its staff history, which
 * only staff read.
 */
function FleetStop({ row, state, actions }: { row: FleetSetupRow; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const stopped = row.stopped;
  const when = (iso: string) => stamp(iso);
  return (
    <>
      {stopped ? (
        <p class="chint">
          {stopped.by
            ? t('tower.fleets.stop.stoppedBy', { when: when(stopped.at), name: stopped.by, reason: stopped.reason })
            : t('tower.fleets.stop.stoppedNoName', { when: when(stopped.at), reason: stopped.reason })}
        </p>
      ) : null}
      {/* Keyed by the stop (the review of W5): an open History closes when a stop is made or lifted, and is read again when
          next opened, so it never says "nobody has stopped this fleet" under the stop just made. */}
      <FleetStaffHistory key={stopped?.at ?? 'none'} did={row.did} actions={actions} />
      {/* Keyed by what it does, and by the stop it lifts: a stop made by somebody else meanwhile turns it into "Let it work again"
          with empty words, so words written to stop a fleet are never sent as why it may work again; and a stop made again since
          empties it too, so words about the old one are never sent for the new one (the second review of W5). The server is told
          which stop it lifts, and refuses another. */}
      <FleetStopAct key={stopped ? `again:${stopped.at}` : 'stop'} again={Boolean(stopped)} stoppedAt={stopped?.at} row={row} state={state} actions={actions} />
    </>
  );
}

function FleetStopAct({ again, stoppedAt, row, state, actions }: { again: boolean; stoppedAt?: string; row: FleetSetupRow; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const busy = state.busyId === row.did;
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState('');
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
          {t(again ? 'tower.fleets.stop.againAsk' : 'tower.fleets.stop.ask')}
        </button>
      </span>
      {open ? (
        <>
          <label class="cfield">
            <span class="cfield__label">{t(again ? 'tower.fleets.stop.againWhy' : 'tower.fleets.stop.why')}</span>
            <textarea class="ctextarea" rows={2} value={why} disabled={busy} onInput={(e) => setWhy((e.target as HTMLTextAreaElement).value)} />
          </label>
          <p class="chint">{t(again ? 'tower.fleets.stop.againNote' : 'tower.fleets.stop.note')}</p>
          {refusal ? (
            <p class="cerr" role="alert">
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
                const r = again ? await actions.letFleetWorkAgain(row.did, said, row.companyName, stoppedAt) : await actions.stopFleet(row.did, said, row.companyName);
                setRefusal(r);
                if (r) return;
                setOpen(false);
                setWhy('');
              }}
            >
              {t(again ? 'tower.fleets.stop.againDo' : 'tower.fleets.stop.do')}
            </button>
          </span>
        </>
      ) : null}
    </>
  );
}

/** What each step of a fleet's staff history is called — a new sign-in code is never said as "let work again" (w2-fleet 2). */
const HISTORY_STEP: Record<FleetStaffStep['act'], MessageKey> = {
  stopped: 'tower.fleets.historyStep.stopped',
  workAgain: 'tower.fleets.historyStep.workAgain',
  codeRotated: 'tower.fleets.historyStep.codeRotated',
  finalSettlement: 'tower.fleets.historyStep.finalSettlement',
  finalSettlementDeclined: 'tower.fleets.historyStep.finalSettlementDeclined',
};

/**
 * 2026-12-07 — A FLEET'S STAFF HISTORY (W5): every stop and every way back, when, by whom and why, newest first. Read for this
 * fleet each time History is opened, so it says what happened since, and held by this row alone; an answer to an older opening
 * is dropped.
 */
function FleetStaffHistory({ did, actions }: { did: string; actions: TowerActions }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [steps, setSteps] = useState<FleetStaffStep[] | null>(null);
  const [asking, setAsking] = useState(false);
  const [refusal, setRefusal] = useState<SbgError | null>(null);
  const asked = useRef(0);
  const read = async () => {
    const mine = ++asked.current;
    setAsking(true);
    setRefusal(null);
    // What an earlier opening read is not shown as now: a read that then fails would leave it beside the error, saying "none".
    setSteps(null);
    const r = await actions.fleetStaffHistory(did);
    if (mine !== asked.current) return;
    setAsking(false);
    if (!r) return;
    if (Array.isArray(r)) setSteps(r);
    else setRefusal(r);
  };
  const when = (iso: string) => stamp(iso);
  // 2026-12-09 — a final settlement says what was paid, and who proposed it; `by` is who approved or declined it (w4-fleet).
  const what = (s: FleetStaffStep) =>
    t(HISTORY_STEP[s.act] ?? 'tower.fleets.historyStep.workAgain', { amount: amount(s.amount, s.currency), proposedBy: s.proposedBy ?? '' });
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
          {t('tower.fleets.history')}
        </button>
      </span>
      {open ? (
        <>
          <p class="chint">{t('tower.fleets.historyNote')}</p>
          {refusal ? (
            <p class="cerr" role="alert">
              {refusalSentence(refusal)}
            </p>
          ) : null}
          {steps === null ? (
            asking ? (
              <p class="cons__empty">{t('tower.queues.loading')}</p>
            ) : null
          ) : steps.length === 0 ? (
            <p class="cons__empty">{t('tower.fleets.historyNone')}</p>
          ) : (
            <Listing rows={steps} words={(s) => [what(s), s.by, s.reason, when(s.at)]}>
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
                          <div class="ctbl__strong">{what(s)}</div>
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
