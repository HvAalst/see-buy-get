import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { dayAndHour } from './hub-people';
import type { Parcel, PudoLedgerEntry } from './pudo.types';

/**
 * 2026-12-22 — THE SHOP'S CASH-UP (the owner: "go ahead with the shop cash-up", money slice 3). At the end of a day a shop counts
 * its till; this is what the till should hold, as a till's end-of-day report (a "Z report") has it, per person at the counter:
 *
 *  - taken: the cash parcels' price. Each was taken off the shop's balance as it was taken in, or as it was handed over where the
 *    receiver paid at collection (the way back, a parcel from abroad): the cash in the till stands in for it. A walk-up with no
 *    route price is counted at what the sender was asked, the shop's own price per parcel then (`counterAsked`), not at the
 *    network's price that came off the balance;
 *  - given back: a parcel undone in its minutes at the counter, its price put back on the balance and its cash handed back;
 *  - extra days: what a receiver paid in cash for the days a parcel was kept past its free time. The shop keeps it, so nothing is
 *    on its balance for it; it was recorded at the hand-over (`holdingCash`).
 *
 * Who did each is read from the counter's own record of who did what (ShopStaffService), by the parcel and the time: a line with
 * no act beside it says so, never a guess. A person at the counter reads their own lines; the shop's owner reads everybody's.
 * Paid by phone at the counter, or online, a parcel moves no cash and is not here.
 *
 * 2026-12-27 (the owner: "Build these 4") — paid by phone or QR code at the counter to our own company, a parcel's price goes through the
 * shop's balance and not through its till: a line of its own (COUNTER_PAID) beside the price, by which it is left out here. And the
 * owner reads what left the balance for the day's cash, so the shop tops up that much and no more (`topUp`).
 */
export const CASH_UP_KINDS = ['taken', 'given_back', 'extra_days'] as const;
export type CashUpKind = (typeof CASH_UP_KINDS)[number];

/** How far apart a money line and the counter act it came from may be and still be read as one act: the act is noted as it ends. */
export const CASH_UP_MATCH_MS = 10 * 60_000;

/** The acts each money line can come from, by the phrase the counter's record keeps. An act kept with no phrase may be any. */
const ACTS_OF: Readonly<Record<CashUpKind, readonly string[]>> = {
  taken: ['counterAct.tookIn', 'counterAct.handedToReceiver'],
  given_back: ['counterAct.voidParcel'],
  extra_days: ['counterAct.handedToReceiver'],
};

export class CashUpLine {
  @ApiProperty({ description: 'When the money moved.' }) at: string;
  @ApiProperty({ enum: CASH_UP_KINDS, description: 'taken: a cash parcel’s price; given_back: an undone parcel’s cash handed back; extra_days: cash for days kept past the free time, the shop’s to keep.' })
  kind: CashUpKind;
  @ApiProperty() parcelId: string;
  @ApiProperty() amount: number;
  @ApiPropertyOptional({ description: 'The person at the counter who did it, by the name the shop gave them. Absent: the owner (`owner`), or no act on record.' })
  name?: string;
  @ApiPropertyOptional({ description: 'Done from the shop’s own sign-in.' }) owner?: boolean;
  @ApiPropertyOptional({ description: 'Done by whoever reads this.' }) you?: boolean;
}

export class CashUpPerson {
  @ApiPropertyOptional({ description: 'Their name; absent for the owner and for lines with no act on record.' }) name?: string;
  @ApiPropertyOptional() owner?: boolean;
  @ApiPropertyOptional({ description: 'Lines with no act on record beside them.' }) unknown?: boolean;
  @ApiPropertyOptional() you?: boolean;
  @ApiProperty({ description: 'Money lines.' }) count: number;
  @ApiProperty() taken: number;
  @ApiProperty() givenBack: number;
  @ApiProperty() extraDays: number;
  @ApiProperty({ description: 'taken − givenBack + extraDays: what this person’s cash in the till should come to.' }) inTill: number;
}

/**
 * 2026-12-27 — what the day's cash took off the shop's balance: what the shop tops up. A top-up counts for the newest cash not topped up
 * yet: one made the morning after is yesterday's, and today's cash is still to come (toppedUpFor).
 */
export class CashUpTopUp {
  @ApiProperty({ description: 'What left the balance for the day’s cash parcels, less what came back for those undone.' }) left: number;
  @ApiProperty({ description: 'Topped up for it already.' }) toppedUp: number;
  @ApiProperty({ description: 'left − toppedUp, never below zero.' }) amount: number;
}

