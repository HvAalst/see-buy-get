import { useCallback, useEffect, useState } from 'preact/hooks';
import { narrow, type Result, type SbgError } from '../lib/sbg';
import { readerLocale, useT, type MessageKey, type Translate } from './i18n';
import { cash } from './money';
import { Button, ErrorNote, Note, Sheet } from './ui';

/**
 * 2026-12-22 — PAYMENTS TO YOU (the owner: "make sure that every/all expected actions works in all apps", money slice 2). Every
 * payment SeeBuyGet sent a payee of its own — a courier, a fleet, a hub — newest first, a page at a time: its amount, its state and
 * the day it reached it, the day of work it pays for, the masked number it went to and its reference, the line quoted when one did
 * not arrive. As a payment provider's payout list has it. One button and one sheet, the same in the Driver, Fleet and Hub apps;
 * each app reads the page through its own client (GET …/payouts). Every figure is the server's: nothing is worked out here.
 */
export type PayoutState = 'requested' | 'submitted' | 'settled' | 'failed' | 'reversed';

export interface PayoutRow {
  payoutId: string;
  amount: number;
  currency: string;
  status: PayoutState;
  /** When it reached that state. */
  at: string;
  /** The day of work it pays for, YYYY-MM-DD. */
  day: string;
  /** The masked number it was sent to, where the way pays to one. */
  to?: string;
  /** The payment's own reference, once it has one. */
  reference?: string;
}

export interface PayoutsPage {
  items: PayoutRow[];
  total: number;
}

/** An app with no client yet answers nothing: read as no payments. */
export type ReadPayouts = (offset: number) => Promise<Result<unknown> | { data: null; error: null }>;

export const PAYOUT_STATE_WORDS: Record<PayoutState, MessageKey> = {
  requested: 'payouts.state.requested',
  submitted: 'payouts.state.submitted',
  settled: 'payouts.state.settled',
  failed: 'payouts.state.failed',
  reversed: 'payouts.state.reversed',
};

/** The day a payment moved, on the reader's own clock: "Tue 15 Dec". */
const payDay = (at: string) => new Date(at).toLocaleDateString(readerLocale(), { weekday: 'short', day: 'numeric', month: 'short' });
/** A day the server wrote as YYYY-MM-DD, as it stands: "14 Dec". */
const workDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString(readerLocale(), { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** The rows, from what the server said — pure, for the test. */
export function PayoutRows({ rows, t }: { rows: PayoutRow[]; t: Translate }) {
  return (
    <div class="rows" role="list">
      {rows.map((p) => (
        <div class="row row--static" role="listitem" key={p.payoutId}>
          <span class="row__body">
            <span class="row__t">{t(PAYOUT_STATE_WORDS[p.status] ?? 'payouts.state.requested', { date: payDay(p.at) })}</span>
            <span class="row__s">{t('payouts.forDay', { date: workDay(p.day) })}</span>
            {p.to ? <span class="row__s mono">{t('payouts.to', { number: p.to })}</span> : null}
            {p.reference ? <span class="row__s mono">{t('payouts.reference', { ref: p.reference })}</span> : null}
          </span>
          <span class="row__end">
            <b class="mono">{cash(p.amount, p.currency)}</b>
          </span>
        </div>
      ))}
    </div>
  );
}

/** The sheet: read as it opens, "Show more" reads on. */
export function PaymentsToYouSheet({ read, onClose }: { read: ReadPayouts; onClose: () => void }) {
  const t = useT();
  const [rows, setRows] = useState<PayoutRow[]>([]);
  const [total, setTotal] = useState(0);
  const [read0, setRead0] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);
  const [busy, setBusy] = useState(false);

  const more = useCallback(
    async (offset: number) => {
      setBusy(true);
      const r = await read(offset);
      setBusy(false);
      setRead0(true);
      if (r.error) return setError(r.error);
      setError(null);
      const page = r.data ? narrow<PayoutsPage>(r.data) : { items: [], total: 0 };
      setTotal(page.total);
      setRows((was) => (offset === 0 ? page.items : [...was, ...page.items]));
    },
    [read],
  );

  useEffect(() => {
    void more(0);
    // Read once as it opens; "Show more" reads on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Sheet open onClose={onClose} title={t('payouts.title')}>
      <p class="t-body">{t('payouts.lede')}</p>
      {error ? <ErrorNote error={error} onRetry={() => void more(rows.length)} /> : null}
      {!read0 ? (
        <p class="hint" role="status">
          {t('payouts.loading')}
        </p>
      ) : !error && total === 0 ? (
        <Note tone="info" icon="info" title={t('payouts.none')} />
      ) : null}
      <PayoutRows rows={rows} t={t} />
      {total ? <p class="hint">{t('payouts.shown', { shown: rows.length, total })}</p> : null}
      {rows.length < total ? (
        <Button variant="link" icon="chevronDown" full={false} busy={busy} onClick={() => void more(rows.length)}>
          {t('payouts.more')}
        </Button>
      ) : null}
      <Button variant="link" icon="check" onClick={onClose}>
        {t('common.done')}
      </Button>
    </Sheet>
  );
}

/** The button that opens it, where a payee reads what it earned: its state is its own, so the sheet opens over any screen. */
export function PaymentsToYouButton({ read }: { read: ReadPayouts | null }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!read) return null;
  return (
    <>
      <Button variant="outline" full={false} chevron={false} onClick={() => setOpen(true)}>
        {t('payouts.open')}
      </Button>
      {open ? <PaymentsToYouSheet read={read} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
