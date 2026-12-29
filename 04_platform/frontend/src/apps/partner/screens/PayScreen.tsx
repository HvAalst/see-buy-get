import { useState } from 'preact/hooks';
import type { Result, SbgError } from '../../../lib/sbg';
import { dayShort, notCome, paidReady, paymentLine, SETTLE_WAYS, STATE_WORD, WAY_WORD, type SettlementRow, type SettleWay } from '../../../shared/carrierPay';
import { toCsv } from '../../../shared/csv';
import { triggerDownload } from '../../../shared/download';
import { useT, type Translate } from '../../../shared/i18n';
import type { LiveState } from '../../../shared/live';
import { cash } from '../../../shared/money';
import { Icon, PastLink, Sheet } from '../../../shared/ui';
import { ctag } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { Listing } from '../../../shared/ui/Listing';
import { deadlines, payable, payableBy, payNumber, payRows, type CarrierAccounts, type HandAccount } from '../carrier';
import type { PartnerActions, PartnerState } from '../usePartnerApp';
import { KIND, LiveTag } from './HomeScreen';

/**
 * 2026-12-26 — PAY (the owner: "the partner app should handle this"): every hand that handled the carrier's parcels, what it is owed
 * for the weeks that are over less the cash it holds for the carrier, on which number, and by when. The carrier pays from its own bank
 * or phone money and says so here; the hand says whether it came. One payment run is one list to download and one reference.
 */
export interface PayActs {
  onPaid: (a: HandAccount) => void;
  onEverybody: () => void;
  onAgain: (s: SettlementRow) => void;
  onAnswer: (s: SettlementRow, received: boolean) => void;
  onDownload: () => void;
}

/** What waits between the carrier and a hand, said under its figure, with the one thing to do about it. */
function OpenPayment({ s, busy, acts, t }: { s: SettlementRow; busy: boolean; acts: PayActs; t: Translate }) {
  const amount = cash(s.amount, s.currency);
  if (s.from === 'carrier' && s.state === 'said') return <span class="crow__sub">{t('partner.sell.pay.waits', { amount, date: dayShort(s.saidAt) })}</span>;
  if (s.from === 'carrier')
    return (
      <>
        <span class="cerr">
          {t('partner.sell.pay.denied', { amount })}
          {s.note ? ` “${s.note}”` : null}
          {/* 2026-12-26 — said a second time and denied again: stopped at once, and no day buys any more time. */}
          {s.again ? ` ${t('partner.sell.pay.deniedTwice')}` : s.stopsOn ? ` ${t('partner.sell.pay.deniedStops', { date: dayShort(s.stopsOn) })}` : null}
        </span>
        <span class="pa-acts">
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => acts.onAgain(s)}>
            {t('partner.sell.pay.again')}
          </button>
        </span>
      </>
    );
  if (s.state === 'not_received') return <span class="crow__sub">{t('partner.sell.pay.youDenied', { amount })}</span>;
  return (
    <>
      <span class="crow__sub">
        {t('partner.sell.pay.itSays', { amount, date: dayShort(s.saidAt) })} {paymentLine(s, t)}
      </span>
      <span class="pa-acts">
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => acts.onAnswer(s, true)}>
          {t('partner.hand.yes')}
        </button>
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => acts.onAnswer(s, false)}>
          {t('partner.hand.no')}
        </button>
      </span>
    </>
  );
}

