import { useEffect, useState } from 'preact/hooks';
import { Icon } from '../../../shared/ui';
import { ServerListing, useServerListing, type ServerAsk } from '../../../shared/ui/Listing';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { useT, readerLocale, type Translate } from '../../../shared/i18n';
import type { Result, SbgError } from '../../../lib/sbg';
import { ConsoleDetail } from '../ConsoleDetail';
import { countryNameOf } from '../presence';
import { amount } from '../queues';

/** 2026-12-09 — a closed fleet's final settlement, as staff who keep the money read it (closed-fleet-settlement.types.ts). */
export interface FinalSettlementRow {
  settlementId: string;
  status: 'proposed' | 'approved' | 'declined';
  amount: number;
  currency: string;
  reason: string;
  proposedBy: string;
  proposedAt: string;
  /** Proposed by the reader: they may take it back, never approve it. */
  mine: boolean;
  approvedBy?: string;
  approvedAt?: string;
  declinedBy?: string;
  declinedAt?: string;
  declineReason?: string;
  payoutId?: string;
  /** 2026-12-16 — `cancelled`: stopped by staff before it was sent; it may be proposed again. */
  payoutStatus?: 'requested' | 'submitted' | 'settled' | 'failed' | 'reversed' | 'cancelled';
}

/** One closed fleet still owed: what, in its own currency, since when it closed, and its latest final settlement. */
export interface ClosedFleetHeldRow {
  fleetDid: string;
  company: string;
  country: string;
  amount: number;
  currency: string;
  closedSince?: string;
  settlement?: FinalSettlementRow;
}

/**
 * WHAT THE READER MAY DO NEXT ON A ROW — one honest step. `colleague`: the reader proposed it, so somebody else approves it; no
 * button the server would refuse. A payment refused by the rail, one that came back, or one cancelled before it was sent may be
 * proposed again.
 */
export type SettlementStep = 'propose' | 'approve' | 'colleague' | 'onItsWay';
export function settlementStep(s?: FinalSettlementRow): SettlementStep {
  if (!s || s.status === 'declined') return 'propose';
  if (s.status === 'proposed') return s.mine ? 'colleague' : 'approve';
  return s.payoutStatus === 'failed' || s.payoutStatus === 'reversed' || s.payoutStatus === 'settled' || s.payoutStatus === 'cancelled' ? 'propose' : 'onItsWay';
}

