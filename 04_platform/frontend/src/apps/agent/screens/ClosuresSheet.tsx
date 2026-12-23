import { useEffect, useState } from 'preact/hooks';
import { Button, Note, Sheet } from '../../../shared/ui';
import { formatDate, useT, type Translate } from '../../../shared/i18n';
import { closureAskSaid, closureDaysSaid, closuresAhead, closureStanding, closureYear, CLOSURE_APART_DAYS, CLOSURE_MAX_DAYS, CLOSURE_NOTICE_DAYS, CLOSURE_REASON_MAX, CLOSURE_YEAR_DAYS, localClock, shortNotice, thisYear, todayYmd, ymdPlus } from '../../../shared/shopHours';
import type { AgentActions, AgentState } from '../useAgentApp';
import type { AgentView, ShopClosureView } from '../types';

/**
 * 2026-12-15 — CLOSED FOR SOME DAYS (the owner, E6: "Better practice would also be to plan vacation period in advance. never close
 * automatically."). The shop plans a holiday here — its first and last day, and why if it wishes — instead of setting shorter hours.
 *
 * By the common practice of pickup-point networks it is planned CLOSURE_NOTICE_DAYS ahead and lasts CLOSURE_MAX_DAYS at most; one planned
 * sooner is taken all the same and marked, and SeeBuyGet staff are told. What it does is said before it is planned: no new parcel is sent
 * here on those days, the receivers of the parcels on its shelf are told the days, and their free days do not run while it is closed.
 * A closure is shortened or called off from here; never lengthened (a longer one is planned again).
 *
 * 2026-12-16 (the owner, E11: "most 6 weeks with a maximum of 21 days stringed") — the year's limit and the stretch's are said before a
 * closure is planned, with the closed days this year has left (the shop's own year, on its own clock); a closure that would go over
 * either is held back here with what is left, as the server refuses it.
 */

const APPROVED: ReadonlyArray<AgentView['status']> = ['APPROVED_UNFUNDED', 'ACTIVE', 'LOCKED'];

const dayOf = (iso: string) => formatDate(iso, { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * 2026-12-17 — the clock a closure's days are read on: the shop's own, as the server reads them (shop-closure.ts), which its record
 * carries (`clock`) — so an owner abroad reads the shop's days, not the phone's. The phone's only where the record names none.
 * A holiday from the 24th starts at midnight on the shop's wall, not in UTC.
 */
export const shopClockOf = (agent: Pick<AgentView, 'clock'> | null | undefined): string | undefined => agent?.clock ?? localClock();

/** The settings row's line: the next closure, or that there is none. */
export function closuresRowSub(agent: Pick<AgentView, 'closures' | 'clock'> | null | undefined, t: Translate, now: number = Date.now(), clock: string | undefined = shopClockOf(agent)): string {
  const next = closuresAhead(agent?.closures, now, clock)[0];
  if (!next) return t('agent.closures.rowNone');
  const d = closureDaysSaid(next, dayOf, clock);
  return t(closureStanding(next, now, clock) === 'now' ? 'agent.closures.rowNow' : 'agent.closures.rowNext', d);
}

export function ClosuresSheet({ open, onClose, state, actions }: { open: boolean; onClose: () => void; state: AgentState; actions: Pick<AgentActions, 'planClosure' | 'shortenClosure' | 'callOffClosure'> }) {
  const t = useT();
  const agent = state.agent;
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  // The closure being made shorter, and its new last day; the one being called off, asked once more.
  const [shorten, setShorten] = useState<{ closureId: string; to: string } | null>(null);
  const [callOff, setCallOff] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    const start = ymdPlus(todayYmd(Date.now(), shopClockOf(agent)), CLOSURE_NOTICE_DAYS);
    setFrom(start);
    setTo(start);
    setReason('');
    setShorten(null);
    setCallOff(null);
  }, [open]);

  const busy = state.busy === 'closure';
  const clock = shopClockOf(agent);
  const ahead = closuresAhead(agent?.closures, Date.now(), clock);
  const approved = Boolean(agent && APPROVED.includes(agent.status));
  const kept = { closures: agent?.closures, taken: agent?.closureDaysTaken };
  const said = closureAskSaid({ from, to, reason }, Date.now(), kept, clock);
  const ask = said?.ask ?? null;
  const late = !ask && shortNotice(from, Date.now(), clock);
  const year = closureYear(thisYear(Date.now(), clock), agent?.closures, agent?.closureDaysTaken);

  return (
    <Sheet open={open} onClose={onClose} title={t('agent.closures.title')}>
      <p class="hint">{t('agent.closures.lede', { notice: CLOSURE_NOTICE_DAYS, max: CLOSURE_MAX_DAYS })}</p>
      <p class="hint">{t('agent.closures.what')}</p>
      <p class="hint">{t('agent.closures.limits', { most: CLOSURE_YEAR_DAYS, max: CLOSURE_MAX_DAYS, apart: CLOSURE_APART_DAYS })}</p>
      {approved ? <p class="t-body">{t('agent.closures.year', { year: year.year, used: year.used, most: year.most, left: year.left })}</p> : null}

      {ahead.length ? (
        <div class="rows" role="list" aria-label={t('agent.closures.planned')}>
          {ahead.map((c) => (
            <ClosureRow
              key={c.closureId}
              c={c}
              clock={clock}
              busy={busy}
              shorten={shorten?.closureId === c.closureId ? shorten.to : null}
              onShorten={(v) => setShorten(v === null ? null : { closureId: c.closureId, to: v })}
              saveShorter={async () => {
                if (shorten && (await actions.shortenClosure(c.closureId, shorten.to))) setShorten(null);
              }}
              askingCallOff={callOff === c.closureId}
              onCallOff={(asking) => setCallOff(asking ? c.closureId : null)}
              confirmCallOff={async () => {
                if (await actions.callOffClosure(c.closureId)) setCallOff(null);
              }}
            />
          ))}
        </div>
      ) : (
        <p class="t-body">{t('agent.closures.none')}</p>
      )}

      {approved ? (
        <>
          <p class="t-label closures__plan">{t('agent.closures.planTitle')}</p>
          <div class="field">
            <label class="field__label" for="closure-from">
              {t('agent.closures.from')}
            </label>
            <input id="closure-from" class="input" type="date" min={todayYmd(Date.now(), clock)} value={from} onInput={(e) => setFrom(e.currentTarget.value)} />
          </div>
          <div class="field">
            <label class="field__label" for="closure-to">
              {t('agent.closures.to')}
            </label>
            <input id="closure-to" class="input" type="date" min={from || todayYmd(Date.now(), clock)} value={to} onInput={(e) => setTo(e.currentTarget.value)} />
          </div>
          <div class="field">
            <label class="field__label" for="closure-reason">
              {t('agent.closures.reason')}
            </label>
            <textarea id="closure-reason" class="input" rows={2} maxLength={CLOSURE_REASON_MAX} value={reason} onInput={(e) => setReason(e.currentTarget.value)} />
            <p class="hint" style="margin-top:8px">{t('agent.closures.reasonHint')}</p>
          </div>
          {said ? <Note tone="warn" icon="warning" title={t(`agent.closures.ask.${said.ask}`, { max: CLOSURE_MAX_DAYS, chars: CLOSURE_REASON_MAX, days: said.days ?? 0, apart: CLOSURE_APART_DAYS, year: said.year ?? '', left: said.left ?? 0, most: CLOSURE_YEAR_DAYS })} /> : null}
          {late ? <Note tone="warn" icon="clock" title={t('agent.closures.shortNoticeTitle', { notice: CLOSURE_NOTICE_DAYS })} detail={t('agent.closures.shortNoticeBody')} /> : null}
          <Button
            chevron={false}
            disabled={Boolean(ask)}
            busy={busy}
            onClick={async () => {
              if (await actions.planClosure({ from, to, ...(reason.trim() ? { reason: reason.trim() } : {}) })) setReason('');
            }}
          >
            {t('agent.closures.plan')}
          </Button>
        </>
      ) : (
        <Note tone="info" icon="info" title={t('agent.closures.notYet')} />
      )}
      <Button variant="link" icon="check" onClick={onClose}>
        {t('agent.done')}
      </Button>
    </Sheet>
  );
}

