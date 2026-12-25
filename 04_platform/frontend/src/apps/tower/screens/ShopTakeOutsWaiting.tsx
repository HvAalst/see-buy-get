import { useEffect, useState } from 'preact/hooks';
import { ctag } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { useT, type MessageKey, type Translate } from '../../../shared/i18n';
import type { Result } from '../../../lib/sbg';
import { amount } from '../queues';
import { useBringIntoSight } from '../../../shared/soughtBox';
import { stamp } from '../stamp';
import { Queue } from '../Queue';

/** Why the latest morning run passed a take-out by (backend payout.types.ts PASSED_BY_REASONS). */
export type TakeOutPassedByReason = 'below_minimum' | 'not_paid_out' | 'no_number' | 'number_new' | 'cash_short' | 'other';

/** 2026-12-16 (G-3) — a shop's take-out still waiting to be paid, as staff who keep the money read it (ShopTakeOutWaitingRow). */
export interface ShopTakeOutWaitingRow {
  takeOutId: string;
  did: string;
  shopName: string;
  amount: number;
  currency: string;
  askedAt: string;
  to?: string;
  payment: 'not_raised' | 'raised' | 'sent';
  passedBy?: { reason: TakeOutPassedByReason; at: string; until?: string; runs: number; backAfter: number };
}

const PAYMENT_WORDS: Record<ShopTakeOutWaitingRow['payment'], MessageKey> = {
  not_raised: 'tower.money.takeOuts.payment.not_raised',
  raised: 'tower.money.takeOuts.payment.raised',
  sent: 'tower.money.takeOuts.payment.sent',
};

const WHY_WORDS: Record<TakeOutPassedByReason, MessageKey> = {
  below_minimum: 'tower.money.takeOuts.why.below_minimum',
  not_paid_out: 'tower.money.takeOuts.why.not_paid_out',
  no_number: 'tower.money.takeOuts.why.no_number',
  number_new: 'tower.money.takeOuts.why.number_new',
  cash_short: 'tower.money.takeOuts.why.cash_short',
  other: 'tower.money.takeOuts.why.other',
};

/** Where a waiting take-out stands, in a line: raised or not, and — passed by — on how many runs of how many, and why. */
export function takeOutWaitingLine(row: ShopTakeOutWaitingRow, t: Translate): string {
  const where = t(PAYMENT_WORDS[row.payment]);
  if (!row.passedBy) return where;
  return `${where}. ${t('tower.money.takeOuts.passedBy', { runs: row.passedBy.runs, of: row.passedBy.backAfter, why: t(WHY_WORDS[row.passedBy.reason] ?? 'tower.money.takeOuts.why.other') })}`;
}

/** Staff may put one back while it is not yet sent: once sent, the rail's answer settles it. */
export const mayPutBack = (row: ShopTakeOutWaitingRow): boolean => row.payment !== 'sent';

export interface ShopTakeOutsApi {
  shopTakeOutsWaiting: (entityId: string) => Promise<Result<unknown>>;
  putBackShopTakeOut: (entityId: string, takeOutId: string, reason: string) => Promise<Result<unknown>>;
  /** 2026-12-17 (y6) — the nights that brought take-outs in line with their payouts, in the reader's countries (ShopTakeOutFixRow). */
  shopTakeOutsInLine?: () => Promise<Result<unknown>>;
}

/** 2026-12-17 (y6) — one night's look that brought a company's take-outs in line with their payouts (backend ShopTakeOutFixRow). */
export interface TakeOutsInLineRow {
  entityId: string;
  country: string;
  day: string;
  at: string;
  count: number;
}

/** 2026-12-17 (y6) — the company's take-outs a staff notice asked for (`?go=money&takeouts=<company>`), and which link it was. */
export interface SoughtTakeOuts {
  entityId: string;
  seq: number;
}

/** The element id of a company's nights brought in line: what a notice's link brings into sight. */
export const takeOutsInLineId = (entityId: string) => `takeouts-${entityId}`;

