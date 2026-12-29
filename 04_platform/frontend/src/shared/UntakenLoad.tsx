import { useEffect, useRef, useState } from 'preact/hooks';
import type { SbgClient, SbgError } from '../lib/sbg';
import { loadMoment } from './LoadContact';
import { formatMoney, readerLocale, useT } from './i18n';
import { Button, Note, refusalSentence } from './ui';

/**
 * 2026-12-29 — A LOAD THAT NO DRIVER TAKES, AND WHAT ITS SENDER CAN CHANGE (the owner: "Build all three"). The same in the Send, Shop,
 * Store and Business apps: that nobody took it and since when, and under it each change as one tap: pay up to more, let drivers name
 * their price, another day, or take it back. The server says when it is time and what can be changed (backend load-untaken.ts); each
 * change puts the load before the drivers again. Nothing shows on a load that does not wait. `look` draws it as the phone apps or as the
 * console.
 */
export interface UntakenView {
  since: string;
  overdue: boolean;
  raiseTo?: number[];
  canOpen?: boolean;
}

/** The part of a load's row this reads. Every app's own load type has it. */
export interface LoadNobodyTook {
  freightId: string;
  code: string;
  status: string;
  commitMode?: string;
  currency?: string;
  maxSpend?: number;
  scheduledPickupAt?: string;
  canCancel?: boolean;
  awaitingPayment?: string;
  instructions?: { deliveryWindow?: string };
  untaken?: UntakenView;
}

/** The hour a load with no hour of its own is put off to, on the sender's clock. */
const MORNING = 8;
const DAYS_OFFERED = 4;

/** The days it can be put off to: the four after the day it was to be picked up, or after today, at the hour it had. */
export function daysToPutOff(scheduledPickupAt: string | undefined, now: Date = new Date()): Date[] {
  const had = scheduledPickupAt ? new Date(scheduledPickupAt) : null;
  const known = had !== null && !Number.isNaN(had.getTime());
  const from = known && had > now ? had : now;
  return Array.from({ length: DAYS_OFFERED }, (_, i) => new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1 + i, known ? had.getHours() : MORNING, known ? had.getMinutes() : 0));
}

