import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ACCOUNT_CODES, type AccountCode, type JournalEntry } from '../../foundation/books/books.types';
import { IN_FLIGHT, PASSED_BY_REASONS, type PassedByReason, type PayeeRunOutcome, type Payout, type PayoutStatus } from '../../foundation/payouts/payout.types';
import { isRefusal, type PayoutDestination, type PayoutDestinationRefusal, type PayoutWay } from '../../foundation/payouts/payout-ways';

/**
 * 2026-12-14 — WHAT A HUB WAS PAID (the owner's rule: "a hub is paid its own fee", the fee it declares, at the custody event).
 *
 * Where a company of ours contracts the hub, each piece of its work is booked as it is done (WalletGateService.hubLabour): a parcel
 * sorted (`sort-labour`), a whole bag passed on unopened (`pass-on-labour`), a store's units counted in at its door
 * (`receiving-labour`) — the company's expense, and a payable to the hub, at the hub's own fee. This reads those entries back, and
 * nothing else: the amount is the payable to THIS hub on each entry, so a recharge to the company that sold the parcel, another
 * hub's work, or any other movement never adds to it. No figure here is worked out from fees or counts; each is what was booked.
 *
 * Weeks run Sunday to Saturday in UTC (the owner, 2026-10-26: "saturday should be the last day of the week"), by getUTCDay().
 *
 * Where a partner company contracts and pays instead (no company of ours behind the hub), nothing is booked here — the partner's
 * ledger holds it, and the Hub app shows "What the partner owes you". One truth each: the two never hold the same money.
 *
 * 2026-12-15 — WHAT WAS PAID OUT, AND WHAT IS STILL OWED (a payee's statement, as common practice has it: the balance owed, the
 * last payment with its state and reference, and when payments are made). "Still owed" is the hub's outstanding payable on the
 * books now — the morning run's own figure (PayoutService.owedTo) — and the last payment is the payout record itself: neither is
 * worked out here or on the screen. A payout in flight is still owed until its rail says it landed (money leaves only on an
 * observed event), so it is said as "on its way" inside what is owed, never taken off it early.
 *
 * RECEIVING IN UNITS: the books keep receiving per store delivery (ref = the arrival), so a count of entries is deliveries. The
 * units the hub was paid for are kept on the arrival (`fee.paid.units`, written in the same act as the entry), and read from
 * there — one truth for the count, as the books are the one truth for the money.
 */

export const HUB_EARNED_KINDS = ['sort', 'pass_on', 'receiving'] as const;
export type HubEarnedKind = (typeof HUB_EARNED_KINDS)[number];

/** The journal kinds a hub's pay is booked under, and the work each is for. */
const KIND_OF_ENTRY: Readonly<Record<string, HubEarnedKind>> = { 'sort-labour': 'sort', 'pass-on-labour': 'pass_on', 'receiving-labour': 'receiving' };

export type HubEarnedWeekName = 'this' | 'last';

const DAY = 86_400_000;

/** The Sunday 00:00 UTC that starts the week `now` falls in. */
export function weekStartOf(now: number): number {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - d.getUTCDay() * DAY;
}

/** A week by its name: from its Sunday 00:00 UTC up to (not including) the next Sunday's. */
export function weekSpan(week: HubEarnedWeekName, now: number): { from: number; to: number } {
  const start = weekStartOf(now) - (week === 'last' ? 7 * DAY : 0);
  return { from: start, to: start + 7 * DAY };
}

/** What this read needs of the books. */
export interface BooksReader {
  journal(filter?: { entityId?: string }): JournalEntry[];
  accountIdFor(entityId: string, code: AccountCode, currency: string, counterparty?: string): string;
}

/** The hub as these reads take it: its id, the company of ours that contracts it, and its money. */
export interface EarningHub {
  mdpId: string;
  entityId: string;
  currency: string;
  /** The units the hub was paid for at its door on one of its own arrivals (HubArrivalService.paidUnits), or none. */
  unitsPaidOn?: (arrivalId: string) => number | undefined;
}

