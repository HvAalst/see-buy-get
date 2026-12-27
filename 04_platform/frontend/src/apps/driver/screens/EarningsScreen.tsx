import { CarrierPayCard } from '../../../shared/carrierPay';
import { PartnerOwedCard } from '../../../shared/partnerOwed';
import { YourNumbers } from '../../../shared/numbers/YourNumbers';
import { PaymentsToYouButton } from '../../../shared/PaymentsToYou';
import { SelfBilledInvoices } from '../../../shared/SelfBilledInvoices';
import type { SbgClient } from '../../../lib/sbg';
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Chip, ErrorNote, GlanceNumber, Icon, PaidDirectSheet, Pager, Pill, ReadAloud, SearchInput, Sheet } from '../../../shared/ui';
import { maySayNotPaid, maySayPaid, paidWhen, shipperAnswerLine } from '../../../shared/paidDirect';
import { useDebounced } from '../../../shared/useDebounced';
import { useT, type MessageKey, type Translate, readerLocale } from '../../../shared/i18n';
import { cash, myLeftAboardLine, settlementLines } from '../logic';
import { JOBS_LIMIT, type DriverActions, type DriverState, type JobsQuery } from '../useDriverApp';
import type { DriverJobRow } from '../types';

export interface EarningsScreenProps {
  state: DriverState;
  actions: DriverActions;
  /** 2026-12-22 — the raw client, for the invoices we make for a courier paid by us (self-billing). */
  sbg?: SbgClient | null;
}

const STATUS_OPTIONS: Array<{ value: 'claimed' | 'in_transit' | 'delivered' | 'refused' | 'cancelled'; labelKey: MessageKey }> = [
  { value: 'claimed', labelKey: 'driver.earn.statusClaimed' },
  { value: 'in_transit', labelKey: 'driver.earn.statusInTransit' },
  { value: 'delivered', labelKey: 'driver.earn.statusDelivered' },
  { value: 'refused', labelKey: 'driver.earn.statusRefused' },
  { value: 'cancelled', labelKey: 'driver.earn.statusCancelled' },
];
const SORT_OPTIONS: Array<{ value: JobsQuery['sort']; labelKey: MessageKey }> = [
  { value: 'newest', labelKey: 'driver.earn.sortNewest' },
  { value: 'oldest', labelKey: 'driver.earn.sortOldest' },
  { value: 'earn_desc', labelKey: 'driver.earn.sortEarnDesc' },
  { value: 'earn_asc', labelKey: 'driver.earn.sortEarnAsc' },
];

const STATUS_WORD_KEYS: Record<string, MessageKey> = {
  available: 'driver.earn.statusAvailable',
  claimed: 'driver.earn.statusClaimed',
  in_transit: 'driver.earn.statusInTransit',
  delivered: 'driver.earn.statusDelivered',
  refused: 'driver.earn.statusRefused',
  cancelled: 'driver.earn.statusCancelled',
};

function statusWord(status: string, t: Translate): string {
  const k = STATUS_WORD_KEYS[status];
  return k ? t(k) : status;
}

/**
 * The driver's jobs + earnings: what they have earned on their dedicated-freight hauls (paid vs still
 * owed), then the jobs themselves — searchable / filterable / paged / exportable. The "Earned" headline is
 * the sum for the CURRENT filter; there is no live balance to fall back to, so it shows a dash until loaded.
 */
