import { ctag } from '../../../shared/ui/ctag';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { Fragment } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Icon, Listing } from '../../../shared/ui';
import { useT, type MessageKey } from '../../../shared/i18n';
import { stamp, stampDay, stampsIn } from '../stamp';
import { ConsoleDetail } from '../ConsoleDetail';
import { ConsolePick } from '../ConsolePick';
import { closedLine, doneBlocker, eventLine, HOLD_KIND, kindCountLine, kindWords, openFor, RECHECK_CHOICES, severityTone, type CaseListName, type FlagCaseRow } from '../cases';
import { TamperPanel } from './TamperPanel';
import { BagsWaitingPanel } from './BagsWaitingPanel';
import { LeftAboardPanel } from './LeftAboardPanel';
import { lostLine, lostReasonBlocker, SEARCH_KIND, type LostParcelRow } from '../lost';
import type { TowerActions, TowerState } from '../useTowerApp';

/**
 * WHAT IS ON FIRE, AS CASES (the user, 2026-10-18).
 *
 * Every automatic flag is a case here: who has it, how long it has waited, what was done. The most pressing first —
 * escalated, then nobody's, then the most severe. A case whose flag went away closes itself; one a person closes needs a
 * reason and a time to look again, and comes back as a following case if the flag is still there then.
 *
 * A network has thousands of flags. The kinds above the list are the counts of ALL of them and the way to work through
 * one kind; the list is at most a page, and says so when it is cut.
 *
 * 2026-12-24 — THE LIST IS A TABLE, AND THE CASE THAT IS OPEN SAYS WHICH ONE IT IS (standard.css; the owner: "Am getting a bit lost
 * on the console pages"). A case was a card of three lines, each in a size and a colour of its own, and under the list the same
 * words came again with no name over them. Now: the priority (a shape and a word), the case, what it is about, how long it has
 * been open and who has it, each in its column under a heading that stays; the open case under a heading with its name, its
 * fields as facts and what happened to it a moment a line. A time is written one way, on the reader's clock (stamp.ts).
 */