/** What the pay standing needs of the payouts. */
export interface PayoutsReader {
  owedTo(entityId: string, payeeDid: string, currency?: string): number;
  list(filter: { entityId?: string; payeeDid?: string }): Payout[];
  /** How the latest run went for this payee (PayoutService.lastRunFor). */
  lastRunFor?(entityId: string, payeeDid: string): PayeeRunOutcome | undefined;
  /** Where the payee is paid in this way now, or why not (PayoutService.destinationFor). */
  destinationFor?(payeeDid: string, way: PayoutWay, now?: number): PayoutDestination | PayoutDestinationRefusal | undefined;
}

/** One piece of work the hub was paid for, as booked. */
export class HubEarnedLine {
  @ApiProperty() at: string;
  @ApiProperty({ enum: HUB_EARNED_KINDS }) kind: HubEarnedKind;
  @ApiProperty({ description: 'What the work was on: a parcel (sorting), a bag (passed on), a store’s arrival (receiving).' }) reference: string;
  @ApiProperty({ description: 'What was booked as owed to the hub for it, in the hub’s money.' }) amount: number;
  @ApiPropertyOptional({ description: 'Receiving only: the units the hub was paid for on this delivery, from the arrival record.' }) units?: number;
}

/** One kind of work in a week: how many times it was paid, and how much in all. */
export class HubEarnedKindTotal {
  @ApiProperty({ enum: HUB_EARNED_KINDS }) kind: HubEarnedKind;
  @ApiProperty({ description: 'How many pieces of this work were paid: parcels sorted, bags passed on, store deliveries received.' }) count: number;
  @ApiProperty() amount: number;
  @ApiPropertyOptional({ description: 'Receiving only: the units counted in over those deliveries. Absent where one delivery’s units are not known.' }) units?: number;
}

/** 2026-12-16 — a payout cancelled before it was sent is no payment: never the hub's last one (hubPayStanding skips it). */
type HubPayoutStatus = Exclude<PayoutStatus, 'cancelled'>;
const PAYOUT_STATES: readonly HubPayoutStatus[] = ['requested', 'submitted', 'settled', 'failed', 'reversed'];

/** The last payment to the hub, as the payout record holds it. */
export class HubLastPayout {
  @ApiProperty({ description: 'In the hub’s money.' }) amount: number;
  @ApiProperty({ enum: PAYOUT_STATES, description: 'requested: being prepared; submitted: sent; settled: paid in; failed: did not go (still owed); reversed: came back (owed again).' })
  status: HubPayoutStatus;
  @ApiProperty({ description: 'When it reached that state.' }) at: string;
  @ApiPropertyOptional({ description: 'The payment’s own reference from the way it was paid (an M-Pesa receipt), once it has one.' }) reference?: string;
}

/** 2026-12-15 — the latest payment run passed the hub by: why, and when — said by the Hub app in its own words. */
export class HubPassedBy {
  @ApiProperty({
    enum: PASSED_BY_REASONS,
    description:
      'below_minimum: less than can be sent yet; not_paid_out: the hub may not be paid out now; no_number: no payout number yet; number_new: the payout number was changed and is paused; cash_short: not covered this run; other: another reason.',
  })
  reason: PassedByReason;
  @ApiProperty({ description: 'When that run was raised.' }) at: string;
  @ApiPropertyOptional({ description: 'number_new only: when payments to the changed number start.' }) until?: string;
  @ApiPropertyOptional({ description: 'no_number or number_new only: the hub’s payout number is ready now, so the next run pays it. Absent otherwise.' }) numberReady?: boolean;
}

/** What is owed to the hub now and what was last paid out: from the books and the payouts. */
export class HubPayStanding {
  @ApiProperty({ description: 'The hub’s outstanding payable on its company’s books now, in its money.' }) stillOwed: number;
  @ApiProperty({ description: 'Of that, what is in payments raised or sent and not yet landed.' }) onItsWay: number;
  @ApiPropertyOptional({ type: HubLastPayout }) lastPayout?: HubLastPayout;
  @ApiPropertyOptional({ type: HubPassedBy, description: 'Only while something is owed and the latest payment run passed the hub by: why. Absent once a run raised its payment.' })
  passedBy?: HubPassedBy;
  @ApiPropertyOptional({ description: 'HH:MM on the clock of the hub’s country: when the daily payment run is raised, to be sent once staff check it.' }) runsAt?: string;
}

