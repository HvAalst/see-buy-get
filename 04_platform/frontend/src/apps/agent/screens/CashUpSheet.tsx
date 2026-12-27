import { useCallback, useEffect, useState } from 'preact/hooks';
import { narrow, type Result, type SbgError } from '../../../lib/sbg';
import { readerLocale, useT, type MessageKey, type Translate } from '../../../shared/i18n';
import { Button, ErrorNote, GlanceNumber, Icon, Note, PaperSheet, Sheet, usePaper } from '../../../shared/ui';
import { pageGot } from '../../../shared/ui/PaperSheet';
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
  /** 2026-12-27 — to the owner: what the day's cash took off the balance, what was topped up for it since, and what is left to top up. */
  topUp?: { left: number; toppedUp: number; amount: number };
  /** …and what was paid by phone or QR code: never in the till. */
  paidOtherwise?: { count: number; amount: number };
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
export function CashUpBody({ view, t, onTopUp }: { view: CashUpView; t: Translate; onTopUp?: (amount: number) => void }) {
  const sums = (p: { taken: number; givenBack: number; extraDays: number }) =>
    t('agent.cashUp.sums', { taken: money(p.taken, view.currency), back: money(p.givenBack, view.currency), extra: money(p.extraDays, view.currency) });
  return (
    <>
      <GlanceNumber label={t('agent.cashUp.inTill')} value={signed(view.inTill, view.currency)} sub={sums(view)} />
      {view.count === 0 ? <Note tone="info" icon="info" title={t('agent.cashUp.none')} /> : null}
      <ToTopUp view={view} t={t} onTopUp={onTopUp} />
      {view.paidOtherwise ? <p class="t-body">{t('agent.cashUp.paidOtherwise', { count: view.paidOtherwise.count, amount: money(view.paidOtherwise.amount, view.currency) })}</p> : null}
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
    </>
  );
}

/**
 * 2026-12-27 — WHAT THE SHOP TOPS UP FOR THIS DAY (the owner: "Build these 4"): what left its balance for the day's cash, not what is in the
 * till, as whatever it asked above our price is its own. One tap opens the top-up with that amount.
 */
function ToTopUp({ view, t, onTopUp }: { view: CashUpView; t: Translate; onTopUp?: (amount: number) => void }) {
  const due = view.topUp;
  if (!due) return null;
  if (!(due.amount > 0)) return <Note tone="ok" icon="check" title={t('agent.cashUp.topUpDone', { amount: money(due.left, view.currency) })} />;
  return (
    <>
      <Note
        tone="warn"
        icon="wallet"
        title={t('agent.cashUp.topUpTitle', { amount: money(due.amount, view.currency) })}
        detail={due.toppedUp > 0 ? t('agent.cashUp.topUpPart', { left: money(due.left, view.currency), done: money(due.toppedUp, view.currency) }) : t('agent.cashUp.topUpDetail')}
      />
      {onTopUp ? (
        <Button chevron={false} onClick={() => onTopUp(due.amount)}>
          {t('agent.cashUp.topUpNow', { amount: money(due.amount, view.currency) })}
        </Button>
      ) : null}
    </>
  );
}

/**
 * The sheet: today as it opens; the day before and the day after (never after today). To the owner (2026-12-27) `onTopUp`, the top-up
 * with the day's amount in it, and `sheet`, a month for the bookkeeper.
 */
export function CashUpSheet({ read, staff, onClose, onTopUp, sheet }: { read: ReadCashUp; staff: boolean; onClose: () => void; onTopUp?: (amount: number) => void; sheet?: BookkeeperSheet }) {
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
      {view ? <CashUpBody view={view} t={t} onTopUp={onTopUp} /> : null}
      {view ? (
        <div class="home__shopactions">
          <Button variant="link" icon="chevronLeft" full={false} busy={busy} onClick={() => void load(shiftDay(view.day, -1))}>
            {t('agent.cashUp.prevDay')}
          </Button>
          {view.day < view.today ? (
            <Button variant="link" icon="chevronRight" full={false} busy={busy} onClick={() => void load(shiftDay(view.day, 1))}>
              {t('agent.cashUp.nextDay')}
            </Button>
          ) : null}
        </div>
      ) : null}
      {view && sheet && !view.onlyYours ? <ForBookkeeper sheet={sheet} today={view.today} /> : null}
      <Button variant="link" icon="check" onClick={onClose}>
        {t('common.done')}
      </Button>
    </Sheet>
  );
}

/** 2026-12-27 — a month of the counter for the shop's bookkeeper: the server's own page, and a file for their program. */
export interface BookkeeperSheet {
  page: (month: string) => Promise<Result<unknown> | { data: null; error: null }>;
  file: (month: string) => Promise<void>;
  busy: boolean;
}

/** A month the server wrote as YYYY-MM, moved by whole months. */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 15)).toISOString().slice(0, 7);
}

/**
 * WHOSE THE CASH WAS, day by day: what was for SeeBuyGet, and what is the shop's own income — so a shop pays tax on its own part alone.
 * Until the tenth it opens on the month before, the one a bookkeeper asks for then.
 */
export function ForBookkeeper({ sheet, today }: { sheet: BookkeeperSheet; today: string }) {
  const t = useT();
  const newest = today.slice(0, 7);
  const [month, setMonth] = useState(() => (Number(today.slice(8, 10)) <= 10 ? shiftMonth(newest, -1) : newest));
  const paper = usePaper();
  const shown = new Date(`${month}-15T12:00:00Z`).toLocaleDateString(readerLocale(), { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const open = () => paper.show(t('agent.cashUp.sheetTitle'), async () => pageGot(await sheet.page(month), t('agent.cashUp.sheetGone')));
  return (
    <section aria-label={t('agent.cashUp.sheetTitle')} style="margin-top:20px">
      <PaperSheet state={paper} />
      <p class="t-label">{t('agent.cashUp.sheetTitle')}</p>
      <p class="card__note">{t('agent.cashUp.sheetNote')}</p>
      <p class="t-body">
        <b>{shown}</b>
      </p>
      <div class="home__shopactions">
        <Button variant="link" icon="chevronLeft" full={false} onClick={() => setMonth(shiftMonth(month, -1))}>
          {t('agent.cashUp.prevMonth')}
        </Button>
        {month < newest ? (
          <Button variant="link" icon="chevronRight" full={false} onClick={() => setMonth(shiftMonth(month, 1))}>
            {t('agent.cashUp.nextMonth')}
          </Button>
        ) : null}
      </div>
      <div class="linkcol">
        <Button variant="link" icon="paper" full={false} onClick={open}>
          {t('agent.cashUp.sheetOpen')}
        </Button>
        <Button variant="link" icon="download" full={false} busy={sheet.busy} onClick={() => void sheet.file(month)}>
          {t('agent.cashUp.sheetFile')}
        </Button>
      </div>
    </section>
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
