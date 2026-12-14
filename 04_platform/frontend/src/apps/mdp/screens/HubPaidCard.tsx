import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createMdpApi, narrow, type SbgClient, type SbgError } from '../../../lib/sbg';
import { readerLocale, useT, type MessageKey, type Translate } from '../../../shared/i18n';
import { Button, Card, ErrorNote, Icon, Note, Sheet } from '../../../shared/ui';
import { money } from '../logic';

/**
 * 2026-12-14 — WHAT THE HUB WAS PAID (the owner's rule: a hub is paid its own fee, at the custody event). Where a company of ours
 * contracts the hub, each parcel it sorts, each whole bag it passes on and each store delivery it counts in is booked as owed to it,
 * at its own fee, the moment the work is done. This card reads that back from the books (GET mdps/:id/earnings): this week and last,
 * Sunday to Saturday, per kind, with how many and how much. Each line opens the list behind it, newest first, a page at a time.
 *
 * Its owner's alone, as its fee is (the server refuses everybody else). Not shown where a partner pays the hub instead: there
 * "What the partner owes you" on the home screen says it, and the two never hold the same money.
 */

export type EarnedKind = 'sort' | 'pass_on' | 'receiving';
export type EarnedWeekName = 'this' | 'last';

export interface EarnedWeek {
  week: EarnedWeekName;
  from: string;
  to: string;
  total: number;
  kinds: Array<{ kind: EarnedKind; count: number; amount: number }>;
}

export interface HubEarningsView {
  mdpId: string;
  ours: boolean;
  currency: string;
  weeks: EarnedWeek[];
}

export interface EarnedLine {
  at: string;
  kind: EarnedKind;
  reference: string;
  amount: number;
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

/** A week's heading: "This week: Sun 13 Dec to Sat 19 Dec". */
export function weekHeading(w: Pick<EarnedWeek, 'week' | 'from' | 'to'>, t: Translate): string {
  return t(w.week === 'last' ? 'mdp.paid.lastWeek' : 'mdp.paid.thisWeek', { from: dayWords(w.from), to: dayWords(w.to) });
}

export function HubPaidCard({ sbg, mdpId }: { sbg: SbgClient | null; mdpId: string | undefined }) {
  const t = useT();
  const api = useMemo(() => (sbg ? createMdpApi(sbg) : null), [sbg]);
  const [view, setView] = useState<HubEarningsView | null>(null);
  const [error, setError] = useState<SbgError | null>(null);
  const [open, setOpen] = useState<{ week: EarnedWeek; kind: EarnedKind } | null>(null);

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

  if (!view) return error ? <ErrorNote error={error} onRetry={() => void load()} /> : null;
  // A partner pays this hub, or nobody yet: nothing is booked here, and "What the partner owes you" says what is owed.
  if (!view.ours) return null;

  return (
    <>
      <Card title={t('mdp.paid.title')}>
        <p class="card__note">{t('mdp.paid.lede')}</p>
        {view.weeks.map((w) => {
          const paid = w.kinds.filter((k) => k.count > 0);
          return (
            <div key={w.week}>
              <p class="t-body">
                <b>{weekHeading(w, t)}</b>
              </p>
              {paid.length ? (
                <>
                  <div class="rows" role="list">
                    {paid.map((k) => (
                      <div role="listitem" key={k.kind}>
                        <button type="button" class="row" onClick={() => setOpen({ week: w, kind: k.kind })}>
                          <span class="row__body">
                            <span class="row__t">{t(KIND_WORDS[k.kind])}</span>
                            <span class="row__s">{t(COUNT_WORDS[k.kind], { count: k.count })}</span>
                          </span>
                          <span class="row__end">
                            <b class="mono">{money(k.amount, view.currency)}</b>
                            <Icon name="chevronRight" size={22} />
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                  <p class="hint">{t('mdp.paid.weekTotal', { amount: money(w.total, view.currency) })}</p>
                </>
              ) : (
                <Note tone="info" icon="info" title={t('mdp.paid.noneWeek')} />
              )}
            </div>
          );
        })}
      </Card>
      {open && api && mdpId ? (
        <PaidListSheet
          title={t(KIND_WORDS[open.kind])}
          heading={weekHeading(open.week, t)}
          read={(offset) => api.earningsLines(mdpId, open.week.week, open.kind, offset)}
          onClose={() => setOpen(null)}
        />
      ) : null}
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
            </span>
            <span class="row__end">
              <b class="mono">{money(l.amount, currency)}</b>
            </span>
          </div>
        ))}
      </div>
      {total ? <p class="hint">{t('mdp.paid.shown', { shown: lines.length, total })}</p> : null}
      {lines.length < total ? (
        <Button variant="link" full={false} busy={busy} onClick={() => void more(lines.length)}>
          {t('mdp.paid.more')}
        </Button>
      ) : null}
      <Button variant="link" onClick={onClose}>
        {t('mdp.wallScreens.done')}
      </Button>
    </Sheet>
  );
}
