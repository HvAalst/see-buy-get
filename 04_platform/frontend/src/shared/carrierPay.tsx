import { useEffect, useState } from 'preact/hooks';
import { narrow, type SbgClient, type SbgError } from '../lib/sbg';
import type { components } from '../lib/sbg/schema';
import { formatDate, useT, type MessageKey, type Translate } from './i18n';
import { cash } from './money';
import { NeedsNumber, OwedRows, type MyPartnerOwed, type PartnerOwedRow } from './partnerOwed';
import { Button, Card, Icon, Listing, PastLink, Sheet } from './ui';
import { Choice } from './ui/Choice';
import { ErrorNote } from './ui/ErrorNote';

/**
 * 2026-12-26 — WHAT A CARRIER OWES YOU, WEEK BY WEEK (the owner: "the partner app should handle this"). Where SeeBuyGet only matches,
 * a local carrier sells the trip, takes the price, and pays every shop, hub, driver and fleet itself. Each of them reads here what it
 * is owed for the weeks that are over and by when, what it holds of the carrier's cash, and says whether a payment came: the
 * carrier's word alone does not settle it. SeeBuyGet counts the steps and moves none of the money.
 */
export type HandAccount = components['schemas']['HandAccount'];
export type SettlementRow = components['schemas']['SettlementRow'];
export type MyCarrierAccounts = components['schemas']['MyCarrierAccounts'];
export type SettleWay = SettlementRow['way'];

export const SETTLE_WAYS: readonly SettleWay[] = ['phone', 'bank', 'cash'];
export const WAY_WORD: Record<SettleWay, MessageKey> = { phone: 'partner.hand.way.phone', bank: 'partner.hand.way.bank', cash: 'partner.hand.way.cash' };
export const STATE_WORD: Record<SettlementRow['state'], MessageKey> = {
  said: 'partner.hand.state.said',
  received: 'partner.hand.state.received',
  silent: 'partner.hand.state.silent',
  not_received: 'partner.hand.state.not_received',
  // 2026-12-26 — denied, and its proof seen by our staff: it stands (CarrierSettleService.prove).
  proven: 'partner.hand.state.proven',
};

