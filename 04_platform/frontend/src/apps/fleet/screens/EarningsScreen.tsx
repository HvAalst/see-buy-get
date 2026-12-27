import { CarrierPayCard } from '../../../shared/carrierPay';
import { PartnerOwedCard } from '../../../shared/partnerOwed';
import { PaymentsToYouButton } from '../../../shared/PaymentsToYou';
import { SelfBilledInvoices } from '../../../shared/SelfBilledInvoices';
import type { SbgClient } from '../../../lib/sbg';
import { YourNumbers } from '../../../shared/numbers/YourNumbers';
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Chip, DocumentButton, ErrorNote, Explainer, GlanceNumber, Icon, PaidDirectSheet, Pager, Pill, ReadAloud, SearchInput, Sheet } from '../../../shared/ui';
import { maySayNotPaid, maySayPaid, paidWhen, shipperAnswerLine } from '../../../shared/paidDirect';
import { useDebounced } from '../../../shared/useDebounced';
import { useT, type MessageKey, type Translate, readerLocale } from '../../../shared/i18n';
import { EARN_LIMIT, type EarningsQuery, type FleetActions, type FleetState } from '../useFleetApp';
import type { FleetJobRow } from '../types';
import { cash } from '../../../shared/money';
import { lastMonthDays } from '../logic';

export interface EarningsScreenProps {
  state: FleetState;
  actions: FleetActions;
  /** 2026-12-22 — the raw client, for the invoices we make for the fleet each month (self-billing). */
  sbg?: SbgClient | null;
}

const money = (n: number | undefined | null, currency?: string) => cash(n, currency);

const STATUS_OPTIONS: Array<{ value: 'claimed' | 'in_transit' | 'delivered' | 'refused' | 'cancelled'; labelKey: MessageKey }> = [
  { value: 'claimed', labelKey: 'fleet.earn.statusClaimed' },
  { value: 'in_transit', labelKey: 'fleet.earn.statusInTransit' },
  { value: 'delivered', labelKey: 'fleet.earn.statusDelivered' },
  { value: 'refused', labelKey: 'fleet.earn.statusRefused' },
  { value: 'cancelled', labelKey: 'fleet.earn.statusCancelled' },
];
const SORT_OPTIONS: Array<{ value: EarningsQuery['sort']; labelKey: MessageKey }> = [
  { value: 'newest', labelKey: 'fleet.earn.sortNewest' },
  { value: 'oldest', labelKey: 'fleet.earn.sortOldest' },
  { value: 'earn_desc', labelKey: 'fleet.earn.sortEarnDesc' },
  { value: 'earn_asc', labelKey: 'fleet.earn.sortEarnAsc' },
];
const STATUS_WORD_KEYS: Record<string, MessageKey> = {
  available: 'fleet.earn.statusAvailable',
  claimed: 'fleet.earn.statusClaimed',
  in_transit: 'fleet.earn.statusInTransit',
  delivered: 'fleet.earn.statusDelivered',
  refused: 'fleet.earn.statusRefused',
  cancelled: 'fleet.earn.statusCancelled',
};
const statusWord = (status: string, t: Translate) => (STATUS_WORD_KEYS[status] ? t(STATUS_WORD_KEYS[status]) : status);

/**
 * FP1 — WHAT THE FLEET HAS EARNED, AND WHERE THE MONEY IS.
 *
 * A fleet is paid as one supplier for every haul its drivers carry, and until this screen it could see none of it:
 * the money accrued in the network's books under the fleet's name while the fleet app showed vehicles and shifts.
 * This is the register a manager reconciles payday against — every haul with the driver beside it, the total cut
 * by driver and by month, and, apart from all that, three figures that must never be blurred: what the network
 * has BOOKED as owed, what is ON ITS WAY, and what a rail confirmed LEAVING.
 */
