import { useCallback, useEffect, useState } from 'preact/hooks';
import { narrow, type Result, type SbgError } from '../../../lib/sbg';
import { readerLocale, useT, type MessageKey, type Translate } from '../../../shared/i18n';
import { Button, ErrorNote, GlanceNumber, Icon, Note, Sheet } from '../../../shared/ui';
import { money } from '../logic';

/**
 * 2026-12-22 — THE CASH-UP (the owner: "go ahead with the shop cash-up", money slice 3; backend shop-cash-up.ts). At the end of a
 * day the shop counts its till against what it should hold: cash parcels taken, cash handed back on an undo, extra days paid in
 * cash (the shop's to keep). The owner reads who at the counter took what; a person at the counter reads their own lines. One row
 * on My shop, for both, and one sheet with the day before and after. Every figure is the server's: nothing is added up here.
 */
export type CashUpKind = 'taken' | 'given_back' | 'extra_days';

export interface CashUpLine {
  at: string;
  kind: CashUpKind;
  parcelId: string;
  amount: number;
  name?: string;
  owner?: boolean;
  you?: boolean;
}

export interface CashUpPerson {
  name?: string;
  owner?: boolean;
  unknown?: boolean;
  you?: boolean;
  count: number;
  taken: number;
  givenBack: number;
  extraDays: number;
  inTill: number;
}

export interface CashUpView {
  day: string;
  today: string;
  clock: string;
  currency: string;
  onlyYours: boolean;
  taken: number;
  givenBack: number;
  extraDays: number;
  inTill: number;
  count: number;
  people: CashUpPerson[];
  lines: CashUpLine[];
}

/** An app with no client yet answers nothing: read as no day. */
export type ReadCashUp = (day?: string) => Promise<Result<unknown> | { data: null; error: null }>;

const KIND_WORDS: Record<CashUpKind, MessageKey> = {
  taken: 'agent.cashUp.kind.taken',
  given_back: 'agent.cashUp.kind.given_back',
  extra_days: 'agent.cashUp.kind.extra_days',
};

