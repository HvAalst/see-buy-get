import { useState } from 'preact/hooks';
import { Icon, refusalSentence } from '../../../shared/ui';
import { useT, readerLocale } from '../../../shared/i18n';
import { mapsSearchUrl } from '../../../shared/maps';
import { DocumentStrip, throughDoor } from './DocumentStrip';
import {
  CLEAR_REASON_MAX,
  canClear,
  isLongWait,
  kindLabel,
  KIND_EFFECT,
  measureLabel,
  pointLabel,
  waitLabel,
  type ConstraintView,
} from '../logic';
import type { TowerActions, TowerState } from '../useTowerApp';
import { offered } from '../staffRoles';

/**
 * The disputed-hazard queue — the one screen that can take a warning off every driver's map.
 *
 * Three things this screen has to keep saying, because all three are counter-intuitive and all three are
 * the point of the feature:
 *
 *   1. Everything in this list is STILL WARNING everybody. A dispute is not a removal. The caveat at the
 *      top is not dismissible for that reason.
 *   2. Clearing is not deleting. The record survives with a name and a reason on it, and a driver who
 *      meets the hazard again reports it afresh.
 *   3. An empty queue is not a clean map. It only means nobody is currently arguing with it.
 */
export function HazardsScreen({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const rows = state.hazards;
  const now = Date.now();

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.hazards.title')}</h1>
        <p class="cons__lede">{t('tower.hazards.lede')}</p>
      </header>

      <p class="cons__caveat">
        <Icon name="warning" size={18} />
        <span>
          <b>{t('tower.hazards.caveatLead')}</b> {t('tower.hazards.caveat')}
        </span>
      </p>

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.hazards.count', { n: rows?.length ?? 0 })}</span>
          <span class="twr-panelend">
            {state.readAt ? (
              <span class="ctbl__sub">{t('tower.hazards.updatedAt', { time: new Date(state.readAt).toLocaleTimeString(readerLocale()) })}</span>
            ) : null}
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
            <b>{t('tower.hazards.failedTitle')}</b> — {refusalSentence(state.error)}
          </p>
        ) : null}

        {rows === null ? (
          <p class="cons__empty">{t('tower.hazards.loading')}</p>
        ) : rows.length === 0 ? (
          <div class="cons__empty">
            <p class="cons__emptyt">{t('tower.hazards.emptyTitle')}</p>
            <p>{t('tower.hazards.emptyBody')}</p>
          </div>
        ) : (
          <table class="ctbl ctbl--stack">
            <thead>
              <tr>
                <th>{t('tower.hazards.col.hazard')}</th>
                <th class="ctbl__num">{t('tower.hazards.col.measure')}</th>
                <th>{t('tower.hazards.col.where')}</th>
                <th>{t('tower.hazards.col.evidence')}</th>
                <th>{t('tower.hazards.col.waiting')}</th>
                <th aria-label={t('tower.hazards.clear')} />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <HazardRow key={row.constraintId} row={row} now={now} state={state} actions={actions} />
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}

function HazardRow({ row, now, state, actions }: { row: ConstraintView; now: number; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const open = state.openId === row.constraintId;
  const name = kindLabel(row.kind, t);
  // A place an operator wants to LOOK at, not drive to — a search pin, not turn-by-turn directions.
  const href = mapsSearchUrl(row.at);

  return (
    <>
      <tr class={open ? 'is-open' : undefined}>
        <td>
          <div class="ctbl__strong">{name}</div>
          <div class="ctbl__sub">
            {KIND_EFFECT[row.kind] === 'blocks' ? t('tower.hazards.blocks') : t('tower.hazards.advisory')}
          </div>
          {/* A CLOSED BORDER is here whether or not anybody disputes it: it is a fact about a country, and what
              the network does about it — switch that crossing off, or wait — is a decision only staff make. */}
          {row.kind === 'BORDER_CLOSED' ? (
            <>
              <span class="ctag ctag--warn">{t('tower.hazards.borderDecide')}</span>
              {/* Round 38 — where the network reaches is administration's: the way there is offered to whoever holds it. */}
              {offered('presence', state.who?.roles) ? (
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" style="margin-top:6px" onClick={() => actions.go('presence')}>
                  {t('tower.hazards.borderPresence')}
                </button>
              ) : (
                <div class="chint">{t('tower.hazards.borderAdmin')}</div>
              )}
            </>
          ) : null}
        </td>
        <td class="ctbl__num"><span class="ctbl__lbl">{t('tower.hazards.col.measure')}</span>{measureLabel(row, t)}</td>
        <td><span class="ctbl__lbl">{t('tower.hazards.col.where')}</span>
          <div class="ctbl__mono">{pointLabel(row.at)}</div>
          {href ? (
            <a class="twr-link" href={href} target="_blank" rel="noopener noreferrer">
              <Icon name="pin" size={16} />
              <span>{t('tower.hazards.openMap')}</span>
            </a>
          ) : null}
        </td>
        <td><span class="ctbl__lbl">{t('tower.hazards.col.evidence')}</span>
          <div>{t('tower.hazards.evidence', { confirmations: row.confirmations, refutations: row.refutations })}</div>
          <div class="ctbl__sub">{t('tower.hazards.reportedAt', { date: new Date(row.reportedAt).toLocaleDateString(readerLocale()) })}</div>
          {/* The counts say how many. Only the accounts say WHAT, and this column used to hold a single
              `note` that every voice was appended to — so the screen whose job is choosing between "it is
              there" and "it is gone" showed one sentence built out of both sides. */}
          {(row.accounts?.length ?? 0) > 0 ? (
            <div class="ctbl__sub">{t('tower.hazards.accountsCount', { n: row.accounts.length })}</div>
          ) : row.note ? (
            <div class="ctbl__sub">
              <b>{t('tower.hazards.noteLabel')}:</b> {row.note}
            </div>
          ) : null}
        </td>
        <td><span class="ctbl__lbl">{t('tower.hazards.col.waiting')}</span>
          <div>{waitLabel(row, now, t)}</div>
          {isLongWait(row, now) ? <span class="ctag ctag--warn">{t('tower.hazards.longWait')}</span> : null}
        </td>
        <td>
          <button
            type="button"
            class="cbtn cbtn--ghost cbtn--sm"
            aria-expanded={open}
            onClick={() => actions.open(open ? null : row.constraintId)}
          >
            {open ? t('tower.hazards.cancel') : t('tower.hazards.clear')}
          </button>
        </td>
      </tr>
      {open ? (
        <tr class="is-open ctbl__editor">
          <td colSpan={6}>
            {/* BOTH ACCOUNTS FIRST, then the form. This decision is one thing only — weighing what one
                driver saw against what another saw — and the screen used to offer a coordinate to open in
                Google Maps, which cannot tell anybody whether a bridge is still standing. */}
            <Accounts row={row} state={state} actions={actions} />
            <ClearForm row={row} hazard={name} state={state} actions={actions} />
          </td>
        </tr>
      ) : null}
    </>
  );
}

/**
 * WHAT EACH SIDE SAID, in order, with what they photographed.
 *
 * Grouped by stance rather than listed flat: an operator is not reading a timeline, they are comparing two
 * claims, and the arrangement should be the question. Dates are shown because a photograph of a standing
 * bridge from this morning beats one of a clear road from March, and nothing else on this screen carried
 * that.
 */
export function Accounts({ row, state, actions }: { row: ConstraintView; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const accounts = row.accounts ?? [];
  if (!accounts.length) {
    return (
      <p class="cons__caveat">
        <Icon name="info" size={16} />
        <span>{t('tower.hazards.noAccounts')}</span>
      </p>
    );
  }

  const side = (stance: 'there' | 'gone') => accounts.filter((a) => a.stance === stance);

  return (
    <div class="twr-accounts">
      {(['there', 'gone'] as const).map((stance) => {
        const rows = side(stance);
        if (!rows.length) return null;
        return (
          <section key={stance}>
            <h3 class="twr-accounts__h">
              {stance === 'there' ? t('tower.hazards.sideThere', { n: rows.length }) : t('tower.hazards.sideGone', { n: rows.length })}
            </h3>
            {rows.map((a, i) => (
              <div key={`${stance}-${i}`} class="twr-accounts__one">
                <div class="ctbl__sub">{new Date(a.at).toLocaleString(readerLocale())}</div>
                {a.note ? <p class="twr-accounts__said">“{a.note}”</p> : <p class="twr-accounts__said twr-accounts__said--none">{t('tower.hazards.saidNothing')}</p>}
                <DocumentStrip
                  refs={[a.photoRef].filter((x): x is string => Boolean(x))}
                  state={state}
                  actions={actions}
                  // 2026-12-15 — through the hazard's own door: support, who clear it, while it waits on them.
                  load={throughDoor(actions, (api, id, v) => api.hazardPhotoBlob(row.constraintId, id, v))}
                  titleKey="tower.hazards.photoTitle"
                  emptyKey="tower.hazards.photoNone"
                />
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}

/**
 * The clearance itself. One step, and the REASON is the confirmation.
 *
 * No "are you sure?" over the top of it: the field that has to be filled in is already a deliberate act,
 * and a second dialog only teaches people to click through both. What the form owes the operator instead
 * is an accurate description of what is about to happen — including that this is kept, not deleted.
 */
function ClearForm({ row, hazard, state, actions }: { row: ConstraintView; hazard: string; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const [reason, setReason] = useState('');
  const busy = state.busyId === row.constraintId;
  const ready = canClear(reason);

  return (
    <div class="twr-clear">
      <p class="twr-clear__t">{t('tower.hazards.clearTitle')}</p>
      <p class="twr-clear__b">{t('tower.hazards.clearBody')}</p>

      <label class="cfield">
        <span class="cfield__label">{t('tower.hazards.reason')}</span>
        <textarea
          class="ctextarea"
          value={reason}
          maxLength={CLEAR_REASON_MAX}
          placeholder={t('tower.hazards.reasonPlaceholder')}
          onInput={(e) => setReason((e.target as HTMLTextAreaElement).value)}
        />
        <span class="chint">{t('tower.hazards.reasonHint')}</span>
      </label>

      {state.clearError ? (
        <p class="cerr">
          <b>{t('tower.hazards.clearFailed')}</b> — {refusalSentence(state.clearError)}
        </p>
      ) : null}

      <div class="twr-clear__act">
        <button
          type="button"
          class="cbtn cbtn--danger"
          disabled={!ready || busy}
          onClick={() => void actions.clear(row.constraintId, reason, hazard)}
        >
          {t('tower.hazards.confirm')}
        </button>
        <button type="button" class="cbtn cbtn--ghost" onClick={() => actions.open(null)} disabled={busy}>
          {t('tower.hazards.cancel')}
        </button>
        {!ready ? <span class="chint">{t('tower.hazards.reasonNeeded')}</span> : null}
      </div>
    </div>
  );
}
