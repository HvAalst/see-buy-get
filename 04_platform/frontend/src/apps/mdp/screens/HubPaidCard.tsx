import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createMdpApi, narrow, type SbgClient, type SbgError } from '../../../lib/sbg';
import { readerLocale, useT, type MessageKey, type Translate } from '../../../shared/i18n';
import { Button, Card, ErrorNote, Icon, Note, PastLink, Sheet } from '../../../shared/ui';
import { followLink } from '../../../shared/launch';
import { PaymentsToYouButton } from '../../../shared/PaymentsToYou';
import { SelfBilledInvoices } from '../../../shared/SelfBilledInvoices';
import { money } from '../logic';

/**
 * 2026-12-14 — WHAT THE HUB WAS PAID (the owner's rule: a hub is paid its own fee, at the custody event). Where a company of ours
 * contracts the hub, each parcel it sorts, each whole bag it passes on and each store delivery it counts in is booked as owed to it,
 * at its own fee, the moment the work is done. This card reads that back from the books (GET mdps/:id/earnings): this week and last,
 * Sunday to Saturday, per kind, with how many and how much. Each line opens the list behind it, newest first, a page at a time.
 *
 * Its owner's alone, as its fee is (the server refuses everybody else). Not shown where a partner pays the hub instead: there
 * "What the partner owes you" on the home screen says it, and the two never hold the same money.
 *
 * 2026-12-15 — first, as a payee's statement has it: what is still owed to the hub now (its payable on the books, with what of it
 * is on its way) and its last payment, with its state, day and reference; and when payments are prepared. Receiving is said in
 * units and store deliveries, and each delivery in the list with its units. Every figure is the server's, from the books, the
 * payouts and the arrivals: nothing is worked out here.
 */

export type EarnedKind = 'sort' | 'pass_on' | 'receiving';
export type EarnedWeekName = 'this' | 'last';

export interface EarnedWeek {
  week: EarnedWeekName;
  from: string;
  to: string;
  total: number;
  /** Receiving: `units` counted in over `count` deliveries, where every delivery's units are known. */
  kinds: Array<{ kind: EarnedKind; count: number; amount: number; units?: number }>;
}

export type PayoutState = 'requested' | 'submitted' | 'settled' | 'failed' | 'reversed';

/** 2026-12-15 — what is still owed to the hub and its last payment, as the server read them from the books and the payouts. */
export interface HubPayStanding {
  stillOwed: number;
  onItsWay: number;
  lastPayout?: { amount: number; status: PayoutState; at: string; reference?: string };
  /** 2026-12-15 — only while something is owed and the latest payment run passed the hub by: why, and when. */
  passedBy?: PassedBy;
  /** HH:MM on the hub's country's clock: when the daily payment run is raised. */
  runsAt?: string;
}

/** Why a payment run passed a payee by (backend payout.types.ts, PASSED_BY_REASONS). */
export type PassedByReason = 'below_minimum' | 'not_paid_out' | 'no_number' | 'number_new' | 'cash_short' | 'other';

export interface PassedBy {
  reason: PassedByReason;
  /** When that run was raised. */
  at: string;
  /** number_new: when payments to the changed number start. */
  until?: string;
  /** no_number or number_new: the payout number is ready now, so the next run pays the hub. */
  numberReady?: boolean;
}

export interface HubEarningsView {
  mdpId: string;
  ours: boolean;
  currency: string;
  weeks: EarnedWeek[];
  pay?: HubPayStanding;
}

export interface EarnedLine {
  at: string;
  kind: EarnedKind;
  reference: string;
  amount: number;
  /** Receiving: the units counted in on that delivery. */
  units?: number;
}

export interface EarnedLinesView {
  week: EarnedWeekName;
  kind: EarnedKind;
  currency: string;
  items: EarnedLine[];
  total: number;
}