/** A day the server wrote as YYYY-MM-DD, moved by whole days. */
export function shiftDay(day: string, by: number): string {
  return new Date(Date.parse(`${day}T12:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);
}

/** The day as it stands: "Tuesday 22 December". */
const dayShown = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString(readerLocale(), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

/** The time on the shop's own clock (the day is the shop's), on the reader's where that clock cannot be read. */
function timeShown(at: string, clock: string): string {
  const opts: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };
  try {
    return new Date(at).toLocaleTimeString(readerLocale(), { ...opts, timeZone: clock });
  } catch {
    return new Date(at).toLocaleTimeString(readerLocale(), opts);
  }
}

const signed = (n: number, currency: string) => `${n < 0 ? '−' : ''}${money(Math.abs(n), currency)}`;

/** Who did a line, or whose row it is: their name, "You" for the owner reading their own, or not on the counter's record. */
export function whoOf(p: { name?: string; owner?: boolean }, t: Translate): string {
  return p.name ?? (p.owner ? t('agent.people.owner') : t('agent.cashUp.unknown'));
}

/** The day's figures, people and lines, from what the server said — pure, for the test. */
export function CashUpBody({ view, t }: { view: CashUpView; t: Translate }) {
  const sums = (p: { taken: number; givenBack: number; extraDays: number }) =>
    t('agent.cashUp.sums', { taken: money(p.taken, view.currency), back: money(p.givenBack, view.currency), extra: money(p.extraDays, view.currency) });
  return (
    <>
      <GlanceNumber label={t('agent.cashUp.inTill')} value={signed(view.inTill, view.currency)} sub={sums(view)} />
      {view.count === 0 ? <Note tone="info" icon="info" title={t('agent.cashUp.none')} /> : null}
      {!view.onlyYours && view.people.length ? (
        <>
          <p class="t-label">{t('agent.cashUp.people')}</p>
          <div class="rows" role="list">
            {view.people.map((p, i) => (
              <div class="row row--static" role="listitem" key={`p${i}`}>
                <span class="row__ic">
                  <Icon name={p.owner ? 'home' : 'person'} size={22} />
                </span>
                <span class="row__body">
                  <span class="row__t">{whoOf(p, t)}</span>
                  <span class="row__s">{sums(p)}</span>
                </span>
                <span class="row__end">
                  <b class="mono">{signed(p.inTill, view.currency)}</b>
                </span>
              </div>
            ))}
          </div>
        </>
      ) : null}
      {view.lines.length ? (
        <>
          <p class="t-label">{t('agent.cashUp.lines')}</p>
          <div class="rows" role="list">
            {view.lines.map((l, i) => (
              <div class="row row--static" role="listitem" key={`l${i}`}>
                <span class="row__body">
                  <span class="row__t">{t(KIND_WORDS[l.kind] ?? 'agent.cashUp.kind.taken')}</span>
                  <span class="row__s">
                    <span class="mono">{l.parcelId}</span> · {timeShown(l.at, view.clock)}
                    {view.onlyYours ? null : ` · ${whoOf(l, t)}`}
                  </span>
                </span>
                <span class="row__end">
                  <b class="mono">{l.kind === 'given_back' ? `−${money(l.amount, view.currency)}` : money(l.amount, view.currency)}</b>
                </span>
              </div>
            ))}
          </div>
        </>
      ) : null}
      {view.extraDays > 0 ? <p class="hint">{t('agent.cashUp.extraNote')}</p> : null}
      {view.taken > 0 ? <p class="hint">{t('agent.cashUp.walkUpNote')}</p> : null}
    </>
  );
}

/** The sheet: today as it opens; the day before and the day after (never after today). */
export function CashUpSheet({ read, staff, onClose }: { read: ReadCashUp; staff: boolean; onClose: () => void }) {
  const t = useT();
  const [view, setView] = useState<CashUpView | null>(null);
  const [error, setError] = useState<SbgError | null>(null);
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState<string | undefined>(undefined);
  const [done, setDone] = useState(false);

  const load = useCallback(
    async (day?: string) => {
      setBusy(true);
      setAsked(day);
      const r = await read(day);
      setBusy(false);
      setDone(true);
      if (r.error) return setError(r.error);
      setError(null);
      setView(r.data ? narrow<CashUpView>(r.data) : null);
    },
    [read],
  );

  useEffect(() => {
    void load();
    // Read today as it opens; the day buttons read on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Sheet open onClose={onClose} title={t('agent.cashUp.row')}>
      <p class="t-body">{t(view?.onlyYours ?? staff ? 'agent.cashUp.ledeStaff' : 'agent.cashUp.lede')}</p>
      {view ? <p class="t-label">{dayShown(view.day)}</p> : null}
      {error ? <ErrorNote error={error} onRetry={() => void load(asked)} /> : null}
      {!done ? (
        <p class="hint" role="status">
          {t('agent.cashUp.loading')}
        </p>
      ) : !view && !error ? (
        <Note tone="info" icon="info" title={t('agent.cashUp.none')} />
      ) : null}
      {view ? <CashUpBody view={view} t={t} /> : null}
      {view ? (
        <div class="home__shopactions">
          <Button variant="link" full={false} busy={busy} onClick={() => void load(shiftDay(view.day, -1))}>
            {t('agent.cashUp.prevDay')}
          </Button>
          {view.day < view.today ? (
            <Button variant="link" full={false} busy={busy} onClick={() => void load(shiftDay(view.day, 1))}>
              {t('agent.cashUp.nextDay')}
            </Button>
          ) : null}
        </div>
      ) : null}
      <Button variant="link" onClick={onClose}>
        {t('common.done')}
      </Button>
    </Sheet>
  );
}

/** The row on My shop that opens it: the owner's and each person's at the counter. */
export function CashUpRow({ staff, onOpen }: { staff: boolean; onOpen: () => void }) {
  const t = useT();
  return (
    <button type="button" class="row" onClick={onOpen}>
      <span class="row__ic">
        <Icon name="wallet" size={24} />
      </span>
      <span class="row__body">
        <span class="row__t">{t('agent.cashUp.row')}</span>
        <span class="row__s">{t(staff ? 'agent.cashUp.rowSubStaff' : 'agent.cashUp.rowSub')}</span>
      </span>
      <span class="row__end">
        <Icon name="chevronRight" size={22} />
      </span>
    </button>
  );
}