export class HubEarnedWeek {
  @ApiProperty({ enum: ['this', 'last'] }) week: HubEarnedWeekName;
  @ApiProperty({ description: 'Its Sunday, YYYY-MM-DD (UTC).' }) from: string;
  @ApiProperty({ description: 'Its Saturday, YYYY-MM-DD (UTC).' }) to: string;
  @ApiProperty() total: number;
  @ApiProperty({ type: [HubEarnedKindTotal], description: 'Every kind, in the same order, with nothing paid as zero.' }) kinds: HubEarnedKindTotal[];
}

export class HubEarningsView {
  @ApiProperty() mdpId: string;
  @ApiProperty({ description: 'A company of ours contracts this hub and books its pay. False where a partner pays it instead (or nobody yet): no weeks.' }) ours: boolean;
  @ApiProperty() currency: string;
  @ApiProperty({ type: [HubEarnedWeek] }) weeks: HubEarnedWeek[];
  @ApiPropertyOptional({ type: HubPayStanding, description: 'Where a company of ours pays the hub: what is still owed and the last payment. Absent where a partner pays it.' })
  pay?: HubPayStanding;
}

export class HubEarnedLinesView {
  @ApiProperty({ enum: ['this', 'last'] }) week: HubEarnedWeekName;
  @ApiProperty({ enum: HUB_EARNED_KINDS }) kind: HubEarnedKind;
  @ApiProperty() currency: string;
  @ApiProperty({ type: [HubEarnedLine], description: 'Newest first.' }) items: HubEarnedLine[];
  @ApiProperty() total: number;
}

