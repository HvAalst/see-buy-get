import { useEffect, useState } from 'preact/hooks';
import { narrow, type Result } from '../../../lib/sbg';
import { notCome, STATE_WORD } from '../../../shared/carrierPay';
import { useT, type MessageKey, type Translate } from '../../../shared/i18n';
import { cash } from '../../../shared/money';
import { tabAtTheTap } from '../../../shared/openPage';
import { ctag } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { Listing } from '../../../shared/ui/Listing';
import { handsOpen, type CarrierAccounts, type CarrierFees } from '../carriers';
import { ConsoleFold } from '../ConsoleFold';
import { provable, reasonReady } from '../partners';
import { Facts, Queue } from '../Queue';
import { stampDay, stampMonth } from '../stamp';

type Hand = CarrierAccounts['hands'][number];
const KIND: Record<Hand['payeeKind'], MessageKey> = { shop: 'tower.partner.kind.shop', hub: 'tower.partner.kind.hub', driver: 'tower.partner.kind.driver', fleet: 'tower.partner.kind.fleet' };

/** The fold's line: late, still to pay, or all paid. */
export function weeksHint(a: CarrierAccounts, t: Translate): string {
  if (a.overdue > 0) return t('tower.sells.weeks.hintLate', { amount: cash(a.overdue, a.currency) });
  // Money said to be paid that never came is nobody paid: said before what is due next.
  if (notCome(a) > 0) return t('tower.sells.weeks.hintNotCome', { amount: cash(notCome(a), a.currency) });
  return a.toPay > 0 ? t('tower.sells.weeks.hintToPay', { amount: cash(a.toPay, a.currency), n: a.toPayHands }) : t('tower.sells.weeks.hintPaid');
}

/** Where one hand stands with the carrier: said not to have come, late, said paid, or simply this week's. */
function standing(h: Hand, t: Translate): { word: string; tone: 'warn' | 'info' | 'quiet' } {
  if (h.open?.state === 'not_received') return { word: t(STATE_WORD.not_received), tone: 'warn' };
  if (h.overdue) return { word: t('tower.sells.weeks.late'), tone: 'warn' };
  if (h.open) return { word: t(STATE_WORD[h.open.state]), tone: 'info' };
  if (h.waitsForNumber) return { word: t('tower.sells.weeks.waitsNumber'), tone: 'quiet' };
  return { word: t(Math.abs(h.due.amount) > 0.005 ? 'tower.sells.weeks.toPay' : 'tower.sells.weeks.running'), tone: 'quiet' };
}

/**
 * How the carrier's weeks stand: it pays people itself, and nothing here moves money. 2026-12-26 — where a hand says a payment never came
 * and the carrier showed one of us that it did, that proof is put on record here (`onProven`), and the carrier sells again.
 */