/** One hand: what it is owed, on which number, by when — or what it hands the carrier. */
export function HandRow({ a, busy, acts, t }: { a: HandAccount; busy: boolean; acts: PayActs; t: Translate }) {
  const [copied, setCopied] = useState(false);
  const money = (n: number) => cash(n, a.currency);
  const owes = payable(a);
  const holds = a.due.amount < -0.005;
  const copy = async () => {
    try {
      await navigator.clipboard?.writeText(a.payOn ?? '');
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* no clipboard here: the number stays on the screen to copy by hand */
    }
  };
  return (
    <div class="crow crow--static">
      <span class="crow__body">
        <span class="crow__top">
          <span class="crow__name">{a.name}</span>
          <span class="ctag ctag--quiet">{t(KIND[a.payeeKind])}</span>
          {a.payBy && (owes || holds) ? <span class={ctag(a.overdue ? 'danger' : 'quiet')}>{t(a.overdue ? 'partner.hand.late' : 'partner.sell.pay.by', { date: dayShort(a.payBy) })}</span> : null}
        </span>
        {a.due.firstDay && a.due.lastDay && (owes || holds) ? (
          <span class="crow__sub">
            {t('partner.sell.pay.steps', { n: a.due.steps, from: dayShort(a.due.firstDay), to: dayShort(a.due.lastDay) })}
            {a.due.cash > 0.005 ? ` · ${t('partner.sell.pay.less', { earned: money(a.due.earned), cash: money(a.due.cash) })}` : null}
          </span>
        ) : null}
        {owes ? (
          a.payOn ? (
            <span class="crow__sub">{t('partner.sell.pay.on', { number: payNumber(a.payOn) })}</span>
          ) : (
            // 2026-12-29 — the hand is asked for one in its own app (backend PayoutNumberService.askFor): the carrier has no way to reach it.
            // One that is set but not shown was changed less than a day ago: said as that, for its days to pay do run.
            <span class="crow__sub">{!a.waitsForNumber ? t('partner.sell.pay.numberNew') : a.numberAskedAt ? t('partner.sell.pay.noNumberAsked', { date: dayShort(a.numberAskedAt) }) : t('partner.sell.pay.noNumber')}</span>
          )
        ) : null}
        {/* Under what it is about: a payment that never came has its own button below, and the two are never side by side. */}
        {owes ? (
          <span class="pa-acts">
            {a.payOn ? (
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => void copy()}>
                <Icon name={copied ? 'check' : 'copy'} size={14} /> {t(copied ? 'partner.sell.pay.copied' : 'partner.sell.pay.copy')}
              </button>
            ) : null}
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => acts.onPaid(a)}>
              <Icon name="check" size={14} /> {t('partner.sell.pay.iPaid')}
            </button>
          </span>
        ) : null}
        {a.running.amount > 0.005 ? <span class="crow__sub">{t('partner.hand.running', { amount: money(a.running.amount) })}</span> : null}
        {a.running.amount < -0.005 ? <span class="crow__sub">{t('partner.sell.pay.runningHolds', { amount: money(-a.running.amount) })}</span> : null}
        {a.open ? <OpenPayment s={a.open} busy={busy} acts={acts} t={t} /> : null}
      </span>
      <span class="crow__tail">{owes ? money(a.due.amount) : holds ? t('partner.sell.pay.handsYou', { amount: money(-a.due.amount) }) : money(0)}</span>
    </div>
  );
}

/** Somebody waits past the day: how many, and the day the shops stop taking parcels in for this carrier. On Pay, and on Home. */
/** How much is to be paid now — or, with nothing new due, what was said to be paid and never came: nobody is paid while somebody waits. */
export function PayTotal({ accounts, t }: { accounts: CarrierAccounts; t: Translate }) {
  const missing = notCome(accounts);
  const lost = missing > 0 ? t('partner.sell.pay.notCome', { amount: cash(missing, accounts.currency) }) : null;
  return (
    <>
      <p class="pa-total">{accounts.toPay > 0 ? t('partner.sell.pay.now', { amount: cash(accounts.toPay, accounts.currency) }) : (lost ?? t('partner.sell.pay.none'))}</p>
      {accounts.toPay > 0 && lost ? <p class="cerr">{lost}</p> : null}
    </>
  );
}

export function LateLine({ accounts, t }: { accounts: CarrierAccounts; t: Translate }) {
  const stops = deadlines(accounts).stops;
  return <p class="cerr">{t('partner.sell.pay.late', { n: accounts.overdueHands, date: stops ? dayShort(stops) : '' })}</p>;
}