/** 2026-12-27 — what was paid by phone or QR code at the counter on the day: on the balance, never in the till. */
export class CashUpPaidOtherwise {
  @ApiProperty() count: number;
  @ApiProperty() amount: number;
}

export class CashUpView {
  @ApiProperty({ description: 'The day, YYYY-MM-DD, on the shop’s clock.' }) day: string;
  @ApiProperty({ description: 'Today on the shop’s clock.' }) today: string;
  @ApiProperty({ description: 'The shop’s clock (a time zone).' }) clock: string;
  @ApiProperty() currency: string;
  @ApiProperty({ description: 'A person at the counter reads their own lines only.' }) onlyYours: boolean;
  @ApiProperty() taken: number;
  @ApiProperty() givenBack: number;
  @ApiProperty() extraDays: number;
  @ApiProperty({ description: 'taken − givenBack + extraDays: what the till should hold from the day.' }) inTill: number;
  @ApiPropertyOptional({ type: CashUpTopUp, description: 'To the owner, where something left the balance for the day’s cash.' }) topUp?: CashUpTopUp;
  @ApiPropertyOptional({ type: CashUpPaidOtherwise, description: 'To the owner, where somebody paid by phone or QR code.' }) paidOtherwise?: CashUpPaidOtherwise;
  @ApiProperty({ description: 'Money lines.' }) count: number;
  @ApiProperty({ type: [CashUpPerson], description: 'The owner first, then by name; lines with no act on record last.' }) people: CashUpPerson[];
  @ApiProperty({ type: [CashUpLine], description: 'Newest first.' }) lines: CashUpLine[];
}

/** One act of the counter's record, as the cash-up reads it. */
export interface CashUpAct {
  at: string;
  ref?: string;
  /** The person's name, or `the owner`. */
  by: string;
  staff: boolean;
  memberId?: string;
  actKey?: string;
}

export interface CashUpInput {
  shopDid: string;
  day: string;
  today: string;
  clock: string;
  currency: string;
  /** The shop's own ledger rows (any order). */
  ledger: readonly PudoLedgerEntry[];
  /** The shop's parcels (any; those handed over here on the day with extra days paid in cash are read). */
  parcels: readonly (Pick<Parcel, 'parcelId' | 'deliveredAt' | 'destAgentDid' | 'holdingCash' | 'counterAsked'> & Partial<Pick<Parcel, 'carrier' | 'originAgentDid' | 'acceptedAt' | 'scans'>>)[];
  /** The counter's acts of the days the day can fall on. */
  acts: readonly CashUpAct[];
  /** Who reads: the owner, or a person at the counter by their place (they read their own lines only). */
  reader: { owner: true } | { memberId: string };
}

const OWNER = 'owner';
const UNKNOWN = '?';
const cents = (n: number): number => Math.round(n * 100) / 100;

/** One line of cash at the counter, and what it moved on the shop's balance. */
export interface CashLine {
  at: string;
  kind: CashUpKind;
  parcelId: string;
  /** The cash. */
  amount: number;
  /** What came off the balance for it (given back: what came back onto it). Nothing for extra days, or a carrier's cash. */
  balance: number;
  /** Held for the carrier that sold the trip. */
  carrier?: true;
}

/** One payment by phone or QR code at the counter, and what its parcel took off the balance: minus both where it was given back. */
export interface PaidOtherwiseLine {
  at: string;
  parcelId: string;
  amount: number;
  balance: number;
}

/** How far apart a payment's line and its parcel's price may stand and be one act: they are written in the same one. */
const SAME_ACT_MS = 60_000;

/**
 * 2026-12-27 — ALL MONEY AT ONE COUNTER within a time: the cash, and beside it what was paid by phone or QR code. Read by the day (the
 * cash-up) and by the month (shop-cash-sheet.ts), so the two never tell two stories. Pure.
 */