export function CarrierWeeksBody({ a, t, busy = false, onProven }: { a: CarrierAccounts; t: Translate; busy?: boolean; onProven?: (settlementId: string, reason: string) => void }) {
  const [saw, setSaw] = useState<Record<string, string>>({});
  const hands = handsOpen(a);
  const denied = onProven ? hands.flatMap((h) => (h.open && provable(h.open) ? [{ h, s: h.open }] : [])) : [];
  return (
    <>
      <p class="chint">{t('tower.sells.weeks.lede', { n: a.payDays })}</p>
      <Facts
        rows={[
          [t('tower.sells.weeks.f.toPay'), t('tower.sells.weeks.f.toPayValue', { amount: cash(a.toPay, a.currency), n: a.toPayHands })],
          [t('tower.sells.weeks.f.late'), cash(a.overdue, a.currency)],
          notCome(a) > 0 && [t('tower.sells.weeks.f.notCome'), cash(notCome(a), a.currency)],
          [t('tower.sells.weeks.f.cash'), cash(a.cashOut, a.currency)],
        ]}
      />
      {hands.length ? (
        <>
          <Listing rows={hands} words={(h) => [h.name, h.payeeId, t(KIND[h.payeeKind]), standing(h, t).word]}>
            {(shown) => (
              <Queue
                rows={shown}
                rowKey={(h) => h.payeeId}
                cols={[
                  { head: t('tower.col.state'), cell: (h) => <span class={ctag(standing(h, t).tone)}>{standing(h, t).word}</span> },
                  { head: t('tower.col.who'), lead: true, cell: (h) => h.name, sub: (h) => t(KIND[h.payeeKind]) },
                  { head: t('tower.sells.weeks.col.due'), num: true, cell: (h) => cash(h.due.amount, h.currency) },
                  { head: t('tower.sells.weeks.col.by'), num: true, cell: (h) => (h.payBy ? stampDay(h.payBy) : null) },
                  { head: t('tower.sells.weeks.col.running'), num: true, cell: (h) => cash(h.running.amount, h.currency) },
                ]}
              />
            )}
          </Listing>
          <p class="chint">{t('tower.sells.weeks.minus')}</p>
          {hands.some((h) => h.waitsForNumber) ? <p class="chint">{t('tower.sells.weeks.numberNote')}</p> : null}
          {denied.length ? (
            <div data-proof>
              <p class="cfield__label">{t('tower.sells.proof.title')}</p>
              <p class="chint">{t('tower.sells.proof.lede')}</p>
              {denied.map(({ h, s }) => (
                <div key={s.settlementId} class="twr-corridorform">
                  <label class="cfield">
                    <span class="cfield__label">{t('tower.sells.proof.saw', { name: h.name, amount: cash(s.amount, s.currency), reference: s.reference ?? '—' })}</span>
                    <input class="cinput" maxLength={400} value={saw[s.settlementId] ?? ''} onInput={(e) => setSaw({ ...saw, [s.settlementId]: e.currentTarget.value })} />
                    <span class="chint">{t('tower.sells.proof.hint')}</span>
                  </label>
                  <button type="button" class="cbtn cbtn--primary" disabled={busy || !reasonReady(saw[s.settlementId] ?? '')} onClick={() => onProven?.(s.settlementId, (saw[s.settlementId] ?? '').trim())}>
                    {t('tower.sells.proof.keep')}
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </>
      ) : (
        <p class="cons__empty">{t('tower.sells.weeks.none')}</p>
      )}
    </>
  );
}

/** Our own fee, month by month: read by our money staff, each invoice opened, and marked paid with its transfer's reference. */
export function CarrierFeesBody({ f, busy = false, onOpen, onPaid, t }: { f: CarrierFees; busy?: boolean; onOpen: (invoiceId: string) => void; onPaid: (invoiceId: string, reference: string) => void; t: Translate }) {
  const [refs, setRefs] = useState<Record<string, string>>({});
  return (
    <>
      <p class="chint">{t('tower.sells.fees.lede', { pct: f.feePct })}</p>
      {f.waitsFor ? <p class="cerr">{t(f.waitsFor === 'no_company' ? 'tower.sells.fees.noCompany' : 'tower.sells.fees.noAddress')}</p> : null}
      <Facts
        rows={[
          [t('tower.sells.fees.f.month'), t('tower.sells.fees.f.monthValue', { amount: cash(f.counting, f.currency), n: f.parcels })],
          f.waiting > 0 && [t('tower.sells.fees.f.waiting'), cash(f.waiting, f.currency)],
          [t('tower.sells.fees.f.unpaid'), cash(f.unpaid, f.currency)],
        ]}
      />
      {f.invoices.length ? (
        <Listing rows={f.invoices} words={(i) => [i.number, i.month, i.sellerName, i.paidReference ?? '']}>
          {(shown) => (
            <Queue
              rows={shown}
              rowKey={(i) => i.invoiceId}
              onOpen={(i) => onOpen(i.invoiceId)}
              cols={[
                {
                  head: t('tower.col.state'),
                  cell: (i) => (
                    <>
                      <span class={ctag(i.paidAt ? 'ok' : 'warn')}>{i.paidAt ? t('tower.sells.fees.paid', { date: stampDay(i.paidAt), reference: i.paidReference ?? '' }) : t('tower.sells.fees.payBy', { date: stampDay(i.payBy) })}</span>
                      {i.test ? <span class="ctag ctag--quiet">{t('invoices.test')}</span> : null}
                    </>
                  ),
                },
                { head: t('tower.col.ref'), lead: true, cell: (i) => i.number, sub: (i) => i.sellerName },
                { head: t('tower.sells.fees.col.month'), cell: (i) => stampMonth(i.month) },
                { head: t('tower.sells.fees.col.parcels'), num: true, cell: (i) => i.parcels },
                { head: t('tower.col.amount'), num: true, cell: (i) => cash(i.amount, i.currency) },
                {
                  head: t('tower.col.act'),
                  cell: (i) =>
                    i.paidAt ? null : (
                      <>
                        <input class="cinput" aria-label={t('tower.partner.statementReference')} placeholder={t('tower.partner.statementReference')} value={refs[i.invoiceId] ?? ''} onInput={(e) => setRefs({ ...refs, [i.invoiceId]: e.currentTarget.value })} />
                        <button type="button" class="cbtn cbtn--ghost" disabled={busy || (refs[i.invoiceId] ?? '').trim().length < 3} onClick={() => onPaid(i.invoiceId, (refs[i.invoiceId] ?? '').trim())}>
                          {t('tower.partner.statementMarkPaid')}
                        </button>
                      </>
                    ),
                },
              ]}
            />
          )}
        </Listing>
      ) : (
        <p class="cons__empty">{t('tower.sells.fees.none')}</p>
      )}
    </>
  );
}

export interface WeeksApi {
  carrierPermit: (entityId: string) => Promise<Result<unknown>>;
  carrierAccounts: (entityId: string) => Promise<Result<unknown>>;
  carrierPaymentProven: (entityId: string, settlementId: string, body: { reason: string; by?: string }) => Promise<Result<unknown>>;
  carrierFees: (entityId: string) => Promise<Result<unknown>>;
  carrierFeePaid: (entityId: string, invoiceId: string, body: { reference: string; by?: string }) => Promise<Result<unknown>>;
  carrierFeePage: (entityId: string, invoiceId: string) => Promise<Result<unknown>>;
}

/** On a carrier's Money page: its weeks, and our fee. Nothing for a partner that never had the permission. */
export function CarrierWeeksFold({ entityId, api, by }: { entityId: string; api: WeeksApi; by?: string }) {
  const t = useT();
  const [accounts, setAccounts] = useState<CarrierAccounts | null>(null);
  const [fees, setFees] = useState<CarrierFees | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [notProven, setNotProven] = useState<string | null>(null);
  const readAccounts = () => void api.carrierAccounts(entityId).then((r) => setAccounts(r.error || !r.data ? null : narrow<CarrierAccounts>(r.data)));
  const readFees = () => void api.carrierFees(entityId).then((r) => setFees(r.error || !r.data ? null : narrow<CarrierFees>(r.data)));
  useEffect(() => {
    setAccounts(null);
    setFees(null);
    setProblem(null);
    void api.carrierPermit(entityId).then((p) => {
      const state = p.data ? (p.data as { state?: string }).state : undefined;
      if (state !== 'given' && state !== 'ended') return;
      readAccounts();
      readFees();
    });
  }, [entityId]);
  const openPage = async (invoiceId: string) => {
    const tab = tabAtTheTap();
    setProblem(null);
    try {
      const r = await api.carrierFeePage(entityId, invoiceId);
      if (r.error) setProblem(refusalSentence(r.error));
      else if (r.data) tab.show(r.data as unknown as string);
    } finally {
      tab.cancel();
    }
  };
  const proven = async (settlementId: string, reason: string) => {
    setBusy(true);
    setNotProven(null);
    const r = await api.carrierPaymentProven(entityId, settlementId, { reason, ...(by ? { by } : {}) });
    setBusy(false);
    if (r.error) return setNotProven(refusalSentence(r.error));
    readAccounts();
  };
  const paid = async (invoiceId: string, reference: string) => {
    setBusy(true);
    setProblem(null);
    const r = await api.carrierFeePaid(entityId, invoiceId, { reference, ...(by ? { by } : {}) });
    setBusy(false);
    if (r.error) return setProblem(refusalSentence(r.error));
    readFees();
  };
  return (
    <>
      {accounts ? (
        <ConsoleFold title={t('tower.sells.weeks.title')} hint={weeksHint(accounts, t)} defaultOpen={accounts.overdue > 0 || accounts.hands.some((h) => provable(h.open))}>
          {notProven ? <p class="cerr">{notProven}</p> : null}
          <CarrierWeeksBody a={accounts} t={t} busy={busy} onProven={(id, reason) => void proven(id, reason)} />
        </ConsoleFold>
      ) : null}
      {fees ? (
        <ConsoleFold
          title={t('tower.sells.fees.title')}
          hint={fees.unpaid > 0 ? t('tower.sells.fees.hintUnpaid', { amount: cash(fees.unpaid, fees.currency) }) : t('tower.sells.fees.hintCounting', { amount: cash(fees.counting, fees.currency) })}
          defaultOpen={fees.unpaid > 0 || Boolean(fees.waitsFor && fees.waiting > 0)}
        >
          {problem ? <p class="cerr">{problem}</p> : null}
          <CarrierFeesBody f={fees} busy={busy} t={t} onOpen={(id) => void openPage(id)} onPaid={(id, reference) => void paid(id, reference)} />
        </ConsoleFold>
      ) : null}
    </>
  );
}