export function EarningsScreen({ state, actions, sbg = null }: EarningsScreenProps) {
  const t = useT();
  const [filterOpen, setFilterOpen] = useState(false);
  const [paidFor, setPaidFor] = useState<FleetJobRow | null>(null); // a haul the shipper pays the fleet for directly, being said paid
  const [notPaidFor, setNotPaidFor] = useState<FleetJobRow | null>(null); // …or, delivered, said not paid yet
  const [shiftsOpen, setShiftsOpen] = useState(false); // 2026-12-18 — "Download shifts", for days the office picks
  const [searchText, setSearchText] = useState(state.earnQuery.q);
  const debounced = useDebounced(searchText, 300);
  const q = state.earnQuery;
  const sum = state.earnSummary;
  // Every total in the money the fleet is settled in; a job in the money it was locked in (JobRow).
  const currency = sum?.settlement?.currency ?? state.dashboard?.currency;
  const loading = state.earnState === 'loading' || state.earnState === 'idle';

  useEffect(() => {
    if (debounced !== state.earnQuery.q) actions.queryEarnings({ q: debounced });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const nameOf = (did: string) => state.drivers.find((d) => d.did === did)?.displayName ?? did;
  const chips = earnChips(q, t, nameOf);
  const filtered = q.q !== '' || chips.length > 0;
  const resetAll = () => {
    setSearchText('');
    actions.queryEarnings({ q: '', status: '', paid: '', driver: '', from: '', to: '', sort: 'newest' });
  };

  return (
    <div class="scr">
      <div class="scr__back">
        <Button variant="link" icon="chevronLeft" chevron={false} onClick={() => actions.go('dash')}>
          {t('fleet.earn.back')}
        </Button>
      </div>
      <h1 class="scr__title">{t('fleet.earn.title')}</h1>
      <Explainer who={state.manager?.did} id="fleet.earnings.how" text={t('fleet.earn.lede')} />
      {state.error ? <ErrorNote error={state.error} onRetry={() => actions.queryEarnings({ offset: q.offset })} /> : null}
      {/* 2026-11-20 — where a partner company contracts and pays: what it owes this fleet, named (the payments plan, 3a). */}
      <PartnerOwedCard fetchOwed={actions.partnerOwed} />
      {/* 2026-12-26 — where we only match: what a carrier owes this fleet each week, and whether its payment came. */}
      <CarrierPayCard sbg={sbg} />

      <GlanceNumber
        label={t('fleet.earn.earned')}
        value={sum ? money(sum.earned, currency) : '—'}
        sub={sum ? t('fleet.earn.sub', { booked: money(sum.paid, currency), pending: money(sum.unpaid, currency), delivered: sum.delivered, count: sum.count }) : t('fleet.earn.subEmpty')}
      />

      {/* 2026-12-27 — what the fleet's drivers did for it, not what it earned: all together, and each by name where the country lets an office read it. */}
      <YourNumbers sbg={sbg} kind="fleet" id={state.manager?.did} />

      {/* The money itself — three facts, three lines, never one number. */}
      {sum?.settlement ? (
        <Card title={t('fleet.earn.moneyTitle')}>
          <div class="kv">
            <span>{t('fleet.earn.owed')}</span>
            <b class="mono-t">{sum.settlement.owed == null ? t('fleet.earn.owedNoSister') : money(sum.settlement.owed, currency)}</b>
          </div>
          <div class="kv">
            <span>{t('fleet.earn.inFlight')}</span>
            <b class="mono-t">{money(sum.settlement.inFlight, currency)}</b>
          </div>
          <div class="kv">
            <span>{t('fleet.earn.settled')}</span>
            <b class="mono-t">{money(sum.settlement.settled, currency)}</b>
          </div>
          <p class="card__note">{sum.settlement.owed == null ? t('fleet.earn.moneyNoteNoSister') : t('fleet.earn.moneyNote')}</p>
          {/* 2026-12-22 — every payment behind "Paid", each with its number and reference (money slice 2): where SeeBuyGet pays the fleet, or did. */}
          {sum.settlement.owed != null || sum.settlement.settled > 0 || sum.settlement.inFlight > 0 ? <PaymentsToYouButton read={actions.payouts ?? null} /> : null}
        </Card>
      ) : null}
      {/* 2026-12-22 — the invoices we make for the fleet each month, where SeeBuyGet pays it (self-billing). */}
      {sum?.settlement && (sum.settlement.owed != null || sum.settlement.settled > 0 || sum.settlement.inFlight > 0) ? <SelfBilledInvoices sbg={sbg} kind="fleet" id={state.manager?.did} /> : null}

      {sum && sum.byDriver.length ? (
        <Card title={t('fleet.earn.byDriverTitle')}>
          <div class="rows" role="list">
            {sum.byDriver.map((d) => (
              <button key={d.driverDid} type="button" class="row" onClick={() => actions.queryEarnings({ driver: q.driver === d.driverDid ? '' : d.driverDid })} aria-pressed={q.driver === d.driverDid}>
                <span class="row__ic">
                  <Icon name="person" size={22} />
                </span>
                <span class="row__body">
                  <span class="row__t">{d.driverName}</span>
                  <span class="row__s">{t('fleet.earn.driverLine', { delivered: d.delivered, count: d.count })}</span>
                </span>
                <span class="row__end">
                  <b class="amt amt--in">{money(d.earned, currency)}</b>
                </span>
              </button>
            ))}
          </div>
        </Card>
      ) : null}

      {sum && sum.byMonth.length ? (
        <Card title={t('fleet.earn.byMonthTitle')}>
          {sum.byMonth.map((m) => (
            <div key={m.month} class="kv">
              <span>{monthWords(m.month)}</span>
              <b class="mono-t">
                {money(m.earned, currency)} <span class="hint">· {t('fleet.earn.monthLine', { delivered: m.delivered, count: m.count })}</span>
              </b>
            </div>
          ))}
        </Card>
      ) : null}

      <Card title={t('fleet.earn.jobsTitle')} aside={<span class="row__count">{state.earnTotal}</span>}>
        <div class="reg__controls">
          <SearchInput value={searchText} onInput={setSearchText} placeholder={t('fleet.earn.searchPlaceholder')} label={t('fleet.earn.searchLabel')} />
          <button type="button" class={`reg__filter${chips.length ? ' reg__filter--on' : ''}`} onClick={() => setFilterOpen(true)}>
            <Icon name="filter" size={20} />
            <span>{chips.length ? t('fleet.earn.filtersCount', { count: chips.length }) : t('fleet.earn.filters')}</span>
          </button>
        </div>
        {chips.length ? (
          <div class="reg__chips">
            {chips.map((c) => (
              <Chip key={c.key} label={c.label} onRemove={() => actions.queryEarnings(c.clear)} />
            ))}
          </div>
        ) : null}
        <div class="reg__list" aria-busy={loading}>
          {state.earnRows.length === 0 ? (
            loading ? (
              <p class="hint">{t('fleet.earn.loading')}</p>
            ) : state.earnState === 'error' ? (
              <p class="hint">{t('fleet.earn.listError')}</p>
            ) : filtered ? (
              <p class="hint">
                {t('fleet.earn.listNoMatch')}{' '}
                <button type="button" class="linkbtn" onClick={resetAll}>
                  {t('fleet.earn.clearFilters')}
                </button>
              </p>
            ) : (
              <p class="hint">{t('fleet.earn.listEmpty')}</p>
            )
          ) : (
            <div class={`rows${state.earnState === 'loading' ? ' rows--loading' : ''}`} role="list">
              {state.earnRows.map((j) => (
                <JobRow key={j.freightId} j={j} currency={currency} actions={actions} onSayPaid={() => setPaidFor(j)} onSayNotPaid={() => setNotPaidFor(j)} />
              ))}
            </div>
          )}
        </div>
        <Pager offset={q.offset} limit={EARN_LIMIT} total={state.earnTotal} busy={state.earnState === 'loading'} onOffset={(offset) => actions.queryEarnings({ offset })} />
        <div class="reg__export">
          {state.earnTotal > 0 ? (
            <Button variant="link" icon="download" full={false} busy={state.busy === 'export-earnings'} onClick={() => void actions.exportEarnings()}>
              {t('fleet.earn.exportAll', { count: state.earnTotal })}
            </Button>
          ) : null}
          {/* 2026-12-18 — the drivers' shifts beside the earnings, as a spreadsheet file (the owner: "1 to 4 it is"). */}
          <Button
            variant="link"
            icon="download"
            full={false}
            onClick={() => {
              actions.clearError(); // an earlier refusal is not the sheet's own
              setShiftsOpen(true);
            }}
          >
            {t('fleet.shifts.open')}
          </Button>
        </div>
      </Card>

      <div class="scr__foot">
        <ReadAloud text={() => (sum ? t('fleet.earn.aloud', { earned: money(sum.earned, currency), owed: money(sum.settlement?.owed ?? 0, currency), settled: money(sum.settlement?.settled ?? 0, currency) }) : t('fleet.earn.aloudEmpty'))} label={t('fleet.readAloud')} />
      </div>

      <PaidDirectSheet
        open={!!paidFor}
        office
        code={paidFor?.code ?? ''}
        amount={paidFor ? money(paidFor.earning, paidFor.currency ?? currency) : ''}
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
        office
        code={notPaidFor?.code ?? ''}
        amount={notPaidFor ? money(notPaidFor.earning, notPaidFor.currency ?? currency) : ''}
        busy={Boolean(notPaidFor) && state.busy === `notpaid:${notPaidFor?.freightId}`}
        onYes={() => {
          const j = notPaidFor;
          if (j) void actions.sayNotPaid(j.freightId).then(() => setNotPaidFor(null));
        }}
        onClose={() => setNotPaidFor(null)}
      />

      <ShiftsSheet open={shiftsOpen} onClose={() => setShiftsOpen(false)} state={state} actions={actions} />

      <FilterSheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        query={q}
        drivers={state.drivers.map((d) => ({ did: d.did, name: d.displayName }))}
        onApply={(patch) => {
          actions.queryEarnings(patch);
          setFilterOpen(false);
        }}
        onClearAll={() => {
          resetAll();
          setFilterOpen(false);
        }}
      />
    </div>
  );
}

function JobRow({ j, currency, actions, onSayPaid, onSayNotPaid }: { j: FleetJobRow; currency?: string; actions: FleetActions; onSayPaid: () => void; onSayNotPaid: () => void }) {
  const t = useT();
  const when = j.deliveredAt ?? j.claimedAt;
  return (
    <div class="row row--static">
      <span class="row__ic">
        <Icon name="truck" size={24} />
      </span>
      <span class="row__body">
        <span class="row__t">
          <span class="mono-t">{j.code}</span> · {j.driverName}
        </span>
        <span class="row__s">{t('fleet.earn.rowDesc', { description: j.description, dest: j.destLabel })}</span>
        <span class="row__meta">
          {t('fleet.earn.rowMeta', { status: statusWord(j.status, t), kg: j.weightKg })}
          {when ? ` · ${new Date(when).toLocaleDateString(readerLocale())}` : ''}
        </span>
        {/* FP8 — an upheld claim took part of this haul's pay back. */}
        {j.clawback ? <span class="row__meta row__s--danger">{t('fleet.earn.clawbackLine', { amount: money(j.clawback, j.currency ?? currency) })}</span> : null}
        {/* A haul the shipper pays the fleet for directly (2026-10-27): said paid, when — or the button to say so once it is. */}
        {j.paidDirectAt ? <span class="row__meta">{t('fleet.earn.paidDirectLine', { when: paidWhen(j.paidDirectAt) })}</span> : null}
        {/* Delivered, said NOT paid yet (2026-10-27): when — they may still say it was paid. */}
        {j.notPaidDirectAt ? <span class="row__meta row__s--danger">{t('fleet.earn.notPaidDirectLine', { when: paidWhen(j.notPaidDirectAt) })}</span> : null}
        {j.shipperAnswer ? <span class="row__meta">{shipperAnswerLine(j.shipperAnswer, t)}</span> : null}
        {maySayPaid(j) ? (
          <span class="linkcol">
            <Button variant="link" icon="check" full={false} onClick={onSayPaid}>
              {t('common.paidDirect.askOffice')}
            </Button>
            {maySayNotPaid(j) ? (
              <Button variant="link" icon="close" full={false} onClick={onSayNotPaid}>
                {t('common.paidDirect.notYetPaid')}
              </Button>
            ) : null}
          </span>
        ) : null}
        <span class="row__meta">
          <DocumentButton label={t('common.cmr.open')} title={t('common.cmr.title')} fetch={() => actions.freightNote(j.freightId)} />
        </span>
      </span>
      <span class="row__end">
        <b class="amt amt--in">{money(j.earning, j.currency ?? currency)}</b>
        <Pill tone={j.paid || j.direct ? 'ok' : 'warn'} dot>
          {j.paid ? t('fleet.earn.booked') : j.direct ? t('fleet.earn.direct') : t('fleet.earn.pending')}
        </Pill>
      </span>
    </div>
  );
}

/** "September 2026" from "2026-09". */
function monthWords(month: string): string {
  const [y, m] = month.split('-').map(Number);
  if (!y || !m) return month;
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(readerLocale(), { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function earnChips(q: EarningsQuery, t: Translate, nameOf: (did: string) => string): Array<{ key: string; label: string; clear: Partial<EarningsQuery> }> {
  const out: Array<{ key: string; label: string; clear: Partial<EarningsQuery> }> = [];
  if (q.driver) out.push({ key: 'driver', label: nameOf(q.driver), clear: { driver: '' } });
  if (q.status) out.push({ key: 'status', label: statusWord(q.status, t), clear: { status: '' } });
  if (q.paid) out.push({ key: 'paid', label: q.paid === 'paid' ? t('fleet.earn.booked') : t('fleet.earn.pending'), clear: { paid: '' } });
  if (q.from || q.to) out.push({ key: 'date', label: `${q.from || '…'} → ${q.to || '…'}`, clear: { from: '', to: '' } });
  if (q.sort !== 'newest') {
    const opt = SORT_OPTIONS.find((s) => s.value === q.sort);
    out.push({ key: 'sort', label: opt ? t(opt.labelKey) : q.sort, clear: { sort: 'newest' } });
  }
  return out;
}

/**
 * 2026-12-18 — "DOWNLOAD SHIFTS" (the owner: "1 to 4 it is"): every shift the office's drivers drove for it that started within the days
 * picked — the last month to begin with (the practice of time-sheet exports) — with its breaks, how it ended, the vehicle and why bags
 * stayed aboard, saved as fleet-shifts.csv. One plain line says whose duty keeping working-time records is. The sheet closes once it is
 * saved, and stays open with the server's words where the days are refused.
 */
export function ShiftsSheet({ open, onClose, state, actions }: { open: boolean; onClose: () => void; state: FleetState; actions: FleetActions }) {
  const t = useT();
  const [days, setDays] = useState(lastMonthDays());
  useEffect(() => {
    if (open) setDays(lastMonthDays());
  }, [open]);
  const wrong = !days.from || !days.to || days.to < days.from;
  return (
    <Sheet open={open} onClose={onClose} title={t('fleet.shifts.title')}>
      <p class="t-body">{t('fleet.shifts.lede')}</p>
      <p class="hint" data-shifts-duty>
        {t('fleet.shifts.duty')}
      </p>
      <div class="reg__dates">
        <div class="field">
          <label class="field__label" for="s-from">
            {t('fleet.earn.fromLabel')}
          </label>
          <input id="s-from" class="input" type="date" value={days.from} onInput={(e) => setDays((d) => ({ ...d, from: e.currentTarget.value }))} />
        </div>
        <div class="field">
          <label class="field__label" for="s-to">
            {t('fleet.earn.toLabel')}
          </label>
          <input id="s-to" class="input" type="date" value={days.to} onInput={(e) => setDays((d) => ({ ...d, to: e.currentTarget.value }))} />
        </div>
      </div>
      {wrong && days.from && days.to ? <p class="hint">{t('fleet.shifts.toBeforeFrom')}</p> : null}
      {open && state.error ? <ErrorNote error={state.error} /> : null}
      <Button
        chevron={false}
        busy={state.busy === 'export-shifts'}
        disabled={wrong}
        onClick={() => {
          void actions.exportShifts(days.from, days.to).then((saved) => {
            if (saved) onClose();
          });
        }}
      >
        {t('fleet.shifts.download')}
      </Button>
      <Button variant="link" icon="close" onClick={onClose}>
        {t('common.cancel')}
      </Button>
    </Sheet>
  );
}

function FilterSheet({ open, onClose, query, drivers, onApply, onClearAll }: { open: boolean; onClose: () => void; query: EarningsQuery; drivers: Array<{ did: string; name: string }>; onApply: (patch: Partial<EarningsQuery>) => void; onClearAll: () => void }) {
  const t = useT();
  const [draft, setDraft] = useState<EarningsQuery>(query);
  useEffect(() => {
    if (open) setDraft(query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const set = (patch: Partial<EarningsQuery>) => setDraft((d) => ({ ...d, ...patch }));
  return (
    <Sheet open={open} onClose={onClose} title={t('fleet.earn.filterTitle')}>
      <div class="field">
        <label class="field__label" for="e-driver">
          {t('fleet.earn.driverLabel')}
        </label>
        <select id="e-driver" class="select" value={draft.driver} onChange={(e) => set({ driver: e.currentTarget.value })}>
          <option value="">{t('fleet.earn.anyDriver')}</option>
          {drivers.map((d) => (
            <option key={d.did} value={d.did}>
              {d.name}
            </option>
          ))}
        </select>
      </div>
      <div class="field">
        <label class="field__label" for="e-status">
          {t('fleet.earn.statusFieldLabel')}
        </label>
        <select id="e-status" class="select" value={draft.status} onChange={(e) => set({ status: e.currentTarget.value as EarningsQuery['status'] })}>
          <option value="">{t('fleet.earn.anyStatus')}</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s.value} value={s.value}>
              {t(s.labelKey)}
            </option>
          ))}
        </select>
      </div>
      <div class="field">
        <label class="field__label" for="e-paid">
          {t('fleet.earn.paymentLabel')}
        </label>
        <select id="e-paid" class="select" value={draft.paid} onChange={(e) => set({ paid: e.currentTarget.value as EarningsQuery['paid'] })}>
          <option value="">{t('fleet.earn.bookedOrPending')}</option>
          <option value="paid">{t('fleet.earn.booked')}</option>
          <option value="unpaid">{t('fleet.earn.pending')}</option>
        </select>
      </div>
      <div class="reg__dates">
        <div class="field">
          <label class="field__label" for="e-from">
            {t('fleet.earn.fromLabel')}
          </label>
          <input id="e-from" class="input" type="date" value={draft.from} onInput={(e) => set({ from: e.currentTarget.value })} />
        </div>
        <div class="field">
          <label class="field__label" for="e-to">
            {t('fleet.earn.toLabel')}
          </label>
          <input id="e-to" class="input" type="date" value={draft.to} onInput={(e) => set({ to: e.currentTarget.value })} />
        </div>
      </div>
      <div class="field">
        <label class="field__label" for="e-sort">
          {t('fleet.earn.sortLabel')}
        </label>
        <select id="e-sort" class="select" value={draft.sort} onChange={(e) => set({ sort: e.currentTarget.value as EarningsQuery['sort'] })}>
          {SORT_OPTIONS.map((s) => (
            <option key={s.value} value={s.value}>
              {t(s.labelKey)}
            </option>
          ))}
        </select>
      </div>
      <Button chevron={false} onClick={() => onApply({ driver: draft.driver, status: draft.status, paid: draft.paid, from: draft.from, to: draft.to, sort: draft.sort })}>
        {t('fleet.earn.show')}
      </Button>
      <Button variant="link" icon="filter" onClick={onClearAll}>
        {t('fleet.earn.clearAllFilters')}
      </Button>
    </Sheet>
  );
}