export function EarningsScreen({ state, actions, sbg = null }: EarningsScreenProps) {
  const t = useT();
  const [filterOpen, setFilterOpen] = useState(false);
  const [paidFor, setPaidFor] = useState<DriverJobRow | null>(null); // a haul the shipper pays for directly, being said paid
  const [notPaidFor, setNotPaidFor] = useState<DriverJobRow | null>(null); // …or, delivered, said not paid yet
  const [searchText, setSearchText] = useState(state.jobsQuery.q);
  const debounced = useDebounced(searchText, 300);
  const q = state.jobsQuery;
  const sum = state.jobsSummary;
  // What was paid says the money it was paid in; the rest is in the money the session says this driver is paid in.
  const currency = sum?.settlement?.currency ?? state.session.currency;
  // 2026-12-23 — the jobs added up are in their own money where it is one: a driver no company of ours pays read "7.00" of nothing.
  const jobsMoney = sum?.currency ?? currency;
  const loading = state.jobsState === 'loading' || state.jobsState === 'idle';

  useEffect(() => {
    if (debounced !== state.jobsQuery.q) actions.queryJobs({ q: debounced });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const chips = jobChips(q, t);
  const filtered = q.q !== '' || chips.length > 0;
  const resetAll = () => {
    setSearchText('');
    actions.queryJobs({ q: '', status: '', paid: '', from: '', to: '', sort: 'newest' });
  };
  const live = loading
    ? t('driver.earn.liveLoading')
    : state.jobsState === 'error'
      ? t('driver.earn.liveError')
      : state.jobsTotal === 0
        ? filtered
          ? t('driver.earn.liveNoMatch')
          : t('driver.earn.liveEmpty')
        : state.jobsTotal === 1
          ? t('driver.earn.liveFoundOne', { count: state.jobsTotal })
          : t('driver.earn.liveFoundMany', { count: state.jobsTotal });

  return (
    <div class="scr">
      {state.error ? <ErrorNote error={state.error} onRetry={() => actions.go('earnings')} /> : null}
      {/* 2026-11-20 — where a partner company contracts and pays: what it owes this courier, named (the payments plan, 3a). */}
      <PartnerOwedCard fetchOwed={actions.partnerOwed} />
      {/* 2026-12-26 — where we only match: what a carrier owes this courier each week, and whether its payment came. */}
      <CarrierPayCard sbg={sbg} />

      <GlanceNumber
        label={t('driver.earn.earned')}
        value={sum ? cash(sum.earned, jobsMoney) : '—'}
        sub={sum ? t('driver.earn.sub', { booked: cash(sum.paid, jobsMoney), unpaid: cash(sum.unpaid, jobsMoney), delivered: sum.delivered }) : t('driver.earn.subEmpty')}
      />
      {/* What has actually LEFT, which is a different question from what the network has booked. Kept as
          its own line rather than folded into the one above, because merging them is exactly how "we owe
          you this" came to be displayed as "you have been paid". */}
      {sum?.settlement
        ? settlementLines(sum.settlement, (n) => cash(n, currency), t).map((line) => (
            <p key={line} class="card__note">
              {line}
            </p>
          ))
        : null}
      {/* 2026-12-22 — every payment that reached them, behind the line above (money slice 2): where they are paid themselves, or were. */}
      {sum?.settlement && (sum.settlement.standing === 'own' || sum.settlement.settled > 0 || sum.settlement.inFlight > 0) ? <PaymentsToYouButton read={actions.payouts ?? null} /> : null}
      {/* 2026-12-22 — the invoices we make for them each month, where SeeBuyGet pays them themselves (self-billing). */}
      {sum?.settlement && (sum.settlement.standing === 'own' || sum.settlement.settled > 0 || sum.settlement.inFlight > 0) ? <SelfBilledInvoices sbg={sbg} kind="courier" id={state.driver?.did} /> : null}

      {/* 2026-12-27 — what they did, not what they earned: how much, when they are busiest, and how much of it was on time. */}
      <YourNumbers sbg={sbg} kind="driver" did={state.driver?.did} />

      {/* 2026-12-17 (round 6, E13) — their own count of shifts ended with bags aboard: what their office and SeeBuyGet staff read. */}
      <LeftAboardMine state={state} />

      <Card title={t('driver.earn.jobsTitle')} aside={<span class="row__count">{state.jobsTotal}</span>}>
        <div class="reg__controls">
          <SearchInput value={searchText} onInput={setSearchText} placeholder={t('driver.earn.searchPlaceholder')} label={t('driver.earn.searchLabel')} />
          <button type="button" class={`reg__filter${chips.length ? ' reg__filter--on' : ''}`} onClick={() => setFilterOpen(true)}>
            <Icon name="filter" size={20} />
            <span>{chips.length ? t('driver.earn.filtersCount', { count: chips.length }) : t('driver.earn.filters')}</span>
          </button>
        </div>
        {chips.length ? (
          <div class="reg__chips">
            {chips.map((c) => (
              <Chip key={c.key} label={c.label} onRemove={() => actions.queryJobs(c.clear)} />
            ))}
          </div>
        ) : null}
        <p class="sr-only" role="status">{live}</p>
        <div class="reg__list" aria-busy={loading}>
          {state.jobs.length === 0 ? (
            loading ? (
              <p class="hint">{t('driver.earn.loadingShort')}</p>
            ) : state.jobsState === 'error' ? (
              <p class="hint">{t('driver.earn.listError')} <button type="button" class="linkbtn" onClick={() => actions.queryJobs({ offset: q.offset })}>{t('driver.tryAgain')}</button></p>
            ) : filtered ? (
              <p class="hint">{t('driver.earn.listNoMatch')} <button type="button" class="linkbtn" onClick={resetAll}>{t('driver.earn.clearFilters')}</button></p>
            ) : (
              <p class="hint">{t('driver.earn.listEmpty')}</p>
            )
          ) : (
            <div class={`rows${state.jobsState === 'loading' ? ' rows--loading' : ''}`} role="list">
              {state.jobs.map((j) => (
                <JobRow key={j.freightId} j={j} currency={currency} onSayPaid={() => setPaidFor(j)} onSayNotPaid={() => setNotPaidFor(j)} />
              ))}
            </div>
          )}
        </div>
        <Pager offset={q.offset} limit={JOBS_LIMIT} total={state.jobsTotal} busy={state.jobsState === 'loading'} onOffset={(offset) => actions.queryJobs({ offset })} />
        {state.jobsTotal > 0 ? (
          <div class="reg__export">
            <Button variant="link" icon="download" full={false} busy={state.busy === 'export-jobs'} onClick={() => void actions.exportJobs()}>
              {t('driver.earn.exportAll', { count: state.jobsTotal })}
            </Button>
          </div>
        ) : null}
      </Card>

      <div class="scr__foot">
        <ReadAloud text={() => (sum ? t('driver.earn.aloud', { earned: cash(sum.earned, jobsMoney), paid: cash(sum.paid, jobsMoney), unpaid: cash(sum.unpaid, jobsMoney), delivered: sum.delivered }) : t('driver.earn.aloudEmpty'))} label={t('driver.readAloud')} />
      </div>

      <PaidDirectSheet
        open={!!paidFor}
        code={paidFor?.code ?? ''}
        amount={paidFor ? cash(paidFor.earning, paidFor.currency ?? currency) : ''}
        busy={Boolean(paidFor) && state.busy === `paid:${paidFor?.freightId}`}
        onYes={() => {
          const j = paidFor;
          if (j) void actions.sayPaid(j.freightId).then(() => setPaidFor(null));
        }}
        onClose={() => setPaidFor(null)}
      />
      <PaidDirectSheet
        open={!!notPaidFor}
        notPaid
        code={notPaidFor?.code ?? ''}
        amount={notPaidFor ? cash(notPaidFor.earning, notPaidFor.currency ?? currency) : ''}
        busy={Boolean(notPaidFor) && state.busy === `notpaid:${notPaidFor?.freightId}`}
        onYes={() => {
          const j = notPaidFor;
          if (j) void actions.sayNotPaid(j.freightId).then(() => setNotPaidFor(null));
        }}
        onClose={() => setNotPaidFor(null)}
      />
      <JobFilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} query={q} onApply={(patch) => { actions.queryJobs(patch); setFilterOpen(false); }} onClearAll={() => { resetAll(); setFilterOpen(false); }} />
    </div>
  );
}

/**
 * 2026-12-17 (round 6, E13) — "3 OF YOUR SHIFTS IN THE LAST 30 DAYS ENDED WITH BAGS ABOARD: 2 A BREAKDOWN, 1 A RUN OVER SEVERAL DAYS".
 * The same count their fleet office reads beside them and SeeBuyGet staff read on a case (the practice: the person counted can read
 * what others read about them), from their own record. Who reads it is said; nothing where there were none.
 */
export function LeftAboardMine({ state }: { state: Pick<DriverState, 'driver'> }) {
  const t = useT();
  const line = myLeftAboardLine(state.driver?.leftAboard, t);
  if (!line) return null;
  return (
    <Card title={t('driver.leftAboard.title')}>
      <p class="t-body" data-left-aboard-mine>
        {line}
      </p>
      <p class="hint">{t(state.driver?.managerDid ? 'driver.leftAboard.whoReadsFleet' : 'driver.leftAboard.whoReadsOwn')}</p>
    </Card>
  );
}

function JobRow({ j, currency, onSayPaid, onSayNotPaid }: { j: DriverJobRow; currency?: string; onSayPaid: () => void; onSayNotPaid: () => void }) {
  const t = useT();
  const when = j.deliveredAt ?? j.claimedAt;
  return (
    <div class="row row--static">
      <span class="row__ic">
        <Icon name="truck" size={24} />
      </span>
      <span class="row__body">
        <span class="row__t mono-t">{j.code}</span>
        <span class="row__s">{t('driver.earn.rowDesc', { description: j.description, dest: j.destLabel })}</span>
        <span class="row__meta">
          {t('driver.earn.rowMeta', { status: statusWord(j.status, t), kg: j.weightKg })}
          {when ? t('driver.earn.rowDate', { date: new Date(when).toLocaleDateString(readerLocale()) }) : ''}
        </span>
        {/* FP8 — an upheld claim took part of this pay back. The agreed figure stays; the line says what left. */}
        {j.clawback ? <span class="row__meta row__s--danger">{t('driver.earn.clawbackLine', { amount: cash(j.clawback, j.currency ?? currency) })}</span> : null}
        {/* A haul the shipper pays for directly (2026-10-27): said paid, when — or the button to say so once it is. */}
        {j.paidDirectAt ? <span class="row__meta">{t('driver.earn.paidDirectLine', { when: paidWhen(j.paidDirectAt) })}</span> : null}
        {/* Delivered, said NOT paid yet (2026-10-27): when — they may still say it was paid. */}
        {j.notPaidDirectAt ? <span class="row__meta row__s--danger">{t('driver.earn.notPaidDirectLine', { when: paidWhen(j.notPaidDirectAt) })}</span> : null}
        {/* …and the shipper's answer, beside it: if the money reached them, they say it was paid (2026-10-27). */}
        {j.shipperAnswer ? <span class="row__meta">{shipperAnswerLine(j.shipperAnswer, t)}</span> : null}
        {maySayPaid(j) ? (
          <span class="linkcol">
            <Button variant="link" icon="check" full={false} onClick={onSayPaid}>
              {t('common.paidDirect.ask')}
            </Button>
            {maySayNotPaid(j) ? (
              <Button variant="link" icon="close" full={false} onClick={onSayNotPaid}>
                {t('common.paidDirect.notYetPaid')}
              </Button>
            ) : null}
          </span>
        ) : null}
      </span>
      <span class="row__end">
        <b class="amt amt--in">{cash(j.earning, j.currency ?? currency)}</b>
        <Pill tone={j.paid || j.direct ? 'ok' : 'warn'} dot>
          {j.paid ? t('driver.earn.paid') : j.direct ? t('driver.earn.direct') : t('driver.earn.owed')}
        </Pill>
      </span>
    </div>
  );
}

function jobChips(q: JobsQuery, t: Translate): Array<{ key: string; label: string; clear: Partial<JobsQuery> }> {
  const out: Array<{ key: string; label: string; clear: Partial<JobsQuery> }> = [];
  if (q.status) out.push({ key: 'status', label: statusWord(q.status, t), clear: { status: '' } });
  if (q.paid) out.push({ key: 'paid', label: q.paid === 'paid' ? t('driver.earn.paid') : t('driver.earn.owed'), clear: { paid: '' } });
  if (q.from || q.to) out.push({ key: 'date', label: t('driver.earn.dateChip', { from: q.from || '…', to: q.to || '…' }), clear: { from: '', to: '' } });
  if (q.sort !== 'newest') {
    const opt = SORT_OPTIONS.find((s) => s.value === q.sort);
    out.push({ key: 'sort', label: opt ? t(opt.labelKey) : q.sort, clear: { sort: 'newest' } });
  }
  return out;
}

function JobFilterSheet({ open, onClose, query, onApply, onClearAll }: { open: boolean; onClose: () => void; query: JobsQuery; onApply: (patch: Partial<JobsQuery>) => void; onClearAll: () => void }) {
  const t = useT();
  const [draft, setDraft] = useState<JobsQuery>(query);
  useEffect(() => {
    if (open) setDraft(query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const set = (patch: Partial<JobsQuery>) => setDraft((d) => ({ ...d, ...patch }));
  return (
    <Sheet open={open} onClose={onClose} title={t('driver.earn.filterTitle')}>
      <div class="field">
        <label class="field__label" for="j-status">{t('driver.earn.statusFieldLabel')}</label>
        <select id="j-status" class="select" value={draft.status} onChange={(e) => set({ status: e.currentTarget.value as JobsQuery['status'] })}>
          <option value="">{t('driver.earn.anyStatus')}</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s.value} value={s.value}>{t(s.labelKey)}</option>
          ))}
        </select>
      </div>
      <div class="field">
        <label class="field__label" for="j-paid">{t('driver.earn.paymentLabel')}</label>
        <select id="j-paid" class="select" value={draft.paid} onChange={(e) => set({ paid: e.currentTarget.value as JobsQuery['paid'] })}>
          <option value="">{t('driver.earn.paidOrOwed')}</option>
          <option value="paid">{t('driver.earn.paid')}</option>
          <option value="unpaid">{t('driver.earn.owed')}</option>
        </select>
      </div>
      <div class="reg__dates">
        <div class="field">
          <label class="field__label" for="j-from">{t('driver.earn.fromLabel')}</label>
          <input id="j-from" class="input" type="date" value={draft.from} onInput={(e) => set({ from: e.currentTarget.value })} />
        </div>
        <div class="field">
          <label class="field__label" for="j-to">{t('driver.earn.toLabel')}</label>
          <input id="j-to" class="input" type="date" value={draft.to} onInput={(e) => set({ to: e.currentTarget.value })} />
        </div>
      </div>
      <div class="field">
        <label class="field__label" for="j-sort">{t('driver.earn.sortLabel')}</label>
        <select id="j-sort" class="select" value={draft.sort} onChange={(e) => set({ sort: e.currentTarget.value as JobsQuery['sort'] })}>
          {SORT_OPTIONS.map((s) => (
            <option key={s.value} value={s.value}>{t(s.labelKey)}</option>
          ))}
        </select>
      </div>
      <Button chevron={false} onClick={() => onApply({ status: draft.status, paid: draft.paid, from: draft.from, to: draft.to, sort: draft.sort })}>
        {t('driver.earn.showJobs')}
      </Button>
      <Button variant="link" icon="filter" onClick={onClearAll}>
        {t('driver.earn.clearAllFilters')}
      </Button>
    </Sheet>
  );
}