/** A day of the server's (2026-12-26), as the reader writes it — the day itself, never the one before in another time zone. */
export const dayShort = (day: string): string => formatDate(`${day.slice(0, 10)}T12:00:00.000Z`, { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** 2026-12-26 — what the carrier said it paid and its hand says never came: owed still, though it counts in no figure of what is to be paid next. */
export const notCome = (a: { hands: readonly Pick<HandAccount, 'open'>[] }): number =>
  a.hands.reduce((sum, h) => sum + (h.open?.from === 'carrier' && h.open.state === 'not_received' ? h.open.amount : 0), 0);

/** Cash needs no reference; a bank or a phone payment is looked up by it. */
export const paidReady = (way: SettleWay, reference: string): boolean => way === 'cash' || reference.trim().length > 0;

/** What the hand can hand over now: all it holds more than it earned, this week's too — a shop may be asked to before the week is over. */
export function toHandOver(a: Pick<HandAccount, 'due' | 'running'>): { amount: number; all: boolean } | null {
  const all = Math.round(-(a.due.amount + a.running.amount) * 100) / 100;
  if (all > 0.005) return { amount: all, all: true };
  const due = Math.round(-a.due.amount * 100) / 100;
  return due > 0.005 ? { amount: due, all: false } : null;
}

/** The two things said when money was paid outside SeeBuyGet: how, and its reference. */
export function PaidOutside({ id, way, onWay, reference, onReference }: { id: string; way: SettleWay; onWay: (w: SettleWay) => void; reference: string; onReference: (r: string) => void }) {
  const t = useT();
  return (
    <>
      <Choice id={`${id}-way`} label={t('partner.hand.how')} options={SETTLE_WAYS.map((w) => ({ value: w, label: t(WAY_WORD[w]) }))} value={way} onChange={(w) => onWay(w as SettleWay)} />
      <div class="field" style="margin-top:12px">
        <label class="field__label" for={`${id}-ref`}>
          {t(way === 'cash' ? 'partner.hand.referenceCash' : 'partner.hand.reference')}
        </label>
        <input id={`${id}-ref`} class="input" maxLength={80} autoComplete="off" value={reference} onInput={(e) => onReference(e.currentTarget.value)} />
        {/* 2026-12-29 — what the button below still waits for, in words. */}
        {paidReady(way, reference) ? null : <p class="hint">{t('partner.hand.needReference')}</p>}
      </div>
    </>
  );
}

/** One payment between the two, as one line of the earlier ones. */
export function paymentLine(s: SettlementRow, t: Translate): string {
  return [t(WAY_WORD[s.way]), s.reference, `${dayShort(s.firstDay)} – ${dayShort(s.lastDay)}`].filter(Boolean).join(' · ');
}

export interface CarrierPayActs {
  onYes: (s: SettlementRow) => void;
  onNo: (s: SettlementRow) => void;
  onHandOver: (a: HandAccount) => void;
  onAgain: (s: SettlementRow) => void;
  onSteps: (a: HandAccount) => void;
}

/** What stands between a carrier and this hand — pure, for the test. */
export function CarrierPayBody({ a, history, busy = false, needsNumber = false, acts, t }: { a: HandAccount; history: SettlementRow[]; busy?: boolean; /** It has not said where it wants its money. */ needsNumber?: boolean; acts: CarrierPayActs; t: Translate }) {
  const carrier = a.carrierName;
  const money = (n: number) => cash(n, a.currency);
  const over = toHandOver(a);
  const open = a.open;
  const late = a.overdue && a.payBy;
  return (
    <Card title={t('partner.hand.title', { carrier })}>
      {open && open.from === 'carrier' && open.state === 'said' ? (
        <div class="note note--info">
          <span class="note__ic">
            <Icon name="wallet" size={22} />
          </span>
          <div class="note__body">
            <p class="note__t">{t('partner.hand.saidPaid', { carrier, amount: money(open.amount), date: dayShort(open.saidAt) })}</p>
            <p class="note__d">{paymentLine(open, t)}</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
              <Button full={false} chevron={false} icon="check" busy={busy} onClick={() => acts.onYes(open)}>
                {t('partner.hand.yes')}
              </Button>
              <Button variant="outline" full={false} chevron={false} disabled={busy} onClick={() => acts.onNo(open)}>
                {t('partner.hand.no')}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
      {open && open.from === 'carrier' && open.state === 'not_received' ? (
        <>
          <p class="t-body">{t('partner.hand.deniedByMe', { carrier, amount: money(open.amount) })}</p>
          <div class="linkcol">
            <Button variant="link" icon="check" full={false} busy={busy} onClick={() => acts.onYes(open)}>
              {t('partner.hand.cameAfterAll')}
            </Button>
          </div>
        </>
      ) : null}
      {open && open.from === 'hand' && open.state === 'said' ? <p class="t-body">{t('partner.hand.waits', { carrier, amount: money(open.amount), date: dayShort(open.saidAt) })}</p> : null}
      {open && open.from === 'hand' && open.state === 'not_received' ? (
        <>
          <p class="t-body">
            {t('partner.hand.denied', { carrier, amount: money(open.amount) })}
            {open.note ? ` “${open.note}”` : null}
          </p>
          <div class="linkcol">
            <Button variant="link" icon="repeat" full={false} onClick={() => acts.onAgain(open)}>
              {t('partner.hand.again')}
            </Button>
          </div>
        </>
      ) : null}

      {a.due.amount > 0.005 ? (
        <p class="t-body">
          <b>{t('partner.hand.owes', { carrier, amount: money(a.due.amount) })}</b>
          {a.payBy ? ` ${t(late ? 'partner.hand.late' : 'partner.hand.by', { date: dayShort(a.payBy) })}` : null}
        </p>
      ) : null}
      {needsNumber && (a.due.amount > 0.005 || a.running.amount > 0.005) ? <NeedsNumber t={t} {...(a.waitsForNumber ? { carrier } : {})} /> : null}
      {a.due.amount < -0.005 ? (
        <p class="t-body">
          <b>{t('partner.hand.holds', { carrier, amount: money(-a.due.amount) })}</b>
          {a.payBy ? ` ${t(late ? 'partner.hand.handLate' : 'partner.hand.handBy', { date: dayShort(a.payBy) })}` : null}
        </p>
      ) : null}
      {a.due.cash > 0.005 ? <p class="hint">{t('partner.hand.less', { earned: money(a.due.earned), cash: money(a.due.cash) })}</p> : null}
      {a.running.amount > 0.005 ? <p class="hint">{t('partner.hand.running', { amount: money(a.running.amount) })}</p> : null}
      {a.running.amount < -0.005 ? <p class="hint">{t('partner.hand.runningHolds', { amount: money(-a.running.amount) })}</p> : null}
      {over ? (
        <Button variant="outline" icon="send" chevron={false} disabled={busy} onClick={() => acts.onHandOver(a)}>
          {t('partner.hand.handOver', { amount: money(over.amount) })}
        </Button>
      ) : null}
      <p class="hint">{t('partner.hand.note', { carrier })}</p>
      <div class="linkcol">
        <Button variant="link" icon="paper" full={false} onClick={() => acts.onSteps(a)}>
          {t('partner.hand.steps')}
        </Button>
        {/* 2026-12-27 — the payments that are over: a payment that still waits for a word is said above, never only in here. */}
        <PastLink title={t('partner.hand.payments')} count={history.length} icon="wallet">
          <Listing rows={history} words={(s) => [s.reference, dayShort(s.saidAt), cash(s.amount, s.currency), t(STATE_WORD[s.state])]}>
            {(shown) => (
              <div class="rows" role="list">
                {shown.map((s) => (
                  <div class="row" role="listitem" key={s.settlementId}>
                    <span class="row__body">
                      <span class="row__t">
                        {t(s.from === 'carrier' ? 'partner.hand.paidYou' : 'partner.hand.youPaid')} · {t(STATE_WORD[s.state])}
                      </span>
                      <span class="row__meta">
                        {dayShort(s.saidAt)} · {paymentLine(s, t)}
                      </span>
                    </span>
                    <span class="row__end">{cash(s.amount, s.currency)}</span>
                  </div>
                ))}
              </div>
            )}
          </Listing>
        </PastLink>
      </div>
    </Card>
  );
}

type Open = { kind: 'over'; a: HandAccount } | { kind: 'again'; s: SettlementRow } | { kind: 'no'; s: SettlementRow } | { kind: 'steps'; a: HandAccount };

/** What each carrier owes this sign-in, read as the screen opens and after each thing said. Shows nothing where no carrier does. */
export function CarrierPayCard({ sbg }: { sbg: SbgClient | null }) {
  const t = useT();
  const [view, setView] = useState<MyCarrierAccounts | null>(null);
  const [open, setOpen] = useState<Open | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);
  const [way, setWay] = useState<SettleWay>('phone');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [steps, setSteps] = useState<PartnerOwedRow[] | null>(null);

  const read = async () => {
    if (!sbg) return;
    const r = await sbg.request((c) => c.GET('/v1/sbg/partner-owed/accounts', {}));
    if (!r.data) return;
    const v = narrow<Partial<MyCarrierAccounts>>(r.data);
    setView({ items: v.items ?? [], history: v.history ?? [], ...(v.needsNumber ? { needsNumber: true } : {}) });
  };
  useEffect(() => void read(), [sbg]);
  if (!sbg || !view || !view.items.length) return null;

  const start = (next: Open) => {
    setError(null);
    setWay('phone');
    setReference('');
    setNote('');
    setSteps(null);
    setOpen(next);
  };
  /** Said to the server: read again after it, whatever it answered — a figure that moved is on the screen at once. */
  const say = async (call: () => Promise<{ error: SbgError | null }>) => {
    setBusy(true);
    setError(null);
    const r = await call();
    await read();
    setBusy(false);
    if (r.error) return setError(r.error);
    setOpen(null);
  };
  const answer = (s: SettlementRow, received: boolean) =>
    say(() => sbg.request((c) => c.POST('/v1/sbg/partner-owed/payments/{settlementId}/answer', { params: { path: { settlementId: s.settlementId } }, body: { received, ...(note.trim() ? { note: note.trim() } : {}) } })) as never);
  const acts: CarrierPayActs = {
    onYes: (s) => void answer(s, true),
    onNo: (s) => start({ kind: 'no', s }),
    onHandOver: (a) => start({ kind: 'over', a }),
    onAgain: (s) => start({ kind: 'again', s }),
    onSteps: (a) => {
      start({ kind: 'steps', a });
      void sbg.request((c) => c.GET('/v1/sbg/partner-owed/mine', {})).then((r) => setSteps(r.data ? narrow<MyPartnerOwed>(r.data).lines.filter((l) => l.carrier && l.partnerName === a.carrierName) : []));
    },
  };
  // The figure as last read: the sheet stays open over a figure that moved, and says the new one.
  const account = open?.kind === 'over' ? (view.items.find((i) => i.carrierEntityId === open.a.carrierEntityId && i.payeeId === open.a.payeeId) ?? null) : null;
  const over = account ? toHandOver(account) : null;
  const extra = reference.trim() ? { reference: reference.trim() } : {};

  return (
    <>
      {error && !open ? <ErrorNote error={error} /> : null}
      {view.items.map((a) => (
        <CarrierPayBody key={`${a.carrierEntityId}|${a.payeeId}`} a={a} history={view.history.filter((s) => s.carrierEntityId === a.carrierEntityId && s.payeeId === a.payeeId)} busy={busy} needsNumber={view.needsNumber} acts={acts} t={t} />
      ))}
      <Sheet
        open={Boolean(open)}
        onClose={() => setOpen(null)}
        title={!open ? '' : open.kind === 'steps' ? t('partner.hand.steps') : open.kind === 'no' ? t('partner.hand.noTitle') : t('partner.hand.overTitle', { carrier: open.kind === 'over' ? open.a.carrierName : open.s.carrierName })}
      >
        {error ? <ErrorNote error={error} /> : null}
        {open?.kind === 'steps' ? steps ? <OwedRows lines={steps} t={t} /> : <p class="hint">{t('common.loading')}</p> : null}
        {open?.kind === 'no' ? (
          <>
            <div class="field">
              <label class="field__label" for="carrier-no-note">
                {t('partner.hand.noNote')}
              </label>
              <input id="carrier-no-note" class="input" maxLength={300} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
            </div>
            <p class="hint">{t('partner.hand.noHint', { carrier: open.s.carrierName })}</p>
            <Button chevron={false} busy={busy} onClick={() => void answer(open.s, false)}>
              {t('partner.hand.noSend')}
            </Button>
          </>
        ) : null}
        {open?.kind === 'over' && account && over ? (
          <>
            <PaidOutside id="carrier-over" way={way} onWay={setWay} reference={reference} onReference={setReference} />
            <p class="hint">{t('partner.hand.tellsThem', { name: account.carrierName })}</p>
            <Button
              chevron={false}
              busy={busy}
              disabled={!paidReady(way, reference)}
              onClick={() =>
                void say(() => sbg.request((c) => c.POST('/v1/sbg/partner-owed/accounts/{carrierEntityId}/handed-over', { params: { path: { carrierEntityId: account.carrierEntityId } }, body: { way, ...extra, expected: over.amount, ...(over.all ? { all: true } : {}) } })) as never)
              }
            >
              {t('partner.hand.overSend', { amount: cash(over.amount, account.currency) })}
            </Button>
          </>
        ) : null}
        {open?.kind === 'over' && !over ? <p class="hint">{t('partner.hand.nothingHeld')}</p> : null}
        {open?.kind === 'again' ? (
          <>
            <PaidOutside id="carrier-again" way={way} onWay={setWay} reference={reference} onReference={setReference} />
            <p class="hint">{t('partner.hand.tellsThem', { name: open.s.carrierName })}</p>
            <Button chevron={false} busy={busy} disabled={!paidReady(way, reference)} onClick={() => void say(() => sbg.request((c) => c.POST('/v1/sbg/partner-owed/payments/{settlementId}/again', { params: { path: { settlementId: open.s.settlementId } }, body: { way, ...extra } })) as never)}>
              {t('partner.hand.overSend', { amount: cash(open.s.amount, open.s.currency) })}
            </Button>
          </>
        ) : null}
      </Sheet>
    </>
  );
}