/** The line under a fleet saying where its final settlement stands, or nothing. */
export function settlementLine(s: FinalSettlementRow | undefined, t: Translate): string | null {
  if (!s) return null;
  const when = (iso?: string) => (iso ? new Date(iso).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' }) : '');
  if (s.status === 'declined') return t('tower.closedFleets.declined', { name: s.declinedBy ?? '', when: when(s.declinedAt), reason: s.declineReason ?? '' });
  if (s.status === 'proposed') return s.mine ? t('tower.closedFleets.proposedMine', { when: when(s.proposedAt), reason: s.reason }) : t('tower.closedFleets.proposed', { name: s.proposedBy, when: when(s.proposedAt), reason: s.reason });
  return t('tower.closedFleets.approved', { name: s.approvedBy ?? '', when: when(s.approvedAt), state: t(`tower.money.state.${s.payoutStatus ?? 'submitted'}` as never) });
}

type Ask = Promise<Result<unknown>>;
export interface ClosedFleetsApi {
  closedFleetsHeld: (ask: ServerAsk) => Ask;
  proposeFinalSettlement: (did: string, body: { reason: string; by?: string }) => Ask;
  approveFinalSettlement: (did: string, body: { settlementId: string; by?: string }) => Ask;
  declineFinalSettlement: (did: string, body: { settlementId: string; reason: string; by?: string }) => Ask;
}

interface Page {
  items: ClosedFleetHeldRow[];
  total: number;
}
const pageOf = (r: Result<unknown>): Page | null => {
  const page = r.error ? undefined : (r.data as Page | undefined);
  return page && Array.isArray(page.items) ? { items: page.items, total: Number(page.total ?? page.items.length) } : null;
};

/**
 * 2026-12-09 — THE CLOSED FLEETS STILL OWED, ON THE PAYOUTS SCREEN (w4-fleet 1 and 2), for staff who keep the money. A line counting
 * them; it opens the list — searched and a page at a time on the server, staff of each fleet's country only: the fleet, its country,
 * what it is owed in its own currency, since when it closed. On each, its final settlement BY HAND: proposed with why by one of us,
 * approved by another (never the one who proposed it), or declined with why. Nothing shows where none is owed, or the list cannot
 * be read by this reader.
 */
export function ClosedFleetsHeld({ api, by, again }: { api: ClosedFleetsApi | undefined; by?: string; again?: unknown }) {
  const t = useT();
  const [count, setCount] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let live = true;
    void (async () => {
      const r = api ? await api.closedFleetsHeld({ q: '', limit: 1, offset: 0 }) : null;
      if (!live) return;
      setCount(r ? (pageOf(r)?.total ?? null) : null);
    })();
    return () => {
      live = false;
    };
    // `api` is new at each draw; the count is read again when the screen's payouts are, or after an act here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [again, turn]);
  if (!api || !count) return null;
  return (
    <>
      <p class="cons__caveat" style="margin-top:18px">
        <Icon name="wallet" size={18} />
        <span>{t('tower.closedFleets.count', { n: count })}</span>{' '}
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" aria-expanded={open} onClick={() => setOpen(!open)}>
          {t('tower.closedFleets.show')}
        </button>
      </p>
      {open ? (
        <ConsoleDetail openKey="closed-fleets" title={t('tower.closedFleets.title')} onClose={() => setOpen(false)}>
          <ClosedFleetsList api={api} by={by} onChanged={() => setTurn((n) => n + 1)} />
        </ConsoleDetail>
      ) : null}
    </>
  );
}

type Acting = { did: string; act: 'propose' | 'approve' | 'decline' };

/** The list itself, with what may be done on each row. */
export function ClosedFleetsList({ api, by, onChanged }: { api: ClosedFleetsApi; by?: string; onChanged?: () => void }) {
  const t = useT();
  const list = useServerListing<ClosedFleetHeldRow>(async (ask) => pageOf(await api.closedFleetsHeld(ask)));
  const [acting, setActing] = useState<Acting | null>(null);
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<SbgError | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const signed = by ? { by } : {};
  const when = (iso: string) => new Date(iso).toLocaleString(readerLocale(), { dateStyle: 'medium' });
  const start = (next: Acting | null) => {
    setActing(next);
    setWhy('');
    setRefusal(null);
  };
  const run = async (row: ClosedFleetHeldRow, act: Acting['act']) => {
    const said = why.trim();
    const id = row.settlement?.settlementId ?? '';
    setBusy(true);
    const r =
      act === 'propose'
        ? await api.proposeFinalSettlement(row.fleetDid, { reason: said, ...signed })
        : act === 'approve'
          ? await api.approveFinalSettlement(row.fleetDid, { settlementId: id, ...signed })
          : await api.declineFinalSettlement(row.fleetDid, { settlementId: id, reason: said, ...signed });
    setBusy(false);
    if (r.error) return setRefusal(r.error);
    start(null);
    setDone(t(act === 'propose' ? 'tower.closedFleets.done.proposed' : act === 'approve' ? 'tower.closedFleets.done.approved' : 'tower.closedFleets.done.declined', { company: row.company }));
    list.reload();
    onChanged?.();
  };
  const form = (row: ClosedFleetHeldRow, act: Acting['act']) => {
    const owed = amount(row.settlement?.amount ?? row.amount, row.settlement?.currency ?? row.currency);
    const asksWhy = act !== 'approve';
    return (
      <>
        {asksWhy ? (
          <label class="cfield">
            <span class="cfield__label">{t(act === 'propose' ? 'tower.closedFleets.proposeWhy' : 'tower.closedFleets.declineWhy')}</span>
            <textarea class="ctextarea" rows={2} maxLength={500} value={why} disabled={busy} onInput={(e) => setWhy((e.target as HTMLTextAreaElement).value)} />
          </label>
        ) : null}
        <p class="chint">{act === 'propose' ? t('tower.closedFleets.proposeNote') : act === 'approve' ? t('tower.closedFleets.approveNote', { amount: owed, company: row.company }) : t('tower.closedFleets.declineNote')}</p>
        {refusal ? (
          <p class="cerr" role="alert">
            {refusalSentence(refusal)}
          </p>
        ) : null}
        <span class="twr-clear__act">
          <button type="button" class={act === 'decline' ? 'cbtn cbtn--danger cbtn--sm' : 'cbtn cbtn--primary cbtn--sm'} disabled={busy || (asksWhy && !why.trim())} onClick={() => void run(row, act)}>
            {act === 'propose' ? t('tower.closedFleets.proposeDo') : act === 'approve' ? t('tower.closedFleets.approveDo', { amount: owed }) : t('tower.closedFleets.declineDo')}
          </button>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => start(null)}>
            {t('common.back')}
          </button>
        </span>
      </>
    );
  };
  const button = (row: ClosedFleetHeldRow, act: Acting['act']) => (
    <button key={act} type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => start({ did: row.fleetDid, act })}>
      {t(act === 'propose' ? 'tower.closedFleets.propose' : act === 'approve' ? 'tower.closedFleets.approve' : 'tower.closedFleets.decline')}
    </button>
  );
  return (
    <>
      <p class="cons__lede">{t('tower.closedFleets.lede')}</p>
      {done ? (
        <p class="twr-done" role="status">
          <Icon name="check" size={16} />
          {done}
        </p>
      ) : null}
      <ServerListing
        list={list}
        placeholder={t('tower.closedFleets.search')}
        loading={<p class="cons__empty">{t('tower.queues.loading')}</p>}
        empty={<p class="cons__empty">{t('tower.closedFleets.count', { n: 0 })}</p>}
        failed={
          <p class="cerr" role="alert">
            {t('common.listFailed')}{' '}
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={list.reload}>
              {t('common.retry')}
            </button>
          </p>
        }
      >
        {(shown) => (
          <div class="crows">
            {shown.map((row) => {
              const step = settlementStep(row.settlement);
              const line = settlementLine(row.settlement, t);
              const mine = acting?.did === row.fleetDid ? acting.act : null;
              return (
                <div key={row.fleetDid} class="crow">
                  <span class="crow__body">
                    <span class="crow__top">
                      <span class="crow__name">{row.company}</span>
                      <span class="crow__id">{countryNameOf(row.country, null)}</span>
                    </span>
                    <span class="crow__sub">
                      {t('tower.closedFleets.owed', { amount: amount(row.amount, row.currency) })} · {row.closedSince ? t('tower.closedFleets.closedSince', { when: when(row.closedSince) }) : t('tower.closedFleets.closedUnknown')}
                    </span>
                    {line ? <span class="crow__sub">{line}</span> : null}
                    {mine ? form(row, mine) : null}
                  </span>
                  {mine ? null : (
                    <span class="crow__tail">
                      {step === 'propose' ? button(row, 'propose') : null}
                      {step === 'approve' ? button(row, 'approve') : null}
                      {step === 'approve' || step === 'colleague' ? button(row, 'decline') : null}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </ServerListing>
    </>
  );
}