/** The screen's inside, from what the server said — pure, for the test. */
export function PayBody({ accounts, failed, live, busy = false, error = null, acts, t }: { accounts: CarrierAccounts | null; failed: boolean; live: LiveState; busy?: boolean; error?: SbgError | null; acts: PayActs; t: Translate }) {
  const when = accounts ? deadlines(accounts) : {};
  // 2026-12-29 (E14) — whoever never said where its money goes: owed, and not late.
  const waits = accounts?.hands.filter((h) => h.waitsForNumber).length ?? 0;
  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('partner.sell.nav.pay')}</h1>
        <p class="cons__lede">{t('partner.sell.pay.lede')}</p>
      </header>
      <p class="pa-live">
        <LiveTag live={live} t={t} />
      </p>
      {failed ? <p class="cerr">{t('partner.app.failed')}</p> : null}
      {error ? <p class="cerr">{refusalSentence(error)}</p> : null}
      {!accounts ? (
        <p class="cons__empty" aria-busy="true" />
      ) : (
        <>
          <section class="cons__panel">
            <PayTotal accounts={accounts} t={t} />
            {accounts.toPay > 0 && when.by ? <p class="chint">{t('partner.sell.pay.hands', { n: accounts.toPayHands, date: dayShort(when.by) })}</p> : null}
            {accounts.overdueHands > 0 ? <LateLine accounts={accounts} t={t} /> : null}
            {waits ? <p class="chint">{t('partner.sell.pay.waitsNumber', { n: waits })}</p> : null}
            {accounts.cashOut > 0.005 ? <p class="chint">{t('partner.sell.pay.cashOut', { amount: cash(accounts.cashOut, accounts.currency) })}</p> : null}
            {accounts.toPayHands > 0 ? (
              <span class="pa-acts">
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={acts.onDownload}>
                  <Icon name="download" size={14} /> {t('partner.sell.pay.download')}
                </button>
                {accounts.toPayHands > 1 ? (
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={acts.onEverybody}>
                    <Icon name="check" size={14} /> {t('partner.sell.pay.everybody')}
                  </button>
                ) : null}
              </span>
            ) : null}
            {accounts.hands.length ? (
              <Listing rows={accounts.hands} words={(h) => [h.name, t(KIND[h.payeeKind]), h.payOn, h.payeeId]}>
                {(shown) => (
                  <div class="crows pa-hands">
                    {shown.map((h) => (
                      <HandRow key={h.payeeId} a={h} busy={busy} acts={acts} t={t} />
                    ))}
                  </div>
                )}
              </Listing>
            ) : null}
          </section>
          {accounts.history.length ? (
            // 2026-12-27 — the payments so far behind a link (PastLink.tsx): one that did not come is said above, with its hand.
            <div>
              <PastLink look="console" title={t('partner.hand.payments')} count={accounts.history.length}>
              <Listing rows={accounts.history} words={(s) => [s.name, s.reference, dayShort(s.saidAt), t(STATE_WORD[s.state])]}>
                {(shown) => (
                  <div class="crows pa-hands">
                    {shown.map((s) => (
                      <div class="crow crow--static" key={s.settlementId}>
                        <span class="crow__body">
                          <span class="crow__top">
                            <span class="crow__name">{s.name}</span>
                            <span class={ctag(s.state === 'not_received' ? 'danger' : s.state === 'said' ? 'quiet' : 'ok')}>{t(STATE_WORD[s.state])}</span>
                          </span>
                          <span class="crow__sub">
                            {t(s.from === 'carrier' ? 'partner.hand.youPaid' : 'partner.hand.paidYou')} · {dayShort(s.saidAt)} · {paymentLine(s, t)}
                          </span>
                        </span>
                        <span class="crow__tail">{cash(s.amount, s.currency)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Listing>
              </PastLink>
            </div>
          ) : null}
        </>
      )}
      <p class="chint">{t('partner.sell.pay.moves')}</p>
    </>
  );
}

/** How it was paid, and its reference, in the console's own controls. */
function HowPaid({ way, onWay, reference, onReference, t }: { way: SettleWay; onWay: (w: SettleWay) => void; reference: string; onReference: (r: string) => void; t: Translate }) {
  return (
    <>
      <div role="radiogroup" aria-label={t('partner.hand.how')}>
        <p class="cfield__label">{t('partner.hand.how')}</p>
        {SETTLE_WAYS.map((w) => (
          <label key={w} class="cfield--check">
            <input type="radio" name="carrier-way" checked={way === w} onChange={() => onWay(w)} />
            <span>{t(WAY_WORD[w])}</span>
          </label>
        ))}
      </div>
      <label class="cfield">
        <span class="cfield__label">{t(way === 'cash' ? 'partner.hand.referenceCash' : 'partner.hand.reference')}</span>
        <input class="cinput" maxLength={80} autoComplete="off" value={reference} onInput={(e) => onReference(e.currentTarget.value)} />
      </label>
      {paidReady(way, reference) ? null : <p class="chint">{t('partner.hand.needReference')}</p>}
    </>
  );
}

type Open = { kind: 'paid'; a: HandAccount } | { kind: 'everybody' } | { kind: 'again'; s: SettlementRow } | { kind: 'no'; s: SettlementRow };

export function PayScreen({ state, actions }: { state: PartnerState; actions: PartnerActions }) {
  const t = useT();
  const [open, setOpen] = useState<Open | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);
  const [way, setWay] = useState<SettleWay>('phone');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const accounts = state.accounts;
  const client = actions.partnerClient();
  const start = (next: Open) => {
    setError(null);
    setReference('');
    setNote('');
    setOpen(next);
  };
  const extra = reference.trim() ? { reference: reference.trim() } : {};

  /** One after another, so a refusal stops the run where it is: whoever was said paid before it stays said. */
  const say = async (calls: Array<() => Promise<Result<unknown>> | undefined>) => {
    setBusy(true);
    setError(null);
    let refused: SbgError | null = null;
    for (const call of calls) {
      const r = await call();
      if (r?.error) {
        refused = r.error;
        break;
      }
    }
    await actions.refresh();
    setBusy(false);
    if (refused) return setError(refused);
    setOpen(null);
  };
  const paid = (a: HandAccount) => () => client?.sayPaid(a.payeeId, { way, ...extra, expected: a.due.amount });
  const answer = (s: SettlementRow, received: boolean) => say([() => client?.answerPaid(s.settlementId, received, note.trim() || undefined)]);
  const due = accounts?.hands.filter(payable) ?? [];
  const run = payableBy(due, way);
  const runTotal = run.reduce((s, h) => s + h.due.amount, 0);
  // The figure as last read: one that moved while the sheet was open is said again before it is confirmed.
  const one = open?.kind === 'paid' ? due.find((h) => h.payeeId === open.a.payeeId) : undefined;
  const acts: PayActs = {
    onPaid: (a) => start({ kind: 'paid', a }),
    onEverybody: () => start({ kind: 'everybody' }),
    onAgain: (s) => start({ kind: 'again', s }),
    onAnswer: (s, received) => (received ? void answer(s, true) : start({ kind: 'no', s })),
    onDownload: () => {
      if (!accounts) return;
      const heads = ['name', 'kind', 'number', 'amount', 'money', 'steps', 'from', 'to'] as const;
      triggerDownload(`seebuyget-payments-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(heads.map((h) => t(`partner.sell.csv.${h}` as never)), payRows(accounts, (h) => t(KIND[h.payeeKind]))));
    },
  };
  const title = !open ? '' : open.kind === 'paid' ? t('partner.sell.sheet.paid', { name: open.a.name }) : open.kind === 'everybody' ? t('partner.sell.pay.everybody') : open.kind === 'again' ? t('partner.sell.sheet.paid', { name: open.s.name }) : t('partner.hand.noTitle');
  const confirm = (amount: string, onClick: () => void) => (
    <button type="button" class="cbtn cbtn--primary" disabled={busy || !paidReady(way, reference)} onClick={onClick}>
      {t('partner.sell.sheet.confirm', { amount })}
    </button>
  );
  return (
    <>
      <PayBody accounts={accounts} failed={state.owedFailed} live={state.live} busy={busy} error={open ? null : error} acts={acts} t={t} />
      <Sheet open={Boolean(open)} onClose={() => setOpen(null)} title={title}>
        {error ? <p class="cerr">{refusalSentence(error)}</p> : null}
        {open?.kind === 'paid' && one ? (
          <>
            {one.payOn ? <p class="chint">{t('partner.sell.pay.on', { number: payNumber(one.payOn) })}</p> : null}
            <HowPaid way={way} onWay={setWay} reference={reference} onReference={setReference} t={t} />
            <p class="chint">{t('partner.hand.tellsThem', { name: one.name })}</p>
            {confirm(cash(one.due.amount, one.currency), () => void say([paid(one)]))}
          </>
        ) : null}
        {open?.kind === 'paid' && !one ? <p class="chint">{t('partner.sell.sheet.nothing')}</p> : null}
        {open?.kind === 'everybody' && accounts ? (
          due.length ? (
            <>
              {run.length ? <p class="chint">{t('partner.sell.sheet.everybody', { n: run.length, amount: cash(runTotal, accounts.currency) })}</p> : null}
              {run.length < due.length ? <p class="chint">{t('partner.sell.sheet.without', { n: due.length - run.length })}</p> : null}
              <HowPaid way={way} onWay={setWay} reference={reference} onReference={setReference} t={t} />
              {run.length ? confirm(cash(runTotal, accounts.currency), () => void say(run.map(paid))) : null}
            </>
          ) : (
            <p class="chint">{t('partner.sell.sheet.nothing')}</p>
          )
        ) : null}
        {open?.kind === 'again' ? (
          <>
            <HowPaid way={way} onWay={setWay} reference={reference} onReference={setReference} t={t} />
            <p class="chint">{t('partner.hand.tellsThem', { name: open.s.name })}</p>
            {confirm(cash(open.s.amount, open.s.currency), () => void say([() => client?.sayPaidAgain(open.s.settlementId, { way, ...extra })]))}
          </>
        ) : null}
        {open?.kind === 'no' ? (
          <>
            <label class="cfield">
              <span class="cfield__label">{t('partner.hand.noNote')}</span>
              <input class="cinput" maxLength={300} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
            </label>
            <p class="chint">{t('partner.sell.sheet.noHint', { name: open.s.name })}</p>
            <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => void answer(open.s, false)}>
              {t('partner.hand.noSend')}
            </button>
          </>
        ) : null}
      </Sheet>
    </>
  );
}