const KIND_WORDS: Record<EarnedKind, MessageKey> = { sort: 'mdp.paid.kind.sort', pass_on: 'mdp.paid.kind.pass_on', receiving: 'mdp.paid.kind.receiving' };
const COUNT_WORDS: Record<EarnedKind, MessageKey> = { sort: 'mdp.paid.count.sort', pass_on: 'mdp.paid.count.pass_on', receiving: 'mdp.paid.count.receiving' };

/** A day the server wrote as YYYY-MM-DD (UTC), in the reader's words: "Sun 13 Dec". */
const dayWords = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString(readerLocale(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const when = (at: string) => new Date(at).toLocaleString(readerLocale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
/** The day a payment moved, on the reader's own clock: "Tue 15 Dec". */
export const payDay = (at: string) => new Date(at).toLocaleDateString(readerLocale(), { weekday: 'short', day: 'numeric', month: 'short' });
/** A time of day the server wrote as HH:MM, in the reader's way of writing it: "06:00", "6:00 AM". */
export const clockWords = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(Date.UTC(2000, 0, 1, h || 0, m || 0)).toLocaleTimeString(readerLocale(), { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
};

const PAYOUT_WORDS: Record<PayoutState, MessageKey> = {
  requested: 'mdp.paid.lastState.requested',
  submitted: 'mdp.paid.lastState.submitted',
  settled: 'mdp.paid.lastState.settled',
  failed: 'mdp.paid.lastState.failed',
  reversed: 'mdp.paid.lastState.reversed',
};

/** A line's count: receiving in units and deliveries where the units are known ("12 units in 3 deliveries"), else how many. */
export function countWords(k: { kind: EarnedKind; count: number; units?: number }, t: Translate): string {
  return k.kind === 'receiving' && k.units !== undefined ? t('mdp.paid.count.receivingUnits', { units: k.units, count: k.count }) : t(COUNT_WORDS[k.kind], { count: k.count });
}

const PASSED_BY_WORDS: Record<PassedByReason, MessageKey> = {
  below_minimum: 'mdp.paid.passedBy.below_minimum',
  not_paid_out: 'mdp.paid.passedBy.not_paid_out',
  no_number: 'mdp.paid.passedBy.no_number',
  number_new: 'mdp.paid.passedBy.number_new',
  cash_short: 'mdp.paid.passedBy.cash_short',
  other: 'mdp.paid.passedBy.other',
};

/**
 * 2026-12-15 — WHY THE MORNING'S PAYMENTS PASSED THE HUB BY, while something is owed: the run's own reason, in plain words. Where
 * there is a next step it is one tap (the owner's rule: a notice with a place opens there): no payout number yet opens Settings on
 * the payout number. A number set or ready since says the next payments include the hub, with nothing to tap.
 */
export function PassedByNote({ passedBy, owner = true }: { passedBy: PassedBy; owner?: boolean }) {
  const t = useT();
  const aboutNumber = passedBy.reason === 'no_number' || passedBy.reason === 'number_new';
  const detail = aboutNumber && passedBy.numberReady ? t('mdp.paid.passedBy.ready') : t(PASSED_BY_WORDS[passedBy.reason] ?? 'mdp.paid.passedBy.other', { until: passedBy.until ? when(passedBy.until) : '' });
  return (
    <>
      <Note tone="warn" icon="info" title={t('mdp.paid.passedBy.title', { date: payDay(passedBy.at) })} detail={detail} />
      {/* The payout number is its owner's to set: a supervisor let see the pay reads why, with nothing to tap (E9). */}
      {owner && passedBy.reason === 'no_number' && !passedBy.numberReady ? (
        <Button variant="outline" full={false} chevron={false} onClick={() => void followLink('/?settings=payout')}>
          {t('mdp.paid.passedBy.setNumber')}
        </Button>
      ) : null}
    </>
  );
}

/** What is still owed to the hub and its last payment — each figure as the server read it, nothing worked out here. */
export function PayStanding({ pay, currency, owner = true }: { pay: HubPayStanding; currency: string; owner?: boolean }) {
  const t = useT();
  const last = pay.lastPayout;
  return (
    <>
      <div class="rows" role="list">
        <div class="row row--static" role="listitem">
          <span class="row__body">
            <span class="row__t">{t('mdp.paid.owed')}</span>
            {pay.onItsWay > 0 ? <span class="row__s">{t('mdp.paid.onItsWay', { amount: money(pay.onItsWay, currency) })}</span> : null}
          </span>
          <span class="row__end">
            <b class="mono">{money(pay.stillOwed, currency)}</b>
          </span>
        </div>
        <div class="row row--static" role="listitem">
          <span class="row__body">
            <span class="row__t">{t('mdp.paid.lastPayment')}</span>
            <span class="row__s">{last ? t(PAYOUT_WORDS[last.status], { date: payDay(last.at) }) : t('mdp.paid.lastNone')}</span>
            {last?.reference ? <span class="row__s mono">{t('mdp.paid.reference', { ref: last.reference })}</span> : null}
          </span>
          {last ? (
            <span class="row__end">
              <b class="mono">{money(last.amount, currency)}</b>
            </span>
          ) : null}
        </div>
      </div>
      {pay.passedBy && pay.stillOwed > 0 ? <PassedByNote passedBy={pay.passedBy} owner={owner} /> : null}
      {pay.runsAt ? <p class="hint">{t('mdp.paid.runsAt', { time: clockWords(pay.runsAt) })}</p> : null}
    </>
  );
}

/** A week's heading: "This week: Sun 13 Dec to Sat 19 Dec". */
export function weekHeading(w: Pick<EarnedWeek, 'week' | 'from' | 'to'>, t: Translate): string {
  return t(w.week === 'last' ? 'mdp.paid.lastWeek' : 'mdp.paid.thisWeek', { from: dayWords(w.from), to: dayWords(w.to) });
}

/**
 * 2026-12-15 — `supervisor`: one of the hub's supervisors, signed in as themselves (E9). The card is theirs only where its owner let
 * them see it, which the server alone knows: refused, the card is simply not there — never a refusal shown in its place.
 */
export function HubPaidCard({ sbg, mdpId, supervisor = false }: { sbg: SbgClient | null; mdpId: string | undefined; supervisor?: boolean }) {
  const t = useT();
  const api = useMemo(() => (sbg ? createMdpApi(sbg) : null), [sbg]);
  const [view, setView] = useState<HubEarningsView | null>(null);
  const [error, setError] = useState<SbgError | null>(null);

  const load = useCallback(async () => {
    if (!api || !mdpId) return;
    const r = await api.earnings(mdpId);
    if (r.error) return setError(r.error);
    setError(null);
    setView(narrow<HubEarningsView>(r.data));
  }, [api, mdpId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!view) return error && !(supervisor && error.code === 'FORBIDDEN') ? <ErrorNote error={error} onRetry={() => void load()} /> : null;
  // A partner pays this hub, or nobody yet: nothing is booked here, and "What the partner owes you" says what is owed.
  if (!view.ours) return null;

  return (
    <>
      <Card title={t('mdp.paid.title')}>
        <p class="card__note">{t('mdp.paid.lede')}</p>
        {view.pay ? <PayStanding pay={view.pay} currency={view.currency} owner={!supervisor} /> : null}
        {/* 2026-12-22 — every payment behind the last one, each with its number and reference (money slice 2). */}
        {view.pay && api && mdpId ? <PaymentsToYouButton read={(offset) => api.payouts(mdpId, offset)} /> : null}
        {view.weeks.map((w) =>
          w.week === 'last' ? (
            // 2026-12-27 — last week is over: behind its own link, with the same lines and the same lists behind them (PastLink.tsx).
            <PastLink key={w.week} title={weekHeading(w, t)}>
              <WeekPaid week={w} currency={view.currency} api={api} mdpId={mdpId} />
            </PastLink>
          ) : (
            <div key={w.week}>
              <p class="t-body">
                <b>{weekHeading(w, t)}</b>
              </p>
              <WeekPaid week={w} currency={view.currency} api={api} mdpId={mdpId} />
            </div>
          ),
        )}
      </Card>
      {/* 2026-12-22 — the invoices we make for the hub each month (self-billing): its owner's, or a supervisor's let read the earnings. */}
      <SelfBilledInvoices sbg={sbg} kind="hub" id={mdpId} />
    </>
  );
}

/** One week: how much of each kind of work was paid for, the week in all, and the list behind each line. */
function WeekPaid({ week: w, currency, api, mdpId }: { week: EarnedWeek; currency: string; api: ReturnType<typeof createMdpApi> | null; mdpId: string | undefined }) {
  const t = useT();
  const [open, setOpen] = useState<EarnedKind | null>(null);
  const paid = w.kinds.filter((k) => k.count > 0);
  if (!paid.length) return <Note tone="info" icon="info" title={t('mdp.paid.noneWeek')} />;
  return (
    <>
      <div class="rows" role="list">
        {paid.map((k) => (
          <div role="listitem" key={k.kind}>
            <button type="button" class="row" onClick={() => setOpen(k.kind)}>
              <span class="row__body">
                <span class="row__t">{t(KIND_WORDS[k.kind])}</span>
                <span class="row__s">{countWords(k, t)}</span>
              </span>
              <span class="row__end">
                <b class="mono">{money(k.amount, currency)}</b>
                <Icon name="chevronRight" size={22} />
              </span>
            </button>
          </div>
        ))}
      </div>
      <p class="hint">{t('mdp.paid.weekTotal', { amount: money(w.total, currency) })}</p>
      {open && api && mdpId ? <PaidListSheet title={t(KIND_WORDS[open])} heading={weekHeading(w, t)} read={(offset) => api.earningsLines(mdpId, w.week, open, offset)} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

type ReadPage = (offset: number) => ReturnType<ReturnType<typeof createMdpApi>['earningsLines']>;

/** The list behind one line: each piece of work, when, what it was on, and what was booked for it — twenty at a time. */
export function PaidListSheet({ title, heading, read, onClose }: { title: string; heading: string; read: ReadPage; onClose: () => void }) {
  const t = useT();
  const [lines, setLines] = useState<EarnedLine[]>([]);
  const [total, setTotal] = useState(0);
  const [currency, setCurrency] = useState('');
  const [error, setError] = useState<SbgError | null>(null);
  const [busy, setBusy] = useState(false);

  const more = useCallback(
    async (offset: number) => {
      setBusy(true);
      const r = await read(offset);
      setBusy(false);
      if (r.error) return setError(r.error);
      setError(null);
      const page = narrow<EarnedLinesView>(r.data);
      setCurrency(page.currency);
      setTotal(page.total);
      setLines((was) => (offset === 0 ? page.items : [...was, ...page.items]));
    },
    [read],
  );

  useEffect(() => {
    void more(0);
    // Read once as it opens; "Show more" reads on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Sheet open onClose={onClose} title={title}>
      <p class="t-body">{heading}</p>
      {error ? <ErrorNote error={error} onRetry={() => void more(lines.length)} /> : null}
      <div class="rows" role="list">
        {lines.map((l, i) => (
          <div class="row row--static" role="listitem" key={`${l.at}-${l.reference}-${i}`}>
            <span class="row__body">
              <span class="row__t mono">{l.reference}</span>
              <span class="row__s">{when(l.at)}</span>
              {l.units !== undefined ? <span class="row__s">{t('mdp.paid.units', { count: l.units })}</span> : null}
            </span>
            <span class="row__end">
              <b class="mono">{money(l.amount, currency)}</b>
            </span>
          </div>
        ))}
      </div>
      {total ? <p class="hint">{t('mdp.paid.shown', { shown: lines.length, total })}</p> : null}
      {lines.length < total ? (
        <Button variant="link" icon="chevronDown" full={false} busy={busy} onClick={() => void more(lines.length)}>
          {t('mdp.paid.more')}
        </Button>
      ) : null}
      <Button variant="link" icon="check" onClick={onClose}>
        {t('mdp.wallScreens.done')}
      </Button>
    </Sheet>
  );
}