const dayWord = (d: Date) => d.toLocaleString(readerLocale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function UntakenLoad({ load, sbg, look = 'app', counter = false, always = false, onChanged }: { load: LoadNobodyTook; sbg: SbgClient | null; look?: 'app' | 'console'; /** At a shop's counter: the money is the customer's. */ counter?: boolean; /** Where the app has no other way to take a load back: offered as long as no driver has it. */ always?: boolean; onChanged: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const here = useRef(true);
  useEffect(() => () => void (here.current = false), []);
  const u = load.untaken;
  const waits = (load.status === 'available' || load.status === 'scheduled') && !load.awaitingPayment;
  const back = Boolean(load.canCancel && waits && (u || always));
  if (!sbg || (!u && !back && !done)) return null;

  const con = look === 'console';
  const run = async (act: () => Promise<{ error: unknown }>, said: string) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const r = await act();
    if (!here.current) return;
    setBusy(false);
    if (r.error) return setProblem(refusalSentence(r.error as SbgError));
    setAsking(false);
    setDone(said);
    onChanged();
  };
  const again = (body: { maxSpend?: number; openToPrices?: boolean; scheduledPickupAt?: string }, said: string) =>
    void run(() => sbg.request((c) => c.POST('/v1/sbg/dispatch/freight/{id}/offer-again', { params: { path: { id: load.freightId } }, body } as never)) as Promise<{ error: unknown }>, said);
  const takeBack = () =>
    void run(
      () => sbg.request((c) => c.POST('/v1/sbg/dispatch/freight/{id}/cancel', { params: { path: { id: load.freightId } }, body: { reason: t(u ? 'common.load.untaken.reason' : 'common.load.untaken.reasonOwn') } } as never)) as Promise<{ error: unknown }>,
      t('common.load.untaken.done.back'),
    );
  const money = (n: number) => formatMoney(n, load.currency);
  const hint = (words: string) => <p class={con ? 'chint' : 'hint'}>{words}</p>;
  const label = (words: string) => <p class={con ? 'cfield__label' : 'field__label'}>{words}</p>;
  const tap = (key: string, words: string, onClick: () => void, danger = false) =>
    con ? (
      <button key={key} type="button" class={`cbtn cbtn--sm ${danger ? 'cbtn--danger' : 'cbtn--ghost'}`} disabled={busy} onClick={onClick}>
        {words}
      </button>
    ) : (
      <Button key={key} variant={danger ? 'primary' : 'outline'} full={false} chevron={false} disabled={busy} onClick={onClick}>
        {words}
      </Button>
    );
  const row = (children: preact.ComponentChildren) => <div class={con ? 'twr-panelend' : 'btnrow'}>{children}</div>;

  const taking = !back ? null : asking ? (
    <>
      {label(t('common.load.untaken.backAsk', { code: load.code }))}
      {row(
        <>
          {tap('yes', t('common.load.untaken.backYes'), takeBack, true)}
          {tap('keep', t('common.load.untaken.keep'), () => setAsking(false))}
        </>,
      )}
    </>
  ) : con ? (
    row(tap('back', t('common.load.untaken.back'), () => setAsking(true)))
  ) : (
    <Button variant="link" icon="close" full={false} onClick={() => setAsking(true)}>
      {t('common.load.untaken.back')}
    </Button>
  );
  const answer = (
    <>
      {problem ? (
        <p class={con ? 'cerr' : 'hint'} role="alert">
          {problem}
        </p>
      ) : null}
      {done && !u ? con ? <p class="cnote" role="status">{done}</p> : <Note tone="ok" icon="check" title={done} /> : null}
    </>
  );
  // Not waiting too long: only the way to take it back, and what came of a change made a moment ago.
  if (!u)
    return (
      <div class={con ? undefined : 'untaken'}>
        {answer}
        {taking}
      </div>
    );

  const since = t('common.load.untaken.since', { when: loadMoment(u.since) });
  const title = t(u.overdue ? 'common.load.untaken.titleOverdue' : 'common.load.untaken.title');
  const window = load.instructions?.deliveryWindow;
  const body = (
    <>
      {con ? hint(since) : null}
      {u.raiseTo?.length ? (
        <>
          {label(load.maxSpend != null ? t('common.load.untaken.payNow', { amount: money(load.maxSpend) }) : t('common.load.untaken.payTitle'))}
          {counter ? hint(t('common.load.untaken.counter')) : null}
          {row(u.raiseTo.map((n) => tap(`pay-${n}`, t('common.load.untaken.pay', { amount: money(n) }), () => again({ maxSpend: n }, t('common.load.untaken.done.pay', { amount: money(n) })))))}
        </>
      ) : null}
      {u.canOpen ? (
        <>
          {label(t('common.load.untaken.ownRate'))}
          {row(tap('open', t('common.load.untaken.open'), () => again({ openToPrices: true }, t('common.load.untaken.done.open'))))}
          {hint(t('common.load.untaken.openHint'))}
        </>
      ) : null}
      {load.commitMode === 'negotiate' && !u.raiseTo?.length ? hint(t('common.load.untaken.named')) : null}
      {label(t('common.load.untaken.day'))}
      {row(daysToPutOff(load.scheduledPickupAt).map((d) => tap(d.toISOString(), dayWord(d), () => again({ scheduledPickupAt: d.toISOString() }, t('common.load.untaken.done.day', { when: dayWord(d) })))))}
      {window ? hint(t('common.load.untaken.window', { window })) : null}
      {answer}
      {taking}
    </>
  );
  return con ? (
    <section class="cons__panel" data-untaken>
      <div class="cons__panelhead">
        <span class="cons__panelt">{title}</span>
      </div>
      {body}
    </section>
  ) : (
    <div class="untaken" data-untaken>
      <Note tone="warn" icon="clock" title={title} detail={since} />
      {body}
    </div>
  );
}