const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Every piece of work booked as owed to this hub from `from` up to `to`, newest first — read from its company's books only. */
export function hubEarnedLines(books: BooksReader, hub: EarningHub, from: number, to: number): HubEarnedLine[] {
  const out: HubEarnedLine[] = [];
  for (const e of books.journal({ entityId: hub.entityId })) {
    const kind = KIND_OF_ENTRY[e.kind];
    if (!kind || e.currency !== hub.currency) continue;
    const at = Date.parse(e.at);
    if (!(at >= from && at < to)) continue;
    // The payable to THIS hub on the entry: what it is owed for the work, in minor units (a credit, so below zero).
    const payable = books.accountIdFor(e.entityId, ACCOUNT_CODES.PAYABLE_PROVIDER, e.currency, hub.mdpId);
    const minor = e.lines.reduce((sum, l) => (l.accountId === payable ? sum - l.amount : sum), 0);
    if (!minor) continue;
    // Receiving: the units counted in on that delivery, from its arrival (the books keep one entry a delivery, not a count).
    const units = kind === 'receiving' && e.ref ? hub.unitsPaidOn?.(e.ref) : undefined;
    out.push({ at: e.at, kind, reference: e.ref ?? '', amount: minor / 100, ...(units !== undefined ? { units } : {}) });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

/** This week and last, per kind of work: counted and added up from the lines, in minor units so the sums are exact. */
export function hubEarnings(books: BooksReader | undefined, mdpId: string, hub: EarningHub | undefined, now: number = Date.now()): HubEarningsView {
  if (!books || !hub) return { mdpId, ours: false, currency: hub?.currency ?? '', weeks: [] };
  const weeks = (['this', 'last'] as const).map((week): HubEarnedWeek => {
    const { from, to } = weekSpan(week, now);
    const lines = hubEarnedLines(books, hub, from, to);
    const kinds = HUB_EARNED_KINDS.map((kind): HubEarnedKindTotal => {
      const mine = lines.filter((l) => l.kind === kind);
      // Units over the week's deliveries — said only where every delivery's units are known, never a sum that leaves one out.
      const units = kind === 'receiving' && hub.unitsPaidOn && mine.every((l) => l.units !== undefined) ? mine.reduce((s, l) => s + (l.units ?? 0), 0) : undefined;
      return { kind, count: mine.length, amount: minorSum(mine) / 100, ...(units !== undefined ? { units } : {}) };
    });
    return { week, from: dayOf(from), to: dayOf(to - DAY), total: minorSum(lines) / 100, kinds };
  });
  return { mdpId, ours: true, currency: hub.currency, weeks };
}

/** One kind in one week, a page at a time: the list behind a line of the card. */
export function hubEarnedPage(books: BooksReader | undefined, hub: EarningHub | undefined, week: HubEarnedWeekName, kind: HubEarnedKind, offset: number, limit: number, now: number = Date.now()): HubEarnedLinesView {
  if (!books || !hub) return { week, kind, currency: hub?.currency ?? '', items: [], total: 0 };
  const { from, to } = weekSpan(week, now);
  const all = hubEarnedLines(books, hub, from, to).filter((l) => l.kind === kind);
  return { week, kind, currency: hub.currency, items: all.slice(offset, offset + limit), total: all.length };
}

/** When a payout reached the state it is in: raised, sent, paid in, failed or came back. */
const payoutAt = (p: Payout): string =>
  (p.status === 'settled' ? p.settledAt : p.status === 'failed' ? p.failedAt : p.status === 'reversed' ? p.reversedAt : p.status === 'submitted' ? p.submittedAt : undefined) ?? p.requestedAt;

/**
 * What is owed to the hub now, and the last payment to it: the outstanding payable on its company's books (the morning run's own
 * figure), what of it is in payments on their way, and the newest payout of its earnings with its state. None where no company of
 * ours pays the hub — a partner's ledger holds that, and the card is not shown.
 */
export function hubPayStanding(payouts: PayoutsReader | undefined, hub: EarningHub | undefined, runsAt?: string, now: number = Date.now()): HubPayStanding | undefined {
  if (!payouts || !hub) return undefined;
  // Its earnings only, in its money: newest first, as the payouts list them.
  const mine = payouts.list({ entityId: hub.entityId, payeeDid: hub.mdpId }).filter((p) => p.currency === hub.currency && p.owed !== ACCOUNT_CODES.PAYABLE_PERSON);
  const onItsWay = mine.filter((p) => IN_FLIGHT.includes(p.status)).reduce((s, p) => s + Math.round(p.amount * 100), 0) / 100;
  // The newest that is a payment: one cancelled before it was sent never went, and what it was for is still owed.
  const last = mine.find((p): p is Payout & { status: HubPayoutStatus } => p.status !== 'cancelled');
  const stillOwed = payouts.owedTo(hub.entityId, hub.mdpId, hub.currency);
  const passedBy = stillOwed > 0 ? passedByOf(payouts, hub, now) : undefined;
  return {
    stillOwed,
    onItsWay,
    ...(last ? { lastPayout: { amount: last.amount, status: last.status, at: payoutAt(last), ...(last.providerRef ? { reference: last.providerRef } : {}) } } : {}),
    ...(passedBy ? { passedBy } : {}),
    ...(runsAt ? { runsAt } : {}),
  };
}

/**
 * 2026-12-15 — WHY THE LATEST RUN PASSED THE HUB BY, while something is owed: the run's own reason, kept per payee. Where the reason
 * was its payout number (none yet, or changed and paused), whether the number is ready NOW is asked of the same way — so a hub that
 * has since set it is told the next run pays it, not sent to set it again. None where the latest run raised its payment.
 */
function passedByOf(payouts: PayoutsReader, hub: EarningHub, now: number): HubPassedBy | undefined {
  const run = payouts.lastRunFor?.(hub.entityId, hub.mdpId);
  if (!run || run.outcome !== 'passed' || !run.reason) return undefined;
  const aboutNumber = run.reason === 'no_number' || run.reason === 'number_new';
  const current = aboutNumber && run.way ? payouts.destinationFor?.(hub.mdpId, run.way, now) : undefined;
  const numberReady = Boolean(current && !isRefusal(current));
  return { reason: run.reason, at: run.at, ...(run.until ? { until: run.until } : {}), ...(numberReady ? { numberReady } : {}) };
}

/** Minutes after midnight as HH:MM. */
export const clockOf = (minutes: number): string => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** A week's name as asked; anything else is this week. */
export function weekNameOf(raw: string | undefined): HubEarnedWeekName {
  return raw === 'last' ? 'last' : 'this';
}

/** A kind as asked, or none. */
export function earnedKindOf(raw: string | undefined): HubEarnedKind | undefined {
  return (HUB_EARNED_KINDS as readonly string[]).includes(raw ?? '') ? (raw as HubEarnedKind) : undefined;
}

/** Lines added up in minor units, so a week of small fees sums exactly. */
const minorSum = (lines: HubEarnedLine[]) => lines.reduce((s, l) => s + Math.round(l.amount * 100), 0);
