import { useEffect, useMemo, useState } from 'preact/hooks';
import type { SbgClient, SbgError } from '../../lib/sbg';
import { createNumbersApi, type NumbersApi, type NumbersOf, type NumbersPeriod, type NumbersView } from '../../lib/sbg/personas/numbers';
import { useT, type MessageKey } from '../i18n';
import { followLink } from '../launch';
import { Button, Card, GlanceNumber, Icon, Listing, ReadAloud, Sheet } from '../ui';
import { ErrorNote } from '../ui/ErrorNote';
import { OpensRow } from '../ui/OpensRow';
import { againstBefore, barsOf, crewGone, crewLines, dayShort, hourBars, hourSpan, madeOf, periodName, ROW_WORD, standingLines, stepFrom, TOTAL_WORD, wellLines, weekdayBars, weekdayName, whoSees, type Bar } from './numbers';
import { YearBody } from './YourYear';
import './numbers.css';

const PERIODS: ReadonlyArray<{ kind: NumbersPeriod; word: MessageKey }> = [
  { kind: 'week', word: 'numbers.week' },
  { kind: 'month', word: 'numbers.month' },
  { kind: 'year', word: 'numbers.year' },
];
const BARS_WORD: Record<NumbersPeriod, MessageKey> = { week: 'numbers.byDay', month: 'numbers.byWeek', year: 'numbers.byMonth' };
/** Pieces of work under which no busiest day is named: the server's own number (NUMBERS_LIMITS.busyLeast), said on the way there. */
export const BUSY_LEAST = 20;

/**
 * 2026-12-27 — YOUR NUMBERS (the owner: "like Spotify, I want the user to know in an overview how many parcels they delivered and when they
 * got busy or slowed down"): a row that says this week at once, and opens the rest. One part for every app that has it, so a driver and a
 * shop learn it once. Shown only to whoever the server answers: a person at a shop's counter is refused, and sees no row. A hub, a store
 * and a fleet have it too (slice 2): `id` is a hub's or a store's number. `bare`: the row alone, inside a list that is there already.
 */
export function YourNumbers({ sbg, kind, id, bare }: { sbg: SbgClient | null; kind: NumbersOf; id: string | undefined; bare?: boolean }) {
  const api = useMemo(() => (sbg && id ? createNumbersApi(sbg, kind, id) : null), [sbg, kind, id]);
  return api ? <YourNumbersRow api={api} kind={kind} bare={bare} /> : null;
}

/** The row and what it opens, from any client that answers the one call — for the test. */
export function YourNumbersRow({ api, kind, bare = false }: { api: NumbersApi; kind: NumbersOf; bare?: boolean }) {
  const t = useT();
  const [week, setWeek] = useState<NumbersView | null>(null);
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);
  const [back, setBack] = useState(false);
  useEffect(() => {
    let here = true;
    void api.read('week').then((r) => {
      if (!here) return;
      if ((r.error as SbgError | null)?.code === 'FORBIDDEN') setHidden(true);
      else if (r.data) setWeek(r.data as NumbersView);
    });
    return () => {
      here = false;
    };
  }, [api]);
  if (hidden) return null;
  const row = (
    <>
      <OpensRow icon="bars" title={t('numbers.title')} sub={week?.total ? t(ROW_WORD[kind], { count: week.total }) : t('numbers.row.none')} onOpen={() => setOpen(true)} />
      <Sheet open={open} onClose={() => setOpen(false)} title={t('numbers.title')}>
        {open ? <NumbersBody api={api} kind={kind} first={week} /> : null}
      </Sheet>
      {week?.recapOf ? (
        <>
          <OpensRow icon="star" title={t('numbers.recap.title')} sub={t('numbers.recap.row', { year: String(week.recapOf) })} onOpen={() => setBack(true)} />
          <Sheet open={back} onClose={() => setBack(false)} title={t('numbers.recap.title')}>
            {back ? <YearBody api={api} kind={kind} year={week.recapOf} /> : null}
          </Sheet>
        </>
      ) : null}
    </>
  );
  return bare ? row : <div class="rows">{row}</div>;
}

