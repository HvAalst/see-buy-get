import { ApiProperty } from '@nestjs/swagger';
import { ACCOUNT_CODES, type AccountCode, type JournalEntry } from '../../foundation/books/books.types';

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
}

/** One piece of work the hub was paid for, as booked. */
export class HubEarnedLine {
  @ApiProperty() at: string;
  @ApiProperty({ enum: HUB_EARNED_KINDS }) kind: HubEarnedKind;
  @ApiProperty({ description: 'What the work was on: a parcel (sorting), a bag (passed on), a store’s arrival (receiving).' }) reference: string;
  @ApiProperty({ description: 'What was booked as owed to the hub for it, in the hub’s money.' }) amount: number;
}

/** One kind of work in a week: how many times it was paid, and how much in all. */
export class HubEarnedKindTotal {
  @ApiProperty({ enum: HUB_EARNED_KINDS }) kind: HubEarnedKind;
  @ApiProperty({ description: 'How many pieces of this work were paid: parcels sorted, bags passed on, arrivals received.' }) count: number;
  @ApiProperty() amount: number;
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
    out.push({ at: e.at, kind, reference: e.ref ?? '', amount: minor / 100 });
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
      return { kind, count: mine.length, amount: minorSum(mine) / 100 };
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