function ClosureRow({
  c,
  clock,
  busy,
  shorten,
  onShorten,
  saveShorter,
  askingCallOff,
  onCallOff,
  confirmCallOff,
}: {
  c: ShopClosureView;
  clock: string | undefined;
  busy: boolean;
  shorten: string | null;
  onShorten: (to: string | null) => void;
  saveShorter: () => void;
  askingCallOff: boolean;
  onCallOff: (asking: boolean) => void;
  confirmCallOff: () => void;
}) {
  const t = useT();
  const days = closureDaysSaid(c, dayOf, clock);
  const now = closureStanding(c, Date.now(), clock) === 'now';
  return (
    <div class="closure" role="listitem">
      <p class="t-body">
        <strong>{t('agent.closures.days', days)}</strong>
      </p>
      <p class="hint">
        {t(now ? 'agent.closures.closedNow' : 'agent.closures.coming')}
        {c.shortNotice ? ` · ${t('agent.closures.shortNotice')}` : ''}
      </p>
      {c.reason ? <p class="hint">{t('agent.closures.yourReason', { reason: c.reason })}</p> : null}
      {shorten !== null ? (
        <>
          <div class="field">
            <label class="field__label" for={`closure-to-${c.closureId}`}>
              {t('agent.closures.newLast')}
            </label>
            <input id={`closure-to-${c.closureId}`} class="input" type="date" min={now ? todayYmd(Date.now(), clock) : c.from} max={ymdPlus(c.to, -1)} value={shorten} onInput={(e) => onShorten(e.currentTarget.value)} />
          </div>
          <Button chevron={false} busy={busy} disabled={!shorten || shorten >= c.to} onClick={saveShorter}>
            {t('agent.closures.saveShorter')}
          </Button>
          <Button variant="link" icon="close" onClick={() => onShorten(null)}>
            {t('agent.closures.keep')}
          </Button>
        </>
      ) : askingCallOff ? (
        <>
          <Note tone="warn" icon="info" title={t(now ? 'agent.closures.callOffNow' : 'agent.closures.callOffAhead')} />
          <Button chevron={false} busy={busy} onClick={confirmCallOff}>
            {t('agent.closures.callOffYes')}
          </Button>
          <Button variant="link" icon="close" onClick={() => onCallOff(false)}>
            {t('agent.closures.keep')}
          </Button>
        </>
      ) : (
        <div class="closure__acts">
          {c.from < c.to ? (
            <Button variant="outline" onClick={() => onShorten(ymdPlus(c.to, -1))}>
              {t('agent.closures.shorten')}
            </Button>
          ) : null}
          <Button variant="outline" onClick={() => onCallOff(true)}>
            {t('agent.closures.callOff')}
          </Button>
        </div>
      )}
    </div>
  );
}
