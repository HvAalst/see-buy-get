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

/** The day's cash at the counter, as the reader may read it. Pure. */
export function cashUpOf(input: CashUpInput): CashUpView {
  const onDay = (iso: string | undefined): boolean => typeof iso === 'string' && Number.isFinite(Date.parse(iso)) && dayAndHour(iso, input.clock).day === input.day;
  const money: { at: string; kind: CashUpKind; parcelId: string; amount: number }[] = [];
  // A walk-up the shop priced itself: the cash is what the sender was asked, in and back alike — not the network's price.
  const asked = new Map(input.parcels.filter((p) => typeof p.counterAsked === 'number').map((p) => [p.parcelId, p.counterAsked!]));
  for (const e of input.ledger) {
    if (e.did !== input.shopDid || e.refType !== 'parcel' || !onDay(e.at)) continue;
    const cash = asked.get(e.reference) ?? e.amount;
    if (e.type === 'FEE' && e.sign === '-') money.push({ at: e.at, kind: 'taken', parcelId: e.reference, amount: cash });
    else if (e.type === 'REFUND' && e.sign === '+') money.push({ at: e.at, kind: 'given_back', parcelId: e.reference, amount: cash });
  }
  for (const p of input.parcels) {
    if (p.destAgentDid === input.shopDid && (p.holdingCash ?? 0) > 0 && onDay(p.deliveredAt)) {
      money.push({ at: p.deliveredAt!, kind: 'extra_days', parcelId: p.parcelId, amount: p.holdingCash! });
    }
    // 2026-12-26 — a trip a carrier sold, paid in cash here: in the till, held for the carrier. No row of our ledger says so.
    if (p.carrier?.paid === 'cash' && p.originAgentDid === input.shopDid) {
      if (onDay(p.acceptedAt)) money.push({ at: p.acceptedAt!, kind: 'taken', parcelId: p.parcelId, amount: p.carrier.price });
      const undone = p.scans?.find((s) => s.status === 'Voided')?.at;
      if (onDay(undone)) money.push({ at: undone!, kind: 'given_back', parcelId: p.parcelId, amount: p.carrier.price });
    }
  }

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
  return {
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