export function counterMoneyOf(input: Pick<CashUpInput, 'shopDid' | 'ledger' | 'parcels'>, within: (iso: string | undefined) => boolean): { cash: CashLine[]; otherwise: PaidOtherwiseLine[] } {
  const cash: CashLine[] = [];
  const otherwise: PaidOtherwiseLine[] = [];
  // A walk-up the shop priced itself: the cash is what the sender was asked, in and back alike — not the network's price.
  const asked = new Map(input.parcels.filter((p) => typeof p.counterAsked === 'number').map((p) => [p.parcelId, p.counterAsked!]));
  const rows = input.ledger.filter((e) => e.did === input.shopDid && e.refType === 'parcel' && within(e.at));
  // What was paid by phone or QR code, and what of it is matched to a price already.
  const paid = rows.filter((e) => e.type === 'COUNTER_PAID').map((e) => ({ e, balance: 0 }));
  const paidFor = (e: PudoLedgerEntry, sign: '+' | '-') =>
    paid.find((x) => x.e.sign === sign && x.e.reference === e.reference && x.balance === 0 && Math.abs(Date.parse(x.e.at) - Date.parse(e.at)) <= SAME_ACT_MS);
  for (const e of rows) {
    const back = e.type === 'REFUND' && e.sign === '+';
    if (!back && !(e.type === 'FEE' && e.sign === '-')) continue;
    const digital = paidFor(e, back ? '-' : '+');
    if (digital) digital.balance = e.amount;
    else cash.push({ at: e.at, kind: back ? 'given_back' : 'taken', parcelId: e.reference, amount: asked.get(e.reference) ?? e.amount, balance: e.amount });
  }
  for (const { e, balance } of paid) {
    const way = e.sign === '+' ? 1 : -1;
    otherwise.push({ at: e.at, parcelId: e.reference, amount: way * e.amount, balance: way * balance });
  }
  for (const p of input.parcels) {
    if (p.destAgentDid === input.shopDid && (p.holdingCash ?? 0) > 0 && within(p.deliveredAt)) {
      cash.push({ at: p.deliveredAt!, kind: 'extra_days', parcelId: p.parcelId, amount: p.holdingCash!, balance: 0 });
    }
    // 2026-12-26 — a trip a carrier sold, paid in cash here: in the till, held for the carrier. No row of our ledger says so.
    if (p.carrier?.paid === 'cash' && p.originAgentDid === input.shopDid) {
      if (within(p.acceptedAt)) cash.push({ at: p.acceptedAt!, kind: 'taken', parcelId: p.parcelId, amount: p.carrier.price, balance: 0, carrier: true });
      const undone = p.scans?.find((s) => s.status === 'Voided')?.at;
      if (within(undone)) cash.push({ at: undone!, kind: 'given_back', parcelId: p.parcelId, amount: p.carrier.price, balance: 0, carrier: true });
    }
  }
  return { cash, otherwise };
}

/**
 * How much of a day's cash was topped up since: every line from that day on in the order it happened, each top-up taken off the newest day
 * with something left. So one top-up is never counted for two days, and a shop that tops up in the morning for the day before reads
 * today's cash as still to do. One that came back (a recalled payment) counts for nothing. Pure.
 */