/** What the row opens: the period chosen, its number, its bars, when they are busy, and how well it went. */
export function NumbersBody({ api, kind, first = null }: { api: NumbersApi; kind: NumbersOf; first?: NumbersView | null }) {
  const t = useT();
  const [ask, setAsk] = useState<{ period: NumbersPeriod; at?: string; again?: number }>({ period: 'week' });
  const [view, setView] = useState<NumbersView | null>(first);
  const [error, setError] = useState<SbgError | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let here = true;
    setBusy(true);
    void api.read(ask.period, ask.at).then((r) => {
      if (!here) return;
      setBusy(false);
      setError((r.error as SbgError | null) ?? null);
      if (r.data) setView(r.data as NumbersView);
    });
    return () => {
      here = false;
    };
  }, [api, ask]);

  const v = view;
  const against = v ? againstBefore(v, t) : undefined;
  const lines = v ? wellLines(v, t) : [];
  const stand = v?.standing ? standingLines(v.standing, t) : undefined;
  return (
    <div class="nums" aria-busy={busy}>
      <div class="seg" role="group" aria-label={t('numbers.period')}>
        {PERIODS.map((p) => (
          <button key={p.kind} type="button" class={`seg__btn${ask.period === p.kind ? ' seg__btn--on' : ''}`} aria-pressed={ask.period === p.kind} onClick={() => setAsk({ period: p.kind })}>
            {t(p.word)}
          </button>
        ))}
      </div>
      {error ? <ErrorNote error={error} onRetry={() => setAsk({ ...ask, again: (ask.again ?? 0) + 1 })} /> : null}
      {v ? (
        <>
          <div class="nums__step">
            <button type="button" class="nums__go" aria-label={t('numbers.earlier')} disabled={busy || v.period.from <= v.keptFrom} onClick={() => setAsk({ period: v.period.kind, at: stepFrom(v.period, -1) })}>
              <Icon name="chevronLeft" size={24} />
            </button>
            <p class="nums__when" role="status">
              {periodName(v.period)}
            </p>
            <button type="button" class="nums__go" aria-label={t('numbers.later')} disabled={busy || v.period.running} onClick={() => setAsk({ period: v.period.kind, at: stepFrom(v.period, 1) })}>
              <Icon name="chevronRight" size={24} />
            </button>
          </div>
          <GlanceNumber label={t(TOTAL_WORD[kind])} value={v.total} sub={v.total ? madeOf(v, t) : t('numbers.none')} also={against} />
          {v.total ? <Bars title={t(BARS_WORD[v.period.kind])} bars={barsOf(v)} /> : null}
          {v.period.from < v.keptFrom ? <p class="hint">{t('numbers.since', { date: dayShort(v.keptFrom) })}</p> : null}

          <Card title={t('numbers.busy.title')}>
            {v.busy.enough ? (
              <>
                <dl class="nums__facts">
                  {v.busy.topDay !== undefined ? <Fact label={t('numbers.busy.day')} value={weekdayName(v.busy.topDay)} /> : null}
                  {v.busy.topHour !== undefined ? <Fact label={t('numbers.busy.hour')} value={hourSpan(v.busy.topHour)} /> : null}
                  {v.busy.quietDay !== undefined ? <Fact label={t('numbers.busy.quiet')} value={weekdayName(v.busy.quietDay)} /> : null}
                </dl>
                <Bars title={t('numbers.busy.weekdays')} bars={weekdayBars(v)} />
                <Bars title={t('numbers.busy.hours')} bars={hourBars(v)} />
                <p class="hint">{t('numbers.busy.basis')}</p>
              </>
            ) : (
              <p class="t-body">{t('numbers.busy.soon', { least: BUSY_LEAST, count: v.busy.total })}</p>
            )}
          </Card>

          {lines.length ? (
            <Card title={t('numbers.well.title')}>
              <dl class="nums__facts">
                {lines.map((l) => (
                  <Fact key={l.key} label={l.label} value={l.value} note={l.note} />
                ))}
              </dl>
              {/* 2026-12-27 — a driver's rating opened: what it is made of, and where a look at a low one stands (the Driver app's "Your rating"). */}
              {kind === 'driver' && v.rating ? (
                <Button variant="link" icon="star" onClick={() => void followLink('/?go=rating')}>
                  {t('numbers.well.ratingMadeOf')}
                </Button>
              ) : null}
            </Card>
          ) : null}
          {stand ? (
            <Card title={t('numbers.stand.title')}>
              <p class="t-body">{stand.says}</p>
              <p class="t-body">{stand.middle}</p>
              <p class="hint">{stand.basis}</p>
              <p class="hint">{t('numbers.stand.private')}</p>
            </Card>
          ) : null}
          {v.crew?.length ? <CrewCard v={v} /> : null}
          <p class="hint">{whoSees(v, t)}</p>
          <ReadAloud text={() => [periodName(v.period), `${t(TOTAL_WORD[kind])}: ${v.total}`, madeOf(v, t), against, ...lines.map((l) => `${l.label}: ${l.value}`), stand?.says].filter(Boolean).join('. ')} label={t('common.readAloud')} />
        </>
      ) : !error ? (
        <p class="hint" role="status">
          {t('numbers.reading')}
        </p>
      ) : null}
    </div>
  );
}

/**
 * A FLEET'S DRIVERS, SIDE BY SIDE: what each did for it, by name and never by how they did, so the list is no table of winners. Each reads
 * the same of themselves in their own app. What a driver did who has left stays in the fleet's total and is said under the list.
 */
function CrewCard({ v }: { v: NumbersView }) {
  const t = useT();
  const gone = crewGone(v);
  return (
    <Card title={t('numbers.crew.title')}>
      <Listing rows={v.crew!} words={(c) => [c.name]}>
        {(shown) => (
          <ul class="nums__crew">
            {shown.map((c) => (
              <li key={c.did} class="nums__mate">
                <b class="nums__name">{c.name}</b>
                {crewLines(c, t).map((line) => (
                  <span key={line}>{line}</span>
                ))}
              </li>
            ))}
          </ul>
        )}
      </Listing>
      {gone ? <p class="hint">{t('numbers.crew.gone', { count: gone })}</p> : null}
      <p class="hint">{t('numbers.crew.hint')}</p>
    </Card>
  );
}

export function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div class="nums__fact">
      <dt>{label}</dt>
      <dd>{value}</dd>
      {note ? <dd class="nums__note">{note}</dd> : null}
    </div>
  );
}

/**
 * BARS IN ROWS: words, bar, number. Its number stands on every bar, so the length only repeats it: nothing is told by a colour or by a tap,
 * it is read in the sun, by a screen reader and in black and white, and it grows with the reader's letters.
 */
export function Bars({ title, bars }: { title: string; bars: Bar[] }) {
  const most = Math.max(1, ...bars.map((b) => b.count));
  if (!bars.length) return null;
  return (
    <section class="nums__chart" aria-label={title}>
      <h3 class="nums__title">{title}</h3>
      <ol class="nums__bars">
        {bars.map((b) => (
          <li key={b.key} class="nums__bar">
            <span class="nums__label">{b.label}</span>
            <span class="nums__track" aria-hidden="true">
              {b.count ? <span class="nums__fill" style={`width:${Math.max(2, (b.count / most) * 100)}%`} /> : null}
            </span>
            <span class="nums__count">{b.count}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