/** This company's nights brought in line, newest first; nothing for another company's or a row that is not one. */
export function inLineOf(rows: unknown, entityId: string): TakeOutsInLineRow[] {
  if (!Array.isArray(rows)) return [];
  return (rows as TakeOutsInLineRow[]).filter((r) => r && r.entityId === entityId && r.count > 0).sort((a, b) => b.at.localeCompare(a.at));
}

/**
 * 2026-12-16 (G-3) — THE SHOPS' TAKE-OUTS WAITING TO BE PAID, on the Money screen, for staff who keep the money. A take-out left the
 * shop's balance when it was asked; it waits here until a morning run raises it, and is approved with the payouts above. Each row says
 * where it stands and, where a run passed it by, why and on how many runs (on the third it goes back by itself). "Put back" returns
 * one now, with why: one person, as narrowing what leaves always is. Never one already sent.
 */
// 2026-12-17 (y6) — ABOVE THE LIST, THE NIGHTS THAT BROUGHT THIS COMPANY'S TAKE-OUTS IN LINE with their payouts in the last week: how many,
// and when. A staff notice of one opens here (`sought`): the lines brought into sight and marked "This one" — a word and an outline.
export function ShopTakeOutsWaiting({ entityId, api, again, sought }: { entityId: string; api: ShopTakeOutsApi | undefined; again?: unknown; sought?: SoughtTakeOuts | null }) {
  const t = useT();
  const [rows, setRows] = useState<ShopTakeOutWaitingRow[] | null>(null);
  const [inLine, setInLine] = useState<TakeOutsInLineRow[]>([]);
  const marked = sought?.entityId === entityId;
  useEffect(() => {
    let gone = false;
    setInLine([]);
    void (async () => {
      const r = await api?.shopTakeOutsInLine?.();
      if (gone || !r || r.error) return;
      setInLine(inLineOf(r.data, entityId));
    })();
    return () => {
      gone = true;
    };
  }, [entityId, again, sought?.seq]);
  useBringIntoSight(marked && inLine.length ? takeOutsInLineId(entityId) : undefined, sought?.seq, marked && inLine.length > 0);
  const [failed, setFailed] = useState(false);
  const [putting, setPutting] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const when = (iso: string) => stamp(iso);

  useEffect(() => {
    let gone = false;
    setFailed(false);
    void (async () => {
      const r = await api?.shopTakeOutsWaiting(entityId);
      if (gone || !r) return;
      if (r.error || !Array.isArray(r.data)) setFailed(true);
      else setRows(r.data as ShopTakeOutWaitingRow[]);
    })();
    return () => {
      gone = true;
    };
  }, [entityId, again]);

  const putBack = async (row: ShopTakeOutWaitingRow) => {
    if (!api) return;
    setBusy(true);
    setRefusal(null);
    const r = await api.putBackShopTakeOut(entityId, row.takeOutId, reason.trim());
    setBusy(false);
    if (r.error) {
      setRefusal(refusalSentence(r.error as never));
      // 2026-12-17 (s4) — refused because the shop cancelled it meanwhile, or it was sent: read the list again, so its row goes or
      // says it was sent, instead of offering "Put back" once more. A lost signal keeps the list as it was read.
      const code = (r.error as { code?: string }).code;
      if (code === 'CONFLICT' || code === 'INVALID_STATE') {
        const again = await api.shopTakeOutsWaiting(entityId);
        if (!again.error && Array.isArray(again.data)) setRows(again.data as ShopTakeOutWaitingRow[]);
      }
      return;
    }
    if (Array.isArray(r.data)) setRows(r.data as ShopTakeOutWaitingRow[]);
    setPutting(null);
    setReason('');
  };

  return (
    <section class="cons__panel" style="margin-top:18px">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.money.takeOuts.title')}</span>
      </div>
      <p class="chint">{t('tower.money.takeOuts.lede')}</p>
      {inLine.length ? (
        <div id={takeOutsInLineId(entityId)} tabIndex={-1}>
          <Queue
            rows={inLine}
            rowKey={(r) => `${r.entityId}:${r.day}`}
            rowProps={(r) => {
              const first = marked && r === inLine[0];
              return { class: first ? 'is-sought' : undefined, 'aria-current': first ? 'true' : undefined };
            }}
            cols={[
              {
                head: t('tower.col.state'),
                cell: (r) => (
                  <>
                    {marked && r === inLine[0] ? <span class={ctag('info')}>{t('common.thisOne')}</span> : null}
                    <span class={ctag('warn')}>{t('tower.money.takeOuts.inLine.tag')}</span>
                  </>
                ),
              },
              { head: t('tower.col.what'), lead: true, words: true, cell: (r) => t('tower.money.takeOuts.inLine.line', { count: r.count, date: when(r.at) }) },
            ]}
          />
          <p class="chint">{t('tower.money.takeOuts.inLine.why')}</p>
        </div>
      ) : null}
      {failed ? (
        <p class="cerr" role="alert">
          {t('tower.money.takeOuts.failed')}
        </p>
      ) : rows === null ? (
        <p class="cons__empty">{t('tower.queues.loading')}</p>
      ) : rows.length === 0 ? (
        <p class="cons__empty">{t('tower.money.takeOuts.empty')}</p>
      ) : (
        <table class="ctbl ctbl--stack">
          <thead>
            <tr>
              <th>{t('tower.money.takeOuts.col.shop')}</th>
              <th class="ctbl__num">{t('tower.money.col.amount')}</th>
              <th>{t('tower.money.takeOuts.col.asked')}</th>
              <th>{t('tower.money.col.state')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.takeOutId}>
                <td class="ctbl__strong">
                  {row.shopName}
                  {row.to ? <span class="ctbl__sub" style="display:block">{row.to}</span> : null}
                </td>
                <td class="ctbl__num ctbl__strong">
                  <span class="ctbl__lbl">{t('tower.money.col.amount')}</span>
                  {amount(row.amount, row.currency)}
                </td>
                <td class="ctbl__sub">
                  <span class="ctbl__lbl">{t('tower.money.takeOuts.col.asked')}</span>
                  {when(row.askedAt)}
                </td>
                <td>
                  <span class="ctbl__lbl">{t('tower.money.col.state')}</span>
                  <span class={ctag(row.passedBy ? 'warn' : 'info')}>{t(PAYMENT_WORDS[row.payment])}</span>
                  {row.passedBy ? <span class="ctbl__sub ctbl__sub--warn" style="display:block">{takeOutWaitingLine(row, t)}</span> : null}
                  {/* 2026-12-17 (w5) — not yet sent: the shop may still call it back, as staff may put it back; once sent, neither. */}
                  {mayPutBack(row) ? <span class="ctbl__sub" style="display:block">{t('tower.money.takeOuts.shopMayCallBack')}</span> : null}
                </td>
                <td class="ctbl__num">
                  {!mayPutBack(row) ? null : putting === row.takeOutId ? (
                    <span class="twr-clear__act">
                      <input
                        class="cinput"
                        aria-label={t('tower.money.takeOuts.reason')}
                        placeholder={t('tower.money.takeOuts.reason')}
                        value={reason}
                        maxLength={300}
                        onInput={(e) => setReason((e.target as HTMLInputElement).value)}
                      />
                      <button type="button" class="cbtn cbtn--sm cbtn--danger" disabled={busy || reason.trim().length < 3} onClick={() => void putBack(row)}>
                        {t('tower.money.takeOuts.confirm')}
                      </button>
                      <button type="button" class="cbtn cbtn--sm cbtn--ghost" onClick={() => setPutting(null)}>
                        {t('common.back')}
                      </button>
                      {/* 2026-12-16 — the reason is shown to the shop as written, on that take-out in its app. */}
                      <span class="ctbl__sub" style="display:block">{t('tower.money.takeOuts.reasonShown')}</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      class="cbtn cbtn--sm cbtn--ghost"
                      onClick={() => {
                        setPutting(row.takeOutId);
                        setReason('');
                        setRefusal(null);
                      }}
                    >
                      {t('tower.money.takeOuts.putBack')}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {refusal ? (
        <p class="cerr" role="alert">
          {refusal}
        </p>
      ) : null}
    </section>
  );
}