/** 2026-12-21 — a record the console's bar asked a screen to open (ConsoleBar.tsx), by its id; `seq` asks again for the same one. */
export function CasesScreen({ state, actions, asked }: { state: TowerState; actions: TowerActions; asked?: { id: string; seq: number } | null }) {
  const t = useT();
  const rows = state.cases;
  const closed = state.caseWhich === 'closed';
  // The case open beside the list, as last read. Held here too: one somebody takes leaves the first page of the live list,
  // and must not vanish from under the person who just took it.
  const [held, setHeld] = useState<FlagCaseRow | null>(null);
  const open = held ? (rows?.find((c) => c.caseId === held.caseId) ?? held) : null;
  // The case the bar found: opened beside the list once the list holds it.
  useEffect(() => {
    const row = asked ? rows?.find((c) => c.caseId === asked.id) : undefined;
    if (row) setHeld(row);
  }, [asked?.seq, rows]);
  const total = state.casesTotal ?? rows?.length ?? 0;
  // Another list, or another kind: what was open beside the old one is put away.
  const pick = (which: CaseListName, kind: string | null) => {
    setHeld(null);
    actions.caseFilter(which, kind);
  };
  const lists: Array<{ which: CaseListName; key: MessageKey }> = [
    { which: 'live', key: 'tower.cases.live' },
    { which: 'taken', key: 'tower.cases.taken' },
    { which: 'closed', key: 'tower.cases.closed' },
  ];

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.cases.title')}</h1>
        <p class="cons__lede">{t('tower.cases.lede')}</p>
      </header>

      {state.caseKinds && state.caseKinds.length > 1 ? (
        <nav class="twr-sisters" aria-label={t('tower.cases.pickKind')}>
          <button type="button" class={`twr-sister${state.caseKind === null ? ' twr-sister--on' : ''}`} aria-pressed={state.caseKind === null} onClick={() => pick(state.caseWhich, null)}>
            <span class="twr-sister__n">{t('tower.cases.allKinds')}</span>
            <span class="twr-sister__m">{t('tower.cases.kindCount', { n: state.caseKinds.reduce((n, k) => n + k.count, 0) })}</span>
          </button>
          {state.caseKinds.map((k) => (
            <button
              key={k.kind}
              type="button"
              class={`twr-sister${state.caseKind === k.kind ? ' twr-sister--on' : ''}`}
              aria-pressed={state.caseKind === k.kind}
              onClick={() => pick(state.caseWhich, k.kind)}
            >
              <span class="twr-sister__n">{kindWords(k.kind, t)}</span>
              <span class={k.escalated ? 'twr-sister__m cerr' : 'twr-sister__m'}>{kindCountLine(k, t)}</span>
            </button>
          ))}
        </nav>
      ) : null}

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">
            {state.caseWhich === 'closed'
              ? t('tower.cases.closedCount', { n: total })
              : state.caseWhich === 'taken'
                ? t('tower.cases.takenCount', { n: total, waiting: state.casesWaiting ?? 0 })
                : t('tower.cases.count', { n: total, waiting: state.casesWaiting ?? 0 })}
          </span>
          <span class="twr-panelend">
            {lists.map((l) => (
              <button
                key={l.which}
                type="button"
                class={`cbtn cbtn--ghost cbtn--sm${state.caseWhich === l.which ? ' cbtn--on' : ''}`}
                aria-pressed={state.caseWhich === l.which}
                onClick={() => pick(l.which, null)}
              >
                {t(l.key)}
              </button>
            ))}
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => void actions.refresh()} disabled={state.loading}>
              <Icon name="refresh" size={16} />
              {t('tower.hazards.refresh')}
            </button>
          </span>
        </div>
        {state.caseError ? <p class="cerr"><Abbreviated text={state.caseError} /></p> : null}
        {rows && rows.length < total ? <p class="chint">{t(closed ? 'tower.cases.closedCut' : 'tower.cases.cut', { shown: rows.length })}</p> : null}
        {closed ? <p class="chint">{t('tower.cases.closedKept')}</p> : null}
        {rows === null ? (
          <p class="cons__empty">{t('tower.queues.loading')}</p>
        ) : rows.length === 0 ? (
          <div class="cons__empty">
            <p class="cons__emptyt">{t(closed ? 'tower.cases.closedEmptyTitle' : 'tower.cases.emptyTitle')}</p>
            <p>{t(closed ? 'tower.cases.closedEmptyBody' : 'tower.cases.emptyBody')}</p>
          </div>
        ) : (
          <Listing rows={rows} words={(c) => [c.caseId, c.kind, kindWords(c.kind, t), c.subject, c.detail, c.severity, c.state]}>
            {(shown) => (
          <div class="twr-queue">
            <table class="ctbl ctbl--stack">
              <thead>
                <tr>
                  <th>{t('tower.cases.col.priority')}</th>
                  <th>{t('tower.cases.col.case')}</th>
                  <th>{t('tower.cases.col.about')}</th>
                  <th class="ctbl__num">{t(closed ? 'tower.cases.closed' : 'tower.cases.col.open')}</th>
                  <th>{t(closed ? 'tower.cases.happened' : 'tower.cases.col.who')}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((c) => (
                  <tr key={c.caseId} class={held?.caseId === c.caseId ? 'is-open' : undefined} onClick={() => setHeld(c)}>
                    <td>
                      <span class="ctbl__lbl">{t('tower.cases.col.priority')}</span>
                      <span class={ctag(severityTone(c.severity))}>{t(`tower.cases.severity.${c.severity}` as never)}</span>
                    </td>
                    <td class="twr-queue__what">
                      <span class="ctbl__lbl">{t('tower.cases.col.case')}</span>
                      {/* The name is the control: the keyboard opens the case by it, the pointer by the whole row. */}
                      <button type="button" class="ctbl__pick ctbl__lead" aria-pressed={held?.caseId === c.caseId} onClick={() => setHeld(c)}>
                        {kindWords(c.kind, t)}
                      </button>
                      <div class="ctbl__sub">{stampsIn(c.detail)}</div>
                    </td>
                    <td>
                      <span class="ctbl__lbl">{t('tower.cases.col.about')}</span>
                      <span class="ctbl__mono">{c.subject}</span>
                    </td>
                    <td class="ctbl__num">
                      <span class="ctbl__lbl">{t(closed ? 'tower.cases.closed' : 'tower.cases.col.open')}</span>
                      {closed ? stamp(c.closedAt) : openFor(c.openHours, t)}
                    </td>
                    <td>
                      <span class="ctbl__lbl">{t(closed ? 'tower.cases.happened' : 'tower.cases.col.who')}</span>
                      {closed ? closedLine(c, t) : <CaseOwner row={c} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
            )}
          </Listing>
        )}
      </section>

      {state.lostParcels && state.lostParcels.length ? <LostPanel rows={state.lostParcels} state={state} actions={actions} /> : null}

      {open ? <CaseDetail row={open} state={state} actions={actions} onActed={(r) => setHeld({ ...open, ...r })} onClose={() => setHeld(null)} /> : null}
    </>
  );
}

/**
 * DECLARED LOST (the user, 2026-10-18): the parcels lost now, and those found again in the last thirty days. One that
 * turns up is marked found here, with where it was and in whose hands — and carries on from where it was lost.
 */
function LostPanel({ rows, state, actions }: { rows: LostParcelRow[]; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const [finding, setFinding] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const day = (iso: string) => stampDay(iso);
  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.lost.title', { n: rows.filter((r) => r.status === 'Lost').length })}</span>
      </div>
      <p class="chint">{t('tower.lost.lede')}</p>
      <Listing rows={rows} words={(r) => [r.parcelId, r.from, r.to, r.status, r.reason, r.foundNote]}>
        {(shown) => (
      <div class="crows">
        {shown.map((r) => (
          <div class="crow" key={r.parcelId}>
            <span class="crow__body">
              <span class="crow__top">
                <span class={ctag(r.status === 'Lost' ? 'danger' : 'ok')}>{t(r.status === 'Lost' ? 'tower.lost.isLost' : 'tower.lost.isFound')}</span>
                <span class="ctbl__mono">{r.parcelId}</span>
                {r.from || r.to ? <span class="ctbl__sub">{[r.from, r.to].filter(Boolean).join(' → ')}</span> : null}
              </span>
              <span class="crow__sub">{lostLine(r, t, day)}</span>
              <span class="crow__sub">{r.status === 'Lost' ? r.reason : r.foundNote}</span>
              {finding === r.parcelId ? (
                <span class="crow__sub" style="display:block;margin-top:8px">
                  <label class="cfield">
                    <span class="cfield__label">{t('tower.lost.foundLabel')}</span>
                    <textarea class="cinput" rows={2} maxLength={300} value={note} onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)} />
                  </label>
                  <span class="twr-panelend">
                    <button
                      type="button"
                      class="cbtn cbtn--primary cbtn--sm"
                      disabled={state.caseBusy === r.parcelId || note.trim().length < 3}
                      onClick={async () => {
                        if (await actions.lostAct(r.parcelId, 'found', note.trim())) {
                          setFinding(null);
                          setNote('');
                        }
                      }}
                    >
                      {t('tower.lost.foundConfirm')}
                    </button>
                    <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setFinding(null)}>
                      {t('tower.lost.notNow')}
                    </button>
                  </span>
                </span>
              ) : null}
            </span>
            {r.status === 'Lost' && finding !== r.parcelId ? (
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => { setFinding(r.parcelId); setNote(''); }}>
                {t('tower.lost.foundCta')}
              </button>
            ) : null}
          </div>
        ))}
      </div>
        )}
      </Listing>
    </section>
  );
}