function toppedUpFor(day: string, cash: readonly CashLine[], ledger: readonly PudoLedgerEntry[], shopDid: string, dayOf: (iso: string | undefined) => string | undefined): number {
  const tops = ledger.filter((e) => e.did === shopDid && e.type === 'TOP_UP' && (dayOf(e.at) ?? '') >= day);
  const recalled = new Set(tops.filter((e) => e.sign === '-').map((e) => e.reference));
  const events = [
    ...cash.map((m) => ({ at: m.at, day: dayOf(m.at)!, left: m.kind === 'given_back' ? -m.balance : m.balance, top: 0 })),
    ...tops.filter((e) => e.sign === '+' && !recalled.has(e.reference)).map((e) => ({ at: e.at, day: dayOf(e.at)!, left: 0, top: e.amount })),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const open = new Map<string, number>();
  let covered = 0;
  for (const e of events) {
    if (!e.top) {
      open.set(e.day, (open.get(e.day) ?? 0) + e.left);
      continue;
    }
    let have = e.top;
    for (const d of [...open.keys()].sort().reverse()) {
      const part = Math.min(have, Math.max(0, open.get(d)!));
      open.set(d, open.get(d)! - part);
      have -= part;
      if (d === day) covered += part;
    }
  }
  return covered;
}

/** The day's cash at the counter, as the reader may read it. Pure. */
export function cashUpOf(input: CashUpInput): CashUpView {
  const dayOf = (iso: string | undefined): string | undefined => (typeof iso === 'string' && Number.isFinite(Date.parse(iso)) ? dayAndHour(iso, input.clock).day : undefined);
  const since = counterMoneyOf(input, (iso) => (dayOf(iso) ?? '') >= input.day);
  const money = since.cash.filter((m) => dayOf(m.at) === input.day);
  const otherwise = since.otherwise.filter((o) => dayOf(o.at) === input.day);

  const actsOf = new Map<string, CashUpAct[]>();
  for (const a of input.acts) if (a.ref) actsOf.set(a.ref, [...(actsOf.get(a.ref) ?? []), a]);
  /** The act a money line came from: of its parcel, of a kind that moves that money, nearest in time and close enough. */
  const actOf = (m: (typeof money)[number]): CashUpAct | undefined => {
    const at = Date.parse(m.at);
    let best: CashUpAct | undefined;
    let gap = Infinity;
    for (const a of actsOf.get(m.parcelId) ?? []) {
      if (a.actKey && !ACTS_OF[m.kind].includes(a.actKey)) continue;
      const d = Math.abs(Date.parse(a.at) - at);
      if (d <= CASH_UP_MATCH_MS && d < gap) {
        best = a;
        gap = d;
      }
    }
    return best;
  };
  const mine = 'memberId' in input.reader ? input.reader.memberId : OWNER;
  const keyOf = (a: CashUpAct | undefined): string => (!a ? UNKNOWN : !a.staff ? OWNER : a.memberId ?? UNKNOWN);

  const lines: CashUpLine[] = [];
  const people = new Map<string, CashUpPerson>();
  for (const m of money) {
    const act = actOf(m);
    const key = keyOf(act);
    // A person at the counter reads their own lines; the owner every line.
    if (mine !== OWNER && key !== mine) continue;
    const you = key === mine;
    const name = act?.staff ? act.by : undefined;
    lines.push({ at: m.at, kind: m.kind, parcelId: m.parcelId, amount: cents(m.amount), ...(name ? { name } : {}), ...(key === OWNER ? { owner: true } : {}), ...(you ? { you: true } : {}) });
    const person =
      people.get(key) ??
      ({ ...(name ? { name } : {}), ...(key === OWNER ? { owner: true } : {}), ...(key === UNKNOWN ? { unknown: true } : {}), ...(you ? { you: true } : {}), count: 0, taken: 0, givenBack: 0, extraDays: 0, inTill: 0 } as CashUpPerson);
    person.count += 1;
    if (m.kind === 'taken') person.taken += m.amount;
    else if (m.kind === 'given_back') person.givenBack += m.amount;
    else person.extraDays += m.amount;
    people.set(key, person);
  }

  const list = [...people.values()].map((p) => ({ ...p, taken: cents(p.taken), givenBack: cents(p.givenBack), extraDays: cents(p.extraDays), inTill: cents(p.taken - p.givenBack + p.extraDays) }));
  const rank = (p: CashUpPerson): number => (p.owner ? 0 : p.unknown ? 2 : 1);
  list.sort((a, b) => rank(a) - rank(b) || (a.name ?? '').localeCompare(b.name ?? ''));
  const sum = (k: 'taken' | 'givenBack' | 'extraDays'): number => cents(list.reduce((s, p) => s + p[k], 0));
  const taken = sum('taken');
  const givenBack = sum('givenBack');
  const extraDays = sum('extraDays');
  lines.sort((a, b) => b.at.localeCompare(a.at));
  // What the shop tops up is its owner's to know and to do: a person at the counter reads their own cash.
  const whole = mine === OWNER;
  const left = cents(money.reduce((s, m) => s + (m.kind === 'given_back' ? -m.balance : m.balance), 0));
  const toppedUp = whole && left > 0.005 ? Math.min(left, cents(toppedUpFor(input.day, since.cash, input.ledger, input.shopDid, dayOf))) : 0;
  const paidIn = otherwise.filter((o) => o.amount > 0);
  return {
    ...(whole && left > 0.005 ? { topUp: { left, toppedUp, amount: cents(left - toppedUp) } } : {}),
    ...(whole && paidIn.length ? { paidOtherwise: { count: paidIn.length, amount: cents(otherwise.reduce((s, o) => s + o.amount, 0)) } } : {}),
    day: input.day,
    today: input.today,
    clock: input.clock,
    currency: input.currency,
    onlyYours: mine !== OWNER,
    taken,
    givenBack,
    extraDays,
    inTill: cents(taken - givenBack + extraDays),
    count: lines.length,
    people: list,
    lines,
  };
}