/**
 * Who has a case: their name; or that nobody does, with a tag — the square, the word — once it waited past its time. Never the
 * whole line in a coloured box: a box that size said "an error" about a case that is only late.
 */
function CaseOwner({ row }: { row: Pick<FlagCaseRow, 'state' | 'owner' | 'escalatedAt'> }) {
  const t = useT();
  if (row.state === 'taken' && row.owner) return <span>{row.owner.name}</span>;
  return (
    <span class="twr-who">
      {t('tower.cases.who.nobody')}
      {row.escalatedAt ? <span class={ctag('danger')}>{t('tower.cases.act.escalated')}</span> : null}
    </span>
  );
}

/** One case: its history, and what can be done with it now — nothing, once it is closed. */
function CaseDetail({ row, state, actions, onActed, onClose }: { row: FlagCaseRow; state: TowerState; actions: TowerActions; onActed: (r: FlagCaseRow) => void; onClose: () => void }) {
  const t = useT();
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [recheck, setRecheck] = useState<number>(24);
  const [closing, setClosing] = useState(false);
  // The search case: what was found decides between closing it and declaring the parcel lost.
  const [declaring, setDeclaring] = useState(false);
  const [looked, setLooked] = useState('');
  const search = row.kind === SEARCH_KIND;
  // Round 35 — a held unit: its case closes only by the release, from the panel below.
  const hold = row.kind === HOLD_KIND;
  const busy = state.caseBusy === row.caseId || state.caseBusy === row.subject;
  const blocker = doneBlocker(reason, recheck, t);
  const live = row.state === 'open' || row.state === 'taken';
  // Every act answers with the case as it now is; that is what stays open here.
  const act = async (what: 'take' | 'let-go' | 'note' | 'done', body?: Record<string, unknown>) => {
    const r = await actions.caseAct(row.caseId, what, body);
    if (r) onActed(r);
    return r;
  };

  return (
    <ConsoleDetail openKey={row.caseId} title={`${kindWords(row.kind, t)} · ${row.subject}`} onClose={onClose}>
      <section class="cons__panel">
        {/* The fields of this one case, each under its name: the same words as the columns of the list above. */}
        <p>{stampsIn(row.detail)}</p>
        {row.follows ? <p class="chint">{t('tower.cases.follows')}</p> : null}
        <dl class="cons__facts" data-case-facts>
          <div class="cons__fact">
            <dt class="cons__factk">{t('tower.cases.col.priority')}</dt>
            <dd class="cons__factv">
              <span class={ctag(severityTone(row.severity))}>{t(`tower.cases.severity.${row.severity}` as never)}</span>
            </dd>
          </div>
          <div class="cons__fact">
            <dt class="cons__factk">{t('tower.cases.col.about')}</dt>
            <dd class="cons__factv ctbl__mono">{row.subject}</dd>
          </div>
          <div class="cons__fact">
            <dt class="cons__factk">{t('tower.cases.act.opened')}</dt>
            <dd class="cons__factv">
              {stamp(row.openedAt)} · {t('tower.cases.openFor', { time: openFor(row.openHours, t) })}
            </dd>
          </div>
          <div class="cons__fact">
            <dt class="cons__factk">{t(live ? 'tower.cases.col.who' : 'tower.cases.closed')}</dt>
            <dd class="cons__factv">{live ? <CaseOwner row={row} /> : `${stamp(row.closedAt)} · ${closedLine(row, t)}`}</dd>
          </div>
        </dl>
        {/* What happened, a moment a line: the times under each other, each written the one way the console writes a time. */}
        <h3 class="cons__sub">{t('tower.cases.happened')}</h3>
        <dl class="twr-moments" data-case-moments>
          {row.history.map((e, i) => (
            <Fragment key={i}>
              <dt class="twr-moments__at">{stamp(e.at)}</dt>
              <dd class="twr-moments__what">{eventLine(e, t)}</dd>
            </Fragment>
          ))}
        </dl>
        <p class="chint">{t('tower.cases.yourClock')}</p>
        {live ? (
          <div class="twr-panelend">
            {row.state === 'taken' ? (
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => void act('let-go')}>
                {t('tower.cases.letGo')}
              </button>
            ) : (
              <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy} onClick={() => void act('take')}>
                {t('tower.cases.take')}
              </button>
            )}
            {!hold ? (
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => setClosing((x) => !x)}>
                {t('tower.cases.closeCta')}
              </button>
            ) : null}
            {search ? (
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => setDeclaring((x) => !x)}>
                {t('tower.lost.declareCta')}
              </button>
            ) : null}
          </div>
        ) : null}
      </section>

      {hold ? <TamperPanel subject={row.subject} live={live} state={state} actions={actions} onReleased={onClose} /> : null}
      {/* 2026-11-06 — closed bags waiting long: offered straight to a driver staff choose. */}
      {live && row.kind === 'Bags_Waiting' ? <BagsWaitingPanel caseId={row.caseId} state={state} actions={actions} /> : null}
      {/* 2026-12-17 — cargo after a shift: the bags the driver kept aboard with why, and from when each is chased (E13). */}
      {live && row.kind === 'Cargo_After_Shift' ? <LeftAboardPanel caseId={row.caseId} actions={actions} /> : null}

      {live && search && declaring ? (
        <section class="cons__panel">
          <p class="chint">{t('tower.lost.declareLede')}</p>
          <label class="cfield">
            <span class="cfield__label">{t('tower.lost.reasonLabel')}</span>
            <textarea class="cinput" rows={3} maxLength={500} value={looked} onInput={(e) => setLooked((e.target as HTMLTextAreaElement).value)} />
          </label>
          {looked && lostReasonBlocker(looked, t) ? <p class="cerr">{lostReasonBlocker(looked, t)}</p> : null}
          <div class="twr-panelend">
            <button
              type="button"
              class="cbtn cbtn--danger cbtn--sm"
              disabled={busy || Boolean(lostReasonBlocker(looked, t))}
              onClick={async () => {
                if (await actions.lostAct(row.subject, 'lost', looked.trim())) onClose();
              }}
            >
              {t('tower.lost.declareConfirm')}
            </button>
          </div>
        </section>
      ) : null}

      {live ? (
        <section class="cons__panel">
          <label class="cfield">
            <span class="cfield__label">{t('tower.cases.noteLabel')}</span>
            <textarea class="cinput" rows={2} maxLength={500} value={note} onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)} />
          </label>
          <div class="twr-panelend">
            <button
              type="button"
              class="cbtn cbtn--ghost cbtn--sm"
              disabled={busy || !note.trim()}
              onClick={async () => {
                if (await act('note', { text: note.trim() })) setNote('');
              }}
            >
              {t('tower.cases.addNote')}
            </button>
          </div>
        </section>
      ) : null}

      {live && closing ? (
        <section class="cons__panel">
          <label class="cfield">
            <span class="cfield__label">{t('tower.cases.reasonLabel')}</span>
            <textarea class="cinput" rows={2} maxLength={500} value={reason} onInput={(e) => setReason((e.target as HTMLTextAreaElement).value)} />
          </label>
          <ConsolePick
            label={t('tower.cases.recheckLabel')}
            value={String(recheck)}
            onChange={(v) => setRecheck(Number(v))}
            options={RECHECK_CHOICES.map((h) => ({ value: String(h), label: t('tower.cases.recheckIn', { when: openFor(h, t) }) }))}
          />
          {reason && blocker ? <p class="cerr"><Abbreviated text={blocker} /></p> : null}
          <div class="twr-panelend">
            <button
              type="button"
              class="cbtn cbtn--primary cbtn--sm"
              disabled={busy || Boolean(blocker)}
              onClick={async () => {
                if (await act('done', { reason: reason.trim(), recheckHours: recheck })) onClose();
              }}
            >
              {t('tower.cases.closeConfirm')}
            </button>
          </div>
        </section>
      ) : null}
    </ConsoleDetail>
  );
}
